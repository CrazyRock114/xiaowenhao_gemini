<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

defineProps<{
  block: { title?: string; instruction?: string }
  issueId?: string
}>()

type PresetId = 'takeoff' | 'cruise' | 'pitch-up' | 'roll-left' | 'yaw-left' | 'landing' | 'manual'

interface PartMeta {
  id: string
  name: string
  en: string
  color: string
  role: string
}

const partCatalog: Record<string, PartMeta> = {
  canard: {
    id: 'canard',
    name: '全动鸭翼',
    en: 'All-moving Canards',
    color: '#f97316',
    role: '装在机头两侧的可动小翅膀！起飞和爬升时前缘上扬拉起机头，同时拉出旋转涡流扫过主翼大幅增升；着陆时大幅下偏充当气动刹车！',
  },
  leFlap: {
    id: 'leFlap',
    name: '前缘机动襟翼',
    en: 'Leading-Edge Flaps',
    color: '#06b6d4',
    role: '主翼最前缘的可动翼面。起飞和大迎角盘旋时向下偏转，增大机翼弯度、顺滑引导气流防止失速。',
  },
  flaperon: {
    id: 'flaperon',
    name: '后缘襟副翼',
    en: 'Trailing-Edge Flaperons',
    color: '#22c55e',
    role: '左右反向差动偏转（一上一下）产生滚转力矩让飞机翻滚；起飞降落时同步下偏或配平！',
  },
  vTail: {
    id: 'vTail',
    name: '全动外倾双垂尾',
    en: 'All-moving Canted Vertical Tails',
    color: '#a855f7',
    role: '向外倾斜的 V 形双垂尾既帮雷达波散射隐身，同步向左或向右偏转时还能产生强大偏航力矩控制机头左右转向！',
  },
  fuselage: {
    id: 'fuselage',
    name: '升力体机身与边条翼',
    en: 'Lifting-Body Fuselage & LERX',
    color: '#64748b',
    role: '菱形隐身机头 + 两侧 DSI 鼓包进气道 + 边条翼，让整个机身本身也能像机翼一样产生升力。',
  },
  nozzle: {
    id: 'nozzle',
    name: '双发动机尾喷口',
    en: 'Twin Afterburning Nozzles',
    color: '#ef4444',
    role: '高速向后喷出高温燃气，根据牛顿第三定律产生巨大向前推力，推着几十吨重的歼-20 加速离地！',
  },
}

