import type { AnalyzeResult, ExamMeta, GradeResult, NodeSpec } from '../../supabase/functions/_shared/learn.ts'
import type { StudyNode, StudyPack } from '../domain/learn.ts'
import type { AiUsage } from './settings.ts'
import { supabase } from './supabase.ts'

export type Upload = { name: string; mediaType: string; data: string }
type Result<T> = ({ ok: true } & T) | { ok: false; error: string }

/** Calls the learn edge function, which talks to Claude. Material goes there and is not kept, only the notes made from it. */
async function callLearn<T>(body: Record<string, unknown>): Promise<Result<T>> {
  if (!supabase) return { ok: false, error: 'Ohne Verbindung zu Supabase gibt es keine KI.' }
  if (!navigator.onLine) return { ok: false, error: 'Du bist offline.' }
  const { data, error } = await supabase.functions.invoke('learn', { body })
  if (error) {
    const context = (error as { context?: Response }).context
    const message = await context
      ?.json()
      .then((json: { error?: string }) => json.error)
      .catch(() => undefined)
    return { ok: false, error: message ?? 'Die KI ist gerade nicht erreichbar.' }
  }
  const result = data as ({ ok?: boolean; error?: string } & T) | null
  if (result?.ok) return result as { ok: true } & T
  return { ok: false, error: result?.error ?? 'Unbekannte Antwort vom Server.' }
}

export const suggestTopics = (exam: ExamMeta, hint: string) => callLearn<{ topics: string[] }>({ action: 'suggest', exam, hint })

export const analyzeMaterial = (examId: string, exam: ExamMeta, files: Upload[], text: string) =>
  callLearn<{ pack: StudyPack & Pick<AnalyzeResult, 'topics'> }>({ action: 'analyze', examId, exam, files, text })

export const buildNode = (examId: string, exam: ExamMeta, node: NodeSpec) => callLearn<{ node: StudyNode }>({ action: 'build', examId, exam, node })

export const gradeAnswer = (question: string, rubric: string[], sampleAnswer: string, answer: string) =>
  callLearn<{ grade: GradeResult }>({ action: 'grade', question, rubric, sampleAnswer, answer })

export const explainMistake = (question: string, correct: string, given: string, explanation: string) =>
  callLearn<{ text: string }>({ action: 'why', question, correct, given, explanation })

export const forgetExam = (examId: string) => callLearn<object>({ action: 'forget', examId })

export const refreshUsage = () => callLearn<{ usage: AiUsage }>({ action: 'usage' })
