// CSV question sheets: one question per row, added to skills that already exist.
// Lists use | between entries. Lessons are too nested for a spreadsheet and come in JSON.
export const CSV_COLUMNS = ["skill", "id", "use", "form", "format", "difficulty", "standards", "prompt", "options", "answer", "misconceptions", "hint", "explanation", "answer_check", "read_aloud"] as const;

export function parseCsv(source: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false; const s = source.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && cell === "") quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some(x => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  if (quoted) throw Error("A quoted cell is never closed");
  row.push(cell); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

/** Returns raw questions grouped by skill. They still go through the full validator. */
export function itemsFromCsv(source: string): Map<string, Record<string, unknown>[]> {
  const [head, ...body] = parseCsv(source); if (!head) throw Error("The sheet is empty");
  const names = head.map(h => h.trim().toLowerCase());
  const missing = CSV_COLUMNS.filter(c => !names.includes(c)); if (missing.length) throw Error(`Missing columns: ${missing.join(", ")}`);
  const extra = names.filter(n => !(CSV_COLUMNS as readonly string[]).includes(n)); if (extra.length) throw Error(`Unknown columns: ${extra.join(", ")}`);
  const out = new Map<string, Record<string, unknown>[]>();
  body.forEach((cells, n) => {
    if (cells.length !== names.length) throw Error(`Row ${n + 2} has ${cells.length} cells but the header has ${names.length}. Put quotes around text that contains commas`);
    const r = Object.fromEntries(names.map((k, i) => [k, cells[i].trim()])) as Record<(typeof CSV_COLUMNS)[number], string>;
    const list = (s: string) => s.split("|").map(x => x.trim()).filter(Boolean);
    if (!r.skill) throw Error(`Row ${n + 2} has no skill`);
    const item: Record<string, unknown> = { id: r.id, use: r.use, format: r.format, difficulty: Number(r.difficulty), standards: list(r.standards), prompt: r.prompt, explanation: r.explanation };
    if (r.form) item.form = r.form; if (r.hint) item.hint = r.hint; if (r.answer_check) item.answerCheck = r.answer_check; if (r.read_aloud) item.readAloud = r.read_aloud;
    // Kept in place so blanks line up with the options: "|add-instead|"
    const mis = r.misconceptions.split("|").map(x => x.trim());
    if (r.format === "choice") { item.options = list(r.options).map((t, i) => ({ id: "abcdef"[i], text: t, ...(mis[i] ? { misconception: mis[i] } : {}) })); item.answer = r.answer.toLowerCase(); }
    else if (r.format === "number") { item.answer = r.answer === "" ? undefined : Number(r.answer); item.errors = list(r.misconceptions).map(m => { const [misconception, value] = m.split("=").map(x => x.trim()); return { value: Number(value), misconception }; }); }
    else if (r.format === "order") item.steps = list(r.options);
    else if (r.format === "match") item.pairs = list(r.options).map(p => { const [left, right] = p.split("=>").map(x => x.trim()); return { left, right }; });
    else if (r.format === "short") item.accept = list(r.answer);
    else if (r.format === "parent") item.rubric = list(r.options);
    else throw Error(`Row ${n + 2}: format "${r.format}" cannot be used in a sheet. Use JSON for picture and build questions`);
    out.set(r.skill, [...(out.get(r.skill) || []), item]);
  });
  return out;
}
