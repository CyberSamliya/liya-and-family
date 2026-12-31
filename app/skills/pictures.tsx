"use client";
// Draws the pictures for time, money, measuring, graphs, fractions and shapes from their numbers.
// Color is only decoration. Patterns, marks, position and the text description carry the meaning, also on a black and white printout.
import { useId } from "react";
import { cellHidden, cellShaded, COINS, labelLines, outline, shapeFacts, textWidth, type PictureModel, type Point } from "@/lib/curriculum/pictures";

const PURPLE = "#61218b", LEAF = "#17685f", CLAY = "#b4552d", INK = "#351053", SOFT = "#f3e9fb", SAND = "#fff2d6", GRID = "#b9a6c6", WATER = "#bfe0ea";
type Drawing = { w: number; h: number; body: React.ReactNode };
type Of<K extends PictureModel["kind"]> = Extract<PictureModel, { kind: K }>;
const range = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i);
function T({ x, y, children, size = 14, at = "middle", bold = false, fill = INK }: { x: number; y: number; children: React.ReactNode; size?: number; at?: "start" | "middle" | "end"; bold?: boolean; fill?: string }) { return <text x={x} y={y} textAnchor={at} fontSize={size} fontWeight={bold ? 700 : 400} fill={fill} fontFamily="Arial, sans-serif">{children}</text>; }
/** A long title runs over two lines rather than off the picture. */
function Title({ x, y, text, fit = 34 }: { x: number; y: number; text: string; fit?: number }) { if (text.length <= fit) return <T x={x} y={y + 9} size={15} bold>{text}</T>; const cut = text.lastIndexOf(" ", Math.ceil(text.length / 2) + 4); return <><T x={x} y={y} size={15} bold>{text.slice(0, cut)}</T><T x={x} y={y + 18} size={15} bold>{text.slice(cut + 1)}</T></>; }
const RowName = ({ x, y, text }: { x: number; y: number; text: string }) => <>{labelLines(text).map((l, i, all) => <T key={i} x={x} y={y + 5 + (i - (all.length - 1) / 2) * 13} at="end" size={13}>{l}</T>)}</>;
const Frac = ({ x, y, top, bottom, size = 13 }: { x: number; y: number; top: number; bottom: number; size?: number }) => <g><T x={x} y={y} size={size}>{top}</T><path d={`M${x - 8} ${y + 4}h16`} stroke={INK} strokeWidth="1.5" /><T x={x} y={y + size + 5} size={size}>{bottom}</T></g>;
const turn = (cx: number, cy: number, r: number, deg: number): Point => { const a = ((deg - 90) * Math.PI) / 180; return [Math.round((cx + r * Math.cos(a)) * 100) / 100, Math.round((cy + r * Math.sin(a)) * 100) / 100]; };
const Dot = ({ x, y, label }: { x: number; y: number; label?: string }) => <g><circle cx={x} cy={y} r="7" fill={PURPLE} stroke="#fff" strokeWidth="1.5" />{label && <T x={x} y={y - 13} size={17} bold fill={PURPLE}>{label}</T>}</g>;

function clock(m: Of<"clock">): Drawing {
  const hand = (deg: number, r: number, width: number, color: string) => { const [x, y] = turn(110, 110, r, deg), [bx, by] = turn(110, 110, -14, deg); return <path d={`M${bx} ${by}L${x} ${y}`} stroke={color} strokeWidth={width} strokeLinecap="round" />; };
  return { w: 220, h: 220, body: <><circle cx="110" cy="110" r="104" fill="#fff" stroke={INK} strokeWidth="4" />{range(60).map(i => { const [a, b] = turn(110, 110, 99, i * 6), [c, d] = turn(110, 110, i % 5 ? 93 : 87, i * 6); return <path key={i} d={`M${a} ${b}L${c} ${d}`} stroke={INK} strokeWidth={i % 5 ? 1.5 : 3.5} />; })}{range(12).map(i => { const [x, y] = turn(110, 110, 73, (i + 1) * 30); return <T key={i} x={x} y={y + 6.5} size={18} bold>{i + 1}</T>; })}{hand((m.hour % 12) * 30 + m.minute / 2, 47, 8, CLAY)}{hand(m.minute * 6, 82, 4, INK)}<circle cx="110" cy="110" r="6" fill={INK} /></> };
}

