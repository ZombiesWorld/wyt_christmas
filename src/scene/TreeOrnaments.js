import * as THREE from 'three';
import { TREE_STYLES, treeBranchRadius } from './TreeParticles.js';

const TAU = Math.PI * 2;
const BOTTOM = 0.88;
const HEIGHT = 9.5;
const TREE_SPIN = 0.065; // 与 TreeParticles / RibbonMesh 树体旋转速度严格锁步

const JEWEL_VS = /* glsl */ `
out vec3 vNormalView;
out vec3 vViewPos;
out vec3 vColor;

void main() {
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #else
    vColor = vec3(1.0, 0.82, 0.88);
  #endif
  vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  mat3 instMat3 = mat3(instanceMatrix);
  vNormalView = normalize(normalMatrix * (instMat3 * normal));
  gl_Position = projectionMatrix * mvPos;
}
`;

const JEWEL_FS = /* glsl */ `
uniform float u_opacity;
uniform float u_shininess;
uniform float u_rimStrength;
uniform float u_emissiveGain;

in vec3 vNormalView;
in vec3 vViewPos;
in vec3 vColor;
out vec4 fragColor;

void main() {
  if (u_opacity <= 0.005) discard;
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewPos);

  // 双光源金属镜面高光：树顶暖金主光 + 左侧清冽星月光
  vec3 L1 = normalize(vec3(0.28, 0.86, 0.56));
  vec3 L2 = normalize(vec3(-0.72, 0.32, 0.62));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  float diff = 0.38 + 0.62 * max(dot(N, L1), 0.0) + 0.18 * max(dot(N, L2), 0.0);
  float spec1 = pow(max(dot(N, H1), 0.0), u_shininess);
  float spec2 = pow(max(dot(N, H2), 0.0), u_shininess * 0.65) * 0.52;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

  vec3 baseCol = vColor * diff * u_emissiveGain;
  vec3 specCol = vec3(1.45, 1.38, 1.28) * spec1 + vec3(0.95, 1.15, 1.45) * spec2;
  vec3 rimCol = (vColor * 0.85 + vec3(0.35, 0.30, 0.32)) * fresnel * u_rimStrength;

  fragColor = vec4(baseCol + specCol + rimCol, u_opacity);
}
`;

const FAIRY_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_intro;
uniform float u_visibility;

attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
attribute float aHeightNorm;
attribute float aIsBulb;

out vec3 vColor;
out float vTwinkle;
out float vIsBulb;
out float vAlpha;

void main() {
  float front = smoothstep(0.14, 0.80, u_intro);
  float reveal = smoothstep(aHeightNorm - 0.06, aHeightNorm + 0.05, front * 1.08);
  float vis = reveal * u_visibility;
  if (vis <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    return;
  }

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;

  float breath = aIsBulb > 0.5
    ? 0.52 + 0.48 * pow(0.5 + 0.5 * sin(u_time * 2.45 + aPhase), 2.2)
    : 0.78 + 0.22 * sin(u_time * 1.8 + aPhase);
  float sz = aSize * (aIsBulb > 0.5 ? (0.85 + 0.32 * breath) : 1.0) * u_pixelScale / max(clip.w, 0.1);
  gl_PointSize = clamp(sz, 1.5, aIsBulb > 0.5 ? 28.0 : 10.0);

  vColor = aColor;
  vTwinkle = breath;
  vIsBulb = aIsBulb;
  vAlpha = vis;
}
`;

const FAIRY_FS = /* glsl */ `
in vec3 vColor;
in float vTwinkle;
in float vIsBulb;
in float vAlpha;
out vec4 fragColor;

