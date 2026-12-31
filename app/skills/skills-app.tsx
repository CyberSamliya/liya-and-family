"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import ReferenceArt from "@/app/learn/reference-art";
import { emptyRecord, nextSteps, skillStatus, type LearnerRecord, type SessionType, type Step } from "@/lib/curriculum/engine";
import { getRecord, getServerRecord, subscribeRecord, updateRecord } from "@/lib/curriculum/record";
import type { PublishedCourse } from "@/lib/curriculum/schema";
import { coreSubjects, grades, lessonSequence, type Grade, type Subject } from "@/lib/learning-content";
import { getServerSnapshot, getSnapshot, subscribe, updateSaved } from "@/lib/learning-storage";
import { LessonBody } from "./lesson-view";
import { StateBadge } from "./parts";
import { Report, Settings, Worksheet } from "./report";
import { Assessment, Practice } from "./runner";
import "./skills.css";

const COURSE_URL = "assets/curriculum/g3-math.json";
const noHash = () => "", onHash = (fn: () => void) => { window.addEventListener("hashchange", fn); return () => window.removeEventListener("hashchange", fn); };
const link = (s: Step) => ({ lesson: `#lesson/${s.scope}`, review: `#review/${s.scope}`, practice: `#practice/${s.scope}`, challenge: `#challenge/${s.scope}`, check: `#test/check/${s.scope}`, retention: `#test/retention/${s.scope}`, unit: `#test/unit/${s.scope}`, placement: `#test/placement/${s.scope}`, done: "#home" })[s.kind];

