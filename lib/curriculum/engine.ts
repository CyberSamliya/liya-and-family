// Scoring, skill levels, assessment forms and next-step suggestions.
// Every rule is a plain, fixed rule that a parent can be told. No AI and no hidden score.
import { describePicture } from "./pictures";
import type { Item, ItemUse, Model, PublishedBundle, PublishedCourse } from "./schema";

/** A question counts toward a skill level again only after this many days. */
export const RETEST_DAYS = 14;
/** A skill level looks at the newest answers only, up to this many. */
export const WINDOW = 5;
export const ENOUGH = 4, PASS = 0.8, HALF = 0.5;
/** Practice questions to finish before a new check is suggested. */
export const PRACTICE_BEFORE_RECHECK = 4;

export type SessionType = "practice" | "check" | "unit" | "placement" | "retention" | "challenge";
export type Answer = { session: string; item: string; skill: string; use: ItemUse; ok: boolean; /** First try, with no hint */ clean: boolean; /** Counts toward the skill level */ counts: boolean; mistake?: string; at: string };
export type Session = { id: string; type: SessionType; scope: string; form?: "A" | "B"; at: string; right: number; total: number; counts: boolean };
export type Visit = { lesson?: string; review?: string };
export type LearnerRecord = { answers: Answer[]; sessions: Session[]; visits: Record<string, Visit>; startSkill?: string; levels?: Record<string, string> };
export const emptyRecord = (): LearnerRecord => ({ answers: [], sessions: [], visits: {} });

export type SkillState = "not_assessed" | "beginning" | "developing" | "proficient" | "needs_review";
export const STATE_LABEL: Record<SkillState, string> = { not_assessed: "Not assessed", beginning: "Beginning", developing: "Developing", proficient: "On track", needs_review: "Needs review" };
export type SkillStatus = { state: SkillState; right: number; of: number; lastAt?: string; reviewDue: boolean; practiced: number; mistakes: string[] };

const TESTS: ItemUse[] = ["check", "unit", "placement", "retention"];
export const isTest = (u: ItemUse) => TESTS.includes(u);
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86400000;

export function skillStatus(record: LearnerRecord, skill: string, now: string): SkillStatus {
  const mine = record.answers.filter(a => a.skill === skill), counted = mine.filter(a => a.counts).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const good = (list: Answer[]) => list.length >= ENOUGH && list.filter(a => a.ok).length / list.length >= PASS;
  // Look at the newest answers after each finished assessment, so a level that was reached and later lost shows as "needs review".
  let ever = false; counted.forEach((a, i) => { if (counted[i + 1]?.session !== a.session && good(counted.slice(0, i + 1).slice(-WINDOW))) ever = true; });
  const recent = counted.slice(-WINDOW), right = recent.filter(a => a.ok).length, lastAt = counted.at(-1)?.at;
  const state: SkillState = !recent.length ? "not_assessed" : good(recent) ? "proficient" : ever ? "needs_review" : right / recent.length >= HALF ? "developing" : "beginning";
  const tally = new Map<string, number>(); for (const a of mine.slice(-20)) if (!a.ok && a.mistake) tally.set(a.mistake, (tally.get(a.mistake) || 0) + 1);
  return { state, right, of: recent.length, lastAt, reviewDue: state === "proficient" && !!lastAt && days(lastAt, now) >= RETEST_DAYS, practiced: mine.filter(a => a.use === "practice").length, mistakes: [...tally].sort((a, b) => b[1] - a[1]).map(([m]) => m) };
}

