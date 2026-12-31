// Curriculum rules: checking, importing, versions, publishing, scoring, skill levels and next steps. Uses made-up learners only.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process');
require('esbuild').buildSync({ stdin: { contents: ['validate', 'csv', 'registry', 'engine', 'record', 'pictures', 'schema'].map(f => `export * from './lib/curriculum/${f}';`).join(''), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: '.preview/curriculum-test.cjs', logLevel: 'error' });
const C = require(path.resolve('.preview/curriculum-test.cjs')); const pack = JSON.parse(fs.readFileSync('content/imports/g3-math-pilot.json', 'utf8')); const clone = x => JSON.parse(JSON.stringify(x));
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok', name); };
const errorsOf = change => { const p = clone(pack); change(p); return C.validatePackage(p).issues.filter(i => i.level === 'error').map(i => `${i.where}: ${i.message}`).join('\n'); };
const item = (p, id) => p.bundles.flatMap(b => b.items).find(i => i.id === id);

test('sample package is valid with no warnings', () => { const r = C.validatePackage(pack); assert.ok(r.ok); assert.equal(r.issues.length, 0); assert.equal(r.counts.skills, 7); });
test('arithmetic checker', () => { assert.equal(C.arithmetic('4*5+4*3'), 32); assert.equal(C.arithmetic('(2+3)*4'), 20); assert.equal(C.arithmetic('24/4'), 6); for (const bad of ['4*', '1/0', '(2', '']) assert.equal(C.arithmetic(bad), null); });
test('bad content is refused with a useful message', () => {
  const cases = [
    [p => { delete p.bundles[0].lessons[0].parentGuidance; }, /g3-math-groups-lesson.*parentGuidance/],
    [p => { p.bundles[1].lessons[0].id = 'g3-math-groups-lesson'; }, /Duplicate lesson ID/],
    [p => { p.bundles[1].items[0].id = 'g3-math-groups-check-a-1'; }, /Duplicate question ID/],
    [p => { item(p, 'g3-math-groups-check-a-1').answer = 13; }, /answer key says 13, but 2\*6 = 12/],
    [p => { item(p, 'g3-math-groups-check-a-2').answer = 'e'; }, /not one of the options/],
    [p => { p.bundles[0].skill.standards = []; }, /standards/],
    [p => { item(p, 'g3-math-groups-check-a-1').standards = ['9.ZZ.9']; }, /9\.ZZ\.9 is not listed/],
    [p => { item(p, 'g3-math-groups-check-a-1').form = undefined; }, /needs form/],
    [p => { p.bundles[0].skill.prerequisites = ['g3-math-area']; }, /circle/],
    [p => { p.bundles[0].skill.prerequisites = ['nothing-here']; }, /does not exist/],
    [p => { p.bundles[0].lessons[0].title = 'Hi <script>alert(1)</script>'; }, /HTML/],
    [p => { p.bundles[0].lessons[0].surprise = 1; }, /surprise/],
    [p => { p.schemaVersion = '9'; }, /schemaVersion/],
    [p => { p.bundles[0].items = p.bundles[0].items.filter(i => i.use !== 'retention'); }, /at least 3 retention/],
    [p => { p.bundles[0].lessons[0].blocks.push({ type: 'media', media: { src: 'assets/curriculum/a.mp4', alt: 'x', creator: 'x', license: 'x' } }); }, /captions/],
    [p => { p.bundles[0].lessons[0].blocks.push({ type: 'media', media: { src: 'https://evil.example/a.png', alt: 'x', creator: 'x', license: 'x' } }); }, /assets\/curriculum/],
  ]; for (const [change, want] of cases) assert.match(errorsOf(change), want);
  for (const junk of [null, 5, 'x', [], {}, { bundles: 'no' }, { bundles: [null, 1] }]) assert.equal(C.validatePackage(junk).ok, false);
});
test('no practice-to-test leakage', () => {
  assert.match(errorsOf(p => { const a = item(p, 'g3-math-groups-practice-2'), b = item(p, 'g3-math-groups-check-a-3'); b.prompt = a.prompt.toUpperCase() + '!!'; b.answer = a.answer; b.answerCheck = a.answerCheck; }), /Same question as/);
  const p = clone(pack); const r = C.validatePackage(p, { items: new Map(), lessons: new Map(), skills: new Set(), prompts: new Map([[C.promptKey('? × 5 = 25. What number is missing?'), '3-math-3']]) }); assert.match(r.issues.map(i => i.message).join(), /already practice in the public lesson 3-math-3/);
  const uses = new Map(); for (const i of pack.bundles.flatMap(b => b.items)) { assert.ok(!uses.has(i.id)); uses.set(i.id, i.use); }
});
test('CSV reading', () => { assert.deepEqual(C.parseCsv('a,"b, ""c""\nd"\r\n1,2'), [['a', 'b, "c"\nd'], ['1', '2']]); assert.throws(() => C.parseCsv('a,"b'), /never closed/); assert.throws(() => C.itemsFromCsv('id,use\n1,2'), /Missing columns/); assert.equal(C.itemsFromCsv(fs.readFileSync('content/schema/example-questions.csv', 'utf8')).get('g3-math-groups').length, 4); });
test('published schema files match the code', () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ek-')); const r = spawnSync('node', ['scripts/content.mjs', 'schema', '--out', d], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); for (const f of ['lesson-package', 'assessment-item']) assert.equal(fs.readFileSync(`${d}/${f}.schema.json`, 'utf8'), fs.readFileSync(`content/schema/${f}.schema.json`, 'utf8'), 'run: node scripts/content.mjs schema --out content/schema'); });

test('import, versions, approval, publishing and rollback', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ek-')), root = d + '/c', cli = (...a) => { const r = spawnSync('node', ['scripts/content.mjs', ...a, '--root', root], { encoding: 'utf8' }); return { ok: r.status === 0, text: r.stdout + r.stderr }; };
  const ex = 'content/schema/example-package.json', S = 'g3-math-groups', out = c => { const f = `${d}/${c}/g3-math.json`; fs.rmSync(f, { force: true }); cli('publish', '--channel', c, '--out', `${d}/${c}`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : null; };
  assert.match(cli('import', ex).text, /This was a preview/); assert.ok(!fs.existsSync(root), 'a preview writes nothing');
  assert.ok(cli('import', ex, '--commit').ok); assert.match(cli('import', ex, '--commit').text, /UNCHANGED/);
  assert.equal(out('staging'), null, 'a draft is not shown'); assert.equal(out('production'), null);
  assert.match(cli('move', S, '--to', 'approved', '--by', 'Reviewer', '--note', 'x').text, /next step is "validated"/);
  assert.ok(cli('move', S, '--to', 'validated', '--by', 'Checks').ok); assert.ok(cli('move', S, '--to', 'in_review', '--by', 'Test Editor').ok);
  assert.match(cli('move', S, '--to', 'approved', '--by', 'Claude (engineering sample)', '--note', 'x').text, /author cannot approve/);
  assert.match(cli('move', S, '--to', 'approved', '--by', 'Test Editor').text, /--note/);
  assert.ok(cli('move', S, '--to', 'approved', '--by', 'Test Editor', '--note', 'Read all').ok); assert.equal(out('production'), null, 'approved is not yet public');
  assert.ok(cli('move', S, '--to', 'staging', '--by', 'Test Editor').ok); assert.equal(out('staging').bundles[0].version, 1); assert.equal(out('production'), null);
  assert.ok(cli('move', S, '--to', 'production', '--by', 'Test Owner').ok); assert.equal(out('production').bundles[0].version, 1);
  const two = JSON.parse(fs.readFileSync(ex)); two.bundles[0].lessons[0].title = 'New title'; fs.writeFileSync(d + '/two.json', JSON.stringify(two));
  assert.match(cli('import', d + '/two.json', '--commit').text, /already exists/); assert.ok(cli('import', d + '/two.json', '--commit', '--update').ok);
  assert.notEqual(out('production').bundles[0].lessons[0].title, 'New title', 'a new draft does not replace the live version');
  for (const [to, by] of [['validated', 'Checks'], ['in_review', 'Test Editor'], ['approved', 'Test Editor'], ['staging', 'Test Editor'], ['production', 'Test Owner']]) assert.ok(cli('move', S, '--to', to, '--by', by, '--note', 'ok').ok);
  assert.equal(out('production').bundles[0].lessons[0].title, 'New title');
  assert.match(cli('rollback', S, '--channel', 'production', '--version', '9', '--by', 'Test Owner').text, /no version 9/);
  assert.ok(cli('rollback', S, '--channel', 'production', '--version', '1', '--by', 'Test Owner').ok); assert.equal(out('production').bundles[0].version, 1); assert.equal(out('staging').bundles[0].version, 2);
  assert.match(cli('publish', '--channel', 'production', '--preview', '--out', d + '/x').text, /never shows unreviewed/);
  const f = `${root}/g3-math/${S}/v1.json`; fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('Equal groups', 'Edited by hand')); assert.match(cli('publish', '--channel', 'production', '--out', d + '/x').text, /changed after it was imported/);
});
test('a one-skill package never drops units or other skills from the course', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ek-')), root = d + '/c', cli = (...a) => { const r = spawnSync('node', ['scripts/content.mjs', ...a, '--root', root], { encoding: 'utf8' }); return { ok: r.status === 0, text: r.stdout + r.stderr }; }, S = 'g3-math-groups';
  assert.ok(cli('import', 'content/imports/g3-math-pilot.json', '--commit').ok);
  for (const b of pack.bundles) assert.ok(cli('move', b.skill.id, '--to', 'validated', '--by', 'Checks').ok); const one = JSON.parse(fs.readFileSync('content/schema/example-package.json')); one.course.units = one.course.units.filter(u => u.id === 'g3-math-u1'); one.bundles[0].lessons[0].title = 'Revised'; fs.writeFileSync(d + '/one.json', JSON.stringify(one));
  assert.match(cli('import', d + '/one.json', '--update').text, /keeps 2 units that are not in this file: g3-math-u2, g3-math-u3/, 'the preview says so');
  assert.ok(cli('import', d + '/one.json', '--update', '--commit').ok); const reg = JSON.parse(fs.readFileSync(root + '/g3-math/registry.json')), last = JSON.parse(fs.readFileSync(`${root}/g3-math/course/v${reg.courseVersions.at(-1).version}.json`));
  assert.deepEqual(last.units.map(u => u.id), ['g3-math-u1', 'g3-math-u2', 'g3-math-u3']); assert.equal(Object.keys(reg.bundles).length, 7);
  const moved = cli('move', S, '--to', 'validated', '--by', 'Checks'); assert.ok(moved.ok, moved.text); cli('publish', '--channel', 'staging', '--preview', '--out', d + '/out'); const p = JSON.parse(fs.readFileSync(d + '/out/g3-math.json')); assert.equal(p.course.units.length, 3); assert.equal(p.bundles.length, 7); assert.equal(p.bundles.find(b => b.skill.id === S).version, 2);
});
test('a one-skill import is checked against the whole saved course, before anything is written', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ek-')), root = d + '/c', cli = (...a) => { const r = spawnSync('node', ['scripts/content.mjs', ...a, '--root', root], { encoding: 'utf8' }); return { ok: r.status === 0, text: r.stdout + r.stderr }; };
  const files = () => fs.readdirSync(root, { recursive: true }).sort().filter(f => fs.statSync(`${root}/${f}`).isFile()).map(f => [f, fs.readFileSync(`${root}/${f}`, 'utf8')]);
  const one = (skill, change = () => {}) => { const p = clone(pack); p.bundles = p.bundles.filter(b => b.skill.id === skill); change(p.bundles[0], p); fs.writeFileSync(d + '/one.json', JSON.stringify(p)); return d + '/one.json'; };
  assert.ok(cli('import', 'content/imports/g3-math-pilot.json', '--commit').ok);
  const A = 'g3-math-arrays', refused = (file, want, name) => { const before = files(); for (const extra of [[], ['--commit']]) { const r = cli('import', file, '--update', ...extra); assert.equal(r.ok, false, `${name} is refused`); assert.match(r.text, want, name); assert.match(r.text, /Nothing was saved/); } assert.deepEqual(files(), before, `${name}: no file changed`); };
  // Alone, this file looks fine: the circle only appears once the saved skills are included.
  refused(one('g3-math-groups', b => { b.skill.prerequisites = ['g3-math-problems']; }), /circle: g3-math-groups needs g3-math-problems, .*needs g3-math-groups/, 'a circle through saved skills');
  refused(one('g3-math-groups', b => { b.skill.prerequisites = [A]; }), /circle: g3-math-groups needs g3-math-arrays, which needs g3-math-groups/, 'a two-skill circle');
  const theirs = item(pack, A + '-check-a-3');
  refused(one('g3-math-groups', b => { Object.assign(item({ bundles: [b] }, 'g3-math-groups' + '-check-a-3'), { prompt: theirs.prompt.toUpperCase(), answer: theirs.answer, answerCheck: theirs.answerCheck, errors: [] }); }), /g3-math-groups-check-a-3: Same question as g3-math-arrays-check-a-3/, 'a question another skill already uses');
  refused(one('g3-math-groups', b => { b.items[0].id = A + '-guided-1'; }), /already used by skill g3-math-arrays/, 'a question ID another skill already uses');
  refused(one('g3-math-groups', b => { b.lessons[0].id = A + '-lesson'; }), /already used by skill g3-math-arrays/, 'a lesson ID another skill already uses');
  // An ID dropped from a newer version still belongs to its skill, because an older version can be live or restored.
  assert.ok(cli('import', one(A, b => { b.items = b.items.filter(i => i.use !== 'challenge'); }), '--update', '--commit').ok);
  refused(one('g3-math-groups', b => { b.items.find(i => i.use === 'challenge').id = A + '-challenge-1'; }), /already used by skill g3-math-arrays/, 'an ID from an older version');
  const away = one('g3-math-groups', (b, p) => { p.course.id = 'g3-other'; }); assert.match(cli('import', away).text, /Skill ID is already used by course g3-math/); assert.ok(!fs.existsSync(root + '/g3-other'));
  // Good one-skill files still pass, including a skill whose prerequisites are only in the saved course.
  assert.match(cli('import', one('g3-math-groups'), '--update').text, /UNCHANGED g3-math-groups/);
  assert.ok(cli('import', one('g3-math-problems', b => { b.lessons[0].title += ' again'; }), '--update', '--commit').ok);
  const reg = JSON.parse(fs.readFileSync(root + '/g3-math/registry.json')); assert.equal(Object.keys(reg.bundles).length, 7); assert.equal(JSON.parse(fs.readFileSync(`${root}/g3-math/course/v${reg.courseVersions.at(-1).version}.json`)).units.length, 3);
});
test('a draft that adds a unit does not stop other skills from being validated', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ek-')), root = d + '/c', cli = (...a) => { const r = spawnSync('node', ['scripts/content.mjs', ...a, '--root', root], { encoding: 'utf8' }); return { ok: r.status === 0, text: r.stdout + r.stderr }; };
  assert.ok(cli('import', 'content/imports/g3-math-pilot.json', '--commit').ok); const p = clone(pack); p.bundles = p.bundles.filter(b => b.skill.id === 'g3-math-area'); p.bundles[0].skill.unit = 'g3-math-u9'; p.course.units.push({ id: 'g3-math-u9', title: 'New unit', description: 'Added later', order: 9 }); fs.writeFileSync(d + '/p.json', JSON.stringify(p));
  assert.ok(cli('import', d + '/p.json', '--update', '--commit').ok); const r = cli('move', 'g3-math-groups', '--to', 'validated', '--by', 'Checks'); assert.ok(r.ok, r.text);
});
test('content that no educator has reviewed is live only by a recorded owner decision, and keeps its real status', () => { const reg = JSON.parse(fs.readFileSync('content/curriculum/g3-math/registry.json')); for (const b of Object.values(reg.bundles)) { const v = b.versions.find(x => x.version === b.live.production); if (!v || v.status === 'production') continue; assert.equal(v.status, 'validated'); const h = b.history.findLast(x => x.channel === 'production' && x.to === v.version); assert.equal(h.action, 'owner release'); assert.ok(h.by && h.note); } });
test('an owner release needs a name, a reason and a checked version, and never changes the review status', () => {
  const R = C, reg = () => ({ courseId: 'c', courseVersions: [], bundles: { s: { versions: [{ version: 1, status: 'validated', hash: '', courseVersion: 1, author: 'Writer', importedOn: '', log: [] }], live: {}, history: [] } } }), who = { by: 'Owner', on: '2026-12-31', note: 'Go live' };
  assert.throws(() => R.releaseUnreviewed(reg(), 's', { ...who, note: '' }), /decision/); assert.throws(() => R.releaseUnreviewed(reg(), 's', { ...who, by: 'writer' }), /author/);
  const d = reg(); d.bundles.s.versions[0].status = 'draft'; assert.throws(() => R.releaseUnreviewed(d, 's', who), /draft/);
  const r = reg(); R.releaseUnreviewed(r, 's', who); assert.equal(r.bundles.s.versions[0].status, 'validated'); assert.equal(r.bundles.s.live.production, 1); assert.throws(() => R.releaseUnreviewed(r, 's', who), /already live/); });

