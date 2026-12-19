(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)}, $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
window.GDGC={esc:esc,$:$,$$:$$};

/* icons */
var ICON={
 web:'<path d="M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01"/><path d="m9 14-2 1.5L9 17M15 14l2 1.5-2 1.5"/>',
 app:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
 ai:'<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.2"/>',
 cloud:'<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10a4 4 0 0 1 0 8z"/>',
 design:'<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.8 2-1.8 0-1.2-.9-1.5-.9-2.6 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r=".9"/><circle cx="10" cy="7" r=".9"/><circle cx="15" cy="7.5" r=".9"/>',
 content:'<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'
};

/* year + progress + nav */
$('#yr').textContent=new Date().getFullYear();
var nav=$('#nav'), prog=$('#prog');
function onScroll(){
  var y=window.scrollY, h=document.documentElement.scrollHeight-innerHeight;
  nav.classList.toggle('scrolled',y>20);
  prog.style.transform='scaleX('+(h>0?y/h:0)+')';
}
addEventListener('scroll',onScroll,{passive:true}); onScroll();
$('#theme').addEventListener('click',function(){window.__toggleTheme()});
var burger=$('#burger'), links=$('#links');
burger.addEventListener('click',function(){var o=links.classList.toggle('open');burger.setAttribute('aria-expanded',o)});
links.addEventListener('click',function(e){if(e.target.tagName==='A'){links.classList.remove('open');burger.setAttribute('aria-expanded',false)}});
addEventListener('keydown',function(e){if(e.key==='Escape')links.classList.remove('open')});

/* marquee */
var tech=['Flutter','Firebase','Angular','TensorFlow','Gemini','Google Cloud','Kotlin','Android','Material Design','Vertex AI','Chrome DevTools','Go','Dart','Colab'];
var cols=['var(--blue)','var(--red)','var(--yellow)','var(--green)'];
var seq=tech.map(function(t,i){return '<span style="--c:'+cols[i%4]+'">'+esc(t)+'</span>'}).join('');
$('#track').innerHTML=seq+seq;

/* terminal typing */
var lines=[
 ['c','# welcome to the community'],
 ['','<span class="k">const</span> chapter = {'],
 ['','  college: <span class="s">"MSIT Kolkata"</span>,'],
 ['','  domains: [<span class="s">"web"</span>, <span class="s">"app"</span>, <span class="s">"ai"</span>, <span class="s">"cloud"</span>, <span class="s">"design"</span>, <span class="s">"content"</span>],'],
 ['','  members: <span class="y">1000</span>,'],
 ['','  mood: <span class="s">"always shipping"</span>'],
 ['','};'],
 ['',''],
 ['','<span class="k">await</span> you.join(chapter);'],
 ['c','// → Status: <span class="s">ready to build</span> <span class="caret"></span>']
];
var out=$('#termOut');
function typeTerm(){
  if(reduce){out.innerHTML=lines.map(function(l){return l[0]==='c'?'<span class="c">'+l[1]+'</span>':l[1]}).join('\n');return}
  var i=0; out.innerHTML='';
  (function next(){
    if(i>=lines.length)return;
    var l=lines[i++], html=l[0]==='c'?'<span class="c">'+l[1]+'</span>':l[1];
    out.insertAdjacentHTML('beforeend',(i>1?'\n':'')+html);
    setTimeout(next,i===1?500:260+Math.random()*180);
  })();
}

/* count-up */
function countUp(el){
  var end=+el.dataset.count, suf=el.dataset.suffix||'', t0=null, dur=1500;
  if(reduce){el.textContent=end+suf;return}
  (function step(t){t0=t0||t;var p=Math.min((t-t0)/dur,1),e=1-Math.pow(1-p,4);el.textContent=Math.round(end*e)+suf;if(p<1)requestAnimationFrame(step)})(performance.now());
}