// ---- Scoring -------------------------------------------------------------
export type Response = string | string[] | { rows: number; cols: number };
export type Mark = { ok: boolean; mistake?: string };
const plain = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!]+$/, "");
export function answered(item: Item, r: Response | undefined): boolean {
  if (r === undefined) return false;
  if (item.format === "number") return typeof r === "string" && /^\d{1,6}$/.test(r.trim());
  if (item.format === "match") return Array.isArray(r) && r.length === item.pairs.length && r.every(Boolean);
  if (typeof r === "string") return !!r.trim();
  return true;
}
/** Questions with a rubric are read by a grown-up and are never marked here. */
export function mark(item: Item, r: Response): Mark {
  switch (item.format) {
    case "choice": case "picture": { const o = item.options.find(x => x.id === r); return { ok: r === item.answer, ...(r !== item.answer && o?.misconception ? { mistake: o.misconception } : {}) }; }
    case "number": { const n = Number(String(r).trim()); return { ok: n === item.answer, ...(n !== item.answer ? { mistake: item.errors.find(e => e.value === n)?.misconception } : {}) }; }
    case "match": return { ok: Array.isArray(r) && item.pairs.every((p, i) => p.right === r[i]) };
    case "order": return { ok: Array.isArray(r) && item.steps.every((s, i) => s === r[i]) };
    case "build": { const b = r as { rows: number; cols: number }; return { ok: b.rows === item.rows && b.cols === item.cols }; }
    case "short": return { ok: item.accept.some(a => plain(a) === plain(String(r))) };
    case "parent": return { ok: false };
  }
}
export function correctAnswer(item: Item): string {
  switch (item.format) {
    case "choice": case "picture": return item.options.find(o => o.id === item.answer)?.text || "";
    case "number": return `${item.answer}${item.unit ? " " + item.unit : ""}`;
    case "match": return item.pairs.map(p => `${p.left} → ${p.right}`).join("; ");
    case "order": return item.steps.map((s, i) => `${i + 1}. ${s}`).join(" ");
    case "build": return `${item.rows} ${item.kind === "array" ? "rows" : "groups"} with ${item.cols} in each`;
    case "short": return item.accept[0];
    case "parent": return "";
  }
}

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** The text alternative for a picture. It says what the picture shows, never the total. */
export function describe(m: Model): string {
  switch (m.kind) {
    case "groups": return `${many(m.groups, "group")} with ${many(m.each, "dot")} in each group.`;
    case "array": return `An array of dots: ${many(m.rows, "row")} with ${m.cols} in each row.${m.splitAfterCol ? ` A line splits each row into ${m.splitAfterCol} and ${m.cols - m.splitAfterCol}.` : ""}`;
    case "area": return `A rectangle ${m.showTiles ? "covered with squares" : ""}: ${many(m.rows, "row")} of ${many(m.cols, "square")}.${m.splitAfterCol ? ` A line splits each row into ${m.splitAfterCol} and ${m.cols - m.splitAfterCol}.` : ""}`;
    case "numberline": return `A number line starting at 0 with ${many(m.jumps, "jump")} of ${m.step}.`;
    case "bar": return `A bar cut into ${many(m.parts, "equal part")}.${m.each ? ` Each part is ${m.each}.` : " The size of each part is not shown."}${m.total ? ` The whole bar is ${m.total}.` : " The total is not shown."}`;
    default: return describePicture(m);
  }
}

// ---- Assessment forms ----------------------------------------------------
export type Form = { type: SessionType; scope: string; form?: "A" | "B"; items: { item: Item; skill: string }[]; /** False when the learner saw these questions too recently */ counts: boolean; availableOn?: string };
const bank = (bundles: PublishedBundle[], use: ItemUse, form?: "A" | "B") => bundles.flatMap(b => b.items.filter(i => i.use === use && (!form || i.form === form)).map(item => ({ item, skill: b.skill.id })));
export function bundlesFor(course: PublishedCourse, type: SessionType, scope: string) { return type === "unit" ? course.bundles.filter(b => b.skill.unit === scope) : type === "placement" ? course.bundles : course.bundles.filter(b => b.skill.id === scope); }

/** Picks the form the learner has not seen. If every form is recent, it can still be done as practice, but does not count. */
export function chooseForm(course: PublishedCourse, record: LearnerRecord, type: SessionType, scope: string, now: string): Form {
  const bundles = bundlesFor(course, type, scope), use = type as ItemUse, forms: ("A" | "B" | undefined)[] = type === "check" || type === "unit" ? ["A", "B"] : [undefined];
  const seen = (items: { item: Item }[]) => record.answers.filter(a => isTest(a.use) && items.some(x => x.item.id === a.item)).map(a => a.at).sort().at(-1);
  const options = forms.map(form => { const items = bank(bundles, use, form); return { form, items, last: seen(items) }; }).filter(o => o.items.length).sort((a, b) => (a.last || "") < (b.last || "") ? -1 : (a.last || "") > (b.last || "") ? 1 : 0);
  const best = options[0]; if (!best) return { type, scope, items: [], counts: false };
  const counts = isTest(use) && (!best.last || days(best.last, now) >= RETEST_DAYS);
  return { type, scope, form: best.form, items: best.items, counts, ...(!counts && best.last && isTest(use) ? { availableOn: new Date(Date.parse(best.last) + RETEST_DAYS * 86400000).toISOString() } : {}) };
}
/** Practice shows questions not tried yet first, then the ones missed most recently. */
export function choosePractice(bundle: PublishedBundle, record: LearnerRecord, size = 4): Item[] {
  const last = new Map<string, Answer>(); for (const a of record.answers) if (a.use === "practice") last.set(a.item, a);
  const rank = (i: Item) => { const a = last.get(i.id); return !a ? "0" : a.ok ? "2" + a.at : "1" + a.at; };
  // A rubric question needs a grown-up, so it is offered under "challenge", not mixed into practice.
  return bundle.items.filter(i => i.use === "practice" && i.format !== "parent").sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0)).slice(0, size);
}

/** Placement moves along the path and stops after two skills in a row that are not secure. */
export function placementStop(marks: { skill: string; ok: boolean }[]): boolean {
  const order = [...new Set(marks.map(m => m.skill))], secure = order.map(s => marks.filter(m => m.skill === s).every(m => m.ok));
  return secure.length >= 2 && !secure.at(-1) && !secure.at(-2);
}

