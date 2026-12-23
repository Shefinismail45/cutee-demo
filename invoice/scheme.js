/* Scheme and coupon (Shefin 23 Dec 2026).
   Month cycle, who does what:
   1 Company sets the scheme plan (pack, slab, coupon and/or invoice claim, free pcs per claim). ASM sees it.
   2 ASM sends a coupon request per TSM per slab (he gets the numbers from his TSMs).
   3 Company enters coupons sent per TSM. Less / more than asked is marked for both sides.
   4 ASM splits each TSM's coupons to the TSEs (type here, or download Excel > fill > upload). Company sees the check.
   5 Month end: every coupon comes back. ASM counts the unused (not sealed) per TSE; the Company counts what reached the office.
     Company enters sealed coupons and invoice claims per distributor.
     Not returned = given - sealed - unused (Company count; ASM count until the Company has counted).
   6 Reports: TSE, TSM, ASM, territory, distributor, S.S. (free goods to send), scheme plan. One Excel with all of them.
   Data: DB.team {tsms:[{name,asm,territory}], tses:[{name,tsm,hq}]}, DB.sch[ym] (see month()). */
window.CuteeScheme = function (K) {
  'use strict';
  var esc = K.esc, fmt = K.fmt;
  function D() { return K.DB(); }
  var st = { tab: 'plan', sub: 'un', rBy: 'tse' };
  var ROLE_TABS = {
    company: [['plan', 'Scheme plan'], ['send', 'Request and sent'], ['split', 'TSE split'], ['back', 'Month end'], ['rep', 'Reports']],
    asm: [['plan', 'Scheme plan'], ['req', 'Request'], ['split', 'TSE split'], ['back', 'Unused back'], ['rep', 'Reports']]
  };

  // ------------------------------------------------------------------ team
  function team() { var d = D(); if (!d.team) d.team = JSON.parse(JSON.stringify(window.START_TEAM)); return d.team; }
  function tsmBy(n) { return team().tsms.filter(function (t) { return t.name === n; })[0] || null; }
  function tseBy(n) { return team().tses.filter(function (t) { return t.name === n; })[0] || null; }
  function tsmsOf(asm) { return team().tsms.filter(function (t) { return !asm || t.asm === asm; }); }
  function tsesOf(tsm) { return team().tses.filter(function (t) { return t.tsm === tsm; }); }
  function tsesOfAsm(asm) { var ms = tsmsOf(asm).map(function (t) { return t.name; }); return team().tses.filter(function (t) { return ms.indexOf(t.tsm) >= 0; }); }
  function chainOfTse(n) { var e = tseBy(n), m = e ? tsmBy(e.tsm) : null; return { tse: e ? e.name : '', tsm: m ? m.name : '', asm: m ? m.asm : '', terr: m ? m.territory : '' }; }
  function chainOfDist(x) {
    var c = chainOfTse(x.tse);
    if (!c.tse) c = { tse: '', tsm: '', asm: x.asm || '', terr: x.territory || '' };
    return c;
  }
  function distsOfTse(n) { return D().dists.filter(function (x) { return x.tse === n; }); }

  // ------------------------------------------------------------------ month data
  function blank() { return { plan: [], req: {}, reqAt: {}, sent: {}, sentAt: 0, split: {}, splitAt: {}, unA: {}, unAAt: {}, unC: {}, seal: {} }; }
  function month(ym) { var d = D(); d.sch = d.sch || {}; return d.sch[ym] || blank(); }
  function started(ym) { var d = D(); return !!(d.sch && d.sch[ym]); }
  function startMonth(ym) {
    var d = D(); d.sch = d.sch || {};
    var prev = Object.keys(d.sch).filter(function (k) { return k < ym && d.sch[k].plan && d.sch[k].plan.length; }).sort().pop();
    var m = blank();
    m.plan = prev ? d.sch[prev].plan.map(function (p) { return { id: K.uid('L'), pid: p.pid, slab: p.slab, cp: p.cp, inv: p.inv, free: p.free }; })
      : window.START_PLAN.map(function (r) { return { id: K.uid('L'), pid: r[0], slab: r[1], cp: r[2], inv: r[3], free: r[4] }; });
    d.sch[ym] = m;
    return prev;
  }
  function g2(o, a, b) { return +((o[a] || {})[b]) || 0; }
  function has2(o, a, b) { return !!(o[a] && o[a][b] != null && o[a][b] !== ''); }
  function hasRow(o, a) { return !!(o[a] && Object.keys(o[a]).length); }
  function set2(o, a, b, v) { if (!o[a]) o[a] = {}; if (v === '' || v == null || isNaN(v)) delete o[a][b]; else o[a][b] = v; }
  function sealGet(m, did, sid, k) { var x = (m.seal[did] || {})[sid]; return x ? +x[k] || 0 : 0; }

  function prodOf(p) { return K.prod(p.pid); }
  function grpName(pid) { var p = K.prod(pid); return p ? p.name.replace(/^CUTEE\s+/, '').replace(/^COMBO .*/, 'COMBO') : pid; }
  function slabLabel(p) { return grpName(p.pid) + ' ' + p.slab; }
  function cpSlabs(m) { return m.plan.filter(function (p) { return p.cp; }); }
  function boxOf(pid) { var p = K.prod(pid); return p ? p.pcs : 0; }
  function boxPcs(pcs, pid) { var b = boxOf(pid); if (!b || !pcs) return fmt(pcs || 0) + ' pcs'; var x = Math.floor(pcs / b), r = pcs % b; return (x ? x + ' box ' : '') + (r || !x ? r + ' pcs' : ''); }
  function groups(m) { var out = []; m.plan.forEach(function (p) { if (out.indexOf(p.pid) < 0) out.push(p.pid); }); return out; }

  // per TSE per coupon slab: given, sealed (via the TSE's distributors), unused (Company count, else ASM count), not returned
  function tseRow(m, tse, sid) {
    var given = g2(m.split, tse, sid), uA = g2(m.unA, tse, sid), uC = g2(m.unC, tse, sid), cHas = hasRow(m.unC, tse), aHas = hasRow(m.unA, tse);
    var sealed = 0; distsOfTse(tse).forEach(function (x) { sealed += sealGet(m, x.id, sid, 'c'); });
    var unused = cHas ? uC : uA;
    return { given: given, uA: uA, uC: uC, cHas: cHas, aHas: aHas, sealed: sealed, unused: unused, nr: given - sealed - unused };
  }
  function sumSlabs(slabs, f) { var s = 0; slabs.forEach(function (p) { s += f(p) || 0; }); return s; }

  // ------------------------------------------------------------------ small html helpers
  function num(sv, a, b, v, extra) {
    return '<input class="num' + (v !== '' && v != null ? ' has' : '') + '" type="number" min="0" step="1" inputmode="numeric" data-sv="' + sv + '" data-a="' + esc(a) + '" data-b="' + esc(b || '') + '" value="' + (v == null ? '' : v) + '"' + (extra || '') + '>';
  }
  function val(o, a, b) { return has2(o, a, b) ? o[a][b] : ''; }
  function mark(diff, lessWord, moreWord) {
    if (!diff) return '<span class="tg ok">Same</span>';
    return diff < 0 ? '<span class="tg adj">' + lessWord + ' ' + fmt(-diff) + '</span>' : '<span class="tg warn">' + moreWord + ' ' + fmt(diff) + '</span>';
  }
  function slabHead(slabs) { return slabs.map(function (p) { return '<th class="n">' + esc(grpName(p.pid)) + '<br><span class="small">' + esc(p.slab) + '</span></th>'; }).join(''); }
  function card(title, right, body) { return '<div class="card"><h2>' + title + (right ? '<span class="r">' + right + '</span>' : '') + '</h2>' + body + '</div>'; }
  function when(ts) { if (!ts) return ''; var d = new Date(ts); return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  function empty(t) { return '<div class="empty">' + t + '</div>'; }

  // ------------------------------------------------------------------ screen
  function html() {
    var asm = K.isASM(), me = asm ? D().role : null, ym = K.ui.ym, tabs = ROLE_TABS[asm ? 'asm' : 'company'];
    if (!tabs.some(function (t) { return t[0] === st.tab; })) st.tab = 'plan';
    var h = '<div class="top"><h1>Scheme and coupon<span class="sub">' + (asm ? esc(me) + ' · ' : '') + K.ymLong(ym) + '</span></h1></div><div class="body">' +
      '<div class="toolbar"><label class="f">Month' + K.monthYearSelect(ym) + '</label><span class="grow"></span>' +
      (started(ym) ? '<button class="btn" data-act="schXls">Scheme Excel (all reports)</button>' : '') + '</div>' +
      '<div class="tabs">' + tabs.map(function (t) { return '<button class="tab' + (st.tab === t[0] ? ' on' : '') + '" data-act="schTab" data-arg="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (!started(ym)) {
      return h + card('No scheme plan for ' + K.ymLong(ym), '', asm ? empty('The Company has not set the scheme plan for this month yet.') :
        '<p class="muted">Start the month: the plan is copied from the last month that has one (or the demo plan the first time). Then change what is different.</p><button class="btn p" data-act="schStart">Start ' + K.ymLong(ym) + '</button>') + '</div>';
    }
    var m = month(ym);
    switch (st.tab) {
      case 'plan': h += planHTML(m, asm); break;
      case 'send': h += sendHTML(m); break;
      case 'req': h += reqHTML(m, me); break;
      case 'split': h += splitHTML(m, me); break;
      case 'back': h += asm ? unAHTML(m, me) : backHTML(m); break;
      case 'rep': h += repHTML(m, me); break;
    }
    return h + '</div>';
  }

  // 1 plan
  function planHTML(m, asm) {
    var prods = D().products.filter(function (p) { return p.active; });
    if (asm) {
      return card('Scheme plan', 'set by the Company', m.plan.length ? '<div class="tw"><table class="t"><tr><th>Pack</th><th>Slab</th><th>How it is claimed</th><th class="n">Free pcs per claim</th></tr>' +
        m.plan.map(function (p) { return '<tr><td><b>' + esc(grpName(p.pid)) + '</b></td><td>' + esc(p.slab) + '</td><td>' + kindText(p) + '</td><td class="n">' + fmt(p.free) + '</td></tr>'; }).join('') + '</table></div>' : empty('No slabs yet.'));
    }
    return card('Scheme plan', 'ASMs see this plan', '<div class="tw"><table class="t mtable"><tr><th>Pack</th><th>Slab (as on the coupon)</th><th>Coupon</th><th>Invoice claim</th><th class="n">Free pcs per claim</th><th class="n">Pcs per case</th><th></th></tr>' +
      m.plan.map(function (p) {
        return '<tr><td><select data-sp="pid" data-arg="' + p.id + '">' + prods.concat(prodOf(p) && !prodOf(p).active ? [prodOf(p)] : []).map(function (x) { return '<option value="' + x.id + '"' + (x.id === p.pid ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></td>' +
          '<td data-l="Slab"><input type="text" style="width:110px" data-sp="slab" data-arg="' + p.id + '" value="' + esc(p.slab) + '"></td>' +
          '<td data-l="Coupon"><input type="checkbox" data-sp="cp" data-arg="' + p.id + '"' + (p.cp ? ' checked' : '') + '></td>' +
          '<td data-l="Invoice claim"><input type="checkbox" data-sp="inv" data-arg="' + p.id + '"' + (p.inv ? ' checked' : '') + '></td>' +
          '<td class="n" data-l="Free pcs per claim"><input class="num" type="number" min="0" data-sp="free" data-arg="' + p.id + '" value="' + p.free + '"></td>' +
          '<td class="n muted hide-m">' + fmt(boxOf(p.pid)) + '</td>' +
          '<td class="act"><button class="btn s danger" data-act="schDelSlab" data-arg="' + p.id + '">Remove</button></td></tr>';
      }).join('') + '</table></div>' +
      '<div style="margin-top:12px"><button class="btn" data-act="schAddSlab">+ Add slab</button></div>' +
      '<div class="small muted" style="margin-top:10px"><b>Coupon</b> = the TSE gives a coupon for this slab (requested, sent, split, sealed / unused back). <b>Invoice claim</b> = claimed on the bill without a coupon. Tick both when it can be either. Free goods = claims x free pcs.</div>');
  }
  function kindText(p) { return p.cp && p.inv ? 'Coupon or invoice' : p.cp ? 'Coupon' : p.inv ? 'Invoice claim' : '<span class="muted">not used</span>'; }

  // 2 + 3 Company: request and sent
  function sendHTML(m) {
    var slabs = cpSlabs(m);
    if (!slabs.length) return card('Request and sent', '', empty('No coupon slabs in the plan.'));
    var h = '<div class="toolbar" style="margin:4px 0 0"><span class="muted small">Type the coupons sent to each TSM. "Asked" is the ASM\'s request. Less or more than asked is marked here and on the ASM\'s screen.</span><span class="grow"></span><button class="btn" data-act="schCopyReq">Copy asked into empty sent boxes</button></div>';
    D().asms.forEach(function (a) {
      var ms = tsmsOf(a); if (!ms.length) return;
      var at = m.reqAt[a];
      h += card(esc(a), at ? 'Request sent ' + when(at) : '<span class="tg adj">No request yet</span>', '<div class="tw"><table class="t"><tr><th>TSM</th><th>Check</th><th class="n">Asked</th><th class="n">Sent</th>' + slabHead(slabs) + '</tr>' +
        ms.map(function (t) {
          var ask = sumSlabs(slabs, function (p) { return g2(m.req, t.name, p.id); }), sent = sumSlabs(slabs, function (p) { return g2(m.sent, t.name, p.id); });
          return '<tr><td><b>' + esc(t.name) + '</b><div class="small muted">' + esc(t.territory || '') + '</div></td>' +
            '<td>' + (hasRow(m.sent, t.name) ? sendCheck(m, t.name, slabs) : '<span class="muted small">not sent yet</span>') + '</td><td class="n">' + fmt(ask) + '</td><td class="n"><b>' + fmt(sent) + '</b></td>' +
            slabs.map(function (p) {
              var q = g2(m.req, t.name, p.id), s = val(m.sent, t.name, p.id), d = s === '' ? 0 : +s - q;
              return '<td class="n">' + num('sent', t.name, p.id, s) + '<div class="small ' + (s !== '' && d ? (d < 0 ? 'cw' : 'cb') : 'muted') + '">asked ' + fmt(q) + '</div></td>';
            }).join('') + '</tr>';
        }).join('') + '</table></div>');
    });
    return h;
  }
  function sendCheck(m, tsm, slabs) {
    var less = 0, more = 0;
    slabs.forEach(function (p) { if (!has2(m.sent, tsm, p.id)) return; var d = g2(m.sent, tsm, p.id) - g2(m.req, tsm, p.id); if (d < 0) less -= d; else more += d; });
    if (!less && !more) return '<span class="tg ok">As asked</span>';
    return (less ? '<span class="tg adj">' + fmt(less) + ' less</span> ' : '') + (more ? '<span class="tg warn">' + fmt(more) + ' more</span>' : '');
  }

  // 2 ASM: request
  function reqHTML(m, me) {
    var slabs = cpSlabs(m), ms = tsmsOf(me);
    if (!ms.length) return card('Request', '', empty('No TSMs are linked to you yet. The Company sets them in Masters > Team.'));
    if (!slabs.length) return card('Request', '', empty('No coupon slabs in the plan.'));
    var sentAny = ms.some(function (t) { return hasRow(m.sent, t.name); });
    return card('Coupons needed per TSM', m.reqAt[me] ? 'Sent to Company ' + when(m.reqAt[me]) : 'Not sent yet',
      '<div class="tw"><table class="t"><tr><th>TSM</th>' + (sentAny ? '<th>Company sent</th>' : '') + '<th class="n">Total</th>' + slabHead(slabs) + '</tr>' +
      ms.map(function (t) {
        return '<tr><td><b>' + esc(t.name) + '</b><div class="small muted">' + esc(t.territory || '') + '</div></td>' +
          (sentAny ? '<td>' + (hasRow(m.sent, t.name) ? sendCheck(m, t.name, slabs) : '<span class="muted small">not yet</span>') + '</td>' : '') +
          '<td class="n"><b>' + fmt(sumSlabs(slabs, function (p) { return g2(m.req, t.name, p.id); })) + '</b></td>' +
          slabs.map(function (p) {
            var s = has2(m.sent, t.name, p.id), d = g2(m.sent, t.name, p.id) - g2(m.req, t.name, p.id);
            return '<td class="n">' + num('req', t.name, p.id, val(m.req, t.name, p.id)) + (s ? '<div class="small ' + (d ? (d < 0 ? 'cw' : 'cb') : 'muted') + '">sent ' + fmt(g2(m.sent, t.name, p.id)) + '</div>' : '') + '</td>';
          }).join('') + '</tr>';
      }).join('') + '</table></div>' +
      '<div class="toolbar" style="margin-top:12px"><span class="small muted">Get the numbers from your TSMs, type them, then send. You can change and send again.</span><span class="grow"></span><button class="btn p" data-act="schSendReq">' + (m.reqAt[me] ? 'Send again to Company' : 'Send request to Company') + '</button></div>');
  }

  // 4 TSE split
  function splitHTML(m, me) {
    var slabs = cpSlabs(m), asm = !!me, list = asm ? [me] : D().asms;
    if (!slabs.length) return card('TSE split', '', empty('No coupon slabs in the plan.'));
    var h = asm ? '<div class="toolbar" style="margin:4px 0 0"><span class="small muted">Split each TSM\'s coupons to his TSEs. Type here, or download the Excel, fill it and upload it.</span><span class="grow"></span>' +
      '<button class="btn" data-act="schSplitXls">Download split Excel</button> <label class="btn" style="display:inline-block">Upload filled Excel<input type="file" accept=".xlsx,.xls" id="schSplitFile" style="display:none"></label></div>'
      : '<div class="muted small" style="margin:6px 0">The ASM splits each TSM\'s coupons to the TSEs. This is the check: TSE total must equal what the TSM got.</div>';
    list.forEach(function (a) {
      var ms = tsmsOf(a); if (!ms.length) { if (asm) h += card('TSE split', '', empty('No TSMs are linked to you yet.')); return; }
      var bad = 0;
      var body = ms.map(function (t) {
        var es = tsesOf(t.name);
        var diffs = slabs.map(function (p) { return sumSlabs(es, function (e) { return g2(m.split, e.name, p.id); }) - g2(m.sent, t.name, p.id); });
        var off = diffs.filter(function (d) { return d; }).length; if (off) bad++;
        var rows = '<tr class="grp"><td><b>' + esc(t.name) + '</b> <span class="small muted">sent by Company</span></td><td>' + (off ? '<span class="tg adj">Check</span>' : '<span class="tg ok">Matches</span>') + '</td>' + slabs.map(function (p) { return '<td class="n"><b>' + fmt(g2(m.sent, t.name, p.id)) + '</b></td>'; }).join('') + '</tr>';
        rows += es.map(function (e) {
          return '<tr><td>' + esc(e.name) + '<div class="small muted">' + esc(e.hq || '') + '</div></td><td></td>' + slabs.map(function (p) { return '<td class="n">' + (asm ? num('split', e.name, p.id, val(m.split, e.name, p.id)) : fmt(g2(m.split, e.name, p.id))) + '</td>'; }).join('') + '</tr>';
        }).join('');
        rows += '<tr class="tot"><td>TSE total</td><td></td>' + slabs.map(function (p, i) { var d = diffs[i]; return '<td class="n">' + fmt(sumSlabs(es, function (e) { return g2(m.split, e.name, p.id); })) + (d ? '<div class="small ' + (d < 0 ? 'cw' : 'cb') + '">' + (d < 0 ? fmt(-d) + ' not split' : fmt(d) + ' too many') + '</div>' : '') + '</td>'; }).join('') + '</tr>';
        return rows;
      }).join('');
      h += card(esc(a), (m.splitAt[a] ? 'Split sent ' + when(m.splitAt[a]) : 'Split not sent yet') + ' · ' + (bad ? bad + ' TSM(s) to check' : 'all match'),
        '<div class="tw"><table class="t"><tr><th>TSM / TSE</th><th>Check</th>' + slabHead(slabs) + '</tr>' + body + '</table></div>' +
        (asm ? '<div class="toolbar" style="margin-top:12px"><span class="grow"></span><button class="btn p" data-act="schSendSplit">' + (m.splitAt[a] ? 'Send again to Company' : 'Send split to Company') + '</button></div>' : ''));
    });
    return h;
  }

  // 5 ASM: unused back
  function unAHTML(m, me) {
    var slabs = cpSlabs(m), es = tsesOfAsm(me);
    if (!es.length) return card('Unused back', '', empty('No TSEs are linked to you yet.'));
    return card('Unused coupons (not sealed) per TSE', m.unAAt[me] ? 'Sent to Company ' + when(m.unAAt[me]) : 'Not sent yet',
      '<div class="tw"><table class="t"><tr><th>TSE</th>' + slabHead(slabs) + '<th class="n">Total</th></tr>' +
      es.map(function (e) {
        return '<tr><td><b>' + esc(e.name) + '</b><div class="small muted">' + esc(e.tsm) + '</div></td>' + slabs.map(function (p) { return '<td class="n">' + num('unA', e.name, p.id, val(m.unA, e.name, p.id)) + '<div class="small muted">given ' + fmt(g2(m.split, e.name, p.id)) + '</div></td>'; }).join('') +
          '<td class="n"><b>' + fmt(sumSlabs(slabs, function (p) { return g2(m.unA, e.name, p.id); })) + '</b></td></tr>';
      }).join('') + '</table></div>' +
      '<div class="toolbar" style="margin-top:12px"><span class="small muted">All coupons come back to the Company: sealed (used) and not sealed (unused). Type the unused count; the Company counts again at the office.</span><span class="grow"></span><button class="btn p" data-act="schSendUnA">' + (m.unAAt[me] ? 'Send again to Company' : 'Send count to Company') + '</button></div>');
  }

  // 5 Company: month end
  function backHTML(m) {
    var subs = [['un', 'Unused received'], ['seal', 'Sealed and invoice claims'], ['nr', 'Not returned']];
    var h = '<div class="chips" style="margin:10px 0">' + subs.map(function (s) { return K.chip('schSub', s[0], s[1], st.sub === s[0]); }).join('') + '</div>';
    if (st.sub === 'seal') return h + sealHTML(m);
    if (st.sub === 'nr') return h + nrHTML(m, null);
    return h + unCHTML(m);
  }
  function unCHTML(m) {
    var slabs = cpSlabs(m), h = '';
    D().asms.forEach(function (a) {
      var es = tsesOfAsm(a); if (!es.length) return;
      h += card(esc(a), m.unAAt[a] ? 'ASM count sent ' + when(m.unAAt[a]) : '<span class="tg adj">ASM count not sent</span>',
        '<div class="tw"><table class="t"><tr><th>TSE</th><th>Check</th>' + slabHead(slabs) + '</tr>' +
        es.map(function (e) {
          var cHas = hasRow(m.unC, e.name), aHas = hasRow(m.unA, e.name), diff = 0;
          var cells = slabs.map(function (p) {
            var a2 = g2(m.unA, e.name, p.id), c = val(m.unC, e.name, p.id), d = c === '' ? 0 : +c - a2; diff += Math.abs(d);
            return '<td class="n">' + num('unC', e.name, p.id, c) + '<div class="small ' + (c !== '' && d ? 'cw' : 'muted') + '">ASM ' + (aHas ? fmt(a2) : '-') + '</div></td>';
          }).join('');
          return '<tr><td><b>' + esc(e.name) + '</b><div class="small muted">' + esc(e.tsm) + '</div></td><td>' + (!cHas ? '<span class="muted small">not counted</span>' : !aHas ? '<span class="tg adj">ASM not sent</span>' : diff ? '<span class="tg warn">Differs by ' + fmt(diff) + '</span>' : '<span class="tg ok">Matches ASM</span>') + '</td>' + cells + '</tr>';
        }).join('') + '</table></div>');
    });
    return '<div class="muted small" style="margin:0 0 8px">Type the unused (not sealed) coupons that reached the office, per TSE. The ASM\'s count is shown under each box.</div>' + h;
  }
  function sealHTML(m) {
    var slabs = m.plan.filter(function (p) { return p.cp || p.inv; });
    var q = (K.ui.schQ || '').trim().toUpperCase();
    var blocks = tsmsOf(null).map(function (t) { return { t: t, ds: [] }; }), none = { t: { name: 'No TSE linked', territory: '' }, ds: [] };
    D().dists.filter(function (x) { return x.active || hasRow(m.seal, x.id); }).forEach(function (x) {
      if (q && x.name.toUpperCase().indexOf(q) < 0) return;
      var c = chainOfDist(x), b = blocks.filter(function (b) { return b.t.name === c.tsm; })[0] || none; b.ds.push(x);
    });
    if (none.ds.length) blocks.push(none);
    var head = '<tr><th>Distributor</th>' + slabs.map(function (p) { return '<th class="n">' + esc(grpName(p.pid)) + '<br><span class="small">' + esc(p.slab) + '</span><br><span class="small">' + (p.cp && p.inv ? 'coupon / invoice' : p.cp ? 'coupon' : 'invoice') + '</span></th>'; }).join('') + '<th class="n">Free pcs</th></tr>';
    var body = blocks.filter(function (b) { return b.ds.length; }).map(function (b) {
      return '<tr class="grp"><td colspan="' + (slabs.length + 2) + '"><b>' + esc(b.t.name) + '</b> <span class="small muted">' + esc(b.t.territory || '') + '</span></td></tr>' +
        b.ds.map(function (x) {
          var free = 0;
          var cells = slabs.map(function (p) {
            var c = sealGet(m, x.id, p.id, 'c'), i = sealGet(m, x.id, p.id, 'i'); free += (c + i) * p.free;
            var cv = ((m.seal[x.id] || {})[p.id] || {}).c, iv = ((m.seal[x.id] || {})[p.id] || {}).i;
            return '<td class="n">' + (p.cp ? num('sealc', x.id, p.id, cv == null ? '' : cv, ' title="Sealed coupons"') : '') + (p.inv ? (p.cp ? '<div style="height:4px"></div>' : '') + num('seali', x.id, p.id, iv == null ? '' : iv, ' title="Invoice claims" style="border-style:dashed"') : '') + '</td>';
          }).join('');
          return '<tr><td><b>' + esc(x.name) + '</b><div class="small muted">' + esc(x.tse || '-') + ' · ' + esc((K.ssById(x.ssId) || {}).name || '-') + '</div></td>' + cells + '<td class="n"><b>' + fmt(free) + '</b></td></tr>';
        }).join('');
    }).join('');
    return card('Sealed coupons and invoice claims per distributor', 'solid box = sealed coupons · dashed box = invoice claims',
      '<div class="toolbar" style="margin-bottom:10px"><label class="f" style="flex:1 1 220px">Search<input type="text" data-in="schQ" value="' + esc(K.ui.schQ || '') + '" placeholder="Distributor name"></label></div>' +
      '<div class="tw"><table class="t">' + head + body + '</table></div>');
  }
  function nrHTML(m, me) {
    var slabs = cpSlabs(m), list = me ? [me] : D().asms, h = '';
    list.forEach(function (a) {
      var es = tsesOfAsm(a); if (!es.length) return;
      h += card(esc(a), 'given - sealed - unused', '<div class="tw"><table class="t"><tr><th>TSE</th><th class="n">Given</th><th class="n">Sealed</th><th class="n">Unused</th><th class="n">Not returned</th>' + slabHead(slabs) + '</tr>' +
        es.map(function (e) {
          var rs = slabs.map(function (p) { return tseRow(m, e.name, p.id); }), tot = function (k) { return rs.reduce(function (s, r) { return s + r[k]; }, 0); };
          var nr = tot('nr'), src = rs[0] && rs[0].cHas ? '' : ' <span class="small muted">(ASM count)</span>';
          return '<tr><td><b>' + esc(e.name) + '</b><div class="small muted">' + esc(e.tsm) + '</div></td><td class="n">' + fmt(tot('given')) + '</td><td class="n">' + fmt(tot('sealed')) + '</td><td class="n">' + fmt(tot('unused')) + src + '</td>' +
            '<td class="n">' + nrTag(nr) + '</td>' + rs.map(function (r) { return '<td class="n">' + (r.nr ? '<span class="' + (r.nr > 0 ? 'cw' : 'cb') + '"><b>' + fmt(r.nr) + '</b></span>' : '<span class="muted">0</span>') + '</td>'; }).join('') + '</tr>';
        }).join('') + '</table></div>');
    });
    return '<div class="muted small" style="margin:0 0 8px">All coupons must come back. <b>Not returned</b> above 0 = still out. Below 0 = more came back than were given: check the counts.</div>' + (h || empty('No TSEs yet.'));
  }
  function nrTag(n) { return !n ? '<span class="tg ok">0</span>' : n > 0 ? '<span class="tg adj">' + fmt(n) + ' out</span>' : '<span class="tg warn">' + fmt(n) + ' (more back)</span>'; }

  // 6 reports
  var BY = [['tse', 'TSE'], ['tsm', 'TSM'], ['asm', 'ASM'], ['terr', 'Territory'], ['dist', 'Distributor'], ['ss', 'S.S. (free goods to send)'], ['slab', 'Scheme plan']];
  function agg(m, by, me, det) {
    var slabs = cpSlabs(m), all = m.plan, gs = groups(m), out = {}, order = [];
    det = !!det && by !== 'slab';
    function row(k, extra, p) {
      var key = det ? k + '\u0001' + p.id : k;
      if (!out[key]) { out[key] = { k: k, plan: det ? slabLabel(p) : '', pi: det ? all.indexOf(p) : 0, given: 0, sealed: 0, unused: 0, nr: 0, inv: 0, free: {}, hasCp: false, x: extra || {} }; order.push(key); }
      return out[key];
    }
    var tses = me ? tsesOfAsm(me) : team().tses;
    if (by !== 'dist' && by !== 'ss') tses.forEach(function (e) {
      var c = chainOfTse(e.name);
      slabs.forEach(function (p) {
        var r = tseRow(m, e.name, p.id), k = by === 'slab' ? slabLabel(p) : c[by] || '(none)';
        var o = row(k, by === 'tse' ? { tsm: c.tsm, asm: c.asm } : by === 'tsm' ? { asm: c.asm } : {}, p); o.hasCp = true;
        o.given += r.given; o.unused += r.unused; o.nr += r.nr;
      });
    });
    D().dists.forEach(function (x) {
      var c = chainOfDist(x); if (me && c.asm !== me) return;
      all.forEach(function (p) {
        var sc = sealGet(m, x.id, p.id, 'c'), si = sealGet(m, x.id, p.id, 'i'); if (!sc && !si) return;
        var k = by === 'slab' ? slabLabel(p) : by === 'dist' ? x.name : by === 'ss' ? ((K.ssById(x.ssId) || {}).name || '(no S.S.)') : c[by] || '(none)';
        var o = row(k, by === 'dist' ? { tse: x.tse || '', ss: (K.ssById(x.ssId) || {}).name || '' } : by === 'tse' ? { tsm: c.tsm, asm: c.asm } : by === 'tsm' ? { asm: c.asm } : {}, p);
        o.sealed += sc; o.inv += si; o.free[p.pid] = (o.free[p.pid] || 0) + (sc + si) * p.free;
      });
    });
    var rows = order.map(function (k) { return out[k]; });
    if (by !== 'slab') rows.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : a.pi - b.pi; });
    return { rows: rows, gs: gs, cp: by !== 'dist' && by !== 'ss', det: det };
  }
  function repHTML(m, me) {
    var a = agg(m, st.rBy, me, st.det), lbl = BY.filter(function (b) { return b[0] === st.rBy; })[0][1].replace(/ \(.*/, '');
    var extraHead = (st.rBy === 'tse' ? '<th>TSM</th>' : st.rBy === 'tsm' ? '<th>ASM</th>' : st.rBy === 'dist' ? '<th>TSE</th><th>S.S.</th>' : '') + (a.det ? '<th>Scheme plan</th>' : '');
    var prevK = null;
    var T = { given: 0, sealed: 0, unused: 0, nr: 0, inv: 0, free: {} };
    var body = a.rows.map(function (r) {
      ['given', 'sealed', 'unused', 'nr', 'inv'].forEach(function (k) { T[k] += r[k]; }); a.gs.forEach(function (g) { T.free[g] = (T.free[g] || 0) + (r.free[g] || 0); });
      var first = r.k !== prevK; prevK = r.k;
      var ex = !first ? (st.rBy === 'dist' ? '<td></td><td></td>' : st.rBy === 'tse' || st.rBy === 'tsm' ? '<td></td>' : '') : st.rBy === 'tse' ? '<td>' + esc(r.x.tsm || '') + '</td>' : st.rBy === 'tsm' ? '<td>' + esc(r.x.asm || '') + '</td>' : st.rBy === 'dist' ? '<td>' + esc(r.x.tse || '-') + '</td><td>' + esc(r.x.ss || '-') + '</td>' : '';
      if (a.det) ex += '<td>' + esc(r.plan) + '</td>';
      return '<tr' + (a.det && first && prevK !== null ? ' class="gtop"' : '') + '><td>' + (first ? '<b>' + esc(r.k) + '</b>' : '') + '</td>' + ex + (a.cp ? '<td class="n">' + fmt(r.given) + '</td>' : '') + '<td class="n">' + fmt(r.sealed) + '</td>' + (a.cp ? '<td class="n">' + fmt(r.unused) + '</td><td class="n">' + (r.hasCp ? nrTag(r.nr) : '-') + '</td>' : '') +
        '<td class="n">' + fmt(r.inv) + '</td>' + a.gs.map(function (g) { return '<td class="n">' + (r.free[g] ? fmt(r.free[g]) + '<div class="small muted">' + boxPcs(r.free[g], g) + '</div>' : '<span class="muted">0</span>') + '</td>'; }).join('') + '</tr>';
    }).join('');
    var span = (st.rBy === 'dist' ? 2 : st.rBy === 'tse' || st.rBy === 'tsm' ? 1 : 0) + (a.det ? 1 : 0);
    var tot = '<tr class="tot"><td>Total</td>' + (span ? '<td colspan="' + span + '"></td>' : '') + (a.cp ? '<td class="n">' + fmt(T.given) + '</td>' : '') + '<td class="n">' + fmt(T.sealed) + '</td>' + (a.cp ? '<td class="n">' + fmt(T.unused) + '</td><td class="n">' + fmt(T.nr) + '</td>' : '') + '<td class="n">' + fmt(T.inv) + '</td>' +
      a.gs.map(function (g) { return '<td class="n">' + fmt(T.free[g] || 0) + '<div class="small">' + boxPcs(T.free[g] || 0, g) + '</div></td>'; }).join('') + '</tr>';
    return '<div class="card"><div class="lbl">Show by</div><div class="chips">' + BY.map(function (b) { return K.chip('schBy', b[0], b[1], st.rBy === b[0]); }).join('') + '</div>' +
      (st.rBy !== 'slab' ? '<label class="detsw"><input type="checkbox" data-sd="1"' + (st.det ? ' checked' : '') + '> Split by scheme plan (one row per ' + lbl + ' per slab)</label>' : '') +
      '<div class="tw" style="margin-top:14px">' + (a.rows.length ? '<table class="t' + (a.det ? ' det' : '') + '"><tr><th>' + lbl + '</th>' + extraHead + (a.cp ? '<th class="n">Coupons given</th>' : '') + '<th class="n">Sealed coupons</th>' + (a.cp ? '<th class="n">Unused back</th><th class="n">Not returned</th>' : '') + '<th class="n">Invoice claims</th>' +
        a.gs.map(function (g) { return '<th class="n">Free pcs<br><span class="small">' + esc(grpName(g)) + '</span></th>'; }).join('') + '</tr>' + body + tot + '</table>' : empty('Nothing entered yet for this month.')) + '</div>' +
      '<div class="small muted" style="margin-top:10px">' + (me ? 'Only your TSMs, TSEs and distributors. ' : '') + 'Free pcs = (sealed coupons + invoice claims) x free pcs per claim from the plan. The Excel holds every view.</div></div>';
  }

  // ------------------------------------------------------------------ Excel
  function mon(ym) { return ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][+ym.slice(5) - 1] + '-' + ym.slice(0, 4); }
  function buildExcel(ym, me) {
    var m = month(ym), wb = XLSX.utils.book_new(), slabs = cpSlabs(m), sl = slabs.map(slabLabel), who = me ? ' - ' + me : '', T = K.tableSheet;
    var add = function (ws, n) { XLSX.utils.book_append_sheet(wb, ws, n); };
    add(T('Scheme plan ' + K.ymLong(ym), 'Set by the Company. Free goods = claims x free pcs per claim.', ['Pack', 'Slab', 'Coupon', 'Invoice claim', 'Free pcs per claim', 'Pcs per case'],
      m.plan.map(function (p) { return [grpName(p.pid), p.slab, p.cp ? 'Yes' : '', p.inv ? 'Yes' : '', p.free, boxOf(p.pid)]; }), null, [26, 12, 9, 13, 16, 12], 4), 'Plan');
    var ms = tsmsOf(me), rq = [];
    ms.forEach(function (t) { ['Asked', 'Sent', 'Sent - asked'].forEach(function (k) { rq.push([t.asm, t.name, k].concat(slabs.map(function (p) { var q = g2(m.req, t.name, p.id), s = g2(m.sent, t.name, p.id); return k === 'Asked' ? q : k === 'Sent' ? s : s - q; }))); }); });
    add(T('Coupon request vs sent per TSM' + who, 'Asked = ASM request. Sent = Company. Sent - asked below 0 = less than asked, above 0 = more.', ['ASM', 'TSM', 'Row'].concat(sl), rq, null, [16, 16, 13].concat(sl.map(function () { return 14; })), 3), 'Request vs Sent');
    var sp = [];
    ms.forEach(function (t) {
      var es = tsesOf(t.name);
      sp.push([t.asm, t.name, 'SENT TO TSM'].concat(slabs.map(function (p) { return g2(m.sent, t.name, p.id); })));
      es.forEach(function (e) { sp.push([t.asm, t.name, e.name].concat(slabs.map(function (p) { return g2(m.split, e.name, p.id); }))); });
      sp.push([t.asm, t.name, 'TSE TOTAL - SENT'].concat(slabs.map(function (p) { return sumSlabs(es, function (e) { return g2(m.split, e.name, p.id); }) - g2(m.sent, t.name, p.id); })));
    });
    add(T('TSE split check' + who, 'TSE TOTAL - SENT must be 0: below 0 = not split, above 0 = more split than sent.', ['ASM', 'TSM', 'TSE'].concat(sl), sp, null, [16, 16, 18].concat(sl.map(function () { return 14; })), 3), 'TSE Split');
    var es2 = me ? tsesOfAsm(me) : team().tses, un = [], nr = [];
    es2.forEach(function (e) {
      var c = chainOfTse(e.name);
      un.push([c.asm, c.tsm, e.name, 'ASM count'].concat(slabs.map(function (p) { return g2(m.unA, e.name, p.id); })));
      un.push([c.asm, c.tsm, e.name, 'Company count'].concat(slabs.map(function (p) { return hasRow(m.unC, e.name) ? g2(m.unC, e.name, p.id) : ''; })));
      un.push([c.asm, c.tsm, e.name, 'Company - ASM'].concat(slabs.map(function (p) { return hasRow(m.unC, e.name) ? g2(m.unC, e.name, p.id) - g2(m.unA, e.name, p.id) : ''; })));
      ['Given', 'Sealed', 'Unused', 'Not returned'].forEach(function (k) { nr.push([c.asm, c.tsm, e.name, k].concat(slabs.map(function (p) { var r = tseRow(m, e.name, p.id); return k === 'Given' ? r.given : k === 'Sealed' ? r.sealed : k === 'Unused' ? r.unused : r.nr; }))); });
    });
    add(T('Unused coupons (not sealed): ASM count vs Company count' + who, 'Company count = coupons that reached the office.', ['ASM', 'TSM', 'TSE', 'Row'].concat(sl), un, null, [16, 16, 18, 15].concat(sl.map(function () { return 14; })), 4), 'Unused Check');
    add(T('Coupons not returned per TSE' + who, 'Not returned = given - sealed - unused (Company count; ASM count where the Company has not counted). Above 0 = still out, below 0 = more back than given.', ['ASM', 'TSM', 'TSE', 'Row'].concat(sl), nr, null, [16, 16, 18, 14].concat(sl.map(function () { return 14; })), 4), 'Not Returned');
    var all = m.plan.filter(function (p) { return p.cp || p.inv; }), sh = [];
    var claimCols = []; all.forEach(function (p) { if (p.cp) claimCols.push([p, 'c', slabLabel(p) + ' coupon']); if (p.inv) claimCols.push([p, 'i', slabLabel(p) + ' invoice']); });
    D().dists.forEach(function (x) {
      var c = chainOfDist(x); if (me && c.asm !== me) return; if (!hasRow(m.seal, x.id)) return;
      sh.push([x.name, x.tse || '', c.tsm, c.asm, c.terr, (K.ssById(x.ssId) || {}).name || ''].concat(claimCols.map(function (cc) { return sealGet(m, x.id, cc[0].id, cc[1]); })));
    });
    add(T('Sealed coupons and invoice claims per distributor' + who, 'Typed by the Company.', ['Distributor', 'TSE', 'TSM', 'ASM', 'Territory', 'S.S.'].concat(claimCols.map(function (c) { return c[2]; })), sh, null, [28, 16, 16, 16, 14, 24].concat(claimCols.map(function () { return 14; })), 6), 'Claims');
    var views = []; BY.forEach(function (b) { views.push([b, false]); }); BY.forEach(function (b) { if (b[0] !== 'slab') views.push([b, true]); });
    views.forEach(function (vw) {
      var b = vw[0], a = agg(m, b[0], me, vw[1]), gs = a.gs, lbl = b[1].replace(/ \(.*/, '');
      var head = [lbl].concat(b[0] === 'tse' ? ['TSM'] : b[0] === 'tsm' ? ['ASM'] : b[0] === 'dist' ? ['TSE', 'S.S.'] : []).concat(a.det ? ['Scheme plan'] : []).concat(a.cp ? ['Coupons given', 'Sealed coupons', 'Unused back', 'Not returned'] : ['Sealed coupons']).concat(['Invoice claims']);
      gs.forEach(function (g) { head.push('Free pcs ' + grpName(g)); head.push(grpName(g) + ' box + pcs'); });
      var rows = a.rows.map(function (r) {
        var x = [r.k].concat(b[0] === 'tse' ? [r.x.tsm || ''] : b[0] === 'tsm' ? [r.x.asm || ''] : b[0] === 'dist' ? [r.x.tse || '', r.x.ss || ''] : []).concat(a.det ? [r.plan] : []).concat(a.cp ? [r.given, r.sealed, r.unused, r.nr] : [r.sealed]).concat([r.inv]);
        gs.forEach(function (g) { x.push(r.free[g] || 0); x.push(boxPcs(r.free[g] || 0, g)); });
        return x;
      });
      var nf = head.length - (gs.length * 2) - (a.cp ? 5 : 2);
      add(T('Scheme ' + K.ymLong(ym) + ' by ' + lbl + (a.det ? ' and scheme plan' : '') + who, (b[0] === 'ss' ? 'Free goods each S.S. must get (for dispatch). ' : '') + (a.det ? 'One row per ' + lbl + ' per slab: use the filter on the first row to pick one. ' : '') + 'Free pcs = (sealed coupons + invoice claims) x free pcs per claim.', head, rows, null, head.map(function (h, i) { return i === 0 ? 28 : i === 1 && a.det ? 18 : 14; }), nf), ((a.det ? lbl + ' x Plan' : 'By ' + lbl)).slice(0, 31));
    });
    return { wb: wb, name: 'Scheme_Coupon_' + mon(ym) + (me ? '_' + me.replace(/[^A-Za-z0-9]+/g, '_') : '') + '.xlsx' };
  }
  // ASM split template: rows = his TSEs, one row "SENT TO TSM" per TSM for reference
  function splitExcel(ym, me) {
    var m = month(ym), slabs = cpSlabs(m), sl = slabs.map(slabLabel), rows = [];
    tsmsOf(me).forEach(function (t) {
      rows.push([t.name, 'SENT TO TSM'].concat(slabs.map(function (p) { return g2(m.sent, t.name, p.id); })));
      tsesOf(t.name).forEach(function (e) { rows.push([t.name, e.name].concat(slabs.map(function (p) { return has2(m.split, e.name, p.id) ? g2(m.split, e.name, p.id) : null; }))); });
    });
    var ws = K.tableSheet('TSE split - ' + K.ymLong(ym) + ' - ' + me, 'Type each TSE\'s coupons in the TSE rows. Keep the column headings. The SENT TO TSM rows are for checking only. Save, then upload it in the app (Scheme > TSE split).', ['TSM', 'TSE'].concat(sl), rows, null, [16, 20].concat(sl.map(function () { return 15; })), 2);
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'TSE split');
    return { wb: wb, name: 'TSE_Split_' + mon(ym) + '_' + me.replace(/[^A-Za-z0-9]+/g, '_') + '.xlsx' };
  }
  function readSplit(wb, ym, me) {
    var m = month(ym), slabs = cpSlabs(m), ws = wb.Sheets[wb.SheetNames[0]];
    var rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }), hr = -1;
    for (var i = 0; i < Math.min(rows.length, 12); i++) if (rows[i] && String(rows[i][1] || '').trim().toUpperCase() === 'TSE') { hr = i; break; }
    if (hr < 0) throw new Error('no "TSE" heading found. Use the Excel downloaded from the app.');
    var cols = {}, norm = function (s) { return String(s || '').replace(/\s+/g, ' ').trim().toUpperCase(); };
    rows[hr].forEach(function (h, c) { slabs.forEach(function (p) { if (norm(h) === norm(slabLabel(p))) cols[p.id] = c; }); });
    if (!Object.keys(cols).length) throw new Error('no slab columns match this month\'s plan.');
    var mine = tsesOfAsm(me).map(function (e) { return e.name; }), got = 0, skipped = [];
    for (var r = hr + 1; r < rows.length; r++) {
      var x = rows[r]; if (!x) continue; var n = String(x[1] || '').trim(); if (!n || n.toUpperCase() === 'SENT TO TSM') continue;
      var e = mine.filter(function (k) { return norm(k) === norm(n); })[0]; if (!e) { skipped.push(n); continue; }
      Object.keys(cols).forEach(function (sid) { var v = x[cols[sid]]; set2(m.split, e, sid, v === null || v === '' ? '' : Math.max(0, Math.round(+v || 0))); });
      got++;
    }
    return { got: got, skipped: skipped };
  }

  // ------------------------------------------------------------------ actions / inputs
  var pend = null;
  function actions() {
    return {
      schTab: function (t) { st.tab = t; K.render(); },
      schSub: function (t) { st.sub = t; K.render(); },
      schBy: function (b) { st.rBy = b; K.render(); },
      schStart: function () { var prev = startMonth(K.ui.ym); K.save(); K.render(); K.toast(prev ? 'Plan copied from ' + K.ymLong(prev) : 'Started with the demo plan: change it to this month\'s scheme'); },
      schAddSlab: function () { var m = month(K.ui.ym); m.plan.push({ id: K.uid('L'), pid: (D().products[1] || D().products[0]).id, slab: 'new slab', cp: true, inv: false, free: 0 }); K.save(); K.render(); },
      schDelSlab: function (id) {
        var m = month(K.ui.ym), p = m.plan.filter(function (x) { return x.id === id; })[0]; if (!p) return;
        K.confirm('Remove ' + esc(slabLabel(p)) + '?', 'Numbers typed for this slab this month are removed too.', 'Remove', function () {
          m.plan = m.plan.filter(function (x) { return x.id !== id; });
          [m.req, m.sent, m.split, m.unA, m.unC].forEach(function (o) { Object.keys(o).forEach(function (k) { delete o[k][id]; }); });
          Object.keys(m.seal).forEach(function (k) { delete m.seal[k][id]; });
          K.save(); K.render();
        }, true);
      },
      schCopyReq: function () {
        var m = month(K.ui.ym), n = 0;
        Object.keys(m.req).forEach(function (t) { Object.keys(m.req[t]).forEach(function (s) { if (!has2(m.sent, t, s)) { set2(m.sent, t, s, m.req[t][s]); n++; } }); });
        m.sentAt = Date.now(); K.save(); K.render(); K.toast(n ? n + ' boxes filled from the requests' : 'Nothing to copy: no empty boxes with a request');
      },
      schSendReq: function () { var m = month(K.ui.ym), me = D().role; m.reqAt[me] = Date.now(); K.save(); K.render(); K.toast('Request sent to Company'); },
      schSendSplit: function () { var m = month(K.ui.ym), me = D().role; m.splitAt[me] = Date.now(); K.save(); K.render(); K.toast('TSE split sent to Company'); },
      schSendUnA: function () { var m = month(K.ui.ym), me = D().role; m.unAAt[me] = Date.now(); K.save(); K.render(); K.toast('Unused count sent to Company'); },
      schXls: function () { K.saveWorkbook(buildExcel(K.ui.ym, K.isASM() ? D().role : null)); },
      schSplitXls: function () { K.saveWorkbook(splitExcel(K.ui.ym, D().role)); }
    };
  }
  // number boxes: save as you type, re-draw after a short pause and put the cursor back
  function onInput(el) {
    var sv = el.getAttribute('data-sv');
    if (sv) {
      var m = month(K.ui.ym), a = el.getAttribute('data-a'), b = el.getAttribute('data-b'), v = el.value === '' ? '' : Math.max(0, Math.round(+el.value || 0));
      el.classList.toggle('has', el.value !== '');
      if (sv === 'sealc' || sv === 'seali') {
        var k = sv === 'sealc' ? 'c' : 'i'; m.seal[a] = m.seal[a] || {}; var o = m.seal[a][b] || {};
        if (v === '') delete o[k]; else o[k] = v;
        if (Object.keys(o).length) m.seal[a][b] = o; else delete m.seal[a][b];
        if (!Object.keys(m.seal[a]).length) delete m.seal[a];
      } else {
        set2(m[sv], a, b, v);
        if (m[sv][a] && !Object.keys(m[sv][a]).length) delete m[sv][a];
        if (sv === 'sent') m.sentAt = Date.now();
      }
      clearTimeout(pend);
      pend = setTimeout(function () { K.save(); redraw(); }, 700);
      return true;
    }
    if (el.getAttribute('data-in') === 'schQ') { K.ui.schQ = el.value; clearTimeout(pend); pend = setTimeout(redraw, 300); return true; }
    return false;
  }
  function redraw() {
    var f = document.activeElement, key = null, pos = null;
    if (f && f.getAttribute) {
      if (f.getAttribute('data-sv')) key = '[data-sv="' + f.getAttribute('data-sv') + '"][data-a="' + CSS.escape(f.getAttribute('data-a')) + '"][data-b="' + CSS.escape(f.getAttribute('data-b')) + '"]';
      else if (f.getAttribute('data-in') === 'schQ') { key = '[data-in="schQ"]'; pos = f.selectionStart; }
    }
    var y = window.scrollY, tws = Array.prototype.map.call(document.querySelectorAll('.tw'), function (t) { return t.scrollLeft; });
    K.render();
    Array.prototype.forEach.call(document.querySelectorAll('.tw'), function (t, i) { if (tws[i]) t.scrollLeft = tws[i]; });
    window.scrollTo(0, y);
    if (key) { var n = document.querySelector(key); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch (e) {} } }
  }
  function onChange(el) {
    if (el.getAttribute('data-sd')) { st.det = el.checked; K.render(); return true; }
    var f = el.getAttribute('data-sp');
    if (f) {
      var m = month(K.ui.ym), p = m.plan.filter(function (x) { return x.id === el.getAttribute('data-arg'); })[0]; if (!p) return true;
      if (f === 'pid') p.pid = el.value;
      if (f === 'slab' && el.value.trim()) p.slab = el.value.trim();
      if (f === 'cp') p.cp = el.checked;
      if (f === 'inv') p.inv = el.checked;
      if (f === 'free') p.free = Math.max(0, +el.value || 0);
      K.save(); K.toast('Saved'); if (f === 'pid') K.render();
      return true;
    }
    if (el.id === 'schSplitFile' && el.files[0]) {
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var r = readSplit(XLSX.read(new Uint8Array(fr.result), { type: 'array' }), K.ui.ym, D().role);
          K.save(); K.render(); K.toast(r.got + ' TSE rows read' + (r.skipped.length ? '. Not your TSE, skipped: ' + r.skipped.slice(0, 3).join(', ') : ''));
        } catch (err) { K.toast('Could not read that file: ' + err.message); }
      };
      fr.readAsArrayBuffer(el.files[0]); el.value = '';
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ masters: team
  function teamHTML() {
    var tm = team(), asmOpt = function (sel) { return '<option value="">(ASM not set)</option>' + D().asms.concat(sel && D().asms.indexOf(sel) < 0 ? [sel] : []).map(function (a) { return '<option' + (a === sel ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join(''); };
    var tsmOpt = function (sel) { return '<option value="">(TSM not set)</option>' + tm.tsms.map(function (t) { return '<option' + (t.name === sel ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join(''); };
    return '<div class="row"><div class="card col"><h2>TSMs<span class="r">each TSM has one ASM</span></h2><div class="tw"><table class="t mtable"><tr><th>TSM</th><th>ASM</th><th>Territory</th><th class="n">TSEs</th><th></th></tr>' +
      tm.tsms.map(function (t, i) {
        return '<tr><td><input type="text" style="width:170px" data-tm="mName" data-arg="' + i + '" value="' + esc(t.name) + '"></td><td data-l="ASM"><select data-tm="mAsm" data-arg="' + i + '">' + asmOpt(t.asm) + '</select></td>' +
          '<td data-l="Territory"><input type="text" style="width:130px" data-tm="mTerr" data-arg="' + i + '" value="' + esc(t.territory || '') + '"></td><td class="n" data-l="TSEs">' + tsesOf(t.name).length + '</td>' +
          '<td class="act"><button class="btn s danger" data-act="tmDelM" data-arg="' + i + '">Remove</button></td></tr>';
      }).join('') + '</table></div><div style="margin-top:12px"><button class="btn" data-act="tmAddM">+ Add TSM</button></div></div>' +
      '<div class="card col"><h2>TSEs<span class="r">each TSE has one TSM</span></h2><div class="tw"><table class="t mtable"><tr><th>TSE</th><th>TSM</th><th>HQ</th><th class="n">Distributors</th><th></th></tr>' +
      tm.tses.map(function (e, i) {
        return '<tr><td><input type="text" style="width:170px" data-tm="eName" data-arg="' + i + '" value="' + esc(e.name) + '"></td><td data-l="TSM"><select data-tm="eTsm" data-arg="' + i + '">' + tsmOpt(e.tsm) + '</select></td>' +
          '<td data-l="HQ"><input type="text" style="width:120px" data-tm="eHq" data-arg="' + i + '" value="' + esc(e.hq || '') + '"></td><td class="n" data-l="Distributors">' + distsOfTse(e.name).length + '</td>' +
          '<td class="act"><button class="btn s danger" data-act="tmDelE" data-arg="' + i + '">Remove</button></td></tr>';
      }).join('') + '</table></div><div style="margin-top:12px"><button class="btn" data-act="tmAddE">+ Add TSE</button></div></div></div>' +
      '<div class="small muted">The distributor\'s TSE is set in Masters > Distributors. Choosing a TSE there also sets the distributor\'s ASM (TSE > TSM > ASM).</div>';
  }
  function teamActions() {
    return {
      tmAddM: function () { team().tsms.push({ name: 'NEW TSM ' + (team().tsms.length + 1), asm: '', territory: '' }); K.save(); K.render(); },
      tmAddE: function () { team().tses.push({ name: 'NEW TSE ' + (team().tses.length + 1), tsm: '', hq: '' }); K.save(); K.render(); },
      tmDelM: function (i) { var t = team().tsms[+i]; K.confirm('Remove ' + esc(t.name) + '?', 'Its TSEs stay, with no TSM.', 'Remove', function () { team().tses.forEach(function (e) { if (e.tsm === t.name) e.tsm = ''; }); team().tsms.splice(+i, 1); K.save(); K.render(); }, true); },
      tmDelE: function (i) { var e = team().tses[+i]; K.confirm('Remove ' + esc(e.name) + '?', 'Distributors keep the name typed as TSE.', 'Remove', function () { team().tses.splice(+i, 1); K.save(); K.render(); }, true); }
    };
  }
  function teamChange(el) {
    var f = el.getAttribute('data-tm'); if (!f) return false;
    var i = +el.getAttribute('data-arg'), v = el.value.trim(), tm = team();
    if (f === 'mName' && v) { var old = tm.tsms[i].name; tm.tsms[i].name = v; tm.tses.forEach(function (e) { if (e.tsm === old) e.tsm = v; }); renameIn(old, v, ['req', 'sent']); }
    if (f === 'mAsm') { tm.tsms[i].asm = v; syncAsm(); }
    if (f === 'mTerr') tm.tsms[i].territory = v;
    if (f === 'eName' && v) { var o2 = tm.tses[i].name; tm.tses[i].name = v; D().dists.forEach(function (x) { if (x.tse === o2) x.tse = v; }); renameIn(o2, v, ['split', 'unA', 'unC']); }
    if (f === 'eTsm') { tm.tses[i].tsm = v; syncAsm(); }
    if (f === 'eHq') tm.tses[i].hq = v;
    K.save(); K.toast('Saved'); if (f === 'mAsm' || f === 'eTsm' || /Name/.test(f)) K.render();
    return true;
  }
  function renameIn(o, n, keys) { var s = D().sch || {}; Object.keys(s).forEach(function (ym) { keys.forEach(function (k) { if (s[ym][k] && s[ym][k][o]) { s[ym][k][n] = s[ym][k][o]; delete s[ym][k][o]; } }); }); }
  // a distributor's ASM follows its TSE (TSE > TSM > ASM) when the TSE is in the team list
  function syncAsm() { D().dists.forEach(function (x) { var c = chainOfTse(x.tse); if (c.asm) x.asm = c.asm; }); }
  function tseOptions(sel) {
    var tm = team(), list = tm.tses.map(function (e) { return e.name; });
    return '<option value="">(TSE not set)</option>' + list.concat(sel && list.indexOf(sel) < 0 ? [sel] : []).map(function (n) { return '<option' + (n === sel ? ' selected' : '') + '>' + esc(n) + (sel === n && list.indexOf(n) < 0 ? ' (not in Team)' : '') + '</option>'; }).join('');
  }

  // ------------------------------------------------------------------ sample data for testing
  function sample(ym) {
    if (!started(ym)) startMonth(ym);
    var m = month(ym), seed = 7; function rnd(n) { seed = (seed * 9301 + 49297) % 233280; return Math.floor(seed / 233280 * n); }
    var slabs = cpSlabs(m);
    team().tsms.forEach(function (t, ti) {
      slabs.forEach(function (p) {
        var q = 5 + rnd(40); set2(m.req, t.name, p.id, q);
        var s = rnd(5) === 0 ? q - 5 : rnd(7) === 0 ? q + 5 : q; set2(m.sent, t.name, p.id, Math.max(0, s));
        var es = tsesOf(t.name), left = Math.max(0, s);
        es.forEach(function (e, i) {
          var give = Math.max(0, i === es.length - 1 ? left - (ti === 1 && i === 1 ? 2 : 0) : Math.floor(left / 2)); left -= give; set2(m.split, e.name, p.id, give);
          var used = Math.floor(give * (0.3 + rnd(40) / 100)), unused = give - used - (rnd(6) === 0 ? 1 : 0);
          set2(m.unA, e.name, p.id, Math.max(0, unused)); set2(m.unC, e.name, p.id, Math.max(0, unused + (rnd(8) === 0 ? -1 : 0)));
          var ds = distsOfTse(e.name);
          ds.forEach(function (x, j) {
            var c = j === ds.length - 1 ? used : Math.floor(used / ds.length); used -= c;
            if (c) { m.seal[x.id] = m.seal[x.id] || {}; m.seal[x.id][p.id] = { c: c }; }
          });
        });
      });
      D().asms.forEach(function (a) { m.reqAt[a] = m.splitAt[a] = m.unAAt[a] = Date.now(); });
    });
    m.plan.filter(function (p) { return p.inv; }).forEach(function (p) {
      D().dists.forEach(function (x, i) { if (i % 4 === 1) { m.seal[x.id] = m.seal[x.id] || {}; var o = m.seal[x.id][p.id] || {}; o.i = 1 + rnd(2); m.seal[x.id][p.id] = o; } });
    });
    m.sentAt = Date.now();
    K.save();
  }

  return { html: html, actions: actions, teamActions: teamActions, onInput: onInput, onChange: onChange, teamChange: teamChange, teamHTML: teamHTML, tseOptions: tseOptions, syncAsm: syncAsm, chainOfTse: chainOfTse,
    sample: sample, buildExcel: buildExcel, splitExcel: splitExcel, readSplit: readSplit, month: month, tseRow: tseRow, agg: agg, st: st, team: team };
};