const FACE = { penny: [17, "#e9b48f"], nickel: [20, "#dcdce2"], dime: [15, "#dcdce2"], quarter: [24, "#dcdce2"] } as const;
function money(m: Of<"money">): Drawing {
  // One row for each kind. Coins are plain circles in true size order, with their name below, so nobody has to know them by color.
  let y = 6; const rows = m.items.map(i => {
    const cents = COINS[i.type], worth = cents < 100 ? `${cents}¢` : `$${cents / 100}`; let top = y; const items: React.ReactNode[] = [];
    if (i.type === "penny" || i.type === "nickel" || i.type === "dime" || i.type === "quarter") {
      const [r, fill] = FACE[i.type], step = r * 2 + 6, across = Math.floor(296 / step); for (let n = 0; n < i.count; n++) { const x = 6 + r + (n % across) * step, cy = top + r + Math.floor(n / across) * step; items.push(<g key={n}><circle cx={x} cy={cy} r={r} fill={fill} stroke={INK} strokeWidth="2" /><circle cx={x} cy={cy} r={r - 4} fill="none" stroke={INK} strokeWidth="0.8" /><T x={x} y={cy + 5} size={m.showAmounts ? (r < 18 ? 12 : 13) : 14} bold>{m.showAmounts ? worth : i.type[0].toUpperCase()}</T></g>); }
      top += Math.ceil(i.count / across) * step;
    } else { const word = i.type.split("-")[0]; for (let n = 0; n < i.count; n++) { const x = 6 + (n % 4) * 74, by = top + Math.floor(n / 4) * 40; items.push(<g key={n}><rect x={x} y={by} width="68" height="34" rx="3" fill="#dcecdf" stroke={LEAF} strokeWidth="2" /><rect x={x + 4} y={by + 4} width="60" height="26" fill="none" stroke={LEAF} strokeWidth="0.8" /><T x={x + 34} y={by + 22} size={m.showAmounts ? 16 : 13} bold>{m.showAmounts ? worth : word.toUpperCase()}</T></g>); } top += Math.ceil(i.count / 4) * 40; }
    const name = <T x={6} y={top + 11} size={14} at="start">{i.count === 1 ? i.type : i.type === "penny" ? "pennies" : `${i.type}s`}</T>; y = top + 24; return <g key={i.type}>{items}{name}</g>;
  });
  return { w: 306, h: y, body: rows };
}

const STAR = range(10).map(i => turn(0, 0, i % 2 ? 4.2 : 10, i * 36).join(",")).join(" ");
function picturegraph(m: Of<"picturegraph">, id: string): Drawing {
  const left = 108, shape = (key: string, x: number, y: number, half = false) => <g key={key} transform={`translate(${x} ${y})`} clipPath={half ? `url(#${id}h)` : undefined}>{m.shape === "circle" ? <circle r="8.5" fill={PURPLE} /> : m.shape === "star" ? <polygon points={STAR} fill={PURPLE} /> : <rect x="-8" y="-8" width="16" height="16" fill={PURPLE} />}</g>;
  const end = 40 + m.rows.length * 30;
  return { w: 320, h: end + 34, body: <><clipPath id={`${id}h`}><rect x="-11" y="-11" width="11" height="22" /></clipPath><Title x={160} y={14} text={m.title} />{m.rows.map((r, i) => { const whole = Math.floor(r.value / m.each), half = !!(r.value % m.each), y = 55 + i * 30; return <g key={r.label}><path d={`M4 ${y - 15}h312`} stroke={GRID} /><RowName x={left - 10} y={y} text={r.label} />{range(whole).map(n => shape(`${n}`, left + 11 + n * 20.5, y))}{half && shape("half", left + 11 + whole * 20.5, y, true)}</g>; })}<path d={`M4 ${end}h312M${left} 40V${end}`} stroke={INK} strokeWidth="1.5" fill="none" /><T x={6} y={end + 23} at="start" size={14} bold>Key:</T>{shape("key", 54, end + 18)}<T x={70} y={end + 23} at="start" size={14}>{`= ${m.each} ${m.item}`}</T></> };
}

