(function(){
'use strict';
var G=window.GDGC,$=G.$,$$=G.$$,esc=G.esc;
var overlay=$('#authOverlay'),user=null,lastFocus=null;

function toast(msg){var t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(function(){t.classList.remove('show')},3200)}
function api(path,opt){
  opt=opt||{};var o={method:opt.method||'GET',credentials:'same-origin',headers:{}};
  if(opt.body){o.headers['Content-Type']='application/json';o.body=JSON.stringify(opt.body)}
  return fetch(path,o).then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok){var e=new Error(j.error||'Request failed');e.fields=j.fields;e.status=r.status;throw e}return j})});
}

/* domains select */
fetch('/api/meta').then(function(r){return r.json()}).then(function(m){
  $('#r_domain').innerHTML='<option value="">Select…</option>'+m.domains.map(function(d){return '<option>'+esc(d)+'</option>'}).join('');
});

/* nav state */
function paintNav(){
  var login=$('#navLogin'),join=$('#navJoin');
  if(user){login.style.display='none';join.textContent='Hi, '+user.name.split(' ')[0];join.dataset.auth='me';join.classList.add('primary')}
  else{login.style.display='';join.textContent='Join as member';join.dataset.auth='register'}
}
api('/api/me').then(function(r){user=r.user;paintNav()}).catch(function(){user=null;paintNav()});

/* modal */
function show(pane){
  ['Register','Login','Me'].forEach(function(n){$('#pane'+n).hidden=(n.toLowerCase()!==pane)});
  $('#authTabs').style.display=pane==='me'?'none':'';
  $('#tabRegister').setAttribute('aria-selected',pane==='register');$('#tabLogin').setAttribute('aria-selected',pane==='login');
  if(pane==='me')paintMe();
}
function open(pane,domain){
  if(user&&pane!=='me')pane='me';
  lastFocus=document.activeElement;show(pane);
  overlay.classList.add('open');overlay.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
  if(domain&&!user){var s=$('#r_domain');for(var i=0;i<s.options.length;i++)if(s.options[i].value===domain)s.value=domain}
  setTimeout(function(){var f=$('#pane'+pane.charAt(0).toUpperCase()+pane.slice(1)+' input,#pane'+pane.charAt(0).toUpperCase()+pane.slice(1)+' button');if(f)f.focus()},120);
}
function close(){overlay.classList.remove('open');overlay.setAttribute('aria-hidden','true');document.body.style.overflow='';if(lastFocus&&lastFocus.focus)lastFocus.focus()}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-auth]');if(b){e.preventDefault();open(b.dataset.auth,b.dataset.domain)}
});
$('#authClose').addEventListener('click',close);
overlay.addEventListener('mousedown',function(e){if(e.target===overlay)close()});
addEventListener('keydown',function(e){
  if(!overlay.classList.contains('open'))return;
  if(e.key==='Escape')close();
  if(e.key==='Tab'){var f=$$('button:not([hidden]),input,select,textarea,a[href]',overlay).filter(function(x){return x.offsetParent!==null});if(!f.length)return;var a=f[0],z=f[f.length-1];
    if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}
});
$('#authTabs').addEventListener('click',function(e){var t=e.target.closest('[data-tab]');if(t)show(t.dataset.tab)});
$$('[data-showpw]').forEach(function(b){b.addEventListener('click',function(){var i=b.parentElement.querySelector('input');var s=i.type==='password';i.type=s?'text':'password';b.textContent=s?'Hide':'Show'})});

/* helpers */
function clearErr(form){$$('.field',form).forEach(function(f){f.classList.remove('bad');var e=$('.err',f);if(e)e.textContent=''})}
function showErr(form,fields){Object.keys(fields||{}).forEach(function(k){var i=form.elements[k];if(!i)return;var f=i.closest('.field');f.classList.add('bad');var e=$('.err',f);if(e)e.textContent=fields[k]})}
function msg(el,type,text){el.className='form-msg show '+type;el.textContent=text}
function busy(btn,on,label){btn.disabled=on;if(on){btn.dataset.l=btn.innerHTML;btn.textContent=label}else btn.innerHTML=btn.dataset.l||btn.innerHTML}

/* password meter */
$('#r_pw').addEventListener('input',function(e){var v=e.target.value,s=0;if(v.length>=8)s++;if(/[A-Z]/.test(v)&&/[a-z]/.test(v))s++;if(/\d/.test(v))s++;if(/[^A-Za-z0-9]/.test(v)||v.length>=12)s++;
  var m=$('#meter');m.style.width=(s*25)+'%';m.style.background=['var(--red)','var(--red)','var(--yellow)','var(--blue)','var(--green)'][s]});