const presets: {
  id: Exclude<PresetId, 'manual'>
  label: string
  canardDeg: number
  leFlapDeg: number
  flaperonDiffDeg: number
  flaperonSymDeg: number
  yawDeg: number
  throttle: number
  bodyPitch: number
  bodyRoll: number
  bodyYaw: number
  vortexBoost: boolean
  kidExplain: string
  advExplain: string
}[] = [
  {
    id: 'takeoff',
    label: '🛫 起飞拉起',
    canardDeg: 18,
    leFlapDeg: 16,
    flaperonDiffDeg: 0,
    flaperonSymDeg: -10,
    yawDeg: 0,
    throttle: 100,
    bodyPitch: 15,
    bodyRoll: 0,
    bodyYaw: 0,
    vortexBoost: true,
    kidExplain:
      '【起飞瞬间大配合！】双尾喷口喷出全开加力尾焰加速冲刺 → 前缘襟翼下偏兜住更多空气 → 机头两片「全动鸭翼」前缘上扬把机头高高抬起，顺手拉出两条旋转涡流吸住主翼上方气流，几十吨重的威龙呼啸离地！',
    advExplain:
      '加力推力加速至抬前轮速度 Vr；前缘机动襟翼下偏增大翼型弯度，全动鸭翼正偏产生抬头俯仰力矩，同时鸭翼-边条近距耦合脱体涡流扫过三角主翼上表面，注入动能延迟附面层分离，提供显著非线性涡流升力。',
  },
  {
    id: 'cruise',
    label: '✈️ 高速平飞巡航',
    canardDeg: 0,
    leFlapDeg: 0,
    flaperonDiffDeg: 0,
    flaperonSymDeg: 0,
    yawDeg: 0,
    throttle: 65,
    bodyPitch: 0,
    bodyRoll: 0,
    bodyYaw: 0,
    vortexBoost: false,
    kidExplain:
      '【隐身低阻巡航】到了高空平稳飞行时，鸭翼、前缘襟翼、后缘襟副翼和双垂尾全部乖乖归零齐平，机身像一把光滑锋利的隐形飞镖，空气阻力最小、雷达最难发现！',
    advExplain:
      '亚音速/超音速巡航状态下，飞控计算机将全部操纵面配平至接近 0° 零偏角，最小化诱导阻力与激波阻力，同时保持菱形机身与外倾垂尾的最佳雷达散射截面（RCS）隐身外形。',
  },
  {
    id: 'pitch-up',
    label: '⬆️ 俯仰大迎角爬升',
    canardDeg: 24,
    leFlapDeg: 20,
    flaperonDiffDeg: 0,
    flaperonSymDeg: -16,
    yawDeg: 0,
    throttle: 95,
    bodyPitch: 24,
    bodyRoll: 0,
    bodyYaw: 0,
    vortexBoost: true,
    kidExplain:
      '【抬头冲向云霄！】鸭翼前缘猛地向上翘起，后缘襟副翼也向上配合把机尾往下压，一抬一压形成超强抬头力矩；两条涡流旋转得更猛，死死托住大迎角冲刺的机翼！',
    advExplain:
      '俯仰通道（Pitch Up）：前置鸭翼正偏产生质心前方正向升力增量，后缘襟副翼负偏（上偏）产生质心后方负升力增量，两者同向叠加输出巨大抬头俯仰力矩，同时近距耦合涡流维持大迎角抗失速能力。',
  },
  {
    id: 'roll-left',
    label: '🔄 向左滚转',
    canardDeg: 4,
    leFlapDeg: 6,
    flaperonDiffDeg: 26,
    flaperonSymDeg: 0,
    yawDeg: 0,
    throttle: 80,
    bodyPitch: 2,
    bodyRoll: 32,
    bodyYaw: 0,
    vortexBoost: false,
    kidExplain:
      '【左右襟副翼反向配合！】想向左翻滚时，左翅膀后缘襟副翼向上翘（减小左侧升力，左翼下沉），右翅膀后缘襟副翼向下压（增大右侧升力，右翼抬起）——一沉一抬，飞机立刻优雅地向左滚转！',
    advExplain:
      '滚转通道（Roll Left）：左右主翼后缘襟副翼实施反对称差动偏转（左侧上偏 ΔCL < 0、右侧下偏 ΔCL > 0），围绕纵轴产生净左滚力矩；鸭翼亦可在飞控律下辅助微小差动提升滚转角加速度。',
  },
  {
    id: 'yaw-left',
    label: '↔️ 向左偏航',
    canardDeg: 0,
    leFlapDeg: 0,
    flaperonDiffDeg: 0,
    flaperonSymDeg: 0,
    yawDeg: 24,
    throttle: 75,
    bodyPitch: 0,
    bodyRoll: 0,
    bodyYaw: 16,
    vortexBoost: false,
    kidExplain:
      '【全动双垂尾像船舵一样转向！】尾巴上两片斜着站立的全动双垂尾同时向左摆动，空气狠狠把机尾往右推，机头就稳稳向左转弯啦！',
    advExplain:
      '偏航通道（Yaw Left）：全动外倾双垂尾同步向左侧偏转，来流在垂尾表面产生向右的侧向气动力，相对重心形成逆时针（左偏）偏航力矩。',
  },
  {
    id: 'landing',
    label: '🛬 降落气动减速',
    canardDeg: -36,
    leFlapDeg: 18,
    flaperonDiffDeg: 0,
    flaperonSymDeg: 24,
    yawDeg: 0,
    throttle: 25,
    bodyPitch: 11,
    bodyRoll: 0,
    bodyYaw: 0,
    vortexBoost: true,
    kidExplain:
      '【鸭翼变身巨型空气刹车！】降落接地滑跑速度超快，这时机头两片全动鸭翼前缘大幅向下扣、后缘襟副翼也张开，像迎风撑开几把大降落伞一样制造巨大空气阻力，再配合机尾减速伞稳稳停在跑道上！',
    advExplain:
      '着陆气动减速（Aerodynamic Braking）：接地前后维持大迎角利用升力体机身迎风截面积增阻，随后鸭翼大幅负偏（前缘下偏约 -35°~-45°）并与后缘襟副翼协同展开充当组合气动减速板，降低机轮刹车热负荷。',
  },
]

const activePreset = ref<PresetId>('takeoff')
const showVortex = ref(true)
const selectedPart = ref<PartMeta | null>(partCatalog.canard)

