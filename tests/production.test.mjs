import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,rmSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {randomUUID} from 'node:crypto';
import {render,writingURL} from '../studio/render.mjs';
import {networks,profileURL} from '../studio/social.mjs';

test('social links only show configured, valid profiles and respect hidden content',()=>{
  const data=JSON.parse(readFileSync('studio/seed.json')).live;
  const links=()=>render(data).split('<footer>')[1];
  data.contact.linkedin='https://www.linkedin.com/company/example';
  assert.doesNotMatch(links(),/linkedin.com/);
  data.contact.hidden=false;
  assert.match(links(),/aria-label="LinkedIn \(opens in a new tab\)"/);
  data.contact.hideSocials=true;
  assert.doesNotMatch(links(),/class="social-links"/);
  assert.match(links(),/>LinkedIn <svg/);
  data.contact.hideSocials=false;
  for(const key of Object.keys(networks)){
    data.contact[key]=networks[key].example;
    assert.ok(profileURL(key,data.contact[key]));
  }
  assert.equal(links().match(/<path fill-rule="evenodd"/g).length,Object.keys(networks).length);
  for(const bad of ['javascript:alert(1)','facebook.com/name','https://instagram.com.example.org/name','https://a:b@instagram.com/name','instagram.com/']){
    assert.equal(profileURL('instagram',bad),'');
  }
  data.contact.instagram='instagram.com/a?x=1&y=2';
  assert.ok(links().includes('href="https://instagram.com/a?x=1&amp;y=2"'));
});

