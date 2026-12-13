import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'

const migrations = fileURLToPath(new URL('../migrations/', import.meta.url))

// Just enough of Supabase for the migrations to run: auth schema, roles and the realtime publication.
const supabaseStub = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon;
  create role authenticated;
  create publication supabase_realtime;
  grant usage on schema public to anon, authenticated;
  -- Like Supabase: new tables in public are open to the API roles unless a migration revokes it.
  alter default privileges in schema public grant all on tables to anon, authenticated;
`

const alice = '00000000-0000-4000-8000-00000000000a'
const bob = '00000000-0000-4000-8000-00000000000b'

let db: PGlite

beforeEach(async () => {
  db = new PGlite()
  await db.exec(supabaseStub)
  for (const file of readdirSync(migrations).filter((name) => name.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(migrations + file, 'utf8'))
  }
  await db.exec(`insert into auth.users values ('${alice}'), ('${bob}')`)
})

/** Runs a query as a signed-in user, like PostgREST does. */
async function asUser<T>(userId: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId])
    await tx.exec('set local role authenticated')
    return (await tx.query<T>(sql, params)).rows
  })
}

/** The upsert the app sends through PostgREST. */
function upsertHabit(userId: string, id: string, name: string, slug: string, updatedAt: string, deleted = false) {
  return asUser(
    userId,
    `insert into public.habits (user_id, id, name, slug, schedules, updated_at, deleted)
     values ($1, $2, $3, $4, '[]', $5, $6)
     on conflict (user_id, id) do update set
       name = excluded.name, slug = excluded.slug, updated_at = excluded.updated_at, deleted = excluded.deleted`,
    [userId, id, name, slug, updatedAt, deleted],
  )
}

type HabitRow = { name: string; slug: string; synced_at: Date }

describe('last write wins', () => {
  it('keeps the newer row when an older update arrives later', async () => {
    await upsertHabit(alice, 'h1', 'Neu', 'lesen', '2026-10-25T10:00:02Z')
    await upsertHabit(alice, 'h1', 'Alt', 'lesen', '2026-10-25T10:00:01Z')
    const rows = await asUser<HabitRow>(alice, 'select name from public.habits')
    expect(rows).toEqual([{ name: 'Neu' }])
  })

  it('applies a newer update and moves synced_at forward', async () => {
    await upsertHabit(alice, 'h1', 'Alt', 'lesen', '2026-10-25T10:00:01Z')
    const [before] = await asUser<HabitRow>(alice, 'select synced_at from public.habits')
    await upsertHabit(alice, 'h1', 'Neu', 'lesen', '2026-10-25T10:00:02Z')
    const [after] = await asUser<HabitRow>(alice, 'select name, synced_at from public.habits')
    expect(after.name).toBe('Neu')
    expect(after.synced_at.getTime()).toBeGreaterThanOrEqual(before.synced_at.getTime())
  })
})

describe('row level security', () => {
  it('shows every user only their own rows', async () => {
    await upsertHabit(alice, 'h1', 'Lesen', 'lesen', '2026-10-25T10:00:00Z')
    await upsertHabit(bob, 'h1', 'Laufen', 'laufen', '2026-10-25T10:00:00Z')
    expect(await asUser<HabitRow>(alice, 'select name from public.habits')).toEqual([{ name: 'Lesen' }])
    expect(await asUser<HabitRow>(bob, 'select name from public.habits')).toEqual([{ name: 'Laufen' }])
  })

  it('refuses to write rows for another user', async () => {
    await expect(upsertHabit(bob, 'h1', 'Fremd', 'fremd', '2026-10-25T10:00:00Z')).resolves.toBeDefined()
    await expect(
      asUser(bob, `insert into public.settings (user_id, id, value, updated_at) values ($1, 'x', '1', now())`, [alice]),
    ).rejects.toThrow(/row-level security/)
  })

  it('shows nothing without a signed-in user', async () => {
    const rows = await asUser<HabitRow>('', 'select name from public.habits')
    expect(rows).toEqual([])
  })
})

describe('slugs', () => {
  it('are unique per user among habits that are not deleted', async () => {
    await upsertHabit(alice, 'h1', 'Lesen', 'lesen', '2026-10-25T10:00:00Z')
    await expect(upsertHabit(alice, 'h2', 'Lesen 2', 'lesen', '2026-10-25T10:00:00Z')).rejects.toThrow(/habits_slug/)
    await upsertHabit(bob, 'h3', 'Lesen', 'lesen', '2026-10-25T10:00:00Z')
    await upsertHabit(alice, 'h1', 'Lesen', 'lesen', '2026-10-25T10:00:01Z', true)
    await upsertHabit(alice, 'h2', 'Lesen 2', 'lesen', '2026-10-25T10:00:02Z')
  })

  it('must be lowercase words joined by dashes', async () => {
    await expect(upsertHabit(alice, 'h1', 'Lesen', 'Lesen!', '2026-10-25T10:00:00Z')).rejects.toThrow(/check constraint/)
  })
})

describe('day plan tables', () => {
  const planTables = ['projects', 'tasks', 'blocks', 'block_changes', 'appointments']

  function upsertAppointment(userId: string, id: string, title: string, updatedAt: string, kind = 'other') {
    return asUser(
      userId,
      `insert into public.appointments (user_id, id, title, day, kind, updated_at)
       values ($1, $2, $3, '2026-12-18', $4, $5)
       on conflict (user_id, id) do update set title = excluded.title, updated_at = excluded.updated_at`,
      [userId, id, title, kind, updatedAt],
    )
  }

  it('keep rows private, with row level security on every table', async () => {
    const rows = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname = any($1) order by relname`,
      [planTables],
    )
    expect(rows.rows).toEqual([...planTables].sort().map((relname) => ({ relname, relrowsecurity: true })))
    await upsertAppointment(alice, 'a1', 'Abgabe', '2026-12-12T10:00:00Z')
    expect(await asUser(bob, 'select title from public.appointments')).toEqual([])
    await expect(
      asUser(bob, `insert into public.projects (user_id, id, name, updated_at) values ($1, 'p', 'x', now())`, [alice]),
    ).rejects.toThrow(/row-level security/)
  })

  it('keep the newer version', async () => {
    await upsertAppointment(alice, 'a1', 'Neu', '2026-12-12T10:00:02Z')
    await upsertAppointment(alice, 'a1', 'Alt', '2026-12-12T10:00:01Z')
    expect(await asUser(alice, 'select title from public.appointments')).toEqual([{ title: 'Neu' }])
  })

  it('accept only known kinds and minutes of a day', async () => {
    await expect(upsertAppointment(alice, 'a2', 'x', '2026-12-12T10:00:00Z', 'party')).rejects.toThrow(/check constraint/)
    await expect(
      asUser(
        alice,
        `insert into public.blocks (user_id, id, title, kind, weekdays, start_minute, end_minute, updated_at)
         values ($1, 'b', 'x', 'school', '[0]', 1440, 60, now())`,
        [alice],
      ),
    ).rejects.toThrow(/check constraint/)
  })
})

