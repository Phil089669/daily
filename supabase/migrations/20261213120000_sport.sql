-- Daily, phase 3: sport. Exercises, workouts (sets of exercises or a run) and one log per workout and day.
-- The week plan and the programme start are settings rows. Same sync columns and rules as the earlier tables.

create table public.exercises (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null check (length(name) between 1 and 200),
  -- 'photo:<key>' (copied free-exercise-db pictures), 'figure:<key>' (drawn stick figure) or null.
  media text check (media ~ '^(photo|figure):[a-z0-9-]+$'),
  cues jsonb not null default '[]',
  mistakes jsonb not null default '[]',
  tempo text,
  muscles text,
  weighted boolean not null default false,
  per_side text check (per_side in ('Bein', 'Seite')),
  sort_order double precision not null default 0,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.workouts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null check (length(name) between 1 and 200),
  kind text not null default 'sets' check (kind in ('sets', 'run')),
  subtitle text,
  warmup text,
  warmup_ids jsonb not null default '[]',
  -- Exercises with sets, repetitions, rest and the weeks they apply in.
  items jsonb not null default '[]',
  sort_order double precision not null default 0,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

-- The id is "<day>~<workout id>", so the phone and the PC write to the same row.
create table public.workout_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  day date not null,
  workout_id text not null,
  done boolean not null default false,
  done_at timestamptz,
  sets jsonb not null default '[]',
  note text,
  run_minutes integer check (run_minutes between 0 and 1440),
  run_km double precision check (run_km between 0 and 500),
  pain integer check (pain between 0 and 10),
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create index workout_logs_by_day on public.workout_logs (user_id, day);

do $$
declare
  t text;
begin
  foreach t in array array['exercises', 'workouts', 'workout_logs'] loop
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
