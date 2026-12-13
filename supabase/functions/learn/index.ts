// Lernen: turns material into study notes and builds the content of the learning path with Claude.
// Sonnet writes notes and learning content; Haiku grades free answers, explains mistakes and suggests topics.
// Every call is logged in ai_usage and counted against the monthly limit from the settings.

import Anthropic from 'npm:@anthropic-ai/sdk@1.20.0'
import {
  analyzePrompt,
  analyzeSchema,
  cleanAnalyze,
  cleanGrade,
  cleanNodeContent,
  costUsd,
  examContext,
  gradePrompt,
  gradeSchema,
  models,
  monthKey,
  nodePrompt,
  nodeSchemas,
  suggestPrompt,
  suggestSchema,
  systemRules,
  whyPrompt,
  whySchema,
  type BuiltNodeType,
  type ExamMeta,
  type NodeSpec,
  type Usage,
} from '../_shared/learn.ts'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || firstSecretKey()
const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY') ?? ''
const allowedOrigins = [/^https:\/\/phil089669\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/]
const builtTypes = new Set<BuiltNodeType>(['learn', 'flashcards', 'quiz', 'explain', 'boss', 'mock'])
const kinds = new Set(['quiz', 'test', 'big', 'abitur', 'oral', 'other'])
const mediaTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
const maxUploadChars = 16_000_000
const maxTextChars = 60_000
const defaultLimitUsd = 10

function firstSecretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
    return Object.values(keys)[0] ?? ''
  } catch {
    return ''
  }
}

/** A failure the user should read: limit reached, refusal, material too large and the like. */
class LearnError extends Error {}

// ---------------------------------------------------------------- HTTP basics

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && allowedOrigins.some((pattern) => pattern.test(origin)) ? origin : 'https://phil089669.github.io'
  return {
    'access-control-allow-origin': allowed,
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  }
}

function reply(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })
}

function serviceHeaders(): Record<string, string> {
  const headers: Record<string, string> = { apikey: serviceKey }
  if (serviceKey.startsWith('eyJ')) headers.authorization = `Bearer ${serviceKey}`
  return headers
}

async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: { ...serviceHeaders(), 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  })
  if (!response.ok) throw new Error(`Datenbank ${response.status}: ${await response.text()}`)
  return response
}

async function upsert(table: string, rows: unknown[]): Promise<void> {
  await rest(`${table}?on_conflict=user_id,id`, {
    method: 'POST',
    headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  })
}

async function currentUser(request: Request): Promise<string | null> {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return null
  const response = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: serviceKey, authorization } })
  if (!response.ok) return null
  const user = (await response.json()) as { id?: string }
  return typeof user.id === 'string' ? user.id : null
}

// ---------------------------------------------------------------- Budget

type MonthUsage = { month: string; costUsd: number; calls: number }

async function monthUsage(userId: string): Promise<MonthUsage> {
  const month = monthKey(new Date())
  const since = new Date(Date.now() - 32 * 86_400_000).toISOString()
  const response = await rest(`ai_usage?select=created_at,cost_usd&user_id=eq.${userId}&created_at=gte.${encodeURIComponent(since)}`)
  const rows = (await response.json()) as { created_at: string; cost_usd: number | string }[]
  const own = rows.filter((row) => monthKey(row.created_at) === month)
  const cost = own.reduce((sum, row) => sum + Number(row.cost_usd), 0)
  return { month, costUsd: Math.round(cost * 1_000_000) / 1_000_000, calls: own.length }
}

async function monthlyLimit(userId: string): Promise<number> {
  const response = await rest(`settings?select=value,deleted&user_id=eq.${userId}&id=eq.aiMonthlyLimitUsd`)
  const [row] = (await response.json()) as { value: unknown; deleted: boolean }[]
  return row && !row.deleted && typeof row.value === 'number' && row.value >= 0 ? row.value : defaultLimitUsd
}

async function publishUsage(userId: string, usage: MonthUsage): Promise<void> {
  await upsert('settings', [{ user_id: userId, id: 'aiUsage', value: usage, updated_at: new Date().toISOString(), deleted: false }])
}

async function checkBudget(userId: string): Promise<void> {
  const [usage, limit] = await Promise.all([monthUsage(userId), monthlyLimit(userId)])
  if (usage.costUsd >= limit) {
    throw new LearnError(`Das KI-Limit von ${limit.toFixed(2).replace('.', ',')} $ für diesen Monat ist erreicht. Du kannst es in den Einstellungen anheben.`)
  }
}

