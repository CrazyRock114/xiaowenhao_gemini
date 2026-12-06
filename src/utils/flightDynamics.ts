export type FlightPresetId =
  | 'takeoff-roll'
  | 'takeoff-rotate'
  | 'takeoff-climb'
  | 'cruise'
  | 'pitch-up'
  | 'coord-turn'
  | 'yaw-left'
  | 'landing-approach'
  | 'landing-brake'
  | 'manual'

export interface FlightPreset {
  id: Exclude<FlightPresetId, 'manual'>
  label: string
  group: 'takeoff' | 'maneuver' | 'landing'
  airspeedKmh: number
  targetAlphaDeg: number
  flightPathDeg: number // 航迹角 γ，俯仰角 θ = α + γ
  canardDeg: number // 正 = 前缘上扬抬头；负 = 前缘下偏（气动刹车）
  leFlapDeg: number // 正 = 前缘下偏增升
  flaperonSymDeg: number // 正 = 后缘下偏；负 = 后缘上偏
  flaperonDiffDeg: number // 正 = 向左滚转（左上偏、右下偏）
  yawDeg: number // 正 = 垂尾后缘向左偏转 -> 推机尾向右 -> 机头向左偏航
  throttle: number // 0 ~ 100
  bodyRollDeg: number // 正 = 向左滚转
  bodyYawDeg: number // 正 = 向左偏航
  gearDown: boolean
  vortexMode: 'coherent' | 'none' | 'wake-drag'
  kidExplain: string
  advExplain: string
}

/** 教学简化模型常量（仅用于交互教学演示物理规律，不代表真实机型性能数据） */
export const TEACHING_MODEL = {
  massKg: 24000,
  g: 9.81,
  stallAlphaDeg: 32,
  vrKmh: 255,
  maxThrustKN: 260,
}

