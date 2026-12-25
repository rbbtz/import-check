{
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const { parse, match, check, toCsv, letter } = ImportCheck;
  const t = new Date();
  const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  let schema = SCHEMA, file, map, answers, result, original, tab = 'all';

  function load(text) {
    file = parse(text); answers = {}; tab = 'all';
    map = match(file.headers, file.rows, schema);
    draw();
  }

  const ready = (r) => r.tally.fine + r.tally.fixed;
  // How many more rows load if this one question is answered.
  const gain = (q) => ready(check(file, schema, map, { ...answers, [q.id]: q.options[0][0] }, today)) - ready(result);

  const INK = { ready: '#253122', ask: '#f48067', copy: '#fff' };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const kind = (o) => (o.state === 'fine' || o.state === 'fixed' ? 'ready' : o.state);
  let shown = [], lit = null, frame = 0;

  // One tick for each row, in the customer's own order. A large file shares ticks, and the worst state wins.
  function strip(done = 1) {
    const c = $('strip'), w = c.clientWidth, h = c.clientHeight - parseFloat(getComputedStyle(c).paddingTop) * 2; if (!w) return;
    const d = devicePixelRatio || 1; c.width = w * d; c.height = h * d;
    const g = c.getContext('2d'); g.scale(d, d);
    const rows = result.rows, n = Math.min(rows.length, Math.floor(w / 1.4)), step = w / n, thick = Math.max(1, Math.round(step * 0.62 * d) / d);
    const rank = { copy: 0, ready: 1, ask: 2 };
    for (let i = 0; i < n; i++) {
      const from = Math.floor((i * rows.length) / n), to = Math.max(from + 1, Math.floor(((i + 1) * rows.length) / n));
      let k = 'copy', hit = false;
      for (let r = from; r < to; r++) { const s = i / n <= done ? kind(rows[r]) : shown[r]; if (rank[s] > rank[k]) k = s; if (lit && lit.has(r)) hit = true; }
      const tall = lit ? (hit ? h : h * 0.34) : h, x = Math.round(i * step * d) / d;
      g.globalAlpha = lit && !hit ? 0.35 : 1;
      if (k === 'copy') { g.strokeStyle = '#55604f'; g.strokeRect(x + 0.5, h - tall + 0.5, Math.max(0.5, thick - 1), tall - 1); }
      else { g.fillStyle = INK[k]; g.fillRect(x, h - tall, thick, tall); }
    }
  }
  function sweep() {
    cancelAnimationFrame(frame);
    if (still || shown.length !== result.rows.length) { shown = result.rows.map(kind); strip(); return; }
    const t0 = performance.now();
    const tick = (t) => { const p = Math.min(1, Math.max(0, (t - t0) / 700)); strip(p); if (p < 1) frame = requestAnimationFrame(tick); else shown = result.rows.map(kind); };
    frame = requestAnimationFrame(tick);
  }
  function trace(q) {
    lit = q ? new Set(q.rows) : null;
    $('trace').textContent = q ? `${q.rows.length} ${q.rows.length === 1 ? 'row has' : 'rows have'} this problem` : '';
    strip();
  }

  function draw() {
    result = check(file, schema, map, answers, today);
    original = check(file, schema, map, {}, today);
    const n = result.rows.length, r = ready(result);
    const open = result.questions.filter((q) => q.options).map((q) => ({ q, gain: gain(q) })).sort((a, b) => b.gain - a.gain);
    const best = open[0] && open[0].gain > 0 ? open[0].gain : 0;
    $('headline').textContent = `${r} of ${n} rows can load now.` + (best ? ` One answer frees ${best} more.` : result.questions.length ? ` ${result.tally.ask} ${result.tally.ask === 1 ? 'is' : 'are'} waiting on the customer.` : ' Nothing is waiting.');
    $('strip').setAttribute('aria-label', `Every row in the file in order. ${r} ready, ${result.tally.ask} waiting for an answer, ${result.tally.copy} exact copies left out.`);
    $('first').textContent = `Row ${result.rows[0].line}`; $('last').textContent = `Row ${result.rows[n - 1].line}`;
    $('tally').innerHTML = [['', r, 'ready to load'], ['ask', result.tally.ask, 'waiting for an answer'], ['copy', result.tally.copy, 'exact copies left out']].map(([c, v, l]) => `<li class="${c}"><i></i><b>${v}</b> ${l}</li>`).join('');
    lit = null; $('trace').textContent = ''; sweep();

    const gains = Object.fromEntries(open.map((o) => [o.q.id, o.gain]));
    const done = original.questions.filter((q) => answers[q.id]);
    const line = (q) => result.rows[q.rows[0]].line;
    $('qintro').textContent = result.questions.length || done.length ? 'Each problem is one question, however many rows it affects. If you already know the answer, choose it.' : 'There is nothing to ask.';
    $('questions').innerHTML = [...result.questions, ...done].map((q) => {
      const said = answers[q.id], free = !said && gains[q.id] > 0 ? ` An answer frees ${gains[q.id]}.` : '';
      const opts = !q.options ? '<span class="small">Only the customer can answer this.</span>'
        : q.options.length <= 3 ? `<div class="opts">${q.options.map(([v, l]) => `<button type="button" data-q="${esc(q.id)}" data-v="${esc(v)}" aria-pressed="${said === v}">${esc(l)}</button>`).join('')}</div>`
          : `<select data-q="${esc(q.id)}" aria-label="Answer"><option value="">Not answered</option>${q.options.map(([v, l]) => `<option value="${esc(v)}"${said === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      return `<li data-id="${esc(q.id)}" class="${said ? 'done' : ''}"><b>${esc(q.text)}</b><small>${q.rows.length} ${q.rows.length === 1 ? 'row' : 'rows'}, starting at row ${line(q)}.${free}</small>${opts}</li>`;
    }).join('');

    const fixedRows = result.rows.filter((o) => Object.values(o.cells).some((c) => c.why)).length;
    $('tabs').innerHTML = [['all', 'All rows', n], ['ask', 'Waiting', result.tally.ask], ['ready', 'Ready', r], ['copy', 'Copies', result.tally.copy]].map(([k, l, v]) => `<button type="button" data-t="${k}" aria-pressed="${tab === k}">${l} ${v}</button>`).join('');
    table(); mapping();
    $('letter').textContent = letter(result);
    $('cleantext').textContent = `${r} rows in the product's format. ${fixedRows} rows had at least one safe fix. The original value stays above each fix in the table.`;
  }

  function table(found) {
    const all = result.rows.filter((o) => tab === 'all' || (tab === 'ready' ? o.state === 'fine' || o.state === 'fixed' : o.state === tab));
    const LIMIT = 300, start = found === undefined || all.length <= LIMIT ? 0 : Math.max(0, found - 10);
    const rows = all.slice(start, start + LIMIT);
    const cols = schema.filter((f) => map[f.id] >= 0);
    $('table').innerHTML = `<thead><tr><th scope="col">Row</th>${cols.map((f) => `<th scope="col">${f.name}</th>`).join('')}</tr></thead><tbody>${rows.map((o) => {
      const from = o.copyOf === undefined ? o : null;
      return `<tr${o.r === found ? ' class="found"' : ''}><td>${o.line}</td>${cols.map((f) => {
        if (!from) return `<td><s>${esc(file.rows[o.r][map[f.id]] || '')}</s></td>`;
        const c = o.cells[f.id];
        const cls = c.ask ? 'ask' : c.why ? 'fixed' : '';
        const spaces = c.why === 'Extra spaces removed';
        return `<td class="${cls}"${c.why ? ` title="${esc(c.why)}"` : ''}>${c.why && !c.ask ? `<s>${spaces ? 'extra spaces' : esc(c.was)}</s>` : ''}${esc(c.now) || (c.ask ? 'Missing' : '')}</td>`;
      }).join('')}</tr>`;
    }).join('')}</tbody>`;
    $('more').textContent = all.length > LIMIT ? `Showing ${LIMIT} of ${all.length} rows. Choose a spot on the strip to jump there. The clean file includes every ready row.` : rows.length ? '' : 'No rows here.';
    const row = document.querySelector('tr.found');
    $('scroll').scrollTop = row ? row.offsetTop - 120 : 0;
  }

  function mapping() {
    $('map').innerHTML = schema.map((f) => `<label>${f.name}<select data-f="${f.id}"><option value="-1">Not in the file</option>${file.headers.map((h, i) => `<option value="${i}"${map[f.id] === i ? ' selected' : ''}>${esc(h.trim() || `Column ${i + 1}`)}</option>`).join('')}</select></label>`).join('');
    const spare = file.headers.filter((h, i) => !Object.values(map).includes(i));
    if (spare.length) $('map').insertAdjacentHTML('beforeend', `<p class="small">Not imported: ${spare.map((h) => esc(h.trim())).join(', ')}</p>`);
  }

  async function copy(text, node, ok) {
    try { await navigator.clipboard.writeText(text); $('said').textContent = ok; if (node) node.textContent = 'Copied'; }
    catch { $('said').textContent = 'The browser blocked copying. Select the text instead.'; if (node) node.textContent = 'Copy was blocked'; }
  }
  function answer(q, v) {
    if (v && answers[q] !== v) answers[q] = v; else delete answers[q];
    draw(); [...document.querySelectorAll('[data-q]')].find((s) => s.dataset.q === q && (!s.dataset.v || s.dataset.v === v))?.focus({ preventScroll: true });
  }
  $('questions').onchange = (e) => { if (e.target.matches('select')) answer(e.target.dataset.q, e.target.value); };
  $('questions').onclick = (e) => { if (e.target.dataset.v !== undefined) answer(e.target.dataset.q, e.target.dataset.v); };
  const over = (e) => { const li = e.target.closest('li'); const q = li && original.questions.find((x) => x.id === li.dataset.id); trace(q || null); };
  $('questions').onpointerover = over; $('questions').onfocusin = over;
  $('questions').onpointerleave = () => trace(null);
  $('strip').onclick = (e) => {
    const c = $('strip').getBoundingClientRect(), n = result.rows.length;
    const r = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - c.left) / c.width) * n)));
    tab = 'all'; document.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === 'all')); table(r);
    if (innerWidth <= 900) $('scroll').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  };
  $('tabs').onclick = (e) => { const k = e.target.dataset.t; if (!k) return; tab = k; document.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === k)); table(); };
  $('map').onchange = (e) => {
    const col = +e.target.value, id = e.target.dataset.f;
    for (const k of Object.keys(map)) if (map[k] === col && k !== id) delete map[k];
    if (col < 0) delete map[id]; else map[id] = col;
    answers = {}; draw();
  };
  $('copyletter').onclick = (e) => { copy($('letter').textContent, e.target, ''); setTimeout(() => { e.target.textContent = 'Copy the message'; }, 2500); };
  $('copycsv').onclick = () => copy(toCsv(result, schema), null, `${ready(result)} rows copied.`);
  if (/claude/.test(location.hostname)) $('download').hidden = true; // downloads are blocked inside that preview
  $('download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCsv(result, schema)], { type: 'text/csv' }));
    a.download = 'clean-import.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  // One import teaches the next.
  const names = (l) => l.map(esc).join(', ');
  $('saverecipe').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(Recipe.save(schema, file.headers, map, answers), null, 2)], { type: 'application/json' }));
    a.download = 'import-recipe.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    $('again').innerHTML = `<p>Saved ${Object.keys(map).length} column matches and ${Object.keys(answers).length} ${Object.keys(answers).length === 1 ? 'answer' : 'answers'}.</p>`;
  };
  const pickFile = (id, run) => { $(id).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { run(await f.text(), f.name); } catch (err) { $('again').innerHTML = `<p>${esc(err instanceof SyntaxError ? 'That file is not a saved recipe.' : err.message)}</p>`; } e.target.value = ''; }; };
  pickFile('recipe', (text) => {
    const r = Recipe.use(JSON.parse(text), file.headers); schema = r.schema; map = r.map; answers = r.answers; draw();
    $('again').innerHTML = `<p>Recipe applied. ${ready(result)} of ${result.rows.length} rows are ready.</p>${r.missing.length ? `<p>These columns were in the last file and are not in this one: ${names(r.missing)}.</p>` : ''}${r.extra.length ? `<p>These columns are not in the recipe: ${names(r.extra)}.</p>` : ''}`;
  });
  pickFile('template', (text, name) => {
    schema = Recipe.schemaFrom(parse(text)); answers = {}; map = match(file.headers, file.rows, schema); tab = 'all'; draw();
    $('again').innerHTML = `<p>Now checking against ${esc(name)}. ${schema.map((f) => `${esc(f.name)} is ${{ code: 'an ID', text: 'text', whole: 'a whole number', money: 'an amount', date: 'a date', email: 'an email address', choice: 'a fixed list' }[f.type]}`).join('. ')}.</p>`;
  });
  pickFile('lastfile', (text) => {
    const d = Recipe.since(parse(text), result, schema), list = (l, f) => (l.length ? `<ul>${l.slice(0, 12).map((x) => `<li>${f(x)}</li>`).join('')}${l.length > 12 ? `<li>${l.length - 12} more</li>` : ''}</ul>` : '');
    $('again').innerHTML = `<p><b>${d.added.length}</b> new, <b>${d.changed.length}</b> changed, <b>${d.gone.length}</b> no longer in the file, <b>${d.same}</b> the same.${d.waiting ? ` ${d.waiting} still waiting on an answer were not compared.` : ''}</p>${list(d.changed, (x) => `Row ${x.line}, ${esc(x.id)}: ${x.moved.map((m) => `${esc(m.field)} was ${esc(m.was || 'blank')}, now ${esc(m.now || 'blank')}`).join('; ')}`)}${d.gone.length ? `<p>Ask before removing these: ${names(d.gone.slice(0, 20))}${d.gone.length > 20 ? ` and ${d.gone.length - 20} more` : ''}.</p>` : ''}`;
  });
  $('file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    $('filesaid').className = 'on'; const text = await f.text(), p = parse(text);
    if (p.headers.length < 2 || !p.rows.length || p.rows.length > 20000) { $('filesaid').textContent = p.rows.length > 20000 ? 'This page handles up to 20,000 rows.' : 'That file does not look like a CSV with a header row.'; return; }
    load(text); $('reset').hidden = false; $('filesaid').textContent = f.name; scrollTo(0, 0);
  };
  $('reset').onclick = () => { schema = window.SCHEMA; $('again').innerHTML = ''; load(SAMPLE); $('reset').hidden = true; $('file').value = ''; $('filesaid').textContent = 'Sample equipment list'; $('filesaid').className = ''; scrollTo(0, 0); };
  load(SAMPLE);
  new ResizeObserver(() => strip()).observe($('strip'));
}
