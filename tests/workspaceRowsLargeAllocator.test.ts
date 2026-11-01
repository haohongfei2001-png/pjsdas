import {describe,expect,it} from 'vitest'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const sql=readFileSync(new URL('./sql/candidates/workspace-rows-large-allocator.sql',import.meta.url),'utf8')
const executable=sql.replace(/--[^\n]*/g,'')
const workflow=readFileSync(new URL('../.github/workflows/workspace-rows-large-allocator.yml',import.meta.url),'utf8')
const runner=readFileSync(new URL('./sql/workspace-rows-large-allocator-check.mjs',import.meta.url),'utf8')

describe('private large allocator source boundary (not SQL execution)',()=>{
 it('registers the reviewed candidate without hiding missing, extra or changed catalog inputs',()=>{
  const contract=JSON.parse(readFileSync(new URL('./fixtures/workspace-rows-history/composition.json',import.meta.url),'utf8'))
  const path='tests/sql/candidates/workspace-rows-large-allocator.sql'
  const catalog={...contract.resourceCatalog,...contract.acceptedAdditionalCatalog}
  const verify=(entries:Record<string,string>)=>{
   expect(readdirSync(new URL('./sql/candidates',import.meta.url)).sort()).toEqual(Object.keys(entries).map(p=>p.slice('tests/sql/candidates/'.length)).sort())
   for(const [p,digest] of Object.entries(entries)){
    const expected=contract.acceptedUndoDenseSqlEvolutions[p]?.acceptedSha256??digest
    expect(createHash('sha256').update(readFileSync(new URL('../'+p,import.meta.url))).digest('hex')).toBe(expected)
   }
  }
  expect(contract.resourceCatalog[path]).toBeUndefined()
  expect(contract.acceptedAdditionalCatalog[path]).toBe(createHash('sha256').update(sql).digest('hex'))
  verify(catalog)
  const omitted={...catalog};delete omitted[path]
  expect(()=>verify(omitted)).toThrow()
  expect(()=>verify({...catalog,[path]:'0'.repeat(64)})).toThrow()
  expect(()=>verify({...catalog,'tests/sql/candidates/unreviewed.sql':'0'.repeat(64)})).toThrow()
 })

 it('adds only an unseeded default-off private gate and invoker function',()=>{
  expect(executable).toMatch(/enabled boolean not null default false/)
  expect(executable).not.toMatch(/insert into ta_resource_reservations\.large_allocator_control/i)
  expect(executable).toMatch(/language plpgsql security invoker set search_path=pg_catalog/)
  expect(executable).not.toMatch(/security definer|create (?:or replace )?function public\.|grant /i)
  expect(executable).toMatch(/revoke all on function[\s\S]+from public,anon,authenticated,service_role/)
 })
 it('requires every trusted policy value without numeric or time defaults',()=>{
  expect(executable).toMatch(/trusted_reserved_bytes bigint,trusted_expires_at timestamptz,trusted_pool_generation text/)
  expect(executable).not.toMatch(/trusted_\w+[^,)]*\bdefault\b|interval|clock_timestamp\(\)\s*\+/i)
  expect(executable).toMatch(/trusted_pool_generation is distinct from p.generation/)
  expect(executable).toContain('expiry_ms:=floor(extract(epoch from trusted_expires_at)*1000)')
 })
 it('holds authority and canonical resources before command/head and repeats the original read',()=>{
  const ordered=['require_active_layout(','authorize_intent(','rpc_enabled(','rpc_lock(','pg_advisory_xact_lock(','head where user_id=target_user_id for update','large_v2_intent_read(','original_command(','insert into pjsdas_rows_candidate.large_document_reservation','return pjsdas_rows_candidate.large_v2_intent_admit(']
  const positions=ordered.map(s=>executable.indexOf(s))
  expect(positions.every(p=>p>=0)).toBe(true)
  expect(positions).toEqual([...positions].sort((a,b)=>a-b))
  expect(executable).toContain("target_user_id::text||':'||(identity->>'commandId')")
 })
 it('never catches/commits a partial mint or alters existing capacity/enrollment/receipt state',()=>{
  expect(executable).not.toMatch(/exception when|\bcommit\s*;|\brollback\s*;|\bdelete\b|\btruncate\b|\bupdate\s+\w|rpc_enroll|reclaim/i)
  expect(executable).toMatch(/prior.reserved_bytes is distinct from trusted_reserved_bytes or prior.expires_at is distinct from trusted_expires_at/)
  expect(executable).toMatch(/if existing is not null then return existing;end if/)
 })
 it('retains native isolation and genuine lock-wait/backend-loss tests without timing relaxation',()=>{
  expect(runner).toContain("assert.equal(url.hostname,'127.0.0.1')")
  expect(runner).toContain("assert.equal(url.pathname,'/postgres')")
  expect(runner).toContain("assert.equal(process.env.TA_ALLOCATOR_VALIDATION_WINDOW,'synthetic-owned-fixture')")
  expect(runner.indexOf("assert.equal(url.hostname,'127.0.0.1')")).toBeLessThan(runner.indexOf('admin=new pg.Client'))
  expect(runner).toContain('statement_timeout:10000')
  expect(runner).toContain("wait_event_type='Lock'")
  expect(runner).toContain('pg_terminate_backend($1)')
  expect(runner).toContain("status:'NOT_RUN',reason:'PGlite is not a multi-session native PostgreSQL test'")
 })
 it('keeps native CI isolated, exact-source, permission-minimal and cleanup-bound',()=>{
  expect(workflow).toContain('contents: read')
  expect(workflow).toContain('image: postgres:17')
  expect(workflow).toContain('env -i HOME=')
  expect(workflow).toContain('node tests/sql/workspace-rows-large-allocator-check.mjs --postgres')
  expect(workflow).toContain('TA_V2_SOURCE_MANIFEST_SHA256=')
  expect(workflow).toContain('trap finish EXIT')
  expect(workflow).toContain('privateLogsRemoved:')
  expect(workflow).not.toMatch(/secrets\.|contents: write|pull_request_target|workflow_dispatch|continue-on-error/)
 })
 it('attaches rejection handlers before observing concurrent SQL lock waits',()=>{
  expect(runner).toContain('function observe(promise)')
  expect(runner).toContain('promise.then(value=>(task.result={ok:true,value}),error=>(task.result={ok:false,error}))')
  for(const name of ['pending','capacityWait','grantWait','receiptWait'])expect(runner).toContain(`const ${name}=observe(`)
  expect(runner).toContain('if(task?.result)')
 })
 it('source-binds runs before work and after cleanup without storing unsafe error text',()=>{
  expect(runner).toContain('const source=verifySource()')
  expect(runner).toContain('try{verifySource()}catch(e){errors.push(e)}')
  expect(runner).toContain('report.error=safeError(error)')
  expect(runner).not.toContain('report.error={name:error.name')
 })
})
