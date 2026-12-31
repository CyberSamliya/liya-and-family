// The curriculum content schema (EK-ENG-01, Phase C). This file is the single source of truth:
// the importer, the review page and docs/curriculum JSON Schema are all generated from it.
// Learner-facing code imports only the types, so the validation library is not sent to children's devices.
import { z } from "zod";

export const SCHEMA_VERSION = "1.0";
export const GRADES = ["pre", "k", "1", "2", "3", "4", "5", "6"] as const;
export const SUBJECTS = ["Math", "Reading", "Writing", "Science", "Social Studies", "Amharic"] as const;

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, digits and single hyphens, for example g3-math-arrays").max(60);
const text = (max: number) => z.string().trim().min(1, "This field is empty").max(max)
  // Content is always shown as plain text. Refusing tags keeps pasted markup out of lessons.
  .refine(s => !/<\/?[a-z!][^>]*>/i.test(s), "Remove HTML tags. Content is plain text");
const small = z.number().int().min(1).max(12);

export const standardSchema = z.strictObject({
  id: text(40).describe("Standard code, for example 3.OA.1"),
  source: text(120).describe("Who publishes the standard, for example Ohio's Learning Standards for Mathematics"),
  version: text(20).describe("Edition or year of the standards document, for example 2017"),
});

const count = z.number().int().min(0).max(10000), name = text(16), points = z.array(z.strictObject({ at: count, label: text(3).optional() })).max(4).default([]);
const gauge = { max: count.min(1), step: count.min(1), labelEvery: z.number().int().min(1).max(10).default(1).describe("Write a number at every line (1), every second line (2), and so on"), value: count };
/** Pictures are described by numbers, not image files. The site draws them and writes the text alternative. */
export const modelSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("groups"), groups: small, each: small }),
  z.strictObject({ kind: z.literal("array"), rows: small, cols: small, splitAfterCol: z.number().int().min(1).max(11).optional() }),
  z.strictObject({ kind: z.literal("area"), rows: small, cols: small, showTiles: z.boolean().default(true), splitAfterCol: z.number().int().min(1).max(11).optional() }),
  z.strictObject({ kind: z.literal("numberline"), step: small, jumps: small }),
  z.strictObject({ kind: z.literal("bar"), parts: small, each: small.optional(), total: z.number().int().min(1).max(144).optional() }),
  z.strictObject({ kind: z.literal("clock"), hour: small, minute: z.number().int().min(0).max(59) }),
  z.strictObject({ kind: z.literal("money"), items: z.array(z.strictObject({ type: z.enum(["penny", "nickel", "dime", "quarter", "one-dollar bill", "five-dollar bill", "ten-dollar bill", "twenty-dollar bill"]), count: z.number().int().min(1).max(12) })).min(1).max(8), showAmounts: z.boolean().default(false).describe("Print what each coin or bill is worth. Leave off when that is the question") }),
  z.strictObject({ kind: z.literal("picturegraph"), title: text(60), item: text(24).describe("What is counted, in the plural, for example votes"), each: z.number().int().min(1).max(100).describe("How many one picture stands for"), shape: z.enum(["circle", "star", "square"]).default("circle"), rows: z.array(z.strictObject({ label: name, value: count })).min(2).max(6) }),
  z.strictObject({ kind: z.literal("bargraph"), title: text(60), measure: text(30).describe("What the scale counts, for example Books read"), step: z.number().int().min(1).max(100), lines: z.number().int().min(2).max(12).describe("How many steps the scale has"), bars: z.array(z.strictObject({ label: name, value: count })).min(2).max(6) }),
  z.strictObject({ kind: z.literal("lineplot"), title: text(60), unit: text(20), parts: z.union([z.literal(1), z.literal(2), z.literal(4)]).describe("Equal spaces between whole numbers"), from: z.number().int().min(0).max(100), to: z.number().int().min(1).max(100), points: z.array(z.strictObject({ at: count.describe("Counted in parts from 0. With 4 parts, 13 means 3 1/4"), count: z.number().int().min(1).max(8) })).min(1).max(16) }),
  z.strictObject({ kind: z.literal("ruler"), unit: z.enum(["inches", "centimeters"]), parts: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(10)]), length: small, start: count.default(0), end: count.describe("Counted in parts from 0, like start") }),
  z.strictObject({ kind: z.literal("beaker"), unit: z.enum(["mL", "L"]), ...gauge }),
  z.strictObject({ kind: z.literal("scale"), unit: z.enum(["g", "kg"]), ...gauge }),
  z.strictObject({ kind: z.literal("polygon"), points: z.array(z.tuple([z.number().int().min(0).max(20), z.number().int().min(0).max(20)])).min(3).max(8).describe("Corners in order, on a grid from 0 to 20. The second number grows downward"), showMarks: z.boolean().default(true).describe("Mark square corners and equal sides, and say them in the description"), sideLabels: z.array(text(10).nullable()).max(8).optional().describe("One label for each side, in the order of the corners. Use ? for a missing length") }),
  z.strictObject({ kind: z.literal("fraction"), shape: z.enum(["bar", "circle"]).default("bar"), rows: z.array(z.strictObject({ parts: small, shaded: z.number().int().min(0).max(48), label: text(12).optional() })).min(1).max(3) }),
  z.strictObject({ kind: z.literal("fractionline"), wholes: z.number().int().min(1).max(4), parts: small, labels: z.enum(["all", "wholes"]).default("wholes"), points }),
  z.strictObject({ kind: z.literal("markedline"), from: count, to: count, step: count.min(1), labels: z.enum(["all", "ends"]).default("ends"), points }),
  z.strictObject({ kind: z.literal("jumpline"), from: count, jumps: z.array(z.number().int().min(-1000).max(1000)).min(1).max(6).describe("Use negative numbers to jump back"), showStops: z.boolean().default(true), showEnd: z.boolean().default(false) }),
  z.strictObject({ kind: z.literal("areaparts"), rects: z.array(z.strictObject({ x: z.number().int().min(0).max(11), y: z.number().int().min(0).max(11), w: small, h: small })).min(2).max(4), showTiles: z.boolean().default(true), showSplit: z.boolean().default(true), showLengths: z.boolean().default(true) }),
  z.strictObject({ kind: z.literal("facttable"), op: z.enum(["times", "plus"]), rowFrom: z.number().int().min(0).max(12), rowTo: z.number().int().min(0).max(12), colFrom: z.number().int().min(0).max(12), colTo: z.number().int().min(0).max(12), hide: z.array(z.tuple([z.number().int(), z.number().int()])).max(12).default([]).describe("Cells to leave out, as [row, column]"), shadeRows: z.array(z.number().int()).max(4).default([]), shadeCols: z.array(z.number().int()).max(4).default([]) }),
]);

