// Checks a content package beyond its shape: unique IDs, links between parts, answer keys, and enough questions for each bank.
import { checkPicture, picturesIn } from "./pictures";
import { bundleSchema, packageSchema, type Bundle, type Course, type Item } from "./schema";

export type Issue = { level: "error" | "warning"; where: string; message: string };
export type Report = { ok: boolean; issues: Issue[]; course?: Course; source?: { author: string; organization: string; createdOn: string; license: string; notes?: string }; bundles: Bundle[]; counts: { skills: number; lessons: number; items: number } };

/** Smallest bank sizes that let the assessment engine work. */
export const MINIMUM = { guided: 2, practice: 5, checkPerForm: 5, unitPerForm: 2, placement: 2, retention: 3 } as const;

/** Works out simple arithmetic without eval. Returns null when the text is not a complete expression. */
export function arithmetic(source: string): number | null {
  const tokens = source.match(/\d+|[+\-*/()]/g) || []; let at = 0;
  const factor = (): number => { const tok = tokens[at++]; if (tok === "(") { const v = sum(); if (tokens[at++] !== ")") throw Error(); return v; } if (!/^\d+$/.test(tok || "")) throw Error(); return Number(tok); };
  const product = (): number => { let v = factor(); while (tokens[at] === "*" || tokens[at] === "/") { const op = tokens[at++], r = factor(); if (op === "/" && r === 0) throw Error(); v = op === "*" ? v * r : v / r; } return v; };
  const sum = (): number => { let v = product(); while (tokens[at] === "+" || tokens[at] === "-") { const op = tokens[at++], r = product(); v = op === "+" ? v + r : v - r; } return v; };
  try { const v = sum(); return at === tokens.length ? v : null; } catch { return null; }
}

const firstNumber = (s: string) => { const m = s.replace(/,/g, "").match(/\d+/); return m ? Number(m[0]) : null; };
function path(root: unknown, parts: PropertyKey[]): string {
  // Name the nearest thing with an id, so a content author can find the problem.
  let node = root as Record<PropertyKey, unknown>, named = ""; const rest: string[] = [];
  for (const p of parts) { node = node?.[p] as Record<PropertyKey, unknown>; const own = (node as { id?: unknown })?.id; if (typeof own === "string" && p !== "options") { named = own; rest.length = 0; } else rest.push(typeof p === "number" ? `#${p + 1}` : String(p)); }
  return [named, rest.join(" ")].filter(Boolean).join(" › ");
}

function checkItem(item: Item, bundle: Bundle, add: (level: Issue["level"], where: string, message: string) => void) {
  const known = new Set(bundle.skill.misconceptions.map(m => m.id)), codes = new Set(bundle.skill.standards.map(s => s.id));
  for (const s of item.standards) if (!codes.has(s)) add("error", item.id, `Standard ${s} is not listed on skill ${bundle.skill.id}`);
  if ((item.use === "check" || item.use === "unit") && !item.form) add("error", item.id, `A ${item.use} question needs form "A" or "B"`);
  if (item.use !== "check" && item.use !== "unit" && item.form) add("error", item.id, "Only check and unit questions have a form");
  if (item.format === "parent" && !["practice", "challenge"].includes(item.use)) add("error", item.id, "A question scored by a grown-up can only be used for practice or challenge");
  if ((item.use === "guided" || item.use === "practice") && !item.hint) add("warning", item.id, "Add a hint. Guided and practice questions show one");
  for (const m of picturesIn(item)) for (const p of checkPicture(m)) add(p.level, item.id, `Picture (${m.kind}): ${p.message}`);
  let value: number | null = null;
  if (item.format === "choice" || item.format === "picture") {
    const ids = item.options.map(o => o.id), right = item.options.find(o => o.id === item.answer);
    if (new Set(ids).size !== ids.length) add("error", item.id, "Two options have the same id");
    const texts = item.options.map(o => o.text.toLowerCase());
    if (new Set(texts).size !== texts.length) add("error", item.id, "Two options have the same text");
    if (!right) add("error", item.id, `The answer "${item.answer}" is not one of the options`);
    else { value = firstNumber(right.text); if (right.misconception) add("error", item.id, "The correct option cannot carry a misconception"); }
    for (const o of item.options) if (o.misconception && !known.has(o.misconception)) add("error", item.id, `Misconception ${o.misconception} is not listed on the skill`);
    if (item.options.length > 2 && !item.options.some(o => o.misconception)) add("warning", item.id, "No wrong option names a likely misconception");
  }
  if (item.format === "number") {
    value = item.answer;
    for (const e of item.errors) { if (!known.has(e.misconception)) add("error", item.id, `Misconception ${e.misconception} is not listed on the skill`); if (e.value === item.answer) add("error", item.id, "A listed mistake equals the correct answer"); }
  }
  if (item.format === "match") { for (const side of ["left", "right"] as const) if (new Set(item.pairs.map(p => p[side])).size !== item.pairs.length) add("error", item.id, `Two ${side} sides are the same, so the match has more than one answer`); }
  if (item.format === "order" && new Set(item.steps).size !== item.steps.length) add("error", item.id, "Two steps are the same");
  if (item.answerCheck) {
    const worked = arithmetic(item.answerCheck);
    if (worked === null) add("error", item.id, `answerCheck "${item.answerCheck}" cannot be worked out`);
    else if (value !== null && worked !== value) add("error", item.id, `The answer key says ${value}, but ${item.answerCheck} = ${worked}`);
    else if (value === null) add("warning", item.id, "answerCheck is ignored because the answer is not a number");
  } else if (item.format === "number") add("warning", item.id, "Add answerCheck so the answer key can be verified");
}