export default function SkillsApp() {
  const hash = useSyncExternalStore(onHash, () => window.location.hash.slice(1), noHash), [page, a = "", b = ""] = (hash || "home").split("/");
  const family = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot).data, stored = useSyncExternalStore(subscribeRecord, getRecord, getServerRecord);
  const learner = family.learners.find(l => l.id === family.activeId)!, record = stored.file.learners[learner.id] || emptyRecord();
  const [course, setCourse] = useState<PublishedCourse | null>(null), [failed, setFailed] = useState(false), [run, setRun] = useState(0), heading = useRef<HTMLHeadingElement>(null), first = useRef(true), [saveError, setSaveError] = useState("");
  const save = (fn: (r: LearnerRecord) => LearnerRecord) => { try { updateRecord(learner.id, fn); setSaveError(""); } catch (e) { setSaveError((e as Error).message); } };
  useEffect(() => { let on = true; fetch(COURSE_URL, { cache: "no-cache" }).then(r => { if (!r.ok) throw Error(); return r.json(); }).then((d: PublishedCourse) => { if (on) { if (d.schemaVersion !== "1.0" || !d.bundles?.length) throw Error(); setCourse(d); } }).catch(() => { if (on) setFailed(true); }); return () => { on = false; }; }, []);
  const bundle = course?.bundles.find(x => x.skill.id === a), unit = course?.course.units.find(u => u.id === b), testBundle = course?.bundles.find(x => x.skill.id === b);
  const title = !course ? "Grade 3 math" : page === "lesson" && bundle ? bundle.lessons[0].title : page === "review" && bundle ? `Another way to see it: ${bundle.skill.title}` : page === "practice" && bundle ? `Practice: ${bundle.skill.title}` : page === "challenge" && bundle ? `Challenge: ${bundle.skill.title}` : page === "skill" && bundle ? bundle.skill.title : page === "worksheet" && bundle ? `Worksheet: ${bundle.skill.title}`
    : page === "test" ? (a === "placement" ? "Find a starting point" : a === "unit" && unit ? `Unit assessment: ${unit.title}` : testBundle ? `${a === "retention" ? "Still remember?" : "Skill check:"} ${testBundle.skill.title}` : "Grade 3 math") : page === "report" ? "Grown-ups: learning report" : page === "settings" ? "Grown-ups: levels and saved data" : "Grade 3 math";
  const ready = !!course;
  useEffect(() => { document.title = `${title} · Ewket Kids`; if (first.current) { if (ready) first.current = false; return; } window.scrollTo({ top: 0 }); heading.current?.focus(); }, [title, page, a, b, run, ready]);
  // Remember when a lesson or its second explanation was opened.
  const visiting = (page === "lesson" || page === "review") && !!bundle;
  useEffect(() => { if (visiting) updateRecord(learner.id, r => ({ ...r, visits: { ...r.visits, [a]: { ...r.visits[a], [page]: new Date().toISOString() } } })); }, [visiting, page, a, learner.id]);
  const go = (h: string) => { if (window.location.hash === h) setRun(n => n + 1); else window.location.hash = h; };
  const now = new Date().toISOString();
  let body: React.ReactNode;
  if (failed) body = <section className="sk-card"><p>The lessons could not be loaded. Check your internet connection, then try again.</p><button className="learn-btn" onClick={() => window.location.reload()}>Try again</button></section>;
  else if (!course) body = <p role="status">Loading lessons…</p>;
  else if (page === "lesson" && bundle) body = <><LessonBody lesson={bundle.lessons[0]} review={false} /><h2 className="sk-section">Try it together</h2><Practice key={`${learner.id}-g-${a}`} bundle={bundle} items={bundle.items.filter(i => i.use === "guided")} use="guided" record={record} save={save} doneLabel="Go to practice" onDone={() => go(`#practice/${a}`)} /></>;
  else if (page === "review" && bundle) body = <><LessonBody lesson={bundle.lessons[0]} review /><div className="sk-actions"><a className="learn-btn" href={`#practice/${a}`}>Practice this skill</a></div></>;
  else if ((page === "practice" || page === "challenge") && bundle) body = <Practice key={`${learner.id}-${page}-${a}-${run}`} bundle={bundle} items={page === "challenge" ? bundle.items.filter(i => i.use === "challenge") : undefined} use={page} record={record} save={save} doneLabel="See what is next" onDone={() => go("#home")} />;
  else if (page === "test" && ((a === "placement" && b === course.course.id) || (a === "unit" && unit) || ((a === "check" || a === "retention") && testBundle))) body = <Assessment key={`${learner.id}-${hash}-${run}`} course={course} type={a as Exclude<SessionType, "practice" | "challenge">} scope={b} title={title} record={record} save={save} onNext={() => go("#home")} />;
  else if (page === "report") body = <Report course={course} record={record} learner={learner} now={now} />;
  else if (page === "settings") body = <Settings course={course} record={record} learner={learner} setRecord={save} learners={family.learners} onSwitch={id => updateSaved(f => ({ ...f, activeId: id }))} />;
  else if (page === "worksheet" && bundle) body = <Worksheet bundle={bundle} />;
  else if (page === "skill" && bundle) { const s = skillStatus(record, a, now); body = <section className="sk-card"><p className="sk-goal">{bundle.skill.childGoal}</p><StateBadge state={s.state} /><p>{s.of ? `${s.right} of the newest ${s.of} assessment answers were right.` : "No assessment questions answered yet."}</p><nav className="sk-choices" aria-label={`Ways to learn ${bundle.skill.title}`}><a href={`#lesson/${a}`}><strong>Lesson</strong><span>See how it works</span></a><a href={`#practice/${a}`}><strong>Practice</strong><span>Hints and second tries</span></a><a href={`#test/check/${a}`}><strong>Skill check</strong><span>New questions, no hints</span></a><a href={`#review/${a}`}><strong>Another way to see it</strong><span>A different explanation</span></a><a href={`#challenge/${a}`}><strong>Challenge</strong><span>Harder, and optional</span></a><a href={`#worksheet/${a}`}><strong>Worksheet</strong><span>Print and use a pencil</span></a></nav></section>; }
  else body = <Home course={course} record={record} now={now} grade={learner.grade} />;
  const preview = course && course.bundles.some(x => x.status !== "production" && x.status !== "staging");
  return <div className="sk"><a className="sk-skip" href="#skills-main" onClick={e => { e.preventDefault(); heading.current?.focus(); }}>Skip to learning</a>
    {course?.channel === "staging" && <aside className="sk-banner sk-noprint" aria-label="Test site notice"><p><strong>Test site.</strong> {preview ? "This content has passed automatic checks only. No educator has reviewed it." : "Do not enter real names."}</p></aside>}
    {course?.channel === "production" && preview && <aside className="sk-banner sk-noprint" aria-label="Review notice"><p><strong>New.</strong> A teacher has not reviewed these lessons yet. See a mistake? Email <a href="mailto:hello@ewketkids.org">hello@ewketkids.org</a>.</p></aside>}
    <header className="sk-header sk-noprint"><a className="sk-brand" href="learning-center.html"><ReferenceArt name="logo" /><span>Ewket Kids<small>Small steps. Bright futures.</small></span></a><nav aria-label="Main"><a href="#home" aria-current={page === "home" ? "page" : undefined}>My path</a><a href="#report" aria-current={page === "report" || page === "settings" ? "page" : undefined}>Grown-ups</a><a href="learning-center.html#learn">All subjects</a></nav></header>
    <main id="skills-main"><div className="sk-title">{page !== "home" && <a className="sk-back sk-noprint" href={page === "settings" ? "#report" : ["lesson", "practice", "review", "challenge", "worksheet"].includes(page) && bundle ? `#skill/${a}` : "#home"}>← Back</a>}<h1 ref={heading} tabIndex={-1}>{title}</h1></div>{(stored.message || saveError) && <p className="sk-hint" role="alert">{saveError || stored.message}</p>}{body}</main>
    <footer className="sk-noprint"><p>Ewket Kids supplements school learning. It is not a complete curriculum, and its assessments are not a diagnosis.</p></footer></div>;
}

