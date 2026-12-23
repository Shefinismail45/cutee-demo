/* Cutee ERP - demo shell. DEMO data only; everything is saved in this browser (localStorage). */
(function(){
var KEY='cuteeErpDemo_v1', D=window.DEMO, app=document.getElementById('app');
var GOOGLE_ROLES=['admin','md','gm','disp','asm','rsm'];
var HISTORY={SO101:14,SO102:9,TM01:5,DB01:2,DR01:18,AS01:6};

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
  if(m.link) h+='<p style="margin-top:18px"><a class="btn" style="text-decoration:none;display:inline-block" target="_blank" rel="noopener" href="'+esc(m.link)+'">'+esc(m.linkText)+'</a></p>';
  else h+='<p class="muted" style="margin-top:18px">Not built yet. This page shows where it will sit in the menu and who gets it.</p>';
  return h;
}
function homeView(u,mods){
  var h='<h2>Hello, '+esc(u.name)+'</h2><p class="muted">Your menu shows only what a '+esc(roleName(u.role))+' gets. Admin can change this in Admin &rsaquo; Role access.</p>';
  var t=(D.tasks[u.role]||[]).filter(function(x){return acc(x[1],u.role);});
  if(t.length){h+='<div class="card list" style="margin:14px 0"><b>Waiting for you</b>';
    t.forEach(function(x){var m=D.modules.filter(function(y){return y.id===x[1];})[0];h+='<div><span>'+esc(x[0])+'</span><a href="#" data-p="'+x[1]+'">'+esc(m.name)+'</a></div>';});h+='</div>';}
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
function codeCell(p){
  if(S.codes[p.code]) return '<span>Code: <span class="code">'+S.codes[p.code]+'</span></span>';
  return '<button class="btn small light" data-code="'+esc(p.code)+'">Give new-device code</button>';
}

/* ---------- MASTERS ---------- */
function mastersView(){
  var h='<h2>Masters</h2><p class="muted">Entered once, used by every module. Fix a name here and it is fixed everywhere.</p><div class="tabs">';
  [['people','People'],['dist','Distributors'],['ss','S.S.'],['prod','Products'],['veh','Vehicles']].forEach(function(t){h+='<button data-tab="'+t[0]+'" class="'+(V.tab===t[0]?'on':'')+'">'+t[1]+'</button>';});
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
  } else {
    var T={dist:[['Code','Name exactly as on GM bill','Place','Phone (login)','S.S.'],D.distributors],ss:[['Code','Full name','State','Invoice series'],D.ss],
      prod:[['Pack (size name)','Level','Variants'],D.products],veh:[['Vehicle','Type','Next paper expiry'],D.vehicles]}[V.tab];
    h+='<div class="tablebox"><table><thead><tr>'+T[0].map(function(c){return '<th>'+esc(c)+'</th>';}).join('')+'</tr></thead><tbody>';
    T[1].forEach(function(r){h+='<tr>'+r.map(function(c){return '<td>'+esc(c||'-')+'</td>';}).join('')+'</tr>';});
    h+='</tbody></table></div><p class="muted">Read-only in this demo.</p>';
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
  on('#reset','click',function(){if(!window.confirm('Reset all demo data in this browser?'))return;localStorage.removeItem(KEY);sessionStorage.removeItem('cuteeErpUser');location.reload();});
}
render();
})();
