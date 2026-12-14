import * as THREE from 'three';
import { METEOR_CHARS } from '../config/yuting.js';

const TRAIL_SEGMENTS = 22;
const TRAIL_VERTS = (TRAIL_SEGMENTS + 1) * 2;
const MAX_NAME_METEORS = 12;
const MAX_RAIN_METEORS = 48;
const DUST_POOL = 1400;
const CALLIGRAPHY_FONT =
  '"Long Cang", "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", Georgia, serif';

// 前景「王 · 玉 · 婷」星轨流星：新海诚风纤细极光双色色散长尾
const TRAIL_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const TRAIL_FS = /* glsl */ `
uniform vec3 u_color;
uniform vec3 u_accent;
uniform float u_opacity;
uniform float u_time;
uniform float u_seed;
in vec2 vUv;
out vec4 fragColor;

void main() {
  float along = clamp(vUv.x, 0.0, 1.0);
  float side = (vUv.y - 0.5) * 2.0;

  // 尾部收尖、头部锋利纤细
  float widthProfile = mix(0.18, 1.0, pow(along, 0.68));
  float sNorm = side / max(widthProfile, 0.04);

  // 针尖般锋利的银白光线芯 + 极光双色柔晕
  float core = exp(-sNorm * sNorm * (28.0 - 11.0 * along));
  float midGlow = exp(-sNorm * sNorm * 6.8) * 0.44;
  float aura = exp(-sNorm * sNorm * 1.9) * 0.14;
  float tailFade = pow(along, 2.05) * smoothstep(0.0, 0.10, along) * (1.0 - smoothstep(0.985, 1.0, along) * 0.35);
  float shimmer = 0.84 + 0.16 * sin(along * 34.0 - u_time * 11.0 + u_seed * 13.0);

  // 北河二冰蓝 -> 主题星云色 -> 北河三香槟粉金的电影级色散渐变
  vec3 iceBlue = vec3(0.72, 1.58, 2.95);
  vec3 prism = mix(iceBlue, u_color, smoothstep(0.16, 0.72, along));
  prism = mix(prism, u_accent, smoothstep(0.64, 1.0, along));

  vec3 col = prism * tailFade * (midGlow + aura) * shimmer
           + vec3(1.0, 0.98, 0.96) * tailFade * core * (0.95 + 0.45 * pow(along, 2.4));

  fragColor = vec4(col * u_opacity, 1.0);
}
`;

// 漫天背景流星群（远景银丝 + 中景双色极光彗星）
const RAIN_FS = /* glsl */ `
uniform vec3 u_color;
uniform vec3 u_tailColor;
uniform float u_opacity;
uniform float u_time;
uniform float u_seed;
in vec2 vUv;
out vec4 fragColor;

void main() {
  float along = clamp(vUv.x, 0.0, 1.0);
  float side = (vUv.y - 0.5) * 2.0;

  float widthProfile = mix(0.16, 1.0, pow(along, 0.7));
  float sNorm = side / max(widthProfile, 0.04);

  float core = exp(-sNorm * sNorm * (26.0 - 10.0 * along));
  float halo = exp(-sNorm * sNorm * 5.2) * 0.34;
  float headStar = exp(-pow((along - 0.96) * 24.0, 2.0)) * exp(-side * side * 7.5);
  float tail = pow(along, 2.2) * smoothstep(0.0, 0.08, along);
  float sparkle = 0.86 + 0.14 * sin(along * 28.0 - u_time * 12.0 + u_seed * 9.0);

  vec3 grad = mix(u_tailColor, u_color, pow(along, 0.72));
  vec3 col = grad * (tail * (core * 0.78 + halo) * sparkle + headStar * 0.95)
           + vec3(1.0, 0.98, 0.96) * (headStar * 1.45 + tail * core * pow(along, 2.2) * 0.65);

  fragColor = vec4(col * u_opacity, 1.0);
}
`;

// 1400 粒碎钻星尘余烬池
const DUST_VS = /* glsl */ `
uniform float u_pixelScale;
attribute vec3 aColor;
attribute float aSize;
attribute float aLife;
attribute float aPhase;

out vec3 v_color;
out float v_life;
out float v_phase;

void main() {
  v_color = aColor;
  v_life = aLife;
  v_phase = aPhase;
  if (aLife <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;
  float sz = aSize * u_pixelScale / max(clip.w, 0.1);
  gl_PointSize = clamp(sz * (0.38 + 0.72 * sin(aLife * 3.14159265)), 1.0, 24.0);
}
`;