// ---- Learner rules
const course = { schemaVersion: '1.0', channel: 'staging', builtOn: '', course: pack.course, bundles: pack.bundles.map(b => ({ ...b, version: 1, status: 'validated' })) };
const G = 'g3-math-groups', AR = 'g3-math-arrays', DIV = 'g3-math-division', at = d => new Date(Date.UTC(2026, 0, 1 + d, 12)).toISOString(), now0 = at(0);
/** Plays an assessment with a chosen number of right answers. */
function take(rec, type, scope, right, d) { const f = C.chooseForm(course, rec, type, scope, at(d)); const id = `s${rec.sessions.length}`; return { ...rec, answers: [...rec.answers, ...f.items.map((x, i) => ({ session: id, item: x.item.id, skill: x.skill, use: x.item.use, ok: i < right, clean: true, counts: f.counts, at: at(d) }))], sessions: [...rec.sessions, { id, type, scope, form: f.form, at: at(d), right, total: f.items.length, counts: f.counts }] }; }
function practice(rec, skill, k, d) { const list = course.bundles.find(b => b.skill.id === skill).items.filter(i => i.use === 'practice').slice(0, k); return { ...rec, answers: [...rec.answers, ...list.map(i => ({ session: `p${rec.answers.length}`, item: i.id, skill, use: 'practice', ok: true, clean: true, counts: false, at: at(d) }))] }; }
const state = (r, s, d) => C.skillStatus(r, s, at(d)).state;
test('scoring every question type', () => {
  for (const b of course.bundles) for (const i of b.items) { if (i.format === 'parent') continue; const right = { choice: () => i.answer, picture: () => i.answer, number: () => ` ${i.answer} `, match: () => i.pairs.map(p => p.right), order: () => i.steps, build: () => ({ rows: i.rows, cols: i.cols }) }[i.format](); assert.ok(C.answered(i, right)); assert.equal(C.mark(i, right).ok, true, i.id);
    const wrong = { choice: () => i.options.find(o => o.id !== i.answer).id, picture: () => i.options.find(o => o.id !== i.answer).id, number: () => String(i.answer + 1), match: () => i.pairs.map(p => p.right).reverse(), order: () => [...i.steps].reverse(), build: () => ({ rows: i.rows + 1, cols: i.cols }) }[i.format](); assert.equal(C.mark(i, wrong).ok, false, i.id); }
  const q = item(pack, 'g3-math-groups-check-a-1'); assert.equal(C.mark(q, '8').mistake, 'add-instead'); assert.equal(C.answered(q, ''), false); assert.equal(C.answered(q, '1e3'), false);
  const s = { format: 'short', accept: ['Equal groups'] }; assert.ok(C.mark(s, ' equal  GROUPS. ').ok); assert.ok(!C.mark(s, 'equal').ok);
});
const pictures = JSON.parse(fs.readFileSync('content/schema/example-pictures.json', 'utf8')).map(p => ({ ...p, model: C.modelSchema.parse(p.model) }));
const pic = m => C.checkPicture(C.modelSchema.parse(m)).map(i => i.message).join('; ');
test('every new picture type has a valid example', () => { const old = ['groups', 'array', 'area', 'numberline', 'bar'], kinds = C.modelSchema.options.map(o => o.shape.kind.value).filter(k => !old.includes(k)); assert.equal(kinds.length, 15); for (const k of kinds) assert.ok(pictures.some(p => p.model.kind === k), k); for (const p of pictures) { assert.deepEqual(C.checkPicture(p.model).filter(i => i.level === 'error'), [], p.name); assert.ok(C.describe(p.model).length > 20); assert.ok(!/undefined|NaN|null|\.\./.test(C.describe(p.model)), C.describe(p.model)); } });
test('picture descriptions say what is seen, not the answer', () => {
  const d = m => C.describe(C.modelSchema.parse(m));
  assert.equal(d({ kind: 'clock', hour: 4, minute: 23 }), 'A clock. The short hour hand points between 4 and 5. The long minute hand points 3 small marks past the 4.');
  assert.equal(d({ kind: 'clock', hour: 12, minute: 0 }), 'A clock. The short hour hand points at 12. The long minute hand points at the 12.'); assert.match(d({ kind: 'clock', hour: 12, minute: 31 }), /between 12 and 1\..*1 small mark past the 6/);
  assert.equal(d({ kind: 'money', items: [{ type: 'quarter', count: 3 }, { type: 'penny', count: 2 }] }), 'Money: 3 quarters and 2 pennies.');
  assert.match(d({ kind: 'picturegraph', title: 'Pets', item: 'votes', each: 4, rows: [{ label: 'Cat', value: 10 }, { label: 'Dog', value: 2 }] }), /Cat: 2 and a half circles\. Dog: half a circle/);
  assert.match(d({ kind: 'jumpline', from: 358, jumps: [200, 7] }), /forward 200 to 558, then forward 7\. The end number is not shown/); assert.ok(!d({ kind: 'jumpline', from: 358, jumps: [200, 7] }).includes('565'));
  assert.match(d({ kind: 'ruler', unit: 'inches', parts: 4, length: 5, end: 13 }), /starts at 0 inches and ends 1 small mark past 3 inches/);
  assert.match(d({ kind: 'polygon', points: [[0, 0], [12, 0], [12, 6], [0, 6]] }), /All corners are square corners.*2 pairs of sides are parallel/); assert.ok(!/square|parallel/.test(d({ kind: 'polygon', points: [[0, 0], [12, 0], [12, 6], [0, 6]], showMarks: false })));
  assert.equal(C.mixed(13, 4), '3 1/4'); assert.equal(C.mixed(10, 4), '2 1/2'); assert.equal(C.mixed(8, 4), '2'); assert.equal(C.fractionWords(3, 4), '3 fourths'); assert.equal(C.fractionWords(3, 2), '3 halves'); });
