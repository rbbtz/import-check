const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SCHEMA = require('../src/schema.js');
const C = require('../src/check.js');
const TODAY = '2026-12-22';
const sample = C.parse(fs.readFileSync(path.join(__dirname, '../data/sample.csv'), 'utf8'));
const planted = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/planted.json'), 'utf8'));
const map = C.match(sample.headers, sample.rows, SCHEMA);
const run = (answers) => C.check(sample, SCHEMA, map, answers, TODAY);
const small = (lines, answers) => { const f = C.parse(['Item code,Item name,Quantity,Status,Purchase date,Unit cost', ...lines].join('\n')); return C.check(f, SCHEMA, C.match(f.headers, f.rows, SCHEMA), answers, TODAY); };

test('reads quotes, line breaks inside quotes and other separators', () => {
  assert.deepEqual(C.parse('a,b\r\n"x, ""y""","1\n2"\r\n').rows, [['x, "y"', '1\n2']]);
  assert.deepEqual(C.parse('a;b\n1;2').rows, [['1', '2']]);
});
test('row numbers match the spreadsheet when there are blank lines', () => assert.deepEqual(C.parse('a,b\n1,2\n\n3,4\n').lines, [2, 4]));
test('matches every column in the sample', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(map).map(([k, i]) => [k, sample.headers[i].trim()])), {
    item_code: 'Asset #', item_name: 'Description', category: 'Type', serial_number: 'S/N', location: 'Site / Room', quantity: 'Qty', unit_cost: 'Cost (USD)', purchase_date: 'Date Purchased', status: 'Condition', contact_email: 'Owner Email' });
});
test('knows when a date can be read two ways', () => {
  assert.deepEqual(C.readDate('03/04/2024'), { monthFirst: '2024-03-04', dayFirst: '2024-04-03' });
  assert.equal(C.readDate('25/03/2024').iso, '2024-03-25');
  assert.equal(C.readDate('04/04/2024').iso, '2024-04-04');
  assert.equal(C.readDate('02/30/2024').iso, null);
  assert.equal(C.readDate('Mar 4, 2024').iso, '2024-03-04');
});
test('uses the rest of the column to settle a date', () => {
  const r = small(['1,Pump,1,In use,03/04/2024,5', '2,Pump,1,In use,03/25/2024,5']);
  assert.equal(r.rows[0].cells.purchase_date.now, '2024-03-04'); assert.equal(r.questions.length, 0);
});
test('asks when the column points both ways', () => {
  const lines = ['1,Pump,1,In use,03/04/2024,5', '2,Pump,1,In use,03/25/2024,5', '3,Pump,1,In use,25/03/2024,5'];
  assert.equal(small(lines).questions[0].id, 'date:purchase_date');
  assert.equal(small(lines, { 'date:purchase_date': 'day' }).rows[0].cells.purchase_date.now, '2024-04-03');
});
test('asks about a date that cannot exist', () => assert.equal(small(['1,Pump,1,In use,13/13/2024,5']).questions[0].id, 'baddate:purchase_date'));
test('reads money in both styles and refuses to guess', () => {
  assert.equal(C.readMoney('$1,200.5'), '1200.50'); assert.equal(C.readMoney('1.200,50'), '1200.50'); assert.equal(C.readMoney('about 40'), null);
});
test('finds every planted mistake it should ask about', () => {
  const asked = (prefix) => run().questions.filter((q) => q.id.startsWith(prefix)).flatMap((q) => q.rows).sort((a, b) => a - b);
  const want = (k) => [...planted[k]].sort((a, b) => a - b);
  assert.deepEqual(asked('zeros'), want('lost zero')); assert.deepEqual(asked('rounded'), want('rounded by Excel'));
  assert.deepEqual(asked('choice'), want('unknown status')); assert.deepEqual(asked('email'), want('bad email'));
  assert.deepEqual(asked('empty'), want('missing name')); assert.deepEqual(asked('negative'), want('negative quantity'));
  assert.ok(asked('same').includes(planted['same code, different item'][0]));
  assert.deepEqual(run().rows.filter((o) => o.state === 'copy').map((o) => o.r), want('exact copy'));
});
test('fixes every planted mistake it should fix', () => {
  const r = run();
  for (const [kind, id] of [['money', 'unit_cost'], ['status words', 'status'], ['email form', 'contact_email'], ['spaces', 'item_name']]) for (const i of planted[kind]) assert.ok(r.rows[i].cells[id].why, `${kind} ${i}`);
});
test('answers move rows from waiting to ready', () => {
  const a = run().tally, b = run({ 'date:purchase_date': 'month', 'zeros:item_code': 'yes', 'choice:loaner': 'In use' }).tally;
  assert.equal(a.fine + a.fixed, 137); assert.equal(b.fine + b.fixed, 228); assert.equal(b.ask, 12);
});
test('the clean file holds only ready rows and disarms formulas', () => {
  assert.equal(C.toCsv(run(), SCHEMA).trim().split('\n').length, 138);
  assert.match(C.toCsv(small(['1,=HYPERLINK("x"),1,In use,2024-01-01,5']), SCHEMA), /'=HYPERLINK/);
});
test('the customer message counts rows the way the page does', () => assert.match(C.letter(run()), /137 of the 243 rows[\s\S]*8 questions/));
