<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import {
  computeAeroForces,
  FLIGHT_PRESETS,
  stepPitchDynamics,
  TEACHING_MODEL,
  type FlightPresetId,
} from '../utils/flightDynamics'

defineProps<{
  block: { title?: string; instruction?: string }
  issueId?: string
}>()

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
    name: '全动鸭翼 (Canard_L/R)',
    en: 'All-moving Canards',
    color: '#f97316',
    role: '位于 CG 前方的全动前翼：起飞拉升时正偏提供抬头力矩并与边条耦合拉出低压涡流增升；落地滑跑时大幅下偏 -38° 充当气动减速板！',
  },
  leFlap: {
    id: 'leFlap',
    name: '前缘机动襟翼 (LEFlap_L/R)',
    en: 'Leading-Edge Flaps',
    color: '#06b6d4',
    role: '沿主翼前缘后掠铰链轴整体下偏，增大翼型弯度并引导大迎角气流平顺附着，防止失速。',
  },
  flaperon: {
    id: 'flaperon',
    name: '后缘襟副翼 (Flaperon_L/R)',
    en: 'Trailing-Edge Flaperons',
    color: '#22c55e',
    role: '左右反对称差动偏转产生滚转力矩；同步偏转则辅助俯仰配平或着陆展开增阻。',
  },
  vTail: {
    id: 'vTail',
    name: '全动外倾双垂尾 (VTail_L/R)',
    en: 'All-moving Canted Vertical Tails',
    color: '#a855f7',
    role: '后掠并外倾约 24° 的全动 V 尾：既散射侧向雷达波隐身，同步偏转时推动机尾产生强劲偏航力矩。',
  },
  dsi: {
    id: 'dsi',
    name: 'DSI 鼓包进气道与边条翼',
    en: 'DSI Bump Inlet & LERX',
    color: '#38bdf8',
    role: '无附面层隔道超音速进气道：三维鼓包自动将机身低能乱流推向两侧，边条翼则协同鸭翼生成耦合涡流。',
  },
  eots: {
    id: 'eots',
    name: '下颌 EOTS 光学窗口与菱形机头',
    en: 'Chin EOTS & Chined Stealth Nose',
    color: '#f59e0b',
    role: '菱形折线机头将雷达波偏折远离来向，机头下方多面体宝石状 EOTS 光电瞄准窗口负责被动红外探测。',
  },
  ventral: {
    id: 'ventral',
    name: '机尾双腹鳍与三点起落架',
    en: 'Ventral Fins & Landing Gear',
    color: '#94a3b8',
    role: '双腹鳍在大迎角机身遮挡垂尾时补充航向稳定性；三点起落架离地后收起以大幅减小空气阻力。',
  },
  nozzle: {
    id: 'nozzle',
    name: '锯齿隐身尾喷口',
    en: 'Serrated Stealth Nozzles',
    color: '#ef4444',
    role: '锯齿喷口边缘散射雷达波并促进尾气混合；高油门（>85%）点燃加力燃烧室呈现带马赫环的炽热尾焰。',
  },
}

const activePreset = ref<FlightPresetId>('takeoff-rotate')
const skinMode = ref<'stealth' | 'xray'>('stealth')
const fbwEnabled = ref(true)
const showVortex = ref(true)
const showForces = ref(true)
const showSuction = ref(true)
const selectedPart = ref<PartMeta>(partCatalog.canard)

// 手动控制滑块
const manualCanard = ref(18)
const manualRollDiff = ref(0)
const manualYaw = ref(0)
const manualThrottle = ref(100)
const manualSpeed = ref(265)
const manualGear = ref(true)

// 动态迎角状态（支持 FBW 闭环与关闭 FBW 微扰发散！）
const simAlpha = ref(13)
const simAlphaRate = ref(0)
const fbwTrimLive = ref(0)

const currentPresetObj = computed(() => {
  if (activePreset.value === 'manual') return null
  return FLIGHT_PRESETS.find((x) => x.id === activePreset.value) ?? FLIGHT_PRESETS[1]
})

const effectiveInputs = computed(() => {
  const p = currentPresetObj.value
  if (p) {
    return {
      airspeedKmh: p.airspeedKmh,
      targetAlphaDeg: p.targetAlphaDeg,
      flightPathDeg: p.flightPathDeg,
      canardDeg: p.canardDeg,
      leFlapDeg: p.leFlapDeg,
      flaperonSymDeg: p.flaperonSymDeg,
      flaperonDiffDeg: p.flaperonDiffDeg,
      yawDeg: p.yawDeg,
      throttle: p.throttle,
      bodyRollDeg: p.bodyRollDeg,
      bodyYawDeg: p.bodyYawDeg,
      gearDown: p.gearDown,
      vortexMode: p.vortexMode,
      kidExplain: p.kidExplain,
      advExplain: p.advExplain,
    }
  }
  const targetA = Math.max(-14, Math.min(36, manualCanard.value * 0.9 + 4))
  return {
    airspeedKmh: manualSpeed.value,
    targetAlphaDeg: targetA,
    flightPathDeg: targetA > 12 ? 6 : 0,
    canardDeg: manualCanard.value,
    leFlapDeg: targetA > 8 ? 16 : 0,
    flaperonSymDeg: manualCanard.value < -20 ? 24 : -manualCanard.value * 0.35,
    flaperonDiffDeg: manualRollDiff.value,
    yawDeg: manualYaw.value,
    throttle: manualThrottle.value,
    bodyRollDeg: manualRollDiff.value * 1.2,
    bodyYawDeg: manualYaw.value * 0.65,
    gearDown: manualGear.value,
    vortexMode: manualCanard.value < -20 ? ('wake-drag' as const) : targetA >= 8 ? ('coherent' as const) : ('none' as const),
    kidExplain: `手动飞行模式：鸭翼 ${manualCanard.value}° · 襟副翼差动 ${manualRollDiff.value}° · 双垂尾 ${manualYaw.value}° · 空速 ${manualSpeed.value} km/h。试试关闭 FBW 再点「施加气流微扰」看看会发生什么！`,
    advExplain: `简化教学动力学实时解算：当前迎角 α = ${simAlpha.value.toFixed(1)}°，${fbwEnabled.value ? 'FBW 闭环自动配平中' : 'FBW 已关闭，放宽静稳定度下俯仰发散！'}`,
  }
})

const telemetry = computed(() =>
  computeAeroForces({
    airspeedKmh: effectiveInputs.value.airspeedKmh,
    alphaDeg: simAlpha.value,
    flightPathDeg: effectiveInputs.value.flightPathDeg,
    canardDeg: effectiveInputs.value.canardDeg + fbwTrimLive.value,
    leFlapDeg: effectiveInputs.value.leFlapDeg,
    flaperonSymDeg: effectiveInputs.value.flaperonSymDeg,
    throttle: effectiveInputs.value.throttle,
    gearDown: effectiveInputs.value.gearDown,
  }),
)