/* register */
$('#regForm').addEventListener('submit',function(e){
  e.preventDefault();var f=e.target,m=$('#regMsg'),btn=$('button[type=submit]',f);clearErr(f);m.className='form-msg';
  var body={};$$('input,select,textarea',f).forEach(function(i){body[i.name]=i.value});
  busy(btn,true,'Creating account…');
  api('/api/register',{method:'POST',body:body}).then(function(r){
    user=r.user;paintNav();f.reset();$('#meter').style.width='0';show('me');toast('Welcome to GDGC MSIT, '+user.name.split(' ')[0]+'!');
  }).catch(function(err){showErr(f,err.fields);msg(m,'error',err.message);var bad=$('.field.bad input,.field.bad select,.field.bad textarea',f);if(bad)bad.focus()}).then(function(){busy(btn,false)});
});
/* login */
$('#loginForm').addEventListener('submit',function(e){
  e.preventDefault();var f=e.target,m=$('#loginMsg'),btn=$('button[type=submit]',f);m.className='form-msg';
  busy(btn,true,'Logging in…');
  api('/api/login',{method:'POST',body:{email:f.email.value,password:f.password.value}}).then(function(r){
    user=r.user;paintNav();f.reset();show('me');toast('Logged in. Welcome back!');
  }).catch(function(err){msg(m,'error',err.message)}).then(function(){busy(btn,false)});
});

/* member panel */
var DOMAINS=[];fetch('/api/meta').then(function(r){return r.json()}).then(function(m){DOMAINS=m.domains});
function pf(label,val,full){return '<div class="pf'+(full?' full':'')+'"><small>'+label+'</small><span>'+(val?esc(val):'<em style="color:var(--muted)">—</em>')+'</span></div>'}
function link(u){return u?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(u)+'</a>':''}
function paintMe(){
  var u=user,yr=['','1st','2nd','3rd','4th'][u.year]+' year';
  $('#paneMe').innerHTML='<div class="welcome"><div class="avatar">'+esc(u.name.split(/\s+/).map(function(w){return w[0]}).slice(0,2).join('').toUpperCase())+'</div><div><h3 style="margin:0">Hi, '+esc(u.name.split(' ')[0])+'</h3><p class="sub" style="margin:0">You are a registered GDGC MSIT member.</p></div></div>'+
   '<div class="profile-grid">'+pf('Name',u.name)+pf('Email',u.email)+pf('Phone',u.phone)+pf('Roll no.',u.roll_no)+pf('Department',u.department)+pf('Year',yr)+pf('Domain',u.domain)+pf('Member since',new Date(u.created_at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))+pf('Skills',u.skills,1)+
   '<div class="pf full"><small>GitHub</small><span>'+(link(u.github)||'<em style="color:var(--muted)">—</em>')+'</span></div><div class="pf full"><small>LinkedIn</small><span>'+(link(u.linkedin)||'<em style="color:var(--muted)">—</em>')+'</span></div>'+pf('Your motivation',u.motivation,1)+'</div>'+
   '<div class="cta-row" style="margin:0"><button class="btn sm" id="editBtn">Edit profile</button><button class="btn sm" id="logoutBtn">Log out</button></div>';
  $('#editBtn').onclick=editMe;
  $('#logoutBtn').onclick=function(){api('/api/logout',{method:'POST'}).then(function(){user=null;paintNav();close();toast('You have been logged out')})};
}
function editMe(){
  var u=user;
  function inp(n,l,v,t){return '<div class="field"><label>'+l+'</label><input name="'+n+'" type="'+(t||'text')+'" value="'+esc(v)+'"><span class="err"></span></div>'}
  $('#paneMe').innerHTML='<h3>Edit profile</h3><p class="sub">Your email can\'t be changed.</p><form class="form" id="editForm" novalidate>'+
   inp('name','Full name',u.name)+inp('phone','Phone',u.phone,'tel')+inp('roll_no','Roll no.',u.roll_no)+inp('department','Department',u.department)+
   '<div class="field"><label>Year</label><select name="year">'+[1,2,3,4].map(function(y){return '<option value="'+y+'"'+(y===u.year?' selected':'')+'>'+y+'</option>'}).join('')+'</select><span class="err"></span></div>'+
   '<div class="field"><label>Domain</label><select name="domain">'+DOMAINS.map(function(d){return '<option'+(d===u.domain?' selected':'')+'>'+esc(d)+'</option>'}).join('')+'</select><span class="err"></span></div>'+
   '<div class="field full"><label>Skills</label><input name="skills" value="'+esc(u.skills)+'"><span class="err"></span></div>'+inp('github','GitHub',u.github,'url')+inp('linkedin','LinkedIn',u.linkedin,'url')+
   '<div class="field full"><label>Motivation</label><textarea name="motivation">'+esc(u.motivation)+'</textarea><span class="err"></span></div><div class="form-msg" id="editMsg" role="alert"></div>'+
   '<button class="btn primary" type="submit">Save changes</button><button class="btn" type="button" id="cancelEdit" style="grid-column:1/-1;justify-content:center">Cancel</button></form>';
  $('#cancelEdit').onclick=paintMe;
  $('#editForm').addEventListener('submit',function(e){
    e.preventDefault();var f=e.target,btn=$('button[type=submit]',f);clearErr(f);var body={};$$('input,select,textarea',f).forEach(function(i){body[i.name]=i.value});
    busy(btn,true,'Saving…');
    api('/api/me',{method:'PUT',body:body}).then(function(r){user=r.user;paintNav();paintMe();toast('Profile updated')}).catch(function(err){showErr(f,err.fields);msg($('#editMsg'),'error',err.message)}).then(function(){busy(btn,false)});
  });
}
})();
