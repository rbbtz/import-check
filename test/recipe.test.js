const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process');
const C = require('../src/check.js'), R = require('../src/recipe.js'), schema = require('../src/schema.js');
const text = fs.readFileSync(path.join(__dirname, '../data/sample.csv'), 'utf8'), file = C.parse(text), map = C.match(file.headers, file.rows, schema), today = '2026-12-24';

test('a template becomes rules', () => {
  const s = R.schemaFrom(C.parse('Member ID,Full name*,Email,Start date,Plan,Monthly fee\n001,Ana,a@b.co,2026-01-02,Basic,10.00\n002,Bo,c@d.co,2026-01-03,Plus,20.00'));
  assert.deepEqual(s.map((f) => f.type), ['code', 'text', 'email', 'date', 'choice', 'money']);
  assert.deepEqual(s.filter((f) => f.required).map((f) => f.id), ['member_id', 'full_name']); assert.deepEqual(Object.keys(s[4].choices), ['Basic', 'Plus']);
});
test('checks a file against a different product', () => {
  const s = R.schemaFrom(C.parse('Member ID,Full name*,Start date\n001,Ana,2026-01-02')), f = C.parse('member id,full name,start date\n0101,Cy,03/14/2026\n0102,,03/15/2026');
  const r = C.check(f, s, C.match(f.headers, f.rows, s), {}, today); assert.equal(r.tally.ask, 1); assert.match(r.questions[0].text, /full name/);
});
test('a recipe answers the same questions next time and holds no customer rows', () => {
  const first = C.check(file, schema, map, {}, today), q = first.questions.find((x) => x.id.startsWith('date:')), saved = JSON.parse(JSON.stringify(R.save(schema, file.headers, map, { [q.id]: 'month' })));
  const u = R.use(saved, file.headers), again = C.check(file, u.schema, u.map, u.answers, today);
  assert.ok(!again.questions.some((x) => x.id === q.id)); assert.deepEqual(u.missing, []); assert.ok(!JSON.stringify(saved).includes(file.rows[0][0]));
});
test('a recipe reports a column that went missing', () => { const u = R.use(R.save(schema, file.headers, map, {}), file.headers.slice(1)); assert.equal(u.missing.length + Object.keys(u.map).length, Object.keys(map).length); });
test('finds new, changed and missing rows since last time', () => {
  const result = C.check(file, schema, map, {}, today), last = C.parse(C.toCsv(result, schema)); assert.deepEqual((({ added, changed, gone }) => [added.length, changed.length, gone.length])(R.since(last, result, schema)), [0, 0, 0]);
  const at = last.headers.indexOf('location'); last.rows[0][at] = 'Old room'; const removed = last.rows.pop(); last.rows.push([...removed.map(() => ''),]); last.rows[last.rows.length - 1][0] = 'GONE-1';
  const d = R.since(last, result, schema); assert.equal(d.changed.length, 1); assert.equal(d.changed[0].moved[0].was, 'Old room'); assert.equal(d.added.length, 1); assert.deepEqual(d.gone, ['GONE-1']);
});
test('refuses a file that is not a recipe', () => assert.throws(() => R.use({ a: 1 }, []), /not a saved recipe/));
test('the command stops when there are questions and writes both files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ic-')), r = spawnSync(process.execPath, [path.join(__dirname, '../bin/import-check.js'), path.join(__dirname, '../data/sample.csv'), '--out', `${dir}/a.csv`, '--letter', `${dir}/b.txt`], { encoding: 'utf8' });
  assert.equal(r.status, 1); assert.match(r.stdout, /137 of 243 rows are ready/); assert.equal(C.parse(fs.readFileSync(`${dir}/a.csv`, 'utf8')).rows.length, 137); assert.match(fs.readFileSync(`${dir}/b.txt`, 'utf8'), /questions/);
});