function selectPreset(id: Exclude<FlightPresetId, 'manual'>) {
  activePreset.value = id
  const p = FLIGHT_PRESETS.find((x) => x.id === id)
  if (p) {
    manualCanard.value = p.canardDeg
    manualRollDiff.value = p.flaperonDiffDeg
    manualYaw.value = p.yawDeg
    manualThrottle.value = p.throttle
    manualSpeed.value = p.airspeedKmh
    manualGear.value = p.gearDown
    simAlpha.value = p.targetAlphaDeg
    simAlphaRate.value = 0
  }
}

function enterManual() {
  activePreset.value = 'manual'
}

function injectGust() {
  // 施加 3.5° 气流微扰：FBW 开启时瞬间压稳，FBW 关闭时放宽静稳定度引发俯仰发散！
  simAlpha.value += 3.5
  simAlphaRate.value += 6.0
}

function toggleFbw() {
  fbwEnabled.value = !fbwEnabled.value
  if (!fbwEnabled.value) {
    // 关闭 FBW 时给一个微小初始扰动，让孩子立即直观看到发散趋势
    simAlphaRate.value += 3.5
  }
}

// ---------- Three.js 核心引用与资源追踪 ----------
const containerRef = ref<HTMLDivElement | null>(null)
let scene: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let renderer: THREE.WebGLRenderer | null = null
let controls: OrbitControls | null = null
let pmremGenerator: THREE.PMREMGenerator | null = null
let envRT: THREE.WebGLRenderTarget | null = null
let animFrameId: number | null = null
const clock = new THREE.Clock()
const disposableTextures: THREE.Texture[] = []

// 模型与标准命名铰接节点
let aircraftRoot: THREE.Group | null = null
let canardLPivot: THREE.Group | null = null
let canardRPivot: THREE.Group | null = null
let leFlapLPivot: THREE.Group | null = null
let leFlapRPivot: THREE.Group | null = null
let flaperonLPivot: THREE.Group | null = null
let flaperonRPivot: THREE.Group | null = null
let vTailLPivot: THREE.Group | null = null
let vTailRPivot: THREE.Group | null = null
let gearGroup: THREE.Group | null = null
let cgAcMarkers: THREE.Group | null = null
let runwayGroup: THREE.Group | null = null

let stealthBodyMats: THREE.MeshStandardMaterial[] = []
let flameGroupL: THREE.Group | null = null
let flameGroupR: THREE.Group | null = null
let cruisePlumeL: THREE.Mesh | null = null
let cruisePlumeR: THREE.Mesh | null = null
let suctionBandL: THREE.Mesh | null = null
let suctionBandR: THREE.Mesh | null = null
let vortexRibbonGroup: THREE.Group | null = null
let wakeDragPoints: THREE.Points | null = null
let vortexTex: THREE.CanvasTexture | null = null
let forceArrowsGroup: THREE.Group | null = null
let arrowLift: THREE.ArrowHelper | null = null
let arrowWeight: THREE.ArrowHelper | null = null
let arrowThrust: THREE.ArrowHelper | null = null
let arrowDrag: THREE.ArrowHelper | null = null

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
let downClientX = 0
let downClientY = 0
let clickableMeshes: THREE.Object3D[] = []

function tagPart(obj: THREE.Object3D, partId: string) {
  obj.userData.partId = partId
  clickableMeshes.push(obj)
}

/** 程序化生成低可视度空军深灰割裂迷彩与面板接缝 PBR 纹理 */
function createStealthCamoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#475569'
  ctx.fillRect(0, 0, 512, 512)

  // 割裂迷彩折线色块
  const patches: { color: string; pts: [number, number][] }[] = [
    { color: '#334155', pts: [[0, 0], [220, 0], [160, 170], [40, 220], [0, 140]] },
    { color: '#64748b', pts: [[210, 40], [410, 0], [512, 130], [340, 210]] },
    { color: '#2b3648', pts: [[90, 250], [320, 210], [390, 390], [180, 460], [60, 380]] },
    { color: '#526074', pts: [[360, 260], [512, 220], [512, 512], [320, 480]] },
    { color: '#3b475c', pts: [[0, 340], [150, 410], [120, 512], [0, 512]] },
  ]
  for (const patch of patches) {
    ctx.fillStyle = patch.color
    ctx.beginPath()
    ctx.moveTo(patch.pts[0][0], patch.pts[0][1])
    for (let i = 1; i < patch.pts.length; i++) ctx.lineTo(patch.pts[i][0], patch.pts[i][1])
    ctx.closePath()
    ctx.fill()
  }

  // 精细隐身锯齿蒙皮接缝线
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)'
  ctx.lineWidth = 1.5
  for (let y = 32; y < 512; y += 64) {
    ctx.beginPath()
    for (let x = 0; x <= 512; x += 32) {
      const yy = y + (x % 64 === 0 ? 0 : 8)
      if (x === 0) ctx.moveTo(x, yy)
      else ctx.lineTo(x, yy)
    }
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  tex.colorSpace = THREE.SRGBColorSpace
  disposableTextures.push(tex)
  return tex
}

/** 程序化生成涡流丝带流动条纹纹理 */
function createVortexStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 256, 64)
  const grad = ctx.createLinearGradient(0, 0, 256, 0)
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.05)')
  grad.addColorStop(0.25, 'rgba(56, 189, 248, 0.95)')
  grad.addColorStop(0.5, 'rgba(167, 139, 250, 0.15)')
  grad.addColorStop(0.75, 'rgba(56, 189, 248, 0.95)')
  grad.addColorStop(1, 'rgba(56, 189, 248, 0.05)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 14, 256, 36)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(5, 1)
  disposableTextures.push(tex)
  return tex
}

