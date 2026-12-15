import * as THREE from 'three';
import { TREE_METRICS, DeterministicRNG } from './PinkTreeGeometry.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

export const INTRO_TIMING = {
  duration: 5.4,     // 总开场时长（秒）：2.84s 彩带螺旋攀升 + 2.56s 树尖爆裂绽放成树
  climbEnd: 0.545,   // 彩带头部抵达树尖的归一化进度
  burstStart: 0.525, // 树尖蓄能引爆、圣诞树粒子炸开的归一化进度
};

/**
 * 根据归一化开场进度 uIntro (0..1) 计算丝滑连贯的两段式开场状态：
 * Act 1 (0 -> 0.545): 双色丝绸彩带自底部螺旋循环攀升至树尖
 * Act 2 (0.525 -> 1.0): 树尖星冠爆裂，幻粉圣诞树与星尘飞雪由树尖绚烂炸现
 */
export function computeIntroPhase(uIntro) {
  const u = clamp(uIntro, 0, 1);

  // Act 1: 螺旋彩带头部平滑加速攀升至树尖
  const climbRaw = clamp(u / INTRO_TIMING.climbEnd, 0, 1);
  const climbHead =
    climbRaw < 0.5
      ? 2.0 * climbRaw * climbRaw
      : 1.0 - Math.pow(-2.0 * climbRaw + 2.0, 2.2) * 0.5;

  // 彩带尾部先拖出 2.5 圈优雅长拖尾，临近树尖时加速收束汇入星冠引爆
  const followTail = Math.max(0, climbHead - 0.56);
  const gather = smoothstep(0.68, 1.0, climbRaw);
  const climbTail = clamp(followTail + (1.0 - followTail) * gather * gather * 0.92, 0, climbHead);

  // 抵达树尖后衔接到引爆强光之中自然消融，避免出现暗场断层
  const ribbonOpacity =
    smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(INTRO_TIMING.burstStart + 0.04, INTRO_TIMING.burstStart + 0.18, u));

  // Act 2: 树尖爆开进度 (0..1)
  const burstProgress = clamp((u - INTRO_TIMING.burstStart) / (1.0 - INTRO_TIMING.burstStart), 0, 1);

  // 树尖引爆瞬间的璀璨星芒闪光强度
  const flashStrength =
    smoothstep(0.0, 0.06, burstProgress) * Math.pow(Math.max(0, 1.0 - burstProgress), 3.4);

  // 镜头动态编排：先随彩带优雅仰视攀升，引爆瞬间顺滑拉远展露全树奇观
  const climbLook = -1.65 + 3.15 * climbHead;
  const burstSettle = 1.0 - Math.pow(1.0 - burstProgress, 3.0);
  const cameraLookYOffset =
    u < INTRO_TIMING.burstStart
      ? climbLook
      : climbLook * (1.0 - burstSettle);

  const climbDistMul = 0.88 - 0.08 * Math.sin(climbRaw * Math.PI);
  const burstDistMul = 0.88 + 0.12 * burstSettle + 0.045 * Math.sin(burstSettle * Math.PI);
  const cameraDistMul = u < INTRO_TIMING.burstStart ? climbDistMul : burstDistMul;

  return {
    climbRaw,
    climbHead,
    climbTail,
    ribbonOpacity,
    burstProgress,
    flashStrength,
    cameraLookYOffset,
    cameraDistMul,
  };
}

/**
 * 螺旋彩带 3D 中心曲线（绕未来圣诞树轮廓螺旋向上直达树顶星冠）
 */
export function introRibbonCurvePoint(s, strandPhase = 0, turns = 4.65) {
  const cs = clamp(s, 0, 1);
  const angle = TAU * turns * cs + strandPhase - Math.PI * 0.5;
  const wave = 1.0 + 0.06 * Math.sin(cs * TAU * 3.0);
  const radius = 4.65 * Math.pow(Math.max(0, 1 - cs), 0.90) * wave + 0.025 * (1 - cs);
  const y = 0.26 + (TREE_METRICS.starY - 0.26) * cs;
  return [radius * Math.cos(angle), y, radius * Math.sin(angle), angle];
}

