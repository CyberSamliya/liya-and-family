import { STATE_LABEL, type SkillState } from "@/lib/curriculum/engine";
const MARK: Record<SkillState, string> = { not_assessed: "○", beginning: "◔", developing: "◑", proficient: "●", needs_review: "↻" };
export function StateBadge({ state }: { state: SkillState }) { return <span className={`sk-state ${state}`}><span aria-hidden="true">{MARK[state]}</span> {STATE_LABEL[state]}</span>; }
