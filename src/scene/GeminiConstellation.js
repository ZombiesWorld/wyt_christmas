import * as THREE from 'three';

const CALLIGRAPHY_FONT =
  '"Long Cang", "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", serif';

/**
 * 真实双子座（Gemini · ♊）12 颗标志性主星归一化星图坐标
 * (x 偏左为 Castor 北河二双子兄，x 偏右为 Pollux 北河三双子弟，保留经典牵手并立星象轮廓)
 */
export const GEMINI_STARS = [
  // 0: 北河二 Castor（冰蓝月白主星）
  { id: 'castor', name: '北河二 · Castor', x: -0.34, y: 0.92, z: 0.16, size: 1.55, role: 'castor' },
  // 1: 北河三 Pollux（暖金琥珀主星）
  { id: 'pollux', name: '北河三 · Pollux', x: 0.36, y: 0.78, z: -0.10, size: 1.70, role: 'pollux' },
  // 2: 积薪 κ Gem（Pollux 肩侧星）
  { id: 'kappa', name: '积薪', x: 0.56, y: 0.42, z: -0.18, size: 0.76, role: 'normal' },
  // 3: 五诸侯四 τ Gem（Castor 胸前）
  { id: 'tau', name: '五诸侯四', x: -0.22, y: 0.48, z: 0.12, size: 0.84, role: 'normal' },
  // 4: 天樽二 Wasat δ Gem（Pollux 腰部，牵手枢纽）
  { id: 'wasat', name: '天樽二 · Wasat', x: 0.24, y: 0.16, z: -0.06, size: 1.06, role: 'polluxSoft' },
  // 5: 五诸侯三 Mebsuta ε Gem（Castor 腰部）
  { id: 'mebsuta', name: '五诸侯三 · Mebsuta', x: -0.44, y: 0.08, z: 0.18, size: 1.12, role: 'castorSoft' },
  // 6: 天樽三 Mekbuda ζ Gem（Pollux 膝部）
  { id: 'mekbuda', name: '天樽三 · Mekbuda', x: 0.14, y: -0.26, z: -0.08, size: 0.96, role: 'normal' },
  // 7: 井宿五 μ / 膝星（Castor 膝部）
  { id: 'nu', name: '井宿', x: -0.26, y: -0.34, z: 0.10, size: 0.86, role: 'normal' },
  // 8: 井宿三 Alhena γ Gem（双子足部最亮星）
  { id: 'alhena', name: '井宿三 · Alhena', x: 0.06, y: -0.78, z: -0.04, size: 1.28, role: 'polluxSoft' },
  // 9: 井宿四 ξ Gem（Pollux 外足）
  { id: 'xi', name: '井宿四', x: 0.44, y: -0.68, z: -0.14, size: 0.82, role: 'normal' },
  // 10: 井宿一 Tejat μ Gem（Castor 内足）
  { id: 'tejat', name: '井宿一 · Tejat', x: -0.46, y: -0.72, z: 0.14, size: 1.04, role: 'castorSoft' },
  // 11: 井宿二 Propus η Gem（Castor 外足）
  { id: 'propus', name: '井宿二 · Propus', x: -0.72, y: -0.58, z: 0.22, size: 0.90, role: 'normal' },
];

/** 经典「牵手并肩的双子」星轨连线拓扑（11 段） */
export const GEMINI_LINKS = [
  [0, 1],   // 北河二 ↔ 北河三（双子星冠连线）
  [0, 3],   // Castor 上身
  [3, 5],   // Castor 躯干
  [3, 4],   // 双子牵手桥
  [1, 4],   // Pollux 上身
  [1, 2],   // Pollux 抬臂
  [4, 6],   // Pollux 下身
  [6, 8],   // Pollux 内足 -> Alhena
  [6, 9],   // Pollux 外足
  [5, 7],   // Castor 下身
  [7, 10],  // Castor 内足 -> Tejat
  [5, 11],  // Castor 外臂/足 -> Propus
];

const STAR_NODE_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const STAR_NODE_FS = /* glsl */ `
uniform float u_time;
uniform float u_seed;
uniform float u_opacity;
uniform float u_ignite;
uniform vec3 u_color;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float rot = u_time * 0.28 + u_seed;
  float c = cos(rot);
  float s = sin(rot);
  vec2 q = mat2(c, -s, s, c) * p;

  float crossRay = exp(-abs(q.x) * 24.0) * exp(-abs(q.y) * 3.0)
                 + exp(-abs(q.y) * 24.0) * exp(-abs(q.x) * 3.0);
  float diagRay = (exp(-abs(q.x + q.y) * 24.0) * exp(-abs(q.x - q.y) * 4.2)
                 + exp(-abs(q.x - q.y) * 24.0) * exp(-abs(q.x + q.y) * 4.2)) * 0.42;
  float core = exp(-r * r * 24.0);
  float halo = exp(-r * r * 4.8) * 0.34;
  float twinkle = 0.80 + 0.20 * sin(u_time * 3.4 + u_seed * 9.0);

  float boost = 1.0 + u_ignite * 1.45;
  vec3 col = u_color * (crossRay * 0.92 + diagRay + halo + core * 0.72) * boost
           + vec3(1.0, 0.98, 0.96) * (core * 1.35 + crossRay * 0.42) * (1.0 + u_ignite * 0.85);

  fragColor = vec4(col * twinkle * u_opacity, 1.0);
}
`;

