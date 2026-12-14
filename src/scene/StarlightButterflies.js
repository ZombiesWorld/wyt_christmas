import * as THREE from 'three';

const BUTTERFLY_POOL = 28;

const BUTTERFLY_VS = /* glsl */ `
uniform float u_flapPhase;
uniform float u_flapAmp;

out vec2 vUv;

void main() {
  vUv = uv;
  vec3 p = position;
  // 沿身体中轴 (x = 0) 真实双翼折叠振翅，翼尖略带柔顺延迟弯曲
  float dist = abs(p.x);
  float side = sign(p.x);
  float wingSpan = clamp(dist / 0.56, 0.0, 1.0);
  float angle = sin(u_flapPhase - wingSpan * 0.45) * u_flapAmp;
  float c = cos(angle);
  float s = sin(angle);
  p.x = side * (dist * c);
  p.y += dist * s * 0.92;
  // 轻微拱起自然弧度
  p.z += (1.0 - wingSpan) * 0.04;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const BUTTERFLY_FS = /* glsl */ `
uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform float u_opacity;
uniform float u_time;
uniform float u_seed;

in vec2 vUv;
out vec4 fragColor;

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

void main() {
  // 对称单侧坐标：ax ∈ [0, 1]（0 为蝶身中轴，1 为翼尖），y ∈ [-1, 1]（+1 为前翅顶，-1 为后翅尾）
  float ax = abs(vUv.x - 0.5) * 2.0;
  float y = vUv.y * 2.0 - 1.0;

  // 纤细发光蝶身
  float body = smoothstep(0.075, 0.02, ax) * smoothstep(0.72, 0.18, abs(y + 0.04));

  // 前翅（优雅斜展大翅）
  vec2 uf = vec2(ax - 0.48, y - 0.25);
  float ca = cos(-0.42);
  float sa = sin(-0.42);
  vec2 rf = mat2(ca, -sa, sa, ca) * uf;
  float foreWing = length(vec2(rf.x / 0.54, rf.y / 0.34)) - 1.0;

  // 后翅（柔美圆润下翼）
  vec2 uh = vec2(ax - 0.34, y + 0.36);
  float cb = cos(0.32);
  float sb = sin(0.32);
  vec2 rh = mat2(cb, -sb, sb, cb) * uh;
  float hindWing = length(vec2(rh.x / 0.36, rh.y / 0.29)) - 1.0;

  float wingSd = smin(foreWing, hindWing, 0.16);
  float wingMask = (1.0 - smoothstep(-0.04, 0.06, wingSd)) * smoothstep(0.015, 0.07, ax);
  if (wingMask <= 0.005 && body <= 0.005) discard;

  // 羽翼流光渐变 + 精致荧光脉络 + 蝶翼流金镶边
  float edgeRim = exp(-abs(wingSd) * 18.0) * wingMask;
  float veinAng = atan(y - 0.06, max(ax, 0.001));
  float veins = pow(0.5 + 0.5 * cos(veinAng * 9.0 + ax * 4.0), 10.0) * wingMask * 0.45;
  float shimmer = 0.84 + 0.16 * sin(u_time * 7.5 + ax * 9.0 + u_seed * 11.0);
  float spot = exp(-dot(vec2(ax - 0.62, y - 0.32), vec2(ax - 0.62, y - 0.32)) * 28.0) * wingMask;

  vec3 wingCol = mix(u_colorA, u_colorB, clamp(ax * 0.85 + y * 0.25 + 0.2, 0.0, 1.0));
  vec3 col = wingCol * (wingMask * 0.52 + veins + edgeRim * 0.95) * shimmer
           + vec3(1.0, 0.96, 0.92) * (body * 1.25 + edgeRim * 0.42 + spot * 0.72);

  float alpha = clamp((wingMask * 0.85 + body) * u_opacity, 0.0, 1.0);
  fragColor = vec4(col * u_opacity, alpha);
}
`;

export class StarlightButterflies {
  constructor(options = {}) {
    this.onWingDust = options.onWingDust || (() => {});
    this.group = new THREE.Group();
    this.sharedGeo = new THREE.PlaneGeometry(1.12, 0.88, 10, 2);

    this.butterflies = Array.from({ length: BUTTERFLY_POOL }, (_, idx) => {
      const uniforms = {
        u_flapPhase: { value: idx * 1.3 },
        u_flapAmp: { value: 0.92 },
        u_colorA: { value: new THREE.Vector3(2.55, 1.28, 2.02) },
        u_colorB: { value: new THREE.Vector3(3.15, 2.48, 1.48) },
        u_opacity: { value: 0 },
        u_time: { value: 0 },
        u_seed: { value: idx * 2.13 + 0.7 },
      };
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: BUTTERFLY_VS,
        fragmentShader: BUTTERFLY_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.sharedGeo, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);

      return {
        active: false,
        age: 0,
        duration: 4.0,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        orbitAngle: 0,
        orbitRadius: 3.5,
        orbitSpeed: 1.0,
        riseSpeed: 0.85,
        flapSpeed: 14.5,
        wobblePhase: 0,
        baseScale: 0.75,
        dustAccum: 0,
        mesh,
        material,
        uniforms,
      };
    });

    this.cursor = 0;
    this.elapsed = 0;
    this._target = new THREE.Vector3();
    this._toTarget = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
  }

  /**
   * 在点击点凝光孵化 2~3 只晶莹 3D 发光星光蝴蝶，振翅盘旋飞向圣诞树/大爱心
   */
  spawn(worldPos, count = 3, colorA = null, colorB = null) {
    const n = Math.max(1, Math.min(6, count));
    for (let i = 0; i < n; i++) {
      const b = this.butterflies[this.cursor];
      this.cursor = (this.cursor + 1) % BUTTERFLY_POOL;

      const spreadAng = (i / n) * Math.PI * 2 + Math.random() * 1.1;
      const spreadSpeed = 1.65 + Math.random() * 1.45;

      b.active = true;
      b.age = 0;
      b.duration = 3.5 + Math.random() * 1.4;
      b.pos.copy(worldPos);
      b.pos.x += (Math.random() - 0.5) * 0.24;
      b.pos.y += (Math.random() - 0.5) * 0.24;
      b.pos.z += (Math.random() - 0.5) * 0.24;

      b.vel.set(
        Math.cos(spreadAng) * spreadSpeed,
        0.95 + Math.random() * 1.15,
        Math.sin(spreadAng) * spreadSpeed
      );

      b.orbitAngle = Math.atan2(b.pos.z, b.pos.x);
      b.orbitRadius = 2.4 + Math.random() * 3.2;
      b.orbitSpeed = (Math.random() < 0.5 ? -1 : 1) * (0.72 + Math.random() * 0.55);
      b.riseSpeed = 0.65 + Math.random() * 0.65;
      b.flapSpeed = 13.5 + Math.random() * 5.0;
      b.wobblePhase = Math.random() * Math.PI * 2;
      b.baseScale = 0.58 + Math.random() * 0.36;
      b.dustAccum = 0;

      // 双子座孪生配色彩蛋：第 0 只偏北河二月光冰蓝，第 1 只偏北河三温暖粉金，成双比翼飞舞
      if (i === 0) {
        b.uniforms.u_colorA.value.set(1.55, 2.45, 3.45);
        b.uniforms.u_colorB.value.set(2.85, 3.05, 3.55);
      } else if (i === 1) {
        b.uniforms.u_colorA.value.set(2.95, 1.45, 2.25);
        b.uniforms.u_colorB.value.set(3.45, 2.55, 1.48);
      } else {
        if (colorA) b.uniforms.u_colorA.value.copy(colorA);
        if (colorB) b.uniforms.u_colorB.value.copy(colorB);
      }
      b.uniforms.u_opacity.value = 0;
      b.mesh.position.copy(b.pos);
      b.mesh.scale.setScalar(0.01);
      b.mesh.visible = true;
    }
    return n;
  }

  activeCount() {
    let c = 0;
    for (const b of this.butterflies) if (b.active) c++;
    return c;
  }

  update(dt, suppress = false) {
    this.elapsed += dt;
    this.group.visible = !suppress;
    if (suppress) return;

    for (const b of this.butterflies) {
      if (!b.active) continue;
      b.age += dt;
      const p = b.age / b.duration;
      if (p >= 1) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }

      // 逐渐被圣诞树冠/大爱心温柔吸引，化作灵动螺旋盘旋
      b.orbitAngle += dt * b.orbitSpeed;
      const targetY = Math.min(10.8, b.pos.y + b.riseSpeed * 1.6);
      const rShrink = b.orbitRadius * (1 - 0.32 * p);
      this._target.set(
        Math.cos(b.orbitAngle) * rShrink,
        targetY + Math.sin(this.elapsed * 3.1 + b.wobblePhase) * 0.45,
        Math.sin(b.orbitAngle) * rShrink
      );

      this._toTarget.subVectors(this._target, b.pos);
      const steer = 1.65 * Math.min(1, b.age / 0.45);
      b.vel.addScaledVector(this._toTarget, steer * dt);
      b.vel.y += Math.sin(this.elapsed * 4.5 + b.wobblePhase) * 1.1 * dt;

      const drag = Math.exp(-dt * 1.55);
      b.vel.multiplyScalar(drag);
      b.pos.addScaledVector(b.vel, dt);

      // 朝向飞行方向并微倾展翼
      this._lookTarget.copy(b.pos).add(b.vel);
      b.mesh.position.copy(b.pos);
      b.mesh.lookAt(this._lookTarget);
      b.mesh.rotateX(Math.PI * 0.32);

      const popIn = Math.min(1, p / 0.12);
      const easeIn = 1 - Math.pow(1 - popIn, 3);
      const fadeOut = 1 - Math.max(0, (p - 0.72) / 0.28);
      const opacity = easeIn * fadeOut * fadeOut;

      b.mesh.scale.setScalar(b.baseScale * (0.35 + 0.65 * easeIn) * (0.85 + 0.15 * fadeOut));
      b.uniforms.u_flapPhase.value = b.age * b.flapSpeed + b.wobblePhase;
      b.uniforms.u_flapAmp.value = 0.78 + 0.24 * Math.sin(b.age * 3.0);
      b.uniforms.u_opacity.value = opacity * 0.96;
      b.uniforms.u_time.value = this.elapsed;

      // 飞行前期轻洒极少量星粉
      b.dustAccum += dt * (p < 0.75 ? 5.5 : 0);
      if (b.dustAccum >= 1) {
        b.dustAccum -= 1;
        this.onWingDust(b.pos);
      }
    }
  }

  dispose() {
    this.sharedGeo.dispose();
    for (const b of this.butterflies) {
      b.material.dispose();
    }
  }
}
