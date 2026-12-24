#!/usr/bin/env node
// Usage: node bin/import-check.js customer.csv [--template product.csv] [--recipe customer.json] [--last clean.csv] [--out clean.csv] [--letter letter.txt]
// Exits with 1 when something still needs an answer, so a scheduled import can stop and ask.
const fs = require('node:fs'), { parse, match, check, toCsv, letter } = require('../src/check.js'), Recipe = require('../src/recipe.js');
const args = process.argv.slice(2), file = args[0], opt = {};
for (let i = 1; i < args.length; i += 2) opt[args[i].replace(/^--/, '')] = args[i + 1];
if (!file || file.startsWith('--')) { console.error('Usage: import-check customer.csv [--template product.csv] [--recipe customer.json] [--last clean.csv] [--out clean.csv] [--letter letter.txt]'); process.exit(2); }
const read = (f) => fs.readFileSync(f, 'utf8'), data = parse(read(file));
let schema = opt.template ? Recipe.schemaFrom(parse(read(opt.template))) : require('../src/schema.js'), map, answers = {};
if (opt.recipe) { const r = Recipe.use(JSON.parse(read(opt.recipe)), data.headers); ({ schema, map, answers } = r); if (r.missing.length) console.log(`Missing since last time: ${r.missing.join(', ')}`); }
map = map || match(data.headers, data.rows, schema);
const result = check(data, schema, map, answers), t = result.tally;
console.log(`${t.fine + t.fixed} of ${result.rows.length} rows are ready. ${t.ask} are waiting on ${result.questions.length} ${result.questions.length === 1 ? 'question' : 'questions'}. ${t.copy} exact copies left out.`);
if (opt.last) { const d = Recipe.since(parse(read(opt.last)), result, schema); console.log(`Since last time: ${d.added.length} new, ${d.changed.length} changed, ${d.gone.length} gone, ${d.same} the same.`); }
if (opt.out) fs.writeFileSync(opt.out, toCsv(result, schema));
if (opt.letter) fs.writeFileSync(opt.letter, `${letter(result)}\n`);
process.exit(result.questions.length ? 1 : 0);
