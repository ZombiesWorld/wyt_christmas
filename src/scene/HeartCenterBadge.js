import * as THREE from 'three';
import { TARGET_NAME } from '../config/yuting.js';

const CALLIGRAPHY_FONT =
  '"Long Cang", "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", Georgia, serif';

function paintBadgeCanvas(canvas, name, subtitle) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.46;

  ctx.clearRect(0, 0, w, h);

  // 柔美核心暖粉光晕
  const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.44);
  glow.addColorStop(0, 'rgba(255, 224, 236, 0.36)');
  glow.addColorStop(0.38, 'rgba(255, 186, 214, 0.14)');
  glow.addColorStop(1, 'rgba(255, 186, 214, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // 主名字（书法体发光流金玫瑰色）
  ctx.save();
  ctx.font = `400 132px ${CALLIGRAPHY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  ctx.shadowColor = 'rgba(255, 168, 206, 0.95)';
  ctx.shadowBlur = 28;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255, 214, 186, 0.72)';
  ctx.strokeText(name, cx, cy);

  ctx.shadowColor = 'rgba(255, 240, 216, 0.95)';
  ctx.shadowBlur = 12;
  const grad = ctx.createLinearGradient(cx - 180, cy - 60, cx + 180, cy + 60);
  grad.addColorStop(0, '#fff7e8');
  grad.addColorStop(0.45, '#ffffff');
  grad.addColorStop(1, '#ffd4e7');
  ctx.fillStyle = grad;
  ctx.fillText(name, cx, cy);
  ctx.restore();

  // 英文副标微光
  ctx.save();
  ctx.font = '600 22px "Segoe UI", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255, 206, 224, 0.85)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(255, 234, 214, 0.92)';
  ctx.fillText(subtitle, cx, cy + 88);
  ctx.restore();
}

function createTwinStarTexture(innerHex, outerRgba) {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size * 0.5;
    const g = ctx.createRadialGradient(c, c, 2, c, c, c);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.22, innerHex);
    g.addColorStop(0.55, outerRgba);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(c, c);
    const ray = ctx.createLinearGradient(-c * 0.9, 0, c * 0.9, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)');
    ray.addColorStop(0.5, 'rgba(255,255,255,0.92)');
    ray.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ray;
    ctx.fillRect(-c * 0.9, -2, c * 1.8, 4);
    ctx.rotate(Math.PI / 2);
    ctx.fillRect(-c * 0.9, -2, c * 1.8, 4);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class HeartCenterBadge {
  constructor(name = TARGET_NAME, subtitle = '♊ GEMINI · MY STARLIGHT ♥') {
    this.name = name;
    this.subtitle = subtitle;
    this.group = new THREE.Group();
    this.canvas = null;
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = 640;
      this.canvas.height = 320;
      paintBadgeCanvas(this.canvas, this.name, this.subtitle);
      this.texture = new THREE.CanvasTexture(this.canvas);
      this.texture.colorSpace = THREE.SRGBColorSpace;
      this.texture.minFilter = THREE.LinearFilter;
      this.texture.magFilter = THREE.LinearFilter;
    } else {
      this.texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    }
    this.texture.needsUpdate = true;

    this.material = new THREE.SpriteMaterial({
      map: this.texture,
      color: new THREE.Color(1.38, 1.24, 1.28),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.sprite = new THREE.Sprite(this.material);
    this.sprite.position.set(0, 5.18, 0);
    this.sprite.scale.set(6.2, 3.1, 1);
    this.sprite.frustumCulled = false;
    this.sprite.visible = false;
    this.group.add(this.sprite);

    // 双子座孪生守护伴星：北河二（月光冰蓝）与北河三（温暖粉金）成双绕大爱心公转
    this.castorTex = createTwinStarTexture('#b8ecff', 'rgba(120, 196, 255, 0.35)');
    this.polluxTex = createTwinStarTexture('#ffd2a8', 'rgba(255, 168, 206, 0.38)');
    this.castorMat = new THREE.SpriteMaterial({
      map: this.castorTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.polluxMat = new THREE.SpriteMaterial({
      map: this.polluxTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.castorStar = new THREE.Sprite(this.castorMat);
    this.polluxStar = new THREE.Sprite(this.polluxMat);
    this.castorStar.frustumCulled = false;
    this.polluxStar.frustumCulled = false;
    this.castorStar.visible = false;
    this.polluxStar.visible = false;
    this.group.add(this.castorStar, this.polluxStar);
  }

  refreshFonts() {
    if (!this.canvas) return;
    paintBadgeCanvas(this.canvas, this.name, this.subtitle);
    this.texture.needsUpdate = true;
  }

  update(elapsed, heartFactor) {
    const show = Math.max(0, Math.min(1, (heartFactor - 0.32) / 0.68));
    if (show <= 0.002) {
      this.sprite.visible = false;
      this.castorStar.visible = false;
      this.polluxStar.visible = false;
      this.material.opacity = 0;
      return;
    }
    this.sprite.visible = true;
    this.castorStar.visible = true;
    this.polluxStar.visible = true;
    // 与 3D 爱心同步的温柔双拍心跳
    const beatPhase = (elapsed * 0.85) % 1;
    const b1 = Math.exp(-Math.pow((beatPhase - 0.14) * 14, 2));
    const b2 = Math.exp(-Math.pow((beatPhase - 0.30) * 16, 2)) * 0.68;
    const beat = 1 + (b1 + b2) * 0.065;

    const ease = show * show * (3 - 2 * show);
    const scale = (0.72 + 0.28 * ease) * beat;
    this.sprite.scale.set(6.2 * scale, 3.1 * scale, 1);
    this.sprite.position.y = 5.18 + Math.sin(elapsed * 1.4) * 0.10;
    this.material.opacity = ease * 0.96;

    // 双子座双星（Castor & Pollux）在大爱心外缘以 180° 相对优雅公转
    const orbAng = elapsed * 0.68;
    const rx = 5.25;
    const rz = 2.65;
    const cy = 5.45;
    this.castorStar.position.set(
      Math.cos(orbAng) * rx,
      cy + Math.sin(orbAng * 1.3) * 1.35,
      Math.sin(orbAng) * rz
    );
    this.polluxStar.position.set(
      Math.cos(orbAng + Math.PI) * rx,
      cy + Math.sin((orbAng + Math.PI) * 1.3) * 1.35,
      Math.sin(orbAng + Math.PI) * rz
    );
    const starSize = (1.32 + 0.16 * Math.sin(elapsed * 3.8)) * ease;
    this.castorStar.scale.setScalar(starSize);
    this.polluxStar.scale.setScalar(starSize * 1.08);
    this.castorMat.opacity = ease * 0.94;
    this.polluxMat.opacity = ease * 0.96;
  }

  dispose() {
    this.texture.dispose();
    this.material.dispose();
    this.castorTex.dispose();
    this.polluxTex.dispose();
    this.castorMat.dispose();
    this.polluxMat.dispose();
  }
}
