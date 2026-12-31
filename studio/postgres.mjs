import {Pool} from 'pg';
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {existsSync,readFileSync,readdirSync,writeFileSync,renameSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {render} from './render.mjs';

function ensure(ok,message){
  if(!ok)throw Error(message);
}
function verify(state,account,ids){
  ensure(Number.isSafeInteger(state.revision)&&state.revision>=0,'Missing or invalid portfolio revision.');
  ensure(/^[a-f0-9]{64}$/.test(account.salt)&&/^[a-f0-9]{128}$/.test(account.key),'Invalid Studio account.');
  ensure(state.live?.home?.name,'Published content is missing.');
  for(const content of [state.live,state.draft].filter(Boolean)){
    render(content);
    for(const slot of ['home','contact']){
      const id=content[slot].photo?.id;
      ensure(!id||ids.has(id),'Missing a referenced upload. Restore the source before migrating.');
    }
  }
}
async function initialise(client,file){
  const dir=join(dirname(file),'.private');
  const marker=join(dir,'postgres-id');
  const accountFile=join(dir,'password.json');
  const q=(sql,params)=>client.query(sql,params);
  const access=(await q('SELECT current_user AS role,current_schema() AS namespace')).rows[0];
  ensure(access.role==='studio'&&access.namespace==='studio','Expected the isolated studio role and schema.');
  await q('BEGIN');
  await q('SELECT pg_advisory_xact_lock(7351501)');
  await q(`CREATE TABLE IF NOT EXISTS portfolio (
    singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
    installation uuid NOT NULL, revision integer NOT NULL CHECK(revision>=0),
    live jsonb NOT NULL, draft jsonb, account jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS photos (
    id uuid PRIMARY KEY, bytes bytea NOT NULL CHECK(octet_length(bytes)>0)
  )`);
  const get=async()=> (await q('SELECT * FROM portfolio WHERE singleton')).rows[0];
  let record=await get();
  const expected=existsSync(marker)?readFileSync(marker,'utf8'):null;
  if(expected!==null)ensure(record?.installation===expected,'Database missing or changed. Restore PostgreSQL before serving.');
  const migrating=!record;
  if(migrating){
    // Never replace missing production data with the demo seed or a new password.
    ensure(existsSync(file)&&existsSync(accountFile),'Missing original portfolio volume. Refusing an empty import.');
    const snapshot=readFileSync(file);
    const state=JSON.parse(snapshot);
    const account=JSON.parse(readFileSync(accountFile));
    const files=readdirSync(dir).filter(f=>f.endsWith('.webp')).sort();
    const ids=new Set(files.map(f=>f.slice(0,-5)));
    verify(state,account,ids);
    for(const name of files){
      const bytes=readFileSync(join(dir,name));
      const result=await q('INSERT INTO photos(id,bytes) VALUES($1,$2) RETURNING bytes',[name.slice(0,-5),bytes]);
      ensure(bytes.equals(result.rows[0].bytes),'Photo verification failed.');
    }
    await q('INSERT INTO portfolio(installation,revision,live,draft,account) VALUES($1,$2,$3,$4,$5)',
      [randomUUID(),state.revision,state.live,state.draft??null,account]);
    record=await get();
    ensure(record.revision===state.revision&&isDeepStrictEqual(record.live,state.live)
      &&isDeepStrictEqual(record.draft,state.draft??null)&&isDeepStrictEqual(record.account,account),
      'Portfolio verification failed.');
    ensure(readFileSync(file).equals(snapshot)&&isDeepStrictEqual(JSON.parse(readFileSync(accountFile)),account)
      &&isDeepStrictEqual(files,readdirSync(dir).filter(f=>f.endsWith('.webp')).sort()),
      'Source changed during migration. Retry after all writes stop.');
  }
  const ids=new Set((await q('SELECT id FROM photos')).rows.map(row=>row.id));
  verify(record,record.account,ids);
  await q('COMMIT');
  if(expected===null){
    writeFileSync(marker+'.tmp',record.installation,{mode:0o600});
    renameSync(marker+'.tmp',marker);
  }
  console.log('PostgreSQL '+(migrating?'migration verified':'connected')+
    ' | revision '+record.revision+' | uploads '+ids.size+' | draft '+(record.draft?'present':'absent'));
}

export async function postgresStore(file){
  for(const name of ['PGHOST','PGDATABASE','PGUSER','PGPASSWORD'])ensure(process.env[name],name+' is required.');
  const pool=new Pool({max:6,connectionTimeoutMillis:5000,idleTimeoutMillis:30000,statement_timeout:15000});
  pool.on('error',e=>console.error('PostgreSQL connection error',e.code));
  const client=await pool.connect();
  try{await initialise(client,file)}
  catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
  finally{client.release()}
  const stateFields='revision,live,draft';
  const unpack=row=>{
    ensure(row,'Portfolio record missing.');
    if(row.draft===null)delete row.draft;
    return row;
  };
  return {
    async state(){return unpack((await pool.query('SELECT '+stateFields+' FROM portfolio WHERE singleton')).rows[0])},
    async save(revision,content,publish){
      const result=await pool.query(`UPDATE portfolio SET draft=$1::jsonb,
        live=CASE WHEN $2 THEN $1::jsonb ELSE live END, revision=revision+1, updated_at=now()
        WHERE singleton AND revision=$3 RETURNING `+stateFields,[content,publish,revision]);
      return result.rowCount?unpack(result.rows[0]):null;
    },
    async account(){return (await pool.query('SELECT account FROM portfolio WHERE singleton')).rows[0].account},
    async changeAccount(account){
      const result=await pool.query('UPDATE portfolio SET account=$1 WHERE singleton',[account]);
      ensure(result.rowCount===1,'Account missing.');
    },
    async addPhoto(id,bytes){await pool.query('INSERT INTO photos(id,bytes) VALUES($1,$2)',[id,bytes])},
    async hasPhoto(id){return !!(await pool.query('SELECT 1 FROM photos WHERE id=$1',[id])).rowCount},
    async photo(id){return (await pool.query('SELECT bytes FROM photos WHERE id=$1',[id])).rows[0]?.bytes},
    async healthy(){return (await pool.query('SELECT 1 FROM portfolio WHERE singleton')).rowCount===1},
    close:()=>pool.end()
  };
}
