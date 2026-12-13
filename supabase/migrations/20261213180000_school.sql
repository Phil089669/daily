-- Daily, Lernen phase L1: WebUntis and IServ.
-- school_accounts holds the encrypted logins. Only the edge function (service role) reads or writes it.
-- school_items is what the function fetched: timetable, homework, exams, IServ tasks, events and notices.
--   The app only reads it; it syncs like the other tables.
-- school_marks is the app's own state per item (ticked off), so a resync never undoes it.

create table public.school_accounts (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('untis', 'iserv')),
  server text not null check (length(server) between 1 and 200),
  school text not null default '' check (length(school) <= 200),
  username text not null check (length(username) between 1 and 200),
  -- "v1:<iv>:<ciphertext>", AES-GCM with the SCHOOL_KEY secret of the edge function.
  secret text not null,
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

alter table public.school_accounts enable row level security;
-- No policy: signed-in users cannot see or change the row, not even their own.
revoke all on public.school_accounts from anon, authenticated;

create table public.school_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  source text not null check (source in ('untis', 'iserv')),
  kind text not null check (kind in ('lesson', 'homework', 'exam', 'task', 'event', 'notice')),
  day date not null,
  start_minutes integer check (start_minutes between 0 and 1439),
  end_minutes integer check (end_minutes between 0 and 1440),
  subject text,
  title text not null,
  details text,
  status text,
  url text,
  extra jsonb not null default '{}',
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create index school_items_by_day on public.school_items (user_id, day);

create table public.school_marks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 200),
  done boolean not null default false,
  done_at timestamptz,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

do $$
declare
  t text;
begin
  foreach t in array array['school_items', 'school_marks'] loop
    execute format('create index %I on public.%I (user_id, synced_at)', t || '_by_synced_at', t);
    execute format('create trigger set_synced_at before insert on public.%I for each row execute function public.set_synced_at()', t);
    execute format('create trigger keep_newer_row before update on public.%I for each row execute function public.keep_newer_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end;
$$;

-- The app reads the fetched items but never writes them.
create policy "Own rows" on public.school_items for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.school_items from anon, authenticated;

create policy "Own rows" on public.school_marks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
