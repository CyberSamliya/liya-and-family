"use client";
import ReadAloud from "@/app/learn/read-aloud";
import type { Block, SkillLesson } from "@/lib/curriculum/schema";
import ModelView, { FreeBuilder } from "./model-view";

export function Blocks({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((b, i) => {
    if (b.type === "text") return <div key={i} className="sk-text">{b.heading && <h3>{b.heading}</h3>}<p>{b.text}</p></div>;
    if (b.type === "model") return <figure key={i} className="sk-figure"><ModelView model={b.model} /><figcaption>{b.caption}</figcaption></figure>;
    if (b.type === "example") return <div key={i} className="sk-example"><h3>Example</h3><p>{b.problem}</p>{b.model && <ModelView model={b.model} />}<ol>{b.steps.map(s => <li key={s}>{s}</li>)}</ol></div>;
    if (b.type === "builder") return <FreeBuilder key={i} kind={b.kind} prompt={b.prompt} rows={b.rows} cols={b.cols} />;
    const m = b.media, details = m.transcript && <details><summary>Read the transcript</summary><p>{m.transcript}</p></details>;
    if (m.src.endsWith(".mp3")) return <div key={i} className="sk-figure"><audio controls src={m.src} aria-label={m.alt} />{details}</div>;
    if (m.src.endsWith(".mp4")) return <div key={i} className="sk-figure"><video controls src={m.src} aria-label={m.alt}><track kind="captions" src={m.captions} srcLang="en" default /></video>{details}</div>;
    // eslint-disable-next-line @next/next/no-img-element
    return <figure key={i} className="sk-figure"><img src={m.src} alt={m.alt} /></figure>;
  })}</>;
}
export function LessonBody({ lesson, review }: { lesson: SkillLesson; review: boolean }) {
  return <article className="sk-card sk-lesson">{!review && <><ReadAloud text={lesson.narration.script} label="Listen to the lesson" /><h2 className="sk-small-head">You will learn to</h2><ul className="sk-list">{lesson.objectives.map(o => <li key={o}>{o}</li>)}</ul></>}{review && <h2 className="sk-small-head">A different way to look at it</h2>}<Blocks blocks={review ? lesson.remediation : lesson.blocks} />{!review && <div className="sk-aside"><h3>Away from the screen</h3><p>{lesson.offscreenActivity}</p><h3>For your grown-up</h3><p>{lesson.parentGuidance}</p><h3>Want more?</h3><p>{lesson.enrichment}</p></div>}</article>;
}
