/* Cutee ERP - demo shell. DEMO data only; everything is saved in this browser (localStorage). */
(function(){
var KEY='cuteeErpDemo_v1', D=window.DEMO, app=document.getElementById('app');
var GOOGLE_ROLES=['admin','md','gm','disp','asm','rsm'];
var HISTORY={SO101:14,SO102:9,TM01:5,DB01:2,DR01:18,AS01:6};

/* ---- link to the invoice + dispatch demos (same website = same browser storage) ---- */
var LINK={inv:{key:'cuteeInvoice.v1',dir:'../invoice/'},disp:{key:'cuteeDispatch.v1',dir:'../dispatch/'}};
var STARTERS={};
function readStore(k){try{return JSON.parse(localStorage.getItem(LINK[k].key));}catch(e){return null;}}
function writeStore(k,d){localStorage.setItem(LINK[k].key,JSON.stringify(d));}
// read the app's own demo starter lists (its data.js) without loading it into this page
function loadStarter(k){
  if(STARTERS[k]) return Promise.resolve(STARTERS[k]);
  return fetch(LINK[k].dir+'data.js').then(function(r){return r.text();}).then(function(t){var w={};new Function('window',t)(w);STARTERS[k]=w;return w;});
}
function ensureStore(k){
  var d=readStore(k); if(d) return Promise.resolve(d);
  return loadStarter(k).then(function(w){
    var c=function(x){return JSON.parse(JSON.stringify(x));};
    d=k==='inv'?{v:1,products:c(w.START_PRODUCTS),ss:c(w.START_SS),dists:c(w.START_DISTS),asms:w.START_ASMS.slice(),bills:[],abills:[],role:'company',mastersFrom:'',team:c(w.START_TEAM),sch:{},teamV:1}
      :{v:1,ss:c(w.START_SS),vehicles:w.START_VEHICLES.slice(),products:c(w.START_PRODUCTS),loads:[],seq:1,lastAutoBackup:''};
    writeStore(k,d); return d;
  });
}
function ensureBoth(){return Promise.all([ensureStore('inv'),ensureStore('disp')]);}
function invRoleFor(u){return u.role==='asm'?(u.invAsm||'ASM NORTH'):'company';}
function ymNow(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2);}
function isoNow(){var d=new Date();return ymNow()+'-'+('0'+d.getDate()).slice(-2);}
function rs(n){n=Math.round(n||0);if(n>=1e7)return 'Rs '+(n/1e7).toFixed(2)+' Cr';if(n>=1e5)return 'Rs '+(n/1e5).toFixed(2)+' L';return 'Rs '+n.toLocaleString('en-IN');}

function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function clone(o){return JSON.parse(JSON.stringify(o));}
function fresh(){return {people:clone(D.people),access:clone(D.access),codes:{},devices:{},log:[],faDone:false,
  settings:{month:'2026-12',slabs:'80% = 2000, 90% = 3000, 100% = 4000',holidays:'25 Dec 2026',timing:'First call 10:00, last call 5:30'}};}
var S; try{S=JSON.parse(localStorage.getItem(KEY))||fresh();}catch(e){S=fresh();}
function save(){localStorage.setItem(KEY,JSON.stringify(S));}
// every person who already has a PIN starts as "known on this device"
S.people.forEach(function(p){ if(p.pin && S.devices[p.code]===undefined) S.devices[p.code]=true; });
save();

var V={screen:'login',step:'choose',msg:'',phone:'',user:sessionStorage.getItem('cuteeErpUser')||'',page:'home',tab:'people',edit:'',menu:false,note:''};
if(V.user && person(V.user) && person(V.user).status==='active') V.screen='shell'; else V.user='';

function person(code){for(var i=0;i<S.people.length;i++) if(S.people[i].code===code) return S.people[i]; return null;}
function roleName(r){for(var i=0;i<D.roles.length;i++) if(D.roles[i][0]===r) return D.roles[i][1]; return r;}
function me(){return person(V.user);}
function log(t){var u=me(); S.log.unshift({at:new Date().toLocaleString(),by:u?u.name:'Login screen',t:t}); save();}
function acc(mod,role){return (S.access[mod]||{})[role]||'';}
function initials(n){return n.split(' ').map(function(w){return w[0];}).join('').slice(0,2).toUpperCase();}

/* ---------- LOGIN ---------- */
function loginView(){
  var h='<div class="login"><div class="brand"><img src="img/cutee.png" alt="Cutee"><img src="img/goodbuy.png" alt="GoodBuy"><h1>Cutee ERP</h1></div>';
  h+='<p class="muted">DEMO with made-up people. Nothing here is real data. What you change stays in this browser only.</p>';
  if(V.step==='choose'){
    h+='<div class="two"><div class="card"><h2 style="font-size:18px">Office staff</h2><p class="muted">Company Google mail. Admin, MD, GM office, dispatch, RSM and ASM on PC.</p>';
    h+='<p class="muted" style="margin:8px 0 0">Demo of the Google account chooser:</p>';
    S.people.filter(function(p){return GOOGLE_ROLES.indexOf(p.role)>=0 && p.email;}).forEach(function(p){
      h+='<button class="gacc" data-g="'+esc(p.code)+'"><span class="dot">'+esc(initials(p.name))+'</span><span><b>'+esc(p.name)+'</b><br><span class="muted">'+esc(p.email)+'</span></span></button>';});
    h+='</div><div class="card"><h2 style="font-size:18px">Field staff and distributors</h2><p class="muted">Phone number (the one in FieldAssist, or in our master for distributors) + 4-digit PIN.</p>';
    h+='<label for="ph">Phone number</label><input id="ph" inputmode="numeric" maxlength="10" placeholder="10 digits" value="'+esc(V.phone)+'">';
    h+='<div style="margin-top:12px"><button class="btn" id="phgo">Next</button></div>';
    h+='<div class="hint" style="margin-top:14px">Demo numbers (PIN 1234):<br>TSE 9000000013 &middot; TSE 9000000014 &middot; TSM 9000000012<br>ASM 9000000011 &middot; RSM 9000000010 &middot; Distributor 9000000020 &middot; Driver 9000000030</div>';
    h+='</div></div>';
  } else {
    var p=person(V.pending);
    h+='<div class="card" style="max-width:420px"><div class="row"><span class="dot">'+esc(initials(p.name))+'</span><div><b>'+esc(p.name)+'</b><div class="muted">'+esc(roleName(p.role))+' &middot; '+esc(p.phone)+'</div></div></div>';
    if(V.step==='pin'){
      h+='<label for="pin">PIN</label><input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="4 digits">';
      h+='<div class="row" style="margin-top:12px"><button class="btn" id="pingo">Log in</button><button class="btn light" id="back">Back</button></div>';
      h+='<p style="margin-top:14px"><a href="#" id="forgot">New phone or forgot PIN?</a></p>';
    } else if(V.step==='code'){
      var giver=p.role==='dist'?'your ASM':'the admin';
      h+='<p class="muted" style="margin-top:12px">This phone is new for this account (or the PIN was forgotten). Ask '+giver+' for a 6-digit code. No SMS: they give it by call, WhatsApp or in person.</p>';
      h+='<label for="cd">6-digit code</label><input id="cd" inputmode="numeric" maxlength="6">';
      h+='<div class="row" style="margin-top:12px"><button class="btn" id="cdgo">Check code</button><button class="btn light" id="back">Back</button></div>';
      h+='<div class="hint" style="margin-top:12px">Demo: log in as Admin (or as the ASM for a distributor) and use "Give new-device code".</div>';
    } else if(V.step==='setpin'){
      h+='<p class="muted" style="margin-top:12px">Code accepted. Set a new 4-digit PIN. Your old entries are on the company server, so they show again.</p>';
      h+='<label for="np">New PIN</label><input id="np" type="password" inputmode="numeric" maxlength="4"><label for="np2">PIN again</label><input id="np2" type="password" inputmode="numeric" maxlength="4">';
      h+='<div class="row" style="margin-top:12px"><button class="btn" id="npgo">Save PIN and log in</button></div>';
    }
    h+='</div>';
  }
  if(V.msg) h+='<div class="err" style="max-width:560px">'+esc(V.msg)+'</div>';
  return h+'</div>';
}
function startSession(code){V.user=code;V.screen='shell';V.page='home';V.step='choose';V.msg='';V.phone='';sessionStorage.setItem('cuteeErpUser',code);log('Logged in');}
function bindLogin(){
  on('[data-g]','click',function(){var p=person(this.dataset.g); if(p.status!=='active'){V.msg='This account is '+p.status+'. Ask the admin.';return render();} startSession(p.code); render();});
  on('#phgo','click',function(){
    var ph=val('#ph').replace(/\D/g,''); V.phone=ph; V.msg='';
    if(ph.length!==10){V.msg='Type the 10-digit number.';return render();}
    var p=S.people.filter(function(x){return x.phone===ph && x.status==='active';})[0];
    if(!p){var any=S.people.filter(function(x){return x.phone===ph;})[0];
      V.msg=any?'This number\u2019s account is '+any.status+'. Ask the admin.':'Number not found in the master. Ask the admin to add it.'; return render();}
    V.pending=p.code; V.step=(p.pin && S.devices[p.code])?'pin':'code'; render();});
  on('#pingo','click',function(){var p=person(V.pending); if(val('#pin')===p.pin) startSession(p.code); else V.msg='Wrong PIN.'; render();});
  on('#forgot','click',function(e){e.preventDefault();V.step='code';V.msg='';render();});
  on('#back','click',function(){V.step='choose';V.msg='';render();});
  on('#cdgo','click',function(){var p=person(V.pending), c=val('#cd');
    if(c && S.codes[p.code]===c){delete S.codes[p.code]; save(); V.step='setpin'; V.msg='';}
    else V.msg='Code not right, or already used. Each code works once.'; render();});
  on('#npgo','click',function(){var a=val('#np'),b=val('#np2'),p=person(V.pending);
    if(!/^\d{4}$/.test(a)){V.msg='PIN must be 4 digits.';return render();}
    if(a!==b){V.msg='The two PINs are not the same.';return render();}
    p.pin=a; S.devices[p.code]=true; save(); startSession(p.code); log('Set a new PIN on a new device'); render();});
}

/* ---------- SHELL ---------- */
function shellView(){
  var u=me(), mods=D.modules.filter(function(m){return acc(m.id,u.role);});
  if(!mods.some(function(m){return m.id===V.page;})) V.page='home';
  var h='<header class="top"><button class="menubtn" id="mb">Menu</button><img src="img/cutee.png" alt="Cutee" style="height:30px;background:#fff;border-radius:6px;padding:2px 4px"><b style="font-size:17px">Cutee ERP</b><span class="badge" style="background:rgba(255,255,255,.2);color:#fff">DEMO</span>';
  h+='<div class="who"><b>'+esc(u.name)+'</b>'+esc(roleName(u.role))+' &middot; '+esc(u.code)+' &middot; <a href="#" id="out" style="color:#fff">Log out</a></div></header>';
  h+='<div class="shell"><nav class="side'+(V.menu?' open':'')+'" aria-label="Menu">';
  ['Start','Daily entry','Results','Setup'].forEach(function(g){
    var it=mods.filter(function(m){return m.g===g;}); if(!it.length) return;
    h+='<div class="g">'+g+'</div>';
    it.forEach(function(m){h+='<button data-p="'+m.id+'" class="'+(m.id===V.page?'on':'')+'"><span>'+esc(m.name)+(acc(m.id,u.role)==='v'?' (view)':'')+'</span><small>'+esc(m.dev||'')+'</small></button>';});
  });
  h+='</nav><main class="content">'+page(u,mods)+'</main></div>';
  return h;
}
function page(u,mods){
  if(V.page==='home') return homeView(u,mods);
  if(V.page==='masters') return mastersView();
  if(V.page==='admin') return adminView();
  if(V.page==='imp') return importView();
  var m=D.modules.filter(function(x){return x.id===V.page;})[0];
  var bc={'Mockup done':'g','Demo app':'g','Inside invoice demo':'g','Not built':'b'}[m.status]||'';
  var h='<h2>'+esc(m.name)+' <span class="badge '+bc+'">'+esc(m.status)+'</span></h2>';
  if(acc(m.id,u.role)==='v') h+='<p class="muted">You can view this module but not enter data.</p>';
  h+='<p style="max-width:720px;line-height:1.5">'+esc(m.does)+'</p><div class="grid" style="max-width:820px">';
  h+='<div class="card"><div class="muted">Who uses it</div><b>'+esc(m.who)+'</b></div><div class="card"><div class="muted">Where</div><b>'+esc(m.dev)+'</b></div></div>';
  if(m.embed){
    var who=invRoleFor(u);
    h='<div class="row" style="justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">'+esc(m.name)+'</h2><span class="muted">'+(m.embed==='inv'?'Opened as: <b>'+esc(who==='company'?'Company':who)+'</b> (from your ERP login)':'Opened as: '+esc(roleName(u.role)))+' &middot; <a target="_blank" rel="noopener" href="'+esc(m.link)+'">open in new tab</a></span></div>';
    if(acc(m.id,u.role)==='v') h+='<p class="hint" style="margin:0 0 8px">You have view-only access. The app itself does not lock entry yet: that comes with the real login.</p>';
    if(m.id==='sch') h+='<p class="hint" style="margin:0 0 8px">Schemes and coupons is inside the invoice app: use its "Scheme and coupon" menu.</p>';
    return h+'<iframe id="appframe" title="'+esc(m.name)+'" style="width:100%;height:calc(100vh - 150px);min-height:560px;border:1px solid #E5DDD8;border-radius:12px;background:#fff" data-src="'+esc(m.link)+'"></iframe>';
  }
  if(m.link) h+='<p style="margin-top:18px"><a class="btn" style="text-decoration:none;display:inline-block" target="_blank" rel="noopener" href="'+esc(m.link)+'">'+esc(m.linkText)+'</a></p>';
  else h+='<p class="muted" style="margin-top:18px">Not built yet. This page shows where it will sit in the menu and who gets it.</p>';
  return h;
}
function homeView(u,mods){
  var h='<h2>Hello, '+esc(u.name)+'</h2><p class="muted">Your menu shows only what a '+esc(roleName(u.role))+' gets. Admin can change this in Admin &rsaquo; Role access.</p>';
  var t=(D.tasks[u.role]||[]).filter(function(x){return acc(x[1],u.role);});
  if(t.length){h+='<div class="card list" style="margin:14px 0"><b>Waiting for you</b>';
    t.forEach(function(x){var m=D.modules.filter(function(y){return y.id===x[1];})[0];h+='<div><span>'+esc(x[0])+'</span><a href="#" data-p="'+x[1]+'">'+esc(m.name)+'</a></div>';});h+='</div>';}
  h+=liveNumbers(u);
  if(u.role==='asm'){
    var mine=S.people.filter(function(p){return p.role==='dist' && p.mgr===u.code;});
    h+='<div class="card" style="margin-bottom:14px"><b>Distributor setup codes</b><p class="muted">Give a one-time code when a distributor logs in for the first time, changes phone, or forgets the PIN.</p>';
    mine.forEach(function(p){h+='<div class="row" style="justify-content:space-between;border-top:1px solid #F0EAE6;padding:8px 0"><span>'+esc(p.name)+' &middot; '+esc(p.phone)+'</span>'+codeCell(p)+'</div>';});
    h+='</div>';
  }
  h+='<div class="grid">';
  mods.filter(function(m){return m.id!=='home';}).forEach(function(m){h+='<button class="tile" data-p="'+m.id+'"><b>'+esc(m.name)+'</b><span class="muted">'+esc(m.dev||'')+(acc(m.id,u.role)==='v'?' &middot; view only':'')+'</span></button>';});
  h+='</div><p class="muted" style="margin-top:18px">Your past entries (demo count): '+(HISTORY[u.code]||0)+'. They are stored under your FA code '+esc(u.code)+', not under your phone number.</p>';
  return h;
}
function liveNumbers(u){
  var cards=[], inv=readStore('inv'), dp=readStore('disp'), ym=ymNow(), today=isoNow();
  if(acc('inv',u.role)&&inv){
    if(invRoleFor(u)==='company'){var b=(inv.bills||[]).filter(function(x){return (x.date||'').slice(0,7)===ym;});
      cards.push(['S.S. bills this month',b.length,rs(b.reduce(function(a,x){return a+(+x.amount||0);},0))+' (from invoice app)']);
      var a=(inv.abills||[]).filter(function(x){return (x.date||'').slice(0,7)===ym;}); cards.push(['ASM bills this month',a.length,'from invoice app']);}
    else {var mine=(inv.abills||[]).filter(function(x){return x.asm===invRoleFor(u)&&(x.date||'').slice(0,7)===ym;});
      cards.push(['My bills this month',mine.length,rs(mine.reduce(function(a2,x){return a2+(+x.value||0);},0))+' (from invoice app)']);}
  }
  if(acc('disp',u.role)&&dp){
    var t=(dp.loads||[]).filter(function(l){return l.date===today;}), mo=(dp.loads||[]).filter(function(l){return (l.date||'').slice(0,7)===ym;});
    cards.push(['Loads today',t.length,'from dispatch app']); cards.push(['Loads this month',mo.length,'from dispatch app']);
  }
  if(!cards.length) return '';
  var h='<div class="grid" style="margin:14px 0">';
  cards.forEach(function(c){h+='<div class="card"><div class="muted">'+esc(c[0])+'</div><div style="font-size:26px;font-weight:700;margin:4px 0">'+esc(c[1])+'</div><div class="muted">'+esc(c[2])+'</div></div>';});
  return h+'</div>';
}
function codeCell(p){
  if(S.codes[p.code]) return '<span>Code: <span class="code">'+S.codes[p.code]+'</span></span>';
  return '<button class="btn small light" data-code="'+esc(p.code)+'">Give new-device code</button>';
}

/* ---------- MASTERS ---------- */
function mastersView(){
  var h='<h2>Masters</h2><p class="muted">Entered once, used by every module. Fix a name here and it is fixed everywhere.</p><div class="tabs">';
  [['people','People'],['ss','S.S. (shared)'],['dist','Distributors (shared)'],['prod','Products'],['veh','Vehicles']].forEach(function(t){h+='<button data-tab="'+t[0]+'" class="'+(V.tab===t[0]?'on':'')+'">'+t[1]+'</button>';});
  h+='</div>';
  if(V.tab==='people'){
    if(V.edit){var p=person(V.edit);
      h+='<div class="card" style="max-width:560px;margin-bottom:14px"><b>Edit '+esc(p.name)+'</b> <span class="muted">FA code '+esc(p.code)+' (cannot change: data is stored under it)</span>';
      h+='<label for="e_name">Name</label><input id="e_name" value="'+esc(p.name)+'"><label for="e_role">Role</label><select id="e_role">';
      D.roles.forEach(function(r){h+='<option value="'+r[0]+'"'+(r[0]===p.role?' selected':'')+'>'+r[1]+'</option>';});
      h+='</select><label for="e_phone">Phone (login)</label><input id="e_phone" inputmode="numeric" maxlength="10" value="'+esc(p.phone)+'"><label for="e_email">Email (optional, company Google mail for PC login)</label><input id="e_email" value="'+esc(p.email)+'">';
      h+='<label for="e_area">Territory / place</label><input id="e_area" value="'+esc(p.area)+'"><div class="row" style="margin-top:12px"><button class="btn" id="esave">Save</button><button class="btn light" id="ecancel">Cancel</button></div><div id="emsg"></div></div>';}
    h+='<div class="tablebox"><table><thead><tr><th>FA code</th><th>Name</th><th>Role</th><th>Phone (login)</th><th>Email (optional)</th><th>Manager</th><th>Territory</th><th>Status</th><th>Entries</th><th></th></tr></thead><tbody>';
    S.people.forEach(function(p){var m=person(p.mgr);
      h+='<tr><td>'+esc(p.code)+'</td><td>'+esc(p.name)+'</td><td>'+esc(roleName(p.role))+'</td><td>'+esc(p.phone)+'</td><td>'+esc(p.email||'-')+'</td><td>'+esc(m?m.name:'-')+'</td><td>'+esc(p.area)+'</td><td>'+statusBadge(p.status)+'</td><td>'+(HISTORY[p.code]||0)+'</td><td><button class="btn small light" data-edit="'+esc(p.code)+'">Edit</button></td></tr>';});
    h+='</tbody></table></div>';
  } else if(V.tab==='ss'||V.tab==='dist'||V.tab==='prod'){
    h+=sharedMasters();
  } else {
    var T={dist:[['Code','Name exactly as on GM bill','Place','Phone (login)','S.S.'],D.distributors],ss:[['Code','Full name','State','Invoice series'],D.ss],
      prod:[['Pack (size name)','Level','Variants'],D.products],veh:[['Vehicle','Type','Next paper expiry'],D.vehicles]}[V.tab];
    h+='<div class="tablebox"><table><thead><tr>'+T[0].map(function(c){return '<th>'+esc(c)+'</th>';}).join('')+'</tr></thead><tbody>';
    T[1].forEach(function(r){h+='<tr>'+r.map(function(c){return '<td>'+esc(c||'-')+'</td>';}).join('')+'</tr>';});
    h+='</tbody></table></div><p class="muted">Read-only in this demo.</p>';
  }
  return h;
}
function sharedMasters(){
  var inv=readStore('inv'), dp=readStore('disp');
  if(!inv||!dp) return '<div class="card"><p>Loading the lists from the invoice and dispatch apps...</p></div>';
  var h='';
  if(V.tab==='ss'){
    h+='<p class="muted">One S.S. list for both apps. A change here goes into the invoice app and the dispatch app.</p>';
    var ids={}; (inv.ss||[]).concat(dp.ss||[]).forEach(function(x){ids[x.id]=1;});
    h+='<div class="tablebox"><table><thead><tr><th>ID</th><th>Name (edit and Save)</th><th>In invoice app</th><th>In dispatch app</th><th></th></tr></thead><tbody>';
    Object.keys(ids).sort(function(a,b){return (+a.slice(1))-(+b.slice(1));}).forEach(function(id){
      var a=(inv.ss||[]).filter(function(x){return x.id===id;})[0], b=(dp.ss||[]).filter(function(x){return x.id===id;})[0], nm=(a||b).name;
      var diff=a&&b&&a.name!==b.name;
      h+='<tr><td>'+esc(id)+'</td><td><input data-ssname="'+esc(id)+'" value="'+esc(nm)+'" style="min-width:240px"></td><td>'+(a?esc(a.name):'<span class="badge r">missing</span>')+'</td><td>'+(b?esc(b.name):'<span class="badge r">missing</span>')+(diff?' <span class="badge o">different</span>':'')+'</td><td><button class="btn small" data-sssave="'+esc(id)+'">Save to both</button></td></tr>';});
    h+='</tbody></table></div><div class="row" style="margin-top:12px"><input id="newss" placeholder="New S.S. full name" style="max-width:320px"><button class="btn small" id="addss">Add to both apps</button></div>';
    h+='<p class="hint" style="margin-top:12px">Found while joining them: the demo apps already have different S.S. lists (invoice 5, dispatch 7). In the real ERP there is only one list, so this cannot happen.</p>';
  } else if(V.tab==='dist'){
    h+='<p class="muted">Distributors live in the invoice app today (dispatch does not use them). Rename here and the invoice app shows the new name.</p><div class="tablebox"><table><thead><tr><th>ID</th><th>Name</th><th>S.S.</th><th>ASM</th><th></th></tr></thead><tbody>';
    (inv.dists||[]).forEach(function(d){var ss=(inv.ss||[]).filter(function(x){return x.id===d.ssId;})[0];
      h+='<tr><td>'+esc(d.id)+'</td><td><input data-dname="'+esc(d.id)+'" value="'+esc(d.name)+'" style="min-width:220px"></td><td>'+esc(ss?ss.name:'-')+'</td><td>'+esc(d.asm||'-')+'</td><td><button class="btn small" data-dsave="'+esc(d.id)+'">Save</button></td></tr>';});
    h+='</tbody></table></div>';
  } else {
    var packs=(inv.products||[]).map(function(p){return p.name;}), groups={};
    (dp.products||[]).forEach(function(p){(groups[p.group]=groups[p.group]||[]).push(p.name);});
    h+='<p class="muted">Read-only. The two apps keep products at different levels today.</p><div class="two"><div class="card"><b>Invoice app: '+packs.length+' packs</b><div class="list">';
    packs.forEach(function(n){h+='<div><span>'+esc(n)+'</span></div>';});
    h+='</div></div><div class="card"><b>Dispatch app: '+(dp.products||[]).length+' variants in '+Object.keys(groups).length+' groups</b><div class="list">';
    Object.keys(groups).forEach(function(g){h+='<div><span>'+esc(g)+'</span><span class="muted">'+groups[g].length+' variants</span></div>';});
    h+='</div></div></div><p class="hint" style="margin-top:12px">For the real ERP: one product master with pack AND variant (pack = what bills and targets use, variant = what dispatch and stock use). Names also differ a little (e.g. GLAZE ON vs GLAZON) and need one spelling.</p>';
  }
  return h;
}
function statusBadge(s){return '<span class="badge '+({active:'g',blocked:'r',closed:''}[s]||'')+'">'+esc(s)+'</span>';}

/* ---------- ADMIN ---------- */
function adminView(){
  var h='<h2>Admin</h2><div class="tabs">';
  [['users','Users and logins'],['access','Role access'],['settings','Month settings'],['log','Edit history']].forEach(function(t){h+='<button data-tab="'+t[0]+'" class="'+(V.tab===t[0]?'on':'')+'">'+t[1]+'</button>';});
  h+='</div>';
  if(['users','access','settings','log'].indexOf(V.tab)<0) V.tab='users';
  if(V.tab==='users'){
    h+='<p class="muted">Block now = the same day someone leaves, before FieldAssist sync. New-device code = for a new phone or forgotten PIN (works once).</p>';
    h+='<div class="tablebox"><table><thead><tr><th>Name</th><th>Role</th><th>Login</th><th>Status</th><th>New-device code</th><th></th></tr></thead><tbody>';
    S.people.forEach(function(p){var g=GOOGLE_ROLES.indexOf(p.role)>=0&&p.email;
      h+='<tr><td>'+esc(p.name)+'<div class="muted">'+esc(p.code)+'</div></td><td>'+esc(roleName(p.role))+'</td><td>'+(g?'Google: '+esc(p.email)+'<br>':'')+'Phone: '+esc(p.phone)+(p.pin?'':' <span class="badge o">no PIN yet</span>')+'</td><td>'+statusBadge(p.status)+'</td><td>'+(p.status==='active'?codeCell(p):'-')+'</td><td>';
      if(p.status==='active' && p.code!==V.user) h+='<button class="btn small grey" data-block="'+esc(p.code)+'">Block now</button>';
      if(p.status==='blocked') h+='<button class="btn small light" data-unblock="'+esc(p.code)+'">Unblock</button>';
      h+='</td></tr>';});
    h+='</tbody></table></div>';
  } else if(V.tab==='access'){
    h+='<p class="muted">Change a cell and that role\u2019s menu changes at once. Log in as that role to check.</p><div class="tablebox"><table><thead><tr><th>Module</th>';
    D.roles.forEach(function(r){h+='<th>'+esc(r[1])+'</th>';}); h+='</tr></thead><tbody>';
    D.modules.filter(function(m){return m.id!=='home';}).forEach(function(m){h+='<tr><td><b>'+esc(m.name)+'</b></td>';
      D.roles.forEach(function(r){var v=acc(m.id,r[0]), lock=(r[0]==='admin'&&m.id==='admin');
        h+='<td><select aria-label="'+esc(m.name+' for '+r[1])+'" data-acc="'+m.id+'|'+r[0]+'"'+(lock?' disabled':'')+'><option value=""'+(v===''?' selected':'')+'>-</option><option value="u"'+(v==='u'?' selected':'')+'>Use</option><option value="v"'+(v==='v'?' selected':'')+'>View</option></select></td>';});
      h+='</tr>';});
    h+='</tbody></table></div>';
  } else if(V.tab==='settings'){
    var s=S.settings;
    h+='<div class="card" style="max-width:560px"><p class="muted">Rules that change every month live here, never inside the code.</p>';
    h+='<label for="s_month">Month</label><input id="s_month" type="month" value="'+esc(s.month)+'"><label for="s_slabs">TSE incentive slabs</label><input id="s_slabs" value="'+esc(s.slabs)+'"><label for="s_hol">Holidays</label><input id="s_hol" value="'+esc(s.holidays)+'"><label for="s_tim">Field timing</label><input id="s_tim" value="'+esc(s.timing)+'">';
    h+='<div style="margin-top:12px"><button class="btn" id="ssave">Save settings</button></div>'+(V.note?'<div class="ok">'+esc(V.note)+'</div>':'')+'</div>';
  } else {
    h+='<div class="card list"><b>Who changed what</b>';
    if(!S.log.length) h+='<div class="muted">Nothing yet.</div>';
    S.log.slice(0,80).forEach(function(l){h+='<div><span>'+esc(l.t)+' <span class="muted">by '+esc(l.by)+'</span></span><span class="muted">'+esc(l.at)+'</span></div>';});
    h+='</div>';
  }
  h+='<p style="margin-top:20px"><button class="btn small grey" id="reset">Reset all demo data</button></p>';
  return h;
}

/* ---------- DATA IMPORTS ---------- */
function importView(){
  var f=D.faPending, old=person(f.left);
  var h='<h2>Data imports</h2><p class="muted">FieldAssist (people, beats, orders) and Tally (P1) come in on a schedule. In the real system this runs by itself every morning.</p>';
  h+='<div class="card" style="max-width:720px;margin-top:12px"><b>FieldAssist people sync</b>';
  if(!S.faDone){
    h+='<p>1 change waiting in FieldAssist: <b>'+esc(old.name)+'</b> ('+esc(old.code)+') has left, and phone <b>'+esc(f.newPerson.phone)+'</b> was given to new TSE <b>'+esc(f.newPerson.name)+'</b> ('+esc(f.newPerson.code)+').</p>';
    h+='<button class="btn" id="sync">Run sync now (demo)</button>';
  } else {
    h+='<div class="ok">Sync done. '+esc(old.name)+'\u2019s account is closed; '+(HISTORY[old.code]||0)+' past entries stay under '+esc(old.code)+' for reports and incentives. Phone '+esc(f.newPerson.phone)+' now opens '+esc(f.newPerson.name)+' ('+esc(f.newPerson.code)+') with an empty history.</div>';
    h+='<p class="muted">Try it: log out, log in with '+esc(f.newPerson.phone)+'. It asks for a new-device code (give it from Admin &rsaquo; Users), then a new PIN.</p>';
  }
  h+='</div><div class="card" style="max-width:720px;margin-top:12px"><b>Last pulls (demo)</b><div class="list"><div><span>FieldAssist masters</span><span class="muted">Today 9:00 AM</span></div><div><span>FieldAssist orders</span><span class="muted">Today 9:00 AM</span></div><div><span>Tally P1</span><span class="muted">Not connected yet</span></div></div></div>';
  return h;
}

/* ---------- render + events ---------- */
function on(sel,ev,fn){Array.prototype.forEach.call(app.querySelectorAll(sel),function(el){el.addEventListener(ev,fn);});}
function val(sel){var el=app.querySelector(sel);return el?el.value.trim():'';}
function render(){
  if(V.screen==='login'){app.innerHTML=loginView();bindLogin();return;}
  app.innerHTML=shellView();
  on('#mb','click',function(){V.menu=!V.menu;render();});
  on('#out','click',function(e){e.preventDefault();log('Logged out');V.user='';V.screen='login';sessionStorage.removeItem('cuteeErpUser');render();});
  on('[data-p]','click',function(e){e.preventDefault();V.page=this.dataset.p;V.menu=false;V.edit='';V.note='';V.tab=V.page==='admin'?'users':'people';render();window.scrollTo(0,0);});
  on('[data-tab]','click',function(){V.tab=this.dataset.tab;V.edit='';V.note='';render();});
  on('[data-code]','click',function(){var p=person(this.dataset.code);S.codes[p.code]=String(Math.floor(100000+Math.random()*900000));S.devices[p.code]=false;save();log('Gave a new-device code to '+p.name);render();});
  on('[data-block]','click',function(){var p=person(this.dataset.block);p.status='blocked';save();log('Blocked '+p.name);render();});
  on('[data-unblock]','click',function(){var p=person(this.dataset.unblock);p.status='active';save();log('Unblocked '+p.name);render();});
  on('[data-edit]','click',function(){V.edit=this.dataset.edit;render();window.scrollTo(0,0);});
  on('#ecancel','click',function(){V.edit='';render();});
  on('#esave','click',function(){var p=person(V.edit),ph=val('#e_phone').replace(/\D/g,'');
    if(ph.length!==10){app.querySelector('#emsg').innerHTML='<div class="err">Phone must be 10 digits.</div>';return;}
    var clash=S.people.filter(function(x){return x.phone===ph&&x.code!==p.code&&x.status==='active';})[0];
    if(clash){app.querySelector('#emsg').innerHTML='<div class="err">'+esc(clash.name)+' already uses this number. One active account per number.</div>';return;}
    p.name=val('#e_name')||p.name;p.role=app.querySelector('#e_role').value;p.phone=ph;p.email=val('#e_email');p.area=val('#e_area');save();log('Edited '+p.name+' in People master');V.edit='';render();});
  on('[data-acc]','change',function(){var k=this.dataset.acc.split('|');S.access[k[0]]=S.access[k[0]]||{};if(this.value)S.access[k[0]][k[1]]=this.value;else delete S.access[k[0]][k[1]];save();log('Role access: '+k[0]+' for '+roleName(k[1])+' = '+(this.value||'none'));});
  on('#ssave','click',function(){S.settings={month:val('#s_month'),slabs:val('#s_slabs'),holidays:val('#s_hol'),timing:val('#s_tim')};save();log('Saved month settings');V.note='Saved.';render();});
  on('#sync','click',function(){var f=D.faPending,old=person(f.left);old.status='closed';var n=clone(f.newPerson);S.people.push(n);S.faDone=true;save();log('FieldAssist sync: closed '+old.name+', opened '+n.name+' on '+n.phone);render();});
  on('[data-sssave]','click',function(){var id=this.dataset.sssave,nm=app.querySelector('[data-ssname="'+id+'"]').value.trim();if(!nm)return;
    ['inv','disp'].forEach(function(k){var d=readStore(k);var x=(d.ss||[]).filter(function(y){return y.id===id;})[0];if(x){x.name=nm;writeStore(k,d);}});log('Shared S.S. '+id+' renamed to '+nm+' (invoice + dispatch)');render();});
  on('#addss','click',function(){var nm=val('#newss');if(!nm)return;var inv=readStore('inv'),dp=readStore('disp');
    var n=1;(inv.ss||[]).concat(dp.ss||[]).forEach(function(x){n=Math.max(n,(+x.id.slice(1))+1);});var id='S'+n;
    inv.ss.push({id:id,name:nm,area:'',active:true});dp.ss.push({id:id,name:nm,region:'Kerala',code:'',code2:'',active:true});writeStore('inv',inv);writeStore('disp',dp);log('Added S.S. '+nm+' to both apps');render();});
  on('[data-dsave]','click',function(){var id=this.dataset.dsave,nm=app.querySelector('[data-dname="'+id+'"]').value.trim();if(!nm)return;var d=readStore('inv');
    var x=d.dists.filter(function(y){return y.id===id;})[0];x.name=nm;writeStore('inv',d);log('Distributor '+id+' renamed to '+nm);render();});
  var fr=app.querySelector('#appframe');
  if(fr){var u=me();ensureBoth().then(function(){var m=D.modules.filter(function(x){return x.id===V.page;})[0];
    if(m.embed==='inv'){var d=readStore('inv');d.role=invRoleFor(u);writeStore('inv',d);}
    fr.src=fr.dataset.src;});}
  if(V.page==='masters'&&['ss','dist','prod'].indexOf(V.tab)>=0&&(!readStore('inv')||!readStore('disp'))) ensureBoth().then(render);
  if(V.page==='home'&&(!readStore('inv')||!readStore('disp'))) ensureBoth().then(render);
  on('#reset','click',function(){if(!window.confirm('Reset all demo data in this browser?'))return;localStorage.removeItem(KEY);sessionStorage.removeItem('cuteeErpUser');location.reload();});
}
render();
})();
