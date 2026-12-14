import * as THREE from 'three';

const BOX_STYLES = [
  { body: [0.62, 0.16, 0.38], ribbon: [1.55, 1.18, 0.56] }, // 玫瑰丝绒 + 香槟金丝带
  { body: [0.66, 0.38, 0.14], ribbon: [1.65, 1.48, 1.25] }, // 琥珀暖金 + 珍珠白丝带
  { body: [0.36, 0.18, 0.68], ribbon: [1.58, 0.98, 1.38] }, // 紫罗兰星钻 + 樱花粉丝带
  { body: [0.68, 0.15, 0.24], ribbon: [1.62, 1.22, 0.52] }, // 绯红丝绒 + 暖金丝带
  { body: [0.18, 0.44, 0.68], ribbon: [1.45, 1.42, 1.65] }, // 冰晶星蓝 + 月光银丝带
];

const GIFT_VS = /* glsl */ `
out vec3 vNormalView;
out vec3 vViewPos;
void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const GIFT_FS = /* glsl */ `
uniform vec3 u_color;
uniform float u_opacity;
uniform float u_rimBoost;
in vec3 vNormalView;
in vec3 vViewPos;
out vec4 fragColor;
void main() {
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewPos);
  vec3 L = normalize(vec3(0.45, 0.82, 0.65));
  float diff = 0.52 + 0.48 * max(dot(N, L), 0.0);
  float rim = pow(1.0 - abs(dot(N, V)), 2.2);
  vec3 col = u_color * diff + (u_color * 0.85 + vec3(0.32, 0.26, 0.22)) * rim * u_rimBoost;
  fragColor = vec4(col, u_opacity);
}
`;

function makeGiftMaterial(rgb, rimBoost) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      u_color: { value: new THREE.Vector3(...rgb) },
      u_opacity: { value: 0.92 },
      u_rimBoost: { value: rimBoost },
    },
    vertexShader: GIFT_VS,
    fragmentShader: GIFT_FS,
    transparent: true,
    depthWrite: true,
  });
}

export class GiftBoxOrnaments {
  constructor(options = {}) {
    this.onOpenBurst = options.onOpenBurst || (() => {});
    this.group = new THREE.Group();
    this.boxes = [];
    this.elapsed = 0;
    this.hoveredIndex = -1;
    this._proj = new THREE.Vector3();

    this._baseGeo = new THREE.BoxGeometry(0.76, 0.58, 0.76);
    this._lidGeo = new THREE.BoxGeometry(0.84, 0.18, 0.84);
    this._ribbonA = new THREE.BoxGeometry(0.80, 0.60, 0.14);
    this._ribbonB = new THREE.BoxGeometry(0.14, 0.60, 0.80);
    this._lidRibbonA = new THREE.BoxGeometry(0.86, 0.20, 0.14);
    this._lidRibbonB = new THREE.BoxGeometry(0.14, 0.20, 0.86);
    this._bowGeo = new THREE.TorusGeometry(0.14, 0.042, 8, 18);

    this._buildBoxes();
  }

  _buildBoxes() {
    const count = BOX_STYLES.length;
    for (let i = 0; i < count; i++) {
      const style = BOX_STYLES[i];
      const angle = (i / count) * Math.PI * 2 + 0.38;
      const radius = 4.95 + (i % 2) * 0.55;
      const baseY = 0.88 + (i % 3) * 0.16;

      const root = new THREE.Group();
      root.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);

      const bodyMat = makeGiftMaterial(style.body, 0.55);
      const ribbonMat = makeGiftMaterial(style.ribbon, 0.95);

      const baseMesh = new THREE.Mesh(this._baseGeo, bodyMat);
      const ribA = new THREE.Mesh(this._ribbonA, ribbonMat);
      const ribB = new THREE.Mesh(this._ribbonB, ribbonMat);
      root.add(baseMesh, ribA, ribB);

      const lidGroup = new THREE.Group();
      lidGroup.position.set(0, 0.36, 0);
      const lidMesh = new THREE.Mesh(this._lidGeo, bodyMat);
      const lRibA = new THREE.Mesh(this._lidRibbonA, ribbonMat);
      const lRibB = new THREE.Mesh(this._lidRibbonB, ribbonMat);
      const bowL = new THREE.Mesh(this._bowGeo, ribbonMat);
      bowL.position.set(-0.11, 0.15, 0);
      bowL.rotation.set(0.3, 0.4, 0.45);
      const bowR = new THREE.Mesh(this._bowGeo, ribbonMat);
      bowR.position.set(0.11, 0.15, 0);
      bowR.rotation.set(0.3, -0.4, -0.45);
      lidGroup.add(lidMesh, lRibA, lRibB, bowL, bowR);
      root.add(lidGroup);

      this.group.add(root);
      this.boxes.push({
        index: i,
        angle,
        radius,
        baseY,
        phase: i * 1.37,
        root,
        lidGroup,
        bodyMat,
        ribbonMat,
        state: 'idle', // 'idle' | 'opening' | 'cooldown'
        timer: 0,
        burstEmitted: false,
      });
    }
  }

  /**
   * 屏幕点击命中 3D 盲盒礼盒
   */
  pickAtNDC(camera, ndcX, ndcY, viewportW, viewportH, mobile = false) {
    if (!camera || !viewportW || !viewportH || !this.group.visible) return -1;
    const clickX = (ndcX * 0.5 + 0.5) * viewportW;
    const clickY = (0.5 - ndcY * 0.5) * viewportH;
    const maxRadius = mobile ? 46 : 36;

    let bestIdx = -1;
    let bestDist = maxRadius;

    for (const box of this.boxes) {
      if (box.state !== 'idle' || !box.root.visible) continue;
      this._proj.copy(box.root.position).project(camera);
      if (this._proj.z < -1 || this._proj.z > 1) continue;
      const sx = (this._proj.x * 0.5 + 0.5) * viewportW;
      const sy = (0.5 - this._proj.y * 0.5) * viewportH;
      const dist = Math.hypot(sx - clickX, sy - clickY);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = box.index;
      }
    }
    return bestIdx;
  }

  setHoverAtNDC(camera, ndcX, ndcY, viewportW, viewportH) {
    this.hoveredIndex = this.pickAtNDC(camera, ndcX, ndcY, viewportW, viewportH, false);
    return this.hoveredIndex;
  }

  openBox(index = -1) {
    let target = index >= 0 ? this.boxes[index] : this.boxes.find((b) => b.state === 'idle');
    if (!target || target.state !== 'idle') {
      target = this.boxes.find((b) => b.state === 'idle') || this.boxes[0];
    }
    if (!target) return null;
    target.state = 'opening';
    target.timer = 0;
    target.burstEmitted = false;
    return { index: target.index, worldPos: target.root.position.clone() };
  }

  update(dt, introProgress, hideFactor = 0) {
    this.elapsed += dt;
    const reveal = Math.max(0, Math.min(1, (introProgress - 0.62) / 0.38)) * (1 - Math.max(0, Math.min(1, hideFactor)));
    this.group.visible = reveal > 0.01;
    if (!this.group.visible) return;

    for (const box of this.boxes) {
      box.angle += dt * 0.065;
      const bob = Math.sin(this.elapsed * 1.75 + box.phase) * 0.14;
      const bx = Math.cos(box.angle) * box.radius;
      const bz = Math.sin(box.angle) * box.radius;
      const by = box.baseY + bob;

      if (box.state === 'idle') {
        box.root.visible = true;
        box.root.position.set(bx, by, bz);
        box.root.rotation.set(0, this.elapsed * 0.55 + box.phase, 0);
        const hoverScale = this.hoveredIndex === box.index ? 1.18 : 1.0;
        const s = reveal * hoverScale;
        box.root.scale.setScalar(s);
        box.lidGroup.position.set(0, 0.36, 0);
        box.lidGroup.rotation.set(0, 0, 0);
        box.bodyMat.uniforms.u_opacity.value = 0.92 * reveal;
        box.ribbonMat.uniforms.u_opacity.value = 0.98 * reveal;
        box.bodyMat.uniforms.u_rimBoost.value = this.hoveredIndex === box.index ? 1.15 : 0.55;
      } else if (box.state === 'opening') {
        box.timer += dt;
        const t = box.timer;
        if (t < 0.32) {
          // 欢快震动蓄力
          const shake = Math.sin(t * 58) * 0.14;
          const swell = 1 + (t / 0.32) * 0.24;
          box.root.position.set(bx + shake * 0.35, by + (t / 0.32) * 0.28, bz);
          box.root.rotation.set(shake, this.elapsed * 2.4, -shake);
          box.root.scale.setScalar(reveal * swell);
          box.lidGroup.position.set(0, 0.36 + (t / 0.32) * 0.08, 0);
        } else {
          // 盖子弹飞并触发开箱星爆
          if (!box.burstEmitted) {
            box.burstEmitted = true;
            this.onOpenBurst(box.root.position.clone(), box.index);
          }
          const popP = Math.min(1, (t - 0.32) / 0.42);
          const fade = 1 - popP;
          box.lidGroup.position.set(popP * 0.55, 0.44 + popP * 2.1, 0);
          box.lidGroup.rotation.set(popP * 2.4, popP * 1.8, popP * 2.1);
          box.root.scale.setScalar(Math.max(0.01, reveal * (1.24 - popP * 0.9)));
          box.bodyMat.uniforms.u_opacity.value = 0.92 * fade * reveal;
          box.ribbonMat.uniforms.u_opacity.value = 0.98 * fade * reveal;

          if (popP >= 1) {
            box.state = 'cooldown';
            box.timer = 0;
            box.root.visible = false;
          }
        }
      } else if (box.state === 'cooldown') {
        box.timer += dt;
        if (box.timer >= 3.2) {
          box.state = 'idle';
          box.timer = 0;
          box.root.visible = true;
        }
      }
    }
  }

  dispose() {
    this._baseGeo.dispose();
    this._lidGeo.dispose();
    this._ribbonA.dispose();
    this._ribbonB.dispose();
    this._lidRibbonA.dispose();
    this._lidRibbonB.dispose();
    this._bowGeo.dispose();
    for (const box of this.boxes) {
      box.bodyMat.dispose();
      box.ribbonMat.dispose();
    }
    this.boxes = [];
  }
}
