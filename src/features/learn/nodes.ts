import { BookOpen, CircleHelp, FileCheck2, Layers, MessageSquareText, RotateCcw, Trophy, type LucideIcon } from 'lucide-react'
import type { ExamRecord } from '../../data/db.ts'
import { mockNodeId, type NodeType, type PlanNode, type PlanSession } from '../../domain/learn.ts'

export const nodeIcons: Record<NodeType, LucideIcon> = {
  learn: BookOpen,
  flashcards: Layers,
  quiz: CircleHelp,
  explain: MessageSquareText,
  review: RotateCcw,
  boss: Trophy,
  mock: FileCheck2,
}

export type FoundNode = { node: PlanNode; session: PlanSession }

/** A node of the plan, or the mock exam, which sits outside the sessions. */
export function findNode(exam: ExamRecord, nodeId: string): FoundNode | null {
  for (const session of exam.plan) {
    const node = session.nodes.find((entry) => entry.id === nodeId)
    if (node) return { node, session }
  }
  if (nodeId === mockNodeId(exam.id)) {
    const last = exam.plan.at(-1)
    return {
      node: { id: nodeId, type: 'mock', title: 'Probeklausur', topics: exam.topics.map((topic) => topic.title), hard: true },
      session: { index: last ? last.index : 0, day: last?.day ?? '', stage: 'rehearse', nodes: [] },
    }
  }
  return null
}
