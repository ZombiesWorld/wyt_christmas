import * as THREE from 'three';
import {
  PINK_MOODS,
  PINK_QUALITY_PRESETS,
  CAMERA_PRESETS,
  DEFAULT_ATMOSPHERE,
} from './presets.js';
import {
  TREE_METRICS,
  buildPinkTreeGeometry,
  buildBokehGeometry,
  buildSnowflakeGeometry,
} from './PinkTreeGeometry.js';
import {
  INTRO_TIMING,
  computeIntroPhase,
  buildIntroRibbonGeometry,
  buildIntroRibbonDustGeometry,
  INTRO_RIBBON_VS,
  INTRO_RIBBON_FS,
  INTRO_DUST_VS,
  INTRO_DUST_FS,
  BURST_FLASH_VS,
  BURST_FLASH_FS,
} from './IntroRibbon.js';
import {
  PINK_PARTICLE_VS,
  PINK_PARTICLE_FS,
  APEX_FLARE_VS,
  APEX_FLARE_FS,
  SNOWFLAKE_VS,
  SNOWFLAKE_FS,
  CHRISTMAS_CLICK_VS,
  CHRISTMAS_CLICK_FS,
  AURORA_VS,
  AURORA_FS,
  BOKEH_VS,
  BOKEH_FS,
  VOLUMETRIC_FOG_VS,
  VOLUMETRIC_FOG_FS,
  POST_QUAD_VS,
  BLOOM_EXTRACT_FS,
  BLOOM_BLUR_FS,
  FINAL_COMPOSITE_FS,
} from './PinkTreeShaders.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const CLICK_SPRITE_POOL = 420;
const MAX_ACTIVE_COMETS = 6;

export class PinkTreeExperience {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.onStats = options.onStats || (() => {});
    this.onError = options.onError || (() => {});

    this.mobile =
      window.matchMedia('(pointer: coarse)').matches ||
      Math.min(window.innerWidth, window.innerHeight) < 680;

    this.qualityId = this.mobile ? 'smooth' : 'high';
    this.moodId = 'neonFantasy';
    this.cameraPresetId = 'cinema';
    this.targetMood = PINK_MOODS[this.moodId];
    this.atmosphere = { ...DEFAULT_ATMOSPHERE };

    // 平滑插值氛围色板（6 色 + 极光双色 + 4 散景色）
    this.lerpMood = {
      palette: this.targetMood.palette.map((c) => new THREE.Vector3(...c)),
      voidBase: new THREE.Vector3(...this.targetMood.voidBase),
      voidGlow: new THREE.Vector3(...this.targetMood.voidGlow),
      fogColor: new THREE.Vector3(...this.targetMood.fogColor),
      rayColor: new THREE.Vector3(...this.targetMood.rayColor),
      auroraColorA: new THREE.Vector3(...this.targetMood.auroraColorA),
      auroraColorB: new THREE.Vector3(...this.targetMood.auroraColorB),
      bokehColors: this.targetMood.bokehColors.map((c) => new THREE.Vector3(...c)),
      bloomStrength: this.targetMood.bloomStrength,
      exposure: this.targetMood.exposure,
    };

    // 开场两段式编排：彩带螺旋上升 -> 树尖爆裂炸现圣诞树
    this.introDuration = INTRO_TIMING.duration;
    this.introElapsed = 0;
    this.introProgress = 0;
    this._introBurstFired = false;
    this._userMovedCamera = false;
    this._warmedUp = false;

    // 轨道相机状态
    const camInit = CAMERA_PRESETS[this.cameraPresetId];
    this.autoRotate = true;
    this.autoOrbitSpeed = camInit.autoOrbitSpeed;
    this.yaw = camInit.yaw - 0.52;
    this.pitch = camInit.pitch - 0.04;
    this.distance = this._isPortrait() ? 25.5 : camInit.distance;
    this.targetY = camInit.targetY;
    this.targetYaw = camInit.yaw;
    this.targetPitch = camInit.pitch;
    this.targetDistance = this._isPortrait() ? 25.5 : camInit.distance;
    this.targetLookY = camInit.targetY;

    // 圣诞许愿星温暖点亮状态（替代水波纹）
    this.wishWarmth = 0;
    this.wishWaveY = TREE_METRICS.starY;
    this.activeComets = [];

    // 交互与指针状态
    this.pointers = new Map();
    this.lastPinchDist = 0;
    this.pointerDownMeta = null;
    this._pointerWorld = new THREE.Vector3(0, 5.2, 0);
    this._pointerForce = 0;
    this._lastHoverTime = 0;
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._hitPlane = new THREE.Plane();
    this._hitPoint = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3(0, this.targetY, 0);
    this._tmpVec = new THREE.Vector3();
    this._crownPos = new THREE.Vector3(0, TREE_METRICS.starY, 0);

    // 渲染循环与统计
    this.elapsed = 0;
    this.lastTs = 0;
    this.active = true;
    this.rafId = 0;
    this.renderW = 1;
    this.renderH = 1;
    this.particleCount = 0;
    this.bokehCount = 0;
    this.snowCount = 0;
    this.fpsFrames = 0;
    this.fpsWindowStart = performance.now();
    this.currentFps = 60;

    this._initRenderer();
    this._initScene();
    this._initIntroShowcase();
    this._initChristmasClickSystem();
    this._initPostprocessing();
    this._bindEvents();

