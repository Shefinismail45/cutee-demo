/* Cutee Stock - TEST BUILD (dummy data, everything is saved on this phone only).
   Screens: role -> name -> confirm -> PIN -> home -> photo -> entry -> review -> done.
   Plain JavaScript, no framework, so it is easy to read and change. */
(function () {
  'use strict';

  // ---------- Capacitor plugins (only present inside the Android app) ----------
  var CAP = window.Capacitor;
  var NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
  // registerPlugin connects to the native plugins directly (more reliable than Capacitor.Plugins).
  var P = {};
  if (NATIVE && CAP.registerPlugin) ['App', 'Camera', 'Geolocation', 'Filesystem', 'Share'].forEach(function (n) { P[n] = CAP.registerPlugin(n); });
  else P = (CAP && CAP.Plugins) || {};

  // ---------- small helpers ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(x) { var n = parseInt(x, 10); return isNaN(n) || n < 0 ? 0 : n; }
  function rs(x) {
    var s = (Math.round(x * 100) / 100).toFixed(2).split('.');
    var w = s[0], last3 = w.slice(-3), rest = w.slice(0, -3);
    if (rest) rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',';
    return '\u20B9' + rest + last3 + '.' + s[1];
  }
  function qtyText(pcs, per) { var c = Math.floor(pcs / per), p = pcs % per; return c + ' cs' + (p ? ' ' + p + ' pcs' : ''); }
  function stamp(d) {
    d = d || new Date();
    var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
    var h = d.getHours(), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return ('0' + d.getDate()).slice(-2) + '-' + m + '-' + d.getFullYear() + ', ' + h + ':' + ('0' + d.getMinutes()).slice(-2) + ' ' + ap;
  }
  function monthKey() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
  function distanceM(a, b) {
    var R = 6371000, toR = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return Math.round(2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)));
  }
  var APPV = window.APP_VERSION || 'dev';
  var FAR_M = 100; // more than this from the saved location = flagged (never blocked)

  // ---------- saved data (on this phone) ----------
  var KEY = 'cutee_stock_test_v1';
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  var DB = load();
  function distInfo(name) {
    var d = DISTS.filter(function (x) { return x.name === name; })[0] || {}, i = DIST_INFO[name] || {}, f = (DB.fix || {})[name] || {};
    return { place: d.place || '', addr: f.addr || i.addr || '', contact: f.contact || d.contact || '', phone: f.phone || d.phone || '', gstin: i.gstin || '', fixedBy: f.by };
  }
  function pendingFix(name) { return (DB.fixreq || []).filter(function (r) { return r.dist === name && r.status === 'Pending'; })[0] || null; }
  DB.pins = DB.pins || {};       // user name -> PIN
  DB.entries = DB.entries || {}; // "month|count|distributor" -> entry
  DB.homes = DB.homes || {};     // distributor -> APPROVED location {lat,lng,approvedBy}
  DB.proposed = DB.proposed || {}; // distributor -> list of proposed locations (from photos), waiting for ASM approval
  Object.keys(DB.homes).forEach(function (k) { // older test versions saved the first photo as the location: turn those into proposals
    var h = DB.homes[k]; if (!h.approvedBy) { (DB.proposed[k] = DB.proposed[k] || []).push(h); delete DB.homes[k]; }
  });
  DB.seq = DB.seq || 456;
  DB.dpins = DB.dpins || {};   // distributor phone -> PIN
  DB.dstmts = DB.dstmts || {}; // "month|count|distributor" -> distributor's own statement
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(DB)); }
    catch (e) { // phone storage full: drop old photos and try again
      Object.keys(DB.entries).forEach(function (k) { if (DB.entries[k].status === 'Verified') DB.entries[k].photo = ''; });
      try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e2) { toast('Phone storage is full. Use Menu > Reset demo data.'); }
    }
  }

  // ---------- screen state (not saved) ----------
  var S = { side: null, screen: 'start', dphone: '', dcode: '', dwho: '', agree: false, sbReason: '', role: 'TSE', q: '', user: DB.lastUser || null, pin: '', pin2: null,
    count: 'Month-end', dq: '', dist: null, tab: 'mine', mode: 'edit', draft: null, menu: false, dialog: null, doneKind: '' };
  function user() { return USERS.filter(function (u) { return u.name === S.user; })[0] || null; }
  function entryKey(dist, count) { return monthKey() + '|' + (count || S.count) + '|' + dist; }
  function entryOf(dist, count) { return DB.entries[entryKey(dist, count)] || null; }
  function locAway(g) { var h = g && DB.homes[S.dist]; return h ? Math.round(distanceM(h, g)) : null; }
  function needLocCheck(g) { if (!g) return false; var a = locAway(g); return a == null || a > FAR_M; }
  function othersCount() { var e = entryOf(S.dist); return S.mode !== 'edit' || !!(e && e.by && e.by !== user().name); }
  function isTSM() { var u = user(); return !!u && u.pos === 'TSM'; }
  function isViewer() { var u = user(); return !!u && (u.pos === 'ASM' || u.pos === 'RSM'); }
  function myDists() {
    var u = user(); if (!u) return [];
    return DISTS.filter(function (d) { return isViewer() ? true : u.pos === 'TSM' ? d.tsm === u.name : d.tse === u.name; });
  }
  function go(screen, extra) { S.screen = screen; S.menu = false; S.dialog = null; if (extra) Object.keys(extra).forEach(function (k) { S[k] = extra[k]; }); render(); window.scrollTo(0, 0); }

  var toastTimer;
  function toast(msg) {
    var t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.style.display = 'block'; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.style.display = 'none'; }, 3500);
  }

  // ---------- totals for an entry ----------
  function totals(d) {
    var total = 0, mismatch = false, rows = [];
    PACKS.forEach(function (pk, i) {
      var q = d.qty[i] || {}, packTyped = (q.c || '') !== '' || (q.p || '') !== '';
      var packPcs = num(q.c) * pk[2] + num(q.p), vPcs = 0, vTyped = false, vrows = [];
      if (d.vopen[i] && pk[3]) pk[3].forEach(function (vn, j) {
        var v = d.vqty[i + '-' + j] || {}; var pcs = num(v.c) * pk[2] + num(v.p);
        if ((v.c || '') !== '' || (v.p || '') !== '') vTyped = true;
        vPcs += pcs; if (pcs) vrows.push({ name: vn, pcs: pcs });
      });
      var eff = packTyped ? packPcs : vPcs;
      var mm = !!(d.vopen[i] && packTyped && vTyped && vPcs !== packPcs);
      if (mm) mismatch = true;
      var val = eff / pk[2] * pk[1]; total += val;
      rows.push({ i: i, eff: eff, mm: mm, val: val, vrows: vrows, packPcs: packPcs, vPcs: vPcs });
    });
    return { total: total, mismatch: mismatch, rows: rows };
  }

  // ---------- titles and back button ----------
  function titles() {
    var u = user() || { name: '', pos: '' };
    switch (S.screen) {
      case 'start': return ['', ''];
      case 'dphone': return ['Cutee Distributor', 'Sign in'];
      case 'dcode': return ['Cutee Distributor', 'First login'];
      case 'dconfirm': return ['Cutee Distributor', 'Check your details'];
      case 'dpin': return ['Cutee Distributor', duser() ? duser().dist : ''];
      case 'dhome': return [duser().dist, 'Stock statements'];
      case 'dphoto': return [S.count + ' stock', 'Step 1 of 3 \u00B7 Godown photo'];
      case 'dentry': return [S.count + ' stock', 'Step 2 of 3 \u00B7 Your count'];
      case 'dreview': return [S.count + ' stock', S.mode === 'edit' ? 'Step 3 of 3 \u00B7 Review' : 'Statement'];
      case 'ddone': return [S.doneKind === 'shared' ? 'Share' : 'Submitted', duser() ? duser().dist : ''];
      case 'dstmt': return [S.dist, 'Distributor statement'];
      case 'locs': return ['Locations to approve', user() ? user().name : ''];
      case 'admin': return ['Admin (test)', 'Distributor detail corrections'];
      case 'role': return ['Cutee Stock', 'Sign in'];
      case 'login': return ['Cutee Stock', 'Sign in as ' + S.role];
      case 'confirm': return ['Cutee Stock', 'Check your details'];
      case 'pin': return ['Cutee Stock', u.name];
      case 'home': return ['Distributor stock', u.name + ' \u00B7 ' + u.pos];
      case 'photo': return [S.dist, 'Step 1 of 3 \u00B7 Photo'];
      case 'entry': return [S.dist, 'Step 2 of 3 \u00B7 ' + S.count + ' stock'];
      case 'review': return [S.dist, S.mode === 'edit' ? 'Step 3 of 3 \u00B7 Review' : S.mode === 'verify' ? 'Verify entry' : 'Entry'];
      case 'done': return [S.doneKind === 'shared' ? 'Share' : 'Sent', S.dist];
    }
    return ['Cutee Stock', ''];
  }
  function backTarget() {
    switch (S.screen) {
      case 'role': return 'start';
      case 'dphone': return 'start';
      case 'dcode': return 'dphone';
      case 'dconfirm': return 'dphone';
      case 'dpin': return DB.dpins[S.dphone] ? 'start' : 'dphone';
      case 'dhome': return null;
      case 'dphoto': return 'dhome';
      case 'dentry': return 'dphoto';
      case 'dreview': return S.mode === 'edit' ? 'dentry' : 'dhome';
      case 'ddone': return 'dhome';
      case 'dstmt': return 'home';
      case 'locs': return 'home';
      case 'admin': return 'start';
      case 'login': return 'role';
      case 'confirm': return 'login';
      case 'pin': return DB.pins[S.user] ? 'start' : 'login';
      case 'photo': return 'home';
      case 'entry': return 'photo';
      case 'review': return S.mode === 'edit' ? 'entry' : 'home';
      case 'done': return 'home';
    }
    return null;
  }
  function pendingLocs() {
    var u = user(); if (!u) return [];
    return Object.keys(DB.proposed).filter(function (d) {
      if (DB.homes[d] || !DB.proposed[d].length) return false;
      var dd = DISTS.filter(function (x) { return x.name === d; })[0], du = DIST_USERS.filter(function (x) { return x.dist === d; })[0];
      return u.pos !== 'ASM' || !!dd || (du && du.asm === u.name);
    });
  }
  function scAdmin() {
    var req = DB.fixreq || [], pend = req.filter(function (r) { return r.status === 'Pending'; });
    var h = '<div class="note n-blue">Test only. In the real app this is the admin page on the PC. Corrections from executives wait here. The app shows the old details until you approve.</div>';
    if (!pend.length) h += '<div class="card muted">No corrections waiting. Test: log in as an executive, open a distributor, tap "Suggest a correction".</div>';
    req.forEach(function (r, i) {
      if (r.status !== 'Pending') return;
      var cur = distInfo(r.dist), row = function (lbl, k) { var ch = (r[k] || '') !== (cur[k] || ''); return '<div class="kv"><span>' + lbl + '</span><span style="text-align:right">' + (ch ? '<s class="small">' + esc(cur[k] || '-') + '</s><br><b style="color:#17602B">' + esc(r[k] || '-') + '</b>' : esc(cur[k] || '-')) + '</span></div>'; };
      h += '<div class="card"><b>' + esc(r.dist) + '</b><div class="small">From ' + esc(r.by) + ' \u00B7 ' + esc(r.when) + '</div>' + row('Address', 'addr') + row('Contact person', 'contact') + row('Phone', 'phone') +
        (r.note ? '<div class="small">Note: ' + esc(r.note) + '</div>' : '') +
        '<div class="btnrow" style="margin-top:8px"><button class="btn ghost" data-act="fixno" data-i="' + i + '">Reject</button><button class="btn green" data-act="fixyes" data-i="' + i + '">Approve</button></div></div>';
    });
    var done = req.filter(function (r) { return r.status !== 'Pending'; }).slice(-5).reverse();
    if (done.length) h += '<label>Recent decisions</label>' + done.map(function (r) { return '<div class="card small">' + esc(r.dist) + ': ' + esc(r.status) + ' (' + esc(r.decided || '') + ')</div>'; }).join('');
    return h;
  }
  function scLocs() {
    var list = pendingLocs();
    var h = '<div class="note n-blue">These places were photographed at distributors that have no approved location yet. Approve only if you know this is the distributor\'s shop or godown.</div>';
    if (!list.length) h += '<div class="card muted">Nothing to approve.</div>';
    list.forEach(function (d) {
      DB.proposed[d].slice().reverse().forEach(function (p, j) {
        var idx = DB.proposed[d].length - 1 - j;
        h += '<div class="card" style="display:flex;flex-direction:column;gap:6px"><div class="n" style="font-weight:600">' + esc(d) + '</div>' +
          '<div class="small">GPS ' + p.lat.toFixed(5) + ', ' + p.lng.toFixed(5) + (p.acc ? ' (\u00B1' + Math.round(p.acc) + ' m)' : '') + '<br>Photo by ' + esc(p.by || '-') + ', ' + esc(p.when || '') + '</div>' +
          '<button class="btn green" style="height:44px;font-size:14px" data-act="approveloc" data-v="' + esc(d) + '" data-i="' + idx + '">Approve as ' + esc(d) + ' location</button></div>';
      });
    });
    return h;
  }
  function askExit() {
    S.menu = false;
    S.dialog = { title: 'Close the app?', body: 'Your entries are saved on this phone.', no: 'No, stay', yes: 'Yes, close',
      onyes: function () { S.dialog = null; render(); if (P.App) P.App.exitApp(); } };
    render();
  }
  function goBack() {
    if (S.dialog) { S.dialog = null; render(); return true; }
    if (S.menu) { S.menu = false; render(); return true; }
    var b = backTarget(); if (b) { go(b); return true; }
    return false;
  }

  // ---------- screens ----------
  function scRole() {
    return '<h1>Choose your position</h1><div class="muted">The name list on the next screen shows only people in this position.</div>' +
      '<div class="grid2">' + ROLES.map(function (r) { return '<button class="role" data-act="role" data-v="' + r[0] + '"><b>' + r[0] + '</b><span>' + r[1] + '</span></button>'; }).join('') + '</div>' +
      '<div class="note n-warn">TEST BUILD with dummy data. Everything is saved on this phone only.</div>';
  }
  function nameMatches() {
    var q = S.q.trim().toLowerCase(); if (!q) return '';
    var m = USERS.filter(function (u) { return u.pos === S.role && u.name.toLowerCase().indexOf(q) >= 0; });
    if (!m.length) return '<div class="note n-red">No ' + esc(S.role) + ' with this name. Check the spelling, or ask your manager to add you in FieldAssist.</div>';
    return '<div class="sug">' + m.map(function (u) { return '<button data-act="pickuser" data-v="' + esc(u.name) + '"><span>' + esc(u.name) + '</span><span class="small">' + u.pos + '</span></button>'; }).join('') + '</div>';
  }
  function scLogin() {
    return '<h1>Enter your name</h1><div class="muted">Start typing. Names appear as you type.</div>' +
      '<div class="search"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#777" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="q" type="search" autocomplete="off" placeholder="Type your name" value="' + esc(S.q) + '"></div>' +
      '<div id="matches">' + nameMatches() + '</div>';
  }
  function scConfirm() {
    var u = user();
    return '<h1>Is this you?</h1><div class="card">' +
      '<div class="kv"><span>Name</span><span>' + esc(u.name) + '</span></div>' +
      '<div class="kv"><span>Position</span><span>' + u.pos + '</span></div>' +
      '<div class="kv"><span>Manager</span><span>' + esc(u.mgr) + '</span></div>' +
      '<div class="kv"><span>Territory</span><span>' + esc(u.terr) + '</span></div></div>' +
      '<!--FOOT--><button class="btn" data-act="confirmyes">Yes, this is me</button><!--/FOOT-->' +
      '<button class="btn ghost" data-act="back">No, go back</button>' +
      '<div class="small">Details come from FieldAssist. Wrong details? Your manager corrects them there.</div>';
  }
  function scPin() {
    var has = !!DB.pins[S.user];
    var title = has ? 'Welcome back, ' + esc(S.user.split(' (')[0]) : S.pin2 === null ? 'Set a 4-digit PIN' : 'Type the PIN again';
    var help = has ? 'Enter your PIN to open the app.' : 'First time only. You will use this PIN every time you open the app.';
    var dots = [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < S.pin.length ? 'f' : '') + '"></i>'; }).join('');
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Del'].map(function (k) { return '<button class="' + (k.length > 1 ? 'k2' : '') + '" data-act="key" data-v="' + k + '">' + k + '</button>'; }).join('');
    return '<h1 style="text-align:center">' + title + '</h1><div class="muted" style="text-align:center">' + help + '</div><div class="pin">' + dots + '</div><div class="keys">' + keys + '</div>' +
      (has ? '<button class="btn ghost" data-act="notme" style="margin-top:8px">Not you? Sign in as someone else</button>' : '');
  }
  function statusChip(st) {
    var c = st === 'Verified' ? 'c-ok' : st === 'Sent to verify' ? 'c-sent' : 'c-none';
    return '<span class="chip ' + c + '">' + (st || 'Not counted') + '</span>';
  }
  function scHome() {
    var h = '';
    if (isTSM()) {
      var pend = pendingForTSM();
      h += '<div class="tabs"><button class="' + (S.tab === 'mine' ? 'on' : '') + '" data-act="tab" data-v="mine">My counts</button><button class="' + (S.tab === 'verify' ? 'on' : '') + '" data-act="tab" data-v="verify">To verify (' + pend.filter(function (p) { return p.e.status === 'Sent to verify'; }).length + ')</button></div>';
    }
    var u0 = user();
    if (u0.pos === 'ASM') {
      var ds0 = asmStmts();
      h += '<div class="tabs"><button class="' + (S.tab === 'mine' ? 'on' : '') + '" data-act="tab" data-v="mine">Team counts</button><button class="' + (S.tab === 'dist' ? 'on' : '') + '" data-act="tab" data-v="dist">Distributor statements (' + ds0.filter(function (x) { return x.st.status === 'Submitted'; }).length + ')</button></div>';
      if (S.tab === 'dist') {
        h += '<div class="note n-blue">Stock statements typed by distributors in their own app. Verify, or send back with a reason.</div>';
        var all = myDists(), got = {};
        ds0.forEach(function (x) { if (x.count === S.count) got[x.dist] = x.st.status; });
        var nVer = all.filter(function (d) { return got[d.name] === 'Verified'; }).length, nSub = all.filter(function (d) { return got[d.name] && got[d.name] !== 'Verified'; }).length;
        h += '<div class="seg"><button class="' + (S.count === 'Mid-month' ? 'on' : '') + '" data-act="count" data-v="Mid-month">Mid-month</button><button class="' + (S.count === 'Month-end' ? 'on' : '') + '" data-act="count" data-v="Month-end">Month-end</button></div>';
        h += progressCard('Distributor statements, ' + S.count, nVer, all.length,
          '<span class="dot" style="background:#17602B"></span>Verified ' + nVer + ' &nbsp; <span class="dot" style="background:#244C9A"></span>To verify ' + nSub + ' &nbsp; <span class="dot" style="background:#B9B1AA"></span>Not sent ' + (all.length - nVer - nSub), 'see the list below.');
        var miss = all.filter(function (d) { return !got[d.name]; });
        if (miss.length) {
          h += '<label>Not sent yet (' + miss.length + ')</label>';
          miss.forEach(function (d) {
            var du = DIST_USERS.filter(function (x) { return x.dist === d.name; })[0];
            h += '<div class="row" style="cursor:default"><span class="grow"><span class="n">' + esc(d.name) + '</span><span class="s">' + esc(d.place) + ' \u00B7 ' + esc(d.tse) + (du ? ' \u00B7 +91 ' + esc(du.phone) : '') + '</span></span><span class="chip c-none">' + (du ? 'Not sent' : 'No app login') + '</span></div>';
          });
        }
        if (ds0.length) h += '<label>Sent by distributors</label>';
        ds0.forEach(function (x) { h += '<button class="row" data-act="openstmt" data-v="' + esc(x.key) + '"><span class="grow"><span class="n">' + esc(x.dist) + '</span><span class="s">' + esc(x.count) + ' \u00B7 ' + esc(x.st.who) + ' \u00B7 ' + esc(x.st.when) + '</span></span>' + dchip(x.st.status) + '</button>'; });
        return h;
      }
    }
    if (isViewer() && S.tab === 'mine') h += '<div class="note n-blue">Team counts: see every count from your TSEs and TSMs and share verified PDFs. If a TSM is vacant or away, you can verify a TSE count yourself.</div>';
    if (isTSM() && S.tab === 'verify') {
      var list = pendingForTSM();
      h += '<div class="muted">Counts sent by your TSEs. You can edit before verifying. After you verify, the entry is locked.</div>';
      if (!list.length) h += '<div class="card muted">Nothing to verify yet. Log in as a TSE (Menu &gt; Log out), make a count and send it to verify.</div>';
      list.forEach(function (p) {
        h += '<button class="row" data-act="openverify" data-v="' + esc(p.dist) + '" data-c="' + esc(p.count) + '"><span class="grow"><span class="n">' + esc(p.dist) + '</span><span class="s">' + esc(p.count) + ' \u00B7 ' + esc(p.e.by) + ' \u00B7 ' + esc(p.e.when) + '</span></span>' + statusChip(p.e.status) + '</button>';
      });
      return h;
    }
    h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div style="font-size:13px;font-weight:600;color:#444">Which count?</div><div class="seg">' +
      '<button class="' + (S.count === 'Mid-month' ? 'on' : '') + '" data-act="count" data-v="Mid-month">Mid-month</button>' +
      '<button class="' + (S.count === 'Month-end' ? 'on' : '') + '" data-act="count" data-v="Month-end">Month-end</button></div>' +
      '<div class="small">Date and time are stamped automatically when you send: ' + stamp() + '</div></div>';
    var ds = myDists(), nV = 0, nS = 0;
    ds.forEach(function (d) { var e = entryOf(d.name); if (e && e.status === 'Verified') nV++; else if (e) nS++; });
    h += progressCard(S.count + ' count, ' + new Date().toLocaleString('en-IN', { month: 'short' }), nV, ds.length,
      '<span class="dot" style="background:#17602B"></span>Verified ' + nV + ' &nbsp; <span class="dot" style="background:#244C9A"></span>Waiting to verify ' + nS + ' &nbsp; <span class="dot" style="background:#B9B1AA"></span>Not counted ' + (ds.length - nV - nS)) + filterSeg();
    h += '<label for="dq">Your distributors (' + ds.length + ')</label><div class="search"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#777" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="dq" type="search" placeholder="Search distributor or place" value="' + esc(S.dq) + '"></div><div id="dlist" style="display:flex;flex-direction:column;gap:8px">' + distRows() + '</div>';
    return h;
  }
  function progressCard(title, done, total, parts, hint) {
    var pct = total ? Math.round(done * 100 / total) : 0, left = total - done;
    return '<div class="card prog"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b style="font-size:15px">' + title + '</b><b style="font-size:20px;color:var(--c)">' + done + ' / ' + total + '</b></div>' +
      '<div class="pbar"><div style="width:' + pct + '%"></div></div>' +
      '<div class="small">' + parts + '</div>' +
      (left ? '<div class="note n-warn" style="margin:0">' + left + ' still to do: ' + (hint || 'tap "Not done" to see them.') + '</div>' : '<div class="note n-green" style="margin:0">All done for this count.</div>') + '</div>';
  }
  function filterSeg() {
    var f = S.dfilter || 'all';
    return '<div class="seg"><button class="' + (f === 'todo' ? 'on' : '') + '" data-act="dfilter" data-v="todo">Not done</button><button class="' + (f === 'all' ? 'on' : '') + '" data-act="dfilter" data-v="all">All</button><button class="' + (f === 'done' ? 'on' : '') + '" data-act="dfilter" data-v="done">Done</button></div>';
  }
  function distRows() {
    var q = S.dq.trim().toLowerCase();
    var f = S.dfilter || 'all', rank = function (d) { var e = entryOf(d.name); return !e ? 0 : e.status === 'Verified' ? 2 : 1; };
    return myDists().filter(function (d) { return !q || (d.name + ' ' + d.place).toLowerCase().indexOf(q) >= 0; })
      .filter(function (d) { var r = rank(d); return f === 'all' || (f === 'todo' ? r < 2 : r === 2); })
      .sort(function (a, b) { return rank(a) - rank(b); }).map(function (d) {
      var e = entryOf(d.name);
      return '<button class="row" data-act="opendist" data-v="' + esc(d.name) + '"><span class="grow"><span class="n">' + esc(d.name) + '</span><span class="s">' + esc(d.place) + ' \u00B7 ' + esc(d.tse) + '</span></span>' + statusChip(e && e.status) + '</button>';
    }).join('') || '<div class="muted">No distributor matches.</div>';
  }
  function pendingForTSM() {
    var u = user(), out = [], mk = monthKey() + '|';
    Object.keys(DB.entries).forEach(function (k) {
      if (k.indexOf(mk) !== 0) return;
      var parts = k.split('|'), d = DISTS.filter(function (x) { return x.name === parts[2]; })[0], e = DB.entries[k];
      if (d && d.tsm === u.name && e.by !== u.name) out.push({ dist: parts[2], count: parts[1], e: e });
    });
    return out;
  }
  function contactCard(name) {
    var d = distInfo(name), info = d, ph = d.phone || '', pf = pendingFix(name);
    var h = '<div class="card contact"><div style="display:flex;justify-content:space-between;gap:8px"><span class="small" style="font-weight:700">DISTRIBUTOR CONTACT</span><span class="small">TEST DATA</span></div>' +
      '<b style="font-size:16px">' + esc(name) + '</b><div class="small">' + esc(info.addr || d.place || '') + '</div>' +
      (d.contact ? '<div>' + esc(d.contact) + (ph ? ' \u00B7 +91 ' + esc(ph.slice(0, 5) + ' ' + ph.slice(5)) : '') + '</div>' : '');
    if (ph) h += '<div class="btnrow"><a class="btn ghost" href="tel:+91' + esc(ph) + '">Call</a><a class="btn ghost" href="https://wa.me/91' + esc(ph) + '">WhatsApp</a></div>';
    else h += '<div class="small">No phone number in the master yet.</div>';
    if (pf) h += '<div class="note n-warn" style="margin:0">Your correction (sent by ' + esc(pf.by) + ', ' + esc(pf.when) + ') is waiting for admin approval. The details above stay as they are until then.</div>';
    else h += '<button class="link" data-act="suggestfix" data-v="' + esc(name) + '">Details wrong? Suggest a correction</button>';
    return h + '</div>';
  }
  function scPhoto() {
    var d = S.draft, img = d.photo ? '<img src="' + d.photo + '" alt="Photo of the distributor">' : '<div>Tap the button below to open the camera.<br><br>Take a photo of the distributor or the godown.</div>';
    var gps = '';
    if (d.gps) {
      gps = '<div class="card gps">GPS: ' + d.gps.lat.toFixed(5) + ', ' + d.gps.lng.toFixed(5) + ' (\u00B1' + Math.round(d.gps.acc) + ' m)<br>' +
        (d.gps.dist == null ? '<span class="far">No approved location for ' + esc(S.dist) + ' yet. Flagged: your ASM will check this place before it is used.</span>' :
          d.gps.dist > FAR_M ? '<span class="far">' + d.gps.dist + ' m from the saved location. Flagged for review (you can still continue).</span>' :
            '<span class="near">' + d.gps.dist + ' m from the saved location. OK.</span>') + '</div>';
    } else if (d.photo) gps = '<div class="note n-warn">' + esc(d.gpsErr || 'Getting location...') + '</div>';
    var hm = DB.homes[S.dist];
    var saved = hm ? '<div class="small">Approved location of ' + esc(S.dist) + ' (approved by ' + esc(hm.approvedBy) + '). Executive and distributor photos are both checked against this one location. More than ' + FAR_M + ' m away = flagged.</div>' :
      '<div class="small">Locations come from the master (FieldAssist or set by the ASM). A photo never sets the location by itself.</div>';
    return (S.screen === 'photo' ? contactCard(S.dist) : '') + '<div class="cam" id="cam">' + img + '</div>' + gps + saved +
      '<button class="btn" data-act="takephoto">' + (d.photo ? 'Retake photo' : 'Open camera') + '</button>' +
      '<div class="small">Photo is required. Only the in-app camera is allowed (no gallery). Location is stamped on the photo.</div>';
  }
  function packHtml(pk, i) {
    var d = S.draft, q = d.qty[i] || {}, vopen = !!d.vopen[i];
    var h = '<div class="pack" id="pk' + i + '"><div class="top"><div><div class="name">' + esc(pk[0]) + '</div><div class="meta">' + rs(pk[1]) + ' / case (GST incl) \u00B7 ' + pk[2] + ' pcs per case</div></div></div>' +
      '<div class="qty"><div><span>Cases</span><input inputmode="numeric" data-q="' + i + '" data-f="c" value="' + esc(q.c || '') + '"></div><div><span>Loose pcs</span><input inputmode="numeric" data-q="' + i + '" data-f="p" value="' + esc(q.p || '') + '"></div></div>' +
      '<div class="val" id="val' + i + '"></div>';
    if (pk[3]) {
      if (!vopen) h += '<button class="vlink" data-act="openvar" data-v="' + i + '">Enter variants (' + pk[3].length + ')</button>';
      else {
        h += '<div class="var"><div class="small">Variants: the total must match the pack count above (or leave the pack count empty).</div>';
        pk[3].forEach(function (vn, j) {
          var v = d.vqty[i + '-' + j] || {};
          h += '<div class="vn">' + esc(vn) + '</div><div class="qty"><div><input inputmode="numeric" aria-label="' + esc(vn) + ' cases" placeholder="cs" data-v-i="' + i + '" data-j="' + j + '" data-f="c" value="' + esc(v.c || '') + '"></div><div><input inputmode="numeric" aria-label="' + esc(vn) + ' pieces" placeholder="pcs" data-v-i="' + i + '" data-j="' + j + '" data-f="p" value="' + esc(v.p || '') + '"></div></div>';
        });
        h += '<div class="mm" id="mm' + i + '"></div></div>';
      }
    }
    return h + '</div>';
  }
  function scEntry() {
    return '<div class="small">Type cases and loose pieces. Leave empty if zero. Value is at P2 price (GST incl).</div>' + PACKS.map(packHtml).join('');
  }
  function footEntry() {
    var t = totals(S.draft);
    return '<div style="flex:1"><div class="small">Total value (GST incl)</div><div style="font-size:18px;font-weight:700" id="tot">' + rs(t.total) + '</div></div>' +
      '<button class="btn' + (t.mismatch ? ' off' : '') + '" id="toreview" style="width:150px" data-act="' + (S.side === 'dist' ? 'dtoreview' : 'toreview') + '">Review</button>';
  }
  function refreshEntryNumbers() {
    var t = totals(S.draft);
    t.rows.forEach(function (r) {
      var v = $('val' + r.i); if (v) v.textContent = r.eff ? qtyText(r.eff, PACKS[r.i][2]) + ' = ' + rs(r.val) : '';
      var m = $('mm' + r.i); if (m) m.textContent = r.mm ? 'Variants add up to ' + qtyText(r.vPcs, PACKS[r.i][2]) + ' but pack count is ' + qtyText(r.packPcs, PACKS[r.i][2]) + '. Fix before review.' : '';
    });
    if ($('tot')) $('tot').textContent = rs(t.total);
    if ($('toreview')) $('toreview').className = 'btn' + (t.mismatch ? ' off' : '');
  }
  function scReview() {
    var d = S.draft, t = totals(d), e = entryOf(S.dist), u = user();
    var h = '<div class="card"><div class="kv"><span>Count</span><span>' + esc(S.count) + '</span></div>' +
      '<div class="kv"><span>Counted by</span><span>' + esc(d.by || u.name) + '</span></div>' +
      '<div class="kv"><span>Date</span><span>' + esc(d.when || stamp()) + '</span></div>' +
      (d.gps ? '<div class="kv"><span>Location</span><span>' + (locAway(d.gps) == null ? 'No approved location (flagged)' : locAway(d.gps) + ' m away' + (locAway(d.gps) > FAR_M ? ' (flagged)' : '')) + '</span></div>' : '') + '</div>';
    var rows = t.rows.filter(function (r) { return r.eff > 0; });
    h += '<div class="card"><table class="rv"><tr><td class="small">Pack</td><td class="small r">Last count</td><td class="small r">This count</td></tr>';
    if (!rows.length) h += '<tr><td colspan="3" class="muted">Nothing entered.</td></tr>';
    rows.forEach(function (r) {
      var pk = PACKS[r.i], last = LAST_COUNT[r.i] || 0;
      h += '<tr><td>' + esc(pk[0]) + r.vrows.map(function (v) { return '<div class="sub">' + esc(v.name) + ': ' + qtyText(v.pcs, pk[2]) + '</div>'; }).join('') + '</td><td class="r sub">' + (last ? qtyText(last, pk[2]) : '-') + '</td><td class="r"><b>' + qtyText(r.eff, pk[2]) + '</b><div class="sub">' + rs(r.val) + '</div></td></tr>';
    });
    h += '<tr><td><b>Total (GST incl)</b></td><td></td><td class="r"><b>' + rs(t.total) + '</b></td></tr></table></div>';
    if (d.photo) h += '<div class="cam" style="height:180px"><img src="' + d.photo + '" alt="Photo"></div>';
    var status = e ? e.status : null;
    if (S.mode === 'edit') {
      if (isTSM() && othersCount() && needLocCheck(d.gps)) h += '<div class="small" style="font-weight:700">Step 1: check the photo is from the distributor\'s place.</div><button class="btn blue" data-act="verifyloc">Verify location</button>';
      h += '<!--FOOT--><button class="btn" data-act="send">' + (isTSM() ? 'Save and verify' : 'Send to verify') + '</button><!--/FOOT--><button class="btn ghost" data-act="back">Back to edit</button>';
    } else if (status === 'Sent to verify') {
      var needL = needLocCheck(d.gps), locBtn = needL ? '<div class="small" style="font-weight:700">Step 1: check the photo is from the distributor\'s place.</div><button class="btn blue" data-act="verifyloc">Verify location</button>' : '';
      if (isTSM() && S.mode === 'verify') h += locBtn + '<button class="btn green' + (needL ? ' off' : '') + '" data-act="verify">Verify and lock</button><button class="btn ghost" data-act="tsmedit">Edit before verifying</button>';
      else if (!isViewer()) h += '<div class="note n-blue">Sent to ' + esc(u.mgr) + ' to verify. You can still edit until it is verified. Share PDF opens after verification.</div><button class="btn ghost" data-act="editsent">Edit entry</button>';
      else if (u.pos === 'ASM') h += '<div class="note n-blue">Waiting for the TSM to verify. If the TSM is vacant, away or cannot verify, you can verify it yourself. You cannot change the numbers.</div>' + locBtn + '<button class="btn green' + (needL ? ' off' : '') + '" data-act="verify">Verify as ASM</button>';
      else h += '<div class="note n-blue">Waiting for the TSM to verify.</div>';
    } else if (status === 'Verified') {
      h += '<div class="note n-green">Verified by ' + esc(e.verifiedBy) + ' on ' + esc(e.verifiedWhen) + '. Locked.</div><button class="btn" data-act="sharepdf">Share PDF</button>';
    }
    if (S.mode !== 'edit') h += contactCard(S.dist);
    return h;
  }

  // Animated success badge: circle pops in, tick draws itself, short rays burst out (in the app colour).
  function doneIcon(shared) {
    var mark = shared ? '<path class="dmark" d="M24 34V15M16.5 22l7.5-7.5 7.5 7.5" pathLength="1"/>'
      : '<path class="dmark" d="M15 25l6.5 6.5L34 18" pathLength="1"/>';
    var rays = '';
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, c = Math.cos(a), sn = Math.sin(a);
      rays += '<line class="dray" x1="' + (48 + 34 * c).toFixed(1) + '" y1="' + (48 + 34 * sn).toFixed(1) + '" x2="' + (48 + 44 * c).toFixed(1) + '" y2="' + (48 + 44 * sn).toFixed(1) + '"/>';
    }
    return '<svg class="donesvg" width="150" height="150" viewBox="0 0 96 96" aria-hidden="true">' + rays +
      '<g transform="translate(24 24)"><circle class="dcircle" cx="24" cy="24" r="24"/>' + mark + '</g></svg>';
  }
  function scDone() {
    var shared = S.doneKind === 'shared';
    return '<div style="text-align:center;padding-top:30px"><div>' + doneIcon(shared) + '</div><h1>' + (shared ? 'PDF ready' : 'Sent for verification') + '</h1>' +
      '<p class="muted">' + (shared ? 'Pick WhatsApp or any app in the share screen.' : 'Your TSM will check it. You can edit until it is verified. Share PDF opens after verification.') + '</p></div>' +
      '<button class="btn" data-act="home">Back to distributors</button>' +
      (!shared ? '<div class="small" style="text-align:center">To test verification on this phone: Menu &gt; Log out, then sign in as the TSM (e.g. Charles T).</div>' : '');
  }

  // ---------- dialogs and menu ----------
  function dialogHtml() {
    if (!S.dialog) return '';
    var d = S.dialog;
    return '<div class="overlay"><div class="dialog" role="dialog"><div class="t">' + d.title + '</div><div class="muted">' + d.body + '</div><div class="btnrow">' +
      '<button class="btn ghost" data-act="dlgno">' + (d.no || 'No, go back') + '</button><button class="btn ' + (d.cls || '') + '" data-act="dlgyes">' + (d.yes || 'Yes') + '</button></div></div></div>';
  }
  function menuHtml() {
    if (!S.menu) return '';
    if (S.side === 'dist') {
      var du = duser();
      return '<div class="drawer"><div class="panel"><div class="head"><b style="font-size:17px">' + esc(du.dist) + '</b><span style="font-size:12px;opacity:.9">' + esc(S.dwho || '') + ' \u00B7 +91 ' + esc(du.phone) + '</span><span style="font-size:12px;opacity:.9">Cutee ASM: ' + esc(du.asm) + '</span></div>' +
        '<button class="item" data-act="menuclose"><b>Stock statements</b><span>Mid-month and month-end counts (this screen)</span></button>' +
        '<button class="item" data-act="dchangepin"><b>Change PIN</b><span>Set a new 4-digit PIN</span></button>' +
        '<button class="item" data-act="sync"><b>Sync now</b><span>Test build: nothing is uploaded</span></button>' +
        '<button class="item" data-act="dhelp"><b>Help</b><span>Call your Cutee ASM</span></button>' +
        '<button class="item" data-act="dlogout"><b style="color:#B52B04">Log out</b><span>Test: switch agency</span></button>' +
        '<button class="item" data-act="reset"><b style="color:#B52B04">Reset demo data</b><span>Clears all PINs, entries and saved locations on this phone</span></button>' +
        '<div style="margin-top:auto;padding:14px 18px" class="small">Test build ' + APPV + ' \u00B7 dummy data</div></div><button class="shade" aria-label="Close menu" data-act="menuclose"></button></div>';
    }
    var u = user();
    return '<div class="drawer"><div class="panel"><div class="head"><b style="font-size:17px">' + esc(u.name) + '</b><span style="font-size:12px;opacity:.9">' + u.pos + ' \u00B7 ' + esc(u.terr) + '</span><span style="font-size:12px;opacity:.9">Manager: ' + esc(u.mgr) + '</span></div>' +
      '<button class="item" data-act="menuclose"><b>Stock entry</b><span>Distributor stock counts (this screen)</span></button>' +
      (u.pos === 'ASM' ? '<button class="item" data-act="locs"><b>Locations to approve (' + pendingLocs().length + ')</b><span>Distributor locations proposed from photos</span></button>' : '') +
      '<button class="item" data-act="changepin"><b>Change PIN</b><span>Set a new 4-digit PIN</span></button>' +
      '<button class="item" data-act="sync"><b>Sync now</b><span>Test build: nothing is uploaded</span></button>' +
      '<button class="item" data-act="logout"><b style="color:#B52B04">Log out</b><span>Test: switch user (try the TSM view)</span></button>' +
      '<button class="item" data-act="reset"><b style="color:#B52B04">Reset demo data</b><span>Clears all PINs, entries and saved locations on this phone</span></button>' +
      '<div style="margin-top:auto;padding:14px 18px" class="small">Test build ' + APPV + ' \u00B7 dummy data</div></div><button class="shade" aria-label="Close menu" data-act="menuclose"></button></div>';
  }


  // ================= START (choose side) =================
  function scStart() {
    return '<div class="start"><img class="cl" src="img/cutee.png" alt="Cutee - the beauty soap"><div class="muted" style="text-align:center">Stock app \u00B7 test version ' + APPV + ' (dummy data)</div>' +
      '<div class="pick"><button style="background:#C62F05" data-act="side" data-v="exec">Executive<span>TSE \u00B7 TSM \u00B7 ASM \u00B7 RSM</span></button>' +
      '<button style="background:#1D4E89" data-act="side" data-v="dist">Distributor<span>Your own stock statement</span></button></div>' +
      '<img class="gl" src="img/goodbuy.png" alt="GoodBuy"><button class="link" data-act="openadmin">Admin (test only)' + ((DB.fixreq || []).some(function (r) { return r.status === 'Pending'; }) ? ' \u00B7 corrections waiting' : '') + '</button></div>';
  }

  // ================= DISTRIBUTOR SIDE (blue) =================
  function duser() { return DIST_USERS.filter(function (d) { return d.phone === S.dphone; })[0] || null; }
  function dKey(count) { return monthKey() + '|' + (count || S.count) + '|' + duser().dist; }
  function dStmt(count) { return DB.dstmts[dKey(count)] || null; }
  function dchip(st) {
    var c = st === 'Verified' ? 'c-ok' : st === 'Submitted' ? 'c-sent' : st === 'Sent back' ? 'c-warn' : 'c-none';
    return '<span class="chip ' + c + '">' + (st || 'Not started') + '</span>';
  }
  function scDPhone() {
    return '<div style="font-size:13px;font-weight:700;color:#1D4E89">DISTRIBUTOR APP</div><h1>Enter your mobile number</h1><div class="muted">Use the number registered with Cutee for your agency.</div>' +
      '<label for="mob">Mobile number</label><div style="display:flex;gap:8px;width:100%"><div style="width:68px;flex-shrink:0;height:56px;display:flex;align-items:center;justify-content:center;border:1.5px solid #C9C4BF;border-radius:12px;background:#fff;font-size:17px">+91</div>' +
      '<input class="txt" style="flex:1 1 auto;width:auto;min-width:0;height:56px;font-size:17px;border-width:1.5px;border-radius:12px" id="mob" type="tel" inputmode="numeric" maxlength="10" placeholder="10-digit number" value="' + esc(S.dphone) + '"></div>' +
      '<div id="moberr"></div><!--FOOT--><button class="btn" data-act="dmobnext">Continue</button><!--/FOOT-->' +
      '<div class="note n-warn">Test numbers: 9000000001 (Amala Agencies), 9000000002 (KP Associates), 9000000003 (Anu Agencies).</div>';
  }
  function scDCode() {
    return '<h1>Enter your setup code</h1><div class="muted">Your Cutee ASM gives you a 6-digit setup code for +91 ' + esc(S.dphone.slice(0, 5) + ' ' + S.dphone.slice(5)) + ', by call, WhatsApp or in person. You need it only at the first login.</div>' +
      '<label for="code">6-digit setup code</label><input class="txt" id="code" type="tel" inputmode="numeric" maxlength="6" style="font-size:22px;letter-spacing:8px;text-align:center" value="' + esc(S.dcode) + '">' +
      '<div id="codeerr"></div><!--FOOT--><button class="btn" data-act="dcodenext">Continue</button><!--/FOOT--><div class="small">No SMS. No code? Ask your Cutee ASM.</div>' +
      '<div class="note n-warn">Test build: the setup code is ' + TEST_SETUP_CODE + '.</div>';
  }
  function scDConfirm() {
    var d = duser(), dd = DISTS.filter(function (x) { return x.name === d.dist; })[0] || {}, info = DIST_INFO[d.dist] || { addr: (dd.place || '') + ' [address as on GM bill]', gstin: '[GSTIN]' };
    return '<h1>Is this your agency?</h1><div class="card"><div class="kv"><span>Agency</span><span>' + esc(d.dist) + '</span></div><div class="kv"><span>Address</span><span>' + esc(info.addr) + '</span></div>' +
      '<div class="kv"><span>GSTIN</span><span>' + esc(info.gstin) + '</span></div><div class="kv"><span>Cutee contact (ASM)</span><span>' + esc(d.asm) + '</span></div></div>' +
      '<label for="who">Your name (person using the app)</label><input class="txt" id="who" placeholder="Type your name" value="' + esc(S.dwho) + '">' +
      '<!--FOOT--><button class="btn" data-act="dconfirmyes">Yes, continue</button><!--/FOOT--><div class="small">Details wrong? Your Cutee ASM corrects them. You cannot edit them here.</div>';
  }
  function scDPin() {
    var has = !!DB.dpins[S.dphone];
    var title = has ? 'Welcome back' : S.pin2 === null ? 'Set a 4-digit PIN' : 'Type the PIN again';
    var help = has ? 'Enter your PIN to open the app.' : 'You will use this PIN every time you open the app. Nobody at Cutee sees it.';
    var dots = [0, 1, 2, 3].map(function (i) { return '<i class="' + (i < S.pin.length ? 'f' : '') + '"></i>'; }).join('');
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Del'].map(function (k) { return '<button class="' + (k.length > 1 ? 'k2' : '') + '" data-act="dkey" data-v="' + k + '">' + k + '</button>'; }).join('');
    return '<h1 style="text-align:center">' + title + '</h1><div class="muted" style="text-align:center">' + help + '</div><div class="pin">' + dots + '</div><div class="keys">' + keys + '</div>' +
      (has ? '<button class="btn ghost" data-act="dforgot" style="margin-top:8px">Forgot PIN?</button>' + (S.dasked ? '<div class="note n-green">Request sent to your Cutee ASM. He will give you a new setup code. (Test build: tap "Forgot PIN" again to reset now.)</div>' : '') : '');
  }
  function scDHome() {
    var h = '<div class="muted">Your own stock count. Cutee compares it with its records.</div>';
    [['Mid-month', 'Stock around the 15th'], ['Month-end', 'Stock on the last day']].forEach(function (c) {
      var st = dStmt(c[0]);
      h += '<button class="row" data-act="dopen" data-v="' + c[0] + '"><span class="grow"><span class="n">' + c[0] + ' count</span><span class="s">' + (st ? esc(st.status === 'Sent back' ? 'Sent back: ' + st.reason : 'Submitted ' + st.when) : c[1]) + '</span></span>' + dchip(st && st.status) + '</button>';
    });
    return h;
  }
  function scDEntry() {
    return '<div class="small">Type cases and loose pieces. Leave empty if zero. Value is at P2 price (GST incl).</div>' + PACKS.map(packHtml).join('');
  }
  function scDReview() {
    var d = S.draft, t = totals(d), st = dStmt(), du = duser();
    var h = '<div class="card"><div class="kv"><span>Count</span><span>' + esc(S.count) + '</span></div><div class="kv"><span>Filled by</span><span>' + esc(d.who || S.dwho || '-') + '</span></div><div class="kv"><span>Date</span><span>' + esc(d.when || stamp()) + '</span></div></div>';
    h += stmtTable(t);
    if (d.photo) h += '<div class="cam" style="height:180px"><img src="' + d.photo + '" alt="Godown photo"></div>';
    if (S.mode === 'edit') {
      h += '<label class="tick"><input type="checkbox" id="agree"' + (S.agree ? ' checked' : '') + '><span>I confirm this is the actual stock in our godown on this date. (This replaces sign and seal.)</span></label>' +
        '<!--FOOT--><button class="btn' + (S.agree ? '' : ' off') + '" id="dsubmit" data-act="dsubmit">Submit to Cutee (ASM)</button><!--/FOOT-->';
    } else if (st && st.status === 'Submitted') {
      h += '<div class="note n-blue">Submitted. Your ASM (' + esc(du.asm) + ') will verify it. You can edit until then. Share PDF opens after verification.</div><button class="btn ghost" data-act="dedit">Edit</button>' +
        '<div class="small">Test: sign in as Executive > ASM > Fazil M > tab "Distributor statements" to verify it.</div>';
    } else if (st && st.status === 'Sent back') {
      h += '<div class="note n-warn">Sent back by the ASM: ' + esc(st.reason) + '. Please correct and submit again.</div><button class="btn" data-act="dedit">Correct it</button>';
    } else if (st && st.status === 'Verified') {
      h += '<div class="note n-green">Verified by ' + esc(st.verifiedBy) + ' on ' + esc(st.verifiedWhen) + '. Locked.</div><button class="btn" data-act="dsharepdf">Share PDF</button>';
    }
    return h;
  }
  function stmtTable(t) {
    var rows = t.rows.filter(function (r) { return r.eff > 0; });
    var h = '<div class="card"><table class="rv"><tr><td class="small">Pack</td><td class="small r">Stock</td></tr>';
    if (!rows.length) h += '<tr><td colspan="2" class="muted">Nothing entered.</td></tr>';
    rows.forEach(function (r) { var pk = PACKS[r.i]; h += '<tr><td>' + esc(pk[0]) + r.vrows.map(function (v) { return '<div class="sub">' + esc(v.name) + ': ' + qtyText(v.pcs, pk[2]) + '</div>'; }).join('') + '</td><td class="r"><b>' + qtyText(r.eff, pk[2]) + '</b><div class="sub">' + rs(r.val) + '</div></td></tr>'; });
    return h + '<tr><td><b>Total (GST incl)</b></td><td class="r"><b>' + rs(t.total) + '</b></td></tr></table></div>';
  }
  function scDDone() {
    var shared = S.doneKind === 'shared';
    return '<div style="text-align:center;padding-top:30px"><div>' + doneIcon(shared) + '</div><h1>' + (shared ? 'PDF ready' : 'Submitted to Cutee') + '</h1>' +
      '<p class="muted">' + (shared ? 'Pick WhatsApp or any app in the share screen.' : 'Your Cutee ASM gets it in the app under "Distributor statements" and verifies it. You can edit until then.') + '</p></div><button class="btn" data-act="dhome">Back</button>';
  }

  // ASM side: distributor statements (stored on this phone in the test build)
  function asmStmts() {
    var u = user(), mk = monthKey() + '|', out = [];
    Object.keys(DB.dstmts).forEach(function (k) {
      if (k.indexOf(mk) !== 0) return;
      var parts = k.split('|'), du = DIST_USERS.filter(function (x) { return x.dist === parts[2]; })[0];
      if (du && du.asm === u.name) out.push({ key: k, count: parts[1], dist: parts[2], st: DB.dstmts[k] });
    });
    return out;
  }
  function scDStmt() {
    var st = DB.dstmts[S.skey]; if (!st) return '<div class="muted">Not found.</div>';
    var t = totals(st);
    var h = '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><span class="small" style="font-weight:700;color:#1D4E89">TYPED BY THE DISTRIBUTOR</span>' + dchip(st.status) + '</div>' +
      '<div class="kv"><span>Count</span><span>' + esc(S.count) + '</span></div><div class="kv"><span>Filled by</span><span>' + esc(st.who) + '</span></div><div class="kv"><span>Submitted</span><span>' + esc(st.when) + '</span></div>' +
      (st.gps ? '<div class="kv"><span>Location</span><span>' + st.gps.lat.toFixed(5) + ', ' + st.gps.lng.toFixed(5) + '</span></div>' : '') + '</div>';
    var home = DB.homes[S.dist], away = (st.gps && home) ? Math.round(distanceM(home, st.gps)) : null, needLoc = st.gps && (!home || away > FAR_M);
    if (st.gps) h += needLoc
      ? '<div class="note n-warn">' + (home ? 'Photo taken ' + away + ' m from the approved location (flagged).' : 'No approved location for ' + esc(S.dist) + ' yet (flagged).') + ' Check the place, then verify it.</div>'
      : '<div class="note n-green">Location OK: ' + away + ' m from the approved location' + (home.approvedBy ? ' (approved by ' + esc(home.approvedBy) + ')' : '') + '.</div>';
    if (st.photo) h += '<div class="cam" style="height:180px"><img src="' + st.photo + '" alt="Godown photo"></div>';
    h += stmtTable(t) + '<div class="note n-blue">Distributor ticked: "I confirm this is the actual stock in our godown."</div>';
    if (st.status === 'Submitted') h += (needLoc ? '<div class="small" style="font-weight:700">Step 1: check the photo is from the distributor\'s place.</div><button class="btn blue" data-act="verifyloc">Verify location</button>' : '') + '<div class="btnrow"><button class="btn ghost" data-act="sendback">Send back</button><button class="btn green' + (needLoc ? ' off' : '') + '" data-act="dverify">Verify</button></div><div class="small">You cannot change the distributor\'s numbers. If something is wrong, send it back with a reason.</div>';
    if (st.status === 'Verified') h += '<div class="note n-green">Verified by you. Locked. You and the distributor can both share the PDF.</div><button class="btn" data-act="asmsharepdf">Share PDF</button>';
    if (st.status === 'Sent back') h += '<div class="note n-warn">Sent back: ' + esc(st.reason) + '</div>';
    return h;
  }

  async function makeDistPdf(distName, stmt) {
    var du = distName ? { dist: distName } : duser(), st = stmt || dStmt(), t = totals(st), dd = DISTS.filter(function (x) { return x.name === du.dist; })[0] || {};
    var di = distInfo(du.dist), info = { addr: di.addr || (dd.place || '') + ' [address as on GM bill]', gstin: di.gstin || '[GSTIN]' };
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 14, y = 12;
    var gb = await imgData('img/goodbuy.png'), cu = await imgData('img/cutee.png');
    if (gb) doc.addImage(gb.data, 'JPEG', M, y, 30, 30 * gb.h / gb.w);
    if (cu) doc.addImage(cu.data, 'JPEG', W - M - 28, y, 28, 28 * cu.h / cu.w);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('DISTRIBUTOR STOCK STATEMENT', W / 2, y + 8, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text("Distributor's own count  \u00B7  TEST BUILD - DUMMY DATA", W / 2, y + 14, { align: 'center' });
    y += 22; doc.setDrawColor(29, 78, 137); doc.setLineWidth(0.8); doc.line(M, y, W - M, y); y += 6;
    doc.setLineWidth(0.2); doc.setDrawColor(180); doc.rect(M, y, 88, 34); doc.rect(M + 94, y, 88, 34);
    doc.setFontSize(8); doc.setTextColor(120); doc.text('DISTRIBUTOR', M + 3, y + 5); doc.text('STATEMENT DETAILS', M + 97, y + 5); doc.setTextColor(0);
    doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.text(du.dist, M + 3, y + 11); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(doc.splitTextToSize(info.addr, 82), M + 3, y + 16); doc.text('GSTIN: ' + info.gstin, M + 3, y + 26);
    [['Count', S.count + ' (' + monthKey() + ')'], ['Filled by', st.who], ['Submitted', st.when], ['Verified by', st.verifiedBy], ['Verified on', st.verifiedWhen], ['Ref. no.', st.no]].forEach(function (r, i) {
      doc.setTextColor(110); doc.text(r[0], M + 97, y + 11 + i * 4.3); doc.setTextColor(0); doc.text(String(r[1] || ''), M + 122, y + 11 + i * 4.3); });
    y += 40;
    var cols = [M, M + 8, M + 90, M + 120, M + 150];
    doc.setFillColor(29, 78, 137); doc.rect(M, y, W - 2 * M, 7, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold');
    ['#', 'Pack', 'Cases', 'Loose pcs', 'Value (P2, GST incl)'].forEach(function (h, i) { doc.text(h, cols[i] + 1.5, y + 4.8); }); doc.setTextColor(0); doc.setFont('helvetica', 'normal'); y += 7;
    t.rows.forEach(function (r, n) {
      var pk = PACKS[r.i]; if (n % 2) { doc.setFillColor(242, 246, 251); doc.rect(M, y, W - 2 * M, 5.6, 'F'); }
      doc.text(String(n + 1), cols[0] + 1.5, y + 4); doc.text(pk[0], cols[1] + 1.5, y + 4);
      doc.setFont('helvetica', r.eff ? 'bold' : 'normal'); doc.text(r.eff ? String(Math.floor(r.eff / pk[2])) : '-', cols[2] + 1.5, y + 4); doc.text(r.eff ? String(r.eff % pk[2]) : '-', cols[3] + 1.5, y + 4);
      doc.setFont('helvetica', 'normal'); doc.text(r.eff ? rs(r.val).replace('\u20B9', 'Rs ') : '', cols[4] + 1.5, y + 4);
      doc.setFontSize(8); doc.setTextColor(90); r.vrows.forEach(function (v, j) { doc.text('- ' + v.name + ': ' + qtyText(v.pcs, pk[2]), cols[1] + 4, y + 4 + (j + 1) * 3.8); });
      doc.setFontSize(9); doc.setTextColor(0); y += 5.6 + r.vrows.length * 3.8;
    });
    doc.setDrawColor(29, 78, 137); doc.line(M, y, W - M, y); y += 5.5; doc.setFont('helvetica', 'bold');
    doc.text('TOTAL', cols[1] + 1.5, y); doc.text(rs(t.total).replace('\u20B9', 'Rs '), cols[4] + 1.5, y); doc.setFont('helvetica', 'normal'); y += 8;
    doc.setFontSize(9); doc.text(doc.splitTextToSize('Confirmed in the app by ' + st.who + ' for ' + du.dist + ' on ' + st.when + ': "I confirm this is the actual stock in our godown on this date." Verified by Cutee (' + st.verifiedBy + ').', W - 2 * M), M, y); y += 12;
    if (st.photo && y < 230) { var ph = await imgData(st.photo); if (ph) doc.addImage(ph.data, 'JPEG', M, y, 45, Math.min(45 * ph.h / ph.w, 50)); }
    doc.setFontSize(7.5); doc.setTextColor(120); doc.text('Cutee Distributor app (test build 0.1)  \u00B7  Generated ' + stamp(), W / 2, 289, { align: 'center' });
    return doc;
  }

  // ---------- render ----------
  function render() {
    var t = titles(), back = !!backTarget() && !S.dialog;
    var left = back ? '<button class="iconbtn" aria-label="Back" data-act="back"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg></button>' :
      S.screen === 'home' || S.screen === 'dhome' ? '<button class="iconbtn" aria-label="Main menu" data-act="menu"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' : '';
    document.body.className = S.side === 'dist' ? 'blue' : '';
    if (S.screen === 'start') { $('app').innerHTML = scStart() + dialogHtml(); return; }
    var body = { role: scRole, login: scLogin, confirm: scConfirm, pin: scPin, home: scHome, photo: scPhoto, entry: scEntry, review: scReview, done: scDone,
      dphone: scDPhone, dcode: scDCode, dconfirm: scDConfirm, dpin: scDPin, dhome: scDHome, dphoto: scPhoto, dentry: scDEntry, dreview: scDReview, ddone: scDDone, dstmt: scDStmt, locs: scLocs, admin: scAdmin }[S.screen]();
    var fm = body.match(/<!--FOOT-->([\s\S]*?)<!--\/FOOT-->/), fixedFoot = '';
    if (fm) { fixedFoot = fm[1]; body = body.replace(fm[0], ''); }
    var foot = fixedFoot ? '<div class="foot kbhide">' + fixedFoot + '</div>' : S.screen === 'entry' || S.screen === 'dentry' ? '<div class="foot kbhide">' + footEntry() + '</div>' :
      (S.screen === 'photo' || S.screen === 'dphoto') && S.draft.photo ? '<div class="foot"><button class="btn" data-act="toentry">Continue to stock entry</button></div>' : '';
    $('app').innerHTML = '<div class="bar">' + left + '<div class="t"><div class="t1">' + esc(t[0]) + '</div><div class="t2">' + esc(t[1]) + '</div></div><div class="tag">CUTEE</div></div><div class="main" id="main">' + body + '</div>' + foot + dialogHtml() + menuHtml();
    if (S.screen === 'entry' || S.screen === 'dentry') refreshEntryNumbers();
    if (S.screen === 'login' && $('q')) { var q = $('q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }

  // ---------- actions ----------
  function newDraft() { return { qty: {}, vqty: {}, vopen: {}, photo: '', gps: null, gpsErr: '' }; }
  function cloneEntry(e) { return JSON.parse(JSON.stringify(e)); }

  function pressKey(k) {
    if (k === 'Clear') S.pin = ''; else if (k === 'Del') S.pin = S.pin.slice(0, -1); else if (S.pin.length < 4) S.pin += k;
    if (S.pin.length < 4) { render(); return; }
    var has = !!DB.pins[S.user];
    if (has) {
      if (S.pin === DB.pins[S.user]) { DB.lastUser = S.user; save(); S.pin = ''; go('home', { tab: 'mine' }); }
      else { S.pin = ''; render(); toast('Wrong PIN. Try again.'); }
    } else if (S.pin2 === null) { S.pin2 = S.pin; S.pin = ''; render(); }
    else if (S.pin === S.pin2) { DB.pins[S.user] = S.pin; DB.lastUser = S.user; save(); S.pin = ''; S.pin2 = null; go('home', { tab: 'mine' }); toast('PIN set.'); }
    else { S.pin = ''; S.pin2 = null; render(); toast('PINs did not match. Set it again.'); }
  }

  async function takePhoto() {
    var d = S.draft;
    try {
      if (NATIVE && P.Camera) {
        var r = await P.Camera.getPhoto({ quality: 55, width: 900, resultType: 'dataUrl', source: 'CAMERA', saveToGallery: false, correctOrientation: true });
        d.photo = r.dataUrl;
      } else {
        d.photo = 'img/cutee.png'; toast('Browser preview: dummy photo used.');
      }
    } catch (e) { toast('Camera closed or not allowed.'); return; }
    d.gps = null; d.gpsErr = 'Getting location...'; render();
    try {
      var pos;
      if (NATIVE && P.Geolocation) pos = await P.Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
      else pos = await new Promise(function (ok, no) { navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 15000 }); });
      var g = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy || 0 };
      var home = DB.homes[S.dist]; g.dist = home ? distanceM(home, g) : null;
      d.gps = g; d.gpsErr = '';
    } catch (e) { d.gpsErr = 'Location not found. Turn on GPS / Location and retake the photo.'; }
    render();
  }

  function propose(dist, g, by) {
    var list = DB.proposed[dist] = DB.proposed[dist] || [];
    list.push({ lat: g.lat, lng: g.lng, acc: g.acc, by: by, when: stamp() });
    if (list.length > 5) list.shift();
  }
  function saveEntry(status) {
    var u = user(), d = S.draft, k = entryKey(S.dist), old = DB.entries[k];
    var e = { status: status, by: old && old.by && (isTSM() || u.pos === 'ASM') && old.by !== u.name ? old.by : u.name, when: stamp(), qty: d.qty, vqty: d.vqty, vopen: d.vopen, photo: d.photo, gps: d.gps,
      no: old && old.no ? old.no : 'STK-' + monthKey().replace('-', '').slice(2) + '-' + (++DB.seq) };
    if (old && old.when && old.by !== u.name) e.when = old.when;
    if (status === 'Verified') { e.verifiedBy = u.name; e.verifiedWhen = stamp(); }
    if (d.gps && !DB.homes[S.dist]) propose(S.dist, d.gps, u.name);
    DB.entries[k] = e; save();
  }

  // ---------- PDF (executive copy) ----------
  function imgData(src) {
    return new Promise(function (ok) {
      var im = new Image(); im.onload = function () { var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); ok({ data: c.toDataURL('image/jpeg', 0.85), w: im.naturalWidth, h: im.naturalHeight }); };
      im.onerror = function () { ok(null); }; im.src = src;
    });
  }
  async function makePdf() {
    var e = entryOf(S.dist), u = user(), t = totals(e), dist = DISTS.filter(function (x) { return x.name === S.dist; })[0];
    var di = distInfo(S.dist), info = { addr: di.addr || '[Address as on GM bill - to be filled]', gstin: di.gstin || '[GSTIN]' };
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 14, y = 12;
    var gb = await imgData('img/goodbuy.png'), cu = await imgData('img/cutee.png');
    if (gb) doc.addImage(gb.data, 'JPEG', M, y, 30, 30 * gb.h / gb.w);
    if (cu) doc.addImage(cu.data, 'JPEG', W - M - 28, y, 28, 28 * cu.h / cu.w);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('DISTRIBUTOR STOCK REPORT', W / 2, y + 8, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text('Executive copy  \u00B7  TEST BUILD - DUMMY DATA', W / 2, y + 14, { align: 'center' });
    y += 22; doc.setDrawColor(198, 47, 5); doc.setLineWidth(0.8); doc.line(M, y, W - M, y); y += 6;
    doc.setLineWidth(0.2); doc.setDrawColor(180);
    doc.rect(M, y, 88, 34); doc.rect(M + 94, y, 88, 34);
    doc.setFontSize(8); doc.setTextColor(120); doc.text('DISTRIBUTOR', M + 3, y + 5); doc.text('COUNT DETAILS', M + 97, y + 5); doc.setTextColor(0);
    doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.text(S.dist, M + 3, y + 11); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(doc.splitTextToSize(info.addr, 82), M + 3, y + 16); doc.text('GSTIN: ' + info.gstin, M + 3, y + 26);
    var cd = [['Count', S.count + ' (' + monthKey() + ')'], ['Counted by', e.by], ['Date', e.when], ['Verified by', e.verifiedBy || ''], ['Verified on', e.verifiedWhen || ''], ['Entry no.', e.no || '']];
    cd.forEach(function (r, i) { doc.setTextColor(110); doc.text(r[0], M + 97, y + 11 + i * 4.3); doc.setTextColor(0); doc.text(String(r[1]), M + 122, y + 11 + i * 4.3); });
    y += 40;
    var cols = [M, M + 8, M + 80, M + 115, M + 150], hdr = ['#', 'Pack', 'Last count', 'This count', 'Value (P2, GST incl)'];
    doc.setFillColor(198, 47, 5); doc.rect(M, y, W - 2 * M, 7, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
    hdr.forEach(function (h, i) { doc.text(h, cols[i] + 1.5, y + 4.8); }); doc.setTextColor(0); doc.setFont('helvetica', 'normal'); y += 7;
    t.rows.forEach(function (r, n) {
      var pk = PACKS[r.i], last = LAST_COUNT[r.i] || 0;
      var lines = 1 + r.vrows.length, hh = 5.6 + (lines - 1) * 3.8;
      if (n % 2) { doc.setFillColor(248, 244, 241); doc.rect(M, y, W - 2 * M, hh, 'F'); }
      doc.text(String(n + 1), cols[0] + 1.5, y + 4); doc.text(pk[0], cols[1] + 1.5, y + 4);
      doc.text(last ? qtyText(last, pk[2]) : '-', cols[2] + 1.5, y + 4);
      doc.setFont('helvetica', r.eff ? 'bold' : 'normal'); doc.text(r.eff ? qtyText(r.eff, pk[2]) : '-', cols[3] + 1.5, y + 4); doc.setFont('helvetica', 'normal');
      doc.setFontSize(8); doc.setTextColor(90); doc.text(r.eff ? rs(r.val).replace('\u20B9', 'Rs ') : '', cols[4] + 1.5, y + 4);
      r.vrows.forEach(function (v, j) { doc.text('- ' + v.name + ': ' + qtyText(v.pcs, pk[2]), cols[1] + 4, y + 4 + (j + 1) * 3.8); });
      doc.setFontSize(9); doc.setTextColor(0); y += hh;
    });
    doc.setDrawColor(198, 47, 5); doc.line(M, y, W - M, y); y += 5.5; doc.setFont('helvetica', 'bold');
    doc.text('TOTAL', cols[1] + 1.5, y); doc.text(rs(t.total).replace('\u20B9', 'Rs '), cols[4] + 1.5, y); doc.setFont('helvetica', 'normal'); y += 6;
    if (e.photo && y < 230) {
      var ph = await imgData(e.photo);
      if (ph) { var pw = 45, phh = Math.min(45 * ph.h / ph.w, 50); doc.addImage(ph.data, 'JPEG', M, y, pw, phh); }
      doc.setFontSize(9);
      if (e.gps) { doc.text('GPS: ' + e.gps.lat.toFixed(5) + ', ' + e.gps.lng.toFixed(5) + ' (+/-' + Math.round(e.gps.acc) + ' m)', M + 50, y + 5);
        doc.text(e.gps.dist == null ? 'No approved distributor location yet (flagged)' : e.gps.dist + ' m from saved location' + (e.gps.dist > FAR_M ? ' (FLAGGED)' : ''), M + 50, y + 10); }
      doc.text('Photo taken in the app camera at the time of counting.', M + 50, y + 15);
    }
    doc.setFontSize(7.5); doc.setTextColor(120);
    doc.text('Cutee Stock app (test build 0.1)  \u00B7  Generated ' + stamp() + '  \u00B7  ' + (e.no || ''), W / 2, 289, { align: 'center' });
    return doc;
  }
  async function shareDoc(doc, name, text) {
    if (NATIVE && P.Filesystem && P.Share) {
      var b64 = doc.output('datauristring').split(',')[1];
      var w = await P.Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
      await P.Share.share({ title: name, text: text, files: [w.uri], dialogTitle: 'Share stock report' });
    } else doc.save(name);
  }
  async function sharePdf() {
    toast('Making PDF...');
    try {
      var doc = await makePdf(), name = 'Stock_' + S.dist.replace(/[^A-Za-z0-9]+/g, '_') + '_' + S.count.replace(/[^A-Za-z]/g, '') + '_' + monthKey() + '.pdf';
      await shareDoc(doc, name, 'Stock report: ' + S.dist + ' (' + S.count + ')');
      go('done', { doneKind: 'shared' });
    } catch (err) {
      if (String(err && err.message || err).toLowerCase().indexOf('cancel') >= 0) return;
      toast('Could not share the PDF: ' + (err && err.message || err));
    }
  }

  var ACT = {
    back: function () { goBack(); },
    side: function (el) {
      S.side = el.dataset.v; S.pin = ''; S.pin2 = null;
      if (S.side === 'exec') { S.user = DB.lastUser || null; go(S.user && DB.pins[S.user] ? 'pin' : 'role'); }
      else { S.dphone = DB.lastPhone || ''; S.dasked = false; go(S.dphone && DB.dpins[S.dphone] ? 'dpin' : 'dphone'); }
    },
    dmobnext: function () {
      var v = ($('mob').value || '').replace(/\D/g, '');
      if (v.length !== 10) { $('moberr').innerHTML = '<div class="note n-red">Enter all 10 digits of the mobile number.</div>'; return; }
      S.dphone = v;
      if (!duser()) { $('moberr').innerHTML = '<div class="note n-red">This number is not registered with Cutee. Ask your Cutee ASM to add it.</div>'; return; }
      S.pin = ''; S.pin2 = null; S.dasked = false;
      if (DB.dpins[v]) go('dpin'); else go('dcode', { dcode: '' });
    },
    dcodenext: function () {
      var v = ($('code').value || '').replace(/\D/g, '');
      if (v.length !== 6) { $('codeerr').innerHTML = '<div class="note n-red">Enter all 6 digits of the setup code.</div>'; return; }
      if (v !== TEST_SETUP_CODE) { $('codeerr').innerHTML = '<div class="note n-red">Wrong code. Check with your Cutee ASM.</div>'; return; }
      go('dconfirm');
    },
    dconfirmyes: function () { var w = ($('who').value || '').trim(); if (!w) { toast('Type your name first.'); return; } S.dwho = w; DB.dwho = DB.dwho || {}; DB.dwho[S.dphone] = w; save(); S.pin = ''; S.pin2 = null; go('dpin'); },
    dkey: function (el) {
      var k = el.dataset.v;
      if (k === 'Clear') S.pin = ''; else if (k === 'Del') S.pin = S.pin.slice(0, -1); else if (S.pin.length < 4) S.pin += k;
      if (S.pin.length < 4) { render(); return; }
      var has = !!DB.dpins[S.dphone];
      if (has) { if (S.pin === DB.dpins[S.dphone]) { DB.lastPhone = S.dphone; S.dwho = (DB.dwho || {})[S.dphone] || ''; save(); S.pin = ''; go('dhome'); } else { S.pin = ''; render(); toast('Wrong PIN. Try again.'); } }
      else if (S.pin2 === null) { S.pin2 = S.pin; S.pin = ''; render(); }
      else if (S.pin === S.pin2) { DB.dpins[S.dphone] = S.pin; DB.lastPhone = S.dphone; save(); S.pin = ''; S.pin2 = null; go('dhome'); toast('PIN set.'); }
      else { S.pin = ''; S.pin2 = null; render(); toast('PINs did not match. Set it again.'); }
    },
    dforgot: function () {
      if (!S.dasked) { S.dasked = true; render(); return; }
      delete DB.dpins[S.dphone]; save(); S.dasked = false; go('dcode', { dcode: '' }); toast('Test: PIN reset. Enter the setup code again.');
    },
    locs: function () { go('locs'); },
    suggestfix: function (el) {
      var d = el.dataset.v, cur = distInfo(d);
      S.dialog = { title: 'Suggest a correction', body: esc(d) + '<br><span class="small">The admin checks it. The app keeps the current details until it is approved.</span>' +
          '<label for="fxaddr">Address (as on GM bill)</label><input class="txt" id="fxaddr" value="' + esc(cur.addr) + '">' +
          '<label for="fxcontact">Contact person</label><input class="txt" id="fxcontact" value="' + esc(cur.contact) + '">' +
          '<label for="fxphone">Phone (10 digits)</label><input class="txt" id="fxphone" type="tel" inputmode="numeric" maxlength="10" value="' + esc(cur.phone) + '">' +
          '<label for="fxnote">Note for admin (optional)</label><input class="txt" id="fxnote" placeholder="e.g. shop moved to new building">',
        yes: 'Send to admin',
        onyes: function () {
          var r = { dist: d, addr: $('fxaddr').value.trim(), contact: $('fxcontact').value.trim(), phone: $('fxphone').value.replace(/\D/g, ''), note: $('fxnote').value.trim(), by: user() ? user().name : 'Unknown', when: stamp(), status: 'Pending' };
          if (r.phone && r.phone.length !== 10) { toast('Phone must be 10 digits.'); return; }
          if (r.addr === cur.addr && r.contact === cur.contact && r.phone === cur.phone) { toast('Nothing changed.'); return; }
          DB.fixreq = DB.fixreq || []; DB.fixreq.push(r); save(); S.dialog = null; render(); toast('Sent to admin for approval.');
        } };
      render();
    },
    openadmin: function () { go('admin'); },
    fixyes: function (el) {
      var r = DB.fixreq[+el.dataset.i];
      S.dialog = { title: 'Approve this correction?', body: esc(r.dist) + '<br><br>Everyone will see the new details in the app and on PDFs.', yes: 'Yes, approve', cls: 'green',
        onyes: function () { DB.fix = DB.fix || {}; DB.fix[r.dist] = { addr: r.addr, contact: r.contact, phone: r.phone, by: r.by, when: stamp() }; r.status = 'Approved'; r.decided = stamp(); save(); S.dialog = null; render(); toast('Approved.'); } };
      render();
    },
    fixno: function (el) { var r = DB.fixreq[+el.dataset.i]; r.status = 'Rejected'; r.decided = stamp(); save(); render(); toast('Rejected. The old details stay.'); },
    dfilter: function (el) { S.dfilter = el.dataset.v; render(); },
    asmsharepdf: async function () {
      var st = DB.dstmts[S.skey]; toast('Making PDF...');
      try {
        var doc = await makeDistPdf(S.dist, st), name = 'Stock_Statement_' + S.dist.replace(/[^A-Za-z0-9]+/g, '_') + '_' + S.count.replace(/[^A-Za-z]/g, '') + '_' + monthKey() + '.pdf';
        await shareDoc(doc, name, 'Stock statement: ' + S.dist + ' (' + S.count + ')');
      } catch (err) { if (String(err && err.message || err).toLowerCase().indexOf('cancel') < 0) toast('Could not share the PDF: ' + (err && err.message || err)); }
    },
    verifyloc: function () {
      var d = S.dist, g = S.screen === 'dstmt' ? DB.dstmts[S.skey].gps : S.draft.gps, home = DB.homes[d];
      S.dialog = { title: 'Verify this location?', body: 'Set this as the location of ' + esc(d) + ':<br>' + g.lat.toFixed(5) + ', ' + g.lng.toFixed(5) +
          (home ? '<br><br>This replaces the current approved location (' + Math.round(distanceM(home, g)) + ' m away).' : '') + '<br><br>Do this only if you are sure the photo was taken at their godown. All future photos are checked against it.',
        yes: 'Yes, verify location', cls: 'green',
        onyes: function () { DB.homes[d] = { lat: g.lat, lng: g.lng, approvedBy: user().name, when: stamp() }; delete DB.proposed[d]; save(); S.dialog = null; render(); toast('Location verified.'); } };
      render();
    },
    approveloc: function (el) {
      var d = el.dataset.v, p = DB.proposed[d][+el.dataset.i];
      S.dialog = { title: 'Approve this location?', body: esc(d) + '<br>' + p.lat.toFixed(5) + ', ' + p.lng.toFixed(5) + '<br><br>All future photos for this distributor are checked against it.', yes: 'Yes, approve', cls: 'green',
        onyes: function () { DB.homes[d] = { lat: p.lat, lng: p.lng, approvedBy: user().name, when: stamp() }; delete DB.proposed[d]; save(); S.dialog = null; render(); toast('Location approved.'); } };
      render();
    },
    dchangepin: function () { delete DB.dpins[S.dphone]; save(); S.pin = ''; S.pin2 = null; go('dpin'); },
    dhelp: function () { S.menu = false; render(); toast('Test build: in the real app this calls your Cutee ASM.'); },
    dlogout: function () { DB.lastPhone = null; save(); S.dphone = ''; go('start', { side: null }); },
    dopen: function (el) {
      S.count = el.dataset.v; S.dist = duser().dist; var st = dStmt();
      if (st) { S.draft = cloneEntry(st); go('dreview', { mode: 'view' }); return; }
      S.draft = newDraft(); S.agree = false; go('dphoto', { mode: 'edit' });
    },
    dtoreview: function () { if (totals(S.draft).mismatch) { toast('Fix the variant totals first (shown in red).'); return; } S.agree = false; go('dreview', { mode: 'edit' }); },
    dsubmit: function () {
      if (!S.agree) { toast('Tick the confirmation first.'); return; }
      if (!S.zeroOk && !totals(S.draft).rows.some(function (r) { return r.eff > 0; })) {
        S.dialog = { title: 'Stock is all zero. Send anyway?', body: 'No pack has any stock entered. Send only if the godown really has no Cutee stock.', yes: 'Yes, send zero stock',
          onyes: function () { S.dialog = null; S.zeroOk = true; try { ACT.dsubmit(); } finally { S.zeroOk = false; } } };
        render(); return;
      }
      var k = dKey(), old = DB.dstmts[k], d = S.draft;
      DB.dstmts[k] = { status: 'Submitted', who: S.dwho, when: stamp(), qty: d.qty, vqty: d.vqty, vopen: d.vopen, photo: d.photo, gps: d.gps, no: old && old.no ? old.no : 'DST-' + monthKey().replace('-', '').slice(2) + '-' + (++DB.seq) };
      if (d.gps && !DB.homes[S.dist]) propose(S.dist, d.gps, S.dwho + ' (distributor)');
      save(); go('ddone', { doneKind: 'sent' });
    },
    dedit: function () { S.draft = cloneEntry(dStmt()); go('dentry', { mode: 'edit' }); },
    dhome: function () { go('dhome'); },
    dsharepdf: async function () {
      toast('Making PDF...');
      try {
        var doc = await makeDistPdf(), name = 'Stock_Statement_' + duser().dist.replace(/[^A-Za-z0-9]+/g, '_') + '_' + S.count.replace(/[^A-Za-z]/g, '') + '_' + monthKey() + '.pdf';
        await shareDoc(doc, name, 'Stock statement: ' + duser().dist + ' (' + S.count + ')');
        go('ddone', { doneKind: 'shared' });
      } catch (err) { if (String(err && err.message || err).toLowerCase().indexOf('cancel') < 0) toast('Could not share the PDF: ' + (err && err.message || err)); }
    },
    openstmt: function (el) { S.skey = el.dataset.v; var parts = S.skey.split('|'); S.count = parts[1]; S.dist = parts[2]; go('dstmt'); },
    dverify: function () {
      var st = DB.dstmts[S.skey], t = totals(st), home = DB.homes[S.dist];
      if (st.gps && (!home || distanceM(home, st.gps) > FAR_M)) { toast('Verify the location first.'); return; }
      S.dialog = { title: 'Verify this distributor statement?', body: esc(S.dist) + ' \u00B7 Total ' + rs(t.total) + '<br><br>After verifying, it is <b>locked</b> and goes to the company. You and the distributor can then share the PDF.', yes: 'Yes, verify', cls: 'green',
        onyes: function () { st.status = 'Verified'; st.verifiedBy = user().name; st.verifiedWhen = stamp(); save(); S.dialog = null; render(); toast('Verified and locked.'); } };
      render();
    },
    sendback: function () {
      S.sbReason = '';
      S.dialog = { title: 'Send back to ' + esc(S.dist) + '?', body: '<label for="sbr">Reason (the distributor sees this)</label><input class="txt" id="sbr" placeholder="e.g. Fomee 400GM count looks wrong">', yes: 'Send back',
        onyes: function () { var r = ($('sbr').value || '').trim(); if (!r) { toast('Type a reason first.'); return; } var st = DB.dstmts[S.skey]; st.status = 'Sent back'; st.reason = r; save(); S.dialog = null; render(); } };
      render();
    },
    role: function (el) { S.role = el.dataset.v; S.q = ''; go('login'); },
    pickuser: function (el) { S.user = el.dataset.v; go('confirm'); },
    confirmyes: function () { S.pin = ''; S.pin2 = null; go('pin'); },
    key: function (el) { pressKey(el.dataset.v); },
    notme: function () { S.user = null; DB.lastUser = null; save(); go('role'); },
    toStart: function () { go('start', { side: null }); },
    menu: function () { S.menu = true; render(); },
    menuclose: function () { S.menu = false; render(); },
    tab: function (el) { S.tab = el.dataset.v; render(); },
    count: function (el) { S.count = el.dataset.v; render(); },
    opendist: function (el) {
      S.dist = el.dataset.v; var e = entryOf(S.dist);
      if (e) { S.draft = cloneEntry(e); go('review', { mode: 'view' }); return; }
      if (isViewer()) { toast('Not counted yet.'); return; }
      S.draft = newDraft(); go('photo', { mode: 'edit' });
    },
    openverify: function (el) { S.dist = el.dataset.v; S.count = el.dataset.c; S.draft = cloneEntry(entryOf(S.dist)); go('review', { mode: 'verify' }); },
    takephoto: function () { takePhoto(); },
    toentry: function () { go(S.side === 'dist' ? 'dentry' : 'entry'); },
    openvar: function (el) {
      var i = +el.dataset.v;
      S.dialog = { title: 'Enter variants for ' + esc(PACKS[i][0]) + '?', body: 'Use this only if you counted each variant separately. The variant total must match the pack count (or leave the pack count empty).', yes: 'Yes, enter variants', no: 'Cancel',
        onyes: function () { S.draft.vopen[i] = true; S.dialog = null; render(); var pkEl = $('pk' + i); if (pkEl) pkEl.scrollIntoView(); } };
      render();
    },
    toreview: function () { if (totals(S.draft).mismatch) { toast('Fix the variant totals first (shown in red).'); return; } go('review', { mode: 'edit' }); },
    send: function () {
      if (!S.zeroOk && !totals(S.draft).rows.some(function (r) { return r.eff > 0; })) {
        S.dialog = { title: 'Stock is all zero. Send anyway?', body: 'No pack has any stock entered. Send only if the godown really has no Cutee stock.', yes: 'Yes, send zero stock',
          onyes: function () { S.dialog = null; S.zeroOk = true; try { ACT.send(); } finally { S.zeroOk = false; } } };
        render(); return;
      }
      if (isTSM()) { ACT.verify(); return; }
      saveEntry('Sent to verify'); go('done', { doneKind: 'sent' });
    },
    verify: function () {
      var t = totals(S.draft);
      if (othersCount() && needLocCheck(S.draft.gps)) { toast('Verify the location first.'); return; }
      S.dialog = { title: 'Verify this stock count?', body: esc(S.dist) + ' \u00B7 Total ' + rs(t.total) + '<br><br>After verifying, the entry is <b>locked</b>. Nobody can edit it, and Share PDF opens.', yes: 'Yes, verify', cls: 'green',
        onyes: function () { saveEntry('Verified'); S.dialog = null; S.draft = cloneEntry(entryOf(S.dist)); go('review', { mode: 'view' }); toast('Verified and locked.'); } };
      render();
    },
    tsmedit: function () { go('entry', { mode: 'edit' }); },
    editsent: function () { go('entry', { mode: 'edit' }); },
    sharepdf: function () { sharePdf(); },
    home: function () { go('home'); },
    dlgno: function () { S.dialog = null; render(); },
    dlgyes: function () { if (S.dialog && S.dialog.onyes) S.dialog.onyes(); },
    changepin: function () { delete DB.pins[S.user]; save(); S.pin = ''; S.pin2 = null; go('pin'); },
    sync: function () { S.menu = false; render(); toast('Test build: nothing to sync. Data stays on this phone.'); },
    logout: function () { S.user = null; DB.lastUser = null; save(); go('start', { side: null, tab: 'mine', dq: '', q: '' }); },
    reset: function () {
      S.menu = false;
      S.dialog = { title: 'Reset demo data?', body: 'This clears all PINs, entries and saved locations on this phone.', yes: 'Yes, reset',
        onyes: function () { localStorage.removeItem(KEY); DB = { pins: {}, entries: {}, homes: {}, proposed: {}, seq: 456, dpins: {}, dstmts: {}, fix: {}, fixreq: [] }; S.user = null; go('start', { side: null }); toast('Demo data cleared.'); } };
      render();
    }
  };

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]'); if (!el) return;
    var f = ACT[el.dataset.act]; if (f) f(el);
  });
  document.addEventListener('change', function (ev) {
    if (ev.target.id === 'agree') { S.agree = ev.target.checked; var b = $('dsubmit'); if (b) b.className = 'btn' + (S.agree ? '' : ' off'); }
  });
  // Keyboard Enter / Go key: act like the main button (or move to the next box on entry screens)
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' || !ev.target || ev.target.tagName !== 'INPUT') return;
    ev.preventDefault();
    var t = ev.target;
    if (t.closest('.dialog')) { var dins = Array.prototype.slice.call(document.querySelectorAll('.dialog input')), di = dins.indexOf(t); if (di >= 0 && di < dins.length - 1) { dins[di + 1].focus(); return; } var y = document.querySelector('.dialog [data-act=dlgyes]'); t.blur(); if (y) y.click(); return; }
    if (t.type === 'search') { t.blur(); return; }
    if (S.screen === 'entry' || S.screen === 'dentry') {
      var ins = Array.prototype.slice.call(document.querySelectorAll('.main input:not([type=checkbox])')), i = ins.indexOf(t);
      if (i >= 0 && i < ins.length - 1) { ins[i + 1].focus(); ins[i + 1].select && ins[i + 1].select(); } else t.blur();
      return;
    }
    var b = document.querySelector('.foot .btn:not(.off)') || document.querySelector('.main .btn:not(.ghost):not(.off)');
    t.blur(); if (b) setTimeout(function () { b.click(); }, 50);
  });
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (el.id === 'mob' || el.id === 'code') { el.value = el.value.replace(/\D/g, '').slice(0, el.id === 'mob' ? 10 : 6); return; }
    if (el.id === 'q') { S.q = el.value; $('matches').innerHTML = nameMatches(); return; }
    if (el.id === 'dq') { S.dq = el.value; $('dlist').innerHTML = distRows(); return; }
    if (el.dataset.q !== undefined || el.dataset.vI !== undefined) {
      el.value = el.value.replace(/\D/g, '').slice(0, 5);
      if (el.dataset.q !== undefined) { var i = el.dataset.q; S.draft.qty[i] = S.draft.qty[i] || {}; S.draft.qty[i][el.dataset.f] = el.value; }
      else { var k = el.dataset.vI + '-' + el.dataset.j; S.draft.vqty[k] = S.draft.vqty[k] || {}; S.draft.vqty[k][el.dataset.f] = el.value; }
      refreshEntryNumbers();
    }
  });

  // Android hardware back button
  // Back on the start screen or a home screen closes the app; everywhere else it goes one step back.
  var backReady = false;
  if (NATIVE && P.App) {
    Promise.resolve(P.App.addListener('backButton', function () { if (!goBack()) askExit(); }))
      .then(function () { backReady = true; }).catch(function () { backReady = false; });
  }
  // Fallback: if the native listener is not available, use browser history so Back still goes one step.
  history.replaceState({ n: 0 }, '');
  window.addEventListener('popstate', function () {
    if (backReady) return;
    if (goBack()) history.pushState({ n: 1 }, '');
  });
  history.pushState({ n: 1 }, '');

  // Keyboard open = the screen got much shorter. Then hide the bottom button (it comes back when the keyboard closes).
  var fullH = window.innerHeight;
  function checkKb() {
    var h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (h > fullH) fullH = h;
    document.documentElement.classList.toggle('kb', h < fullH * 0.78);
  }
  window.addEventListener('resize', checkKb);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', checkKb);

  render();
  var sp = document.createElement('div'); sp.className = 'splash'; sp.innerHTML = '<img src="img/cutee.png" alt="Cutee">'; document.body.appendChild(sp);
  setTimeout(function () { sp.style.opacity = '0'; setTimeout(function () { sp.remove(); }, 450); }, 1300);
})();