describe('focus and day tables', () => {
  it('keep rows private and the newer version', async () => {
    const rows = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname = any($1) order by relname`,
      [['day_entries', 'focus_sessions']],
    )
    expect(rows.rows).toEqual([
      { relname: 'day_entries', relrowsecurity: true },
      { relname: 'focus_sessions', relrowsecurity: true },
    ])
    const upsert = (userId: string, mood: number, updatedAt: string) =>
      asUser(
        userId,
        `insert into public.day_entries (user_id, id, mood, updated_at) values ($1, '2026-12-14', $2, $3)
         on conflict (user_id, id) do update set mood = excluded.mood, updated_at = excluded.updated_at`,
        [userId, mood, updatedAt],
      )
    await upsert(alice, 4, '2026-12-14T20:00:02Z')
    await upsert(alice, 2, '2026-12-14T20:00:01Z')
    expect(await asUser(alice, 'select mood from public.day_entries')).toEqual([{ mood: 4 }])
    expect(await asUser(bob, 'select mood from public.day_entries')).toEqual([])
  })

  it('accept only sensible values', async () => {
    await expect(
      asUser(alice, `insert into public.day_entries (user_id, id, mood, updated_at) values ($1, '2026-12-15', 6, now())`, [alice]),
    ).rejects.toThrow(/check constraint/)
    await expect(
      asUser(alice, `insert into public.day_entries (user_id, id, updated_at) values ($1, 'gestern', now())`, [alice]),
    ).rejects.toThrow(/check constraint/)
    await expect(
      asUser(
        alice,
        `insert into public.focus_sessions (user_id, id, day, started_at, planned_minutes, updated_at)
         values ($1, 'f', '2026-12-14', now(), 0, now())`,
        [alice],
      ),
    ).rejects.toThrow(/check constraint/)
  })
})

describe('sport tables', () => {
  it('keep rows private and the newer version', async () => {
    const rows = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname = any($1) order by relname`,
      [['exercises', 'workout_logs', 'workouts']],
    )
    expect(rows.rows).toEqual([
      { relname: 'exercises', relrowsecurity: true },
      { relname: 'workout_logs', relrowsecurity: true },
      { relname: 'workouts', relrowsecurity: true },
    ])
    const upsert = (userId: string, sets: unknown[], updatedAt: string) =>
      asUser(
        userId,
        `insert into public.workout_logs (user_id, id, day, workout_id, sets, updated_at) values ($1, '2026-12-14~a', '2026-12-14', 'a', $2, $3)
         on conflict (user_id, id) do update set sets = excluded.sets, updated_at = excluded.updated_at`,
        [userId, JSON.stringify(sets), updatedAt],
      )
    await upsert(alice, [{ exerciseId: 'x', set: 0, reps: 12, kg: 10, done: true }], '2026-12-14T18:00:02Z')
    await upsert(alice, [], '2026-12-14T18:00:01Z')
    expect(await asUser<{ sets: unknown[] }>(alice, 'select sets from public.workout_logs')).toEqual([
      { sets: [{ exerciseId: 'x', set: 0, reps: 12, kg: 10, done: true }] },
    ])
    expect(await asUser(bob, 'select id from public.workout_logs')).toEqual([])
  })

  it('accept only sensible values', async () => {
    const log = (column: string, value: unknown) =>
      asUser(
        alice,
        `insert into public.workout_logs (user_id, id, day, workout_id, ${column}, updated_at) values ($1, 'l', '2026-12-14', 'a', $2, now())`,
        [alice, value],
      )
    await expect(log('pain', 11)).rejects.toThrow(/check constraint/)
    await expect(log('run_minutes', -5)).rejects.toThrow(/check constraint/)
    await expect(
      asUser(alice, `insert into public.exercises (user_id, id, name, media, updated_at) values ($1, 'e', 'Pogo', 'https://example.com/x.jpg', now())`, [alice]),
    ).rejects.toThrow(/check constraint/)
    await expect(
      asUser(alice, `insert into public.workouts (user_id, id, name, kind, updated_at) values ($1, 'w', 'Yoga', 'flow', now())`, [alice]),
    ).rejects.toThrow(/check constraint/)
  })
})

