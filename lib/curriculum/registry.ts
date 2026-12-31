// The publishing record for one course: every version of every skill bundle, who moved it forward, and which version is live.
// Pure functions only. scripts/content.mjs reads and writes the files.
import { STATUSES, SCHEMA_VERSION, type Bundle, type Course, type PublishedCourse, type Status } from "./schema";

export type Channel = "staging" | "production";
export type LogEntry = { on: string; by: string; action: string; note?: string };
export type VersionRecord = { version: number; status: Status; hash: string; courseVersion: number; author: string; importedOn: string; log: LogEntry[] };
export type Registry = {
  courseId: string; courseVersions: { version: number; hash: string }[];
  bundles: Record<string, { versions: VersionRecord[]; live: Partial<Record<Channel, number>>; history: (LogEntry & { channel: Channel; from?: number; to: number })[] }>;
};
export const emptyRegistry = (courseId: string): Registry => ({ courseId, courseVersions: [], bundles: {} });

/** The same content always gives the same text, whatever order its fields were written in. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  return JSON.stringify(value);
}

export type Diff = { added: string[]; changed: string[]; removed: string[] };
export function diffBundles(before: Bundle | undefined, after: Bundle): Diff {
  const parts = (b?: Bundle) => new Map<string, string>(b ? [[b.skill.id, canonical(b.skill)], ...b.lessons.map(l => [l.id, canonical(l)] as [string, string]), ...b.items.map(i => [i.id, canonical(i)] as [string, string])] : []);
  const a = parts(before), z = parts(after);
  return { added: [...z.keys()].filter(k => !a.has(k)), changed: [...z.keys()].filter(k => a.has(k) && a.get(k) !== z.get(k)), removed: [...a.keys()].filter(k => !z.has(k)) };
}

export type PlanLine = { skill: string; action: "new" | "update" | "unchanged" | "blocked"; version?: number; reason?: string; diff: Diff };
export function planImport(reg: Registry, bundles: Bundle[], hash: (b: unknown) => string, latest: (skill: string, version: number) => Bundle, allowUpdate: boolean): PlanLine[] {
  return bundles.map(b => {
    const entry = reg.bundles[b.skill.id], last = entry?.versions.at(-1);
    if (!last) return { skill: b.skill.id, action: "new", version: 1, diff: diffBundles(undefined, b) };
    const diff = diffBundles(latest(b.skill.id, last.version), b);
    if (last.hash === hash(b)) return { skill: b.skill.id, action: "unchanged", version: last.version, diff };
    if (!allowUpdate) return { skill: b.skill.id, action: "blocked", diff, reason: `${b.skill.id} already exists (version ${last.version}). Add --update to save this as version ${last.version + 1}. The old version is kept` };
    return { skill: b.skill.id, action: "update", version: last.version + 1, diff };
  });
}

const find = (reg: Registry, skill: string, version?: number) => {
  const e = reg.bundles[skill]; if (!e) throw Error(`Unknown skill ${skill}`);
  const v = version === undefined ? e.versions.at(-1) : e.versions.find(x => x.version === version); if (!v) throw Error(`${skill} has no version ${version}`);
  return { e, v };
};
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Moves one version a single step forward, or back to draft when changes are needed. Steps cannot be skipped. */
export function transition(reg: Registry, skill: string, to: Status, who: { by: string; on: string; note?: string }, version?: number): void {
  const { e, v } = find(reg, skill, version);
  if (!who.by.trim()) throw Error("Say who is making this change with --by");
  if (to === "draft") { if (v.status === "draft") throw Error("Already a draft"); if (Object.values(e.live).includes(v.version)) throw Error(`Version ${v.version} is live. Roll back first`); if (!who.note) throw Error("Say what needs to change with --note"); }
  else {
    const next = STATUSES[STATUSES.indexOf(v.status) + 1];
    if (to !== next) throw Error(next ? `${skill} v${v.version} is "${v.status}". The next step is "${next}"` : `${skill} v${v.version} is already in production`);
    if ((to === "approved" || to === "production") && same(who.by, v.author)) throw Error("The author cannot approve their own content");
    if (to === "approved" && !who.note) throw Error("Record what was reviewed with --note");
  }
  v.log.push({ on: who.on, by: who.by, action: `${v.status} -> ${to}`, ...(who.note ? { note: who.note } : {}) }); v.status = to;
  if (to === "staging" || to === "production") { e.history.push({ on: who.on, by: who.by, action: "publish", channel: to, from: e.live[to], to: v.version }); e.live[to] = v.version; }
}

