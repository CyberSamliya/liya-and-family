// Pictures for time, money, measuring, graphs, fractions and shapes: what each one says in words, and the checks
// that stop an author from describing something that cannot be drawn or read correctly.
// The words give a listener what a child can see, never the answer (a clock says where the hands point, not the time).
import type { Model } from "./schema";

export type PictureModel = Exclude<Model, { kind: "groups" | "array" | "area" | "numberline" | "bar" }>;
export type PictureIssue = { level: "error" | "warning"; message: string };
export type Point = readonly [number, number];

const PLURAL: Record<string, string> = { penny: "pennies" };
export const many = (n: number, one: string) => `${n} ${n === 1 ? one : PLURAL[one] ?? `${one}s`}`;
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
export const COINS = { penny: 1, nickel: 5, dime: 10, quarter: 25, "one-dollar bill": 100, "five-dollar bill": 500, "ten-dollar bill": 1000, "twenty-dollar bill": 2000 } as const;
const PARTS = ["", "whole", "half", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];
/** "3 fourths". Used by the voice, which reads 3/4 badly. */
export const fractionWords = (top: number, bottom: number) => (bottom < 1 || bottom > 12 ? `${top} over ${bottom}` : `${top} ${top === 1 ? PARTS[bottom] : bottom === 2 ? "halves" : `${PARTS[bottom]}s`}`);
/** 13 fourths is written 3 1/4. */
export const mixed = (n: number, parts: number) => { const whole = Math.floor(n / parts), rest = n % parts; if (!rest) return `${whole}`; let a = rest, b = parts; while (b) [a, b] = [b, a % b]; return `${whole ? `${whole} ` : ""}${rest / a}/${parts / a}`; };

/** A graph label on one line, or two when it is long. */
export const textWidth = (s: string, size: number) => [...s].reduce((n, c) => n + (/[MW@%]/.test(c) ? 0.94 : /[A-Zmw]/.test(c) ? 0.74 : /[ijltfrI.,' ]/.test(c) ? 0.34 : 0.57), 0) * size;
export const LABEL_ROOM = 94;
export function labelLines(s: string): string[] { if (textWidth(s, 13) <= LABEL_ROOM || !s.includes(" ")) return [s]; const gaps = [...s].flatMap((c, i) => (c === " " ? [i] : [])), cut = gaps.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a)); return [s.slice(0, cut), s.slice(cut + 1)]; }

// ---- Shapes ----------------------------------------------------------------
export type Side = { length: number; group: number };
export function shapeFacts(points: readonly Point[]) {
  const n = points.length, v = points.map((p, i) => { const q = points[(i + 1) % n]; return [q[0] - p[0], q[1] - p[1]] as const; }), len = v.map(([x, y]) => Math.hypot(x, y));
  // Sides within 2% are the same length to the eye, and get the same small marks.
  const sides: Side[] = []; const lead: number[] = []; for (const l of len) { let g = lead.findIndex(x => Math.abs(x - l) <= 0.02 * Math.max(x, l)); if (g < 0) g = lead.push(l) - 1; sides.push({ length: l, group: g }); }
  const angle = points.map((_, i) => { const a = v[(i + n - 1) % n], b = v[i]; return (Math.acos(Math.max(-1, Math.min(1, -(a[0] * b[0] + a[1] * b[1]) / (len[(i + n - 1) % n] * len[i])))) * 180) / Math.PI; });
  const square = points.map((_, i) => { const a = v[(i + n - 1) % n], b = v[i]; return a[0] * b[0] + a[1] * b[1] === 0; });
  const parallel: [number, number][] = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (v[i][0] * v[j][1] === v[i][1] * v[j][0]) parallel.push([i, j]);
  return { sides, angle, square, parallel, v, len };
}
const cross = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const between = (a: Point, b: Point, c: Point) => Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1]);
function meet(a: Point, b: Point, c: Point, d: Point) { const s = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)].map(Math.sign); return (s[0] !== s[1] && s[2] !== s[3]) || (!s[0] && between(a, b, c)) || (!s[1] && between(a, b, d)) || (!s[2] && between(c, d, a)) || (!s[3] && between(c, d, b)); }

