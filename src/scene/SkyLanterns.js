import * as THREE from 'three';
import { DEFAULT_LANTERNS } from '../config/yuting.js';

const LANTERN_STORAGE_KEY = 'galaxy_tree_yuting_lanterns_v1';
const MAX_LANTERNS = 18;
const CALLIGRAPHY_FONT =
  '"Long Cang", "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", serif';

const LANTERN_VS = /* glsl */ `
out vec2 vUv;
out vec3 vNormalView;
out vec3 vViewPos;

void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const LANTERN_FS = /* glsl */ `
uniform float u_time;
uniform float u_seed;
uniform float u_opacity;
uniform vec3 u_tint;

in vec2 vUv;
in vec3 vNormalView;
in vec3 vViewPos;
out vec4 fragColor;

void main() {
  float h = clamp(vUv.y, 0.0, 1.0);
  float flicker = 0.90 + 0.10 * sin(u_time * 6.8 + u_seed * 13.0)
                + 0.05 * sin(u_time * 14.3 + u_seed * 5.0);

  // 底部暖橙炽热烛火 -> 中部玫瑰金丝纸透光 -> 顶部温润琥珀红
  vec3 coreGlow = vec3(2.85, 1.55, 0.58) * exp(-h * 3.1) * flicker;
  vec3 paperBody = mix(vec3(1.55, 0.68, 0.36), u_tint * 0.95, smoothstep(0.18, 0.88, h));
  float ribs = 0.92 + 0.08 * cos(vUv.x * 6.2831853 * 8.0);

  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewPos);
  float fresnel = pow(1.0 - abs(dot(N, V)), 2.2);

  vec3 col = (paperBody * (0.68 + 0.32 * flicker) + coreGlow) * ribs;
  col += vec3(1.85, 1.25, 0.78) * fresnel * 0.42;
  // 顶部与底部微弱收口暗边增强立体结构感
  float capShade = smoothstep(0.0, 0.09, h) * (1.0 - 0.35 * smoothstep(0.90, 1.0, h));
  float alpha = clamp((0.76 + 0.20 * fresnel) * u_opacity, 0.0, 1.0);
  fragColor = vec4(col * (0.45 + 0.55 * capShade) * u_opacity, alpha);
}
`;

function createLanternGeometry() {
  // 经典微弧天灯轮廓（LatheGeometry 绕 Y 轴旋转）
  const profile = [
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.24, 0.14),
    new THREE.Vector2(0.35, 0.42),
    new THREE.Vector2(0.41, 0.72),
    new THREE.Vector2(0.38, 0.94),
    new THREE.Vector2(0.24, 1.06),
    new THREE.Vector2(0.0, 1.09),
  ];
  return new THREE.LatheGeometry(profile, 18);
}

function createLabelTexture(text) {
  const shortText = Array.from(String(text || '').trim()).slice(0, 11).join('') +
    (Array.from(String(text || '').trim()).length > 11 ? '…' : '');
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 240, 210, 255]), 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return { canvas: null, texture: tex, shortText };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paintLanternLabel(ctx, canvas.width, canvas.height, shortText);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { canvas, texture, shortText };
}

function paintLanternLabel(ctx, w, h, labelText) {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.font = `400 36px ${CALLIGRAPHY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255, 190, 130, 0.92)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#fff5e2';
  ctx.fillText(labelText, w * 0.5, h * 0.52);
  ctx.restore();
}

export class SkyLanterns {
  constructor(options = {}) {
    this.storage = options.storage !== undefined ? options.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    this.group = new THREE.Group();
    this.sharedGeo = createLanternGeometry();
    this.lanterns = [];
    this.elapsed = 0;
    this._proj = new THREE.Vector3();
    this._forwardXZ = new THREE.Vector3();
    this._rightXZ = new THREE.Vector3();

    this._initInitialLanterns();
  }

  _loadSaved() {
    try {
      const raw = this.storage?.getItem?.(LANTERN_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item.text === 'string' && item.text.trim())
        .slice(-15)
        .map((item) => ({
          id: String(item.id || `lantern-${Math.random().toString(36).slice(2, 8)}`),
          text: item.text.trim().slice(0, 80),
          author: String(item.author || '王玉婷').slice(0, 20),
          createdAt: item.createdAt || Date.now(),
          preset: false,
        }));
    } catch {
      return [];
    }
  }

  _saveUserLanterns() {
    if (!this.storage?.setItem) return;
    const userItems = this.lanterns
      .filter((l) => !l.preset)
      .slice(-15)
      .map((l) => ({
        id: l.id,
        text: l.text,
        author: l.author,
        createdAt: l.createdAt,
      }));
    try {
      this.storage.setItem(LANTERN_STORAGE_KEY, JSON.stringify(userItems));
    } catch {
      // 忽略无痕模式存储受限
    }
  }