/**
 * The site owner's decision to show a version before an educator has reviewed it. The status does not change, so nothing
 * claims a review that did not happen, and the site tells families that the content is unreviewed.
 */
export function releaseUnreviewed(reg: Registry, skill: string, who: { by: string; on: string; note?: string }, version?: number): void {
  const { e, v } = find(reg, skill, version);
  if (!who.by.trim()) throw Error("Say who is making this change with --by");
  if (!who.note) throw Error("Record the owner's decision with --note");
  if (same(who.by, v.author)) throw Error("The author cannot release their own content");
  if (v.status === "draft") throw Error(`${skill} v${v.version} is a draft. It must pass the automatic checks first`);
  if (e.live.production === v.version) throw Error(`Version ${v.version} is already live in production`);
  v.log.push({ on: who.on, by: who.by, action: "released by the owner before educator review", note: who.note });
  e.history.push({ on: who.on, by: who.by, action: "owner release", channel: "production", from: e.live.production, to: v.version, note: who.note }); e.live.production = v.version;
}

/** Puts an earlier version back. Only a version that has already been live on that channel can return. */
export function rollback(reg: Registry, skill: string, channel: Channel, version: number, who: { by: string; on: string; note?: string }): void {
  const { e } = find(reg, skill, version);
  if (!who.by.trim()) throw Error("Say who is making this change with --by");
  if (e.live[channel] === version) throw Error(`Version ${version} is already live in ${channel}`);
  if (!e.history.some(h => h.channel === channel && h.to === version)) throw Error(`Version ${version} was never live in ${channel}, so it cannot be a rollback target`);
  e.history.push({ on: who.on, by: who.by, action: "rollback", channel, from: e.live[channel], to: version, ...(who.note ? { note: who.note } : {}) }); e.live[channel] = version;
}

/**
 * What a site build may show. Production shows only versions that finished every step, or that the owner released before review (labelled with their real status).
 * Staging shows its live version; with preview on, a skill with none shows its newest validated version, labelled with its real status.
 */
export function publish(reg: Registry, channel: Channel, opts: { preview: boolean; builtOn: string }, read: { bundle: (skill: string, version: number) => Bundle; course: (version: number) => Course }): PublishedCourse | null {
  if (channel === "production" && opts.preview) throw Error("Production never shows unreviewed content");
  const picked = Object.entries(reg.bundles).flatMap(([skill, e]) => {
    let v = e.versions.find(x => x.version === e.live[channel]);
    if (!v && opts.preview) v = e.versions.findLast(x => x.status !== "draft");
    return v ? [{ v, b: read.bundle(skill, v.version) }] : [];
  });
  if (!picked.length) return null;
  const ids = new Set(picked.map(p => p.b.skill.id));
  const course = read.course(Math.max(...picked.map(p => p.v.courseVersion))), unitOrder = new Map(course.units.map(u => [u.id, u.order]));
  picked.sort((a, z) => (unitOrder.get(a.b.skill.unit) ?? 99) - (unitOrder.get(z.b.skill.unit) ?? 99) || a.b.skill.order - z.b.skill.order);
  return { schemaVersion: SCHEMA_VERSION, channel, builtOn: opts.builtOn, course: { ...course, units: course.units.filter(u => picked.some(p => p.b.skill.unit === u.id)) },
    // A prerequisite that is not published yet must not block the learner.
    bundles: picked.map(({ v, b }) => ({ ...b, skill: { ...b.skill, prerequisites: b.skill.prerequisites.filter(p => ids.has(p)) }, version: v.version, status: v.status })) };
}