// ---------------------------------------------------------------- Claude

type Schema = Record<string, unknown>
type Block =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'; data: string } }
  | { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } }

type Ask = {
  action: string
  model: string
  system: string[]
  content: Block[]
  schema: Schema
  maxTokens: number
  effort: 'low' | 'medium'
}

let client: Anthropic | null = null

/** One structured request. Logs the cost, also when the answer is unusable. */
async function ask(userId: string, request: Ask): Promise<unknown> {
  if (!anthropicKey) throw new LearnError('ANTHROPIC_API_KEY fehlt in den Secrets der Funktion.')
  client ??= new Anthropic({ apiKey: anthropicKey, timeout: 140_000, maxRetries: 1 })
  const smart = request.model === models.smart
  let response
  try {
    response = await client.beta.messages.create({
      model: request.model,
      max_tokens: request.maxTokens,
      // Sonnet: if a safety classifier declines, the server answers with the fitting fallback model.
      ...(smart ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      // Rules first, then the exam: both stay the same across a session's nodes, so they are read from the cache.
      system: request.system.map((text) => ({ type: 'text' as const, text, cache_control: { type: 'ephemeral' as const } })),
      messages: [{ role: 'user', content: request.content }],
      output_config: { effort: request.effort, format: { type: 'json_schema', schema: request.schema } },
    })
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) throw new LearnError('Die KI ist gerade ausgelastet. Gleich noch einmal versuchen.')
    if (error instanceof Anthropic.AuthenticationError) throw new LearnError('Der Anthropic-Schlüssel stimmt nicht.')
    if (error instanceof Anthropic.APIError && error.status === 400) {
      console.error('Claude 400', error.message)
      throw new LearnError('Die KI konnte die Anfrage nicht lesen, z. B. eine Datei in einem unbekannten Format.')
    }
    throw error
  }

  const usage = response.usage as Usage
  const cost = costUsd(response.model, usage)
  await rest('ai_usage', {
    method: 'POST',
    headers: { prefer: 'return=minimal' },
    body: JSON.stringify({
      user_id: userId,
      action: request.action,
      model: response.model,
      input_tokens: usage.input_tokens ?? 0,
      output_tokens: usage.output_tokens ?? 0,
      cache_read_tokens: usage.cache_read_input_tokens ?? 0,
      cache_write_tokens: usage.cache_creation_input_tokens ?? 0,
      cost_usd: cost,
    }),
  })
  await publishUsage(userId, await monthUsage(userId))

  if (response.stop_reason === 'refusal') throw new LearnError('Die KI hat diese Anfrage abgelehnt. Formulier das Material oder die Antwort anders.')
  if (response.stop_reason === 'max_tokens') throw new LearnError('Die Antwort der KI wurde zu lang. Versuch es mit weniger Material.')
  const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
  try {
    return JSON.parse(text)
  } catch {
    throw new LearnError('Die KI hat unvollständig geantwortet. Noch einmal versuchen.')
  }
}

// ---------------------------------------------------------------- Input

const isText = (value: unknown, max = 2000): value is string => typeof value === 'string' && value.length <= max

function readExam(value: unknown): ExamMeta {
  const exam = (value ?? {}) as Record<string, unknown>
  const topics = Array.isArray(exam.topics) ? exam.topics.filter((topic): topic is string => isText(topic, 200)).slice(0, 20) : []
  if (!isText(exam.subject, 80) || !exam.subject.trim()) throw new LearnError('Fach fehlt.')
  return {
    subject: exam.subject.trim(),
    title: isText(exam.title, 160) ? exam.title.trim() : '',
    kind: (typeof exam.kind === 'string' && kinds.has(exam.kind) ? exam.kind : 'test') as ExamMeta['kind'],
    schoolYear: typeof exam.schoolYear === 'number' && exam.schoolYear >= 5 && exam.schoolYear <= 13 ? exam.schoolYear : null,
    goal: isText(exam.goal, 20) && exam.goal ? exam.goal : null,
    topics,
  }
}

function readId(value: unknown): string {
  if (typeof value !== 'string' || !/^[\w:-]{1,200}$/.test(value)) throw new LearnError('Ungültige Kennung.')
  return value
}

