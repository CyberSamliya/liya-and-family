"use client";
import { useId, useState } from "react";
import { describe } from "@/lib/curriculum/engine";
import type { Model } from "@/lib/curriculum/schema";
import Picture from "./pictures";

const PURPLE = "#61218b", LEAF = "#17685f", CLAY = "#b4552d", INK = "#351053", SOFT = "#f3e9fb";
/** Draws a picture from its numbers. Color is only decoration; shape, position and the text description carry the meaning. */
export default function ModelView({ model, small = false, label }: { model: Model; small?: boolean; label?: string }) {
  const name = label ?? describe(model);
  if (model.kind !== "groups" && model.kind !== "array" && model.kind !== "area" && model.kind !== "numberline" && model.kind !== "bar") return <Picture model={model} small={small} name={name} />;
  let w = 0, h = 0, body: React.ReactNode = null; const p: React.ReactNode[] = [];
  if (model.kind === "groups") {
    // Dots sit in woven baskets, up to four across.
    const inner = model.each <= 3 ? model.each : model.each <= 8 ? 4 : 4, rows = Math.ceil(model.each / inner), bw = Math.max(inner, 2) * 20 + 20, bh = rows * 20 + 22, across = Math.min(model.groups, model.groups <= 4 ? 4 : model.groups <= 6 ? 3 : 4);
    for (let g = 0; g < model.groups; g++) { const x = (g % across) * (bw + 14) + 6, y = Math.floor(g / across) * (bh + 14) + 6;
      p.push(<g key={g}><rect x={x} y={y} width={bw} height={bh} rx="16" fill="#fff6e6" stroke={CLAY} strokeWidth="2" /><path d={`M${x + 12} ${y + bh - 7}h${bw - 24}`} stroke={CLAY} strokeWidth="3" strokeDasharray="6 4" />{Array.from({ length: model.each }, (_, i) => <circle key={i} cx={x + bw / 2 - ((Math.min(inner, model.each - Math.floor(i / inner) * inner) - 1) * 20) / 2 + (i % inner) * 20} cy={y + 15 + Math.floor(i / inner) * 20} r="7" fill={PURPLE} />)}</g>); }
    w = across * (bw + 14) - 2; h = Math.ceil(model.groups / across) * (bh + 14) - 2; body = p;
  } else if (model.kind === "array" || model.kind === "area") {
    const s = 26, split = model.splitAfterCol;
    for (let r = 0; r < model.rows; r++) for (let c = 0; c < model.cols; c++) { const second = !!split && c >= split, x = 8 + c * s + (second ? 10 : 0), y = 8 + r * s;
      if (model.kind === "array") p.push(second ? <rect key={`${r}-${c}`} x={x + 4} y={y + 4} width="18" height="18" rx="4" fill={LEAF} /> : <circle key={`${r}-${c}`} cx={x + 13} cy={y + 13} r="9.5" fill={PURPLE} />);
      else p.push(<rect key={`${r}-${c}`} x={x} y={y} width={s} height={s} fill={second ? "#d8eee7" : SOFT} stroke={model.showTiles ? INK : "none"} strokeWidth="1.5" />); }
    w = 16 + model.cols * s + (split ? 10 : 0); h = 16 + model.rows * s;
    body = <>{p}{split && <path d={`M${13 + split * s} 2v${h - 4}`} stroke={INK} strokeWidth="2.5" strokeDasharray="5 4" />}</>;
  } else if (model.kind === "numberline") {
    const end = model.step * model.jumps, unit = Math.max(14, Math.min(30, 420 / end)); w = end * unit + 40; h = 86;
    body = <><path d={`M20 58h${end * unit}`} stroke={INK} strokeWidth="2.5" />{Array.from({ length: end + 1 }, (_, i) => <path key={i} d={`M${20 + i * unit} ${i % model.step ? 53 : 48}v${i % model.step ? 10 : 20}`} stroke={INK} strokeWidth={i % model.step ? 1 : 2.5} />)}{Array.from({ length: model.jumps }, (_, j) => <path key={`j${j}`} d={`M${20 + j * model.step * unit} 46q${(model.step * unit) / 2} -42 ${model.step * unit} 0`} fill="none" stroke={PURPLE} strokeWidth="3" />)}{Array.from({ length: model.jumps + 1 }, (_, j) => <text key={`t${j}`} x={20 + j * model.step * unit} y="82" textAnchor="middle" fontSize="13" fill={INK}>{j * model.step}</text>)}</>;
  } else {
    const pw = Math.max(34, 330 / model.parts); w = pw * model.parts + 12; h = 92;
    body = <><path d={`M6 26v-8h${pw * model.parts}v8`} fill="none" stroke={INK} strokeWidth="2" /><text x={w / 2} y="13" textAnchor="middle" fontSize="15" fontWeight="700" fill={INK}>{model.total ?? "?"}</text>{Array.from({ length: model.parts }, (_, i) => <g key={i}><rect x={6 + i * pw} y="32" width={pw} height="46" fill={i % 2 ? "#fff2d6" : SOFT} stroke={INK} strokeWidth="1.5" /><text x={6 + (i + 0.5) * pw} y="61" textAnchor="middle" fontSize="16" fill={INK}>{model.each ?? "?"}</text></g>)}</>;
  }
  return <svg className={`sk-model ${small ? "small" : ""}`} viewBox={`0 0 ${w} ${h}`} style={{ maxWidth: small ? Math.min(w, 210) : Math.min(w * 1.25, 480) }} role="img" aria-label={name}>{body}</svg>;
}

/** The learner sets two numbers and sees the picture change. Buttons only, so it works with keys, touch and switches. */
export function Builder({ kind, value, onChange, disabled = false }: { kind: "groups" | "array"; value: { rows: number; cols: number }; onChange: (v: { rows: number; cols: number }) => void; disabled?: boolean }) {
  const id = useId(), names = kind === "groups" ? ["Groups", "In each group"] : ["Rows", "In each row"];
  const set = (k: "rows" | "cols", by: number) => onChange({ ...value, [k]: Math.min(12, Math.max(1, value[k] + by)) });
  const model: Model = kind === "groups" ? { kind, groups: value.rows, each: value.cols } : { kind, rows: value.rows, cols: value.cols };
  return <div className="sk-builder"><div className="sk-builder-controls">{(["rows", "cols"] as const).map((k, i) => <div key={k} className="sk-stepper" role="group" aria-labelledby={`${id}-${k}`}><span id={`${id}-${k}`}>{names[i]}</span><div><button type="button" disabled={disabled || value[k] <= 1} onClick={() => set(k, -1)} aria-label={`${names[i]}: one less`}>−</button><output>{value[k]}</output><button type="button" disabled={disabled || value[k] >= 12} onClick={() => set(k, 1)} aria-label={`${names[i]}: one more`}>+</button></div></div>)}</div><ModelView model={model} /><p className="sk-sr" role="status">{describe(model)}</p></div>;
}
export function FreeBuilder({ kind, prompt, rows, cols }: { kind: "groups" | "array"; prompt: string; rows: number; cols: number }) {
  const [v, setV] = useState({ rows: 1, cols: 1 }); const done = v.rows === rows && v.cols === cols;
  return <div className="sk-try"><p><strong>Try it.</strong> {prompt}</p><Builder kind={kind} value={v} onChange={setV} /><p role="status" className={done ? "sk-good" : ""}>{done ? `You built it. ${rows} × ${cols} = ${rows * cols}.` : "Use the buttons to change the picture."}</p></div>;
}
