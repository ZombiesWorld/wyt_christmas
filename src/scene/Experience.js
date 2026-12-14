import * as THREE from 'three';
import { THEMES, QUALITY_PRESETS } from '../config/themes.js';
import { TreeParticles, TREE_STYLES, TREE_STYLE_ORDER } from './TreeParticles.js';
import { RibbonMesh } from './RibbonMesh.js';
import { TreeOrnaments } from './TreeOrnaments.js';
import { TreeCrownStar } from './TreeCrownStar.js';
import { TreeOrbitHalo } from './TreeOrbitHalo.js';
import { SparkBurst } from './SparkBurst.js';
import { ShootingStar } from './ShootingStar.js';
import { NameMeteorShower } from './NameMeteorShower.js';
import { HeartCenterBadge } from './HeartCenterBadge.js';
import { SkyLanterns } from './SkyLanterns.js';
import { StarlightWand } from './StarlightWand.js';
import { GiftBoxOrnaments } from './GiftBoxOrnaments.js';
import { ClickRippleRings } from './ClickRippleRings.js';
import { StarlightButterflies } from './StarlightButterflies.js';
import { SakuraStarPetals } from './SakuraStarPetals.js';
import { ConstellationWeaver } from './ConstellationWeaver.js';
import { GeminiConstellation } from './GeminiConstellation.js';
import { PhotoWall } from './PhotoWall.js';
import { PhotoFireworks } from './PhotoFireworks.js';
import { canvasPoint, isLandscapeRotated } from '../ui/MobileLandscape.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const FIREWORK_COUNTDOWN_END = 3.46;

const QUAD_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const EXTRACT_FS = /* glsl */ `
uniform sampler2D u_scene;
uniform float u_threshold;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(u_scene, vUv).rgb;
  gl_FragColor = vec4(max(c - vec3(u_threshold), vec3(0.0)), 1.0);
}
`;

const BLUR_FS = /* glsl */ `
uniform sampler2D u_tex;
uniform vec2 u_step;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(u_tex, vUv).rgb * 0.2270270;
  c += texture2D(u_tex, vUv + u_step * 1.3846154).rgb * 0.3162162;
  c += texture2D(u_tex, vUv - u_step * 1.3846154).rgb * 0.3162162;
  c += texture2D(u_tex, vUv + u_step * 3.2307692).rgb * 0.0702703;
  c += texture2D(u_tex, vUv - u_step * 3.2307692).rgb * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}
`;

const COMPOSITE_FS = /* glsl */ `
uniform sampler2D u_scene;
uniform sampler2D u_bloom;
uniform float u_bloomStrength;
uniform float u_exposure;
uniform float u_aspect;
uniform vec3 u_skyBase;
uniform vec3 u_skyGlow;
uniform vec3 u_floorHaze;
uniform float u_time;
varying vec2 vUv;

void main() {
  vec3 hdr = texture2D(u_scene, vUv).rgb
           + texture2D(u_bloom, vUv).rgb * u_bloomStrength;
  vec3 color = vec3(1.0) - exp(-max(hdr, vec3(0.0)) * u_exposure);
  color = pow(color, vec3(1.04));

  vec2 uv = (vUv - 0.5) * vec2(u_aspect, 1.0);
  vec3 sky = u_skyBase + u_skyGlow * exp(-dot(uv, uv) * 1.3);
  vec2 floorCloud = uv - vec2(0.0, -0.34);
  float haze = exp(-((floorCloud.x * floorCloud.x) / 0.21 + (floorCloud.y * floorCloud.y) / 0.045));
  sky += u_floorHaze * haze;

  float vig = 1.0 - 0.24 * smoothstep(0.28, 1.32, length(uv));
  vec3 finalCol = (color + sky) * vig;
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(u_time * 13.7) * 64.0, vec2(0.06711056, 0.00583715))));
  finalCol += (ign - 0.5) * (1.35 / 255.0);
  gl_FragColor = vec4(max(finalCol, vec3(0.0)), 1.0);
}
`;

export class Experience {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.onStatus = options.onStatus || (() => {});
    this.onError = options.onError || (() => {});
    this.onSpark = options.onSpark || (() => {});
    this.onCanvasSpark = options.onCanvasSpark || (() => {});
    this.onMeteorLaunch = options.onMeteorLaunch || (() => {});
    this.onMeteorCaught = options.onMeteorCaught || (() => {});
    this.onHeartEgg = options.onHeartEgg || (() => {});
    this.onChargeUpdate = options.onChargeUpdate || (() => {});
    this.onChargeRelease = options.onChargeRelease || (() => {});
    this.onLanternTap = options.onLanternTap || (() => {});
    this.onGiftBoxOpen = options.onGiftBoxOpen || (() => {});
    this.onWandNote = options.onWandNote || (() => {});
    this.onWandStateChange = options.onWandStateChange || (() => {});
    this.onConstellationComplete = options.onConstellationComplete || (() => {});
    this.onGeminiIgnite = options.onGeminiIgnite || (() => {});
    this.onOrnamentTap = options.onOrnamentTap || (() => {});
    this.onCanvasTap = options.onCanvasTap || (() => {});
    this.onIntroStart = options.onIntroStart || (() => {});
    this.onFirstFrame = options.onFirstFrame || (() => {});
    this._firstFrameRendered = false;
    this.onIntroReveal = options.onIntroReveal || (() => {});
    this.onIntroComplete = options.onIntroComplete || (() => {});
    this.onFocusChange = options.onFocusChange || (() => {});
    this.onReticleUpdate = options.onReticleUpdate || (() => {});
    this.onPhotoFireworksChange = options.onPhotoFireworksChange || (() => {});
    this.playFireworksWithoutPhotos = options.playFireworksWithoutPhotos || (complete => complete());
    this.onFireworkSound = options.onFireworkSound || (() => {});

    this.mobile =
      window.matchMedia('(pointer: coarse)').matches ||
      Math.min(window.innerWidth, window.innerHeight) < 650;

    this.quality = 'medium';
    this.treeStyle = 'couture';
    this.themeId = 'pinkGold';
    this.targetTheme = THEMES[this.themeId];

    this.lerpState = {
      palette: this.targetTheme.palette.map((c) => new THREE.Vector3(...c)),
      starBody: new THREE.Vector3(...this.targetTheme.starBody),
      starCore: new THREE.Vector3(...this.targetTheme.starCore),
      skyBase: new THREE.Vector3(...this.targetTheme.skyBase),
      skyGlow: new THREE.Vector3(...this.targetTheme.skyGlow),
      floorHaze: new THREE.Vector3(...this.targetTheme.floorHaze),
      ribbonColor: new THREE.Vector3(...this.targetTheme.ribbonColor),
    };

    this.mode = 'TREE';
    this.modeBeforeFocus = 'TREE';
    this.focusedPhotoId = null;
    this.hoveredPhotoId = null;
    this.photoFocusFromPinch = false;
    this.photoReleaseAt = Infinity;
    this.gesturePerformanceMode = false;
    this._handAim = new THREE.Vector2();
    this._reticleVisible = false;
    this.scatterFactor = 0;
    this.heartFactor = 0;
    this.countdownElapsed = null;
    this.fireworkCountdown = false;
    this.autoRotate = true;
    this.clickEffectStyle = 'butterflies';
    this._sparkToggle = 0;
    this._lastTapMeta = null;
    this._chargeState = {
      active: false,
      clientX: 0,
      clientY: 0,
      startedAt: 0,
      progress: 0,
      emitAccum: 0,
    };
    this._pointerWorld = new THREE.Vector3(0, 4.8, 0);
    this._pointerForce = 0;
    this._pointerLastMoveAt = 0;
    this._wandPointerId = null;

    this.introDuration = 3.6;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.introStarBurstDone = false;
    this.introUiRevealed = false;
    this.introCompleted = false;

    const baseDist = this._defaultDistance();
    this.yaw = -Math.PI * 0.85;
    this.pitch = 0.20;
    this.distance = baseDist * 1.22;
    this.targetYaw = -Math.PI / 2;
    this.targetPitch = 0.36;
    this.targetDistance = baseDist;
    this.lastPortrait = this._isPortraitPhone();

