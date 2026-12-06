<script setup lang="ts">
import { computed, ref } from 'vue'

defineProps<{
  block: { title?: string; instruction?: string }
  issueId?: string
}>()

type ScopeMode = 'toy-tube' | 'galilean' | 'kepler-scope'
type DistanceKey = 'near' | 'mid' | 'far'

const mode = ref<ScopeMode>('kepler-scope')
const mag = ref(4)
const focusOffset = ref(0)
const distance = ref<DistanceKey>('mid')

const effectiveMag = computed(() => (mode.value === 'toy-tube' ? 1 : mag.value))
const fovDegrees = computed(() => {
  if (mode.value === 'toy-tube') return 36
  if (mode.value === 'galilean') return Math.max(4, Math.round(28 / effectiveMag.value))
  return Math.max(3, Math.round(32 / effectiveMag.value))
})

const blurPx = computed(() => {
  if (mode.value === 'toy-tube') return 0
  return Number((Math.abs(focusOffset.value) * 0.65).toFixed(1))
})

const focusStatus = computed(() => {
  if (mode.value === 'toy-tube') return '空筒无镜片 · 无需调焦'
  if (Math.abs(focusOffset.value) <= 1) return '✅ 清晰合焦（实像落在焦平面）'
  return focusOffset.value < 0 ? '🌫️ 镜筒偏短 · 画面模糊' : '🌫️ 镜筒偏长 · 画面模糊'
})

const targetScale = computed(() => {
  const base = distance.value === 'near' ? 0.62 : distance.value === 'mid' ? 0.42 : 0.28
  return Number((base * Math.pow(effectiveMag.value, 0.72)).toFixed(2))
})

const shakeLabel = computed(() => {
  if (effectiveMag.value <= 2) return '很稳（低倍宽视野）'
  if (effectiveMag.value <= 5) return '轻微晃动（需要托稳）'
  return '明显晃动（高倍窄视野，呼吸都会让靶子晃！）'
})

const modeInfo = computed(() => {
  if (mode.value === 'toy-tube') {
    return {
      title: '① 玩具空筒十字线（光沿直线传播）',
      badge: '1× 无放大 · 正立',
      formula: '眼睛 → 十字线中心 → 目标（三点一线）',
      summary:
        'Cloud 生日礼物的玩具瞄准镜外观印着超酷的 1X/6X 刻度，但空筒模式没有放大镜片，靠的是「光沿直线传播」——让眼睛、十字线交点与软靶连成一条直线！',
    }
  }
  if (mode.value === 'galilean') {
    return {
      title: '② 伽利略式（凸物镜 + 凹目镜）',
      badge: `${effectiveMag.value}× 放大 · 直接正立`,
      formula: `放大倍率 M = f₀ / |fₑ| ≈ ${effectiveMag.value}×`,
      summary:
        '平行光线经凸物镜向焦点 F 汇聚，但在还没交汇成倒像前，就被凹目镜重新发散成平行光送进眼睛——所以直接看到正立放大的虚像！缺点是高倍时视野特别窄。',
    }
  }
  return {
    title: '③ 光学瞄准镜（物镜 + 正像镜 + 十字分划线 + 目镜）',
    badge: `${effectiveMag.value}× 放大 · 翻正立像`,
    formula: `放大倍率 M = f₀ / fₑ ≈ ${effectiveMag.value}× · 视场角约 ${fovDegrees.value}°`,
    summary:
      '平行主光轴的光线经凸物镜折射必过焦点 F，过光心的光线方向不变，先成倒立实像；接着中间的「正像镜」把倒像翻转成正立实像，刚好落在十字分划面上，最后由目镜放大送入眼睛！',
  }
})
</script>

