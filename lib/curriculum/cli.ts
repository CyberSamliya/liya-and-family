// The content tool. Run it with: node scripts/content.mjs <command>
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { fullPackageSchema, itemSchema, SCHEMA_VERSION, STATUSES, type Bundle, type Course, type Status } from "./schema";
import { allLessons } from "../learning-content";
import { promptKey, validatePackage, type Report } from "./validate";
import { itemsFromCsv } from "./csv";
import { canonical, emptyRegistry, planImport, publish, releaseUnreviewed, rollback, transition, type Channel, type Registry } from "./registry";

const HELP = `Ewket Kids content tool
  validate <file.json>                       check a package; changes nothing
  import   <file.json> [--commit] [--update] [--by NAME]   preview an import; --commit saves it as a draft
  import   <items.csv> --course ID --author NAME [--commit] [--update]   add or replace questions from a sheet
  status   [--course ID]                     list every skill, version and status
  move     <skill> --to STATUS --by NAME [--note TEXT] [--version N]
  release  <skill> --by OWNER --note TEXT [--version N]   show a validated version in production before educator review; the site says so
  rollback <skill> --channel staging|production --version N --by NAME [--note TEXT]
  publish  --channel staging|production --out DIR [--preview]
  schema   --out DIR                         write the JSON Schema files for content authors
Statuses: ${STATUSES.join(" -> ")}`;

const { values: o, positionals: args } = parseArgs({ allowPositionals: true, options: { root: { type: "string", default: "content/curriculum" }, commit: { type: "boolean" }, update: { type: "boolean" }, preview: { type: "boolean" }, by: { type: "string", default: "" }, author: { type: "string" }, note: { type: "string" }, to: { type: "string" }, version: { type: "string" }, channel: { type: "string" }, out: { type: "string" }, course: { type: "string" } } });
const root = o.root!, now = new Date().toISOString();
const sha = (v: unknown) => createHash("sha256").update(canonical(v)).digest("hex");
const readJson = <T,>(f: string): T => JSON.parse(readFileSync(f, "utf8"));
// Written to a temporary file first, so a failure cannot leave half a file.
function writeJson(f: string, v: unknown) { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f + ".tmp", JSON.stringify(v, null, 1) + "\n"); renameSync(f + ".tmp", f); }
const registryFile = (c: string) => join(root, c, "registry.json"), bundleFile = (c: string, s: string, v: number) => join(root, c, s, `v${v}.json`), courseFile = (c: string, v: number) => join(root, c, "course", `v${v}.json`);
const courses = () => (existsSync(root) ? readdirSync(root).filter(c => existsSync(registryFile(c))) : []);
const loadRegistry = (c: string): Registry => (existsSync(registryFile(c)) ? readJson(registryFile(c)) : emptyRegistry(c));
function readBundle(reg: Registry, s: string, v: number): Bundle {
  const b = readJson<Bundle>(bundleFile(reg.courseId, s, v)), want = reg.bundles[s].versions.find(x => x.version === v)!.hash;
  if (sha(b) !== want) throw Error(`${s} v${v} was changed after it was imported. Saved versions are never edited: restore the file, or import a new version`);
  return b;
}
function readCourse(reg: Registry, v: number): Course { const c = readJson<Course>(courseFile(reg.courseId, v)); if (sha(c) !== reg.courseVersions.find(x => x.version === v)?.hash) throw Error(`Course ${reg.courseId} v${v} was changed after it was imported`); return c; }
const latest = (reg: Registry) => Object.entries(reg.bundles).map(([s, e]) => readBundle(reg, s, e.versions.at(-1)!.version));
const validCourseId = (c?: string) => { if (!c || !/^[a-z0-9-]+$/.test(c)) throw Error("Give a course with --course, for example g3-math"); return c; };