// 手动模式控制参数
const manualCanard = ref(18)
const manualRollDiff = ref(0)
const manualYaw = ref(0)
const manualThrottle = ref(100)

const currentState = computed(() => {
  if (activePreset.value !== 'manual') {
    const p = presets.find((x) => x.id === activePreset.value) ?? presets[0]
    return p
  }
  return {
    id: 'manual' as const,
    label: '🎛️ 手动操纵模式',
    canardDeg: manualCanard.value,
    leFlapDeg: manualCanard.value > 8 ? 14 : 0,
    flaperonDiffDeg: manualRollDiff.value,
    flaperonSymDeg: manualCanard.value < -15 ? 20 : -manualCanard.value * 0.4,
    yawDeg: manualYaw.value,
    throttle: manualThrottle.value,
    bodyPitch: Math.max(-18, Math.min(26, manualCanard.value * 0.85)),
    bodyRoll: manualRollDiff.value * 1.15,
    bodyYaw: manualYaw.value * 0.65,
    vortexBoost: manualCanard.value >= 10,
    kidExplain: `手动飞行中！当前鸭翼偏角 ${manualCanard.value}°，襟副翼差动 ${manualRollDiff.value}°，双垂尾偏角 ${manualYaw.value}°，油门 ${manualThrottle.value}%。拖动任意滑块看 3D 歼-20 怎么听你指挥！`,
    advExplain: `实时电传飞控映射：俯仰角 ≈ ${Math.round(manualCanard.value * 0.85)}° · 滚转角 ≈ ${Math.round(manualRollDiff.value * 1.15)}° · 偏航角 ≈ ${Math.round(manualYaw.value * 0.65)}°。`,
  }
})

function selectPreset(id: Exclude<PresetId, 'manual'>) {
  activePreset.value = id
  const p = presets.find((x) => x.id === id)
  if (p) {
    manualCanard.value = p.canardDeg
    manualRollDiff.value = p.flaperonDiffDeg
    manualYaw.value = p.yawDeg
    manualThrottle.value = p.throttle
  }
}

function enterManual() {
  activePreset.value = 'manual'
}

// ---------- Three.js 核心引用 ----------
const containerRef = ref<HTMLDivElement | null>(null)
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let renderer: THREE.WebGLRenderer | null = null
let controls: OrbitControls | null = null
let animFrameId: number | null = null
const clock = new THREE.Clock()

// 飞机根组与 4 组独立铰接舵面
let aircraftRoot: THREE.Group | null = null
let canardLeftPivot: THREE.Group | null = null
let canardRightPivot: THREE.Group | null = null
let leFlapLeftPivot: THREE.Group | null = null
let leFlapRightPivot: THREE.Group | null = null
let flaperonLeftPivot: THREE.Group | null = null
let flaperonRightPivot: THREE.Group | null = null
let tailLeftPivot: THREE.Group | null = null
let tailRightPivot: THREE.Group | null = null
let flameLeft: THREE.Mesh | null = null
let flameRight: THREE.Mesh | null = null
let vortexGroup: THREE.Group | null = null
let vortexPoints: THREE.Points | null = null
let vortexPhase = 0

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
let clickableMeshes: THREE.Object3D[] = []

function tagPart(obj: THREE.Object3D, partId: string) {
  obj.userData.partId = partId
  clickableMeshes.push(obj)
}

function buildWingShape(pts: [number, number][]) {
  const shape = new THREE.Shape()
  shape.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1])
  shape.closePath()
  return shape
}

