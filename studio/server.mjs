// Local Studio binds to loopback. Production runs behind the HTTPS proxy.
import {postgresStore} from './postgres.mjs';
import {access,check} from './auth.mjs';
import {photos,names} from './photos.mjs';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync} from 'node:fs';
import {networks,profileURL,socialsHidden} from './social.mjs';
import {render,standalone,writingURL} from './render.mjs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,join} from 'node:path';
const port=Number(process.env.PORT || 4178);
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const read=name=>readFileSync(path(name));
const production=process.env.NODE_ENV==='production';
const tunnel=process.env.TRUST_CLOUDFLARE_TUNNEL==='true';
const origin=process.env.PUBLIC_ORIGIN?.replace(/\/$/,'');
if(production){
  check(origin?.startsWith('https://')&&new URL(origin).origin===origin,
    'Set PUBLIC_ORIGIN to your HTTPS website origin without a path.');
  check(process.env.DATA_DIR,'Set DATA_DIR to a persistent directory.');
}
const store=production?resolve(process.env.DATA_DIR,'content.json'):
  process.env.STUDIO_STATE?resolve(process.env.STUDIO_STATE):path('content.json');

const update=(file,contents)=>{
  writeFileSync(file+'.tmp',contents,{mode:production?0o600:0o644});
  renameSync(file+'.tmp',file);
};

const directory=join(dirname(store),'.private');
mkdirSync(directory,{recursive:true,mode:0o700});
const storage=process.env.STUDIO_STORAGE||'file';
check(['file','postgres'].includes(storage),'Unknown storage backend.');
if(storage==='file')check(!existsSync(join(directory,'postgres-id')),'PostgreSQL required. Refusing stale files.');
const db=storage==='postgres'?await postgresStore(store):null;
const state=db?db.state:()=>JSON.parse(readFileSync(store,'utf8'));
const auth=await access(directory,port,production,db);
const media=photos(directory,db);
if(!db&&!existsSync(store))update(store,read('seed.json'));
const publicImages=Object.fromEntries(Object.entries(names).map(([slot,base])=>['/media/'+base+'.webp',slot]));
function publishedImage(content,slot){
  return media.image(slot,content[slot].hidden?'':content[slot].photo?.id);
}
async function build(content){
  if(production||process.env.STUDIO_STATE)return;
  const html=render(content);
  for(const [slot,base] of Object.entries(names)){
    const img=await publishedImage(content,slot);
    update(path('../site/media/'+base+'.webp'),img);
  }
  update(path('../site/index.html'),html);
  update(path('../index.html'),standalone(html));
}
const initial=(await state()).live;
if(production){
  render(initial);
  for(const slot of Object.keys(names))await publishedImage(initial,slot);
}else await build(initial);
if(process.argv.includes('--build'))process.exit();