/** Everything already saved. IDs from older versions count too, because an older version can be live or restored. */
function known(course?: string) {
  const items = new Map<string, string>(), lessons = new Map<string, string>(), skills = new Set<string>(), elsewhere = new Map<string, string>(), saved: Bundle[] = [];
  const prompts = new Map(allLessons.flatMap(l => l.questions.map(q => [promptKey(q.prompt), l.id] as [string, string])));
  for (const c of courses()) {
    const reg = loadRegistry(c); saved.push(...latest(reg));
    for (const [s, e] of Object.entries(reg.bundles)) { if (c === course) skills.add(s); else elsewhere.set(s, c); for (const v of e.versions) { const b = readBundle(reg, s, v.version); b.items.forEach(i => items.set(i.id, s)); b.lessons.forEach(l => lessons.set(l.id, s)); } }
  }
  return { items, lessons, skills, prompts, saved, elsewhere };
}
function show(r: Report) {
  for (const i of r.issues) console.log(`${i.level === "error" ? "ERROR  " : "warning"} ${i.where}: ${i.message}`);
  const errors = r.issues.filter(i => i.level === "error").length;
  console.log(`${r.ok ? "VALID" : "NOT VALID"}: ${r.counts.skills} skills, ${r.counts.lessons} lessons, ${r.counts.items} questions, ${errors} errors, ${r.issues.length - errors} warnings`);
}
function load(file: string): { input: unknown; } {
  if (!file.endsWith(".csv")) { try { return { input: readJson(file) }; } catch (e) { throw Error(`${file} is not valid JSON: ${(e as Error).message}`); } }
  const reg = loadRegistry(validCourseId(o.course)); if (!reg.courseVersions.length) throw Error(`Course ${o.course} does not exist yet. Import its JSON package first`);
  if (!o.author) throw Error("Say who wrote these questions with --author");
  const bundles = [...itemsFromCsv(readFileSync(file, "utf8"))].map(([skill, rows]) => {
    const e = reg.bundles[skill]; if (!e) throw Error(`Skill ${skill} does not exist in ${o.course}`);
    const b = readBundle(reg, skill, e.versions.at(-1)!.version), ids = new Set(rows.map(r => r.id));
    if (ids.size !== rows.length) throw Error(`The sheet has the same question ID twice for ${skill}`);
    return { ...b, items: [...b.items.filter(i => !ids.has(i.id)), ...rows] };
  });
  return { input: { schemaVersion: "1.0", kind: "ewket-curriculum", source: { author: o.author, organization: "Ewket Kids", createdOn: now.slice(0, 10), license: "As stated in the course package" }, course: readCourse(reg, reg.courseVersions.at(-1)!.version), bundles } };
}