function buildJ20Model(): THREE.Group {
  const root = new THREE.Group()
  clickableMeshes = []

  const stealthMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.45,
    roughness: 0.48,
  })
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.35,
  })
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.75,
    roughness: 0.18,
    transparent: true,
    opacity: 0.86,
  })
  const canardMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.35,
    metalness: 0.35,
    roughness: 0.4,
  })
  const leFlapMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x164e63,
    emissiveIntensity: 0.3,
    metalness: 0.35,
    roughness: 0.4,
  })
  const flaperonMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x14532d,
    emissiveIntensity: 0.3,
    metalness: 0.35,
    roughness: 0.4,
  })
  const vTailMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x581c87,
    emissiveIntensity: 0.3,
    metalness: 0.35,
    roughness: 0.4,
  })
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.88,
  })

  // 1. 菱形隐身机头与升力体机身（机头朝 -Z，机尾朝 +Z）
  const noseGeo = new THREE.ConeGeometry(0.32, 1.45, 4)
  noseGeo.rotateX(-Math.PI / 2)
  noseGeo.rotateZ(Math.PI / 4)
  noseGeo.scale(1.15, 0.58, 1)
  const nose = new THREE.Mesh(noseGeo, stealthMat)
  nose.position.set(0, 0, -2.55)
  tagPart(nose, 'fuselage')
  root.add(nose)

  const bodyGeo = new THREE.BoxGeometry(0.74, 0.36, 3.65)
  const body = new THREE.Mesh(bodyGeo, stealthMat)
  body.position.set(0, 0, -0.05)
  tagPart(body, 'fuselage')
  root.add(body)

  // 2. 气泡座舱盖
  const canopyGeo = new THREE.SphereGeometry(0.24, 20, 14)
  canopyGeo.scale(0.82, 0.72, 2.7)
  const canopy = new THREE.Mesh(canopyGeo, canopyMat)
  canopy.position.set(0, 0.22, -1.35)
  tagPart(canopy, 'fuselage')
  root.add(canopy)

  // 3. 左右 DSI 进气道
  for (const side of [-1, 1]) {
    const intakeGeo = new THREE.BoxGeometry(0.24, 0.24, 1.4)
    const intake = new THREE.Mesh(intakeGeo, darkMetalMat)
    intake.position.set(side * 0.44, -0.02, -0.82)
    tagPart(intake, 'fuselage')
    root.add(intake)
  }

  // 4. 主三角翼 + 边条翼（左右对称）
  const mainWingExtrude = { depth: 0.06, bevelEnabled: false }
  for (const side of [-1, 1]) {
    const wingShape = buildWingShape([
      [0, -0.75],
      [side * 1.92, 0.78],
      [side * 1.92, 1.15],
      [0, 1.25],
    ])
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, mainWingExtrude)
    wingGeo.rotateX(Math.PI / 2)
    const wing = new THREE.Mesh(wingGeo, stealthMat)
    wing.position.set(side * 0.32, 0.02, 0.05)
    tagPart(wing, 'fuselage')
    root.add(wing)

    // 机尾腹鳍
    const ventralGeo = new THREE.BoxGeometry(0.04, 0.26, 0.72)
    const ventral = new THREE.Mesh(ventralGeo, darkMetalMat)
    ventral.position.set(side * 0.42, -0.24, 1.48)
    ventral.rotation.z = side * 0.32
    tagPart(ventral, 'fuselage')
    root.add(ventral)
  }

  // 5. 铰接舵面 ①：左右全动鸭翼（机头两侧，绕 X 轴俯仰旋转）
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.42, 0.06, -1.28)
    const shape = buildWingShape([
      [0, -0.26],
      [side * 0.78, 0.14],
      [side * 0.72, 0.34],
      [0, 0.26],
    ])
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: false })
    geo.rotateX(Math.PI / 2)
    const mesh = new THREE.Mesh(geo, canardMat)
    mesh.position.y = 0.02
    tagPart(mesh, 'canard')
    pivot.add(mesh)
    root.add(pivot)
    if (side === -1) canardLeftPivot = pivot
    else canardRightPivot = pivot
  }

  // 6. 铰接舵面 ②：主翼前缘机动襟翼
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group()
    pivot.position.set(side * 1.22, 0.01, -0.02)
    pivot.rotation.y = side * -0.66
    const geo = new THREE.BoxGeometry(1.45, 0.04, 0.22)
    const mesh = new THREE.Mesh(geo, leFlapMat)
    mesh.position.set(0, 0, -0.1)
    tagPart(mesh, 'leFlap')
    pivot.add(mesh)
    root.add(pivot)
    if (side === -1) leFlapLeftPivot = pivot
    else leFlapRightPivot = pivot
  }

  // 7. 铰接舵面 ③：左右主翼后缘襟副翼（绕 X 轴铰链旋转）
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group()
    pivot.position.set(side * 1.28, 0.0, 1.26)
    const geo = new THREE.BoxGeometry(1.36, 0.045, 0.34)
    const mesh = new THREE.Mesh(geo, flaperonMat)
    mesh.position.set(0, 0, 0.17)
    tagPart(mesh, 'flaperon')
    pivot.add(mesh)
    root.add(pivot)
    if (side === -1) flaperonLeftPivot = pivot
    else flaperonRightPivot = pivot
  }

  // 8. 铰接舵面 ④：左右全动外倾双垂尾（外倾 28°，绕局部 Y 轴偏航旋转）
  for (const side of [-1, 1]) {
    const cantHolder = new THREE.Group()
    cantHolder.position.set(side * 0.56, 0.12, 1.48)
    cantHolder.rotation.z = side * -0.48 // 外倾 V 尾

    const pivot = new THREE.Group()
    const tailShape = buildWingShape([
      [0, 0],
      [0.42, 0.88],
      [0.86, 0.82],
      [0.72, 0],
    ])
    const geo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.045, bevelEnabled: false })
    geo.rotateY(Math.PI / 2)
    const mesh = new THREE.Mesh(geo, vTailMat)
    mesh.position.set(-0.022, 0, -0.35)
    tagPart(mesh, 'vTail')
    pivot.add(mesh)

    cantHolder.add(pivot)
    root.add(cantHolder)
    if (side === -1) tailLeftPivot = pivot
    else tailRightPivot = pivot
  }

  // 9. 双尾喷口与动态加力尾焰
  for (const side of [-1, 1]) {
    const nozzleGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.42, 14)
    nozzleGeo.rotateX(Math.PI / 2)
    const nozzle = new THREE.Mesh(nozzleGeo, darkMetalMat)
    nozzle.position.set(side * 0.24, -0.02, 1.92)
    tagPart(nozzle, 'nozzle')
    root.add(nozzle)

    const fGeo = new THREE.ConeGeometry(0.14, 1.1, 12)
    fGeo.rotateX(Math.PI / 2)
    const flame = new THREE.Mesh(fGeo, flameMat.clone())
    flame.position.set(side * 0.24, -0.02, 2.65)
    root.add(flame)
    if (side === -1) flameLeft = flame
    else flameRight = flame
  }

  // 10. 3D 鸭翼-主翼涡流粒子系统
  vortexGroup = new THREE.Group()
  const count = 160
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const t = (i / count)
    const z = -1.3 + t * 3.1
    const angle = t * Math.PI * 10
    const radius = 0.08 + t * 0.24
    positions[i * 3] = side * (0.68 + t * 0.55) + Math.cos(angle) * radius
    positions[i * 3 + 1] = 0.14 + t * 0.22 + Math.sin(angle) * radius
    positions[i * 3 + 2] = z
  }
  const pGeo = new THREE.BufferGeometry()
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const pMat = new THREE.PointsMaterial({
    color: 0x38bdf8,
    size: 0.085,
    transparent: true,
    opacity: 0.85,
  })
  vortexPoints = new THREE.Points(pGeo, pMat)
  vortexGroup.add(vortexPoints)
  root.add(vortexGroup)

  return root
}