function readNode(value: unknown, examId: string): NodeSpec {
  const node = (value ?? {}) as Record<string, unknown>
  const id = readId(node.id)
  if (!id.startsWith(`${examId}:`)) throw new LearnError('Knoten gehört zu einer anderen Prüfung.')
  if (typeof node.type !== 'string' || !builtTypes.has(node.type as BuiltNodeType)) throw new LearnError('Unbekannter Knotentyp.')
  const stages = ['understand', 'apply', 'connect', 'rehearse']
  return {
    id,
    type: node.type as BuiltNodeType,
    title: isText(node.title, 160) ? node.title : '',
    topics: Array.isArray(node.topics) ? node.topics.filter((topic): topic is string => isText(topic, 200)).slice(0, 8) : [],
    stage: (typeof node.stage === 'string' && stages.includes(node.stage) ? node.stage : 'understand') as NodeSpec['stage'],
    hard: node.hard === true,
  }
}

type Upload = { name: string; mediaType: string; data: string }

function readFiles(value: unknown): Upload[] {
  if (!Array.isArray(value)) return []
  const files = value.slice(0, 12).map((entry) => (entry ?? {}) as Record<string, unknown>)
  let total = 0
  return files.map((file) => {
    if (!isText(file.name, 200) || typeof file.mediaType !== 'string' || !mediaTypes.has(file.mediaType) || typeof file.data !== 'string') {
      throw new LearnError('Nur Fotos (JPEG, PNG, WebP) und PDFs gehen.')
    }
    total += file.data.length
    if (total > maxUploadChars) throw new LearnError('Das Material ist zu groß. Höchstens etwa 12 MB auf einmal.')
    return { name: file.name, mediaType: file.mediaType, data: file.data }
  })
}

async function readNotes(userId: string, examId: string): Promise<string> {
  const response = await rest(`study_packs?select=notes,deleted&user_id=eq.${userId}&id=eq.${encodeURIComponent(examId)}`)
  const [row] = (await response.json()) as { notes: string; deleted: boolean }[]
  return row && !row.deleted ? row.notes : ''
}

// ---------------------------------------------------------------- Actions

async function suggest(userId: string, body: Record<string, unknown>) {
  const exam = readExam(body.exam)
  const hint = isText(body.hint, 500) ? body.hint : ''
  const result = (await ask(userId, {
    action: 'suggest',
    model: models.fast,
    system: [systemRules, examContext(exam, '')],
    content: [{ type: 'text', text: suggestPrompt(hint) }],
    schema: suggestSchema,
    maxTokens: 2000,
    effort: 'low',
  })) as { topics?: unknown }
  const topics = Array.isArray(result.topics) ? result.topics.filter((topic): topic is string => isText(topic, 120) && topic.trim() !== '') : []
  return { topics: [...new Set(topics.map((topic) => topic.trim()))].slice(0, 10) }
}

async function analyze(userId: string, body: Record<string, unknown>) {
  const examId = readId(body.examId)
  const exam = readExam(body.exam)
  const files = readFiles(body.files)
  const text = isText(body.text, maxTextChars) ? body.text.trim() : ''
  if (!files.length && !text) throw new LearnError('Kein Material dabei.')
  const content: Block[] = files.map((file) =>
    file.mediaType === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.data } }
      : { type: 'image', source: { type: 'base64', media_type: file.mediaType as 'image/jpeg', data: file.data } },
  )
  if (text) content.push({ type: 'text', text: `Eingefügter Text:\n"""\n${text}\n"""` })
  content.push({ type: 'text', text: analyzePrompt(exam, files.map((file) => file.name), text !== '') })
  const result = cleanAnalyze(
    await ask(userId, { action: 'analyze', model: models.smart, system: [systemRules, examContext(exam, '')], content, schema: analyzeSchema, maxTokens: 12_000, effort: 'low' }),
  )
  if (!result) throw new LearnError('Aus dem Material ließ sich nichts herauslesen. Ist es gut lesbar?')
  const sources = [...files.map((file) => ({ name: file.name, kind: file.mediaType === 'application/pdf' ? 'pdf' : 'image' })), ...(text ? [{ name: 'Text', kind: 'text' }] : [])]
  const pack = { id: examId, notes: result.notes, summary: result.summary, topics: result.topics, sources }
  await upsert('study_packs', [{ user_id: userId, ...pack, updated_at: new Date().toISOString(), deleted: false }])
  return { pack }
}

