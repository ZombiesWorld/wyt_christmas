import * as THREE from 'three';

const MAX_NODES = 14;
const NODE_LIFETIME = 9.5;

const NODE_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const NODE_FS = /* glsl */ `
uniform float u_time;
uniform float u_seed;
uniform float u_opacity;
uniform float u_celebrate;
uniform vec3 u_color;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float rot = u_time * 0.65 + u_seed;
  float c = cos(rot);
  float s = sin(rot);
  vec2 q = mat2(c, -s, s, c) * p;

  float crossRay = exp(-abs(q.x) * 24.0) * exp(-abs(q.y) * 3.4)
                 + exp(-abs(q.y) * 24.0) * exp(-abs(q.x) * 3.4);
  float core = exp(-r * r * 26.0);
  float ring = exp(-pow((r - 0.42) * 22.0, 2.0)) * 0.36;
  float twinkle = 0.80 + 0.20 * sin(u_time * 4.5 + u_seed * 7.0);

  vec3 col = u_color * (crossRay * 0.95 + ring + core * 0.65)
           + vec3(1.0, 0.97, 0.92) * (core * 1.35 + crossRay * 0.45);
  col *= twinkle * (1.0 + u_celebrate * 0.75);
  fragColor = vec4(col * u_opacity, 1.0);
}
`;

const LINK_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const LINK_FS = /* glsl */ `
uniform float u_time;
uniform float u_grow;
uniform float u_opacity;
uniform float u_celebrate;
uniform vec3 u_color;

in vec2 vUv;
out vec4 fragColor;

void main() {
  float along = vUv.x;
  if (along > u_grow) discard;
  float side = (vUv.y - 0.5) * 2.0;

  float lineCore = exp(-side * side * 14.0);
  float halo = exp(-side * side * 3.2) * 0.32;
  float pulse = exp(-pow(fract(along - u_time * 0.72) - 0.5, 2.0) * 34.0) * 0.85;
  float ends = smoothstep(0.0, 0.08, along) * smoothstep(u_grow, max(0.0, u_grow - 0.12), along);

  vec3 col = u_color * (lineCore * 0.85 + halo) + vec3(1.0, 0.96, 0.92) * (lineCore * 0.35 + pulse * lineCore);
  col *= 1.0 + u_celebrate * 0.85;
  fragColor = vec4(col * ends * u_opacity, 1.0);
}
`;

export class ConstellationWeaver {
  constructor(options = {}) {
    this.onConstellationComplete = options.onConstellationComplete || (() => {});
    this.group = new THREE.Group();
    this.nodeGeo = new THREE.PlaneGeometry(1, 1);

    this.nodes = [];
    this.links = [];
    this.chainCount = 0;
    this.elapsed = 0;
    this.celebrateGlow = 0;

    this._invMat = new THREE.Matrix4();
    this._camLocal = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._view = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this._mid = new THREE.Vector3();
  }

  _worldToLocal(worldPos) {
    this.group.updateMatrixWorld();
    this._invMat.copy(this.group.matrixWorld).invert();
    return worldPos.clone().applyMatrix4(this._invMat);
  }

  /**
   * 在点击位置种下一颗发光四芒星辰，并与前一颗星拉出流动星轨连线
   */
  addStar(worldPos, colorVec = null) {
    if (this.nodes.length >= MAX_NODES) {
      const old = this.nodes.shift();
      this._disposeNode(old);
    }

    const localPos = this._worldToLocal(worldPos);
    const col = colorVec ? colorVec.clone() : new THREE.Vector3(2.85, 2.25, 1.55);

    const uniforms = {
      u_time: { value: this.elapsed },
      u_seed: { value: Math.random() * 10 },
      u_opacity: { value: 1 },
      u_celebrate: { value: 0 },
      u_color: { value: col },
    };
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      vertexShader: NODE_VS,
      fragmentShader: NODE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.nodeGeo, material);
    mesh.position.copy(localPos);
    mesh.scale.setScalar(0.95 + Math.random() * 0.35);
    mesh.frustumCulled = false;
    this.group.add(mesh);

    const node = {
      id: `${Date.now()}-${Math.random()}`,
      pos: localPos,
      age: 0,
      lifetime: NODE_LIFETIME,
      mesh,
      material,
      uniforms,
    };

    const prev = this.nodes[this.nodes.length - 1];
    this.nodes.push(node);

    let linked = false;
    if (prev && prev.age < 5.5 && prev.pos.distanceTo(node.pos) < 12.5) {
      this._createLink(prev, node, col);
      linked = true;
      this.chainCount += 1;
    } else {
      this.chainCount = 1;
    }