function updateVortexParticles(dt: number, boost: boolean) {
  if (!vortexGroup || !vortexPoints) return
  vortexGroup.visible = showVortex.value
  if (!showVortex.value) return

  const speed = boost ? 6.5 : 2.6
  vortexPhase += dt * speed
  const posAttr = vortexPoints.geometry.getAttribute('position') as THREE.BufferAttribute
  const count = posAttr.count
  const mat = vortexPoints.material as THREE.PointsMaterial
  mat.color.setHex(boost ? 0x38bdf8 : 0x94a3b8)
  mat.opacity = boost ? 0.92 : 0.42
  mat.size = boost ? 0.095 : 0.055

  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const rawT = ((i / count) + vortexPhase * 0.14) % 1
    const z = -1.35 + rawT * 3.25
    const swirl = boost ? 12 : 4
    const angle = rawT * Math.PI * swirl + vortexPhase * side
    const radius = boost ? 0.07 + rawT * 0.26 : 0.03 + rawT * 0.06
    const x = side * (0.66 + rawT * 0.58) + Math.cos(angle) * radius
    const y = (boost ? 0.16 + rawT * 0.24 : 0.1) + Math.sin(angle) * radius
    posAttr.setXYZ(i, x, y, z)
  }
  posAttr.needsUpdate = true
}

