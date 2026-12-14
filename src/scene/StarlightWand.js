import * as THREE from 'three';

const MAX_STROKES = 14;
const MAX_POINTS_PER_STROKE = 160;
const SPARK_POOL = 280;

export const WAND_PALETTES = {
  roseGold: {
    id: 'roseGold',
    name: '玫瑰粉金',
    swatch: 'linear-gradient(135deg, #ff99c8 0%, #ffe1a8 100%)',
    color: [3.2, 1.55, 2.25],
    accent: [3.9, 2.95, 1.55],
  },
  starGold: {
    id: 'starGold',
    name: '璀璨流金',
    swatch: 'linear-gradient(135deg, #ffe299 0%, #ff9e66 100%)',
    color: [3.8, 2.75, 1.15],
    accent: [4.2, 3.85, 2.85],
  },
  auroraBlue: {
    id: 'auroraBlue',
    name: '极光冰蓝',
    swatch: 'linear-gradient(135deg, #9cf4ff 0%, #689eff 100%)',
    color: [1.55, 2.95, 3.85],
    accent: [3.2, 4.1, 4.3],
  },
  violetDream: {
    id: 'violetDream',
    name: '紫罗兰星云',
    swatch: 'linear-gradient(135deg, #d7a6ff 0%, #ff82cf 100%)',
    color: [2.65, 1.45, 3.75],
    accent: [3.85, 1.95, 3.15],
  },
};

const WAND_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const WAND_FS = /* glsl */ `
uniform vec3 u_color;
uniform vec3 u_accent;
uniform float u_opacity;
uniform float u_time;
uniform float u_seed;

in vec2 vUv;
out vec4 fragColor;

void main() {
  float side = (vUv.y - 0.5) * 2.0;
  float along = clamp(vUv.x, 0.0, 1.0);

  float core = exp(-side * side * 11.5);
  float halo = exp(-side * side * 2.5) * 0.42;
  float ends = smoothstep(0.0, 0.04, along) * smoothstep(1.0, 0.96, along);
  float flow = 0.82 + 0.18 * sin(along * 28.0 - u_time * 5.2 + u_seed * 9.0);

  vec3 col = mix(u_color, u_accent, 0.5 + 0.5 * sin(along * 6.28318 + u_time * 1.4));
  vec3 outCol = col * (core * 1.05 + halo) * flow
              + vec3(1.0, 0.97, 0.95) * core * core * 0.72;
  fragColor = vec4(outCol * ends * u_opacity, 1.0);
}
`;

const SPARK_VS = /* glsl */ `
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
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;
  float sz = aSize * u_pixelScale / max(clip.w, 0.1);
  gl_PointSize = clamp(sz * (0.4 + 0.7 * sin(aLife * 3.14159)), 0.0, 34.0);
}
`;

const SPARK_FS = /* glsl */ `
in vec3 v_color;
in float v_life;
out vec4 fragColor;

void main() {
  if (v_life <= 0.001) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;
  float rays = exp(-abs(p.x) * 18.0) * exp(-abs(p.y) * 2.6)
             + exp(-abs(p.y) * 18.0) * exp(-abs(p.x) * 2.6);
  float glow = 1.0 * exp(-rr * 16.0) + 0.25 * rays;
  fragColor = vec4(v_color * glow * pow(v_life, 0.75), 1.0);
}
`;

