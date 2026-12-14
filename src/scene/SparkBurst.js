import * as THREE from 'three';

const POOL_SIZE = 1500;

const BURST_VS = /* glsl */ `
uniform float u_pixelScale;

attribute vec3 aColor;
attribute float aSize;
attribute float aLife;

out vec3 v_color;
out float v_life;

void main() {
  v_color = aColor;
  v_life = aLife;
  if (aLife <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;
  float sz = aSize * u_pixelScale / max(clip.w, 0.1);
  gl_PointSize = clamp(sz * (0.4 + 0.8 * sin(aLife * 3.14159)), 0.0, 44.0);
}
`;

const BURST_FS = /* glsl */ `
in vec3 v_color;
in float v_life;

out vec4 fragColor;

void main() {
  if (v_life <= 0.001) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;

  float rays = exp(-abs(p.x) * 20.0) * exp(-abs(p.y) * 2.5)
             + exp(-abs(p.y) * 20.0) * exp(-abs(p.x) * 2.5);
  float glow = 1.05 * exp(-rr * 18.0) + 0.24 * rays;
  float fade = pow(v_life, 0.75);

  fragColor = vec4(v_color * glow * fade, 1.0);
}
`;

export class SparkBurst {
  constructor() {
    this.positions = new Float32Array(POOL_SIZE * 3);
    this.velocities = new Float32Array(POOL_SIZE * 3);
    this.colors = new Float32Array(POOL_SIZE * 3);
    this.sizes = new Float32Array(POOL_SIZE);
    this.ages = new Float32Array(POOL_SIZE);
    this.maxAges = new Float32Array(POOL_SIZE);
    this.lives = new Float32Array(POOL_SIZE);
    this.drags = new Float32Array(POOL_SIZE);
    this.gravities = new Float32Array(POOL_SIZE);
    this.cursor = 0;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aLife', new THREE.BufferAttribute(this.lives, 1));

    this.uniforms = {
      u_pixelScale: { value: 500 },
    };

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: BURST_VS,
      fragmentShader: BURST_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;

    this._camRight = new THREE.Vector3();
    this._camUp = new THREE.Vector3();
    this._camForward = new THREE.Vector3();
  }

  _markDirty() {
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aLife.needsUpdate = true;
  }

  _emitParticle(px, py, pz, vx, vy, vz, color, size, maxAge, drag = 2.1, gravity = 0.75) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % POOL_SIZE;
    const i3 = idx * 3;
    this.positions[i3] = px;
    this.positions[i3 + 1] = py;
    this.positions[i3 + 2] = pz;

    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;

    this.colors[i3] = color[0];
    this.colors[i3 + 1] = color[1];
    this.colors[i3 + 2] = color[2];