async function build(userId: string, body: Record<string, unknown>) {
  const examId = readId(body.examId)
  const exam = readExam(body.exam)
  const node = readNode(body.node, examId)
  const notes = await readNotes(userId, examId)
  const big = node.type === 'boss' || node.type === 'mock'
  const raw = await ask(userId, {
    action: `build:${node.type}`,
    model: models.smart,
    system: [systemRules, examContext(exam, notes)],
    content: [{ type: 'text', text: nodePrompt(node, exam) }],
    schema: nodeSchemas[node.type],
    maxTokens: big ? 12_000 : 8_000,
    effort: node.type === 'learn' || node.type === 'flashcards' ? 'low' : 'medium',
  })
  const content = cleanNodeContent(node.type, raw, node.topics.length ? node.topics : exam.topics)
  if (!content) throw new LearnError('Der Inhalt war unvollständig. Noch einmal versuchen.')
  const row = { id: node.id, exam_id: examId, type: node.type, title: content.title || node.title, content }
  await upsert('study_nodes', [{ user_id: userId, ...row, updated_at: new Date().toISOString(), deleted: false }])
  return { node: { id: row.id, examId, type: row.type, title: row.title, content } }
}

async function grade(userId: string, body: Record<string, unknown>) {
  if (!isText(body.question, 4000) || !isText(body.answer, 4000) || !isText(body.sampleAnswer, 4000)) throw new LearnError('Antwort fehlt.')
  const rubric = Array.isArray(body.rubric) ? body.rubric.filter((point): point is string => isText(point, 500)).slice(0, 6) : []
  const result = cleanGrade(
    await ask(userId, {
      action: 'grade',
      model: models.fast,
      system: [systemRules],
      content: [{ type: 'text', text: gradePrompt(body.question, rubric, body.sampleAnswer, body.answer) }],
      schema: gradeSchema,
      maxTokens: 1500,
      effort: 'low',
    }),
  )
  if (!result) throw new LearnError('Die Bewertung ging schief. Noch einmal versuchen.')
  return { grade: result }
}

async function why(userId: string, body: Record<string, unknown>) {
  const fields = [body.question, body.correct, body.given, body.explanation]
  if (!fields.every((field) => isText(field, 4000))) throw new LearnError('Frage fehlt.')
  const [question, correct, given, explanation] = fields as string[]
  const result = (await ask(userId, {
    action: 'why',
    model: models.fast,
    system: [systemRules],
    content: [{ type: 'text', text: whyPrompt(question, correct, given, explanation) }],
    schema: whySchema,
    maxTokens: 1200,
    effort: 'low',
  })) as { text?: unknown }
  if (!isText(result.text, 4000) || !result.text.trim()) throw new LearnError('Keine Erklärung bekommen. Noch einmal versuchen.')
  return { text: result.text.trim() }
}

/** Deletes the notes and all built content of an exam; the app removes its own rows. */
async function forget(userId: string, body: Record<string, unknown>) {
  const examId = encodeURIComponent(readId(body.examId))
  const now = new Date().toISOString()
  const patch = (path: string, values: Record<string, unknown>) =>
    rest(path, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ ...values, deleted: true, updated_at: now }) })
  await patch(`study_packs?user_id=eq.${userId}&id=eq.${examId}`, { notes: '', summary: '', topics: [], sources: [] })
  await patch(`study_nodes?user_id=eq.${userId}&exam_id=eq.${examId}`, { content: {} })
  return {}
}

const actions: Record<string, (userId: string, body: Record<string, unknown>) => Promise<Record<string, unknown>>> = { suggest, analyze, build, grade, why, forget }
const free = new Set(['forget', 'usage'])

Deno.serve(async (request) => {
  const cors = corsHeaders(request.headers.get('origin'))
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return reply({ error: 'Nur POST.' }, 405, cors)
  if (!supabaseUrl || !serviceKey) return reply({ error: 'Funktion nicht eingerichtet.' }, 500, cors)

  const userId = await currentUser(request)
  if (!userId) return reply({ error: 'Nicht angemeldet.' }, 401, cors)
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const action = typeof body?.action === 'string' ? body.action : ''

  try {
    if (action === 'usage') {
      const usage = await monthUsage(userId)
      await publishUsage(userId, usage)
      return reply({ ok: true, usage }, 200, cors)
    }
    const run = actions[action]
    if (!run || !body) return reply({ error: 'Unbekannte Aktion.' }, 400, cors)
    if (!free.has(action)) await checkBudget(userId)
    return reply({ ok: true, ...(await run(userId, body)) }, 200, cors)
  } catch (error) {
    if (error instanceof LearnError) return reply({ ok: false, error: error.message }, 200, cors)
    console.error(error)
    return reply({ ok: false, error: 'Interner Fehler. Später noch einmal versuchen.' }, 200, cors)
  }
})