void main() {
  if (vAlpha <= 0.005) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;

  vec3 col;
  if (vIsBulb > 0.5) {
    float core = exp(-rr * 20.0);
    float halo = exp(-rr * 4.2) * 0.45;
    float ray = (exp(-abs(p.x) * 20.0) * exp(-abs(p.y) * 3.2)
              + exp(-abs(p.y) * 20.0) * exp(-abs(p.x) * 3.2)) * 0.28;
    col = vColor * (core * 1.25 + halo + ray) + vec3(1.0, 0.96, 0.90) * core * 0.95;
  } else {
    float pearl = exp(-rr * 14.0);
    col = vColor * pearl * 0.85;
  }

  fragColor = vec4(col * vTwinkle * vAlpha, 1.0);
}
`;

function createHeartCharmGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.22);
  shape.bezierCurveTo(0.24, -0.02, 0.28, 0.22, 0.12, 0.24);
  shape.bezierCurveTo(0.03, 0.25, 0, 0.16, 0, 0.13);
  shape.bezierCurveTo(0, 0.16, -0.03, 0.25, -0.12, 0.24);
  shape.bezierCurveTo(-0.28, 0.22, -0.24, -0.02, 0, -0.22);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.center();
  return geo;
}

function createIcicleGeometry() {
  const geo = new THREE.OctahedronGeometry(0.14, 0);
  geo.scale(0.62, 2.25, 0.62);
  return geo;
}

function makeJewelMaterial({ shininess = 42, rimStrength = 0.72, emissiveGain = 0.95 }) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      u_opacity: { value: 1.0 },
      u_shininess: { value: shininess },
      u_rimStrength: { value: rimStrength },
      u_emissiveGain: { value: emissiveGain },
    },
    vertexShader: JEWEL_VS,
    fragmentShader: JEWEL_FS,
    transparent: true,
    depthWrite: true,
  });
}

function getStylePalettes(styleId) {
  if (styleId === 'crystal') {
    return {
      balls: [
        [0.45, 0.88, 1.25], // 冰晶蓝
        [0.95, 1.05, 1.20], // 霜雪银白
        [0.62, 0.72, 1.32], // 极光钻紫
        [0.42, 1.02, 0.98], // 极光青玉
        [1.12, 0.95, 0.68], // 香槟星金
      ],
      hearts: [[0.72, 1.08, 1.35], [1.05, 0.88, 1.22]],
      icicles: [[0.78, 1.18, 1.48], [1.08, 1.22, 1.38]],
      bulbs: [[1.4, 2.6, 3.6], [2.8, 3.1, 3.5], [1.4, 3.1, 2.8], [3.2, 2.5, 1.5]],
      garland: [1.65, 2.15, 2.65],
    };
  }
  if (styleId === 'princess') {
    return {
      balls: [
        [1.18, 0.42, 0.78], // 玫瑰粉钻
        [1.22, 0.88, 0.48], // 香槟玫瑰金
        [1.18, 1.02, 1.12], // 珍珠粉白
        [0.92, 0.45, 1.08], // 梦幻丁香紫
        [1.26, 0.64, 0.88], // 樱花粉晶
      ],
      hearts: [[1.32, 0.48, 0.82], [1.35, 0.96, 0.56]],
      icicles: [[1.22, 0.88, 1.08], [1.32, 1.06, 0.76]],
      bulbs: [[3.5, 1.8, 2.6], [3.6, 2.7, 1.4], [3.4, 3.1, 3.2], [2.9, 1.6, 3.2]],
      garland: [2.45, 1.75, 1.95],
    };
  }
  // couture 默认高定星河配色：玫瑰粉钻 + 香槟金 + 冰蓝北河星 + 珍珠白 + 紫钻
  return {
    balls: [
      [1.16, 0.40, 0.74], // 玫瑰粉钻
      [1.24, 0.86, 0.36], // 奢华香槟金
      [1.16, 1.06, 1.12], // 月光珍珠白
      [0.48, 0.84, 1.22], // 北河二冰蓝
      [0.86, 0.42, 1.16], // 星云紫晶
    ],
    hearts: [[1.28, 0.46, 0.80], [1.32, 0.94, 0.48]],
    icicles: [[0.86, 1.15, 1.38], [1.26, 1.08, 0.84]],
    bulbs: [[3.6, 2.55, 1.15], [3.4, 1.75, 2.55], [1.8, 2.75, 3.55], [3.45, 3.2, 2.95]],
    garland: [2.35, 1.88, 1.32],
  };
}

export class TreeOrnaments {
  constructor(styleId = 'couture') {
    this.styleId = styleId;
    this.group = new THREE.Group();
    this.elapsed = 0;

    this.sphereGeo = new THREE.SphereGeometry(0.19, 18, 14);
    this.heartGeo = createHeartCharmGeometry();
    this.icicleGeo = createIcicleGeometry();

    this.ballMat = makeJewelMaterial({ shininess: 56, rimStrength: 0.78, emissiveGain: 0.92 });
    this.heartMat = makeJewelMaterial({ shininess: 46, rimStrength: 0.85, emissiveGain: 1.02 });
    this.icicleMat = makeJewelMaterial({ shininess: 72, rimStrength: 1.05, emissiveGain: 1.05 });

    this.fairyUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_intro: { value: 0 },
      u_visibility: { value: 1 },
    };
    this.fairyMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.fairyUniforms,
      vertexShader: FAIRY_VS,
      fragmentShader: FAIRY_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.ballMesh = null;
    this.heartMesh = null;
    this.icicleMesh = null;
    this.fairyPoints = null;
    this.fairyGeo = null;

    this.items = []; // { kind: 'ball'|'heart'|'icicle', slot, basePos, heightNorm, baseScale, phase, jiggleAmp, jiggleAge, color }
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._worldPos = new THREE.Vector3();
    this._proj = new THREE.Vector3();

    this.rebuild(styleId);
  }

  _clearMeshes() {
    for (const m of [this.ballMesh, this.heartMesh, this.icicleMesh, this.fairyPoints]) {
      if (m) this.group.remove(m);
    }
    this.fairyGeo?.dispose();
    this.ballMesh = null;
    this.heartMesh = null;
    this.icicleMesh = null;
    this.fairyPoints = null;
    this.fairyGeo = null;
    this.items = [];
  }

  rebuild(styleId = 'couture') {
    this._clearMeshes();
    const cfg = TREE_STYLES[styleId] || TREE_STYLES.couture;
    this.styleId = cfg.id;
    const pals = getStylePalettes(cfg.id);

    const ballItems = [];
    const heartItems = [];
    const icicleItems = [];

    // 1. 按层分布 3D 宝石彩球（每层挂在立体枝杈凸峰之间，错落丰满）
    const totalTiers = cfg.tiers;
    for (let tier = 0; tier < totalTiers; tier++) {
      const tLow = (tier + 0.14) / totalTiers;
      const tMid = (tier + 0.46) / totalTiers;
      const countInTier = Math.max(4, Math.round((totalTiers - tier) * 1.9 + 2));

      for (let k = 0; k < countInTier; k++) {
        const a = (k / countInTier) * TAU + tier * 0.55;
        const t = k % 2 === 0 ? tLow : tMid;
        if (t > 0.93) continue;
        const r = treeBranchRadius(t, a, cfg.id) * 0.96;
        const y = BOTTOM + (HEIGHT - BOTTOM) * t;
        const col = pals.balls[(tier * 3 + k) % pals.balls.length];
        const scale = (0.76 + (1 - t) * 0.36) * (k % 3 === 0 ? 1.15 : 0.92);
        ballItems.push({
          kind: 'ball',
          basePos: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
          heightNorm: t,
          baseScale: scale,
          phase: tier * 1.3 + k * 0.9,
          jiggleAmp: 0,
          jiggleAge: 0,
          color: col,
          angle: a,
        });
      }
    }

    // 2. 在各层枝梢垂挂 3D 立体粉金小爱心 & 3D 水晶冰棱吊坠
    const heartScaleBoost = cfg.id === 'princess' ? 1.24 : cfg.id === 'crystal' ? 0.88 : 1.05;
    const icicleScaleBoost = cfg.id === 'crystal' ? 1.28 : cfg.id === 'princess' ? 0.85 : 1.05;

    for (let tier = 0; tier < totalTiers; tier++) {
      const t = (tier + 0.08) / totalTiers;
      if (t > 0.88) continue;
      const lobes = Math.min(cfg.lobes, 6);
      for (let k = 0; k < lobes; k++) {
        const a = (k / lobes) * TAU + tier * 0.42;
        const r = treeBranchRadius(t, a, cfg.id) * 1.02;
        const y = BOTTOM + (HEIGHT - BOTTOM) * t - 0.14;
        const isHeart = cfg.id === 'princess' ? (k % 3 !== 2) : cfg.id === 'crystal' ? (k % 3 === 0) : (k % 2 === 0);
        if (isHeart) {
          const col = pals.hearts[(tier + k) % pals.hearts.length];
          heartItems.push({
            kind: 'heart',
            basePos: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
            heightNorm: t,
            baseScale: (0.82 + (1 - t) * 0.25) * heartScaleBoost,
            phase: tier * 2.1 + k * 1.1,
            jiggleAmp: 0,
            jiggleAge: 0,
            color: col,
            angle: a,
          });
        } else {
          const col = pals.icicles[(tier + k) % pals.icicles.length];
          icicleItems.push({
            kind: 'icicle',
            basePos: new THREE.Vector3(Math.cos(a) * r, y - 0.12, Math.sin(a) * r),
            heightNorm: t,
            baseScale: (0.85 + (1 - t) * 0.28) * icicleScaleBoost,
            phase: tier * 1.7 + k * 1.3,
            jiggleAmp: 0,
            jiggleAge: 0,
            color: col,
            angle: a,
          });
        }
      }
    }

    const buildInstanced = (geo, mat, list) => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      mesh.frustumCulled = false;
      list.forEach((item, idx) => {
        item.slot = idx;
        this._color.setRGB(item.color[0], item.color[1], item.color[2]);
        mesh.setColorAt(idx, this._color);
        this.items.push(item);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
      return mesh;
    };

    this.ballMesh = buildInstanced(this.sphereGeo, this.ballMat, ballItems);
    this.heartMesh = buildInstanced(this.heartGeo, this.heartMat, heartItems);
    this.icicleMesh = buildInstanced(this.icicleGeo, this.icicleMat, icicleItems);

    // 3. 构建每层重力垂坠珍珠花环（Catenary）+ 呼吸闪烁精灵小灯泡（Fairy Lights）
    const positions = [];
    const colors = [];
    const sizes = [];
    const phases = [];
    const heights = [];
    const isBulbs = [];

    const pushPoint = (x, y, z, rgb, size, phase, hNorm, bulb) => {
      positions.push(x, y, z);
      colors.push(rgb[0], rgb[1], rgb[2]);
      sizes.push(size);
      phases.push(phase);
      heights.push(hNorm);
      isBulbs.push(bulb);
    };

    for (let tier = 0; tier < totalTiers; tier++) {
      const t = (tier + 0.16) / totalTiers;
      if (t > 0.94) continue;
      const yAnchor = BOTTOM + (HEIGHT - BOTTOM) * t;
      const scallops = Math.max(5, Math.min(cfg.lobes, 8));
      const sag = (0.34 + 0.24 * (1 - t));
      const samplesPerArc = 16;

      for (let s = 0; s < scallops; s++) {
        const a0 = (s / scallops) * TAU + tier * 0.42;
        const a1 = ((s + 1) / scallops) * TAU + tier * 0.42;
        for (let step = 0; step < samplesPerArc; step++) {
          const u = step / samplesPerArc;
          const a = a0 + (a1 - a0) * u;
          const r = treeBranchRadius(t, a, cfg.id) * 1.01;
          // 抛物悬链线垂弧
          const droop = 4 * u * (1 - u) * sag;
          const x = Math.cos(a) * r;
          const z = Math.sin(a) * r;
          const y = yAnchor - droop;

          // 细密珍珠流金花环链
          pushPoint(x, y, z, pals.garland, 0.13, tier * 1.5 + s + u * 6.0, t, 0);

          // 每段花环上镶嵌 3 颗呼吸精灵小灯泡
          if (step === 3 || step === 8 || step === 13) {
            const bulbCol = pals.bulbs[(tier * 5 + s * 3 + step) % pals.bulbs.length];
            pushPoint(
              x * 1.02,
              y - 0.03,
              z * 1.02,
              bulbCol,
              0.30 + (1 - t) * 0.08,
              (tier * 2.1 + s * 1.7 + step * 0.8),
              t,
              1
            );
          }
        }
      }
    }

    this.fairyGeo = new THREE.BufferGeometry();
    this.fairyGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.fairyGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
    this.fairyGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
    this.fairyGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    this.fairyGeo.setAttribute('aHeightNorm', new THREE.Float32BufferAttribute(heights, 1));
    this.fairyGeo.setAttribute('aIsBulb', new THREE.Float32BufferAttribute(isBulbs, 1));

    this.fairyPoints = new THREE.Points(this.fairyGeo, this.fairyMat);
    this.fairyPoints.frustumCulled = false;
    this.group.add(this.fairyPoints);

    this._syncInstances(0, 1, 1);
  }

  /**
   * 拨动树上某个挂件，触发弹簧阻尼摇晃与弹跳
   */
  jiggleItem(index) {
    const item = this.items[index];
    if (!item) return null;
    item.jiggleAmp = 1.0;
    item.jiggleAge = 0;
    this.group.updateMatrixWorld();
    const worldPos = item.basePos.clone().applyMatrix4(this.group.matrixWorld);
    return {
      index,
      kind: item.kind,
      color: item.color,
      worldPos,
    };
  }

  /**
   * 点击树身挂件命中检测
   */
  pickAtNDC(camera, ndcX, ndcY, viewportW, viewportH, mobile = false) {
    if (!camera || !viewportW || !viewportH || !this.group.visible) return null;
    this.group.updateMatrixWorld();
    const clickX = (ndcX * 0.5 + 0.5) * viewportW;
    const clickY = (0.5 - ndcY * 0.5) * viewportH;
    const hitRadius = mobile ? 26 : 20;

    let bestIdx = -1;
    let bestDist = hitRadius;
    let bestDepth = Infinity;

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      this._worldPos.copy(item.basePos).applyMatrix4(this.group.matrixWorld);
      const camDist = this._worldPos.distanceTo(camera.position);
      this._proj.copy(this._worldPos).project(camera);
      if (this._proj.z < -1 || this._proj.z > 1) continue;
      const sx = (this._proj.x * 0.5 + 0.5) * viewportW;
      const sy = (0.5 - this._proj.y * 0.5) * viewportH;
      const dist = Math.hypot(sx - clickX, sy - clickY);
      // 优先选择距离镜头更近（树正面）的挂件
      if (dist < bestDist && camDist < bestDepth + 4.0) {
        bestDist = dist;
        bestDepth = camDist;
        bestIdx = i;
      }
    }

    return bestIdx >= 0 ? this.jiggleItem(bestIdx) : null;
  }

  _syncInstances(dt, introProgress, visibility) {
    const front = Math.max(0, Math.min(1, (introProgress - 0.14) / 0.66));
    const dummy = this._dummy;

    for (const item of this.items) {
      if (item.jiggleAmp > 0.002) {
        item.jiggleAge += dt;
        item.jiggleAmp = Math.exp(-item.jiggleAge * 3.1);
        if (item.jiggleAmp < 0.004) item.jiggleAmp = 0;
      }

      const rawReveal = Math.max(0, Math.min(1, (front * 1.12 - (item.heightNorm - 0.05)) / 0.14));
      const reveal = rawReveal * rawReveal * (3 - 2 * rawReveal);
      const jiggle = item.jiggleAmp > 0 ? Math.sin(item.jiggleAge * 24.0) * item.jiggleAmp : 0;
      const bounceScale = 1 + Math.abs(jiggle) * 0.24;
      const finalScale = item.baseScale * reveal * visibility * bounceScale;

      const gentleSway = Math.sin(this.elapsed * 1.85 + item.phase) * 0.08 + jiggle * 0.42;
      dummy.position.copy(item.basePos);
      dummy.position.y += Math.abs(jiggle) * 0.09;

      if (item.kind === 'heart') {
        dummy.rotation.set(gentleSway * 0.6, -item.angle + Math.PI * 0.5 + this.elapsed * 0.45, gentleSway);
      } else if (item.kind === 'icicle') {
        dummy.rotation.set(gentleSway * 0.5, this.elapsed * 0.7 + item.phase, gentleSway * 0.7);
      } else {
        dummy.rotation.set(gentleSway * 0.4, item.phase + this.elapsed * 0.25, gentleSway * 0.6);
      }

      dummy.scale.setScalar(Math.max(0.0001, finalScale));
      dummy.updateMatrix();

      if (item.kind === 'ball') this.ballMesh.setMatrixAt(item.slot, dummy.matrix);
      else if (item.kind === 'heart') this.heartMesh.setMatrixAt(item.slot, dummy.matrix);
      else this.icicleMesh.setMatrixAt(item.slot, dummy.matrix);
    }

    if (this.ballMesh) this.ballMesh.instanceMatrix.needsUpdate = true;
    if (this.heartMesh) this.heartMesh.instanceMatrix.needsUpdate = true;
    if (this.icicleMesh) this.icicleMesh.instanceMatrix.needsUpdate = true;
  }

  update(dt, elapsed, pixelScale, introProgress, hideFactor = 0) {
    this.elapsed = elapsed;
    const visibility = Math.max(0, Math.min(1, 1 - hideFactor * 1.45));
    this.group.visible = visibility > 0.01 && introProgress > 0.14;
    if (!this.group.visible) return;

    // 严格锁步树身旋转方向与速度（与 TreeParticles GLSL rot2 同向），挂件牢牢紧贴松枝
    this.group.rotation.y = elapsed * TREE_SPIN;

    this.ballMat.uniforms.u_opacity.value = 0.96 * visibility;
    this.heartMat.uniforms.u_opacity.value = 0.96 * visibility;
    this.icicleMat.uniforms.u_opacity.value = 0.90 * visibility;

    this.fairyUniforms.u_time.value = elapsed;
    this.fairyUniforms.u_pixelScale.value = pixelScale;
    this.fairyUniforms.u_intro.value = introProgress;
    this.fairyUniforms.u_visibility.value = visibility;

    this._syncInstances(dt, introProgress, visibility);
  }

  dispose() {
    this._clearMeshes();
    this.sphereGeo.dispose();
    this.heartGeo.dispose();
    this.icicleGeo.dispose();
    this.ballMat.dispose();
    this.heartMat.dispose();
    this.icicleMat.dispose();
    this.fairyMat.dispose();
  }
}