function Home({ course, record, now, grade }: { course: PublishedCourse; record: LearnerRecord; now: string; grade: Grade }) {
  const steps = nextSteps(course, record, now), [main, ...more] = steps, state = (id: string) => skillStatus(record, id, now), secure = course.bundles.filter(b => state(b.skill.id).state === "proficient").length;
  const wins = achievements(course, record, now), level = (s: Subject) => (record.levels?.[s] || grade) as Grade;
  return <><section className="sk-next" aria-labelledby="next-title"><p>Next step</p><h2 id="next-title">{main.title}</h2><p>{main.reason}</p>{main.kind !== "done" && <a className="learn-btn" href={link(main)}>{main.kind === "placement" ? "Find my starting point" : "Continue"} <span aria-hidden="true">→</span></a>}{more.length > 0 && <ul>{more.slice(0, 2).map(s => <li key={s.kind + s.scope}><a href={link(s)}>{s.title}</a></li>)}</ul>}</section>
    <section aria-labelledby="path-title"><div className="sk-path-head"><h2 id="path-title">My learning path</h2><p>{secure} of {course.bundles.length} skills on track</p></div>{course.course.units.map(u => { const list = course.bundles.filter(b => b.skill.unit === u.id); return <div className="sk-unit" key={u.id}><h3>{u.title}</h3><ol>{list.map(b => <li key={b.skill.id} className={state(b.skill.id).state}><a href={`#skill/${b.skill.id}`}><strong>{b.skill.title}</strong><span>{b.skill.childGoal}</span><StateBadge state={state(b.skill.id).state} /></a></li>)}<li className="unit-test"><a href={`#test/unit/${u.id}`}><strong>Unit assessment</strong><span>New questions on every skill in this unit</span></a></li></ol></div>; })}</section>
    {wins.length > 0 && <section aria-labelledby="wins-title"><h2 id="wins-title">What I have shown</h2><ul className="sk-wins">{wins.map(w => <li key={w}>{w}</li>)}</ul></section>}
    <section aria-labelledby="subjects-title"><h2 id="subjects-title">My other subjects</h2><ul className="sk-subjects">{[...coreSubjects.filter(s => s !== "Math"), "Amharic" as Subject].map(s => { const seq = lessonSequence(level(s), s); return <li key={s}><strong>{s}</strong><span>{grades.find(g => g.id === level(s))?.label}</span>{seq.length ? <a href={`learning-center.html?lesson=${seq[0].id}`}>Open {s}</a> : <a href="#settings">Choose a level</a>}</li>; })}</ul><p className="sk-note">A grown-up can set a different level for each subject under <a href="#settings">Grown-ups</a>.</p></section></>;
}
/** Achievements name something the learner showed, not how often they clicked. */
function achievements(course: PublishedCourse, record: LearnerRecord, now: string): string[] {
  const out: string[] = [];
  for (const b of course.bundles) { const id = b.skill.id, t = b.skill.title; if (skillStatus(record, id, now).state !== "proficient") continue;
    const checks = record.sessions.filter(s => s.scope === id && s.counts && (s.type === "check" || s.type === "retention"));
    out.push(checks.some(s => s.type === "retention" && s.right === s.total) ? `Remembered ${t} weeks later` : checks.some(s => s.type === "check" && s.right / s.total < 0.8) ? `Kept trying and learned ${t}` : `Showed ${t} on new questions`); }
  return out;
}
