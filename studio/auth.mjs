import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';

const derive=promisify(scrypt);
const hash=(value,salt)=>derive(value,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024});
const token=()=>randomBytes(32).toString('hex');
export function check(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status});
}

export async function access(directory,port,production,db){
  const file=join(directory,'password.json');
  const sessions=new Map();
  const cookie=production?'__Host-studio':'studio_'+port;
  const setup=()=>!db&&!production&&!existsSync(file);
  async function encode(password){
    const salt=token();
    return JSON.stringify({salt,key:(await hash(password,salt)).toString('hex')});
  }
  if(db)delete process.env.ADMIN_PASSWORD;
  else if(production){
    const password=process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_PASSWORD;
    if(!existsSync(file)){
      check(password?.trim().length>=16 && password.length<=256,
        'Set ADMIN_PASSWORD to a unique password of 16 to 256 characters before first start.');
      writeFileSync(file,await encode(password),{mode:0o600,flag:'wx'});
    }
    const {salt,key}=JSON.parse(readFileSync(file,'utf8'));
    check(/^[a-f0-9]{64}$/.test(salt)&&/^[a-f0-9]{128}$/.test(key),'Invalid account file. Restore the data volume.');
  }
  const expiry=s=>Date.now()-s.last>45*60000 || Date.now()-s.start>8*3600000;
  const id=req=>req.headers.cookie?.split(/;\s*/).find(p=>p.startsWith(cookie+'='))?.slice(cookie.length+1);
  const valid=req=>{
    const key=id(req),s=sessions.get(key);
    if(!s||expiry(s)){sessions.delete(key);return false}
    s.last=Date.now();return true;
  };
  function setCookie(res,key){
    res.setHeader('Set-Cookie',cookie+'='+key+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(key?28800:0)+(production?'; Secure':''));
  }
  let attempts=[],active=false;
  async function login(req,res,action,body){
    if(action==='logout'){sessions.delete(id(req));setCookie(res,'');return}
    check(!active,'Please try again in a moment.',429);
    attempts=attempts.filter(t=>Date.now()-t<60000);
    check(attempts.length<6,'Please wait a minute before trying again.',429);
    const create=action==='setup',change=action==='password';
    check(create===setup(),'Account status changed. Refresh this page.',409);
    const {password,current}=body;
    check(typeof password==='string'&&password.length<=256,'Enter a password of up to 256 characters.');
    if(create||change)check(password.trim().length>=12,'Use at least 12 characters.');
    active=true;
    try{
      if(!create){
        const candidate=change?current:password;
        check(typeof candidate==='string' && candidate.length<=256,'Enter your current password.');
        const account=db?await db.account():JSON.parse(readFileSync(file,'utf8'));
        const actual=await hash(candidate,account.salt);
        if(!timingSafeEqual(actual,Buffer.from(account.key,'hex'))){
          attempts.push(Date.now());
          check(false,'That password is incorrect.',401);
        }
      }
      if(create||change){
        const account=await encode(password);
        if(change)check(valid(req),'Sign in again.',401);
        if(db)await db.changeAccount(JSON.parse(account));
        else{
          writeFileSync(create?file:file+'.tmp',account,{mode:0o600,flag:create?'wx':'w'});
          if(change)renameSync(file+'.tmp',file);
        }
        sessions.clear();
      }
      attempts=[];
      for(const [key,s] of sessions)if(expiry(s))sessions.delete(key);
      sessions.delete(id(req));
      const key=token();
      sessions.set(key,{start:Date.now(),last:Date.now()});
      setCookie(res,key);
    }finally{active=false}
  }
  return {setup,valid,login};
}
