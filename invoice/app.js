/* Cutee Invoice (P2: S.S. -> distributor bills) - test version.
   Data is kept on this device (browser storage). Masters > Data has Backup / Restore.
   Two kinds of user on one device until a shared backend is chosen:
   - Company: enters every bill (cases, free goods, bill amount), sees all reports and Company vs ASM.
   - ASM: enters only invoice no., date, S.S., distributor and value; sees only his own bills. */
(function () {
  'use strict';

  var KEY = 'cuteeInvoice.v1';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var ADJ = 'Adjustment', ADD = 'Additional supply';
  var MATCH_RS = 100;            // Company vs ASM: a gap up to this many rupees still counts as "Matches"
  var MAX_PACK_COLS = 18;        // Invoice Entry has 18 pack columns (E:V)
  var IS_APP = !!window.cutee;                                   // Windows .exe
  var CAP = window.Capacitor;
  var IS_PHONE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());   // Android app

  // ------------------------------------------------------------------ storage
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function fresh() {
    return { v: 1, products: clone(window.START_PRODUCTS), ss: clone(window.START_SS), dists: clone(window.START_DISTS), asms: window.START_ASMS.slice(),
      bills: [], abills: [], role: 'company', mastersFrom: '', team: clone(window.START_TEAM), sch: {}, teamV: 1, varV: 1 };
  }
  function loadDB() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && d.v === 1 && d.products && d.dists) {
        // 0.1.7: sales team for Scheme and coupon; demo distributors move to the demo team (3 ASM > 2 TSM > 2 TSE)
        if (!d.teamV) {
          d.team = d.team || clone(window.START_TEAM); d.sch = d.sch || {};
          if (!d.mastersFrom) window.START_DISTS.forEach(function (s) { d.dists.forEach(function (x) { if (x.id === s.id && x.name === s.name) { x.tse = s.tse; x.asm = s.asm; } }); });
          d.teamV = 1;
        }
        // 0.1.10: variants per pack (optional entry on bills)
        if (!d.varV) { d.products.forEach(function (p) { if (!p.variants) p.variants = (window.START_VARIANTS[p.id] || []).slice(); }); d.varV = 1; }
        return d;
      }
    } catch (e) { /* ignore */ }
    return fresh();
  }
  var DB = loadDB();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast('Could not save: storage is full. Save a backup and tell Shefin.'); }
    autoBackup();
  }
  // Automatic backup after every save: one file per day (today's file is overwritten, older days stay).
  function autoBackup() {
    var name = 'auto-backup-' + todayISO() + '.json', txt = JSON.stringify(DB);
    try {
      if (IS_PHONE) CAP.Plugins.Filesystem.writeFile({ path: 'Cutee Invoice/Backup/' + name, data: txt, encoding: 'utf8', directory: 'DOCUMENTS', recursive: true }).catch(function () {});
      else if (IS_APP) window.cutee.saveFile('Backup', name, new TextEncoder().encode(txt), true);
    } catch (e) {}
  }

  // bill photos are kept apart (IndexedDB) so the main data stays small
  var IMG = (function () {
    var dbp = null;
    function open() {
      if (!dbp) dbp = new Promise(function (res, rej) {
        if (!window.indexedDB) { rej(new Error('no storage')); return; }
        var r = indexedDB.open('cuteeInvoiceImages', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('img'); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
      return dbp;
    }
    function tx(mode, fn) { return open().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction('img', mode), s = t.objectStore('img'), q = fn(s); t.oncomplete = function () { res(q && q.result); }; t.onerror = function () { rej(t.error); }; }); }); }
    return {
      put: function (id, data) { return tx('readwrite', function (s) { return s.put(data, id); }); },
      get: function (id) { return tx('readonly', function (s) { return s.get(id); }); },
      del: function (id) { return tx('readwrite', function (s) { return s.delete(id); }); }
    };
  })();

  // ------------------------------------------------------------------ helpers
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, dec) {
    n = Number(n) || 0;
    return n.toLocaleString('en-IN', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }
  function fmtQ(n) { n = Number(n) || 0; return n === Math.round(n) ? fmt(n) : fmt(n, 2); }      // cases can have decimals
  function rs(n) { return 'Rs ' + fmt(Math.round(n)); }
  function sgn(n) { n = Math.round(n); return (n > 0 ? '+' : n < 0 ? '-' : '') + fmt(Math.abs(n)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ymOf(iso) { return iso.slice(0, 7); }
  function thisYM() { return ymOf(todayISO()); }
  function dLabel(iso) { var p = iso.split('-'); return +p[2] + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function dShort(iso) { var p = iso.split('-'); return pad(+p[2]) + ' ' + MONTHS[+p[1] - 1]; }
  function ymShort(ym) { var p = String(ym || '').split('-'); return p.length < 2 ? '' : MONTHS[+p[1] - 1] + '-' + p[0].slice(2); }      // Dec-26
  function ymLong(ym) { var p = ym.split('-'); return MONTHS_FULL[+p[1] - 1] + ' ' + p[0]; }
  function addDays(iso, n) { var d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayDiff(a, b) { return Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 86400000); }
  function uid(p) { return (p || 'B') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function sum(arr, f) { return arr.reduce(function (s, x) { return s + f(x); }, 0); }
  function nrm(x) { return String(x == null ? '' : x).replace(/[^A-Za-z0-9]/g, '').toUpperCase(); }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function prod(id) { return byId(DB.products, id); }
  function ssById(id) { return byId(DB.ss, id); }
  function distById(id) { return byId(DB.dists, id); }
  function ssName(b) { var s = ssById(b.ssId); return s ? s.name : (b.ssName || '-'); }
  function distName(b) { var d = distById(b.distId); return d ? d.name : (b.distName || '-'); }
  // typed bill amount: a number, or taxable + CGST + SGST (the way it is printed on some bills)
  function parseAmt(s) {
    s = String(s == null ? '' : s).replace(/[,\s]/g, '').replace(/^=/, '').replace(/^rs\.?/i, '');
    if (!s) return NaN;
    var parts = s.split('+'), t = 0;
    for (var i = 0; i < parts.length; i++) { if (!/^\d*\.?\d+$/.test(parts[i])) return NaN; t += +parts[i]; }
    return Math.round(t * 100) / 100;
  }
  // invoice number hint for matching: the longest run of digits, without leading zeros (BB/1052/26-27 -> 1052)
  function invKey(s) { var m = String(s || '').match(/\d+/g); if (!m) return ''; m.sort(function (a, b) { return b.length - a.length; }); return m[0].replace(/^0+/, ''); }

  // a company bill: { id, date, inv, ssId, distId, cases: {pid: cases}, rates: {pid: price}, amount, diffType, free: [{pid, type, box, pcs, note}], rem, img, created }
  function billCases(b) { var s = 0; for (var k in b.cases) s += +b.cases[k] || 0; return s; }
  function billCalc(b) { var s = 0; for (var k in b.cases) { var r = b.rates && b.rates[k] != null ? b.rates[k] : (prod(k) || {}).rate || 0; s += (+b.cases[k] || 0) * r; } return Math.round(s * 100) / 100; }
  function billGap(b) { return Math.round((b.amount - billCalc(b)) * 100) / 100; }
  function hasGap(b) { return Math.abs(billGap(b)) >= 1; }
  function gapLabel(b) { return !hasGap(b) ? 'Same' : (b.diffType || 'Not labelled'); }
  function addSupply(b) { return b.diffType === ADD && billGap(b) < 0 ? -billGap(b) : 0; }   // goods sent beyond the bill
  function fullValue(b) { return b.amount + addSupply(b); }                                  // bill + additional supply (compare with ASM)
  function freePcs(f) { var p = prod(f.pid); return (+f.box || 0) * (p ? p.pcs : 0) + (+f.pcs || 0); }
  function billFreePcs(b) { return sum(b.free || [], freePcs); }
  function freeQty(f) { var t = []; if (+f.box) t.push(fmt(f.box) + ' box'); if (+f.pcs) t.push(fmt(f.pcs) + ' pcs'); return t.join(' + ') || '0'; }
  function sortBills(a) { return a.slice().sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.created || 0) - (y.created || 0); }); }
  function billsIn(ym) { return sortBills(DB.bills.filter(function (b) { return ymOf(b.date) === ym; })); }
  function abillsIn(ym, asm) { return sortBills(DB.abills.filter(function (b) { return ymOf(b.date) === ym && (!asm || b.asm === asm); })); }
  function isASM() { return DB.role && DB.role !== 'company'; }
  function packCols() { return DB.products.slice(0, MAX_PACK_COLS); }

  // ------------------------------------------------------------------ UI state
  var ui = {
    screen: isASM() ? 'adash' : 'dash', step: 'head', draft: null, adraft: null, err: '', savedId: null,
    ym: thisYM(), rBy: 'ss', cTab: 'bill', cFilter: 'all', bq: '', bss: '', mTab: 'dist', mq: '', dq: '', dAll: false,
    modal: null, toast: ''
  };
  var toastTimer = null;
  function toast(t) { ui.toast = t; renderLayer(); clearTimeout(toastTimer); toastTimer = setTimeout(function () { ui.toast = ''; renderLayer(); }, 3500); }
  function confirmBox(title, text, okLabel, onOk, danger) { ui.modal = { title: title, text: text, ok: okLabel, onOk: onOk, danger: danger }; renderLayer(); }

  // ------------------------------------------------------------------ icons
  var IC = {
    dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    bills: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
    cmp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 4v16M17 4v16M3 8h8M13 16h8"/></svg>',
    rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
    sch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M10 9v6"/></svg>',
    mas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
  };

  // ------------------------------------------------------------------ render shell
  var app = document.getElementById('app');
  function render() {
    var asm = isASM();
    var nav = asm ? [['adash', 'bills', 'My bills', 'My bills'], ['sch', 'sch', 'Scheme and coupon', 'Scheme']] :
      [['dash', 'dash', 'Dashboard', 'Home'], ['bills', 'bills', 'Bills', 'Bills'], ['cmp', 'cmp', 'Company vs ASM', 'vs ASM'], ['sch', 'sch', 'Scheme and coupon', 'Scheme'], ['rep', 'rep', 'Reports', 'Reports'], ['mas', 'mas', 'Masters', 'Masters']];
    var wiz = ui.screen === 'new' || ui.screen === 'anew';
    var h = '<aside class="side">' +
      '<div class="brand"><img src="img/cutee.png" alt=""><div><div class="bt">Invoice entry</div><div class="bs">' + (asm ? esc(DB.role) : 'Company · S.S. bills') + '</div></div></div>' +
      '<button class="newbtn" data-act="' + (asm ? 'newA' : 'newBill') + '" aria-label="New bill" title="New bill">+ New bill</button>' +
      nav.map(function (n) { return '<button class="nav' + (ui.screen === n[0] ? ' on' : '') + '" data-act="go" data-arg="' + n[0] + '">' + IC[n[1]] + '<span class="ln">' + n[2] + '</span><span class="sn">' + n[3] + '</span></button>'; }).join('') +
      '<div class="grow"></div><div class="ver">Test version ' + esc(window.APP_VERSION || '') + '<br>' + (IS_APP ? 'Windows app' : IS_PHONE ? 'Android app' : 'Browser') + '<br>Signed in as: ' + (asm ? esc(DB.role) : 'Company') + '</div></aside>' +
      '<section class="main">' + screenHTML() + '</section>';
    app.innerHTML = h;
    app.className = wiz ? 'wiz' : '';
    afterRender();
  }
  function screenHTML() {
    switch (ui.screen) {
      case 'dash': return dashHTML();
      case 'new': return newHTML();
      case 'bills': return billsHTML();
      case 'cmp': return cmpHTML();
      case 'rep': return repHTML();
      case 'mas': return masHTML();
      case 'adash': return aDashHTML();
      case 'anew': return aNewHTML();
      case 'sch': return SCH.html();
    }
    return '';
  }
  function afterRender() {
    var f = app.querySelector('[data-focus]');
    if (f) f.focus();
  }
  function monthYearSelect(ym) {
    var p = ym.split('-'), y = +p[0], m = +p[1], yrs = [y - 1, y, y + 1];
    var cy = +todayISO().slice(0, 4); if (yrs.indexOf(cy) < 0) yrs.push(cy);
    return '<span class="my"><select data-in="uM">' + MONTHS_FULL.map(function (n, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === m ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select> ' +
      '<select data-in="uY">' + yrs.sort().map(function (v) { return '<option' + (v === y ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></span>';
  }
  function kpis(list) { return '<div class="kpis">' + list.map(function (k) { return '<div class="kpi"><div class="k1">' + k[0] + '</div><div class="k2">' + k[1] + '</div><div class="k3">' + (k[2] || '') + '</div></div>'; }).join('') + '</div>'; }
  function bars(rows) {
    if (!rows.length) return '<div class="empty">No bills yet.</div>';
    var mx = rows[0][1] || 1;
    return '<div class="bars">' + rows.map(function (r) { return '<div class="bar"><span class="bn" title="' + esc(r[0]) + '">' + esc(r[0]) + '</span><span class="bt"><span class="bf" style="width:' + Math.max(2, r[1] / mx * 100) + '%"></span></span><span class="bv">' + rs(r[1]) + '</span></div>'; }).join('') + '</div>';
  }
  function chip(act, arg, label, on) { return '<button class="chip' + (on ? ' on' : '') + '" data-act="' + act + '" data-arg="' + esc(arg) + '">' + label + '</button>'; }
  function gapTag(b) {
    var l = gapLabel(b);
    var cls = l === 'Same' ? 'tg ok' : l === ADD ? 'tg add' : l === ADJ ? 'tg adj' : 'tg warn';
    return '<span class="' + cls + '">' + esc(l === 'Same' ? 'Same' : l + ' ' + sgn(billGap(b))) + '</span>';
  }

  // ------------------------------------------------------------------ company dashboard
  function dashHTML() {
    var ym = thisYM(), list = billsIn(ym), last = sortBills(DB.bills).slice(-1)[0];
    var amt = sum(list, function (b) { return b.amount; }), add = sum(list, addSupply);
    var unl = list.filter(function (b) { return hasGap(b) && !b.diffType; }).length;
    var asmList = abillsIn(ym);
    var bySS = {};
    list.forEach(function (b) { var n = ssName(b); bySS[n] = (bySS[n] || 0) + b.amount; });
    var ssRows = Object.keys(bySS).map(function (k) { return [k, bySS[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    // S.S. with no bill for a while
    var lastBy = {};
    DB.bills.forEach(function (b) { if (!lastBy[b.ssId] || lastBy[b.ssId] < b.date) lastBy[b.ssId] = b.date; });
    var quiet = DB.ss.filter(function (s) { return s.active; }).map(function (s) { return { s: s, last: lastBy[s.id] || '', days: lastBy[s.id] ? dayDiff(todayISO(), lastBy[s.id]) : null }; })
      .filter(function (x) { return x.days == null || x.days >= 7; }).sort(function (a, b) { return (b.days == null ? 9999 : b.days) - (a.days == null ? 9999 : a.days); });
    var m = match(ym), mb = missing(ym, 'C');
    var cnt = function (st) { return m.rows.filter(function (r) { return r.status === st; }).length; };
    return '<div class="top"><h1>Dashboard<span class="sub">' + ymLong(ym) + '</span></h1>' +
      '<button class="btn" data-act="go" data-arg="rep">Reports</button><button class="btn p" data-act="newBill">+ New bill</button></div>' +
      '<div class="body">' +
      kpis([['Bills this month', fmt(list.length), last ? 'Entered up to ' + dLabel(last.date) : 'No bills yet'],
        ['Bill value', rs(amt), 'with GST, as on the bills'],
        ['Cases', fmtQ(sum(list, billCases)), fmt(new Set(list.map(function (b) { return b.distId; })).size) + ' distributors'],
        ['Additional supply', rs(add), unl ? unl + ' difference(s) not labelled' : 'beyond the bill value'],
        ['Free goods', fmt(sum(list, billFreePcs)) + ' pcs', 'price Rs 0 on the bill']]) +
      '<div class="row"><div class="card col"><h2>Bill value by S.S.<span class="r">' + ymLong(ym) + '</span></h2>' + bars(ssRows) + '</div>' +
      '<div class="card col"><h2>Company vs ASM<span class="r">' + ymLong(ym) + '</span></h2>' +
      '<table class="t"><tr><td>ASM bills entered</td><td class="n"><b>' + asmList.length + '</b></td></tr>' +
      '<tr><td>Matches</td><td class="n">' + cnt('Matches') + '</td></tr><tr><td>Value differs</td><td class="n">' + cnt('Value differs') + '</td></tr>' +
      '<tr><td>Missing in ASM (Company has it)</td><td class="n">' + cnt('Missing in ASM') + '</td></tr><tr><td>Missing in Company (ASM has it)</td><td class="n">' + cnt('Missing in Company') + '</td></tr></table>' +
      '<div style="margin-top:10px"><button class="btn s" data-act="go" data-arg="cmp">Open Company vs ASM</button></div></div></div>' +
      '<div class="card"><h2>No bill yet this month<span class="r">' + ymLong(ym) + '</span></h2><div class="row" style="align-items:center"><div class="col"><b style="font-size:20px">' + mb.open.length + '</b> distributors to check<div class="small muted">' + mb.done.length + ' marked not needed · bills for ' + mb.given + ' of ' + mb.total + ' distributors</div></div>' +
      '<div><button class="btn s" data-act="openMiss">Open the list</button></div></div></div>' +
      '<div class="row"><div class="card col"><h2>Last bills entered</h2>' + billsTable(DB.bills.slice().sort(function (a, b) { return (b.updated || b.created || 0) - (a.updated || a.created || 0); }).slice(0, 8), true, true) + '</div>' +
      '<div class="card col"><h2>S.S. with no bill for 7+ days</h2>' +
      (quiet.length ? '<table class="t"><tr><th>S.S.</th><th>Last bill</th><th class="n">Days</th></tr>' + quiet.map(function (x) { return '<tr><td>' + esc(x.s.name) + '</td><td>' + (x.last ? dLabel(x.last) : 'None yet') + '</td><td class="n">' + (x.days == null ? '-' : x.days) + '</td></tr>'; }).join('') + '</table>'
        : '<div class="empty">Every S.S. has a bill in the last 7 days.</div>') + '</div></div>' +
      '</div>';
  }

  function billsTable(list, showDate, compact) {
    if (!list.length) return '<div class="empty">No bills.</div>';
    return '<div class="tw"><table class="t"><tr>' + (showDate ? '<th>Date</th>' : '') + '<th>Invoice</th><th>Distributor</th>' + (compact ? '' : '<th>S.S.</th>') + '<th class="n">Cases</th><th class="n">Bill amount</th>' + (compact ? '' : '<th class="n">Cases x price</th><th>Difference</th><th class="n">Free pcs</th>') + '<th></th></tr>' +
      list.map(function (b) {
        return '<tr>' + (showDate ? '<td class="nw">' + dShort(b.date) + '</td>' : '') + '<td class="nw">' + esc(b.inv) + (b.img ? ' <span title="Bill photo attached">📎</span>' : '') + '</td><td><b>' + esc(distName(b)) + '</b></td>' + (compact ? '' : '<td>' + esc(ssName(b)) + '</td>') +
          '<td class="n">' + fmtQ(billCases(b)) + '</td><td class="n">' + fmt(b.amount, 2) + '</td>' +
          (compact ? '' : '<td class="n">' + fmt(billCalc(b), 2) + '</td><td>' + gapTag(b) + '</td><td class="n">' + (billFreePcs(b) ? fmt(billFreePcs(b)) : '') + '</td>') +
          '<td class="act"><button class="btn s" data-act="editBill" data-arg="' + b.id + '">Open / correct</button>' + (compact ? '' : (b.img ? ' <button class="btn s" data-act="viewImg" data-arg="' + b.id + '">Photo</button>' : '') + ' <button class="btn s danger" data-act="delBill" data-arg="' + b.id + '">Delete</button>') + '</td></tr>';
      }).join('') +
      (compact ? '' : '<tr class="tot">' + (showDate ? '<td></td>' : '') + '<td>Total</td><td>' + list.length + ' bills</td><td></td><td class="n">' + fmtQ(sum(list, billCases)) + '</td><td class="n">' + fmt(sum(list, function (b) { return b.amount; }), 2) + '</td><td class="n">' + fmt(sum(list, billCalc), 2) + '</td><td></td><td class="n">' + fmt(sum(list, billFreePcs)) + '</td><td></td></tr>') +
      '</table></div>';
  }

  // ------------------------------------------------------------------ new / edit company bill
  function newDraft(b) {
    var last = sortBills(DB.bills).slice(-1)[0];
    var d = { id: null, date: last ? last.date : todayISO(), inv: '', ssId: last ? last.ssId : null, distId: null, cases: {}, loose: {}, free: {}, fType: window.FREE_TYPES[0], fYM: ymOf(last ? last.date : todayISO()), fNote: '',
      amount: '', diffType: '', rem: '', img: null, imgChanged: false };
    if (b) {
      d.id = b.id; d.date = b.date; d.inv = b.inv; d.ssId = b.ssId; d.distId = b.distId; d.cases = clone(b.box || b.cases); d.loose = clone(b.loose || {}); d.amount = String(b.amount); d.diffType = b.diffType || ''; d.rem = b.rem || '';
      (b.free || []).forEach(function (f) {
        var fk = f.pid + '|' + f.type + '|' + (f.ym || ymOf(b.date)); d.free[fk] = { box: f.box || 0, pcs: f.pcs || 0 }; if (f.note) d.fNote = f.note;
        if (f.vars) { d.V = d.V || {}; var fv = {}; Object.keys(f.vars).forEach(function (v) { fv[v] = { a: +f.vars[v].box || 0, b: +f.vars[v].pcs || 0 }; }); d.V['F:' + fk] = { open: true, mode: 'var', vals: fv, pk: { a: 0, b: 0 } }; }
      });
      if (b.vc) { d.V = d.V || {}; Object.keys(b.vc).forEach(function (pid) { var cv = {}; Object.keys(b.vc[pid]).forEach(function (v) { cv[v] = { a: +b.vc[pid][v].c || 0, b: +b.vc[pid][v].l || 0 }; }); d.V['C:' + pid] = { open: true, mode: 'var', vals: cv, pk: { a: 0, b: 0 } }; }); }
      d._vrem = true;
      if (b.img) IMG.get(b.id).then(function (x) { if (ui.draft && ui.draft.id === b.id && !ui.draft.imgChanged) { ui.draft.img = x || null; if (ui.step === 'amount') render(); } }).catch(function () {});
    }
    return d;
  }
  var STEPS = [['head', 'Bill details'], ['cases', 'Cases'], ['free', 'Free goods'], ['amount', 'Bill amount']];
  function stepsHTML() {
    var cur = STEPS.map(function (s) { return s[0]; }).indexOf(ui.step);
    return '<div class="steps">' + STEPS.map(function (s, i) {
      return (i ? '<span class="sep"></span>' : '') + '<span class="step' + (i === cur ? ' on' : i < cur ? ' done' : '') + '"><b>' + (i < cur ? '✓' : i + 1) + '</b>' + s[1] + '</span>';
    }).join('') + '</div>';
  }
  // cases as typed + loose pieces turned into part of a case (18 cases + 40 pcs of 120 = 18.333), the way the Excel file has it
  function effCases(k) { var d = ui.draft, p = prod(k); if (!p) return 0; return Math.round(((+d.cases[k] || 0) + (+d.loose[k] || 0) / (p.pcs || 1)) * 1e6) / 1e6; }
  function draftLoose() { var d = ui.draft; return sum(Object.keys(d.loose), function (k) { return +d.loose[k] || 0; }); }
  function draftBoxes() { var d = ui.draft; return sum(Object.keys(d.cases), function (k) { return +d.cases[k] || 0; }); }
  function draftCalc() {
    var d = ui.draft, c = 0, v = 0;
    var keys = {}; Object.keys(d.cases).concat(Object.keys(d.loose)).forEach(function (k) { keys[k] = 1; });
    for (var k in keys) {
      var q = effCases(k), p = prod(k); if (!q || !p) continue;
      var old = d.id ? byId(DB.bills, d.id) : null, r = old && old.rates && old.rates[k] != null ? old.rates[k] : p.rate;
      c += q; v += q * r;
    }
    return { cases: c, value: Math.round(v * 100) / 100 };
  }
  function draftFree() {
    var d = ui.draft, out = [];
    Object.keys(d.free).forEach(function (k) {
      var q = d.free[k]; if (!(+q.box) && !(+q.pcs)) return;
      var parts = k.split('|'); if (!prod(parts[0])) return;
      var o = { key: k, pid: parts[0], type: parts[1], ym: parts[2] || ymOf(d.date), box: +q.box || 0, pcs: +q.pcs || 0, note: parts[1] === 'Other' ? (d.fNote || '').trim() : '' };
      var e = d.V && d.V['F:' + k];
      if (e && e.mode === 'var' && vHas(e)) { o.vars = {}; Object.keys(e.vals).forEach(function (v) { var x = e.vals[v]; if (+x.a || +x.b) o.vars[v] = { box: +x.a || 0, pcs: +x.b || 0 }; }); }
      out.push(o);
    });
    return out;
  }

  // ------------------------------------------------------------------ variants (optional, Shefin 24 Dec)
  // Key 'C:<pack id>' = billed cases, 'F:<pack id>|<type>|<month>' = free goods. a = cases (or box), b = loose pcs.
  // Whatever she typed LAST wins: typing a variant makes the pack total = sum of variants;
  // typing the pack box keeps her pack total and freezes the variants (kept, not counted). One tap switches back.
  function vNames(pid) { var p = prod(pid); return p && p.variants ? p.variants : []; }
  function vEnt(k) { var d = ui.draft; d.V = d.V || {}; return d.V[k] || (d.V[k] = { open: false, mode: 'pack', vals: {}, pk: { a: 0, b: 0 } }); }
  function vHas(e) { return !!e && Object.keys(e.vals).some(function (v) { return +e.vals[v].a || +e.vals[v].b; }); }
  function vSum(e) { var a = 0, b = 0; Object.keys(e.vals).forEach(function (v) { a += +e.vals[v].a || 0; b += +e.vals[v].b || 0; }); return { a: Math.round(a * 1e6) / 1e6, b: b }; }
  function vPid(k) { return k.slice(2).split('|')[0]; }
  function effGet(k) { var d = ui.draft; if (k[0] === 'C') { var pid = k.slice(2); return { a: +d.cases[pid] || 0, b: +d.loose[pid] || 0 }; } var f = d.free[k.slice(2)] || {}; return { a: +f.box || 0, b: +f.pcs || 0 }; }
  function effSet(k, a, b) {
    var d = ui.draft;
    if (k[0] === 'C') { var pid = k.slice(2); if (a) d.cases[pid] = a; else delete d.cases[pid]; if (b) d.loose[pid] = b; else delete d.loose[pid]; d.diffType = ''; }
    else { var fk = k.slice(2); if (a || b) d.free[fk] = { box: a, pcs: b }; else delete d.free[fk]; }
  }
  function vQty(k, q) { var t = []; if (q.a) t.push(fmtQ(q.a) + (k[0] === 'C' ? ' cs' : ' box')); if (q.b) t.push(fmt(q.b) + ' pcs'); return t.join(' + ') || '0'; }
  function vStatus(k) {
    var e = vEnt(k), has = vHas(e);
    if (e.mode === 'var' && has) return 'Pack total = sum of the variants.' + (e.pk.a || e.pk.b ? ' <button class="vlink" data-act="vUse" data-arg="' + esc(k) + '|~pack">Use the pack total I typed (' + vQty(k, e.pk) + ')</button>' : '');
    if (has) return '<b>Pack total typed:</b> variants are frozen (kept, not counted). <button class="vlink" data-act="vUse" data-arg="' + esc(k) + '|~var">Use the variants (' + vQty(k, vSum(e)) + ')</button>';
    return 'Type a variant to split this pack, or leave them empty. <button class="vlink" data-act="vClose" data-arg="' + esc(k) + '">Hide variants</button>';
  }
  // the link under the pack name, and the variant rows under the pack
  function vLink(k, pid) { var n = vNames(pid).length, e = vEnt(k); if (!n || e.open) return ''; return '<button class="vlink" data-act="vOpen" data-arg="' + esc(k) + '">Variants (' + n + ')</button>'; }
  function vRows(k, pid, withPv) {
    var e = vEnt(k), names = vNames(pid); if (!e.open || !names.length) return '';
    var frz = e.mode !== 'var' && vHas(e);
    return '<div class="vbox"><div class="vst" data-vs="' + esc(k) + '">' + vStatus(k) + '</div>' + names.map(function (v) {
      var x = e.vals[v] || {};
      return '<div class="prow vrow"><span class="pn">' + esc(v) + '</span>' +
        '<input class="num vin' + (+x.a ? ' has' : '') + (frz ? ' frz' : '') + '" type="number" inputmode="' + (k[0] === 'C' ? 'decimal' : 'numeric') + '" min="0" step="' + (k[0] === 'C' ? 'any' : '1') + '" data-in="vin" data-vk="' + esc(k) + '" data-v="' + esc(v) + '" data-f="a" value="' + (+x.a || '') + '" placeholder="0">' +
        '<input class="num vin' + (+x.b ? ' has' : '') + (frz ? ' frz' : '') + '" type="number" inputmode="numeric" min="0" step="1" data-in="vin" data-vk="' + esc(k) + '" data-v="' + esc(v) + '" data-f="b" value="' + (+x.b || '') + '" placeholder="0">' +
        (withPv ? '<span class="pv"></span>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function vAuto(k) { var e = ui.draft.V && ui.draft.V[k]; return !!(e && e.mode === 'var' && vHas(e)); }
  // after typing: update the boxes on screen without a full redraw (the cursor stays where it is)
  function vRefresh(k) {
    var pid = vPid(k), q = effGet(k), auto = vAuto(k), sel = k[0] === 'C' ? ['case', 'loose'] : ['fbox', 'fpcs'];
    sel.forEach(function (n, i) {
      var el = app.querySelector('[data-in="' + n + '"][data-arg="' + CSS.escape(pid) + '"]'); if (!el) return;
      var v = i ? q.b : q.a; if (document.activeElement !== el) el.value = v || '';
      el.classList.toggle('has', !!v); el.classList.toggle('auto', auto);
    });
    var e = vEnt(k), frz = e.mode !== 'var' && vHas(e);
    app.querySelectorAll('[data-vk="' + CSS.escape(k) + '"]').forEach(function (el) { el.classList.toggle('frz', frz); });
    var stl = app.querySelector('[data-vs="' + CSS.escape(k) + '"]'); if (stl) stl.innerHTML = vStatus(k);
    if (k[0] === 'C') {
      var p = prod(pid), e2 = effCases(pid), pv = document.getElementById('pv_' + pid); if (pv) pv.textContent = e2 ? fmt(e2 * p.rate) : '';
      var ct = document.getElementById('caseTot'); if (ct) ct.innerHTML = caseTotHTML(draftCalc());
    } else { var fl = document.getElementById('freeList'); if (fl) fl.innerHTML = freeListHTML(); }
  }
  // the pack box was typed: pack total wins, variants freeze
  function vPackTyped(k) { var d = ui.draft, e = d.V && d.V[k]; if (!e || (!e.open && !vHas(e))) return; e.mode = 'pack'; e.pk = effGet(k); vRefresh(k); }
  function headLine() { var d = ui.draft, s = ssById(d.ssId), x = distById(d.distId); return '<div class="muted">' + esc(x ? x.name : '') + ' · ' + esc(s ? s.name : '') + ' · Invoice ' + esc(d.inv) + ' · ' + dLabel(d.date) + '</div>'; }
  function newHTML() {
    var d = ui.draft, title = d.id ? 'Open / correct bill' : 'New bill';
    var head = '<div class="top"><h1>' + title + '</h1>' + (ui.step === 'saved' ? '' : stepsHTML()) + '</div>';
    if (ui.step === 'head') return head + newHeadHTML();
    if (ui.step === 'cases') return head + newCasesHTML();
    if (ui.step === 'free') return head + newFreeHTML();
    if (ui.step === 'amount') return head + newAmountHTML();
    if (ui.step === 'saved') return head + savedHTML();
    return head;
  }
  function ssTiles(sel, act) {
    var act2 = DB.ss.filter(function (s) { return s.active || s.id === sel; });
    return '<div class="tiles">' + act2.map(function (s) { return '<div class="tile' + (s.id === sel ? ' on' : '') + '" data-act="' + act + '" data-arg="' + s.id + '"><span>' + esc(s.name) + '<span class="rg">' + esc(s.area || '') + '</span></span></div>'; }).join('') + '</div>';
  }
  function distTilesHTML(ssId, sel, q, act) {
    q = (q || '').trim().toUpperCase();
    var list = DB.dists.filter(function (x) { return (x.active || x.id === sel) && (ui.dAll || q || x.ssId === ssId); });
    if (q) list = list.filter(function (x) { return x.name.toUpperCase().indexOf(q) >= 0 || (x.territory || '').toUpperCase().indexOf(q) >= 0; });
    list.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    if (!list.length) return '<div class="empty">' + (q ? 'No distributor matches "' + esc(q) + '".' : 'No distributors for this S.S. in Masters.') + ' <button class="btn s" data-act="dAll">Show all distributors</button></div>';
    return '<div class="tiles dt">' + list.map(function (x) {
      var other = x.ssId !== ssId && ssId ? '<span class="rg">' + esc((ssById(x.ssId) || {}).name || 'no S.S.') + '</span>' : '';
      return '<div class="tile' + (x.id === sel ? ' on' : '') + '" data-act="' + act + '" data-arg="' + x.id + '"><span>' + esc(x.name) + '<span class="rg">' + esc(x.territory || '') + '</span>' + other + '</span></div>';
    }).join('') + '</div>' + (ui.dAll || q ? '' : '<div class="small muted" style="margin-top:8px">Only this S.S.\'s distributors are shown. Not there? Type in the search box, or <a href="#" data-act="dAll">show all distributors</a>.</div>');
  }
  function newHeadHTML() {
    var d = ui.draft;
    return '<div class="body">' +
      '<div class="card"><div class="toolbar">' +
      '<label class="f">Bill date<input type="date" data-in="d.date" value="' + d.date + '"></label>' +
      '<label class="f" style="flex:1 1 220px">Invoice no. (type it as on the bill)<input type="text" data-in="d.inv" value="' + esc(d.inv) + '" placeholder="e.g. AB/1234/26-27"' + (d.ssId && !d.inv ? ' data-focus' : '') + '></label>' +
      '</div></div>' +
      '<div class="card"><h2>S.S. (who made the bill)</h2>' + ssTiles(d.ssId, 'pickSS') + '</div>' +
      (d.ssId ? '<div class="card"><h2>Distributor<span class="r"><input type="text" class="srch" data-in="dq" value="' + esc(ui.dq) + '" placeholder="Search distributor"></span></h2><div id="distTiles">' + distTilesHTML(d.ssId, d.distId, ui.dq, 'pickDist') + '</div></div>' : '') +
      (ui.err ? '<div class="err">' + esc(ui.err) + '</div>' : '') +
      '</div><div class="foot"><button class="btn" data-act="cancelBill">Cancel</button><span class="grow"></span>' +
      '<span class="muted">' + (d.distId ? esc(distById(d.distId).name) : d.ssId ? 'Choose the distributor' : 'Choose the S.S.') + '</span>' +
      '<button class="btn p" data-act="toCases">Next: cases</button></div>';
  }
  function caseTotHTML(t) { var lp = draftLoose(); return '<b>' + fmtQ(draftBoxes()) + '</b> cases' + (lp ? ' + <b>' + fmt(lp) + '</b> pcs' : '') + '<span class="dot"> · </span><b>' + rs(t.value) + '</b>'; }
  function newCasesHTML() {
    var d = ui.draft, t = draftCalc();
    return '<div class="body">' + headLine() +
      '<div class="card"><h2>Cases per pack<span class="r">Type cases as on the bill. Free goods come in the next step.</span></h2>' +
      '<div class="fhead"><span>Pack</span><span>Cases</span><span>Loose pcs</span><span class="pvh">Value</span></div>' +
      DB.products.filter(function (p) { return p.active || +d.cases[p.id] || +d.loose[p.id]; }).map(function (p) {
        var q = d.cases[p.id] || '', l = d.loose[p.id] || '', e = effCases(p.id);
        var vk = 'C:' + p.id, au = vAuto(vk) ? ' auto' : '';
        return '<div class="prow"><span class="pn">' + esc(p.name) + '<span class="pp">' + fmt(p.pcs) + ' pcs/case · Rs ' + fmt(p.rate, 2) + '/case</span>' + vLink(vk, p.id) + '</span>' +
          '<input class="num' + (q ? ' has' : '') + au + '" type="number" inputmode="decimal" min="0" step="any" data-in="case" data-arg="' + p.id + '" value="' + q + '" placeholder="0">' +
          '<input class="num' + (l ? ' has' : '') + au + '" type="number" inputmode="numeric" min="0" step="1" data-in="loose" data-arg="' + p.id + '" value="' + l + '" placeholder="0">' +
          '<span class="pv" id="pv_' + p.id + '">' + (e ? fmt(e * p.rate) : '') + '</span></div>' + vRows(vk, p.id, true);
      }).join('') + '</div></div>' +
      '<div class="foot"><button class="btn" data-act="toHead">Back</button><span class="grow"></span>' +
      '<span id="caseTot" class="ftot">' + caseTotHTML(t) + '</span>' +
      '<button class="btn p" data-act="toFree">Next: free goods</button></div>';
  }
  function newFreeHTML() {
    var d = ui.draft;
    return '<div class="body">' + headLine() +
      '<div class="freewrap"><div class="card"><h2>Free goods on this bill<span class="r">Price Rs 0 on the bill</span></h2>' +
      '<div class="lbl">1. Scheme month and year</div><div>' + fMonthSelect(d.fYM) + '</div>' +
      '<div class="lbl">2. Type</div><div class="chips">' + window.FREE_TYPES.map(function (t) { return chip('fType', t, esc(t), t === d.fType); }).join('') + '</div>' +
      (d.fType === 'Other' ? '<label class="f" style="margin-top:8px">What is this "Other"? (reason)<input type="text" data-in="d.fNote" value="' + esc(d.fNote || '') + '" placeholder="Type the reason"></label>' : '') +
      '<div class="lbl">3. ' + esc(d.fType) + ' · ' + ymShort(d.fYM) + ': type box or loose pcs</div>' +
      '<div class="fhead"><span>Pack</span><span>Box</span><span>Loose pcs</span></div>' +
      DB.products.filter(function (p) { return p.active; }).map(function (p) {
        var q = d.free[p.id + '|' + d.fType + '|' + d.fYM] || {}, vk = 'F:' + p.id + '|' + d.fType + '|' + d.fYM, au = vAuto(vk) ? ' auto' : '';
        return '<div class="prow"><span class="pn">' + esc(p.name) + vLink(vk, p.id) + '</span>' +
          '<input class="num' + (+q.box ? ' has' : '') + au + '" type="number" inputmode="numeric" min="0" step="1" data-in="fbox" data-arg="' + p.id + '" value="' + (+q.box || '') + '" placeholder="0">' +
          '<input class="num' + (+q.pcs ? ' has' : '') + au + '" type="number" inputmode="numeric" min="0" step="1" data-in="fpcs" data-arg="' + p.id + '" value="' + (+q.pcs || '') + '" placeholder="0"></div>' + vRows(vk, p.id, false);
      }).join('') + '</div>' +
      '<div class="card"><h2>Free goods added</h2><div id="freeList">' + freeListHTML() + '</div></div></div>' +
      (ui.err ? '<div class="err">' + esc(ui.err) + '</div>' : '') + '</div>' +
      '<div class="foot"><button class="btn" data-act="toCases">Back</button><span class="grow"></span>' +
      '<button class="btn p" data-act="toAmount">Next: bill amount</button></div>';
  }
  function fMonthSelect(ym) {
    var p = ym.split('-'), y = +p[0], m = +p[1], yrs = [y - 1, y, y + 1];
    return '<span class="my"><select data-in="fM">' + MONTHS_FULL.map(function (n, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === m ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select> ' +
      '<select data-in="fY">' + yrs.map(function (v) { return '<option' + (v === y ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></span>';
  }
  function freeListHTML() {
    var fl = draftFree();
    if (!fl.length) return '<div class="empty">No free goods. A bill with no free goods is fine: tap Next.</div>';
    return '<table class="t"><tr><th>Month</th><th>Type</th><th>Pack</th><th class="n">Qty</th><th class="n">Total pcs</th><th></th></tr>' +
      fl.map(function (f) {
        return '<tr><td>' + ymShort(f.ym) + '</td><td>' + esc(f.type + (f.note ? ' (' + f.note + ')' : '')) + '</td><td>' + esc(prod(f.pid).name) + (f.vars ? '<div class="small muted">' + Object.keys(f.vars).map(function (v) { return esc(v) + ' ' + freeQty(f.vars[v]); }).join(', ') + '</div>' : '') + '</td><td class="n">' + freeQty(f) + '</td><td class="n">' + fmt(freePcs(f)) + '</td>' +
          '<td class="act"><button class="btn s ghost danger" data-act="fRemove" data-arg="' + esc(f.key) + '" title="Remove">✕</button></td></tr>';
      }).join('') + '<tr class="tot"><td>Total</td><td></td><td></td><td></td><td class="n">' + fmt(sum(fl, freePcs)) + '</td><td></td></tr></table>';
  }
  // the difference box: cases x price vs the bill amount; every difference is shown and must be labelled
  function diffBoxHTML() {
    var d = ui.draft, t = draftCalc(), a = parseAmt(d.amount);
    if (isNaN(a)) return '<div class="muted">Type the bill amount to see the difference.</div>';
    var gap = Math.round((a - t.value) * 100) / 100;
    var rows = '<table class="t cmp"><tr><td>Cases x price</td><td class="n">' + fmt(t.value, 2) + '</td></tr><tr><td>Bill amount</td><td class="n">' + fmt(a, 2) + '</td></tr>' +
      '<tr class="tot"><td>Difference</td><td class="n">' + (gap > 0 ? '+' : '') + fmt(gap, 2) + '</td></tr></table>';
    if (Math.abs(gap) < 1) return rows + '<div class="okline">✓ The bill matches cases x price.</div>';
    var less = gap < 0;
    var h = rows + '<div class="ask"><b>The bill is ' + rs(Math.abs(gap)) + (less ? ' less' : ' more') + ' than cases x price. What is this?</b><div class="chips" style="margin-top:8px">' +
      chip('diffType', ADJ, ADJ, d.diffType === ADJ) + (less ? chip('diffType', ADD, ADD, d.diffType === ADD) : '') + chip('recheck', '', 'Back to recheck', false) + '</div>' +
      '<div class="small muted" style="margin-top:8px"><b>Adjustment</b>: small discount, rounding or price change by the S.S.' + (less ? ' <b>Additional supply</b>: goods sent with this bill beyond the bill value.' : '') + ' <b>Back to recheck</b>: go back and correct the cases.</div></div>';
    return h;
  }
  function canSave() {
    var d = ui.draft, a = parseAmt(d.amount);
    if (isNaN(a) || a <= 0) return false;
    var gap = a - draftCalc().value;
    if (Math.abs(gap) < 1) return true;
    return d.diffType === ADJ || (d.diffType === ADD && gap < 0);
  }
  function newAmountHTML() {
    var d = ui.draft;
    return '<div class="body">' + headLine() +
      '<div class="row"><div class="card col"><h2>Bill amount</h2>' +
      '<label class="f">Total on the bill, with GST (Rs)<input type="text" inputmode="decimal" class="big" data-in="d.amount" value="' + esc(d.amount) + '" placeholder="e.g. 58204"' + (d.amount ? '' : ' data-focus') + '></label>' +
      '<div class="small muted" style="margin-top:6px">You can also type taxable + CGST + SGST, e.g. 209821+6132.30+6132.30</div>' +
      '<div id="diffBox" style="margin-top:14px">' + diffBoxHTML() + '</div></div>' +
      '<div class="card col"><h2>Bill photo and remarks</h2>' +
      (d.img ? '<img class="thumb" src="' + d.img + '" alt="Bill photo" data-act="viewDraftImg"><div style="margin:8px 0"><label class="btn s">Change photo<input type="file" accept="image/*" id="imgFile" style="display:none"></label> <button class="btn s danger" data-act="imgRemove">Remove photo</button></div>'
        : '<label class="btn" style="display:inline-block">Attach bill photo<input type="file" accept="image/*" id="imgFile" style="display:none"></label><div class="small muted" style="margin:6px 0 10px">Optional. The photo stays on this device.</div>') +
      '<label class="f">Remarks (optional)<input type="text" data-in="d.rem" value="' + esc(d.rem) + '" placeholder="Anything to note"></label></div></div>' +
      (ui.err ? '<div class="err">' + esc(ui.err) + '</div>' : '') + '</div>' +
      '<div class="foot"><button class="btn" data-act="toFree">Back</button><span class="grow"></span>' +
      '<button class="btn p" id="saveBtn" data-act="saveBill"' + (canSave() ? '' : ' disabled') + '>' + (d.id ? 'Save changes' : 'Save bill') + '</button></div>';
  }
  function savedHTML() {
    var b = byId(DB.bills, ui.savedId);
    if (!b) return '';
    return '<div class="body"><div class="card saved"><div class="tick">✓</div><h2 style="justify-content:center;margin-top:14px">Bill saved</h2>' +
      '<div class="muted">' + esc(distName(b)) + ' · ' + esc(ssName(b)) + '<br>Invoice ' + esc(b.inv) + ' · ' + dLabel(b.date) + '<br>' + fmtQ(billCases(b)) + ' cases · bill ' + rs(b.amount) + (hasGap(b) ? ' · ' + esc(gapLabel(b)) + ' ' + sgn(billGap(b)) : '') + (billFreePcs(b) ? ' · free ' + fmt(billFreePcs(b)) + ' pcs' : '') + '</div>' +
      '<div style="display:flex;gap:10px;justify-content:center;margin-top:20px;flex-wrap:wrap">' +
      '<button class="btn p" data-act="newBill">+ Next bill</button><button class="btn" data-act="editBill" data-arg="' + b.id + '">Open / correct</button><button class="btn" data-act="go" data-arg="bills">All bills</button></div></div></div>';
  }

  // ------------------------------------------------------------------ bills screen
  function billsHTML() {
    var list = billsIn(ui.ym), q = ui.bq.trim().toUpperCase();
    if (ui.bss) list = list.filter(function (b) { return b.ssId === ui.bss; });
    if (q) list = list.filter(function (b) { return (b.inv + ' ' + distName(b) + ' ' + ssName(b)).toUpperCase().indexOf(q) >= 0; });
    var mc = missing(ui.ym, 'C').open.length;
    var head = '<div class="top"><h1>Bills<span class="sub">' + ymLong(ui.ym) + '</span></h1><button class="btn p" data-act="newBill">+ New bill</button></div><div class="body">' +
      '<div class="tabs"><button class="tab' + (ui.bTab !== 'miss' ? ' on' : '') + '" data-act="bTab" data-arg="list">Bills entered</button><button class="tab' + (ui.bTab === 'miss' ? ' on' : '') + '" data-act="bTab" data-arg="miss">No bill yet (' + mc + ')</button></div>';
    if (ui.bTab === 'miss') return head + '<div class="toolbar"><label class="f">Month' + monthYearSelect(ui.ym) + '</label></div>' + missingHTML(ui.ym, 'C') + '</div>';
    return head +
      '<div class="toolbar"><label class="f">Month' + monthYearSelect(ui.ym) + '</label>' +
      '<label class="f">S.S.<select data-in="bss"><option value="">All S.S.</option>' + DB.ss.map(function (s) { return '<option value="' + s.id + '"' + (s.id === ui.bss ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f" style="flex:1 1 200px">Search<input type="text" data-in="bq" value="' + esc(ui.bq) + '" placeholder="Invoice no. or distributor"></label></div>' +
      '<div class="card">' + billsTable(list, true, false) + '</div></div>';
  }

  // ------------------------------------------------------------------ Company vs ASM
  // Pairs a Company bill with an ASM bill of the same distributor.
  // Not only by invoice no. (typed differently on each side): same distributor, date within 3 days, value close; invoice no. is a hint.
  function match(ym) {
    var C = billsIn(ym), A = abillsIn(ym), rows = [], usedA = {}, usedC = {};
    var cand = [];
    C.forEach(function (c) {
      A.forEach(function (a) {
        if (a.distId !== c.distId) return;
        var dd = Math.abs(dayDiff(a.date, c.date)), invSame = invKey(a.inv) && invKey(a.inv) === invKey(c.inv);
        if (dd > 3 && !invSame) return;
        var cv = fullValue(c), gap = Math.abs(a.value - cv);
        var score = (invSame ? 3 : 0) + (gap <= Math.max(MATCH_RS, cv * 0.02) ? 2 : gap <= cv * 0.15 ? 1 : 0) + (dd === 0 ? 0.5 : 0);
        if (score >= 2) cand.push({ c: c, a: a, score: score, gap: gap });
      });
    });
    cand.sort(function (x, y) { return y.score - x.score || x.gap - y.gap; });
    cand.forEach(function (p) {
      if (usedA[p.a.id] || usedC[p.c.id]) return;
      usedA[p.a.id] = usedC[p.c.id] = 1;
      var diff = p.a.value - fullValue(p.c);
      rows.push({ c: p.c, a: p.a, distId: p.c.distId, date: p.c.date, diff: diff, status: Math.abs(diff) <= MATCH_RS ? 'Matches' : 'Value differs' });
    });
    C.forEach(function (c) { if (!usedC[c.id]) rows.push({ c: c, a: null, distId: c.distId, date: c.date, diff: -fullValue(c), status: 'Missing in ASM' }); });
    A.forEach(function (a) { if (!usedA[a.id]) rows.push({ c: null, a: a, distId: a.distId, date: a.date, diff: a.value, status: 'Missing in Company' }); });
    var dn = function (r) { var x = distById(r.distId); return x ? x.name : ''; };
    rows.sort(function (x, y) { return dn(x) < dn(y) ? -1 : dn(x) > dn(y) ? 1 : x.date < y.date ? -1 : 1; });
    // by distributor
    var m = {};
    function g(id) { if (!m[id]) m[id] = { distId: id, cBills: 0, cAmt: 0, cAdd: 0, aBills: 0, aAmt: 0, onlyC: 0, onlyA: 0, asm: {} }; return m[id]; }
    C.forEach(function (c) { var x = g(c.distId); x.cBills++; x.cAmt += c.amount; x.cAdd += addSupply(c); });
    A.forEach(function (a) { var x = g(a.distId); x.aBills++; x.aAmt += a.value; x.asm[a.asm] = 1; });
    rows.forEach(function (r) { if (r.status === 'Missing in ASM') g(r.distId).onlyC++; if (r.status === 'Missing in Company') g(r.distId).onlyA++; });
    var byDist = Object.keys(m).map(function (k) { var x = m[k]; x.cFull = x.cAmt + x.cAdd; x.diff = x.aAmt - x.cFull; return x; })
      .sort(function (a, b) { return Math.abs(b.diff) - Math.abs(a.diff); });
    return { rows: rows, byDist: byDist, C: C, A: A };
  }
  var STATUS_CLS = { 'Matches': 'tg ok', 'Value differs': 'tg warn', 'Missing in ASM': 'tg adj', 'Missing in Company': 'tg add' };
  function cmpHTML() {
    var m = match(ui.ym);
    var cnt = function (st) { return m.rows.filter(function (r) { return r.status === st; }).length; };
    var filters = [['all', 'All', m.rows.length], ['Matches', 'Matches', cnt('Matches')], ['Value differs', 'Value differs', cnt('Value differs')], ['Missing in ASM', 'Missing in ASM', cnt('Missing in ASM')], ['Missing in Company', 'Missing in Company', cnt('Missing in Company')]];
    var h = '<div class="top"><h1>Company vs ASM<span class="sub">' + ymLong(ui.ym) + '</span></h1></div><div class="body">' +
      '<div class="toolbar"><label class="f">Month' + monthYearSelect(ui.ym) + '</label><span class="grow"></span>' +
      '<button class="btn p" data-act="xlsCmp"' + (m.rows.length ? '' : ' disabled') + '>Excel: both sides + comparison</button></div>' +
      kpis([['Company bills', fmt(m.C.length), rs(sum(m.C, function (b) { return b.amount; }))], ['Additional supply', rs(sum(m.C, addSupply)), 'Company side, beyond bills'],
        ['ASM bills', fmt(m.A.length), rs(sum(m.A, function (b) { return b.value; }))], ['ASM minus Company', rs(sum(m.A, function (b) { return b.value; }) - sum(m.C, fullValue)), 'Company = bills + additional supply'],
        ['Not matched', fmt(cnt('Missing in ASM') + cnt('Missing in Company')), cnt('Missing in ASM') + ' missing in ASM · ' + cnt('Missing in Company') + ' missing in Company']]) +
      '<div class="tabs"><button class="tab' + (ui.cTab === 'bill' ? ' on' : '') + '" data-act="cTab" data-arg="bill">Bill by bill</button><button class="tab' + (ui.cTab === 'dist' ? ' on' : '') + '" data-act="cTab" data-arg="dist">By distributor</button><button class="tab' + (ui.cTab === 'asm' ? ' on' : '') + '" data-act="cTab" data-arg="asm">ASM bills</button></div>';
    if (ui.cTab === 'bill') {
      var rows = ui.cFilter === 'all' ? m.rows : m.rows.filter(function (r) { return r.status === ui.cFilter; });
      h += '<div class="card"><div class="chips">' + filters.map(function (f) { return chip('cFilter', f[0], esc(f[1]) + ' (' + f[2] + ')', ui.cFilter === f[0]); }).join('') + '</div>' +
        (rows.length ? '<div class="tw" style="margin-top:12px"><table class="t"><tr><th>Distributor</th><th>Company: date · invoice</th><th class="n">Company value</th><th>ASM: date · invoice</th><th class="n">ASM value</th><th class="n">ASM minus Company</th><th>Result</th></tr>' +
          rows.map(function (r) {
            var c = r.c, a = r.a;
            return '<tr><td><b>' + esc((distById(r.distId) || {}).name || '-') + '</b></td>' +
              '<td>' + (c ? dShort(c.date) + ' · ' + esc(c.inv) : '<span class="muted">-</span>') + '</td>' +
              '<td class="n">' + (c ? fmt(fullValue(c)) + (addSupply(c) ? '<div class="small muted">bill ' + fmt(c.amount) + ' + add. ' + fmt(addSupply(c)) + '</div>' : '') : '') + '</td>' +
              '<td>' + (a ? dShort(a.date) + ' · ' + esc(a.inv) + '<div class="small muted">' + esc(a.asm) + '</div>' : '<span class="muted">-</span>') + '</td>' +
              '<td class="n">' + (a ? fmt(a.value) : '') + '</td><td class="n">' + sgn(r.diff) + '</td><td><span class="' + STATUS_CLS[r.status] + '">' + r.status + '</span></td></tr>';
          }).join('') + '</table></div>' : '<div class="empty">Nothing here for ' + ymLong(ui.ym) + '.</div>') +
        '<div class="small muted" style="margin-top:10px">How bills are paired: same distributor, dates within 3 days and value close (invoice no. is used as a hint, because it is typed differently on each side). "Matches" = gap up to Rs ' + MATCH_RS + '. Company value = bill amount + additional supply.</div></div>';
    } else if (ui.cTab === 'dist') {
      h += '<div class="card">' + (m.byDist.length ? '<div class="tw"><table class="t"><tr><th>Distributor</th><th>S.S.</th><th class="n">Company bills</th><th class="n">Bill value</th><th class="n">Additional supply</th><th class="n">Company total</th><th class="n">ASM bills</th><th class="n">ASM value</th><th class="n">ASM minus Company</th><th class="n">Missing in ASM / in Company</th></tr>' +
        m.byDist.map(function (x) {
          var dd = distById(x.distId) || {};
          return '<tr><td><b>' + esc(dd.name || '-') + '</b></td><td>' + esc((ssById(dd.ssId) || {}).name || '') + '</td><td class="n">' + x.cBills + '</td><td class="n">' + fmt(x.cAmt) + '</td><td class="n">' + (x.cAdd ? fmt(x.cAdd) : '') + '</td><td class="n">' + fmt(x.cFull) + '</td>' +
            '<td class="n">' + x.aBills + '</td><td class="n">' + fmt(x.aAmt) + '</td><td class="n"><b>' + sgn(x.diff) + '</b></td><td class="n">' + x.onlyC + ' / ' + x.onlyA + '</td></tr>';
        }).join('') +
        '<tr class="tot"><td>Total</td><td></td><td class="n">' + m.C.length + '</td><td class="n">' + fmt(sum(m.byDist, function (x) { return x.cAmt; })) + '</td><td class="n">' + fmt(sum(m.byDist, function (x) { return x.cAdd; })) + '</td><td class="n">' + fmt(sum(m.byDist, function (x) { return x.cFull; })) + '</td><td class="n">' + m.A.length + '</td><td class="n">' + fmt(sum(m.byDist, function (x) { return x.aAmt; })) + '</td><td class="n">' + sgn(sum(m.byDist, function (x) { return x.diff; })) + '</td><td></td></tr></table></div>'
        : '<div class="empty">No bills in ' + ymLong(ui.ym) + '.</div>') + '</div>';
    } else {
      var A = m.A;
      h += '<div class="card">' + (A.length ? '<div class="tw"><table class="t"><tr><th>Date</th><th>ASM</th><th>Invoice</th><th>Distributor</th><th>S.S.</th><th class="n">Value</th></tr>' +
        A.map(function (a) { return '<tr><td>' + dShort(a.date) + '</td><td>' + esc(a.asm) + '</td><td>' + esc(a.inv) + '</td><td><b>' + esc(distName(a)) + '</b></td><td>' + esc(ssName(a)) + '</td><td class="n">' + fmt(a.value) + '</td></tr>'; }).join('') +
        '<tr class="tot"><td>Total</td><td></td><td>' + A.length + ' bills</td><td></td><td></td><td class="n">' + fmt(sum(A, function (a) { return a.value; })) + '</td></tr></table></div>'
        : '<div class="empty">No ASM bills in ' + ymLong(ui.ym) + '.</div>') + '</div>';
    }
    return h + '</div>';
  }

  // ------------------------------------------------------------------ reports
  function monthData(ym) {
    var list = billsIn(ym), v = { list: list };
    var m = {};
    list.forEach(function (b) {
      var k = b.ssId || ssName(b); m[k] = m[k] || { name: ssName(b), dists: {}, bills: 0, cases: 0, amount: 0, add: 0, free: 0 };
      m[k].dists[b.distId] = 1; m[k].bills++; m[k].cases += billCases(b); m[k].amount += b.amount; m[k].add += addSupply(b); m[k].free += billFreePcs(b);
    });
    v.ss = Object.keys(m).map(function (k) { var x = m[k]; x.nd = Object.keys(x.dists).length; return x; }).sort(function (a, b) { return b.amount - a.amount; });
    m = {};
    list.forEach(function (b) {
      var dd = distById(b.distId) || {}, k = b.distId;
      m[k] = m[k] || { name: distName(b), ss: ssName(b), tse: dd.tse || '', territory: dd.territory || '', bills: 0, cases: 0, amount: 0, add: 0, free: 0, last: '' };
      m[k].bills++; m[k].cases += billCases(b); m[k].amount += b.amount; m[k].add += addSupply(b); m[k].free += billFreePcs(b); if (b.date > m[k].last) m[k].last = b.date;
    });
    v.dist = Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.amount - a.amount; });
    m = {};
    list.forEach(function (b) { for (var k in b.cases) { var q = +b.cases[k] || 0; if (!q) continue; m[k] = m[k] || { cases: 0, value: 0, free: 0 }; m[k].cases += q; m[k].value += q * (b.rates && b.rates[k] != null ? b.rates[k] : (prod(k) || {}).rate || 0); }
      (b.free || []).forEach(function (f) { m[f.pid] = m[f.pid] || { cases: 0, value: 0, free: 0 }; m[f.pid].free += freePcs(f); }); });
    v.pack = DB.products.filter(function (p) { return m[p.id]; }).map(function (p) { var r = m[p.id]; r.p = p; r.pcs = r.cases * p.pcs; return r; });
    v.packValue = sum(v.pack, function (r) { return r.value; });
    m = {};
    list.forEach(function (b) { var dd = distById(b.distId) || {}, k = dd.tse || '(TSE not set)'; m[k] = m[k] || { name: k, dists: {}, bills: 0, cases: 0, amount: 0 }; m[k].dists[b.distId] = 1; m[k].bills++; m[k].cases += billCases(b); m[k].amount += b.amount; });
    v.tse = Object.keys(m).map(function (k) { var x = m[k]; x.nd = Object.keys(x.dists).length; return x; }).sort(function (a, b) { return b.amount - a.amount; });
    v.free = [];
    list.forEach(function (b) { (b.free || []).forEach(function (f) { v.free.push({ b: b, f: f }); }); });
    v.gaps = list.filter(hasGap);
    v.cases = sum(list, billCases); v.amount = sum(list, function (b) { return b.amount; }); v.add = sum(list, addSupply); v.freePcs = sum(list, billFreePcs);
    return v;
  }
  var REP_BY = [['ss', 'S.S.'], ['dist', 'Distributor'], ['pack', 'Pack'], ['tse', 'TSE'], ['free', 'Free goods'], ['gaps', 'Bill differences'], ['all', 'All bills']];
  function viewTable(v, by, cls) {
    var T = function (heads) { return '<table class="' + cls + '"><tr>' + heads.map(function (x) { return x.charAt(0) === '#' ? '<th class="n">' + x.slice(1) + '</th>' : '<th>' + x + '</th>'; }).join('') + '</tr>'; };
    var tot = function (cells) { return '<tr class="tot">' + cells.map(function (c, i) { return '<td' + (i && c !== '' ? ' class="n"' : '') + '>' + c + '</td>'; }).join('') + '</tr></table>'; };
    var N = function (x) { return '<td class="n">' + x + '</td>'; };
    if (by === 'ss') return T(['S.S.', '#Distributors', '#Bills', '#Cases', '#Bill value (Rs)', '#Additional supply', '#Free pcs']) +
      v.ss.map(function (r) { return '<tr><td>' + esc(r.name) + '</td>' + N(r.nd) + N(r.bills) + N(fmtQ(r.cases)) + N(fmt(r.amount)) + N(r.add ? fmt(r.add) : '') + N(r.free ? fmt(r.free) : '') + '</tr>'; }).join('') +
      tot(['Total', sum(v.ss, function (r) { return r.nd; }), v.list.length, fmtQ(v.cases), fmt(v.amount), fmt(v.add), fmt(v.freePcs)]);
    if (by === 'dist') return T(['Distributor', 'S.S.', 'Territory', 'TSE', '#Bills', '#Cases', '#Bill value (Rs)', '#Additional supply', '#Free pcs', 'Last bill']) +
      v.dist.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.ss) + '</td><td>' + esc(r.territory) + '</td><td>' + esc(r.tse) + '</td>' + N(r.bills) + N(fmtQ(r.cases)) + N(fmt(r.amount)) + N(r.add ? fmt(r.add) : '') + N(r.free ? fmt(r.free) : '') + '<td>' + dShort(r.last) + '</td></tr>'; }).join('') +
      tot(['Total', v.dist.length + ' distributors', '', '', v.list.length, fmtQ(v.cases), fmt(v.amount), fmt(v.add), fmt(v.freePcs), '']);
    if (by === 'pack') return T(['Pack', '#Cases', '#Pieces', '#Value (cases x price)', '#Share', '#Free pcs']) +
      v.pack.map(function (r) { return '<tr><td>' + esc(r.p.name) + '</td>' + N(fmtQ(r.cases)) + N(fmt(r.pcs)) + N(fmt(r.value)) + N(v.packValue ? (r.value / v.packValue * 100).toFixed(1) + '%' : '-') + N(r.free ? fmt(r.free) : '') + '</tr>'; }).join('') +
      tot(['Total', fmtQ(v.cases), fmt(sum(v.pack, function (r) { return r.pcs; })), fmt(v.packValue), '100%', fmt(v.freePcs)]);
    if (by === 'tse') return T(['TSE', '#Distributors', '#Bills', '#Cases', '#Bill value (Rs)']) +
      v.tse.map(function (r) { return '<tr><td>' + esc(r.name) + '</td>' + N(r.nd) + N(r.bills) + N(fmtQ(r.cases)) + N(fmt(r.amount)) + '</tr>'; }).join('') +
      tot(['Total', '', v.list.length, fmtQ(v.cases), fmt(v.amount)]);
    if (by === 'free') {
      if (!v.free.length) return '<div class="empty">No free goods this month.</div>';
      return T(['Date', 'Invoice', 'Distributor', 'S.S.', 'Scheme month', 'Type', 'Pack', '#Box', '#Loose pcs', '#Total pcs']) +
        v.free.map(function (x) { return '<tr><td>' + dShort(x.b.date) + '</td><td>' + esc(x.b.inv) + '</td><td>' + esc(distName(x.b)) + '</td><td>' + esc(ssName(x.b)) + '</td><td>' + ymShort(x.f.ym || ymOf(x.b.date)) + '</td><td>' + esc(x.f.type + (x.f.note ? ' (' + x.f.note + ')' : '')) + '</td><td>' + esc((prod(x.f.pid) || {}).name || x.f.pid) + '</td>' + N(x.f.box ? fmt(x.f.box) : '') + N(x.f.pcs ? fmt(x.f.pcs) : '') + N(fmt(freePcs(x.f))) + '</tr>'; }).join('') +
        tot(['Total', '', '', '', '', '', '', fmt(sum(v.free, function (x) { return +x.f.box || 0; })), fmt(sum(v.free, function (x) { return +x.f.pcs || 0; })), fmt(v.freePcs)]);
    }
    if (by === 'gaps') {
      if (!v.gaps.length) return '<div class="empty">Every bill matches cases x price.</div>';
      return T(['Date', 'Invoice', 'Distributor', 'S.S.', '#Cases x price', '#Bill amount', '#Difference', 'Type', 'Remarks']) +
        v.gaps.map(function (b) { return '<tr><td>' + dShort(b.date) + '</td><td>' + esc(b.inv) + '</td><td>' + esc(distName(b)) + '</td><td>' + esc(ssName(b)) + '</td>' + N(fmt(billCalc(b))) + N(fmt(b.amount)) + N(sgn(billGap(b))) + '<td>' + esc(gapLabel(b)) + '</td><td>' + esc(b.rem || '') + '</td></tr>'; }).join('') +
        tot(['Total', v.gaps.length + ' bills', '', '', fmt(sum(v.gaps, billCalc)), fmt(sum(v.gaps, function (b) { return b.amount; })), sgn(sum(v.gaps, billGap)), '', '']);
    }
    return T(['Date', 'Invoice', 'Distributor', 'S.S.', '#Cases', '#Bill amount', 'Difference', '#Free pcs']) +
      v.list.map(function (b) { return '<tr><td>' + dShort(b.date) + '</td><td>' + esc(b.inv) + '</td><td>' + esc(distName(b)) + '</td><td>' + esc(ssName(b)) + '</td>' + N(fmtQ(billCases(b))) + N(fmt(b.amount)) + '<td>' + (hasGap(b) ? esc(gapLabel(b)) + ' ' + sgn(billGap(b)) : '') + '</td>' + N(billFreePcs(b) ? fmt(billFreePcs(b)) : '') + '</tr>'; }).join('') +
      tot(['Total', v.list.length + ' bills', '', '', fmtQ(v.cases), fmt(v.amount), '', fmt(v.freePcs)]);
  }
  function repHTML() {
    var v = monthData(ui.ym), mon = MONTHS[+ui.ym.slice(5) - 1].toUpperCase() + '_' + ui.ym.slice(2, 4);
    var rt = ui.repTab || 'bills';
    var head = '<div class="top"><h1>Reports<span class="sub">' + ymLong(ui.ym) + '</span></h1></div><div class="body">';
    var tabs = '<div class="tabs"><button class="tab' + (rt === 'bills' ? ' on' : '') + '" data-act="repTab" data-arg="bills">Bills report</button><button class="tab' + (rt === 'tgt' ? ' on' : '') + '" data-act="repTab" data-arg="tgt">Target vs achievement</button><button class="tab' + (rt === 'var' ? ' on' : '') + '" data-act="repTab" data-arg="var">Variants</button></div>';
    if (rt === 'var') return head + '<div class="toolbar"><label class="f">Month' + monthYearSelect(ui.ym) + '</label></div>' + tabs + variantsHTML(ui.ym) + '</div>';
    if (rt === 'tgt') return head + '<div class="toolbar"><label class="f">Month' + monthYearSelect(ui.ym) + '</label></div>' + tabs + ACH.html(null) + '</div>';
    return head + tabs +
      '<div class="toolbar"><label class="f">Month' + monthYearSelect(ui.ym) + '</label><span class="grow"></span>' +
      '<button class="btn" data-act="xlsMonth"' + (v.list.length ? '' : ' disabled') + '>Month Excel (SS_Invoice_' + mon + ')</button>' +
      '<button class="btn p" data-act="pdfMonth"' + (v.list.length ? '' : ' disabled') + '>Month report (PDF)</button></div>' +
      '<div class="muted">' + ymLong(ui.ym) + ': ' + v.list.length + ' bills · ' + v.dist.length + ' distributors · ' + fmtQ(v.cases) + ' cases · ' + rs(v.amount) + (v.add ? ' · additional supply ' + rs(v.add) : '') + ' · free ' + fmt(v.freePcs) + ' pcs</div>' +
      '<div class="card"><div class="lbl">Show by</div><div class="chips">' + REP_BY.map(function (b) { return chip('rBy', b[0], b[1], ui.rBy === b[0]); }).join('') + '</div>' +
      '<div class="tw" style="margin-top:14px">' + (v.list.length ? viewTable(v, ui.rBy, 't') : '<div class="empty">No bills in ' + ymLong(ui.ym) + '.</div>') + '</div>' +
      '<div class="small muted" style="margin-top:10px">"Show by" only changes this screen. The PDF and Excel hold every view.</div></div></div>';
  }


  function variantsHTML(ym) {
    var vl = variantLines(ym), g = {}, order = [], billsV = {};
    vl.forEach(function (x) { var k = x.pid + '|' + x.v; if (!g[k]) { g[k] = { pid: x.pid, v: x.v, bc: 0, bp: 0, fp: 0, n: {} }; order.push(k); } var o = g[k]; if (x.free) o.fp += x.pcs; else { o.bc += x.a + x.l / ((prod(x.pid) || {}).pcs || 1); o.bp += x.pcs; } o.n[x.b.id] = 1; billsV[x.b.id] = 1; });
    var notSplit = 0; billsIn(ym).forEach(function (b) { Object.keys(b.cases).forEach(function (pid) { if (vNames(pid).length && !(b.vc && b.vc[pid])) notSplit += +b.cases[pid] || 0; }); });
    var rows = order.map(function (k) { return g[k]; }).sort(function (a, b) { var pa = DB.products.indexOf(prod(a.pid)), pb = DB.products.indexOf(prod(b.pid)); return pa - pb || vNames(a.pid).indexOf(a.v) - vNames(b.pid).indexOf(b.v); });
    var last = null;
    return '<div class="card"><h2>Variants in ' + ymLong(ym) + '<span class="r">' + Object.keys(billsV).length + ' bills with variants · ' + fmtQ(Math.round(notSplit * 100) / 100) + ' cases of variant packs entered as pack only</span></h2>' +
      (rows.length ? '<div class="tw"><table class="t"><tr><th>Pack</th><th>Variant</th><th class="n">Billed cases</th><th class="n">Billed pcs</th><th class="n">Free pcs</th><th class="n">Bills</th></tr>' +
        rows.map(function (r) { var first = r.pid !== last; last = r.pid; return '<tr' + (first ? ' class="gtop"' : '') + '><td>' + (first ? '<b>' + esc((prod(r.pid) || {}).name || r.pid) + '</b>' : '') + '</td><td>' + esc(r.v) + '</td><td class="n">' + fmtQ(Math.round(r.bc * 100) / 100) + '</td><td class="n">' + fmt(r.bp) + '</td><td class="n">' + (r.fp ? fmt(r.fp) : '<span class="muted">0</span>') + '</td><td class="n">' + Object.keys(r.n).length + '</td></tr>'; }).join('') +
        '</table></div>' : '<div class="empty">No variants entered in ' + ymLong(ym) + '. Variants are optional: tap "Variants" under a pack when entering a bill.</div>') +
      '<div class="small muted" style="margin-top:10px">The month Excel has a Variants sheet with every line (bill, distributor, S.S.).</div></div>';
  }

  // ------------------------------------------------------------------ who has not given yet
  // side = 'C' (Company list) or the ASM's name. A "not needed this month" tick is kept per side, month and distributor.
  function skipKey(side, ym, id) { return side + '|' + ym + '|' + id; }
  function missing(ym, side) {
    var asm = side !== 'C' ? side : null;
    var src = asm ? DB.abills.filter(function (a) { return a.asm === asm; }) : DB.bills;
    var have = {}, last = {}, end = ym + '-31';
    src.forEach(function (b) { if (ymOf(b.date) === ym) have[b.distId] = 1; if (b.date <= end && (!last[b.distId] || last[b.distId] < b.date)) last[b.distId] = b.date; });
    var skip = DB.skip || {}, open = [], done = [];
    DB.dists.filter(function (x) { return x.active && (!asm || x.asm === asm) && !have[x.id]; }).forEach(function (x) {
      var r = { d: x, last: last[x.id] || '', mark: skip[skipKey(side, ym, x.id)] };
      (r.mark ? done : open).push(r);
    });
    var ref = ym === thisYM() ? todayISO() : end;
    open.forEach(function (r) { r.days = r.last ? dayDiff(ref, r.last) : null; });
    open.sort(function (a, b) { return (b.days == null ? 99999 : b.days) - (a.days == null ? 99999 : a.days) || (a.d.name < b.d.name ? -1 : 1); });
    done.sort(function (a, b) { return a.d.name < b.d.name ? -1 : 1; });
    var total = DB.dists.filter(function (x) { return x.active && (!asm || x.asm === asm); }).length;
    return { open: open, done: done, total: total, given: Object.keys(have).length };
  }
  function missingHTML(ym, side) {
    var m = missing(ym, side), co = side === 'C';
    var h = '<div class="card"><h2>No bill yet in ' + ymLong(ym) + '<span class="r">' + m.open.length + ' to check · ' + m.done.length + ' marked not needed · ' + (co ? 'bills' : 'your bills') + ' for ' + m.given + ' of ' + m.total + ' distributors</span></h2>';
    if (!co && !m.total) return h + '<div class="empty">No distributors are linked to you yet. The Company sets the ASM for each distributor in Masters.</div></div>';
    h += m.open.length ? '<div class="tw"><table class="t"><tr><th>Distributor</th><th>S.S.</th>' + (co ? '<th>ASM</th>' : '') + '<th>Last bill</th><th class="n">Days</th><th></th></tr>' +
      m.open.map(function (r) {
        return '<tr><td><b>' + esc(r.d.name) + '</b><div class="small muted">' + esc(r.d.territory || '') + '</div></td><td>' + esc((ssById(r.d.ssId) || {}).name || '-') + '</td>' + (co ? '<td>' + esc(r.d.asm || '-') + '</td>' : '') +
          '<td>' + (r.last ? dLabel(r.last) : 'None yet') + '</td><td class="n">' + (r.days == null ? '-' : r.days) + '</td>' +
          '<td class="act"><button class="btn s" data-act="skipOn" data-arg="' + r.d.id + '" title="This distributor does not need a bill this month">✓ Not needed</button></td></tr>';
      }).join('') + '</table></div>' : '<div class="empty">' + (m.done.length ? 'Nothing left to check: the rest are marked not needed.' : 'Every distributor has a bill this month.') + '</div>';
    if (m.done.length) h += '<details class="mk"><summary>Marked not needed this month (' + m.done.length + ')</summary><table class="t">' +
      m.done.map(function (r) { return '<tr><td>' + esc(r.d.name) + '</td><td class="small muted">marked ' + dLabel(r.mark.at) + '</td><td class="act"><button class="btn s ghost" data-act="skipOff" data-arg="' + r.d.id + '">Undo</button></td></tr>'; }).join('') + '</table></details>';
    return h + '<div class="small muted" style="margin-top:10px">Tap <b>✓ Not needed</b> when a distributor will not buy this month, so the list shows only what is really missing. It comes back next month.</div></div>';
  }
  // ASM: bills the Company has entered for this ASM's distributors that the ASM has not (no values shown)
  function coHasHTML(ym, asm) {
    var rows = match(ym).rows.filter(function (r) { return r.status === 'Missing in ASM' && (distById(r.distId) || {}).asm === asm; });
    return '<div class="card"><h2>Company has these, you don\'t<span class="r">' + ymLong(ym) + ' · ' + rows.length + ' bills</span></h2>' +
      (rows.length ? '<div class="tw"><table class="t"><tr><th>Date</th><th>Invoice</th><th>Distributor</th><th>S.S.</th></tr>' +
        rows.map(function (r) { return '<tr><td>' + dShort(r.c.date) + '</td><td>' + esc(r.c.inv) + '</td><td><b>' + esc(distName(r.c)) + '</b></td><td>' + esc(ssName(r.c)) + '</td></tr>'; }).join('') + '</table></div>' +
        '<div class="small muted" style="margin-top:10px">Check these bills and enter them with + New bill if you have them. Values are not shown here.</div>'
        : '<div class="empty">Nothing missing: every Company bill for your distributors is also in your list.</div>') + '</div>';
  }

  // ------------------------------------------------------------------ ASM side
  function aDashHTML() {
    var me = DB.role, list = abillsIn(ui.ym, me), tab = ui.aTab || 'mine';
    var coCount = match(ui.ym).rows.filter(function (r) { return r.status === 'Missing in ASM' && (distById(r.distId) || {}).asm === me; }).length;
    var h = '<div class="top"><h1>My bills<span class="sub">' + esc(me) + ' · ' + ymLong(ui.ym) + '</span></h1><button class="btn p" data-act="newA">+ New bill</button></div><div class="body">' +
      '<div class="toolbar"><label class="f">Month' + monthYearSelect(ui.ym) + '</label></div>' +
      '<div class="tabs"><button class="tab' + (tab === 'mine' ? ' on' : '') + '" data-act="aTab" data-arg="mine">My bills</button>' +
      '<button class="tab' + (tab === 'miss' ? ' on' : '') + '" data-act="aTab" data-arg="miss">No bill yet (' + missing(ui.ym, me).open.length + ')</button>' +
      '<button class="tab' + (tab === 'co' ? ' on' : '') + '" data-act="aTab" data-arg="co">Company has (' + coCount + ')</button>' +
      '<button class="tab' + (tab === 'ach' ? ' on' : '') + '" data-act="aTab" data-arg="ach">My achievement</button></div>';
    if (tab === 'ach') return h + ACH.html(me) + roleCard() + '</div>';
    if (tab === 'miss') return h + missingHTML(ui.ym, me) + roleCard() + '</div>';
    if (tab === 'co') return h + coHasHTML(ui.ym, me) + roleCard() + '</div>';
    return h +
      kpis([['My bills', fmt(list.length), ymLong(ui.ym)], ['My bill value', rs(sum(list, function (b) { return b.value; })), 'as typed by me'], ['Distributors', fmt(new Set(list.map(function (b) { return b.distId; })).size), '']]) +
      '<div class="card">' + (list.length ? '<div class="tw"><table class="t"><tr><th>Date</th><th>Invoice</th><th>Distributor</th><th>S.S.</th><th class="n">Value</th><th></th></tr>' +
        list.map(function (a) { return '<tr><td>' + dShort(a.date) + '</td><td>' + esc(a.inv) + '</td><td><b>' + esc(distName(a)) + '</b></td><td>' + esc(ssName(a)) + '</td><td class="n">' + fmt(a.value) + '</td><td class="act"><button class="btn s" data-act="editA" data-arg="' + a.id + '">Correct</button> <button class="btn s danger" data-act="delA" data-arg="' + a.id + '">Delete</button></td></tr>'; }).join('') +
        '<tr class="tot"><td>Total</td><td>' + list.length + ' bills</td><td></td><td></td><td class="n">' + fmt(sum(list, function (a) { return a.value; })) + '</td><td></td></tr></table></div>' : '<div class="empty">No bills in ' + ymLong(ui.ym) + '. Tap + New bill.</div>') + '</div>' +
      roleCard() + '</div>';
  }
  function roleCard() {
    return '<div class="card"><h2>Test version: switch user</h2><p class="muted small">Until the shared server is set up, Company and ASM entries are kept on this one device. Pick who is using it now.</p>' +
      '<select data-in="role"><option value="company"' + (!isASM() ? ' selected' : '') + '>Company (all bills and reports)</option>' + DB.asms.map(function (a) { return '<option' + (DB.role === a ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select></div>';
  }
  function aNewHTML() {
    var d = ui.adraft;
    return '<div class="top"><h1>' + (d.id ? 'Correct bill' : 'New bill') + '</h1><span class="sub">' + esc(DB.role) + '</span></div><div class="body">' +
      '<div class="card"><div class="toolbar">' +
      '<label class="f">Invoice date<input type="date" data-in="a.date" value="' + d.date + '"></label>' +
      '<label class="f" style="flex:1 1 200px">Invoice no.<input type="text" data-in="a.inv" value="' + esc(d.inv) + '" placeholder="As on the bill"></label>' +
      '<label class="f">Bill value (Rs)<input type="text" inputmode="decimal" data-in="a.value" value="' + esc(d.value) + '" placeholder="Total of the bill"></label>' +
      '</div></div>' +
      '<div class="card"><h2>S.S.</h2>' + ssTiles(d.ssId, 'aPickSS') + '</div>' +
      (d.ssId ? '<div class="card"><h2>Distributor<span class="r"><input type="text" class="srch" data-in="aq" value="' + esc(ui.dq) + '" placeholder="Search distributor"></span></h2><div id="distTiles">' + distTilesHTML(d.ssId, d.distId, ui.dq, 'aPickDist') + '</div></div>' : '') +
      (ui.err ? '<div class="err">' + esc(ui.err) + '</div>' : '') + '</div>' +
      '<div class="foot"><button class="btn" data-act="cancelA">Cancel</button><span class="grow"></span><button class="btn p" data-act="saveA">Save bill</button></div>';
  }

  // ------------------------------------------------------------------ masters
  function masHTML() {
    var tabs = [['dist', 'Distributors'], ['ss', 'S.S.'], ['prod', 'Packs and prices'], ['asm', 'ASMs'], ['team', 'Team (TSM, TSE)'], ['data', 'Data']];
    var h = '<div class="top"><h1>Masters</h1></div><div class="body"><div class="tabs">' +
      tabs.map(function (t) { return '<button class="tab' + (ui.mTab === t[0] ? ' on' : '') + '" data-act="mTab" data-arg="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    var ssOpts = function (sel) { return '<option value="">(S.S. not set)</option>' + DB.ss.map(function (s) { return '<option value="' + s.id + '"' + (s.id === sel ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join(''); };
    if (ui.mTab === 'dist') {
      var q = ui.mq.trim().toUpperCase(), list = DB.dists.filter(function (x) { return !q || (x.name + ' ' + (x.territory || '') + ' ' + (x.tse || '')).toUpperCase().indexOf(q) >= 0; });
      h += '<div class="card"><h2>Distributors<span class="r">' + DB.dists.length + ' in the list. The S.S. here decides which tiles show after an S.S. is tapped.</span></h2>' +
        '<div class="toolbar" style="margin-bottom:10px"><label class="f" style="flex:1 1 220px">Search<input type="text" data-in="mq" value="' + esc(ui.mq) + '" placeholder="Name, territory or TSE"></label><button class="btn" data-act="addDist">+ Add distributor</button></div>' +
        '<div class="tw"><table class="t mtable dtab"><tr><th>Distributor</th><th>Territory</th><th>S.S.</th><th>TSE</th><th>ASM</th><th>Code</th><th>On tiles</th></tr>' +
        list.map(function (x) {
          return '<tr><td><input type="text" style="width:260px" data-ch="dName" data-arg="' + x.id + '" value="' + esc(x.name) + '"></td>' +
            '<td data-l="Territory"><input type="text" style="width:130px" data-ch="dTerr" data-arg="' + x.id + '" value="' + esc(x.territory || '') + '"></td>' +
            '<td data-l="S.S."><select data-ch="dSS" data-arg="' + x.id + '">' + ssOpts(x.ssId) + '</select></td>' +
            '<td data-l="TSE"><select data-ch="dTse" data-arg="' + x.id + '">' + SCH.tseOptions(x.tse || '') + '</select></td>' +
            '<td data-l="ASM"><select data-ch="dAsm" data-arg="' + x.id + '"><option value="">(ASM not set)</option>' + DB.asms.concat(x.asm && DB.asms.indexOf(x.asm) < 0 ? [x.asm] : []).map(function (n) { return '<option' + (n === x.asm ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></td>' +
            '<td data-l="Code" class="hide-m"><input type="text" style="width:150px" data-ch="dCode" data-arg="' + x.id + '" value="' + esc(x.code || '') + '"></td>' +
            '<td data-l="On tiles"><input type="checkbox" data-ch="dActive" data-arg="' + x.id + '"' + (x.active ? ' checked' : '') + '></td></tr>';
        }).join('') + '</table></div>' +
        '<div class="small muted" style="margin-top:8px">"Code" is the name in our Master data (the Code column of the Distributors sheet). It goes into the month Excel so Check_GM_File needs no guessing.</div></div>';
    } else if (ui.mTab === 'ss') {
      h += '<div class="card"><h2>S.S. list</h2><div class="tw"><table class="t mtable"><tr><th>S.S. name</th><th>Territories covered</th><th class="n">Distributors</th><th>On tiles</th></tr>' +
        DB.ss.map(function (s) {
          return '<tr><td><input type="text" style="width:260px" data-ch="sName" data-arg="' + s.id + '" value="' + esc(s.name) + '"></td>' +
            '<td data-l="Territories"><input type="text" style="width:260px" data-ch="sArea" data-arg="' + s.id + '" value="' + esc(s.area || '') + '"></td>' +
            '<td class="n" data-l="Distributors">' + DB.dists.filter(function (x) { return x.ssId === s.id; }).length + '</td>' +
            '<td data-l="On tiles"><input type="checkbox" data-ch="sActive" data-arg="' + s.id + '"' + (s.active ? ' checked' : '') + '></td></tr>';
        }).join('') + '</table></div><div style="margin-top:12px"><button class="btn" data-act="addSS">+ Add S.S.</button></div></div>';
    } else if (ui.mTab === 'prod') {
      h += '<div class="card"><h2>Packs and prices<span class="r">Price per case with GST (distributor price). A price change applies to new bills only.</span></h2><div class="tw"><table class="t mtable"><tr><th>Pack</th><th>Name in Excel</th><th class="n">Price per case (Rs)</th><th class="n">Pcs per case</th><th class="n">MRP</th><th>Variants (comma between)</th><th>In use</th></tr>' +
        DB.products.map(function (p, i) {
          return '<tr><td><input type="text" style="width:240px" data-ch="pName" data-arg="' + p.id + '" value="' + esc(p.name) + '"></td><td class="muted small hide-m">' + esc(p.excel) + (i >= MAX_PACK_COLS ? ' <b>(not in Excel: only 18 columns)</b>' : '') + '</td>' +
            '<td class="n" data-l="Price per case"><input class="num" style="width:100px" type="number" min="0" step="0.01" data-ch="pRate" data-arg="' + p.id + '" value="' + p.rate + '"></td>' +
            '<td class="n" data-l="Pcs per case"><input class="num" type="number" min="1" data-ch="pPcs" data-arg="' + p.id + '" value="' + p.pcs + '"></td>' +
            '<td class="n" data-l="MRP"><input class="num" type="number" min="0" step="0.01" data-ch="pMrp" data-arg="' + p.id + '" value="' + (p.mrp || '') + '"></td>' +
            '<td data-l="Variants"><input type="text" style="width:260px" data-ch="pVar" data-arg="' + p.id + '" value="' + esc((p.variants || []).join(', ')) + '" placeholder="none"></td>' +
            '<td data-l="In use"><input type="checkbox" data-ch="pActive" data-arg="' + p.id + '"' + (p.active ? ' checked' : '') + '></td></tr>';
        }).join('') + '</table></div>' +
        (DB.products.length < MAX_PACK_COLS ? '<div class="toolbar" style="margin-top:14px"><label class="f">New pack<input type="text" id="npName" placeholder="e.g. CUTEE 125 GM"></label><label class="f">Price per case<input class="num" style="width:100px" type="number" step="0.01" id="npRate"></label><label class="f">Pcs per case<input class="num" type="number" id="npPcs"></label><button class="btn p" data-act="addProd">Add pack</button></div>' : '') +
        '<div class="small muted" style="margin-top:8px">' + (DB.mastersFrom ? 'Prices from: ' + esc(DB.mastersFrom) : 'These are DEMO prices. Import your SS_Invoice Excel (Masters > Data) to load the real ones.') + '</div></div>';
    } else if (ui.mTab === 'team') {
      h += SCH.teamHTML();
    } else if (ui.mTab === 'asm') {
      h += '<div class="card"><h2>ASMs<span class="r">Names shown in "switch user" and on ASM bills.</span></h2>' +
        '<table class="t" style="max-width:460px">' + DB.asms.map(function (a, i) { return '<tr><td><b>' + esc(a) + '</b></td><td class="n">' + DB.abills.filter(function (b) { return b.asm === a; }).length + ' bills</td><td class="act"><button class="btn s danger" data-act="delAsm" data-arg="' + i + '">Remove</button></td></tr>'; }).join('') + '</table>' +
        '<div class="toolbar" style="margin-top:12px"><label class="f">ASM name<input type="text" id="newAsm" placeholder="Name"></label><button class="btn p" data-act="addAsm">Add ASM</button></div></div>';
    } else {
      h += '<div class="row"><div class="card col"><h2>Import from Excel</h2><p class="muted">Choose an <b>SS_Invoice_&lt;MON&gt;_&lt;YY&gt;.xlsx</b> file (or the masters Excel from this app). The app reads its Products, Distributors and S.S. List sheets. If its Invoice Entry has bills, you can bring those in too.</p>' +
        '<button class="btn" data-act="exportMasters">Download masters Excel</button> <label class="btn p" style="display:inline-block">Import from Excel<input type="file" accept=".xlsx,.xls" id="importFile" style="display:none"></label>' +
        '<div class="small muted" style="margin-top:8px">' + (DB.mastersFrom ? 'Masters now from: ' + esc(DB.mastersFrom) : 'Masters now: DEMO list (made-up names and prices).') + '</div></div>' +
        '<div class="card col"><h2>Backup</h2><p class="muted">The data is kept on this ' + (IS_PHONE ? 'phone' : 'device') + ' only. ' + (IS_APP || IS_PHONE ? 'A backup is saved by itself after every change, one file per day, in <b>' + (IS_PHONE ? 'Documents/Cutee Invoice/Backup' : 'Documents\\Cutee Invoice\\Backup') + '</b>. ' : '') + 'Bill photos are not in the backup file.</p>' +
        '<button class="btn p" data-act="backup">Save backup file</button> <label class="btn" style="display:inline-block">Restore from backup<input type="file" accept="application/json,.json" id="restoreFile" style="display:none"></label></div></div>' +
        '<div class="row">' + roleCard().replace('<div class="card">', '<div class="card col">') +
        '<div class="card col"><h2>Test tools</h2><p class="muted">' + DB.bills.length + ' Company bills and ' + DB.abills.length + ' ASM bills saved. Fill sample bills to try the reports and Company vs ASM, then delete them before real use.</p>' +
        '<button class="btn" data-act="sample">Fill sample bills (this month)</button> <button class="btn" data-act="schSample">Fill sample scheme (this month)</button> <button class="btn danger" data-act="wipe">Delete all bills</button> <button class="btn danger" data-act="resetMasters">Reset masters to demo</button></div></div>';
    }
    return h + '</div>';
  }

  // ------------------------------------------------------------------ printable report
  function rpHead(title, sub, right) {
    return '<div class="rh"><img src="img/cutee.png" alt=""><div class="rt"><div class="rt1">' + esc(title) + '</div><div class="rt2">' + sub + '</div></div>' +
      '<div class="rr">GoodBuy · Cutee<br>' + (right || '') + '</div></div>';
  }
  function made() { var d = new Date(); return 'Made ' + dLabel(todayISO()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function monthReportHTML(ym) {
    var v = monthData(ym);
    var h = '<div class="rp">' + rpHead('P2 bills: month report', 'S.S. to distributor bills · ' + ymLong(ym), made());
    h += '<div class="kp">' + [['Bills', v.list.length], ['Distributors', v.dist.length], ['Cases', fmtQ(v.cases)], ['Bill value', rs(v.amount)], ['Additional supply', rs(v.add)]]
      .map(function (k) { return '<div><div class="i1">' + k[0] + '</div><div class="i2">' + k[1] + '</div></div>'; }).join('') + '</div>';
    h += '<h4>1. By S.S.</h4>' + viewTable(v, 'ss', '');
    h += '<h4>2. By pack</h4>' + viewTable(v, 'pack', '');
    h += '<h4>3. By TSE</h4>' + viewTable(v, 'tse', '');
    h += '<h4 class="pb">4. By distributor</h4>' + viewTable(v, 'dist', '');
    h += '<h4>5. Bill differences (cases x price vs bill)</h4>' + viewTable(v, 'gaps', '');
    h += '<h4>6. Free goods</h4>' + viewTable(v, 'free', '');
    h += '<div class="note">Excel version: Reports > Month Excel, same layout as SS_Invoice_' + MONTHS[+ym.slice(5) - 1].toUpperCase() + '_' + ym.slice(2, 4) + '.xlsx.</div></div>';
    return h;
  }
  function b64(bytes) { var s = '', ch = 0x8000; for (var i = 0; i < bytes.length; i += ch) s += String.fromCharCode.apply(null, bytes.subarray(i, i + ch)); return btoa(s); }
  function phoneShare(name, base64, title) {
    var P = CAP.Plugins;
    return P.Filesystem.writeFile({ path: name, data: base64, directory: 'CACHE' }).then(function (r) {
      return P.Share.share({ title: title || name, files: [r.uri], dialogTitle: 'Share ' + name });
    });
  }
  // Phone: save a copy in Documents/Cutee Invoice/<folder>, then offer Share
  function phoneSaveShare(name, base64, title, folder) {
    var P = CAP.Plugins, rel = 'Cutee Invoice/' + folder + '/' + name;
    return P.Filesystem.writeFile({ path: rel, data: base64, directory: 'DOCUMENTS', recursive: true }).then(function (r) {
      ui.modal = { title: 'Saved on this phone', text: 'Saved in <b>Documents/Cutee Invoice/' + esc(folder) + '</b> as ' + esc(name) + '. Open it from the Files app any time.',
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
        var hh = Math.min(slice, canvas.height - y), c = document.createElement('canvas');
        c.width = canvas.width; c.height = hh;
        c.getContext('2d').drawImage(canvas, 0, y, canvas.width, hh, 0, 0, canvas.width, hh);
        if (pg) pdf.addPage();
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', m, m, w, hh / pxPerMm);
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

  // ------------------------------------------------------------------ Excel
  function xdate(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  var XS = (function () {
    var RED = 'C62828', thin = { style: 'thin', color: { rgb: 'D9D9D9' } }, box = { top: thin, bottom: thin, left: thin, right: thin };
    var F = 'Calibri';
    function cell(ws, r, c) { var a = XLSX.utils.encode_cell({ r: r, c: c }); if (!ws[a]) ws[a] = { t: 'z', v: null }; return ws[a]; }
    function st(ws, r, c, s) { var x = cell(ws, r, c); x.s = Object.assign({}, x.s || {}, s); }
    return {
      title: function (ws, r, sub) {
        st(ws, r, 0, { font: { name: F, sz: 14, bold: true, color: { rgb: RED } } });
        if (sub != null) st(ws, sub, 0, { font: { name: F, sz: 9, italic: true, color: { rgb: '7F7F7F' } } });
      },
      head: function (ws, r, c1, c2) {
        for (var c = c1; c <= c2; c++) st(ws, r, c, { font: { name: F, bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: RED } }, border: box, alignment: { vertical: 'center', horizontal: 'center', wrapText: true } });
      },
      body: function (ws, r1, r2, c1, c2) {
        for (var r = r1; r <= r2; r++) for (var c = c1; c <= c2; c++) st(ws, r, c, { font: { name: F }, border: box });
      },
      total: function (ws, r, c1, c2) {
        for (var c = c1; c <= c2; c++) st(ws, r, c, { font: { name: F, bold: true }, fill: { fgColor: { rgb: 'FFF3E0' } }, border: { top: { style: 'medium', color: { rgb: RED } }, bottom: thin, left: thin, right: thin } });
      },
      bold: function (ws, r, c) { st(ws, r, c, { font: { name: F, bold: true } }); },
      fmt: function (ws, r1, r2, c1, c2, z) {
        for (var r = r1; r <= r2; r++) for (var c = c1; c <= c2; c++) { var a = XLSX.utils.encode_cell({ r: r, c: c }); if (ws[a] && (ws[a].t === 'n' || ws[a].t === 'd')) ws[a].z = z; }
      }
    };
  })();
  // a simple sheet: title, note, header row (row 4), body, optional total row
  function tableSheet(title, note, head, rows, total, widths, numFrom) {
    var aoa = [[title], [note], [], head].concat(rows); if (total) aoa.push(total);
    var ws = XLSX.utils.aoa_to_sheet(aoa), last = aoa.length - 1, c2 = head.length - 1;
    XS.title(ws, 0, 1); XS.head(ws, 3, 0, c2);
    if (rows.length) XS.body(ws, 4, 3 + rows.length, 0, c2);
    if (total) XS.total(ws, last, 0, c2);
    if (numFrom != null) XS.fmt(ws, 4, last, numFrom, c2, '#,##0.##');
    ws['!cols'] = widths.map(function (w) { return { wch: w }; });
    return ws;
  }
  // Month Excel: same layout as SS_Invoice_<MON>_<YY>.xlsx, so Check_GM_File.bat / Send_to_Master read it as before.
  // Plain values only (no formulas). Invoice Entry: header row 5, pack columns E:V, Total Cases W, Bill Amount X, Check Y, Remarks Z.
  // every variant line of the month: billed (cases + loose) and free (box + pcs)
  function variantLines(ym) {
    var out = [];
    billsIn(ym).forEach(function (b) {
      Object.keys(b.vc || {}).forEach(function (pid) { var p = prod(pid) || {}; Object.keys(b.vc[pid]).forEach(function (v) { var x = b.vc[pid][v]; out.push({ b: b, pid: pid, v: v, kind: 'Billed', a: +x.c || 0, l: +x.l || 0, pcs: Math.round((+x.c || 0) * (p.pcs || 0) + (+x.l || 0)) }); }); });
      (b.free || []).forEach(function (f) { if (!f.vars) return; var p = prod(f.pid) || {}; Object.keys(f.vars).forEach(function (v) { var x = f.vars[v]; out.push({ b: b, pid: f.pid, v: v, kind: f.type + ' ' + ymShort(f.ym || ymOf(b.date)), free: true, a: +x.box || 0, l: +x.pcs || 0, pcs: (+x.box || 0) * (p.pcs || 0) + (+x.pcs || 0) }); }); });
    });
    return out;
  }
  function buildMonthExcel(ym) {
    var list = billsIn(ym), wb = XLSX.utils.book_new(), packs = packCols();
    var mon = MONTHS[+ym.slice(5) - 1].toUpperCase() + '_' + ym.slice(2, 4);
    var rd = [['S.S. Invoice ' + mon], [], ['Made by', 'Cutee Invoice app, test version ' + (window.APP_VERSION || '')], ['Made on', made()],
      ['Bills', list.length + ' bills of ' + ymLong(ym)],
      ['Note', 'Every cell is a plain value (no formulas). Invoice Entry has the same columns as the Excel file, so Check_GM_File.bat reads it as before.'],
      ['Bill amount', 'Total on the bill, with GST. Additional supply (goods beyond the bill) and Adjustment are written in Remarks and on the Bill Differences sheet.']];
    var ws0 = XLSX.utils.aoa_to_sheet(rd); ws0['!cols'] = [{ wch: 14 }, { wch: 110 }]; XS.title(ws0, 0); [2, 3, 4, 5, 6].forEach(function (r) { XS.bold(ws0, r, 0); });
    XLSX.utils.book_append_sheet(wb, ws0, 'Read Me');
    // Invoice Entry
    var e = [];
    e[0] = ['S.S. Invoice Entry'];
    e[1] = ['One row per invoice. Quantity in CASES. Bill Amount = the total printed on the bill (with GST). Made by the Cutee Invoice app.'];
    e[2] = [null, 'Month of this file:', xdate(ym + '-01')]; e[2][22] = 'Allowed difference (Rs):'; e[2][23] = 100;
    e[3] = []; e[3][4] = 'QUANTITY (cases)';
    e[4] = ['Date', 'Invoice No.', 'Distributor', 'S.S. (auto)'];
    for (var i = 0; i < MAX_PACK_COLS; i++) e[4][4 + i] = packs[i] ? packs[i].excel : '(spare)';
    e[4][22] = 'Total Cases'; e[4][23] = 'Bill Amount (Rs)\nfrom the bill'; e[4][24] = 'Check'; e[4][25] = 'Remarks';
    list.forEach(function (b) {
      var r = [xdate(b.date), b.inv, distName(b), ssName(b)];
      packs.forEach(function (p, k) { var q = +b.cases[p.id] || 0; r[4 + k] = q || null; });
      for (var k = packs.length; k < MAX_PACK_COLS; k++) r[4 + k] = null;
      r[22] = billCases(b); r[23] = b.amount;
      r[24] = hasGap(b) ? 'Bill amount differs by Rs ' + sgn(billGap(b)) + ' (' + gapLabel(b) + ')' : 'OK';
      var rem = []; if (hasGap(b) && b.diffType) rem.push(b.diffType + ' Rs ' + fmt(Math.abs(billGap(b)), 2)); if (b.loose) rem.push('Loose pcs: ' + Object.keys(b.loose).map(function (k) { return ((prod(k) || {}).excel || k) + ' ' + b.loose[k]; }).join(', '));
      if (billFreePcs(b)) rem.push('Free ' + fmt(billFreePcs(b)) + ' pcs'); if (b.rem) rem.push(b.rem);
      r[25] = rem.join('; ') || null;
      e.push(r);
    });
    var ws = XLSX.utils.aoa_to_sheet(e, { cellDates: true }), last = e.length - 1;
    XS.title(ws, 0, 1); XS.bold(ws, 2, 1); XS.bold(ws, 2, 22); XS.bold(ws, 3, 4); XS.head(ws, 4, 0, 25);
    if (list.length) { XS.body(ws, 5, last, 0, 25); XS.fmt(ws, 5, last, 0, 0, 'dd-mmm-yy'); XS.fmt(ws, 5, last, 4, 22, '#,##0.##'); XS.fmt(ws, 5, last, 23, 23, '#,##0.00'); }
    XS.fmt(ws, 2, 2, 2, 2, 'mmm-yyyy');
    ws['!cols'] = [11, 16, 32, 24].map(function (w) { return { wch: w }; }).concat(Array(18).fill({ wch: 9 })).concat([{ wch: 9 }, { wch: 14 }, { wch: 34 }, { wch: 36 }]);
    ws['!rows'] = [null, null, null, null, { hpt: 42 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Invoice Entry');
    // S.S. Summary (Check_GM_File compares its Total Cases column with what it reads)
    var v = monthData(ym);
    var ss = [['S.S. Summary - month total per S.S.'], ['Made by the Cutee Invoice app from the bills on Invoice Entry.'], [],
      ['TOTAL', sum(v.ss, function (r) { return r.nd; }), v.list.length, v.cases, Math.round(v.amount * 100) / 100],
      ['S.S.', 'Distributors', 'Invoices', 'Total Cases', 'Total Value (Rs)']];
    v.ss.forEach(function (r) { ss.push([r.name, r.nd, r.bills, r.cases, Math.round(r.amount * 100) / 100]); });
    var w2 = XLSX.utils.aoa_to_sheet(ss); XS.title(w2, 0, 1); XS.total(w2, 3, 0, 4); XS.head(w2, 4, 0, 4); if (v.ss.length) XS.body(w2, 5, ss.length - 1, 0, 4);
    XS.fmt(w2, 3, ss.length - 1, 1, 4, '#,##0.##'); w2['!cols'] = [30, 13, 11, 13, 17].map(function (w) { return { wch: w }; });
    XLSX.utils.book_append_sheet(wb, w2, 'S.S. Summary');
    appendMasterSheets(wb);
    // Free goods (new: from the bills)
    XLSX.utils.book_append_sheet(wb, tableSheet('Free goods on S.S. bills - ' + ymLong(ym), 'Goods with price Rs 0 on the bill (scheme, coupon, damage, sample).',
      ['Date', 'Invoice No.', 'Distributor', 'S.S.', 'Scheme month', 'Type', 'Pack', 'Box', 'Loose pcs', 'Total pcs', 'Reason (Other)'],
      v.free.map(function (x) { return [xdate(x.b.date), x.b.inv, distName(x.b), ssName(x.b), ymShort(x.f.ym || ymOf(x.b.date)), x.f.type, (prod(x.f.pid) || {}).name || x.f.pid, +x.f.box || null, +x.f.pcs || null, freePcs(x.f), x.f.note || null]; }),
      v.free.length ? ['Total', null, null, null, null, null, null, sum(v.free, function (x) { return +x.f.box || 0; }), sum(v.free, function (x) { return +x.f.pcs || 0; }), v.freePcs, null] : null,
      [11, 16, 30, 24, 13, 18, 28, 7, 9, 9, 24], 7), 'Free Goods');
    // Bill differences
    XLSX.utils.book_append_sheet(wb, tableSheet('Bill differences - ' + ymLong(ym), 'Bills where cases x price is not the bill amount, with the type the Company chose.',
      ['Date', 'Invoice No.', 'Distributor', 'S.S.', 'Cases x price (Rs)', 'Bill amount (Rs)', 'Difference (Rs)', 'Type', 'Remarks'],
      v.gaps.map(function (b) { return [xdate(b.date), b.inv, distName(b), ssName(b), billCalc(b), b.amount, billGap(b), gapLabel(b), b.rem || null]; }),
      v.gaps.length ? ['Total', null, null, null, sum(v.gaps, billCalc), sum(v.gaps, function (b) { return b.amount; }), sum(v.gaps, billGap), null, null] : null,
      [11, 16, 30, 24, 16, 16, 15, 18, 30], 4), 'Bill Differences');
    // Variants (only bills where the Company entered variants; the pack totals above already include them)
    var vl = variantLines(ym);
    XLSX.utils.book_append_sheet(wb, tableSheet('Variants on S.S. bills - ' + ymLong(ym), 'Only where variants were entered. Billed = cases + loose pcs; free = box + loose pcs. Invoice Entry pack totals already include these.',
      ['Date', 'Invoice No.', 'Distributor', 'S.S.', 'Pack', 'Variant', 'Billed / free', 'Cases or box', 'Loose pcs', 'Total pcs'],
      vl.map(function (x) { return [xdate(x.b.date), x.b.inv, distName(x.b), ssName(x.b), (prod(x.pid) || {}).name || x.pid, x.v, x.kind, x.a || null, x.l || null, x.pcs]; }),
      vl.length ? ['Total', null, null, null, null, null, null, null, null, sum(vl, function (x) { return x.pcs; })] : null,
      [11, 16, 30, 24, 26, 20, 20, 12, 10, 10], 7), 'Variants');
    ['Free Goods', 'Bill Differences', 'Variants'].forEach(function (n) { XS.fmt(wb.Sheets[n], 4, 4 + 9999, 0, 0, 'dd-mmm-yy'); });
    return { wb: wb, name: 'SS_Invoice_' + mon + '_App.xlsx' };
  }
  // Distributors / S.S. List / Products sheets, laid out like the Excel file (header row 4, data from row 5)
  function appendMasterSheets(wb) {
    var d = [['Distributors'], ['Distributor, territory, S.S. and TSE. Made by the Cutee Invoice app.'], [], ['Distributor', 'Territory', 'S.S. (fill once)', 'TSE', 'Check', 'Code (do not change)', 'ASM']];
    DB.dists.forEach(function (x) { var s = ssById(x.ssId); d.push([x.name, x.territory || null, s ? s.name : null, x.tse || null, s ? (x.tse ? 'OK' : 'TSE not set') : 'S.S. not set', x.code || null, x.asm || null]); });
    var w = XLSX.utils.aoa_to_sheet(d); XS.title(w, 0, 1); XS.head(w, 3, 0, 6); if (DB.dists.length) XS.body(w, 4, d.length - 1, 0, 6);
    w['!cols'] = [34, 16, 26, 24, 12, 32, 16].map(function (x) { return { wch: x }; });
    XLSX.utils.book_append_sheet(wb, w, 'Distributors');
    var s2 = [['S.S. List'], ['Made by the Cutee Invoice app.'], [], ['S.S. Name', 'Territories covered']];
    DB.ss.forEach(function (s) { s2.push([s.name, s.area || null]); });
    var w2 = XLSX.utils.aoa_to_sheet(s2); XS.title(w2, 0, 1); XS.head(w2, 3, 0, 1); if (DB.ss.length) XS.body(w2, 4, s2.length - 1, 0, 1);
    w2['!cols'] = [{ wch: 30 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, w2, 'S.S. List');
    var p = [['Products - standard pack list and price per case'], ['Price = distributor price per case, with GST. Column B = the pack heading on Invoice Entry.'], [], ['Sl', 'Pack', 'Price per case (Rs)', 'Pieces per case', 'MRP', 'Remarks']];
    for (var i = 0; i < MAX_PACK_COLS; i++) { var x = DB.products[i]; p.push(x ? [i + 1, x.excel, x.rate, x.pcs, x.mrp || null, x.name] : [i + 1, null, null, null, null, null]); }
    var w3 = XLSX.utils.aoa_to_sheet(p); XS.title(w3, 0, 1); XS.head(w3, 3, 0, 5); XS.body(w3, 4, p.length - 1, 0, 5); XS.fmt(w3, 4, p.length - 1, 2, 2, '#,##0.00');
    w3['!cols'] = [5, 28, 17, 14, 8, 30].map(function (x) { return { wch: x }; });
    XLSX.utils.book_append_sheet(wb, w3, 'Products');
  }
  function buildCmpExcel(ym) {
    var m = match(ym), wb = XLSX.utils.book_new(), mon = ymLong(ym);
    var dn = function (id) { return (distById(id) || {}).name || ''; };
    XLSX.utils.book_append_sheet(wb, tableSheet('Company vs ASM: bill by bill - ' + mon, 'Paired by distributor, date within 3 days and value (invoice no. as a hint). Company value = bill amount + additional supply. Matches = gap up to Rs ' + MATCH_RS + '.',
      ['Distributor', 'S.S.', 'Company date', 'Company invoice', 'Company bill amount', 'Additional supply', 'Company value', 'ASM', 'ASM date', 'ASM invoice', 'ASM value', 'ASM minus Company', 'Result'],
      m.rows.map(function (r) { var c = r.c, a = r.a; return [dn(r.distId), ssName(c || a), c ? xdate(c.date) : null, c ? c.inv : null, c ? c.amount : null, c && addSupply(c) ? addSupply(c) : null, c ? fullValue(c) : null, a ? a.asm : null, a ? xdate(a.date) : null, a ? a.inv : null, a ? a.value : null, Math.round(r.diff * 100) / 100, r.status]; }),
      null, [30, 24, 12, 16, 15, 14, 14, 16, 12, 16, 14, 14, 16], 4), 'Bill match');
    var bm = wb.Sheets['Bill match']; XS.fmt(bm, 4, 4 + m.rows.length, 2, 2, 'dd-mmm-yy'); XS.fmt(bm, 4, 4 + m.rows.length, 8, 8, 'dd-mmm-yy');
    XLSX.utils.book_append_sheet(wb, tableSheet('Company vs ASM: by distributor - ' + mon, 'Both totals side by side. Decide here which value counts.',
      ['Distributor', 'S.S.', 'Company bills', 'Bill value', 'Additional supply', 'Company total', 'ASM bills', 'ASM value', 'ASM minus Company', 'Missing in ASM', 'Missing in Company', 'ASM name(s)'],
      m.byDist.map(function (x) { var d = distById(x.distId) || {}; return [d.name || '', (ssById(d.ssId) || {}).name || '', x.cBills, x.cAmt, x.cAdd || null, x.cFull, x.aBills, x.aAmt, Math.round(x.diff * 100) / 100, x.onlyC || null, x.onlyA || null, Object.keys(x.asm).join(', ') || null]; }),
      ['Total', null, m.C.length, sum(m.byDist, function (x) { return x.cAmt; }), sum(m.byDist, function (x) { return x.cAdd; }), sum(m.byDist, function (x) { return x.cFull; }), m.A.length, sum(m.byDist, function (x) { return x.aAmt; }), sum(m.byDist, function (x) { return x.diff; }), null, null, null],
      [30, 24, 9, 14, 14, 14, 9, 14, 14, 10, 10, 20], 2), 'By distributor');
    XLSX.utils.book_append_sheet(wb, tableSheet('Company bills - ' + mon, 'As entered by the Company.',
      ['Date', 'Invoice No.', 'Distributor', 'S.S.', 'Cases', 'Cases x price', 'Bill amount', 'Difference', 'Type', 'Free pcs', 'Remarks'],
      m.C.map(function (b) { return [xdate(b.date), b.inv, distName(b), ssName(b), billCases(b), billCalc(b), b.amount, hasGap(b) ? billGap(b) : null, hasGap(b) ? gapLabel(b) : null, billFreePcs(b) || null, b.rem || null]; }),
      null, [11, 16, 30, 24, 9, 14, 14, 12, 16, 9, 24], 4), 'Company bills');
    XLSX.utils.book_append_sheet(wb, tableSheet('ASM bills - ' + mon, 'As entered by the ASMs.',
      ['Date', 'ASM', 'Invoice No.', 'Distributor', 'S.S.', 'Value'],
      m.A.map(function (a) { return [xdate(a.date), a.asm, a.inv, distName(a), ssName(a), a.value]; }),
      null, [11, 16, 16, 30, 24, 14], 5), 'ASM bills');
    ['Company bills', 'ASM bills'].forEach(function (n) { XS.fmt(wb.Sheets[n], 4, 9999, 0, 0, 'dd-mmm-yy'); });
    return { wb: wb, name: 'Company_vs_ASM_' + ym + '.xlsx' };
  }
  function saveWorkbook(x, folder) {
    if (IS_PHONE) {
      phoneSaveShare(x.name, XLSX.write(x.wb, { type: 'base64', bookType: 'xlsx', cellDates: true }), x.name, folder || 'Excel').catch(function (e) { if (!/cancel/i.test(String(e && e.message || e))) toast('Could not share: ' + (e && e.message || e)); });
    } else if (IS_APP) {
      var data = XLSX.write(x.wb, { type: 'array', bookType: 'xlsx', cellDates: true });
      window.cutee.saveFile(folder || 'Excel', x.name, new Uint8Array(data), false).then(function (p) { toast('Saved: ' + p); }, function (e) { toast('Could not save: ' + e); });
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

  // ------------------------------------------------------------------ import from an SS_Invoice Excel file (or this app's masters Excel)
  function sheetAOA(wb, name) {
    var key = Object.keys(wb.Sheets).filter(function (k) { return k.trim().toLowerCase() === name.toLowerCase(); })[0];
    return key ? XLSX.utils.sheet_to_json(wb.Sheets[key], { header: 1, raw: true, defval: null }) : null;
  }
  function headRow(rows, col, re) { for (var i = 0; i < Math.min(rows.length, 15); i++) if (rows[i] && re.test(String(rows[i][col] == null ? '' : rows[i][col]).trim())) return i; return -1; }
  function str(x) { return x == null ? '' : String(x).trim(); }
  function serialISO(v) {
    if (typeof v === 'number' && v > 20000) { var d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
    if (v instanceof Date) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
    var m = String(v || '').match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{2,4})$/);
    if (m) { var y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return y + '-' + pad(+m[2]) + '-' + pad(+m[1]); }
    return '';
  }
  function readExcel(wb) {
    var P = sheetAOA(wb, 'Products'), D = sheetAOA(wb, 'Distributors'), S = sheetAOA(wb, 'S.S. List');
    if (!P || !D || !S) throw new Error('this file has no Products / Distributors / S.S. List sheets');
    var known = {}; window.START_PRODUCTS.concat(DB.products).forEach(function (p) { known[nrm(p.excel)] = p; });
    var ph = headRow(P, 1, /^pack$/i); if (ph < 0) throw new Error('Products sheet: no "Pack" heading in column B');
    var prods = [];
    for (var i = ph + 1; i < ph + 1 + MAX_PACK_COLS && i < P.length; i++) {
      var r = P[i] || [], ex = str(r[1]); if (!ex) continue;
      var k = known[nrm(ex)];
      prods.push({ id: k ? k.id : nrm(ex), name: str(r[5]) && /[A-Z]/.test(str(r[5])) && i >= 0 && !k ? str(r[5]).toUpperCase() : (k ? k.name : ex.toUpperCase()), excel: ex, rate: +r[2] || 0, pcs: +r[3] || 1, mrp: +r[4] || null, active: true });
    }
    var sh = headRow(S, 0, /^s\.?s\.? name$/i); if (sh < 0) throw new Error('S.S. List sheet: no "S.S. Name" heading');
    var oldSS = {}; DB.ss.forEach(function (s) { oldSS[nrm(s.name)] = s; });
    var ss = [], ssBy = {};
    function addSS(name, area) {
      var k = nrm(name); if (!k || ssBy[k]) return ssBy[k];
      var o = oldSS[k], id = o ? o.id : 'S' + (ss.length + 1) + '_' + k.slice(0, 6);
      ssBy[k] = { id: id, name: name.replace(/\s+/g, ' '), area: area || (o && o.area) || '', active: true };
      ss.push(ssBy[k]); return ssBy[k];
    }
    for (i = sh + 1; i < S.length; i++) { var sr = S[i] || []; if (str(sr[0])) addSS(str(sr[0]), str(sr[1])); }
    var dh = headRow(D, 0, /^distributor$/i); if (dh < 0) throw new Error('Distributors sheet: no "Distributor" heading');
    var dhead = (D[dh] || []).map(function (c) { return str(c).toLowerCase(); });
    var cCode = dhead.findIndex(function (c) { return c.indexOf('code') === 0; }), cAsm = dhead.findIndex(function (c) { return c === 'asm' || c.indexOf('asm ') === 0; });
    var oldD = {}; DB.dists.forEach(function (x) { oldD[nrm(x.name)] = x; });
    var dists = [], dBy = {};
    for (i = dh + 1; i < D.length; i++) {
      var dr = D[i] || [], nm = str(dr[0]); if (!nm || dBy[nrm(nm)]) continue;
      var s = str(dr[2]) ? addSS(str(dr[2]), '') : null, od = oldD[nrm(nm)];
      dBy[nrm(nm)] = { id: od ? od.id : 'D' + (dists.length + 1) + '_' + nrm(nm).slice(0, 6), name: nm.replace(/\s+/g, ' '), territory: str(dr[1]), ssId: s ? s.id : '', tse: str(dr[3]), code: cCode >= 0 ? str(dr[cCode]) : '', asm: cAsm >= 0 ? str(dr[cAsm]).toUpperCase() : (od && od.asm) || '', active: true };
      dists.push(dBy[nrm(nm)]);
    }
    // bills on Invoice Entry (if any)
    var bills = [], ym = '', E = sheetAOA(wb, 'Invoice Entry');
    if (E) {
      var eh = headRow(E, 0, /^date$/i);
      if (eh >= 0) {
        var heads = (E[eh] || []).map(function (c) { return str(c).toUpperCase(); });
        var cBill = heads.findIndex(function (c) { return c.indexOf('BILL AMOUNT') === 0; }), cRem = heads.indexOf('REMARKS');
        if (eh >= 2) ym = ymOf(serialISO(E[eh - 2] && E[eh - 2][2]) || '');
        for (i = eh + 1; i < E.length; i++) {
          var er = E[i] || [], dn = str(er[2]); if (!dn) continue;
          var cases = {}, any = false;
          prods.forEach(function (p, k) { var q = +er[4 + k] || 0; if (q) { cases[p.id] = q; any = true; } });
          var amt = cBill >= 0 ? Math.round((+er[cBill] || 0) * 100) / 100 : 0;
          if (!any && !amt) continue;
          var dist = dBy[nrm(dn)];
          if (!dist) { var s2 = str(er[3]) && !/not in master|not set/i.test(str(er[3])) ? addSS(str(er[3]), '') : null; dist = dBy[nrm(dn)] = { id: 'D' + (dists.length + 1) + '_' + nrm(dn).slice(0, 6), name: dn.replace(/\s+/g, ' '), territory: '', ssId: s2 ? s2.id : '', tse: '', code: '', active: true }; dists.push(dist); }
          var rates = {}; Object.keys(cases).forEach(function (k2) { rates[k2] = byId(prods, k2).rate; });
          var b = { id: uid('X') + i, date: serialISO(er[0]) || (ym ? ym + '-01' : todayISO()), inv: str(er[1]), ssId: dist.ssId, distId: dist.id, cases: cases, rates: rates, amount: amt, diffType: '', free: [], rem: cRem >= 0 ? str(er[cRem]) : '', img: false, created: Date.now() + i };
          if (!b.amount) b.amount = billCalc({ cases: cases, rates: rates });
          bills.push(b);
        }
        if (!/^\d{4}-\d{2}$/.test(ym)) ym = bills.length ? ymOf(bills[0].date) : '';
      }
    }
    return { prods: prods, ss: ss, dists: dists, bills: bills, ym: ym };
  }
  function exportMasters() {
    var wb = XLSX.utils.book_new();
    var rd = XLSX.utils.aoa_to_sheet([['Cutee Invoice app: masters'], [], ['How to use', 'Change the Distributors, S.S. List or Products sheets, save, then Masters > Data > Import from Excel.'], ['Made on', made()]]);
    rd['!cols'] = [{ wch: 14 }, { wch: 100 }]; XS.title(rd, 0); XS.bold(rd, 2, 0); XS.bold(rd, 3, 0);
    XLSX.utils.book_append_sheet(wb, rd, 'Read Me');
    appendMasterSheets(wb);
    saveWorkbook({ wb: wb, name: 'Cutee_Invoice_Masters.xlsx' });
  }

  // ------------------------------------------------------------------ sample data for testing
  function sampleBills() {
    var ym = thisYM(), seed = 11, today = +todayISO().slice(8);
    function rnd(n) { seed = (seed * 9301 + 49297) % 233280; return Math.floor(seed / 233280 * n); }
    var dists = DB.dists.filter(function (x) { return x.active && x.ssId; }).slice(0, 30), ps = DB.products.filter(function (p) { return p.active; });
    var made = 0;
    dists.forEach(function (x, i) {
      var n = 1 + rnd(2);
      for (var j = 0; j < n; j++) {
        var day = 1 + rnd(Math.max(1, today)), date = ym + '-' + pad(day), cases = {}, rates = {};
        for (var k = 0; k < 2 + rnd(4); k++) { var p = ps[rnd(Math.min(ps.length, 8))]; cases[p.id] = (cases[p.id] || 0) + 2 + rnd(30); rates[p.id] = p.rate; }
        var b = { id: uid('S') + i + j, date: date, inv: 'SB/' + (1000 + i * 3 + j) + '/26-27', ssId: x.ssId, distId: x.id, cases: cases, rates: rates, amount: 0, diffType: '', free: [], rem: '', img: false, created: Date.now() + made };
        var calc = billCalc(b), kind = rnd(10);
        if (kind === 0) { b.amount = Math.round(calc * 0.7); b.diffType = ADD; }
        else if (kind === 1) { b.amount = Math.round(calc - 40 - rnd(300)); b.diffType = ADJ; }
        else b.amount = Math.round(calc);
        if (rnd(4) === 0) b.free.push({ pid: ps[rnd(3)].id, type: window.FREE_TYPES[rnd(2)], ym: ym, box: rnd(2), pcs: 6 + rnd(20), note: '' });
        DB.bills.push(b); made++;
        // ASM side: most bills, sometimes a different value, sometimes missing; invoice typed differently
        var asm = x.asm || DB.asms[i % DB.asms.length], r = rnd(10);
        if (r < 8) DB.abills.push({ id: uid('A') + i + j, asm: asm, date: r === 7 ? addDays(date, 1) : date, inv: r % 2 ? 'SB ' + (1000 + i * 3 + j) : 'SB-' + (1000 + i * 3 + j), ssId: x.ssId, distId: x.id, value: r === 6 ? Math.round(fullValue(b) * 1.12) : Math.round(fullValue(b)), created: Date.now() + made });
      }
      if (i % 9 === 4) DB.abills.push({ id: uid('A') + i + 'x', asm: x.asm || DB.asms[i % DB.asms.length], date: ym + '-' + pad(1 + rnd(Math.max(1, today))), inv: '77' + i, ssId: x.ssId, distId: x.id, value: 20000 + rnd(50000), created: Date.now() + made });
    });
    save();
    return made;
  }

  // ------------------------------------------------------------------ actions
  function startNew() { ui.draft = newDraft(); ui.step = 'head'; ui.err = ''; ui.dq = ''; ui.dAll = false; ui.screen = 'new'; render(); }
  var A = {
    openMiss: function () { ui.ym = thisYM(); ui.bTab = 'miss'; A.go('bills'); },
    go: function (s) { ui.screen = s; ui.err = ''; render(); window.scrollTo(0, 0); },
    newBill: function () { if (isASM()) { A.newA(); return; } startNew(); },
    editBill: function (id) { var b = byId(DB.bills, id); if (!b) return; ui.draft = newDraft(b); ui.step = 'head'; ui.err = ''; ui.dq = ''; ui.dAll = false; ui.screen = 'new'; render(); },
    delBill: function (id) {
      var b = byId(DB.bills, id); if (!b) return;
      confirmBox('Delete this bill?', esc(distName(b)) + ', invoice ' + esc(b.inv) + ', ' + dLabel(b.date) + '. This cannot be undone.', 'Delete', function () {
        DB.bills = DB.bills.filter(function (x) { return x.id !== id; }); IMG.del(id).catch(function () {}); save(); render(); toast('Bill deleted');
      }, true);
    },
    viewImg: function (id) {
      IMG.get(id).then(function (x) { if (!x) { toast('No photo found on this device'); return; } ui.modal = { title: 'Bill photo', text: '<img src="' + x + '" style="max-width:100%;max-height:70vh;display:block;margin:auto">', ok: 'Close', cancel: 'Close', wide: true, onOk: function () {} }; renderLayer(); })
        .catch(function () { toast('Could not open the photo'); });
    },
    viewDraftImg: function () { if (ui.draft && ui.draft.img) { ui.modal = { title: 'Bill photo', text: '<img src="' + ui.draft.img + '" style="max-width:100%;max-height:70vh;display:block;margin:auto">', ok: 'Close', cancel: 'Close', wide: true, onOk: function () {} }; renderLayer(); } },
    imgRemove: function () { ui.draft.img = null; ui.draft.imgChanged = true; render(); },
    cancelBill: function () {
      var d = ui.draft, dirty = d.inv || Object.keys(d.cases).length || Object.keys(d.loose).length || d.amount;
      var back = function () { ui.screen = d.id ? 'bills' : 'dash'; ui.draft = null; render(); };
      if (dirty && !d.id) confirmBox('Leave this bill?', 'What you typed for this bill will be lost.', 'Leave', back, true); else back();
    },
    pickSS: function (id) { if (ui.draft.ssId !== id) { ui.draft.ssId = id; var x = distById(ui.draft.distId); if (x && x.ssId !== id && !ui.dAll) ui.draft.distId = null; } ui.err = ''; render(); },
    pickDist: function (id) { ui.draft.distId = id; ui.err = ''; render(); },
    dAll: function () { ui.dAll = true; render(); },
    toHead: function () { ui.step = 'head'; ui.err = ''; render(); },
    toCases: function () {
      var d = ui.draft;
      if (!d.date) { ui.err = 'Choose the bill date.'; render(); return; }
      if (!d.inv.trim()) { ui.err = 'Type the invoice number.'; render(); return; }
      if (!d.ssId) { ui.err = 'Tap the S.S.'; render(); return; }
      if (!d.distId) { ui.err = 'Tap the distributor.'; render(); return; }
      var go = function () {
        if (!d._vrem) {   // open the packs this distributor's last bill had variants for
          d._vrem = true;
          var lb = sortBills(DB.bills.filter(function (b) { return b.distId === d.distId && b.vc; })).slice(-1)[0];
          if (lb) Object.keys(lb.vc).forEach(function (pid) { if (vNames(pid).length) vEnt('C:' + pid).open = true; });
        }
        ui.step = 'cases'; ui.err = ''; render();
      };
      if (ui.step !== 'head') { go(); return; }
      var dup = DB.bills.filter(function (b) { return b.id !== d.id && b.ssId === d.ssId && nrm(b.inv) === nrm(d.inv); })[0];
      if (dup) confirmBox('Invoice no. already entered?', 'Invoice <b>' + esc(dup.inv) + '</b> of ' + esc(ssName(dup)) + ' is already saved (' + esc(distName(dup)) + ', ' + dLabel(dup.date) + ', ' + rs(dup.amount) + '). Continue only if this is a different bill.', 'Continue', go);
      else go();
    },
    toFree: function () {
      if (ui.step === 'cases' && !draftCalc().cases) { confirmBox('No cases typed', 'This bill has 0 cases. Continue anyway (for example a bill with only free goods)?', 'Continue', function () { ui.step = 'free'; render(); }); return; }
      ui.step = 'free'; ui.err = ''; render();
    },
    toAmount: function () {
      if (draftFree().some(function (f) { return f.type === 'Other' && !f.note; })) { ui.err = 'Type the reason for "Other" free goods (tap Other, then fill the reason box).'; render(); return; }
      ui.step = 'amount'; ui.err = ''; render();
    },
    fType: function (t) { ui.draft.fType = t; render(); },
    vOpen: function (k) { vEnt(k).open = true; render(); var f = app.querySelector('[data-vk="' + CSS.escape(k) + '"]'); if (f) f.focus(); },
    vClose: function (k) { var e = vEnt(k); if (!vHas(e)) { e.open = false; e.mode = 'pack'; } render(); },
    vUse: function (arg) {
      var i = arg.lastIndexOf('|~'), k = arg.slice(0, i), m = arg.slice(i + 2), e = vEnt(k);
      if (m === 'pack') { e.mode = 'pack'; effSet(k, e.pk.a, e.pk.b); } else { e.pk = effGet(k); e.mode = 'var'; var sm = vSum(e); effSet(k, sm.a, sm.b); }
      render();
    },
    fRemove: function (k) { delete ui.draft.free[k]; render(); },
    diffType: function (t) { ui.draft.diffType = t; var box = document.getElementById('diffBox'); if (box) box.innerHTML = diffBoxHTML(); var sb = document.getElementById('saveBtn'); if (sb) sb.disabled = !canSave(); },
    recheck: function () { ui.draft.diffType = ''; ui.step = 'cases'; ui.err = ''; render(); toast('Check the cases against the bill, then come back.'); },
    saveBill: function () {
      var d = ui.draft;
      if (!canSave()) { ui.err = 'Type the bill amount and choose what the difference is.'; render(); return; }
      var amt = parseAmt(d.amount), cases = {}, rates = {}, old = d.id ? byId(DB.bills, d.id) : null;
      var box = {}, loose = {};
      Object.keys(d.cases).concat(Object.keys(d.loose)).forEach(function (k) {
        var q = effCases(k); if (!(q > 0) || !prod(k)) return;
        cases[k] = q; rates[k] = old && old.rates && old.rates[k] != null ? old.rates[k] : prod(k).rate;
        if (+d.cases[k]) box[k] = +d.cases[k]; if (+d.loose[k]) loose[k] = +d.loose[k];
      });
      var b = { id: d.id || uid('B'), date: d.date, inv: d.inv.trim(), ssId: d.ssId, distId: d.distId, cases: cases, rates: rates, amount: amt, diffType: '', free: draftFree().map(function (f) { var o = { pid: f.pid, type: f.type, ym: f.ym, box: f.box, pcs: f.pcs }; if (f.note) o.note = f.note; if (f.vars) o.vars = f.vars; return o; }),
        rem: d.rem.trim(), img: old ? !!old.img : false, created: old ? old.created : Date.now(), updated: Date.now() };
      if (Object.keys(loose).length) { b.box = box; b.loose = loose; }
      Object.keys(d.V || {}).forEach(function (vk) {
        var e = d.V[vk]; if (vk[0] !== 'C' || e.mode !== 'var' || !vHas(e) || !cases[vk.slice(2)]) return;
        var o = {}; Object.keys(e.vals).forEach(function (v) { var x = e.vals[v]; if (+x.a || +x.b) o[v] = { c: +x.a || 0, l: +x.b || 0 }; });
        b.vc = b.vc || {}; b.vc[vk.slice(2)] = o;
      });
      if (hasGap(b)) b.diffType = d.diffType;
      var doSave = function () {
        if (d.imgChanged) { b.img = !!d.img; (d.img ? IMG.put(b.id, d.img) : IMG.del(b.id)).catch(function () { toast('Could not keep the photo on this device'); }); }
        if (old) DB.bills = DB.bills.map(function (x) { return x.id === b.id ? b : x; }); else DB.bills.push(b);
        save(); ui.savedId = b.id; ui.step = 'saved'; ui.err = ''; render();
      };
      var twin = DB.bills.filter(function (x) { return x.id !== b.id && x.distId === b.distId && x.date === b.date && Math.abs(x.amount - b.amount) < 1; })[0];
      if (twin) confirmBox('Same bill twice?', 'A bill for ' + esc(distName(b)) + ' on ' + dLabel(b.date) + ' with ' + rs(b.amount) + ' is already saved (invoice ' + esc(twin.inv) + '). Save this one too?', 'Save anyway', doSave);
      else doSave();
    },
    // ASM
    newA: function () { var last = DB.abills.filter(function (a) { return a.asm === DB.role; }).slice(-1)[0]; ui.adraft = { id: null, date: last ? last.date : todayISO(), inv: '', value: '', ssId: last ? last.ssId : null, distId: null }; ui.err = ''; ui.dq = ''; ui.dAll = false; ui.screen = 'anew'; render(); },
    editA: function (id) { var a = byId(DB.abills, id); if (!a) return; ui.adraft = { id: a.id, date: a.date, inv: a.inv, value: String(a.value), ssId: a.ssId, distId: a.distId }; ui.err = ''; ui.dq = ''; ui.dAll = false; ui.screen = 'anew'; render(); },
    delA: function (id) { var a = byId(DB.abills, id); if (!a) return; confirmBox('Delete this bill?', esc(distName(a)) + ', invoice ' + esc(a.inv) + ', ' + rs(a.value) + '.', 'Delete', function () { DB.abills = DB.abills.filter(function (x) { return x.id !== id; }); save(); render(); toast('Bill deleted'); }, true); },
    aPickSS: function (id) { if (ui.adraft.ssId !== id) { ui.adraft.ssId = id; ui.adraft.distId = null; } ui.err = ''; render(); },
    aPickDist: function (id) { ui.adraft.distId = id; ui.err = ''; render(); },
    cancelA: function () { ui.screen = 'adash'; ui.adraft = null; render(); },
    saveA: function () {
      var d = ui.adraft, v = parseAmt(d.value);
      if (!d.date) { ui.err = 'Choose the invoice date.'; render(); return; }
      if (!d.inv.trim()) { ui.err = 'Type the invoice number.'; render(); return; }
      if (isNaN(v) || v <= 0) { ui.err = 'Type the bill value.'; render(); return; }
      if (!d.ssId) { ui.err = 'Tap the S.S.'; render(); return; }
      if (!d.distId) { ui.err = 'Tap the distributor.'; render(); return; }
      var old = d.id ? byId(DB.abills, d.id) : null;
      var a = { id: d.id || uid('A'), asm: old ? old.asm : DB.role, date: d.date, inv: d.inv.trim(), ssId: d.ssId, distId: d.distId, value: v, created: old ? old.created : Date.now(), updated: Date.now() };
      if (old) DB.abills = DB.abills.map(function (x) { return x.id === a.id ? a : x; }); else DB.abills.push(a);
      save(); ui.screen = 'adash'; ui.ym = ymOf(a.date); ui.adraft = null; render(); toast('Bill saved: ' + distName(a) + ', ' + rs(v));
    },
    // screens
    cTab: function (t) { ui.cTab = t; render(); },
    repTab: function (t) { ui.repTab = t; render(); },
    bTab: function (t) { ui.bTab = t; render(); },
    aTab: function (t) { ui.aTab = t; render(); },
    skipOn: function (id) { var side = isASM() ? DB.role : 'C'; DB.skip = DB.skip || {}; DB.skip[skipKey(side, ui.ym, id)] = { at: todayISO() }; save(); render(); toast('Marked: not needed in ' + ymLong(ui.ym)); },
    skipOff: function (id) { var side = isASM() ? DB.role : 'C'; if (DB.skip) delete DB.skip[skipKey(side, ui.ym, id)]; save(); render(); },
    cFilter: function (f) { ui.cFilter = f; render(); },
    rBy: function (b) { ui.rBy = b; render(); },
    mTab: function (t) { ui.mTab = t; render(); },
    xlsMonth: function () { saveWorkbook(buildMonthExcel(ui.ym)); },
    xlsCmp: function () { saveWorkbook(buildCmpExcel(ui.ym)); },
    pdfMonth: function () { savePdf(monthReportHTML(ui.ym), 'P2_bills_' + ui.ym); },
    // masters
    addDist: function () { var id = uid('D'); DB.dists.unshift({ id: id, name: 'NEW DISTRIBUTOR', territory: '', ssId: '', tse: '', code: '', active: true }); ui.mq = ''; save(); render(); },
    addSS: function () { DB.ss.push({ id: uid('S'), name: 'NEW S.S.', area: '', active: true }); save(); render(); },
    addProd: function () {
      var n = (document.getElementById('npName').value || '').trim().toUpperCase(), r = +document.getElementById('npRate').value, pc = +document.getElementById('npPcs').value;
      if (!n || !r || !pc) { toast('Type pack name, price and pcs per case'); return; }
      DB.products.push({ id: uid('P'), name: n, excel: n, rate: r, pcs: pc, mrp: null, active: true }); save(); render(); toast('Pack added');
    },
    addAsm: function () { var v = (document.getElementById('newAsm').value || '').trim().toUpperCase(); if (!v) return; if (DB.asms.indexOf(v) < 0) DB.asms.push(v); save(); render(); },
    delAsm: function (i) { var a = DB.asms[+i]; confirmBox('Remove ' + esc(a) + '?', 'Bills this ASM already entered stay.', 'Remove', function () { DB.asms.splice(+i, 1); save(); render(); }); },
    exportMasters: exportMasters,
    backup: function () { downloadText('cutee-invoice-backup-' + todayISO() + '.json', JSON.stringify(DB), 'Backup'); },
    sample: function () { var n = sampleBills(); ACH.sample(thisYM()); render(); toast(n + ' sample bills and sample targets added for ' + ymLong(thisYM())); },
    schSample: function () { SCH.sample(thisYM()); render(); toast('Sample scheme and coupons filled for ' + ymLong(thisYM())); },
    wipe: function () { confirmBox('Delete all bills?', 'All ' + DB.bills.length + ' Company bills and ' + DB.abills.length + ' ASM bills on this device will be deleted. Masters stay.', 'Delete all', function () { DB.bills = []; DB.abills = []; save(); render(); toast('All bills deleted'); }, true); },
    resetMasters: function () { confirmBox('Reset masters to demo?', 'Distributors, S.S., packs and ASMs go back to the demo list. Bills stay but may lose their names.', 'Reset', function () { var f = fresh(); DB.products = f.products; DB.ss = f.ss; DB.dists = f.dists; DB.asms = f.asms; DB.team = f.team; DB.mastersFrom = ''; save(); render(); }, true); },
    modalOk: function () { var m = ui.modal; ui.modal = null; renderLayer(); if (m && m.onOk) m.onOk(); },
    modalCancel: function () { var m = ui.modal; ui.modal = null; renderLayer(); if (m && m.onCancel) m.onCancel(); }
  };

  // ------------------------------------------------------------------ events
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var f = A[el.getAttribute('data-act')];
    if (f) { e.preventDefault(); f(el.getAttribute('data-arg'), el); }
  });

  // live inputs (no full re-render while typing)
  document.addEventListener('input', function (e) {
    if (SCH.onInput(e.target) || ACH.onInput(e.target)) return;
    var el = e.target, k = el.getAttribute('data-in'); if (!k) return;
    var d = ui.draft, ad = ui.adraft, arg = el.getAttribute('data-arg');
    if (k === 'd.inv') { d.inv = el.value; return; }
    if (k === 'd.rem') { d.rem = el.value; return; }
    if (k === 'd.fNote') { d.fNote = el.value; document.getElementById('freeList').innerHTML = freeListHTML(); return; }
    if (k === 'dq' || k === 'aq') { ui.dq = el.value; var dt = document.getElementById('distTiles'), x = d && k === 'dq' ? d : ad; if (dt) dt.innerHTML = distTilesHTML(x.ssId, x.distId, ui.dq, k === 'dq' ? 'pickDist' : 'aPickDist'); return; }
    if (k === 'vin') {
      var vk = el.getAttribute('data-vk'), ve = vEnt(vk), vn = el.getAttribute('data-v'), vf = el.getAttribute('data-f');
      var vv = vf === 'a' && vk[0] === 'C' ? Math.max(0, +el.value || 0) : Math.max(0, Math.floor(+el.value || 0));
      ve.vals[vn] = ve.vals[vn] || {}; ve.vals[vn][vf] = vv; el.classList.toggle('has', !!vv);
      if (ve.mode !== 'var') { ve.pk = effGet(vk); ve.mode = 'var'; }
      var vs = vSum(ve); effSet(vk, vs.a, vs.b); vRefresh(vk);
      return;
    }
    if (k === 'case') {
      var q = Math.max(0, +el.value || 0); if (q) d.cases[arg] = q; else delete d.cases[arg];
      el.classList.toggle('has', !!q);
      var p = prod(arg), e2 = effCases(arg), pv = document.getElementById('pv_' + arg); if (pv) pv.textContent = e2 ? fmt(e2 * p.rate) : '';
      var ct = document.getElementById('caseTot'); if (ct) ct.innerHTML = caseTotHTML(draftCalc());
      d.diffType = ''; el.classList.remove('auto'); vPackTyped('C:' + arg);
      return;
    }
    if (k === 'loose') {
      var lq = Math.max(0, Math.floor(+el.value || 0)); if (lq) d.loose[arg] = lq; else delete d.loose[arg];
      el.classList.toggle('has', !!lq);
      var lp = prod(arg), e3 = effCases(arg), lpv = document.getElementById('pv_' + arg); if (lpv) lpv.textContent = e3 ? fmt(e3 * lp.rate) : '';
      var lct = document.getElementById('caseTot'); if (lct) lct.innerHTML = caseTotHTML(draftCalc());
      d.diffType = ''; el.classList.remove('auto'); vPackTyped('C:' + arg);
      return;
    }
    if (k === 'fbox' || k === 'fpcs') {
      var key = arg + '|' + d.fType + '|' + d.fYM, cur = d.free[key] || { box: 0, pcs: 0 };
      cur[k === 'fbox' ? 'box' : 'pcs'] = Math.max(0, Math.floor(+el.value || 0));
      d.free[key] = cur; el.classList.toggle('has', !!(+el.value)); el.classList.remove('auto');
      document.getElementById('freeList').innerHTML = freeListHTML();
      vPackTyped('F:' + key);
      return;
    }
    if (k === 'd.amount') {
      d.amount = el.value; d.diffType = '';
      document.getElementById('diffBox').innerHTML = diffBoxHTML();
      document.getElementById('saveBtn').disabled = !canSave();
      return;
    }
    if (k === 'a.inv') { ad.inv = el.value; return; }
    if (k === 'a.value') { ad.value = el.value; return; }
    if (k === 'bq') { ui.bq = el.value; clearTimeout(A._t); A._t = setTimeout(function () { var pos = el.selectionStart; render(); var n = app.querySelector('[data-in="bq"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250); return; }
    if (k === 'mq') { ui.mq = el.value; clearTimeout(A._t); A._t = setTimeout(function () { var pos = el.selectionStart; render(); var n = app.querySelector('[data-in="mq"]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 300); return; }
  });
  document.addEventListener('change', function (e) {
    if (e.target.getAttribute('data-sv') || SCH.onChange(e.target) || SCH.teamChange(e.target) || ACH.onChange(e.target)) return;
    var el = e.target, k = el.getAttribute('data-in'), arg = el.getAttribute('data-arg');
    if (k === 'schQ') return;
    if (k) {
      if (k === 'd.date') { if (el.value) { ui.draft.date = el.value; if (!Object.keys(ui.draft.free).length) ui.draft.fYM = ymOf(el.value); } return; }
      if (k === 'a.date') { if (el.value) ui.adraft.date = el.value; return; }
      if (k === 'uM' || k === 'uY') { var q = ui.ym.split('-'); if (k === 'uM') q[1] = pad(+el.value); else q[0] = el.value; ui.ym = q[0] + '-' + q[1]; render(); return; }
      if (k === 'fM' || k === 'fY') { var fp = ui.draft.fYM.split('-'); if (k === 'fM') fp[1] = pad(+el.value); else fp[0] = el.value; ui.draft.fYM = fp[0] + '-' + fp[1]; render(); return; }
      if (k === 'bss') { ui.bss = el.value; render(); return; }
      if (k === 'role') { DB.role = el.value; save(); ui.screen = isASM() ? 'adash' : 'dash'; ui.draft = ui.adraft = null; render(); toast(isASM() ? 'Now: ' + DB.role : 'Now: Company'); return; }
      return;
    }
    var c = el.getAttribute('data-ch');
    if (c) {
      var x = distById(arg), s = ssById(arg), p = prod(arg), v = el.value.trim();
      if (c === 'dName' && v) x.name = v;
      if (c === 'dTerr') x.territory = v;
      if (c === 'dSS') x.ssId = v;
      if (c === 'dTse') { x.tse = v; var ch = SCH.chainOfTse(v); if (ch.asm) { x.asm = ch.asm; save(); render(); toast('Saved. ASM set to ' + ch.asm + ' (from the TSE\'s TSM)'); return; } }
      if (c === 'dCode') x.code = v;
      if (c === 'dAsm') x.asm = v;
      if (c === 'dActive') x.active = el.checked;
      if (c === 'sName' && v) s.name = v.toUpperCase();
      if (c === 'sArea') s.area = v;
      if (c === 'sActive') s.active = el.checked;
      if (c === 'pName' && v) p.name = v.toUpperCase();
      if (c === 'pRate' && +v >= 0) p.rate = +v;
      if (c === 'pPcs' && +v > 0) p.pcs = +v;
      if (c === 'pMrp') p.mrp = +v || null;
      if (c === 'pVar') p.variants = v.split(',').map(function (x) { return x.trim().toUpperCase(); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
      if (c === 'pActive') p.active = el.checked;
      save(); toast('Saved');
      return;
    }
    if (el.id === 'imgFile' && el.files[0]) {
      var file = el.files[0], fr0 = new FileReader();
      fr0.onload = function () {
        var im = new Image();
        im.onload = function () {
          var mx = 1400, sc = Math.min(1, mx / Math.max(im.width, im.height)), cv = document.createElement('canvas');
          cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          ui.draft.img = cv.toDataURL('image/jpeg', 0.72); ui.draft.imgChanged = true; render();
        };
        im.onerror = function () { toast('Could not read that photo'); };
        im.src = fr0.result;
      };
      fr0.readAsDataURL(file);
      el.value = '';
      return;
    }
    if (el.id === 'importFile' && el.files[0]) {
      var fr = new FileReader(), fname = el.files[0].name;
      fr.onload = function () {
        try {
          var res = readExcel(XLSX.read(new Uint8Array(fr.result), { type: 'array' }));
          var afterMasters = function () {
            if (!res.bills.length) return;
            var ym = res.ym || ymOf(res.bills[0].date), have = billsIn(ym).length;
            var off = res.bills.filter(function (b) { return ymOf(b.date) !== ym; });
            var ids = {}; res.bills.forEach(function (b) { ids[nrm(b.inv) + '|' + b.distId + '|' + b.date] = 1; });
            confirmBox('Also bring in the bills?', 'The file has <b>' + res.bills.length + ' bills</b> (' + ymLong(ym) + ', ' + rs(sum(res.bills, function (b) { return b.amount; })) + ').' + (have ? ' The ' + have + ' Company bills already in the app for ' + ymLong(ym) + ' will be replaced.' : '') +
              (off.length ? '<br><br><b>' + off.length + ' bill(s) have a date outside ' + ymLong(ym) + '</b> (' + off.slice(0, 3).map(function (b) { return esc(b.inv) + ' ' + dLabel(b.date); }).join(', ') + '). They keep that date, so they show in that month.' : '') +
              '<br><br>Differences between cases x price and the bill come in as "Not labelled".', 'Bring in bills', function () {
              DB.bills = DB.bills.filter(function (b) { return ymOf(b.date) !== ym && !ids[nrm(b.inv) + '|' + b.distId + '|' + b.date]; }).concat(res.bills); ui.ym = ym; save(); render(); toast(res.bills.length + ' bills imported');
            });
          };
          confirmBox('Import masters?', 'From ' + esc(fname) + ': <b>' + res.prods.length + ' packs</b>, <b>' + res.ss.length + ' S.S.</b> and <b>' + res.dists.length + ' distributors</b>. The lists in the app will be replaced. Saved bills keep their own prices.', 'Import', function () {
            DB.products = res.prods; DB.ss = res.ss; DB.dists = res.dists; res.dists.forEach(function (x) { if (x.asm && DB.asms.indexOf(x.asm) < 0) DB.asms.push(x.asm); }); DB.mastersFrom = fname + ' (' + dLabel(todayISO()) + ')'; save(); render(); toast('Masters imported');
            setTimeout(afterMasters, 50);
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
          if (!d2 || d2.v !== 1 || !d2.bills || !d2.dists) throw new Error('not a backup file of this app');
          confirmBox('Restore this backup?', 'It has ' + d2.bills.length + ' Company bills and ' + (d2.abills || []).length + ' ASM bills. Everything on this device now will be replaced by it.', 'Restore', function () { DB = d2; DB.abills = DB.abills || []; save(); ui.screen = isASM() ? 'adash' : 'dash'; render(); toast('Backup restored'); }, true);
        } catch (err) { toast('Could not read that file: ' + err.message); }
      };
      r.readAsText(el.files[0]);
      el.value = '';
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('input.num')) {
      // Enter moves to the next number box, like Excel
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
    if (ui.modal) {
      var single = ui.modal.ok === ui.modal.cancel;
      h += '<div class="ov"><div class="modal' + (ui.modal.wide ? ' wide' : '') + '"><h3>' + esc(ui.modal.title) + '</h3><div class="mt">' + ui.modal.text + '</div><div class="mb">' +
        (single ? '' : '<button class="btn" data-act="modalCancel">' + esc(ui.modal.cancel || 'Cancel') + '</button>') +
        '<button class="btn ' + (ui.modal.danger ? 'p dz' : 'p') + '" data-act="modalOk">' + esc(ui.modal.ok) + '</button></div></div></div>';
    }
    if (ui.toast) h += '<div class="toast">' + esc(ui.toast) + '</div>';
    layer.innerHTML = h;
  }

  // Android back button: one step back; on the home screen ask before closing
  if (IS_PHONE && CAP.Plugins.App) {
    CAP.Plugins.App.addListener('backButton', function () {
      if (ui.modal) { A.modalCancel(); return; }
      if (ui.screen === 'new') {
        if (ui.step === 'amount') { A.toFree(); return; }
        if (ui.step === 'free') { ui.step = 'cases'; render(); return; }
        if (ui.step === 'cases') { A.toHead(); return; }
        if (ui.step === 'saved') { A.go('dash'); return; }
        A.cancelBill(); return;
      }
      if (ui.screen === 'anew') { A.cancelA(); return; }
      var home = isASM() ? 'adash' : 'dash';
      if (ui.screen !== home) { A.go(home); return; }
      confirmBox('Close the app?', 'Your saved bills stay on this phone.', 'Close', function () { CAP.Plugins.App.exitApp(); });
    });
  }

  // Scheme and coupon (scheme.js)
  var SCH = window.CuteeScheme({
    DB: function () { return DB; }, ui: ui, esc: esc, fmt: fmt, uid: uid, prod: prod, ssById: ssById, isASM: isASM, ymLong: ymLong, monthYearSelect: monthYearSelect, chip: chip,
    render: render, save: save, toast: toast, confirm: confirmBox, saveWorkbook: saveWorkbook, tableSheet: tableSheet
  });
  var ACH = window.CuteeAchieve({
    DB: function () { return DB; }, ui: ui, esc: esc, fmt: fmt, rs: rs, kpis: kpis, chip: chip, ssById: ssById, isASM: isASM, ymLong: ymLong, ymOf: ymOf, billsIn: billsIn, fullValue: fullValue, chainOfTse: SCH.chainOfTse,
    render: render, save: save, toast: toast, confirm: confirmBox, saveWorkbook: saveWorkbook, tableSheet: tableSheet
  });
  var aa = ACH.actions(); Object.keys(aa).forEach(function (k) { A[k] = aa[k]; });
  var sa = SCH.actions(), ta = SCH.teamActions(); Object.keys(sa).forEach(function (k) { A[k] = sa[k]; }); Object.keys(ta).forEach(function (k) { A[k] = ta[k]; });

  // for tests
  window.__invoice = { SCH: SCH, ACH: ACH, DB: function () { return DB; }, buildMonthExcel: buildMonthExcel, buildCmpExcel: buildCmpExcel, readExcel: readExcel, match: match, monthData: monthData, sampleBills: sampleBills, parseAmt: parseAmt, ui: ui, A: A, render: render };

  render();
})();