test('pictures that cannot be read are refused', () => {
  const graph = { kind: 'bargraph', title: 'T', measure: 'M', step: 10, lines: 5 }, bars = (...v) => ({ ...graph, bars: v.map((value, i) => ({ label: `B${i}`, value })) });
  assert.match(pic(bars(12, 20)), /halfway between lines/); assert.match(pic(bars(60, 20)), /past the end/); assert.equal(pic(bars(15, 50)), '');
  assert.match(pic({ kind: 'picturegraph', title: 'T', item: 'x', each: 5, rows: [{ label: 'a', value: 7 }, { label: 'b', value: 5 }] }), /whole or half pictures/); assert.match(pic({ kind: 'picturegraph', title: 'T', item: 'x', each: 2, rows: [{ label: 'a', value: 4 }, { label: 'A', value: 2 }] }), /labels are the same/);
  assert.match(pic({ kind: 'lineplot', title: 'T', unit: 'in', parts: 4, from: 1, to: 3, points: [{ at: 13, count: 1 }] }), /3 1\/4 is not on the line/); assert.match(pic({ kind: 'ruler', unit: 'inches', parts: 4, length: 3, end: 13 }), /past the end/);
  assert.match(pic({ kind: 'scale', unit: 'kg', max: 10, step: 3, value: 3 }), /whole number of steps/); assert.match(pic({ kind: 'beaker', unit: 'mL', max: 1000, step: 100, labelEvery: 2, value: 130 }), /cannot be read/);
  assert.match(pic({ kind: 'polygon', points: [[0, 0], [10, 10], [10, 0], [0, 10]] }), /cross/); assert.match(pic({ kind: 'polygon', points: [[0, 0], [5, 0], [10, 0], [0, 10]] }), /straight line/); assert.match(pic({ kind: 'polygon', points: [[0, 0], [20, 0], [20, 10], [1, 10]] }), /looks square but is not/); assert.match(pic({ kind: 'polygon', points: [[0, 0], [10, 0], [10, 5], [0, 5]], sideLabels: ['4 cm', '9 cm', '4 cm', '9 cm'] }), /do not match/); assert.match(pic({ kind: 'polygon', points: [[0, 0], [10, 0], [10, 5]], sideLabels: ['4 cm'] }), /3 sides but 1/);
  assert.match(pic({ kind: 'areaparts', rects: [{ x: 0, y: 0, w: 3, h: 3 }, { x: 2, y: 2, w: 3, h: 3 }] }), /share a side/); assert.match(pic({ kind: 'areaparts', rects: [{ x: 0, y: 0, w: 3, h: 3 }, { x: 3, y: 3, w: 3, h: 3 }] }), /share a side/); assert.match(pic({ kind: 'areaparts', rects: [{ x: 0, y: 0, w: 3, h: 3 }, { x: 6, y: 0, w: 3, h: 3 }] }), /share a side/);
  assert.match(pic({ kind: 'markedline', from: 0, to: 100, step: 10, points: [{ at: 45 }] }), /not on a mark/); assert.match(pic({ kind: 'jumpline', from: 50, jumps: [20, -5] }), /same way/); assert.match(pic({ kind: 'jumpline', from: 50, jumps: [-60] }), /below 0/); assert.match(pic({ kind: 'facttable', op: 'times', rowFrom: 1, rowTo: 5, colFrom: 1, colTo: 5, hide: [[6, 1]] }), /not in the table/);
  assert.match(pic({ kind: 'bargraph', title: 'T', measure: 'M', step: 1, lines: 5, bars: [{ label: 'WWWWWWWWWWWWWWWW', value: 1 }, { label: 'Ms. Alemu class', value: 2 }] }), /^The label "W+" is too wide/);
  assert.match(pic({ kind: 'areaparts', rects: [{ x: 0, y: 0, w: 5, h: 2 }, { x: 0, y: 2, w: 2, h: 1 }, { x: 3, y: 2, w: 2, h: 1 }] }), /same spot/);
  assert.throws(() => C.modelSchema.parse({ kind: 'clock', hour: 13, minute: 0 })); assert.throws(() => C.modelSchema.parse({ kind: 'clock', hour: 3, minute: 60 }));
  const p = clone(pack); item(p, 'g3-math-groups-check-a-1').model = { kind: 'beaker', unit: 'mL', max: 100, step: 10, value: 13 }; assert.ok(C.validatePackage(p).issues.some(i => i.where === 'g3-math-groups-check-a-1' && /Picture \(beaker\)/.test(i.message))); });