<template>
  <section class="card scope-demo">
    <div class="demo-head">
      <span class="demo-tag">🔭 互动光学实验室</span>
      <h3 class="demo-title">{{ block.title || '瞄准镜光路与视野实验室' }}</h3>
      <p v-if="block.instruction" class="demo-inst">{{ block.instruction }}</p>
    </div>

    <div class="safety-strip">
      ⚠️ <strong>光学安全铁律</strong>：绝对不能用任何带镜片的瞄准镜或望远镜直视太阳（凸透镜聚光会瞬间灼伤视网膜）！玩玩具枪严禁对准人眼、面部或小动物，只对着软靶玩。
    </div>

    <div class="mode-row">
      <button type="button" class="mode-btn" :class="{ active: mode === 'toy-tube' }" @click="mode = 'toy-tube'">
        🎯 ① 玩具空筒十字线
      </button>
      <button type="button" class="mode-btn" :class="{ active: mode === 'galilean' }" @click="mode = 'galilean'">
        🔭 ② 伽利略式（凸+凹）
      </button>
      <button type="button" class="mode-btn" :class="{ active: mode === 'kepler-scope' }" @click="mode = 'kepler-scope'">
        🔬 ③ 真光学瞄准镜（含正像镜）
      </button>
    </div>

    <div class="dual-stage">
      <div class="panel ray-panel">
        <div class="panel-bar">
          <span class="p-title">📐 光学光路剖面图</span>
          <span class="p-badge">{{ modeInfo.badge }}</span>
        </div>

        <svg viewBox="0 0 460 220" class="ray-svg" aria-label="瞄准镜光学光路示意图">
          <rect x="4" y="4" width="452" height="212" rx="12" fill="#0f172a" />
          <line x1="16" y1="110" x2="444" y2="110" stroke="#475569" stroke-width="1.2" stroke-dasharray="6 4" />
          <text x="26" y="102" font-size="9.5" fill="#94a3b8">主光轴</text>

          <line x1="36" y1="110" x2="36" y2="62" stroke="#f59e0b" stroke-width="3" />
          <polygon points="36,54 30,66 42,66" fill="#f59e0b" />
          <text x="36" y="132" text-anchor="middle" font-size="10" fill="#fde68a" font-weight="700">远方气球靶</text>

          <template v-if="mode === 'toy-tube'">
            <rect x="110" y="56" width="240" height="108" rx="8" fill="rgba(148,163,184,0.12)" stroke="#64748b" stroke-width="2" />
            <line x1="36" y1="62" x2="398" y2="110" stroke="#38bdf8" stroke-width="2" />
            <line x1="36" y1="110" x2="398" y2="110" stroke="#facc15" stroke-width="2" />
            <line x1="230" y1="62" x2="230" y2="158" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="4 3" />
            <circle cx="230" cy="110" r="5" fill="none" stroke="#ef4444" stroke-width="1.8" />
            <text x="230" y="46" text-anchor="middle" font-size="10.5" fill="#fca5a5" font-weight="700">空筒十字准星（无透镜）</text>
            <text x="230" y="185" text-anchor="middle" font-size="10.5" fill="#cbd5e1">光沿直线传播：目标 → 十字线 → 眼睛 三点一线</text>
          </template>

          <template v-else-if="mode === 'galilean'">
            <path d="M 122 50 Q 134 110 122 170 Q 110 110 122 50 Z" fill="rgba(56,189,248,0.35)" stroke="#38bdf8" stroke-width="2" />
            <text x="122" y="38" text-anchor="middle" font-size="10" fill="#7dd3fc" font-weight="700">凸物镜</text>
            <path d="M 294 64 L 314 64 Q 305 110 314 156 L 294 156 Q 303 110 294 64 Z" fill="rgba(167,139,250,0.35)" stroke="#a78bfa" stroke-width="2" />
            <text x="304" y="52" text-anchor="middle" font-size="10" fill="#c4b5fd" font-weight="700">凹目镜</text>
            <circle cx="352" cy="110" r="3.5" fill="#f43f5e" />
            <text x="352" y="128" text-anchor="middle" font-size="10" fill="#fda4af" font-weight="700">焦点 F</text>
            <line x1="36" y1="74" x2="122" y2="74" stroke="#38bdf8" stroke-width="2" />
            <line x1="122" y1="74" x2="304" y2="102" stroke="#38bdf8" stroke-width="2" />
            <line x1="304" y1="102" x2="352" y2="110" stroke="#38bdf8" stroke-width="1.3" stroke-dasharray="4 3" opacity="0.6" />
            <line x1="304" y1="102" x2="395" y2="102" stroke="#22d3ee" stroke-width="2" />
            <line x1="36" y1="146" x2="122" y2="146" stroke="#38bdf8" stroke-width="2" />
            <line x1="122" y1="146" x2="304" y2="118" stroke="#38bdf8" stroke-width="2" />
            <line x1="304" y1="118" x2="352" y2="110" stroke="#38bdf8" stroke-width="1.3" stroke-dasharray="4 3" opacity="0.6" />
            <line x1="304" y1="118" x2="395" y2="118" stroke="#22d3ee" stroke-width="2" />
            <text x="216" y="196" text-anchor="middle" font-size="10" fill="#cbd5e1">光线未交错即被凹目镜拉平 → 直接看到正立放大虚像</text>
          </template>

          <template v-else>
            <path d="M 102 48 Q 114 110 102 172 Q 90 110 102 48 Z" fill="rgba(56,189,248,0.35)" stroke="#38bdf8" stroke-width="2" />
            <text x="102" y="36" text-anchor="middle" font-size="10" fill="#7dd3fc" font-weight="700">凸物镜</text>

            <circle cx="176" cy="110" r="3.5" fill="#f43f5e" />
            <text x="176" y="96" text-anchor="middle" font-size="9.5" fill="#fda4af" font-weight="700">F₁</text>
            <line x1="186" y1="110" x2="186" y2="142" stroke="#fb7185" stroke-width="2.5" />
            <polygon points="186,149 181,139 191,139" fill="#fb7185" />
            <text x="186" y="166" text-anchor="middle" font-size="9.5" fill="#fda4af">倒立实像</text>

            <path d="M 244 62 Q 254 110 244 158 Q 234 110 244 62 Z" fill="rgba(52,211,153,0.35)" stroke="#34d399" stroke-width="2" />
            <text x="244" y="48" text-anchor="middle" font-size="10" fill="#6ee7b7" font-weight="700">正像镜</text>

            <line x1="306" y1="64" x2="306" y2="156" stroke="#ef4444" stroke-width="1.4" stroke-dasharray="3 3" />
            <line x1="306" y1="110" x2="306" y2="76" stroke="#4ade80" stroke-width="2.5" />
            <polygon points="306,69 301,79 311,79" fill="#4ade80" />
            <text x="306" y="172" text-anchor="middle" font-size="9.5" fill="#86efac">翻正实像+十字线</text>

            <path d="M 358 62 Q 368 110 358 158 Q 348 110 358 62 Z" fill="rgba(251,191,36,0.35)" stroke="#fbbf24" stroke-width="2" />
            <text x="358" y="48" text-anchor="middle" font-size="10" fill="#fde68a" font-weight="700">凸目镜</text>

            <line x1="36" y1="62" x2="102" y2="62" stroke="#38bdf8" stroke-width="2" />
            <line x1="102" y1="62" x2="176" y2="110" stroke="#38bdf8" stroke-width="2" />
            <line x1="176" y1="110" x2="186" y2="116" stroke="#38bdf8" stroke-width="1.8" />
            <line x1="186" y1="116" x2="244" y2="146" stroke="#38bdf8" stroke-width="1.8" />
            <line x1="244" y1="146" x2="306" y2="76" stroke="#34d399" stroke-width="2" />
            <line x1="306" y1="76" x2="358" y2="88" stroke="#fbbf24" stroke-width="2" />
            <line x1="358" y1="88" x2="396" y2="102" stroke="#fbbf24" stroke-width="2" />

            <line x1="36" y1="62" x2="102" y2="110" stroke="#facc15" stroke-width="1.8" />
            <line x1="102" y1="110" x2="186" y2="144" stroke="#facc15" stroke-width="1.8" />
            <line x1="186" y1="144" x2="244" y2="110" stroke="#facc15" stroke-width="1.8" />
            <line x1="244" y1="110" x2="306" y2="76" stroke="#4ade80" stroke-width="1.8" />

            <text x="220" y="200" text-anchor="middle" font-size="9.5" fill="#cbd5e1">蓝线平行入射必过焦点 F₁ · 黄线过光心直行不变 → 正像镜翻正后由目镜放大</text>
          </template>

          <g transform="translate(414, 110)">
            <ellipse cx="0" cy="0" rx="14" ry="9" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5" />
            <circle cx="-4" cy="0" r="5" fill="#1e293b" />
            <circle cx="-6" cy="-2" r="1.6" fill="#fff" />
            <text x="0" y="22" text-anchor="middle" font-size="10" fill="#e2e8f0" font-weight="700">眼睛</text>
          </g>
        </svg>
      </div>

      <div class="panel view-panel">
        <div class="panel-bar">
          <span class="p-title">🎯 模拟瞄准镜圆形视野</span>
          <span class="p-badge">FOV ≈ {{ fovDegrees }}°</span>
        </div>

        <div class="eyepiece-shell">
          <div class="scope-circle">
            <div
              class="scene-layer"
              :style="{
                transform: `scale(${targetScale})`,
                filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
              }"
            >
              <div class="sky-bg" />
              <div class="ground-bg" />
              <span class="tree left-tree">🌲</span>
              <span class="tree right-tree">🌳</span>
              <div class="target-balloon" aria-label="生日气球软靶">
                <div class="balloon-body">🎂</div>
                <div class="balloon-ring" />
                <div class="balloon-string" />
              </div>
            </div>

            <svg viewBox="0 0 200 200" class="reticle-svg" aria-hidden="true">
              <line x1="100" y1="8" x2="100" y2="192" stroke="rgba(15,23,42,0.85)" stroke-width="1.3" />
              <line x1="8" y1="100" x2="192" y2="100" stroke="rgba(15,23,42,0.85)" stroke-width="1.3" />
              <line x1="94" y1="70" x2="106" y2="70" stroke="rgba(15,23,42,0.85)" stroke-width="1.2" />
              <line x1="94" y1="130" x2="106" y2="130" stroke="rgba(15,23,42,0.85)" stroke-width="1.2" />
              <line x1="70" y1="94" x2="70" y2="106" stroke="rgba(15,23,42,0.85)" stroke-width="1.2" />
              <line x1="130" y1="94" x2="130" y2="106" stroke="rgba(15,23,42,0.85)" stroke-width="1.2" />
              <circle cx="100" cy="100" r="2.6" fill="#ef4444" />
            </svg>

            <span class="hud-mag">{{ effectiveMag }}×</span>
          </div>
        </div>

        <div class="view-stats">
          <div>🔍 <strong>调焦状态</strong>：{{ focusStatus }}</div>
          <div>✋ <strong>手抖体感</strong>：{{ shakeLabel }}</div>
        </div>
      </div>
    </div>

    <div class="controls-grid">
      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>🔭 放大倍率（物镜焦距比）</span>
          <strong>{{ effectiveMag }}×</strong>
        </div>
        <input v-model.number="mag" type="range" min="1" max="8" step="1" :disabled="mode === 'toy-tube'" />
        <small>
          {{ mode === 'toy-tube' ? '玩具空筒模式无透镜，倍率固定为 1×' : '拉高倍率：气球变大，但两侧大树跑出视野（FOV 变窄）！' }}
        </small>
      </div>

      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>🎛️ 调焦旋钮</span>
          <strong>{{ focusOffset === 0 ? '精准合焦 (0)' : focusOffset > 0 ? `+${focusOffset}` : focusOffset }}</strong>
        </div>
        <input v-model.number="focusOffset" type="range" min="-10" max="10" step="1" :disabled="mode === 'toy-tube'" />
        <small>旋动调焦环，让实像准确落到十字分划面上画面最清晰。</small>
      </div>

      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>📏 目标气球远近</span>
          <strong>{{ distance === 'near' ? '近处 15m' : distance === 'mid' ? '中距 50m' : '远处 120m' }}</strong>
        </div>
        <div class="dist-row">
          <button type="button" class="mini-btn" :class="{ active: distance === 'near' }" @click="distance = 'near'">近 15m</button>
          <button type="button" class="mini-btn" :class="{ active: distance === 'mid' }" @click="distance = 'mid'">中 50m</button>
          <button type="button" class="mini-btn" :class="{ active: distance === 'far' }" @click="distance = 'far'">远 120m</button>
        </div>
        <small>目标越远视角越小，越需要较高倍率放大。</small>
      </div>
    </div>

    <div class="summary-box">
      <div class="sum-head">
        <strong>{{ modeInfo.title }}</strong>
        <code class="sum-formula">{{ modeInfo.formula }}</code>
      </div>
      <p class="sum-text">{{ modeInfo.summary }}</p>
    </div>
  </section>
