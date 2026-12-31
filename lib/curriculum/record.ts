// Saves skill results on this device, under its own key, so existing lesson progress is never touched.
// Stores which question was answered and whether it was right. Never stores what the child typed.
import { emptyRecord, type Answer, type LearnerRecord, type Session } from "./engine";

export const RECORD_KEY = "ewket-skill-record-v1";
export type SkillFile = { version: 1; learners: Record<string, LearnerRecord> };
const empty = (): SkillFile => ({ version: 1, learners: {} });
const LIMIT = 20000, id = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 100, when = (x: unknown): x is string => typeof x === "string" && x.length <= 30 && !Number.isNaN(Date.parse(x));
const plainObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const uses = ["guided", "practice", "check", "unit", "placement", "retention", "challenge"], types = ["practice", "check", "unit", "placement", "retention", "challenge"];
const badKey = (k: string) => k === "__proto__" || k === "constructor" || k === "prototype";

function validAnswer(a: unknown): a is Answer { return plainObject(a) && id(a.session) && id(a.item) && id(a.skill) && uses.includes(a.use as string) && typeof a.ok === "boolean" && typeof a.clean === "boolean" && typeof a.counts === "boolean" && (a.mistake === undefined || id(a.mistake)) && when(a.at); }
function validSession(s: unknown): s is Session { return plainObject(s) && id(s.id) && types.includes(s.type as string) && id(s.scope) && (s.form === undefined || s.form === "A" || s.form === "B") && when(s.at) && Number.isInteger(s.right) && Number.isInteger(s.total) && (s.right as number) >= 0 && (s.total as number) <= 200 && (s.right as number) <= (s.total as number) && typeof s.counts === "boolean"; }
export function validFile(d: unknown): d is SkillFile {
  if (!plainObject(d) || d.version !== 1 || !plainObject(d.learners)) return false;
  return Object.entries(d.learners).every(([k, r]) => id(k) && !badKey(k) && plainObject(r) && Array.isArray(r.answers) && r.answers.length <= LIMIT && r.answers.every(validAnswer) && Array.isArray(r.sessions) && r.sessions.length <= LIMIT && r.sessions.every(validSession)
    && plainObject(r.visits) && Object.entries(r.visits).every(([s, v]) => id(s) && !badKey(s) && plainObject(v) && [v.lesson, v.review].every(x => x === undefined || when(x)))
    && (r.startSkill === undefined || id(r.startSkill)) && (r.levels === undefined || (plainObject(r.levels) && Object.entries(r.levels).every(([s, g]) => id(s) && ["pre", "k", "1", "2", "3", "4", "5", "6"].includes(g as string)))));
}
/** Joins two records. Nothing is dropped and nothing is counted twice. Settings on this device win. */
export function mergeFiles(mine: SkillFile, other: SkillFile): SkillFile {
  const out: SkillFile = { version: 1, learners: { ...mine.learners } };
  for (const [k, o] of Object.entries(other.learners)) {
    const m = out.learners[k]; if (!m) { out.learners[k] = o; continue; }
    const answers = [...new Map([...o.answers, ...m.answers].map(a => [`${a.session}|${a.item}`, a])).values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    const visits = { ...o.visits }; for (const [s, v] of Object.entries(m.visits)) visits[s] = { lesson: [v.lesson, visits[s]?.lesson].filter(Boolean).sort().at(-1), review: [v.review, visits[s]?.review].filter(Boolean).sort().at(-1) };
    out.learners[k] = { ...o, ...m, levels: { ...o.levels, ...m.levels }, answers, sessions: [...new Map([...o.sessions, ...m.sessions].map(s => [s.id, s])).values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)), visits };
  }
  return out;
}

type Snapshot = { file: SkillFile; message: string };
const server: Snapshot = { file: empty(), message: "" }; let snapshot: Snapshot = server, loaded = false; const listeners = new Set<() => void>();
function read(): Snapshot {
  try { const raw = localStorage.getItem(RECORD_KEY); if (!raw) return { file: empty(), message: "" };
    const d = JSON.parse(raw); if (validFile(d)) return { file: d, message: "" };
  } catch (e) { if (!(e instanceof SyntaxError)) return { file: empty(), message: "This browser cannot save. Results will be lost when you leave." }; }
  // Keep the unreadable copy, so a person can recover it.
  try { const raw = localStorage.getItem(RECORD_KEY); if (raw) localStorage.setItem(`${RECORD_KEY}-unreadable`, raw); } catch { /* storage unavailable */ }
  return { file: empty(), message: "Saved skill results could not be read. A copy was kept, and lesson progress is not affected." };
}
export const getServerRecord = () => server;
export function getRecord() { if (!loaded && typeof window !== "undefined") { loaded = true; snapshot = read(); } return snapshot; }
export function subscribeRecord(fn: () => void) {
  listeners.add(fn);
  // Another tab saved something: read it again rather than overwrite it later.
  const other = (e: StorageEvent) => { if (e.key === RECORD_KEY || e.key === null) { snapshot = read(); listeners.forEach(f => f()); } };
  window.addEventListener("storage", other); return () => { listeners.delete(fn); window.removeEventListener("storage", other); };
}
export function saveFile(file: SkillFile) {
  if (!validFile(file)) throw Error("Those skill results are not valid. Nothing was changed.");
  let message = ""; try { localStorage.setItem(RECORD_KEY, JSON.stringify(file)); } catch { message = "This browser cannot save. Results will be lost when you leave."; }
  snapshot = { file, message }; listeners.forEach(f => f());
}
export function updateRecord(learner: string, fn: (r: LearnerRecord) => LearnerRecord) { const { file } = getRecord(); saveFile({ ...file, learners: { ...file.learners, [learner]: fn(file.learners[learner] || emptyRecord()) } }); }
export function deleteRecord(learner: string) { const rest = { ...getRecord().file.learners }; delete rest[learner]; saveFile({ version: 1, learners: rest }); }

/** The full family backup carries skill results too. Files without them, and older versions of the site, still work. */
export function readSkillBackup(): { skillRecords?: SkillFile } { const { file } = getRecord(); return Object.keys(file.learners).length ? { skillRecords: file } : {}; }
export function restoreSkillBackup(backup: unknown) { const s = plainObject(backup) ? backup.skillRecords : undefined; if (s === undefined) return; if (!validFile(s)) throw Error("Lesson progress was restored, but the skill results in this file could not be read."); saveFile(mergeFiles(getRecord().file, s)); }