/** Walks around a shape made of rectangles. Null when they overlap, do not join along a side, or leave a hole. */
export function outline(rects: readonly { x: number; y: number; w: number; h: number }[]): Point[] | null {
  const cells = new Set<string>(); for (const r of rects) for (let x = r.x; x < r.x + r.w; x++) for (let y = r.y; y < r.y + r.h; y++) { const k = `${x},${y}`; if (cells.has(k)) return null; cells.add(k); }
  const next = new Map<string, Point>(); let edges = 0; const edge = (a: Point, b: Point) => { edges++; if (next.has(`${a}`)) return false; next.set(`${a}`, b); return true; };
  for (const k of cells) { const [x, y] = k.split(",").map(Number); if ((!cells.has(`${x},${y - 1}`) && !edge([x, y], [x + 1, y])) || (!cells.has(`${x + 1},${y}`) && !edge([x + 1, y], [x + 1, y + 1])) || (!cells.has(`${x},${y + 1}`) && !edge([x + 1, y + 1], [x, y + 1])) || (!cells.has(`${x - 1},${y}`) && !edge([x, y + 1], [x, y]))) return null; }
  const start = [...next.keys()].map(k => k.split(",").map(Number) as unknown as Point).sort((a, b) => a[1] - b[1] || a[0] - b[0])[0], walk: Point[] = []; let at = start;
  do { walk.push(at); at = next.get(`${at}`)!; } while (`${at}` !== `${start}`);
  if (walk.length !== edges) return null;
  return walk.filter((p, i) => cross(walk[(i + walk.length - 1) % walk.length], p, walk[(i + 1) % walk.length]) !== 0);
}
export const cellShaded = (m: Extract<Model, { kind: "facttable" }>, r: number, c: number) => m.shadeRows.includes(r) || m.shadeCols.includes(c);
export const cellHidden = (m: Extract<Model, { kind: "facttable" }>, r: number, c: number) => m.hide.some(([a, b]) => a === r && b === c);

