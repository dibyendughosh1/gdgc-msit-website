(function(){
  var t=null;try{t=localStorage.getItem('gdgc-theme')}catch(e){}
  if(!t)t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
  document.documentElement.setAttribute('data-theme',t);
  window.__toggleTheme=function(){
    var n=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
    document.documentElement.setAttribute('data-theme',n);
    try{localStorage.setItem('gdgc-theme',n)}catch(e){}
    document.dispatchEvent(new CustomEvent('themechange',{detail:n}));
    return n;
  };
})();
