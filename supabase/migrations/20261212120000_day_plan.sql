-- Daily, phase 2: the day plan. Same sync columns and rules as the phase 1 tables.

create table public.projects (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  color text not null default 'blue',
  active_until date,
  sort_order double precision not null default 0,
  archived boolean not null default false,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

-- Open to-dos, with or without a project.
create table public.tasks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  project_id text,
  title text not null,
  done boolean not null default false,
  done_at timestamptz,
  sort_order double precision not null default 0,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

-- The week template. Minutes are wall-clock times; weekdays are Monday = 0 … Sunday = 6.
create table public.blocks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  title text not null,
  kind text not null check (kind in ('school', 'study', 'trading', 'project', 'sport', 'other')),
  weekdays jsonb not null,
  start_minute integer not null check (start_minute between 0 and 1439),
  end_minute integer not null check (end_minute between 0 and 1439),
  project_id text,
  valid_from date,
  valid_until date,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

-- One block changed or cancelled on one day; the id is "<block id>:<day>".
create table public.block_changes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  block_id text not null,
  day date not null,
  cancelled boolean not null default false,
  start_minute integer check (start_minute between 0 and 1439),
  end_minute integer check (end_minute between 0 and 1439),
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

-- One-off appointments and deadlines.
create table public.appointments (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  title text not null,
  day date not null,
  start_minute integer check (start_minute between 0 and 1439),
  end_minute integer check (end_minute between 0 and 1439),
  kind text not null check (kind in ('school', 'study', 'trading', 'project', 'sport', 'other')),
  project_id text,
  deadline boolean not null default false,
  warn_days jsonb not null default '[7, 1]',
  note text,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create index appointments_by_day on public.appointments (user_id, day);

do $$
declare
  t text;
begin
  foreach t in array array['projects', 'tasks', 'blocks', 'block_changes', 'appointments'] loop
    execute format('create index %I on public.%I (user_id, synced_at)', t || '_by_synced_at', t);
    execute format('create trigger set_synced_at before insert on public.%I for each row execute function public.set_synced_at()', t);
    execute format('create trigger keep_newer_row before update on public.%I for each row execute function public.keep_newer_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t
    );
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end;
$$;