/** 多截面放样生成流线扁平菱形隐身融合机身（彻底告别 BoxGeometry 积木盒！） */
function buildLoftedFuselageGeometry(): THREE.BufferGeometry {
  // 每个截面：z 坐标, 半宽 halfW, 顶部高度 topY, 脊线半宽 chineY, 机腹深度 botY
  const stations: { z: number; hw: number; topY: number; chineY: number; botY: number }[] = [
    { z: -3.25, hw: 0.015, topY: 0.01, chineY: 0.0, botY: -0.01 },
    { z: -2.65, hw: 0.24, topY: 0.11, chineY: 0.01, botY: -0.09 },
    { z: -1.95, hw: 0.42, topY: 0.20, chineY: 0.03, botY: -0.15 },
    { z: -1.25, hw: 0.56, topY: 0.24, chineY: 0.04, botY: -0.18 },
    { z: -0.45, hw: 0.68, topY: 0.23, chineY: 0.03, botY: -0.19 },
    { z: 0.45, hw: 0.72, topY: 0.21, chineY: 0.02, botY: -0.18 },
    { z: 1.35, hw: 0.64, topY: 0.18, chineY: 0.02, botY: -0.15 },
    { z: 2.05, hw: 0.48, topY: 0.14, chineY: 0.01, botY: -0.12 },
  ]

  // 每个截面取 8 个顺时针环绕轮廓点（菱形隐身折线截面）
  const ringLen = 8
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  stations.forEach((st, si) => {
    const { z, hw, topY, chineY, botY } = st
    const ring: [number, number][] = [
      [0, topY],
      [hw * 0.55, topY * 0.78],
      [hw, chineY],
      [hw * 0.62, botY * 0.85],
      [0, botY],
      [-hw * 0.62, botY * 0.85],
      [-hw, chineY],
      [-hw * 0.55, topY * 0.78],
    ]
    const vCoord = si / (stations.length - 1)
    ring.forEach(([x, y], ri) => {
      positions.push(x, y, z)
      uvs.push(ri / ringLen, vCoord)
    })
  })

  for (let si = 0; si < stations.length - 1; si++) {
    const base = si * ringLen
    const next = (si + 1) * ringLen
    for (let ri = 0; ri < ringLen; ri++) {
      const rNext = (ri + 1) % ringLen
      indices.push(base + ri, next + ri, next + rNext)
      indices.push(base + ri, next + rNext, base + rNext)
    }
  }

  // 尾部封口
  const lastBase = (stations.length - 1) * ringLen
  const centerIdx = positions.length / 3
  positions.push(0, 0.01, 2.05)
  uvs.push(0.5, 1)
  for (let ri = 0; ri < ringLen; ri++) {
    const rNext = (ri + 1) % ringLen
    indices.push(lastBase + ri, centerIdx, lastBase + rNext)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function makeShape(pts: [number, number][]) {
  const s = new THREE.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1])
  s.closePath()
  return s
}