function initThree() {
  const container = containerRef.value
  if (!container) return

  const width = container.clientWidth || 620
  const height = 400

  scene = new THREE.Scene()

  camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100)
  camera.position.set(4.1, 2.35, 3.85)

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setSize(width, height)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  container.appendChild(renderer.domElement)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 2.6
  controls.maxDistance = 10.5

  // 灯光
  scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.9))
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.7)
  keyLight.position.set(5, 8, 5)
  scene.add(keyLight)
  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9)
  rimLight.position.set(-5, 3, -4)
  scene.add(rimLight)

  // 参考地平网格
  const grid = new THREE.GridHelper(12, 16, 0x334155, 0x1e293b)
  grid.position.y = -1.25
  scene.add(grid)

  aircraftRoot = buildJ20Model()
  scene.add(aircraftRoot)

  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('resize', onResize)

  clock.start()
  animate()
}

function onPointerDown(e: PointerEvent) {
  if (!renderer || !camera) return
  const rect = renderer.domElement.getBoundingClientRect()
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(pointer, camera)
  const hits = raycaster.intersectObjects(clickableMeshes, false)
  if (hits.length > 0) {
    const partId = hits[0].object.userData.partId as string | undefined
    if (partId && partCatalog[partId]) {
      selectedPart.value = partCatalog[partId]
    }
  }
}

function animate() {
  animFrameId = requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  const s = currentState.value
  const k = Math.min(1, dt * 7)

  if (aircraftRoot) {
    aircraftRoot.rotation.x = THREE.MathUtils.lerp(aircraftRoot.rotation.x, THREE.MathUtils.degToRad(s.bodyPitch), k)
    aircraftRoot.rotation.z = THREE.MathUtils.lerp(aircraftRoot.rotation.z, THREE.MathUtils.degToRad(s.bodyRoll), k)
    aircraftRoot.rotation.y = THREE.MathUtils.lerp(aircraftRoot.rotation.y, THREE.MathUtils.degToRad(s.bodyYaw), k)
  }

  // 1. 全动鸭翼（正角 = 前缘上扬抬头）
  const canardRad = THREE.MathUtils.degToRad(s.canardDeg)
  if (canardLeftPivot) canardLeftPivot.rotation.x = THREE.MathUtils.lerp(canardLeftPivot.rotation.x, canardRad, k)
  if (canardRightPivot) canardRightPivot.rotation.x = THREE.MathUtils.lerp(canardRightPivot.rotation.x, canardRad, k)

  // 2. 前缘机动襟翼（正角 = 前缘下偏增升）
  const leRad = THREE.MathUtils.degToRad(-s.leFlapDeg)
  if (leFlapLeftPivot) leFlapLeftPivot.rotation.x = THREE.MathUtils.lerp(leFlapLeftPivot.rotation.x, leRad, k)
  if (leFlapRightPivot) leFlapRightPivot.rotation.x = THREE.MathUtils.lerp(leFlapRightPivot.rotation.x, leRad, k)

  // 3. 左右后缘襟副翼（sym 正角下偏；diff 正角向左滚转 = 左上偏、右下偏）
  const leftFlapRad = THREE.MathUtils.degToRad(s.flaperonSymDeg - s.flaperonDiffDeg)
  const rightFlapRad = THREE.MathUtils.degToRad(s.flaperonSymDeg + s.flaperonDiffDeg)
  if (flaperonLeftPivot) flaperonLeftPivot.rotation.x = THREE.MathUtils.lerp(flaperonLeftPivot.rotation.x, leftFlapRad, k)
  if (flaperonRightPivot) flaperonRightPivot.rotation.x = THREE.MathUtils.lerp(flaperonRightPivot.rotation.x, rightFlapRad, k)

  // 4. 全动外倾双垂尾（同步偏航）
  const yawRad = THREE.MathUtils.degToRad(s.yawDeg)
  if (tailLeftPivot) tailLeftPivot.rotation.y = THREE.MathUtils.lerp(tailLeftPivot.rotation.y, yawRad, k)
  if (tailRightPivot) tailRightPivot.rotation.y = THREE.MathUtils.lerp(tailRightPivot.rotation.y, yawRad, k)

  // 5. 加力尾焰动态伸缩
  const flameScale = s.throttle > 40 ? 0.35 + (s.throttle / 100) * 1.15 + Math.sin(clock.elapsedTime * 28) * 0.08 : 0.01
  if (flameLeft) {
    flameLeft.visible = s.throttle > 40
    flameLeft.scale.set(1, 1, flameScale)
  }
  if (flameRight) {
    flameRight.visible = s.throttle > 40
    flameRight.scale.set(1, 1, flameScale)
  }

  // 6. 3D 涡流粒子更新
  updateVortexParticles(dt, s.vortexBoost)

  if (controls) controls.update()
  if (renderer && scene && camera) {
    renderer.render(scene, camera)
  }
}

