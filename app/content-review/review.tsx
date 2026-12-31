"use client";
import { useState } from "react";
import { validatePackage, type Report } from "@/lib/curriculum/validate";
import { promptKey } from "@/lib/curriculum/validate";
import { correctAnswer } from "@/lib/curriculum/engine";
import { modelSchema } from "@/lib/curriculum/schema";
import { describe } from "@/lib/curriculum/engine";
import examples from "@/content/schema/example-pictures.json";
import ModelView from "@/app/skills/model-view";
import { allLessons } from "@/lib/learning-content";
import { LessonBody } from "@/app/skills/lesson-view";
import Question, { startResponse } from "@/app/skills/question";
import "@/app/skills/skills.css";

const pictures = examples.map(e => ({ name: e.name, model: modelSchema.parse(e.model) }));
const prompts = new Map(allLessons.flatMap(l => l.questions.map(q => [promptKey(q.prompt), l.id] as [string, string])));
/** Lets a content author check a package and see it as a learner would. The file stays in the browser; nothing is uploaded or saved. */
export default function Review() {
  const [report, setReport] = useState<Report | null>(null), [error, setError] = useState(""), [name, setName] = useState(""), [skill, setSkill] = useState(0);
  async function read(f?: File) { if (!f) return; setReport(null); setError(""); setSkill(0); setName(f.name); try { if (f.size > 5e6) throw Error("This file is larger than 5 MB."); let d: unknown; try { d = JSON.parse(await f.text()); } catch (e) { throw Error(`This is not valid JSON. ${(e as Error).message}`); } setReport(validatePackage(d, { items: new Map(), lessons: new Map(), skills: new Set(), prompts })); } catch (e) { setError((e as Error).message); } }
  const b = report?.bundles[skill], errors = report?.issues.filter(i => i.level === "error") || [], warnings = report?.issues.filter(i => i.level === "warning") || [];
  return <div className="sk"><main><div className="sk-title"><h1>Check a content package</h1></div><section className="sk-card"><p>Choose a JSON package to check it and preview it as a learner would see it. The file stays on this computer. Nothing is uploaded, saved or approved here.</p><label className="learn-btn sk-file">Choose a package<input type="file" accept=".json,application/json" onChange={e => { void read(e.target.files?.[0]); e.target.value = ""; }} /></label></section>
    <div role="status">{error && <p className="sk-again">{error}</p>}{report && <section className="sk-card"><h2>{report.ok ? "This package passes the automatic checks" : `${errors.length} ${errors.length === 1 ? "problem" : "problems"} to fix`}</h2><p>{name}: {report.counts.skills} skills, {report.counts.lessons} lessons, {report.counts.items} questions.</p>{report.ok && <p>An educator still needs to review it before children see it.</p>}{errors.length > 0 && <><h3>Must be fixed</h3><ul className="sk-list">{errors.map((i, n) => <li key={n}><strong>{i.where}:</strong> {i.message}</li>)}</ul></>}{warnings.length > 0 && <><h3>Please look at</h3><ul className="sk-list">{warnings.map((i, n) => <li key={n}><strong>{i.where}:</strong> {i.message}</li>)}</ul></>}</section>}</div>
    {report && b && <><label className="sk-field">Preview a skill<select value={skill} onChange={e => setSkill(Number(e.target.value))}>{report.bundles.map((x, i) => <option key={x.skill.id} value={i}>{x.skill.title}</option>)}</select></label><h2 className="sk-section">{b.skill.title}</h2><p>{b.skill.standards.map(s => `${s.id} (${s.source}, ${s.version})`).join("; ")}</p>{b.lessons.map(l => <div key={l.id}><h2>{l.title}</h2><LessonBody lesson={l} review={false} /><h2>Second explanation</h2><LessonBody lesson={l} review /></div>)}<h2>Questions</h2>{b.items.map(i => <section className="sk-card" key={i.id}><p className="sk-note">{i.id} · {i.use}{i.form ? ` form ${i.form}` : ""} · difficulty {i.difficulty} · {i.standards.join(", ")}</p><Question item={i} value={startResponse(i)} onChange={() => {}} locked /><p><strong>Answer:</strong> {i.format === "parent" ? "Read by a grown-up" : correctAnswer(i)}</p><p>{i.explanation}</p>{i.hint && <p>Hint: {i.hint}</p>}</section>)}</>}
    <details className="sk-card sk-gallery"><summary><strong>See every picture type</strong></summary><p>The site draws these from numbers. The words below each one are what a screen reader says.</p><div style={{ display: "grid", gap: "8px 28px", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 270px), 1fr))" }}>{pictures.map(p => <figure className="sk-figure" key={p.name}><h2>{p.name}</h2><ModelView model={p.model} /><figcaption aria-hidden="true">{describe(p.model)}</figcaption></figure>)}</div></details>
  </main></div>;
}