function buildJ20Model(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'J20_AircraftRoot'
  clickableMeshes = []
  stealthBodyMats = []

  const camoTex = createStealthCamoTexture()
  const stealthMat = new THREE.MeshStandardMaterial({
    map: camoTex,
    color: 0xdbe4ef,
    metalness: 0.42,
    roughness: 0.46,
  })
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.32,
  })
  const controlMat = new THREE.MeshStandardMaterial({
    map: camoTex,
    color: 0xcbd5e1,
    metalness: 0.45,
    roughness: 0.42,
  })
  stealthBodyMats.push(stealthMat, controlMat)

  // 茶色镀金透明座舱盖 (MeshPhysicalMaterial)
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    metalness: 0.25,
    roughness: 0.08,
    transmission: 0.52,
    ior: 1.48,
    thickness: 0.12,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  })

  // 1. 多截面放样融合升力体机身与菱形机头
  const fuselageMesh = new THREE.Mesh(buildLoftedFuselageGeometry(), stealthMat)
  fuselageMesh.name = 'Fuselage_Lofted'
  tagPart(fuselageMesh, 'eots')
  root.add(fuselageMesh)

  // 2. 气泡镀金座舱盖
  const canopyGeo = new THREE.SphereGeometry(0.24, 24, 16)
  canopyGeo.scale(0.86, 0.68, 2.85)
  const canopy = new THREE.Mesh(canopyGeo, canopyMat)
  canopy.position.set(0, 0.24, -1.55)
  tagPart(canopy, 'eots')
  root.add(canopy)

  // 3. 下颌 EOTS 宝石状光电窗口
  const eotsGeo = new THREE.OctahedronGeometry(0.09, 0)
  eotsGeo.scale(0.9, 0.65, 1.35)
  const eotsMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    metalness: 0.7,
    roughness: 0.12,
    emissive: 0x0369a1,
    emissiveIntensity: 0.35,
  })
  const eots = new THREE.Mesh(eotsGeo, eotsMat)
  eots.position.set(0, -0.17, -2.05)
  tagPart(eots, 'eots')
  root.add(eots)

  // 4. 两侧三维 DSI 鼓包进气道 + 平滑 LERX 边条翼 + 切尖三角主翼 + 腹鳍
  for (const side of [-1, 1]) {
    // DSI 进气道罩与内部三维鼓包
    const dsiShape = makeShape([
      [0, -0.58],
      [side * 0.30, -0.35],
      [side * 0.28, 0.52],
      [0, 0.56],
    ])
    const dsiGeo = new THREE.ExtrudeGeometry(dsiShape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 })
    dsiGeo.rotateX(Math.PI / 2)
    const dsi = new THREE.Mesh(dsiGeo, darkTrimMat)
    dsi.position.set(side * 0.48, 0.08, -0.68)
    tagPart(dsi, 'dsi')
    root.add(dsi)

    const bumpGeo = new THREE.SphereGeometry(0.11, 16, 12)
    bumpGeo.scale(0.85, 0.75, 1.8)
    const bump = new THREE.Mesh(bumpGeo, stealthMat)
    bump.position.set(side * 0.54, -0.02, -1.16)
    tagPart(bump, 'dsi')
    root.add(bump)

    // LERX 边条翼过渡段
    const lerxShape = makeShape([
      [0, -0.95],
      [side * 0.38, -0.15],
      [side * 0.42, 0.15],
      [0, 0.2],
    ])
    const lerxGeo = new THREE.ExtrudeGeometry(lerxShape, { depth: 0.045, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01 })
    lerxGeo.rotateX(Math.PI / 2)
    const lerx = new THREE.Mesh(lerxGeo, stealthMat)
    lerx.position.set(side * 0.54, 0.05, -0.45)
    tagPart(lerx, 'dsi')
    root.add(lerx)

    // 主切尖三角翼（带翼型倒角厚度）
    const wingShape = makeShape([
      [0, -0.55],
      [side * 1.86, 0.74],
      [side * 1.86, 1.12],
      [0, 1.24],
    ])
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.065, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018 })
    wingGeo.rotateX(Math.PI / 2)
    const wing = new THREE.Mesh(wingGeo, stealthMat)
    wing.position.set(side * 0.54, 0.04, 0.12)
    tagPart(wing, 'dsi')
    root.add(wing)

    // 机翼上表面低压吸力色带（严格贴合主翼上表面 y = 0.085）
    const sucShape = makeShape([
      [side * 0.12, -0.25],
      [side * 1.55, 0.75],
      [side * 1.48, 1.05],
      [side * 0.12, 1.05],
    ])
    const sucGeo = new THREE.ShapeGeometry(sucShape)
    sucGeo.rotateX(Math.PI / 2)
    const sucMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const sucMesh = new THREE.Mesh(sucGeo, sucMat)
    sucMesh.position.set(side * 0.54, 0.088, 0.12)
    root.add(sucMesh)
    if (side === -1) suctionBandL = sucMesh
    else suctionBandR = sucMesh

    // 尾撑延伸与双腹鳍 (VentralFin_L/R)
    const boomGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.95, 6)
    boomGeo.rotateX(Math.PI / 2)
    const boom = new THREE.Mesh(boomGeo, stealthMat)
    boom.position.set(side * 0.54, 0.02, 1.72)
    tagPart(boom, 'ventral')
    root.add(boom)

    const vFinShape = makeShape([
      [0, 0],
      [0.24, -0.28],
      [0.72, -0.26],
      [0.82, 0],
    ])
    const vFinGeo = new THREE.ExtrudeGeometry(vFinShape, { depth: 0.032, bevelEnabled: false })
    vFinGeo.rotateY(Math.PI / 2)
    const vFin = new THREE.Mesh(vFinGeo, darkTrimMat)
    vFin.name = side === -1 ? 'VentralFin_L' : 'VentralFin_R'
    vFin.position.set(side * 0.52, -0.10, 1.38)
    vFin.rotation.z = side * 0.28
    tagPart(vFin, 'ventral')
    root.add(vFin)
  }

  // 5. 两级嵌套铰链 ①：全动鸭翼 (Canard_L/R) —— 精准橙色边缘高亮条
  const canardEdgeMat = new THREE.MeshBasicMaterial({ color: 0xf97316 })
  for (const side of [-1, 1]) {
    const sweepFrame = new THREE.Group()
    sweepFrame.position.set(side * 0.50, 0.08, -1.48)
    const hingePivot = new THREE.Group()
    hingePivot.name = side === -1 ? 'Canard_L' : 'Canard_R'

    const cShape = makeShape([
      [0, -0.24],
      [side * 0.74, 0.16],
      [side * 0.68, 0.34],
      [0, 0.24],
    ])
    const cGeo = new THREE.ExtrudeGeometry(cShape, { depth: 0.042, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 })
    cGeo.rotateX(Math.PI / 2)
    const mesh = new THREE.Mesh(cGeo, controlMat)
    mesh.position.y = 0.02
    tagPart(mesh, 'canard')
    hingePivot.add(mesh)

    // 边缘识别色带
    const edgeLine = new THREE.LineLoop(new THREE.EdgesGeometry(cGeo, 35), canardEdgeMat)
    edgeLine.position.y = 0.02
    hingePivot.add(edgeLine)

    sweepFrame.add(hingePivot)
    root.add(sweepFrame)
    if (side === -1) canardLPivot = hingePivot
    else canardRPivot = hingePivot
  }

  // 6. 两级嵌套铰链 ②：主翼前缘机动襟翼 (LEFlap_L/R) —— sweepFrame 先对齐前缘后掠角，hingePivot 仅绕局部 X 轴旋转（零穿模悬空！）
  const leEdgeMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
  for (const side of [-1, 1]) {
    const sweepFrame = new THREE.Group()
    // 锚定在主翼前缘中点，严格对齐后掠角 atan2(1.29, 1.86) ≈ 34.7°
    sweepFrame.position.set(side * 1.44, 0.015, 0.20)
    sweepFrame.rotation.y = side * -0.606

    const hingePivot = new THREE.Group()
    hingePivot.name = side === -1 ? 'LEFlap_L' : 'LEFlap_R'
    const flapGeo = new THREE.BoxGeometry(1.78, 0.042, 0.20)
    const mesh = new THREE.Mesh(flapGeo, controlMat)
    mesh.position.set(0, 0, -0.10) // 铰链线在后缘 z=0，确保前缘下偏严丝合缝！
    tagPart(mesh, 'leFlap')
    hingePivot.add(mesh)

    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(flapGeo), leEdgeMat)
    edge.position.set(0, 0, -0.10)
    hingePivot.add(edge)

    sweepFrame.add(hingePivot)
    root.add(sweepFrame)
    if (side === -1) leFlapLPivot = hingePivot
    else leFlapRPivot = hingePivot
  }

  // 7. 两级嵌套铰链 ③：左右主翼后缘襟副翼 (Flaperon_L/R)
  const flapEdgeMat = new THREE.MeshBasicMaterial({ color: 0x22c55e })
  for (const side of [-1, 1]) {
    const sweepFrame = new THREE.Group()
    sweepFrame.position.set(side * 1.44, 0.01, 1.32)

    const hingePivot = new THREE.Group()
    hingePivot.name = side === -1 ? 'Flaperon_L' : 'Flaperon_R'
    const fGeo = new THREE.BoxGeometry(1.48, 0.044, 0.30)
    const mesh = new THREE.Mesh(fGeo, controlMat)
    mesh.position.set(0, 0, 0.15) // 铰链在前缘 z=0
    tagPart(mesh, 'flaperon')
    hingePivot.add(mesh)

    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(fGeo), flapEdgeMat)
    edge.position.set(0, 0, 0.15)
    hingePivot.add(edge)

    sweepFrame.add(hingePivot)
    root.add(sweepFrame)
    if (side === -1) flaperonLPivot = hingePivot
    else flaperonRPivot = hingePivot
  }

  // 8. 两级嵌套铰链 ④：全动外倾双垂尾 (VTail_L/R) —— 严格修复后掠方向（机头在 -Z，垂尾顶部向 +Z 后掠！）与外倾 24°
  const vTailEdgeMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 })
  for (const side of [-1, 1]) {
    const sweepFrame = new THREE.Group()
    sweepFrame.position.set(side * 0.56, 0.10, 1.78)
    sweepFrame.rotation.z = side * -0.42 // 向外倾斜约 24°

    const hingePivot = new THREE.Group()
    hingePivot.name = side === -1 ? 'VTail_L' : 'VTail_R'

    // 注意：rotateY(-PI/2) 将 Shape 的 +X 映射到世界 +Z（机尾方向），确保垂尾正确向后掠！
    const tShape = makeShape([
      [-0.30, 0], // 前缘根部（靠前 -Z）
      [0.24, 0.90], // 垂尾前缘向后掠至顶部（+Z）
      [0.64, 0.84], // 顶梢后缘
      [0.44, 0], // 后缘根部
    ])
    const tGeo = new THREE.ExtrudeGeometry(tShape, { depth: 0.042, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 })
    tGeo.rotateY(-Math.PI / 2)
    tGeo.translate(0.021, 0, 0)
    const mesh = new THREE.Mesh(tGeo, controlMat)
    tagPart(mesh, 'vTail')
    hingePivot.add(mesh)

    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(tGeo, 35), vTailEdgeMat)
    hingePivot.add(edge)

    sweepFrame.add(hingePivot)
    root.add(sweepFrame)
    if (side === -1) vTailLPivot = hingePivot
    else vTailRPivot = hingePivot
  }

  // 9. 双隐身锯齿尾喷口 + 巡航蓝紫尾流 + 高油门带马赫环加力尾焰
  for (const side of [-1, 1]) {
    const nozGeo = new THREE.CylinderGeometry(0.16, 0.20, 0.44, 12)
    nozGeo.rotateX(Math.PI / 2)
    const noz = new THREE.Mesh(nozGeo, darkTrimMat)
    noz.position.set(side * 0.25, -0.01, 2.22)
    tagPart(noz, 'nozzle')
    root.add(noz)

    // 巡航微弱蓝紫尾流（65% 油门）
    const pGeo = new THREE.ConeGeometry(0.11, 0.55, 12)
    pGeo.rotateX(Math.PI / 2)
    const pMat = new THREE.MeshBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0.26, depthWrite: false })
    const plume = new THREE.Mesh(pGeo, pMat)
    plume.position.set(side * 0.25, -0.01, 2.66)
    root.add(plume)
    if (side === -1) cruisePlumeL = plume
    else cruisePlumeR = plume

    // 高油门加力羽流 + 3 道马赫环 (Shock Diamonds)
    const fg = new THREE.Group()
    fg.position.set(side * 0.25, -0.01, 2.45)
    const outerGeo = new THREE.ConeGeometry(0.15, 1.45, 16)
    outerGeo.rotateX(Math.PI / 2)
    outerGeo.translate(0, 0, 0.72)
    fg.add(new THREE.Mesh(outerGeo, new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.62, depthWrite: false })))

    const innerGeo = new THREE.ConeGeometry(0.085, 1.0, 14)
    innerGeo.rotateX(Math.PI / 2)
    innerGeo.translate(0, 0, 0.5)
    fg.add(new THREE.Mesh(innerGeo, new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85, depthWrite: false })))

    for (let m = 0; m < 3; m++) {
      const ringGeo = new THREE.OctahedronGeometry(0.065 - m * 0.012, 0)
      ringGeo.scale(1, 1, 1.9)
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }))
      ring.position.z = 0.28 + m * 0.34
      fg.add(ring)
    }
    root.add(fg)
    if (side === -1) flameGroupL = fg
    else flameGroupR = fg
  }

  // 10. 可收放三点起落架 (Gear_Nose / Gear_Main)
  gearGroup = new THREE.Group()
  gearGroup.name = 'LandingGear'
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 })
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })

  const noseGear = new THREE.Group()
  noseGear.name = 'Gear_Nose'
  const nStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 8), strutMat)
  nStrut.position.set(0, -0.40, -1.72)
  const nTire = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 14), tireMat)
  nTire.rotation.z = Math.PI / 2
  nTire.position.set(0, -0.66, -1.72)
  tagPart(nTire, 'ventral')
  noseGear.add(nStrut, nTire)
  gearGroup.add(noseGear)

  for (const side of [-1, 1]) {
    const mainGear = new THREE.Group()
    mainGear.name = side === -1 ? 'Gear_Main_L' : 'Gear_Main_R'
    const mStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.54, 8), strutMat)
    mStrut.position.set(side * 0.62, -0.38, 0.52)
    const mTire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 14), tireMat)
    mTire.rotation.z = Math.PI / 2
    mTire.position.set(side * 0.62, -0.65, 0.52)
    tagPart(mTire, 'ventral')
    mainGear.add(mStrut, mTire)
    gearGroup.add(mainGear)
  }
  root.add(gearGroup)

  // 11. 透视拆解模式内部标注：CG（重心，绿球）与 AC（气动中性点，红球）
  cgAcMarkers = new THREE.Group()
  cgAcMarkers.visible = false
  const cgSphere = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), new THREE.MeshBasicMaterial({ color: 0x22c55e }))
  cgSphere.position.set(0, 0.02, 0.18) // 重心 CG
  const acSphere = new THREE.Mesh(new THREE.SphereGeometry(0.10, 16, 16), new THREE.MeshBasicMaterial({ color: 0xef4444 }))
  acSphere.position.set(0, 0.02, -0.08) // 放宽静稳定度下气动中性点 AC 略靠前
  cgAcMarkers.add(cgSphere, acSphere)
  root.add(cgAcMarkers)

  // 12. 3D 丝带双涡流管（TubeGeometry + 流动条纹，严格约束在主翼上表面 y >= 0.14，绝不穿机腹！）
  vortexRibbonGroup = new THREE.Group()
  vortexTex = createVortexStripeTexture()
  for (const side of [-1, 1]) {
    // 鸭翼耦合涡流管（青色）
    const canardCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.92, 0.15, -1.25),
      new THREE.Vector3(side * 1.05, 0.24, -0.35),
      new THREE.Vector3(side * 1.24, 0.30, 0.55),
      new THREE.Vector3(side * 1.38, 0.36, 1.65),
    ])
    const cTube = new THREE.Mesh(
      new THREE.TubeGeometry(canardCurve, 32, 0.048, 8, false),
      new THREE.MeshBasicMaterial({ map: vortexTex, color: 0x38bdf8, transparent: true, opacity: 0.85, depthWrite: false }),
    )
    vortexRibbonGroup.add(cTube)

    // 边条翼耦合涡流管（紫色）
    const lerxCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.68, 0.14, -0.78),
      new THREE.Vector3(side * 0.84, 0.22, 0.05),
      new THREE.Vector3(side * 0.98, 0.27, 0.95),
      new THREE.Vector3(side * 1.12, 0.34, 1.85),
    ])
    const lTube = new THREE.Mesh(
      new THREE.TubeGeometry(lerxCurve, 32, 0.036, 8, false),
      new THREE.MeshBasicMaterial({ map: vortexTex, color: 0xa78bfa, transparent: true, opacity: 0.78, depthWrite: false }),
    )
    vortexRibbonGroup.add(lTube)
  }
  root.add(vortexRibbonGroup)

  // 13. 着陆气动刹车散乱阻力尾迹（仅接地滑跑制动段激活）
  const wakeCount = 90
  const wakePos = new Float32Array(wakeCount * 3)
  for (let i = 0; i < wakeCount; i++) {
    wakePos[i * 3] = (Math.random() - 0.5) * 3.2
    wakePos[i * 3 + 1] = 0.08 + Math.random() * 0.55
    wakePos[i * 3 + 2] = -0.8 + Math.random() * 3.8
  }
  const wGeo = new THREE.BufferGeometry()
  wGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3))
  wakeDragPoints = new THREE.Points(
    wGeo,
    new THREE.PointsMaterial({ color: 0xf97316, size: 0.09, transparent: true, opacity: 0.65 }),
  )
  wakeDragPoints.visible = false
  root.add(wakeDragPoints)

  // 14. 3D 实时四力矢量箭头（升力 L / 重力 W / 推力 T / 阻力 D）
  forceArrowsGroup = new THREE.Group()
  const origin = new THREE.Vector3(0, 0.02, 0.18)
  arrowLift = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, 1.2, 0x22c55e, 0.26, 0.16)
  arrowWeight = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), origin, 1.1, 0xf59e0b, 0.26, 0.16)
  arrowThrust = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0.02, -0.5), 1.2, 0x38bdf8, 0.26, 0.16)
  arrowDrag = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.02, 0.9), 0.7, 0xef4444, 0.24, 0.15)
  forceArrowsGroup.add(arrowLift, arrowWeight, arrowThrust, arrowDrag)
  root.add(forceArrowsGroup)

  return root
}

