import * as THREE from 'three';

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = 2.399963229728653;

export const TREE_METRICS = {
  bottomY: 0.62,
  topY: 10.18,
  starY: 10.62,
  baseRadius: 4.18,
  tiers: 9,
};

export const PARTICLE_KINDS = {
  BOUGH: 0,         // 松枝羽叶主粒子（多层垂弧树冠）
  HALO: 1,          // 树冠柔和粉雾轮廓粒子
  CORE: 2,          // 树心柔光光柱与树干星尘
  RIBBON: 3,        // 双螺旋魔法星尘丝带
  SPARKLE: 4,       // 精选舒缓闪烁的粉钻星芒
  STAR_CROWN: 5,    // 纯粒子构成的树顶星冠与双星环
  VORTEX: 6,        // 环绕树体旋舞上升的魔法星尘流
  POOL: 7,          // 树底旋涡银河粉尘池
  BG_STAR: 8,       // 深邃暗夜背景远景星辰
  GARLAND_LIGHT: 9, // 垂弧香槟暖金圣诞彩灯串
  ORNAMENT: 10,     // 纯粒子光雕圣诞圆球与泪滴水晶挂饰
  GIFT_BOX: 11,     // 树底纯粒子发光圣诞礼盒与蝴蝶结缎带
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 确定性伪随机数生成器（xorshift32 + Box-Muller 正态分布） */
export class DeterministicRNG {
  constructor(seed = 20261225) {
    this.s = seed | 0 || 1;
  }

  rand() {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x;
    return (x >>> 0) / 4294967296;
  }

  between(a, b) {
    return a + (b - a) * this.rand();
  }

  int(n) {
    return Math.floor(this.rand() * n);
  }

  normal(mean = 0, std = 1) {
    const u1 = Math.max(1e-7, this.rand());
    const u2 = this.rand();
    return mean + std * Math.sqrt(-2 * Math.log(u1)) * Math.cos(TAU * u2);
  }

  pick(arr, weights) {
    if (!weights) return arr[this.int(arr.length)];
    let r = this.rand();
    for (let i = 0; i < arr.length; i++) {
      r -= weights[i];
      if (r <= 0) return arr[i];
    }
    return arr[arr.length - 1];
  }
}

/**
 * 魔法幻粉圣诞树参数化外轮廓半径：
 * 9 层优雅垂弧裙摆 + 童话尖塔微凹曲线 + 立体放射枝杈起伏。
 */
export function pinkTreeRadius(t, angle = 0) {
  const ct = clamp(t, 0, 1);
  const rem = Math.max(0, 1 - ct);
  const baseCone = TREE_METRICS.baseRadius * Math.pow(rem, 0.92) * (1 + 0.11 * Math.exp(-ct * 7.5));

  const tierCoord = ct * TREE_METRICS.tiers;
  const tierIdx = Math.min(TREE_METRICS.tiers - 1, Math.floor(tierCoord));
  const tierPhase = tierCoord - tierIdx;
  const skirt = Math.pow(1 - tierPhase, 1.62);
  const tierFlare = 1 + 0.38 * skirt * Math.pow(rem, 0.16);

  const lobes = Math.max(5, Math.round(lerp(11, 6, ct)));
  const flute = 1 + 0.17 * Math.cos(lobes * angle + tierIdx * GOLDEN_ANGLE);
  return baseCone * tierFlare * flute;
}

/**
 * 螺旋流光丝带坐标（含主副双螺旋支持）
 */
export function pinkRibbonPoint(t, phaseOffset = 0, turns = 5.15) {
  const ct = clamp(t, 0, 1);
  const angle = TAU * turns * ct + 0.4 + phaseOffset;
  const r = pinkTreeRadius(ct, angle) * 1.045 + 0.10 * (1 - ct);
  const y = lerp(TREE_METRICS.bottomY + 0.06, TREE_METRICS.topY + 0.12, ct);
  return [r, angle, y];
}

/**
 * 构建 100% 纯粒子构成的「幻粉星尘圣诞树」主几何体
 * 包含：9 层松枝树冠、柔雾轮廓、星核、双螺旋丝带、精选舒缓星芒、纯粒子树顶星冠、
 * 旋舞星尘流、银河底座、远星、香槟暖金垂弧彩灯串、光粒雕塑挂饰、以及树底发光礼盒。
 */
export function buildPinkTreeGeometry(qualityScale = 0.62, seed = 20261225) {
  const rng = new DeterministicRNG(seed);
  const n = (count) => Math.max(1, Math.round(count * qualityScale));

  const positions = [];
  const colorSpecs = []; // x: role (0..5), y: hdrGain, z: highlightBlend
  const sizes = [];
  const phases = [];
  const kinds = [];
  const speeds = [];
  const flowParams = [];

  const kindCounts = new Array(12).fill(0);

  const push = (
    x,
    y,
    z,
    role,
    gain,
    blend,
    size,
    kind,
    speed = 0.5,
    flowX = 0,
    flowY = 0,
    flowZ = 0,
  ) => {
    positions.push(x, y, z);
    colorSpecs.push(role, gain, blend);
    sizes.push(size);
    phases.push(rng.between(0, TAU));
    kinds.push(kind);
    speeds.push(speed);
    flowParams.push(flowX, flowY, flowZ);
    kindCounts[kind] += 1;
  };

  // =========================================================================
  // 1. 多层立体松枝与羽状枝梢粒子 (BOUGH, kind 0)
  // =========================================================================
  const boughBudget = n(60000);
  const tierWeights = [];
  let weightSum = 0;
  for (let tier = 0; tier < TREE_METRICS.tiers; tier++) {
    const tCenter = (tier + 0.35) / TREE_METRICS.tiers;
    const w = Math.pow(1 - tCenter * 0.82, 1.35);
    tierWeights.push(w);
    weightSum += w;
  }

  for (let tier = 0; tier < TREE_METRICS.tiers; tier++) {
    const tierT0 = tier / TREE_METRICS.tiers;
    const tierT1 = (tier + 0.96) / TREE_METRICS.tiers;
    const tierCount = Math.max(120, Math.round((boughBudget * tierWeights[tier]) / weightSum));
    const branchCount = Math.round(lerp(15, 7, tierT0));
    const tierAngleBase = tier * GOLDEN_ANGLE;

    const branches = [];
    for (let b = 0; b < branchCount; b++) {
      branches.push({
        angle: tierAngleBase + (b / branchCount) * TAU + rng.normal(0, 0.085),
        lenScale: rng.between(0.88, 1.12),
        droopScale: rng.between(0.84, 1.18),
        yJitter: rng.between(-0.08, 0.08),
      });
    }

    for (let i = 0; i < tierCount; i++) {
      const br = branches[i % branchCount];
      const along = Math.pow(rng.rand(), 0.76);
      const localT = clamp(lerp(tierT0, tierT1, rng.between(0.0, 0.72) * (1 - along * 0.45)), 0.005, 0.992);
      const maxR = pinkTreeRadius(localT, br.angle) * br.lenScale;
      const rCore = along * maxR;

      const subSide = rng.rand() < 0.5 ? -1 : 1;
      const subLen = (0.14 + 0.48 * Math.sin(along * Math.PI)) * (1 - localT * 0.62) * Math.pow(rng.rand(), 0.72);
      const subAngle = br.angle + subSide * (0.48 + 0.25 * (1 - along));

      const xBase = Math.cos(br.angle) * rCore + Math.cos(subAngle) * subLen;
      const zBase = Math.sin(br.angle) * rCore + Math.sin(subAngle) * subLen;

      const baseY = lerp(TREE_METRICS.bottomY, TREE_METRICS.topY, localT) + br.yJitter * (1 - localT * 0.5);
      const droop = -0.68 * br.droopScale * Math.pow(along, 1.55) * (1 - localT * 0.55);
      const tipLift = 0.24 * Math.pow(along, 3.4) * (1 - localT * 0.35);
      const subDroop = -0.22 * subLen;
      const tuftSpread = (0.045 + 0.13 * (1 - along * 0.35)) * (1 - localT * 0.5);

      const x = xBase + rng.normal(0, tuftSpread);
      const z = zBase + rng.normal(0, tuftSpread);
      const y = baseY + droop + tipLift + subDroop + rng.normal(0, tuftSpread * 0.78);

      const isOuterRim = along > 0.78;
      const isFrostedTip = along > 0.90 && rng.rand() < 0.44;
      let role;
      let gain;
      let blend;
      if (isFrostedTip) {
        role = rng.pick([2, 0, 5], [0.50, 0.36, 0.14]);
        gain = rng.between(0.90, 1.28);
        blend = 0.34;
      } else if (isOuterRim) {
        role = rng.pick([0, 1, 2], [0.60, 0.28, 0.12]);
        gain = rng.between(0.74, 1.12);
        blend = 0.22;
      } else if (along > 0.38) {
        role = rng.pick([1, 0, 3], [0.52, 0.28, 0.20]);
        gain = rng.between(0.46, 0.85);
        blend = 0.16;
      } else {
        role = rng.pick([3, 1, 0], [0.58, 0.28, 0.14]);
        gain = rng.between(0.28, 0.58);
        blend = 0.08;
      }

      const size = isFrostedTip ? rng.between(0.068, 0.118) : rng.between(0.052, 0.098);
      push(x, y, z, role, gain, blend, size, PARTICLE_KINDS.BOUGH, rng.between(0.3, 0.8), along, localT, 0);
    }
  }

  // =========================================================================
  // 2. 梦幻树冠柔雾轮廓微粒 (HALO, kind 1)
  // =========================================================================
  for (let i = 0; i < n(18000); i++) {
    const t = Math.pow(rng.rand(), 1.12) * 0.992;
    const angle = rng.between(0, TAU);
    const edgeR = pinkTreeRadius(t, angle);
    const shell = rng.rand() < 0.80 ? rng.between(0.86, 1.04) : Math.sqrt(rng.between(0.18, 0.86));
    const r = edgeR * shell + rng.normal(0, 0.045);
    const y = lerp(TREE_METRICS.bottomY, TREE_METRICS.topY, t) + rng.normal(0, 0.065);

    const isRim = shell > 0.90;
    const role = isRim
      ? rng.pick([0, 1, 2], [0.58, 0.30, 0.12])
      : rng.pick([3, 1, 0], [0.62, 0.28, 0.10]);
    const gain = isRim ? rng.between(0.54, 0.92) : rng.between(0.20, 0.46);
    const size = rng.between(0.050, 0.094);
    push(
      r * Math.cos(angle),
      y,
      r * Math.sin(angle),
      role,
      gain,
      isRim ? 0.18 : 0.06,
      size,
      PARTICLE_KINDS.HALO,
      rng.between(0.3, 0.7),
      shell,
      t,
      0,
    );
  }

  // =========================================================================
  // 3. 树心柔光光柱与树干星尘雾 (CORE, kind 2)
  // =========================================================================
  for (let i = 0; i < n(6000); i++) {
    const hFrac = rng.rand();
    const y = lerp(0.16, TREE_METRICS.topY - 0.15, hFrac);
    const rootFlare = 0.48 * Math.exp(-hFrac * 9.5);
    const maxR = 0.38 * Math.pow(1 - hFrac, 0.82) + 0.06 + rootFlare;
    const r = Math.pow(rng.rand(), 0.72) * maxR;
    const angle = rng.between(0, TAU);
    const role = rng.pick([3, 1, 5], [0.46, 0.36, 0.18]);
    const gain = rng.between(0.30, 0.64) * (0.65 + 0.35 * (1 - Math.abs(hFrac - 0.35)));
    const size = rng.between(0.058, 0.108);
    push(
      r * Math.cos(angle),
      y,
      r * Math.sin(angle),
      role,
      gain,
      0.16,
      size,
      PARTICLE_KINDS.CORE,
      rng.between(0.25, 0.65),
      r,
      hFrac,
      0,
    );
  }

  // =========================================================================
  // 4. 双重螺旋魔法星尘丝带 (RIBBON, kind 3)
  // 一条梦幻粉白丝绸主丝带 + 一条香槟粉金交织副丝带，丰富画面层次
  // =========================================================================
  for (let i = 0; i < n(20000); i++) {
    const isGoldStrand = i % 2 === 1;
    const strand = isGoldStrand ? Math.PI : 0;
    const t = Math.pow(rng.rand(), 0.94);
    const [r0, a0, y0] = pinkRibbonPoint(t, strand, 5.0);
    const ribbonHalfW = (0.22 + 0.05 * Math.sin(t * TAU * 3.0)) * Math.pow(1 - t, 0.55);
    const across = clamp(rng.normal(0, 0.40), -1.4, 1.4);

    const isTrail = rng.rand() < 0.20;
    const radialOut = isTrail
      ? rng.between(0.14, 0.65) * (1 - t * 0.42)
      : 0.14 * (1 - t * 0.4) + across * ribbonHalfW * 0.24;
    const verticalOff = isTrail ? -rng.between(0.04, 0.52) : across * ribbonHalfW;

    const r = r0 + radialOut + rng.normal(0, 0.02);
    const a = a0 + rng.normal(0, isTrail ? 0.09 : 0.022);
    const y = y0 + verticalOff + rng.normal(0, 0.018);

    const isCoreLine = !isTrail && Math.abs(across) < 0.32;
    const role = isGoldStrand
      ? (isCoreLine ? 5 : rng.pick([5, 2, 0], [0.58, 0.24, 0.18]))
      : (isCoreLine ? rng.pick([2, 0], [0.64, 0.36]) : rng.pick([0, 1, 2], [0.56, 0.30, 0.14]));
    const gain = isCoreLine ? rng.between(0.95, 1.35) : rng.between(0.46, 0.86);
    const size = isCoreLine ? rng.between(0.056, 0.098) : rng.between(0.044, 0.082);
    push(
      r * Math.cos(a),
      y,
      r * Math.sin(a),
      role,
      gain,
      isCoreLine ? 0.34 : 0.14,
      size,
      PARTICLE_KINDS.RIBBON,
      rng.between(0.35, 0.85),
      strand,
      t,
      isTrail ? 1 : 0,
    );
  }

  // =========================================================================
  // 5. 精选舒缓闪烁星芒 (SPARKLE, kind 4)
  // 严格控制数量（~460 颗）与慢速呼吸韵律，呈现高级沉静的钻石微闪，绝无杂乱频闪
  // =========================================================================
  for (let i = 0; i < n(460); i++) {
    const onRibbon = rng.rand() < 0.44;
    let x;
    let y;
    let z;
    let hNorm;
    if (onRibbon) {
      const t = rng.between(0.04, 0.97);
      const strand = rng.rand() < 0.5 ? 0 : Math.PI;
      const [r0, a0, y0] = pinkRibbonPoint(t, strand, 5.0);
      const r = r0 + 0.16 * (1 - t * 0.4) + rng.normal(0, 0.06);
      const a = a0 + rng.normal(0, 0.03);
      x = r * Math.cos(a);
      y = y0 + rng.normal(0, 0.05);
      z = r * Math.sin(a);
      hNorm = t;
    } else {
      const t = Math.pow(rng.rand(), 1.05) * 0.97;
      const a = rng.between(0, TAU);
      const r = pinkTreeRadius(t, a) * rng.between(0.92, 1.08);
      x = r * Math.cos(a);
      y = lerp(TREE_METRICS.bottomY, TREE_METRICS.topY, t) + rng.normal(0, 0.08);
      z = r * Math.sin(a);
      hNorm = t;
    }

    const isHeroGlint = rng.rand() < 0.28;
    const role = isHeroGlint ? rng.pick([4, 5], [0.55, 0.45]) : rng.pick([4, 2, 5], [0.42, 0.34, 0.24]);
    const gain = isHeroGlint ? rng.between(1.05, 1.45) : rng.between(0.75, 1.10);
    const size = isHeroGlint ? rng.between(0.32, 0.54) : rng.between(0.20, 0.34);
    push(
      x,
      y,
      z,
      role,
      gain,
      0.32,
      size,
      PARTICLE_KINDS.SPARKLE,
      rng.between(0.35, 0.85), // 舒缓慢呼吸速度
      isHeroGlint ? 1.0 : 0.0,
      hNorm,
      0,
    );
  }

  // =========================================================================
  // 6. 100% 纯粒子构成的树顶魔法粉钻星冠 + 双倾斜星尘光环 (STAR_CROWN, kind 5)
  // =========================================================================
  const starCount = n(2200);
  const outerR = 0.98;
  const innerR = 0.34;
  for (let i = 0; i < starCount; i++) {
    const mode = rng.rand();
    let lx = 0;
    let ly = 0;
    let lz = 0;
    let role = 4;
    let gain = 0.85;
    let size = 0.062;
    let ringTag = 0;

    if (mode < 0.58) {
      const edgeIdx = rng.int(10);
      const a0 = (edgeIdx / 10) * TAU + Math.PI / 2;
      const a1 = ((edgeIdx + 1) / 10) * TAU + Math.PI / 2;
      const r0 = edgeIdx % 2 === 0 ? outerR : innerR;
      const r1 = (edgeIdx + 1) % 2 === 0 ? outerR : innerR;
      const s = rng.rand();
      const fill = Math.pow(rng.rand(), 0.28);
      const px = lerp(Math.cos(a0) * r0, Math.cos(a1) * r1, s) * fill;
      const py = lerp(Math.sin(a0) * r0, Math.sin(a1) * r1, s) * fill;
      const pz = (rng.rand() < 0.5 ? 1 : -1) * (1 - fill) * 0.24 + rng.normal(0, 0.014);
      lx = px;
      ly = py;
      lz = pz;
      role = fill > 0.72 ? rng.pick([5, 0, 4], [0.42, 0.34, 0.24]) : rng.pick([4, 2], [0.65, 0.35]);
      gain = lerp(1.05, 0.74, fill) * rng.between(0.88, 1.12);
      size = rng.between(0.048, 0.084);
      ringTag = 0;
    } else if (mode < 0.72) {
      const ray = rng.int(8);
      const rayAngle = (ray / 8) * TAU;
      const dist = Math.pow(rng.rand(), 1.8) * 1.38;
      lx = Math.cos(rayAngle) * dist + rng.normal(0, 0.025);
      ly = Math.sin(rayAngle) * dist + rng.normal(0, 0.025);
      lz = rng.normal(0, 0.045);
      role = dist < 0.34 ? 4 : rng.pick([5, 0], [0.52, 0.48]);
      gain = (1 - dist / 1.48) * rng.between(0.74, 1.16);
      size = rng.between(0.050, 0.092);
      ringTag = 0;
    } else {
      const whichRing = mode < 0.86 ? 1 : 2;
      const ringR = whichRing === 1 ? 1.44 : 1.08;
      const theta = rng.between(0, TAU);
      const rx = Math.cos(theta) * ringR + rng.normal(0, 0.026);
      const ry = rng.normal(0, 0.022);
      const rz = Math.sin(theta) * ringR + rng.normal(0, 0.026);
      const tiltX = whichRing === 1 ? 0.45 : -0.52;
      const tiltZ = whichRing === 1 ? 0.34 : -0.38;
      const y1 = ry * Math.cos(tiltX) - rz * Math.sin(tiltX);
      const z1 = ry * Math.sin(tiltX) + rz * Math.cos(tiltX);
      lx = rx * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
      ly = rx * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
      lz = z1;
      role = whichRing === 1 ? rng.pick([5, 2, 0], [0.50, 0.28, 0.22]) : rng.pick([0, 2, 1], [0.50, 0.30, 0.20]);
      gain = rng.between(0.58, 0.94);
      size = rng.between(0.044, 0.078);
      ringTag = whichRing;
    }

    push(
      lx,
      TREE_METRICS.starY + ly,
      lz,
      role,
      gain,
      0.30,
      size,
      PARTICLE_KINDS.STAR_CROWN,
      rng.between(0.35, 0.8),
      ringTag,
      1.0,
      0,
    );
  }

  // =========================================================================
  // 7. 旋舞上升的魔法星尘流 (VORTEX, kind 6)
  // =========================================================================
  const vortexCount = n(20000);
  for (let i = 0; i < vortexCount; i++) {
    const inStream = rng.rand() < 0.78;
    const heightFrac = rng.rand();
    const y = lerp(-0.15, 13.6, heightFrac);
    const treeRAtY = pinkTreeRadius(clamp((y - TREE_METRICS.bottomY) / (TREE_METRICS.topY - TREE_METRICS.bottomY), 0, 1), 0);

    let r;
    let angle;
    let role;
    let gain;
    let size;
    if (inStream) {
      const streamIdx = rng.int(3);
      const baseAngle = (streamIdx / 3) * TAU + heightFrac * TAU * 2.15;
      angle = baseAngle + rng.normal(0, 0.16);
      const outward = 1.44 + 0.68 * Math.sin(heightFrac * Math.PI) + 0.95 * Math.pow(heightFrac, 1.55);
      r = Math.max(1.55, treeRAtY * outward) + rng.normal(0, 0.32);
      role = streamIdx === 2
        ? rng.pick([5, 2, 0], [0.46, 0.30, 0.24])
        : rng.pick([0, 1, 2], [0.48, 0.34, 0.18]);
      gain = rng.between(0.45, 0.98);
      size = rng.between(0.048, 0.102);
    } else {
      angle = rng.between(0, TAU);
      r = lerp(3.4, 14.5, Math.sqrt(rng.rand()));
      role = rng.pick([1, 0, 2, 5], [0.40, 0.28, 0.20, 0.12]);
      gain = rng.between(0.24, 0.62);
      size = rng.between(0.044, 0.088);
    }

    push(
      r * Math.cos(angle),
      y,
      r * Math.sin(angle),
      role,
      gain,
      0.18,
      size,
      PARTICLE_KINDS.VORTEX,
      rng.between(0.24, 0.72),
      r,
      heightFrac,
      inStream ? 1.0 : 0.0,
    );
  }

  // =========================================================================
  // 8. 树底旋涡银河星尘池 (POOL, kind 7)
  // =========================================================================
  for (let i = 0; i < n(22000); i++) {
    const mode = rng.rand();
    let r;
    let angle;
    let y;
    let role;
    let gain;
    let size;

    if (mode < 0.50) {
      const ringIdx = rng.int(9);
      const ringBase = 1.6 + ringIdx * 1.18 + ringIdx * ringIdx * 0.055;
      angle = rng.between(0, TAU);
      r = ringBase + 0.14 * Math.sin(3 * angle + ringIdx) + rng.normal(0, 0.18 + ringBase * 0.025);
      const edgeFade = 1 - smoothstep(7.5, 15.8, r);
      y = rng.normal(0.04, 0.05) + 0.08 * Math.exp(-r * 0.28);
      role = rng.pick([0, 1, 5, 2], [0.42, 0.34, 0.12, 0.12]);
      gain = rng.between(0.32, 0.88) * edgeFade;
      size = rng.between(0.052, 0.104);
    } else if (mode < 0.85) {
      const arm = rng.int(4);
      r = lerp(1.2, 14.5, Math.pow(rng.rand(), 0.72));
      angle = (arm * TAU) / 4 + r * 0.42 + rng.normal(0, 0.18);
      const edgeFade = 1 - smoothstep(7.8, 15.5, r);
      y = rng.normal(0.05, 0.06) + 0.22 * Math.exp(-r * 0.35);
      role = arm % 2 === 0 ? rng.pick([0, 5], [0.68, 0.32]) : rng.pick([1, 2], [0.70, 0.30]);
      gain = rng.between(0.36, 0.92) * edgeFade;
      size = rng.between(0.056, 0.112);
    } else {
      r = Math.sqrt(rng.between(0.3, 14.8 * 14.8));
      angle = rng.between(0, TAU);
      const edgeFade = 1 - smoothstep(6.2, 15.2, r);
      y = rng.between(-0.06, 0.24) * Math.exp(-r * 0.14);
      role = rng.pick([3, 1, 0], [0.42, 0.38, 0.20]);
      gain = rng.between(0.18, 0.54) * edgeFade;
      size = rng.between(0.062, 0.128);
    }

    push(
      r * Math.cos(angle),
      y,
      r * Math.sin(angle),
      role,
      gain,
      0.18,
      size,
      PARTICLE_KINDS.POOL,
      rng.between(0.20, 0.55),
      r,
      0.0,
      0,
    );
  }

  // =========================================================================
  // 9. 深邃暗夜远景微星 (BG_STAR, kind 8)
  // =========================================================================
  for (let i = 0; i < n(3600); i++) {
    const theta = rng.between(0, TAU);
    const phi = Math.acos(rng.between(-0.22, 0.96));
    const radius = rng.between(30, 68);
    const x = radius * Math.sin(phi) * Math.cos(theta);
    const y = radius * Math.cos(phi) + 4.0;
    const z = radius * Math.sin(phi) * Math.sin(theta);
    const role = rng.pick([2, 1, 5], [0.56, 0.30, 0.14]);
    const gain = rng.between(0.24, 0.72);
    const size = rng.between(0.10, 0.22);
    push(x, y, z, role, gain, 0.35, size, PARTICLE_KINDS.BG_STAR, rng.between(0.25, 0.65), radius, 0, 0);
  }

  // =========================================================================
  // 10. 圣诞垂弧香槟暖金彩灯串 (GARLAND_LIGHT, kind 9)
  // 8 层绕树优雅悬垂的波浪彩灯链（丝线光尘 + 柔暖灯珠），赋予浓郁圣诞仪式感
  // =========================================================================
  const garlandTiers = 8;
  for (let tier = 0; tier < garlandTiers; tier++) {
    const tBase = clamp((tier + 0.32) / (garlandTiers + 0.55), 0.04, 0.91);
    const swags = Math.round(lerp(9, 4, tBase));
    const phaseOff = tier * 0.78;
    const threadSamples = Math.max(80, Math.round(lerp(560, 160, tBase) * qualityScale));
    const bulbCount = Math.max(14, Math.round(lerp(54, 18, tBase) * Math.sqrt(qualityScale)));

    // 10a. 细密优雅的垂弧鎏金灯线微粒
    for (let i = 0; i < threadSamples; i++) {
      const u = i / threadSamples;
      const angle = phaseOff + u * TAU;
      const swagPhase = (u * swags) % 1;
      const catenary = Math.sin(swagPhase * Math.PI);
      const droop = (0.34 * (1 - tBase * 0.52)) * catenary;
      const r = pinkTreeRadius(tBase, angle) * (1.03 + 0.045 * catenary) + rng.normal(0, 0.014);
      const y = lerp(TREE_METRICS.bottomY, TREE_METRICS.topY, tBase) - droop + rng.normal(0, 0.012);
      const role = i % 4 === 0 ? 2 : 5;
      push(
        r * Math.cos(angle),
        y,
        r * Math.sin(angle),
        role,
        rng.between(0.55, 0.88),
        0.25,
        rng.between(0.046, 0.074),
        PARTICLE_KINDS.GARLAND_LIGHT,
        0.4,
        0.0, // 0 = 细丝线
        tBase,
        u,
      );
    }

    // 10b. 温柔点亮的暖金 / 粉珠圣诞小彩灯（沉静柔和发光，不刺眼频闪）
    for (let b = 0; b < bulbCount; b++) {
      const u = (b + 0.5) / bulbCount;
      const angle = phaseOff + u * TAU;
      const swagPhase = (u * swags) % 1;
      const catenary = Math.sin(swagPhase * Math.PI);
      const droop = (0.34 * (1 - tBase * 0.52)) * catenary;
      const r = pinkTreeRadius(tBase, angle) * (1.045 + 0.045 * catenary);
      const y = lerp(TREE_METRICS.bottomY, TREE_METRICS.topY, tBase) - droop - 0.02;
      const role = b % 3 === 0 ? 2 : (b % 5 === 0 ? 0 : 5);
      push(
        r * Math.cos(angle),
        y,
        r * Math.sin(angle),
        role,
        rng.between(1.05, 1.38),
        0.35,
        rng.between(0.18, 0.26),
        PARTICLE_KINDS.GARLAND_LIGHT,
        rng.between(0.35, 0.65),
        1.0, // 1 = 柔光小彩灯珠
        tBase,
        u,
      );
    }
  }

  // =========================================================================
  // 11. 纯粒子光雕圣诞圆球与晶钻挂饰 (ORNAMENT, kind 10)
  // 42 枚错落悬挂在松枝外缘的镂空光粒球与冰晶泪滴挂饰，丰富近景与全景视觉焦点
  // =========================================================================
  const ornamentCount = 42;
  const ptsPerOrnament = Math.max(42, Math.round(110 * qualityScale));
  for (let o = 0; o < ornamentCount; o++) {
    const t = clamp(0.06 + (o / ornamentCount) * 0.80 + rng.between(-0.015, 0.015), 0.05, 0.88);
    const angle = o * GOLDEN_ANGLE * 1.15 + rng.between(-0.12, 0.12);
    const rAnchor = pinkTreeRadius(t, angle) * 0.99;
    const cx = rAnchor * Math.cos(angle);
    const cz = rAnchor * Math.sin(angle);
    const cy = lerp(TREE_METRICS.bottomY, TREE_METRICS.topY, t) - 0.16;

    const isTeardrop = o % 3 === 2;
    const orbR = (isTeardrop ? 0.24 : 0.23) * (1.0 - t * 0.34);
    const orbRole = o % 3 === 0 ? 5 : (o % 3 === 1 ? 0 : 2);

    // 挂饰核心柔光点
    push(cx, cy, cz, orbRole, 1.12, 0.42, orbR * 1.45, PARTICLE_KINDS.ORNAMENT, 0.4, 1.0, t, 0);

    // 挂饰球面 / 菱晶泪滴壳层微粒
    for (let k = 0; k < ptsPerOrnament; k++) {
      const u = rng.between(0, TAU);
      const v = Math.acos(rng.between(-1, 1));
      let sx = Math.sin(v) * Math.cos(u) * orbR;
      let sy = Math.cos(v) * orbR;
      let sz = Math.sin(v) * Math.sin(u) * orbR;
      if (isTeardrop) {
        const taper = sy < 0 ? 1.0 + sy / (orbR * 1.35) : 1.0 - (sy / orbR) * 0.42;
        sx *= Math.max(0.15, taper * 0.72);
        sz *= Math.max(0.15, taper * 0.72);
        sy *= 1.48;
      }
      // 球壳带一道香槟金赤道丝环
      const isBand = !isTeardrop && Math.abs(sy) < orbR * 0.18;
      const pRole = isBand ? 5 : (sy > orbR * 0.72 ? 5 : orbRole);
      push(
        cx + sx,
        cy + sy,
        cz + sz,
        pRole,
        isBand ? 1.15 : rng.between(0.62, 0.96),
        isBand ? 0.4 : 0.22,
        rng.between(0.044, 0.072),
        PARTICLE_KINDS.ORNAMENT,
        0.35,
        0.0,
        t,
        0,
      );
    }
  }

  // =========================================================================
  // 12. 树底纯粒子发光圣诞礼盒与蝴蝶结缎带 (GIFT_BOX, kind 11)
  // 7 个大小错落的发光线框与粉晶礼盒，点缀香槟金十字缎带与立体蝴蝶结，稳固圣诞构图
  // =========================================================================
  const giftSpecs = [
    { angle: -1.18, r: 3.35, w: 0.96, h: 0.84, d: 0.92, rot: 0.35, bodyRole: 0, ribbonRole: 5 },
    { angle: -1.85, r: 3.85, w: 0.78, h: 0.98, d: 0.78, rot: -0.28, bodyRole: 1, ribbonRole: 2 },
    { angle: -0.58, r: 4.15, w: 1.08, h: 0.72, d: 0.86, rot: 0.62, bodyRole: 2, ribbonRole: 0 },
    { angle: 0.35, r: 3.65, w: 0.88, h: 0.86, d: 0.88, rot: -0.45, bodyRole: 0, ribbonRole: 5 },
    { angle: 1.38, r: 3.95, w: 0.98, h: 0.78, d: 0.82, rot: 0.22, bodyRole: 1, ribbonRole: 5 },
    { angle: 2.42, r: 3.55, w: 0.82, h: 0.92, d: 0.82, rot: 0.84, bodyRole: 0, ribbonRole: 2 },
    { angle: -2.62, r: 4.05, w: 0.92, h: 0.76, d: 0.92, rot: -0.62, bodyRole: 1, ribbonRole: 5 },
  ];

  const boxEdgePts = Math.max(180, Math.round(460 * qualityScale));
  const boxRibbonPts = Math.max(120, Math.round(300 * qualityScale));

  for (const box of giftSpecs) {
    const bx = Math.cos(box.angle) * box.r;
    const bz = Math.sin(box.angle) * box.r;
    const by = 0.08 + box.h * 0.5;
    const cosR = Math.cos(box.rot);
    const sinR = Math.sin(box.rot);
    const hw = box.w * 0.5;
    const hh = box.h * 0.5;
    const hd = box.d * 0.5;

    const toWorld = (lx, ly, lz) => [
      bx + lx * cosR - lz * sinR,
      by + ly,
      bz + lx * sinR + lz * cosR,
    ];

    // 12a. 礼盒 12 条发光棱边 + 半透明微粒盒面
    for (let i = 0; i < boxEdgePts; i++) {
      let lx;
      let ly;
      let lz;
      const onEdge = i < boxEdgePts * 0.65;
      if (onEdge) {
        const edge = i % 12;
        const s = rng.between(-1, 1);
        if (edge < 4) {
          lx = s * hw;
          ly = (edge < 2 ? -1 : 1) * hh;
          lz = (edge % 2 === 0 ? -1 : 1) * hd;
        } else if (edge < 8) {
          const e = edge - 4;
          lx = (e < 2 ? -1 : 1) * hw;
          ly = s * hh;
          lz = (e % 2 === 0 ? -1 : 1) * hd;
        } else {
          const e = edge - 8;
          lx = (e < 2 ? -1 : 1) * hw;
          ly = (e % 2 === 0 ? -1 : 1) * hh;
          lz = s * hd;
        }
        lx += rng.normal(0, 0.012);
        ly += rng.normal(0, 0.012);
        lz += rng.normal(0, 0.012);
      } else {
        // 盒面柔光粉尘
        const face = rng.int(5); // 4 侧面 + 顶面
        if (face === 0) {
          lx = rng.between(-hw, hw);
          ly = hh;
          lz = rng.between(-hd, hd);
        } else if (face === 1 || face === 2) {
          lx = (face === 1 ? -1 : 1) * hw;
          ly = rng.between(-hh, hh);
          lz = rng.between(-hd, hd);
        } else {
          lx = rng.between(-hw, hw);
          ly = rng.between(-hh, hh);
          lz = (face === 3 ? -1 : 1) * hd;
        }
      }

      const [wx, wy, wz] = toWorld(lx, ly, lz);
      push(
        wx,
        wy,
        wz,
        box.bodyRole,
        onEdge ? rng.between(0.88, 1.24) : rng.between(0.32, 0.56),
        onEdge ? 0.26 : 0.10,
        onEdge ? rng.between(0.052, 0.082) : rng.between(0.044, 0.072),
        PARTICLE_KINDS.GIFT_BOX,
        0.35,
        onEdge ? 1.0 : 0.0,
        0.02,
        0,
      );
    }

    // 12b. 十字发光香槟金缎带 + 盒顶立体蝴蝶结
    for (let i = 0; i < boxRibbonPts; i++) {
      let lx;
      let ly;
      let lz;
      const part = rng.rand();
      if (part < 0.34) {
        // 沿 X 轴环绕盒身与盒顶的十字缎带
        const seg = rng.rand();
        lz = rng.between(-0.08, 0.08);
        if (seg < 0.4) {
          lx = rng.between(-hw, hw);
          ly = hh + 0.018;
        } else {
          lx = (seg < 0.7 ? -1 : 1) * (hw + 0.016);
          ly = rng.between(-hh, hh);
        }
      } else if (part < 0.68) {
        // 沿 Z 轴环绕盒身与盒顶的十字缎带
        const seg = rng.rand();
        lx = rng.between(-0.08, 0.08);
        if (seg < 0.4) {
          lz = rng.between(-hd, hd);
          ly = hh + 0.018;
        } else {
          lz = (seg < 0.7 ? -1 : 1) * (hd + 0.016);
          ly = rng.between(-hh, hh);
        }
      } else {
        // 顶面 4 叶立体蝴蝶结光环
        const wing = rng.int(4);
        const theta = rng.between(0, TAU);
        const loopR = 0.22 * (0.45 + 0.55 * Math.sin(theta * 0.5));
        const wingAng = wing * (Math.PI * 0.5) + Math.PI * 0.25;
        const rOut = Math.abs(Math.sin(theta)) * 0.32;
        lx = Math.cos(wingAng) * rOut + rng.normal(0, 0.02);
        lz = Math.sin(wingAng) * rOut + rng.normal(0, 0.02);
        ly = hh + 0.04 + loopR * Math.sin(theta * 0.5) + Math.abs(Math.cos(theta)) * 0.14;
      }

      const [wx, wy, wz] = toWorld(lx, ly, lz);
      push(
        wx,
        wy,
        wz,
        box.ribbonRole,
        rng.between(0.95, 1.38),
        0.38,
        rng.between(0.052, 0.088),
        PARTICLE_KINDS.GIFT_BOX,
        0.4,
        1.0,
        0.04,
        0,
      );
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColorSpec', new THREE.Float32BufferAttribute(colorSpecs, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flowParams, 3));
  geometry.computeBoundingSphere();

  return {
    geometry,
    particleCount: positions.length / 3,
    kindCounts,
  };
}

/**
 * 构建漫天飘落的粉光六瓣结晶雪花层 (Crystal Snowfall Layer)
 * 与树体分离，使用独立的六瓣分形雪花 SDF 着色器渲染，柔和飘落、零频闪。
 */
export function buildSnowflakeGeometry(count = 220, seed = 202601) {
  const rng = new DeterministicRNG(seed);
  const positions = [];
  const sizes = [];
  const phases = [];
  const speeds = [];
  const spins = [];
  const tints = [];

  for (let i = 0; i < count; i++) {
    const isForeground = rng.rand() < 0.24;
    const angle = rng.between(0, TAU);
    const r = isForeground ? rng.between(7.5, 17.5) : rng.between(2.2, 23.0);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const y = rng.between(-1.0, 17.5);

    positions.push(x, y, z);
    sizes.push(isForeground ? rng.between(0.32, 0.56) : rng.between(0.16, 0.34));
    phases.push(rng.between(0, TAU));
    speeds.push(rng.between(0.42, 0.95));
    spins.push((rng.rand() < 0.5 ? -1 : 1) * rng.between(0.28, 0.85));
    tints.push(rng.rand()); // 0..1 在珍珠雪白与梦幻樱粉之间平滑过渡
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
  geometry.setAttribute('aSpin', new THREE.Float32BufferAttribute(spins, 1));
  geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(tints, 1));
  geometry.computeBoundingSphere();

  return { geometry, count };
}

/**
 * 构建电影大光圈光学散景层 (Optical Bokeh Layer)
 */
export function buildBokehGeometry(count = 92, seed = 90911) {
  const rng = new DeterministicRNG(seed);
  const positions = [];
  const sizes = [];
  const phases = [];
  const colorIdx = [];
  const intensities = [];
  const speeds = [];
  const layers = []; // 0: foreground, 1: midground, 2: background

  for (let i = 0; i < count; i++) {
    const band = rng.rand();
    let x;
    let y;
    let z;
    let size;
    let intensity;
    let layer;

    if (band < 0.14) {
      layer = 0;
      const angle = rng.between(0, TAU);
      const r = rng.between(13.5, 19.5);
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      y = rng.between(0.4, 12.2);
      size = rng.between(0.85, 1.48);
      intensity = rng.between(0.07, 0.14);
    } else if (band < 0.48) {
      layer = 1;
      const angle = rng.between(0, TAU);
      const r = rng.between(6.4, 14.2);
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      y = rng.between(0.5, 12.5);
      size = rng.between(0.52, 0.98);
      intensity = rng.between(0.11, 0.24);
    } else {
      layer = 2;
      const angle = rng.between(0, TAU);
      const r = rng.between(15.5, 31.0);
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      y = rng.between(-0.5, 16.5);
      size = rng.between(0.65, 1.55);
      intensity = rng.between(0.10, 0.24);
    }

    positions.push(x, y, z);
    sizes.push(size);
    phases.push(rng.between(0, TAU));
    colorIdx.push(rng.int(4));
    intensities.push(intensity);
    speeds.push(rng.between(0.14, 0.45));
    layers.push(layer);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aColorIdx', new THREE.Float32BufferAttribute(colorIdx, 1));
  geometry.setAttribute('aIntensity', new THREE.Float32BufferAttribute(intensities, 1));
  geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
  geometry.setAttribute('aLayer', new THREE.Float32BufferAttribute(layers, 1));
  geometry.computeBoundingSphere();

  return {
    geometry,
    count,
  };
}
