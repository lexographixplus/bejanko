document.documentElement.classList.remove('static');
const menu=document.querySelector('.menu');
const nav=document.querySelector('nav');
if(menu){
  function toggle(open){
    menu.setAttribute('aria-expanded',open);
    nav.classList.toggle('open',open);
    menu.textContent=open?'Close':'Menu';
  }
  menu.addEventListener('click',()=>toggle(!nav.classList.contains('open')));
  document.addEventListener('click',e=>{if(!menu.contains(e.target))toggle(false)});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&nav.classList.contains('open')){toggle(false);menu.focus()}
  });
  document.querySelector('.navbar').addEventListener('focusout',e=>{
    if(!e.currentTarget.contains(e.relatedTarget))toggle(false)
  });
  matchMedia('(max-width:720px)').addEventListener('change',()=>toggle(false));
}

// Start with readable content, even when opening a deep link or using a basic browser.
if('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches){
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      observer.unobserve(entry.target);
      entry.target.animate?.(
        [{transform:'translateY(16px)',opacity:.45},{transform:'translateY(0)',opacity:1}],
        {duration:680,easing:'cubic-bezier(.16,.68,.25,1)'}
      )
    }
  },{rootMargin:'0px 0px -3% 0px'});
  document.querySelectorAll('.projects>*,.bio-title,.bio,.record,.invitation').forEach(el=>observer.observe(el));
}