    this.sizes[idx] = size;
    this.ages[idx] = 0;
    this.maxAges[idx] = maxAge;
    this.lives[idx] = 1.0;
    this.drags[idx] = drag;
    this.gravities[idx] = gravity;
  }

  _cameraBasis(camera) {
    if (camera?.matrixWorld) {
      this._camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      this._camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
      this._camForward.setFromMatrixColumn(camera.matrixWorld, 2).normalize();
    } else {
      this._camRight.set(1, 0, 0);
      this._camUp.set(0, 1, 0);
      this._camForward.set(0, 0, 1);
    }
  }

  trigger(worldPos, sparkColors) {
    const count = 90;
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.6 + Math.random() * 4.2;
      this._emitParticle(
        worldPos.x + (Math.random() - 0.5) * 0.25,
        worldPos.y + (Math.random() - 0.5) * 0.25,
        worldPos.z + (Math.random() - 0.5) * 0.25,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed * 0.85 + 0.85,
        Math.sin(phi) * Math.sin(theta) * speed,
        sparkColors[i % sparkColors.length],
        0.20 + Math.random() * 0.34,
        0.75 + Math.random() * 0.85,
        2.1,
        0.75
      );
    }
    this._markDirty();
  }

  /**
   * 轻点画布时的细腻星屑微闪（克制优雅，衬托星光蝴蝶/花瓣/星座主视觉）
   */
  triggerGentleMist(worldPos, sparkColors, count = 26) {
    const palette = sparkColors?.length ? sparkColors : [[3.6, 2.4, 3.0], [3.8, 3.0, 1.6], [4.0, 3.7, 3.5]];
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.55 + Math.random() * 1.65;
      this._emitParticle(
        worldPos.x + (Math.random() - 0.5) * 0.22,
        worldPos.y + (Math.random() - 0.5) * 0.22,
        worldPos.z + (Math.random() - 0.5) * 0.22,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed * 0.65 + 0.55,
        Math.sin(phi) * Math.sin(theta) * speed,
        palette[i % palette.length],
        0.13 + Math.random() * 0.19,
        0.75 + Math.random() * 0.72,
        2.4,
        0.22
      );
    }
    this._markDirty();
  }

  /**
   * 3D 心形粒子星爆（面向相机展开，支持单层轻点星爆与双层粉金大礼花）
   */
  triggerHeart(worldPos, camera, sparkColors, scale = 1.0, doubleLayer = false) {
    this._cameraBasis(camera);
    const r = this._camRight;
    const u = this._camUp;
    const f = this._camForward;

    const palette = sparkColors?.length
      ? sparkColors
      : [
          [4.2, 2.3, 3.1],
          [4.1, 3.1, 1.6],
          [4.4, 4.0, 3.8],
        ];
    const roseGold = [4.4, 2.25, 3.15];
    const warmGold = [4.3, 3.25, 1.55];

    const emitHeartRing = (count, ringScale, colorOverride, sizeMul, lifeBonus) => {
      for (let i = 0; i < count; i++) {
        const t = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.04;
        const sinT = Math.sin(t);
        const hx = Math.pow(sinT, 3);
        const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.14;
        const speed = (3.4 + (Math.random() - 0.5) * 0.55) * ringScale;
        const depthSpeed = (Math.random() - 0.5) * 1.15 * ringScale;

        const vx = r.x * hx * speed + u.x * hy * speed + f.x * depthSpeed;
        const vy = r.y * hx * speed + u.y * hy * speed + f.y * depthSpeed + 0.45;
        const vz = r.z * hx * speed + u.z * hy * speed + f.z * depthSpeed;

        const col = colorOverride || palette[i % palette.length];
        this._emitParticle(
          worldPos.x + (Math.random() - 0.5) * 0.14,
          worldPos.y + (Math.random() - 0.5) * 0.14,
          worldPos.z + (Math.random() - 0.5) * 0.14,
          vx,
          vy,
          vz,
          col,
          (0.22 + Math.random() * 0.28) * sizeMul,
          0.95 + Math.random() * 0.72 + lifeBonus,
          1.78,
          0.56
        );
      }
    };

    emitHeartRing(doubleLayer ? 128 : 92, scale, doubleLayer ? roseGold : null, doubleLayer ? 1.12 : 1.0, doubleLayer ? 0.35 : 0.05);

    if (doubleLayer) {
      // 内层香槟金小爱心 + 四散星尘碎钻
      emitHeartRing(76, scale * 0.58, warmGold, 0.96, 0.22);
      for (let i = 0; i < 64; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = (1.6 + Math.random() * 4.6) * scale;
        this._emitParticle(
          worldPos.x + (Math.random() - 0.5) * 0.22,
          worldPos.y + (Math.random() - 0.5) * 0.22,
          worldPos.z + (Math.random() - 0.5) * 0.22,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed * 0.88 + 0.7,
          Math.sin(phi) * Math.sin(theta) * speed,
          palette[i % palette.length],
          0.18 + Math.random() * 0.30,
          0.9 + Math.random() * 0.95,
          1.95,
          0.68
        );
      }
    }

    this._markDirty();
  }

  /**
   * 长按蓄力旋涡粒子：从四周轻盈旋转吸入指尖光核
   */
  triggerChargeSwirl(worldPos, camera, sparkColors, chargeProgress = 0.5) {
    this._cameraBasis(camera);
    const r = this._camRight;
    const u = this._camUp;
    const f = this._camForward;
    const palette = sparkColors?.length ? sparkColors : [[4.2, 2.5, 3.2], [4.1, 3.2, 1.6]];

    const count = 4 + Math.floor(chargeProgress * 6);
    const radius = 1.6 + (1 - chargeProgress) * 1.6;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rad = radius * (0.7 + Math.random() * 0.55);
      const depth = (Math.random() - 0.5) * 0.6;

      const ox = r.x * ca * rad + u.x * sa * rad + f.x * depth;
      const oy = r.y * ca * rad + u.y * sa * rad + f.y * depth;
      const oz = r.z * ca * rad + u.z * sa * rad + f.z * depth;

      // 向心吸聚 + 切线旋涡速度
      const pull = 2.4 + chargeProgress * 2.2;
      const swirl = 1.8 + chargeProgress * 1.4;
      const tx = -r.x * sa + u.x * ca;
      const ty = -r.y * sa + u.y * ca;
      const tz = -r.z * sa + u.z * ca;

      const invRad = 1 / Math.max(rad, 0.25);
      this._emitParticle(
        worldPos.x + ox,
        worldPos.y + oy,
        worldPos.z + oz,
        -ox * invRad * pull + tx * swirl,
        -oy * invRad * pull + ty * swirl,
        -oz * invRad * pull + tz * swirl,
        palette[i % palette.length],
        0.16 + Math.random() * 0.20 + chargeProgress * 0.08,
        0.42 + Math.random() * 0.24,
        0.9,
        0
      );
    }
    this._markDirty();
  }

  update(dt, pixelScale) {
    this.uniforms.u_pixelScale.value = pixelScale;
    let dirty = false;

    for (let i = 0; i < POOL_SIZE; i++) {
      if (this.lives[i] <= 0) continue;
      dirty = true;
      this.ages[i] += dt;
      const progress = this.ages[i] / this.maxAges[i];
      if (progress >= 1) {
        this.lives[i] = 0;
        continue;
      }
      this.lives[i] = 1.0 - progress;

      const i3 = i * 3;
      const drag = Math.exp(-dt * (this.drags[i] || 2.1));
      this.velocities[i3] *= drag;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * drag - this.gravities[i] * dt;
      this.velocities[i3 + 2] *= drag;

      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;
    }

    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.aLife.needsUpdate = true;
    }
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
