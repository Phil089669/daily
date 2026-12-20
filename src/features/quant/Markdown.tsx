import { Fragment, type ReactNode } from 'react'

// The Markdown Masterplan lessons use: headings, paragraphs, lists, tables, ``` code blocks, `code`, **bold**, *italic*.
// Rendered as React elements (no HTML strings), so lesson text can never inject markup.

function inline(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) return <code key={i}>{part.slice(1, -1)}</code>
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      return (
        <strong key={i} className="font-semibold text-[var(--q-fg)]">
          {part.slice(2, -2)}
        </strong>
      )
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>
    return <Fragment key={i}>{part}</Fragment>
  })
}

type Block =
  | { kind: 'h'; level: number; text: string }
  | { kind: 'p'; lines: string[] }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'quote'; lines: string[] }

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim())

function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.trim() === '') {
      i++
      continue
    }
    const fence = /^```(\w*)/.exec(line)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) body.push(lines[i++])
      i++
      blocks.push({ kind: 'code', lang: fence[1], text: body.join('\n') })
      continue
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line)
    if (heading) {
      blocks.push({ kind: 'h', level: heading[1].length, text: heading[2] })
      i++
      continue
    }
    if (line.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = cells(line)
      const rows: string[][] = []
      i += 2
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]))
      blocks.push({ kind: 'table', head, rows })
      continue
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line)
      const items: string[] = []
      while (i < lines.length && lines[i].trim() !== '' && !lines[i].startsWith('```')) {
        if (/^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''))
        else items[items.length - 1] += ' ' + lines[i].trim()
        i++
      }
      blocks.push({ kind: 'list', ordered, items })
      continue
    }
    if (line.startsWith('>')) {
      const quote: string[] = []
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''))
      blocks.push({ kind: 'quote', lines: quote })
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() !== '' && !/^(#{1,4}\s|```|\s*([-*]|\d+\.)\s|>|\s*\|)/.test(lines[i])) para.push(lines[i++])
    if (!para.length) para.push(lines[i++])
    blocks.push({ kind: 'p', lines: para })
  }
  return blocks
}

export function CodeBlock({ text }: { text: string }) {
  return (
    <pre className="q-mono overflow-x-auto rounded-xl border border-[var(--q-edge)] bg-[rgb(8_6_5/0.72)] px-3.5 py-3 text-[0.8125rem] leading-relaxed">
      <code>{text}</code>
    </pre>
  )
}

export function Markdown({ source, className = '' }: { source: string; className?: string }) {
  return (
    <div className={`q-prose space-y-3.5 leading-relaxed text-[var(--q-fg)]/90 ${className}`}>
      {parseMarkdown(source).map((block, i) => {
        switch (block.kind) {
          case 'h': {
            if (block.level === 1) return null // the page shows the title
            const size = block.level === 2 ? 'text-[1.05rem] pt-3' : 'text-body pt-1'
            return (
              <h3 key={i} className={`flex items-center gap-2 font-semibold tracking-tight ${size}`}>
                {block.level === 2 && <span aria-hidden="true" className="h-px w-4 bg-[var(--q-amber)]" />}
                {inline(block.text)}
              </h3>
            )
          }
          case 'code':
            return <CodeBlock key={i} text={block.text} />
          case 'table':
            return (
              <div key={i} className="overflow-x-auto rounded-xl border border-[var(--q-edge)]">
                <table className="w-full text-left text-[0.8125rem]">
                  <thead className="bg-[rgb(255_170_100/0.07)]">
                    <tr>
                      {block.head.map((cell, c) => (
                        <th key={c} className="q-label px-3 py-2 font-medium">
                          {inline(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r} className="border-t border-[var(--q-edge)]">
                        {row.map((cell, c) => (
                          <td key={c} className="px-3 py-2 align-top">
                            {inline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          case 'list': {
            const List = block.ordered ? 'ol' : 'ul'
            return (
              <List key={i} className={`space-y-1.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-[var(--q-amber)]`}>
                {block.items.map((item, k) => (
                  <li key={k}>{inline(item)}</li>
                ))}
              </List>
            )
          }
          case 'quote':
            return (
              <blockquote key={i} className="border-l-2 border-[var(--q-amber)] pl-3 text-[var(--q-muted)]">
                {inline(block.lines.join(' '))}
              </blockquote>
            )
          default:
            return (
              <p key={i}>
                {block.lines.map((l, k) => (
                  <Fragment key={k}>
                    {k > 0 && ' '}
                    {inline(l)}
                  </Fragment>
                ))}
              </p>
            )
        }
      })}
    </div>
  )
}