    this.setQuality(this.qualityId);
    this._resize();
    this._startLoop();
  }

  _isPortrait() {
    return this.canvas.clientHeight > this.canvas.clientWidth * 1.12;
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, 1, 0.1, 160);

    // 0. 远空梦幻粉紫极光帷幕（环绕高空，丰富深夜背景纵深感）
    this.auroraGeo = new THREE.CylinderGeometry(36, 36, 17, 64, 1, true);
    this.auroraUniforms = {
      u_time: { value: 0 },
      u_intro: { value: 0 },
      u_intensity: { value: this.atmosphere.fogIntensity },
      u_auroraA: { value: this.lerpMood.auroraColorA.clone() },
      u_auroraB: { value: this.lerpMood.auroraColorB.clone() },
    };
    this.auroraMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.auroraUniforms,
      vertexShader: AURORA_VS,
      fragmentShader: AURORA_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    this.auroraMesh = new THREE.Mesh(this.auroraGeo, this.auroraMat);
    this.auroraMesh.position.y = 14.5;
    this.auroraMesh.renderOrder = 0;
    this.scene.add(this.auroraMesh);

    // 1. 体积雾与丁达尔光束层
    this.fogGroup = new THREE.Group();
    this.fogUniformsList = [];

    const makeFogMat = (mode) => {
      const uniforms = {
        u_time: { value: 0 },
        u_intro: { value: 0 },
        u_intensity: { value: this.atmosphere.fogIntensity },
        u_fogColor: { value: this.lerpMood.fogColor.clone() },
        u_rayColor: { value: this.lerpMood.rayColor.clone() },
        u_mode: { value: mode },
      };
      this.fogUniformsList.push(uniforms);
      return new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: VOLUMETRIC_FOG_VS,
        fragmentShader: VOLUMETRIC_FOG_FS,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
    };

    this.groundFogGeo = new THREE.PlaneGeometry(34, 34);
    this.groundFogMat1 = makeFogMat(0);
    this.groundFogMesh1 = new THREE.Mesh(this.groundFogGeo, this.groundFogMat1);
    this.groundFogMesh1.rotation.x = -Math.PI / 2;
    this.groundFogMesh1.position.y = 0.08;
    this.groundFogMesh1.renderOrder = 1;

    this.groundFogGeo2 = new THREE.PlaneGeometry(24, 24);
    this.groundFogMat2 = makeFogMat(0);
    this.groundFogMesh2 = new THREE.Mesh(this.groundFogGeo2, this.groundFogMat2);
    this.groundFogMesh2.rotation.x = -Math.PI / 2;
    this.groundFogMesh2.position.y = 0.72;
    this.groundFogMesh2.renderOrder = 1;

    this.rayConeOuterGeo = new THREE.ConeGeometry(7.2, 13.6, 48, 1, true);
    this.rayConeOuterMat = makeFogMat(1);
    this.rayConeOuter = new THREE.Mesh(this.rayConeOuterGeo, this.rayConeOuterMat);
    this.rayConeOuter.position.y = 6.2;
    this.rayConeOuter.renderOrder = 2;

    this.rayConeInnerGeo = new THREE.ConeGeometry(4.3, 11.4, 40, 1, true);
    this.rayConeInnerMat = makeFogMat(1);
    this.rayConeInner = new THREE.Mesh(this.rayConeInnerGeo, this.rayConeInnerMat);
    this.rayConeInner.position.y = 5.6;
    this.rayConeInner.renderOrder = 2;

    this.backdropMistGeo = new THREE.PlaneGeometry(20, 22);
    this.backdropMistMat = makeFogMat(2);
    this.backdropMist = new THREE.Mesh(this.backdropMistGeo, this.backdropMistMat);
    this.backdropMist.position.set(0, 5.2, 0);
    this.backdropMist.renderOrder = 2;

    this.fogGroup.add(
      this.groundFogMesh1,
      this.groundFogMesh2,
      this.rayConeOuter,
      this.rayConeInner,
      this.backdropMist,
    );
    this.scene.add(this.fogGroup);

    // 2. 主粒子圣诞树（含松枝、彩灯串、光粒挂饰、树底礼盒、星冠、旋舞星尘）
    this.particleUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 700 },
      u_sizeBoost: { value: 1.0 },
      u_intro: { value: 0 },
      u_burst: { value: 0 },
      u_swirlSpeed: { value: this.atmosphere.swirlSpeed },
      u_densityNorm: { value: 1.0 },
      u_palette: { value: this.lerpMood.palette.map((v) => v.clone()) },
      u_fogTint: { value: this.lerpMood.fogColor.clone() },
      u_sparkleCore: { value: this.lerpMood.palette[4].clone() },
      u_pointerWorld: { value: this._pointerWorld.clone() },
      u_pointerForce: { value: 0 },
      u_wishWarmth: { value: 0 },
      u_wishWaveY: { value: TREE_METRICS.starY },
    };

    this.particleMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.particleUniforms,
      vertexShader: PINK_PARTICLE_VS,
      fragmentShader: PINK_PARTICLE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.treePoints = new THREE.Points(new THREE.BufferGeometry(), this.particleMaterial);
    this.treePoints.frustumCulled = false;
    this.treePoints.renderOrder = 5;
    this.scene.add(this.treePoints);

    // 3. 漫天飘落的六瓣结晶雪花层
    this.snowUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 700 },
      u_intro: { value: 0 },
      u_swirlSpeed: { value: this.atmosphere.swirlSpeed },
      u_pinkTint: { value: this.lerpMood.palette[1].clone() },
      u_goldTint: { value: this.lerpMood.palette[5].clone() },
    };
    this.snowMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.snowUniforms,
      vertexShader: SNOWFLAKE_VS,
      fragmentShader: SNOWFLAKE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.snowPoints = new THREE.Points(new THREE.BufferGeometry(), this.snowMaterial);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.renderOrder = 6;
    this.scene.add(this.snowPoints);

    // 4. 树顶粒子星冠的光学衍射星芒核心
    this.apexFlareGeo = new THREE.BufferGeometry();
    this.apexFlareGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, TREE_METRICS.starY, 0], 3),
    );
    this.apexFlareUniforms = {
      u_pixelScale: { value: 700 },
      u_intro: { value: 0 },
      u_time: { value: 0 },
      u_wishWarmth: { value: 0 },
      u_burstFlash: { value: 0 },
      u_primaryColor: { value: this.lerpMood.palette[0].clone() },
      u_coreColor: { value: this.lerpMood.palette[4].clone() },
      u_goldColor: { value: this.lerpMood.palette[5].clone() },
    };
    this.apexFlareMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.apexFlareUniforms,
      vertexShader: APEX_FLARE_VS,
      fragmentShader: APEX_FLARE_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.apexFlare = new THREE.Points(this.apexFlareGeo, this.apexFlareMat);
    this.apexFlare.frustumCulled = false;
    this.apexFlare.renderOrder = 7;
    this.scene.add(this.apexFlare);

    // 5. 电影大光圈光学散景层 (Optical Bokeh)
    this.bokehUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 700 },
      u_intro: { value: 0 },
      u_swirlSpeed: { value: this.atmosphere.swirlSpeed },
      u_bokehIntensity: { value: this.atmosphere.bokehIntensity },
      u_bokehColors: { value: this.lerpMood.bokehColors.map((v) => v.clone()) },
    };
    this.bokehMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.bokehUniforms,
      vertexShader: BOKEH_VS,
      fragmentShader: BOKEH_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.bokehPoints = new THREE.Points(new THREE.BufferGeometry(), this.bokehMaterial);
    this.bokehPoints.frustumCulled = false;
    this.bokehPoints.renderOrder = 8;
    this.scene.add(this.bokehPoints);
  }

  /**
   * 开场彩带螺旋攀升 + 尾迹魔法星尘 + 树尖星冠爆裂闪光系统（纯 GPU 驱动，零卡顿）
   */
  _initIntroShowcase() {
    this.introGroup = new THREE.Group();

    // 1. 双股 3D 流光丝绸彩带（电光霓虹粉 + 圣诞香槟金）
    this.introRibbonGeo = buildIntroRibbonGeometry(320);
    this.introRibbonUniforms = {
      u_time: { value: 0 },
      u_spin: { value: 0 },
      u_head: { value: 0 },
      u_tail: { value: 0 },
      u_opacity: { value: 0 },
      u_pinkColor: { value: this.lerpMood.palette[0].clone() },
      u_goldColor: { value: this.lerpMood.palette[5].clone() },
      u_coreColor: { value: this.lerpMood.palette[4].clone() },
    };
    this.introRibbonMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.introRibbonUniforms,
      vertexShader: INTRO_RIBBON_VS,
      fragmentShader: INTRO_RIBBON_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.introRibbonMesh = new THREE.Mesh(this.introRibbonGeo, this.introRibbonMat);
    this.introRibbonMesh.frustumCulled = false;
    this.introRibbonMesh.renderOrder = 10;

    // 2. 彩带沿途飘洒的魔法星尘粒子
    const dust = buildIntroRibbonDustGeometry(2600);
    this.introDustGeo = dust.geometry;
    this.introDustUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 700 },
      u_head: { value: 0 },
      u_tail: { value: 0 },
      u_opacity: { value: 0 },
      u_spin: { value: 0 },
      u_pinkColor: { value: this.lerpMood.palette[0].clone() },
      u_goldColor: { value: this.lerpMood.palette[5].clone() },
      u_coreColor: { value: this.lerpMood.palette[4].clone() },
    };
    this.introDustMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.introDustUniforms,
      vertexShader: INTRO_DUST_VS,
      fragmentShader: INTRO_DUST_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.introDustPoints = new THREE.Points(this.introDustGeo, this.introDustMat);
    this.introDustPoints.frustumCulled = false;
    this.introDustPoints.renderOrder = 10;

    // 3. 树尖爆裂瞬间的十二芒星芒与扩散光环
    this.burstFlashGeo = new THREE.BufferGeometry();
    this.burstFlashGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, TREE_METRICS.starY, 0], 3),
    );
    this.burstFlashUniforms = {
      u_pixelScale: { value: 700 },
      u_burst: { value: 0 },
      u_pinkColor: { value: this.lerpMood.palette[0].clone() },
      u_goldColor: { value: this.lerpMood.palette[5].clone() },
      u_coreColor: { value: this.lerpMood.palette[4].clone() },
    };
    this.burstFlashMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.burstFlashUniforms,
      vertexShader: BURST_FLASH_VS,
      fragmentShader: BURST_FLASH_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.burstFlashPoints = new THREE.Points(this.burstFlashGeo, this.burstFlashMat);
    this.burstFlashPoints.frustumCulled = false;
    this.burstFlashPoints.renderOrder = 11;

    this.introGroup.add(this.introRibbonMesh, this.introDustPoints, this.burstFlashPoints);
    this.scene.add(this.introGroup);
  }

  /**
   * 树尖引爆瞬间撒出的金粉星芒与结晶飞雪礼花
   */
  _fireApexDetonationShow() {
    const pal = this.lerpMood.palette;
    // 1. 树尖撒出漫天飘落的六瓣结晶雪花
    this._spawnSnowflakeBloom(this._crownPos, 36, 1.55);

    // 2. 四射爆开的暖金与霓虹粉流光星粒
    for (let i = 0; i < 64; i++) {
      const s = this._allocClickSprite();
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2.6 + Math.random() * 5.8;

      s.alive = true;
      s.age = 0;
      s.life = 1.05 + Math.random() * 0.95;
      s.pos.copy(this._crownPos);
      s.vel.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed * 0.78 + 0.85,
        Math.sin(phi) * Math.sin(theta) * speed,
      );
      s.gravity = -1.35;
      s.drag = 1.85;
      s.size = i % 5 === 0 ? 0.36 + Math.random() * 0.22 : 0.16 + Math.random() * 0.16;
      s.rot = Math.random() * Math.PI * 2;
      s.spin = (Math.random() < 0.5 ? -1 : 1) * 1.4;
      s.shape = i % 5 === 0 ? 1 : 2;
      s.col.copy(i % 3 === 0 ? pal[5] : (i % 3 === 1 ? pal[0] : pal[4])).multiplyScalar(1.08);
    }
  }

  /**
   * 圣诞主题点击互动系统：六瓣结晶飞雪绽放 + 螺旋升空许愿圣诞流星 + 树冠金粉祝福雨
   */
  _initChristmasClickSystem() {
    this.clickSprites = Array.from({ length: CLICK_SPRITE_POOL }, () => ({
      alive: false,
      age: 0,
      life: 1,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      gravity: -0.4,
      drag: 1.8,
      size: 0.3,
      rot: 0,
      spin: 0,
      shape: 0, // 0: 六瓣雪花, 1: 许愿星头, 2: 流星暖光拖尾
      col: new THREE.Vector3(3.2, 2.0, 1.3),
    }));
    this.clickCursor = 0;

    this.clickPosArr = new Float32Array(CLICK_SPRITE_POOL * 3);
    this.clickSizeArr = new Float32Array(CLICK_SPRITE_POOL);
    this.clickAlphaArr = new Float32Array(CLICK_SPRITE_POOL);
    this.clickRotArr = new Float32Array(CLICK_SPRITE_POOL);
    this.clickShapeArr = new Float32Array(CLICK_SPRITE_POOL);
    this.clickColArr = new Float32Array(CLICK_SPRITE_POOL * 3);

    this.clickGeo = new THREE.BufferGeometry();
    this.clickGeo.setAttribute('position', new THREE.BufferAttribute(this.clickPosArr, 3));
    this.clickGeo.setAttribute('aSize', new THREE.BufferAttribute(this.clickSizeArr, 1));
    this.clickGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.clickAlphaArr, 1));
    this.clickGeo.setAttribute('aRot', new THREE.BufferAttribute(this.clickRotArr, 1));
    this.clickGeo.setAttribute('aShape', new THREE.BufferAttribute(this.clickShapeArr, 1));
    this.clickGeo.setAttribute('aColor', new THREE.BufferAttribute(this.clickColArr, 3));

    this.clickUniforms = {
      u_pixelScale: { value: 700 },
    };
    this.clickMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.clickUniforms,
      vertexShader: CHRISTMAS_CLICK_VS,
      fragmentShader: CHRISTMAS_CLICK_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.clickPoints = new THREE.Points(this.clickGeo, this.clickMat);
    this.clickPoints.frustumCulled = false;
    this.clickPoints.renderOrder = 9;
    this.scene.add(this.clickPoints);
  }

  _allocClickSprite() {
    const s = this.clickSprites[this.clickCursor];
    this.clickCursor = (this.clickCursor + 1) % CLICK_SPRITE_POOL;
    return s;
  }

  /**
   * 在点击位置释放一簇旋转飘落的六瓣结晶雪花
   */
  _spawnSnowflakeBloom(origin, count = 24, speedScale = 1.0) {
    const pal = this.lerpMood.palette;
    for (let i = 0; i < count; i++) {
      const s = this._allocClickSprite();
      const ang = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.25) * Math.PI * 0.7;
      const spd = (0.75 + Math.random() * 1.95) * speedScale;

      s.alive = true;
      s.age = 0;
      s.life = 1.65 + Math.random() * 1.35;
      s.pos.copy(origin);
      s.vel.set(
        Math.cos(ang) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 0.65 * speedScale,
        Math.sin(ang) * Math.cos(elev) * spd,
      );
      s.gravity = -0.46; // 像真实飞雪般舒缓轻盈下坠
      s.drag = 1.65;
      s.size = 0.26 + Math.random() * 0.34;
      s.rot = Math.random() * Math.PI * 2;
      s.spin = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 1.1);
      s.shape = 0; // 六瓣结晶雪花

      const pick = i % 3 === 0 ? pal[2] : (i % 3 === 1 ? pal[5] : pal[1]);
      s.col.copy(pick).multiplyScalar(0.92);
    }
  }

  /**
   * 发射一颗圣诞许愿流星：从点击处划出优雅螺旋曲线升向树顶星冠
   */
  triggerChristmasWish(worldPos = new THREE.Vector3(0, 4.2, 0)) {
    const start = worldPos.clone();
    // 限制在观赏空间内，保证曲线流畅优雅
    start.y = clamp(start.y, 0.8, 10.2);

    // 1. 点击处瞬间绽放一蓬优雅飘落的六瓣结晶雪花
    this._spawnSnowflakeBloom(start, 26, 1.0);

    // 2. 放飞螺旋升空的金粉圣诞许愿流星
    if (this.activeComets.length >= MAX_ACTIVE_COMETS) {
      this.activeComets.shift();
    }
    const startAng = Math.atan2(start.z, start.x);
    const startR = Math.max(1.8, Math.hypot(start.x, start.z));
    this.activeComets.push({
      age: 0,
      duration: 1.48,
      startPos: start,
      startAng,
      startR: Math.min(startR, 8.5),
      turns: (Math.random() < 0.5 ? 1 : -1) * (1.15 + Math.random() * 0.35),
      trailAccum: 0,
      curPos: start.clone(),
      headSprite: null,
    });
  }

  // 保持兼容别名，外部调用触发圣诞许愿特效
  triggerMagicWave(worldPos) {
    this.triggerChristmasWish(worldPos);
  }

  _updateChristmasClickSystem(dt) {
    const pal = this.lerpMood.palette;
    let cometMaxY = TREE_METRICS.starY;
    let anyCometFlying = false;

    // 1. 推进飞向树冠的圣诞许愿流星
    for (let i = this.activeComets.length - 1; i >= 0; i--) {
      const c = this.activeComets[i];
      c.age += dt;
      const u = clamp(c.age / c.duration, 0, 1);
      // 平滑缓动：优雅启程、丝滑汇入树顶星冠
      const ease = u * u * (3 - 2 * u);

      const curR = THREE.MathUtils.lerp(c.startR, 0.0, Math.pow(ease, 1.15));
      const curAng = c.startAng + ease * Math.PI * 2 * c.turns;
      const arcBoost = Math.sin(ease * Math.PI) * 0.85;
      const curY = THREE.MathUtils.lerp(c.startPos.y, TREE_METRICS.starY, ease) + arcBoost * 0.35;

      c.curPos.set(Math.cos(curAng) * curR, curY, Math.sin(curAng) * curR);
      cometMaxY = curY;
      anyCometFlying = true;

      // 沿流星轨迹生成丝滑的暖金与樱粉星尘拖尾
      c.trailAccum += dt * 78;
      while (c.trailAccum >= 1) {
        c.trailAccum -= 1;
        const tSprite = this._allocClickSprite();
        tSprite.alive = true;
        tSprite.age = 0;
        tSprite.life = 0.55 + Math.random() * 0.45;
        tSprite.pos.copy(c.curPos).addScaledVector(
          this._tmpVec.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5),
          0.16,
        );
        tSprite.vel.set(
          (Math.random() - 0.5) * 0.42,
          -0.25 - Math.random() * 0.35,
          (Math.random() - 0.5) * 0.42,
        );
        tSprite.gravity = -0.18;
        tSprite.drag = 2.4;
        tSprite.size = 0.14 + Math.random() * 0.14;
        tSprite.rot = Math.random() * Math.PI * 2;
        tSprite.spin = 0;
        tSprite.shape = 2; // 柔和拖尾光尘
        tSprite.col.copy(Math.random() < 0.55 ? pal[5] : pal[0]).multiplyScalar(0.95);
      }

      // 每帧放置一颗璀璨四芒流星头部精灵
      const head = this._allocClickSprite();
      head.alive = true;
      head.age = 0;
      head.life = 0.12;
      head.pos.copy(c.curPos);
      head.vel.set(0, 0, 0);
      head.gravity = 0;
      head.drag = 0;
      head.size = 0.56 * (1.0 - 0.25 * u);
      head.rot = this.elapsed * 2.2;
      head.spin = 1.5;
      head.shape = 1; // 四芒许愿星头
      head.col.copy(pal[5]).lerp(pal[4], 0.45);

      if (u >= 1) {
        // 许愿星轻吻树顶星冠：绽放温柔的金粉飞雪祝福雨，柔和点亮全树彩灯
        this._spawnSnowflakeBloom(this._crownPos, 24, 1.15);
        this.wishWarmth = Math.min(1.0, this.wishWarmth + 0.85);
        this.wishWaveY = TREE_METRICS.starY;
        this.activeComets.splice(i, 1);
      }
    }

    // 2. 更新圣诞树柔和祝愿暖光（自然衰减，绝无生硬水波纹）
    if (anyCometFlying) {
      this.wishWaveY = THREE.MathUtils.lerp(this.wishWaveY, cometMaxY, 1 - Math.exp(-dt * 8));
      this.wishWarmth = Math.max(this.wishWarmth, 0.38);
    } else if (this.wishWarmth > 0.001) {
      // 祝愿暖光自树冠温柔滑向全树并平稳消退
      this.wishWaveY = Math.max(0.8, this.wishWaveY - dt * 4.2);
      this.wishWarmth *= Math.exp(-dt * 1.05);
      if (this.wishWarmth < 0.002) this.wishWarmth = 0;
    }

    // 3. 推进全部雪花与流星拖尾微粒
    let anyDirty = false;
    for (let i = 0; i < CLICK_SPRITE_POOL; i++) {
      const s = this.clickSprites[i];
      if (!s.alive) {
        if (this.clickAlphaArr[i] !== 0) {
          this.clickAlphaArr[i] = 0;
          anyDirty = true;
        }
        continue;
      }
      anyDirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.alive = false;
        this.clickAlphaArr[i] = 0;
        continue;
      }

      if (s.drag > 0) {
        const damp = Math.exp(-dt * s.drag);
        s.vel.multiplyScalar(damp);
      }
      s.vel.y += s.gravity * dt;
      // 飘落雪花带柔和冬风横摆
      if (s.shape === 0) {
        s.pos.x += Math.sin(this.elapsed * 1.4 + i) * 0.18 * dt;
      }
      s.pos.addScaledVector(s.vel, dt);
      s.rot += s.spin * dt;

      const t = s.age / s.life;
      const fadeIn = Math.min(1, t * 6.5);
      const fadeOut = Math.pow(1 - t, s.shape === 0 ? 1.35 : 1.75);
      const alpha = fadeIn * fadeOut * (s.shape === 1 ? 1.1 : 0.92);

      this.clickPosArr[i * 3] = s.pos.x;
      this.clickPosArr[i * 3 + 1] = s.pos.y;
      this.clickPosArr[i * 3 + 2] = s.pos.z;
      this.clickSizeArr[i] = s.size * (s.shape === 0 ? (0.85 + 0.25 * fadeIn) : (1.0 - 0.3 * t));
      this.clickAlphaArr[i] = alpha;
      this.clickRotArr[i] = s.rot;
      this.clickShapeArr[i] = s.shape;
      this.clickColArr[i * 3] = s.col.x;
      this.clickColArr[i * 3 + 1] = s.col.y;
      this.clickColArr[i * 3 + 2] = s.col.z;
    }

    if (anyDirty) {
      this.clickGeo.attributes.position.needsUpdate = true;
      this.clickGeo.attributes.aSize.needsUpdate = true;
      this.clickGeo.attributes.aAlpha.needsUpdate = true;
      this.clickGeo.attributes.aRot.needsUpdate = true;
      this.clickGeo.attributes.aShape.needsUpdate = true;
      this.clickGeo.attributes.aColor.needsUpdate = true;
    }
  }

  /**
   * 四级多尺度电影 HDR Bloom 渲染管线 (1/2, 1/4, 1/8, 1/16)
   */
  _initPostprocessing() {
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.extractMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_threshold: { value: 0.62 },
        u_knee: { value: 0.34 },
      },
      vertexShader: POST_QUAD_VS,
      fragmentShader: BLOOM_EXTRACT_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        u_tex: { value: null },
        u_step: { value: new THREE.Vector2(0.002, 0) },
      },
      vertexShader: POST_QUAD_VS,
      fragmentShader: BLOOM_BLUR_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_bloom0: { value: null },
        u_bloom1: { value: null },
        u_bloom2: { value: null },
        u_bloom3: { value: null },
        u_bloomStrength: { value: this.lerpMood.bloomStrength },
        u_exposure: { value: this.lerpMood.exposure },
        u_aspect: { value: 1.0 },
        u_time: { value: 0 },
        u_fogIntensity: { value: this.atmosphere.fogIntensity },
        u_voidBase: { value: this.lerpMood.voidBase.clone() },
        u_voidGlow: { value: this.lerpMood.voidGlow.clone() },
      },
      vertexShader: POST_QUAD_VS,
      fragmentShader: FINAL_COMPOSITE_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quadMesh = new THREE.Mesh(this.quadGeo, this.compositeMat);
    this.quadMesh.frustumCulled = false;
    this.postScene.add(this.quadMesh);

    this.mainTarget = null;
    this.bloomLevels = [];
  }

  _makeRenderTarget(w, h, useHalf) {
    return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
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
    for (const lvl of this.bloomLevels) {
      lvl.a.dispose();
      lvl.b.dispose();
    }
    this.bloomLevels = [];

    const gl = this.renderer.getContext();
    const supportsHalf =
      this.renderer.capabilities.isWebGL2 &&
      Boolean(
        gl.getExtension('EXT_color_buffer_float') ||
          gl.getExtension('EXT_color_buffer_half_float'),
      );

    this.mainTarget = this._makeRenderTarget(w, h, supportsHalf);

    const divisors = [2, 4, 8, 16];
    for (const div of divisors) {
      const lw = Math.max(2, Math.floor(w / div));
      const lh = Math.max(2, Math.floor(h / div));
      this.bloomLevels.push({
        w: lw,
        h: lh,
        a: this._makeRenderTarget(lw, lh, supportsHalf),
        b: this._makeRenderTarget(lw, lh, supportsHalf),
      });
    }
  }

  setQuality(qualityId) {
    const preset = PINK_QUALITY_PRESETS[qualityId] || PINK_QUALITY_PRESETS.high;
    this.qualityId = preset.id;
    const scale = this.mobile ? preset.scaleMobile : preset.scaleDesktop;

    const { geometry, particleCount } = buildPinkTreeGeometry(scale);
    this.treePoints.geometry?.dispose();
    this.treePoints.geometry = geometry;
    this.particleCount = particleCount;

    this.particleUniforms.u_densityNorm.value = clamp(Math.pow(0.62 / scale, 0.45), 0.75, 1.48);
    this.particleUniforms.u_sizeBoost.value = preset.sizeBoost;

    const snowRes = buildSnowflakeGeometry(preset.snowCount || 220);
    this.snowPoints.geometry?.dispose();
    this.snowPoints.geometry = snowRes.geometry;
    this.snowCount = snowRes.count;

    const bokehRes = buildBokehGeometry(preset.bokehCount);
    this.bokehPoints.geometry?.dispose();
    this.bokehPoints.geometry = bokehRes.geometry;
    this.bokehCount = bokehRes.count;

    this._resize();
    this._emitStats();
  }

  setMood(moodId) {
    if (!PINK_MOODS[moodId]) return;
    this.moodId = moodId;
    this.targetMood = PINK_MOODS[moodId];
    this._emitStats();
  }

  setCameraPreset(presetId) {
    const preset = CAMERA_PRESETS[presetId];
    if (!preset) return;
    this.cameraPresetId = preset.id;
    this.targetYaw = preset.yaw;
    this.targetPitch = preset.pitch;
    this.targetDistance = this._isPortrait() ? preset.distance * 1.15 : preset.distance;
    this.targetLookY = preset.targetY;
    this.autoOrbitSpeed = preset.autoOrbitSpeed;
  }

  setAtmosphere(partial) {
    Object.assign(this.atmosphere, partial);
    for (const u of this.fogUniformsList) {
      u.u_intensity.value = this.atmosphere.fogIntensity;
    }
    this.auroraUniforms.u_intensity.value = this.atmosphere.fogIntensity;
    this.bokehUniforms.u_bokehIntensity.value = this.atmosphere.bokehIntensity;
    this.particleUniforms.u_swirlSpeed.value = this.atmosphere.swirlSpeed;
    this.snowUniforms.u_swirlSpeed.value = this.atmosphere.swirlSpeed;
    this.bokehUniforms.u_swirlSpeed.value = this.atmosphere.swirlSpeed;
    this.compositeMat.uniforms.u_fogIntensity.value = this.atmosphere.fogIntensity;
  }

  setAutoRotate(enabled) {
    this.autoRotate = Boolean(enabled);
  }

  toggleAutoRotate() {
    this.autoRotate = !this.autoRotate;
    return this.autoRotate;
  }

  replayIntro() {
    this.introElapsed = 0;
    this.introProgress = 0;
    this._introBurstFired = false;
    this._userMovedCamera = false;
    if (this.introGroup) this.introGroup.visible = true;
    const preset = CAMERA_PRESETS[this.cameraPresetId] || CAMERA_PRESETS.cinema;
    this.yaw = preset.yaw - 0.52;
    this.pitch = preset.pitch - 0.05;
    this.distance = this._isPortrait() ? 25.5 : preset.distance;
    this.targetYaw = preset.yaw;
    this.targetPitch = preset.pitch;
    this.targetDistance = this._isPortrait() ? 25.5 : preset.distance;
    this.targetLookY = preset.targetY;
  }

  captureWallpaper() {
    this._renderFrame();
    return this.canvas.toDataURL('image/png');
  }

  _emitStats() {
    this.onStats({
      particles: this.particleCount,
      bokeh: this.bokehCount,
      snowflakes: this.snowCount,
      fps: this.currentFps,
      mood: this.targetMood.name,
      quality: PINK_QUALITY_PRESETS[this.qualityId]?.label || '精细',
      resolution: `${this.renderW}×${this.renderH}`,
    });
  }

  _resize() {
    const preset = PINK_QUALITY_PRESETS[this.qualityId] || PINK_QUALITY_PRESETS.high;
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);

    let w = Math.round(cssW * dpr);
    let h = Math.round(cssH * dpr);
    const maxEdge = Math.max(w, h);
    if (maxEdge > preset.maxDim) {
      const ratio = preset.maxDim / maxEdge;
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }

    this.renderW = w;
    this.renderH = h;
    this.renderer.setSize(w, h, false);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.compositeMat.uniforms.u_aspect.value = w / h;
    this._rebuildTargets(w, h);
  }

  _projectClientToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this._ndc.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
    );
    this._raycaster.setFromCamera(this._ndc, this.camera);
    this.camera.getWorldDirection(this._camDir);
    this._hitPlane.setFromNormalAndCoplanarPoint(this._camDir, this._lookTarget);
    if (this._raycaster.ray.intersectPlane(this._hitPlane, this._hitPoint)) {
      return this._hitPoint;
    }
    return null;
  }

  _bindEvents() {
    this._onResize = () => {
      this._resize();
      this._emitStats();
    };
    window.addEventListener('resize', this._onResize);

    this._onVisibility = () => {
      this.active = !document.hidden;
      if (this.active) {
        this.lastTs = performance.now();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibility);

    this._onPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.canvas.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.pointerDownMeta = {
          x: e.clientX,
          y: e.clientY,
          time: performance.now(),
          moved: false,
        };
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };

    this._onPointerMove = (e) => {
      const worldPt = this._projectClientToWorld(e.clientX, e.clientY);
      if (worldPt) {
        this._pointerWorld.lerp(worldPt, 0.42);
        this._pointerForce = Math.min(0.85, this._pointerForce + 0.25);
        this._lastHoverTime = performance.now();
      }

      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 1) {
        if (this.pointerDownMeta) {
          const dist = Math.hypot(e.clientX - this.pointerDownMeta.x, e.clientY - this.pointerDownMeta.y);
          if (dist > 6) {
            this.pointerDownMeta.moved = true;
            this._userMovedCamera = true;
          }
        }
        this.targetYaw -= dx * 0.0056;
        this.targetPitch = clamp(this.targetPitch + dy * 0.0046, -0.22, 0.92);
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.lastPinchDist > 0) {
          const scale = this.lastPinchDist / Math.max(10, dist);
          this.targetDistance = clamp(this.targetDistance * scale, 8.5, 36.0);
        }
        this.lastPinchDist = dist;
      }
    };

    this._onPointerUp = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this.lastPinchDist = 0;
      }
      if (
        this.pointerDownMeta &&
        !this.pointerDownMeta.moved &&
        performance.now() - this.pointerDownMeta.time < 320
      ) {
        const hit = this._projectClientToWorld(e.clientX, e.clientY);
        this.triggerChristmasWish(hit ? hit.clone() : new THREE.Vector3(0, 4.4, 0));
      }
      if (this.pointers.size === 0) {
        this.pointerDownMeta = null;
      }
    };

    this._onWheel = (e) => {
      e.preventDefault();
      this._userMovedCamera = true;
      const factor = Math.exp(e.deltaY * 0.0011);
      this.targetDistance = clamp(this.targetDistance * factor, 8.5, 36.0);
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _lerpMoodColors(dt) {
    const k = 1 - Math.exp(-dt * 4.5);
    const target = this.targetMood;
    const tmp = this._tmpVec;

    for (let i = 0; i < 6; i++) {
      const t = target.palette[i];
      tmp.set(t[0], t[1], t[2]);
      this.lerpMood.palette[i].lerp(tmp, k);
      this.particleUniforms.u_palette.value[i].copy(this.lerpMood.palette[i]);
    }
    this.particleUniforms.u_sparkleCore.value.copy(this.lerpMood.palette[4]);
    this.apexFlareUniforms.u_primaryColor.value.copy(this.lerpMood.palette[0]);
    this.apexFlareUniforms.u_coreColor.value.copy(this.lerpMood.palette[4]);
    this.apexFlareUniforms.u_goldColor.value.copy(this.lerpMood.palette[5]);
    this.snowUniforms.u_pinkTint.value.copy(this.lerpMood.palette[1]);
    this.snowUniforms.u_goldTint.value.copy(this.lerpMood.palette[5]);

    this.introRibbonUniforms.u_pinkColor.value.copy(this.lerpMood.palette[0]);
    this.introRibbonUniforms.u_goldColor.value.copy(this.lerpMood.palette[5]);
    this.introRibbonUniforms.u_coreColor.value.copy(this.lerpMood.palette[4]);
    this.introDustUniforms.u_pinkColor.value.copy(this.lerpMood.palette[0]);
    this.introDustUniforms.u_goldColor.value.copy(this.lerpMood.palette[5]);
    this.introDustUniforms.u_coreColor.value.copy(this.lerpMood.palette[4]);
    this.burstFlashUniforms.u_pinkColor.value.copy(this.lerpMood.palette[0]);
    this.burstFlashUniforms.u_goldColor.value.copy(this.lerpMood.palette[5]);
    this.burstFlashUniforms.u_coreColor.value.copy(this.lerpMood.palette[4]);

    tmp.set(...target.voidBase);
    this.lerpMood.voidBase.lerp(tmp, k);
    tmp.set(...target.voidGlow);
    this.lerpMood.voidGlow.lerp(tmp, k);
    tmp.set(...target.fogColor);
    this.lerpMood.fogColor.lerp(tmp, k);
    tmp.set(...target.rayColor);
    this.lerpMood.rayColor.lerp(tmp, k);
    tmp.set(...target.auroraColorA);
    this.lerpMood.auroraColorA.lerp(tmp, k);
    tmp.set(...target.auroraColorB);
    this.lerpMood.auroraColorB.lerp(tmp, k);

    this.particleUniforms.u_fogTint.value.copy(this.lerpMood.fogColor);
    this.compositeMat.uniforms.u_voidBase.value.copy(this.lerpMood.voidBase);
    this.compositeMat.uniforms.u_voidGlow.value.copy(this.lerpMood.voidGlow);
    this.auroraUniforms.u_auroraA.value.copy(this.lerpMood.auroraColorA);
    this.auroraUniforms.u_auroraB.value.copy(this.lerpMood.auroraColorB);

    for (const u of this.fogUniformsList) {
      u.u_fogColor.value.copy(this.lerpMood.fogColor);
      u.u_rayColor.value.copy(this.lerpMood.rayColor);
    }

    for (let i = 0; i < 4; i++) {
      const bc = target.bokehColors[i];
      tmp.set(bc[0], bc[1], bc[2]);
      this.lerpMood.bokehColors[i].lerp(tmp, k);
      this.bokehUniforms.u_bokehColors.value[i].copy(this.lerpMood.bokehColors[i]);
    }

    this.lerpMood.bloomStrength += (target.bloomStrength - this.lerpMood.bloomStrength) * k;
    this.lerpMood.exposure += (target.exposure - this.lerpMood.exposure) * k;
    this.compositeMat.uniforms.u_bloomStrength.value =
      this.lerpMood.bloomStrength * this.atmosphere.bloomMultiplier;
    this.compositeMat.uniforms.u_exposure.value = this.lerpMood.exposure;
  }

  _step(dt) {
    this.elapsed += dt;

    // 1. 线性推进开场时间轴，交由 computeIntroPhase 精确驱动双段丝滑缓动
    if (this._warmedUp && this.introElapsed < this.introDuration) {
      this.introElapsed = Math.min(this.introDuration, this.introElapsed + dt);
      this.introProgress = clamp(this.introElapsed / this.introDuration, 0, 1);
    } else if (this.introElapsed >= this.introDuration) {
      this.introProgress = 1;
    }

    const introPhase = computeIntroPhase(this.introProgress);

    // 彩带抵达树尖的瞬间触发树顶金粉飞雪爆裂礼花
    if (!this._introBurstFired && this.introProgress >= INTRO_TIMING.burstStart) {
      this._introBurstFired = true;
      this._fireApexDetonationShow();
    }

    // 开场结束后彻底隐藏彩带与爆裂网格，零额外 GPU 开销
    this.introGroup.visible = this.introProgress < 0.996;

    if (this.autoRotate && this.pointers.size === 0) {
      // 彩带螺旋攀升期略微加快环绕，增强立体动感；爆开后回归沉静巡航
      const introOrbitBoost = this.introProgress < INTRO_TIMING.burstStart ? 1.85 : 1.0;
      this.targetYaw += dt * this.autoOrbitSpeed * this.atmosphere.swirlSpeed * introOrbitBoost;
    }

    const camEase = 1 - Math.exp(-dt * 4.2);
    this.yaw += (this.targetYaw - this.yaw) * camEase;
    this.pitch += (this.targetPitch - this.pitch) * camEase;
    this.distance += (this.targetDistance - this.distance) * camEase;
    this.targetY += (this.targetLookY - this.targetY) * camEase;

    const swayYaw = this.yaw + Math.sin(this.elapsed * 0.24) * 0.012;
    const swayPitch = this.pitch + Math.cos(this.elapsed * 0.19) * 0.008;
    const cosP = Math.cos(swayPitch);

    // 未被用户手动接管相机时，开场镜头随彩带优雅上移并在爆裂时顺滑拉远展露全树
    const introCamBlend = this._userMovedCamera || this.introProgress >= 0.999 ? 0 : 1;
    const effDist = this.distance * (1 + (introPhase.cameraDistMul - 1) * introCamBlend);
    const effLookY = this.targetY + introPhase.cameraLookYOffset * introCamBlend;

    this.camera.position.set(
      Math.cos(swayYaw) * cosP * effDist,
      effLookY + Math.sin(swayPitch) * effDist,
      Math.sin(swayYaw) * cosP * effDist,
    );
    this._lookTarget.set(0, effLookY, 0);
    this.camera.lookAt(this._lookTarget);

    this.backdropMist.quaternion.copy(this.camera.quaternion);
    this.rayConeOuter.rotation.y = this.elapsed * 0.036 * this.atmosphere.swirlSpeed;
    this.rayConeInner.rotation.y = -this.elapsed * 0.048 * this.atmosphere.swirlSpeed;
    this.auroraMesh.rotation.y = this.elapsed * 0.012;

    const idleMs = performance.now() - this._lastHoverTime;
    if (idleMs > 180) {
      this._pointerForce *= Math.exp(-dt * 3.2);
    }
    this.particleUniforms.u_pointerWorld.value.copy(this._pointerWorld);
    this.particleUniforms.u_pointerForce.value = this._pointerForce;

    this._updateChristmasClickSystem(dt);

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const pixelScale = this.renderH / (2 * Math.tan(fovRad * 0.5));

    this.particleUniforms.u_time.value = this.elapsed;
    this.particleUniforms.u_pixelScale.value = pixelScale;
    this.particleUniforms.u_intro.value = this.introProgress;
    this.particleUniforms.u_burst.value = introPhase.burstProgress;
    this.particleUniforms.u_wishWarmth.value = this.wishWarmth;
    this.particleUniforms.u_wishWaveY.value = this.wishWaveY;

    // 同步彩带螺旋攀升与树尖爆裂 Uniform
    if (this.introGroup.visible) {
      const ribbonSpin = this.elapsed * 0.28;
      this.introRibbonUniforms.u_time.value = this.elapsed;
      this.introRibbonUniforms.u_spin.value = ribbonSpin;
      this.introRibbonUniforms.u_head.value = introPhase.climbHead;
      this.introRibbonUniforms.u_tail.value = introPhase.climbTail;
      this.introRibbonUniforms.u_opacity.value = introPhase.ribbonOpacity;

      this.introDustUniforms.u_time.value = this.elapsed;
      this.introDustUniforms.u_pixelScale.value = pixelScale;
      this.introDustUniforms.u_head.value = introPhase.climbHead;
      this.introDustUniforms.u_tail.value = introPhase.climbTail;
      this.introDustUniforms.u_opacity.value = introPhase.ribbonOpacity;
      this.introDustUniforms.u_spin.value = ribbonSpin;

      this.burstFlashUniforms.u_pixelScale.value = pixelScale;
      this.burstFlashUniforms.u_burst.value = introPhase.burstProgress;
    }

    this.snowUniforms.u_time.value = this.elapsed;
    this.snowUniforms.u_pixelScale.value = pixelScale;
    this.snowUniforms.u_intro.value = this.introProgress;

    this.apexFlareUniforms.u_time.value = this.elapsed;
    this.apexFlareUniforms.u_pixelScale.value = pixelScale;
    this.apexFlareUniforms.u_intro.value = this.introProgress;
    this.apexFlareUniforms.u_wishWarmth.value = this.wishWarmth;
    this.apexFlareUniforms.u_burstFlash.value = introPhase.flashStrength;

    this.bokehUniforms.u_time.value = this.elapsed;
    this.bokehUniforms.u_pixelScale.value = pixelScale;
    this.bokehUniforms.u_intro.value = this.introProgress;

    this.clickUniforms.u_pixelScale.value = pixelScale;
    this.auroraUniforms.u_time.value = this.elapsed;
    this.auroraUniforms.u_intro.value = this.introProgress;

    for (const u of this.fogUniformsList) {
      u.u_time.value = this.elapsed;
      u.u_intro.value = this.introProgress;
    }

    this.compositeMat.uniforms.u_time.value = this.elapsed;

    this._lerpMoodColors(dt);
  }

  _renderFrame() {
    if (!this.mainTarget || this.bloomLevels.length < 4) return;
    const renderer = this.renderer;

    renderer.setRenderTarget(this.mainTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);
    renderer.render(this.scene, this.camera);

    const lvl0 = this.bloomLevels[0];
    this.extractMat.uniforms.u_scene.value = this.mainTarget.texture;
    this.quadMesh.material = this.extractMat;
    renderer.setRenderTarget(lvl0.a);
    renderer.render(this.postScene, this.postCamera);

    this.quadMesh.material = this.blurMat;
    for (let i = 0; i < this.bloomLevels.length; i++) {
      const lvl = this.bloomLevels[i];
      const srcTex = i === 0 ? lvl.a.texture : this.bloomLevels[i - 1].a.texture;

      this.blurMat.uniforms.u_tex.value = srcTex;
      this.blurMat.uniforms.u_step.value.set(1.25 / lvl.w, 0);
      renderer.setRenderTarget(lvl.b);
      renderer.render(this.postScene, this.postCamera);

      this.blurMat.uniforms.u_tex.value = lvl.b.texture;
      this.blurMat.uniforms.u_step.value.set(0, 1.25 / lvl.h);
      renderer.setRenderTarget(lvl.a);
      renderer.render(this.postScene, this.postCamera);
    }

    const cu = this.compositeMat.uniforms;
    cu.u_scene.value = this.mainTarget.texture;
    cu.u_bloom0.value = this.bloomLevels[0].a.texture;
    cu.u_bloom1.value = this.bloomLevels[1].a.texture;
    cu.u_bloom2.value = this.bloomLevels[2].a.texture;
    cu.u_bloom3.value = this.bloomLevels[3].a.texture;
    this.quadMesh.material = this.compositeMat;
    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCamera);
  }

  _startLoop() {
    this.lastTs = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      if (!this.active) return;

      const dt = this._warmedUp ? clamp((now - this.lastTs) / 1000, 0.001, 0.06) : 0.001;
      this.lastTs = now;

      this._step(dt);
      this._renderFrame();

      if (!this._warmedUp) {
        // 首帧完成着色器编译预热后再启动开场计时，确保第 1 帧开始就 100% 丝滑无跳帧
        this._warmedUp = true;
        this.lastTs = performance.now();
      }

      this.fpsFrames += 1;
      if (now - this.fpsWindowStart >= 600) {
        this.currentFps = Math.round((this.fpsFrames * 1000) / (now - this.fpsWindowStart));
        this.fpsFrames = 0;
        this.fpsWindowStart = now;
        this._emitStats();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);

    this.auroraGeo.dispose();
    this.auroraMat.dispose();
    this.introRibbonGeo.dispose();
    this.introRibbonMat.dispose();
    this.introDustGeo.dispose();
    this.introDustMat.dispose();
    this.burstFlashGeo.dispose();
    this.burstFlashMat.dispose();
    this.treePoints.geometry?.dispose();
    this.particleMaterial.dispose();
    this.snowPoints.geometry?.dispose();
    this.snowMaterial.dispose();
    this.apexFlareGeo.dispose();
    this.apexFlareMat.dispose();
    this.bokehPoints.geometry?.dispose();
    this.bokehMaterial.dispose();
    this.clickGeo.dispose();
    this.clickMat.dispose();

    this.groundFogGeo.dispose();
    this.groundFogMat1.dispose();
    this.groundFogGeo2.dispose();
    this.groundFogMat2.dispose();
    this.rayConeOuterGeo.dispose();
    this.rayConeOuterMat.dispose();
    this.rayConeInnerGeo.dispose();
    this.rayConeInnerMat.dispose();
    this.backdropMistGeo.dispose();
    this.backdropMistMat.dispose();

    this.quadGeo.dispose();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
    this.mainTarget?.dispose();
    for (const lvl of this.bloomLevels) {
      lvl.a.dispose();
      lvl.b.dispose();
    }
    this.renderer.dispose();
  }
}
