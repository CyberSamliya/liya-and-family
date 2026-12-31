"use client";
import { useId } from "react";
import ReadAloud from "@/app/learn/read-aloud";
import type { Response } from "@/lib/curriculum/engine";
import { describe } from "@/lib/curriculum/engine";
import { fractionWords } from "@/lib/curriculum/pictures";
import type { Item } from "@/lib/curriculum/schema";
import ModelView, { Builder } from "./model-view";

export const speakable = (s: string) => s.replace(/(\d) (\d{1,2}\/\d{1,2})\b/g, "$1 and $2").replace(/\b(\d{1,2})\/(\d{1,2})\b(?!\/)/g, (_, a, b) => fractionWords(Number(a), Number(b))).replace(/×/g, " times ").replace(/÷/g, " divided by ").replace(/−/g, " minus ").replace(/=/g, " equals ").replace(/\?\s+times/g, "what number times").replace(/equals\s+\?/g, "equals what");
/** A fixed shuffle from the question's own id, so the order never gives the answer away and never jumps around. */
export function shuffled<T>(list: T[], seed: string): T[] {
  let n = 7; for (const c of seed) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const out = [...list]; for (let i = out.length - 1; i > 0; i--) { n = (n * 1103515245 + 12345) >>> 0; const j = (n >>> 8) % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.every((x, i) => x === list[i]) ? [...out.slice(1), out[0]] : out;
}
export function startResponse(item: Item): Response | undefined { return item.format === "order" ? shuffled(item.steps, item.id) : item.format === "build" ? { rows: 1, cols: 1 } : item.format === "match" ? item.pairs.map(() => "") : undefined; }

function audio(item: Item) {
  const parts = [item.readAloud || speakable(item.prompt)]; if (item.model) parts.push(speakable(describe(item.model)));
  if (item.format === "choice") parts.push(...item.options.map((o, i) => `${"ABCDEF"[i]}. ${speakable(o.text)}`));
  if (item.format === "picture") parts.push(...item.options.map(o => `${speakable(o.text)}. ${speakable(describe(o.model))}`));
  return parts.join(". ");
}
export default function Question({ item, value, onChange, locked = false }: { item: Item; value: Response | undefined; onChange: (r: Response) => void; locked?: boolean }) {
  const id = useId();
  const head = <><span className="sk-prompt">{item.prompt}</span></>;
  const listen = <ReadAloud key={item.id} compact label="Listen" text={audio(item)} />;
  const picture = item.model && <ModelView model={item.model} />;
  if (item.format === "choice" || item.format === "picture") return <fieldset className="sk-question"><legend>{head}</legend>{listen}{picture}<div className={`sk-options ${item.format}`}>{item.options.map((o, i) => <label key={o.id} className={value === o.id ? "picked" : ""}><input type="radio" name={id} checked={value === o.id} disabled={locked} onChange={() => onChange(o.id)} /><span className="sk-letter" aria-hidden="true">{"ABCDEF"[i]}</span><span>{o.text}</span>{o.model && <ModelView model={o.model} small />}</label>)}</div></fieldset>;
  if (item.format === "number") return <div className="sk-question"><label htmlFor={id}>{head}</label>{listen}{picture}<div className="sk-number"><input id={id} inputMode="numeric" autoComplete="off" maxLength={6} value={typeof value === "string" ? value : ""} readOnly={locked} onChange={e => onChange(e.target.value.replace(/[^\d]/g, ""))} />{item.unit && <span>{item.unit}</span>}</div></div>;
  if (item.format === "short") return <div className="sk-question"><label htmlFor={id}>{head}</label>{listen}{picture}<input className="sk-short" id={id} autoComplete="off" maxLength={60} value={typeof value === "string" ? value : ""} readOnly={locked} onChange={e => onChange(e.target.value)} /></div>;
  if (item.format === "match") { const v = Array.isArray(value) ? value : item.pairs.map(() => ""), rights = shuffled(item.pairs.map(p => p.right), item.id); return <fieldset className="sk-question"><legend>{head}</legend>{listen}{picture}<ul className="sk-match">{item.pairs.map((p, i) => <li key={p.left}><label htmlFor={`${id}-${i}`}>{p.left}</label><select id={`${id}-${i}`} value={v[i]} disabled={locked} onChange={e => onChange(v.map((x, j) => (j === i ? e.target.value : x)))}><option value="">Choose</option>{rights.map(r => <option key={r}>{r}</option>)}</select></li>)}</ul></fieldset>; }
  if (item.format === "order") { const v = Array.isArray(value) ? value : item.steps; const move = (i: number, by: number) => { const n = [...v]; [n[i], n[i + by]] = [n[i + by], n[i]]; onChange(n); }; return <fieldset className="sk-question"><legend>{head}</legend>{listen}{picture}<ol className="sk-order">{v.map((s, i) => <li key={s}><span>{s}</span><span className="sk-move"><button type="button" disabled={locked || i === 0} aria-label={`Move up: ${s}`} onClick={() => move(i, -1)}>↑</button><button type="button" disabled={locked || i === v.length - 1} aria-label={`Move down: ${s}`} onClick={() => move(i, 1)}>↓</button></span></li>)}</ol><p className="sk-sr" role="status">{v.map((s, i) => `${i + 1}: ${s}`).join(". ")}</p></fieldset>; }
  if (item.format === "build") return <fieldset className="sk-question"><legend>{head}</legend>{listen}<Builder kind={item.kind} value={value as { rows: number; cols: number } ?? { rows: 1, cols: 1 }} onChange={onChange} disabled={locked} /></fieldset>;
  return <div className="sk-question">{<p>{head}</p>}{listen}{picture}<p className="sk-note">Do this one on paper. A grown-up can read it with you.</p></div>;
}