    this.elapsed = 0;
    this.lastTs = 0;
    this.active = true;
    this.rafId = 0;
    this.renderW = 0;
    this.renderH = 0;

    // FPS 统计
    this.fpsFrames = 0;
    this.fpsWindowStart = performance.now();
    this.currentFps = 0;

    this.dragging = new Map();
    this.lastPinchDist = 0;
    this.pointerDownMeta = null;
    this._handDetected = false;
    this._handSmoothX = null;
    this._handSmoothY = null;
    this._handMovingX = false;
    this._handMovingY = false;

    this._tmpVec = new THREE.Vector3();
    this._crownVec = new THREE.Vector3(0, 9.93, 0);
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._hitPlane = new THREE.Plane();
    this._hitPoint = new THREE.Vector3();
    this._camDir = new THREE.Vector3();

    this._initRenderer();
    this._initScene();
    this._initPostprocessing();
    this._bindEvents();
    this.setQuality(this.quality);
    this._resize();
    this._startLoop();
  }

  _isPortraitPhone() {
    return this.mobile && this.canvas.clientHeight > this.canvas.clientWidth * 1.1;
  }

  _defaultDistance() {
    return this._isPortraitPhone() ? 22.0 : 23.0;
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    const gl = this.renderer.getContext();
    this.starPointLimit = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.photoScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(47, 1, 0.1, 180);

    this.treeParticles = new TreeParticles(this.targetTheme);
    this.ribbonMesh = new RibbonMesh(this.targetTheme, this.treeStyle);
    this.treeOrnaments = new TreeOrnaments(this.treeStyle);
    this.treeCrownStar = new TreeCrownStar();
    this.treeOrbitHalo = new TreeOrbitHalo();
    this.sparkBurst = new SparkBurst();
    this.shootingStars = [1.5, 4, 6.5].map((delay) => new ShootingStar(delay));
    this.nameMeteorShower = new NameMeteorShower({
      onLaunch: (ch) => this.onMeteorLaunch(ch),
    });
    this.heartCenterBadge = new HeartCenterBadge();
    this.skyLanterns = new SkyLanterns();
    this.starlightWand = new StarlightWand();
    this.giftBoxes = new GiftBoxOrnaments({
      onOpenBurst: (worldPos, boxIndex) => {
        this.sparkBurst.triggerHeart(worldPos, this.camera, this.targetTheme.sparkColors, 1.18, true);
        this.treeParticles.triggerPulse(worldPos);
        this.onGiftBoxOpen({ worldPos, boxIndex });
      },
    });
    this.clickRipples = new ClickRippleRings();
    this.butterflies = new StarlightButterflies({
      onWingDust: (pos) => {
        this.sparkBurst.triggerGentleMist(pos, this.targetTheme.sparkColors, 2);
      },
    });
    this.sakuraPetals = new SakuraStarPetals();
    this.constellation = new ConstellationWeaver({
      onConstellationComplete: (pos) => {
        this.clickRipples.trigger(pos, 4.4, this.lerpState.starBody, this.lerpState.ribbonColor);
        this.sparkBurst.triggerGentleMist(pos, this.targetTheme.sparkColors, 36);
        this.gemini.pulseResonance();
        this.onConstellationComplete(pos);
      },
    });
    this.gemini = new GeminiConstellation({
      onIgnite: (payload) => {
        const castorCol = new THREE.Vector3(1.8, 2.7, 3.6);
        const polluxCol = new THREE.Vector3(3.4, 2.2, 1.5);
        this.clickRipples.trigger(payload.castorPos, 3.8, castorCol, polluxCol);
        this.clickRipples.trigger(payload.polluxPos, 3.8, polluxCol, castorCol);
        this.butterflies.spawn(payload.castorPos, 2);
        this.butterflies.spawn(payload.polluxPos, 2);
        this.nameMeteorShower.launchWave(this.camera);
        this.onGeminiIgnite(payload);
      },
    });
    this.photoWall = new PhotoWall(this.renderer);
    this.photoFireworks = new PhotoFireworks((playing, failed, completion) => {
      if (completion) {
        // 照片烟花期间树体已隐藏，结束时直接展示散开的粒子。
        if (completion.hadPhotos) this.scatterFactor = 1;
        this.setMode('SCATTER');
      } else if (!playing && this.fireworkCountdown) {
        this.cancelCountdown();
      }
      this.onPhotoFireworksChange(playing, failed);
    }, undefined, this.playFireworksWithoutPhotos, this.onFireworkSound);

    this.scene.add(this.treeParticles.group);
    this.scene.add(this.ribbonMesh.mesh);
    this.scene.add(this.treeOrnaments.group);
    this.scene.add(this.treeCrownStar.group);
    this.scene.add(this.treeOrbitHalo.mesh);
    this.scene.add(this.sparkBurst.points);
    this.scene.add(...this.shootingStars.map((star) => star.mesh));
    this.scene.add(this.nameMeteorShower.group);
    this.scene.add(this.heartCenterBadge.group);
    this.scene.add(this.skyLanterns.group);
    this.scene.add(this.starlightWand.group);
    this.scene.add(this.giftBoxes.group);
    this.scene.add(this.clickRipples.group);
    this.scene.add(this.butterflies.group);
    this.scene.add(this.sakuraPetals.group);
    this.scene.add(this.constellation.group);
    this.scene.add(this.gemini.group);
    this.photoScene.add(this.treeParticles.starDepthPoints);
    this.photoScene.add(this.photoWall.group);
  }

  _initPostprocessing() {
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.extractMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_threshold: { value: 0.56 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: EXTRACT_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        u_tex: { value: null },
        u_step: { value: new THREE.Vector2(0.002, 0) },
      },
      vertexShader: QUAD_VS,
      fragmentShader: BLUR_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_bloom: { value: null },
        u_bloomStrength: { value: 0.44 },
        u_exposure: { value: 0.92 },
        u_aspect: { value: 1.0 },
        u_skyBase: { value: new THREE.Vector3(...this.targetTheme.skyBase) },
        u_skyGlow: { value: new THREE.Vector3(...this.targetTheme.skyGlow) },
        u_floorHaze: { value: new THREE.Vector3(...this.targetTheme.floorHaze) },
        u_time: { value: 0 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: COMPOSITE_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat);
    this.quadMesh.frustumCulled = false;
    this.postScene.add(this.quadMesh);

    this.mainTarget = null;
    this.bloomA = null;
    this.bloomB = null;
    this.bloomReady = false;
  }

  _makeRenderTarget(w, h, useHalf) {
    return new THREE.WebGLRenderTarget(w, h, {
      type: useHalf ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    });
  }

  _rebuildTargets(w, h) {
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();

    const gl = this.renderer.getContext();
    const supportsHalf =
      this.renderer.capabilities.isWebGL2 &&
      Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));

    this.mainTarget = this._makeRenderTarget(w, h, supportsHalf);
    this.bloomA = this._makeRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), supportsHalf);
    this.bloomB = this._makeRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), supportsHalf);
    this.bloomReady = true;
  }

  _emitStatus(ms) {
    this.onStatus({
      count: this.treeParticles.particleCount,
      ms,
      mode: this.mode,
      theme: this.targetTheme.name,
      fps: this.currentFps,
    });
  }

  setQuality(qualityId) {
    const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.medium;
    this.quality = preset.id;
    const scale = this.mobile ? preset.scaleMobile : preset.scaleDesktop;
    const t0 = performance.now();
    const count = this.treeParticles.rebuild(scale, preset.sizeBoost, this.treeStyle);
    const ms = Math.round(performance.now() - t0);
    this._resize();
    this.onStatus({
      count,
      ms,
      mode: this.mode,
      theme: this.targetTheme.name,
      fps: this.currentFps,
    });
  }

  setTreeStyle(styleId) {
    if (!TREE_STYLES[styleId] || styleId === this.treeStyle) return this.treeStyle;
    this.treeStyle = styleId;
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.medium;
    const scale = this.mobile ? preset.scaleMobile : preset.scaleDesktop;
    const t0 = performance.now();
    const count = this.treeParticles.rebuild(scale, preset.sizeBoost, this.treeStyle);
    const ms = Math.round(performance.now() - t0);
    this.ribbonMesh.rebuild(this.treeStyle);
    this.treeOrnaments.rebuild(this.treeStyle);
    this.treeParticles.triggerPulse(new THREE.Vector3(0, 4.8, 0));
    this.onStatus({
      count,
      ms,
      mode: this.mode,
      theme: this.targetTheme.name,
      fps: this.currentFps,
    });
    return this.treeStyle;
  }

  cycleTreeStyle() {
    const idx = TREE_STYLE_ORDER.indexOf(this.treeStyle);
    const next = TREE_STYLE_ORDER[(idx + 1) % TREE_STYLE_ORDER.length];
    return this.setTreeStyle(next);
  }

  setTheme(themeId) {
    if (!THEMES[themeId]) return;
    this.themeId = themeId;
    this.targetTheme = THEMES[themeId];
    this.photoWall.setThemeAccent(this.targetTheme.accent);
    this._emitStatus();
  }

  setMode(mode) {
    this.photoFireworks.stop();
    this.cancelCountdown();
    this._cancelCharge();
    if (mode !== 'FOCUS') {
      this.focusedPhotoId = null;
      this.hoveredPhotoId = null;
      this.photoFocusFromPinch = false;
      this.photoReleaseAt = Infinity;
      this.mode = mode === 'SCATTER' ? 'SCATTER' : mode === 'HEART' ? 'HEART' : 'TREE';
      this.modeBeforeFocus = this.mode;
    } else {
      this.mode = 'FOCUS';
    }
    if (this.mode !== 'SCATTER') {
      this._reticleVisible = false;
      this.onReticleUpdate({ visible: false });
    }
    this.onFocusChange(this.focusedPhotoId);
    this._emitStatus();
  }

  triggerMeteorShower(waves = 2) {
    this.gemini?.pulseResonance?.();
    return this.nameMeteorShower.triggerShower(this.camera, waves);
  }

  refreshTextTextures() {
    this.nameMeteorShower.refreshFonts();
    this.heartCenterBadge.refreshFonts();
    this.skyLanterns.refreshFonts();
    this.gemini.refreshFonts();
    this.treeOrbitHalo.refreshFonts();
  }

  igniteGemini(focusCamera = true) {
    if (this.photoFireworks.playing) return null;
    if (focusCamera) {
      this.targetYaw = -Math.PI / 2;
      this.targetPitch = 0.24;
    }
    return this.gemini.ignite();
  }

  launchLantern(text, author) {
    const launched = this.skyLanterns.launch(text, this.camera, author);
    if (!launched) return null;
    this.sparkBurst.trigger(launched.worldPos, this.targetTheme.sparkColors);
    this.treeParticles.triggerPulse(launched.worldPos);
    return launched;
  }

  openRandomGiftBox() {
    if (this.mode === 'TREE' && this.introProgress >= 0.72 && !this.photoFireworks.playing) {
      const opened = this.giftBoxes.openBox(-1);
      if (opened) return true;
    }
    // 非树形态下也能随时抽取盲盒，直接在屏幕中央绽放爱心礼花
    const center = new THREE.Vector3(0, 5.1, 0);
    this.sparkBurst.triggerHeart(center, this.camera, this.targetTheme.sparkColors, 1.15, true);
    this.treeParticles.triggerPulse(center);
    this.onGiftBoxOpen({ worldPos: center, boxIndex: -1 });
    return true;
  }

  setWandMode(active) {
    const next = Boolean(active);
    this._cancelCharge();
    this._wandPointerId = null;
    this.starlightWand.setEnabled(next);
    this.canvas.classList.toggle('wand-drawing-mode', next);
    this.onWandStateChange({
      enabled: this.starlightWand.enabled,
      paletteId: this.starlightWand.paletteId,
      count: this.starlightWand.strokeCount,
    });
  }

  setWandPalette(paletteId) {
    this.starlightWand.setPalette(paletteId);
    this.onWandStateChange({
      enabled: this.starlightWand.enabled,
      paletteId: this.starlightWand.paletteId,
      count: this.starlightWand.strokeCount,
    });
  }

  undoWandStroke() {
    const ok = this.starlightWand.undo();
    this.onWandStateChange({
      enabled: this.starlightWand.enabled,
      paletteId: this.starlightWand.paletteId,
      count: this.starlightWand.strokeCount,
    });
    return ok;
  }

  clearWandStrokes() {
    const ok = this.starlightWand.clearAll();
    this.onWandStateChange({
      enabled: this.starlightWand.enabled,
      paletteId: this.starlightWand.paletteId,
      count: this.starlightWand.strokeCount,
    });
    return ok;
  }

  setClickEffectStyle(style) {
    if (['butterflies', 'petals', 'constellation'].includes(style)) {
      this.clickEffectStyle = style;
    }
    return this.clickEffectStyle;
  }

  cycleClickEffectStyle() {
    const order = ['butterflies', 'petals', 'constellation'];
    const idx = order.indexOf(this.clickEffectStyle);
    this.clickEffectStyle = order[(idx + 1) % order.length];
    return this.clickEffectStyle;
  }

  triggerPianoVisual(heightNorm, hexColor) {
    this.treeParticles.triggerNoteWave(heightNorm, hexColor);
    const y = 1.4 + clamp(heightNorm, 0, 1) * 7.6;
    const ang = this.elapsed * 1.4 + heightNorm * Math.PI * 2;
    const rad = Math.max(0.6, (1 - heightNorm) * 3.1 + 0.55);
    const pt = new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    const c = new THREE.Color(hexColor);
    this.sparkBurst.trigger(pt, [
      [c.r * 3.8 + 0.5, c.g * 3.8 + 0.5, c.b * 3.8 + 0.5],
      [4.2, 3.8, 3.3],
    ]);
  }

  _cancelCharge() {
    if (this._chargeState?.active) {
      this._chargeState.active = false;
      this._chargeState.progress = 0;
      this.onChargeUpdate?.({ active: false, x: 0, y: 0, progress: 0 });
    }
  }

  startCountdown() {
    if (this.mode !== 'TREE') return;
    this.treeParticles.prepareCountdown();
    this.countdownElapsed = 0;
    this.countdownReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  startPhotoFireworks() {
    const photos = this.photoWall.items.map((item) => item.dataUrl).filter(Boolean);
    this.setMode('TREE');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.fireworkCountdown = this.photoFireworks.start(photos, reducedMotion, this.mobile);
    return this.fireworkCountdown;
  }

  cancelCountdown() {
    this.countdownElapsed = null;
    this.fireworkCountdown = false;
  }

  _advanceCountdown(dt, treeReady) {
    if (!this.fireworkCountdown) return;
    if (this.countdownElapsed === null) {
      if (treeReady) this.startCountdown();
      return;
    }
    this.countdownElapsed += dt;
    const end = this.photoFireworks.hasPhotos ? 3 : FIREWORK_COUNTDOWN_END;
    if (this.countdownElapsed >= end) this.cancelCountdown();
  }

  _updateTree(dt, pixelScale) {
    const phase = this.countdownElapsed ?? -1;
    const restore = this.fireworkCountdown ? THREE.MathUtils.smoothstep(phase, 3, FIREWORK_COUNTDOWN_END) : 0;
    let countdown = Math.min(3, phase);
    if (countdown >= 0 && this.countdownReducedMotion) {
      countdown = Math.min(3, Math.floor(countdown) + 0.75);
    }
    const ornamentScatter = Math.max(
      this.scatterFactor,
      this.heartFactor,
      clamp(countdown / 0.65, 0, 1) * (1 - restore)
    );
    this.treeParticles.update(
      dt,
      this.elapsed,
      pixelScale,
      this.scatterFactor,
      this.introProgress,
      countdown,
      restore,
      this.heartFactor
    );
    this.ribbonMesh.update(this.elapsed, ornamentScatter, this.lerpState.ribbonColor, this.introProgress);
    this.treeOrnaments.update(dt, this.elapsed, pixelScale, this.introProgress, ornamentScatter);
    this.treeCrownStar.update(
      this.elapsed,
      this.introProgress,
      ornamentScatter,
      this.lerpState.starBody,
      this.lerpState.ribbonColor
    );
    this.treeOrbitHalo.update(this.elapsed, this.introProgress, ornamentScatter, this.lerpState.ribbonColor);
    this.heartCenterBadge.update(this.elapsed, this.heartFactor);
  }

  resolvePhotoAtNDC(ndcX, ndcY, padding = 0) {
    const starDepth = this.treeParticles.starBodyDepthAtNDC(this.camera, ndcX, ndcY,
      this.renderW, this.renderH, this.starPointLimit);
    return this.photoWall.pickAtScreenPoint(this.camera, ndcX, ndcY, this.canvas.clientHeight, padding, starDepth);
  }

  resolveHandPhotoAtNDC(ndcX, ndcY) {
    return this.resolvePhotoAtNDC(ndcX, ndcY, 10);
  }

  focusPhoto(photoId, fromPinch = false) {
    if (!photoId || !this.photoWall.hasVisiblePhotos() ||
      !this.photoWall.items.some((item) => item.id === photoId)) return false;
    this.photoFireworks.stop();
    if (this.mode !== 'FOCUS') {
      this.modeBeforeFocus = this.mode;
    }
    this.focusedPhotoId = photoId;
    this.hoveredPhotoId = null;
    this._reticleVisible = false;
    this.photoFocusFromPinch = fromPinch;
    this.photoReleaseAt = Infinity;
    this.mode = 'FOCUS';
    // 立即刹住相机惯性，让聚焦照片稳稳停在镜头正前方
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.targetDistance = this.distance;
    this.onReticleUpdate({ visible: false });
    this.onFocusChange(photoId);
    this._emitStatus();
    return true;
  }

  grabNearestPhoto(ndcX = 0, ndcY = 0, strictTarget = false) {
    if (!this.photoWall.hasVisiblePhotos()) return false;
    let id = null;
    if (strictTarget) {
      if (this.mode !== 'SCATTER') return false;
      const aim = this._reticleVisible ? this._handAim : null;
      id = aim && this.hoveredPhotoId;
      if (!id) {
        this.triggerSparkAtNDC(aim ? aim.x * 2 - 1 : ndcX, aim ? 1 - aim.y * 2 : ndcY);
        return false;
      }
    } else {
      id = this.photoWall.pickNearestToScreenPoint(this.camera, ndcX, ndcY, this.focusedPhotoId);
    }
    if (!id) return false;
    return this.focusPhoto(id, strictTarget);
  }

  releasePinchedPhoto() {
    if (this.mode !== 'FOCUS' || !this.photoFocusFromPinch) return;
    this.photoFocusFromPinch = false;
    const flipRemaining = this.photoWall.focusFlipRemaining(this.focusedPhotoId);
    if (flipRemaining > 0) {
      this.photoReleaseAt = this.elapsed + flipRemaining + 0.55;
    } else {
      this.exitFocus();
    }
  }

  exitFocus(nextMode) {
    if (this.mode !== 'FOCUS' && !this.focusedPhotoId) return;
    const target = nextMode || this.modeBeforeFocus || 'TREE';
    this.focusedPhotoId = null;
    this.photoFocusFromPinch = false;
    this.photoReleaseAt = Infinity;
    this.mode = target === 'SCATTER' ? 'SCATTER' : 'TREE';
    this.onFocusChange(null);
    this._emitStatus();
  }

  setAutoRotate(v) {
    this.autoRotate = Boolean(v);
  }

  resetView() {
    this.focusedPhotoId = null;
    this.targetYaw = -Math.PI / 2;
    this.targetPitch = 0.36;
    this.targetDistance = this._defaultDistance();
    this.setMode('TREE');
  }

  replayIntro() {
    this.focusedPhotoId = null;
    this.setMode('TREE');
    this.introElapsed = 0;
    this.introProgress = 0;
    this.introStarBurstDone = false;
    this.introUiRevealed = false;
    this.introCompleted = false;
    this.nameMeteorShower?.resetIntroState?.();
    const baseDist = this._defaultDistance();
    this.yaw = -Math.PI * 0.85;
    this.pitch = 0.20;
    this.distance = baseDist * 1.22;
    this.targetYaw = -Math.PI / 2;
    this.targetPitch = 0.36;
    this.targetDistance = baseDist;
    this.onIntroStart();
  }

  _resolveWorldPointAtNDC(ndcX, ndcY) {
    this._ndc.set(clamp(ndcX, -0.95, 0.95), clamp(ndcY, -0.95, 0.95));
    this._raycaster.setFromCamera(this._ndc, this.camera);

    const centerY = this._isPortraitPhone() ? 5.15 : 4.35;
    this._tmpVec.set(0, centerY, 0);
    this.camera.getWorldDirection(this._camDir);
    this._hitPlane.setFromNormalAndCoplanarPoint(this._camDir.negate(), this._tmpVec);

    if (this._raycaster.ray.intersectPlane(this._hitPlane, this._hitPoint)) {
      this._hitPoint.x = clamp(this._hitPoint.x, -8, 8);
      this._hitPoint.y = clamp(this._hitPoint.y, 0.3, 10.6);
      this._hitPoint.z = clamp(this._hitPoint.z, -8, 8);
    } else {
      this._hitPoint.copy(this._tmpVec);
    }
    return this._hitPoint;
  }

  triggerSparkAtClient(clientX, clientY) {
    this._setPointerNDC(clientX, clientY);
    this.triggerSparkAtNDC(this._ndc.x, this._ndc.y);
    this.onCanvasSpark({ clientX, clientY, isHeart: this._sparkToggle++ % 2 === 0 });
  }

  _setPointerNDC(clientX, clientY) {
    const [x, y] = canvasPoint(this.canvas, clientX, clientY);
    this._ndc.x = x / Math.max(1, this.canvas.clientWidth) * 2 - 1;
    this._ndc.y = 1 - y / Math.max(1, this.canvas.clientHeight) * 2;
  }

  triggerSparkAtNDC(ndcX, ndcY) {
    const pt = this._resolveWorldPointAtNDC(ndcX, ndcY);
    // 1. 精致 3D 双环星纹光印
    this.clickRipples.trigger(pt, 3.05, this.lerpState.ribbonColor, this.lerpState.starBody);
    // 2. 细腻克制的星屑微闪
    this.sparkBurst.triggerGentleMist(pt, this.targetTheme.sparkColors, 22);
    // 3. 特色 3D 诗意主动画（星光蝶舞 / 樱雪星瓣 / 指尖星座）
    if (this.clickEffectStyle === 'petals') {
      this.sakuraPetals.spawn(pt, 14, this.lerpState.palette[1], this.lerpState.palette[2]);
    } else if (this.clickEffectStyle === 'constellation') {
      this.constellation.addStar(pt, this.lerpState.ribbonColor);
    } else {
      this.butterflies.spawn(pt, 3, this.lerpState.palette[1], this.lerpState.palette[0]);
    }
    // 4. 树体零形变温柔星光余晖
    this.treeParticles.triggerPulse(pt);
    this.onSpark(pt);
  }

  applyHandInput(hand, dt) {
    const showReticle = Boolean(
      hand?.detected && this.mode === 'SCATTER' && this.photoWall.shouldRender()
    );

    if (showReticle) {
      const aim = this._handAim;
      if (!this._reticleVisible) {
        aim.set(hand.pointerX, hand.pointerY);
      } else if (!hand.aimFrozen) {
        const dx = hand.pointerX - aim.x;
        const dy = hand.pointerY - aim.y;
        const distance = Math.hypot(dx * this.canvas.clientWidth, dy * this.canvas.clientHeight);
        if (distance > 2.5) {
          const rate = 14 + 8 * clamp((distance - 8) / 48, 0, 1);
          const step = (1 - Math.exp(-dt * rate)) * (1 - 2.5 / distance);
          aim.x += dx * step;
          aim.y += dy * step;
        }
      }
      // 显示和命中共用同一准星坐标，捏合只读取已经显示的锁定结果。
      const previous = this.hoveredPhotoId;
      this.hoveredPhotoId = this.resolveHandPhotoAtNDC(aim.x * 2 - 1, 1 - aim.y * 2);
      if (this.hoveredPhotoId && !previous) {
        this.targetYaw = this.yaw;
        this.targetPitch = this.pitch;
        this.targetDistance = this.distance;
      }
      this._reticleVisible = true;
      this.onReticleUpdate({
        visible: true,
        x: aim.x,
        y: aim.y,
        locked: Boolean(this.hoveredPhotoId),
        pinching: Boolean(hand.pinching),
      });
    } else {
      this.hoveredPhotoId = null;
      this._reticleVisible = false;
      this.onReticleUpdate({ visible: false });
    }

    if (!hand || !hand.detected) {
      this._handDetected = false;
      this._handSmoothX = null;
      this._handSmoothY = null;
      this._handMovingX = false;
      this._handMovingY = false;
      return;
    }
    this._handDetected = true;
    // 瞄准和捏合期间暂停手势带动的镜头旋转与缩放，并同步锚点避免松手跳变。
    if (this.mode === 'FOCUS' || hand.pinching || (showReticle && (hand.aimFrozen || this.hoveredPhotoId))) {
      this._handSmoothX = hand.x;
      this._handSmoothY = hand.y;
      this._handMovingX = false;
      this._handMovingY = false;
      return;
    }
    if (this._handSmoothX == null || this._handSmoothY == null) {
      this._handSmoothX = hand.x;
      this._handSmoothY = hand.y;
      this._handMovingX = false;
      this._handMovingY = false;
    } else {
      const startDead = 0.016;
      const stopDead = 0.002;
      const yawGain = 2.72;
      const pitchGain = 0.98;
      const follow = 1 - Math.exp(-dt * 18);

      const diffX = hand.x - this._handSmoothX;
      if (!this._handMovingX && Math.abs(diffX) > startDead) {
        this._handMovingX = true;
      }
      if (this._handMovingX) {
        if (Math.abs(diffX) <= stopDead) {
          this._handSmoothX = hand.x;
          this._handMovingX = false;
        } else {
          const stepX = clamp(diffX * follow, -0.25, 0.25);
          this._handSmoothX += stepX;
          this.targetYaw -= stepX * yawGain;
        }
      }

      const diffY = hand.y - this._handSmoothY;
      if (!this._handMovingY && Math.abs(diffY) > startDead) {
        this._handMovingY = true;
      }
      if (this._handMovingY) {
        if (Math.abs(diffY) <= stopDead) {
          this._handSmoothY = hand.y;
          this._handMovingY = false;
        } else {
          const stepY = clamp(diffY * follow, -0.25, 0.25);
          this._handSmoothY += stepY;
          this.targetPitch = clamp(this.targetPitch + stepY * pitchGain, -0.08, 1.12);
        }
      }
    }
    if (hand.zoomFactor !== null && hand.zoomFactor !== undefined && this.mode !== 'FOCUS') {
      const desiredDist = 33.5 - hand.zoomFactor * (33.5 - 16.0);
      const zoomDamp = 1 - Math.exp(-dt * 4.5);
      this.targetDistance = clamp(
        this.targetDistance + (desiredDist - this.targetDistance) * zoomDamp,
        12,
        36
      );
    }
  }

  captureTreePosterFrame() {
    const prevYaw = this.yaw;
    const prevPitch = this.pitch;
    const prevDist = this.distance;
    const prevScatter = this.scatterFactor;
    const prevHeart = this.heartFactor;
    const prevIntro = this.introProgress;
    const prevMeteorVis = this.nameMeteorShower.group.visible;
    const prevBadgeVis = this.heartCenterBadge.group.visible;
    const prevLanternVis = this.skyLanterns.group.visible;
    const prevWandVis = this.starlightWand.group.visible;
    const prevGiftVis = this.giftBoxes.group.visible;
    const prevRippleVis = this.clickRipples.group.visible;
    const prevButterflyVis = this.butterflies.group.visible;
    const prevPetalVis = this.sakuraPetals.group.visible;
    const prevConstelVis = this.constellation.group.visible;
    const prevGeminiVis = this.gemini.group.visible;
    const prevPhotoVisible = this.photoWall.visible;
    const prevAnyOpacity = this.photoWall.anyOpacityVisible;
    const prevGroupVisible = this.photoWall.group.visible;
    const pixelScale = (this.renderH * 0.5) / Math.tan((47 * Math.PI) / 360);

    try {
      this.yaw = -Math.PI / 2;
      this.pitch = 0.22;
      this.distance = 25.5;
      this.scatterFactor = 0;
      this.heartFactor = 0;
      this.introProgress = 1;
      this.nameMeteorShower.group.visible = false;
      this.heartCenterBadge.group.visible = false;
      this.skyLanterns.group.visible = false;
      this.starlightWand.group.visible = false;
      this.giftBoxes.group.visible = false;
      this.clickRipples.group.visible = false;
      this.butterflies.group.visible = false;
      this.sakuraPetals.group.visible = false;
      this.constellation.group.visible = false;
      this.gemini.group.visible = false;
      this.photoWall.setVisible(false);
      this.treeParticles.update(0, this.elapsed, pixelScale, 0, 1, -1, 0, 0);
      this.ribbonMesh.update(this.elapsed, 0, this.lerpState.ribbonColor, 1);
      this._updateCamera(false);
      this._renderFrame(false);

      const glCanvas = this.renderer.domElement;
      const pic = document.createElement('canvas');
      pic.width = glCanvas.width;
      pic.height = glCanvas.height;
      const ctx = pic.getContext('2d');
      if (!ctx) throw new Error('无法创建海报画布');
      ctx.drawImage(glCanvas, 0, 0);
      return pic;
    } finally {
      this.yaw = prevYaw;
      this.pitch = prevPitch;
      this.distance = prevDist;
      this.scatterFactor = prevScatter;
      this.heartFactor = prevHeart;
      this.introProgress = prevIntro;
      this.nameMeteorShower.group.visible = prevMeteorVis;
      this.heartCenterBadge.group.visible = prevBadgeVis;
      this.skyLanterns.group.visible = prevLanternVis;
      this.starlightWand.group.visible = prevWandVis;
      this.giftBoxes.group.visible = prevGiftVis;
      this.clickRipples.group.visible = prevRippleVis;
      this.butterflies.group.visible = prevButterflyVis;
      this.sakuraPetals.group.visible = prevPetalVis;
      this.constellation.group.visible = prevConstelVis;
      this.gemini.group.visible = prevGeminiVis;
      this.photoWall.visible = prevPhotoVisible;
      this.photoWall.anyOpacityVisible = prevAnyOpacity;
      this.photoWall.group.visible = prevGroupVisible;
      this._updateTree(0, pixelScale);
      this._updateCamera();
      this._renderFrame();
    }
  }

  captureScreenshot(greetingText, greetingStyle) {
    this._updateCamera();
    this._renderFrame();

    const glCanvas = this.renderer.domElement;
    const pic = document.createElement('canvas');
    pic.width = glCanvas.width;
    pic.height = glCanvas.height;
    const ctx = pic.getContext('2d');
    if (!ctx) throw new Error('无法创建图片绘图环境');

    ctx.drawImage(glCanvas, 0, 0);

    if (greetingText && greetingStyle) {
      const sx = pic.width / Math.max(1, this.canvas.clientWidth);
      const sy = pic.height / Math.max(1, this.canvas.clientHeight);
      const rect = greetingStyle.rect;
      const rotated = isLandscapeRotated();
      const [left, top] = canvasPoint(this.canvas, rotated ? rect.right : rect.left, rect.top);
      const textHeight = rotated ? rect.width : rect.height;
      const fontPx = Math.max(16, parseFloat(greetingStyle.fontSize) * sx);

      ctx.save();
      ctx.font = `italic ${fontPx}px ${greetingStyle.fontFamily}`;
      ctx.fillStyle = greetingStyle.color;
      ctx.shadowColor = greetingStyle.glowColor;
      ctx.shadowBlur = 14 * sx;
      ctx.textBaseline = 'alphabetic';

      const textX = greetingStyle.centered ? pic.width / 2 : left * sx;
      ctx.textAlign = greetingStyle.centered ? 'center' : 'left';
      ctx.fillText(greetingText, textX, (top + textHeight * 0.80) * sy);
      ctx.restore();
    }

    pic.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Christmas-Tree-${this.themeId}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  }

  _lerpTheme(dt) {
    const k = 1 - Math.exp(-dt * 5.2);
    const t = this.targetTheme;
    const tmp = this._tmpVec;

    for (let i = 0; i < 5; i++) {
      tmp.set(t.palette[i][0], t.palette[i][1], t.palette[i][2]);
      this.lerpState.palette[i].lerp(tmp, k);
    }
    this.lerpState.starBody.lerp(tmp.set(...t.starBody), k);
    this.lerpState.starCore.lerp(tmp.set(...t.starCore), k);
    this.lerpState.skyBase.lerp(tmp.set(...t.skyBase), k);
    this.lerpState.skyGlow.lerp(tmp.set(...t.skyGlow), k);
    this.lerpState.floorHaze.lerp(tmp.set(...t.floorHaze), k);
    this.lerpState.ribbonColor.lerp(tmp.set(...t.ribbonColor), k);

    this.treeParticles.setLerpedTheme(
      this.lerpState.palette,
      this.lerpState.starBody,
      this.lerpState.starCore,
      this.lerpState.skyGlow
    );

    const cu = this.compositeMat.uniforms;
    cu.u_skyBase.value.copy(this.lerpState.skyBase);
    cu.u_skyGlow.value.copy(this.lerpState.skyGlow);
    cu.u_floorHaze.value.copy(this.lerpState.floorHaze);
  }

  _updateCamera(frameTree = true) {
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);

    const targetY = this._isPortraitPhone() ? 5.15 : 4.25;
    const wide = frameTree && !this.mobile && window.innerWidth > 820
      ? clamp((this.camera.aspect - 1.1) / 0.45, 0, 1)
      : 0;
    const distance = this.distance / (1 + 0.12 * wide * (1 - this.scatterFactor));
    this.camera.position.set(
      distance * cp * cy,
      targetY + distance * sp,
      distance * cp * sy
    );
    this.camera.lookAt(0, targetY, 0);
  }

  setGesturePerformanceMode(active) {
    const next = Boolean(active);
    if (this.gesturePerformanceMode === next) return;
    this.gesturePerformanceMode = next;
    this._resize();
  }

  _resize() {
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight);

    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.medium;
    let dpr = Math.min(window.devicePixelRatio || 1, this.mobile ? Math.min(1.2, preset.maxDpr) : preset.maxDpr);
    let maxDim = this.mobile ? 960 : preset.maxDim;
    if (this.gesturePerformanceMode) {
      dpr = Math.min(dpr, this.mobile ? 0.95 : 1.15);
      maxDim = Math.min(maxDim, this.mobile ? 760 : 1280);
    }

    let w = Math.max(1, Math.round(cssW * dpr));
    let h = Math.max(1, Math.round(cssH * dpr));
    const capScale = Math.min(1, maxDim / Math.max(w, h));
    w = Math.max(1, Math.round(w * capScale));
    h = Math.max(1, Math.round(h * capScale));

    const portrait = this._isPortraitPhone();
    if (portrait !== this.lastPortrait) {
      this.lastPortrait = portrait;
      this.targetDistance = this._defaultDistance();
    }

    if (w === this.renderW && h === this.renderH) return;
    this.renderW = w;
    this.renderH = h;

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this._rebuildTargets(w, h);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.compositeMat.uniforms.u_aspect.value = w / h;
  }

  _renderFrame(drawPhotoFireworks = true) {
    const hideTree = drawPhotoFireworks && this.photoFireworks.hasPhotos && !this.fireworkCountdown;
    this.treeParticles.setTreeVisible(!hideTree);
    this.ribbonMesh.mesh.visible = !hideTree;
    if (hideTree) {
      if (this.treeOrnaments) this.treeOrnaments.group.visible = false;
      if (this.treeCrownStar) this.treeCrownStar.group.visible = false;
      if (this.treeOrbitHalo) this.treeOrbitHalo.mesh.visible = false;
    }

    // 1. 场景主渲染 -> mainTarget
    this.renderer.setRenderTarget(this.mainTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear(true, false, false);
    this.renderer.render(this.scene, this.camera);

    if (this.bloomReady) {
      // 2. 高亮提取 -> bloomA (1/4 分辨率)
      this.extractMat.uniforms.u_scene.value = this.mainTarget.texture;
      this.quadMesh.material = this.extractMat;
      this.renderer.setRenderTarget(this.bloomA);
      this.renderer.clear(true, false, false);
      this.renderer.render(this.postScene, this.postCamera);

      // 3. 水平 5-tap 高斯模糊 -> bloomB
      this.blurMat.uniforms.u_tex.value = this.bloomA.texture;
      this.blurMat.uniforms.u_step.value.set(1.0 / this.bloomA.width, 0);
      this.quadMesh.material = this.blurMat;
      this.renderer.setRenderTarget(this.bloomB);
      this.renderer.render(this.postScene, this.postCamera);

      // 4. 垂直 5-tap 高斯模糊 -> bloomA
      this.blurMat.uniforms.u_tex.value = this.bloomB.texture;
      this.blurMat.uniforms.u_step.value.set(0, 1.0 / this.bloomB.height);
      this.renderer.setRenderTarget(this.bloomA);
      this.renderer.render(this.postScene, this.postCamera);
    }

    // 5. 最终合成色调映射与宇宙薄雾 -> 屏幕
    this.compositeMat.uniforms.u_scene.value = this.mainTarget.texture;
    this.compositeMat.uniforms.u_bloom.value = this.bloomReady ? this.bloomA.texture : this.mainTarget.texture;
    this.quadMesh.material = this.compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);

    // 6. 独立渲染 3D 照片挂件（绕过 Bloom 与色调映射，树形态下完全跳过零开销）
    if (!hideTree && this.photoWall.shouldRender()) {
      this.renderer.clearDepth();
      this.renderer.render(this.photoScene, this.camera);
    }
    if (drawPhotoFireworks && this.photoFireworks.scene.visible) {
      this.renderer.render(this.photoFireworks.scene, this.photoFireworks.camera);
    }
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);

    this._onVisibility = () => {
      this.lastTs = 0;
    };
    document.addEventListener('visibilitychange', this._onVisibility);

    this._onContextLost = (e) => {
      e.preventDefault();
      this.active = false;
      this.onError('图形上下文丢失，请刷新页面重新加载星河。');
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost);

    this._onPointerDown = (e) => {
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}

      // 仙女棒画笔模式：单指或鼠标左键直接在 3D 夜空挥洒星光（双指仍可缩放，右键仍可旋转）
      const canDraw = this.starlightWand.enabled &&
        this.dragging.size === 0 &&
        (e.pointerType !== 'mouse' || e.button === 0);
      if (canDraw) {
        this._wandPointerId = e.pointerId;
        this._setPointerNDC(e.clientX, e.clientY);
        const pt = this._resolveWorldPointAtNDC(this._ndc.x, this._ndc.y);
        this.starlightWand.beginStroke(pt, this.camera);
        this.onWandNote(clamp((this._ndc.y + 1) * 0.5, 0, 1));
        this.onWandStateChange({
          enabled: this.starlightWand.enabled,
          paletteId: this.starlightWand.paletteId,
          count: this.starlightWand.strokeCount,
        });
        return;
      }

      this.dragging.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.dragging.size === 1) {
        this.pointerDownMeta = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      } else {
        this.pointerDownMeta = null;
        this._cancelCharge();
      }
      if (this.dragging.size === 2) {
        const pts = [...this.dragging.values()];
        this.lastPinchDist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      }
    };

    this._onPointerMove = (e) => {
      // 仙女棒正在作画
      if (this._wandPointerId === e.pointerId && this.starlightWand.drawing) {
        this._setPointerNDC(e.clientX, e.clientY);
        const pt = this._resolveWorldPointAtNDC(this._ndc.x, this._ndc.y);
        if (this.starlightWand.addPoint(pt, this.camera)) {
          this.onWandNote(clamp((this._ndc.y + 1) * 0.5, 0, 1));
        }
        this._pointerWorld.copy(pt);
        this._pointerLastMoveAt = performance.now();
        return;
      }

      // 普通模式下悬停滑动：驱动可触摸魔法星海 GPU 磁力波纹 & 3D 礼盒高亮提示
      if (!this.dragging.has(e.pointerId)) {
        if (e.pointerType === 'mouse' && this.introProgress >= 0.72 && !this.photoFireworks.playing && this.mode !== 'FOCUS') {
          this._setPointerNDC(e.clientX, e.clientY);
          const pt = this._resolveWorldPointAtNDC(this._ndc.x, this._ndc.y);
          this._pointerWorld.copy(pt);
          this._pointerLastMoveAt = performance.now();
          const hitGift = this.giftBoxes.setHoverAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.canvas.clientWidth || window.innerWidth,
            this.canvas.clientHeight || window.innerHeight
          );
          const hitGemini = this.gemini.setHoverAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.canvas.clientWidth || window.innerWidth,
            this.canvas.clientHeight || window.innerHeight
          );
          this.canvas.classList.toggle('is-hover-interactive', hitGift >= 0 || hitGemini);
        }
        return;
      }
      const prev = this.dragging.get(e.pointerId);
      const dx = e.clientX - prev[0];
      const dy = e.clientY - prev[1];
      this.dragging.set(e.pointerId, [e.clientX, e.clientY]);

      if (this.pointerDownMeta) {
        const distFromDown = Math.hypot(e.clientX - this.pointerDownMeta.x, e.clientY - this.pointerDownMeta.y);
        if (distFromDown > 9) {
          this.pointerDownMeta.moved = true;
          this._cancelCharge();
        }
      }

      if (this.dragging.size === 1) {
        const yawDir = e.pointerType === 'touch' || this.mobile ? 1 : -1;
        const rotated = isLandscapeRotated();
        this.targetYaw += (rotated ? dy : dx) * 0.0065 * yawDir;
        this.targetPitch = clamp(this.targetPitch + (rotated ? -dx : dy) * 0.0048, -0.08, 1.12);
      } else if (this.dragging.size === 2) {
        const pts = [...this.dragging.values()];
        const d = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
        if (this.lastPinchDist) {
          this.targetDistance = clamp(this.targetDistance + (this.lastPinchDist - d) * 0.045, 12, 36);
        }
        this.lastPinchDist = d;
      }
    };

    this._onPointerUp = (e) => {
      if (this._wandPointerId === e.pointerId) {
        this._wandPointerId = null;
        this.starlightWand.endStroke();
        this.onWandStateChange({
          enabled: this.starlightWand.enabled,
          paletteId: this.starlightWand.paletteId,
          count: this.starlightWand.strokeCount,
        });
        return;
      }

      const meta = this.pointerDownMeta;
      const wasCharging = this._chargeState.active;
      const chargeProgress = this._chargeState.progress;
      this._cancelCharge();

      if (wasCharging && e.type === 'pointerup' && chargeProgress >= 0.22) {
        this._setPointerNDC(e.clientX, e.clientY);
        const pt = this._resolveWorldPointAtNDC(this._ndc.x, this._ndc.y);
        const scale = 1.05 + chargeProgress * 0.55;
        this.sparkBurst.triggerHeart(pt, this.camera, this.targetTheme.sparkColors, scale, true);
        this.treeParticles.triggerPulse(pt);
        const fullCharge = chargeProgress >= 0.9;
        if (fullCharge) {
          this.nameMeteorShower.launchWave(this.camera);
        }
        this.onChargeRelease({
          clientX: e.clientX,
          clientY: e.clientY,
          progress: chargeProgress,
          fullCharge,
          pan: clamp(this._ndc.x * 0.75, -0.75, 0.75),
        });
      } else if (this.dragging.size === 1 && meta && !meta.moved && performance.now() - meta.t < 340) {
        this._setPointerNDC(e.clientX, e.clientY);
        let handled = false;

        // 1. 优先判定是否抓中了正在飞行的「王 · 玉 · 婷」流星
        if (this.introProgress >= 0.72 && !this.photoFireworks.playing && this.mode !== 'FOCUS') {
          const caught = this.nameMeteorShower.pickAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.canvas.clientWidth || window.innerWidth,
            this.canvas.clientHeight || window.innerHeight,
            this.mobile
          );
          if (caught) {
            this.sparkBurst.triggerHeart(caught.worldPos, this.camera, this.targetTheme.sparkColors, 1.15, true);
            this.treeParticles.triggerPulse(caught.worldPos);
            this.onMeteorCaught(caught);
            handled = true;
          }
        }

        // 2. 照片画廊点击聚焦 / 退出聚焦
        if (
          !handled &&
          this.photoWall.shouldRender() &&
          (this.mode === 'SCATTER' || this.mode === 'FOCUS') &&
          this.introProgress >= 0.72
        ) {
          const hitId = this.resolvePhotoAtNDC(this._ndc.x, this._ndc.y, 4);
          if (this.mode === 'FOCUS') {
            this.exitFocus();
            handled = true;
          } else if (hitId) {
            handled = this.focusPhoto(hitId);
          }
        }

        // 2b. 点击树底悬浮 3D 盲盒礼盒开箱
        if (!handled && this.mode === 'TREE' && this.introProgress >= 0.72 && !this.photoFireworks.playing) {
          const giftIdx = this.giftBoxes.pickAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.canvas.clientWidth || window.innerWidth,
            this.canvas.clientHeight || window.innerHeight,
            this.mobile
          );
          if (giftIdx >= 0) {
            this.giftBoxes.openBox(giftIdx);
            handled = true;
          }
        }

        // 2c. 点击空中 3D 许愿孔明灯查看完整心愿
        if (!handled && this.introProgress >= 0.72 && !this.photoFireworks.playing && this.mode !== 'FOCUS') {
          const lantern = this.skyLanterns.pickAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.canvas.clientWidth || window.innerWidth,
            this.canvas.clientHeight || window.innerHeight,
            this.mobile
          );
          if (lantern) {
            this.sparkBurst.trigger(lantern.worldPos, this.targetTheme.sparkColors);
            this.onLanternTap(lantern);
            handled = true;
          }
        }

        // 2d. 点击夜空 3D 双子座星图：原地唤醒双子守护星与星语
        if (!handled && this.introProgress >= 0.72 && !this.photoFireworks.playing && this.mode !== 'FOCUS') {
          const hitStar = this.gemini.pickAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.canvas.clientWidth || window.innerWidth,
            this.canvas.clientHeight || window.innerHeight,
            this.mobile
          );
          if (hitStar) {
            this.igniteGemini(false);
            handled = true;
          }
        }

        // 3. 树顶五角星彩蛋：轻点五角星变身 3D 银河大爱心
        if (!handled && this.mode === 'TREE' && this.introProgress >= 0.85 && !this.photoFireworks.playing) {
          const starDepth = this.treeParticles.starBodyDepthAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.renderW,
            this.renderH,
            this.starPointLimit
          );
          if (Number.isFinite(starDepth)) {
            this.sparkBurst.triggerHeart(this._crownVec, this.camera, this.targetTheme.sparkColors, 1.25, true);
            this.treeParticles.triggerPulse(this._crownVec);
            this.setMode('HEART');
            this.onHeartEgg();
            handled = true;
          }
        }

        // 3b. 点击树身 3D 挂件（彩球 / 立体小爱心 / 水晶冰棱）：弹性拨动摇晃 + 溅落星粉 + 水晶叮咚
        if (!handled && this.mode === 'TREE' && this.introProgress >= 0.82 && !this.photoFireworks.playing) {
          const hitOrnament = this.treeOrnaments.pickAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.canvas.clientWidth || window.innerWidth,
            this.canvas.clientHeight || window.innerHeight,
            this.mobile
          );
          if (hitOrnament) {
            this.sparkBurst.triggerGentleMist(hitOrnament.worldPos, this.targetTheme.sparkColors, 20);
            this.clickRipples.trigger(hitOrnament.worldPos, 1.85, this.lerpState.ribbonColor, this.lerpState.starBody);
            this.onOrnamentTap(hitOrnament);
            handled = true;
          }
        }

        // 4. 轻点空白：撒心形/星光星爆，双击天空召唤「王 · 玉 · 婷」流星
        if (!handled) {
          if (e.type === 'pointerup') this.onCanvasTap();
          this.triggerSparkAtClient(e.clientX, e.clientY);
          const nowMs = performance.now();
          if (
            this._lastTapMeta &&
            nowMs - this._lastTapMeta.t < 360 &&
            Math.hypot(e.clientX - this._lastTapMeta.x, e.clientY - this._lastTapMeta.y) < 48 &&
            this.introProgress >= 0.85 &&
            !this.photoFireworks.playing
          ) {
            this.nameMeteorShower.launchWave(this.camera);
            this._lastTapMeta = null;
          } else {
            this._lastTapMeta = { x: e.clientX, y: e.clientY, t: nowMs };
          }
        }
      }
      this.dragging.delete(e.pointerId);
      if (this.dragging.size < 2) this.lastPinchDist = 0;
      if (this.dragging.size === 0) this.pointerDownMeta = null;
    };

    this._onWheel = (e) => {
      e.preventDefault();
      this.targetDistance = clamp(this.targetDistance + e.deltaY * 0.013, 12, 36);
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('lostpointercapture', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _startLoop() {
    const tick = (now) => {
      if (!this.active) return;
      this.rafId = requestAnimationFrame(tick);

      const dt = this.lastTs ? Math.min((now - this.lastTs) / 1000, 0.08) : 0.016;
      this.lastTs = now;
      this.elapsed += dt;
      if (this.elapsed >= this.photoReleaseAt) this.exitFocus();

      // 开场生长动画推进
      if (this.introProgress < 1) {
        this.introElapsed += dt;
        this.introProgress = Math.min(1, this.introElapsed / this.introDuration);

        if (!this.introStarBurstDone && this.introProgress >= 0.74) {
          this.introStarBurstDone = true;
          this.sparkBurst.trigger(this._crownVec, this.targetTheme.sparkColors);
          this.treeParticles.triggerPulse(this._crownVec);
        }
        if (!this.introUiRevealed && this.introProgress >= 0.72) {
          this.introUiRevealed = true;
          this.onIntroReveal();
        }
        if (this.introProgress >= 1 && !this.introCompleted) {
          this.introCompleted = true;
          this.onIntroComplete();
        }
      }

      if (!this.dragging.size && !this._handDetected && this.autoRotate && this.mode !== 'FOCUS' && !this.hoveredPhotoId) {
        const rotSpeed = this.mode === 'SCATTER' ? 0.045 : 0.08;
        this.targetYaw += dt * rotSpeed;
      }

      const camDamp = 1 - Math.exp(-dt * (this.introProgress < 0.9 ? 3.2 : 11.0));
      this.yaw += (this.targetYaw - this.yaw) * camDamp;
      this.pitch += (this.targetPitch - this.pitch) * camDamp;
      this.distance += (this.targetDistance - this.distance) * camDamp;

      const targetScatter =
        this.mode === 'SCATTER' || (this.mode === 'FOCUS' && this.modeBeforeFocus === 'SCATTER')
          ? 1.0
          : 0.0;
      this.scatterFactor += (targetScatter - this.scatterFactor) * (1 - Math.exp(-dt * 3.4));
      const targetHeart = this.mode === 'HEART' ? 1.0 : 0.0;
      this.heartFactor += (targetHeart - this.heartFactor) * (1 - Math.exp(-dt * 3.2));

      // 长按蓄力放双层爱心烟花状态推进
      if (
        this.dragging.size === 1 &&
        this.pointerDownMeta &&
        !this.pointerDownMeta.moved &&
        this.introProgress >= 0.72 &&
        this.mode !== 'FOCUS' &&
        !this.photoFireworks.playing
      ) {
        const heldSec = (performance.now() - this.pointerDownMeta.t) / 1000;
        if (heldSec >= 0.30) {
          const progress = clamp((heldSec - 0.30) / 0.85, 0, 1);
          this._chargeState.active = true;
          this._chargeState.clientX = this.pointerDownMeta.x;
          this._chargeState.clientY = this.pointerDownMeta.y;
          this._chargeState.progress = progress;
          this._chargeState.emitAccum += dt * 32;
          if (this._chargeState.emitAccum >= 1) {
            this._chargeState.emitAccum = 0;
            this._setPointerNDC(this.pointerDownMeta.x, this.pointerDownMeta.y);
            const pt = this._resolveWorldPointAtNDC(this._ndc.x, this._ndc.y);
            this.sparkBurst.triggerChargeSwirl(pt, this.camera, this.targetTheme.sparkColors, progress);
          }
          this.onChargeUpdate({
            active: true,
            x: this.pointerDownMeta.x,
            y: this.pointerDownMeta.y,
            progress,
          });
        }
      } else if (this._chargeState.active) {
        this._cancelCharge();
      }

      const treeReady = this.introCompleted && this.scatterFactor < 0.03 && this.heartFactor < 0.03;
      this._advanceCountdown(dt, treeReady);
      const showReady = treeReady && !this.fireworkCountdown;
      this.photoFireworks.update(dt, showReady, this.renderW, this.renderH, this.targetTheme.accent);

      this._lerpTheme(dt);
      this._updateCamera();

      const pixelScale = (this.renderH * 0.5) / Math.tan((47 * Math.PI) / 360);
      this.compositeMat.uniforms.u_time.value = this.elapsed;

      // 光标触碰魔法星海磁力场平滑淡入淡出
      const pointerFresh = performance.now() - this._pointerLastMoveAt < 260 && this.dragging.size === 0;
      const targetForce = pointerFresh && this.introProgress >= 0.72 && !this.photoFireworks.playing ? 1.0 : 0.0;
      this._pointerForce += (targetForce - this._pointerForce) * (1 - Math.exp(-dt * (targetForce > 0 ? 11.0 : 4.5)));
      this.treeParticles.setPointerField(this._pointerWorld, this._pointerForce);

      this._updateTree(dt, pixelScale);
      this.sparkBurst.update(dt, pixelScale);
      for (const star of this.shootingStars) {
        star.update(dt, this.camera, this.introProgress, this.lerpState.ribbonColor);
      }
      const suppressMeteors = this.photoFireworks.playing || this.mode === 'FOCUS';
      this.nameMeteorShower.update(
        dt,
        this.camera,
        pixelScale,
        this.introProgress,
        this.lerpState.ribbonColor,
        this.lerpState.starBody,
        this.targetTheme.sparkColors,
        suppressMeteors
      );
      this.skyLanterns.update(dt, this.introProgress, suppressMeteors);
      this.starlightWand.update(dt, this.camera, pixelScale, suppressMeteors);
      const hideGifts = Math.max(this.scatterFactor, this.heartFactor, suppressMeteors ? 1 : 0);
      this.giftBoxes.update(dt, this.introProgress, hideGifts);
      this.clickRipples.update(dt, this.camera, suppressMeteors);
      this.butterflies.update(dt, suppressMeteors);
      this.sakuraPetals.update(dt, suppressMeteors);
      this.constellation.update(dt, this.camera, suppressMeteors);
      this.gemini.update(dt, this.camera, this.introProgress, this._isPortraitPhone(), suppressMeteors);
      this.photoWall.update(
        dt,
        this.elapsed,
        this.camera,
        this.mode,
        this.focusedPhotoId,
        this.scatterFactor,
        this.introProgress,
        this.hoveredPhotoId
      );
      this._renderFrame();
      if (!this._firstFrameRendered) {
        this._firstFrameRendered = true;
        this.onFirstFrame();
      }

      // 每 500ms 刷新一次 FPS
      this.fpsFrames++;
      const fpsElapsed = now - this.fpsWindowStart;
      if (fpsElapsed >= 500) {
        this.currentFps = Math.round((this.fpsFrames * 1000) / fpsElapsed);
        this.fpsFrames = 0;
        this.fpsWindowStart = now;
        this._emitStatus();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose() {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('lostpointercapture', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
    this.quadMesh.geometry.dispose();
    this.treeParticles.dispose();
    this.ribbonMesh.dispose();
    this.treeOrnaments.dispose();
    this.treeCrownStar.dispose();
    this.treeOrbitHalo.dispose();
    this.sparkBurst.dispose();
    for (const star of this.shootingStars) star.dispose();
    this.nameMeteorShower.dispose();
    this.heartCenterBadge.dispose();
    this.skyLanterns.dispose();
    this.starlightWand.dispose();
    this.giftBoxes.dispose();
    this.clickRipples.dispose();
    this.butterflies.dispose();
    this.sakuraPetals.dispose();
    this.constellation.dispose();
    this.gemini.dispose();
    this.photoWall.dispose();
    this.photoFireworks.dispose();
    this.renderer.dispose();
  }
}