function bargraph(m: Of<"bargraph">): Drawing {
  // Bars run sideways, so long names stay level and easy to read.
  const left = 108, wide = 194, unit = wide / m.lines, end = 40 + m.bars.length * 32, every = Math.ceil((String(m.step * m.lines).length * 8 + 8) / unit);
  return { w: 320, h: end + 44, body: <><Title x={160} y={14} text={m.title} />{range(m.lines + 1).map(i => <g key={i}><path d={`M${left + i * unit} 40V${end + 5}`} stroke={i ? GRID : INK} strokeWidth={i ? 1 : 2} />{i % every === 0 && <T x={left + i * unit} y={end + 19} size={13}>{i * m.step}</T>}</g>)}{m.bars.map((b, i) => <g key={b.label}><RowName x={left - 10} y={56 + i * 32} text={b.label} /><rect x={left} y={46 + i * 32} width={(b.value / m.step) * unit} height="20" fill={i % 2 ? LEAF : PURPLE} /></g>)}<path d={`M${left} ${end}h${wide}`} stroke={INK} strokeWidth="2" /><T x={left + wide / 2} y={end + 38} size={14} bold>{m.measure}</T></> };
}

function lineplot(m: Of<"lineplot">): Drawing {
  const marks = (m.to - m.from) * m.parts, unit = 280 / marks, top = Math.max(...m.points.map(p => p.count)), base = 44 + top * 17, frac = m.parts > 1 && unit >= 21, x = (i: number) => 20 + i * unit;
  return { w: 320, h: base + (frac ? 62 : 48), body: <><Title x={160} y={14} text={m.title} /><path d={`M8 ${base}h304`} stroke={INK} strokeWidth="2" />{range(marks + 1).map(i => { const whole = i % m.parts === 0; return <g key={i}><path d={`M${x(i)} ${base - (whole ? 8 : 5)}v${whole ? 16 : 10}`} stroke={INK} strokeWidth={whole ? 2.5 : 1.5} />{whole ? (i / m.parts) % Math.ceil(20 / (unit * m.parts)) === 0 && <T x={x(i)} y={base + 24} size={15} bold>{m.from + i / m.parts}</T> : frac && <Frac x={x(i)} y={base + 21} size={12} top={(i % m.parts) / (m.parts === 4 && i % 4 === 2 ? 2 : 1)} bottom={m.parts === 4 && i % 4 === 2 ? 2 : m.parts} />}</g>; })}{m.points.map(p => range(p.count).map(n => { const cx = x(p.at - m.from * m.parts), cy = base - 17 - n * 17, r = Math.min(5.5, unit / 2 - 1.5); return <path key={`${p.at}-${n}`} d={`M${cx - r} ${cy - r}l${2 * r} ${2 * r}m0 ${-2 * r}l${-2 * r} ${2 * r}`} stroke={PURPLE} strokeWidth="2.8" strokeLinecap="round" />; }))}<T x={160} y={base + (frac ? 55 : 43)} size={14}>{m.unit}</T></> };
}

function ruler(m: Of<"ruler">): Drawing {
  const unit = Math.min(60, 290 / m.length), small = unit / m.parts, w = m.length * unit + 30;
  return { w, h: 104, body: <><rect x={15 + m.start * small} y="10" width={(m.end - m.start) * small} height="22" fill={WATER} stroke={INK} strokeWidth="1.5" /><path d={`M${15 + m.start * small} 32v8M${15 + m.end * small} 32v8`} stroke={CLAY} strokeWidth="1.5" strokeDasharray="3 2" /><rect x="3" y="40" width={w - 6} height="58" rx="4" fill={SAND} stroke={INK} strokeWidth="2" />{range(m.length * m.parts + 1).map(i => { const r = i % m.parts, tall = !r ? 24 : r * 2 === m.parts ? 17 : 11; return <path key={i} d={`M${15 + i * small} 40v${tall}`} stroke={INK} strokeWidth={r ? (small < 4 ? 0.8 : 1.3) : 2.2} />; })}{range(m.length + 1).map(i => <T key={i} x={15 + i * unit} y={78} size={14} bold>{i}</T>)}<T x={w / 2} y={93} size={12}>{m.unit}</T></> };
}

