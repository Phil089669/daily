import type { ExerciseType, ModuleState } from '../../domain/quant.ts'

export const typeLabel: Record<ExerciseType, string> = { code: 'Programmieren', quiz: 'Quiz', vorhersage: 'Ausgabe vorhersagen', fehlersuche: 'Fehlersuche' }
export const typeTag: Record<ExerciseType, string> = { code: 'CODE', quiz: 'QUIZ', vorhersage: 'PRED', fehlersuche: 'DEBUG' }
export const stateText: Record<ModuleState, string> = { done: 'gemeistert', open: 'offen', locked: 'gesperrt', soon: 'bald' }
