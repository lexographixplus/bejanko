document.documentElement.classList.remove('static');
const menu=document.querySelector('.menu');
const nav=document.querySelector('#pages');
const bar=document.querySelector('.navbar');
if(menu){
  function toggle(open){
    menu.setAttribute('aria-expanded',String(open));
    nav.classList.toggle('open',open);
    menu.querySelector('span').textContent=open?'Close':'Menu';
  }
  menu.addEventListener('click',()=>toggle(!nav.classList.contains('open')));
  document.addEventListener('click',e=>{if(!menu.contains(e.target)&&nav.classList.contains('open'))toggle(false)});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&nav.classList.contains('open')){toggle(false);menu.focus()}
  });
  bar.addEventListener('focusout',e=>{
    if(e.relatedTarget&&!bar.contains(e.relatedTarget))toggle(false)
  });
  matchMedia('(max-width:880px)').addEventListener('change',()=>toggle(false));
}

// Keep the current section visible when scrolling by hand as well as by link.
const sections=[...document.querySelectorAll('#pages a[href^="#"]')].map(a=>[a,document.querySelector(a.hash)]).filter(([,target])=>target);
let queued=false,current;
function syncBar(){
  queued=false;
  bar.classList.toggle('scrolled',scrollY>30);
  let active;
  for(const [a,section] of sections){
    if(section.getBoundingClientRect().top<=innerHeight*.32)active=a;
  }
  const last=sections.at(-1);
  if(last&&scrollY>0&&scrollY+innerHeight>=document.documentElement.scrollHeight-2)active=last[0];
  if(active!==current){
    current?.removeAttribute('aria-current');
    active?.setAttribute('aria-current','location');
    current=active;
  }
}
function scheduleBar(){
  if(!queued){queued=true;requestAnimationFrame(syncBar)}
}
addEventListener('scroll',scheduleBar,{passive:true});
addEventListener('resize',scheduleBar);
addEventListener('pageshow',scheduleBar);
document.addEventListener('toggle',scheduleBar,true);
syncBar();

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