/**
 * 构造双股 3D 立体流光丝绸彩带几何体（粉霓虹主带 + 香槟金副带）
 */
export function buildIntroRibbonGeometry(segments = 320) {
  const strands = [
    { id: 0, phase: 0, widthScale: 1.0 },
    { id: 1, phase: Math.PI, widthScale: 0.72 },
  ];

  const positions = [];
  const uvs = [];
  const progresses = [];
  const crosses = [];
  const strandAttr = [];
  const indices = [];

  const pPrev = new THREE.Vector3();
  const pCur = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const ribbonUp = new THREE.Vector3();
  const offset = new THREE.Vector3();

  let baseVertex = 0;

  for (const strand of strands) {
    for (let i = 0; i <= segments; i++) {
      const s = i / segments;
      const ds = 1 / segments;
      const [x, y, z, ang] = introRibbonCurvePoint(s, strand.phase);
      const [x0, y0, z0] = introRibbonCurvePoint(Math.max(0, s - ds), strand.phase);
      const [x1, y1, z1] = introRibbonCurvePoint(Math.min(1, s + ds), strand.phase);

      pCur.set(x, y, z);
      pPrev.set(x0, y0, z0);
      pNext.set(x1, y1, z1);

      tangent.subVectors(pNext, pPrev).normalize();
      outward.set(Math.cos(ang), 0.34, Math.sin(ang)).normalize();
      ribbonUp.crossVectors(tangent, outward).normalize();

      // 丝绸随螺旋微微翻卷，光泽更立体自然
      const twist = Math.sin(s * TAU * 4.5 + strand.phase) * 0.32;
      const halfW = (0.075 + 0.25 * Math.pow(1 - s, 0.62)) * strand.widthScale;
      offset
        .copy(ribbonUp)
        .multiplyScalar(Math.cos(twist))
        .addScaledVector(outward, Math.sin(twist))
        .multiplyScalar(halfW);

      // 左右边缘双顶点
      positions.push(
        pCur.x - offset.x, pCur.y - offset.y, pCur.z - offset.z,
        pCur.x + offset.x, pCur.y + offset.y, pCur.z + offset.z,
      );
      uvs.push(s, 0, s, 1);
      progresses.push(s, s);
      crosses.push(-1, 1);
      strandAttr.push(strand.id, strand.id);

      if (i < segments) {
        const v0 = baseVertex + i * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        indices.push(v0, v1, v2, v1, v3, v2);
      }
    }
    baseVertex += (segments + 1) * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aProgress', new THREE.Float32BufferAttribute(progresses, 1));
  geometry.setAttribute('aCross', new THREE.Float32BufferAttribute(crosses, 1));
  geometry.setAttribute('aStrand', new THREE.Float32BufferAttribute(strandAttr, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  return geometry;
}

/**
 * 构造伴随彩带螺旋攀升飘洒的魔法星尘尾迹粒子（纯 GPU 动画，零 CPU 负担）
 */
export function buildIntroRibbonDustGeometry(count = 2600, seed = 202688) {
  const rng = new DeterministicRNG(seed);
  const positions = [];
  const progresses = [];
  const drifts = [];
  const sizes = [];
  const phases = [];
  const strands = [];

  for (let i = 0; i < count; i++) {
    const strandId = i % 2;
    const strandPhase = strandId === 0 ? 0 : Math.PI;
    const s = Math.pow(rng.rand(), 0.92);
    const [x, y, z, ang] = introRibbonCurvePoint(s, strandPhase);

    const spread = 0.16 + 0.34 * (1 - s);
    const px = x + rng.normal(0, spread);
    const py = y + rng.normal(0, spread * 0.72);
    const pz = z + rng.normal(0, spread);

    // 彩带扫过后，星尘微粒轻盈向外旋散与微降
    const outDirX = Math.cos(ang + rng.normal(0, 0.5)) * rng.between(0.45, 1.85);
    const outDirZ = Math.sin(ang + rng.normal(0, 0.5)) * rng.between(0.45, 1.85);
    const outDirY = rng.between(-0.85, 0.55);

    positions.push(px, py, pz);
    progresses.push(s);
    drifts.push(outDirX, outDirY, outDirZ);
    sizes.push(rng.between(0.065, 0.165));
    phases.push(rng.between(0, TAU));
    strands.push(strandId);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aProgress', new THREE.Float32BufferAttribute(progresses, 1));
  geometry.setAttribute('aDrift', new THREE.Float32BufferAttribute(drifts, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aStrand', new THREE.Float32BufferAttribute(strands, 1));
  geometry.computeBoundingSphere();

  return { geometry, count };
}

/**
 * 螺旋流光彩带着色器 (GLSL3)
 */
export const INTRO_RIBBON_VS = /* glsl */ `
uniform float u_time;
uniform float u_spin;

attribute float aProgress;
attribute float aCross;
attribute float aStrand;

out float v_progress;
out float v_cross;
out float v_strand;

vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

void main() {
  vec3 p = position;
  // 伴随攀升的优雅丝带波动与缓慢旋舞
  p.xz = rot2(p.xz, u_spin);
  float wave = sin(aProgress * 22.0 - u_time * 4.5 + aStrand * 3.14159) * 0.055 * (1.0 - aProgress * 0.6);
  p.y += wave;

  v_progress = aProgress;
  v_cross = aCross;
  v_strand = aStrand;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const INTRO_RIBBON_FS = /* glsl */ `
uniform float u_time;
uniform float u_head;
uniform float u_tail;
uniform float u_opacity;
uniform vec3 u_pinkColor;
uniform vec3 u_goldColor;
uniform vec3 u_coreColor;

in float v_progress;
in float v_cross;
in float v_strand;

out vec4 fragColor;

void main() {
  if (u_opacity <= 0.002) discard;

  // 头部与尾部丝滑淡入淡出，构成不断循环向上飞舞的流光丝带段
  float headMask = 1.0 - smoothstep(u_head - 0.035, u_head + 0.008, v_progress);
  float tailMask = smoothstep(max(-0.02, u_tail - 0.04), u_tail + 0.14, v_progress);
  float spanMask = headMask * tailMask;
  if (spanMask <= 0.002) discard;

  // 丝绸横截面柔羽化 + 中心高光丝芯 + 流动丝缎光纹
  float absCross = abs(v_cross);
  float silkProfile = pow(max(0.0, 1.0 - absCross * absCross), 1.65);
  float coreFiber = exp(-absCross * absCross * 16.0);
  float edgeSheen = smoothstep(0.55, 0.85, absCross) * (1.0 - smoothstep(0.85, 1.0, absCross)) * 0.45;
  float shimmer = 0.78 + 0.22 * sin(v_progress * 44.0 - u_time * 7.5 + v_strand * 2.1);

  // 彩带最前端炽亮领航彗头
  float leadDist = max(0.0, u_head - v_progress);
  float cometHead = exp(-leadDist * 26.0) * (1.0 - smoothstep(0.0, 0.012, v_progress - u_head));

  vec3 baseCol = mix(u_pinkColor, u_goldColor, v_strand * 0.85);
  vec3 col = baseCol * (silkProfile * 0.95 + edgeSheen) * shimmer
           + u_coreColor * (coreFiber * 0.58 + cometHead * 1.45);

  // 尾部越靠近尾端越轻柔透明
  float trailWeight = mix(0.28, 1.0, smoothstep(u_tail, max(u_tail + 0.05, u_head), v_progress));
  float alpha = spanMask * (silkProfile * 0.75 + coreFiber * 0.45 + cometHead * 0.8) * trailWeight * u_opacity;
  fragColor = vec4(col * alpha * 0.85, 1.0);
}
`;

/**
 * 伴随螺旋彩带飞舞飘洒的魔法星尘着色器 (GLSL3)
 */
export const INTRO_DUST_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_head;
uniform float u_tail;
uniform float u_opacity;
uniform float u_spin;
uniform vec3 u_pinkColor;
uniform vec3 u_goldColor;
uniform vec3 u_coreColor;

attribute float aProgress;
attribute vec3 aDrift;
attribute float aSize;
attribute float aPhase;
attribute float aStrand;

out vec3 v_color;
out float v_alpha;
out float v_pointSize;

vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

void main() {
  float age = u_head - aProgress;
  if (u_opacity <= 0.002 || age < -0.01 || age > 0.68) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  float lifeNorm = clamp(age / 0.65, 0.0, 1.0);
  float easeDrift = 1.0 - pow(1.0 - lifeNorm, 2.2);

  vec3 p = position + aDrift * easeDrift * 0.72;
  p.xz = rot2(p.xz, u_spin + easeDrift * 0.42);
  p.y += sin(u_time * 1.8 + aPhase) * 0.08 * easeDrift;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;

  float rawSz = aSize * (1.25 - 0.55 * lifeNorm) * u_pixelScale / max(clip.w, 0.15);
  float sz = clamp(rawSz, 2.6, 15.0);
  gl_PointSize = sz;

  float bornFade = smoothstep(-0.01, 0.045, age);
  float dieFade = pow(1.0 - lifeNorm, 1.55);
  float tailFade = smoothstep(max(-0.08, u_tail - 0.12), u_tail + 0.08, aProgress);
  float aa = pow(clamp(rawSz / sz, 0.35, 1.0), 1.3);

  vec3 base = mix(u_pinkColor, u_goldColor, aStrand * 0.85);
  v_color = mix(u_coreColor, base, smoothstep(0.0, 0.25, lifeNorm));
  v_alpha = bornFade * dieFade * (0.4 + 0.6 * tailFade) * u_opacity * aa * 0.85;
  v_pointSize = sz;
}
`;

export const INTRO_DUST_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
in float v_pointSize;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.003) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;
  float safeExp = clamp(0.32 * v_pointSize * v_pointSize, 2.5, 16.0);
  float edge = 1.0 - smoothstep(0.68, 1.0, sqrt(rr));
  float glow = (0.94 * exp(-rr * safeExp) + 0.08 * exp(-rr * 2.8)) * edge;
  fragColor = vec4(v_color * glow * v_alpha, 1.0);
}
`;

/**
 * 树尖星冠爆开瞬间的璀璨星芒扩散光晕（纯光效公告板，位于树尖 10.62）
 */
export const BURST_FLASH_VS = /* glsl */ `
uniform float u_pixelScale;
uniform float u_burst;

out float v_burst;

void main() {
  v_burst = u_burst;
  if (u_burst <= 0.001 || u_burst >= 0.92) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;
  float expand = 1.0 - pow(1.0 - clamp(u_burst * 1.45, 0.0, 1.0), 3.0);
  float sz = (2.8 + 15.5 * expand) * u_pixelScale / max(clip.w, 0.2);
  gl_PointSize = clamp(sz, 8.0, 720.0);
}
`;

export const BURST_FLASH_FS = /* glsl */ `
uniform vec3 u_pinkColor;
uniform vec3 u_goldColor;
uniform vec3 u_coreColor;

in float v_burst;
out vec4 fragColor;

void main() {
  if (v_burst <= 0.001 || v_burst >= 0.92) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float t = clamp(v_burst * 1.45, 0.0, 1.0);
  float fade = smoothstep(0.0, 0.045, v_burst) * pow(1.0 - t, 2.2);
  // 边缘提前丝滑衰减至 0，彻底消除任何圆形裁切硬边
  float edgeFade = pow(1.0 - smoothstep(0.28, 0.96, r), 1.8);
  float ang = atan(p.y, p.x);

  // 炽亮粉钻超新星核心 + 柔羽化星芒射线（无生硬水波圆环）
  float core = exp(-r * r * (22.0 + 36.0 * t)) * pow(1.0 - t, 1.35);
  float softMist = exp(-r * r * 6.5) * 0.42 * pow(1.0 - t, 1.6);
  float rays = pow(abs(cos(ang * 4.0)), 18.0) * exp(-r * 3.8) * 0.85 * (1.0 - t);
  float raysSub = pow(abs(cos((ang + 0.3927) * 4.0)), 24.0) * exp(-r * 4.6) * 0.48 * (1.0 - t);
  float anamorphic = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 3.2) * 0.62 * (1.0 - t);

  vec3 col = u_coreColor * (core * 1.45 + anamorphic * 0.45)
           + mix(u_pinkColor, u_goldColor, 0.45) * (softMist + rays + raysSub + anamorphic * 0.75);

  fragColor = vec4(col * edgeFade * fade, 1.0);
}
`;