export const mediaSchema = z.strictObject({
  src: z.string().regex(/^assets\/curriculum\/[a-z0-9/_-]+\.(svg|webp|png|mp3|mp4|vtt)$/, "Media must be a file under assets/curriculum/"),
  alt: text(300), creator: text(120), license: text(120),
  captions: z.string().max(200).optional().describe("Captions file (.vtt). Required for video"),
  transcript: z.string().max(5000).optional().describe("Required for audio and video"),
});

export const blockSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("text"), heading: text(80).optional(), text: text(900) }),
  z.strictObject({ type: z.literal("model"), model: modelSchema, caption: text(300) }),
  z.strictObject({ type: z.literal("example"), problem: text(300), steps: z.array(text(300)).min(1).max(8), model: modelSchema.optional() }),
  z.strictObject({ type: z.literal("builder"), prompt: text(300), kind: z.enum(["groups", "array"]), rows: small, cols: small }).describe("An interactive model the learner builds"),
  z.strictObject({ type: z.literal("media"), media: mediaSchema }),
]);

export const USES = ["guided", "practice", "check", "unit", "placement", "retention", "challenge"] as const;
const option = z.strictObject({ id: z.string().regex(/^[a-f]$/), text: text(200), model: modelSchema.optional(), misconception: id.optional() });
const itemBase = {
  id, version: z.number().int().min(1).default(1),
  use: z.enum(USES).describe("Which bank the question belongs to. A question is never in two banks"),
  form: z.enum(["A", "B"]).optional().describe("Required for check and unit questions. A and B are alternate forms"),
  standards: z.array(text(40)).min(1),
  difficulty: z.number().int().min(1).max(3).describe("1 = direct, 2 = applied, 3 = reasoning"),
  prompt: text(500), model: modelSchema.optional(),
  hint: text(300).optional(), explanation: text(500),
  answerCheck: z.string().max(60).regex(/^[0-9+\-*/() ]+$/, "Use digits and + - * / ( ) only").optional()
    .describe("Arithmetic that must equal the answer, for example 4*3. The importer works it out and refuses a wrong answer key"),
  readAloud: text(600).optional().describe("What the voice says, when the prompt has symbols that read badly"),
  accessibilityNote: text(300).optional(),
};
export const itemSchema = z.discriminatedUnion("format", [
  z.strictObject({ ...itemBase, format: z.literal("choice"), options: z.array(option).min(2).max(6), answer: z.string() }),
  z.strictObject({ ...itemBase, format: z.literal("picture"), options: z.array(option.required({ model: true })).min(2).max(4), answer: z.string() }),
  z.strictObject({ ...itemBase, format: z.literal("number"), answer: z.number().int().min(0).max(100000), unit: text(30).optional(),
    errors: z.array(z.strictObject({ value: z.number().int(), misconception: id })).max(6).default([]).describe("Wrong answers that point to a known misconception") }),
  z.strictObject({ ...itemBase, format: z.literal("match"), pairs: z.array(z.strictObject({ left: text(80), right: text(80) })).min(2).max(5) }),
  z.strictObject({ ...itemBase, format: z.literal("order"), steps: z.array(text(160)).min(3).max(6).describe("In the correct order. The site shuffles them") }),
  z.strictObject({ ...itemBase, format: z.literal("build"), kind: z.enum(["groups", "array"]), rows: small, cols: small }),
  z.strictObject({ ...itemBase, format: z.literal("short"), accept: z.array(text(60)).min(1).max(10).describe("Accepted answers. Capital letters and extra spaces are ignored") }),
  z.strictObject({ ...itemBase, format: z.literal("parent"), rubric: z.array(text(200)).min(1).max(5).describe("A grown-up reads the answer and uses this rubric. Never scored automatically, never counts toward a skill level") }),
]);