export type Existing = { items: Map<string, string>; lessons: Map<string, string>; skills: Set<string>; prompts?: Map<string, string>; /** Newest saved version of every skill, so a file with one skill is checked against the whole course. */ saved?: Bundle[]; /** Skills of other courses. */ elsewhere?: Map<string, string> };
/** The words and numbers of a question, without punctuation, so near-identical wording is caught. */
export const promptKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9×÷●]+/g, " ").trim();
/** Banks that measure learning. Their questions must not appear anywhere a child practices. */
export const TEST_USES = ["check", "unit", "placement", "retention"];

const questionKey = (i: Item) => promptKey(i.prompt) + JSON.stringify(i.model ?? "") + (i.format === "match" ? JSON.stringify(i.pairs) : i.format === "choice" || i.format === "picture" ? JSON.stringify(i.options.map(o => [o.text, o.model])) : "");

export function validatePackage(input: unknown, existing: Existing = { items: new Map(), lessons: new Map(), skills: new Set() }): Report {
  const issues: Issue[] = []; const add = (level: Issue["level"], where: string, message: string) => { issues.push({ level, where, message }); };
  const outer = packageSchema.safeParse(input), bundles: Bundle[] = [];
  if (!outer.success) for (const i of outer.error.issues) add("error", path(input, i.path) || "package", i.message);
  const raw = (input as { bundles?: unknown })?.bundles;
  if (Array.isArray(raw)) raw.forEach((b, n) => {
    const r = bundleSchema.safeParse(b);
    if (r.success) bundles.push(r.data);
    else for (const i of r.error.issues) add("error", path(b, i.path) || `bundle #${n + 1}`, i.message);
  });
  const course = outer.success ? outer.data.course : undefined;
  const units = new Set(course?.units.map(u => u.id)), skills = new Set([...existing.skills, ...bundles.map(b => b.skill.id)]);
  const seen = { skill: new Set<string>(), lesson: new Set<string>(), item: new Set<string>(), prompt: new Map<string, string>() };
  // Skills in this file replace their saved version. All other saved skills stay in the course and are checked with it.
  const incoming = new Set(bundles.map(b => b.skill.id)), stays = (existing.saved ?? []).filter(b => !incoming.has(b.skill.id));
  for (const b of stays) for (const i of b.items) seen.prompt.set(questionKey(i), i.id);
  for (const b of bundles) {
    const s = b.skill;
    if (seen.skill.has(s.id)) add("error", s.id, "Duplicate skill ID in this file"); seen.skill.add(s.id);
    const other = existing.elsewhere?.get(s.id); if (other) add("error", s.id, `Skill ID is already used by course ${other}`);
    if (course && !units.has(s.unit)) add("error", s.id, `Unit ${s.unit} is not in the course`);
    for (const p of s.prerequisites) { if (p === s.id) add("error", s.id, "A skill cannot be its own prerequisite"); else if (!skills.has(p)) add("error", s.id, `Prerequisite ${p} does not exist`); }
    for (const l of b.lessons) {
      if (seen.lesson.has(l.id)) add("error", l.id, "Duplicate lesson ID in this file"); seen.lesson.add(l.id);
      const owner = existing.lessons.get(l.id); if (owner && owner !== s.id) add("error", l.id, `Lesson ID is already used by skill ${owner}`);
      if (l.skill !== s.id) add("error", l.id, `Lesson belongs to ${l.skill} but is inside ${s.id}`);
      for (const m of picturesIn(l)) for (const p of checkPicture(m)) add(p.level, l.id, `Picture (${m.kind}): ${p.message}`);
      for (const bl of [...l.blocks, ...l.remediation]) if (bl.type === "media" && /\.(mp3|mp4)$/.test(bl.media.src) && (!bl.media.transcript || (bl.media.src.endsWith("mp4") && !bl.media.captions))) add("error", l.id, "Audio needs a transcript, and video needs captions and a transcript");
      if (!l.blocks.some(x => x.type === "model" || x.type === "builder" || (x.type === "example" && x.model) || x.type === "media")) add("warning", l.id, "The lesson has no visual example");
    }
    const count = (use: string, form?: string) => b.items.filter(i => i.use === use && (!form || i.form === form)).length;
    for (const i of b.items) {
      if (seen.item.has(i.id)) add("error", i.id, "Duplicate question ID in this file"); seen.item.add(i.id);
      const owner = existing.items.get(i.id); if (owner && owner !== s.id) add("error", i.id, `Question ID is already used by skill ${owner}`);
      const old = TEST_USES.includes(i.use) && existing.prompts?.get(promptKey(i.prompt)); if (old) add("error", i.id, `This question is already practice in the public lesson ${old}. Assessment questions must be new to the learner`);
      const key = questionKey(i);
      const twin = seen.prompt.get(key); if (twin) add("error", i.id, `Same question as ${twin}. Each bank needs its own questions`); else seen.prompt.set(key, i.id);
      checkItem(i, b, add);
    }
    for (const use of ["guided", "practice", "placement", "retention"] as const) if (count(use) < MINIMUM[use]) add("error", s.id, `Needs at least ${MINIMUM[use]} ${use} questions (has ${count(use)})`);
    for (const form of ["A", "B"] as const) { if (count("check", form) < MINIMUM.checkPerForm) add("error", s.id, `Skill check form ${form} needs at least ${MINIMUM.checkPerForm} questions (has ${count("check", form)})`); if (count("unit", form) < MINIMUM.unitPerForm) add("error", s.id, `Unit form ${form} needs at least ${MINIMUM.unitPerForm} questions (has ${count("unit", form)})`); }
    for (const use of ["check", "unit"] as const) { const mix = (f: string) => b.items.filter(i => i.use === use && i.form === f).map(i => i.difficulty).sort().join(","); if (mix("A") !== mix("B")) add("warning", s.id, `${use} forms A and B are not equal in length and difficulty (A: ${mix("A")}; B: ${mix("B")})`); }
    if (!count("challenge")) add("warning", s.id, "No challenge question");
  }
  // Prerequisites must not form a circle, in this file or together with the skills already saved.
  const needs = new Map([...stays, ...bundles].map(b => [b.skill.id, b.skill.prerequisites])), done = new Set<string>();
  const circle = (s: string, trail: string[]): string[] | null => { const at = trail.indexOf(s); if (at >= 0) return [...trail.slice(at), s]; if (done.has(s)) return null; for (const p of needs.get(s) || []) { const found = circle(p, [...trail, s]); if (found) return found; } done.add(s); return null; };
  for (const s of [...incoming, ...needs.keys()]) { const c = circle(s, []); if (c) { add("error", c[0], `Prerequisites form a circle: ${c[0]} needs ${c.slice(1).join(", which needs ")}`); break; } }
  return { ok: !issues.some(i => i.level === "error"), issues, course, source: outer.success ? outer.data.source : undefined, bundles, counts: { skills: bundles.length, lessons: bundles.reduce((n, b) => n + b.lessons.length, 0), items: bundles.reduce((n, b) => n + b.items.length, 0) } };
}
