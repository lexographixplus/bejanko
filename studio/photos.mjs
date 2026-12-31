import sharp from 'sharp';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {check} from './auth.mjs';

export const names={home:'portrait',contact:'river'};
const types={'image/jpeg':'jpeg','image/png':'png','image/webp':'webp'};
export function photos(directory,db){
  function source(slot,id){
    check(Object.hasOwn(names,slot),'Unknown placement.');
    if(!id)return fileURLToPath(new URL('./originals/river.webp',import.meta.url));
    check(typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id),'Invalid image reference.');
    if(db)return id;
    const file=join(directory,id+'.webp');
    check(existsSync(file),'Photo unavailable. Choose a new one.',404);
    return file;
  }
  async function image(slot,id){
    const ref=source(slot,id);
    if(!db||!id)return readFileSync(ref);
    const bytes=await db.photo(ref);
    check(bytes,'Photo unavailable. Choose a new one.',404);
    return bytes;
  }
  function normalize(slot,input={}){
    const id=input.id||'';
    source(slot,id);
    const result={id};
    if(slot==='home'&&input.wide===true)result.wide=true;
    if(typeof input.alt==='string')result.alt=input.alt.slice(0,300);
    for(const key of ['x','y','mobileX','mobileY']){
      if(Number.isFinite(input[key]))result[key]=Math.round(Math.max(0,Math.min(100,input[key])));
    }
    return result;
  }
  async function upload(buffer,type){
    check(Object.hasOwn(types,type),'Choose a JPEG, PNG or WebP photo.',415);
    let output;
    try{
      const pipeline=sharp(buffer,{limitInputPixels:50000000,failOn:'warning'});
      const {format,pages}=await pipeline.metadata();
      check(format===types[type]&&(!pages||pages===1),'Choose a still JPEG, PNG or WebP image.',415);
      output=await pipeline.rotate().resize(2560,2560,{fit:'inside',withoutEnlargement:true})
        .flatten({background:'#10140f'}).webp({quality:89}).toBuffer();
    }catch(e){
      if(e.status)throw e;
      check(false,'Cannot read that photo. Try another image under 50 megapixels.');
    }
    const id=randomUUID();
    if(db)await db.addPhoto(id,output);
    else writeFileSync(join(directory,id+'.webp'),output,{flag:'wx',mode:0o600});
    return {id};
  }
  return {image,normalize,upload};
}
