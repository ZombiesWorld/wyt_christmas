import * as THREE from 'three';
import { TARGET_NAME } from '../config/yuting.js';

const CALLIGRAPHY_FONT =
  '"Long Cang", "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", serif';

const HALO_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const HALO_FS = /* glsl */ `
uniform sampler2D u_map;
uniform vec3 u_color;
uniform float u_opacity;
uniform float u_time;

in vec2 vUv;
out vec4 fragColor;

void main() {
  if (u_opacity <= 0.005) discard;
  vec2 uv = vec2(fract(vUv.x - u_time * 0.022), vUv.y);
  vec4 tex = texture2D(u_map, uv);

  // 上下极细流光边轨 + 温柔字符辉光
  float edgeY = abs(vUv.y - 0.5) * 2.0;
  float rail = exp(-pow((edgeY - 0.86) * 24.0, 2.0)) * 0.24;
  float wave = 0.78 + 0.22 * sin(vUv.x * 12.56637 + u_time * 1.4);

  vec3 col = u_color * (tex.rgb * tex.a * 0.88 + rail) * wave
           + vec3(1.0, 0.96, 0.92) * tex.a * 0.42;
  float alpha = clamp((tex.a * 0.92 + rail) * u_opacity, 0.0, 1.0);
  if (alpha <= 0.004) discard;
  fragColor = vec4(col * u_opacity, alpha);
}
`;

function createHaloTexture(text) {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 240, 230, 180]), 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return { canvas: null, texture: tex };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) paintHaloCanvas(ctx, canvas.width, canvas.height, text);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { canvas, texture };
}

function paintHaloCanvas(ctx, w, h, text) {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.font = `400 54px ${CALLIGRAPHY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255, 200, 224, 0.9)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#fff5ea';
  // 两段对称排布绕满整个圆周，360° 任何角度都能看到完整诗意铭文
  ctx.fillText(text, w * 0.25, h * 0.52);
  ctx.fillText(text, w * 0.75, h * 0.52);
  ctx.restore();
}

export class TreeOrbitHalo {
  constructor(text = `✦ ${TARGET_NAME} ✦ ♊ GEMINI ✦ 岁岁常欢愉 · 万事皆胜意 ✦`) {
    this.text = text;
    this.geometry = new THREE.CylinderGeometry(4.78, 4.78, 0.88, 72, 1, true);
    const { canvas, texture } = createHaloTexture(this.text);
    this.canvas = canvas;
    this.texture = texture;

    this.uniforms = {
      u_map: { value: this.texture },
      u_color: { value: new THREE.Vector3(2.45, 1.95, 2.25) },
      u_opacity: { value: 0 },
      u_time: { value: 0 },
    };
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: HALO_VS,
      fragmentShader: HALO_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.position.set(0, 2.55, 0);
    this.mesh.rotation.set(0.11, 0, -0.09);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  refreshFonts() {
    if (!this.canvas) return;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    paintHaloCanvas(ctx, this.canvas.width, this.canvas.height, this.text);
    this.texture.needsUpdate = true;
  }

  update(elapsed, introProgress, hideFactor = 0, ribbonColor = null) {
    const reveal = Math.max(0, Math.min(1, (introProgress - 0.60) / 0.40));
    const vis = reveal * reveal * (3 - 2 * reveal) * Math.max(0, Math.min(1, 1 - hideFactor * 1.55));
    this.mesh.visible = vis > 0.01;
    if (!this.mesh.visible) return;

    this.uniforms.u_time.value = elapsed;
    this.uniforms.u_opacity.value = vis * 0.68;
    if (ribbonColor) {
      this.uniforms.u_color.value.copy(ribbonColor).multiplyScalar(0.82);
    }
    this.mesh.position.y = 2.55 + Math.sin(elapsed * 0.85) * 0.12;
  }

  dispose() {
    this.geometry.dispose();
    this.texture.dispose();
    this.material.dispose();
  }
}
