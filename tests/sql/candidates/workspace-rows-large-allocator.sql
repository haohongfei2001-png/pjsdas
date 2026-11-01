-- LOCAL SYNTHETIC CANDIDATE ONLY. Install after durable-attempts-v2.sql.
-- Private fixture-owner entry, NOT a public RPC, migration or runtime capability.
-- No policy, enrollment, quota, TTL, generation or capacity is installed here.
-- Existing public/service-role admission STILL requires a prior reservation.
create table ta_resource_reservations.large_allocator_control (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
revoke all on ta_resource_reservations.large_allocator_control from public,anon,authenticated,service_role;

-- Explicit trusted parameters are supplied by the fixture/database owner, never
-- taken from an application request. No SECURITY DEFINER / owner credential is
-- installed in the application. Original grant + resource + head locks remain
-- the authority; the advisory key only serializes this additional mint boundary.
create function ta_resource_reservations.large_allocator_admit(
 identity jsonb,binding jsonb,encoded jsonb,target_user_id uuid,
 trusted_reserved_bytes bigint,trusted_expires_at timestamptz,trusted_pool_generation text
) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare h pjsdas_rows_candidate.head%rowtype;p ta_resource_reservations.pool%rowtype;
 prior pjsdas_rows_candidate.large_document_reservation%rowtype;
 existing jsonb;original jsonb;enabled boolean;expiry_ms numeric;
begin
 -- Pin only the private gate, not a new capacity/TTL policy. A missing row is OFF.
 select c.enabled into enabled from ta_resource_reservations.large_allocator_control c where c.singleton for share;
 if enabled is distinct from true then raise exception 'large allocator disabled' using errcode='PT503';end if;
 perform pjsdas_rows_internal.require_active_layout(target_user_id,null);
 perform pjsdas_rows_internal.authorize_intent(identity,target_user_id);
 if not ta_resource_reservations.rpc_enabled(target_user_id) then raise exception 'explicit original resource enrollment required' using errcode='PT503';end if;
 perform ta_resource_reservations.rpc_lock(identity,target_user_id);
 perform pg_advisory_xact_lock(hashtextextended('ta-large-allocator:'||target_user_id::text||':'||(identity->>'commandId'),0));
 select * into h from pjsdas_rows_candidate.head where user_id=target_user_id for update;
 if not found then raise exception 'original workspace required' using errcode='42501';end if;
 -- Recheck the immutable original identity and receipt after lock waits. An
 -- admitted/terminal intent is never replaced, resized or given a fresh expiry.
 if exists(select 1 from pjsdas_rows_candidate.large_command_intent i where i.user_id=target_user_id and i.command_id=large_allocator_admit.identity->>'commandId') then
  -- The existing reader must enforce the original admitted authority even when
  -- its receipt is present. No replacement grant/identity can take this branch.
  return pjsdas_rows_candidate.large_v2_intent_read(identity,target_user_id);
 end if;
 original:=pjsdas_rows_internal.original_command(h.id,target_user_id,identity->>'commandId');
 if original is not null then
  if original->>'payloadHash' is distinct from identity->>'payloadHash'
   or original#>>'{receipt,operation}' is distinct from identity->>'operation'
  then raise exception 'original receipt mismatch' using errcode='23505';end if;
  return jsonb_build_object('outcome','ALREADY_APPLIED','commandId',identity->>'commandId','revision',original->'revision');
 end if;
 -- Only after receipt-first resolution may a retained legacy partial stage
 -- reject a new mint. A committed legacy stage must not hide its original receipt.
 existing:=pjsdas_rows_candidate.large_v2_intent_read(identity,target_user_id);
 if existing is not null then return existing;end if;
 -- These are exact explicit admission inputs, not caller-controlled product
 -- limits or a relative TTL. The existing pool remains the capacity authority.
 select * into p from ta_resource_reservations.pool where singleton;
 expiry_ms:=floor(extract(epoch from trusted_expires_at)*1000);
 if trusted_pool_generation is null or trusted_pool_generation is distinct from p.generation
  or trusted_reserved_bytes is null or trusted_reserved_bytes not between 1 and 9007199254740991
  or trusted_expires_at is null or not isfinite(trusted_expires_at)
  or expiry_ms not between 0 and 9007199254740991
  or trusted_expires_at<=clock_timestamp()
 then raise exception 'explicit current allocator policy required' using errcode='22023';end if;
 -- A prior unadmitted reservation is not ours to overwrite. Exact reuse is
 -- allowed, but a competing owner request may never resize/renew/rebind it.
 select * into prior from pjsdas_rows_candidate.large_document_reservation where stage_id=(binding->>'stageId')::uuid;
 if found then
  if prior.user_id is distinct from target_user_id or prior.workspace_id is distinct from (binding->>'workspaceId')::uuid
   or prior.reserved_bytes is distinct from trusted_reserved_bytes or prior.expires_at is distinct from trusted_expires_at
  then raise exception 'original reservation cannot be replaced' using errcode='23505';end if;
 else
  insert into pjsdas_rows_candidate.large_document_reservation(stage_id,user_id,workspace_id,reserved_bytes,expires_at)
   values((binding->>'stageId')::uuid,target_user_id,(binding->>'workspaceId')::uuid,trusted_reserved_bytes,trusted_expires_at);
 end if;
 -- No exception handler: any original validation/capacity/precharge failure
 -- rolls back the mint, original intent, resource counters and bytes together.
 -- The original function still validates base, binding and complete transport.
 return pjsdas_rows_candidate.large_v2_intent_admit(identity,binding,encoded,target_user_id);
end$$;
revoke all on function ta_resource_reservations.large_allocator_admit(jsonb,jsonb,jsonb,uuid,bigint,timestamptz,text)
 from public,anon,authenticated,service_role;