test('footer mirrors visible menu links and credits the owner and designer',()=>{
  const data=JSON.parse(readFileSync('studio/seed.json')).live;
  data.home.name='Books & Essays';
  data.home.writings='writing.example.org';
  Object.assign(data.about,{hidden:false,navigation:'Profile'});
  data.contact.hidden=false;
  const html=render(data);
  const menus=[...html.matchAll(/<nav [^>]+>([\s\S]*?)<\/nav>/g)].map(([,nav])=>
    [...nav.matchAll(/<a [^>]*href="([^"]+)"/g)].map(([,url])=>url));
  const expected=['#about','https://writing.example.org/','#contact'];
  assert.deepEqual(menus,[expected,expected]);
  const footer=html.split('<footer>')[1];
  assert.ok(footer.includes('© '+new Date().getUTCFullYear()+' Books &amp; Essays'));
  assert.ok(footer.includes('href="https://www.lexographixplus.com/" target="_blank" rel="noopener noreferrer">Site by LexoGraphix Plus'));
  data.home.writings='';
  data.about.hidden=data.contact.hidden=true;
  assert.doesNotMatch(render(data),/<nav /);
});

test('My Writings accepts domains and HTTPS, and rejects unsafe or incomplete addresses',()=>{
  assert.equal(writingURL(' blog.example.com '),'https://blog.example.com/');
  assert.equal(writingURL('https://example.com/essays?a=1&b=2'),'https://example.com/essays?a=1&b=2');
  for(const value of ['',undefined,'javascript:alert(1)','http://example.com','https:/example.com','//example.com','https://user:password@example.com','example..com']){
    assert.equal(writingURL(value),'');
  }
});

const origin='https://portfolio.example.com';
const password=randomUUID();
const changed=randomUUID();
function start(dir,overrides={}){
  return spawn(process.execPath,['studio/server.mjs'],{env:{
    ...process.env,STUDIO_STORAGE:'file',TRUST_CLOUDFLARE_TUNNEL:'false',NODE_ENV:'production',PORT:'0',BIND_ADDRESS:'127.0.0.1',
    DATA_DIR:dir,ADMIN_PASSWORD:password,PUBLIC_ORIGIN:origin,WRITINGS_URL:'https://journal.example.org',...overrides
  }});
}
function volume(t){
  const dir=mkdtempSync(join(tmpdir(),'portfolio-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('refuses insecure first start', {timeout:15000},async t=>{
  const dir=volume(t);
  for(const [settings,message] of [[{PUBLIC_ORIGIN:'http://portfolio.example.com'},'PUBLIC_ORIGIN'],[{ADMIN_PASSWORD:''},'ADMIN_PASSWORD']]){
    const child=start(dir,settings);
    t.after(()=>child.kill());
    let error='';
    child.stderr.on('data',chunk=>error+=chunk);
    child.stdout.on('data',()=>child.kill());
    const [code]=await once(child,'exit');
    assert.equal(code,1);
    assert.ok(error.includes(message));
  }
});

test('proxy, sign-in, draft, upload, publish, restart and export', {timeout:90000}, async t=>{
  const dir=volume(t);
  let port,cookie='',child;
  async function boot(settings={}){
    child=start(dir,settings);
    const current=child;
    t.after(()=>current.kill());
    let error='';
    child.stderr.on('data',chunk=>error+=chunk);
    const output=await new Promise((resolve,reject)=>{
      current.once('exit',()=>reject(new Error(error)));
      current.stdout.on('data',chunk=>{if(String(chunk).includes('Listening on '))resolve(String(chunk))});
    });
    port=Number(output.match(/Listening on (\d+)/)[1]);
  }
  function call(path,body,extra={}){
    const upload=Buffer.isBuffer(body);
    const headers={host:new URL(origin).host,origin,'x-forwarded-proto':'https',
      'x-studio':'editor','content-type':upload?'image/webp':'application/json',cookie,...extra};
    return new Promise((resolve,reject)=>{
      const req=request({hostname:'127.0.0.1',port,path,method:body?'POST':'GET',headers},res=>{
        const parts=[];
        res.on('data',chunk=>parts.push(chunk));
        res.on('end',()=>{
          const raw=Buffer.concat(parts);
          resolve({raw,status:res.statusCode,headers:res.headers,text:raw.toString(),json:()=>JSON.parse(raw)});
        });
      });
      req.on('error',reject);
      req.end(upload?body:JSON.stringify(body));
    });
  }
  async function signIn(secret){
    const response=await call('/api/login',{password:secret});
    assert.equal(response.status,200);
    const value=response.headers['set-cookie'][0];
    assert.match(value,/^__Host-studio=.*Path=\/; HttpOnly; SameSite=Strict;.*Secure/);
    cookie=value.split(';')[0];
  }
  await boot();
  assert.equal((await call('/healthz',undefined,{host:'127.0.0.1'})).status,200);
  assert.equal((await call('/',undefined,{host:'other.example.com'})).status,403);
  assert.equal((await call('/',undefined,{'x-forwarded-proto':'http'})).status,403);
  assert.equal((await call('/api/login',{password},{origin:'https://other.example.com'})).status,403);
  assert.equal((await call('/api/setup',{password})).status,403);
  assert.match((await call('/admin/')).text,/data-mode="login"/);
  for(const path of ['/admin/admin.js','/export','/api/state','/api/photo/home/original']){
    assert.equal((await call(path)).status,401);
  }
  for(const path of ['upload','draft','publish','preview','password'])assert.equal((await call('/api/'+path,{})).status,401);
  await signIn(password);
  const original=(await call('/media/portrait.webp')).raw;
  const {live:content,revision}=(await call('/api/state')).json();
  assert.equal(content.home.writings,'https://journal.example.org/');
  content.home.writings='';
  assert.doesNotMatch((await call('/api/preview',{content})).text,/class="writings"/);
  content.home.writings='javascript:alert(1)';
  assert.equal((await call('/api/publish',{content,revision})).status,400);
  content.home.writings='writing.example.com';
  content.contact.instagram='https://example.org/not-instagram';
  assert.equal((await call('/api/publish',{content,revision})).status,400);
  content.contact.instagram='instagram.com/portfolio_test';
  assert.match((await call('/api/preview',{content})).text,/aria-label="Instagram /);
  assert.doesNotMatch((await call('/')).text,/aria-label="Instagram /);
  content.home.headline='Updated headline';
  content.home.photo=(await call('/api/upload',readFileSync('studio/originals/river.webp'))).json();
  assert.ok(content.home.photo.id);
  const uploaded=(await call('/api/photo/home/'+content.home.photo.id)).raw;
  assert.ok(!original.equals(uploaded));
  const draft=(await call('/api/draft',{content,revision})).json();
  assert.match((await call('/')).text,/href="https:\/\/journal\.example\.org\/"/);
  assert.equal((await call('/api/publish',{content,revision})).status,409);
  assert.ok((await call('/media/portrait.webp')).raw.equals(original));
  assert.doesNotMatch((await call('/')).text,/Updated headline/);
  content.home.photo.wide=true;
  const portrait=(await call('/api/publish',{content,revision:draft.revision,portraitOnly:true})).json();
  assert.match((await call('/')).text,/<header class="hero wide">/);
  assert.doesNotMatch((await call('/')).text,/Updated headline/);
  assert.equal(portrait.draft.home.headline,'Updated headline');
  const published=(await call('/api/publish',{content,revision:portrait.revision})).json();
  content.home.headline='Unpublished draft';
  assert.equal((await call('/api/draft',{content,revision:published.revision})).status,200);
  assert.equal((await call('/api/password',{password:changed,current:password})).status,200);
  await signIn(changed);
  const exit=once(child,'exit');
  child.kill();
  await exit;
  const migrate=process.env.TEST_MIGRATION==='1';
  const settings={TRUST_CLOUDFLARE_TUNNEL:'true',STUDIO_STORAGE:migrate?'postgres':'file'};
  const originalState=readFileSync(join(dir,'content.json'));
  if(migrate){
    assert.equal(process.env.PGDATABASE,'portfolio_migration_test');
    const imagePath=join(dir,'.private',content.home.photo.id+'.webp');
    renameSync(imagePath,imagePath+'.bak');
    const invalid=start(dir,settings);
    let error='';
    invalid.stderr.on('data',chunk=>error+=chunk);
    invalid.stdout.on('data',()=>invalid.kill());
    assert.equal((await once(invalid,'exit'))[0],1);
    assert.match(error,/Missing a referenced upload/);
    renameSync(imagePath+'.bak',imagePath);
  }
  await boot(settings);
  const direct=call;
  const viaTunnel=(path,body,extra={})=>direct(path,body,{'x-forwarded-proto':'http','cf-visitor':'{"scheme":"https"}',...extra});
  const insecure={'cf-visitor':'{"scheme":"http"}'};
  const redirect=await viaTunnel('/admin/',undefined,insecure);
  assert.equal(redirect.status,308);
  assert.equal(redirect.headers.location,origin+'/admin/');
  assert.equal((await viaTunnel('/api/login',{password:changed},insecure)).status,403);
  assert.equal((await direct('/admin/')).status,403);
  assert.equal((await viaTunnel('/',undefined,{'cf-visitor':'malformed'})).status,403);
  call=viaTunnel;
  assert.equal((await call('/api/state')).status,401);
  assert.equal((await call('/api/login',{password})).status,401);
  await signIn(changed);
  const live=(await call('/')).text;
  assert.ok(live.includes('href="https://instagram.com/portfolio_test"'));
  assert.match(live,/href="https:\/\/writing\.example\.com\/" target="_blank" rel="noopener noreferrer">My Writings/);
  assert.match(live,/Updated headline/);
  assert.doesNotMatch(live,/Unpublished draft/);
  assert.equal((await call('/api/state')).json().draft.home.headline,'Unpublished draft');
  assert.ok((await call('/media/portrait.webp')).raw.equals(uploaded));
  const exported=(await call('/export')).text;
  assert.match(exported,/aria-label="Instagram /);
  assert.match(exported,/href="https:\/\/writing\.example\.com\/"/);
  assert.ok(exported.includes(uploaded.toString('base64')));
  assert.doesNotMatch(exported,/Unpublished draft/);
  if(migrate){
    const snapshot=(await call('/api/state')).json();
    assert.deepEqual(snapshot,JSON.parse(originalState));
    const photo=(await call('/api/upload',readFileSync('studio/originals/river.webp'))).json();
    snapshot.draft.home.photo=photo;
    const partial=(await call('/api/publish',{content:snapshot.draft,revision:snapshot.revision,portraitOnly:true})).json();
    assert.deepEqual(partial.live,{...snapshot.live,home:{...snapshot.live.home,photo}});
    assert.deepEqual(partial.draft,snapshot.draft);
    const changes={content:snapshot.draft,revision:partial.revision};
    const saves=await Promise.all([call('/api/publish',changes),call('/api/publish',changes)]);
    assert.deepEqual(saves.map(s=>s.status).sort(),[200,409]);
    const newer=randomUUID();
    assert.equal((await call('/api/password',{password:newer,current:changed})).status,200);
    const stopped=once(child,'exit');
    child.kill();
    await stopped;
    await boot(settings);
    await signIn(newer);
    assert.match((await call('/')).text,/Unpublished draft/);
    assert.equal((await call('/api/state')).json().live.home.photo.id,photo.id);
    assert.ok((await call('/api/photo/home/'+content.home.photo.id)).raw.equals(uploaded));
    assert.ok(readFileSync(join(dir,'content.json')).equals(originalState));
  }
  await call('/api/logout',{});
  assert.equal((await call('/api/state')).status,401);
});