export const FLIGHT_PRESETS: FlightPreset[] = [
  {
    id: 'takeoff-roll',
    label: '🛫 ① 加速滑跑',
    group: 'takeoff',
    airspeedKmh: 195,
    targetAlphaDeg: 2,
    flightPathDeg: 0,
    canardDeg: 4,
    leFlapDeg: 18,
    flaperonSymDeg: 12,
    flaperonDiffDeg: 0,
    yawDeg: 0,
    throttle: 100,
    bodyRollDeg: 0,
    bodyYawDeg: 0,
    gearDown: true,
    vortexMode: 'none',
    kidExplain:
      '【起飞第 1 步：全力加速】双尾喷口点亮带马赫环的加力尾焰，推力远大于空气阻力，推着威龙在跑道狂奔！前缘机动襟翼与后缘襟副翼下偏弯出大弧度兜住空气，此时升力还小于重力，三点起落架紧贴跑道。',
    advExplain:
      '滑跑初段：双发加力全开（T >> D）驱动空速向教学抬轮速度 V_R 爬升；前缘襟翼下偏增大翼型弯度，此时 L < mg，由跑道地面支持力平衡剩余重力。',
  },
  {
    id: 'takeoff-rotate',
    label: '🛫 ② 达 V_R 抬前轮',
    group: 'takeoff',
    airspeedKmh: 265,
    targetAlphaDeg: 13,
    flightPathDeg: 0,
    canardDeg: 18,
    leFlapDeg: 18,
    flaperonSymDeg: -10,
    flaperonDiffDeg: 0,
    yawDeg: 0,
    throttle: 100,
    bodyRollDeg: 0,
    bodyYawDeg: 0,
    gearDown: true,
    vortexMode: 'coherent',
    kidExplain:
      '【起飞第 2 步：鸭翼拉起机头！】速度达到抬轮线，机头全动鸭翼前缘上扬、后缘襟副翼微上偏配平，机头帅气抬起！鸭翼与边条立刻卷出青紫两条旋转涡流丝带扫过主翼上方，升力瞬间暴涨至 L ≥ mg！',
    advExplain:
      '达到抬轮速度 V_R 后，全动鸭翼正偏在 CG 前方输出抬头力矩，迎角 α 迅速增至约 13°，鸭翼-边条近距耦合涡流扫过主翼上表面大幅提升 C_L(α)，地面支持力归零（L ≥ mg）进入离地临界点。',
  },
  {
    id: 'takeoff-climb',
    label: '🛫 ③ 离地收轮爬升',
    group: 'takeoff',
    airspeedKmh: 340,
    targetAlphaDeg: 10,
    flightPathDeg: 14,
    canardDeg: 12,
    leFlapDeg: 10,
    flaperonSymDeg: -6,
    flaperonDiffDeg: 0,
    yawDeg: 0,
    throttle: 96,
    bodyRollDeg: 0,
    bodyYawDeg: 0,
    gearDown: false,
    vortexMode: 'coherent',
    kidExplain:
      '【起飞第 3 步：收轮冲上蓝天！】竖直向上合力把威龙托离地面，三点起落架迅速收进机腹舱内大幅减小空气阻力，沿着 14° 航迹角呼啸爬升！注意此时俯仰角 θ = 迎角 α + 航迹角 γ。',
    advExplain:
      '离地爬升段：竖直合力向上加速爬升，起落架收起消除寄生阻力；此时机身俯仰角 θ = α (10°) + 航迹角 γ (14°) = 24°，清晰区分「迎角」与「俯仰角」。',
  },
  {
    id: 'cruise',
    label: '✈️ 高速隐身巡航',
    group: 'maneuver',
    airspeedKmh: 920,
    targetAlphaDeg: 2,
    flightPathDeg: 0,
    canardDeg: 0,
    leFlapDeg: 0,
    flaperonSymDeg: 0,
    flaperonDiffDeg: 0,
    yawDeg: 0,
    throttle: 65,
    bodyRollDeg: 0,
    bodyYawDeg: 0,
    gearDown: false,
    vortexMode: 'none',
    kidExplain:
      '【低阻隐身巡航】高空巡航无需开加力（尾喷口仅见微弱蓝紫尾流），鸭翼、襟副翼和外倾双垂尾全部归零齐平，机身像光滑锋利的隐形飞镖，阻力最小且雷达反射最弱！',
    advExplain:
      '常规军用推力（65% 油门，关闭加力燃烧室）平飞配平：L = mg、T = D，所有舵面保持 0° 零偏角以最小化诱导阻力与雷达散射截面（RCS）。',
  },
  {
    id: 'pitch-up',
    label: '⬆️ 大迎角涡流爬升',
    group: 'maneuver',
    airspeedKmh: 520,
    targetAlphaDeg: 22,
    flightPathDeg: 8,
    canardDeg: 22,
    leFlapDeg: 20,
    flaperonSymDeg: -14,
    flaperonDiffDeg: 0,
    yawDeg: 0,
    throttle: 95,
    bodyRollDeg: 0,
    bodyYawDeg: 0,
    gearDown: false,
    vortexMode: 'coherent',
    kidExplain:
      '【大迎角涡流增升！】迎角拉到 22° 时，机翼上方的低压吸力色带亮起，鸭翼和边条拉出的双涡流管紧紧吸住主翼气流不脱轨，让威龙在大迎角下依然稳如磐石！',
    advExplain:
      '高迎角机动：α = 22° 接近常规翼型失速区，但鸭翼-边条耦合涡流向主翼上表面附面层持续注入动能，显著推迟气流分离并产生强低压吸力峰。',
  },
  {
    id: 'coord-turn',
    label: '🔄 向左协调转弯',
    group: 'maneuver',
    airspeedKmh: 640,
    targetAlphaDeg: 8,
    flightPathDeg: 0,
    canardDeg: 8,
    leFlapDeg: 8,
    flaperonSymDeg: -4,
    flaperonDiffDeg: 24,
    yawDeg: 8,
    throttle: 84,
    bodyRollDeg: 34,
    bodyYawDeg: 10,
    gearDown: false,
    vortexMode: 'coherent',
    kidExplain:
      '【优雅向左压坡度转弯！】想在空中高速左转，不能只靠尾巴硬掰：左襟副翼上翘减升、右襟副翼下压增升，先让机身向左滚转倾斜，用倾斜的大升力拉着飞机拐弯，双垂尾再轻轻配合消除侧滑！',
    advExplain:
      '协调盘旋转弯：后缘襟副翼反对称差动建立 34° 左倾坡度，升力的水平分量 L·sin(φ) 提供转弯向心力；外倾双垂尾同步微量左偏协调偏航角速率、消除侧滑。',
  },
  {
    id: 'yaw-left',
    label: '↔️ 向左偏航',
    group: 'maneuver',
    airspeedKmh: 580,
    targetAlphaDeg: 3,
    flightPathDeg: 0,
    canardDeg: 0,
    leFlapDeg: 0,
    flaperonSymDeg: 0,
    flaperonDiffDeg: 0,
    yawDeg: 22,
    throttle: 74,
    bodyRollDeg: 0,
    bodyYawDeg: 16,
    gearDown: false,
    vortexMode: 'none',
    kidExplain:
      '【双垂尾精准向右推尾、机头左转！】两片后掠外倾的全动双垂尾后缘同步向左偏转，迎面气流被拨向左边，反作用力把机尾推向右边，机头就稳稳向左偏航啦！',
    advExplain:
      '纯偏航控制（右手坐标系校准）：双垂尾后缘左偏产生向右的侧向气动力，相对 CG 形成逆时针（左偏）偏航力矩，偏转方向与机身左偏航严格同向一致。',
  },
  {
    id: 'landing-approach',
    label: '🛬 ① 进近大迎角拉平',
    group: 'landing',
    airspeedKmh: 260,
    targetAlphaDeg: 11,
    flightPathDeg: -3,
    canardDeg: 12,
    leFlapDeg: 20,
    flaperonSymDeg: 14,
    flaperonDiffDeg: 0,
    yawDeg: 0,
    throttle: 38,
    bodyRollDeg: 0,
    bodyYawDeg: 0,
    gearDown: true,
    vortexMode: 'coherent',
    kidExplain:
      '【降落第 1 步：抬头稳稳进近】接地前放下起落架，机头保持 +11° 迎角稳稳下滑，用低速涡流托住机身轻柔接触跑道，同时宽大的机身已经开始兜风减速！',
    advExplain:
      '进近拉平段（Flare）：起落架放下，发动机收至低推力，维持约 11° 高迎角利用诱导阻力与涡流升力平缓降低下沉率，准备主轮轻柔接地。',
  },
  {
    id: 'landing-brake',
    label: '🛬 ② 接地滑跑气动刹车',
    group: 'landing',
    airspeedKmh: 185,
    targetAlphaDeg: 0,
    flightPathDeg: 0,
    canardDeg: -38,
    leFlapDeg: 16,
    flaperonSymDeg: 26,
    flaperonDiffDeg: 0,
    yawDeg: 0,
    throttle: 15,
    bodyRollDeg: 0,
    bodyYawDeg: 0,
    gearDown: true,
    vortexMode: 'wake-drag',
    kidExplain:
      '【降落第 2 步：鸭翼大扣头气动刹车！】前轮接地机身放平（0°）后，全动鸭翼前缘「啪」地猛扣 -38°、后缘襟副翼展开，高升力涡流消失、变成滚滚阻力尾迹狠狠帮轮胎踩刹车！',
    advExplain:
      '接地滑跑制动段：前轮压地机身俯仰角归 0°，飞控指令鸭翼大幅负偏（-38°）并展开襟副翼充当分布式气动减速板；此时相干涡流升力消失，代之以强压差阻力尾迹大幅降低机轮刹车热负荷。',
  },
]

