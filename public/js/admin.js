(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function toast(m){var t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(function(){t.classList.remove('show')},3000)}
function api(path,opt){opt=opt||{};var o={method:opt.method||'GET',credentials:'same-origin',headers:{}};if(opt.body){o.headers['Content-Type']='application/json';o.body=JSON.stringify(opt.body)}
  return fetch(path,o).then(function(r){return r.json().catch(function(){return {}}).then(function(j){if(!r.ok){var e=new Error(j.error||'Request failed');e.status=r.status;throw e}return j})})}
var st={q:'',year:'',domain:'',sort:'created_at',dir:'desc',page:1,limit:10,rows:[]};
var COLORS=['var(--blue)','var(--red)','var(--yellow)','var(--green)'];

$('#theme').addEventListener('click',function(){window.__toggleTheme()});
$('#showpw').addEventListener('click',function(){var i=$('#p'),s=i.type==='password';i.type=s?'text':'password';this.textContent=s?'Hide':'Show'});

function showLogin(){$('#dash').hidden=true;$('#login').hidden=false;$('#u').focus()}
function showDash(admin){$('#login').hidden=true;$('#dash').hidden=false;$('#who').textContent='Signed in as '+admin.username;loadAll()}

$('#loginForm').addEventListener('submit',function(e){
  e.preventDefault();var f=e.target,m=$('#lmsg'),b=$('button[type=submit]',f);m.className='form-msg';b.disabled=true;
  api('/api/admin/login',{method:'POST',body:{username:f.username.value,password:f.password.value}}).then(function(r){f.reset();showDash(r.admin)})
   .catch(function(err){m.className='form-msg show error';m.textContent=err.message}).then(function(){b.disabled=false});
});
$('#logout').addEventListener('click',function(){api('/api/admin/logout',{method:'POST'}).then(function(){closeDrawer();showLogin()})});

/* auto-handle expired session */
function guard(err){if(err.status===401){showLogin();toast('Session expired. Please sign in again.')}else toast(err.message)}

function loadAll(){loadStats();loadMembers()}
function loadStats(){
  api('/api/admin/stats').then(function(s){
    var topD=s.byDomain[0],topY=s.byYear.slice().sort(function(a,b){return b.n-a.n})[0];
    $('#tiles').innerHTML=[['Total members',s.total,'blue'],['New this week',s.week,'green'],['Top domain',topD?topD.label:'—','red'],['Largest year',topY?topY.label+(['','st','nd','rd','th'][topY.label]||'th')+' year':'—','yellow']]
      .map(function(t){return '<div class="tile c-'+t[2]+'"><small>'+t[0]+'</small><b title="'+esc(t[1])+'">'+esc(t[1])+'</b></div>'}).join('');
    bars('#byDomain',s.byDomain,function(x){return x.label});
    bars('#byYear',s.byYear,function(x){return x.label+(['','st','nd','rd','th'][x.label]||'th')+' year'});
    spark(s.daily);
  }).catch(guard);
}
function bars(sel,data,label){
  var el=$(sel);if(!data.length){el.innerHTML='<p class="empty">No data yet.</p>';return}
  var max=Math.max.apply(null,data.map(function(d){return d.n}));
  el.innerHTML=data.map(function(d,i){return '<div class="bar" style="--c:'+COLORS[i%4]+'"><span title="'+esc(label(d))+'">'+esc(label(d))+'</span><i data-w="'+(d.n/max*100)+'"></i><em>'+d.n+'</em></div>'}).join('');
  requestAnimationFrame(function(){requestAnimationFrame(function(){el.querySelectorAll('i').forEach(function(i){i.style.width=i.dataset.w+'%'})})});
}
function spark(daily){
  var days=[],map={};daily.forEach(function(d){map[d.day]=d.n});
  for(var i=13;i>=0;i--){var d=new Date();d.setUTCDate(d.getUTCDate()-i);var k=d.toISOString().slice(0,10);days.push({k:k,n:map[k]||0})}
  var W=420,H=110,P=8,max=Math.max(3,Math.max.apply(null,days.map(function(d){return d.n}))),bw=(W-P*2)/days.length;
  $('#spark').innerHTML='<svg class="spark" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="Registrations per day for the last 14 days">'+
   days.map(function(d,i){var h=d.n/max*(H-26),x=P+i*bw+3;return '<rect x="'+x+'" y="'+(H-14-h)+'" width="'+(bw-6)+'" height="'+Math.max(h,2)+'" rx="4" fill="'+(d.n?'var(--blue)':'var(--line)')+'"><title>'+d.k+': '+d.n+'</title></rect>'}).join('')+
   '<text x="'+P+'" y="'+(H-1)+'" font-size="9" fill="var(--muted)" font-family="monospace">'+days[0].k.slice(5)+'</text><text x="'+(W-P)+'" y="'+(H-1)+'" text-anchor="end" font-size="9" fill="var(--muted)" font-family="monospace">'+days[13].k.slice(5)+'</text></svg>';
}

function qs(extra){
  var p=new URLSearchParams({q:st.q,year:st.year,domain:st.domain,sort:st.sort,dir:st.dir});
  if(extra)Object.keys(extra).forEach(function(k){p.set(k,extra[k])});
  return p.toString();
}
function loadMembers(){
  api('/api/admin/members?'+qs({page:st.page,limit:st.limit})).then(function(r){
    st.rows=r.members;st.page=r.page;
    var yr=function(y){return y+(['','st','nd','rd','th'][y]||'th')};
    $('#rows').innerHTML=r.members.length?r.members.map(function(m){
      return '<tr data-id="'+m.id+'" tabindex="0"><td>'+m.id+'</td><td class="n">'+esc(m.name)+'</td><td>'+esc(m.email)+'</td><td>'+esc(m.roll_no)+'</td><td>'+esc(m.department)+'</td><td>'+yr(m.year)+'</td><td><span class="pill">'+esc(m.domain)+'</span></td><td>'+new Date(m.created_at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})+'</td></tr>'}).join('')
      :'<tr><td colspan="8" style="text-align:center;padding:40px;color:var(--muted);cursor:default">No members match your filters.</td></tr>';
    var from=r.total?(r.page-1)*r.limit+1:0,to=Math.min(r.page*r.limit,r.total);
    $('#pinfo').textContent='Showing '+from+'–'+to+' of '+r.total+' members';
    $('#prev').disabled=r.page<=1;$('#next').disabled=r.page>=r.pages;
    document.querySelectorAll('#thead th').forEach(function(th){if(th.dataset.sort===st.sort)th.setAttribute('aria-sort',st.dir==='asc'?'ascending':'descending');else th.removeAttribute('aria-sort')});
    $('#csv').href='/api/admin/export.csv?'+qs();
  }).catch(guard);
}
var deb;$('#q').addEventListener('input',function(e){clearTimeout(deb);deb=setTimeout(function(){st.q=e.target.value.trim();st.page=1;loadMembers()},250)});
$('#fYear').addEventListener('change',function(e){st.year=e.target.value;st.page=1;loadMembers()});
$('#fDomain').addEventListener('change',function(e){st.domain=e.target.value;st.page=1;loadMembers()});
$('#limit').addEventListener('change',function(e){st.limit=+e.target.value;st.page=1;loadMembers()});
$('#prev').addEventListener('click',function(){st.page--;loadMembers()});
$('#next').addEventListener('click',function(){st.page++;loadMembers()});
$('#thead').addEventListener('click',function(e){var th=e.target.closest('th');if(!th)return;var s=th.dataset.sort;if(st.sort===s)st.dir=st.dir==='asc'?'desc':'asc';else{st.sort=s;st.dir='asc'}st.page=1;loadMembers()});
fetch('/api/meta').then(function(r){return r.json()}).then(function(m){$('#fDomain').insertAdjacentHTML('beforeend',m.domains.map(function(d){return '<option>'+esc(d)+'</option>'}).join(''))});

