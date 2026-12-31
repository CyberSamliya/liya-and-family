"use client";
import { useEffect, useRef, useState } from "react";
import { answered, chooseForm, choosePractice, correctAnswer, mark, placementStop, skillStatus, STATE_LABEL, type Answer, type Form, type LearnerRecord, type Response, type SessionType } from "@/lib/curriculum/engine";
import type { Item, PublishedBundle, PublishedCourse } from "@/lib/curriculum/schema";
import { uid } from "@/lib/learning-storage";
import ReadAloud from "@/app/learn/read-aloud";
import Question, { speakable, startResponse } from "./question";
import { StateBadge } from "./parts";

type Save = (fn: (r: LearnerRecord) => LearnerRecord) => void;
const showDate = (s: string) => new Date(s).toLocaleDateString(undefined, { month: "long", day: "numeric" });

/** Practice: help is always there, and a wrong answer gets a second try. Nothing here changes a skill level. */
export function Practice({ bundle, items, use, record, save, onDone, doneLabel }: { bundle: PublishedBundle; items?: Item[]; use: "practice" | "guided" | "challenge"; record: LearnerRecord; save: Save; onDone: () => void; doneLabel: string }) {
  const [list] = useState(() => items ?? choosePractice(bundle, record)), [session] = useState(uid);
  const [at, setAt] = useState(0), [value, setValue] = useState<Response | undefined>(() => startResponse(list[0])), [hint, setHint] = useState(false), [tries, setTries] = useState(0), [state, setState] = useState<"asking" | "again" | "done">("asking"), [note, setNote] = useState(""), [right, setRight] = useState(0), [rubric, setRubric] = useState<number[]>([]);
  const feedback = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), item = list[at];
  useEffect(() => { if (state !== "asking") feedback.current?.focus(); }, [state, tries]);
  if (!item) return <section className="sk-card"><h2>Practice finished</h2><p>{right} of {list.length} right on the first try, without a hint. {use === "practice" && "Practice helps you learn. It does not change your skill level."}</p><button className="learn-btn" onClick={onDone}>{doneLabel}</button></section>;
  const misconception = (id?: string) => bundle.skill.misconceptions.find(m => m.id === id)?.response;
  function put(ok: boolean, clean: boolean, mistake?: string) { const a: Answer = { session, item: item.id, skill: bundle.skill.id, use: item.use, ok, clean, counts: false, ...(mistake ? { mistake } : {}), at: new Date().toISOString() }; save(r => ({ ...r, answers: [...r.answers.filter(x => !(x.session === session && x.item === item.id)), a] })); if (ok && clean) setRight(n => n + 1); }
  function check() {
    if (item.format === "parent") { put(rubric.length === item.rubric.length, true); setNote(item.explanation); setState("done"); return; }
    if (!answered(item, value)) { setNote("Choose or type an answer first."); return; }
    const m = mark(item, value!); setTries(n => n + 1);
    if (m.ok) { if (!tries) put(true, !hint); setNote(`${tries ? "You worked it out." : "Yes, that is right."} ${item.explanation}`); setState("done"); }
    else if (!tries) { put(false, !hint, m.mistake); setNote(misconception(m.mistake) || "Not yet. Look at the picture or the hint, then try again."); setState("again"); }
    else { setNote(`The answer is ${correctAnswer(item)}. ${item.explanation}`); setState("done"); }
  }
  function next() { const n = at + 1; setAt(n); setValue(list[n] && startResponse(list[n])); setHint(false); setTries(0); setState("asking"); setNote(""); setRubric([]); if (n === list.length && use === "practice") save(r => { const mine = r.answers.filter(a => a.session === session); return { ...r, sessions: [...r.sessions, { id: session, type: "practice", scope: bundle.skill.id, at: new Date().toISOString(), right: mine.filter(a => a.ok && a.clean).length, total: list.length, counts: false }] }; }); setTimeout(() => card.current?.focus(), 0); }
  return <section className="sk-card" ref={card} tabIndex={-1} aria-label={`Question ${at + 1} of ${list.length}`}><Dots at={at} of={list.length} />
    <Question item={item} value={value} locked={state === "done"} onChange={v => { setValue(v); if (state === "again") setState("asking"); }} />
    {item.format === "parent" && <fieldset className="sk-rubric"><legend>For the grown-up: what do you see in the answer?</legend>{item.rubric.map((r, i) => <label key={r}><input type="checkbox" disabled={state === "done"} checked={rubric.includes(i)} onChange={e => setRubric(v => (e.target.checked ? [...v, i] : v.filter(x => x !== i)))} />{r}</label>)}</fieldset>}
    {hint && item.hint && <p className="sk-hint"><strong>Hint:</strong> {item.hint}</p>}
    <div className="sk-feedback" ref={feedback} tabIndex={-1} role="status">{note && <><p className={state === "done" ? "sk-good" : state === "again" ? "sk-again" : ""}>{note}</p>{state !== "asking" && <ReadAloud key={note} compact label="Listen to this" text={speakable(note)} />}</>}</div>
    <div className="sk-actions">{state === "done" ? <button className="learn-btn" onClick={next}>{at + 1 < list.length ? "Next question" : "Finish"}</button> : <button className="learn-btn" onClick={check}>{tries ? "Check again" : "Check"}</button>}{item.hint && !hint && state !== "done" && <button className="learn-btn outline" onClick={() => setHint(true)}>Show a hint</button>}</div>
  </section>;
}
function Dots({ at, of }: { at: number; of: number }) { return <p className="sk-count">Question {at + 1} of {of}<span className="sk-dots" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} className={i < at ? "past" : i === at ? "now" : ""} />)}</span></p>; }

