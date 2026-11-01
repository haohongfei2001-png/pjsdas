/** Candidate SQL mechanism only; no application/HTTP/UI or production claims. */
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {randomUUID,createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {setTimeout as sleep} from 'node:timers/promises'
import {install,checkpointMigration,snapshot} from './gmail-empty-checkpoint-fixture.mjs'
import {migration,exec} from './discovery-authority-fixture.mjs'
import {verifySource,safeError} from './workspace-rows-durable-v2-source.mjs'
const real=process.argv.includes('--postgres')
assert(process.argv.length===(real?3:2),'Only --postgres is accepted')
const signature='ta_resource_reservations.large_allocator_admit(jsonb,jsonb,jsonb,uuid,bigint,timestamptz,text)'
const call='select '+signature.split('(')[0]+'($1,$2,$3,$4,$5,$6,$7) as value'
const files=['workspace-rows-stage-a.sql','workspace-rows-authoritative-stage-a.sql','workspace-rows-planning-stage-a.sql','workspace-rows-profile-stage-a.sql','workspace-rows-reminder-stage-a.sql','workspace-rows-opportunity-stage-a.sql','workspace-rows-business-stage-a.sql','workspace-rows-management-v2-stage-a.sql','workspace-rows-ai-capture-stage-a.sql','workspace-rows-discovery-stage-a.sql','workspace-rows-history-stage-a.sql','workspace-rows-bootstrap-stage-a.sql','workspace-rows-public-transport-stage-a.sql','workspace-rows-layout-fence-stage-a.sql','workspace-rows-large-command-prototype.sql','workspace-rows-staged-opportunity-prototype.sql','workspace-rows-staged-documents-prototype.sql','workspace-rows-durable-intent-prototype.sql','workspace-rows-audit-bytes-prototype.sql','workspace-rows-resource-reservations.sql','workspace-rows-resource-rpc.sql','workspace-rows-durable-attempts-v2.sql']
const candidate=readFileSync(new URL('./candidates/workspace-rows-large-allocator.sql',import.meta.url),'utf8')
const sha=x=>createHash('sha256').update(x).digest('hex')
const labels=["installation-rollback-preserves-existing-catalog","private-invoker-default-off-no-existing-acl-or-code-change","actual-service-role-call-denied","missing-and-false-gate-deny-with-zero-side-effects","no-implicit-enrollment","original-revoked-grant-cannot-mint","explicit-bytes-absolute-expiry-generation-required-no-defaults","validation-error-rolls-back-new-original-reservation","command-capacity-error-is-atomic","cumulative-initial-representation-error-is-atomic","mint-intent-resource-initial-bytes-commit-together","replay-preserves-original-stage-bytes-expiry-no-policy-renewal","same-command-different-payload-refused","terminal-intent-never-reminted-or-renewed","real-expiry-never-renewed-by-larger-fresh-policy","allocator-off-does-not-disable-original-public-recovery-read","owner-capacity-error-is-atomic","prior-reservation-exact-reuse-without-resize","uncommitted-legacy-stage-refuses-mint","receipt-before-mint-with-retained-legacy-stage-and-no-intent","global-capacity-error-is-atomic","native-concurrent-same-command-one-mint-one-charge","native-concurrent-owner-capacity-loser-rolls-back-mint","native-grant-revocation-wins-before-resource-lock","native-explicit-rollback-leaves-no-mint-next-caller-admits","native-rechecks-receipt-after-original-writer-lock-wait","native-backend-loss-rolls-back-mint-intent-and-charge"]
const report={contract:'ta-large-allocator-mechanism-v1',engine:real?'native-postgresql':'pglite',candidateSha256:sha(candidate),status:'RUNNING',setup:'RUNNING',cases:labels.map(label=>({label,status:'NOT_RUN'})),applicationConnected:false,productionReady:false}
const record=(label,detail={})=>{const next=report.cases.find(c=>c.status==='NOT_RUN');assert.equal(next?.label,label,'Expected exactly the next case, no duplicates or hidden skip');Object.assign(next,{status:'PASS',...detail});console.log('PASS',label)}
let db,admin,pg,database,config,created=false
const clients=[]
const scalar=async(sql,args=[],client=db)=>(await client.query(sql,args)).rows[0]
const inventory=async()=>{
 const tables=['ta_resource_reservations.pool','ta_resource_reservations.owner','ta_resource_reservations.reservation','ta_resource_reservations.allocation','ta_resource_reservations.chunk','pjsdas_rows_candidate.large_document_reservation','pjsdas_rows_candidate.large_command_intent','pjsdas_rows_candidate.large_command_attempt']
 return Promise.all(tables.map(async table=>[table,(await scalar(`select coalesce(jsonb_agg(row order by row::text),'[]') as value from (select to_jsonb(x) row from ${table} x) q`)).value]))
}
const denied=async(t,code,args=t.args)=>{
 const before=await inventory();await assert.rejects(db.query(call,args),e=>e.code===code)
 assert.deepEqual(await inventory(),before,'Rejected admission must not leave reservation/intent/counter/byte changes')
}
async function seed({enroll=true,user,bytes=16384,expiresAt=new Date(Date.now()+600000).toISOString()}={}){
 const userId=user??randomUUID()
 let head
 if(!user){
  await db.query('insert into auth.users values($1)',[userId])
  const w=await scalar('insert into pjsdas_workspaces(user_id,snapshot,schema_version) values($1,$2,4) returning id',[userId,JSON.stringify(snapshot())])
  head=await scalar("insert into pjsdas_rows_candidate.head(id,user_id,envelope,manifest,legacy_snapshot) values($1,$2,'{\"data\":{}}','[]',$3) returning *",[w.id,userId,JSON.stringify(snapshot())])
  await db.query('update pjsdas_workspaces set row_candidate_epoch=$2 where id=$1',[w.id,head.epoch])
  if(enroll)await db.query('insert into ta_resource_reservations.rpc_scope values($1)',[userId])
 }else head=await scalar('select * from pjsdas_rows_candidate.head where user_id=$1',[userId])
 const commandId='allocator-synthetic-'+randomUUID(),stage=randomUUID()
 const identity={userId,commandId,operation:'abandon_opportunity',payloadHash:sha(commandId),principal:'first_party_web',family:'first_party_abandon',authority:{}}
 // Synthetic complete atomic transport, not an application prepared-intent test.
 const raw=Buffer.from(JSON.stringify({syntheticFixture:'allocator-only',commandId,unicode:'原始😀'})),compressed=gzipSync(raw)
 const encoded={encoding:'gzip-v1',base64:compressed.toString('base64'),sha256:sha(raw),bytes:raw.length,compressedSha256:sha(compressed)}
 const binding={...identity,stageId:stage,workspaceId:head.id,expectedEpoch:head.epoch,expectedRevision:Number(head.revision),preparedSha256:encoded.sha256,manifestSha256:sha('synthetic-manifest:'+commandId)}
 return{userId,commandId,stage,identity,binding,encoded,expiresAt,bytes,args:[identity,binding,encoded,userId,bytes,expiresAt,'rpc-local-v1']}
}
async function scoped(t){
 const grantId=randomUUID(),clientId=randomUUID()
 await db.query("insert into pjsdas_business_management_grants(id,user_id,client_id,capability,consent_version,consent_text_hash) values($1,$2,$3,'workspace.opportunity.manage',3,$4)",[grantId,t.userId,clientId,'a'.repeat(64)])
 const authority={grantId,grantRevision:1,clientId},fields={principal:'delegated_mcp',family:'opportunity_v3',operation:'opportunity_management',authority}
 Object.assign(t.identity,fields);Object.assign(t.binding,fields);return{...t,grantId}
}
async function admit(t,client=db,args=t.args){return(await scalar(call,args,client)).value}
async function legacyStage(t,{committed=false}={}){
 await db.query('insert into pjsdas_rows_candidate.large_stage(id,user_id,workspace_id,request,effect_count,final_digest,expires_at,result) values($1,$2,$3,$4,0,$5,$6,$7)',[t.stage,t.userId,t.binding.workspaceId,t.binding,'0'.repeat(64),t.expiresAt,committed?{outcome:'COMMITTED'}:null])
}
async function originalReceipt(t,client=db){
 const receipt={status:'COMMITTED',operation:t.identity.operation,contractVersion:5,projectionDelta:{synthetic:true}}
 await client.query(`insert into pjsdas_rows_candidate.ledger(workspace_id,user_id,command_id,payload_hash,resulting_revision,receipt,compensation,effect_digest,principal_kind,expected_revision)
 values($1,$2,$3,$4,1,$5,'null','synthetic','first_party_web',0)`,[t.binding.workspaceId,t.userId,t.commandId,t.identity.payloadHash,receipt])
 await client.query('update pjsdas_rows_candidate.head set revision=1 where id=$1',[t.binding.workspaceId])
}
async function observer(label){const c=new pg.Client({...config,application_name:'ta_allocator_'+label});await c.connect();clients.push(c);return c}
function observe(promise){
 const task={result:undefined,done:undefined}
 task.done=promise.then(value=>(task.result={ok:true,value}),error=>(task.result={ok:false,error}))
 return task
}
async function completed(task){const result=await task.done;if(!result.ok)throw result.error;return result.value}
async function waitBlocked(client,task){
 const until=Date.now()+5000
 while(Date.now()<until){if(task?.result){if(!task.result.ok)throw task.result.error;throw Error('Command finished without the required lock wait')}if((await scalar("select wait_event_type='Lock' as blocked from pg_stat_activity where pid=$1",[client.processID])).blocked)return;await sleep(10)}
 throw Error('Expected actual PostgreSQL lock wait was not observed')
}
try{
 const source=verifySource();report.source={commit:source.commit,tree:source.tree,prHeadSha:source.prHeadSha}
 if(real){
  const url=new URL(process.env.TA_ROW_DATABASE_URL)
  assert(['postgres:','postgresql:'].includes(url.protocol));assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/postgres');assert.equal(url.username,'postgres');assert.equal(url.search,'');assert.equal(url.hash,'')
  assert.equal(process.env.TA_ALLOCATOR_VALIDATION_WINDOW,'synthetic-owned-fixture')
  pg=(await import('pg')).default
  admin=new pg.Client({connectionString:url.href,connectionTimeoutMillis:5000});await admin.connect()
  assert.equal(Math.floor(Number((await admin.query('show server_version_num')).rows[0].server_version_num)/10000),17)
  assert.equal((await admin.query("select inet_server_addr()::text='127.0.0.1/32' or inet_server_addr()::text='127.0.0.1' as local")).rows[0].local,true)
  for(const role of ['anon','authenticated','service_role'])assert.equal((await admin.query('select count(*)::int n from pg_roles where rolname=$1',[role])).rows[0].n,1,'Use existing isolated fixture roles only')
  database='ta_allocator_'+randomUUID().replaceAll('-','');await admin.query('create database '+database);created=true
  url.pathname='/'+database;config={connectionString:url.href,statement_timeout:10000,connectionTimeoutMillis:5000}
  db=new pg.Client(config);await db.connect()
 }else{
  const {PGlite}=await import('@electric-sql/pglite');db=new PGlite()
  await exec(db,'create role anon;create role authenticated;create role service_role bypassrls;')
 }
 await install(db);await exec(db,await migration(checkpointMigration))
 for(const file of files)await exec(db,readFileSync(new URL('./candidates/'+file,import.meta.url),'utf8'))
 const catalog=async()=>({functions:(await db.query("select p.oid::text,p.proacl::text,p.prosecdef,p.prosrc from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','pjsdas_rows_candidate','pjsdas_rows_internal','ta_resource_reservations') order by p.oid")).rows,tables:(await db.query("select c.oid::text,c.relacl::text,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','pjsdas_rows_candidate','ta_resource_reservations') and c.relkind='r' order by c.oid")).rows})
 report.setup='PASS'
 const beforeCatalog=await catalog()
 await exec(db,'begin');await exec(db,candidate);await exec(db,'rollback');assert.deepEqual(await catalog(),beforeCatalog);record('installation-rollback-preserves-existing-catalog')
 await exec(db,candidate)
 const afterCatalog=await catalog()
 assert.deepEqual(afterCatalog.functions.filter(x=>beforeCatalog.functions.some(y=>x.oid===y.oid)),beforeCatalog.functions)
 assert.deepEqual(afterCatalog.tables.filter(x=>beforeCatalog.tables.some(y=>x.oid===y.oid)),beforeCatalog.tables)
 assert.equal((await scalar("select prosecdef from pg_proc where oid=$1::regprocedure",[signature])).prosecdef,false)
 for(const role of ['anon','authenticated','service_role']){
  assert.equal((await scalar("select has_function_privilege($1,$2,'EXECUTE') ok",[role,signature])).ok,false)
  for(const privilege of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal((await scalar('select has_table_privilege($1,$2,$3) ok',[role,'ta_resource_reservations.large_allocator_control',privilege])).ok,false)
 }
 assert.equal(Number((await scalar('select count(*) n from ta_resource_reservations.large_allocator_control')).n),0)
 record('private-invoker-default-off-no-existing-acl-or-code-change')
 await exec(db,'set role service_role')
 try{await assert.rejects(db.query(call,[{},{},{},randomUUID(),1,new Date(Date.now()+1000).toISOString(),'rpc-local-v1']),e=>e.code==='42501')}finally{await exec(db,'reset role')}
 record('actual-service-role-call-denied')
 await db.query("insert into ta_resource_reservations.pool(singleton,enabled,command_limit,owner_limit,global_limit,generation,inventory_verified,inventory_revision) values(true,true,16384,32768,1048576,'rpc-local-v1',true,0)")
 const off=await seed();await denied(off,'PT503')
 await db.query('insert into ta_resource_reservations.large_allocator_control(singleton) values(true)');await denied(off,'PT503');record('missing-and-false-gate-deny-with-zero-side-effects')
 await db.query('update ta_resource_reservations.large_allocator_control set enabled=true where singleton')
 const unenrolled=await seed({enroll:false});await denied(unenrolled,'PT503');record('no-implicit-enrollment')
 const revoked=await scoped(await seed());await db.query('update pjsdas_business_management_grants set revoked_at=clock_timestamp() where id=$1',[revoked.grantId]);await denied(revoked,'42501');record('original-revoked-grant-cannot-mint')
 const bad=await seed()
 for(const [index,value] of [[4,null],[4,0],[4,-1],[4,'9007199254740992'],[5,null],[5,'infinity'],[5,'2020-01-01T00:00:00Z'],[6,null],[6,'stale-generation']]){const args=[...bad.args];args[index]=value;await denied(bad,'22023',args)}
 record('explicit-bytes-absolute-expiry-generation-required-no-defaults')
 await denied(bad,'22023',[bad.identity,bad.binding,{...bad.encoded,compressedSha256:'0'.repeat(64)},...bad.args.slice(3)])
 await denied(bad,'PT409',[bad.identity,{...bad.binding,expectedRevision:999},...bad.args.slice(2)])
 await denied(bad,'42501',[bad.identity,{...bad.binding,userId:randomUUID()},...bad.args.slice(2)])
 record('validation-error-rolls-back-new-original-reservation')
 const tooBig=await seed({bytes:16385});await denied(tooBig,'PT503');record('command-capacity-error-is-atomic')
 const tiny=await seed({bytes:bad.encoded.bytes+20});await denied(tiny,'PT507');record('cumulative-initial-representation-error-is-atomic')
 const accepted=await seed(),poolBefore=await scalar('select held,occupied,present from ta_resource_reservations.pool where singleton');const result=await admit(accepted)
 assert.equal(result.protocol,'workspace-prepared-intent-v2');assert.equal(result.deadlineAt,null);assert.equal(result.reservedBytes,accepted.bytes);assert.deepEqual(result.encoded,accepted.encoded)
 const saved=await scalar('select reserved_bytes,expires_at from pjsdas_rows_candidate.large_document_reservation where stage_id=$1',[accepted.stage])
 assert.equal(Number(saved.reserved_bytes),accepted.bytes);assert.equal(new Date(saved.expires_at).toISOString(),accepted.expiresAt)
 assert.equal(Number((await scalar('select held from ta_resource_reservations.owner where user_id=$1',[accepted.userId])).held),accepted.bytes)
 const intentRow=await scalar('select identity,binding,encoded from pjsdas_rows_candidate.large_command_intent where stage_id=$1',[accepted.stage])
 assert.deepEqual(intentRow,{identity:accepted.identity,binding:accepted.binding,encoded:accepted.encoded})
 const actualBytes=await scalar("select octet_length(data) n,encode(sha256(data),'hex') digest from (select convert_to(jsonb_build_object('identity',identity,'binding',binding,'encoded',encoded)::text,'UTF8') data from pjsdas_rows_candidate.large_command_intent where stage_id=$1) original",[accepted.stage])
 const n=Number(actualBytes.n);assert(n>0)
 const resource=await scalar('select reserved,occupied,present from ta_resource_reservations.reservation where stage_id=$1',[accepted.stage])
 assert.deepEqual([resource.reserved,resource.occupied,resource.present].map(Number),[accepted.bytes,n,n])
 const ownerCharge=await scalar('select held,occupied,present from ta_resource_reservations.owner where user_id=$1',[accepted.userId])
 assert.deepEqual([ownerCharge.held,ownerCharge.occupied,ownerCharge.present].map(Number),[accepted.bytes,n,n])
 const allocation=await scalar('select allocation_id,kind,next_offset,occupied,present,removed from ta_resource_reservations.allocation where stage_id=$1',[accepted.stage])
 assert.deepEqual({...allocation,next_offset:Number(allocation.next_offset),occupied:Number(allocation.occupied),present:Number(allocation.present)},{allocation_id:'intent-record',kind:'intent-encoded',next_offset:n,occupied:n,present:n,removed:false})
 const chunks=(await db.query('select allocation_id,byte_offset,bytes,sha256,status from ta_resource_reservations.chunk where stage_id=$1',[accepted.stage])).rows
 assert.equal(chunks.length,1);assert.deepEqual({...chunks[0],byte_offset:Number(chunks[0].byte_offset),bytes:Number(chunks[0].bytes)},{allocation_id:'intent-record',byte_offset:0,bytes:n,sha256:actualBytes.digest,status:'present'})
 const poolAfter=await scalar('select held,occupied,present from ta_resource_reservations.pool where singleton')
 assert.deepEqual(['held','occupied','present'].map(key=>Number(poolAfter[key])-Number(poolBefore[key])),[accepted.bytes,n,n])
 record('mint-intent-resource-initial-bytes-commit-together',{initialRepresentationBytes:n,actualChargeVerified:true})
 const held=await inventory(),different=[accepted.identity,{...accepted.binding,stageId:randomUUID()},{...accepted.encoded,base64:'not-replacement'},accepted.userId,null,null,null]
 assert.deepEqual(await admit(accepted,db,different),result);assert.deepEqual(await inventory(),held);record('replay-preserves-original-stage-bytes-expiry-no-policy-renewal')
 await denied(accepted,'42501',[{...accepted.identity,payloadHash:'f'.repeat(64)},...accepted.args.slice(1)]);record('same-command-different-payload-refused')
 const cancelled=await seed();await admit(cancelled)
 assert.equal((await scalar('select public.pjsdas_rows_v1_large_v2_intent_cancel($1,$2) as value',[cancelled.identity,cancelled.userId])).value.outcome,'TERMINAL_UNCOMMITTED')
 const cancelledBefore=await inventory();assert.equal((await admit(cancelled)).outcome,'TERMINAL_UNCOMMITTED');assert.deepEqual(await inventory(),cancelledBefore)
 record('terminal-intent-never-reminted-or-renewed')
 const expired=await seed({expiresAt:new Date(Date.now()+1500).toISOString()});await admit(expired)
 const expiryInventory=await inventory()
 const expiryBefore=await scalar('select to_jsonb(r) value from pjsdas_rows_candidate.large_document_reservation r where stage_id=$1',[expired.stage])
 await sleep(Math.max(0,new Date(expired.expiresAt).getTime()-Date.now()+20))
 const terminalExpiry=await admit(expired,db,[...expired.args.slice(0,4),32768,new Date(Date.now()+600000).toISOString(),'rpc-local-v1'])
 assert.equal(terminalExpiry.outcome,'TERMINAL_UNCOMMITTED');assert.equal(terminalExpiry.reason,'RESOURCE_EXPIRED_OR_INVALID')
 assert.deepEqual(await scalar('select to_jsonb(r) value from pjsdas_rows_candidate.large_document_reservation r where stage_id=$1',[expired.stage]),expiryBefore)
 assert.deepEqual((await inventory()).filter(([name])=>name!=='pjsdas_rows_candidate.large_command_attempt'),expiryInventory.filter(([name])=>name!=='pjsdas_rows_candidate.large_command_attempt'))
 const terminalInventory=await inventory();assert.deepEqual(await admit(expired),terminalExpiry);assert.deepEqual(await inventory(),terminalInventory)
 record('real-expiry-never-renewed-by-larger-fresh-policy')
 await db.query('update ta_resource_reservations.large_allocator_control set enabled=false where singleton')
 await denied(accepted,'PT503')
 let originalRead
 await exec(db,'set role service_role')
 try{originalRead=(await scalar('select public.pjsdas_rows_v1_large_v2_intent_read($1,$2) value',[accepted.identity,accepted.userId])).value}finally{await exec(db,'reset role')}
 assert.deepEqual(originalRead,result);record('allocator-off-does-not-disable-original-public-recovery-read')
 await db.query('update ta_resource_reservations.large_allocator_control set enabled=true where singleton')
 const second=await seed({user:accepted.userId});await admit(second)
 const ownerFull=await seed({user:accepted.userId});await denied(ownerFull,'PT503');record('owner-capacity-error-is-atomic')
 const prior=await seed({expiresAt:'2030-01-01T00:00:00.123456Z'});await db.query('insert into pjsdas_rows_candidate.large_document_reservation values($1,$2,$3,$4,$5)',[prior.stage,prior.userId,prior.binding.workspaceId,prior.bytes,prior.expiresAt])
 await denied(prior,'23505',[...prior.args.slice(0,4),prior.bytes-1,...prior.args.slice(5)])
 assert.equal((await admit(prior)).reservedBytes,prior.bytes)
 assert.equal((await scalar("select to_char(expires_at at time zone 'UTC','YYYY-MM-DD HH24:MI:SS.US') exact from pjsdas_rows_candidate.large_document_reservation where stage_id=$1",[prior.stage])).exact,'2030-01-01 00:00:00.123456');record('prior-reservation-exact-reuse-without-resize')
 const legacyPartial=await seed();await legacyStage(legacyPartial);await denied(legacyPartial,'PT409');record('uncommitted-legacy-stage-refuses-mint')
 const committed=await seed();await originalReceipt(committed);await legacyStage(committed,{committed:true})
 const beforeReceipt=await inventory();assert.equal((await admit(committed,db,[...committed.args.slice(0,4),null,null,null])).outcome,'ALREADY_APPLIED');
 const afterReceipt=await inventory();assert.deepEqual(afterReceipt.filter(([name])=>name!=='ta_resource_reservations.owner'),beforeReceipt.filter(([name])=>name!=='ta_resource_reservations.owner'))
 assert.equal(Number((await scalar('select held from ta_resource_reservations.owner where user_id=$1',[committed.userId])).held),0)
 record('receipt-before-mint-with-retained-legacy-stage-and-no-intent',{canonicalZeroByteOwnerRowMayBeCreated:true})
 await db.query('update ta_resource_reservations.pool set global_limit=held where singleton')
 const globalFull=await seed();await denied(globalFull,'PT503');record('global-capacity-error-is-atomic')
 // Restore only this never-published synthetic pool for independent race cases.
 await db.query('update ta_resource_reservations.pool set global_limit=1048576 where singleton')
 if(real){
  const a=await observer('a'),b=await observer('b'),race=await seed()
  await a.query('begin');const first=await admit(race,a)
  const pending=observe(admit(race,b));await waitBlocked(b,pending);await a.query('commit')
  assert.deepEqual(await completed(pending),first)
  assert.equal(Number((await scalar('select count(*) n from pjsdas_rows_candidate.large_document_reservation where stage_id=$1',[race.stage])).n),1)
  assert.equal(Number((await scalar('select held from ta_resource_reservations.owner where user_id=$1',[race.userId])).held),race.bytes)
  record('native-concurrent-same-command-one-mint-one-charge',{actualLockWait:true})
  const ownerRace=await seed();await admit(ownerRace)
  const winner=await seed({user:ownerRace.userId}),loser=await seed({user:ownerRace.userId})
  await a.query('begin');await admit(winner,a)
  const capacityWait=observe(admit(loser,b));await waitBlocked(b,capacityWait);await a.query('commit')
  const capacityResult=await capacityWait.done;assert.equal(capacityResult.ok,false);assert.equal(capacityResult.error.code,'PT503')
  assert.equal(Number((await scalar('select held from ta_resource_reservations.owner where user_id=$1',[ownerRace.userId])).held),32768)
  assert.equal(Number((await scalar('select count(*) n from pjsdas_rows_candidate.large_document_reservation where stage_id=$1',[loser.stage])).n),0)
  record('native-concurrent-owner-capacity-loser-rolls-back-mint',{actualLockWait:true})
  const grantRace=await scoped(await seed()),grantBefore=await inventory()
  await a.query('begin');await a.query('update pjsdas_business_management_grants set revoked_at=clock_timestamp() where id=$1',[grantRace.grantId])
  const grantWait=observe(admit(grantRace,b));await waitBlocked(b,grantWait);await a.query('commit')
  const grantResult=await grantWait.done;assert.equal(grantResult.ok,false);assert.equal(grantResult.error.code,'42501');assert.deepEqual(await inventory(),grantBefore)
  record('native-grant-revocation-wins-before-resource-lock',{actualLockWait:true})
  const rollback=await seed();const before=await inventory();await a.query('begin');await admit(rollback,a);await a.query('rollback');assert.deepEqual(await inventory(),before)
  await admit(rollback,b);record('native-explicit-rollback-leaves-no-mint-next-caller-admits')
  const legacy=await seed();await a.query('begin');await a.query('select 1 from pjsdas_rows_candidate.head where user_id=$1 for update',[legacy.userId])
  const receiptWait=observe(admit(legacy,b));await waitBlocked(b,receiptWait);await originalReceipt(legacy,a);await a.query('commit')
  assert.equal((await completed(receiptWait)).outcome,'ALREADY_APPLIED');assert.equal(Number((await scalar('select count(*) n from pjsdas_rows_candidate.large_document_reservation where stage_id=$1',[legacy.stage])).n),0)
  record('native-rechecks-receipt-after-original-writer-lock-wait',{actualLockWait:true})
  const aborted=await seed();const abortBefore=await inventory(),crash=await observer('abort')
  await crash.query('begin');await admit(aborted,crash);const pid=crash.processID
  crash.on('error',()=>{});await db.query('select pg_terminate_backend($1)',[pid]);await crash.end().catch(()=>{})
  assert.deepEqual(await inventory(),abortBefore);record('native-backend-loss-rolls-back-mint-intent-and-charge')
 }else for(const c of report.cases.filter(c=>c.label.startsWith('native-')))Object.assign(c,{status:'NOT_RUN',reason:'PGlite is not a multi-session native PostgreSQL test'})
 assert(report.cases.filter(c=>real||!c.label.startsWith('native-')).every(c=>c.status==='PASS'))
 report.status='PASS_MECHANISM_ONLY'
}catch(error){report.status='FAIL';report.error=safeError(error);if(report.setup!=='PASS')report.setup='FAIL';else{const next=report.cases.find(c=>c.status==='NOT_RUN');if(next)next.status='FAIL'}throw error}
finally{
 const errors=[]
 for(const c of clients){try{await c.query('rollback')}catch{}try{await c.end()}catch{}}
 if(db){try{real?await db.end():await db.close()}catch(e){errors.push(e)}}
 if(created){try{await admin.query('drop database '+database+' with(force)');assert.equal((await admin.query('select count(*)::int n from pg_database where datname=$1',[database])).rows[0].n,0)}catch(e){errors.push(e)}}
 if(admin)try{await admin.end()}catch(e){errors.push(e)}
 try{verifySource()}catch(e){errors.push(e)}
 report.cleanup={status:errors.length?'FAIL':'PASS',ownedDatabaseCreated:created,ownedDatabaseRemoved:created&&!errors.length,rolesMutated:!real}
 if(process.env.TA_ALLOCATOR_RESULT)writeFileSync(process.env.TA_ALLOCATOR_RESULT,JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify({status:report.status,engine:report.engine,cases:report.cases.length,cleanup:report.cleanup}))
 if(errors.length)throw new AggregateError(errors,'Owned allocator fixture cleanup failed')
}
