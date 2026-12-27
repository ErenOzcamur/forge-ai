-- Forge AI storage: apps, immutable spec versions, records. Everything is owner-scoped by RLS.

create table public.apps (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  active_revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index apps_owner_updated on public.apps (owner_id, updated_at desc);

create table public.app_versions (
  app_id uuid not null,
  owner_id uuid not null default auth.uid(),
  revision integer not null check (revision > 0),
  spec jsonb not null check (jsonb_typeof(spec) = 'object' and octet_length(spec::text) <= 32768),
  source text not null check (source in ('text', 'sketch', 'manual', 'restore')),
  created_at timestamptz not null default now(),
  primary key (app_id, revision),
  constraint app_versions_app_fk foreign key (app_id, owner_id) references public.apps (id, owner_id) on delete cascade
);

-- The active revision must be a version of the same app. Deferred: app and first version are inserted together.
alter table public.apps add constraint apps_active_fk
  foreign key (id, active_revision) references public.app_versions (app_id, revision)
  deferrable initially deferred;

create table public.records (
  app_id uuid not null,
  id text not null check (char_length(id) between 1 and 64),
  owner_id uuid not null default auth.uid(),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 8192),
  created_at timestamptz not null default now(),
  primary key (app_id, id),
  constraint records_app_fk foreign key (app_id, owner_id) references public.apps (id, owner_id) on delete cascade
);

alter table public.apps enable row level security;
alter table public.app_versions enable row level security;
alter table public.records enable row level security;

create policy apps_own on public.apps for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy app_versions_own on public.app_versions for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy records_own on public.records for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Supabase grants everything on new public tables by default; narrow it.
revoke all on public.apps, public.app_versions, public.records from anon, authenticated;
grant select, insert, delete on public.apps to authenticated;
grant update (active_revision, updated_at) on public.apps to authenticated;
grant select, insert on public.app_versions to authenticated; -- versions are immutable
grant select, insert, update, delete on public.records to authenticated;

-- Saving or deleting a record moves the app to the top of the library.
create function public.touch_app() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  update public.apps set updated_at = now()
    where id = case when tg_op = 'DELETE' then old.app_id else new.app_id end;
  return null;
end $$;
create trigger records_touch_app after insert or update or delete on public.records
  for each row execute function public.touch_app();

-- Atomic create, idempotent on app id: a retry changes nothing.
create function public.create_app(p_app_id uuid, p_spec jsonb, p_source text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.apps (id) values (p_app_id) on conflict (id) do nothing;
  if found then
    insert into public.app_versions (app_id, revision, spec, source) values (p_app_id, 1, p_spec, p_source);
  elsif not exists (select 1 from public.apps where id = p_app_id) then
    raise exception 'app not found' using errcode = 'P0002'; -- the id belongs to someone else
  end if;
end $$;

create function public.commit_version(p_app_id uuid, p_expected_revision integer, p_spec jsonb, p_source text)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  current_revision integer;
begin
  select active_revision into current_revision from public.apps where id = p_app_id for update;
  if not found then
    raise exception 'app not found' using errcode = 'P0002';
  end if;
  if current_revision is distinct from p_expected_revision then
    raise exception 'revision conflict' using errcode = 'PT409';
  end if;
  insert into public.app_versions (app_id, revision, spec, source)
    values (p_app_id, current_revision + 1, p_spec, p_source);
  update public.apps set active_revision = current_revision + 1, updated_at = now() where id = p_app_id;
  return current_revision + 1;
end $$;

-- Generation rate limit: 4 per user per minute. The log is unreachable from the API,
-- so the function is security definer (a user must not be able to erase their own history).
create schema if not exists private;
create table private.generation_log (
  owner_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default clock_timestamp()
);
create index generation_log_owner_at on private.generation_log (owner_id, at);
alter table private.generation_log enable row level security;
revoke all on private.generation_log from anon, authenticated;

create function public.take_generation_slot() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 0));
  delete from private.generation_log where owner_id = caller and at < clock_timestamp() - interval '1 minute';
  if (select count(*) from private.generation_log where owner_id = caller) >= 4 then
    return false;
  end if;
  insert into private.generation_log (owner_id) values (caller);
  return true;
end $$;

revoke execute on function
  public.create_app(uuid, jsonb, text),
  public.commit_version(uuid, integer, jsonb, text),
  public.take_generation_slot(),
  public.touch_app()
from public, anon;
grant execute on function
  public.create_app(uuid, jsonb, text),
  public.commit_version(uuid, integer, jsonb, text),
  public.take_generation_slot()
to authenticated;