export class StarlightWand {
  constructor() {
    this.group = new THREE.Group();
    this.strokeGroup = new THREE.Group();
    this.group.add(this.strokeGroup);

    this.enabled = false;
    this.drawing = false;
    this.paletteId = 'roseGold';
    this.strokes = [];
    this.activeStroke = null;
    this.elapsed = 0;

    // 仙女棒笔尖火星粒子池（世界空间，不随画作自转）
    this.sparkPos = new Float32Array(SPARK_POOL * 3);
    this.sparkVel = new Float32Array(SPARK_POOL * 3);
    this.sparkCol = new Float32Array(SPARK_POOL * 3);
    this.sparkSize = new Float32Array(SPARK_POOL);
    this.sparkAge = new Float32Array(SPARK_POOL);
    this.sparkMaxAge = new Float32Array(SPARK_POOL);
    this.sparkLife = new Float32Array(SPARK_POOL);
    this.sparkCursor = 0;

    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(this.sparkCol, 3));
    this.sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sparkSize, 1));
    this.sparkGeo.setAttribute('aLife', new THREE.BufferAttribute(this.sparkLife, 1));
    this.sparkUniforms = { u_pixelScale: { value: 500 } };
    this.sparkMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.sparkUniforms,
      vertexShader: SPARK_VS,
      fragmentShader: SPARK_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.group.add(this.sparkPoints);

    this._localPt = new THREE.Vector3();
    this._tangent = new THREE.Vector3();
    this._viewDir = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this._camLocal = new THREE.Vector3();
    this._invMatrix = new THREE.Matrix4();
  }

  setEnabled(active) {
    this.enabled = Boolean(active);
    if (!this.enabled) {
      this.endStroke();
    }
  }

  setPalette(paletteId) {
    if (WAND_PALETTES[paletteId]) {
      this.paletteId = paletteId;
    }
  }

  get strokeCount() {
    return this.strokes.length;
  }

  _worldToStrokeLocal(worldPos, out) {
    this.strokeGroup.updateMatrixWorld();
    this._invMatrix.copy(this.strokeGroup.matrixWorld).invert();
    return out.copy(worldPos).applyMatrix4(this._invMatrix);
  }

  _emitSparks(worldPos, count = 4) {
    const pal = WAND_PALETTES[this.paletteId] || WAND_PALETTES.roseGold;
    for (let i = 0; i < count; i++) {
      const idx = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL;
      const i3 = idx * 3;
      this.sparkPos[i3] = worldPos.x + (Math.random() - 0.5) * 0.16;
      this.sparkPos[i3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.16;
      this.sparkPos[i3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.16;

      this.sparkVel[i3] = (Math.random() - 0.5) * 1.9;
      this.sparkVel[i3 + 1] = (Math.random() - 0.35) * 1.8;
      this.sparkVel[i3 + 2] = (Math.random() - 0.5) * 1.9;

      const c = i % 2 === 0 ? pal.color : pal.accent;
      this.sparkCol[i3] = c[0];
      this.sparkCol[i3 + 1] = c[1];
      this.sparkCol[i3 + 2] = c[2];

      this.sparkSize[idx] = 0.16 + Math.random() * 0.24;
      this.sparkAge[idx] = 0;
      this.sparkMaxAge[idx] = 0.45 + Math.random() * 0.55;
      this.sparkLife[idx] = 1.0;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.aColor.needsUpdate = true;
    this.sparkGeo.attributes.aSize.needsUpdate = true;
    this.sparkGeo.attributes.aLife.needsUpdate = true;
  }

  beginStroke(worldPos, camera) {
    if (this.strokes.length >= MAX_STROKES) {
      const oldest = this.strokes.shift();
      this._disposeStroke(oldest);
    }

    const pal = WAND_PALETTES[this.paletteId] || WAND_PALETTES.roseGold;
    const maxVerts = MAX_POINTS_PER_STROKE * 2;
    const positions = new Float32Array(maxVerts * 3);
    const uvs = new Float32Array(maxVerts * 2);
    const indices = [];
    for (let i = 0; i < MAX_POINTS_PER_STROKE - 1; i++) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const uvAttr = new THREE.BufferAttribute(uvs, 2);
    uvAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', posAttr);
    geometry.setAttribute('uv', uvAttr);
    geometry.setIndex(indices);
    geometry.setDrawRange(0, 0);

    const uniforms = {
      u_color: { value: new THREE.Vector3(...pal.color) },
      u_accent: { value: new THREE.Vector3(...pal.accent) },
      u_opacity: { value: 0.96 },
      u_time: { value: this.elapsed },
      u_seed: { value: Math.random() * 10 },
    };

    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      vertexShader: WAND_VS,
      fragmentShader: WAND_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    this.strokeGroup.add(mesh);

    const localStart = this._worldToStrokeLocal(worldPos, new THREE.Vector3());
    const stroke = {
      points: [localStart],
      mesh,
      geometry,
      material,
      uniforms,
      positions,
      uvs,
      posAttr,
      uvAttr,
      halfWidth: 0.16,
    };

    this.strokes.push(stroke);
    this.activeStroke = stroke;
    this.drawing = true;
    this._emitSparks(worldPos, 7);
    if (camera) this._rebuildStrokeMesh(stroke, camera);
    return stroke;
  }

  addPoint(worldPos, camera) {
    if (!this.drawing || !this.activeStroke) return false;
    const stroke = this.activeStroke;
    if (stroke.points.length >= MAX_POINTS_PER_STROKE) return false;

    const localPt = this._worldToStrokeLocal(worldPos, this._localPt.clone());
    const last = stroke.points[stroke.points.length - 1];
    if (last.distanceTo(localPt) < 0.16) return false;

    stroke.points.push(localPt);
    this._emitSparks(worldPos, 4);
    if (camera) this._rebuildStrokeMesh(stroke, camera);
    return true;
  }

  endStroke() {
    this.drawing = false;
    this.activeStroke = null;
  }

  undo() {
    this.endStroke();
    const last = this.strokes.pop();
    if (!last) return false;
    this._burstStrokeToSparks(last);
    this._disposeStroke(last);
    return true;
  }

  clearAll() {
    this.endStroke();
    if (!this.strokes.length) return false;
    for (const s of this.strokes) {
      this._burstStrokeToSparks(s);
      this._disposeStroke(s);
    }
    this.strokes = [];
    return true;
  }

  _burstStrokeToSparks(stroke) {
    this.strokeGroup.updateMatrixWorld();
    const step = Math.max(1, Math.floor(stroke.points.length / 10));
    const wp = new THREE.Vector3();
    for (let i = 0; i < stroke.points.length; i += step) {
      wp.copy(stroke.points[i]).applyMatrix4(this.strokeGroup.matrixWorld);
      this._emitSparks(wp, 3);
    }
  }

  _rebuildStrokeMesh(stroke, camera) {
    const pts = stroke.points;
    const n = pts.length;
    if (n < 2) {
      stroke.geometry.setDrawRange(0, 0);
      return;
    }

    this.strokeGroup.updateMatrixWorld();
    this._invMatrix.copy(this.strokeGroup.matrixWorld).invert();
    this._camLocal.copy(camera.position).applyMatrix4(this._invMatrix);

    const a = stroke.positions;
    const uv = stroke.uvs;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (i === 0) {
        this._tangent.subVectors(pts[1], p);
      } else if (i === n - 1) {
        this._tangent.subVectors(p, pts[n - 2]);
      } else {
        this._tangent.subVectors(pts[i + 1], pts[i - 1]);
      }
      if (this._tangent.lengthSq() < 1e-6) this._tangent.set(1, 0, 0);
      else this._tangent.normalize();

      this._viewDir.subVectors(this._camLocal, p).normalize();
      this._side.crossVectors(this._tangent, this._viewDir);
      if (this._side.lengthSq() < 1e-6) this._side.set(0, 1, 0);
      else this._side.normalize();

      const u = i / (n - 1);
      const taper = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
      const w = stroke.halfWidth * (0.42 + 0.65 * Math.pow(taper, 0.35));
      this._side.multiplyScalar(w);

      const vIdx = i * 6;
      a[vIdx] = p.x - this._side.x;
      a[vIdx + 1] = p.y - this._side.y;
      a[vIdx + 2] = p.z - this._side.z;

      a[vIdx + 3] = p.x + this._side.x;
      a[vIdx + 4] = p.y + this._side.y;
      a[vIdx + 5] = p.z + this._side.z;

      const tIdx = i * 4;
      uv[tIdx] = u;
      uv[tIdx + 1] = 0;
      uv[tIdx + 2] = u;
      uv[tIdx + 3] = 1;
    }

    stroke.geometry.setDrawRange(0, (n - 1) * 6);
    stroke.posAttr.needsUpdate = true;
    stroke.uvAttr.needsUpdate = true;
  }

  update(dt, camera, pixelScale, suppress = false) {
    this.elapsed += dt;
    this.sparkUniforms.u_pixelScale.value = pixelScale;
    this.group.visible = !suppress;
    if (suppress) return;

    // 非作画期间让立体笔迹跟随星河优雅慢旋
    if (!this.drawing && this.strokes.length > 0) {
      this.strokeGroup.rotation.y += dt * 0.08;
    }

    for (const s of this.strokes) {
      s.uniforms.u_time.value = this.elapsed;
      if (camera && s.points.length >= 2) {
        this._rebuildStrokeMesh(s, camera);
      }
    }

    let dirty = false;
    for (let i = 0; i < SPARK_POOL; i++) {
      if (this.sparkLife[i] <= 0) continue;
      dirty = true;
      this.sparkAge[i] += dt;
      const p = this.sparkAge[i] / this.sparkMaxAge[i];
      if (p >= 1) {
        this.sparkLife[i] = 0;
        continue;
      }
      this.sparkLife[i] = 1 - p;
      const i3 = i * 3;
      const drag = Math.exp(-dt * 2.2);
      this.sparkVel[i3] *= drag;
      this.sparkVel[i3 + 1] = this.sparkVel[i3 + 1] * drag - 0.55 * dt;
      this.sparkVel[i3 + 2] *= drag;

      this.sparkPos[i3] += this.sparkVel[i3] * dt;
      this.sparkPos[i3 + 1] += this.sparkVel[i3 + 1] * dt;
      this.sparkPos[i3 + 2] += this.sparkVel[i3 + 2] * dt;
    }
    if (dirty) {
      this.sparkGeo.attributes.position.needsUpdate = true;
      this.sparkGeo.attributes.aLife.needsUpdate = true;
    }
  }

  _disposeStroke(s) {
    if (!s) return;
    this.strokeGroup.remove(s.mesh);
    s.geometry.dispose();
    s.material.dispose();
  }

  dispose() {
    for (const s of this.strokes) this._disposeStroke(s);
    this.strokes = [];
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
  }
}
