import { DEFAULT_DAY_START_MINUTES, type DayKey } from '../domain/day.ts'
import { marketIds, type MarketId } from '../domain/markets.ts'
import { parseSportPlan, type SportPlan } from '../domain/sport.ts'
import { defaultSportPlan } from '../domain/sportCatalog.ts'
import type { SettingRecord } from './db.ts'
import type { Store } from './store.ts'

export type Settings = {
  /** Minutes after midnight when a new day starts. */
  dayStartMinutes: number
  /** IANA zone the day boundary is computed in, shared with the Shortcuts API. */
  timeZone: string
  lastBackupAt: string | null
  /** Markets whose hours appear in the day plan. */
  markets: MarketId[]
  /** For the greeting; empty means none. */
  name: string
  /** Daily focus goal, the green ring on Heute. */
  focusGoalMinutes: number
  /** Daily screen time limit. */
  screenGoalMinutes: number
  /** First day of training week 1; null counts every day as week 1. */
  sportStart: DayKey | null
  /** Which workouts come on which weekday. */
  sportPlan: SportPlan
}

export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function readSettings(records: SettingRecord[]): Settings {
  const values = new Map(records.filter((record) => !record.deleted).map((record) => [record.id, record.value]))
  const dayStart = values.get('dayStartMinutes')
  const timeZone = values.get('timeZone')
  const lastBackupAt = values.get('lastBackupAt')
  const markets = values.get('markets')
  const name = values.get('name')
  const focusGoal = values.get('focusGoalMinutes')
  const screenGoal = values.get('screenGoalMinutes')
  const sportStart = values.get('sportStart')
  return {
    dayStartMinutes: typeof dayStart === 'number' ? dayStart : DEFAULT_DAY_START_MINUTES,
    timeZone: typeof timeZone === 'string' ? timeZone : deviceTimeZone(),
    lastBackupAt: typeof lastBackupAt === 'string' ? lastBackupAt : null,
    markets: Array.isArray(markets) ? marketIds.filter((id) => markets.includes(id)) : [...marketIds],
    name: typeof name === 'string' ? name : '',
    focusGoalMinutes: typeof focusGoal === 'number' && focusGoal > 0 ? focusGoal : 120,
    screenGoalMinutes: typeof screenGoal === 'number' && screenGoal > 0 ? screenGoal : 120,
    sportStart: typeof sportStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sportStart) ? sportStart : null,
    sportPlan: parseSportPlan(values.get('sportPlan'), defaultSportPlan),
  }
}

export async function saveSetting<K extends keyof Settings>(store: Store, key: K, value: Settings[K]): Promise<void> {
  await store.save('settings', [{ id: key, value, updatedAt: '', deleted: false }])
}