const STAR_LINK_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const STAR_LINK_FS = /* glsl */ `
uniform float u_time;
uniform float u_opacity;
uniform float u_ignite;
uniform float u_order;
uniform vec3 u_colorA;
uniform vec3 u_colorB;

in vec2 vUv;
out vec4 fragColor;

void main() {
  float along = clamp(vUv.x, 0.0, 1.0);
  float side = (vUv.y - 0.5) * 2.0;

  float core = exp(-side * side * 15.0);
  float halo = exp(-side * side * 3.2) * 0.26;
  float ends = smoothstep(0.0, 0.06, along) * smoothstep(1.0, 0.94, along);

  // 常驻轻盈星流 + 唤醒仪式时的双星光束流窜
  float gentlePulse = exp(-pow(fract(along - u_time * 0.22 + u_order * 0.17) - 0.5, 2.0) * 28.0) * 0.38;
  float ignitePulse = exp(-pow(fract(along - u_time * 1.15 + u_order * 0.11) - 0.5, 2.0) * 22.0) * u_ignite * 1.65;

  vec3 grad = mix(u_colorA, u_colorB, along);
  vec3 col = grad * (core * (0.58 + u_ignite * 0.95) + halo * (0.7 + u_ignite * 0.8))
           + vec3(1.0, 0.97, 0.94) * core * (gentlePulse + ignitePulse);

  fragColor = vec4(col * ends * u_opacity, 1.0);
}
`;

function roleToColor(role) {
  if (role === 'castor') return new THREE.Vector3(1.75, 2.65, 3.65);     // 北河二：清澈冰蓝月白
  if (role === 'castorSoft') return new THREE.Vector3(1.65, 2.25, 3.15);
  if (role === 'pollux') return new THREE.Vector3(3.45, 2.15, 1.45);     // 北河三：炽热琥珀玫瑰金
  if (role === 'polluxSoft') return new THREE.Vector3(2.85, 1.95, 1.85);
  return new THREE.Vector3(2.45, 2.18, 2.65);
}

function createCaptionTexture() {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 240, 230, 255]), 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return { canvas: null, texture: tex };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) paintCaption(ctx, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { canvas, texture };
}

function paintCaption(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '600 28px "Segoe UI", "PingFang SC", sans-serif';
  ctx.shadowColor = 'rgba(180, 215, 255, 0.85)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = 'rgba(244, 246, 255, 0.92)';
  ctx.fillText('♊  GEMINI', w * 0.5, h * 0.36);

  ctx.font = `400 28px ${CALLIGRAPHY_FONT}`;
  ctx.shadowColor = 'rgba(255, 190, 220, 0.85)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(255, 232, 216, 0.88)';
  ctx.fillText('双子座 · 王玉婷的守护星', w * 0.5, h * 0.72);
  ctx.restore();
}

export class GeminiConstellation {
  constructor(options = {}) {
    this.onIgnite = options.onIgnite || (() => {});
    this.group = new THREE.Group();
    this.starGeo = new THREE.PlaneGeometry(1, 1);

    // 悬于树后右上方深邃夜空，默认相机下 12 颗星与铭文完整落在右上黄金留白区
    this.basePos = new THREE.Vector3(-7.8, 7.6, 10.6);
    this.group.position.copy(this.basePos);
    this.scaleX = 3.8;
    this.scaleY = 3.7;
    this.scaleZ = 2.0;

    this.elapsed = 0;
    this.igniteTimer = 0;
    this.igniteDuration = 4.4;
    this.hovered = false;
    this.hoverBlend = 0;

    this._invMat = new THREE.Matrix4();
    this._camLocal = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._mid = new THREE.Vector3();
    this._view = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this._proj = new THREE.Vector3();
    this._worldTmp = new THREE.Vector3();

    this.stars = [];
    this.links = [];
    this._buildStars();
    this._buildLinks();
    this._buildCaption();
  }