export const skillSchema = z.strictObject({
  id, unit: id, order: z.number().int().min(1),
  title: text(80), childGoal: text(160).describe("Starts with I can"),
  description: text(400), standards: z.array(standardSchema).min(1),
  prerequisites: z.array(id).max(6).default([]),
  misconceptions: z.array(z.strictObject({ id, description: text(200), response: text(400).describe("What the learner is told when this mistake appears") })).min(1).max(8),
});

export const lessonSchema = z.strictObject({
  id, skill: id, legacyLessonId: z.string().max(40).optional().describe("The existing Ewket Kids lesson this builds on, for example 3-math-2"),
  title: text(100), objectives: z.array(text(200)).min(1).max(5), estimatedMinutes: z.number().int().min(3).max(60),
  blocks: z.array(blockSchema).min(2).max(16).describe("The main explanation"),
  remediation: z.array(blockSchema).min(1).max(10).describe("A different explanation, shown when the learner struggles"),
  enrichment: text(600), parentGuidance: text(700), offscreenActivity: text(500),
  printable: z.strictObject({ instructions: text(300) }),
  narration: z.strictObject({ script: text(1500).describe("What the voice reads for this lesson") }),
  accessibilityNotes: text(400),
});

export const bundleSchema = z.strictObject({ skill: skillSchema, lessons: z.array(lessonSchema).min(1).max(6), items: z.array(itemSchema).min(1).max(200) });

export const courseSchema = z.strictObject({
  id, grade: z.enum(GRADES), subject: z.enum(SUBJECTS), title: text(100), description: text(400),
  units: z.array(z.strictObject({ id, title: text(80), description: text(300), order: z.number().int().min(1) })).min(1),
});

export const packageSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION), kind: z.literal("ewket-curriculum"),
  source: z.strictObject({ author: text(120), organization: text(120), createdOn: z.iso.date(), license: text(200), notes: text(1000).optional() }),
  course: courseSchema, bundles: z.array(z.unknown()).min(1).max(40).describe("One bundle per skill: the skill, its lessons and all its questions"),
});
/** The same package with every bundle checked. Used for the published JSON Schema. */
export const fullPackageSchema = packageSchema.extend({ bundles: z.array(bundleSchema).min(1).max(40) });

export type Standard = z.infer<typeof standardSchema>;
export type Model = z.infer<typeof modelSchema>;
export type Block = z.infer<typeof blockSchema>;
export type Item = z.infer<typeof itemSchema>;
export type ItemUse = (typeof USES)[number];
export type Skill = z.infer<typeof skillSchema>;
export type SkillLesson = z.infer<typeof lessonSchema>;
export type Bundle = z.infer<typeof bundleSchema>;
export type Course = z.infer<typeof courseSchema>;
export type Package = z.infer<typeof fullPackageSchema>;

/** Where a skill bundle is on the way to children. */
export const STATUSES = ["draft", "validated", "in_review", "approved", "staging", "production"] as const;
export type Status = (typeof STATUSES)[number];
export type PublishedBundle = Bundle & { version: number; status: Status };
/** What the site downloads: assets/curriculum/<course>.json */
export type PublishedCourse = { schemaVersion: string; channel: "staging" | "production"; builtOn: string; course: Course; bundles: PublishedBundle[] };
