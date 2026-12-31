const form=document.querySelector('#auth');
const mode=document.documentElement.dataset.mode;
const report=form.querySelector('[role=alert]');
const submit=form.querySelector('[type=submit]');
const password=form.querySelector('#password'),repeat=form.querySelector('#repeat');
if(mode==='setup'){
  password.autocomplete='new-password';repeat.required=true;
}else repeat.disabled=true;
for(const button of form.querySelectorAll('.secret button')){
  const input=button.previousElementSibling;
  button.onclick=()=>{
    const show=input.type==='password';
    input.type=show?'text':'password';
    button.setAttribute('aria-label',(show?'Hide':'Show')+' password');
    button.querySelector('use').setAttribute('href','icons.svg#'+(show?'hide':'eye'));
  };
}
form.onsubmit=async event=>{
  event.preventDefault();
  if(mode==='setup'&&password.value!==repeat.value){report.textContent='The passwords don’t match.';repeat.focus();return}
  submit.disabled=true;report.textContent='';
  try{
    const r=await fetch('/api/'+mode,{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'editor'},body:JSON.stringify({password:password.value})});
    if(!r.ok)throw Error(await r.text());
    location.replace('/admin/');
  }catch(e){report.textContent=e.message;submit.disabled=false}
};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