/* reveal observer */
var io=new IntersectionObserver(function(es){es.forEach(function(e){
  if(!e.isIntersecting)return; var el=e.target; if(el.dataset.seen)return; el.dataset.seen='1'; el.classList.add('in'); io.unobserve(el);
  $$('[data-count]',el).forEach(countUp); if(el.dataset&&el.dataset.count)countUp(el);
  if(el.id==='journey')el.style.setProperty('--p',1);
  if(el.classList.contains('term'))typeTerm();
  setTimeout(function(){el.classList.remove('rv','in');el.style.removeProperty('--rd')},1800);
})},{threshold:.18});
function observe(root){$$('.rv,[data-count],#journey',root).forEach(function(el){io.observe(el)})}

/* active nav link */
var secs=$$('main section[id]');
var so=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){$$('.links a').forEach(function(a){a.classList.toggle('active',a.getAttribute('href')==='#'+e.target.id)})}})},{rootMargin:'-45% 0px -50% 0px'});
secs.forEach(function(s){so.observe(s)});

/* hero count-up (not .rv) */
$$('.hero-meta [data-count]').forEach(function(el){setTimeout(function(){countUp(el)},900)});

/* tilt */
function tilt(root){
  if(reduce||!matchMedia('(hover:hover)').matches)return;
  $$('.card',root).forEach(function(c){
    c.addEventListener('pointermove',function(e){var r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.transform='perspective(900px) rotateY('+x*7+'deg) rotateX('+(-y*7)+'deg) translateY(-4px)'});
    c.addEventListener('pointerleave',function(){c.style.transform=''});
  });
}

