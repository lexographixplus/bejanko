import {networks,profileURL,socialsHidden} from './social.mjs';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lines = s=>escape(s).replaceAll('\n','<br>');
const paragraphs = s=>s ? s.trim().split(/\n\s*\n/).map(p=>'<p>'+lines(p)+'</p>').join('') : '';
const icon = id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const link = (to, label)=>label && to ? '<a class="line" href="#'+to+'">'+escape(label)+' '+icon('down')+'</a>' : '';
const tag = s=>s?'<span class="tag">'+escape(s)+'</span>':'';
const icons = '<svg class="symbols" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs><symbol id="arrow" viewBox="0 0 24 24"><path d="M4 20 20 4M5 4h15v15"/></symbol><symbol id="down" viewBox="0 0 24 24"><path d="M12 2v19m-6-6 6 6 6-6"/></symbol><symbol id="plus" viewBox="0 0 24 24"><path d="M2 12h20M12 2v20"/></symbol></defs></svg>';
const river = '<svg class="current" viewBox="0 0 1440 170" preserveAspectRatio="none" aria-hidden="true"><defs><path id="water" d="M-100 92C210 215 310 -30 645 94S1050 154 1250 68Q1430 -16 1590 98"/></defs>'+Array.from({length:6},(_,i)=>'<use href="#water" y="'+i*9+'" x="'+(-i*16)+'"/>').join('')+'</svg>';

function list(items,projects=false) {
  return items.filter(i=>!i.hidden && i.title).map(i=>{
    const description=projects
      ? tag(i.label)+'<span class="projectname">'+escape(i.title)+'</span>'
      : '<span>'+escape(i.title)+'<small>'+escape(i.label)+'</small></span>'+(i.date?'<span class="dates">'+escape(i.date)+'</span>':'');
    if (!i.body?.trim()) return '<div class="qualification">'+description+'</div>';
    return '<details><summary>'+description+icon('plus')+'</summary><div class="story">'+paragraphs(i.body)+'</div></details>';
  }).join('\n');
}

