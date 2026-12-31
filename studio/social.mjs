// Shared by the editor, publisher and renderer. Paths use a 24 × 24 viewBox.
export const networks={
  linkedin:{
    name:'LinkedIn',example:'linkedin.com/in/yourname',hosts:['linkedin.com'],
    path:'M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM5 9v10h3V9Zm1.5-4.8a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5ZM10 9v10h3v-5.2c0-3 3.5-3.3 3.5-.2V19h3v-6.1c0-4.6-4.4-5.2-6.6-2.6V9Z'
  },
  facebook:{
    name:'Facebook',example:'facebook.com/yourname',hosts:['facebook.com','fb.com'],
    path:'M22.5 12a10.5 10.5 0 1 0-12.2 10.36V15H7.65v-3h2.65V9.65c0-2.8 1.63-4.4 4.21-4.4 1.1 0 2.32.21 2.32.21v2.65h-1.36c-1.34 0-1.77.82-1.77 1.69V12h3l-.5 3h-2.5v7.36A10.5 10.5 0 0 0 22.5 12Z'
  },
  instagram:{
    name:'Instagram',example:'instagram.com/yourname',hosts:['instagram.com'],
    path:'M8 2h8q6 0 6 6v8q0 6-6 6H8q-6 0-6-6V8q0-6 6-6Zm0 2Q4 4 4 8v8q0 4 4 4h8q4 0 4-4V8q0-4-4-4Zm4 2.8a5.2 5.2 0 1 0 0 10.4 5.2 5.2 0 0 0 0-10.4Zm0 2a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4ZM17.5 5.25a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z'
  },
  x:{
    name:'X (Twitter)',example:'x.com/yourname',hosts:['x.com','twitter.com'],
    path:'M2 3h6.2l5.1 6.9L19.2 3h2.3l-7.1 8.3L22 21h-6.2l-5.6-7.4L3.9 21H1.6l7.5-8.8Zm3.3 1.7 11.4 14.6h2L7.3 4.7Z'
  },
  youtube:{
    name:'YouTube',example:'youtube.com/@yourname',hosts:['youtube.com','youtu.be'],
    path:'M12 4.5c10.3 0 11 .2 11 7.5s-.7 7.5-11 7.5S1 19.3 1 12s.7-7.5 11-7.5ZM10 8.6v6.8l6-3.4Z'
  },
  tiktok:{
    name:'TikTok',example:'tiktok.com/@yourname',hosts:['tiktok.com'],
    path:'M13 2h3.6c.2 3 2 5 5 5.3v3.6c-1.9-.1-3.7-.7-5-1.7v6.4a6.9 6.9 0 1 1-5.8-6.8v3.7a3.3 3.3 0 1 0 2.2 3.1Z'
  },
  medium:{
    name:'Medium',example:'medium.com/@yourname',hosts:['medium.com'],
    path:'M7 5.6a6.4 6.4 0 1 0 0 12.8A6.4 6.4 0 0 0 7 5.6Zm10 .4a3.15 6 0 1 0 0 12 3.15 6 0 0 0 0-12Zm5 .5a1.2 5.5 0 1 0 0 11 1.2 5.5 0 0 0 0-11Z'
  },
  substack:{
    name:'Substack',example:'yourname.substack.com',hosts:['substack.com'],
    path:'M3 2h18v2H3zm0 4h18v2H3zm0 4h18v12l-9-5-9 5Z'
  }
};

export function profileURL(key,value){
  const raw=typeof value==='string'?value.trim():'';
  if(!raw||raw.length>2048||/[\s\\\x00-\x1f]/.test(raw))return '';
  const address=raw.replace(/^https:\/\//i,'');
  if(!/^[a-z0-9.-]+(?:[/?#]|$)/i.test(address))return '';
  try{
    const url=new URL('https://'+address);
    const domain=networks[key].hosts.find(host=>url.hostname===host||url.hostname.endsWith('.'+host));
    if(!domain||url.hostname.split('.').some(label=>!label))return '';
    const publication=['medium','substack'].includes(key)&&url.hostname!==domain&&url.hostname!=='www.'+domain;
    if(!publication&&!url.pathname.replaceAll('/',''))return '';
    return url.href;
  }catch{return ''}
}

// Older portfolios may have a LinkedIn address saved in a hidden Contact section.
export const socialsHidden=contact=>contact.hideSocials??Boolean(contact.hidden&&contact.linkedin);