describe('school tables', () => {
  /** What the edge function writes with the service role, which bypasses row level security. */
  function serverItem(userId: string, id: string, title: string, updatedAt: string) {
    return db.query(
      `insert into public.school_items (user_id, id, source, kind, day, title, updated_at)
       values ($1, $2, 'untis', 'homework', '2026-12-15', $3, $4)
       on conflict (user_id, id) do update set title = excluded.title, updated_at = excluded.updated_at`,
      [userId, id, title, updatedAt],
    )
  }

  it('hide the stored logins from every signed-in user', async () => {
    await db.query(
      `insert into public.school_accounts (user_id, kind, server, school, username, secret) values ($1, 'untis', 'x.webuntis.com', 'gym', 'max', 'v1:a:b')`,
      [alice],
    )
    await expect(asUser(alice, 'select secret from public.school_accounts')).rejects.toThrow(/permission denied/)
    await expect(
      asUser(alice, `insert into public.school_accounts (user_id, kind, server, username, secret) values ($1, 'iserv', 'x', 'max', 'y')`, [alice]),
    ).rejects.toThrow(/permission denied/)
  })

  it('let the app read its own fetched items but not write them', async () => {
    await serverItem(alice, 'untis-hw-1', 'Seite 12', '2026-12-13T10:00:00Z')
    expect(await asUser(alice, 'select title from public.school_items')).toEqual([{ title: 'Seite 12' }])
    expect(await asUser(bob, 'select title from public.school_items')).toEqual([])
    await expect(
      asUser(alice, `update public.school_items set title = 'x' where id = 'untis-hw-1'`),
    ).rejects.toThrow(/permission denied/)
    await expect(
      asUser(
        alice,
        `insert into public.school_items (user_id, id, source, kind, day, title, updated_at) values ($1, 'x', 'untis', 'exam', '2026-12-15', 'x', now())`,
        [alice],
      ),
    ).rejects.toThrow(/permission denied/)
  })

  it('keep the newer item and the newer mark', async () => {
    await serverItem(alice, 'untis-hw-1', 'Neu', '2026-12-13T10:00:02Z')
    await serverItem(alice, 'untis-hw-1', 'Alt', '2026-12-13T10:00:01Z')
    expect(await asUser(alice, 'select title from public.school_items')).toEqual([{ title: 'Neu' }])
    const mark = (userId: string, done: boolean, updatedAt: string) =>
      asUser(
        userId,
        `insert into public.school_marks (user_id, id, done, updated_at) values ($1, 'untis-hw-1', $2, $3)
         on conflict (user_id, id) do update set done = excluded.done, updated_at = excluded.updated_at`,
        [userId, done, updatedAt],
      )
    await mark(alice, true, '2026-12-13T10:00:02Z')
    await mark(alice, false, '2026-12-13T10:00:01Z')
    expect(await asUser(alice, 'select done from public.school_marks')).toEqual([{ done: true }])
    expect(await asUser(bob, 'select done from public.school_marks')).toEqual([])
  })

  it('accept only known sources and kinds', async () => {
    await expect(
      db.query(`insert into public.school_items (user_id, id, source, kind, day, title, updated_at) values ($1, 'x', 'moodle', 'task', '2026-12-15', 'x', now())`, [alice]),
    ).rejects.toThrow(/check constraint/)
    await expect(
      db.query(`insert into public.school_items (user_id, id, source, kind, day, title, updated_at) values ($1, 'x', 'iserv', 'party', '2026-12-15', 'x', now())`, [alice]),
    ).rejects.toThrow(/check constraint/)
  })
})