function beaker(m: Of<"beaker">): Drawing {
  const lines = m.max / m.step, y = (v: number) => 186 - (v / m.max) * 160, x = 62;
  return { w: 220, h: 200, body: <><rect x={x} y={y(m.value)} width="118" height={186 - y(m.value)} fill={WATER} />{m.value > 0 && <path d={`M${x} ${y(m.value)}h118`} stroke="#1d6a80" strokeWidth="3" />}{range(lines + 1).map(i => { const big = i % m.labelEvery === 0; return i ? <g key={i}><path d={`M${x} ${y(i * m.step)}h${big ? 34 : 20}`} stroke={INK} strokeWidth={big ? 2.2 : 1.3} />{big && <T x={x - 7} y={y(i * m.step) + 5} at="end" size={14}>{i * m.step}</T>}</g> : null; })}<path d={`M${x - 4} 12q4 2 4 8v160q0 8 8 8h102q8 0 8-8V20q0-6 8-10`} fill="none" stroke={INK} strokeWidth="3" /><T x={x + 86} y={36} size={16} bold>{m.unit}</T></> };
}

function scale(m: Of<"scale">): Drawing {
  // The needle turns most of a circle, like a kitchen scale. Numbers sit outside the dial, so the needle never covers one.
  const lines = m.max / m.step, deg = (v: number) => -135 + (v / m.max) * 270, tip = turn(130, 130, 74, deg(m.value));
  return { w: 260, h: 226, body: <><circle cx="130" cy="130" r="80" fill="#fff" stroke={INK} strokeWidth="4" />{range(lines + 1).map(i => { const big = i % m.labelEvery === 0, d = deg(i * m.step), [a, b] = turn(130, 130, 77, d), [c, e] = turn(130, 130, big ? 63 : 69, d), [tx, ty] = turn(130, 130, 92, d); return <g key={i}><path d={`M${a} ${b}L${c} ${e}`} stroke={INK} strokeWidth={big ? 3 : 1.5} />{big && <T x={tx} y={ty + 5} size={15} bold at={tx > 134 ? "start" : tx < 126 ? "end" : "middle"}>{i * m.step}</T>}</g>; })}<path d={`M130 130L${tip.join(" ")}`} stroke={CLAY} strokeWidth="3.5" strokeLinecap="round" /><circle cx="130" cy="130" r="7" fill={INK} /><T x={130} y={186} size={17} bold>{m.unit}</T></> };
}