// Accept a bare domain or an HTTPS address. Never render credentials or executable schemes.
export function writingURL(value){
  const raw=typeof value==='string'?value.trim():'';
  if(!raw||raw.length>2048||/[\s\\\x00-\x1f]/.test(raw))return '';
  try{
    const address=raw.replace(/^https:\/\//i,'');
    if(!/^[^/:@?#]+(?:\:\d+)?(?:[/?#]|$)/.test(address))return '';
    const url=new URL('https://'+address);
    const labels=url.hostname.split('.');
    if(labels.length<2||labels.some(label=>!label||label.startsWith('-')||label.endsWith('-')))return '';
    return url.href;
  }catch{return ''}
}

function socialLinks(contact){
  if(socialsHidden(contact))return '';
  const links=Object.entries(networks).map(([key,{name,path}])=>{
    const href=profileURL(key,contact[key]);
    return href?`<a href="${escape(href)}" title="${name}" aria-label="${name} (opens in a new tab)" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg></a>`:'';
  }).join('');
  return links?'<div class="social-links" role="group" aria-label="Social media">'+links+'</div>':'';
}

export function render(data,preview=false){
  const {home,work,about,experience,education,contact}=data;
  function photo(slot){
    const p=data[slot].photo||{};
    const hero=slot==='home';
    const url=preview?'/api/photo/'+slot+'/'+(p.id||'original'):'media/'+(hero?'portrait':'river')+'.webp';
    const alt=p.alt??(hero?'Portrait of '+home.name:'');
    const pos=['x','y','mobileX','mobileY'].filter(k=>Number.isFinite(p[k])).map(k=>'--'+k+':'+p[k]+'%').join(';');
    return '<img class="cover" src="'+escape(url)+'" alt="'+escape(alt)+'"'+(pos?' style="'+pos+'"':'')+(hero?' fetchpriority="high"':'')+'>';
  }
  const visible = key => !data[key].hidden && (!data[key].items || data[key].items.some(i=>!i.hidden && i.title));
  const sections=['work','about','experience','education','contact'].filter(visible);
  const logo='<a class="wordmark" href="#top">'+escape(home.name)+'</a>';
  const writings=writingURL(home.writings??process.env.WRITINGS_URL);
  const links=sections.filter(k=>k!=='contact'&&data[k].navigation)
    .map(k=>'<a href="#'+k+'">'+escape(data[k].navigation)+'</a>');
  if(writings)links.push('<a class="writings" href="'+escape(writings)+'" target="_blank" rel="noopener noreferrer">My Writings '+icon('arrow')+'<span class="sr-only"> (opens in a new tab)</span></a>');
  const contactLabel=visible('contact')&&escape(contact.navigation);
  const nav=[...links,contactLabel?'<a class="contact-link" href="#contact">'+contactLabel+' '+icon('down')+'</a>':''].join('\n').trim();
  const footerNav=[...links,contactLabel?'<a href="#contact">'+contactLabel+'</a>':''].join('\n').trim();
  const linkedin=profileURL('linkedin',contact.linkedin);
  const social=socialLinks(contact);
  const record=k=>visible(k)?'<div class="record" id="'+k+'"><h2>'+escape(data[k].title)+'</h2><div class="entries">'+list(data[k].items)+'</div></div>':'';
  return `<!doctype html>
<html lang="en-GB" class="static">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#10140f">
<title>${escape(home.name)}${home.field?' — '+escape(home.field):''}</title>
<meta name="description" content="${escape(home.intro)}">
<link rel="icon" type="image/svg+xml" href="media/mark.svg">
<link rel="stylesheet" href="style.css">
<script defer src="app.js"></script>
</head>
<body id="top">
<a class="skip" href="#main">Skip to content</a>
${icons}
<div class="navbar">${logo}
  ${nav?'<button class="menu" aria-expanded="false" aria-controls="pages"><span>Menu</span><i aria-hidden="true"></i></button><nav id="pages" aria-label="Main">'+nav+'</nav>':''}
</div>
<header class="hero${home.photo?.wide?' wide':''}">
  ${photo('home')}
  <div class="intro">
    ${tag(home.field)}
    <h1>${lines(home.headline)}</h1>
    ${paragraphs(home.intro)}
    ${link(sections[0],home.cta)}
  </div>
</header>
<main id="main">
  ${visible('work')?`<section id="work" class="pad">
    <h2>${escape(work.title)}</h2>
    <div class="projects">${list(work.items,true)}</div>
  </section>`:''}
  ${visible('about')?`<section id="about" class="pad">
    <div class="bio-title">${tag(about.label)}<h2>${lines(about.title)}</h2></div>
    <div class="bio">${paragraphs(about.body)}${link(sections[sections.indexOf('about')+1],about.cta)}</div>
    ${river}
  </section>`:''}
  ${visible('experience')||visible('education')?`<section class="records pad" aria-label="Background">${record('experience')}${record('education')}</section>`:''}
</main>
<footer>
  ${visible('contact')?`<div id="contact" class="closing">
    ${photo('contact')}
    <div class="invitation">
      <h2>${lines(contact.title)}</h2>
      ${paragraphs(contact.body)}
      ${contact.email?'<a class="line" href="mailto:'+escape(contact.email)+'">'+escape(contact.email)+' '+icon('arrow')+'</a>':''}
      ${linkedin?'<a class="line" href="'+escape(linkedin)+'" target="_blank" rel="noopener noreferrer">LinkedIn '+icon('arrow')+'</a>':''}
    </div>
  </div>`:''}
  <div class="signoff">
    ${logo}
    ${footerNav?'<nav aria-label="Footer">'+footerNav+'</nav>':''}
    <a class="back" href="#top">${escape(contact.back||'Back to top')} <svg class="up" aria-hidden="true"><use href="#down"/></svg></a>
  </div>
  <div class="credits" id="social">
    <span>© ${new Date().getUTCFullYear()} ${escape(home.name)}${social&&contact.place?' · '+escape(contact.place):''}</span>
    ${social||(contact.place?'<span>'+escape(contact.place)+'</span>':'')}
    <a href="https://www.lexographixplus.com/" target="_blank" rel="noopener noreferrer">Site by LexoGraphix Plus ${icon('arrow')}<span class="sr-only"> (opens in a new tab)</span></a>
  </div>
</footer>
</body>
</html>`;
}
export function standalone(html,images={}){
  const css=read('../site/style.css');
  const js=read('../site/app.js');
  const licenses=['dm-sans','cormorant-garamond'].map(f=>read('../site/media/'+f+'.txt')).join('\n');
  const dataUri=(_,name,ext)=>{
    const mime={woff2:'font/woff2',webp:'image/webp',svg:'image/svg+xml'}[ext];
    const body=(images[name]??readFileSync(new URL('../site/media/'+name+'.'+ext,import.meta.url))).toString('base64');
    return 'data:'+mime+';base64,'+body;
  };
  return html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css.replace(/media\/(dm-sans|cormorant-garamond)\.(woff2)/g,dataUri)+'</style>')
    .replace('<script defer src="app.js"></script>','').replace('</body>',()=>'<script>'+js+'</script></body>')
    .replace(/(src|href)="media\/(portrait|river|mark)\.(webp|svg)"/g,(m,a,n,e)=>a+'="'+dataUri(m,n,e)+'"')+'\n<!--\n'+licenses+'-->';
}