    let completed = false;
    if (this.chainCount >= 5) {
      completed = true;
      this.chainCount = 0;
      this.celebrateGlow = 1.0;
      // 延长当前星座节点生命，让刚织好的星座璀璨闪耀更久
      for (const n of this.nodes) {
        n.age = Math.min(n.age, 3.0);
      }
      this.onConstellationComplete(worldPos);
    }

    return { nodeCount: this.nodes.length, linked, completed };
  }

  _createLink(a, b, colorVec) {
    const positions = new Float32Array(12);
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
    geo.setIndex([0, 1, 2, 2, 1, 3]);

    const uniforms = {
      u_time: { value: this.elapsed },
      u_grow: { value: 0 },
      u_opacity: { value: 1 },
      u_celebrate: { value: 0 },
      u_color: { value: colorVec.clone() },
    };
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      vertexShader: LINK_VS,
      fragmentShader: LINK_FS,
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
      a,
      b,
      age: 0,
      positions,
      posAttr,
      geo,
      mat,
      uniforms,
      mesh,
    });
  }

  _updateLinkQuad(link) {
    const pa = link.a.pos;
    const pb = link.b.pos;
    this._dir.subVectors(pb, pa);
    if (this._dir.lengthSq() < 1e-6) return;
    this._dir.normalize();
    this._mid.addVectors(pa, pb).multiplyScalar(0.5);
    this._view.subVectors(this._camLocal, this._mid).normalize();
    this._side.crossVectors(this._dir, this._view);
    if (this._side.lengthSq() < 1e-6) this._side.set(0, 1, 0);
    else this._side.normalize();
    this._side.multiplyScalar(0.085);

    const a = link.positions;
    a[0] = pa.x - this._side.x; a[1] = pa.y - this._side.y; a[2] = pa.z - this._side.z;
    a[3] = pa.x + this._side.x; a[4] = pa.y + this._side.y; a[5] = pa.z + this._side.z;
    a[6] = pb.x - this._side.x; a[7] = pb.y - this._side.y; a[8] = pb.z - this._side.z;
    a[9] = pb.x + this._side.x; a[10] = pb.y + this._side.y; a[11] = pb.z + this._side.z;
    link.posAttr.needsUpdate = true;
  }

  update(dt, camera, suppress = false) {
    this.elapsed += dt;
    this.group.visible = !suppress;
    if (suppress) return;

    if (this.nodes.length > 0) {
      this.group.rotation.y += dt * 0.055;
    }
    if (this.celebrateGlow > 0.001) {
      this.celebrateGlow = Math.max(0, this.celebrateGlow - dt * 0.65);
    }

    this.group.updateMatrixWorld();
    if (camera) {
      this._invMat.copy(this.group.matrixWorld).invert();
      this._camLocal.copy(camera.position).applyMatrix4(this._invMat);
    }

    const aliveSet = new Set();
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      n.age += dt;
      if (n.age >= n.lifetime) {
        this._disposeNode(n);
        this.nodes.splice(i, 1);
        continue;
      }
      aliveSet.add(n);
      const fadeIn = Math.min(1, n.age / 0.18);
      const fadeOut = 1 - Math.max(0, (n.age - n.lifetime + 1.8) / 1.8);
      n.uniforms.u_time.value = this.elapsed;
      n.uniforms.u_opacity.value = fadeIn * fadeOut * fadeOut;
      n.uniforms.u_celebrate.value = this.celebrateGlow;
      if (camera) {
        n.mesh.quaternion.copy(camera.quaternion);
        n.mesh.quaternion.premultiply(this.group.quaternion.clone().invert());
      }
    }

    for (let i = this.links.length - 1; i >= 0; i--) {
      const l = this.links[i];
      if (!aliveSet.has(l.a) || !aliveSet.has(l.b)) {
        this._disposeLink(l);
        this.links.splice(i, 1);
        continue;
      }
      l.age += dt;
      l.uniforms.u_time.value = this.elapsed;
      l.uniforms.u_grow.value = Math.min(1, l.age / 0.38);
      l.uniforms.u_opacity.value = Math.min(l.a.uniforms.u_opacity.value, l.b.uniforms.u_opacity.value) * 0.88;
      l.uniforms.u_celebrate.value = this.celebrateGlow;
      this._updateLinkQuad(l);
    }
  }

  _disposeNode(n) {
    this.group.remove(n.mesh);
    n.material.dispose();
  }

  _disposeLink(l) {
    this.group.remove(l.mesh);
    l.geo.dispose();
    l.mat.dispose();
  }

  dispose() {
    for (const n of this.nodes) this._disposeNode(n);
    for (const l of this.links) this._disposeLink(l);
    this.nodes = [];
    this.links = [];
    this.nodeGeo.dispose();
  }
}