function onResize() {
  const container = containerRef.value
  if (!container || !renderer || !camera) return
  const width = container.clientWidth || 620
  camera.aspect = width / 400
  camera.updateProjectionMatrix()
  renderer.setSize(width, 400)
}

function resetCamera() {
  if (!camera || !controls) return
  camera.position.set(4.1, 2.35, 3.85)
  controls.target.set(0, 0, 0)
  controls.update()
}

onMounted(() => {
  initThree()
})

onBeforeUnmount(() => {
  if (animFrameId !== null) {
    cancelAnimationFrame(animFrameId)
    animFrameId = null
  }
  window.removeEventListener('resize', onResize)
  if (renderer?.domElement) {
    renderer.domElement.removeEventListener('pointerdown', onPointerDown)
  }
  if (controls) {
    controls.dispose()
    controls = null
  }
  if (scene) {
    scene.traverse((obj) => {
      const disposable = obj as THREE.Mesh
      if (disposable.geometry) {
        disposable.geometry.dispose()
      }
      if (disposable.material) {
        if (Array.isArray(disposable.material)) {
          disposable.material.forEach((m) => m.dispose())
        } else {
          disposable.material.dispose()
        }
      }
    })
    scene = null
  }
  if (renderer) {
    renderer.dispose()
    if (renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement)
    }
    renderer = null
  }
})
</script>

<template>
  <section class="card j20-demo">
    <div class="demo-head">
      <span class="demo-tag">✈️ 3D WebGL 航空空气动力学实验室</span>
      <h3 class="demo-title">{{ block.title || '歼-20 全动鸭翼与三轴机动 3D 实验室' }}</h3>
      <p v-if="block.instruction" class="demo-inst">{{ block.instruction }}</p>
    </div>

    <!-- 1. 6 大预设机动一键切换 -->
    <div class="preset-bar">
      <button
        v-for="p in presets"
        :key="p.id"
        type="button"
        class="preset-btn"
        :class="{ active: activePreset === p.id }"
        @click="selectPreset(p.id)"
      >
        {{ p.label }}
      </button>
      <button type="button" class="preset-btn" :class="{ active: activePreset === 'manual' }" @click="enterManual">
        🎛️ 手动飞行员操纵
      </button>
    </div>

    <!-- 2. 3D 视窗 -->
    <div class="stage-wrap">
      <div class="stage-toolbar">
        <div class="legend">
          <span class="dot" style="background: #f97316" />全动鸭翼
          <span class="dot" style="background: #06b6d4" />前缘襟翼
          <span class="dot" style="background: #22c55e" />后缘襟副翼
          <span class="dot" style="background: #a855f7" />全动双垂尾
        </div>
        <div class="tool-btns">
          <button type="button" class="tb-btn" :class="{ on: showVortex }" @click="showVortex = !showVortex">
            {{ showVortex ? '💨 涡流线：开' : '💨 涡流线：关' }}
          </button>
          <button type="button" class="tb-btn" @click="resetCamera">🔄 重置视角</button>
        </div>
      </div>

      <div ref="containerRef" class="canvas-box">
        <div class="hud-hint">🖱️ 拖拽 360° 旋转 · 滚轮缩放 · 点击任意高亮舵面查看解说</div>

        <!-- 实时气动仪表盘 -->
        <div class="hud-gauges">
          <div>鸭翼：<strong>{{ currentState.canardDeg }}°</strong></div>
          <div>差动：<strong>{{ currentState.flaperonDiffDeg }}°</strong></div>
          <div>垂尾：<strong>{{ currentState.yawDeg }}°</strong></div>
          <div>油门：<strong>{{ currentState.throttle }}%</strong></div>
        </div>

        <!-- 点击部件浮卡 -->
        <div v-if="selectedPart" class="part-card">
          <div class="part-head">
            <span class="part-dot" :style="{ background: selectedPart.color }" />
            <strong>{{ selectedPart.name }}</strong>
            <small>{{ selectedPart.en }}</small>
          </div>
          <p class="part-role">{{ selectedPart.role }}</p>
        </div>
      </div>
    </div>

    <!-- 3. 手动飞行员操纵滑块 -->
    <div class="manual-grid">
      <div class="ctrl-box">
        <div class="ctrl-top"><span>🟠 鸭翼偏角（俯仰/刹车）</span><strong>{{ manualCanard }}°</strong></div>
        <input v-model.number="manualCanard" type="range" min="-38" max="28" step="2" @input="enterManual" />
      </div>
      <div class="ctrl-box">
        <div class="ctrl-top"><span>🟢 襟副翼差动（左右滚转）</span><strong>{{ manualRollDiff }}°</strong></div>
        <input v-model.number="manualRollDiff" type="range" min="-28" max="28" step="2" @input="enterManual" />
      </div>
      <div class="ctrl-box">
        <div class="ctrl-top"><span>🟣 双垂尾偏角（左右偏航）</span><strong>{{ manualYaw }}°</strong></div>
        <input v-model.number="manualYaw" type="range" min="-26" max="26" step="2" @input="enterManual" />
      </div>
      <div class="ctrl-box">
        <div class="ctrl-top"><span>🔥 发动机油门（加力尾焰）</span><strong>{{ manualThrottle }}%</strong></div>
        <input v-model.number="manualThrottle" type="range" min="10" max="100" step="5" @input="enterManual" />
      </div>
    </div>

    <!-- 4. 双档实时气动解说 -->
    <div class="explain-box">
      <div class="ex-kid"><strong>🌱 动作解说：</strong>{{ currentState.kidExplain }}</div>
      <div class="ex-adv"><strong>🚀 空气动力学原理：</strong>{{ currentState.advExplain }}</div>
    </div>
  </section>
