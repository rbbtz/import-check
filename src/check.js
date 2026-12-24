// Reads a customer's file, matches its columns and sorts every cell into fine, fixed or needs an answer.
// No page or network code.
(function (root) {
  function parse(text) {
    text = text.replace(/^\uFEFF/, '');
    const first = text.slice(0, (text + '\n').search(/\r?\n/));
    const sep = [',', ';', '\t', '|'].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch;
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    // Keep the spreadsheet's own row numbers, so blank lines do not shift them.
    const full = rows.map((r, i) => ({ r, line: i + 1 })).filter((x) => x.r.some((c) => c.trim() !== ''));
    return { headers: full.length ? full[0].r : [], rows: full.slice(1).map((x) => x.r), lines: full.slice(1).map((x) => x.line) };
  }

  const words = (s) => s.toLowerCase().replace(/#/g, ' number').replace(/[^a-z0-9]+/g, ' ').trim();
  const share = (values, test) => { const v = values.map((x) => x.trim()).filter(Boolean); return v.length ? v.filter((x) => test.test(x)).length / v.length : 0; };
  const LOOKS = { email: /@\S+\.\S+$/, date: /^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$|^[a-z]{3,9}\.? \d{1,2},? \d{4}$/i, money: /^[$€£]?\s?-?\d[\d,.]*$/, whole: /^-?\d+$/ };

  // Scores every pairing on its header and on what the values look like, then takes the best pairs first.
  function match(headers, rows, schema) {
    const pairs = [];
    headers.forEach((h, col) => {
      const w = words(h), values = rows.slice(0, 200).map((r) => r[col] || '');
      for (const f of schema) {
        const names = [f.name, f.id, ...f.also].map(words);
        const set = new Set(w.split(' '));
        const overlap = Math.max(...names.map((n) => { const t = n.split(' '); const hit = t.filter((x) => set.has(x)).length; return hit / Math.max(t.length, set.size); }));
        let score = names.includes(w) ? 1 : overlap * 0.8;
        if (LOOKS[f.type]) { const fit = share(values, LOOKS[f.type]); if (score && fit < 0.3) score *= 0.4; else if (f.type === 'email' || f.type === 'date') score += fit * 0.3; }
        if (score >= 0.3) pairs.push({ col, id: f.id, score });
      }
    });
    pairs.sort((a, b) => b.score - a.score);
    const map = {}, used = new Set();
    for (const p of pairs) if (!(p.id in map) && !used.has(p.col)) { map[p.id] = p.col; used.add(p.col); }
    return map;
  }

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const iso = (y, m, d) => {
    if (y < 100) y += 2000;
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y > 1950 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
  };

  // Returns every date the text could mean. Two results means nobody can tell from the text alone.
  function readDate(text) {
    let m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) return { iso: iso(+m[1], +m[2], +m[3]) };
    m = text.match(/^([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i);
    if (m) { const k = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); return { iso: k < 0 ? null : iso(+m[3], k + 1, +m[2]) }; }
    m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
    if (!m) return { iso: null };
    const monthFirst = iso(+m[3], +m[1], +m[2]), dayFirst = iso(+m[3], +m[2], +m[1]);
    if (monthFirst && dayFirst && monthFirst !== dayFirst) return { monthFirst, dayFirst };
    return { iso: monthFirst || dayFirst, only: monthFirst === dayFirst ? null : monthFirst ? 'month' : 'day' };
  }

  function readMoney(text) {
    let t = text.replace(/[$€£\s]|usd/gi, '');
    if (/^-?\d{1,3}(\.\d{3})+,\d{2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d{2}$/.test(t)) t = t.replace(',', '.');
    else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
    return /^-?\d+(\.\d+)?$/.test(t) ? Number(t).toFixed(2) : null;
  }

  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  function check(file, schema, map, answers = {}, today = new Date().toISOString().slice(0, 10)) {
    const { rows } = file, questions = new Map();
    const get = (r, f) => (f.id in map && map[f.id] >= 0 ? rows[r][map[f.id]] ?? '' : '');
    const ask = (id, field, r, make) => {
      if (!questions.has(id)) questions.set(id, { id, field: field.id, rows: [], ...make });
      questions.get(id).rows.push(r);
    };
    const out = rows.map((raw, r) => ({ r, line: file.lines ? file.lines[r] : r + 2, cells: {}, fixes: [], asks: [] }));

    // An exact copy carries no information, so only the first one is kept.
    const seen = new Map();
    rows.forEach((raw, r) => {
      const k = JSON.stringify(raw.map((c) => c.trim()));
      if (seen.has(k)) out[r].copyOf = seen.get(k); else seen.set(k, r);
    });
    const live = out.filter((o) => o.copyOf === undefined);

    for (const f of schema) {
      if (!(f.id in map) || map[f.id] < 0) {
        if (f.required) for (const o of live) { o.cells[f.id] = { was: '', now: '', ask: `col:${f.id}` }; ask(`col:${f.id}`, f, o.r, { text: `Your file has no column for ${f.name.toLowerCase()}. Which column holds it?` }); }
        continue;
      }
      const texts = live.map((o) => get(o.r, f).trim());
      const dates = f.type === 'date' ? texts.map((t) => (t ? readDate(t) : null)) : [];
      const sure = (side) => dates.filter((d) => d && d.only === side).length;
      const order = answers['date:' + f.id] || (sure('month') && !sure('day') ? 'month' : sure('day') && !sure('month') ? 'day' : null);
      const lengths = {}; if (f.type === 'code') for (const t of texts) if (/^\d+$/.test(t)) lengths[t.length] = (lengths[t.length] || 0) + 1;
      const usual = +Object.entries(lengths).sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
      const steady = usual && lengths[usual] / texts.length > 0.8;

      live.forEach((o, i) => {
        const raw = get(o.r, f), text = raw.replace(/\s+/g, ' ').trim();
        const cell = (o.cells[f.id] = { was: raw, now: text });
        const need = (id, make) => { cell.ask = id; o.asks.push(id); ask(id, f, o.r, make); };
        const fix = (now, why) => { cell.now = now; cell.why = why; };
        if (!text) { if (f.required) need(`empty:${f.id}`, { text: (n) => `${count(n, 'row has', 'rows have')} no ${f.name.toLowerCase()}. What should it be?` }); return; }
        if (text !== raw) cell.why = 'Extra spaces removed';

        if (f.type === 'money') {
          const v = readMoney(text);
          if (v === null) need(`money:${f.id}`, { text: (n) => `${count(n, 'value', 'values')} in ${f.name.toLowerCase()} cannot be read as an amount. What are the amounts?` });
          else if (v !== text) fix(v, 'Written as a plain number');
        } else if (f.type === 'whole') {
          if (!/^-?\d+(\.0+)?$/.test(text)) need(`whole:${f.id}`, { text: (n) => `${count(n, 'value', 'values')} in ${f.name.toLowerCase()} cannot be read as a whole number. What should it be?` });
          else if (Number(text) < 0) need(`negative:${f.id}`, { text: (n) => `${count(n, 'row has', 'rows have')} a ${f.name.toLowerCase()} below zero. What is the real count?` });
          else if (String(Number(text)) !== text) fix(String(Number(text)), 'Written as a whole number');
        } else if (f.type === 'date') {
          const d = dates[i];
          const v = d.monthFirst ? (order ? d[`${order}First`] : undefined) : d.iso;
          if (v === undefined) need(`date:${f.id}`, {
            text: (n) => `${count(n, 'date reads', 'dates read')} two ways. ${text} could be ${words2(d.monthFirst)} or ${words2(d.dayFirst)}. Other dates in the column point both ways. Which comes first?`,
            options: [['month', 'Month first'], ['day', 'Day first']],
          });
          else if (!v) need(`baddate:${f.id}`, { text: (n) => `${count(n, 'date', 'dates')} in ${f.name.toLowerCase()} cannot be read. What are the dates?` });
          else if (v > today) need(`future:${f.id}`, { text: (n) => `${count(n, 'date is', 'dates are')} in the future. What are the right dates?` });
          else if (v !== text) fix(v, 'Written as year, month, day');
        } else if (f.type === 'choice') {
          const low = text.toLowerCase();
          const hit = Object.keys(f.choices).find((c) => f.choices[c].includes(low) || c.toLowerCase() === low) || answers[`choice:${low}`];
          if (!hit) need(`choice:${low}`, { text: (n) => `${count(n, 'row uses', 'rows use')} the ${f.name.toLowerCase()} "${text}", which the product does not have. Which one is closest?`, options: Object.keys(f.choices).map((c) => [c, c]) });
          else if (hit !== text) fix(hit, `Matched to the product's ${f.name.toLowerCase()} list`);
        } else if (f.type === 'email') {
          const v = text.replace(/^mailto:/i, '').replace(/[,;]$/, '').toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) need(`email:${f.id}`, { text: (n) => `${count(n, 'email address is', 'email addresses are')} not valid. What are the right addresses?` });
          else if (v !== text) fix(v, 'Written as a plain email address');
        } else if (f.type === 'code') {
          if (/^\d(\.\d+)?E\+\d+$/i.test(text)) need(`rounded:${f.id}`, { text: (n) => `Excel shortened ${count(n, 'value', 'values')} in ${f.name.toLowerCase()}, such as ${text}, and the digits are gone. What are the full numbers?` });
          else if (steady && /^\d+$/.test(text) && text.length < usual) {
            const said = answers[`zeros:${f.id}`];
            if (said === 'yes') fix(text.padStart(usual, '0'), 'Leading zeros put back');
            else if (said !== 'no') need(`zeros:${f.id}`, { text: (n) => `${count(n, 'value in ' + f.name.toLowerCase() + ' is', 'values in ' + f.name.toLowerCase() + ' are')} shorter than the usual ${usual} digits. Excel often drops zeros at the front. Should ${text} be ${text.padStart(usual, '0')}?`, options: [['yes', 'Yes, put the zeros back'], ['no', 'No, they are right']] });
          }
        }
      });

      if (f.unique) {
        const by = new Map();
        for (const o of live) { const c = o.cells[f.id]; if (c.now && !c.ask) by.set(c.now, [...(by.get(c.now) || []), o]); }
        for (const [code, list] of by) if (list.length > 1) for (const o of list) {
          const id = `same:${code}`; o.cells[f.id].ask = id; o.asks.push(id);
          ask(id, f, o.r, { text: (n) => `${n} different rows share the ${f.name.toLowerCase()} ${code}. Which one should keep it?` });
        }
      }
    }

    for (const o of live) o.state = Object.values(o.cells).some((c) => c.ask) ? 'ask' : Object.values(o.cells).some((c) => c.why) ? 'fixed' : 'fine';
    for (const o of out) if (o.copyOf !== undefined) o.state = 'copy';
    const list = [...questions.values()].map((q) => ({ ...q, text: typeof q.text === 'function' ? q.text(q.rows.length) : q.text })).sort((a, b) => b.rows.length - a.rows.length);
    const tally = { fine: 0, fixed: 0, ask: 0, copy: 0 }; for (const o of out) tally[o.state]++;
    return { rows: out, questions: list, tally };
  }

  const words2 = (d) => { const [y, m, day] = d.split('-').map(Number); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${day}, ${y}`; };

  // Cells that start with these characters can run as formulas when a spreadsheet opens the file.
  const safe = (v) => (/^[=+@\t]|^-(?!\d)/.test(v) ? `'${v}` : v);
  const quote = (v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  function toCsv(result, schema) {
    const ready = result.rows.filter((o) => o.state === 'fine' || o.state === 'fixed');
    return [schema.map((f) => f.id).join(','), ...ready.map((o) => schema.map((f) => quote(safe(o.cells[f.id]?.now ?? ''))).join(','))].join('\n') + '\n';
  }

  function letter(result) {
    const t = result.tally, load = t.fine + t.fixed, all = load + t.ask + t.copy;
    const lines = ['Hi,', '', `Thank you for sending your file. ${load} of the ${all} rows are ready to load.`];
    if (result.questions.length) {
      lines.push(`We need your help with ${result.questions.length === 1 ? 'one question' : `${result.questions.length} questions`} to load the rest.`, '');
      result.questions.forEach((q, i) => {
        const rows = q.rows.map((r) => result.rows[r].line);
        lines.push(`${i + 1}. ${q.text}`, `   ${rows.length === 1 ? 'Row' : 'Rows'} ${rows.slice(0, 8).join(', ')}${rows.length > 8 ? ` and ${rows.length - 8} more` : ''}`);
      });
      lines.push('', 'Row numbers match your original file. You can answer here and we will make the changes for you.');
    } else lines.push('We have no questions. We will load the file and let you know when it is done.');
    if (t.copy) lines.push('', `We also left out ${t.copy} ${t.copy === 1 ? 'row that is an exact copy' : 'rows that are exact copies'} of another row.`);
    return lines.join('\n');
  }

  root.ImportCheck = { parse, match, check, readDate, readMoney, toCsv, letter };
  if (typeof module !== 'undefined') module.exports = root.ImportCheck;
})(typeof window !== 'undefined' ? window : globalThis);
