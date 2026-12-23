{
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const { parse, match, check, toCsv, letter } = ImportCheck;
  const t = new Date();
  const today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  let file, map, answers, result, original, tab = 'all';

  function load(text) {
    file = parse(text); answers = {}; tab = 'all';
    map = match(file.headers, file.rows, SCHEMA);
    draw();
  }

  const ready = (r) => r.tally.fine + r.tally.fixed;
  // How many more rows load if this one question is answered.
  const gain = (q) => ready(check(file, SCHEMA, map, { ...answers, [q.id]: q.options[0][0] }, today)) - ready(result);

  function draw() {
    result = check(file, SCHEMA, map, answers, today);
    original = check(file, SCHEMA, map, {}, today);
    const n = result.rows.length, r = ready(result);
    const open = result.questions.filter((q) => q.options).map((q) => ({ q, gain: gain(q) })).sort((a, b) => b.gain - a.gain);
    const best = open[0] && open[0].gain > 0 ? open[0].gain : 0;
    $('headline').textContent = `${r} of ${n} rows can load now.` + (best ? ` One answer frees ${best} more.` : result.questions.length ? ` ${result.tally.ask} ${result.tally.ask === 1 ? 'is' : 'are'} waiting on the customer.` : ' Nothing is waiting.');
    $('bar').innerHTML = [['ready', r], ['ask', result.tally.ask], ['copy', result.tally.copy]].filter((x) => x[1]).map(([c, v]) => `<i class="${c}" style="flex:${v}"></i>`).join('');
    $('bar').setAttribute('aria-label', `${r} rows ready, ${result.tally.ask} waiting for an answer, ${result.tally.copy} exact copies left out.`);
    $('tally').innerHTML = [['', r, 'Ready to load'], ['ask', result.tally.ask, 'Waiting for an answer'], ['', result.tally.copy, 'Exact copies left out']].map(([c, v, l]) => `<div class="${c}"><dd>${v}</dd><dt>${l}</dt></div>`).join('');

    const gains = Object.fromEntries(open.map((o) => [o.q.id, o.gain]));
    const done = original.questions.filter((q) => answers[q.id]);
    const line = (q) => result.rows[q.rows[0]].line;
    $('qintro').textContent = result.questions.length || done.length ? 'Each problem is one question, however many rows it affects. If you already know an answer, choose it here.' : 'There is nothing to ask.';
    $('questions').innerHTML = [...result.questions, ...done].map((q) => {
      const said = answers[q.id];
      return `<li class="${said ? 'done' : ''}"><div><b>${esc(q.text)}</b><small>${q.rows.length} ${q.rows.length === 1 ? 'row' : 'rows'}, starting at row ${line(q)}</small></div><div>${q.options
        ? `<select data-q="${esc(q.id)}" aria-label="Answer"><option value="">Not answered</option>${q.options.map(([v, l]) => `<option value="${esc(v)}"${said === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>${!said && gains[q.id] > 0 ? `<span class="chip">Frees ${gains[q.id]} ${gains[q.id] === 1 ? 'row' : 'rows'}</span>` : ''}`
        : '<span class="small">Only the customer can answer this.</span>'}</div></li>`;
    }).join('');

    const fixedRows = result.rows.filter((o) => Object.values(o.cells).some((c) => c.why)).length;
    $('tabs').innerHTML = [['all', 'All', n], ['ask', 'Needs an answer', result.tally.ask], ['ready', 'Ready', r], ['copy', 'Copies', result.tally.copy]].map(([k, l, v]) => `<button type="button" data-t="${k}" aria-pressed="${tab === k}">${l} ${v}</button>`).join('');
    table(); mapping();
    $('letter').textContent = letter(result);
    $('cleantext').textContent = `${r} rows in the product's format. ${fixedRows} rows in the file had at least one safe fix, and the original value stays visible in the table above.`;
  }

  function table() {
    const rows = result.rows.filter((o) => tab === 'all' || (tab === 'ready' ? o.state === 'fine' || o.state === 'fixed' : o.state === tab));
    const LIMIT = 100;
    const cols = SCHEMA.filter((f) => map[f.id] >= 0);
    $('table').innerHTML = `<thead><tr><th scope="col">Row</th>${cols.map((f) => `<th scope="col">${f.name}</th>`).join('')}</tr></thead><tbody>${rows.slice(0, LIMIT).map((o) => {
      const from = o.copyOf === undefined ? o : null;
      return `<tr><td>${o.line}</td>${cols.map((f) => {
        if (!from) return `<td><s>${esc(file.rows[o.r][map[f.id]] || '')}</s></td>`;
        const c = o.cells[f.id];
        const cls = c.ask ? 'ask' : c.why ? 'fixed' : '';
        const spaces = c.why === 'Extra spaces removed';
        return `<td class="${cls}"${c.why ? ` title="${esc(c.why)}"` : ''}>${c.why && !c.ask ? `<s>${spaces ? 'extra spaces' : esc(c.was)}</s>` : ''}${esc(c.now) || (c.ask ? 'Missing' : '')}</td>`;
      }).join('')}</tr>`;
    }).join('')}</tbody>`;
    $('more').textContent = rows.length > LIMIT ? `Showing the first ${LIMIT} of ${rows.length} rows. The clean file includes every ready row.` : rows.length ? '' : 'No rows here.';
  }

  function mapping() {
    $('map').innerHTML = SCHEMA.map((f) => `<label>${f.name}<select data-f="${f.id}"><option value="-1">Not in the file</option>${file.headers.map((h, i) => `<option value="${i}"${map[f.id] === i ? ' selected' : ''}>${esc(h.trim() || `Column ${i + 1}`)}</option>`).join('')}</select></label>`).join('');
    const spare = file.headers.filter((h, i) => !Object.values(map).includes(i));
    if (spare.length) $('map').insertAdjacentHTML('beforeend', `<p class="small">Not imported: ${spare.map((h) => esc(h.trim())).join(', ')}</p>`);
  }

  async function copy(text, node, ok) {
    try { await navigator.clipboard.writeText(text); $('said').textContent = ok; if (node) node.textContent = 'Copied'; }
    catch { $('said').textContent = 'The browser blocked copying. Select the text instead.'; if (node) node.textContent = 'Copy was blocked'; }
  }
  $('questions').onchange = (e) => { const q = e.target.dataset.q; if (!q) return; if (e.target.value) answers[q] = e.target.value; else delete answers[q]; draw(); [...document.querySelectorAll('[data-q]')].find((s) => s.dataset.q === q)?.focus({ preventScroll: true }); };
  $('tabs').onclick = (e) => { const k = e.target.dataset.t; if (!k) return; tab = k; document.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === k)); table(); };
  $('map').onchange = (e) => {
    const col = +e.target.value, id = e.target.dataset.f;
    for (const k of Object.keys(map)) if (map[k] === col && k !== id) delete map[k];
    if (col < 0) delete map[id]; else map[id] = col;
    answers = {}; draw();
  };
  $('copyletter').onclick = (e) => { copy($('letter').textContent, e.target, ''); setTimeout(() => { e.target.textContent = 'Copy the message'; }, 2500); };
  $('copycsv').onclick = () => copy(toCsv(result, SCHEMA), null, `${ready(result)} rows copied.`);
  if (/claude/.test(location.hostname)) $('download').hidden = true; // downloads are blocked inside that preview
  $('download').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCsv(result, SCHEMA)], { type: 'text/csv' }));
    a.download = 'clean-import.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const text = await f.text(), p = parse(text);
    if (p.headers.length < 2 || !p.rows.length || p.rows.length > 20000) { $('filesaid').textContent = p.rows.length > 20000 ? 'This page handles up to 20,000 rows.' : 'That file does not look like a CSV with a header row.'; return; }
    load(text); $('reset').hidden = false; $('filesaid').textContent = `Showing ${f.name}.`; scrollTo(0, 0);
  };
  $('reset').onclick = () => { load(SAMPLE); $('reset').hidden = true; $('file').value = ''; $('filesaid').textContent = ''; scrollTo(0, 0); };
  load(SAMPLE);
}