// ---- Words -----------------------------------------------------------------
const mark = (n: number, step: number, every: number, unit: string) => { const big = step * every, low = Math.floor(n / big) * big, over = (n - low) / step; return !over ? `exactly at the ${low} ${unit} line` : Number.isInteger(over) ? `${many(over, "small line")} above ${many(low, unit)}` : over < 1 ? `halfway between the ${low} ${unit} line and the next small line` : `halfway between small lines ${Math.floor(over)} and ${Math.ceil(over)} above ${many(low, unit)}`; };
const onRuler = (n: number, parts: number, unit: string) => { const w = Math.floor(n / parts), r = n % parts; return r ? `${many(r, "small mark")} past ${w} ${unit}` : `at ${w} ${unit}`; };
export function describePicture(m: PictureModel): string {
  switch (m.kind) {
    case "clock": { const big = Math.floor(m.minute / 5) || 12, small = m.minute % 5; return `A clock. The short hour hand points ${m.minute ? `between ${m.hour} and ${(m.hour % 12) + 1}` : `at ${m.hour}`}. The long minute hand points ${small ? `${many(small, "small mark")} past the ${big}` : `at the ${big}`}.`; }
    case "money": return `Money: ${list(m.items.map(i => many(i.count, i.type)))}.${m.showAmounts ? ` ${m.items.map(i => `Each ${i.type} is ${COINS[i.type] < 100 ? many(COINS[i.type], "cent") : many(COINS[i.type] / 100, "dollar")}`).join(". ")}.` : ""}`;
    case "picturegraph": return `Picture graph: ${m.title}. Each ${m.shape} stands for ${m.each} ${m.item}. ${m.rows.map(r => { const whole = Math.floor(r.value / m.each), half = r.value % m.each; return `${r.label}: ${half ? (whole ? `${whole} and a half ${m.shape}s` : `half a ${m.shape}`) : many(whole, m.shape)}`; }).join(". ")}.`;
    case "bargraph": return `Bar graph: ${m.title}. The scale shows ${m.measure} and counts by ${m.step}, from 0 to ${m.step * m.lines}. ${m.bars.map(b => { const at = b.value / m.step; return `${b.label}: the bar ${!b.value ? "is empty" : Number.isInteger(at) ? `ends at the ${b.value} line` : `ends halfway between ${Math.floor(at) * m.step} and ${Math.ceil(at) * m.step}`}`; }).join(". ")}.`;
    case "lineplot": return `Line plot: ${m.title}. The line goes from ${m.from} to ${m.to} ${m.unit}${m.parts > 1 ? `, with ${m.parts} equal spaces between whole numbers` : ""}. ${[...m.points].sort((a, b) => a.at - b.at).map(p => `Above ${mixed(p.at, m.parts)}: ${many(p.count, "X mark")}`).join(". ")}.`;
    case "ruler": return `A ruler marked in ${m.unit}, with ${m.parts > 1 ? `${m.parts} equal spaces` : "no smaller marks"} between whole numbers. A strip starts ${onRuler(m.start, m.parts, m.unit)} and ends ${onRuler(m.end, m.parts, m.unit)}.`;
    case "beaker": return `A measuring cup marked in ${m.unit === "mL" ? "milliliters" : "liters"}. The lines go up by ${m.step}. The water is ${mark(m.value, m.step, m.labelEvery, m.unit === "mL" ? "milliliter" : "liter")}.`;
    case "scale": return `A scale marked in ${m.unit === "g" ? "grams" : "kilograms"}, from 0 to ${m.max}. The lines go up by ${m.step}. The needle is ${mark(m.value, m.step, m.labelEvery, m.unit === "g" ? "gram" : "kilogram").replace("above", "past")}.`;
    case "polygon": {
      const f = shapeFacts(m.points), n = m.points.length, corners = f.square.filter(Boolean).length, sizes = new Map<number, number>(); f.sides.forEach(s => sizes.set(s.group, (sizes.get(s.group) || 0) + 1));
      const same = [...sizes.values()].filter(x => x > 1), labels = m.sideLabels?.some(Boolean) ? ` Side labels in order: ${m.sideLabels.map(l => (l === "?" ? "not known" : l || "no label")).join(", ")}.` : "";
      return `A closed shape with ${n} straight sides and ${n} corners.${m.showMarks ? ` ${corners === n ? "All corners are square corners" : corners === 1 ? "1 corner is a square corner" : `${corners || "No"} corners are square corners`}. ${same.length === 1 && same[0] === n ? "All sides are the same length" : same.length ? `Sides with matching lengths: ${same.map(x => `a set of ${x}`).join(" and ")}` : "All sides have different lengths"}. ${f.parallel.length ? `${many(f.parallel.length, "pair")} of sides ${f.parallel.length === 1 ? "is" : "are"} parallel` : "No two sides are parallel"}.` : ""}${labels}`;
    }
    case "fraction": return `${m.rows.length > 1 ? `${m.rows.length} ${m.shape === "bar" ? "sets of bars" : "sets of circles"}, all with wholes of the same size. ` : ""}${m.rows.map((r, i) => { const wholes = Math.max(1, Math.ceil(r.shaded / r.parts)); return `${m.rows.length > 1 ? `Set ${i + 1}${r.label ? `, ${r.label}` : ""}: ` : r.label ? `${r.label}: ` : ""}${many(wholes, m.shape)}, ${wholes > 1 ? "each " : ""}cut into ${many(r.parts, "equal part")}, with ${many(r.shaded, "part")} colored`; }).join(". ")}.`;
    case "markedline": return `A number line from ${m.from} to ${m.to}. The marks go up by ${m.step}.${m.points.length ? ` ${m.points.map((p, i) => { const n = (p.at - m.from) / m.step; return `Point${p.label ? ` ${p.label}` : m.points.length > 1 ? ` ${i + 1}` : ""} is ${n ? `${many(n, "mark")} after ${m.from}` : `at ${m.from}`}`; }).join(". ")}.` : ""}`;
    case "jumpline": { let at = m.from; const back = m.jumps[0] < 0; const stops = m.jumps.map((j, i) => { at += j; const last = i === m.jumps.length - 1; return `${back ? "back" : "forward"} ${Math.abs(j)}${(last ? m.showEnd : m.showStops) ? ` to ${at}` : ""}`; }); return `An open number line, not drawn to scale. Start at ${m.from}. Jump ${stops.join(", then ")}.${m.showEnd ? "" : " The end number is not shown."}`; }
    case "fractionline": return `A number line from 0 to ${m.wholes}. ${m.parts > 1 ? `Each whole is cut into ${m.parts} equal spaces.` : "There are no marks between whole numbers."}${m.labels === "all" ? " Every mark has a label." : " Only whole numbers have labels."}${m.points.length ? ` ${m.points.map((p, i) => `Point${p.label ? ` ${p.label}` : m.points.length > 1 ? ` ${i + 1}` : ""} is ${p.at ? `${many(p.at, "mark")} after 0` : "at 0"}`).join(". ")}.` : ""}`;
    case "areaparts": {
      if (m.showSplit) return `A shape made of ${m.rects.length} rectangles that join${m.showTiles ? ", covered with squares" : ""}: ${list(m.rects.map(r => (m.showTiles ? `${many(r.h, "row")} of ${many(r.w, "square")}` : `one ${r.h} tall and ${r.w} wide`)))}.`;
      const p = outline(m.rects) ?? [], f = shapeFacts(p); return `A shape with ${p.length} sides and only square corners${m.showTiles ? ", covered with squares" : ""}. Starting at the top left and going around: ${f.v.map(([x, y], i) => `${x > 0 ? "right" : x < 0 ? "left" : y > 0 ? "down" : "up"} ${f.len[i]}`).join(", ")}.`;
    }
    case "facttable": { const h = m.hide.length, s = [...m.shadeRows.map(r => `row ${r}`), ...m.shadeCols.map(c => `column ${c}`)]; return `${m.op === "times" ? "A multiplication" : "An addition"} table with rows ${m.rowFrom} to ${m.rowTo} and columns ${m.colFrom} to ${m.colTo}.${s.length ? ` Colored: ${list(s)}.` : ""}${h ? ` Not shown: ${list(m.hide.map(([r, c]) => `row ${r}, column ${c}`))}.` : ""}`; }
  }
}

