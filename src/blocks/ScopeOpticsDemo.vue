<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  idealFocusKnobForDistance,
  solveOptics,
  type RedDotType,
  type ReticlePlane,
  type ScopeMode,
  type TargetDistM,
} from '../utils/opticsSolver'

defineProps<{
  block: { title?: string; instruction?: string }
  issueId?: string
}>()

const mode = ref<ScopeMode>('kepler-scope')
const magnification = ref(4)
const focusOffset = ref(0)
const targetDistM = ref<TargetDistM>(50)
const eyeOffsetX = ref(0)
const eyeReliefMm = ref(85)
const reticlePlane = ref<ReticlePlane>('FFP')
const windageClicks = ref(0)
const elevationClicks = ref(5)
const redDotType = ref<RedDotType>('spherical')
const handheld = ref(false)

// 平滑倍率关联手抖微振（带 raf 完整清理）
const shakeX = ref(0)
const shakeY = ref(0)
let rafId: number | null = null
let startTs = 0

function tickShake(ts: number) {
  if (!startTs) startTs = ts
  const t = (ts - startTs) / 1000
  if (handheld.value) {
    const amp = sol.value.effectiveMag * 1.15
    shakeX.value = Number((Math.sin(t * 3.1) * amp + Math.cos(t * 7.3) * amp * 0.35).toFixed(2))
    shakeY.value = Number((Math.cos(t * 2.7) * amp + Math.sin(t * 6.4) * amp * 0.35).toFixed(2))
  } else {
    shakeX.value = 0
    shakeY.value = 0
  }
  rafId = requestAnimationFrame(tickShake)
}

onMounted(() => {
  rafId = requestAnimationFrame(tickShake)
})

onBeforeUnmount(() => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
})

const sol = computed(() =>
  solveOptics({
    mode: mode.value,
    magnification: magnification.value,
    focusOffset: focusOffset.value,
    targetDistM: targetDistM.value,
    eyeOffsetX: eyeOffsetX.value,
    eyeReliefMm: eyeReliefMm.value,
    reticlePlane: reticlePlane.value,
    windageClicks: windageClicks.value,
    elevationClicks: elevationClicks.value,
    redDotType: redDotType.value,
  }),
)

function pointsToSvg(pts: { x: number; y: number }[]) {
  return pts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')
}

function autoFocus() {
  focusOffset.value = idealFocusKnobForDistance(targetDistM.value)
}

function resetZero() {
  windageClicks.value = 0
  elevationClicks.value = targetDistM.value === 15 ? 2 : targetDistM.value === 50 ? 5 : 10
}
</script>

