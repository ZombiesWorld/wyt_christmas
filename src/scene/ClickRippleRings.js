import * as THREE from 'three';

const RING_POOL = 10;

const RIPPLE_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RIPPLE_FS = /* glsl */ `
uniform float u_progress;
uniform float u_seed;
uniform vec3 u_color;
uniform vec3 u_accent;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float t = clamp(u_progress, 0.0, 1.0);
  float easeOut = 1.0 - pow(1.0 - t, 3.6);
  float fade = smoothstep(0.0, 0.10, t) * pow(1.0 - t, 1.45);

  // 1. 外环纤细流金光圈（轻盈舒展）
  float outerR = mix(0.10, 0.88, easeOut);
  float outerRing = exp(-pow((r - outerR) * 34.0, 2.0)) * 0.92
                  + exp(-pow((r - outerR) * 11.0, 2.0)) * 0.22;

  // 2. 内环延迟展开的旋转星轨（镶嵌 12 颗微光星点）
  float tIn = clamp((t - 0.09) / 0.91, 0.0, 1.0);
  float easeIn = 1.0 - pow(1.0 - tIn, 3.0);
  float innerR = mix(0.05, 0.62, easeIn);
  float ang = atan(p.y, p.x);
  float dots = pow(0.5 + 0.5 * cos(ang * 12.0 - t * 4.8 + u_seed * 6.0), 12.0);
  float innerLine = exp(-pow((r - innerR) * 40.0, 2.0)) * (0.38 + 0.85 * dots) * step(0.001, tIn);

  // 3. 中心一瞬绽放的四芒星光印
  float starFade = (1.0 - smoothstep(0.08, 0.42, t)) * smoothstep(0.0, 0.06, t);
  float c = cos(t * 1.4 + u_seed);
  float s = sin(t * 1.4 + u_seed);
  vec2 q = mat2(c, -s, s, c) * p;
  float starRay = (exp(-abs(q.x) * 28.0) * exp(-abs(q.y) * 4.2)
                 + exp(-abs(q.y) * 28.0) * exp(-abs(q.x) * 4.2)) * starFade;
  float centerCore = exp(-r * r * 36.0) * starFade * 0.85;

  vec3 col = u_color * outerRing
           + u_accent * innerLine
           + vec3(1.0, 0.96, 0.92) * (starRay * 1.15 + centerCore + outerRing * 0.25);

  fragColor = vec4(col * fade * 0.82, 1.0);
}
`;

export class ClickRippleRings {
  constructor() {
    this.group = new THREE.Group();
    this.sharedGeo = new THREE.PlaneGeometry(1, 1);
    this.rings = Array.from({ length: RING_POOL }, (_, idx) => {
      const uniforms = {
        u_progress: { value: 1 },
        u_seed: { value: idx * 1.91 + 0.4 },
        u_color: { value: new THREE.Vector3(2.35, 1.72, 1.98) },
        u_accent: { value: new THREE.Vector3(2.85, 2.25, 1.25) },
      };
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: RIPPLE_VS,
        fragmentShader: RIPPLE_FS,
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
        duration: 1.15,
        maxScale: 3.1,
        mesh,
        material,
        uniforms,
      };
    });
    this.cursor = 0;
  }

  trigger(worldPos, scale = 3.1, colorVec = null, accentVec = null) {
    const slot = this.rings[this.cursor];
    this.cursor = (this.cursor + 1) % RING_POOL;

    slot.active = true;
    slot.age = 0;
    slot.duration = 1.08 + Math.random() * 0.22;
    slot.maxScale = scale;
    slot.mesh.position.copy(worldPos);
    slot.mesh.scale.setScalar(scale);
    slot.mesh.visible = true;
    slot.uniforms.u_progress.value = 0;
    if (colorVec) slot.uniforms.u_color.value.copy(colorVec).multiplyScalar(0.85);
    if (accentVec) slot.uniforms.u_accent.value.copy(accentVec).multiplyScalar(0.75);
    return slot;
  }

  update(dt, camera, suppress = false) {
    this.group.visible = !suppress;
    if (suppress) return;

    for (const r of this.rings) {
      if (!r.active) continue;
      r.age += dt;
      const p = r.age / r.duration;
      if (p >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      r.uniforms.u_progress.value = p;
      if (camera) {
        r.mesh.quaternion.copy(camera.quaternion);
      }
    }
  }

  dispose() {
    this.sharedGeo.dispose();
    for (const r of this.rings) {
      r.material.dispose();
    }
  }
}