// ---- Checks ----------------------------------------------------------------
export function checkPicture(m: Model): PictureIssue[] {
  const out: PictureIssue[] = [], error = (message: string) => { out.push({ level: "error", message }); }, warn = (message: string) => { out.push({ level: "warning", message }); };
  const unique = (a: (string | number)[], what: string) => { if (new Set(a.map(x => String(x).toLowerCase())).size !== a.length) error(`Two ${what} are the same`); };
  const fits = (labels: string[]) => { for (const l of labels) if (labelLines(l).some(x => textWidth(x, 13) > LABEL_ROOM)) error(`The label "${l}" is too wide for the graph. Use a shorter one`); };
  switch (m.kind) {
    case "money": unique(m.items.map(i => i.type), "kinds of coin or bill"); if (m.items.reduce((n, i) => n + i.count, 0) > 20) error("Show 20 coins and bills or fewer, so a child can count them"); break;
    case "picturegraph": unique(m.rows.map(r => r.label), "row labels"); fits(m.rows.map(r => r.label)); for (const r of m.rows) { if (r.value % m.each && (m.each % 2 || r.value % (m.each / 2))) error(`${r.label} (${r.value}) cannot be shown with whole or half pictures worth ${m.each}`); if (r.value / m.each > 10) error(`${r.label} needs more than 10 pictures. Use a larger "each"`); } break;
    case "bargraph": unique(m.bars.map(b => b.label), "bar labels"); fits(m.bars.map(b => b.label)); for (const b of m.bars) { if (b.value > m.step * m.lines) error(`${b.label} (${b.value}) goes past the end of the scale (${m.step * m.lines})`); if ((b.value * 2) % m.step) error(`${b.label} (${b.value}) does not end on a line or halfway between lines, so it cannot be read`); } break;
    case "lineplot": if (m.to <= m.from) { error("The line must end after it starts"); break; } if ((m.to - m.from) * m.parts > 24) error("Too many marks to read. Use a shorter line"); unique(m.points.map(p => p.at), "points"); for (const p of m.points) if (p.at < m.from * m.parts || p.at > m.to * m.parts) error(`The point at ${mixed(p.at, m.parts)} is not on the line`); break;
    case "ruler": if (m.end <= m.start) error("The strip must end after it starts"); if (m.end > m.length * m.parts) error("The strip goes past the end of the ruler"); if (m.unit === "inches" && m.parts === 10) error("Inch rulers use 1, 2 or 4 parts"); if (m.unit === "centimeters" && m.parts === 4) error("Centimeter rulers use 1, 2 or 10 parts"); if (m.start) warn("The strip does not start at 0. Make sure that is on purpose"); break;
    case "beaker": case "scale": { const lines = m.max / m.step; if (!Number.isInteger(lines)) error("The largest number must be a whole number of steps"); else { if (lines > 20) error("Too many lines to read. Use a larger step"); if (lines % m.labelEvery) error("The top line must have a number. Change labelEvery"); if (lines / m.labelEvery > 10) error("Too many numbers to read. Raise labelEvery"); } if (m.value > m.max) error("The value is past the end of the scale"); if ((m.value * 2) % m.step) error("The value is not on a line or halfway between lines, so it cannot be read"); break; }
    case "polygon": {
      const p = m.points, n = p.length; if (m.sideLabels && m.sideLabels.length !== n) error(`The shape has ${n} sides but ${m.sideLabels.length} side labels`);
      if (p.some((a, i) => cross(p[(i + n - 1) % n], a, p[(i + 1) % n]) === 0)) { error("Three corners in a row make a straight line, or two corners are the same"); break; }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if ((j + 1) % n !== i && j !== i + 1 && meet(p[i], p[i + 1], p[j], p[(j + 1) % n])) { error("The sides cross each other"); return out; }
      const f = shapeFacts(p);
      if (f.angle.some((a, i) => !f.square[i] && Math.abs(a - 90) < 6)) warn("A corner looks square but is not. Move a point");
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const gap = Math.abs(f.len[i] - f.len[j]) / Math.max(f.len[i], f.len[j]); if (f.sides[i].group !== f.sides[j].group && gap < 0.07) { warn("Two sides look the same length but are not. Move a point"); i = n; break; } }
      const scale = (m.sideLabels ?? []).slice(0, n).flatMap((l, i) => { const v = l && /^\d+(\.\d+)?\b/.exec(l); return v ? [Number(v[0]) / f.len[i]] : []; });
      if (scale.length > 1 && Math.max(...scale) > Math.min(...scale) * 1.1) warn("The side labels do not match how long the sides are drawn");
      break;
    }
    case "markedline": { const marks = (m.to - m.from) / m.step; if (marks <= 0 || !Number.isInteger(marks)) { error("The line must hold a whole number of steps"); break; } if (marks > 20) error("Too many marks to read. Use a larger step"); for (const p of m.points) if (p.at < m.from || p.at > m.to || (p.at - m.from) % m.step) error(`The point at ${p.at} is not on a mark`); unique(m.points.map(p => p.at), "points"); if (m.points.length > 1) unique(m.points.map(p => p.label ?? ""), "point labels"); break; }
    case "jumpline": if (m.jumps.some(j => j === 0)) error("A jump cannot be 0"); else if (new Set(m.jumps.map(Math.sign)).size > 1) error("All jumps must go the same way"); if (m.from + m.jumps.reduce((a, b) => a + b, 0) < 0) error("The jumps go below 0"); break;
    case "fractionline": if (m.wholes * m.parts > 24) error("Too many marks to read. Use fewer wholes or parts"); if (m.labels === "all" && m.wholes * m.parts > 12) error("Too many labels to read. Label only whole numbers"); for (const p of m.points) if (p.at > m.wholes * m.parts) error("A point is past the end of the line"); unique(m.points.map(p => p.at), "points"); if (m.points.length > 1) unique(m.points.map(p => p.label ?? ""), "point labels"); break;
    case "fraction": for (const r of m.rows) if (r.shaded > r.parts * 4) error("Show 4 wholes or fewer"); break;
    case "areaparts": if (!m.showTiles && !m.showLengths) error("Show the squares or the side lengths, so the size can be found"); if (!outline(m.rects)) error("The rectangles must share a side, without overlapping or leaving a hole"); else if (Math.max(...m.rects.map(r => r.x + r.w)) - Math.min(...m.rects.map(r => r.x)) > 12 || Math.max(...m.rects.map(r => r.y + r.h)) - Math.min(...m.rects.map(r => r.y)) > 12) error("The whole shape must fit in 12 by 12 squares"); else if (m.showLengths) { const p = outline(m.rects)!, f = shapeFacts(p), at = p.map((q, i) => [q[0] + f.v[i][0] / 2 + (f.v[i][1] / f.len[i]) * 0.55, q[1] + f.v[i][1] / 2 - (f.v[i][0] / f.len[i]) * 0.55]); if (at.some((a, i) => at.some((b, j) => j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.7))) error("Two side lengths land on the same spot. Make the gap wider, or hide the lengths"); } break;
    case "facttable": { const inside = (r: number, c: number) => r >= m.rowFrom && r <= m.rowTo && c >= m.colFrom && c <= m.colTo; if (m.rowTo < m.rowFrom || m.colTo < m.colFrom) error("The table must end after it starts"); else if (m.rowTo - m.rowFrom > 10 || m.colTo - m.colFrom > 10) error("Show 11 rows and 11 columns or fewer"); if (m.hide.some(([r, c]) => !inside(r, c)) || m.shadeRows.some(r => !inside(r, m.colFrom)) || m.shadeCols.some(c => !inside(m.rowFrom, c))) error("A hidden or colored part is not in the table"); break; }
  }
  return out;
}
/** Every picture inside a lesson or question, wherever it is. */
export function picturesIn(value: unknown): Model[] {
  if (Array.isArray(value)) return value.flatMap(picturesIn);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) => (k === "model" && v && typeof v === "object" ? [v as Model] : picturesIn(v)));
}
