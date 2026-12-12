-- Daily: focus sessions and one entry per day (top three, evening review, screen time).
-- Same sync columns and rules as the earlier tables.

create table public.focus_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  -- Logical day the session started on.
  day date not null,
  started_at timestamptz not null,
  -- Null while it runs.
  ended_at timestamptz,
  -- Null for the stopwatch.
  planned_minutes integer check (planned_minutes between 1 and 600),
  project_id text,
  label text,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create index focus_sessions_by_day on public.focus_sessions (user_id, day);

-- The id is the day itself, e.g. '2026-12-14'.
create table public.day_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^\d{4}-\d{2}-\d{2}$'),
  mood integer check (mood between 1 and 5),
  note text,
  top jsonb not null default '[]',
  screen_minutes integer check (screen_minutes between 0 and 1440),
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

do $$
declare
  t text;
begin
  foreach t in array array['focus_sessions', 'day_entries'] loop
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