/* content */
function render(d){
  $('#stats').innerHTML=d.stats.map(function(s,i){return '<div class="stat c-'+['blue','red','yellow','green'][i%4]+'"><b data-count="'+s.value+'" data-suffix="'+esc(s.suffix)+'">0</b><span>'+esc(s.label)+'</span></div>'}).join('');
  $('#domainGrid').innerHTML=d.domains.map(function(x,i){return '<article class="card rv c-'+x.color+'" style="--rd:'+(i%3)*.08+'s"><div class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(ICON[x.icon]||ICON.web)+'</svg></div><h3>'+esc(x.name)+'</h3><p>'+esc(x.blurb)+'</p><div class="tags">'+x.tags.map(function(t){return '<span>'+esc(t)+'</span>'}).join('')+'</div><button class="link-btn" data-auth="register" data-domain="'+esc(x.name)+'">Join this domain</button></article>'}).join('');
  $('#formats').innerHTML=d.formats.map(function(x,i){return '<article class="format rv c-'+x.color+'" style="--rd:'+(i%3)*.08+'s"><div class="kind">'+esc(x.kind)+'</div><h3>'+esc(x.title)+'</h3><p>'+esc(x.text)+'</p></article>'}).join('');
  $('#journey').innerHTML=d.journey.map(function(x,i){return '<div class="step c-'+['blue','red','yellow','green'][i]+'"><i></i><small>'+esc(x.when)+'</small><h4>'+esc(x.title)+'</h4><p>'+esc(x.text)+'</p></div>'}).join('');
  $('#achGrid').innerHTML=d.achievements.map(function(x,i){return '<div class="ach-item rv c-'+['blue','red','yellow','green'][i%4]+'" style="--rd:'+i*.08+'s"><span class="num">0'+(i+1)+' /</span><h3>'+esc(x.title)+'</h3><p>'+esc(x.text)+'</p></div>'}).join('');
  $('#structure').innerHTML=d.team.structure.map(function(x,i){return '<div class="tier rv" style="--rd:'+i*.1+'s"><small>'+esc(x.who)+'</small><h3>'+esc(x.name)+'</h3><p>'+esc(x.text)+'</p></div>'}).join('');
  $('#roles').innerHTML=d.team.roles.map(function(x,i){
    var label=x.name||x.role, ini=(x.name||x.role).split(/\s+/).map(function(w){return w[0]}).slice(0,2).join('').toUpperCase();
    var av=x.photo?'<img src="'+esc(x.photo)+'" alt="'+esc(label)+'" loading="lazy">':esc(ini);
    return '<div class="role rv c-'+x.color+'" style="--rd:'+(i%3)*.08+'s"><div class="avatar">'+av+'</div><div><h4>'+esc(label)+'</h4><p>'+(x.name?esc(x.role)+' · ':'')+esc(x.domain)+'</p></div></div>'}).join('');
  $('#perks').innerHTML=d.perks.map(function(x,i){return '<div class="perk rv c-'+['blue','red','yellow','green'][i%4]+'"><b>0'+(i+1)+'</b><div><h3>'+esc(x.title)+'</h3><p>'+esc(x.text)+'</p></div></div>'}).join('');
  $('#faqList').innerHTML=d.faq.map(function(x){return '<details><summary>'+esc(x.q)+'</summary><p>'+esc(x.a)+'</p></details>'}).join('');
  var s=d.social; $('#teamLi').href=s.linkedin;
  $('#socials').innerHTML=[['LinkedIn',s.linkedin],['Instagram',s.instagram],['X (Twitter)',s.x],['Facebook',s.facebook]].map(function(p){return '<li><a href="'+esc(p[1])+'" target="_blank" rel="noopener noreferrer">'+p[0]+'</a></li>'}).join('');
  tilt(document); observe(document);
}
fetch('/api/content').then(function(r){return r.json()}).then(render).catch(function(){document.body.insertAdjacentHTML('beforeend','<p style="text-align:center;padding:24px">Could not load page content. Is the server running?</p>')});
observe(document);

/* hero network canvas */
(function(){
  var cv=$('#net'); if(!cv)return; var ctx=cv.getContext('2d'), W,H,pts=[],mouse={x:-999,y:-999},raf;
  var C=['#4285F4','#EA4335','#FBBC04','#34A853'];
  function size(){var r=cv.parentElement.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);W=r.width;H=r.height;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
    var n=Math.round(Math.min(70,W*H/16000));pts=[];for(var i=0;i<n;i++)pts.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.35,vy:(Math.random()-.5)*.35,r:2+Math.random()*3,c:C[i%4]})}
  function line(){return getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()||'#14161C'}
  var ink=line(); document.addEventListener('themechange',function(){ink=line()});
  function frame(){
    ctx.clearRect(0,0,W,H);
    for(var i=0;i<pts.length;i++){var p=pts[i];
      p.x+=p.vx;p.y+=p.vy;if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1;
      var dx=p.x-mouse.x,dy=p.y-mouse.y,d=Math.hypot(dx,dy);if(d<130){p.x+=dx/d*1.6;p.y+=dy/d*1.6}
      for(var j=i+1;j<pts.length;j++){var q=pts[j],dd=Math.hypot(p.x-q.x,p.y-q.y);if(dd<140){ctx.globalAlpha=(1-dd/140)*.28;ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke()}}
      var md=Math.hypot(p.x-mouse.x,p.y-mouse.y);if(md<190){ctx.globalAlpha=(1-md/190)*.7;ctx.strokeStyle=p.c;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(mouse.x,mouse.y);ctx.stroke()}
      ctx.globalAlpha=.9;ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.283);ctx.fill();
    }
    ctx.globalAlpha=1;raf=requestAnimationFrame(frame);
  }
  size(); addEventListener('resize',size);
  cv.parentElement.addEventListener('pointermove',function(e){var r=cv.getBoundingClientRect();mouse.x=e.clientX-r.left;mouse.y=e.clientY-r.top});
  cv.parentElement.addEventListener('pointerleave',function(){mouse.x=mouse.y=-999});
  if(reduce){frame();cancelAnimationFrame(raf);return}
  new IntersectionObserver(function(es){if(es[0].isIntersecting){if(!raf)raf=requestAnimationFrame(frame)}else{cancelAnimationFrame(raf);raf=0}}).observe(cv);
})();
})();
