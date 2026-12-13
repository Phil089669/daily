-- Daily, Lernen phase L2: exams with a study plan, AI-built learning paths, progress and flashcard memory.
-- exams, study_progress and card_states belong to the app and sync like the other tables.
-- study_packs and study_nodes are written by the "learn" edge function; the app only reads them.
-- ai_usage logs every Claude call with its cost; only the edge function reads or writes it.

create table public.exams (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  subject text not null default '' check (length(subject) <= 80),
  title text not null default '' check (length(title) <= 160),
  exam_day date,
  kind text not null default 'test' check (kind in ('quiz', 'test', 'big', 'abitur', 'oral', 'other')),
  scale text not null default 'grade' check (scale in ('grade', 'points')),
  goal real check (goal between 0 and 15),
  -- [{title, source: 'user' | 'material' | 'ai'}]
  topics jsonb not null default '[]',
  -- Sessions from the planner: [{index, day, stage, nodes: [{id, type, title, topics, hard?}]}]
  plan jsonb not null default '[]',
  school_item_id text,
  -- Onboarding step to come back to while the exam is a draft.
  step integer not null default 0 check (step between 0 and 20),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.study_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The node id, or "<exam>:mock:<n>" for a mock exam.
  id text not null check (length(id) between 1 and 200),
  exam_id text not null,
  done boolean not null default false,
  best real not null default 0 check (best between 0 and 1),
  xp integer not null default 0 check (xp >= 0),
  -- The last attempts: [{at, score, topics: {topic: [right, total]}, wrong: [question index]}]
  attempts jsonb not null default '[]',
  done_at timestamptz,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.card_states (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- "<node id>:<card index>"
  id text not null check (length(id) between 1 and 200),
  exam_id text not null,
  topic text not null default '',
  due_at timestamptz not null,
  reviewed_at timestamptz,
  -- FSRS memory state (stability, difficulty, state, reps, lapses, ...).
  memory jsonb not null default '{}',
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.study_packs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The exam id.
  id text not null check (length(id) between 1 and 100),
  -- Study notes condensed from the uploaded material; the material itself is not kept.
  notes text not null default '',
  summary text not null default '',
  -- [{title, summary}]
  topics jsonb not null default '[]',
  -- Names of the analysed files: [{name, kind}]
  sources jsonb not null default '[]',
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.study_nodes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The plan's node id, "<exam>:<session>:<position>" or "<exam>:mock:<n>".
  id text not null check (length(id) between 1 and 200),
  exam_id text not null,
  type text not null check (type in ('learn', 'flashcards', 'quiz', 'explain', 'review', 'boss', 'mock')),
  title text not null default '',
  content jsonb not null default '{}',
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

do $$
declare
  t text;
begin
  foreach t in array array['exams', 'study_progress', 'card_states', 'study_packs', 'study_nodes'] loop
    execute format('create index %I on public.%I (user_id, synced_at)', t || '_by_synced_at', t);
    execute format('create trigger set_synced_at before insert on public.%I for each row execute function public.set_synced_at()', t);
    execute format('create trigger keep_newer_row before update on public.%I for each row execute function public.keep_newer_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
  foreach t in array array['exams', 'study_progress', 'card_states'] loop
    execute format(
      'create policy "Own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t
    );
  end loop;
  -- The app reads what the edge function built but never writes it.
  foreach t in array array['study_packs', 'study_nodes'] loop
    execute format('create policy "Own rows" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
  end loop;
end;
$$;

create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  action text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_usd numeric(10, 6) not null default 0
);

create index ai_usage_by_user on public.ai_usage (user_id, created_at);

alter table public.ai_usage enable row level security;
-- No policy: only the edge function (service role) sees the log. The app reads the monthly total from settings.
revoke all on public.ai_usage from anon, authenticated;