function buildRunwayPlatform(): THREE.Group {
  const g = new THREE.Group()
  const slab = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 28),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.05 }),
  )
  slab.rotation.x = -Math.PI / 2
  slab.position.y = -0.78
  g.add(slab)

  // 跑道白色中线标线
  const markMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
  for (let z = -10; z <= 10; z += 3.2) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.5), markMat)
    dash.rotation.x = -Math.PI / 2
    dash.position.set(0, -0.775, z)
    g.add(dash)
  }
  return g
}

function initThree() {
  const container = containerRef.value
  if (!container) return

  const width = container.clientWidth || 640
  const height = 420

  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100)
  camera.position.set(4.5, 2.2, 4.3)

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setSize(width, height)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  container.appendChild(renderer.domElement)

  // 引入 RoomEnvironment IBL 环境反射（消除死黑与廉价塑料感）
  pmremGenerator = new THREE.PMREMGenerator(renderer)
  const roomEnv = new RoomEnvironment()
  envRT = pmremGenerator.fromScene(roomEnv, 0.04)
  scene.environment = envRT.texture
  roomEnv.dispose()

  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 2.8
  controls.maxDistance = 12.0

  // 柔和天空-地面双半球光 + 主光 + 底部反射补光（彻底消除机腹死黑）
  scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x64748b, 0.95))
  const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.6)
  keyLight.position.set(6, 9, 5)
  scene.add(keyLight)
  const bellyFill = new THREE.DirectionalLight(0xbae6fd, 0.75)
  bellyFill.position.set(-4, -5, 2)
  scene.add(bellyFill)

  runwayGroup = buildRunwayPlatform()
  scene.add(runwayGroup)

  aircraftRoot = buildJ20Model()
  scene.add(aircraftRoot)

  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  renderer.domElement.addEventListener('pointerup', onPointerUp)
  window.addEventListener('resize', onResize)

  clock.start()
  animate()
}