const outward = (p: readonly Point[], i: number, by: number): Point => { const a = p[i], b = p[(i + 1) % p.length], area = p.reduce((n, q, k) => { const r = p[(k + 1) % p.length]; return n + q[0] * r[1] - r[0] * q[1]; }, 0), l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = area > 0 ? 1 : -1; return [(a[0] + b[0]) / 2 + ((b[1] - a[1]) / l) * by * s, (a[1] + b[1]) / 2 - ((b[0] - a[0]) / l) * by * s]; };
function polygon(m: Of<"polygon">): Drawing {
  const xs = m.points.map(p => p[0]), ys = m.points.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), unit = Math.min(190 / (Math.max(...xs) - x0), 160 / (Math.max(...ys) - y0)), padX = m.sideLabels ? Math.max(56, 24 + Math.max(...m.sideLabels.map(l => textWidth(l ?? "", 16)))) : 14, padY = m.sideLabels ? 30 : 14;
  const p = m.points.map(([x, y]) => [padX + (x - x0) * unit, padY + (y - y0) * unit] as const), f = shapeFacts(m.points), n = p.length, counts = f.sides.map(s => f.sides.filter(z => z.group === s.group).length), groups = [...new Set(f.sides.filter((_, i) => counts[i] > 1).map(s => s.group))];
  const w = (Math.max(...xs) - x0) * unit + padX * 2, h = (Math.max(...ys) - y0) * unit + padY * 2;
  return { w, h, body: <><polygon points={p.map(q => q.join(",")).join(" ")} fill={SOFT} stroke={INK} strokeWidth="3" strokeLinejoin="round" />{m.showMarks && p.map((q, i) => { if (!f.square[i]) return null; const a = p[(i + n - 1) % n], b = p[(i + 1) % n], la = Math.hypot(a[0] - q[0], a[1] - q[1]), lb = Math.hypot(b[0] - q[0], b[1] - q[1]), s = Math.min(13, la / 3, lb / 3), u = [((a[0] - q[0]) / la) * s, ((a[1] - q[1]) / la) * s], v = [((b[0] - q[0]) / lb) * s, ((b[1] - q[1]) / lb) * s]; return <path key={i} d={`M${q[0] + u[0]} ${q[1] + u[1]}l${v[0]} ${v[1]}l${-u[0]} ${-u[1]}`} fill="none" stroke={CLAY} strokeWidth="2" />; })}{m.showMarks && p.map((q, i) => { const g = groups.indexOf(f.sides[i].group); if (g < 0) return null; const b = p[(i + 1) % n], l = Math.hypot(b[0] - q[0], b[1] - q[1]), d = [(b[0] - q[0]) / l, (b[1] - q[1]) / l], cx = (q[0] + b[0]) / 2, cy = (q[1] + b[1]) / 2; return range(g + 1).map(k => { const o = (k - g / 2) * 5; return <path key={`${i}-${k}`} d={`M${cx + d[0] * o - d[1] * 7} ${cy + d[1] * o + d[0] * 7}L${cx + d[0] * o + d[1] * 7} ${cy + d[1] * o - d[0] * 7}`} stroke={PURPLE} strokeWidth="2.2" />; }); })}{m.sideLabels?.map((l, i) => { if (!l || i >= n) return null; const [x, y] = outward(p, i, 17), a = p[i], b = p[(i + 1) % n], side = (x - (a[0] + b[0]) / 2) / 17; return <T key={i} x={x - side * 6} y={y + 5} size={15} bold at={side > 0.5 ? "start" : side < -0.5 ? "end" : "middle"}>{l}</T>; })}</> };
}