<template>
  <section class="card scope-demo">
    <div class="demo-head">
      <span class="demo-tag">🔭 参数化实时光学实验室</span>
      <h3 class="demo-title">{{ block.title || '瞄准镜实时光路追迹与高真视野实验室' }}</h3>
      <p v-if="block.instruction" class="demo-inst">{{ block.instruction }}</p>
    </div>

    <div class="safety-strip">
      ⚠️ <strong>光学安全铁律</strong>：绝对不能用任何带镜片的瞄准镜或望远镜直视太阳（凸透镜聚光会瞬间灼伤视网膜）！玩玩具枪严禁对准人眼、面部或小动物，只对着软靶玩。
    </div>

    <!-- 1. 四种结构模式切换 -->
    <div class="mode-row">
      <button type="button" class="mode-btn" :class="{ active: mode === 'toy-tube' }" @click="mode = 'toy-tube'">
        🎯 ① 玩具空筒十字线
      </button>
      <button type="button" class="mode-btn" :class="{ active: mode === 'galilean' }" @click="mode = 'galilean'">
        🔭 ② 伽利略式（凸+凹）
      </button>
      <button type="button" class="mode-btn" :class="{ active: mode === 'kepler-scope' }" @click="mode = 'kepler-scope'">
        🔬 ③ 开普勒变倍瞄准镜
      </button>
      <button type="button" class="mode-btn" :class="{ active: mode === 'red-dot' }" @click="mode = 'red-dot'">
        🔴 ④ 1× 反射式红点镜
      </button>
    </div>

    <!-- 红点镜子模式对比条 -->
    <div v-if="mode === 'red-dot'" class="sub-toggle">
      <span>红点镜片对比：</span>
      <button
        type="button"
        class="mini-btn"
        :class="{ active: redDotType === 'spherical' }"
        @click="redDotType = 'spherical'"
      >
        ✅ 真球面镀膜分光镜（近轴低视差）
      </button>
      <button
        type="button"
        class="mini-btn"
        :class="{ active: redDotType === 'flat-toy' }"
        @click="redDotType = 'flat-toy'"
      >
        🧸 玩具平面塑料片（歪头剧烈跑偏）
      </button>
    </div>

    <!-- FFP / SFP 切换条 -->
    <div v-if="mode === 'kepler-scope'" class="sub-toggle">
      <span>分划板位置：</span>
      <button type="button" class="mini-btn" :class="{ active: reticlePlane === 'FFP' }" @click="reticlePlane = 'FFP'">
        FFP 前置（刻度随倍率同比例放大）
      </button>
      <button type="button" class="mini-btn" :class="{ active: reticlePlane === 'SFP' }" @click="reticlePlane = 'SFP'">
        SFP 后置（刻度恒定，标定倍率 6× 准确）
      </button>
    </div>

    <!-- 2. 双视窗联动：实时光路追迹 SVG + 全矢量圆形靶场视野 -->
    <div class="dual-stage">
      <!-- 左：实时薄透镜光路剖面 -->
      <div class="panel ray-panel">
        <div class="panel-bar">
          <span class="p-title">📐 实时光路追迹剖面</span>
          <span class="p-badge">{{ sol.statusBadge }}</span>
        </div>

        <svg viewBox="0 0 520 240" class="ray-svg" aria-label="参数化薄透镜实时光路追迹图">
          <rect x="2" y="2" width="516" height="236" rx="12" fill="#0b1220" />
          <!-- 镜筒半透明外壳剖面 -->
          <rect
            x="92"
            y="44"
            width="342"
            height="152"
            rx="16"
            fill="rgba(148,163,184,0.08)"
            stroke="#334155"
            stroke-width="1.8"
          />
          <!-- 主光轴 -->
          <line x1="16" :y1="sol.axisY" x2="504" :y2="sol.axisY" stroke="#475569" stroke-width="1.2" stroke-dasharray="6 4" />

          <!-- 远方物点箭头 -->
          <line x1="32" :y1="sol.axisY" x2="32" :y2="sol.axisY - 40" stroke="#f59e0b" stroke-width="3" />
          <polygon :points="`32,${sol.axisY - 48} 26,${sol.axisY - 36} 38,${sol.axisY - 36}`" fill="#f59e0b" />
          <text x="38" :y="sol.axisY + 20" text-anchor="middle" font-size="12" fill="#fde68a" font-weight="700">目标</text>

          <!-- 模式 ① 玩具空筒 -->
          <template v-if="mode === 'toy-tube'">
            <line :x1="sol.reticleX" y1="54" :x2="sol.reticleX" y2="186" stroke="#ef4444" stroke-width="2" stroke-dasharray="5 3" />
            <circle :cx="sol.reticleX" :cy="sol.axisY" r="5" fill="none" stroke="#ef4444" stroke-width="2" />
            <text :x="sol.reticleX" y="34" text-anchor="middle" font-size="12" fill="#fca5a5" font-weight="700">空筒十字线</text>
          </template>

          <!-- 模式 ② 伽利略式 -->
          <template v-else-if="mode === 'galilean'">
            <path
              :d="`M ${sol.objX} 54 Q ${sol.objX + 14} ${sol.axisY} ${sol.objX} 186 Q ${sol.objX - 14} ${sol.axisY} ${sol.objX} 54 Z`"
              fill="rgba(56,189,248,0.3)"
              stroke="#38bdf8"
              stroke-width="2"
            />
            <text :x="sol.objX" y="34" text-anchor="middle" font-size="12" fill="#7dd3fc" font-weight="700">凸物镜</text>

            <path
              :d="`M ${sol.eyeLensX - 10} 66 L ${sol.eyeLensX + 10} 66 Q ${sol.eyeLensX + 2} ${sol.axisY} ${sol.eyeLensX + 10} 174 L ${sol.eyeLensX - 10} 174 Q ${sol.eyeLensX - 2} ${sol.axisY} ${sol.eyeLensX - 10} 66 Z`"
              fill="rgba(167,139,250,0.32)"
              stroke="#a78bfa"
              stroke-width="2"
            />
            <text :x="sol.eyeLensX" y="34" text-anchor="middle" font-size="12" fill="#c4b5fd" font-weight="700">凹目镜</text>

            <circle :cx="sol.f1X" :cy="sol.axisY" r="4" fill="#f43f5e" />
            <text :x="sol.f1X" :y="sol.axisY + 20" text-anchor="middle" font-size="12" fill="#fda4af" font-weight="700">共焦点 F</text>
          </template>

          <!-- 模式 ④ 1× 反射式红点镜 -->
          <template v-else-if="mode === 'red-dot'">
            <path
              v-if="redDotType === 'spherical'"
              d="M 284 62 Q 266 120 284 178"
              fill="none"
              stroke="#ef4444"
              stroke-width="4"
            />
            <line v-else x1="275" y1="62" x2="275" y2="178" stroke="#f97316" stroke-width="4" />
            <text x="275" y="34" text-anchor="middle" font-size="12" fill="#fca5a5" font-weight="700">
              {{ redDotType === 'spherical' ? '球面半透分光镜' : '平面塑料片' }}
            </text>
            <circle cx="205" :cy="sol.axisY + 52" r="6" fill="#ef4444" />
            <text x="205" :y="sol.axisY + 72" text-anchor="middle" font-size="12" fill="#fca5a5" font-weight="700">LED 红点源</text>
          </template>

          <!-- 模式 ③ 开普勒变倍光学瞄准镜 -->
          <template v-else>
            <!-- 物镜 -->
            <path
              :d="`M ${sol.objX} 54 Q ${sol.objX + 13} ${sol.axisY} ${sol.objX} 186 Q ${sol.objX - 13} ${sol.axisY} ${sol.objX} 54 Z`"
              fill="rgba(56,189,248,0.3)"
              stroke="#38bdf8"
              stroke-width="2"
            />
            <text :x="sol.objX" y="34" text-anchor="middle" font-size="12" fill="#7dd3fc" font-weight="700">物镜</text>

            <!-- 焦点 F1 -->
            <circle :cx="sol.f1X" :cy="sol.axisY" r="3.5" fill="#f43f5e" />
            <text :x="sol.f1X" :y="sol.axisY - 10" text-anchor="middle" font-size="12" fill="#fda4af" font-weight="700">F₁</text>

            <!-- 倒立第一实像 -->
            <line :x1="sol.img1X" :y1="sol.axisY" :x2="sol.img1X" :y2="sol.img1TipY" stroke="#fb7185" stroke-width="2.6" />
            <circle :cx="sol.img1X" :cy="sol.img1TipY" r="3.2" fill="#fb7185" />

            <!-- 滑动中段正像变倍组 -->
            <path
              :d="`M ${sol.erectorX} 64 Q ${sol.erectorX + 10} ${sol.axisY} ${sol.erectorX} 176 Q ${sol.erectorX - 10} ${sol.axisY} ${sol.erectorX} 64 Z`"
              fill="rgba(52,211,153,0.32)"
              stroke="#34d399"
              stroke-width="2"
            />
            <text :x="sol.erectorX" y="34" text-anchor="middle" font-size="12" fill="#6ee7b7" font-weight="700">正像变倍组</text>

            <!-- 固定分划板平面 -->
            <line :x1="sol.reticleX" y1="62" :x2="sol.reticleX" y2="178" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="4 3" />
            <text :x="sol.reticleX" y="212" text-anchor="middle" font-size="12" fill="#fca5a5" font-weight="700">分划板</text>

            <!-- 翻正后的正立第二实像 -->
            <line :x1="sol.img2X" :y1="sol.axisY" :x2="sol.img2X" :y2="sol.img2TipY" stroke="#4ade80" stroke-width="2.6" />
            <circle :cx="sol.img2X" :cy="sol.img2TipY" r="3.2" fill="#4ade80" />

            <!-- 目镜 -->
            <path
              :d="`M ${sol.eyeLensX} 64 Q ${sol.eyeLensX + 10} ${sol.axisY} ${sol.eyeLensX} 176 Q ${sol.eyeLensX - 10} ${sol.axisY} ${sol.eyeLensX} 64 Z`"
              fill="rgba(251,191,36,0.32)"
              stroke="#fbbf24"
              stroke-width="2"
            />
            <text :x="sol.eyeLensX" y="34" text-anchor="middle" font-size="12" fill="#fde68a" font-weight="700">目镜</text>
          </template>

          <!-- 实时追迹出的全部特征光线 -->
          <polyline
            v-for="r in sol.rays"
            :key="r.id"
            :points="pointsToSvg(r.points)"
            fill="none"
            :stroke="r.color"
            stroke-width="2"
            :stroke-dasharray="r.dashed ? '6 4' : undefined"
            opacity="0.92"
          />

          <!-- 人眼（随眼位偏心微移） -->
          <g :transform="`translate(${sol.eyeX}, ${sol.axisY + eyeOffsetX * 1.1})`">
            <ellipse cx="0" cy="0" rx="15" ry="10" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.6" />
            <circle cx="-4" cy="0" r="5" fill="#1e293b" />
            <circle cx="-6" cy="-2" r="1.6" fill="#fff" />
            <text x="0" y="26" text-anchor="middle" font-size="12" fill="#e2e8f0" font-weight="700">眼睛</text>
          </g>
        </svg>

        <div class="ray-legend">
          <span><i class="sw" style="background: #38bdf8" />平行入射必过焦点</span>
          <span><i class="sw dash" style="border-color: #facc15" />过光心直行零折弯</span>
          <span><i class="sw dash" style="border-color: #4ade80" />过前焦点平行折射</span>
        </div>
      </div>

      <!-- 右：高真全矢量靶场圆形视野 -->
      <div class="panel view-panel">
        <div class="panel-bar">
          <span class="p-title">🎯 模拟光学圆形视野</span>
          <span class="p-badge">FOV ≈ {{ sol.fovDeg }}°</span>
        </div>

        <div class="eyepiece-shell">
          <div class="scope-circle" :style="{ filter: `brightness(${sol.brightness})` }">
            <!-- 固定填满圆形视野的独立蓝天草地（1× 绝不缩成小方块！） -->
            <svg viewBox="0 0 220 220" class="fov-svg" aria-label="瞄准镜模拟矢量靶场视野">
              <defs>
                <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#60a5fa" />
                  <stop offset="100%" stop-color="#dbeafe" />
                </linearGradient>
                <linearGradient id="grassGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#86efac" />
                  <stop offset="100%" stop-color="#22c55e" />
                </linearGradient>
              </defs>
              <rect x="0" y="0" width="220" height="114" fill="url(#skyGrad)" />
              <rect x="0" y="114" width="220" height="106" fill="url(#grassGrad)" />
              <line x1="0" y1="114" x2="220" y2="114" stroke="#16a34a" stroke-width="1" opacity="0.5" />

              <!-- 随倍率、距离、视差、手抖精确变换的矢量靶场层 -->
              <g
                :transform="`translate(${110 + sol.parallaxShiftPx + shakeX}, ${110 + shakeY}) scale(${sol.targetScale})`"
                :style="{ filter: sol.blurPx > 0 ? `blur(${sol.blurPx}px)` : 'none' }"
              >
                <!-- 左右参照松树（高倍时真实跑出视野边界） -->
                <g transform="translate(-76, 4)">
                  <rect x="-3" y="2" width="6" height="14" fill="#78350f" />
                  <polygon points="0,-28 -16,4 16,4" fill="#15803d" />
                  <polygon points="0,-18 -13,2 13,2" fill="#166534" />
                </g>
                <g transform="translate(76, 4)">
                  <rect x="-3" y="2" width="6" height="14" fill="#78350f" />
                  <polygon points="0,-26 -15,4 15,4" fill="#15803d" />
                </g>

                <!-- 靶架与同心十环矢量软靶（直径代表 30cm） -->
                <rect x="-2" y="16" width="4" height="22" fill="#64748b" />
                <circle cx="0" cy="0" r="22" fill="#fff" stroke="#334155" stroke-width="1.2" />
                <circle cx="0" cy="0" r="16" fill="#38bdf8" />
                <circle cx="0" cy="0" r="10" fill="#facc15" />
                <circle cx="0" cy="0" r="4.5" fill="#ef4444" />
                <circle cx="0" cy="0" r="1.5" fill="#fff" />

                <!-- 测距标尺杆（旁标 30cm） -->
                <line x1="28" y1="-22" x2="28" y2="22" stroke="#1e293b" stroke-width="1.2" />
                <line x1="25" y1="-22" x2="31" y2="-22" stroke="#1e293b" stroke-width="1.2" />
                <line x1="25" y1="22" x2="31" y2="22" stroke="#1e293b" stroke-width="1.2" />
                <text x="33" y="4" font-size="7" fill="#0f172a" font-weight="700">30cm</text>

                <!-- 模拟软弹落点 POI（随 UP/DN & R/L 归零移动） -->
                <circle
                  v-if="mode === 'kepler-scope'"
                  :cx="sol.poiX / Math.max(0.4, sol.targetScale)"
                  :cy="sol.poiY / Math.max(0.4, sol.targetScale)"
                  r="2.4"
                  fill="#0f172a"
                  stroke="#fef08a"
                  stroke-width="1"
                />
              </g>

              <!-- 分划线层（伽利略式无内部焦平面故隐藏分划线！） -->
              <g v-if="mode === 'kepler-scope'" :transform="`translate(110, 110) scale(${sol.reticleScale})`">
                <line x1="0" y1="-108" x2="0" y2="108" stroke="rgba(15,23,42,0.88)" stroke-width="1.1" />
                <line x1="-108" y1="0" x2="108" y2="0" stroke="rgba(15,23,42,0.88)" stroke-width="1.1" />
                <!-- 密位刻度 (MRAD) -->
                <template v-for="k in [-45, -30, -15, 15, 30, 45]" :key="k">
                  <line :x1="k" y1="-4" :x2="k" y2="4" stroke="#0f172a" stroke-width="1" />
                  <line x1="-4" :y1="k" x2="4" :y2="k" stroke="#0f172a" stroke-width="1" />
                </template>
                <circle cx="0" cy="0" r="2" fill="#ef4444" />
              </g>

              <g v-else-if="mode === 'toy-tube'" transform="translate(110, 110)">
                <line x1="0" y1="-108" x2="0" y2="108" stroke="#0f172a" stroke-width="1.8" />
                <line x1="-108" y1="0" x2="108" y2="0" stroke="#0f172a" stroke-width="1.8" />
                <circle cx="0" cy="0" r="7" fill="none" stroke="#ef4444" stroke-width="1.6" />
              </g>

              <g v-else-if="mode === 'red-dot'" transform="translate(110, 110)">
                <circle cx="0" cy="0" r="4" fill="#ef4444" opacity="0.92" />
                <circle cx="0" cy="0" r="14" fill="none" stroke="#ef4444" stroke-width="1.1" opacity="0.55" />
              </g>
            </svg>

            <!-- 眼距偏移黑月牙阴影 (Scope Shadow) -->
            <div
              v-if="sol.shadowInsetPct > 0"
              class="scope-shadow"
              :style="{
                boxShadow: `inset ${sol.shadowOffsetX}px 0 ${Math.round(sol.shadowInsetPct * 1.4)}px ${Math.round(sol.shadowInsetPct * 0.95)}px rgba(2, 6, 23, 0.94)`,
              }"
            />
          </div>
        </div>

        <!-- 移出圆形裁切区的外部 HUD 仪表条（绝不被切！） -->
        <div class="hud-strip">
          <span>倍率 <strong>{{ sol.effectiveMag }}×</strong></span>
          <span>出瞳 <strong>{{ sol.exitPupilMm }} mm</strong></span>
          <span>亮度 <strong>{{ Math.round(sol.brightness * 100) }}%</strong></span>
          <span>视差偏移 <strong>{{ Math.abs(sol.parallaxShiftPx) }} px</strong></span>
        </div>
      </div>
    </div>

    <!-- 3. 强因果光学控制面板 -->
    <div class="controls-grid">
      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>🔭 放大倍率</span>
          <strong>{{ sol.effectiveMag }}×</strong>
        </div>
        <input
          v-model.number="magnification"
          type="range"
          min="1"
          max="8"
          step="1"
          :disabled="mode === 'toy-tube' || mode === 'red-dot'"
        />
        <small>观察高倍时两侧松树跑出视野，且出瞳缩小使画面连续柔和变暗。</small>
      </div>

      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>🎛️ 侧调焦旋钮</span>
          <strong>{{ focusOffset }} <button v-if="mode === 'kepler-scope'" type="button" class="link-btn" @click="autoFocus">自动合焦</button></strong>
        </div>
        <input
          v-model.number="focusOffset"
          type="range"
          min="-8"
          max="8"
          step="1"
          :disabled="mode === 'toy-tube' || mode === 'red-dot'"
        />
        <small>推动实像与分划板对齐（合焦值 {{ sol.idealFocusForDist }}），消除模糊与视差！</small>
      </div>

      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>👀 眼位偏心（歪头测视差）</span>
          <strong>{{ eyeOffsetX }} mm</strong>
        </div>
        <input v-model.number="eyeOffsetX" type="range" min="-10" max="10" step="1" />
        <small>左右歪头：未合焦或玩具平面红点时靶心会剧烈相对漂移！</small>
      </div>

      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>📏 目标距离</span>
          <strong>{{ targetDistM }} m</strong>
        </div>
        <div class="dist-row">
          <button type="button" class="mini-btn" :class="{ active: targetDistM === 15 }" @click="targetDistM = 15">15m</button>
          <button type="button" class="mini-btn" :class="{ active: targetDistM === 50 }" @click="targetDistM = 50">50m</button>
          <button type="button" class="mini-btn" :class="{ active: targetDistM === 120 }" @click="targetDistM = 120">120m</button>
          <button type="button" class="mini-btn" :class="{ active: handheld }" @click="handheld = !handheld">
            {{ handheld ? '✋ 手持抖动：开' : '🧱 依托稳定' }}
          </button>
        </div>
      </div>

      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>📐 眼距 Eye Relief（最佳 85mm）</span>
          <strong>{{ eyeReliefMm }} mm</strong>
        </div>
        <input v-model.number="eyeReliefMm" type="range" min="45" max="125" step="5" />
        <small>离目镜太近或太远，视野边缘会出现真实「黑月牙」暗角！</small>
      </div>

      <div class="ctrl-card">
        <div class="ctrl-top">
          <span>🎯 归零旋钮（0.1 MRAD）</span>
          <button type="button" class="link-btn" @click="resetZero">归零对齐</button>
        </div>
        <div class="zero-row">
          <label>R/L {{ windageClicks }}<input v-model.number="windageClicks" type="range" min="-10" max="10" step="1" /></label>
          <label>UP/DN {{ elevationClicks }}<input v-model.number="elevationClicks" type="range" min="-10" max="10" step="1" /></label>
        </div>
      </div>
    </div>

    <div class="summary-box">
      <div class="sum-head">
        <strong>当前光学解算</strong>
        <code class="sum-formula">{{ sol.formulaText }}</code>
      </div>
      <p class="sum-text">{{ sol.physicsNote }}</p>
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
  margin-bottom: 10px;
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