</template>

<style scoped>
.j20-demo {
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

.preset-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 12px;
}

.preset-btn {
  padding: 7px 12px;
  border-radius: 999px;
  background: #f5efe6;
  border: 1.5px solid var(--line);
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
  transition: all 0.15s ease;
}

.preset-btn.active {
  background: var(--brand-soft);
  border-color: var(--brand-deep);
  color: var(--brand-deep);
}

.stage-wrap {
  background: #0b1120;
  border-radius: 16px;
  overflow: hidden;
  border: 2px solid #1e293b;
  margin-bottom: 12px;
}

.stage-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(15, 23, 42, 0.95);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11.5px;
  color: #cbd5e1;
  font-weight: 700;
}

.dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  margin-right: -4px;
}

.tool-btns {
  display: flex;
  gap: 6px;
}

.tb-btn {
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 700;
  background: rgba(255, 255, 255, 0.08);
  color: #cbd5e1;
  border: 1px solid rgba(255, 255, 255, 0.16);
}

.tb-btn.on {
  background: #0284c7;
  color: #fff;
  border-color: #38bdf8;
}

.canvas-box {
  position: relative;
  width: 100%;
  height: 400px;
  background: radial-gradient(circle at 50% 45%, #1e293b 0%, #090d16 100%);
  cursor: grab;
}

.canvas-box:active {
  cursor: grabbing;
}

.hud-hint {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(15, 23, 42, 0.82);
  color: #94a3b8;
  font-size: 11px;
  padding: 4px 12px;
  border-radius: 999px;
  pointer-events: none;
  white-space: nowrap;
}

.hud-gauges {
  position: absolute;
  top: 10px;
  left: 10px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 10px;
  padding: 7px 10px;
  font-size: 11.5px;
  color: #cbd5e1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px 10px;
  pointer-events: none;
}

.hud-gauges strong {
  color: #38bdf8;
}

.part-card {
  position: absolute;
  top: 10px;
  right: 10px;
  max-width: 260px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 12px;
  padding: 9px 12px;
  color: #e2e8f0;
  pointer-events: none;
}

.part-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 4px;
  font-size: 13px;
}

.part-head small {
  font-size: 10.5px;
  color: #94a3b8;
}

.part-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.part-role {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: #cbd5e1;
}

.manual-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-bottom: 12px;
}

.ctrl-box {
  background: #fff;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  padding: 9px 12px;
}

.ctrl-top {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--ink);
  margin-bottom: 5px;
}

.ctrl-box input[type='range'] {
  width: 100%;
  padding: 0;
  border: none;
  accent-color: var(--brand-deep);
}

.explain-box {
  background: #f8fafc;
  border: 1.5px solid #cbd5e1;
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 13.5px;
  line-height: 1.6;
  color: #1e293b;
}

.ex-adv {
  color: #475569;
  font-size: 12.8px;
}

@media (max-width: 680px) {
  .manual-grid {
    grid-template-columns: 1fr;
  }
  .part-card {
    display: none;
  }
}
</style>