export interface AerodynamicTelemetry {
  airspeedKmh: number
  alphaDeg: number // 真实迎角 α
  pitchDeg: number // 俯仰角 θ = α + γ
  cl: number
  cd: number
  liftKN: number
  weightKN: number
  thrustKN: number
  dragKN: number
  suctionIntensity: number // 0 ~ 1 主翼上表面低压吸力色带强度
  isStalled: boolean
  isAirborne: boolean
  fbwCanardTrimDeg: number
}

/**
 * 教学简化非线性升力系数曲线 C_L(α)
 * 含鸭翼-边条涡流非线性增升及教学设定临界失速区（32°）
 */
export function computeAeroForces(params: {
  airspeedKmh: number
  alphaDeg: number
  flightPathDeg: number
  canardDeg: number
  leFlapDeg: number
  flaperonSymDeg: number
  throttle: number
  gearDown: boolean
}): AerodynamicTelemetry {
  const { airspeedKmh, alphaDeg, flightPathDeg, canardDeg, leFlapDeg, flaperonSymDeg, throttle, gearDown } = params
  const weightKN = Number(((TEACHING_MODEL.massKg * TEACHING_MODEL.g) / 1000).toFixed(1))

  const absAlpha = Math.abs(alphaDeg)
  const signA = alphaDeg >= 0 ? 1 : -1
  const isStalled = absAlpha > TEACHING_MODEL.stallAlphaDeg

  // 线性升力 + 鸭翼涡流非线性增升 + 失速后跌落
  let cl = 0
  if (!isStalled) {
    const linear = 0.058 * alphaDeg
    const vortexTerm = alphaDeg > 5 ? 0.018 * Math.pow((alphaDeg - 5) / 10, 1.45) * 10 : 0
    const flapBonus = 0.008 * Math.max(0, leFlapDeg) + 0.006 * flaperonSymDeg + 0.005 * Math.max(-10, canardDeg)
    cl = linear + vortexTerm + flapBonus
  } else {
    const over = absAlpha - TEACHING_MODEL.stallAlphaDeg
    cl = signA * Math.max(0.55, 2.15 - over * 0.09)
  }

  // 阻力系数 C_D：零升阻力 + 诱导阻力 + 起落架阻力 + 鸭翼大负偏气动刹车阻力
  const brakeDrag = canardDeg < -18 ? Math.pow((-canardDeg - 18) / 20, 1.5) * 0.42 : 0
  const gearDrag = gearDown ? 0.045 : 0
  const cd = Number((0.022 + 0.095 * cl * cl + brakeDrag + gearDrag + (isStalled ? 0.35 : 0)).toFixed(3))

  // 动压 q = 0.5 * rho * v^2 (教学简化参考翼面积 S = 72 m²)
  const vMs = airspeedKmh / 3.6
  const q = 0.5 * 1.225 * vMs * vMs
  const wingArea = 72

  const liftKN = Number(Math.max(0, (q * wingArea * Math.max(0, cl)) / 1000).toFixed(1))
  const dragKN = Number(((q * wingArea * cd) / 1000).toFixed(1))
  const thrustKN = Number(((throttle / 100) * TEACHING_MODEL.maxThrustKN).toFixed(1))
  const suctionIntensity = Math.min(1, Math.max(0, (cl - 0.15) / 1.85))
  const isAirborne = liftKN >= weightKN

  return {
    airspeedKmh: Math.round(airspeedKmh),
    alphaDeg: Number(alphaDeg.toFixed(1)),
    pitchDeg: Number((alphaDeg + flightPathDeg).toFixed(1)),
    cl: Number(cl.toFixed(2)),
    cd,
    liftKN,
    weightKN,
    thrustKN,
    dragKN,
    suctionIntensity: Number(suctionIntensity.toFixed(2)),
    isStalled,
    isAirborne,
    fbwCanardTrimDeg: Number(canardDeg.toFixed(1)),
  }
}