/** An assessment: new questions, no hints, and no feedback until the end. */
export function Assessment({ course, type, scope, title, record, save, onNext }: { course: PublishedCourse; type: Exclude<SessionType, "practice" | "challenge">; scope: string; title: string; record: LearnerRecord; save: Save; onNext: () => void }) {
  const [form] = useState<Form>(() => chooseForm(course, record, type, scope, new Date().toISOString())), [before] = useState(record);
  const [started, setStarted] = useState(false), [at, setAt] = useState(0), [value, setValue] = useState<Response | undefined>(() => form.items[0] && startResponse(form.items[0].item)), [marks, setMarks] = useState<{ item: Item; skill: string; ok: boolean; mistake?: string }[]>([]), [finished, setFinished] = useState(false), [note, setNote] = useState("");
  const card = useRef<HTMLElement>(null), now = form.items[at];
  useEffect(() => { if (started) card.current?.focus(); }, [at, started, finished]);
  if (!form.items.length) return <section className="sk-card"><p>This assessment has no questions yet.</p></section>;
  if (!started) return <section className="sk-card"><h2>Before you start</h2><ul className="sk-list"><li>{type === "placement" ? `Up to ${form.items.length} short questions. It stops early when it has found a starting point.` : `${form.items.length} questions. Take all the time you need.`}</li><li>These are new questions, not ones from practice. There are no hints.</li><li>Please answer without help, so the result shows what the learner can do alone. A grown-up may read the questions aloud.</li><li>Results are saved when you finish. If you leave early, nothing is saved.</li></ul>{!form.counts && form.availableOn && <p className="sk-hint">You have seen all of these questions in the last two weeks. You can try them again as practice, but this time the result will not change the skill level. New results count from {showDate(form.availableOn)}.</p>}<button className="learn-btn" onClick={() => setStarted(true)}>Start</button></section>;
  function submit() {
    if (!answered(now.item, value)) { setNote("Choose or type an answer first. A guess is fine."); return; }
    const done = [...marks, { ...now, ...mark(now.item, value!) }]; setMarks(done); setNote("");
    const nextItem = form.items[at + 1], stop = !nextItem || (type === "placement" && nextItem.skill !== now.skill && placementStop(done));
    if (!stop) { setAt(at + 1); setValue(startResponse(nextItem.item)); return; }
    const session = uid(), when = new Date().toISOString(); setFinished(true);
    save(r => ({ ...r, answers: [...r.answers, ...done.map(m => ({ session, item: m.item.id, skill: m.skill, use: m.item.use, ok: m.ok, clean: true, counts: form.counts, ...(m.mistake ? { mistake: m.mistake } : {}), at: when }))], sessions: [...r.sessions, { id: session, type, scope, ...(form.form ? { form: form.form } : {}), at: when, right: done.filter(m => m.ok).length, total: done.length, counts: form.counts }] }));
  }
  if (finished) { const when = new Date().toISOString(), skills = [...new Set(marks.map(m => m.skill))]; return <section className="sk-card" ref={card} tabIndex={-1} aria-label="Results"><h2>{marks.filter(m => m.ok).length} of {marks.length} right</h2><p>{marks.every(m => m.ok) ? "Every answer was right. Strong thinking." : "Thank you for trying new questions. Mistakes show what to work on next."}</p>
    {form.counts ? <ul className="sk-results">{skills.map(s => { const a = skillStatus(before, s, when).state, z = skillStatus(record, s, when).state; return <li key={s}><strong>{course.bundles.find(b => b.skill.id === s)!.skill.title}</strong><StateBadge state={z} />{a !== z && a !== "not_assessed" && <small>was {STATE_LABEL[a]}</small>}</li>; })}</ul> : <p className="sk-hint">This was a repeat, so the skill level did not change.</p>}
    <button className="learn-btn" onClick={onNext}>See what is next</button><p className="sk-note sk-after">Skill levels help choose what to practice. They are not a certificate or a school test result.</p>
    <details className="sk-details"><summary>Look at each question</summary><ol className="sk-review">{marks.map(m => <li key={m.item.id}><p><strong>{m.ok ? "✓ Right." : "Not yet."}</strong> {m.item.prompt}</p>{!m.ok && <p>Answer: {correctAnswer(m.item)}</p>}<p>{m.item.explanation}</p></li>)}</ol></details></section>; }
  return <section className="sk-card" ref={card} tabIndex={-1} aria-label={`${title}, question ${at + 1}`}>{type === "placement" ? <p className="sk-count">Question {at + 1}</p> : <Dots at={at} of={form.items.length} />}<Question key={now.item.id} item={now.item} value={value} onChange={setValue} /><p role="status" className="sk-again-note">{note}</p><div className="sk-actions"><button className="learn-btn" onClick={submit}>{at + 1 < form.items.length ? "Next" : "Finish"}</button></div></section>;
}