const DUST_FS = /* glsl */ `
uniform float u_time;
in vec3 v_color;
in float v_life;
in float v_phase;
out vec4 fragColor;

void main() {
  if (v_life <= 0.001) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;
  float crossRay = exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 3.0)
                 + exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 3.0);
  float glow = 1.0 * exp(-rr * 20.0) + 0.34 * crossRay;
  float twinkle = 0.58 + 0.42 * pow(0.5 + 0.5 * sin(u_time * 9.5 + v_phase * 17.0), 2.0);
  fragColor = vec4(v_color * glow * pow(v_life, 0.85) * twinkle, 1.0);
}
`;

const RAIN_PALETTES = [
  // 北河二冰蓝极光
  { head: [1.55, 2.55, 3.65], tail: [0.65, 1.35, 2.85] },
  // 北河三暖香槟粉金
  { head: [3.45, 2.65, 1.75], tail: [2.45, 1.25, 1.95] },
  // 纯净月光银白
  { head: [3.05, 3.15, 3.45], tail: [1.25, 1.85, 2.95] },
  // 星云紫晶微粉
  { head: [2.75, 2.05, 3.45], tail: [1.45, 0.95, 2.65] },
];

function createStarHeadTexture() {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size * 0.5;
    const g = ctx.createRadialGradient(c, c, 1, c, c, c * 0.85);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.14, 'rgba(232, 244, 255, 0.92)');
    g.addColorStop(0.35, 'rgba(255, 224, 238, 0.34)');
    g.addColorStop(1, 'rgba(255, 224, 238, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // 锋利璀璨的四芒星钻光针
    ctx.save();
    ctx.translate(c, c);
    for (let i = 0; i < 2; i++) {
      const ray = ctx.createLinearGradient(-c * 0.96, 0, c * 0.96, 0);
      ray.addColorStop(0, 'rgba(255,255,255,0)');
      ray.addColorStop(0.45, 'rgba(236,246,255,0.85)');
      ray.addColorStop(0.5, 'rgba(255,255,255,1)');
      ray.addColorStop(0.55, 'rgba(255,238,220,0.85)');
      ray.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = ray;
      ctx.fillRect(-c * 0.96, -1.6, c * 1.92, 3.2);
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createCharTexture(char) {
  if (typeof document === 'undefined') {
    const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    texture.needsUpdate = true;
    return { canvas: null, texture };
  }
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paintCharCanvas(ctx, size, char);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { canvas, texture };
}

/**
 * 极简空灵的电影感星光书法字：
 * 彻底摒弃粗粉霓虹描边，改用清澈月白纤细字锋 + 极轻柔的星雾微晕。
 */
function paintCharCanvas(ctx, size, char) {
  const cx = size * 0.5;
  const cy = size * 0.52;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.font = `400 104px ${CALLIGRAPHY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 外层极轻柔的冷蓝/浅香槟星雾晕染（无粗描边，高级清透）
  ctx.shadowColor = 'rgba(216, 232, 255, 0.78)';
  ctx.shadowBlur = 14;
  const textGrad = ctx.createLinearGradient(cx, cy - 52, cx, cy + 52);
  textGrad.addColorStop(0, '#ffffff');
  textGrad.addColorStop(0.55, '#fffaf2');
  textGrad.addColorStop(1, '#e6eeff');
  ctx.fillStyle = textGrad;
  ctx.fillText(char, cx, cy);

  // 叠加一层轻微暖金笔锋提亮
  ctx.shadowColor = 'rgba(255, 224, 192, 0.52)';
  ctx.shadowBlur = 5;
  ctx.fillText(char, cx, cy);
  ctx.restore();
}

function buildTrailGeometry() {
  const positions = new Float32Array(TRAIL_VERTS * 3);
  const uvs = new Float32Array(TRAIL_VERTS * 2);
  const indices = [];

  for (let i = 0; i <= TRAIL_SEGMENTS; i++) {
    const u = i / TRAIL_SEGMENTS;
    uvs[i * 4] = u;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u;
    uvs[i * 4 + 3] = 1;
    if (i < TRAIL_SEGMENTS) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return { geometry, positions, posAttr };
}

function buildRainQuadGeometry() {
  const positions = new Float32Array(12);
  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return { geometry, positions, posAttr };
}

function evalQuadBezier(out, p0, p1, p2, t) {
  const u = 1 - t;
  const uu = u * u;
  const twoUT = 2 * u * t;
  const tt = t * t;
  out.set(
    uu * p0.x + twoUT * p1.x + tt * p2.x,
    uu * p0.y + twoUT * p1.y + tt * p2.y,
    uu * p0.z + twoUT * p1.z + tt * p2.z
  );
  return out;
}

function evalQuadTangent(out, p0, p1, p2, t) {
  const u = 1 - t;
  out.set(
    2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
    2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
    2 * u * (p1.z - p0.z) + 2 * t * (p2.z - p1.z)
  );
  if (out.lengthSq() < 1e-6) out.set(1, -0.3, 0);
  return out.normalize();
}

export class NameMeteorShower {
  constructor(options = {}) {
    this.chars = options.chars?.length ? options.chars : METEOR_CHARS;
    this.onLaunch = options.onLaunch || (() => {});
    this.group = new THREE.Group();

    this.charTextures = new Map();
    for (const ch of new Set(this.chars)) {
      this.charTextures.set(ch, createCharTexture(ch));
    }
    this.starHeadTex = createStarHeadTexture();

    // 1. 前景「王 · 玉 · 婷」纤细星光字彗星池（12 槽）
    this.meteors = Array.from({ length: MAX_NAME_METEORS }, (_, idx) => {
      const { geometry, positions, posAttr } = buildTrailGeometry();
      const trailUniforms = {
        u_color: { value: new THREE.Vector3(2.45, 1.88, 2.35) },
        u_accent: { value: new THREE.Vector3(3.35, 2.55, 1.65) },
        u_opacity: { value: 0 },
        u_time: { value: 0 },
        u_seed: { value: idx * 1.73 + 0.5 },
      };
      const trailMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: trailUniforms,
        vertexShader: TRAIL_VS,
        fragmentShader: TRAIL_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const trailMesh = new THREE.Mesh(geometry, trailMat);
      trailMesh.frustumCulled = false;
      trailMesh.visible = false;

      // 彗头四芒星钻精灵
      const headStarMat = new THREE.SpriteMaterial({
        map: this.starHeadTex,
        color: new THREE.Color(1.45, 1.42, 1.48),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
      const headStar = new THREE.Sprite(headStarMat);
      headStar.frustumCulled = false;
      headStar.visible = false;

      // 伴飞的空灵小字精灵
      const spriteMat = new THREE.SpriteMaterial({
        map: this.charTextures.get(this.chars[0]).texture,
        color: new THREE.Color(1.06, 1.04, 1.08),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
        blending: THREE.NormalBlending,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.frustumCulled = false;
      sprite.visible = false;

      this.group.add(trailMesh, headStar, sprite);

      return {
        id: idx,
        active: false,
        char: this.chars[0],
        age: 0,
        delay: 0,
        duration: 3.1,
        trailSpan: 0.36,
        halfWidth: 0.095,
        baseScale: 1.08,
        dustAccum: 0,
        launchedNotified: false,
        p0: new THREE.Vector3(),
        p1: new THREE.Vector3(),
        p2: new THREE.Vector3(),
        headPos: new THREE.Vector3(),
        trailMesh,
        trailGeo: geometry,
        trailMat,
        trailUniforms,
        trailPositions: positions,
        trailPosAttr: posAttr,
        headStar,
        headStarMat,
        sprite,
        spriteMat,
      };
    });

    // 2. 漫天双子座流星群池（48 颗：远景极细银丝 + 中景双色极光长尾彗星）
    this.rainMeteors = Array.from({ length: MAX_RAIN_METEORS }, (_, idx) => {
      const { geometry, positions, posAttr } = buildRainQuadGeometry();
      const pal = RAIN_PALETTES[idx % RAIN_PALETTES.length];
      const uniforms = {
        u_color: { value: new THREE.Vector3(...pal.head) },
        u_tailColor: { value: new THREE.Vector3(...pal.tail) },
        u_opacity: { value: 0 },
        u_time: { value: 0 },
        u_seed: { value: idx * 1.37 + 0.2 },
      };
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: TRAIL_VS,
        fragmentShader: RAIN_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.group.add(mesh);

      return {
        id: idx,
        active: false,
        delay: 0,
        age: 0,
        duration: 1.3,
        speed: 22,
        trailLength: 8,
        halfWidth: 0.055,
        shedsDust: false,
        dustAccum: 0,
        pal,
        startPos: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        headPos: new THREE.Vector3(),
        tailPos: new THREE.Vector3(),
        mesh,
        geo: geometry,
        material,
        uniforms,
        positions,
        posAttr,
      };
    });

    // 3. 1400 粒碎钻星尘余烬池
    this.dustPositions = new Float32Array(DUST_POOL * 3);
    this.dustVelocities = new Float32Array(DUST_POOL * 3);
    this.dustColors = new Float32Array(DUST_POOL * 3);
    this.dustSizes = new Float32Array(DUST_POOL);
    this.dustAges = new Float32Array(DUST_POOL);
    this.dustMaxAges = new Float32Array(DUST_POOL);
    this.dustLives = new Float32Array(DUST_POOL);
    this.dustPhases = new Float32Array(DUST_POOL);
    this.dustCursor = 0;

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustGeo.setAttribute('aColor', new THREE.BufferAttribute(this.dustColors, 3));
    this.dustGeo.setAttribute('aSize', new THREE.BufferAttribute(this.dustSizes, 1));
    this.dustGeo.setAttribute('aLife', new THREE.BufferAttribute(this.dustLives, 1));
    this.dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.dustPhases, 1));
    this.dustUniforms = {
      u_pixelScale: { value: 500 },
      u_time: { value: 0 },
    };
    this.dustMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.dustUniforms,
      vertexShader: DUST_VS,
      fragmentShader: DUST_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.group.add(this.dustPoints);

    this.cruiseCooldown = 7.8;
    this.rainCruiseCooldown = 1.1;
    this.initialWaveTriggered = false;
    this.elapsed = 0;

    this._forwardXZ = new THREE.Vector3();
    this._rightXZ = new THREE.Vector3();
    this._pt = new THREE.Vector3();
    this._tangent = new THREE.Vector3();
    this._viewDir = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this._proj = new THREE.Vector3();
  }

  refreshFonts() {
    for (const [ch, entry] of this.charTextures) {
      if (!entry.canvas) continue;
      const ctx = entry.canvas.getContext('2d');
      if (!ctx) continue;
      paintCharCanvas(ctx, entry.canvas.width, ch);
      entry.texture.needsUpdate = true;
    }
  }

  resetIntroState() {
    this.initialWaveTriggered = false;
    this.cruiseCooldown = 7.5;
    this.rainCruiseCooldown = 1.2;
  }

  _cameraBasis(camera) {
    this._forwardXZ.set(-camera.position.x, 0, -camera.position.z);
    if (this._forwardXZ.lengthSq() < 1e-4) {
      this._forwardXZ.set(0, 0, -1);
    } else {
      this._forwardXZ.normalize();
    }
    this._rightXZ.set(-this._forwardXZ.z, 0, this._forwardXZ.x);
  }

  _acquireNameSlot() {
    const free = this.meteors.find((m) => !m.active);
    if (free) return free;
    let oldest = this.meteors[0];
    for (const m of this.meteors) {
      if (m.age / m.duration > oldest.age / oldest.duration) oldest = m;
    }
    return oldest;
  }

  _acquireRainSlot() {
    const free = this.rainMeteors.find((r) => !r.active);
    if (free) return free;
    let oldest = this.rainMeteors[0];
    for (const r of this.rainMeteors) {
      if (r.age / r.duration > oldest.age / oldest.duration) oldest = r;
    }
    return oldest;
  }

  /**
   * 发射一组纤细优雅的「王 · 玉 · 婷」星光字彗星（默认从右上双子座方向斜向左下）
   * 无论传入 direction = -1（右向左）或 +1（左向右），空中自左向右排列永远读作「王 玉 婷」。
   */
  launchWave(camera, options = {}) {
    if (!camera) return 0;
    this._cameraBasis(camera);

    const dirSign = options.direction ?? -1; // 默认右上双子座方向斜掠向左下，视觉整齐高级
    const orderedChars = dirSign < 0 ? [...this.chars] : [...this.chars].reverse();

    const baseDelay = options.baseDelay ?? 0;
    const laneY = options.laneY ?? (10.8 + Math.random() * 2.6);
    const dropY = options.dropY ?? (4.4 + Math.random() * 1.8);
    const arcLift = options.arcLift ?? (1.25 + Math.random() * 0.85);
    const depthOffset = options.depthOffset ?? (4.8 + Math.random() * 5.2);
    const spanX = options.spanX ?? (13.4 + Math.random() * 2.6);
    const spacingDelay = options.spacingDelay ?? 0.44;
    const duration = options.duration ?? (3.15 + Math.random() * 0.4);

    let spawned = 0;
    orderedChars.forEach((ch, idx) => {
      const m = this._acquireNameSlot();
      const entry = this.charTextures.get(ch) || this.charTextures.values().next().value;
      const laneJitterY = (idx - 1) * 0.36 + (Math.random() - 0.5) * 0.22;
      const startSide = -dirSign * spanX;
      const endSide = dirSign * spanX;

      m.p0
        .copy(this._forwardXZ)
        .multiplyScalar(depthOffset)
        .addScaledVector(this._rightXZ, startSide);
      m.p0.y = laneY + laneJitterY;

      m.p2
        .copy(this._forwardXZ)
        .multiplyScalar(depthOffset + (Math.random() - 0.5) * 2.2)
        .addScaledVector(this._rightXZ, endSide);
      m.p2.y = laneY - dropY + laneJitterY;

      m.p1.addVectors(m.p0, m.p2).multiplyScalar(0.5);
      m.p1.y += arcLift;
      m.p1.addScaledVector(this._forwardXZ, -0.9);

      m.active = true;
      m.char = ch;
      m.delay = baseDelay + idx * spacingDelay;
      m.age = 0;
      m.duration = duration;
      m.trailSpan = 0.34 + Math.random() * 0.06;
      m.halfWidth = 0.082 + Math.random() * 0.022;
      m.baseScale = options.scale ?? 1.06; // 精致小巧空灵，告别巨大招牌字
      m.dustAccum = 0;
      m.launchedNotified = false;

      m.spriteMat.map = entry.texture;
      m.spriteMat.needsUpdate = true;
      m.sprite.visible = false;
      m.headStar.visible = false;
      m.trailMesh.visible = false;
      m.headPos.copy(m.p0);
      spawned++;
    });

    return spawned;
  }

  /**
   * 发射一颗双子座辐射方向的纤细背景流星（中景极光长尾 / 远景银丝速流星）
   */
  spawnRainMeteor(camera, options = {}) {
    if (!camera) return null;
    this._cameraBasis(camera);

    const r = this._acquireRainSlot();
    const midLayer = options.midLayer ?? (Math.random() < 0.42);
    const delay = options.delay ?? 0;

    // 统一从右上方双子座辐射区斜向左下倾泻（微幅随机散角模拟真实流星雨辐射点）
    const depth = midLayer ? (6.5 + Math.random() * 11.5) : (19.0 + Math.random() * 18.0);
    const startRight = (midLayer ? -2.0 : -8.0) + Math.random() * (midLayer ? 24.0 : 34.0);
    const startY = (midLayer ? 8.8 : 10.5) + Math.random() * (midLayer ? 10.5 : 14.5);

    r.startPos
      .copy(this._forwardXZ)
      .multiplyScalar(depth)
      .addScaledVector(this._rightXZ, startRight);
    r.startPos.y = startY;

    // 斜向倾角约 24°~34°，整齐如新海诚星空星雨
    const slopeAngle = (0.42 + Math.random() * 0.18);
    const travelRight = -Math.cos(slopeAngle);
    const travelY = -Math.sin(slopeAngle);
    const travelDepth = (Math.random() - 0.5) * 0.14;

    r.dir
      .set(0, travelY, 0)
      .addScaledVector(this._rightXZ, travelRight)
      .addScaledVector(this._forwardXZ, travelDepth)
      .normalize();

    const pal = RAIN_PALETTES[Math.floor(Math.random() * RAIN_PALETTES.length)];
    r.pal = pal;
    r.uniforms.u_color.value.set(...pal.head);
    r.uniforms.u_tailColor.value.set(...pal.tail);

    r.active = true;
    r.delay = delay;
    r.age = 0;
    r.duration = midLayer ? (1.25 + Math.random() * 0.65) : (0.75 + Math.random() * 0.55);
    r.speed = midLayer ? (16.5 + Math.random() * 7.5) : (24.0 + Math.random() * 12.0);
    r.trailLength = midLayer ? (7.8 + Math.random() * 5.8) : (4.2 + Math.random() * 4.4);
    r.halfWidth = midLayer ? (0.056 + Math.random() * 0.028) : (0.028 + Math.random() * 0.018);
    r.shedsDust = midLayer;
    r.dustAccum = 0;
    r.headPos.copy(r.startPos);
    r.mesh.visible = false;
    return r;
  }

  /**
   * 召唤一场盛大的「双子座漫天流星雨」：
   * 44 颗远近错落的纤细极光流星雨 + 2 组精致空灵的「王 · 玉 · 婷」星字彗星
   */
  triggerShower(camera, waves = 2) {
    if (!camera) return 0;
    let total = 0;

    // 1. 倾泻 44 颗三层景深漫天双子座流星群（持续 ~5.4 秒，波澜壮阔）
    const rainCount = Math.min(MAX_RAIN_METEORS, 44);
    for (let i = 0; i < rainCount; i++) {
      const waveDelay = (i / rainCount) * 4.6 + Math.random() * 0.45;
      const midLayer = i % 5 < 2; // 约 40% 中景长尾极光彗星，60% 远景纤细银丝星雨
      this.spawnRainMeteor(camera, { delay: waveDelay, midLayer });
    }

    // 2. 穿插 2 组小巧精致的「王 · 玉 · 婷」诗意文字流星作为主角
    const nameWaves = Math.max(1, Math.min(3, waves));
    for (let w = 0; w < nameWaves; w++) {
      total += this.launchWave(camera, {
        direction: -1,
        baseDelay: 0.35 + w * 1.95,
        laneY: 10.6 + w * 1.85 + Math.random() * 0.6,
        dropY: 4.5 + Math.random() * 1.4,
        depthOffset: w === 0 ? 4.4 : 7.8,
        spacingDelay: 0.42,
        duration: 3.15 + Math.random() * 0.3,
        scale: 1.04 + (w === 0 ? 0.06 : -0.04),
      });
    }

    this.cruiseCooldown = 10.5;
    this.rainCruiseCooldown = 2.0;
    return total + rainCount;
  }

  _emitDust(pos, tangent, customColors, isBright = false) {
    const idx = this.dustCursor;
    this.dustCursor = (this.dustCursor + 1) % DUST_POOL;
    const i3 = idx * 3;
    this.dustPositions[i3] = pos.x + (Math.random() - 0.5) * 0.24;
    this.dustPositions[i3 + 1] = pos.y + (Math.random() - 0.5) * 0.24;
    this.dustPositions[i3 + 2] = pos.z + (Math.random() - 0.5) * 0.24;

    const backSpeed = 0.55 + Math.random() * 1.45;
    this.dustVelocities[i3] = -tangent.x * backSpeed + (Math.random() - 0.5) * 0.68;
    this.dustVelocities[i3 + 1] = -tangent.y * backSpeed - 0.28 - Math.random() * 0.50;
    this.dustVelocities[i3 + 2] = -tangent.z * backSpeed + (Math.random() - 0.5) * 0.68;

    const palette = customColors?.length
      ? customColors
      : [[1.8, 2.8, 3.9], [3.6, 2.8, 1.8], [3.6, 2.2, 3.0], [4.0, 3.9, 4.1]];
    const c = palette[idx % palette.length];
    this.dustColors[i3] = c[0];
    this.dustColors[i3 + 1] = c[1];
    this.dustColors[i3 + 2] = c[2];

    const diamond = isBright && Math.random() < 0.28;
    this.dustSizes[idx] = diamond ? (0.20 + Math.random() * 0.16) : (0.09 + Math.random() * 0.15);
    this.dustAges[idx] = 0;
    this.dustMaxAges[idx] = 0.80 + Math.random() * 1.25;
    this.dustLives[idx] = 1.0;
    this.dustPhases[idx] = Math.random() * Math.PI * 2;
  }

  _updateTrailGeometry(m, tHead, camera) {
    const tTail = Math.max(0, tHead - m.trailSpan);
    const span = Math.max(0.002, tHead - tTail);
    const a = m.trailPositions;

    for (let i = 0; i <= TRAIL_SEGMENTS; i++) {
      const frac = i / TRAIL_SEGMENTS;
      const t = tTail + span * frac;
      evalQuadBezier(this._pt, m.p0, m.p1, m.p2, t);
      evalQuadTangent(this._tangent, m.p0, m.p1, m.p2, t);

      this._viewDir.subVectors(camera.position, this._pt).normalize();
      this._side.crossVectors(this._tangent, this._viewDir);
      if (this._side.lengthSq() < 1e-6) {
        this._side.set(0, 1, 0);
      } else {
        this._side.normalize();
      }
      const w = m.halfWidth * (0.28 + 0.82 * Math.pow(frac, 0.72));
      this._side.multiplyScalar(w);

      const vIdx = i * 6;
      a[vIdx] = this._pt.x - this._side.x;
      a[vIdx + 1] = this._pt.y - this._side.y;
      a[vIdx + 2] = this._pt.z - this._side.z;

      a[vIdx + 3] = this._pt.x + this._side.x;
      a[vIdx + 4] = this._pt.y + this._side.y;
      a[vIdx + 5] = this._pt.z + this._side.z;
    }

    m.trailPosAttr.needsUpdate = true;
  }

  _updateRainQuad(r, camera) {
    this._viewDir.subVectors(camera.position, r.headPos).normalize();
    this._side.crossVectors(r.dir, this._viewDir);
    if (this._side.lengthSq() < 1e-6) {
      this._side.set(0, 1, 0);
    } else {
      this._side.normalize();
    }
    this._side.multiplyScalar(r.halfWidth);

    const a = r.positions;
    a[0] = r.tailPos.x - this._side.x; a[1] = r.tailPos.y - this._side.y; a[2] = r.tailPos.z - this._side.z;
    a[3] = r.tailPos.x + this._side.x; a[4] = r.tailPos.y + this._side.y; a[5] = r.tailPos.z + this._side.z;
    a[6] = r.headPos.x - this._side.x; a[7] = r.headPos.y - this._side.y; a[8] = r.headPos.z - this._side.z;
    a[9] = r.headPos.x + this._side.x; a[10] = r.headPos.y + this._side.y; a[11] = r.headPos.z + this._side.z;
    r.posAttr.needsUpdate = true;
  }

  /**
   * 抓流星命中检测（保持宽松友好半径，小巧精致的字流星依然很容易抓到！）
   */
  pickAtNDC(camera, ndcX, ndcY, viewportW, viewportH, mobile = false) {
    if (!camera || !viewportW || !viewportH) return null;
    const clickX = (ndcX * 0.5 + 0.5) * viewportW;
    const clickY = (0.5 - ndcY * 0.5) * viewportH;
    const maxRadius = mobile ? 72 : 58;

    let best = null;
    let bestDist = maxRadius;

    for (const m of this.meteors) {
      if (!m.active || m.delay > 0 || !m.sprite.visible) continue;
      this._proj.copy(m.headPos).project(camera);
      if (this._proj.z < -1 || this._proj.z > 1) continue;
      const sx = (this._proj.x * 0.5 + 0.5) * viewportW;
      const sy = (0.5 - this._proj.y * 0.5) * viewportH;
      const dist = Math.hypot(sx - clickX, sy - clickY);
      if (dist < bestDist) {
        bestDist = dist;
        best = { meteor: m, sx, sy };
      }
    }

    if (!best) return null;
    const caught = best.meteor;
    const worldPos = caught.headPos.clone();
    const char = caught.char;

    caught.active = false;
    caught.sprite.visible = false;
    caught.headStar.visible = false;
    caught.trailMesh.visible = false;

    return { char, worldPos, screenX: best.sx, screenY: best.sy };
  }

  hasActiveMeteors() {
    return this.meteors.some((m) => m.active) || this.rainMeteors.some((r) => r.active);
  }

  activeRainCount() {
    let c = 0;
    for (const r of this.rainMeteors) if (r.active) c++;
    return c;
  }

  update(dt, camera, pixelScale, introProgress, ribbonColor, starBodyColor, sparkColors, suppressAuto = false) {
    this.elapsed += dt;
    this.dustUniforms.u_pixelScale.value = pixelScale;
    this.dustUniforms.u_time.value = this.elapsed;

    // 开场五角星点亮瞬间：放飞第一波精致「王 · 玉 · 婷」流星 + 一小簇伴飞细流星
    if (introProgress >= 0.76 && !this.initialWaveTriggered && !suppressAuto) {
      this.initialWaveTriggered = true;
      this.launchWave(camera, {
        direction: -1,
        laneY: 11.4,
        dropY: 4.2,
        depthOffset: 4.8,
        spacingDelay: 0.44,
        duration: 3.3,
        scale: 1.08,
      });
      for (let i = 0; i < 8; i++) {
        this.spawnRainMeteor(camera, { delay: i * 0.24, midLayer: i % 2 === 0 });
      }
      this.cruiseCooldown = 9.5;
      this.rainCruiseCooldown = 1.8;
    }

    // 日常星空巡航：频繁且优雅的远近细流星（每 1.3~2.4 秒 1~3 颗），让夜空星雨灵动丰富
    if (introProgress >= 0.96 && !suppressAuto) {
      this.rainCruiseCooldown -= dt;
      if (this.rainCruiseCooldown <= 0) {
        const cluster = Math.random() < 0.38 ? 3 : Math.random() < 0.65 ? 2 : 1;
        for (let i = 0; i < cluster; i++) {
          this.spawnRainMeteor(camera, { delay: i * (0.14 + Math.random() * 0.22) });
        }
        this.rainCruiseCooldown = 1.35 + Math.random() * 1.15;
      }

      this.cruiseCooldown -= dt;
      if (this.cruiseCooldown <= 0) {
        this.launchWave(camera, { direction: -1 });
        for (let i = 0; i < 5; i++) {
          this.spawnRainMeteor(camera, { delay: i * 0.26, midLayer: i < 2 });
        }
        this.cruiseCooldown = 9.5 + Math.random() * 4.5;
      }
    }

    let dustSpawned = false;

    // 更新前景「王 · 玉 · 婷」字彗星
    for (const m of this.meteors) {
      if (!m.active) continue;
      if (m.delay > 0) {
        m.delay -= dt;
        if (m.delay > 0) continue;
      }

      if (!m.launchedNotified) {
        m.launchedNotified = true;
        this.onLaunch(m.char);
      }

      m.age += dt;
      const p = m.age / m.duration;
      if (p >= 1) {
        m.active = false;
        m.sprite.visible = false;
        m.headStar.visible = false;
        m.trailMesh.visible = false;
        continue;
      }

      const t = Math.min(1, p * (1.06 - 0.06 * p));
      evalQuadBezier(m.headPos, m.p0, m.p1, m.p2, t);
      evalQuadTangent(this._tangent, m.p0, m.p1, m.p2, t);

      const fadeIn = Math.min(1, p / 0.14);
      const fadeOut = 1 - Math.max(0, Math.min(1, (p - 0.74) / 0.26));
      const env = fadeIn * fadeIn * fadeOut * fadeOut;

      m.trailMesh.visible = true;
      m.headStar.visible = true;
      m.sprite.visible = true;

      if (ribbonColor) m.trailUniforms.u_color.value.copy(ribbonColor);
      if (starBodyColor) m.trailUniforms.u_accent.value.copy(starBodyColor);
      m.trailUniforms.u_opacity.value = env * 0.94;
      m.trailUniforms.u_time.value = this.elapsed;

      this._updateTrailGeometry(m, t, camera);

      // 彗头璀璨四芒星钻
      const starPulse = 1 + 0.14 * Math.sin(this.elapsed * 9.0 + m.id * 2.1);
      m.headStar.position.copy(m.headPos);
      m.headStar.scale.setScalar(0.88 * starPulse);
      m.headStarMat.opacity = Math.min(1, env * 1.15);

      // 空灵纤细小字轻盈伴飞在星钻微上方，绝不遮挡彗头锋芒
      const scale = m.baseScale * (0.90 + 0.12 * Math.sin(p * Math.PI));
      m.sprite.position.copy(m.headPos);
      m.sprite.position.y += 0.44;
      m.sprite.scale.set(scale, scale, 1);
      m.spriteMat.opacity = Math.min(0.95, env * 1.05);

      // 沿途剥离丰盈碎钻星尘
      m.dustAccum += dt * 62;
      while (m.dustAccum >= 1) {
        m.dustAccum -= 1;
        this._emitDust(m.headPos, this._tangent, sparkColors, true);
        dustSpawned = true;
      }
    }

    // 更新 48 槽位漫天双子座流星群
    for (const r of this.rainMeteors) {
      if (!r.active) continue;
      if (r.delay > 0) {
        r.delay -= dt;
        if (r.delay > 0) continue;
      }

      r.age += dt;
      const p = r.age / r.duration;
      if (p >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }

      const travel = r.speed * r.age;
      r.headPos.copy(r.startPos).addScaledVector(r.dir, travel);
      const len = Math.min(r.trailLength, travel * 0.9 + 0.45);
      r.tailPos.copy(r.headPos).addScaledVector(r.dir, -len);

      const fadeIn = Math.min(1, p / 0.12);
      const fadeOut = 1 - Math.max(0, Math.min(1, (p - 0.62) / 0.38));
      const env = fadeIn * fadeIn * fadeOut * fadeOut;

      r.mesh.visible = true;
      r.uniforms.u_opacity.value = env * (r.shedsDust ? 0.92 : 0.72);
      r.uniforms.u_time.value = this.elapsed;
      this._updateRainQuad(r, camera);

      if (r.shedsDust) {
        r.dustAccum += dt * 36;
        while (r.dustAccum >= 1) {
          r.dustAccum -= 1;
          this._emitDust(r.headPos, r.dir, [r.pal.head, r.pal.tail, [4.0, 3.9, 4.2]], true);
          dustSpawned = true;
        }
      }
    }

    // 更新 1400 粒碎钻星尘余烬
    let dustDirty = dustSpawned;
    for (let i = 0; i < DUST_POOL; i++) {
      if (this.dustLives[i] <= 0) continue;
      dustDirty = true;
      this.dustAges[i] += dt;
      const p = this.dustAges[i] / this.dustMaxAges[i];
      if (p >= 1) {
        this.dustLives[i] = 0;
        continue;
      }
      this.dustLives[i] = 1 - p;
      const i3 = i * 3;
      const drag = Math.exp(-dt * 1.65);
      this.dustVelocities[i3] *= drag;
      this.dustVelocities[i3 + 1] = this.dustVelocities[i3 + 1] * drag - 0.34 * dt;
      this.dustVelocities[i3 + 2] *= drag;

      this.dustPositions[i3] += this.dustVelocities[i3] * dt;
      this.dustPositions[i3 + 1] += this.dustVelocities[i3 + 1] * dt;
      this.dustPositions[i3 + 2] += this.dustVelocities[i3 + 2] * dt;
    }

    if (dustDirty) {
      this.dustGeo.attributes.position.needsUpdate = true;
      this.dustGeo.attributes.aLife.needsUpdate = true;
      if (dustSpawned) {
        this.dustGeo.attributes.aColor.needsUpdate = true;
        this.dustGeo.attributes.aSize.needsUpdate = true;
        this.dustGeo.attributes.aPhase.needsUpdate = true;
      }
    }
  }

  dispose() {
    for (const m of this.meteors) {
      m.trailGeo.dispose();
      m.trailMat.dispose();
      m.headStarMat.dispose();
      m.spriteMat.dispose();
    }
    for (const r of this.rainMeteors) {
      r.geo.dispose();
      r.material.dispose();
    }
    this.starHeadTex.dispose();
    for (const entry of this.charTextures.values()) {
      entry.texture.dispose();
    }
    this.dustGeo.dispose();
    this.dustMat.dispose();
  }
}