describe('learn tables', () => {
  const learnTables = ['exams', 'study_progress', 'card_states', 'study_packs', 'study_nodes', 'ai_usage']

  function exam(userId: string, id: string, title: string, updatedAt: string, kind = 'test') {
    return asUser(
      userId,
      `insert into public.exams (user_id, id, subject, title, kind, created_at, updated_at) values ($1, $2, 'Mathe', $3, $4, $5, $5)
       on conflict (user_id, id) do update set title = excluded.title, updated_at = excluded.updated_at`,
      [userId, id, title, kind, updatedAt],
    )
  }

  it('keep rows private, with row level security on every table', async () => {
    const rows = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relname = any($1) order by relname`,
      [learnTables],
    )
    expect(rows.rows).toHaveLength(learnTables.length)
    expect(rows.rows.every((row) => row.relrowsecurity)).toBe(true)
  })

  it('keep the newer exam and show it only to its owner', async () => {
    await exam(alice, 'e1', 'Neu', '2026-12-14T10:00:02Z')
    await exam(alice, 'e1', 'Alt', '2026-12-14T10:00:01Z')
    expect(await asUser(alice, 'select title from public.exams')).toEqual([{ title: 'Neu' }])
    expect(await asUser(bob, 'select title from public.exams')).toEqual([])
    await expect(exam(alice, 'e2', 'x', '2026-12-14T10:00:00Z', 'party')).rejects.toThrow(/check constraint/)
  })

  it('let the app read built nodes and packs but not write them', async () => {
    await db.query(
      `insert into public.study_nodes (user_id, id, exam_id, type, title, content, updated_at) values ($1, 'e1:0:0', 'e1', 'quiz', 'Quiz', '{}', now())`,
      [alice],
    )
    await db.query(`insert into public.study_packs (user_id, id, notes, updated_at) values ($1, 'e1', 'Notizen', now())`, [alice])
    expect(await asUser(alice, 'select title from public.study_nodes')).toEqual([{ title: 'Quiz' }])
    expect(await asUser(bob, 'select notes from public.study_packs')).toEqual([])
    await expect(asUser(alice, `update public.study_nodes set title = 'x'`)).rejects.toThrow(/permission denied/)
    await expect(
      asUser(alice, `insert into public.study_packs (user_id, id, updated_at) values ($1, 'e2', now())`, [alice]),
    ).rejects.toThrow(/permission denied/)
  })

  it('hide the cost log from every signed-in user', async () => {
    await db.query(`insert into public.ai_usage (user_id, action, model, cost_usd) values ($1, 'build', 'claude-sonnet-5-5', 0.01)`, [alice])
    await expect(asUser(alice, 'select cost_usd from public.ai_usage')).rejects.toThrow(/permission denied/)
  })

  it('accept only sensible progress and card values', async () => {
    const progress = (best: number) =>
      asUser(alice, `insert into public.study_progress (user_id, id, exam_id, best, updated_at) values ($1, 'e1:0:0', 'e1', $2, now())`, [alice, best])
    await expect(progress(1.5)).rejects.toThrow(/check constraint/)
    await progress(0.8)
    await asUser(
      alice,
      `insert into public.card_states (user_id, id, exam_id, due_at, memory, updated_at) values ($1, 'e1:0:1:0', 'e1', now(), '{"stability": 1}', now())`,
      [alice],
    )
    expect(await asUser(bob, 'select id from public.card_states')).toEqual([])
  })
})
