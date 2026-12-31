import {networks,profileURL,socialsHidden} from './social.mjs';
const labels={home:'Opening',work:'Selected work',about:'About',experience:'Experience',education:'Education',contact:'Contact',social:'Social links',photos:'Photos',security:'Security'};
const fields={
 home:{name:'Display name',field:'Area of work',headline:'Headline',intro:'Introduction',cta:'Button text',writings:'My Writings URL'},
 work:{navigation:'Menu label',title:'Heading'},
 about:{navigation:'Menu label',label:'Section label',title:'Heading',body:'About text',cta:'Button text'},
 experience:{navigation:'Menu label',title:'Heading'},
 education:{title:'Heading'},
 contact:{navigation:'Menu label',title:'Heading',body:'Invitation',email:'Email',linkedin:'LinkedIn URL',place:'Footer location',back:'Back to top link'}
};
const itemFields={
 work:{label:'Category',title:'Title',body:'Details'},
 experience:{title:'Role',label:'Organisation',date:'Dates',body:'Responsibilities'},
 education:{title:'Qualification',label:'Institution'}
};
const $=s=>document.querySelector(s), frame=$('iframe'),panel=$('#form');
const make=(tag,cls='',text='')=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;
};
function icon(id){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','icons.svg#'+id);svg.append(use);return svg;
}
function button(label,action,symbol,cls=''){
  const el=make('button',cls);
  el.type='button';el.onclick=action;
  if(symbol)el.append(icon(symbol));
  if(cls==='icon'){el.title=label;el.setAttribute('aria-label',label)}
  else el.append(label);
  return el;
}
let data,revision,section='home',slot='home',device='desktop',activeItem;
let version=0,saved=0,saving=false,uploading=false,hasDraft=false,conflict=false;
let timer,previewTimer,toastTimer,previewId=0;
const channel='BroadcastChannel' in window?new BroadcastChannel('studio-access'):null;
if(channel)channel.onmessage=()=>{if(version===saved)location.reload();else notice('Sign-in changed in another tab. Save your edits before reloading.')};
const status=text=>$('#status').textContent=text;
function notice(text=''){
  $('#notice').hidden=!text;$('#notice').textContent=text;
}
function toast(text){
  clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3000);
}
function confirmAction(title,message,action){
  const dialog=$('#confirm');
  dialog.querySelector('h2').textContent=title;dialog.querySelector('p').textContent=message;
  $('#agree').textContent=action;
  dialog.returnValue='';dialog.showModal();
  return new Promise(resolve=>{
    $('#agree').onclick=()=>dialog.close('yes');
    $('#cancel').onclick=()=>dialog.close();
    dialog.onclose=()=>resolve(dialog.returnValue==='yes');
  });
}
async function api(action,payload){
  const photo=action==='upload';
  const response=await fetch('/api/'+action,payload===undefined?{}:{
    method:'POST',headers:{'X-Studio':'editor','Content-Type':photo?payload.type:'application/json'},
    body:photo?payload:JSON.stringify(payload)
  });
  if(!response.ok){
    if(response.status===401&&action!=='password'){
      if(version===saved)location.replace('/admin/');
      else{
        const a=make('a','','Sign in again');a.href='/admin/';a.target='_blank';a.rel='noopener';
        notice('');$('#notice').hidden=false;$('#notice').append(a,' in a new tab, then save your edits here.');
      }
      throw Error('Session ended');
    }
    if(response.status===409)conflict=true;
    throw Error(await response.text());
  }
  return action==='preview'?response.text():response.json();
}
function report(e){if(e.message!=='Session ended')notice(e.message)}
function lockPhotoControls(){
  if(section!=='photos')return;
  panel.setAttribute('aria-busy',String(uploading));
  for(const el of panel.querySelectorAll('input,button'))el.disabled=uploading;
}
function sync(){
  lockPhotoControls();
  $('#save').disabled=saving||!data||conflict;
  $('#publish').disabled=saving||uploading||!data||conflict||(!hasDraft&&version===saved);
}
function change(){
  version++;status('Unsaved changes');sync();
  clearTimeout(timer);timer=setTimeout(()=>save(),1150);
  clearTimeout(previewTimer);previewTimer=setTimeout(preview,220);
}
async function save(publish=false,portraitOnly=false){
  if(saving||!data||conflict)return;
  clearTimeout(timer);
  if(!publish&&version===saved){toast('Your draft is up to date.');return}
  const snapshot=version;
  saving=true;sync();status(publish?'Publishing…':'Saving…');
  try{
    const next=await api(publish?'publish':'draft',{content:data,revision,portraitOnly});
    revision=next.revision;saved=snapshot;
    hasDraft=JSON.stringify(next.draft)!==JSON.stringify(next.live);
    status(version!==saved?'Unsaved changes':hasDraft?'Draft saved':'Up to date');
    if(portraitOnly)toast('Opening portrait published.');
    else if(publish)toast(location.protocol==='https:'?'Your changes are live.':'Published to the local website.');
    if(!uploading)notice();
    if(version!==saved){clearTimeout(timer);timer=setTimeout(()=>save(),800)}
  }catch(e){status('Save failed');report(e)}
  finally{saving=false;sync()}
}
function closeRail(){
  $('body').classList.remove('nav-open');$('#shade').hidden=true;$('#openNav').setAttribute('aria-expanded','false');
}
function go(key){
  activeItem=null;closeRail();notice();section=key;
  draw();preview();$('.editor').scrollTop=0;window.scrollTo(0,0);
}
function navigation(){
  for(const [key,label] of Object.entries(labels)){
    const el=button(label,()=>go(key),key);
    el.dataset.key=key;
    $(fields[key]||key==='social'?'#sections':'#settings').append(el);
  }
}
function identity(){
  const name=data.home.name.trim()||'Portfolio';
  $('#owner').textContent=name;
  $('.avatar').textContent=name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
}
function input(parent,obj,key,title){
  const label=make('label','field'),top=make('span','field-label',title);
  const multiline=['headline','body','intro'].includes(key);
  const el=make(multiline?'textarea':'input');
  label.append(top,el);
  el.value=obj[key]??'';
  if(multiline)el.rows=key==='headline'?2:key==='body'?6:3;
  el.maxLength=key==='headline'?65:multiline?12000:key==='navigation'?24:key==='alt'?300:240;
  if(key==='email')el.type='email';
  if(Object.hasOwn(networks,key)){
    const {name,example,path}=networks[key];
    el.inputMode='url';el.autocapitalize='none';el.spellcheck=false;el.maxLength=2048;
    el.placeholder='https://'+example;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const mark=document.createElementNS(svg.namespaceURI,'path');
    mark.setAttribute('d',path);mark.setAttribute('fill-rule','evenodd');svg.append(mark);
    top.classList.add('network');top.prepend(svg);
    const error=make('small','invalid-link','Enter a '+name+' profile URL, such as '+example+'.');
    error.id=key+'-error';el.setAttribute('aria-describedby',error.id);
    function validate(){
      error.hidden=!el.value.trim()||Boolean(profileURL(key,el.value));
      el.setAttribute('aria-invalid',String(!error.hidden));
    }
    el.addEventListener('blur',validate);
    el.addEventListener('input',()=>{if(!error.hidden)validate()});
    validate();
    label.append(error);
  }
  if(key==='writings'){
    el.inputMode='url';el.spellcheck=false;el.maxLength=2048;el.autocapitalize='none';
    el.placeholder='https://yourdomain.com';
  }
  el.setAttribute('aria-label',title);
  const count=make('span','counter');
  if(key==='headline')top.append(count);
  const length=()=>count.textContent=el.value.length+' / '+el.maxLength;
  length();
  el.oninput=()=>{
    obj[key]=el.value;length();
    if(key==='name')identity();
    const titleNode=el.closest('.entry')?.querySelector('strong');
    if(titleNode&&key==='title')titleNode.textContent=el.value||'New entry';
    change();
  };
  parent.append(label);
  if(key==='writings'){
    const help=make('p','hint','Enter a domain or HTTPS link. My Writings opens in a new tab. Clear the field and publish to hide it.');
    help.id='writings-help';el.setAttribute('aria-describedby',help.id);parent.append(help);
  }
}
function toggle(model,title,property='hidden'){
  const label=make('label','switch'),el=make('input');
  el.type='checkbox';el.checked=!model[property];
  el.onchange=()=>{model[property]=!el.checked;change();updateNav()};
  label.append(el,make('i'),title);return label;
}
function updateNav(){
  for(const el of document.querySelectorAll('[data-key]')){
    el.setAttribute('aria-current',el.dataset.key===section?'page':'false');
    el.querySelector('.visibility')?.remove();
    if(el.dataset.key==='social'?socialsHidden(data.contact):data[el.dataset.key]?.hidden){
      const item=make('span','visibility');item.title='Hidden';item.append(icon('hide'));el.append(item);
    }
  }
}
function entries(model){
  const list=make('div','entries');
  const heading=make('div','entry-head');
  heading.append(make('h2','','Entries'),button('Add entry',()=>{
    activeItem={};model.items.push(activeItem);draw();change();
    panel.querySelector('.entry[open] input:not([type=checkbox])')?.focus();
  },'plus','secondary'));
  list.append(heading);
  model.items.forEach((entry,i)=>{
    const details=make('details','entry'),summary=make('summary');
    details.name='entry';details.open=entry===activeItem;
    summary.append(make('strong','',entry.title||'New entry'),icon('down'));
    details.append(summary);details.ontoggle=()=>{
      if(details.open)activeItem=entry;else if(activeItem===entry)activeItem=null;
      clearTimeout(previewTimer);previewTimer=setTimeout(preview,130);
    };
    const content=make('div','entry-body'),tools=make('div','row');
    tools.append(toggle(entry,'Visible'));
    for(const n of [-1,1]){
      const move=button(n<0?'Move up':'Move down',()=>{
        model.items.splice(i,1);model.items.splice(i+n,0,entry);
        activeItem=entry;change();draw();
        panel.querySelector('.entry[open]')?.scrollIntoView({block:'nearest'});
      },n<0?'up':'down','icon');
      move.disabled=!model.items[i+n];tools.append(move);
    }
    tools.append(button('Remove',async()=>{
      if(await confirmAction('Remove entry?',(entry.title||'This entry')+' will be removed from your draft.','Remove')){
        model.items.splice(i,1);activeItem=null;change();draw();
      }
    },null,'remove'));
    content.append(tools);
    for(const [key,label] of Object.entries(itemFields[section]))input(content,entry,key,label);
    details.append(content);list.append(details);
  });
  panel.append(list);
}
const titles={home:'Opening portrait',contact:'Contact landscape'};
function photoUrl(key){return '/api/photo/'+key+'/'+(data[key].photo?.id||'original')}
function shortcut(key){
  const box=make('div','shortcut');
  const thumb=make('img');thumb.src=photoUrl(key);thumb.alt='';
  const description=make('div');description.append(make('strong','',titles[key]),make('small','',data[key].photo?.id?'Uploaded photo':'Original photo'));
  box.append(thumb,description,button('Edit photo',()=>{slot=key;go('photos')},'edit','secondary'));
  panel.append(box);
}
async function upload(file,key){
  if(!file||uploading)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024){
    notice('Choose a JPEG, PNG or WebP up to 12 MB.');return
  }
  uploading=true;sync();status('Uploading…');notice();
  try{
    const result=await api('upload',file);
    data[key].photo={id:result.id,x:50,y:50,mobileX:50,mobileY:50,alt:key==='home'?'Portrait of '+data.home.name:''};
    change();
    if(section==='photos'||section===key)draw();
    toast('Photo added to your draft.');
  }catch(e){status('Upload failed');report(e)}
  finally{uploading=false;sync()}
}
function photos(){
  const tabs=make('div','tabs');
  for(const key of Object.keys(titles)){
    const tab=button(key==='home'?'Opening':'Contact',()=>{slot=key;notice();draw();preview()});
    tab.setAttribute('aria-pressed',key===slot);tabs.append(tab);
  }
  const key=slot,photo=data[key].photo||{};
  const box=make('div','photo');
  const img=make('img');img.alt=titles[key];img.src=photoUrl(key);
  const choose=make('input');choose.type='file';choose.accept='image/jpeg,image/webp,image/png';choose.hidden=true;
  choose.onchange=()=>upload(choose.files[0],key);
  const replace=button('Change photo',()=>choose.click(),'upload','replace');
  box.append(img,choose,replace);
  box.ondragover=e=>{e.preventDefault();box.classList.add('drag')};
  box.ondragleave=()=>box.classList.remove('drag');
  box.ondrop=e=>{e.preventDefault();box.classList.remove('drag');upload(e.dataTransfer.files[0],key)};
  panel.append(tabs,box,make('p','hint','Drop a JPEG, PNG or WebP here, up to 12 MB.'));
  const edit={alt:photo.alt??(key==='home'?'Portrait of '+data.home.name:'')};
  const altBox=make('div');input(altBox,edit,'alt','Image description');
  altBox.oninput=()=>{data[key].photo={...data[key].photo,alt:edit.alt}};
  panel.append(altBox);
  if(key==='home'){
    const label=make('label','switch'),wide=make('input');
    wide.type='checkbox';wide.checked=!!photo.wide;
    wide.onchange=()=>{
      const crop=wide.checked?{x:77,y:24,mobileX:98,mobileY:50}:{x:50,y:50,mobileX:50,mobileY:50};
      data.home.photo={...data.home.photo,...crop,wide:wide.checked};
      draw();change();
    };
    label.append(wide,make('i'),'Wide portrait');
    panel.append(label,make('p','hint','Sets a fresh crop for landscape photos with the subject on the right. Adjust it below.'));
  }
  const header=make('div','entry-head');
  header.append(make('h2','','Focal point'),make('small','',device==='desktop'?'Desktop':'Mobile'));
  panel.append(header);
  const defaults=key==='home'?[58,23,85,50]:[50,49,60,50];
  for(const [axis,text] of [['x','Horizontal'],['y','Vertical']]){
    const field=device==='desktop'?axis:'mobile'+axis.toUpperCase();
    const label=make('label','range',text),slider=make('input'),out=make('output');
    slider.type='range';slider.min=0;slider.max=100;
    slider.value=photo[field]??defaults[['x','y','mobileX','mobileY'].indexOf(field)];
    out.textContent=slider.value+'%';
    slider.oninput=()=>{
      data[key].photo={...data[key].photo,[field]:Number(slider.value)};
      out.textContent=slider.value+'%';
      frame.contentDocument.querySelector((key==='home'?'.hero':'.closing')+' .cover')?.style.setProperty('--'+field,slider.value+'%');
      change();
    };
    label.append(slider,out);panel.append(label);
  }
  panel.append(make('p','hint','Switch preview sizes to adjust each crop. Position changes show where the photo extends past the frame.'));
  if(key==='home'&&photo.id)panel.append(button('Publish portrait only',async()=>{
    if(saving||conflict)return toast(conflict?'Reload to review newer changes.':'Wait for the draft to finish saving.');
    if(await confirmAction('Publish opening portrait?','Only the opening image, its description and framing will go live. Other edits stay in your draft.','Publish portrait'))save(true,true);
  },'upload','secondary'));
  panel.append(button('Restore original',async()=>{
    if(await confirmAction('Restore original photo?','This resets the image, description and framing in the draft.','Restore')){
      delete data[key].photo;draw();change();
    }
  },'experience','secondary'));
}
function security(){
  const form=make('form','password');
  form.append(make('h2','','Change password'),make('p','hint','Use at least 12 characters. Changing your password signs out other sessions.'));
  for(const [name,title] of [['current','Current password'],['password','New password'],['repeat','Confirm new password']]){
    const label=make('label','field',title),el=make('input');
    el.type='password';el.required=true;el.maxLength=256;el.name=name;el.autocomplete=name==='current'?'current-password':'new-password';
    label.append(el);form.append(label);
  }
  const submit=make('button','primary','Update password');form.append(submit);
  form.onsubmit=async e=>{
    e.preventDefault();notice();
    const {current,password,repeat}=Object.fromEntries(new FormData(form));
    if(password!==repeat)return notice('The new passwords don’t match.');
    submit.disabled=true;
    try{await api('password',{current,password});form.reset();channel?.postMessage('refresh');toast('Password updated.')}
    catch(err){report(err)}finally{submit.disabled=false}
  };
  panel.append(form,button('Sign out of Studio',logout,'out','secondary'));
}
function importButton(){
  const picker=make('input');
  picker.type='file';picker.accept='.json';picker.hidden=true;
  const choose=button('Import portfolio',()=>picker.click(),'upload','secondary');
  picker.onchange=async()=>{
    const file=picker.files[0];
    if(!file)return;
    picker.value='';
    if(saving||uploading||version!==saved||conflict)return notice('Finish saving your changes before importing.');
    if(file.size>16000000)return notice('Choose a Studio JSON file under 16 MB.');
    if(!await confirmAction('Import portfolio?','This replaces your draft with the text and portrait in your Studio file. Your public page stays unchanged until you publish.','Import draft'))return;
    uploading=true;sync();notice();status('Importing…');
    $('.workspace').inert=true;$('#rail').inert=true;
    try{
      const bundle=JSON.parse(await file.text());
      if(bundle.format!=='studio-1'||!bundle.content?.home||typeof bundle.portrait!=='string')
        throw Error('Choose a valid Studio portfolio file.');
      const content=bundle.content;
      const fileData=Uint8Array.from(atob(bundle.portrait),c=>c.charCodeAt(0));
      const result=await api('upload',new Blob([fileData],{type:'image/webp'}));
      content.home.photo={id:result.id,alt:'Portrait of '+content.home.name};
      const next=await api('draft',{content,revision});
      revision=next.revision;data=next.draft;hasDraft=true;
      status('Draft saved');go('home');toast('Portfolio imported. Review your draft before publishing.');
    }catch(error){
      status('Import failed');
      report(error instanceof SyntaxError?Error('Choose a valid Studio JSON file.'):error);
    }finally{
      uploading=false;$('.workspace').inert=false;$('#rail').inert=false;sync();
    }
  };
  panel.append(picker);
  return choose;
}
function draw(){
  updateNav();identity();$('#crumb').textContent=labels[section];
  const title=make('div','row heading');title.append(make('h1','',labels[section]));
  panel.replaceChildren(title);
  if(section==='photos'){photos();lockPhotoControls();return}
  if(section==='security')return security();
  if(section==='social'){
    const contact=data.contact;
    contact.hideSocials=socialsHidden(contact);
    title.append(toggle(contact,'Visible','hideSocials'));
    panel.append(make('p','hint','Add a profile URL to show its icon in the footer. Clear a field to remove the icon, or switch off Visible to hide the row and keep your links.'));
    for(const [key,{name}] of Object.entries(networks)){
      input(panel,contact,key,name+' URL');
      if(key==='linkedin')panel.append(make('p','hint','This URL also controls the LinkedIn button in Contact.'));
    }
    return;
  }
  const model=data[section];
  if(section==='home')title.append(importButton());
  else title.append(toggle(model,'Visible'));
  if(titles[section])shortcut(section);
  for(const [key,label] of Object.entries(fields[section]))input(panel,model,key,label);
  if(model.items)entries(model);
}
function focusPreview(){
  const doc=frame.contentDocument;
  if(!doc)return;
  const key=section==='photos'?slot:section;
  let target=doc.getElementById(key);
  if(target&&activeItem){
    const visible=e=>!e.hidden&&e.title?.trim();
    const index=data[key].items.filter(visible).indexOf(activeItem);
    const item=target.querySelectorAll('details,.qualification')[index];
    if(item){if(item.matches('details'))item.open=true;target=item}
  }
  const top=target?target.getBoundingClientRect().top+frame.contentWindow.scrollY-38:0;
  frame.contentWindow.scrollTo({top,behavior:'instant'});
}
function fit(){
  const canvas=$('#canvas'),screen=$('#screen');
  if(!canvas.clientWidth)return;
  const mobile=device==='mobile',width=mobile?390:1200;
  const scale=Math.min(1,canvas.clientWidth/width,canvas.clientHeight/(mobile?844:750));
  const height=mobile?844:Math.min(950,Math.floor(canvas.clientHeight/scale));
  screen.style.width=width*scale+'px';screen.style.height=height*scale+'px';
  frame.style.width=width+'px';frame.style.height=height+'px';frame.style.transform='scale('+scale+')';
  $('#viewport').textContent=width+' × '+height;
  focusPreview();
}
async function preview(){
  const seq=++previewId;
  const key=section==='photos'?slot:section;
  try{
    const html=await api('preview',{content:data});
    if(seq!==previewId)return;
    frame.onload=()=>{
      const doc=frame.contentDocument;
      doc.documentElement.classList.remove('static');
      const menu=doc.querySelector('.menu'),nav=doc.querySelector('#pages');
      if(menu)menu.onclick=()=>{
        const open=nav.classList.toggle('open');
        menu.querySelector('span').textContent=open?'Close':'Menu';
        menu.setAttribute('aria-expanded',open);
      };
      const bar=doc.querySelector('.navbar');
      doc.addEventListener('scroll',()=>bar.classList.toggle('scrolled',doc.documentElement.scrollTop>30),{passive:true});
      doc.addEventListener('click',e=>{
        const a=e.target.closest('a');
        if(!a)return;
        e.preventDefault();
        if(nav?.classList.contains('open'))menu.click();
        if(a.target==='_blank'){window.open(a.href,'_blank','noopener,noreferrer');return}
        if(a.hash)doc.getElementById(a.hash.slice(1))?.scrollIntoView({block:'start'});
      });
      fit();
      doc.fonts.ready.then(()=>{if(seq===previewId)focusPreview()});
    };
    frame.srcdoc=html.replaceAll('href="media/','href="/media/').replace('href="style.css"','href="/style.css"')
      .replace('<script defer src="app.js"></script>','')
      .replace('</head>','<style>*{animation:none!important;transition:none!important;scroll-behavior:auto!important}</style></head>');
    const hidden=key==='social'?socialsHidden(data.contact):data[key]?.hidden;
    $('.caption span:last-child').textContent=hidden?'Section hidden':'Draft preview';
  }catch(e){report(e)}
}
function expand(open){
  $('body').classList.toggle('expanded',open);
  $('#expand').title=open?'Close preview':'Expand preview';
  $('#expand').setAttribute('aria-label',$('#expand').title);
  $('#expand').replaceChildren(icon(open?'close':'expand'));
  $('.editor').inert=open;$('#rail').inert=open;$('header').inert=open;
  if(open)$('#expand').focus();
  fit();
}
async function logout(){
  if(saving||uploading){toast('Please wait for your changes to finish saving.');return}
  if(version!==saved){
    await save();
    if(version!==saved&&!(await confirmAction('Sign out?','Your latest changes could not be saved. Signing out will discard them.','Sign out')))return;
  }
  try{await api('logout',{});saved=version;channel?.postMessage('refresh');location.replace('/admin/')}catch(e){report(e)}
}
for(const key of ['desktop','mobile']){
  $('#'+key).onclick=()=>{
    device=key;
    for(const name of ['desktop','mobile'])$('#'+name).setAttribute('aria-pressed',name===key);
    if(section==='photos')draw();
    fit();
  }
}
$('#expand').onclick=()=>expand(!document.body.classList.contains('expanded'));
$('#peek').onclick=()=>expand(true);
$('#openNav').onclick=()=>{
  document.body.classList.add('nav-open');$('#shade').hidden=false;
  $('#openNav').setAttribute('aria-expanded','true');$('#closeNav').focus();
};
$('#shade').onclick=$('#closeNav').onclick=closeRail;
$('#save').onclick=()=>save();
$('#publish').onclick=async()=>{
  const online=location.protocol==='https:';
  if(await confirmAction('Publish changes?',online
    ?'Visitors to '+location.hostname+' will see your new text and photos immediately.'
    :'Your draft will replace the portfolio on this computer. You can export it for hosting afterwards.',
    online?'Publish now':'Publish locally'))save(true);
};
$('#logout').onclick=logout;
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('#confirm').open){closeRail();expand(false)}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();save()}
});
window.addEventListener('beforeunload',e=>{if(version!==saved||uploading){e.preventDefault();e.returnValue=''}});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
new ResizeObserver(fit).observe($('#canvas'));
sync();
api('state').then(state=>{
  data=state.draft||state.live;revision=state.revision;
  hasDraft=!!state.draft&&JSON.stringify(state.draft)!==JSON.stringify(state.live);
  navigation();draw();preview();sync();
  status(hasDraft?'Draft saved':'Up to date');
}).catch(report);