</template>

<style scoped>
.scope-demo {
  border: 2px solid var(--brand-soft);
  background: linear-gradient(180deg, #fff 0%, #fffcf7 100%);
}

.demo-head {
  margin-bottom: 10px;
}

.demo-tag {
  display: inline-block;
  font-size: 12px;
  font-weight: 800;
  color: var(--brand-deep);
  background: var(--brand-soft);
  padding: 3px 10px;
  border-radius: 999px;
  margin-bottom: 6px;
}

.demo-title {
  font-size: 19px;
  color: var(--ink);
}

.demo-inst {
  font-size: 14px;
  color: var(--ink-soft);
  margin: 4px 0 0;
}

.safety-strip {
  background: var(--danger-soft);
  border: 1.5px solid #fca5a5;
  color: #991b1b;
  border-radius: 12px;
  padding: 10px 13px;
  font-size: 13px;
  line-height: 1.55;
  margin-bottom: 12px;
}

.mode-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.mode-btn {
  padding: 7px 13px;
  border-radius: 999px;
  background: #f5efe6;
  border: 1.5px solid var(--line);
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
  transition: all 0.15s ease;
}

.mode-btn.active {
  background: var(--brand-soft);
  border-color: var(--brand-deep);
  color: var(--brand-deep);
}

.dual-stage {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 12px;
  margin-bottom: 14px;
}

.panel {
  background: #fff;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.panel-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.p-title {
  font-size: 13px;
  font-weight: 800;
  color: var(--ink);
}

.p-badge {
  font-size: 11.5px;
  font-weight: 800;
  background: #f1f5f9;
  color: #334155;
  padding: 2px 8px;
  border-radius: 999px;
}

.ray-svg {
  width: 100%;
  height: auto;
  display: block;
}

.eyepiece-shell {
  display: flex;
  justify-content: center;
  align-items: center;
  background: #0f172a;
  border-radius: 12px;
  padding: 12px;
}

.scope-circle {
  position: relative;
  width: 176px;
  height: 176px;
  border-radius: 50%;
  overflow: hidden;
  border: 5px solid #334155;
  box-shadow: inset 0 0 22px rgba(0, 0, 0, 0.55);
  background: #bae6fd;
}

.scene-layer {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.25s ease, filter 0.2s ease;
}

.sky-bg {
  position: absolute;
  inset: 0 0 42% 0;
  background: linear-gradient(180deg, #7dd3fc 0%, #e0f2fe 100%);
}

.ground-bg {
  position: absolute;
  inset: 58% 0 0 0;
  background: linear-gradient(180deg, #86efac 0%, #4ade80 100%);
}

.tree {
  position: absolute;
  top: 42%;
  font-size: 26px;
  user-select: none;
}

.left-tree { left: 10%; }
.right-tree { right: 10%; }

.target-balloon {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.balloon-body {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #fef08a, #f97316);
  border: 2px solid #ea580c;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.2);
}

.balloon-ring {
  width: 8px;
  height: 4px;
  background: #c2410c;
  border-radius: 2px;
}

.balloon-string {
  width: 1.5px;
  height: 22px;
  background: #475569;
}

.reticle-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 3;
}

.hud-mag {
  position: absolute;
  bottom: 8px;
  right: 12px;
  z-index: 4;
  font-size: 11px;
  font-weight: 800;
  color: #fff;
  background: rgba(15, 23, 42, 0.72);
  padding: 1px 6px;
  border-radius: 999px;
}

.view-stats {
  font-size: 12px;
  color: var(--ink-soft);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.controls-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 12px;
}

.ctrl-card {
  background: #fff;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ctrl-top {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--ink);
}

.ctrl-card input[type='range'] {
  width: 100%;
  padding: 0;
  border: none;
  accent-color: var(--brand-deep);
}

.ctrl-card small {
  font-size: 11px;
  color: var(--ink-soft);
  line-height: 1.4;
}

.dist-row {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}

.mini-btn {
  padding: 5px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: #f5efe6;
  border: 1.5px solid var(--line);
  color: var(--ink);
}

.mini-btn.active {
  background: var(--brand-soft);
  border-color: var(--brand-deep);
  color: var(--brand-deep);
}

.summary-box {
  background: #f8fafc;
  border: 1.5px solid #cbd5e1;
  border-radius: 12px;
  padding: 12px 14px;
}

.sum-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 5px;
  font-size: 13.5px;
  color: #0f172a;
}

.sum-formula {
  font-size: 12px;
  background: #e2e8f0;
  color: #1e293b;
  padding: 2px 8px;
  border-radius: 6px;
}

.sum-text {
  margin: 0;
  font-size: 13.5px;
  color: #334155;
  line-height: 1.58;
}

@media (max-width: 760px) {
  .dual-stage,
  .controls-grid {
    grid-template-columns: 1fr;
  }
}
</style>