function main() {
  const [command, target] = args; const need = (v: string | undefined, what: string) => { if (!v) throw Error(`Missing ${what}\n\n${HELP}`); return v; };
  if (command === "validate" || command === "import") {
    const { input } = load(need(target, "file")); const cid = (input as { course?: { id?: string } })?.course?.id;
    const r = validatePackage(input, known(cid)); show(r);
    if (!r.ok) { console.log("Nothing was saved."); process.exitCode = 1; return; }
    if (command === "validate") return;
    const reg = loadRegistry(r.course!.id), old = reg.courseVersions.length ? readCourse(reg, reg.courseVersions.at(-1)!.version) : undefined;
    // A package may hold one skill. Units it leaves out stay in the course, so other skills are never dropped.
    const kept = (old?.units ?? []).filter(u => !r.course!.units.some(x => x.id === u.id)), course: Course = { ...r.course!, units: kept.length ? [...r.course!.units, ...kept].sort((x, y) => x.order - y.order) : r.course!.units };
    const plan = planImport(reg, r.bundles, sha, (s, v) => readBundle(reg, s, v), !!o.update);
    console.log("\nPreview");
    for (const p of plan) { console.log(`  ${p.action.toUpperCase().padEnd(9)} ${p.skill}${p.version ? ` v${p.version}` : ""}  +${p.diff.added.length} ~${p.diff.changed.length} -${p.diff.removed.length}${p.reason ? `\n            ${p.reason}` : ""}`); if (p.action === "update") for (const [k, l] of Object.entries(p.diff)) if (l.length) console.log(`            ${k}: ${l.join(", ")}`); }
    if (kept.length) console.log(`  COURSE    keeps ${kept.length} units that are not in this file: ${kept.map(u => u.id).join(", ")}`);
    if (old) console.log(`  COURSE    outline ${sha(old) === sha(course) ? "unchanged" : "changes, saved as a new version"}`);
    if (plan.some(p => p.action === "blocked")) { console.log("Nothing was saved."); process.exitCode = 1; return; }
    if (!o.commit) { console.log("\nThis was a preview. Add --commit to save it as a draft."); return; }
    let cv = reg.courseVersions.at(-1);
    const courseChanged = !cv || cv.hash !== sha(course);
    if (courseChanged && cv && !o.update) throw Error("The course outline changed. Add --update to save it as a new version");
    if (courseChanged) { cv = { version: (cv?.version || 0) + 1, hash: sha(course) }; writeJson(courseFile(course.id, cv.version), course); reg.courseVersions.push(cv); }
    for (const p of plan) if (p.action === "new" || p.action === "update") {
      const b = r.bundles.find(x => x.skill.id === p.skill)!, f = bundleFile(course.id, p.skill, p.version!);
      if (existsSync(f)) throw Error(`${f} already exists. Refusing to overwrite it`);
      writeJson(f, b);
      const e = (reg.bundles[p.skill] ??= { versions: [], live: {}, history: [] });
      e.versions.push({ version: p.version!, status: "draft", hash: sha(b), courseVersion: cv!.version, author: r.source!.author, importedOn: now, log: [{ on: now, by: o.by || r.source!.author, action: "imported as draft" }] });
    }
    writeJson(registryFile(course.id), reg); console.log("\nSaved as draft. Drafts are not shown on any site."); return;
  }
  if (command === "status") { for (const c of o.course ? [validCourseId(o.course)] : courses()) { const reg = loadRegistry(c); console.log(c); for (const [s, e] of Object.entries(reg.bundles)) console.log(`  ${s.padEnd(28)} ${e.versions.map(v => `v${v.version} ${v.status}`).join(", ")}  live: staging ${e.live.staging ? "v" + e.live.staging : "none"}, production ${e.live.production ? "v" + e.live.production : "none"}`); } return; }
  if (command === "move" || command === "rollback" || command === "release") {
    const skill = need(target, "skill"), c = courses().find(x => loadRegistry(x).bundles[skill]); if (!c) throw Error(`Unknown skill ${skill}`);
    const reg = loadRegistry(c), who = { by: o.by!, on: now, note: o.note }, version = o.version ? Number(o.version) : undefined;
    if (command === "move") {
      const to = need(o.to, "--to") as Status; if (!STATUSES.includes(to)) throw Error(`Unknown status ${to}`);
      // Checked against the newest outline, the one publishing uses. An older outline can lack a unit that a later import added.
      if (to === "validated") { const v = version ?? reg.bundles[skill].versions.at(-1)!.version, b = readBundle(reg, skill, v); const all = latest(reg).filter(x => x.skill.id !== skill); const r = validatePackage({ schemaVersion: "1.0", kind: "ewket-curriculum", source: { author: "check", organization: "check", createdOn: now.slice(0, 10), license: "check" }, course: readCourse(reg, reg.courseVersions.at(-1)!.version), bundles: [...all, b] }, known(c)); if (!r.ok) { show(r); throw Error("Technical validation failed"); } }
      transition(reg, skill, to, who, version);
    } else if (command === "release") releaseUnreviewed(reg, skill, who, version);
    else { const ch = need(o.channel, "--channel") as Channel; if (ch !== "staging" && ch !== "production") throw Error("Channel is staging or production"); rollback(reg, skill, ch, Number(need(o.version, "--version")), who); }
    writeJson(registryFile(c), reg); console.log(command === "move" ? `${skill} is now ${o.to}` : command === "release" ? `${skill} is released in production, still "${reg.bundles[skill].versions.find(v => v.version === reg.bundles[skill].live.production)!.status}"` : `${skill} rolled back to v${o.version} in ${o.channel}`); return;
  }
  if (command === "publish") {
    const ch = need(o.channel, "--channel") as Channel, out = need(o.out, "--out"); if (ch !== "staging" && ch !== "production") throw Error("Channel is staging or production");
    for (const c of courses()) { const reg = loadRegistry(c), p = publish(reg, ch, { preview: !!o.preview, builtOn: now }, { bundle: (s, v) => readBundle(reg, s, v), course: v => readCourse(reg, v) }); if (!p) { console.log(`${c}: nothing is live in ${ch}`); continue; } mkdirSync(out, { recursive: true }); writeFileSync(join(out, `${c}.json`), JSON.stringify(p)); console.log(`${c}: ${p.bundles.length} skills written for ${ch}`); }
    return;
  }
  if (command === "schema") { const dir = need(o.out, "--out"); mkdirSync(dir, { recursive: true }); for (const [name, s] of [["lesson-package", fullPackageSchema], ["assessment-item", itemSchema]] as const) { const f = join(dir, `${name}.schema.json`); writeFileSync(f, JSON.stringify({ title: `Ewket Kids ${name}, version ${SCHEMA_VERSION}`, ...z.toJSONSchema(s, { io: "input", reused: "ref" }) }, null, 1) + "\n"); console.log(`Wrote ${f}`); } return; }
  console.log(HELP); if (command) process.exitCode = 1;
}
try { main(); } catch (e) { console.error(`Stopped: ${(e as Error).message}`); process.exitCode = 1; }