const fields={
  home:'name field headline intro cta writings',work:'navigation title',
  about:'navigation label title body cta', experience:'navigation title',education:'title',
  contact:'navigation title body email place back '+Object.keys(networks).join(' ')
};
function clean(content,live){
  function pick(input,keys){
    const out={};
    for(const key of keys.split(' ')){
      const value=input?.[key]??'';
      check(typeof value==='string' && value.length<=12000,'Check text length.');
      out[key]=value.trim();
    }
    return out;
  }
  const data={};
  for(const [key,keys] of Object.entries(fields)){
    const v=content?.[key];
    check(v && typeof v==='object','A section is missing.');
    const s=data[key]=pick(v,keys);
    if(key==='home'){
      if(v.writings===undefined)s.writings=writingURL(process.env.WRITINGS_URL);
      if(live&&s.writings)check(writingURL(s.writings),'Check My Writings in Opening. Use a domain or a full HTTPS link.');
    }else s.hidden=!!v.hidden;
    if(key==='contact')s.hideSocials=Boolean(socialsHidden(v));
    if(Object.hasOwn(names,key)&&v.photo)s.photo=media.normalize(key,v.photo);
    if(['work','experience','education'].includes(key)){
      check(Array.isArray(v.items)&&v.items.length<=100,'Each list can have up to 100 entries.');
      s.items=v.items.map(item=>({...pick(item,'title label date body'),hidden:!!item?.hidden}));
      if(live&&!s.hidden)check(s.items.every(i=>i.hidden||i.title),'Give every visible '+key+' entry a title or hide it.');
    }
  }
  if(live){
    check(data.home.name&&data.home.headline,'Add your name and headline before publishing.');
    const {email,hidden,hideSocials}=data.contact;
    check(hidden||!email||/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email),'Check the contact email.');
    for(const [key,network] of Object.entries(networks)){
      if(hideSocials&&(key!=='linkedin'||hidden))continue;
      const value=data.contact[key];
      check(!value||profileURL(key,value),'Check '+network.name+' in Social links. Use a profile URL such as '+network.example+'.');
    }
  }
  return data;
}
const assets={
  '/style.css':['../site/style.css','text/css'],
  '/app.js':['../site/app.js','text/javascript'],
  '/admin/login.js':['login.js','text/javascript'],
  '/admin/icons.svg':['icons.svg','image/svg+xml'],
  '/admin/social.mjs':['social.mjs','text/javascript'],
  '/admin/admin.js':['admin.js','text/javascript'],
  '/admin/admin.css':['admin.css','text/css']
};
for(const name of ['mark.svg','dm-sans.woff2','cormorant-garamond.woff2']){
  const type=name.endsWith('svg')?'image/svg+xml':'font/woff2';
  assets['/media/'+name]=['../site/media/'+name,type];
}
async function bytes(req,max){
  const parts=[];let total=0;
  for await(const chunk of req){
    total+=chunk.length;
    check(total<=max,'File or request too large.',413);
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}
const server=createServer(async(req,res)=>{
  const send=(body,type='text/plain',status=200)=>{
    res.writeHead(status,{
      'Content-Type':type+(type.startsWith('text/')?'; charset=utf-8':''),
      'X-Content-Type-Options':'nosniff','Cache-Control':'no-store',
      'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY',
      'Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'self'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    });
    res.end(body);
  };
  const json=obj=>send(JSON.stringify(obj),'application/json');
  const host=req.headers.host;
  const url=req.url.split('?')[0];
  if(url==='/healthz'&&['GET','HEAD'].includes(req.method)){
    if(!db||await db.healthy().catch(()=>false))return send('ok');
    return send('Unavailable','text/plain',503);
  }
  if(production){
    if(host!==new URL(origin).host)return send('Unknown domain.','text/plain',403);
    let scheme=req.headers['x-forwarded-proto'];
    // Only enable for a trusted Cloudflare Tunnel terminating on the local proxy.
    if(tunnel){
      try{scheme=JSON.parse(req.headers['cf-visitor'])?.scheme}catch{scheme=null}
      if(scheme==='http'&&['GET','HEAD'].includes(req.method)&&req.url.startsWith('/')){
        res.setHeader('Location',origin+req.url);
        return send('Use HTTPS.','text/plain',308);
      }
    }
    if(scheme!=='https')return send('Use the configured HTTPS domain.','text/plain',403);
    res.setHeader('Strict-Transport-Security','max-age=31536000');
  }else if(!['127.0.0.1:'+port,'localhost:'+port].includes(host))return send('Local access only','text/plain',403);
  const requireSession=()=>check(auth.valid(req),'Sign in to continue.',401);
  try{
    if(req.method==='GET'||req.method==='HEAD'){
      if(url==='/admin'){res.writeHead(302,{Location:'/admin/'});return res.end()}
      if(url==='/admin/'){
        if(auth.valid(req))return send(read('admin.html'),'text/html');
        return send(read('login.html').toString().replace('AUTH_MODE',auth.setup()?'setup':'login'),'text/html');
      }
      if(url==='/admin/admin.js')requireSession();
      if(Object.hasOwn(publicImages,url))return send(await publishedImage((await state()).live,publicImages[url]),'image/webp');
      if(Object.hasOwn(assets,url)){const [path,mime]=assets[url];return send(read(path),mime)}
      if(url==='/'||url==='/index.html')return send(render((await state()).live),'text/html');
      requireSession();
      if(url==='/api/state'){
        const data=await state();
        for(const version of [data.live,data.draft]){
          if(version)version.home.writings??=writingURL(process.env.WRITINGS_URL);
        }
        return json(data);
      }
      if(url.startsWith('/api/photo/')){
        const [, , ,slot,id]=url.split('/');
        return send(await media.image(slot,id==='original'?'':id),'image/webp');
      }
      if(url==='/export'){
        res.setHeader('Content-Disposition','attachment; filename="Portfolio.html"');
        const {live}=await state();
        const images={};
        for(const [slot,base] of Object.entries(names))images[base]=await publishedImage(live,slot);
        return send(standalone(render(live),images),'text/html');
      }
    }
    if(req.method==='POST'){
      check(req.headers.origin===(production?origin:'http://'+host)&&req.headers['x-studio']==='editor','Invalid editor origin.',403);
      const action=url.slice(5);
      check(!production||action!=='setup','Account setup is disabled.',403);
      check(url.startsWith('/api/'),'Unknown request',404);
      const privateRoute=!['setup','login'].includes(action);
      if(privateRoute)requireSession();
      if(action==='upload'){
        const body=await bytes(req,12*1024*1024);
        requireSession();
        return json(await media.upload(body,req.headers['content-type']));
      }
      check(req.headers['content-type']==='application/json','JSON expected',415);
      const raw=await bytes(req,privateRoute&&action!=='password'?1000000:4096);
      let payload;
      try{payload=JSON.parse(raw)}catch{check(false,'Invalid request')}
      check(payload && typeof payload==='object','Invalid request');
      if(privateRoute)requireSession();
      if(['setup','login','password','logout'].includes(action)){
        await auth.login(req,res,action,payload);
        return json({ok:true});
      }
      if(['preview','draft','publish'].includes(action)){
        const {content,revision}=payload;
        const publish=action==='publish',portraitOnly=publish&&payload.portraitOnly===true;
        const cleaned=clean(content,publish&&!portraitOnly);
        if(db)for(const slot of Object.keys(names)){
          const id=cleaned[slot].photo?.id;
          if(id)check(await db.hasPhoto(id),'Photo unavailable. Choose a new one.',404);
        }
        if(action==='preview')return send(render(cleaned,true),'text/html');
        let live=publish?cleaned:null;
        if(portraitOnly){
          check(cleaned.home.photo?.id,'Upload an opening portrait first.');
          const current=await state();
          live={...current.live,home:{...current.live.home,photo:cleaned.home.photo}};
        }
        if(db){
          check(Number.isSafeInteger(revision)&&revision>=0,'Invalid revision.');
          requireSession();
          const saved=await db.save(revision,cleaned,live);
          check(saved,'The draft changed in another window. Reload before saving.',409);
          return json(saved);
        }
        const current=state();
        check(current.revision===revision,'The draft changed in another window. Reload before saving.',409);
        const next={...current,revision:revision+1,draft:cleaned};
        if(publish)next.live=live;
        update(store,JSON.stringify(next,null,2)+'\n');
        if(publish)await build(live);
        return json(next);
      }
    }
    return send('Page not found.','text/plain',404);
  }catch(e){
    if(!e.status)console.error(e.message);
    return send(e.status?e.message:'Unable to complete the request.','text/plain',e.status||500);
  }
});
server.listen(port,production?(process.env.BIND_ADDRESS||'0.0.0.0'):'127.0.0.1',()=>{
  const base=production?origin:'http://127.0.0.1:'+server.address().port;
  console.log('Portfolio '+base+'/  Editor '+base+'/admin/  Listening on '+server.address().port);
});