function fraction(m: Of<"fraction">, id: string): Drawing {
  const hatch = <pattern id={`${id}p`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#c79be0" /><path d="M0 0v7" stroke={PURPLE} strokeWidth="3" /></pattern>, fill = `url(#${id}p)`, out: React.ReactNode[] = [], most = Math.max(...m.rows.map(r => Math.ceil(r.shaded / r.parts)), 1); let y = 6;
  m.rows.forEach((r, i) => {
    const wholes = Math.max(1, Math.ceil(r.shaded / r.parts)); if (r.label) { out.push(<T key={`l${i}`} x={6} y={y + 13} at="start" size={15} bold>{r.label}</T>); y += 20; }
    if (m.shape === "bar") range(wholes).forEach(b => { range(r.parts).forEach(c => out.push(<rect key={`${i}-${b}-${c}`} x={6 + (c * 288) / r.parts} y={y} width={288 / r.parts} height="32" fill={b * r.parts + c < r.shaded ? fill : "#fff"} stroke={INK} strokeWidth="2" />)); y += 39; });
    else { const size = most > 2 ? 72 : most === 2 ? 130 : 140, rad = size / 2 - 4; range(wholes).forEach(b => { const cx = (most === 1 ? 72 : size / 2 + 3) + b * (size + 3), cy = y + size / 2; if (r.parts === 1) out.push(<circle key={`${i}-${b}`} cx={cx} cy={cy} r={rad} fill={r.shaded > b ? fill : "#fff"} stroke={INK} strokeWidth="2" />); else range(r.parts).forEach(c => { const a = turn(cx, cy, rad, (c * 360) / r.parts), z = turn(cx, cy, rad, ((c + 1) * 360) / r.parts); out.push(<path key={`${i}-${b}-${c}`} d={`M${cx} ${cy}L${a.join(" ")}A${rad} ${rad} 0 0 1 ${z.join(" ")}Z`} fill={b * r.parts + c < r.shaded ? fill : "#fff"} stroke={INK} strokeWidth="2" strokeLinejoin="round" />); }); }); y += size + 4; }
    y += 8;
  });
  return { w: m.shape === "bar" ? 300 : most === 1 ? 144 : most === 2 ? 272 : most * 75 + 6, h: y - 6, body: <>{hatch}{out}</> };
}

function fractionline(m: Of<"fractionline">): Drawing {
  const marks = m.wholes * m.parts, unit = 272 / marks, x = (i: number) => 24 + i * unit;
  return { w: 320, h: 104, body: <><path d="M10 50h300" stroke={INK} strokeWidth="2.5" />{range(marks + 1).map(i => { const whole = i % m.parts === 0; return <g key={i}><path d={`M${x(i)} ${whole ? 39 : 43}v${whole ? 22 : 14}`} stroke={INK} strokeWidth={whole ? 3 : 1.6} />{whole ? <T x={x(i)} y={79} size={16} bold>{i / m.parts}</T> : m.labels === "all" && <Frac x={x(i)} y={74} top={i} bottom={m.parts} size={12} />}</g>; })}{m.points.map(p => <Dot key={p.at} x={x(p.at)} y={50} label={p.label} />)}</> };
}
function markedline(m: Of<"markedline">): Drawing {
  const marks = (m.to - m.from) / m.step, unit = 264 / marks, x = (i: number) => 28 + i * unit, every = m.labels === "ends" ? marks : Math.ceil((String(m.to).length * 8.5 + 6) / unit);
  return { w: 320, h: 88, body: <><path d="M12 50h296" stroke={INK} strokeWidth="2.5" />{range(marks + 1).map(i => { const end = i === 0 || i === marks, half = marks % 2 === 0 && i === marks / 2; return <g key={i}><path d={`M${x(i)} ${end ? 38 : half ? 41 : 44}v${end ? 24 : half ? 18 : 12}`} stroke={INK} strokeWidth={end ? 3 : 1.6} />{i % every === 0 && <T x={x(i)} y={80} size={15} bold={end}>{m.from + i * m.step}</T>}</g>; })}{m.points.map(p => <Dot key={p.at} x={x((p.at - m.from) / m.step)} y={50} label={p.label} />)}</> };
}
function jumpline(m: Of<"jumpline">): Drawing {
  const n = m.jumps.length, unit = 264 / n, back = m.jumps[0] < 0, x = (i: number) => 28 + (back ? n - i : i) * unit, stops = m.jumps.reduce((a, j) => [...a, a.at(-1)! + j], [m.from]);
  return { w: 320, h: 104, body: <><path d="M8 72h304" stroke={INK} strokeWidth="2.5" />{m.jumps.map((j, i) => { const a = x(i), b = x(i + 1), s = back ? 1 : -1; return <g key={i}><path d={`M${a} 66Q${(a + b) / 2} 6 ${b} 66`} fill="none" stroke={PURPLE} strokeWidth="3" /><path d={`M${b + s * 3} 55L${b} 67L${b + s * 12} 60`} fill="none" stroke={PURPLE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><T x={(a + b) / 2} y={26} size={15} bold fill={PURPLE}>{`${back ? "−" : "+"}${Math.abs(j)}`}</T></g>; })}{stops.map((s, i) => <g key={i}><path d={`M${x(i)} 65v14`} stroke={INK} strokeWidth="2.5" /><T x={x(i)} y={97} size={15} bold={!i}>{!i || (i === n ? m.showEnd : m.showStops) ? s : i === n ? "?" : ""}</T></g>)}</> };
}

function areaparts(m: Of<"areaparts">): Drawing {
  const x0 = Math.min(...m.rects.map(r => r.x)), y0 = Math.min(...m.rects.map(r => r.y)), cols = Math.max(...m.rects.map(r => r.x + r.w)) - x0, rows = Math.max(...m.rects.map(r => r.y + r.h)) - y0, s = Math.min(26, 260 / cols), pad = m.showLengths ? 28 : 8;
  const p = (outline(m.rects) ?? []).map(([x, y]) => [pad + (x - x0) * s, pad + (y - y0) * s] as const);
  return { w: cols * s + pad * 2, h: rows * s + pad * 2, body: <>{m.rects.map((r, i) => <g key={i}><rect x={pad + (r.x - x0) * s} y={pad + (r.y - y0) * s} width={r.w * s} height={r.h * s} fill={m.showSplit ? [SOFT, "#d8eee7", SAND, WATER][i] : SOFT} />{m.showTiles && <path d={`${range(r.w + 1).map(c => `M${pad + (r.x - x0 + c) * s} ${pad + (r.y - y0) * s}v${r.h * s}`).join("")}${range(r.h + 1).map(c => `M${pad + (r.x - x0) * s} ${pad + (r.y - y0 + c) * s}h${r.w * s}`).join("")}`} stroke={INK} strokeWidth="1" />}{m.showSplit && <rect x={pad + (r.x - x0) * s} y={pad + (r.y - y0) * s} width={r.w * s} height={r.h * s} fill="none" stroke={CLAY} strokeWidth="3" strokeDasharray="6 4" />}</g>)}<polygon points={p.map(q => q.join(",")).join(" ")} fill="none" stroke={INK} strokeWidth="3" strokeLinejoin="round" />{m.showLengths && p.map((q, i) => { const [x, y] = outward(p, i, 13), b = p[(i + 1) % p.length]; return <T key={i} x={x} y={y + 5} size={15} bold>{Math.round(Math.hypot(b[0] - q[0], b[1] - q[1]) / s)}</T>; })}</> };
}

/** A real table, so a screen reader can move through it by row and column. */
function FactTable({ m, name }: { m: Of<"facttable">; name: string }) {
  const rows = range(m.rowTo - m.rowFrom + 1).map(i => i + m.rowFrom), cols = range(m.colTo - m.colFrom + 1).map(i => i + m.colFrom), sign = m.op === "times" ? "×" : "+";
  return <table className="sk-facts wide"><caption className="sk-sr">{name}</caption><thead><tr><th scope="col"><span aria-hidden="true">{sign}</span><span className="sk-sr">{m.op === "times" ? "Times" : "Plus"}</span></th>{cols.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map(r => <tr key={r}><th scope="row">{r}</th>{cols.map(c => <td key={c} className={cellShaded(m, r, c) ? "on" : undefined}>{cellHidden(m, r, c) ? <><span aria-hidden="true">?</span><span className="sk-sr">not shown</span></> : m.op === "times" ? r * c : r + c}</td>)}</tr>)}</tbody></table>;
}

export default function Picture({ model: m, small, name }: { model: PictureModel; small: boolean; name: string }) {
  const id = `p${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (m.kind === "facttable") return <FactTable m={m} name={name} />;
  const d = m.kind === "clock" ? clock(m) : m.kind === "money" ? money(m) : m.kind === "picturegraph" ? picturegraph(m, id) : m.kind === "bargraph" ? bargraph(m) : m.kind === "lineplot" ? lineplot(m) : m.kind === "ruler" ? ruler(m) : m.kind === "beaker" ? beaker(m) : m.kind === "scale" ? scale(m) : m.kind === "polygon" ? polygon(m) : m.kind === "fraction" ? fraction(m, id) : m.kind === "fractionline" ? fractionline(m) : m.kind === "markedline" ? markedline(m) : m.kind === "jumpline" ? jumpline(m) : areaparts(m);
  // Wide pictures keep their full width inside answer choices, so the numbers on them stay readable.
  return <svg className={`sk-model ${small ? "small" : ""} ${d.w > 230 ? "wide" : ""}`} viewBox={`0 0 ${d.w} ${d.h}`} style={{ maxWidth: small ? Math.min(d.w, 320) : Math.min(d.w * 1.35, 480) }} role="img" aria-label={name}>{d.body}</svg>;
}
