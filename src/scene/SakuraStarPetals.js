import * as THREE from 'three';

const PETAL_POOL = 96;

const PETAL_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  // 樱花瓣自带柔美微拱曲面，随翻转更有立体光感
  p.z += (0.25 - dot(uv - 0.5, uv - 0.5)) * 0.18;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const PETAL_FS = /* glsl */ `
uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform float u_opacity;

in vec2 vUv;
out vec4 fragColor;

void main() {
  // 樱花瓣 SDF：底部纤细花蒂 + 上方温柔心形缺口
  vec2 p = vUv * 2.0 - 1.0;
  float ax = abs(p.x);
  float y = p.y;

  // 花瓣宽窄轮廓（上宽下收）
  float widthProfile = mix(0.22, 0.78, smoothstep(-0.92, 0.38, y)) * (1.0 - 0.25 * smoothstep(0.45, 0.95, y));
  // 顶部标志性温柔“V”形缺口
  float notch = 0.86 - 0.24 * exp(-ax * 8.5);
  float dSide = ax - widthProfile;
  float dTop = y - notch;
  float dBot = -0.88 - y;
  float d = max(max(dSide, dTop), dBot);

  float mask = 1.0 - smoothstep(-0.08, 0.06, d);
  if (mask <= 0.005) discard;

  float edgeGlow = exp(-abs(d) * 14.0) * mask;
  float vein = exp(-ax * 12.0) * smoothstep(0.55, -0.75, y) * mask * 0.45;
  vec3 col = mix(u_colorA, u_colorB, smoothstep(-0.8, 0.75, y));
  vec3 outCol = col * (mask * 0.65 + edgeGlow * 0.55) + vec3(1.0, 0.95, 0.97) * (vein + edgeGlow * 0.28);

  fragColor = vec4(outCol * u_opacity, mask * u_opacity * 0.90);
}
`;

export class SakuraStarPetals {
  constructor() {
    this.group = new THREE.Group();
    this.sharedGeo = new THREE.PlaneGeometry(0.42, 0.50, 3, 3);

    this.petals = Array.from({ length: PETAL_POOL }, () => {
      const uniforms = {
        u_colorA: { value: new THREE.Vector3(2.65, 1.35, 1.95) },
        u_colorB: { value: new THREE.Vector3(3.25, 2.75, 2.95) },
        u_opacity: { value: 0 },
      };
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: PETAL_VS,
        fragmentShader: PETAL_FS,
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
        duration: 3.4,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotSpeed: new THREE.Vector3(),
        swayPhase: 0,
        swayFreq: 2.0,
        baseScale: 0.85,
        mesh,
        material,
        uniforms,
      };
    });

    this.cursor = 0;
    this.elapsed = 0;
  }

  /**
   * 点击瞬间绽放一朵由 14 片立体发光樱瓣组成的星樱，随后随风旋舞飘落
   */
  spawn(worldPos, count = 14, colorA = null, colorB = null) {
    const n = Math.max(5, Math.min(20, count));
    for (let i = 0; i < n; i++) {
      const p = this.petals[this.cursor];
      this.cursor = (this.cursor + 1) % PETAL_POOL;

      const angle = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const ring = i < 5 ? 0.85 : 1.35 + Math.random() * 0.9;
      const speed = (1.2 + Math.random() * 1.45) * ring;

      p.active = true;
      p.age = 0;
      p.duration = 2.8 + Math.random() * 1.4;
      p.pos.copy(worldPos);
      p.pos.x += Math.cos(angle) * 0.18;
      p.pos.y += Math.sin(angle) * 0.18;

      p.vel.set(
        Math.cos(angle) * speed,
        Math.sin(angle) * speed * 0.72 + 0.95,
        (Math.random() - 0.5) * speed * 0.85
      );
      p.rot.set(Math.random() * 6.28, Math.random() * 6.28, angle - Math.PI / 2);
      p.rotSpeed.set(
        (Math.random() - 0.5) * 2.8,
        (Math.random() - 0.5) * 2.8,
        (Math.random() - 0.5) * 2.4
      );
      p.swayPhase = Math.random() * Math.PI * 2;
      p.swayFreq = 1.8 + Math.random() * 1.4;
      p.baseScale = 0.65 + Math.random() * 0.55;

      if (colorA) p.uniforms.u_colorA.value.copy(colorA);
      if (colorB) p.uniforms.u_colorB.value.copy(colorB);
      p.uniforms.u_opacity.value = 0;
      p.mesh.position.copy(p.pos);
      p.mesh.visible = true;
    }
    return n;
  }

  activeCount() {
    let c = 0;
    for (const p of this.petals) if (p.active) c++;
    return c;
  }

  update(dt, suppress = false) {
    this.elapsed += dt;
    this.group.visible = !suppress;
    if (suppress) return;

    for (const p of this.petals) {
      if (!p.active) continue;
      p.age += dt;
      const t = p.age / p.duration;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      // 空气阻力 + 微风飘摇 + 轻缓下坠
      const drag = Math.exp(-dt * 1.65);
      p.vel.multiplyScalar(drag);
      p.vel.x += Math.sin(this.elapsed * p.swayFreq + p.swayPhase) * 0.68 * dt;
      p.vel.z += Math.cos(this.elapsed * p.swayFreq * 0.85 + p.swayPhase) * 0.52 * dt;
      p.vel.y -= 0.72 * dt;

      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotSpeed.x * dt;
      p.rot.y += p.rotSpeed.y * dt;
      p.rot.z += p.rotSpeed.z * dt;

      const popIn = Math.min(1, t / 0.12);
      const fadeOut = 1 - Math.max(0, (t - 0.68) / 0.32);
      const opacity = popIn * fadeOut * fadeOut;

      p.mesh.position.copy(p.pos);
      p.mesh.rotation.copy(p.rot);
      p.mesh.scale.setScalar(p.baseScale * (0.45 + 0.55 * popIn));
      p.uniforms.u_opacity.value = opacity * 0.94;
    }
  }

  dispose() {
    this.sharedGeo.dispose();
    for (const p of this.petals) {
      p.material.dispose();
    }
  }
}