test('text alternatives do not give the total away', () => { assert.equal(C.describe({ kind: 'groups', groups: 3, each: 4 }), '3 groups with 4 dots in each group.'); assert.ok(!C.describe({ kind: 'array', rows: 3, cols: 7 }).includes('21')); });
test('practice alone never changes a skill level', () => { const r = practice(C.emptyRecord(), G, 6, 0); assert.equal(state(r, G, 0), 'not_assessed'); assert.equal(C.skillStatus(r, G, now0).practiced, 6); });
test('skill levels follow the stated rule', () => { const e = C.emptyRecord(); assert.equal(state(take(e, 'check', G, 5, 0), G, 0), 'proficient'); assert.equal(state(take(e, 'check', G, 4, 0), G, 0), 'proficient'); assert.equal(state(take(e, 'check', G, 3, 0), G, 0), 'developing'); assert.equal(state(take(e, 'check', G, 2, 0), G, 0), 'beginning'); });
test('two right placement answers are not enough for proficient', () => { let r = C.emptyRecord(); r.answers = [0, 1].map(i => ({ session: 'x', item: `i${i}`, skill: G, use: 'placement', ok: true, clean: true, counts: true, at: now0 })); assert.equal(state(r, G, 0), 'developing'); });
test('a repeat check uses the other form, then stops counting for two weeks', () => { let r = take(C.emptyRecord(), 'check', G, 2, 0); const b = C.chooseForm(course, r, 'check', G, at(1)); assert.equal(b.form, 'B'); assert.ok(b.counts); r = take(r, 'check', G, 2, 1); const c = C.chooseForm(course, r, 'check', G, at(2)); assert.equal(c.counts, false); assert.equal(c.availableOn, at(14)); r = take(r, 'check', G, 5, 2); assert.equal(state(r, G, 2), 'beginning', 'a repeat cannot raise the level'); assert.equal(C.chooseForm(course, r, 'check', G, at(16)).counts, true); });
test('losing a skill later shows as needs review, and it can be won back', () => { let r = take(C.emptyRecord(), 'check', G, 5, 0); assert.equal(C.skillStatus(r, G, at(13)).reviewDue, false); assert.equal(C.skillStatus(r, G, at(14)).reviewDue, true); r = take(r, 'retention', G, 0, 15); assert.equal(state(r, G, 15), 'needs_review'); r = take(r, 'check', G, 5, 16); assert.equal(state(r, G, 16), 'proficient'); });
test('next steps: start, lesson, practice, check, second explanation, new check', () => {
  const first = (r, d) => { const s = C.nextSteps(course, r, at(d))[0]; return `${s.kind}:${s.scope}`; }; let r = C.emptyRecord(); assert.equal(first(r, 0), 'placement:g3-math'); assert.ok(C.nextSteps(course, r, now0).some(s => s.kind === 'lesson' && s.scope === G));
  r = { ...r, visits: { [G]: { lesson: at(0) } } }; assert.equal(first(r, 0), `practice:${G}`); r = practice(r, G, 4, 0); assert.equal(first(r, 0), `check:${G}`);
  r = take(r, 'check', G, 1, 1); assert.equal(first(r, 1), `review:${G}`); r = { ...r, visits: { [G]: { lesson: at(0), review: at(2) } } }; assert.equal(first(r, 2), `practice:${G}`); r = practice(r, G, 4, 3); assert.equal(first(r, 3), `check:${G}`); assert.equal(C.chooseForm(course, r, 'check', G, at(3)).form, 'B');
  r = take(r, 'check', G, 5, 4); assert.equal(state(r, G, 4), 'proficient'); assert.equal(first(r, 4), `lesson:${AR}`);
});
test('a weak earlier skill is suggested first', () => { let r = take(C.emptyRecord(), 'check', G, 3, 0); r = take(r, 'check', DIV, 1, 1); r = { ...r, visits: { [G]: { lesson: at(0), review: at(2) } } }; assert.ok(C.nextSteps(course, r, at(2)).some(s => s.kind === 'practice' && s.scope === G)); });
test('placement stops after two unsure skills', () => { const m = (s, ok) => ({ skill: s, ok }); assert.equal(C.placementStop([m('a', true), m('a', false)]), false); assert.equal(C.placementStop([m('a', true), m('a', false), m('b', false), m('b', true)]), true); assert.equal(C.placementStop([m('a', false), m('a', false), m('b', true), m('b', true)]), false); });
test('starting later keeps every result', () => { let r = take(C.emptyRecord(), 'check', G, 5, 0); const before = r.answers.length; r = { ...r, startSkill: DIV }; assert.equal(r.answers.length, before); const s = C.nextSteps(course, r, at(1)); assert.ok(s.some(x => x.scope === DIV)); assert.ok(!s.some(x => x.scope === AR)); });
test('every skill proficient leads to unit assessments, then to the challenge', () => { let r = C.emptyRecord(); for (const b of course.bundles) r = take(r, 'check', b.skill.id, 5, 0); assert.deepEqual(C.nextSteps(course, r, at(1)).map(s => s.kind), ['unit', 'unit', 'unit']); for (const u of course.course.units) r = take(r, 'unit', u.id, 99, 1); assert.equal(C.nextSteps(course, r, at(1))[0].kind, 'challenge'); });
test('no suggestion or level label uses the old word Proficient', () => {
  let r = C.emptyRecord(); const seen = []; const note = () => C.nextSteps(course, r, now0).forEach(s => seen.push(`${s.title} ${s.reason}`)); note(); for (const b of course.bundles) { r = take(r, 'check', b.skill.id, 5, 0); note(); }
  assert.ok(seen.some(t => t.includes('Every skill in this unit is on track.')), 'the unit assessment reason was reached'); assert.deepEqual([...seen, ...Object.values(C.STATE_LABEL)].filter(t => /proficient/i.test(t)), []);
});
test('saved results: checking and joining', () => { const a = { version: 1, learners: { l1: take(C.emptyRecord(), 'check', G, 5, 0) } }; assert.ok(C.validFile(clone(a))); const m = C.mergeFiles(a, clone(a)); assert.deepEqual(m.learners.l1.answers.length, 5); const b = { version: 1, learners: { l1: { ...C.emptyRecord(), answers: [{ ...a.learners.l1.answers[0], session: 'other' }] }, l2: C.emptyRecord() } }; const j = C.mergeFiles(a, b); assert.equal(j.learners.l1.answers.length, 6); assert.ok(j.learners.l2); for (const bad of [null, {}, { version: 2, learners: {} }, { version: 1, learners: { l: { answers: [{}], sessions: [], visits: {} } } }, JSON.parse('{"version":1,"learners":{"__proto__":{"answers":[],"sessions":[],"visits":{}}}}')]) assert.equal(C.validFile(bad), false); });
console.log(`Passed: ${n} curriculum tests.`);
