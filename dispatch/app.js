/* Cutee Dispatch - test version.
   Data is kept on this PC (browser storage). Masters > Data has Backup / Restore. */
(function () {
  'use strict';

  var KEY = 'cuteeDispatch.v1';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var NO_VALUE_TYPES = ['Other', 'Poster/Display'];
  var IS_APP = !!window.cutee;                                   // Windows .exe
  var CAP = window.Capacitor;
  var IS_PHONE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());   // Android app

  // ------------------------------------------------------------------ storage
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function fresh() {
    return { v: 1, ss: clone(window.START_SS), vehicles: window.START_VEHICLES.slice(), products: clone(window.START_PRODUCTS), loads: [], seq: 1, lastAutoBackup: '' };
  }
  function loadDB() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.v === 1 && d.products && d.ss) return d;
    } catch (e) { /* ignore */ }
    return fresh();
  }
  var DB = loadDB();
  function save() {
    localStorage.setItem(KEY, JSON.stringify(DB));
    autoBackup();
  }
  // Automatic backup after every save: one file per day (today's file is overwritten, older days stay).
  function autoBackup() {
    var name = 'auto-backup-' + todayISO() + '.json', txt = JSON.stringify(DB);
    try {
      if (IS_PHONE) CAP.Plugins.Filesystem.writeFile({ path: 'Cutee Dispatch/Backup/' + name, data: txt, encoding: 'utf8', directory: 'DOCUMENTS', recursive: true }).catch(function () {});
      else if (IS_APP) window.cutee.saveFile('Backup', name, new TextEncoder().encode(txt), true);
    } catch (e) {}
  }

  // ------------------------------------------------------------------ helpers
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, dec) {
    n = Number(n) || 0;
    return n.toLocaleString('en-IN', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }
  function rs(n) { return 'Rs ' + fmt(Math.round(n)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ymOf(iso) { return iso.slice(0, 7); }
  function thisYM() { return ymOf(todayISO()); }
  function dLabel(iso) { var p = iso.split('-'); return +p[2] + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function dShort(iso) { var p = iso.split('-'); return pad(+p[2]) + ' ' + MONTHS[+p[1] - 1]; }
  function ymLabel(ym) { var p = ym.split('-'); return MONTHS[+p[1] - 1] + '-' + p[0].slice(2); }          // Dec-26
  function ymLong(ym) { var p = ym.split('-'); return MONTHS_FULL[+p[1] - 1] + ' ' + p[0]; }            // December 2026
  function addDays(iso, n) { var d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function uid() { return 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function prod(id) { for (var i = 0; i < DB.products.length; i++) if (DB.products[i].id === id) return DB.products[i]; return null; }
  function ssById(id) { for (var i = 0; i < DB.ss.length; i++) if (DB.ss[i].id === id) return DB.ss[i]; return null; }
  function ssName(l) { var s = ssById(l.ssId); return s ? s.name : (l.ssName || '-'); }
  function groups(activeOnly) {
    var out = [], idx = {};
    DB.products.forEach(function (p) {
      if (activeOnly && !p.active) return;
      if (!(p.group in idx)) { idx[p.group] = out.length; out.push({ name: p.group, items: [] }); }
      out[idx[p.group]].items.push(p);
    });
    return out;
  }
  function pName(p) { return p.name === p.group || p.name.indexOf(p.group) === 0 ? p.name : p.group + ' ' + p.name; }

  // a load: { id, date, ssId, ssName, inv, veh, items: {pid: boxes}, rates: {pid: rate}, free: [ {pid, type, ym, box, loose, pcsBox, rate} ] }
  function loadBoxes(l) { var s = 0; for (var k in l.items) s += +l.items[k] || 0; return s; }
  function loadValue(l) { var s = 0; for (var k in l.items) { var r = l.rates && l.rates[k] != null ? l.rates[k] : (prod(k) || {}).rate || 0; s += (+l.items[k] || 0) * r; } return s; }
  function loadPcs(l) { var s = 0; for (var k in l.items) { var p = prod(k); s += (+l.items[k] || 0) * (p ? p.pcs : 0); } return s; }
  function freePcs(f) { return (+f.box || 0) * (f.pcsBox || 0) + (+f.loose || 0); }
  var REGIONS = ['Kerala', 'Karnataka', 'Tamil Nadu', 'Delhi', 'Other state', 'Other party'];
  function regionHTML(s) {
    var known = REGIONS.indexOf(s.region) >= 0 && s.region !== 'Other state', sel = known ? s.region : 'Other state';
    return '<select data-ch="ssRegion" data-arg="' + s.id + '">' + REGIONS.map(function (r) { return '<option' + (r === sel ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select>' +
      (known ? '' : '<input type="text" style="margin-top:6px;width:100%" data-ch="ssState" data-arg="' + s.id + '" value="' + esc(s.region === 'Other state' || s.region === 'Outside Kerala' ? '' : s.region) + '" placeholder="Type the state">');
  }
  function typeLabel(f) { return f.type + (f.note ? ' (' + f.note + ')' : ''); }
  function freeValue(f) { if (NO_VALUE_TYPES.indexOf(f.type) >= 0 || !f.pcsBox) return 0; return freePcs(f) / f.pcsBox * (f.rate || 0); }
  function loadFreeValue(l) { return l.free.reduce(function (s, f) { return s + freeValue(f); }, 0); }
  function loadFreePcs(l) { return l.free.reduce(function (s, f) { return s + freePcs(f); }, 0); }
  function boxPcs(f) { var t = []; if (+f.box) t.push(fmt(f.box) + ' box'); if (+f.loose) t.push(fmt(f.loose) + ' pcs'); return t.join(' + ') || '0'; }
  function sortLoads(a) { return a.slice().sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.created || 0) - (y.created || 0); }); }
  function loadsOn(iso) { return sortLoads(DB.loads.filter(function (l) { return l.date === iso; })); }
  function loadsIn(ym) { return sortLoads(DB.loads.filter(function (l) { return ymOf(l.date) === ym; })); }
  function sum(arr, f) { return arr.reduce(function (s, x) { return s + f(x); }, 0); }

  // ------------------------------------------------------------------ UI state
  var ui = {
    screen: 'dash', step: 'ss', draft: null, err: '', savedId: null,
    rTab: 'day', rDate: todayISO(), rYM: thisYM(), rBy: 'all',
    mTab: 'ss', modal: null, toast: ''
  };
  var toastTimer = null;
  function toast(t) { ui.toast = t; renderLayer(); clearTimeout(toastTimer); toastTimer = setTimeout(function () { ui.toast = ''; renderLayer(); }, 3500); }
  function confirmBox(title, text, okLabel, onOk, danger) { ui.modal = { title: title, text: text, ok: okLabel, onOk: onOk, danger: danger }; renderLayer(); }

  // ------------------------------------------------------------------ icons
  var IC = {
    dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
    mas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
  };

  // ------------------------------------------------------------------ render shell
  var app = document.getElementById('app');
  function render() {
    var nav = [['dash', 'Dashboard'], ['rep', 'Reports'], ['mas', 'Masters']];
    var navOn = ui.screen === 'new' ? '' : ui.screen;
    var h = '<aside class="side">' +
      '<div class="brand"><img src="img/cutee.png" alt=""><div><div class="bt">Dispatch</div><div class="bs">Company godown</div></div></div>' +
      '<button class="newbtn" data-act="newLoad" aria-label="New load" title="New load">+ New load</button>' +
      nav.map(function (n) { return '<button class="nav' + (navOn === n[0] ? ' on' : '') + '" data-act="go" data-arg="' + n[0] + '">' + IC[n[0]] + n[1] + '</button>'; }).join('') +
      '<div class="grow"></div><div class="ver">Test version ' + esc(window.APP_VERSION || '') + '<br>' + (IS_APP ? 'Windows app' : IS_PHONE ? 'Android app' : 'Browser') + '</div></aside>' +
      '<section class="main">' + screenHTML() + '</section>';
    app.innerHTML = h;
    app.className = ui.screen === 'new' ? 'wiz' : '';
    afterRender();
  }
  function screenHTML() {
    if (ui.screen === 'dash') return dashHTML();
    if (ui.screen === 'new') return newHTML();
    if (ui.screen === 'rep') return repHTML();
    if (ui.screen === 'mas') return masHTML();
    return '';
  }
  function afterRender() {
    var f = app.querySelector('[data-focus]');
    if (f) f.focus();
  }

  // ------------------------------------------------------------------ dashboard
  function dashHTML() {
    var ym = thisYM(), loads = loadsIn(ym), today = loadsOn(todayISO());
    var boxes = sum(loads, loadBoxes), val = sum(loads, loadValue), fval = sum(loads, loadFreeValue);
    var kp = [
      ['Loads this month', fmt(loads.length), today.length + ' today'],
      ['Boxes sent', fmt(boxes), fmt(sum(today, loadBoxes)) + ' today'],
      ['Sale value', rs(val), 'boxes x S.S. rate'],
      ['Free goods value', rs(fval), fmt(sum(loads, loadFreePcs)) + ' pcs'],
      ['Free %', val ? (fval / val * 100).toFixed(1) + '%' : '-', 'free value / sale value']
    ];
    // by S.S.
    var bySS = {};
    loads.forEach(function (l) { var n = ssName(l); bySS[n] = (bySS[n] || 0) + loadValue(l); });
    var ssRows = Object.keys(bySS).map(function (k) { return [k, bySS[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    var mx = ssRows.length ? ssRows[0][1] : 1;
    // free by scheme month + type
    var fr = {};
    loads.forEach(function (l) { l.free.forEach(function (f) { var k = f.ym + '|' + f.type; fr[k] = fr[k] || { ym: f.ym, type: f.type, pcs: 0, val: 0 }; fr[k].pcs += freePcs(f); fr[k].val += freeValue(f); }); });
    var frRows = Object.keys(fr).map(function (k) { return fr[k]; }).sort(function (a, b) { return a.ym < b.ym ? 1 : a.ym > b.ym ? -1 : a.type < b.type ? -1 : 1; });

    return '<div class="top"><h1>Dashboard<span class="sub">' + ymLong(ym) + '</span></h1>' +
      '<button class="btn" data-act="go" data-arg="rep">Reports</button><button class="btn p" data-act="newLoad">+ New load</button></div>' +
      '<div class="body">' +
      '<div class="kpis">' + kp.map(function (k) { return '<div class="kpi"><div class="k1">' + k[0] + '</div><div class="k2">' + k[1] + '</div><div class="k3">' + k[2] + '</div></div>'; }).join('') + '</div>' +
      '<div class="row"><div class="card col"><h2>Sale by S.S.<span class="r">' + ymLong(ym) + '</span></h2>' +
      (ssRows.length ? '<div class="bars">' + ssRows.map(function (r) { return '<div class="bar"><span class="bn" title="' + esc(r[0]) + '">' + esc(r[0]) + '</span><span class="bt"><span class="bf" style="width:' + Math.max(2, r[1] / mx * 100) + '%"></span></span><span class="bv">' + rs(r[1]) + '</span></div>'; }).join('') + '</div>' : '<div class="empty">No loads this month yet.</div>') +
      '</div><div class="card col"><h2>Free goods by scheme month</h2>' +
      (frRows.length ? '<table class="t"><tr><th>Scheme month</th><th>Type</th><th class="n">Pcs</th><th class="n">Value</th></tr>' +
        frRows.map(function (r) { return '<tr><td>' + ymLabel(r.ym) + '</td><td>' + esc(r.type) + '</td><td class="n">' + fmt(r.pcs) + '</td><td class="n">' + rs(r.val) + '</td></tr>'; }).join('') +
        '<tr class="tot"><td>Total</td><td></td><td class="n">' + fmt(sum(frRows, function (r) { return r.pcs; })) + '</td><td class="n">' + rs(sum(frRows, function (r) { return r.val; })) + '</td></tr></table>'
        : '<div class="empty">No free goods this month yet.</div>') +
      '</div></div>' +
      '<div class="card"><h2>Today\'s loads<span class="r">' + dLabel(todayISO()) + '</span></h2>' + loadsTable(today, false) + '</div>' +
      '</div>';
  }

  function loadsTable(list, showDate) {
    if (!list.length) return '<div class="empty">No loads.</div>';
    return '<div class="tw"><table class="t"><tr>' + (showDate ? '<th>Date</th>' : '') + '<th>S.S.</th><th>Invoice</th><th>Vehicle</th><th class="n">Boxes</th><th class="n">Sale value</th><th class="n">Free pcs</th><th></th></tr>' +
      list.map(function (l) {
        return '<tr>' + (showDate ? '<td>' + dShort(l.date) + '</td>' : '') + '<td><b>' + esc(ssName(l)) + '</b></td><td>' + esc(l.inv) + '</td><td>' + esc(l.veh || '-') + '</td>' +
          '<td class="n">' + fmt(loadBoxes(l)) + '</td><td class="n">' + rs(loadValue(l)) + '</td><td class="n">' + fmt(loadFreePcs(l)) + '</td>' +
          '<td class="act"><button class="btn s p" data-act="pdfLoad" data-arg="' + l.id + '">Load report</button> <button class="btn s" data-act="editLoad" data-arg="' + l.id + '">Edit</button> <button class="btn s danger" data-act="delLoad" data-arg="' + l.id + '">Delete</button></td></tr>';
      }).join('') +
      '<tr class="tot">' + (showDate ? '<td></td>' : '') + '<td>Total</td><td></td><td></td><td class="n">' + fmt(sum(list, loadBoxes)) + '</td><td class="n">' + rs(sum(list, loadValue)) + '</td><td class="n">' + fmt(sum(list, loadFreePcs)) + '</td><td></td></tr></table></div>';
  }

  // ------------------------------------------------------------------ new / edit load
  function newDraft(l) {
    var d = { id: null, date: todayISO(), ssId: null, inv: '', veh: '', items: {}, free: {}, fNote: '', other: [], fType: 'Primary scheme', fYM: thisYM(), fGroup: groups(true)[0].name };
    if (l) {
      d.id = l.id; d.date = l.date; d.ssId = l.ssId; d.inv = l.inv; d.veh = l.veh || ''; d.items = clone(l.items); d.fYM = ymOf(l.date);
      l.free.forEach(function (f) { if (f.item) { d.other.push({ name: f.item, qty: f.loose, ym: f.ym, note: f.note || '' }); return; } d.free[f.pid + '|' + f.type + '|' + f.ym] = { box: f.box || 0, loose: f.loose || 0 }; if (f.note) d.fNote = f.note; });
    } else d.fYM = ymOf(d.date);
    return d;
  }
  function stepsHTML() {
    var st = [['ss', 'S.S. and invoice'], ['boxes', 'Boxes'], ['free', 'Free goods']];
    var cur = st.map(function (s) { return s[0]; }).indexOf(ui.step);
    return '<div class="steps">' + st.map(function (s, i) {
      return (i ? '<span class="sep"></span>' : '') + '<span class="step' + (i === cur ? ' on' : i < cur ? ' done' : '') + '"><b>' + (i < cur ? '✓' : i + 1) + '</b>' + s[1] + '</span>';
    }).join('') + '</div>';
  }
  function draftTotals() {
    var d = ui.draft, b = 0, v = 0;
    for (var k in d.items) { var q = +d.items[k] || 0, p = prod(k); if (!q || !p) continue; b += q; v += q * p.rate; }
    return { boxes: b, value: v };
  }
  function totHTML(t) { return '<b>' + fmt(t.boxes) + '</b> boxes<span class="dot"> · </span><b>' + rs(t.value) + '</b>'; }
  function draftFreeList() {
    var d = ui.draft, out = [];
    Object.keys(d.free).forEach(function (k) {
      var q = d.free[k]; if (!(+q.box) && !(+q.loose)) return;
      var parts = k.split('|'), p = prod(parts[0]); if (!p) return;
      out.push({ key: k, pid: parts[0], type: parts[1], ym: parts[2], box: +q.box || 0, loose: +q.loose || 0, pcsBox: p.pcs, rate: p.rate, p: p, note: parts[1] === 'Other' ? (d.fNote || '').trim() : '' });
    });
    (d.other || []).forEach(function (o, i) {
      out.push({ key: 'o|' + i, pid: '', item: o.name, type: 'Other', ym: o.ym, box: 0, loose: o.qty, pcsBox: 1, rate: 0, p: { name: o.name, group: '', excel: o.name, code: '' }, note: (d.fNote || '').trim() });
    });
    return out;
  }

  function newHTML() {
    var d = ui.draft, title = d.id ? 'Edit load' : 'New load';
    var head = '<div class="top"><h1>' + title + '</h1>' + (ui.step === 'saved' ? '' : stepsHTML()) + '</div>';
    if (ui.step === 'ss') return head + newSSHTML();
    if (ui.step === 'boxes') return head + newBoxesHTML();
    if (ui.step === 'free') return head + newFreeHTML();
    if (ui.step === 'saved') return head + savedHTML();
    return head;
  }
  function newSSHTML() {
    var d = ui.draft;
    var act = DB.ss.filter(function (s) { return s.active || s.id === d.ssId; });
    return '<div class="body">' +
      '<div class="card"><div class="toolbar">' +
      '<label class="f">Date<input type="date" data-in="d.date" value="' + d.date + '"></label>' +
      '<label class="f">Invoice no.<input type="text" data-in="d.inv" value="' + esc(d.inv) + '" placeholder="Invoice no." ' + (d.ssId && !d.inv ? 'data-focus' : '') + '></label>' +
      '<label class="f">Vehicle no.<select data-in="d.veh"><option value="">Choose vehicle</option>' +
      DB.vehicles.map(function (v) { return '<option' + (v === d.veh ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') + '</select></label>' +
      '</div></div>' +
      '<div class="card"><h2>S.S.</h2><div class="tiles">' +
      act.map(function (s) { return '<div class="tile' + (s.id === d.ssId ? ' on' : '') + '" data-act="pickSS" data-arg="' + s.id + '"><span>' + esc(s.name) + '<span class="rg">' + esc(s.region) + '</span></span></div>'; }).join('') +
      '</div></div>' +
      (ui.err ? '<div class="err">' + esc(ui.err) + '</div>' : '') +
      '</div><div class="foot"><button class="btn" data-act="cancelLoad">Cancel</button><span class="grow"></span>' +
      '<span class="muted">' + (d.ssId ? esc(ssById(d.ssId).name) : 'Choose the S.S.') + '</span>' +
      '<button class="btn p" data-act="toBoxes">Next: boxes</button></div>';
  }
  function newBoxesHTML() {
    var d = ui.draft, t = draftTotals();
    return '<div class="body"><div class="muted">' + esc(ssById(d.ssId).name) + ' · Invoice ' + esc(d.inv) + ' · ' + dLabel(d.date) + (d.veh ? ' · ' + esc(d.veh) : '') + '</div>' +
      '<div class="grid3">' + groups(true).map(function (g) {
        return '<div class="card"><h2>' + esc(g.name) + '<span class="r">' + fmt(g.items[0].pcs) + ' pcs/box</span></h2>' +
          g.items.map(function (p, i) {
            var q = d.items[p.id] || '';
            return '<div class="prow"><span class="pn">' + esc(p.name) + '</span><input class="num' + (q ? ' has' : '') + '" type="number" min="0" step="1" data-in="item" data-arg="' + p.id + '" value="' + q + '" placeholder="0"></div>';
          }).join('') + '</div>';
      }).join('') + '</div></div>' +
      '<div class="foot"><button class="btn" data-act="toSS">Back</button><span class="grow"></span>' +
      '<span id="boxTot" class="ftot">' + totHTML(t) + '</span>' +
      '<button class="btn p" data-act="toFree">Next: free goods</button></div>';
  }
  function monthYearSelect(ym, prefix) {
    var p = ym.split('-'), y = +p[0], m = +p[1], yrs = [y - 1, y, y + 1];
    var cy = +todayISO().slice(0, 4); if (yrs.indexOf(cy) < 0) yrs.push(cy);
    return '<span class="my"><select data-in="' + prefix + 'M">' + MONTHS_FULL.map(function (n, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === m ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select> ' +
      '<select data-in="' + prefix + 'Y">' + yrs.sort().map(function (v) { return '<option' + (v === y ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></span>';
  }
  function newFreeHTML() {
    var d = ui.draft;
    var g = groups(true).filter(function (x) { return x.name === d.fGroup; })[0] || groups(true)[0];
    return '<div class="body"><div class="muted">' + esc(ssById(d.ssId).name) + ' · Invoice ' + esc(d.inv) + ' · ' + dLabel(d.date) + '</div>' +
      '<div class="freewrap"><div class="card">' +
      '<div class="lbl">1. Scheme month and year</div><div>' + monthYearSelect(d.fYM, 'f') + '</div>' +
      '<div class="lbl">2. Type</div><div class="chips">' + window.FREE_TYPES.map(function (t) { return '<button class="chip' + (t === d.fType ? ' on' : '') + '" data-act="fType" data-arg="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
      (d.fType === 'Other' ? '<label class="f" style="margin-top:8px">What is this "Other"? (reason)<input type="text" data-in="d.fNote" value="' + esc(d.fNote || '') + '" placeholder="Type the reason"></label>' +
        '<div class="lbl">Not a product? Type what was sent</div><div class="orow"><input type="text" id="oName" placeholder="Item, e.g. T-shirt, banner"><input class="num" type="number" min="1" id="oQty" placeholder="Qty"><button class="btn" data-act="addOther">Add</button></div>' +
        '<div class="small muted">For a Cutee product, pick it below and type box or pcs.</div>' : '') +
      '<div class="lbl">3. Product</div><div class="chips" id="fGroups">' + fGroupsHTML() + '</div>' +
      '<div class="lbl">4. ' + esc(g.name) + ' · ' + esc(d.fType) + ' · ' + ymLabel(d.fYM) + '</div>' +
      '<div class="fhead"><span>Variant</span><span>Box</span><span>Loose pcs</span></div>' +
      g.items.map(function (p) {
        var q = d.free[p.id + '|' + d.fType + '|' + d.fYM] || {};
        return '<div class="prow"><span class="pn">' + esc(p.name) + '</span>' +
          '<input class="num' + (+q.box ? ' has' : '') + '" type="number" min="0" data-in="fbox" data-arg="' + p.id + '" value="' + (+q.box || '') + '" placeholder="0">' +
          '<input class="num' + (+q.loose ? ' has' : '') + '" type="number" min="0" data-in="floose" data-arg="' + p.id + '" value="' + (+q.loose || '') + '" placeholder="0"></div>';
      }).join('') +
      '<div class="small muted" style="margin-top:8px">' + fmt(g.items[0].pcs) + ' pcs in one box</div>' +
      '</div><div class="card"><h2>Free goods with this load</h2><div id="freeList">' + freeListHTML() + '</div></div></div>' +
      (ui.err ? '<div class="err">' + esc(ui.err) + '</div>' : '') + '</div>' +
      '<div class="foot"><button class="btn" data-act="toBoxes">Back</button><span class="grow"></span>' +
      '<span class="ftot">' + totHTML(draftTotals()) + '</span>' +
      '<button class="btn p" data-act="saveLoad">Save load</button></div>';
  }
  function fGroupsHTML() {
    var d = ui.draft, fl = draftFreeList();
    return groups(true).map(function (g) {
      var n = fl.filter(function (f) { return f.p.group === g.name && f.type === d.fType && f.ym === d.fYM; }).length;
      return '<button class="chip' + (g.name === d.fGroup ? ' on' : '') + '" data-act="fGroup" data-arg="' + esc(g.name) + '">' + esc(g.name) + (n ? '<span class="bd">' + n + '</span>' : '') + '</button>';
    }).join('');
  }
  function freeListHTML() {
    var fl = draftFreeList();
    if (!fl.length) return '<div class="empty">No free goods yet. Pick month, type and product on the left, then type box or pcs.<br>A load with no free goods can be saved as it is.</div>';
    return '<table class="t"><tr><th>Month</th><th>Type</th><th>Product</th><th class="n">Qty</th><th class="n">Value</th><th></th></tr>' +
      fl.map(function (f) {
        return '<tr><td>' + ymLabel(f.ym) + '</td><td>' + esc(typeLabel(f)) + '</td><td>' + esc(pName(f.p)) + '</td><td class="n">' + boxPcs(f) + '</td><td class="n">' + (NO_VALUE_TYPES.indexOf(f.type) >= 0 ? '-' : rs(freeValue(f))) + '</td>' +
          '<td class="act"><button class="btn s ghost danger" data-act="fRemove" data-arg="' + esc(f.key) + '" title="Remove">✕</button></td></tr>';
      }).join('') +
      '<tr class="tot"><td>Total</td><td></td><td></td><td class="n">' + fmt(sum(fl, freePcs)) + ' pcs</td><td class="n">' + rs(sum(fl, freeValue)) + '</td><td></td></tr></table>';
  }
  function savedHTML() {
    var l = DB.loads.filter(function (x) { return x.id === ui.savedId; })[0];
    if (!l) return '';
    return '<div class="body"><div class="card saved"><div class="tick">✓</div><h2 style="justify-content:center;margin-top:14px">Load saved</h2>' +
      '<div class="muted">' + esc(ssName(l)) + ' · Invoice ' + esc(l.inv) + ' · ' + dLabel(l.date) + '<br>' + fmt(loadBoxes(l)) + ' boxes · ' + rs(loadValue(l)) + ' · free ' + fmt(loadFreePcs(l)) + ' pcs</div>' +
      '<div style="display:flex;gap:10px;justify-content:center;margin-top:20px;flex-wrap:wrap">' +
      '<button class="btn p" data-act="pdfLoad" data-arg="' + l.id + '">Load report (PDF) for company</button>' +
      '<button class="btn" data-act="newLoad">+ Next load</button><button class="btn" data-act="go" data-arg="dash">Dashboard</button></div></div></div>';
  }

  // ------------------------------------------------------------------ reports screen
  function repHTML() {
    var h = '<div class="top"><h1>Reports</h1></div><div class="body">' +
      '<div class="tabs"><button class="tab' + (ui.rTab === 'day' ? ' on' : '') + '" data-act="rTab" data-arg="day">Day report</button><button class="tab' + (ui.rTab === 'month' ? ' on' : '') + '" data-act="rTab" data-arg="month">Month report</button></div>';
    h += ui.rTab === 'day' ? dayHTML() : monthHTML();
    return h + '</div>';
  }
  function dayHTML() {
    var list = loadsOn(ui.rDate);
    var h = '<div class="toolbar"><label class="f">Date<input type="date" data-in="rDate" value="' + ui.rDate + '"></label>' +
      '<button class="btn" data-act="dayStep" data-arg="-1">‹ Previous day</button><button class="btn" data-act="dayStep" data-arg="1">Next day ›</button>' +
      '<span class="grow"></span><button class="btn p" data-act="pdfDay"' + (list.length ? '' : ' disabled') + '>Day report (PDF)</button></div>';
    h += '<div class="muted">' + dLabel(ui.rDate) + ': ' + list.length + ' loads · ' + fmt(sum(list, loadBoxes)) + ' boxes · ' + rs(sum(list, loadValue)) + ' · free ' + rs(sum(list, loadFreeValue)) + '</div>';
    h += '<div class="card"><h2>Loads</h2>' + loadsTable(list, false) + '</div>';
    if (list.length) {
      h += '<div class="card"><h2>Day sheet (boxes)</h2><div class="tw">' + daySheetTable(list, 't') + '</div></div>';
      h += '<div class="card"><h2>Free goods</h2>' + freeTable(list, 't', true) + '</div>';
    }
    return h;
  }
  function usedProducts(list) {
    var used = {};
    list.forEach(function (l) { for (var k in l.items) if (+l.items[k]) used[k] = 1; });
    return DB.products.filter(function (p) { return used[p.id]; });
  }
  function daySheetTable(list, cls) {
    var ps = usedProducts(list), lastG = null;
    var h = '<table class="' + cls + '"><tr><th>Product</th>' + list.map(function (l) { return '<th class="n">' + esc(ssName(l)) + '<br><span style="font-weight:400">Inv ' + esc(l.inv) + '</span></th>'; }).join('') + '<th class="n">Total</th></tr>';
    ps.forEach(function (p) {
      if (p.group !== lastG) { h += '<tr class="grp"><td colspan="' + (list.length + 2) + '">' + esc(p.group) + '</td></tr>'; lastG = p.group; }
      h += '<tr><td>' + esc(p.name) + '</td>' + list.map(function (l) { var q = +l.items[p.id] || 0; return '<td class="n">' + (q ? fmt(q) : '') + '</td>'; }).join('') +
        '<td class="n"><b>' + fmt(sum(list, function (l) { return +l.items[p.id] || 0; })) + '</b></td></tr>';
    });
    h += '<tr class="tot"><td>Total boxes</td>' + list.map(function (l) { return '<td class="n">' + fmt(loadBoxes(l)) + '</td>'; }).join('') + '<td class="n">' + fmt(sum(list, loadBoxes)) + '</td></tr>';
    h += '<tr class="tot"><td>Value (Rs)</td>' + list.map(function (l) { return '<td class="n">' + fmt(loadValue(l)) + '</td>'; }).join('') + '<td class="n">' + fmt(sum(list, loadValue)) + '</td></tr></table>';
    return h;
  }
  function freeTable(list, cls, withSS) {
    var rows = [];
    list.forEach(function (l) { l.free.forEach(function (f) { rows.push({ l: l, f: f }); }); });
    if (!rows.length) return '<div class="empty">No free goods.</div>';
    return '<table class="' + cls + '"><tr>' + (withSS ? '<th>S.S.</th>' : '') + '<th>Scheme month</th><th>Type</th><th>Product</th><th class="n">Box</th><th class="n">Loose pcs</th><th class="n">Total pcs</th><th class="n">Value (Rs)</th></tr>' +
      rows.map(function (r) {
        var p = prod(r.f.pid) || { group: '', name: r.f.item || r.f.pid };
        return '<tr>' + (withSS ? '<td>' + esc(ssName(r.l)) + '</td>' : '') + '<td>' + ymLabel(r.f.ym) + '</td><td>' + esc(typeLabel(r.f)) + '</td><td>' + esc(pName(p)) + '</td>' +
          '<td class="n">' + (r.f.box ? fmt(r.f.box) : '') + '</td><td class="n">' + (r.f.loose ? fmt(r.f.loose) : '') + '</td><td class="n">' + fmt(freePcs(r.f)) + '</td><td class="n">' + (freeValue(r.f) ? fmt(freeValue(r.f)) : '-') + '</td></tr>';
      }).join('') +
      '<tr class="tot"><td' + (withSS ? ' colspan="2"' : '') + '>Total</td><td></td><td></td><td class="n">' + fmt(sum(rows, function (r) { return +r.f.box || 0; })) + '</td><td class="n">' + fmt(sum(rows, function (r) { return +r.f.loose || 0; })) + '</td><td class="n">' + fmt(sum(rows, function (r) { return freePcs(r.f); })) + '</td><td class="n">' + fmt(sum(rows, function (r) { return freeValue(r.f); })) + '</td></tr></table>';
  }

  // month report data
  function monthViews(ym) {
    var list = loadsIn(ym);
    var v = { list: list };
    var m = {};
    list.forEach(function (l) { var n = ssName(l); m[n] = m[n] || { name: n, loads: 0, boxes: 0, value: 0, free: 0 }; m[n].loads++; m[n].boxes += loadBoxes(l); m[n].value += loadValue(l); m[n].free += loadFreeValue(l); });
    v.ss = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.value - a.value; });
    m = {};
    list.forEach(function (l) { m[l.date] = m[l.date] || { date: l.date, loads: 0, boxes: 0, value: 0, free: 0 }; m[l.date].loads++; m[l.date].boxes += loadBoxes(l); m[l.date].value += loadValue(l); m[l.date].free += loadFreeValue(l); });
    v.date = Object.keys(m).sort().map(function (k) { return m[k]; });
    m = {};
    list.forEach(function (l) {
      for (var k in l.items) { var q = +l.items[k] || 0; if (!q) continue; m[k] = m[k] || { pid: k, boxes: 0, value: 0, free: 0 }; m[k].boxes += q; m[k].value += q * (l.rates && l.rates[k] != null ? l.rates[k] : (prod(k) || {}).rate || 0); }
      l.free.forEach(function (f) { if (!f.pid) return; m[f.pid] = m[f.pid] || { pid: f.pid, boxes: 0, value: 0, free: 0 }; m[f.pid].free += freePcs(f); });
    });
    v.product = DB.products.filter(function (p) { return m[p.id]; }).map(function (p) { var r = m[p.id]; r.p = p; return r; });
    m = {};
    list.forEach(function (l) { l.free.forEach(function (f) { var k = f.ym + '|' + f.type; m[k] = m[k] || { ym: f.ym, type: f.type, lines: 0, pcs: 0, value: 0 }; m[k].lines++; m[k].pcs += freePcs(f); m[k].value += freeValue(f); }); });
    v.scheme = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return a.ym < b.ym ? 1 : a.ym > b.ym ? -1 : a.type < b.type ? -1 : 1; });
    v.boxes = sum(list, loadBoxes); v.value = sum(list, loadValue); v.free = sum(list, loadFreeValue); v.freePcs = sum(list, loadFreePcs);
    return v;
  }
  function viewTable(v, by, cls) {
    var tot = function (cells) { return '<tr class="tot">' + cells.map(function (c, i) { return '<td' + (i ? ' class="n"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; };
    if (by === 'all') {
      return '<table class="' + cls + '"><tr><th>Date</th><th>S.S.</th><th>Invoice</th><th>Vehicle</th><th class="n">Boxes</th><th class="n">Sale (Rs)</th><th class="n">Free (Rs)</th></tr>' +
        v.list.map(function (l) { return '<tr><td>' + dShort(l.date) + '</td><td>' + esc(ssName(l)) + '</td><td>' + esc(l.inv) + '</td><td>' + esc(l.veh || '-') + '</td><td class="n">' + fmt(loadBoxes(l)) + '</td><td class="n">' + fmt(loadValue(l)) + '</td><td class="n">' + fmt(loadFreeValue(l)) + '</td></tr>'; }).join('') +
        '<tr class="tot"><td>Total</td><td>' + v.list.length + ' loads</td><td></td><td></td><td class="n">' + fmt(v.boxes) + '</td><td class="n">' + fmt(v.value) + '</td><td class="n">' + fmt(v.free) + '</td></tr></table>';
    }
    if (by === 'date') {
      return '<table class="' + cls + '"><tr><th>Date</th><th class="n">Loads</th><th class="n">Boxes</th><th class="n">Sale (Rs)</th><th class="n">Free (Rs)</th></tr>' +
        v.date.map(function (r) { return '<tr><td>' + dShort(r.date) + '</td><td class="n">' + r.loads + '</td><td class="n">' + fmt(r.boxes) + '</td><td class="n">' + fmt(r.value) + '</td><td class="n">' + fmt(r.free) + '</td></tr>'; }).join('') +
        tot(['Total', v.list.length, fmt(v.boxes), fmt(v.value), fmt(v.free)]) + '</table>';
    }
    if (by === 'ss') {
      return '<table class="' + cls + '"><tr><th>S.S.</th><th class="n">Loads</th><th class="n">Boxes</th><th class="n">Sale (Rs)</th><th class="n">Free (Rs)</th><th class="n">Free %</th></tr>' +
        v.ss.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td class="n">' + r.loads + '</td><td class="n">' + fmt(r.boxes) + '</td><td class="n">' + fmt(r.value) + '</td><td class="n">' + fmt(r.free) + '</td><td class="n">' + (r.value ? (r.free / r.value * 100).toFixed(1) + '%' : '-') + '</td></tr>'; }).join('') +
        tot(['Total', v.list.length, fmt(v.boxes), fmt(v.value), fmt(v.free), v.value ? (v.free / v.value * 100).toFixed(1) + '%' : '-']) + '</table>';
    }
    if (by === 'product') {
      var lastG = null, h = '<table class="' + cls + '"><tr><th>Product</th><th class="n">Boxes</th><th class="n">Sale (Rs)</th><th class="n">Free pcs</th></tr>';
      v.product.forEach(function (r) {
        if (r.p.group !== lastG) { h += '<tr class="grp"><td colspan="4">' + esc(r.p.group) + '</td></tr>'; lastG = r.p.group; }
        h += '<tr><td>' + esc(r.p.name) + '</td><td class="n">' + fmt(r.boxes) + '</td><td class="n">' + fmt(r.value) + '</td><td class="n">' + fmt(r.free) + '</td></tr>';
      });
      return h + tot(['Total', fmt(v.boxes), fmt(v.value), fmt(v.freePcs)]) + '</table>';
    }
    if (by === 'scheme') {
      if (!v.scheme.length) return '<div class="empty">No free goods this month.</div>';
      return '<table class="' + cls + '"><tr><th>Scheme month</th><th>Type</th><th class="n">Lines</th><th class="n">Pcs</th><th class="n">Value (Rs)</th></tr>' +
        v.scheme.map(function (r) { return '<tr><td>' + ymLabel(r.ym) + '</td><td>' + esc(r.type) + '</td><td class="n">' + r.lines + '</td><td class="n">' + fmt(r.pcs) + '</td><td class="n">' + fmt(r.value) + '</td></tr>'; }).join('') +
        tot(['Total', '', sum(v.scheme, function (r) { return r.lines; }), fmt(v.freePcs), fmt(v.free)]) + '</table>';
    }
    return '';
  }
  function monthHTML() {
    var v = monthViews(ui.rYM);
    var by = [['all', 'All loads'], ['date', 'Date'], ['ss', 'S.S.'], ['product', 'Product'], ['scheme', 'Scheme month']];
    var h = '<div class="toolbar"><label class="f">Month<span>' + monthYearSelect(ui.rYM, 'r') + '</span></label>' +
      '<span class="grow"></span><button class="btn" data-act="xlsMonth"' + (v.list.length ? '' : ' disabled') + '>Month Excel (Dispatch file)</button>' +
      '<button class="btn p" data-act="pdfMonth"' + (v.list.length ? '' : ' disabled') + '>Month report (PDF)</button></div>';
    h += '<div class="muted">' + ymLong(ui.rYM) + ': ' + v.list.length + ' loads · ' + fmt(v.boxes) + ' boxes · ' + rs(v.value) + ' · free ' + rs(v.free) + (v.value ? ' (' + (v.free / v.value * 100).toFixed(1) + '%)' : '') + '</div>';
    h += '<div class="card"><div class="lbl">Show by</div><div class="chips">' + by.map(function (b) { return '<button class="chip' + (ui.rBy === b[0] ? ' on' : '') + '" data-act="rBy" data-arg="' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div>' +
      '<div class="tw" style="margin-top:14px">' + (v.list.length ? viewTable(v, ui.rBy, 't') : '<div class="empty">No loads in ' + ymLong(ui.rYM) + '.</div>') + '</div>' +
      '<div class="small muted" style="margin-top:10px">"Show by" only changes this screen. The PDF and Excel always hold every view.</div></div>';
    return h;
  }

  // ------------------------------------------------------------------ masters
  function masHTML() {
    var tabs = [['ss', 'S.S.'], ['veh', 'Vehicles'], ['prod', 'Products and rates'], ['data', 'Data']];
    var h = '<div class="top"><h1>Masters</h1></div><div class="body"><div class="tabs">' +
      tabs.map(function (t) { return '<button class="tab' + (ui.mTab === t[0] ? ' on' : '') + '" data-act="mTab" data-arg="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (ui.mTab === 'ss') {
      h += '<div class="card"><h2>S.S. list<span class="r">The name here is the name shown on the tiles and in every report.</span></h2><div class="tw"><table class="t mtable"><tr><th>S.S. name</th><th>Region</th><th>Code in Excel file</th><th>Show on tiles</th></tr>' +
        DB.ss.map(function (s) {
          return '<tr><td><input type="text" style="width:280px" data-ch="ssName" data-arg="' + s.id + '" value="' + esc(s.name) + '"></td>' +
            '<td data-l="Region">' + regionHTML(s) + '</td>' +
            '<td data-l="Code in Excel file"><input type="text" style="width:120px" data-ch="ssCode" data-arg="' + s.id + '" value="' + esc(s.code) + '"></td>' +
            '<td data-l="On tiles"><input type="checkbox" data-ch="ssActive" data-arg="' + s.id + '"' + (s.active ? ' checked' : '') + '></td></tr>';
        }).join('') + '</table></div><div style="margin-top:12px"><button class="btn" data-act="addSS">+ Add S.S.</button></div>' +
        '<div class="small muted" style="margin-top:8px">"Code in Excel file" is only written into the month Excel (row 5), so your Send_to_Master keeps working. The app never shows it.</div></div>';
    } else if (ui.mTab === 'veh') {
      h += '<div class="card"><h2>Vehicles<span class="r">These show in the vehicle dropdown of a new load.</span></h2>' +
        (DB.vehicles.length ? '<table class="t" style="max-width:420px">' + DB.vehicles.map(function (v, i) { return '<tr><td><b>' + esc(v) + '</b></td><td class="act"><button class="btn s danger" data-act="delVeh" data-arg="' + i + '">Remove</button></td></tr>'; }).join('') + '</table>' : '<div class="empty">No vehicles yet.</div>') +
        '<div class="toolbar" style="margin-top:12px"><label class="f">Vehicle no.<input type="text" id="newVeh" placeholder="KL 00 AA 0000"></label><button class="btn p" data-act="addVeh">Add vehicle</button></div></div>';
    } else if (ui.mTab === 'prod') {
      var lastG = null;
      h += '<div class="card"><h2>Products and rates<span class="r">Rate per box = S.S. invoice rate. Rate changes apply to new loads only.</span></h2><div class="tw"><table class="t mtable"><tr><th>Product</th><th>Name in Excel file</th><th class="n">Pcs per box</th><th class="n">Rate per box (Rs)</th><th>In use</th></tr>';
      DB.products.forEach(function (p) {
        if (p.group !== lastG) { h += '<tr class="grp"><td colspan="5">' + esc(p.group) + '</td></tr>'; lastG = p.group; }
        h += '<tr><td><input type="text" style="width:220px" data-ch="pName" data-arg="' + p.id + '" value="' + esc(p.name) + '"></td><td class="muted small hide-m">' + esc(p.excel) + '</td>' +
          '<td class="n" data-l="Pcs per box"><input class="num" type="number" min="1" data-ch="pPcs" data-arg="' + p.id + '" value="' + p.pcs + '"></td>' +
          '<td class="n" data-l="Rate per box (Rs)"><input class="num" style="width:100px" type="number" min="0" step="0.01" data-ch="pRate" data-arg="' + p.id + '" value="' + p.rate + '"></td>' +
          '<td data-l="In use"><input type="checkbox" data-ch="pActive" data-arg="' + p.id + '"' + (p.active ? ' checked' : '') + '></td></tr>';
      });
      h += '</table></div>' +
        '<div class="toolbar" style="margin-top:14px"><label class="f">Group<select id="npGroup">' + groups(false).map(function (g) { return '<option>' + esc(g.name) + '</option>'; }).join('') + '<option value="__new">New group…</option></select></label>' +
        '<label class="f">New group name<input type="text" id="npNewGroup" placeholder="only for a new group"></label>' +
        '<label class="f">Variant name<input type="text" id="npName" placeholder="e.g. ROSE"></label>' +
        '<label class="f">Name in Excel file<input type="text" id="npExcel" placeholder="e.g. ROSE 70GM"></label>' +
        '<label class="f">Pcs per box<input class="num" type="number" id="npPcs"></label>' +
        '<label class="f">Rate per box<input class="num" style="width:100px" type="number" step="0.01" id="npRate"></label>' +
        '<button class="btn p" data-act="addProd">Add product</button></div>' +
        '<div class="small muted" style="margin-top:8px">Rates here are demo values until you import a dispatch Excel.</div></div>';
    } else {
      var all = DB.loads.length;
      h += '<div class="row"><div class="card col"><h2>Backup</h2><p class="muted">The data is kept on this ' + (IS_PHONE ? 'phone' : 'PC') + ' only. ' + (IS_APP || IS_PHONE ? 'A backup is saved by itself after every change, one file per day, in <b>' + (IS_PHONE ? 'Documents/Cutee Dispatch/Backup' : 'Documents\\Cutee Dispatch\\Backup') + '</b>. ' : '') + 'To keep a copy somewhere else (WhatsApp, pen drive, Drive), tap Save backup file. To bring data back, tap Restore from backup and pick a backup file.</p>' +
        '<button class="btn p" data-act="backup">Save backup file</button> <label class="btn" style="display:inline-block">Restore from backup<input type="file" accept="application/json,.json" id="restoreFile" style="display:none"></label></div>' +
        '<div class="card col"><h2>Import masters</h2><p class="muted">Edit the lists in Excel: download, change, then import. A month dispatch file (Dispatch_&lt;MON&gt;-&lt;YYYY&gt;.xlsx) can also be imported. Loads are not touched.</p>' +
        '<button class="btn" data-act="exportMasters">Download masters Excel</button> <label class="btn p" style="display:inline-block">Import masters Excel<input type="file" accept=".xlsx" id="importFile" style="display:none"></label>' +
        (DB.mastersFrom ? '<div class="small muted" style="margin-top:8px">Masters now from: ' + esc(DB.mastersFrom) + '</div>' : '<div class="small muted" style="margin-top:8px">Masters now: starting list in the app.</div>') + '</div></div>' +
        '<div class="row"><div class="card col"><h2>Test tools</h2><p class="muted">' + all + ' loads saved. Fill sample loads to try the reports, then delete them before real use.</p>' +
        '<button class="btn" data-act="sample">Fill sample loads (this month)</button> <button class="btn danger" data-act="wipe">Delete all loads</button> <button class="btn danger" data-act="resetMasters">Reset masters</button></div></div>';
    }
    return h + '</div>';
  }

  // ------------------------------------------------------------------ printable reports
  function rpHead(title, sub, right) {
    return '<div class="rh"><img src="img/cutee.png" alt=""><div class="rt"><div class="rt1">' + esc(title) + '</div><div class="rt2">' + sub + '</div></div>' +
      '<div class="rr">GoodBuy · Cutee<br>' + (right || '') + '</div></div>';
  }
  function info(cells) { return '<div class="info">' + cells.map(function (c) { return '<div><div class="i1">' + c[0] + '</div><div class="i2">' + c[1] + '</div></div>'; }).join('') + '</div>'; }
  function made() { var d = new Date(); return 'Made ' + dLabel(todayISO()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function loadReportHTML(l) {
    var ps = DB.products.filter(function (p) { return +l.items[p.id]; }), lastG = null;
    var h = '<div class="rp">' + rpHead('Load report', 'Dispatch from company godown', made()) +
      info([['S.S.', esc(ssName(l))], ['Invoice no.', esc(l.inv)], ['Date', dLabel(l.date)], ['Vehicle no.', esc(l.veh || '-')]]);
    h += '<h4>Sale</h4><table><tr><th>Product</th><th class="n">Boxes</th><th class="n">Pcs</th><th class="n">Rate / box</th><th class="n">Value (Rs)</th></tr>';
    var sizes = {};
    ps.forEach(function (p) {
      var q = +l.items[p.id], r = l.rates && l.rates[p.id] != null ? l.rates[p.id] : p.rate;
      if (p.group !== lastG) { h += '<tr class="grp"><td colspan="5">' + esc(p.group) + '</td></tr>'; lastG = p.group; }
      h += '<tr><td>' + esc(p.name) + '</td><td class="n">' + fmt(q) + '</td><td class="n">' + fmt(q * p.pcs) + '</td><td class="n">' + fmt(r, 2) + '</td><td class="n">' + fmt(q * r) + '</td></tr>';
      sizes[p.group] = sizes[p.group] || { b: 0, pcs: 0, v: 0 }; sizes[p.group].b += q; sizes[p.group].pcs += q * p.pcs; sizes[p.group].v += q * r;
    });
    h += '<tr class="tot"><td>Total</td><td class="n">' + fmt(loadBoxes(l)) + '</td><td class="n">' + fmt(loadPcs(l)) + '</td><td></td><td class="n">' + fmt(loadValue(l)) + '</td></tr></table>';
    h += '<h4>Size summary</h4><table><tr><th>Size</th><th class="n">Boxes</th><th class="n">Pcs</th><th class="n">Value (Rs)</th></tr>' +
      Object.keys(sizes).map(function (k) { return '<tr><td>' + esc(k) + '</td><td class="n">' + fmt(sizes[k].b) + '</td><td class="n">' + fmt(sizes[k].pcs) + '</td><td class="n">' + fmt(sizes[k].v) + '</td></tr>'; }).join('') + '</table>';
    h += '<h4>Free goods with this load</h4>' + (l.free.length ? freeTable([l], '', false) : '<div class="note">No free goods with this load.</div>');
    h += '<div class="check"><b>Company check</b><div class="cl"><span>☐ Load sent</span><span>☐ Boxes match invoice</span><span>☐ Free goods match</span></div><div class="cl">Remarks: ____________________________________________________________</div></div>';
    h += '<div class="sign"><div>Entered by Dispatch</div><div>Verified by Company</div></div></div>';
    return h;
  }
  function dayReportHTML(iso) {
    var list = loadsOn(iso);
    var h = '<div class="rp">' + rpHead('Day report', dLabel(iso), made());
    h += '<div class="kp">' + [['Loads', list.length], ['Boxes', fmt(sum(list, loadBoxes))], ['Sale value', rs(sum(list, loadValue))], ['Free pcs', fmt(sum(list, loadFreePcs))], ['Free value', rs(sum(list, loadFreeValue))]]
      .map(function (k) { return '<div><div class="i1">' + k[0] + '</div><div class="i2">' + k[1] + '</div></div>'; }).join('') + '</div>';
    h += '<h4>Loads</h4><table><tr><th>S.S.</th><th>Invoice</th><th>Vehicle</th><th class="n">Boxes</th><th class="n">Sale (Rs)</th><th class="n">Free (Rs)</th></tr>' +
      list.map(function (l) { return '<tr><td>' + esc(ssName(l)) + '</td><td>' + esc(l.inv) + '</td><td>' + esc(l.veh || '-') + '</td><td class="n">' + fmt(loadBoxes(l)) + '</td><td class="n">' + fmt(loadValue(l)) + '</td><td class="n">' + fmt(loadFreeValue(l)) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td>Total</td><td></td><td></td><td class="n">' + fmt(sum(list, loadBoxes)) + '</td><td class="n">' + fmt(sum(list, loadValue)) + '</td><td class="n">' + fmt(sum(list, loadFreeValue)) + '</td></tr></table>';
    h += '<h4>Boxes by product</h4>' + daySheetTable(list, '');
    h += '<h4>Free goods</h4>' + freeTable(list, '', true);
    h += '<div class="sign"><div>Entered by Dispatch</div><div>Verified by Company</div></div></div>';
    return h;
  }
  function monthReportHTML(ym) {
    var v = monthViews(ym);
    var h = '<div class="rp">' + rpHead('Month report', ymLong(ym), made());
    h += '<div class="kp">' + [['Loads', v.list.length], ['Boxes', fmt(v.boxes)], ['Sale value', rs(v.value)], ['Free value', rs(v.free)], ['Free %', v.value ? (v.free / v.value * 100).toFixed(1) + '%' : '-']]
      .map(function (k) { return '<div><div class="i1">' + k[0] + '</div><div class="i2">' + k[1] + '</div></div>'; }).join('') + '</div>';
    h += '<h4>1. By S.S.</h4>' + viewTable(v, 'ss', '');
    h += '<div class="two"><div><h4>2. By date</h4>' + viewTable(v, 'date', '') + '</div><div><h4>3. Free goods by scheme month</h4>' + viewTable(v, 'scheme', '') + '</div></div>';
    h += '<h4>4. By product</h4>' + viewTable(v, 'product', '');
    h += '<h4 class="pb">5. All loads</h4>' + viewTable(v, 'all', '');
    h += '<div class="note">Excel version: Month Excel (Dispatch file) in the app, same layout as Dispatch_' + MONTHS[+ym.slice(5) - 1].toUpperCase() + '-' + ym.slice(0, 4) + '.xlsx.</div></div>';
    return h;
  }
  // phone: write the file in the app's cache and open the Android share sheet (WhatsApp, Gmail, Drive ...)
  function b64(bytes) { var s = '', ch = 0x8000; for (var i = 0; i < bytes.length; i += ch) s += String.fromCharCode.apply(null, bytes.subarray(i, i + ch)); return btoa(s); }
  function phoneShare(name, base64, title) {
    var P = CAP.Plugins;
    return P.Filesystem.writeFile({ path: name, data: base64, directory: 'CACHE' }).then(function (r) {
      return P.Share.share({ title: title || name, files: [r.uri], dialogTitle: 'Share ' + name });
    });
  }
  // Phone reports: save a copy in Documents/Cutee Dispatch/<folder>, then offer Share
  function phoneSaveShare(name, base64, title, folder) {
    var P = CAP.Plugins, rel = 'Cutee Dispatch/' + folder + '/' + name;
    return P.Filesystem.writeFile({ path: rel, data: base64, directory: 'DOCUMENTS', recursive: true }).then(function (r) {
      ui.modal = { title: 'Saved on this phone', text: 'Saved in <b>Documents/Cutee Dispatch/' + esc(folder) + '</b> as ' + esc(name) + '. Open it from the Files app any time.',
        ok: 'Share', cancel: 'Done', onOk: function () { P.Share.share({ title: title || name, files: [r.uri], dialogTitle: 'Share ' + name }).catch(function () {}); } };
      renderLayer();
    }, function () {
      toast('Could not save on the phone, opening Share instead.');
      return phoneShare(name, base64, title);
    });
  }
  function cleanName(n) { return String(n).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_').slice(0, 120); }
  function phonePdf(name) {
    var el = document.getElementById('print');
    el.className = 'capture';
    return window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', windowWidth: 794 }).then(function (canvas) {
      el.className = '';
      var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
      var pw = 210, ph = 297, m = 10, w = pw - 2 * m, pageH = ph - 2 * m;
      var pxPerMm = canvas.width / w, slice = Math.floor(pageH * pxPerMm);
      for (var y = 0, pg = 0; y < canvas.height; y += slice, pg++) {
        var h = Math.min(slice, canvas.height - y), c = document.createElement('canvas');
        c.width = canvas.width; c.height = h;
        c.getContext('2d').drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        if (pg) pdf.addPage();
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', m, m, w, h / pxPerMm);
      }
      var bytes = new Uint8Array(pdf.output('arraybuffer'));
      return phoneSaveShare(cleanName(name) + '.pdf', b64(bytes), name, 'Reports');
    }, function (e) { el.className = ''; throw e; });
  }
  function savePdf(html, name) {
    document.getElementById('print').innerHTML = html;
    var imgs = document.querySelectorAll('#print img');
    var wait = Array.prototype.map.call(imgs, function (im) { return im.complete ? Promise.resolve() : new Promise(function (r) { im.onload = im.onerror = r; }); });
    Promise.all(wait).then(function () {
      if (IS_PHONE) {
        toast('Making PDF…');
        phonePdf(name).catch(function (e) { if (!/cancel/i.test(String(e && e.message || e))) toast('Could not share PDF: ' + (e && e.message || e)); });
      } else if (IS_APP) {
        window.cutee.savePdf(name).then(function (p) { toast('Saved: ' + p); }, function (e) { toast('Could not save PDF: ' + e); });
      } else {
        window.print();
      }
    });
  }

  // ------------------------------------------------------------------ Excel (Dispatch_<MON>-<YYYY>.xlsx layout)
  function weekNo(iso, ym) {
    var m1 = new Date(ym + '-01T00:00:00'), d = new Date(iso + 'T00:00:00');
    var start = new Date(m1); start.setDate(m1.getDate() - ((m1.getDay() + 6) % 7));
    return Math.floor((d - start) / 86400000 / 7) + 1;
  }
  function xdate(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  // ---- Excel styling (xlsx-js-style) ----
  var XS = (function () {
    var RED = 'C62828', thin = { style: 'thin', color: { rgb: 'D9D9D9' } }, box = { top: thin, bottom: thin, left: thin, right: thin };
    var F = 'Calibri';
    function cell(ws, r, c) { var a = XLSX.utils.encode_cell({ r: r, c: c }); if (!ws[a]) ws[a] = { t: 'z', v: null }; return ws[a]; }
    function st(ws, r, c, s) { var x = cell(ws, r, c); x.s = Object.assign({}, x.s || {}, s); }
    function range(ws) { return XLSX.utils.decode_range(ws['!ref']); }
    return {
      title: function (ws, r, c2, sub) {
        st(ws, r, 0, { font: { name: F, sz: 14, bold: true, color: { rgb: RED } } });
        if (sub != null) st(ws, sub, 0, { font: { name: F, sz: 9, italic: true, color: { rgb: '7F7F7F' } } });
      },
      head: function (ws, r, c1, c2) {
        for (var c = c1; c <= c2; c++) st(ws, r, c, { font: { name: F, bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: RED } }, border: box, alignment: { vertical: 'center', horizontal: 'center', wrapText: true } });
      },
      sub: function (ws, r, c1, c2) {
        for (var c = c1; c <= c2; c++) st(ws, r, c, { font: { name: F, bold: true, color: { rgb: '7A1F1F' } }, fill: { fgColor: { rgb: 'FBE9E7' } }, border: box, alignment: { horizontal: 'center', wrapText: true } });
      },
      body: function (ws, r1, r2, c1, c2, band) {
        for (var r = r1; r <= r2; r++) for (var c = c1; c <= c2; c++) {
          var s = { font: { name: F }, border: box };
          if (band && (r - r1) % 2 === 1) s.fill = { fgColor: { rgb: 'FAFAFA' } };
          st(ws, r, c, s);
        }
      },
      total: function (ws, r, c1, c2) {
        for (var c = c1; c <= c2; c++) st(ws, r, c, { font: { name: F, bold: true }, fill: { fgColor: { rgb: 'FFF3E0' } }, border: { top: { style: 'medium', color: { rgb: RED } }, bottom: thin, left: thin, right: thin } });
      },
      bold: function (ws, r, c, color) { st(ws, r, c, { font: { name: F, bold: true, color: color ? { rgb: color } : undefined } }); },
      fmt: function (ws, r1, r2, c1, c2, z) {
        for (var r = r1; r <= r2; r++) for (var c = c1; c <= c2; c++) { var a = XLSX.utils.encode_cell({ r: r, c: c }); if (ws[a] && ws[a].t === 'n') ws[a].z = z; }
      },
      rows: function (ws, hs) { ws['!rows'] = hs.map(function (h) { return h ? { hpt: h } : null; }); },
      range: range
    };
  })();
  function buildExcel(ym) {
    var list = loadsIn(ym), C0 = 6; // column G (0-based 6)
    var wb = XLSX.utils.book_new();
    var mon = MONTHS[+ym.slice(5) - 1].toUpperCase() + '-' + ym.slice(0, 4);
    // README
    var rd = [['Dispatch ' + mon], [], ['Made by', 'Cutee Dispatch app, test version ' + (window.APP_VERSION || '')], ['Made on', made()],
      ['Note', 'Every cell is a plain value (no formulas), same positions as the converted month file.']];
    var ws0 = XLSX.utils.aoa_to_sheet(rd); ws0['!cols'] = [{ wch: 12 }, { wch: 70 }]; XS.title(ws0, 0, 1); [2, 3, 4].forEach(function (r) { XS.bold(ws0, r, 0); });
    XLSX.utils.book_append_sheet(wb, ws0, 'README');
    // Dispatch_Entry
    var de = [];
    de[0] = ['Dispatch entry - sale in BOXES'];
    de[1] = ['Made by the Cutee Dispatch app. One column per load.'];
    de[2] = ['Month', xdate(ym + '-01'), 'WEEK (auto, Mon-Sun)'];
    de[3] = ['DATE']; de[4] = ['S.S CODE']; de[5] = ['S.S']; de[6] = ['INVOICE NO.'];
    de[7] = ['Product group', 'Code', 'Product name', 'Rate / box (Rs)', 'Month boxes', 'Month value (Rs)'];
    list.forEach(function (l, k) {
      var c = C0 + k, s = ssById(l.ssId) || {};
      de[2][c] = weekNo(l.date, ym); de[3][c] = xdate(l.date); de[4][c] = s.code || ssName(l); de[5][c] = ssName(l); de[6][c] = l.inv; de[7][c] = 'Load ' + (k + 1);
    });
    var prev = null, R0 = 8;
    DB.products.forEach(function (p, i) {
      var row = [p.group !== prev ? p.group : null, p.code, p.excel, p.rate];
      prev = p.group;
      var tb = 0, tv = 0;
      list.forEach(function (l, k) { var q = +l.items[p.id] || 0; if (q) { row[C0 + k] = q; tb += q; tv += q * (l.rates && l.rates[p.id] != null ? l.rates[p.id] : p.rate); } });
      row[4] = tb || null; row[5] = tv ? Math.round(tv * 100) / 100 : null;
      de[R0 + i] = row;
    });
    var RT = R0 + DB.products.length;
    de[RT] = ['TOTAL BOXES', null, null, null, sum(list, loadBoxes)];
    de[RT + 1] = ['VALUE (Rs) = boxes x rate', null, null, null, null, Math.round(sum(list, loadValue) * 100) / 100];
    list.forEach(function (l, k) { de[RT][C0 + k] = loadBoxes(l); de[RT + 1][C0 + k] = Math.round(loadValue(l) * 100) / 100; });
    for (var i = 0; i < de.length; i++) if (!de[i]) de[i] = [];
    var ws = XLSX.utils.aoa_to_sheet(de, { cellDates: true });
    setFmt(ws, 'B3', 'mmm-yyyy');
    list.forEach(function (l, k) { setFmt(ws, XLSX.utils.encode_cell({ r: 3, c: C0 + k }), 'dd-mmm'); });
    ws['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 32 }, { wch: 12 }, { wch: 11 }, { wch: 14 }].concat(list.map(function () { return { wch: 13 }; }));
    var CL = Math.max(5, C0 + list.length - 1), NUM = '#,##0', RS = '#,##0.00';
    XS.title(ws, 0, CL, 1);
    XS.bold(ws, 2, 0); XS.bold(ws, 2, 2, '7F7F7F');
    for (var r = 3; r <= 6; r++) { XS.sub(ws, r, 0, 0); if (list.length) XS.sub(ws, r, C0, CL); }
    XS.head(ws, 7, 0, CL);
    XS.body(ws, R0, RT - 1, 0, CL, true);
    for (var r = R0; r < RT; r++) if (de[r][0]) XS.bold(ws, r, 0, 'C62828');
    XS.fmt(ws, R0, RT, 3, CL, NUM); XS.fmt(ws, R0, RT + 1, 5, 5, RS); XS.fmt(ws, RT + 1, RT + 1, C0, CL, RS); XS.fmt(ws, R0, RT - 1, 3, 3, RS);
    XS.total(ws, RT, 0, CL); XS.total(ws, RT + 1, 0, CL);
    XS.rows(ws, [22, null, null, null, null, 30, null, 30]);
    XLSX.utils.book_append_sheet(wb, ws, 'Dispatch_Entry');
    // Scheme_Dispatch
    var sd = [['Scheme / free goods dispatch'], ['One row per product. Made by the Cutee Dispatch app.'], [null, null, null, null, null, null, null, null, null, 'TOTAL'],
      ['Date', 'S.S code', 'S.S', 'Scheme month', 'Type', 'Product code', 'Product name', 'Box', 'Loose pcs', 'Pcs / box', 'Total pcs', 'Value (Rs)', 'Week', 'Remarks']];
    var tp = 0, tv2 = 0;
    list.forEach(function (l) {
      var s = ssById(l.ssId) || {};
      l.free.forEach(function (f) {
        var p = prod(f.pid) || { code: '', excel: f.item || f.pid }, pcs = freePcs(f), val = freeValue(f);
        tp += pcs; tv2 += val;
        sd.push([xdate(l.date), s.code || ssName(l), ssName(l), ymLabel(f.ym), f.type, p.code || f.pid, p.excel || f.pid, f.box || null, f.loose || null, f.pcsBox, pcs, NO_VALUE_TYPES.indexOf(f.type) >= 0 ? null : Math.round(val * 100) / 100, weekNo(l.date, ym), 'Inv ' + l.inv + (f.note ? ' · ' + f.note : '')]);
      });
    });
    sd[2][10] = tp; sd[2][11] = Math.round(tv2 * 100) / 100;
    var ws2 = XLSX.utils.aoa_to_sheet(sd, { cellDates: true });
    for (var r = 4; r < sd.length; r++) setFmt(ws2, 'A' + (r + 1), 'dd-mmm');
    ws2['!cols'] = [9, 10, 24, 11, 15, 11, 32, 7, 9, 8, 10, 12, 6, 14].map(function (w) { return { wch: w }; });
    XS.title(ws2, 0, 13, 1);
    XS.head(ws2, 3, 0, 13);
    if (sd.length > 4) { XS.body(ws2, 4, sd.length - 1, 0, 13, true); XS.fmt(ws2, 4, sd.length - 1, 7, 10, '#,##0'); XS.fmt(ws2, 4, sd.length - 1, 11, 11, '#,##0.00'); }
    XS.total(ws2, 2, 9, 11); XS.fmt(ws2, 2, 2, 10, 10, '#,##0'); XS.fmt(ws2, 2, 2, 11, 11, '#,##0.00');
    XS.rows(ws2, [22, null, null, 30]);
    XLSX.utils.book_append_sheet(wb, ws2, 'Scheme_Dispatch');
    // Monthly summary (values)
    var v = monthViews(ym);
    var ms = [['Monthly summary - S.S wise (' + mon + ')'], [], ['S.S', 'Loads', 'Boxes', 'Sale value (Rs)', 'Free value (Rs)', 'Free %']];
    v.ss.forEach(function (x) { ms.push([x.name, x.loads, x.boxes, Math.round(x.value), Math.round(x.free), x.value ? Math.round(x.free / x.value * 1000) / 10 : null]); });
    ms.push(['TOTAL', v.list.length, v.boxes, Math.round(v.value), Math.round(v.free), v.value ? Math.round(v.free / v.value * 1000) / 10 : null]);
    ms.push([]); ms.push(['Free goods by scheme month']); ms.push(['Scheme month', 'Type', 'Lines', 'Pcs', 'Value (Rs)']);
    v.scheme.forEach(function (x) { ms.push([ymLabel(x.ym), x.type, x.lines, x.pcs, Math.round(x.value)]); });
    var ws3 = XLSX.utils.aoa_to_sheet(ms); ws3['!cols'] = [{ wch: 26 }, { wch: 16 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 8 }];
    var msT = 3 + v.ss.length, msH2 = msT + 3;
    XS.title(ws3, 0, 5); XS.head(ws3, 2, 0, 5);
    if (v.ss.length) XS.body(ws3, 3, msT - 1, 0, 5, true);
    XS.total(ws3, msT, 0, 5);
    XS.fmt(ws3, 3, msT, 1, 4, '#,##0'); XS.fmt(ws3, 3, msT, 5, 5, '0.0"%"');
    XS.title(ws3, msT + 2, 4); XS.head(ws3, msH2, 0, 4);
    if (v.scheme.length) { XS.body(ws3, msH2 + 1, msH2 + v.scheme.length, 0, 4, true); XS.fmt(ws3, msH2 + 1, msH2 + v.scheme.length, 2, 4, '#,##0'); }
    XLSX.utils.book_append_sheet(wb, ws3, 'Monthly_Summary');
    // Products + SS_List (same columns as dispatch_files.py)
    var pr = [['Products and rates'], [], ['Group', 'Product name', 'Pcs per box', 'Rate per box (Rs)']];
    DB.products.forEach(function (p) { pr.push([p.group, p.excel, p.pcs, p.rate]); });
    var ws4 = XLSX.utils.aoa_to_sheet(pr); ws4['!cols'] = [{ wch: 26 }, { wch: 34 }, { wch: 11 }, { wch: 16 }];
    XS.title(ws4, 0, 3); XS.head(ws4, 2, 0, 3); XS.body(ws4, 3, pr.length - 1, 0, 3, true); XS.fmt(ws4, 3, pr.length - 1, 3, 3, '#,##0.00');
    XLSX.utils.book_append_sheet(wb, ws4, 'Products');
    var sl = [['S.S list'], [], ['S.S name', 'Region']];
    DB.ss.forEach(function (s) { sl.push([s.name, s.region]); });
    var ws5 = XLSX.utils.aoa_to_sheet(sl); ws5['!cols'] = [{ wch: 30 }, { wch: 15 }];
    XS.title(ws5, 0, 1); XS.head(ws5, 2, 0, 1); XS.body(ws5, 3, sl.length - 1, 0, 1, true);
    XLSX.utils.book_append_sheet(wb, ws5, 'SS_List');
    wb.Workbook = { Sheets: [] };
    return { wb: wb, name: 'Dispatch_' + mon + '.xlsx' };
  }
  function setFmt(ws, addr, f) { if (ws[addr]) ws[addr].z = f; }
  function saveExcel(ym) {
    var x = buildExcel(ym);
    if (IS_PHONE) {
      phoneSaveShare(x.name, XLSX.write(x.wb, { type: 'base64', bookType: 'xlsx', cellDates: true }), x.name, 'Excel').catch(function (e) { if (!/cancel/i.test(String(e && e.message || e))) toast('Could not share: ' + (e && e.message || e)); });
    } else if (IS_APP) {
      var data = XLSX.write(x.wb, { type: 'array', bookType: 'xlsx', cellDates: true });
      window.cutee.saveFile('Excel', x.name, new Uint8Array(data), false).then(function (p) { toast('Saved: ' + p); }, function (e) { toast('Could not save: ' + e); });
    } else {
      XLSX.writeFile(x.wb, x.name, { cellDates: true });
    }
  }
  function downloadText(name, text, folder) {
    if (IS_PHONE) return phoneSaveShare(name, b64(new TextEncoder().encode(text)), name, folder).catch(function () {});
    if (IS_APP) return window.cutee.saveFile(folder, name, new TextEncoder().encode(text), false).then(function (p) { toast('Saved: ' + p); });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  // ------------------------------------------------------------------ import masters from a dispatch month file
  var GROUP_NAMES = { 'INTERNATIONAL 100G': 'INTERNATIONAL 100 GM', 'COMBO SOAP': 'COMBO 100 GM X 4', 'HAND WASH 200ML': 'CUTEE HAND WASH 200 ML',
    'GLOW BEE': 'GLOW BEE CAR SHAMPOO', 'LIQUID DETERGENT': 'FOMEE LIQUID DETERGENT 50 ML' };
  function nrm(x) { return String(x == null ? '' : x).replace(/[ .]/g, '').toUpperCase(); }
  function variantName(group, excel) {
    var n = String(excel).toUpperCase().trim();
    if (/^HW /.test(n)) return n.replace(/^HW /, '').replace(/ ?200ML/, '');                 // HW SANDAL 200ML (1+1) -> SANDAL (1+1)
    if (/INTERNATIONAL/.test(n)) return n.replace(/ ?INTERNATIONAL ?100G?M?/, '').trim();       // WHITE INTERNATIONAL 100G -> WHITE
    if (/LIQUID DETERGENT/.test(n)) return n.replace(/^.*DETERGENT /, '').replace(/ ?50ML/, ''); // ... BLUE 50ML -> BLUE
    var m = n.match(/^(.*?) ?(100|70|50) ?GM$/);
    if (m && /^CUTEE (100|70|50) GM$/.test(group)) return m[1];                                    // SANDAL 70GM -> SANDAL
    return n;
  }
  function sheetRows(wb, name) {
    var ws = wb.Sheets[name]; if (!ws) throw new Error('no ' + name + ' sheet');
    var rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
    var hi = rows.findIndex(function (r) { return r && r.some(function (c) { return /^(Group|S\.S name)$/i.test(String(c || '').trim()); }); });
    if (hi < 0) throw new Error('header row not found in ' + name);
    var head = rows[hi].map(function (c) { return String(c || '').toLowerCase(); });
    return { head: head, rows: rows.slice(hi + 1).filter(function (r) { return r && r[0]; }) };
  }
  function importMasters(wb) {
    var P = sheetRows(wb, 'Products'), h = P.head;
    var col = function (re) { for (var i = 0; i < h.length; i++) if (re.test(h[i])) return i; return -1; };
    var cG = col(/^group/), cC = col(/^code/), cC2 = col(/other code/), cN = col(/product name/), cP = col(/pcs/), cR = col(/rate/), cA = col(/name in app/), cU = col(/in use/);
    if (cN < 0 || cP < 0 || cR < 0) throw new Error('Products sheet columns not recognised');
    var byExcel = {}; DB.products.forEach(function (p) { byExcel[nrm(p.excel)] = p; });
    var newCount = 0, seen = {};
    var prodOut = P.rows.filter(function (r) { return r[cN] && +r[cP] && +r[cR]; }).map(function (r) {
      var old = byExcel[nrm(r[cN])], g0 = String(r[cG] || '').toUpperCase().trim(), g = GROUP_NAMES[g0] || g0;
      var p = old ? clone(old) : { id: nrm((r[cC] || '') + r[cN]), group: g, name: variantName(g, r[cN]), excel: String(r[cN]).trim(), code: String(r[cC] || '').trim(), code2: '', active: true };
      if (!old) newCount++;
      p.pcs = +r[cP]; p.rate = Math.round(+r[cR] * 100) / 100;
      if (cC >= 0 && r[cC] && String(r[cC]).indexOf(' ') > 0) p.code = String(r[cC]).trim();     // newer files have full codes like "70 LAV"
      if (cC2 >= 0 && r[cC2]) p.code2 = String(r[cC2]).trim();
      if (cA >= 0 && r[cA]) p.name = String(r[cA]).trim().toUpperCase();
      if (cU >= 0 && r[cU] != null) p.active = !/^(no|n|0|false)$/i.test(String(r[cU]).trim());
      if (seen[p.id]) p.id += '_' + Object.keys(seen).length; seen[p.id] = 1;
      return p;
    });
    if (!prodOut.length) throw new Error('no products found');
    var S = sheetRows(wb, 'SS_List'), sh = S.head;
    var sCol = function (re) { for (var i = 0; i < sh.length; i++) if (re.test(sh[i])) return i; return -1; };
    var sN = sCol(/s\.s name/), sR = sCol(/region/), sC = sCol(/^code/), sC2 = sCol(/other code/), sU = sCol(/in use|on tiles/);
    var known = {}; DB.ss.forEach(function (s) { known[nrm(s.code)] = s; known[nrm(s.name)] = s; });
    var n = 0;
    var ssOut = S.rows.filter(function (r) { return r[sN] && !/other party/i.test(String(r[sR] || '')); }).map(function (r) {
      var code = sC >= 0 ? String(r[sC] || '').trim() : '', old = known[nrm(code)] || known[nrm(r[sN])];
      n++;
      return { id: old ? old.id : 'S' + (100 + n), name: String(r[sN]).trim().toUpperCase(), region: String(r[sR] || 'Kerala').trim(), code: code || (old ? old.code : ''), code2: sC2 >= 0 ? String(r[sC2] || '') : '', active: !(sU >= 0 && r[sU] != null && /^(no|n|0|false)$/i.test(String(r[sU]).trim())) };
    });
    if (!ssOut.length) throw new Error('no S.S. found');
    var veh = null;
    if (wb.Sheets.Vehicles) {
      veh = XLSX.utils.sheet_to_json(wb.Sheets.Vehicles, { header: 1, defval: null }).slice(1)
        .map(function (r) { return r && r[0] ? String(r[0]).trim().toUpperCase().replace(/\s+/g, ' ') : ''; })
        .filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    }
    return { prod: prodOut, ss: ssOut, veh: veh, newCount: newCount };
  }
  // masters out as Excel, in the layout importMasters reads (edit on the PC, then import back)
  function exportMasters() {
    var wb = XLSX.utils.book_new();
    var pr = [['Group', 'Code', 'Other code', 'Product name', 'Pcs per box', 'Rate per box (Rs)', 'Name in app', 'In use']];
    DB.products.forEach(function (p) { pr.push([p.group, p.code, p.code2 || null, p.excel, p.pcs, p.rate, p.name, p.active ? 'Yes' : 'No']); });
    var w1 = XLSX.utils.aoa_to_sheet(pr); w1['!cols'] = [26, 12, 12, 34, 11, 15, 26, 8].map(function (x) { return { wch: x }; });
    XLSX.utils.book_append_sheet(wb, w1, 'Products');
    var sl = [['S.S name', 'Region', 'Code', 'Other code', 'In use']];
    DB.ss.forEach(function (x) { sl.push([x.name, x.region, x.code, x.code2 || null, x.active ? 'Yes' : 'No']); });
    var w2 = XLSX.utils.aoa_to_sheet(sl); w2['!cols'] = [30, 15, 12, 12, 8].map(function (x) { return { wch: x }; });
    XLSX.utils.book_append_sheet(wb, w2, 'SS_List');
    var vh = [['Vehicle no.']]; DB.vehicles.forEach(function (v) { vh.push([v]); });
    var w3 = XLSX.utils.aoa_to_sheet(vh); w3['!cols'] = [{ wch: 18 }];
    XLSX.utils.book_append_sheet(wb, w3, 'Vehicles');
    var note = [['How to use'], ['Edit rates, names, pcs per box or In use (Yes/No). Add a row for a new product, S.S. or vehicle.'],
      ['Keep "Product name" as it is for existing products: the app matches products on it.'], ['Then in the app: Masters > Data > Import masters, and choose this file.']];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(note), 'README');
    var name = 'Dispatch_Masters_' + todayISO() + '.xlsx';
    if (IS_PHONE) phoneShare(name, XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }), name).catch(function () {});
    else if (IS_APP) window.cutee.saveFile('Excel', name, new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })), false).then(function (p) { toast('Saved: ' + p); });
    else XLSX.writeFile(wb, name);
  }

  // ------------------------------------------------------------------ sample data
  function sampleLoads() {
    var ym = thisYM(), last = +todayISO().slice(8), seed = 7;
    function rnd(n) { seed = (seed * 9301 + 49297) % 233280; return Math.floor(seed / 233280 * n); }
    var ss = DB.ss.filter(function (s) { return s.region === 'Kerala' && s.active; });
    var ps = DB.products.filter(function (p) { return p.active && /CUTEE|INTERNATIONAL|COMBO/.test(p.group); });
    var p = ym.split('-'), cpn = new Date(+p[0], +p[1] - 3, 1), cym = cpn.getFullYear() + '-' + pad(cpn.getMonth() + 1);
    var made = 0;
    for (var day = 1; day <= last; day += 1 + rnd(3)) {
      var n = 1 + rnd(2);
      for (var j = 0; j < n; j++) {
        var s = ss[rnd(ss.length)], items = {}, rates = {}, k = 4 + rnd(6);
        for (var i = 0; i < k; i++) { var pp = ps[rnd(ps.length)]; items[pp.id] = (items[pp.id] || 0) + 10 + rnd(60); rates[pp.id] = pp.rate; }
        var free = [], keys = Object.keys(items);
        var fp = prod(keys[0]); free.push({ pid: fp.id, type: 'Primary scheme', ym: ym, box: Math.max(1, Math.round(items[fp.id] / 24)), loose: 0, pcsBox: fp.pcs, rate: fp.rate });
        if (rnd(3) === 0) { var cp = prod(keys[keys.length - 1]); free.push({ pid: cp.id, type: 'Coupon scheme', ym: cym, box: 1 + rnd(5), loose: rnd(40), pcsBox: cp.pcs, rate: cp.rate }); }
        DB.loads.push({ id: uid(), date: ym + '-' + pad(day), ssId: s.id, ssName: s.name, inv: 'T-' + (2300 + made), veh: DB.vehicles[0] || '', items: items, rates: rates, free: free, created: Date.now() + made, sample: true });
        made++;
      }
    }
    save();
    return made;
  }

  // ------------------------------------------------------------------ actions
  var A = {
    go: function (s) { ui.screen = s; ui.err = ''; render(); },
    newLoad: function () { ui.draft = newDraft(); ui.step = 'ss'; ui.err = ''; ui.screen = 'new'; render(); },
    editLoad: function (id) { var l = DB.loads.filter(function (x) { return x.id === id; })[0]; if (!l) return; ui.draft = newDraft(l); ui.step = 'ss'; ui.err = ''; ui.screen = 'new'; render(); },
    delLoad: function (id) {
      var l = DB.loads.filter(function (x) { return x.id === id; })[0]; if (!l) return;
      confirmBox('Delete this load?', esc(ssName(l)) + ', invoice ' + esc(l.inv) + ', ' + dLabel(l.date) + '. This cannot be undone.', 'Delete', function () {
        DB.loads = DB.loads.filter(function (x) { return x.id !== id; }); save(); render(); toast('Load deleted');
      }, true);
    },
    cancelLoad: function () {
      var d = ui.draft, dirty = d && (d.ssId || d.inv || Object.keys(d.items).length);
      var back = function () { ui.screen = 'dash'; ui.draft = null; render(); };
      if (dirty) confirmBox('Leave without saving?', 'What you typed for this load will be lost.', 'Leave', back, true); else back();
    },
    pickSS: function (id) { ui.draft.ssId = id; ui.err = ''; render(); },
    toSS: function () { ui.step = 'ss'; ui.err = ''; render(); },
    toBoxes: function () {
      var d = ui.draft;
      if (!d.ssId) { ui.err = 'Choose the S.S.'; render(); return; }
      if (!d.inv.trim()) { ui.err = 'Type the invoice no.'; render(); return; }
      if (!d.date) { ui.err = 'Choose the date.'; render(); return; }
      var dup = DB.loads.filter(function (l) { return l.inv.trim().toUpperCase() === d.inv.trim().toUpperCase() && l.id !== d.id; })[0];
      var go = function () { ui.step = 'boxes'; ui.err = ''; render(); app.querySelector('.body').scrollTop = 0; };
      if (dup && ui.step === 'ss') confirmBox('Invoice already used', 'Invoice ' + esc(d.inv) + ' is already saved for ' + esc(ssName(dup)) + ' on ' + dLabel(dup.date) + '. Continue anyway?', 'Continue', go);
      else go();
    },
    toFree: function () {
      if (!draftTotals().boxes) { confirmBox('No boxes entered', 'This load has 0 boxes. Go to free goods anyway?', 'Continue', function () { ui.step = 'free'; render(); }); return; }
      ui.step = 'free'; ui.err = ''; render();
    },
    fType: function (t) { ui.draft.fType = t; render(); },
    fGroup: function (g) { ui.draft.fGroup = g; render(); },
    fRemove: function (k) { if (k.indexOf('o|') === 0) ui.draft.other.splice(+k.slice(2), 1); else delete ui.draft.free[k]; render(); },
    addOther: function () {
      var d = ui.draft, n = (document.getElementById('oName').value || '').trim(), q = Math.floor(+document.getElementById('oQty').value || 0);
      if (!n || q < 1) { toast('Type the item and its quantity'); return; }
      d.other.push({ name: n.toUpperCase(), qty: q, ym: d.fYM }); render();
    },
    saveLoad: function () {
      var d = ui.draft, items = {}, rates = {};
      Object.keys(d.items).forEach(function (k) { var q = +d.items[k] || 0; if (q > 0) { items[k] = q; rates[k] = prod(k).rate; } });
      var old = d.id ? DB.loads.filter(function (x) { return x.id === d.id; })[0] : null;
      if (old) Object.keys(items).forEach(function (k) { if (old.rates && old.rates[k] != null) rates[k] = old.rates[k]; });
      var dfl = draftFreeList();
      if (dfl.some(function (f) { return f.type === 'Other' && !f.note; })) { ui.err = 'Type the reason for "Other" free goods (tap Other, then fill the reason box).'; render(); return; }
      ui.err = '';
      var free = dfl.map(function (f) { var o = { pid: f.pid, type: f.type, ym: f.ym, box: f.box, loose: f.loose, pcsBox: f.pcsBox, rate: f.rate }; if (f.note) o.note = f.note; if (f.item) o.item = f.item; return o; });
      var s = ssById(d.ssId);
      var l = { id: d.id || uid(), date: d.date, ssId: d.ssId, ssName: s.name, inv: d.inv.trim(), veh: d.veh, items: items, rates: rates, free: free, created: old ? old.created : Date.now(), updated: Date.now() };
      if (old) DB.loads = DB.loads.map(function (x) { return x.id === l.id ? l : x; }); else DB.loads.push(l);
      save();
      ui.savedId = l.id; ui.step = 'saved'; render();
    },
    pdfLoad: function (id) { var l = DB.loads.filter(function (x) { return x.id === id; })[0]; if (l) savePdf(loadReportHTML(l), 'Load_' + ssName(l) + '_Inv' + l.inv + '_' + l.date); },
    pdfDay: function () { savePdf(dayReportHTML(ui.rDate), 'Day_report_' + ui.rDate); },
    pdfMonth: function () { savePdf(monthReportHTML(ui.rYM), 'Month_report_' + ui.rYM); },
    xlsMonth: function () { saveExcel(ui.rYM); },
    rTab: function (t) { ui.rTab = t; render(); },
    rBy: function (b) { ui.rBy = b; render(); },
    dayStep: function (n) { ui.rDate = addDays(ui.rDate, +n); render(); },
    mTab: function (t) { ui.mTab = t; render(); },
    addSS: function () { var n = DB.ss.length + 1; while (ssById('S' + n)) n++; DB.ss.push({ id: 'S' + n, name: 'NEW S.S.', region: 'Kerala', code: '', code2: '', active: true }); save(); render(); },
    addVeh: function () {
      var el = document.getElementById('newVeh'), v = el.value.trim().toUpperCase().replace(/\s+/g, ' ');
      if (!v) return; if (DB.vehicles.indexOf(v) >= 0) { toast('Already in the list'); return; }
      DB.vehicles.push(v); save(); render(); toast('Vehicle added');
    },
    delVeh: function (i) { var v = DB.vehicles[+i]; confirmBox('Remove vehicle?', esc(v) + ' will no longer show in the dropdown. Saved loads keep it.', 'Remove', function () { DB.vehicles.splice(+i, 1); save(); render(); }, true); },
    addProd: function () {
      var g = document.getElementById('npGroup').value, ng = document.getElementById('npNewGroup').value.trim().toUpperCase();
      var name = document.getElementById('npName').value.trim().toUpperCase(), ex = document.getElementById('npExcel').value.trim().toUpperCase();
      var pcs = +document.getElementById('npPcs').value, rate = +document.getElementById('npRate').value;
      if (g === '__new') g = ng;
      if (!g || !name || !pcs || !rate) { toast('Fill group, variant name, pcs per box and rate'); return; }
      var id = (g + ' ' + name).replace(/[^A-Z0-9]/g, '');
      if (prod(id)) { toast('This product already exists'); return; }
      var last = -1; DB.products.forEach(function (p, i) { if (p.group === g) last = i; });
      var np = { id: id, group: g, name: name, excel: ex || name, code: (g + ' ' + name).slice(0, 12), code2: '', pcs: pcs, rate: rate, active: true };
      if (last >= 0) DB.products.splice(last + 1, 0, np); else DB.products.push(np);
      save(); render(); toast('Product added');
    },
    exportMasters: function () { exportMasters(); },
    backup: function () { downloadText('cutee-dispatch-backup-' + todayISO() + '.json', JSON.stringify(DB, null, 1), 'Backup'); },
    sample: function () { var n = sampleLoads(); render(); toast(n + ' sample loads added for ' + ymLong(thisYM())); },
    wipe: function () { confirmBox('Delete all loads?', 'All ' + DB.loads.length + ' loads will be deleted from this PC. Save a backup first if you need them.', 'Delete all', function () { DB.loads = []; save(); render(); toast('All loads deleted'); }, true); },
    resetMasters: function () { confirmBox('Reset masters?', 'S.S., vehicles and products go back to the starting list. Loads stay.', 'Reset', function () { var f = fresh(); DB.ss = f.ss; DB.vehicles = f.vehicles; DB.products = f.products; save(); render(); toast('Masters reset'); }, true); },
    modalOk: function () { var m = ui.modal; ui.modal = null; renderLayer(); if (m && m.onOk) m.onOk(); },
    modalCancel: function () { ui.modal = null; renderLayer(); }
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var f = A[el.getAttribute('data-act')];
    if (f) { e.preventDefault(); f(el.getAttribute('data-arg'), el); }
  });

  // live inputs (no full re-render while typing)
  document.addEventListener('input', function (e) {
    var el = e.target, k = el.getAttribute('data-in'); if (!k) return;
    var d = ui.draft, arg = el.getAttribute('data-arg');
    if (k === 'd.inv') { d.inv = el.value; return; }
    if (k === 'd.fNote') { d.fNote = el.value; var fl0 = document.getElementById('freeList'); if (fl0) fl0.innerHTML = freeListHTML(); return; }
    if (k === 'item') {
      var q = Math.max(0, Math.floor(+el.value || 0)); if (q) d.items[arg] = q; else delete d.items[arg];
      el.classList.toggle('has', !!q);
      var t = draftTotals(), bt = document.getElementById('boxTot'); if (bt) bt.innerHTML = totHTML(t);
      return;
    }
    if (k === 'fbox' || k === 'floose') {
      var key = arg + '|' + d.fType + '|' + d.fYM, cur = d.free[key] || { box: 0, loose: 0 };
      cur[k === 'fbox' ? 'box' : 'loose'] = Math.max(0, Math.floor(+el.value || 0));
      d.free[key] = cur; el.classList.toggle('has', !!(+el.value));
      document.getElementById('freeList').innerHTML = freeListHTML();
      document.getElementById('fGroups').innerHTML = fGroupsHTML();
    }
  });
  document.addEventListener('change', function (e) {
    var el = e.target, k = el.getAttribute('data-in'), arg = el.getAttribute('data-arg');
    if (k) {
      var d = ui.draft;
      if (k === 'd.date') { if (el.value) { d.date = el.value; d.fYM = ymOf(el.value); } return; }
      if (k === 'd.veh') { d.veh = el.value; return; }
      if (k === 'fM' || k === 'fY') { var p = d.fYM.split('-'); if (k === 'fM') p[1] = pad(+el.value); else p[0] = el.value; d.fYM = p[0] + '-' + p[1]; render(); return; }
      if (k === 'rM' || k === 'rY') { var q = ui.rYM.split('-'); if (k === 'rM') q[1] = pad(+el.value); else q[0] = el.value; ui.rYM = q[0] + '-' + q[1]; render(); return; }
      if (k === 'rDate') { if (el.value) { ui.rDate = el.value; render(); } return; }
    }
    var c = el.getAttribute('data-ch');
    if (c) {
      var s = ssById(arg), p2 = prod(arg);
      if (c === 'ssName') { var v = el.value.trim().toUpperCase(); if (v) s.name = v; }
      if (c === 'ssRegion') { s.region = el.value; save(); render(); return; }
      if (c === 'ssState') { var st = el.value.trim(); s.region = st ? st.replace(/\b\w/g, function (x) { return x.toUpperCase(); }) : 'Other state'; }
      if (c === 'ssCode') s.code = el.value.trim().toUpperCase();
      if (c === 'ssActive') s.active = el.checked;
      if (c === 'pName') { var n = el.value.trim().toUpperCase(); if (n) p2.name = n; }
      if (c === 'pPcs') { if (+el.value > 0) p2.pcs = +el.value; }
      if (c === 'pRate') { if (+el.value >= 0) p2.rate = +el.value; }
      if (c === 'pActive') p2.active = el.checked;
      save(); toast('Saved');
      return;
    }
    if (el.id === 'importFile' && el.files[0]) {
      var fr = new FileReader(), fname = el.files[0].name;
      fr.onload = function () {
        try {
          var res = importMasters(XLSX.read(new Uint8Array(fr.result), { type: 'array' }));
          confirmBox('Import masters?', 'From ' + esc(fname) + ': ' + res.prod.length + ' products (' + res.newCount + ' new) and ' + res.ss.length + ' S.S.' + (res.veh ? ' and ' + res.veh.length + ' vehicles' : '') + '. The lists in the app will be replaced. Saved loads keep their own rates.', 'Import', function () {
            DB.products = res.prod; DB.ss = res.ss; if (res.veh) DB.vehicles = res.veh; DB.mastersFrom = fname + ' (' + dLabel(todayISO()) + ')'; save(); render(); toast('Masters imported');
          });
        } catch (err) { toast('Could not read that file: ' + err.message); }
      };
      fr.readAsArrayBuffer(el.files[0]);
      el.value = '';
      return;
    }
    if (el.id === 'restoreFile' && el.files[0]) {
      var r = new FileReader();
      r.onload = function () {
        try {
          var d2 = JSON.parse(r.result);
          if (!d2 || d2.v !== 1 || !d2.loads) throw new Error('not a backup file');
          confirmBox('Restore this backup?', 'It has ' + d2.loads.length + ' loads. Everything on this PC now will be replaced by it.', 'Restore', function () { DB = d2; save(); render(); toast('Backup restored'); }, true);
        } catch (err) { toast('Could not read that file: ' + err.message); }
      };
      r.readAsText(el.files[0]);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('input[type=number]')) {
      // Enter moves to the next box input, like Excel
      var all = Array.prototype.slice.call(document.querySelectorAll('input.num'));
      var i = all.indexOf(e.target); if (i >= 0 && all[i + 1]) { e.preventDefault(); all[i + 1].focus(); all[i + 1].select(); }
    }
    if (e.key === 'Escape' && ui.modal) A.modalCancel();
  });
  // mouse wheel must not change a focused number
  document.addEventListener('wheel', function (e) { if (document.activeElement && document.activeElement.type === 'number' && e.target === document.activeElement) document.activeElement.blur(); }, { passive: true });

  // ------------------------------------------------------------------ modal / toast layer
  var layer = document.getElementById('layer');
  function renderLayer() {
    var h = '';
    if (ui.modal) h += '<div class="ov"><div class="modal"><h3>' + esc(ui.modal.title) + '</h3><p>' + ui.modal.text + '</p><div class="mb"><button class="btn" data-act="modalCancel">' + esc(ui.modal.cancel || 'Cancel') + '</button><button class="btn p" data-act="modalOk">' + esc(ui.modal.ok) + '</button></div></div></div>';
    if (ui.toast) h += '<div class="toast">' + esc(ui.toast) + '</div>';
    layer.innerHTML = h;
  }

  // Android back button: one step back; on the Dashboard ask before closing
  if (IS_PHONE && CAP.Plugins.App) {
    CAP.Plugins.App.addListener('backButton', function () {
      if (ui.modal) { A.modalCancel(); return; }
      if (ui.screen === 'new') {
        if (ui.step === 'free') { A.toBoxes(); return; }
        if (ui.step === 'boxes') { A.toSS(); return; }
        if (ui.step === 'saved') { A.go('dash'); return; }
        A.cancelLoad(); return;
      }
      if (ui.screen !== 'dash') { A.go('dash'); return; }
      confirmBox('Close the app?', 'Your saved loads stay on this phone.', 'Close', function () { CAP.Plugins.App.exitApp(); });
    });
  }

  // for tests
  window.__dispatch = { DB: function () { return DB; }, buildExcel: buildExcel, loadReportHTML: loadReportHTML, dayReportHTML: dayReportHTML, monthReportHTML: monthReportHTML, sampleLoads: sampleLoads, ui: ui };

  render();
})();