.sub-toggle {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-soft);
  margin-bottom: 12px;
}

.dual-stage {
  display: grid;
  grid-template-columns: 1.38fr 1fr;
  gap: 12px;
  margin-bottom: 12px;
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
  flex-wrap: wrap;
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

.ray-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 11.5px;
  color: var(--ink-soft);
}

.sw {
  display: inline-block;
  width: 14px;
  height: 3px;
  vertical-align: middle;
  margin-right: 4px;
}

.sw.dash {
  height: 0;
  border-top: 2.5px dashed;
}

.eyepiece-shell {
  display: flex;
  justify-content: center;
  align-items: center;
  background: #0b1220;
  border-radius: 12px;
  padding: 12px;
}

.scope-circle {
  position: relative;
  width: 196px;
  height: 196px;
  border-radius: 50%;
  overflow: hidden;
  border: 5px solid #334155;
  transition: filter 0.15s ease;
}

.fov-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.scope-shadow {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
}

.hud-strip {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 6px 10px;
  font-size: 12px;
  color: #334155;
}

.hud-strip strong {
  color: #0f172a;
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
  align-items: center;
  gap: 6px;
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

.zero-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ink-soft);
}

.mini-btn {
  padding: 4px 9px;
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

.link-btn {
  font-size: 11px;
  font-weight: 800;
  color: var(--brand-deep);
  text-decoration: underline;
  margin-left: 4px;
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

@media (max-width: 820px) {
  .dual-stage,
  .controls-grid {
    grid-template-columns: 1fr;
  }
}
</style>
