import { defineComponent, h, type PropType, type VNodeChild } from 'vue'
import { parseRich, type RichToken } from '../data/richText'
import { getPoint } from '../data/registry'
import { openVocab, setHoveredVocab, clearHoveredVocab } from '../stores/vocab'

function renderToken(t: RichToken): VNodeChild {
  if (t.type === 'text') return t.text
  if (t.type === 'code') {
    return h(
      'code',
      {
        style: {
          background: '#f1ede4',
          color: '#9a3412',
          padding: '1px 6px',
          borderRadius: '6px',
          fontSize: '0.9em',
          fontWeight: '700',
          margin: '0 2px',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        },
      },
      t.text,
    )
  }
  if (t.type === 'bold') {
    return h('strong', t.children.map(renderToken))
  }
  return h(
    'button',
    {
      class: 'vocab-chip',
      type: 'button',
      title: '悬停预览 · 点击看深度解释',
      onClick: () => {
        clearHoveredVocab(true)
        openVocab(t.id)
      },
      onMouseenter: (e: MouseEvent) => {
        setHoveredVocab(t.id, e.currentTarget as HTMLElement)
      },
      onMouseleave: () => {
        clearHoveredVocab()
      },
    },
    `📖 ${t.label}`,
  )
}

/** 渲染内容富文本：**加粗**、`行内胶囊` 与 [[知识点id|显示词]]（支持嵌套） */
export default defineComponent({
  name: 'RichText',
  props: {
    text: { type: String as PropType<string>, required: true },
  },
  setup(props) {
    return () => {
      const tokens = parseRich(props.text, (id) => getPoint(id)?.name)
      return h('span', { class: 'rich' }, tokens.map(renderToken))
    }
  },
})
