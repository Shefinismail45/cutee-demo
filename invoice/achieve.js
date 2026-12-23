/* P2 target vs achievement (Shefin 24 Dec 2026).
   - Targets are set by the RSM; the Company (Shefin) uploads them from Excel or types them. The ASM sees them but cannot change them.
   - Achievement per distributor = the HIGHER of Company value (bills + additional supply) and ASM value, for safety.
     If both sides are entered right, the two are the same; a gap above Rs 100 is marked.
   - Views: distributor (grouped by TSM), TSE, TSM, ASM, S.S. ASM sees only his distributors.
   Data: DB.tgt[ym] = { distId: target in Rs }. */
window.CuteeAchieve = function (K) {
  'use strict';
  var esc = K.esc, fmt = K.fmt, GAP = 100;
  var st = { by: 'dist', edit: false };
  function D() { return K.DB(); }
  function tg(ym) { var d = D(); d.tgt = d.tgt || {}; return d.tgt[ym] || {}; }
  function pct(a, t) { return t ? Math.round(a / t * 1000) / 10 : null; }
  function pctTag(p) { if (p == null) return '<span class="muted">-</span>'; return '<span class="tg ' + (p >= 100 ? 'ok' : p >= 70 ? 'adj' : 'warn') + '">' + p + '%</span>'; }

  function chain(x) { var c = K.chainOfTse(x.tse || ''); return { tse: x.tse || '(no TSE)', tsm: c.tsm || '(no TSM)', asm: c.asm || x.asm || '(no ASM)' }; }
  // one row per distributor that has a target or a bill this month
  function rows(ym, me) {
    var t = tg(ym), C = {}, A = {};
    K.billsIn(ym).forEach(function (b) { C[b.distId] = (C[b.distId] || 0) + K.fullValue(b); });
    D().abills.forEach(function (b) { if (K.ymOf(b.date) === ym) A[b.distId] = (A[b.distId] || 0) + (+b.value || 0); });
    var out = [];
    D().dists.forEach(function (x) {
      var tv = +t[x.id] || 0, c = C[x.id] || 0, a = A[x.id] || 0;
      if (!tv && !c && !a && !x.active) return;
      if (!tv && !c && !a) return;
      var ch = chain(x); if (me && ch.asm !== me && x.asm !== me) return;
      out.push({ d: x, ss: (K.ssById(x.ssId) || {}).name || '(no S.S.)', tse: ch.tse, tsm: ch.tsm, asm: ch.asm, tgt: tv, c: c, a: a, ach: Math.max(c, a), gap: Math.abs(c - a) > GAP });
    });
    return out;
  }
  function group(list, key) {
    var g = {}, order = [];
    list.forEach(function (r) { var k = r[key]; if (!g[k]) { g[k] = { k: k, tgt: 0, c: 0, a: 0, ach: 0, n: 0, gaps: 0, x: r }; order.push(k); } var o = g[k]; o.tgt += r.tgt; o.c += r.c; o.a += r.a; o.ach += r.ach; o.n++; if (r.gap) o.gaps++; });
    return order.map(function (k) { return g[k]; }).sort(function (a, b) { return a.k < b.k ? -1 : 1; });
  }
  function tot(list) { var o = { tgt: 0, c: 0, a: 0, ach: 0 }; list.forEach(function (r) { o.tgt += r.tgt; o.c += r.c; o.a += r.a; o.ach += r.ach; }); return o; }

  // ------------------------------------------------------------------ screen (Company: Reports tab; ASM: My bills tab)
  function html(me) {
    var ym = K.ui.ym, list = rows(ym, me), T = tot(list), co = !me, nt = co ? Object.keys(tg(ym)).length : list.filter(function (r) { return r.tgt; }).length;
    var BY = [['dist', 'Distributor'], ['tse', 'TSE'], ['tsm', 'TSM']].concat(co ? [['asm', 'ASM']] : []).concat([['ss', 'S.S.']]);
    if (!BY.some(function (b) { return b[0] === st.by; })) st.by = 'dist';
    var h = K.kpis([['Target', K.rs(T.tgt), nt ? nt + ' distributors with a target' : 'no targets yet'], ['Achievement', K.rs(T.ach), 'higher of Company and ASM'], ['Achieved', T.tgt ? pct(T.ach, T.tgt) + '%' : '-', T.tgt ? 'balance ' + K.rs(Math.max(0, T.tgt - T.ach)) : ''],
      co ? ['Company vs ASM', K.rs(T.c) + ' / ' + K.rs(T.a), list.filter(function (r) { return r.gap; }).length + ' distributors differ by more than Rs ' + GAP] : ['My bills', K.rs(T.a), 'value I entered']]);
    if (co) h += '<div class="card"><h2>P2 targets for ' + K.ymLong(ym) + '<span class="r">set by the RSM · ASMs see them, cannot change them</span></h2>' +
      '<div class="toolbar"><button class="btn" data-act="tgXls">Download target Excel</button> <label class="btn p" style="display:inline-block">Upload target Excel<input type="file" accept=".xlsx,.xls" id="tgFile" style="display:none"></label>' +
      ' <button class="btn" data-act="tgEdit">' + (st.edit ? 'Done editing' : 'Type targets here') + '</button><span class="grow"></span><span class="small muted">' + (nt ? nt + ' targets loaded' : 'No targets yet for this month') + '</span></div>' +
      (st.edit ? editHTML(ym) : '') + '</div>';
    h += '<div class="card"><div class="toolbar" style="margin-bottom:10px"><div class="chips">' + BY.map(function (b) { return K.chip('tgBy', b[0], b[1], st.by === b[0]); }).join('') + '</div><span class="grow"></span><button class="btn" data-act="tgAchXls">Excel: target vs achievement</button></div>';
    if (!list.length) return h + '<div class="empty">' + (co ? 'No targets or bills for ' + K.ymLong(ym) + ' yet.' : 'No targets or bills for your distributors in ' + K.ymLong(ym) + ' yet.') + '</div></div>';
    var head = co ? '<th class="n">Target</th><th class="n">Company</th><th class="n">ASM</th><th class="n">Achievement</th><th class="n">%</th><th class="n">Balance</th>'
      : '<th class="n">Target</th><th class="n">My bills</th><th class="n">Achievement</th><th class="n">%</th><th class="n">Balance</th>';
    function cells(r, gapTxt) {
      return '<td class="n">' + fmt(Math.round(r.tgt)) + '</td>' + (co ? '<td class="n">' + fmt(Math.round(r.c)) + '</td>' : '') + '<td class="n">' + fmt(Math.round(r.a)) + '</td>' +
        '<td class="n"><b>' + fmt(Math.round(r.ach)) + '</b>' + (gapTxt || '') + '</td><td class="n">' + pctTag(pct(r.ach, r.tgt)) + '</td><td class="n">' + (r.tgt ? fmt(Math.round(Math.max(0, r.tgt - r.ach))) : '-') + '</td>';
    }
    function gapNote(r) { if (!r.gap) return ''; return '<div class="small cw">' + (co ? 'differs ' + fmt(Math.round(Math.abs(r.c - r.a))) : r.c > r.a ? 'Company figure used' : '') + '</div>'; }
    var T2 = '<tr class="tot"><td>Total</td>' + (st.by === 'dist' ? '<td></td>' : '') + cells(T) + '</tr>';
    if (st.by === 'dist') {
      var g = group(list, 'tsm'), body = g.map(function (grp) {
        var rs2 = list.filter(function (r) { return r.tsm === grp.k; }).sort(function (a, b) { return a.d.name < b.d.name ? -1 : 1; });
        return '<tr class="grp"><td colspan="' + (co ? 8 : 7) + '">' + esc(grp.k) + (co ? ' <span class="small muted">' + esc(grp.x.asm) + '</span>' : '') + '</td></tr>' +
          rs2.map(function (r) { return '<tr><td><b>' + esc(r.d.name) + '</b><div class="small muted">' + esc(r.d.territory || '') + '</div></td><td>' + esc(r.tse) + '</td>' + cells(r, gapNote(r)) + '</tr>'; }).join('') +
          '<tr class="tot"><td>' + esc(grp.k) + ' total</td><td></td>' + cells(grp) + '</tr>';
      }).join('');
      return h + '<div class="tw"><table class="t"><tr><th>Distributor</th><th>TSE</th>' + head + '</tr>' + body + T2 + '</table></div>' + foot(co) + '</div>';
    }
    var g2 = group(list, st.by), lbl = BY.filter(function (b) { return b[0] === st.by; })[0][1];
    return h + '<div class="tw"><table class="t"><tr><th>' + lbl + '</th>' + head + '</tr>' +
      g2.map(function (r) { return '<tr><td><b>' + esc(r.k) + '</b><div class="small muted">' + r.n + ' distributors' + (co && r.gaps ? ' · ' + r.gaps + ' differ' : '') + '</div></td>' + cells(r) + '</tr>'; }).join('') + T2 + '</table></div>' + foot(co) + '</div>';
  }
  function foot(co) {
    return '<div class="small muted" style="margin-top:10px">Achievement = the higher of the Company value (bills + additional supply) and the ASM value, per distributor. When both sides are entered right they are the same' +
      (co ? '; "differs" marks a gap above Rs ' + GAP + ' (check it in Company vs ASM).' : '. Targets are set by the RSM and loaded by the Company.') + '</div>';
  }
  function editHTML(ym) {
    var t = tg(ym), q = (K.ui.tgQ || '').trim().toUpperCase();
    var list = D().dists.filter(function (x) { return (x.active || t[x.id]) && (!q || x.name.toUpperCase().indexOf(q) >= 0); }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    return '<div class="toolbar" style="margin:12px 0 8px"><label class="f" style="flex:1 1 220px">Search<input type="text" data-in="tgQ" value="' + esc(K.ui.tgQ || '') + '" placeholder="Distributor name"></label></div>' +
      '<div class="tw" style="max-height:420px"><table class="t"><tr><th>Distributor</th><th>ASM</th><th class="n">Target (Rs)</th></tr>' +
      list.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td>' + esc(chain(x).asm) + '</td><td class="n"><input class="num" style="width:120px" type="number" min="0" data-tg="' + x.id + '" value="' + (t[x.id] || '') + '"></td></tr>'; }).join('') + '</table></div>';
  }

  // ------------------------------------------------------------------ Excel
  function monName(ym) { return ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][+ym.slice(5) - 1] + '-' + ym.slice(0, 4); }
  function targetExcel(ym) {
    var t = tg(ym), list = D().dists.filter(function (x) { return x.active || t[x.id]; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    var ws = K.tableSheet('P2 targets - ' + K.ymLong(ym), 'Fill column E (Target, Rs). Keep the Distributor names as they are. Then Upload target Excel in the app (Reports > Target vs achievement).', ['Distributor', 'Code', 'TSE', 'ASM', 'Target'],
      list.map(function (x) { return [x.name, x.code || '', x.tse || '', chain(x).asm, t[x.id] || null]; }), null, [32, 18, 18, 16, 14], 4);
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Targets');
    return { wb: wb, name: 'P2_Targets_' + monName(ym) + '.xlsx' };
  }
  // reads a sheet with "Distributor" and "Target" (or Tgt) headings; matches by name, else by code
  function readTargets(wb) {
    var nm = function (s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9]/g, '').toUpperCase(); }, found = null;
    wb.SheetNames.some(function (sn) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null });
      for (var i = 0; i < Math.min(rows.length, 15); i++) {
        var r = rows[i] || [], cd = -1, ct = -1;
        r.forEach(function (v, c) { var s = nm(v); if (cd < 0 && (s === 'DISTRIBUTOR' || s === 'DB' || s === 'DISTRIBUTORNAME')) cd = c; if (ct < 0 && (s === 'TARGET' || s === 'TGT' || s === 'P2TARGET' || s === 'P2TGT')) ct = c; });
        if (cd >= 0 && ct >= 0) { found = { rows: rows, hr: i, cd: cd, ct: ct }; return true; }
      }
      return false;
    });
    if (!found) throw new Error('no sheet with "Distributor" and "Target" headings');
    var byName = {}, byCode = {}; D().dists.forEach(function (x) { byName[nm(x.name)] = x; if (x.code) byCode[nm(x.code)] = x; });
    var out = {}, miss = [];
    for (var r = found.hr + 1; r < found.rows.length; r++) {
      var row = found.rows[r] || [], n = row[found.cd], v = +row[found.ct];
      if (n == null || String(n).trim() === '' || !(v > 0)) continue;
      var x = byName[nm(n)] || byCode[nm(n)];
      if (x) out[x.id] = (out[x.id] || 0) + Math.round(v); else miss.push(String(n).trim());
    }
    return { t: out, miss: miss };
  }
  function achExcel(ym, me) {
    var list = rows(ym, me), wb = XLSX.utils.book_new(), co = !me, who = me ? ' - ' + me : '';
    var head = ['Target'].concat(co ? ['Company', 'ASM'] : ['My bills']).concat(['Achievement', '%', 'Balance']);
    var vals = function (r) { return [Math.round(r.tgt)].concat(co ? [Math.round(r.c), Math.round(r.a)] : [Math.round(r.a)]).concat([Math.round(r.ach), r.tgt ? pct(r.ach, r.tgt) / 100 : null, r.tgt ? Math.round(Math.max(0, r.tgt - r.ach)) : null]); };
    var T = tot(list);
    var add = function (title, h, body, name, nf) {
      var ws = K.tableSheet(title + who, 'Achievement = higher of Company (bills + additional supply) and ASM value per distributor. ' + K.ymLong(ym) + '.', h.concat(head), body, ['Total'].concat(h.slice(1).map(function () { return ''; })).concat(vals(T)), h.map(function (x, i) { return i ? 16 : 30; }).concat(head.map(function () { return 14; })), nf);
      var pc = h.length + head.indexOf('%');
      for (var r = 4; r <= 4 + body.length; r++) { var a = XLSX.utils.encode_cell({ r: r, c: pc }); if (ws[a] && ws[a].t === 'n') ws[a].z = '0.0%'; }
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    add('P2 target vs achievement by distributor', ['Distributor', 'TSE', 'TSM', 'S.S.'].concat(co ? ['ASM'] : []), list.slice().sort(function (a, b) { return a.tsm < b.tsm ? -1 : a.tsm > b.tsm ? 1 : a.d.name < b.d.name ? -1 : 1; }).map(function (r) { return [r.d.name, r.tse, r.tsm, r.ss].concat(co ? [r.asm] : []).concat(vals(r)); }), 'Distributor', co ? 5 : 4);
    [['tse', 'TSE'], ['tsm', 'TSM']].concat(co ? [['asm', 'ASM']] : []).concat([['ss', 'S.S.']]).forEach(function (b) {
      add('P2 target vs achievement by ' + b[1], [b[1]], group(list, b[0]).map(function (g) { return [g.k].concat(vals(g)); }), b[1], 1);
    });
    return { wb: wb, name: 'P2_Target_vs_Achievement_' + monName(ym) + (me ? '_' + me.replace(/[^A-Za-z0-9]+/g, '_') : '') + '.xlsx' };
  }

  // ------------------------------------------------------------------ events
  var pend = null;
  function actions() {
    return {
      tgBy: function (b) { st.by = b; K.render(); },
      tgEdit: function () { st.edit = !st.edit; K.render(); },
      tgXls: function () { K.saveWorkbook(targetExcel(K.ui.ym)); },
      tgAchXls: function () { K.saveWorkbook(achExcel(K.ui.ym, K.isASM() ? D().role : null)); }
    };
  }
  function onInput(el) {
    var id = el.getAttribute('data-tg');
    if (id) {
      var d = D(), ym = K.ui.ym; d.tgt = d.tgt || {}; d.tgt[ym] = d.tgt[ym] || {};
      var v = Math.max(0, Math.round(+el.value || 0)); if (v) d.tgt[ym][id] = v; else delete d.tgt[ym][id];
      el.classList.toggle('has', !!v); clearTimeout(pend); pend = setTimeout(K.save, 600);
      return true;
    }
    if (el.getAttribute('data-in') === 'tgQ') {
      K.ui.tgQ = el.value; clearTimeout(pend);
      pend = setTimeout(function () { var pos = el.selectionStart; K.render(); var n = document.querySelector('[data-in="tgQ"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 300);
      return true;
    }
    return false;
  }
  function onChange(el) {
    if (el.getAttribute('data-tg')) { K.save(); K.render(); return true; }
    if (el.getAttribute('data-in') === 'tgQ') return true;
    if (el.id === 'tgFile' && el.files[0]) {
      var fr = new FileReader(), fname = el.files[0].name, ym = K.ui.ym;
      fr.onload = function () {
        try {
          var r = readTargets(XLSX.read(new Uint8Array(fr.result), { type: 'array' })), n = Object.keys(r.t).length, sumT = 0;
          Object.keys(r.t).forEach(function (k) { sumT += r.t[k]; });
          K.confirm('Load these targets for ' + K.ymLong(ym) + '?', 'From ' + esc(fname) + ': <b>' + n + ' distributors</b>, total <b>' + K.rs(sumT) + '</b>.' + (Object.keys(tg(ym)).length ? ' The targets already in the app for this month will be replaced.' : '') +
            (r.miss.length ? '<br><br><b>' + r.miss.length + ' name(s) not found</b> in Masters, not loaded: ' + r.miss.slice(0, 8).map(esc).join(', ') + (r.miss.length > 8 ? ' …' : '') + '. Fix the name (or Code) in the file or in Masters and upload again.' : ''), 'Load targets', function () {
            var d = D(); d.tgt = d.tgt || {}; d.tgt[ym] = r.t; K.save(); K.render(); K.toast(n + ' targets loaded for ' + K.ymLong(ym));
          });
        } catch (err) { K.toast('Could not read that file: ' + err.message); }
      };
      fr.readAsArrayBuffer(el.files[0]); el.value = '';
      return true;
    }
    return false;
  }
  function sample(ym) {
    var d = D(); d.tgt = d.tgt || {}; d.tgt[ym] = {};
    d.dists.filter(function (x) { return x.active; }).forEach(function (x, i) { d.tgt[ym][x.id] = 200000 + ((i * 7919) % 9) * 50000; });
    K.save();
  }
  return { html: html, actions: actions, onInput: onInput, onChange: onChange, rows: rows, readTargets: readTargets, targetExcel: targetExcel, achExcel: achExcel, sample: sample, st: st };
};
