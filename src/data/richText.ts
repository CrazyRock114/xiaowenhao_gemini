export type RichToken =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'bold'; children: RichToken[] }
  | { type: 'vocab'; id: string; label: string }

const BOLD_RE = /\*\*([\s\S]+?)\*\*/g
const INLINE_RE = /\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]|`([^`]+)`/g

/**
 * 解析内容富文本（支持嵌套）：
 *   **加粗（内部可嵌套 [[id|词]] 与 `code`）**
 *   [[id|显示词]]   → 知识点词条按钮
 *   `行内代码/刻度` → 胶囊标签
 */
export function parseRich(input: string, labelOf: (id: string) => string | undefined): RichToken[] {
  const tokens: RichToken[] = []
  let last = 0
  for (const m of input.matchAll(BOLD_RE)) {
    const idx = m.index ?? 0
    if (idx > last) pushInline(tokens, input.slice(last, idx), labelOf)
    const inner: RichToken[] = []
    pushInline(inner, m[1], labelOf)
    tokens.push({ type: 'bold', children: inner })
    last = idx + m[0].length
  }
  if (last < input.length) pushInline(tokens, input.slice(last), labelOf)
  return tokens
}

function pushInline(tokens: RichToken[], s: string, labelOf: (id: string) => string | undefined) {
  let last = 0
  for (const m of s.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0
    if (idx > last) tokens.push({ type: 'text', text: s.slice(last, idx) })
    if (m[1]) {
      tokens.push({ type: 'vocab', id: m[1], label: m[2] ?? labelOf(m[1]) ?? m[1] })
    } else if (m[3] !== undefined) {
      tokens.push({ type: 'code', text: m[3] })
    }
    last = idx + m[0].length
  }
  if (last < s.length) tokens.push({ type: 'text', text: s.slice(last) })
}