function onPointerDown(e: PointerEvent) {
  downClientX = e.clientX
  downClientY = e.clientY
}

function onPointerUp(e: PointerEvent) {
  // 仅当按下到抬起位移 < 5px 才判定为点击拾取，彻底根治拖拽旋转误触！
  const dist = Math.hypot(e.clientX - downClientX, e.clientY - downClientY)
  if (dist >= 5 || !renderer || !camera) return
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

function setCameraView(view: 'side' | 'top' | 'front-dsi' | 'chase') {
  if (!camera || !controls) return
  if (view === 'side') camera.position.set(6.2, 0.8, 0.2)
  else if (view === 'top') camera.position.set(0.01, 7.2, 0.3)
  else if (view === 'front-dsi') camera.position.set(2.4, 0.65, -4.4)
  else camera.position.set(3.2, 2.0, 5.2)
  controls.target.set(0, 0, 0)
  controls.update()
}

function animate() {
  animFrameId = requestAnimationFrame(animate)
  const dt = Math.min(clock.getDelta(), 0.05)
  const inp = effectiveInputs.value

  // 1. 简化俯仰与 FBW 闭环动力学步进
  const stepped = stepPitchDynamics({
    alphaDeg: simAlpha.value,
    alphaRate: simAlphaRate.value,
    targetAlphaDeg: inp.targetAlphaDeg,
    fbwEnabled: fbwEnabled.value,
    dt,
  })
  simAlpha.value = stepped.alphaDeg
  simAlphaRate.value = stepped.alphaRate
  fbwTrimLive.value = stepped.fbwCorrectionDeg

  const tel = telemetry.value
  const k = Math.min(1, dt * 8)

  // 2. 透视拆解皮肤与 CG/AC 标注联动
  const isXray = skinMode.value === 'xray'
  for (const m of stealthBodyMats) {
    m.transparent = isXray
    m.opacity = isXray ? 0.32 : 1.0
    m.depthWrite = !isXray
  }
  if (cgAcMarkers) cgAcMarkers.visible = isXray

  // 3. 跑道参考系仅在起飞滑跑/降落接地时显现
  if (runwayGroup) {
    runwayGroup.visible = inp.gearDown
  }

  // 4. 机身姿态与可收放起落架
  if (aircraftRoot) {
    const pitchRad = THREE.MathUtils.degToRad(tel.pitchDeg)
    const rollRad = THREE.MathUtils.degToRad(inp.bodyRollDeg)
    const yawRad = THREE.MathUtils.degToRad(inp.bodyYawDeg)
    aircraftRoot.rotation.x = THREE.MathUtils.lerp(aircraftRoot.rotation.x, pitchRad, k)
    aircraftRoot.rotation.z = THREE.MathUtils.lerp(aircraftRoot.rotation.z, rollRad, k)
    aircraftRoot.rotation.y = THREE.MathUtils.lerp(aircraftRoot.rotation.y, yawRad, k)
    // 离地爬升时微微抬高机身
    const targetY = inp.gearDown ? 0 : 0.45
    aircraftRoot.position.y = THREE.MathUtils.lerp(aircraftRoot.position.y, targetY, k)
  }
  if (gearGroup) gearGroup.visible = inp.gearDown

  // 5. 四组两级铰接舵面精准偏转
  const canardRad = THREE.MathUtils.degToRad(inp.canardDeg + stepped.fbwCorrectionDeg)
  if (canardLPivot) canardLPivot.rotation.x = THREE.MathUtils.lerp(canardLPivot.rotation.x, canardRad, k)
  if (canardRPivot) canardRPivot.rotation.x = THREE.MathUtils.lerp(canardRPivot.rotation.x, canardRad, k)

  // 前缘机动襟翼：仅绕 sweepFrame 内部局部 X 轴下偏（正角 = 前缘下压）
  const leRad = THREE.MathUtils.degToRad(-inp.leFlapDeg)
  if (leFlapLPivot) leFlapLPivot.rotation.x = THREE.MathUtils.lerp(leFlapLPivot.rotation.x, leRad, k)
  if (leFlapRPivot) leFlapRPivot.rotation.x = THREE.MathUtils.lerp(leFlapRPivot.rotation.x, leRad, k)

  // 后缘襟副翼：反对称差动（向左侧滚转 = 左上偏、右下偏）
  const leftFlapRad = THREE.MathUtils.degToRad(inp.flaperonSymDeg - inp.flaperonDiffDeg)
  const rightFlapRad = THREE.MathUtils.degToRad(inp.flaperonSymDeg + inp.flaperonDiffDeg)
  if (flaperonLPivot) flaperonLPivot.rotation.x = THREE.MathUtils.lerp(flaperonLPivot.rotation.x, leftFlapRad, k)
  if (flaperonRPivot) flaperonRPivot.rotation.x = THREE.MathUtils.lerp(flaperonRPivot.rotation.x, rightFlapRad, k)

  // 全动外倾双垂尾：严格右手坐标系校准！正 yawDeg（向左偏航）→ 后缘向左 (-X) 偏转（即绕 Y 轴负角旋转）
  const vTailYawRad = THREE.MathUtils.degToRad(-inp.yawDeg)
  if (vTailLPivot) vTailLPivot.rotation.y = THREE.MathUtils.lerp(vTailLPivot.rotation.y, vTailYawRad, k)
  if (vTailRPivot) vTailRPivot.rotation.y = THREE.MathUtils.lerp(vTailRPivot.rotation.y, vTailYawRad, k)

  // 6. 巡航蓝紫微尾流 vs >85% 油门带马赫环加力羽流
  const afterburnerOn = inp.throttle > 85
  const pulse = 0.92 + Math.sin(clock.elapsedTime * 34) * 0.1
  if (flameGroupL && flameGroupR) {
    flameGroupL.visible = afterburnerOn
    flameGroupR.visible = afterburnerOn
    if (afterburnerOn) {
      const sLen = (0.7 + ((inp.throttle - 85) / 15) * 0.5) * pulse
      flameGroupL.scale.set(1, 1, sLen)
      flameGroupR.scale.set(1, 1, sLen)
    }
  }
  if (cruisePlumeL && cruisePlumeR) {
    const showCruise = !afterburnerOn && inp.throttle > 30
    cruisePlumeL.visible = showCruise
    cruisePlumeR.visible = showCruise
  }

  // 7. 3D 丝带双涡流管（失速变红报警）与着陆散乱阻力尾迹
  if (vortexRibbonGroup) {
    const showCoherent = showVortex.value && (inp.vortexMode === 'coherent' || tel.alphaDeg >= 8) && inp.vortexMode !== 'wake-drag'
    vortexRibbonGroup.visible = showCoherent
    if (showCoherent && vortexTex) {
      vortexTex.offset.x -= dt * (tel.isStalled ? 4.8 : 2.6)
      vortexRibbonGroup.children.forEach((c) => {
        const mesh = c as THREE.Mesh
        const mat = mesh.material as THREE.MeshBasicMaterial
        if (tel.isStalled) {
          mat.color.setHex(0xef4444)
          mat.opacity = 0.95
        } else {
          mat.opacity = 0.45 + tel.suctionIntensity * 0.5
        }
      })
    }
  }
  if (wakeDragPoints) {
    wakeDragPoints.visible = showVortex.value && inp.vortexMode === 'wake-drag'
    if (wakeDragPoints.visible) {
      const attr = wakeDragPoints.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < attr.count; i++) {
        let z = attr.getZ(i) + dt * 4.5
        if (z > 3.2) z = -0.8
        attr.setZ(i, z)
      }
      attr.needsUpdate = true
    }
  }

  // 8. 机翼上表面低压吸力色带
  const sucOp = showSuction.value ? (tel.isStalled ? 0.55 : tel.suctionIntensity * 0.52) : 0
  for (const band of [suctionBandL, suctionBandR]) {
    if (!band) continue
    band.visible = sucOp > 0.02
    const mat = band.material as THREE.MeshBasicMaterial
    mat.opacity = sucOp
    mat.color.setHex(tel.isStalled ? 0xef4444 : 0x38bdf8)
  }

  // 9. 3D 四力实时矢量箭头
  if (forceArrowsGroup) {
    forceArrowsGroup.visible = showForces.value
    if (showForces.value) {
      arrowLift?.setLength(Math.max(0.25, Math.min(2.4, tel.liftKN / 145)), 0.26, 0.15)
      arrowWeight?.setLength(Math.max(0.25, Math.min(2.0, tel.weightKN / 145)), 0.26, 0.15)
      arrowThrust?.setLength(Math.max(0.25, Math.min(2.2, tel.thrustKN / 145)), 0.26, 0.15)
      arrowDrag?.setLength(Math.max(0.2, Math.min(2.0, tel.dragKN / 90)), 0.24, 0.14)
    }
  }

  if (controls) controls.update()
  if (renderer && scene && camera) renderer.render(scene, camera)
}