/* detail drawer */
function openRow(id){var m=st.rows.filter(function(x){return x.id==id})[0];if(!m)return;
  function pf(l,v){return '<div class="pf"><small>'+l+'</small><span>'+(v?esc(v):'—')+'</span></div>'}
  function lk(l,u){return '<div class="pf"><small>'+l+'</small><span>'+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(u)+'</a>':'—')+'</span></div>'}
  var d=$('#drawer');
  d.innerHTML='<button class="modal-x" id="dx" aria-label="Close" style="position:absolute;right:18px;top:18px">×</button><span class="pill">Member #'+m.id+'</span><h3>'+esc(m.name)+'</h3><p class="sub" style="color:var(--muted);margin-bottom:18px">Registered '+new Date(m.created_at).toLocaleString()+'</p>'+
   pf('Email',m.email)+pf('Phone',m.phone)+pf('Roll no.',m.roll_no)+pf('Department',m.department)+pf('Year of study',m.year)+pf('Preferred domain',m.domain)+pf('Skills',m.skills)+lk('GitHub',m.github)+lk('LinkedIn',m.linkedin)+pf('Why they want to join',m.motivation)+
   '<div class="d-actions"><a class="btn sm" href="mailto:'+esc(m.email)+'">Email member</a><button class="btn sm danger" id="delBtn">Delete member</button></div>';
  d.classList.add('open');d.setAttribute('aria-hidden','false');$('#dbg').classList.add('open');$('#dx').focus();
  $('#dx').onclick=closeDrawer;
  $('#delBtn').onclick=function(){
    if(!confirm('Permanently delete '+m.name+'? This cannot be undone.'))return;
    api('/api/admin/members/'+m.id,{method:'DELETE'}).then(function(){closeDrawer();toast('Member deleted');loadAll()}).catch(guard);
  };
}
function closeDrawer(){$('#drawer').classList.remove('open');$('#drawer').setAttribute('aria-hidden','true');$('#dbg').classList.remove('open')}
$('#dbg').addEventListener('click',closeDrawer);
addEventListener('keydown',function(e){if(e.key==='Escape')closeDrawer();if(e.key==='Enter'&&e.target.matches&&e.target.matches('tbody tr[data-id]'))openRow(e.target.dataset.id)});
$('#rows').addEventListener('click',function(e){var tr=e.target.closest('tr[data-id]');if(tr)openRow(tr.dataset.id)});

/* boot: server decides if we have an admin session */
api('/api/admin/me').then(function(r){showDash(r.admin)}).catch(showLogin);
})();
