#!/usr/bin/env node
/**
 * 内容校验：所有 content/ 下的 JSON 必须通过 Schema + 交叉引用检查。
 * 用法: npm run validate:content
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv from 'ajv'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ajv = new Ajv({ allErrors: true, strict: false })

const problems = []
const fail = (msg) => problems.push(msg)
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))

// ---------- Schema 校验 ----------
const issueSchema = readJson(join(root, 'content/schema/issue.schema.json'))
const knowledgeSchema = readJson(join(root, 'content/schema/knowledge.schema.json'))
const validateIssue = ajv.compile(issueSchema)
const validateKnowledge = ajv.compile(knowledgeSchema)

// ---------- 知识点库 ----------
const knowledgePath = join(root, 'content/knowledge/points.json')
if (!existsSync(knowledgePath)) {
  fail(`缺少知识点库: content/knowledge/points.json`)
} else {
  const data = readJson(knowledgePath)
  if (!validateKnowledge(data)) {
    fail(`points.json 未通过 Schema:\n${ajv.errorsText(validateKnowledge.errors)}`)
  }
}

const pointIds = new Set((knowledgePath && existsSync(knowledgePath) ? readJson(knowledgePath).points ?? [] : []).map((p) => p.id))

// ---------- 各期 ----------
const issuesDir = join(root, 'content/issues')
const issueIds = new Set()
const slugs = new Set()
const issues = []

if (existsSync(issuesDir)) {
  for (const dir of readdirSync(issuesDir, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue
    const p = join(issuesDir, dir.name, 'index.json')
    if (!existsSync(p)) continue
    const issue = readJson(p)
    issues.push({ dir: dir.name, issue })

    if (!validateIssue(issue)) {
      fail(`${dir.name}/index.json 未通过 Schema:\n${ajv.errorsText(validateIssue.errors)}`)
      continue
    }
    if (issueIds.has(issue.id)) fail(`期 id 重复: ${issue.id}`)
    if (slugs.has(issue.slug)) fail(`期 slug 重复: ${issue.slug}`)
    issueIds.add(issue.id)
    slugs.add(issue.slug)

    // 块 id 唯一
    const blockIds = new Set()
    for (const b of issue.blocks) {
      if (blockIds.has(b.id)) fail(`${issue.id}: 块 id 重复 ${b.id}`)
      blockIds.add(b.id)
    }
    // 测验题 id 唯一、答案索引合法
    for (const b of issue.blocks) {
      if (b.type === 'quiz') {
        const qids = new Set()
        for (const q of b.questions) {
          if (qids.has(q.id)) fail(`${issue.id}: 测验题 id 重复 ${q.id}`)
          qids.add(q.id)
          if (q.answer >= q.options.length) fail(`${issue.id}/${q.id}: answer 索引越界`)
        }
      }
    }
    // 富文本中的 [[vocabId]] 引用必须存在于知识点库
    const text = JSON.stringify(issue.blocks)
    for (const m of text.matchAll(/\[\[([a-z0-9-]+)(?:\|[^\]]*)?\]\]/g)) {
      if (!pointIds.has(m[1])) fail(`${issue.id}: 富文本引用了不存在的知识点 [[${m[1]}]]`)
    }
    if (issue.status === 'published') {
      for (const kid of issue.knowledgeIds) {
        if (!pointIds.has(kid)) fail(`${issue.id}: knowledgeIds 引用了不存在的知识点 ${kid}`)
      }
      if (!issue.parentGuide) {
        fail(`${issue.id}: 已发布期缺少 parentGuide（家长深度解读手册）`)
      }
      for (const b of issue.blocks) {
        if (b.type === 'qa-card' && (!b.answer?.parent || b.answer.parent.trim().length < 20)) {
          fail(`${issue.id}/${b.id}: qa-card 缺少完整家长深度解读版 answer.parent`)
        }
        if (b.type === 'open-question' && (!Array.isArray(b.deepDives) || b.deepDives.length < 2)) {
          fail(`${issue.id}/${b.id}: open-question 至少应包含 2 条延伸追问深挖 deepDives`)
        }
      }
    }
  }
  if (issues.length === 0) fail('content/issues/ 下没有任何期')
} else {
  fail('缺少目录: content/issues/')
}

// ---------- 知识点 → 期 的反向引用 ----------
if (existsSync(knowledgePath)) {
  for (const p of readJson(knowledgePath).points ?? []) {
    for (const iid of p.issueIds) {
      if (!issueIds.has(iid)) fail(`知识点 ${p.id}: issueIds 引用了不存在的期 ${iid}`)
    }
    for (const rid of p.relatedIds) {
      if (!pointIds.has(rid)) fail(`知识点 ${p.id}: relatedIds 引用了不存在的知识点 ${rid}`)
    }
  }
}

// ---------- 生态顶栏与浮层层级防复发断言 ----------
const appVuePath = join(root, 'src/App.vue')
if (!existsSync(appVuePath)) {
  fail('缺少入口组件: src/App.vue')
} else {
  const appVue = readFileSync(appVuePath, 'utf8')
  if (!appVue.includes('<igcse-nav active="why" sticky>')) {
    fail('src/App.vue 必须包含 <igcse-nav active="why" sticky>')
  }
}

const zIndexChecks = [
  { file: 'src/components/HoverPopover.vue', minCount: 1, minZ: 100000 },
  { file: 'src/components/SelectionSearch.vue', minCount: 2, minZ: 100000 },
]
for (const { file, minCount, minZ } of zIndexChecks) {
  const fullPath = join(root, file)
  if (!existsSync(fullPath)) {
    fail(`缺少浮层组件: ${file}`)
    continue
  }
  const src = readFileSync(fullPath, 'utf8')
  const matches = [...src.matchAll(/z-index\s*:\s*(\d+)/g)]
  if (matches.length < minCount) {
    fail(`${file} 至少应声明 ${minCount} 处 z-index（当前 ${matches.length} 处）`)
  }
  for (const m of matches) {
    const val = Number(m[1])
    if (val < minZ) {
      fail(`${file} 存在过低层级 z-index: ${val}（必须 >= ${minZ}，严格高于生态顶栏 99990）`)
    }
  }
}

const appHeaderPath = join(root, 'src/components/AppHeader.vue')
if (existsSync(appHeaderPath)) {
  const headerSrc = readFileSync(appHeaderPath, 'utf8')
  if (/\.app-header\s*\{[^}]*top\s*:\s*0\s*;/.test(headerSrc)) {
    fail('src/components/AppHeader.vue 中 .app-header 的 top 不能为 0（会与 52px 吸顶生态顶栏重叠）')
  }
}

// ---------- SEO 与结构化数据防复发断言 ----------
const robotsPath = join(root, 'public/robots.txt')
if (!existsSync(robotsPath)) {
  fail('缺少 SEO 文件: public/robots.txt')
} else {
  const robotsTxt = readFileSync(robotsPath, 'utf8')
  if (!robotsTxt.includes('Sitemap: https://why.igcse.xyz/sitemap.xml')) {
    fail('public/robots.txt 必须声明 Sitemap: https://why.igcse.xyz/sitemap.xml')
  }
}

const sitemapPath = join(root, 'public/sitemap.xml')
if (!existsSync(sitemapPath)) {
  fail('缺少 SEO 文件: public/sitemap.xml')
} else {
  const sitemapXml = readFileSync(sitemapPath, 'utf8')
  if (!sitemapXml.includes('<loc>https://why.igcse.xyz/</loc>')) {
    fail('public/sitemap.xml 必须收录主页 https://why.igcse.xyz/')
  }
  for (const { issue } of issues) {
    if (issue.status === 'published' && !sitemapXml.includes(`#/issue/${issue.slug}`)) {
      fail(`public/sitemap.xml 漏收已发布专题: #/issue/${issue.slug}`)
    }
  }
}

const indexHtmlPath = join(root, 'index.html')
if (!existsSync(indexHtmlPath)) {
  fail('缺少入口文件: index.html')
} else {
  const html = readFileSync(indexHtmlPath, 'utf8')
  const requiredMetaPatterns = [
    { name: 'meta description', re: /<meta[^>]+name=["']description["'][^>]*>/i },
    { name: 'canonical link', re: /<link[^>]+rel=["']canonical["'][^>]+href=["']https:\/\/why\.igcse\.xyz\/["'][^>]*>/i },
    { name: 'og:title', re: /<meta[^>]+property=["']og:title["'][^>]*>/i },
    { name: 'og:description', re: /<meta[^>]+property=["']og:description["'][^>]*>/i },
    { name: 'og:url', re: /<meta[^>]+property=["']og:url["'][^>]+content=["']https:\/\/why\.igcse\.xyz\/["'][^>]*>/i },
  ]
  for (const { name, re } of requiredMetaPatterns) {
    if (!re.test(html)) fail(`index.html 缺少或未规范配置 ${name}`)
  }

  const ldMatch = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i)
  if (!ldMatch) {
    fail('index.html 缺少 <script type="application/ld+json"> 结构化数据')
  } else {
    try {
      const ld = JSON.parse(ldMatch[1])
      const graph = Array.isArray(ld['@graph']) ? ld['@graph'] : [ld]
      const types = new Set(graph.flatMap((n) => (Array.isArray(n['@type']) ? n['@type'] : [n['@type']])))
      if (!types.has('WebSite')) fail('index.html JSON-LD 缺少 @type: WebSite')
      if (!types.has('LearningResource')) fail('index.html JSON-LD 缺少 @type: LearningResource')
    } catch (e) {
      fail(`index.html JSON-LD 无法解析为合法 JSON: ${e.message}`)
    }
  }
}

// ---------- 3D WebGL 显存安全疫苗与第 8 期动力学断言 ----------
const flightDynPath = join(root, 'src/utils/flightDynamics.ts')
if (!existsSync(flightDynPath)) {
  fail('缺少第 8 期简化飞行动力学内核: src/utils/flightDynamics.ts')
}

const j20DemoPath = join(root, 'src/blocks/J20Aero3DDemo.vue')
if (!existsSync(j20DemoPath)) {
  fail('缺少 3D 交互组件: src/blocks/J20Aero3DDemo.vue')
} else {
  const j20Src = readFileSync(j20DemoPath, 'utf8')
  for (const token of ['RoomEnvironment', '不代表真实机型性能或操作数据', 'devicePixelRatio', 'cancelAnimationFrame', '.dispose()']) {
    if (!j20Src.includes(token)) {
      fail(`src/blocks/J20Aero3DDemo.vue 缺少关键教学/显存疫苗标识: ${token}`)
    }
  }
}

// ---------- 第 7 期光学实时引擎、富文本零泄漏与串期文案防复发断言 ----------
const opticsSolverPath = join(root, 'src/utils/opticsSolver.ts')
if (!existsSync(opticsSolverPath)) {
  fail('缺少第 7 期参数化光学求解内核: src/utils/opticsSolver.ts')
}

const scopeDemoPath = join(root, 'src/blocks/ScopeOpticsDemo.vue')
if (!existsSync(scopeDemoPath)) {
  fail('缺少第 7 期光学实验室组件: src/blocks/ScopeOpticsDemo.vue')
} else {
  const scopeSrc = readFileSync(scopeDemoPath, 'utf8')
  for (const token of ['FFP', 'SFP', 'eyeOffset', 'red-dot']) {
    if (!scopeSrc.includes(token)) {
      fail(`src/blocks/ScopeOpticsDemo.vue 缺少核心光学特性标识: ${token}`)
    }
  }
}

const matchPath = join(root, 'src/blocks/BlockMatch.vue')
if (existsSync(matchPath)) {
  const matchSrc = readFileSync(matchPath, 'utf8')
  if (matchSrc.includes('小工人们')) {
    fail('src/blocks/BlockMatch.vue 仍残留生物期专属文案「小工人们」')
  }
}

for (const slug of ['007-toy-scope-optics', '008-j20-aerodynamics']) {
  const p = join(root, 'content/issues', slug, 'index.json')
  if (existsSync(p)) {
    const raw = readFileSync(p, 'utf8')
    if (/\$[A-Za-z0-9_\\]/.test(raw)) {
      fail(`${slug}/index.json 存在裸露 LaTeX 美元符源码泄漏（请改为 Unicode 排印）`)
    }
  }
}

// ---------- 输出 ----------
if (problems.length) {
  console.error(`\n❌ 内容校验未通过（${problems.length} 个问题）:\n`)
  for (const p of problems) console.error(`  • ${p}`)
  console.error()
  process.exit(1)
} else {
  const nIssues = issues.length
  const nPoints = pointIds.size
  console.log(`✅ 内容、生态层级与 SEO 结构化校验通过: ${nIssues} 期 · ${nPoints} 个知识点 · 顶栏 sticky & 浮层 z-index >= 100000 · robots/sitemap/JSON-LD 就绪`)
}
