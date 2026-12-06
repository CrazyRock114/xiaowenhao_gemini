export type ScopeMode = 'toy-tube' | 'galilean' | 'kepler-scope' | 'red-dot'
export type TargetDistM = 15 | 50 | 120
export type ReticlePlane = 'FFP' | 'SFP'
export type RedDotType = 'spherical' | 'flat-toy'

export interface OpticsParams {
  mode: ScopeMode
  magnification: number // 1 ~ 8
  focusOffset: number // -10 ~ +10 (侧调焦旋钮)
  targetDistM: TargetDistM
  eyeOffsetX: number // -10 ~ +10 (mm 眼位偏心，检验视差)
  eyeReliefMm: number // 45 ~ 125 (mm，最佳 85mm)
  reticlePlane: ReticlePlane
  windageClicks: number // -10 ~ +10 (每格 0.1 MRAD)
  elevationClicks: number // -10 ~ +10 (每格 0.1 MRAD)
  redDotType: RedDotType
}

export interface Point2D {
  x: number
  y: number
}

export interface RayTrace {
  id: string
  color: string
  dashed?: boolean
  points: Point2D[]
}

export interface OpticsSolution {
  effectiveMag: number
  fovDeg: number
  exitPupilMm: number
  brightness: number // 0.45 ~ 1.0 连续平滑亮度
  idealFocusForDist: number
  defocusDelta: number // 0 = 精准合焦在分划面
  blurPx: number
  parallaxShiftPx: number // 靶心相对十字线的视差偏移
  reticleScale: number // FFP 随倍率缩放，SFP 恒定 1
  targetScale: number // 严格线性角倍率 M * (50 / d)
  shadowInsetPct: number // 眼距偏差导致的黑月牙暗角强度 (0 ~ 48%)
  shadowOffsetX: number
  poiX: number // 模拟弹着点 X 偏移 (px)
  poiY: number // 模拟弹着点 Y 偏移 (px)
  hasInternalFocalPlane: boolean
  // 左侧 SVG 剖面坐标 (viewBox 520 x 240, 主光轴 y = 120)
  axisY: number
  objX: number
  f1X: number
  img1X: number
  img1TipY: number
  erectorX: number
  reticleX: number
  img2X: number
  img2TipY: number
  eyeLensX: number
  eyeX: number
  rays: RayTrace[]
  formulaText: string
  statusBadge: string
  physicsNote: string
}

/**
 * 理想薄透镜高斯公式: 1/u + 1/v = 1/f => v = (u * f) / (u - f)
 * 返回像距 v 与横向放大率 m = -v / u
 */
export function thinLensImage(u: number, f: number): { v: number; m: number } {
  const denom = u - f
  if (Math.abs(denom) < 1e-4) {
    return { v: 1e4, m: -1e4 }
  }
  const v = (u * f) / denom
  return { v, m: -v / u }
}

/**
 * 根据目标距离 (15m / 50m / 120m) 计算理想侧调焦旋钮位置
 * 目标越近，物镜实像后移越多，需要负向调焦将实像拉回分划板
 */
export function idealFocusKnobForDistance(distM: TargetDistM): number {
  if (distM === 15) return -4
  if (distM === 50) return 0
  return 2
}

/**
 * 参数化实时几何光学追迹求解器（纯函数）
 */