// ---- What to do next -----------------------------------------------------
export type Step = { kind: "placement" | "lesson" | "review" | "practice" | "check" | "retention" | "unit" | "challenge" | "done"; scope: string; title: string; reason: string; /** A skill to strengthen first */ first?: string };
export function nextSteps(course: PublishedCourse, record: LearnerRecord, now: string): Step[] {
  const order = course.bundles, status = new Map(order.map(b => [b.skill.id, skillStatus(record, b.skill.id, now)])), title = (id: string) => order.find(b => b.skill.id === id)?.skill.title || id;
  const start = Math.max(0, order.findIndex(b => b.skill.id === record.startSkill)); const skipped = new Set(order.slice(0, start).map(b => b.skill.id));
  const secure = (id: string) => status.get(id)?.state === "proficient" || (skipped.has(id) && !["beginning", "developing", "needs_review"].includes(status.get(id)!.state));
  const steps: Step[] = [], add = (s: Step) => { if (!steps.some(x => x.scope === s.scope && x.kind === s.kind)) steps.push(s); };
  const struggling = (id: string) => {
    // The newest assessment that included this skill, and what the learner has done since then.
    const last = record.answers.filter(a => a.skill === id && a.counts).at(-1); if (!last) return null;
    const visit = record.visits[id] || {}, since = record.answers.filter(a => a.skill === id && a.use === "practice" && a.at > last.at).length;
    return { type: last.use, reviewed: (visit.review || "") > last.at, since };
  };
  for (const b of order) {
    const id = b.skill.id, s = status.get(id)!, t = b.skill.title;
    if (s.state === "proficient" || s.state === "not_assessed") continue;
    if (skipped.has(id) && s.state !== "needs_review") continue;
    const w = struggling(id)!;
    if (w.type === "placement" && s.right === s.of) { if (b.skill.prerequisites.every(secure)) add({ kind: "check", scope: id, title: `Skill check: ${t}`, reason: "The starting questions on this skill were right. A skill check shows if it is secure." }); continue; }
    if (w.type === "placement" && !record.visits[id]?.lesson) { if (b.skill.prerequisites.every(secure)) add({ kind: "lesson", scope: id, title: `Lesson: ${t}`, reason: "The starting questions show this is a good place to begin." }); continue; }
    const weak = b.skill.prerequisites.find(p => !secure(p) && status.get(p)!.state !== "not_assessed");
    if (weak) add({ kind: "practice", scope: weak, title: `Practice: ${title(weak)}`, reason: `${title(weak)} comes before ${t}. Making it stronger will help.` });
    if (!w.reviewed && w.type !== "placement") add({ kind: "review", scope: id, title: `Another way to see it: ${t}`, reason: s.state === "needs_review" ? "This skill was secure before, but recent answers were not. A quick review will help." : "The last skill check had some mistakes. Here is a different explanation.", ...(weak ? { first: weak } : {}) });
    else if (w.since < PRACTICE_BEFORE_RECHECK) add({ kind: "practice", scope: id, title: `Practice: ${t}`, reason: "A few more practice questions, then a new skill check." });
    else add({ kind: "check", scope: id, title: `New skill check: ${t}`, reason: "Practice is done. These are new questions." });
  }
  for (const b of order) if (status.get(b.skill.id)!.reviewDue) add({ kind: "retention", scope: b.skill.id, title: `Still remember? ${b.skill.title}`, reason: `It has been ${RETEST_DAYS} days or more since this skill was checked.` });
  const none = !record.answers.length && !Object.keys(record.visits).length && !record.startSkill;
  if (none) add({ kind: "placement", scope: course.course.id, title: "Find a starting point", reason: "A few short questions suggest where to begin. You can also start with the first lesson." });
  const fresh = order.find(b => status.get(b.skill.id)!.state === "not_assessed" && !skipped.has(b.skill.id) && b.skill.prerequisites.every(secure)) || (none ? order[start] : undefined);
  if (fresh) {
    const id = fresh.skill.id, t = fresh.skill.title;
    if (!record.visits[id]?.lesson) add({ kind: "lesson", scope: id, title: `Lesson: ${t}`, reason: fresh.skill.prerequisites.length ? "The skills before this one are ready." : "This is the first skill on the path." });
    else if (status.get(id)!.practiced < PRACTICE_BEFORE_RECHECK) add({ kind: "practice", scope: id, title: `Practice: ${t}`, reason: "You have seen the lesson. Now try it." });
    else add({ kind: "check", scope: id, title: `Skill check: ${t}`, reason: "You have practiced. The check uses new questions." });
  }
  for (const u of course.course.units) { const inUnit = order.filter(b => b.skill.unit === u.id); if (inUnit.every(b => status.get(b.skill.id)!.state === "proficient") && !record.sessions.some(s => s.type === "unit" && s.scope === u.id && s.counts)) add({ kind: "unit", scope: u.id, title: `Unit assessment: ${u.title}`, reason: "Every skill in this unit is on track." }); }
  if (!steps.length) { const c = order.find(b => b.items.some(i => i.use === "challenge" && !record.answers.some(a => a.item === i.id)) && status.get(b.skill.id)!.state === "proficient"); if (c) add({ kind: "challenge", scope: c.skill.id, title: `Challenge: ${c.skill.title}`, reason: "Optional. For learners who want something harder." }); }
  if (!steps.length) steps.push({ kind: "done", scope: course.course.id, title: "All caught up", reason: "Nothing is due today. Practice any skill you like." });
  return steps;
}