  _buildStars() {
    GEMINI_STARS.forEach((def, idx) => {
      const localPos = new THREE.Vector3(def.x * this.scaleX, def.y * this.scaleY, def.z * this.scaleZ);
      const col = roleToColor(def.role);
      const uniforms = {
        u_time: { value: 0 },
        u_seed: { value: idx * 1.47 + 0.3 },
        u_opacity: { value: 0 },
        u_ignite: { value: 0 },
        u_color: { value: col },
      };
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: STAR_NODE_VS,
        fragmentShader: STAR_NODE_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.starGeo, material);
      mesh.position.copy(localPos);
      mesh.scale.setScalar(def.size * 1.05);
      mesh.frustumCulled = false;
      this.group.add(mesh);

      this.stars.push({
        index: idx,
        def,
        localPos,
        baseSize: def.size * 1.05,
        mesh,
        material,
        uniforms,
      });
    });
  }

  _buildLinks() {
    GEMINI_LINKS.forEach(([ia, ib], order) => {
      const starA = this.stars[ia];
      const starB = this.stars[ib];
      const positions = new Float32Array(12);
      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(positions, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', posAttr);
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
      geo.setIndex([0, 1, 2, 2, 1, 3]);

      const uniforms = {
        u_time: { value: 0 },
        u_opacity: { value: 0 },
        u_ignite: { value: 0 },
        u_order: { value: order },
        u_colorA: { value: starA.uniforms.u_color.value.clone().multiplyScalar(0.65) },
        u_colorB: { value: starB.uniforms.u_color.value.clone().multiplyScalar(0.65) },
      };
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: STAR_LINK_VS,
        fragmentShader: STAR_LINK_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);

      this.links.push({
        order,
        starA,
        starB,
        positions,
        posAttr,
        geo,
        mat,
        uniforms,
        mesh,
      });
    });
  }

  _buildCaption() {
    const { canvas, texture } = createCaptionTexture();
    this.captionCanvas = canvas;
    this.captionTexture = texture;
    this.captionMat = new THREE.SpriteMaterial({
      map: texture,
      color: new THREE.Color(1.05, 1.0, 1.05),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.captionSprite = new THREE.Sprite(this.captionMat);
    this.captionSprite.position.set(-0.08 * this.scaleX, -1.16 * this.scaleY, 0);
    this.captionSprite.scale.set(5.4, 1.35, 1);
    this.captionSprite.frustumCulled = false;
    this.group.add(this.captionSprite);
  }

  refreshFonts() {
    if (!this.captionCanvas) return;
    const ctx = this.captionCanvas.getContext('2d');
    if (!ctx) return;
    paintCaption(ctx, this.captionCanvas.width, this.captionCanvas.height);
    this.captionTexture.needsUpdate = true;
  }

  /**
   * 唤醒双子座守护星宿：全星逐颗点亮流光并回传 Castor 与 Pollux 的世界坐标
   */
  ignite() {
    this.igniteTimer = this.igniteDuration;
    this.group.updateMatrixWorld();
    const castorPos = this.stars[0].localPos.clone().applyMatrix4(this.group.matrixWorld);
    const polluxPos = this.stars[1].localPos.clone().applyMatrix4(this.group.matrixWorld);
    const centerPos = this.group.position.clone();
    const payload = { castorPos, polluxPos, centerPos };
    this.onIgnite(payload);
    return payload;
  }

  /** 轻微共振闪耀（例如玩家用指尖连成一座星座时） */
  pulseResonance() {
    this.igniteTimer = Math.max(this.igniteTimer, 2.2);
  }

  /**
   * 屏幕点击 / 悬停命中双子座星图任意主星或星图中心
   */
  pickAtNDC(camera, ndcX, ndcY, viewportW, viewportH, mobile = false) {
    if (!camera || !viewportW || !viewportH || !this.group.visible) return null;
    this.group.updateMatrixWorld();
    const clickX = (ndcX * 0.5 + 0.5) * viewportW;
    const clickY = (0.5 - ndcY * 0.5) * viewportH;
    const hitRadius = mobile ? 46 : 36;

    let best = null;
    let bestDist = hitRadius;
    for (const s of this.stars) {
      this._worldTmp.copy(s.localPos).applyMatrix4(this.group.matrixWorld);
      this._proj.copy(this._worldTmp).project(camera);
      if (this._proj.z < -1 || this._proj.z > 1) continue;
      const sx = (this._proj.x * 0.5 + 0.5) * viewportW;
      const sy = (0.5 - this._proj.y * 0.5) * viewportH;
      const dist = Math.hypot(sx - clickX, sy - clickY);
      if (dist < bestDist) {
        bestDist = dist;
        best = {
          star: s.def,
          worldPos: this._worldTmp.clone(),
        };
      }
    }
    return best;
  }

  setHoverAtNDC(camera, ndcX, ndcY, viewportW, viewportH) {
    this.hovered = Boolean(this.pickAtNDC(camera, ndcX, ndcY, viewportW, viewportH, false));
    return this.hovered;
  }

  _updateLinkQuad(link, width) {
    const pa = link.starA.localPos;
    const pb = link.starB.localPos;
    this._dir.subVectors(pb, pa);
    if (this._dir.lengthSq() < 1e-6) return;
    this._dir.normalize();
    this._mid.addVectors(pa, pb).multiplyScalar(0.5);
    this._view.subVectors(this._camLocal, this._mid).normalize();
    this._side.crossVectors(this._dir, this._view);
    if (this._side.lengthSq() < 1e-6) this._side.set(0, 1, 0);
    else this._side.normalize();
    this._side.multiplyScalar(width);

    const a = link.positions;
    a[0] = pa.x - this._side.x; a[1] = pa.y - this._side.y; a[2] = pa.z - this._side.z;
    a[3] = pa.x + this._side.x; a[4] = pa.y + this._side.y; a[5] = pa.z + this._side.z;
    a[6] = pb.x - this._side.x; a[7] = pb.y - this._side.y; a[8] = pb.z - this._side.z;
    a[9] = pb.x + this._side.x; a[10] = pb.y + this._side.y; a[11] = pb.z + this._side.z;
    link.posAttr.needsUpdate = true;
  }

  update(dt, camera, introProgress, portrait = false, suppress = false) {
    this.elapsed += dt;
    const show = suppress ? 0 : Math.max(0, Math.min(1, (introProgress - 0.45) / 0.55));
    this.group.visible = show > 0.01;
    if (!this.group.visible) return;

    // 竖屏手机端自动微调位置到树冠右上方，确保完整展示不被裁切
    const targetX = portrait ? -2.9 : -7.8;
    const targetY = portrait ? 9.4 : 7.6;
    const targetScale = portrait ? 0.62 : 1.0;
    this.group.position.x += (targetX - this.group.position.x) * Math.min(1, dt * 6);
    this.group.position.y += (targetY + Math.sin(this.elapsed * 0.48) * 0.22 - this.group.position.y) * Math.min(1, dt * 6);
    this.group.scale.setScalar(targetScale);

    // 水平方向始终柔和面向相机（360° 任意旋转视角下星图都完整舒展，不压扁成直线）
    if (camera) {
      const dx = camera.position.x - this.group.position.x;
      const dz = camera.position.z - this.group.position.z;
      this.group.rotation.y = Math.atan2(dx, dz) + Math.PI;
    }

    if (this.igniteTimer > 0) {
      this.igniteTimer = Math.max(0, this.igniteTimer - dt);
    }
    const igniteNorm = this.igniteTimer / this.igniteDuration;
    const igniteEnv = igniteNorm > 0
      ? Math.min(1, (1 - igniteNorm) / 0.12) * Math.pow(igniteNorm, 0.65)
      : 0;

    this.hoverBlend += ((this.hovered ? 1 : 0) - this.hoverBlend) * (1 - Math.exp(-dt * 8));
    const energy = Math.min(1.2, igniteEnv + this.hoverBlend * 0.42);

    this.group.updateMatrixWorld();
    if (camera) {
      this._invMat.copy(this.group.matrixWorld).invert();
      this._camLocal.copy(camera.position).applyMatrix4(this._invMat);
    }

    const invGroupQuat = this.group.quaternion.clone().invert();
    for (const s of this.stars) {
      // 唤醒瞬间自顶向下（从北河二/北河三开始）逐颗传递波纹点亮
      const waveDelay = s.index * 0.04;
      const localIgnite = igniteNorm > 0
        ? Math.max(0, Math.min(1, (1 - igniteNorm - waveDelay) * 4.5)) * igniteEnv
        : 0;
      const starEnergy = Math.min(1.3, localIgnite + this.hoverBlend * 0.38);

      s.uniforms.u_time.value = this.elapsed;
      s.uniforms.u_opacity.value = (0.72 + 0.28 * Math.min(1, starEnergy)) * show;
      s.uniforms.u_ignite.value = starEnergy;
      s.mesh.scale.setScalar(s.baseSize * (1 + starEnergy * 0.26));
      if (camera) {
        s.mesh.quaternion.copy(camera.quaternion).premultiply(invGroupQuat);
      }
    }

    const linkW = 0.072 + energy * 0.036;
    for (const l of this.links) {
      l.uniforms.u_time.value = this.elapsed;
      l.uniforms.u_opacity.value = (0.40 + 0.56 * Math.min(1, energy)) * show;
      l.uniforms.u_ignite.value = energy;
      this._updateLinkQuad(l, linkW);
    }

    this.captionMat.opacity = (0.46 + 0.52 * Math.min(1, energy)) * show;
  }

  dispose() {
    this.starGeo.dispose();
    for (const s of this.stars) s.material.dispose();
    for (const l of this.links) {
      l.geo.dispose();
      l.mat.dispose();
    }
    this.captionTexture.dispose();
    this.captionMat.dispose();
  }
}