function onResize() {
  const container = containerRef.value
  if (!container || !renderer || !camera) return
  const width = container.clientWidth || 640
  camera.aspect = width / 420
  camera.updateProjectionMatrix()
  renderer.setSize(width, 420)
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
    renderer.domElement.removeEventListener('pointerup', onPointerUp)
  }
  if (controls) {
    controls.dispose()
    controls = null
  }
  if (envRT) {
    envRT.dispose()
    envRT = null
  }
  if (pmremGenerator) {
    pmremGenerator.dispose()
    pmremGenerator = null
  }
  for (const tex of disposableTextures) {
    tex.dispose()
  }
  disposableTextures.length = 0

  if (scene) {
    scene.traverse((obj) => {
      const m = obj as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose())
        else m.material.dispose()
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
      <span class="demo-tag">✈️ 3D WebGL PBR 航空空气动力学实验室</span>
      <h3 class="demo-title">{{ block.title || '歼-20 全动鸭翼与三轴机动 3D 实验室' }}</h3>
      <p v-if="block.instruction" class="demo-inst">{{ block.instruction }}</p>
    </div>

    <div class="teaching-disclaimer">
      📐 <strong>教学模型说明</strong>：本实验室数值用于交互教学演示物理规律，不代表真实机型性能或操作数据。
    </div>

    <!-- 1. 三阶段起飞 / 空中机动 / 两阶段降落 预设切换 -->
    <div class="preset-bar">
      <button
        v-for="p in FLIGHT_PRESETS"
        :key="p.id"
        type="button"
        class="preset-btn"
        :class="{ active: activePreset === p.id }"
        @click="selectPreset(p.id)"
      >
        {{ p.label }}
      </button>
      <button type="button" class="preset-btn" :class="{ active: activePreset === 'manual' }" @click="enterManual">
        🎛️ 手动操纵
      </button>
    </div>

    <!-- 2. 3D 视窗与顶部工具栏 -->
    <div class="stage-wrap">
      <div class="stage-toolbar">
        <div class="tool-group">
          <button type="button" class="tb-btn" :class="{ on: skinMode === 'stealth' }" @click="skinMode = 'stealth'">
            ✈️ 隐身涂装
          </button>
          <button type="button" class="tb-btn" :class="{ on: skinMode === 'xray' }" @click="skinMode = 'xray'">
            🔍 透视拆解 (CG/AC)
          </button>
          <button type="button" class="tb-btn" :class="{ on: fbwEnabled, warn: !fbwEnabled }" @click="toggleFbw">
            {{ fbwEnabled ? '🤖 电传 FBW：开' : '⚠️ 电传 FBW：关' }}
          </button>
          <button type="button" class="tb-btn gust-btn" @click="injectGust">⚡ 施加气流微扰</button>
        </div>

        <div class="tool-group">
          <button type="button" class="tb-btn" :class="{ on: showVortex }" @click="showVortex = !showVortex">💨 涡流</button>
          <button type="button" class="tb-btn" :class="{ on: showForces }" @click="showForces = !showForces">📐 四力</button>
          <button type="button" class="tb-btn" :class="{ on: showSuction }" @click="showSuction = !showSuction">🔵 低压带</button>
        </div>
      </div>

      <div ref="containerRef" class="canvas-box">
        <!-- 实时飞行动力学遥测角标 -->
        <div class="hud-gauges">
          <div>空速 V：<strong>{{ telemetry.airspeedKmh }} km/h</strong></div>
          <div>迎角 α / 俯仰 θ：<strong>{{ telemetry.alphaDeg }}° / {{ telemetry.pitchDeg }}°</strong></div>
          <div>升力 L / 重力 mg：<strong>{{ telemetry.liftKN }} / {{ telemetry.weightKN }} kN</strong></div>
          <div>推力 T / 阻力 D：<strong>{{ telemetry.thrustKN }} / {{ telemetry.dragKN }} kN</strong></div>
        </div>

        <div v-if="telemetry.isStalled" class="stall-alarm">
          🚨 迎角超过教学失速阈值 ({{ TEACHING_MODEL.stallAlphaDeg }}°) · 涡流发散失速！请打开 FBW 稳态
        </div>

        <!-- 4 组快捷视角按钮 -->
        <div class="cam-bar">
          <button type="button" @click="setCameraView('side')">侧视</button>
          <button type="button" @click="setCameraView('top')">俯视</button>
          <button type="button" @click="setCameraView('front-dsi')">正视 DSI</button>
          <button type="button" @click="setCameraView('chase')">尾追</button>
        </div>
      </div>
    </div>

    <!-- 独立外部部件信息条（绝不遮挡 3D 机翼与机头！） -->
    <div class="part-strip">
      <div class="part-strip-head">
        <span class="part-dot" :style="{ background: selectedPart.color }" />
        <strong>{{ selectedPart.name }}</strong>
        <span class="part-en">{{ selectedPart.en }}</span>
        <span v-if="skinMode === 'xray'" class="cg-legend">🟢 CG 重心 · 🔴 AC 气动中性点</span>
      </div>
      <p class="part-strip-text">{{ selectedPart.role }}</p>
    </div>

    <!-- 3. 手动飞行员操纵滑块 -->
    <div class="manual-grid">
      <div class="ctrl-box">
        <div class="ctrl-top"><span>🟠 全动鸭翼偏角</span><strong>{{ manualCanard }}°</strong></div>
        <input v-model.number="manualCanard" type="range" min="-38" max="28" step="2" @input="enterManual" />
      </div>
      <div class="ctrl-box">
        <div class="ctrl-top"><span>🟢 襟副翼差动滚转</span><strong>{{ manualRollDiff }}°</strong></div>
        <input v-model.number="manualRollDiff" type="range" min="-28" max="28" step="2" @input="enterManual" />
      </div>
      <div class="ctrl-box">
        <div class="ctrl-top"><span>🟣 外倾双垂尾偏航</span><strong>{{ manualYaw }}°</strong></div>
        <input v-model.number="manualYaw" type="range" min="-26" max="26" step="2" @input="enterManual" />
      </div>
      <div class="ctrl-box">
        <div class="ctrl-top"><span>🔥 发动机油门（>85% 加力）</span><strong>{{ manualThrottle }}%</strong></div>
        <input v-model.number="manualThrottle" type="range" min="15" max="100" step="5" @input="enterManual" />
      </div>
    </div>

    <!-- 4. 实时双档气动解说 -->
    <div class="explain-box">
      <div class="ex-kid"><strong>🌱 实时动作解说：</strong>{{ effectiveInputs.kidExplain }}</div>
      <div class="ex-adv"><strong>🚀 空气动力学与飞控原理：</strong>{{ effectiveInputs.advExplain }}</div>
    </div>
  </section>
</template>

<style scoped>
.j20-demo {
  border: 2px solid var(--brand-soft);
  background: linear-gradient(180deg, #fff 0%, #fffcf7 100%);
}

.demo-head {
  margin-bottom: 8px;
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

.teaching-disclaimer {
  background: #eff6ff;
  border: 1.5px solid #93c5fd;
  color: #1e3a8a;
  border-radius: 10px;
  padding: 8px 12px;
  font-size: 12.5px;
  margin-bottom: 10px;
}

.preset-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.preset-btn {
  padding: 6px 11px;
  border-radius: 999px;
  background: #f5efe6;
  border: 1.5px solid var(--line);
  font-size: 12.5px;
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
  background: #0f172a;
  border-radius: 16px;
  overflow: hidden;
  border: 2px solid #1e293b;
  margin-bottom: 10px;
}

.stage-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(15, 23, 42, 0.96);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.tool-group {
  display: flex;
  flex-wrap: wrap;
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

.tb-btn.warn {
  background: #b91c1c;
  color: #fff;
  border-color: #fca5a5;
}

.tb-btn.gust-btn {
  background: rgba(245, 158, 11, 0.22);
  color: #fde68a;
  border-color: rgba(245, 158, 11, 0.5);
}

.canvas-box {
  position: relative;
  width: 100%;
  height: 420px;
  background: linear-gradient(180deg, #1e3a5f 0%, #334e6f 52%, #1e293b 100%);
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
}

.canvas-box:active {
  cursor: grabbing;
}

.hud-gauges {
  position: absolute;
  top: 10px;
  left: 10px;
  background: rgba(15, 23, 42, 0.84);
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 10px;
  padding: 7px 10px;
  font-size: 11.5px;
  color: #cbd5e1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  pointer-events: none;
}

.hud-gauges strong {
  color: #38bdf8;
}

.stall-alarm {
  position: absolute;
  top: 10px;
  right: 10px;
  background: rgba(185, 28, 28, 0.92);
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  padding: 6px 12px;
  border-radius: 10px;
  border: 1px solid #fca5a5;
  pointer-events: none;
}

.cam-bar {
  position: absolute;
  bottom: 10px;
  right: 10px;
  display: flex;
  gap: 5px;
}

.cam-bar button {
  background: rgba(15, 23, 42, 0.82);
  color: #e2e8f0;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  padding: 4px 9px;
  font-size: 11.5px;
  font-weight: 700;
}

.cam-bar button:hover {
  background: #0284c7;
}

.part-strip {
  background: #f8fafc;
  border: 1.5px solid #cbd5e1;
  border-radius: 12px;
  padding: 10px 14px;
  margin-bottom: 10px;
}

.part-strip-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13.5px;
  color: #0f172a;
  margin-bottom: 4px;
}

.part-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.part-en {
  font-size: 12px;
  color: #64748b;
}

.cg-legend {
  margin-left: auto;
  font-size: 12px;
  font-weight: 700;
  color: #1e293b;
}

.part-strip-text {
  margin: 0;
  font-size: 13px;
  color: #334155;
  line-height: 1.55;
}

.manual-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-bottom: 10px;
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
}
</style>
