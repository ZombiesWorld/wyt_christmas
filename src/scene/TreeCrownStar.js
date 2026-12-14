import * as THREE from 'three';

const CROWN_VS = /* glsl */ `
out vec3 vNormalView;
out vec3 vViewPos;
out vec3 vLocalPos;

void main() {
  vLocalPos = position;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const CROWN_FS = /* glsl */ `
uniform vec3 u_color;
uniform float u_opacity;
uniform float u_time;

in vec3 vNormalView;
in vec3 vViewPos;
in vec3 vLocalPos;
out vec4 fragColor;

void main() {
  if (u_opacity <= 0.005) discard;
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewPos);
  vec3 L = normalize(vec3(0.35, 0.78, 0.72));
  vec3 H = normalize(L + V);

  float diff = 0.55 + 0.45 * max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 32.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.0);
  float pulse = 0.90 + 0.10 * sin(u_time * 3.2);

  vec3 col = u_color * (diff * 0.72 + fresnel * 0.52)
           + vec3(1.65, 1.52, 1.32) * (spec * 0.95 + fresnel * 0.25);
  fragColor = vec4(col * pulse, u_opacity);
}
`;

const RING_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RING_FS = /* glsl */ `
uniform vec3 u_color;
uniform float u_opacity;
uniform float u_time;
uniform float u_speed;

in vec2 vUv;
out vec4 fragColor;

void main() {
  if (u_opacity <= 0.005) discard;
  float shimmer = 0.62 + 0.38 * sin(vUv.x * 12.56637 - u_time * u_speed);
  float sparkle = pow(0.5 + 0.5 * sin(vUv.x * 25.1327 + u_time * u_speed * 1.4), 10.0) * 0.85;
  vec3 col = u_color * shimmer + vec3(1.35, 1.28, 1.15) * sparkle;
  fragColor = vec4(col * u_opacity, u_opacity);
}
`;

/**
 * 构造 3D 立体十面尖棱水晶五角星几何体（前后双棱峰 + 10 尖角切面）
 */
function createCrystalStarGeometry(outerR = 0.68, innerR = 0.29, depth = 0.22) {
  const ring = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    ring.push([Math.cos(a) * r, Math.sin(a) * r]);
  }

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  const frontPeak = [0, 0, depth];
  const backPeak = [0, 0, -depth];
  for (let i = 0; i < 10; i++) {
    const cur = [ring[i][0], ring[i][1], 0];
    const nxt = [ring[(i + 1) % 10][0], ring[(i + 1) % 10][1], 0];
    pushTri(frontPeak, cur, nxt);
    pushTri(backPeak, nxt, cur);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export class TreeCrownStar {
  constructor() {
    this.group = new THREE.Group();
    this.group.position.set(0, 9.93, 0);

    this.starGeo = createCrystalStarGeometry(0.64, 0.27, 0.22);
    this.starUniforms = {
      u_color: { value: new THREE.Vector3(2.2, 1.65, 0.85) },
      u_opacity: { value: 0 },
      u_time: { value: 0 },
    };
    this.starMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.starUniforms,
      vertexShader: CROWN_VS,
      fragmentShader: CROWN_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.starMesh = new THREE.Mesh(this.starGeo, this.starMat);
    this.starMesh.frustumCulled = false;

    // 外层倾斜旋转流金星轨环 + 内层反向交错光环
    this.outerRingGeo = new THREE.TorusGeometry(1.12, 0.022, 8, 64);
    this.innerRingGeo = new THREE.TorusGeometry(0.84, 0.017, 8, 56);

    this.outerRingUniforms = {
      u_color: { value: new THREE.Vector3(2.35, 1.85, 1.15) },
      u_opacity: { value: 0 },
      u_time: { value: 0 },
      u_speed: { value: 2.2 },
    };
    this.innerRingUniforms = {
      u_color: { value: new THREE.Vector3(1.85, 2.35, 2.85) },
      u_opacity: { value: 0 },
      u_time: { value: 0 },
      u_speed: { value: -2.8 },
    };

    this.outerRingMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.outerRingUniforms,
      vertexShader: RING_VS,
      fragmentShader: RING_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.innerRingMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.innerRingUniforms,
      vertexShader: RING_VS,
      fragmentShader: RING_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.outerRing = new THREE.Mesh(this.outerRingGeo, this.outerRingMat);
    this.outerRing.rotation.set(1.12, 0.25, 0.32);
    this.outerRing.frustumCulled = false;

    this.innerRing = new THREE.Mesh(this.innerRingGeo, this.innerRingMat);
    this.innerRing.rotation.set(1.22, -0.42, -0.58);
    this.innerRing.frustumCulled = false;

    this.group.add(this.starMesh, this.outerRing, this.innerRing);
  }

  update(elapsed, introProgress, hideFactor = 0, starBodyColor = null, ribbonColor = null) {
    const reveal = Math.max(0, Math.min(1, (introProgress - 0.70) / 0.24));
    const vis = reveal * reveal * (3 - 2 * reveal) * Math.max(0, Math.min(1, 1 - hideFactor * 1.8));
    this.group.visible = vis > 0.01;
    if (!this.group.visible) return;

    const pop = vis * (1 + 0.16 * Math.sin(reveal * Math.PI));
    this.starMesh.scale.setScalar(0.45 + 0.55 * pop);
    this.starMesh.rotation.y = elapsed * 0.75;
    this.starMesh.rotation.z = Math.sin(elapsed * 1.1) * 0.08;

    this.outerRing.scale.setScalar(0.55 + 0.45 * vis);
    this.outerRing.rotation.z = elapsed * 0.42;
    this.outerRing.rotation.x = 1.12 + Math.sin(elapsed * 0.65) * 0.12;

    this.innerRing.scale.setScalar(0.55 + 0.45 * vis);
    this.innerRing.rotation.z = -elapsed * 0.58;
    this.innerRing.rotation.y = -0.42 + Math.cos(elapsed * 0.72) * 0.14;

    if (starBodyColor) {
      this.starUniforms.u_color.value.copy(starBodyColor).multiplyScalar(0.65);
      this.outerRingUniforms.u_color.value.copy(starBodyColor).multiplyScalar(0.72);
    }
    if (ribbonColor) {
      this.innerRingUniforms.u_color.value.copy(ribbonColor).multiplyScalar(0.76);
    }

    this.starUniforms.u_opacity.value = vis * 0.82;
    this.starUniforms.u_time.value = elapsed;
    this.outerRingUniforms.u_opacity.value = vis * 0.72;
    this.outerRingUniforms.u_time.value = elapsed;
    this.innerRingUniforms.u_opacity.value = vis * 0.66;
    this.innerRingUniforms.u_time.value = elapsed;
  }

  dispose() {
    this.starGeo.dispose();
    this.starMat.dispose();
    this.outerRingGeo.dispose();
    this.outerRingMat.dispose();
    this.innerRingGeo.dispose();
    this.innerRingMat.dispose();
  }
}