  _initInitialLanterns() {
    const saved = this._loadSaved();
    const initialList = [...DEFAULT_LANTERNS, ...saved].slice(-MAX_LANTERNS);
    initialList.forEach((item, idx) => {
      this._createLanternMesh(item, {
        immediate: true,
        orbitAngle: (idx / Math.max(1, initialList.length)) * Math.PI * 2 + 0.45,
        orbitRadius: 8.6 + (idx % 4) * 1.45,
        targetY: 7.4 + (idx % 5) * 1.55,
      });
    });
  }

  _createLanternMesh(item, cfg) {
    // 超过上限时移除最旧的非预置或最旧灯笼
    if (this.lanterns.length >= MAX_LANTERNS) {
      const old = this.lanterns.shift();
      this._disposeEntry(old);
    }

    const seed = Math.random() * 100;
    const tintPalette = [
      new THREE.Vector3(1.85, 0.86, 0.52),
      new THREE.Vector3(1.95, 0.78, 0.88),
      new THREE.Vector3(2.05, 1.15, 0.56),
    ];
    const tint = tintPalette[this.lanterns.length % tintPalette.length];

    const uniforms = {
      u_time: { value: this.elapsed },
      u_seed: { value: seed },
      u_opacity: { value: cfg.immediate ? 0.92 : 0 },
      u_tint: { value: tint },
    };

    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms,
      vertexShader: LANTERN_VS,
      fragmentShader: LANTERN_FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const holder = new THREE.Group();
    const body = new THREE.Mesh(this.sharedGeo, material);
    const scale = 0.78 + Math.random() * 0.24;
    body.scale.setScalar(scale);
    holder.add(body);

    const label = createLabelTexture(item.text);
    const labelMat = new THREE.SpriteMaterial({
      map: label.texture,
      color: new THREE.Color(1.25, 1.12, 0.96),
      transparent: true,
      opacity: cfg.immediate ? 0.88 : 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.position.set(0, 1.34 * scale, 0);
    labelSprite.scale.set(2.9, 0.64, 1);
    labelSprite.frustumCulled = false;
    holder.add(labelSprite);

    this.group.add(holder);

    const entry = {
      id: item.id,
      text: item.text,
      author: item.author || '王玉婷',
      createdAt: item.createdAt || Date.now(),
      preset: Boolean(item.preset),
      seed,
      scale,
      holder,
      body,
      material,
      uniforms,
      labelCanvas: label.canvas,
      labelTexture: label.texture,
      labelShortText: label.shortText,
      labelMat,
      labelSprite,
      launching: !cfg.immediate,
      launchAge: 0,
      launchDuration: 5.2,
      startPos: cfg.startPos ? cfg.startPos.clone() : new THREE.Vector3(0, 1.0, 0),
      orbitAngle: cfg.orbitAngle,
      orbitRadius: cfg.orbitRadius,
      orbitSpeed: 0.045 + Math.random() * 0.032,
      targetY: cfg.targetY,
      bobSpeed: 0.65 + Math.random() * 0.45,
      bobAmp: 0.26 + Math.random() * 0.22,
    };

    if (cfg.immediate) {
      holder.position.set(
        Math.cos(entry.orbitAngle) * entry.orbitRadius,
        entry.targetY,
        Math.sin(entry.orbitAngle) * entry.orbitRadius
      );
    } else {
      holder.position.copy(entry.startPos);
    }

    this.lanterns.push(entry);
    return entry;
  }

  /**
   * 点燃并放飞一盏新的 3D 许愿孔明灯
   */
  launch(text, camera, author = '王玉婷') {
    const cleanText = String(text || '').trim().slice(0, 80);
    if (!cleanText) return null;

    let startAngle = Math.random() * Math.PI * 2;
    const startPos = new THREE.Vector3(Math.cos(startAngle) * 3.8, 1.05, Math.sin(startAngle) * 3.8);
    if (camera) {
      this._forwardXZ.set(-camera.position.x, 0, -camera.position.z);
      if (this._forwardXZ.lengthSq() > 1e-4) {
        this._forwardXZ.normalize();
        this._rightXZ.set(-this._forwardXZ.z, 0, this._forwardXZ.x);
        const side = (Math.random() - 0.5) * 4.6;
        startPos
          .copy(this._forwardXZ)
          .multiplyScalar(-4.2)
          .addScaledVector(this._rightXZ, side);
        startPos.y = 1.1;
        startAngle = Math.atan2(startPos.z, startPos.x);
      }
    }

    const item = {
      id: `lantern-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: cleanText,
      author: String(author || '王玉婷').trim().slice(0, 20) || '王玉婷',
      createdAt: Date.now(),
      preset: false,
    };

    const entry = this._createLanternMesh(item, {
      immediate: false,
      startPos,
      orbitAngle: startAngle + 0.9,
      orbitRadius: 8.4 + Math.random() * 4.8,
      targetY: 8.0 + Math.random() * 5.8,
    });
    this._saveUserLanterns();
    return {
      id: entry.id,
      text: entry.text,
      author: entry.author,
      worldPos: entry.startPos.clone(),
    };
  }

  getAllWishes() {
    return this.lanterns.map((l) => ({
      id: l.id,
      text: l.text,
      author: l.author,
      preset: l.preset,
    }));
  }

  refreshFonts() {
    for (const l of this.lanterns) {
      if (!l.labelCanvas) continue;
      const ctx = l.labelCanvas.getContext('2d');
      if (!ctx) continue;
      paintLanternLabel(ctx, l.labelCanvas.width, l.labelCanvas.height, l.labelShortText);
      l.labelTexture.needsUpdate = true;
    }
  }

  pickAtNDC(camera, ndcX, ndcY, viewportW, viewportH, mobile = false) {
    if (!camera || !viewportW || !viewportH || !this.group.visible) return null;
    const clickX = (ndcX * 0.5 + 0.5) * viewportW;
    const clickY = (0.5 - ndcY * 0.5) * viewportH;
    const maxRadius = mobile ? 50 : 38;

    let best = null;
    let bestDist = maxRadius;

    for (const l of this.lanterns) {
      if (!l.holder.visible) continue;
      this._proj.copy(l.holder.position);
      this._proj.y += 0.55 * l.scale;
      this._proj.project(camera);
      if (this._proj.z < -1 || this._proj.z > 1) continue;
      const sx = (this._proj.x * 0.5 + 0.5) * viewportW;
      const sy = (0.5 - this._proj.y * 0.5) * viewportH;
      const dist = Math.hypot(sx - clickX, sy - clickY);
      if (dist < bestDist) {
        bestDist = dist;
        best = l;
      }
    }

    if (!best) return null;
    return {
      id: best.id,
      text: best.text,
      author: best.author,
      preset: best.preset,
      worldPos: best.holder.position.clone().add(new THREE.Vector3(0, 0.55 * best.scale, 0)),
    };
  }

  update(dt, introProgress, suppress = false) {
    this.elapsed += dt;
    const showFactor = suppress ? 0 : Math.max(0, Math.min(1, (introProgress - 0.55) / 0.45));
    this.group.visible = showFactor > 0.01;
    if (!this.group.visible) return;

    for (const l of this.lanterns) {
      l.uniforms.u_time.value = this.elapsed;

      if (l.launching) {
        l.launchAge += dt;
        const p = Math.min(1, l.launchAge / l.launchDuration);
        const ease = 1 - Math.pow(1 - p, 3);
        const startAng = Math.atan2(l.startPos.z, l.startPos.x);
        const startR = Math.hypot(l.startPos.x, l.startPos.z);
        const curAng = startAng + (l.orbitAngle - startAng) * ease + Math.sin(p * Math.PI) * 0.55;
        const curR = startR + (l.orbitRadius - startR) * ease;
        const curY = l.startPos.y + (l.targetY - l.startPos.y) * ease;

        l.holder.position.set(
          Math.cos(curAng) * curR,
          curY + Math.sin(this.elapsed * 2.2 + l.seed) * 0.08,
          Math.sin(curAng) * curR
        );
        const fadeIn = Math.min(1, p / 0.16);
        l.uniforms.u_opacity.value = fadeIn * 0.96 * showFactor;
        l.labelMat.opacity = Math.min(1, p / 0.30) * 0.92 * showFactor;

        if (p >= 1) {
          l.launching = false;
        }
      } else {
        l.orbitAngle += dt * l.orbitSpeed;
        const bob = Math.sin(this.elapsed * l.bobSpeed + l.seed) * l.bobAmp;
        const swayR = Math.cos(this.elapsed * 0.35 + l.seed) * 0.35;
        const r = l.orbitRadius + swayR;
        l.holder.position.set(
          Math.cos(l.orbitAngle) * r,
          l.targetY + bob,
          Math.sin(l.orbitAngle) * r
        );
        l.uniforms.u_opacity.value = 0.92 * showFactor;
        l.labelMat.opacity = 0.85 * showFactor;
      }

      // 轻微随风摇曳倾斜
      l.body.rotation.z = Math.sin(this.elapsed * 1.1 + l.seed) * 0.075;
      l.body.rotation.x = Math.cos(this.elapsed * 0.9 + l.seed * 0.7) * 0.055;
    }
  }

  _disposeEntry(l) {
    if (!l) return;
    this.group.remove(l.holder);
    l.material.dispose();
    l.labelTexture.dispose();
    l.labelMat.dispose();
  }

  dispose() {
    for (const l of this.lanterns) {
      this._disposeEntry(l);
    }
    this.lanterns = [];
    this.sharedGeo.dispose();
  }
}