/**
 * 简化放宽静稳定度俯仰动力学 + FBW 电传飞控闭环步进
 * 当 FBW 开启时自动阻尼稳态；关闭 FBW 时，前置鸭翼带来的去稳定力矩使微扰发散！
 */
export function stepPitchDynamics(state: {
  alphaDeg: number
  alphaRate: number
  targetAlphaDeg: number
  fbwEnabled: boolean
  dt: number
}): { alphaDeg: number; alphaRate: number; fbwCorrectionDeg: number } {
  const { alphaDeg, alphaRate, targetAlphaDeg, fbwEnabled, dt } = state
  const err = alphaDeg - targetAlphaDeg

  if (fbwEnabled) {
    // 闭环 PD 电传飞控：快速稳定并给出鸭翼微调配平角
    const kp = 16.0
    const kd = 7.5
    const acc = -kp * err - kd * alphaRate
    const nextRate = alphaRate + acc * dt
    const nextAlpha = alphaDeg + nextRate * dt
    const fbwCorrectionDeg = Math.max(-12, Math.min(12, -err * 0.65 - alphaRate * 0.18))
    return { alphaDeg: nextAlpha, alphaRate: nextRate, fbwCorrectionDeg }
  }

  // 关闭 FBW：放宽静稳定度（AC 位于 CG 前方）产生正反馈去稳定发散力矩
  const destabilizingK = 5.2
  const aeroDamp = 0.35
  const acc = destabilizingK * err - aeroDamp * alphaRate
  let nextRate = alphaRate + acc * dt
  let nextAlpha = alphaDeg + nextRate * dt

  // 教学安全限幅避免无限数值爆炸，保留明显大迎角失速发散视觉效果
  if (nextAlpha > 44) {
    nextAlpha = 44
    nextRate = -Math.abs(nextRate) * 0.35
  } else if (nextAlpha < -28) {
    nextAlpha = -28
    nextRate = Math.abs(nextRate) * 0.35
  }

  return { alphaDeg: nextAlpha, alphaRate: nextRate, fbwCorrectionDeg: 0 }
}
