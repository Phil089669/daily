import { DEFAULT_DAY_START_MINUTES, type DayKey } from '../domain/day.ts'
import { marketIds, type MarketId } from '../domain/markets.ts'
import { parseSchoolStatus, type SchoolStatus } from '../domain/school.ts'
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
  /** WebUntis and IServ connections; written by the school edge function only. */
  schoolStatus: SchoolStatus
  /** Lernen: the most the AI may cost per calendar month, in US dollars. */
  aiMonthlyLimitUsd: number
  /** School year (5–13), so explanations fit the level; null if not set. */
  schoolYear: number | null
  /** What the AI cost this month; written by the learn edge function only. */
  aiUsage: AiUsage
}

export type AiUsage = { month: string; costUsd: number; calls: number }

/** Settings rows the server owns: backups neither export nor replace them. */
export const serverSettings = new Set<string>(['schoolStatus', 'aiUsage'])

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
  const aiLimit = values.get('aiMonthlyLimitUsd')
  const schoolYear = values.get('schoolYear')
  const aiUsage = values.get('aiUsage') as Partial<AiUsage> | undefined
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
    schoolStatus: parseSchoolStatus(values.get('schoolStatus')),
    aiMonthlyLimitUsd: typeof aiLimit === 'number' && aiLimit >= 0 ? aiLimit : 10,
    schoolYear: typeof schoolYear === 'number' && schoolYear >= 5 && schoolYear <= 13 ? schoolYear : null,
    aiUsage: {
      month: typeof aiUsage?.month === 'string' ? aiUsage.month : '',
      costUsd: typeof aiUsage?.costUsd === 'number' ? aiUsage.costUsd : 0,
      calls: typeof aiUsage?.calls === 'number' ? aiUsage.calls : 0,
    },
  }
}

export async function saveSetting<K extends keyof Settings>(store: Store, key: K, value: Settings[K]): Promise<void> {
  await store.save('settings', [{ id: key, value, updatedAt: '', deleted: false }])
}
