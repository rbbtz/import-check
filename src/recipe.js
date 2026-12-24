// Lets one good import teach the next: a saved recipe, a product's own template, and what changed since last time.
// No page or network code.
(function (root) {
  const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const clean = (h) => String(h).replace(/\s*(\*|\(required\)|\[required\])\s*$/i, '').trim();

  // Turns the template a product already gives its customers into rules. A star or "(required)" marks a must-have column.
  function schemaFrom(file) {
    if (file.headers.length < 2) throw new Error('A template needs a header row with at least two columns.');
    const used = new Set();
    return file.headers.map((raw, i) => {
      const name = clean(raw) || `Column ${i + 1}`, w = ` ${words(name)} `;
      const values = file.rows.map((r) => (r[i] || '').trim()).filter(Boolean), all = (re) => values.length > 0 && values.every((v) => re.test(v)), has = (re) => re.test(w);
      const distinct = [...new Set(values)];
      let type = 'text';
      if (all(/@\S+\.\S+$/) || has(/ e ?mail /)) type = 'email';
      else if (all(/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/) || has(/ (date|dob|birthday) /)) type = 'date';
      else if (all(/^[$€£]\s?\d[\d,.]*$|^\d+\.\d{2}$/) || has(/ (price|cost|amount|salary|total|fee) /)) type = 'money';
      else if (has(/ (id|code|sku|number|no) /) && !has(/ (phone|serial|house|street) /)) type = 'code';
      else if (all(/^\d+$/) || has(/ (qty|quantity|count|units|seats) /)) type = 'whole';
      else if (has(/ (status|type|stage|level|plan|tier|role) /) && distinct.length >= 2 && distinct.length <= 12) type = 'choice';
      let id = words(name).replace(/ /g, '_') || `column_${i + 1}`; while (used.has(id)) id += '_2'; used.add(id);
      const f = { id, name, type, also: [] };
      if (raw !== clean(raw) && /\*|required/i.test(raw)) f.required = true;
      if (type === 'code' && i === 0) { f.unique = true; f.required = true; }
      if (type === 'choice') f.choices = Object.fromEntries(distinct.map((v) => [v, [v.toLowerCase()]]));
      return f;
    });
  }

  // The recipe keeps column names and answers, never the customer's rows.
  const save = (schema, headers, map, answers) => ({ recipe: 1, schema, columns: Object.fromEntries(Object.entries(map).filter(([, c]) => c >= 0).map(([id, c]) => [id, headers[c].trim()])), answers: { ...answers } });

  function use(recipe, headers) {
    if (!recipe || recipe.recipe !== 1 || !Array.isArray(recipe.schema)) throw new Error('That is not a saved recipe.');
    const map = {}, missing = [], low = headers.map((h) => words(h));
    for (const [id, h] of Object.entries(recipe.columns || {})) { const at = low.indexOf(words(h)); if (at >= 0) map[id] = at; else missing.push(h); }
    return { schema: recipe.schema, map, answers: { ...recipe.answers }, missing, extra: headers.filter((h) => !Object.values(recipe.columns || {}).some((c) => words(c) === words(h))).map((h) => h.trim()) };
  }

  // Compares the rows that are ready now with the clean file from last time, by the one column that must be unique.
  function since(before, result, schema) {
    const key = schema.find((f) => f.unique) || schema[0], at = Object.fromEntries(before.headers.map((h, i) => [h.trim(), i]));
    if (!(key.id in at)) throw new Error(`The earlier file has no ${key.id} column. Choose a clean file this page made.`);
    const old = new Map(before.rows.map((r) => [r[at[key.id]], r])), out = { added: [], changed: [], same: 0, gone: [], waiting: 0 };
    const seen = new Set(), unsafe = (v) => (/^'[=+@\t-]/.test(v || '') ? v.slice(1) : v || '');
    for (const o of result.rows) {
      if (o.state === 'copy') continue;
      const id = o.cells[key.id] ? o.cells[key.id].now : ''; if (id) seen.add(id);
      if (o.state === 'ask') { out.waiting++; continue; }
      const was = old.get(id); if (!was) { out.added.push({ id, line: o.line }); continue; }
      const moved = schema.filter((f) => f.id in at && o.cells[f.id] && unsafe(was[at[f.id]]) !== o.cells[f.id].now).map((f) => ({ field: f.name, was: unsafe(was[at[f.id]]), now: o.cells[f.id].now }));
      moved.length ? out.changed.push({ id, line: o.line, moved }) : out.same++;
    }
    out.gone = [...old.keys()].filter((k) => !seen.has(k)); return out;
  }

  root.Recipe = { schemaFrom, save, use, since };
  if (typeof module !== 'undefined') module.exports = root.Recipe;
})(typeof window !== 'undefined' ? window : globalThis);