export function solveOptics(p: OpticsParams): OpticsSolution {
  const axisY = 120
  const objX = 110
  const eyeX = 472

  const effectiveMag =
    p.mode === 'toy-tube' || p.mode === 'red-dot' ? 1 : Math.max(1, Math.min(8, p.magnification))

  // 真实视场角近似反比于倍率
  const fovDeg =
    p.mode === 'toy-tube'
      ? 34
      : p.mode === 'red-dot'
        ? 46
        : p.mode === 'galilean'
          ? Number((24 / effectiveMag).toFixed(1))
          : Number((32 / effectiveMag).toFixed(1))

  // 42mm 物镜口径对应出瞳直径 D_exit = D_o / M
  const objectiveDiaMm = 42
  const pupilDiaMm = 5.0
  const exitPupilMm = Number((objectiveDiaMm / effectiveMag).toFixed(1))
  // 出瞳小于人眼瞳孔时，亮度随有效光束截面积 (D_exit / D_pupil)^2 连续平滑变暗
  const areaRatio = exitPupilMm >= pupilDiaMm ? 1 : Math.pow(exitPupilMm / pupilDiaMm, 2)
  const brightness =
    p.mode === 'toy-tube' || p.mode === 'red-dot'
      ? 1
      : Number((0.42 + 0.58 * areaRatio).toFixed(3))

  // 距离对应的理想调焦位置与当前离焦偏差
  const idealFocusForDist = idealFocusKnobForDistance(p.targetDistM)
  const defocusDelta =
    p.mode === 'toy-tube' || p.mode === 'red-dot' ? 0 : p.focusOffset - idealFocusForDist
  const blurPx =
    p.mode === 'toy-tube' || p.mode === 'red-dot'
      ? 0
      : Number((Math.abs(defocusDelta) * 0.55).toFixed(2))

  // 线性角倍率缩放（50m 1x 为基准 1.0）
  const targetScale = Number((effectiveMag * (50 / p.targetDistM)).toFixed(3))

  // 眼距黑月牙阴影（最佳眼距 85mm，仅光学镜筒有明显出瞳距离制约）
  const reliefErr = Math.abs(p.eyeReliefMm - 85)
  const shadowInsetPct =
    p.mode === 'kepler-scope' || p.mode === 'galilean'
      ? Math.min(46, Math.max(0, Math.round((reliefErr - 8) * 1.15)))
      : 0
  const shadowOffsetX = p.eyeOffsetX * 1.4

  // 视差偏移（歪头 eyeOffsetX 引起的相对漂移）
  let parallaxShiftPx = 0
  if (p.mode === 'toy-tube') {
    // 空筒十字线在近处，目标在远处，歪头存在显著几何视差
    parallaxShiftPx = Number((p.eyeOffsetX * 2.2).toFixed(1))
  } else if (p.mode === 'red-dot') {
    // 真球面分光镜在近轴近似下将视差显著降低至极小值；廉价平面塑料片歪头剧烈跑偏
    parallaxShiftPx =
      p.redDotType === 'spherical'
        ? Number((p.eyeOffsetX * 0.12).toFixed(1))
        : Number((p.eyeOffsetX * 2.8).toFixed(1))
  } else if (p.mode === 'kepler-scope') {
    // 实像偏离分划面（defocusDelta != 0）时，歪头产生线性视差；调焦对齐后归零
    parallaxShiftPx = Number((p.eyeOffsetX * defocusDelta * 0.45).toFixed(1))
  } else {
    parallaxShiftPx = 0
  }

  // FFP 分划线随倍率同比例缩放；SFP 保持恒定粗细（在标定倍率 6× 处密位准确）
  const reticleScale = p.mode === 'kepler-scope' && p.reticlePlane === 'FFP' ? effectiveMag / 4 : 1

  // 抛物线下坠 + 0.1 MRAD 旋钮归零（每 1 MRAD 在 100m 约 10cm；视觉映射到像素）
  const dropAtDist = p.targetDistM === 15 ? 4 : p.targetDistM === 50 ? 14 : 34
  const pxPerClick = 2.4 * (effectiveMag / 4)
  const poiX = Number((p.windageClicks * pxPerClick).toFixed(1))
  const poiY = Number(((dropAtDist - p.elevationClicks * 2.6) * (effectiveMag / 4)).toFixed(1))

  // ---------- 4 种模式的实时几何光路计算 ----------
  const rays: RayTrace[] = []
  let f1X = 188
  let img1X = 198
  let img1TipY = axisY + 26
  let erectorX = 270
  let reticleX = 342
  let img2X = 342
  let img2TipY = axisY - 26
  let eyeLensX = 408
  let hasInternalFocalPlane = false
  let formulaText = ''
  let statusBadge = ''
  let physicsNote = ''

  if (p.mode === 'toy-tube') {
    reticleX = 250
    const targetX = 32
    const targetY = axisY
    const eyeY = axisY + p.eyeOffsetX * 1.4
    // 严格共线：目标中心 → 十字线中心 → 眼位（若歪头则视线与十字线偏离）
    rays.push({
      id: 'collinear',
      color: '#38bdf8',
      points: [
        { x: targetX, y: targetY },
        { x: reticleX, y: axisY },
        { x: eyeX, y: axisY },
      ],
    })
    rays.push({
      id: 'eye-sight',
      color: '#facc15',
      dashed: true,
      points: [
        { x: eyeX, y: eyeY },
        { x: reticleX, y: axisY },
        {
          x: targetX,
          y: axisY - ((eyeY - axisY) * (reticleX - targetX)) / (eyeX - reticleX),
        },
      ],
    })
    formulaText = '均匀介质中光沿直线传播（无折射放大）'
    statusBadge = '1× 空筒直瞄 · 歪头有视差'
    physicsNote =
      '无放大透镜，依靠「眼睛—十字线—目标」三点一线定向。因十字线与远处目标不在同一平面，歪头时会产生明显视差偏移。'
  } else if (p.mode === 'galilean') {
    // 伽利略式：凸物镜 f_o 与凹目镜 f_e 共焦点，d = f_o - |f_e|，M = f_o / |f_e|
    const fo = 250
    const fe = fo / effectiveMag
    const eyeLX = Math.min(395, Math.max(210, objX + fo - fe))
    eyeLensX = eyeLX
    f1X = objX + fo
    hasInternalFocalPlane = false

    const yTop = axisY - 46
    const yBot = axisY + 46
    const ratio = (eyeLX - objX) / fo
    const yTopAtEye = yTop + (axisY - yTop) * ratio
    const yBotAtEye = yBot + (axisY - yBot) * ratio

    // 上边缘平行入射 -> 指向共焦点 F -> 经凹目镜严格平行出射
    rays.push({
      id: 'gal-top',
      color: '#38bdf8',
      points: [
        { x: 24, y: yTop },
        { x: objX, y: yTop },
        { x: eyeLX, y: yTopAtEye },
        { x: eyeX, y: yTopAtEye },
      ],
    })
    rays.push({
      id: 'gal-top-ext',
      color: '#38bdf8',
      dashed: true,
      points: [
        { x: eyeLX, y: yTopAtEye },
        { x: f1X, y: axisY },
      ],
    })
    rays.push({
      id: 'gal-bot',
      color: '#34d399',
      points: [
        { x: 24, y: yBot },
        { x: objX, y: yBot },
        { x: eyeLX, y: yBotAtEye },
        { x: eyeX, y: yBotAtEye },
      ],
    })
    rays.push({
      id: 'gal-bot-ext',
      color: '#34d399',
      dashed: true,
      points: [
        { x: eyeLX, y: yBotAtEye },
        { x: f1X, y: axisY },
      ],
    })
    formulaText = `伽利略共焦距 d = f₀ - |fₑ| · M = f₀ / |fₑ| = ${effectiveMag}×`
    statusBadge = `${effectiveMag}× 直接正立虚像 · 无实像焦平面`
    physicsNote =
      '光线尚未交错成倒像即被凹目镜拉平为平行光进入人眼，直接成正立虚像；正因镜筒内无实像焦平面，所以无法安装焦平面十字分划线！'
  } else if (p.mode === 'red-dot') {
    const mirrorX = 275
    const ledX = 205
    const ledY = axisY + 52
    const targetY = axisY - 20
    // 目标自然光直接穿透半透分光镜入眼
    rays.push({
      id: 'rd-target',
      color: '#38bdf8',
      points: [
        { x: 24, y: targetY },
        { x: mirrorX, y: targetY },
        { x: eyeX, y: targetY },
      ],
    })
    if (p.redDotType === 'spherical') {
      // LED 在球面分光镜焦点 f ≈ R/2，反射后准直为平行光入眼
      for (const dy of [-22, 0, 22]) {
        rays.push({
          id: `rd-sph-${dy}`,
          color: '#ef4444',
          dashed: dy !== 0,
          points: [
            { x: ledX, y: ledY },
            { x: mirrorX, y: axisY + dy },
            { x: eyeX, y: axisY + dy },
          ],
        })
      }
      formulaText = '球面半透分光镜 f ≈ R / 2 · LED 准直平行出射（1×）'
      statusBadge = '1× 真球面红点 · 近轴低视差'
      physicsNote =
        'LED 位于镀膜球面分光镜焦点附近，反射红光在近轴近似下准直为平行光，红点看似浮在远方目标上，歪头时视差被显著降低至极小值。'
    } else {
      // 廉价平面塑料片：发散光线直接反射形成近距虚像，歪头剧烈漂移
      for (const dy of [-20, 0, 20]) {
        const slope = (axisY + dy - ledY) / (mirrorX - ledX)
        const endY = axisY + dy + slope * (eyeX - mirrorX) * 0.55
        rays.push({
          id: `rd-flat-${dy}`,
          color: '#f97316',
          dashed: dy !== 0,
          points: [
            { x: ledX, y: ledY },
            { x: mirrorX, y: axisY + dy },
            { x: eyeX, y: Math.max(24, Math.min(216, endY)) },
          ],
        })
      }
      formulaText = '平面塑料片反射（未准直 · 近距虚像）'
      statusBadge = '1× 玩具平面片 · 歪头红点剧烈跑偏'
      physicsNote =
        '廉价玩具仅用一块平面透明塑料片反射 LED，红点只是留在镜片前十几厘米的发散虚像，脑袋一歪红点就会相对远处目标剧烈跑偏！'
    }
  } else {
    // ---------- 模式 ③：开普勒变倍光学瞄准镜（严格高斯薄透镜追迹） ----------
    hasInternalFocalPlane = true
    const objTipX = 32
    const objTipY = axisY - 40 // 正立物点在主光轴上方 40px
    const fObj = 58
    f1X = objX + fObj

    // 按真实距离变化映射有效物距 uObj（越近实像越往后移），再由侧调焦旋钮推动像面校准
    const uBase = p.targetDistM === 15 ? 210 : p.targetDistM === 50 ? 340 : 620
    const { v: vObjRaw } = thinLensImage(uBase, fObj)
    // 侧调焦调节量将实像位置精准拉回或推离标称像面
    const focusShiftPx = (p.focusOffset - idealFocusForDist) * 2.2
    img1X = Number((objX + vObjRaw + focusShiftPx).toFixed(1))

    // 严格通过物镜光心 (objX, axisY) 的直线决定倒立实像尖端高度，保证过光心零折弯！
    const slopeCenter1 = (axisY - objTipY) / (objX - objTipX)
    img1TipY = Number((axisY + slopeCenter1 * (img1X - objX)).toFixed(1))

    // 中段正像变倍组随倍率 1×~8× 真实前后滑动
    erectorX = Number((242 + (effectiveMag - 1) * 4.5).toFixed(1))
    reticleX = 342
    // 若合焦（defocusDelta === 0），翻正后的第二实像精准落在分划板 reticleX
    img2X = Number((reticleX + focusShiftPx * 1.15).toFixed(1))

    // 过正像镜光心 (erectorX, axisY) 的直线决定翻正后正立实像尖端高度（严格零折弯！）
    const slopeCenter2 = (axisY - img1TipY) / (erectorX - img1X)
    img2TipY = Number((axisY + slopeCenter2 * (img2X - erectorX)).toFixed(1))

    eyeLensX = 414
    const fEye = eyeLensX - reticleX // 目镜焦距正好令分划板位于目镜前焦平面，保证出射光严格平行！

    // 特征光线 ①（青色实线）：平行主光轴入射 -> 经物镜严格过第一像面尖端 -> 经正像镜过第二像面尖端 -> 经目镜严格平行出射
    const yAtErector1 = img1TipY + ((img1TipY - objTipY) / (img1X - objX)) * (erectorX - img1X)
    const yAtEye1 = img2TipY + ((img2TipY - yAtErector1) / (img2X - erectorX)) * (eyeLensX - img2X)
    // 无焦系统：来自实像尖端 (reticleX, img2TipY) 的光线经目镜后全部平行于「过目镜光心线」出射
    const exitSlope = (axisY - img2TipY) / (eyeLensX - reticleX)
    const exitY1 = yAtEye1 + exitSlope * (eyeX - eyeLensX)

    rays.push({
      id: 'kepler-parallel',
      color: '#38bdf8',
      points: [
        { x: objTipX, y: objTipY },
        { x: objX, y: objTipY },
        { x: img1X, y: img1TipY },
        { x: erectorX, y: yAtErector1 },
        { x: img2X, y: img2TipY },
        { x: eyeLensX, y: yAtEye1 },
        { x: eyeX, y: exitY1 },
      ],
    })

    // 特征光线 ②（琥珀黄虚线）：严格过物镜光心 & 正像镜光心（零折弯直线！）-> 经目镜以同一平行斜率出射
    const yAtEye2 = img2TipY + ((img2TipY - axisY) / (img2X - erectorX)) * (eyeLensX - img2X)
    const exitY2 = yAtEye2 + exitSlope * (eyeX - eyeLensX)
    rays.push({
      id: 'kepler-center',
      color: '#facc15',
      dashed: true,
      points: [
        { x: objTipX, y: objTipY },
        { x: objX, y: axisY },
        { x: img1X, y: img1TipY },
        { x: erectorX, y: axisY },
        { x: img2X, y: img2TipY },
        { x: eyeLensX, y: yAtEye2 },
        { x: eyeX, y: exitY2 },
      ],
    })

    // 特征光线 ③（翠绿点划线）：经物镜前焦点方向入射 -> 折射后平行主光轴精准穿过同一实像尖端 -> 经正像镜翻正 -> 经目镜平行出射
    const yAtObj3 = img1TipY
    const yAtErector3 = img1TipY
    const yAtEye3 = img2TipY + ((img2TipY - yAtErector3) / (img2X - erectorX)) * (eyeLensX - img2X)
    const exitY3 = yAtEye3 + exitSlope * (eyeX - eyeLensX)
    rays.push({
      id: 'kepler-focus',
      color: '#4ade80',
      dashed: true,
      points: [
        { x: objTipX, y: objTipY },
        { x: objX, y: yAtObj3 },
        { x: img1X, y: img1TipY },
        { x: erectorX, y: yAtErector3 },
        { x: img2X, y: img2TipY },
        { x: eyeLensX, y: yAtEye3 },
        { x: eyeX, y: exitY3 },
      ],
    })

    formulaText = `1/u + 1/v = 1/f · M = f₀/fₑ = ${effectiveMag}× · 出瞳 ${exitPupilMm} mm (fₑ ≈ ${Math.round(fEye)}px)`
    statusBadge =
      defocusDelta === 0
        ? `${effectiveMag}× 合焦对齐分划板 · 歪头无视差`
        : `${effectiveMag}× 像面偏离分划板 · 歪头有视差`
    physicsNote =
      defocusDelta === 0
        ? '三条特征光线严格交汇于实像尖端，经滑动正像变倍组翻正并精准落在分划板上，目镜平行出射入眼！此时怎么拖动「眼位偏心」靶心都不跑偏。'
        : `目标在 ${p.targetDistM}m 处，当前实像偏离分划板（建议将侧调焦拧至 ${idealFocusForDist}）。拖动「眼位偏心」滑块，可亲眼看到视差漂移！`
  }

  return {
    effectiveMag,
    fovDeg,
    exitPupilMm,
    brightness,
    idealFocusForDist,
    defocusDelta,
    blurPx,
    parallaxShiftPx,
    reticleScale,
    targetScale,
    shadowInsetPct,
    shadowOffsetX,
    poiX,
    poiY,
    hasInternalFocalPlane,
    axisY,
    objX,
    f1X,
    img1X,
    img1TipY,
    erectorX,
    reticleX,
    img2X,
    img2TipY,
    eyeLensX,
    eyeX,
    rays,
    formulaText,
    statusBadge,
    physicsNote,
  }
}
