import { TREE_METRICS } from './PinkTreeGeometry.js';

/**
 * 1. 主粒子圣诞树 + 彩灯串 + 挂饰 + 礼盒 + 旋舞星尘 着色器 (GLSL3)
 * 采用像素尺寸自适应抗锯齿高斯核 + 舒缓呼吸光韵，彻底消除旋转时的子像素频闪噪点。
 */
export const PINK_PARTICLE_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_sizeBoost;
uniform float u_intro;
uniform float u_burst;      // 树尖引爆后 0..1 爆裂炸现进度
uniform float u_swirlSpeed;
uniform vec3 u_palette[6];
uniform vec3 u_fogTint;
uniform vec3 u_pointerWorld;
uniform float u_pointerForce;
uniform float u_wishWarmth; // 许愿圣诞星抵达树冠后的柔和暖光祝愿波 (0..1)
uniform float u_wishWaveY;  // 许愿流光当前高度

attribute vec3 aColorSpec; // x: role(0..5), y: hdrGain, z: highlightBlend
attribute float aSize;
attribute float aPhase;
attribute float aKind;
attribute float aSpeed;
attribute vec3 aFlow;

out vec3 v_color;
out float v_phase;
out float v_speed;
out float v_pointSize;
out float v_heroGlint;
out float v_isBulb;
out float v_warmGlow;
flat out int v_kind;

vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

vec3 resolvePinkPalette(float role, float blend, float yPos) {
  int idx = int(clamp(floor(role + 0.5), 0.0, 5.0));
  vec3 base = u_palette[0];
  if (idx == 1) base = u_palette[1];
  else if (idx == 2) base = u_palette[2];
  else if (idx == 3) base = u_palette[3];
  else if (idx == 4) base = u_palette[4];
  else if (idx == 5) base = u_palette[5];

  base = mix(base, u_palette[2], blend * 0.30);
  float crownGlow = smoothstep(8.2, 10.6, yPos);
  return mix(base, u_palette[4] * 0.90, crownGlow * 0.22);
}

void main() {
  int kind = int(aKind + 0.5);
  vec3 p = position;
  float swirlT = u_time * u_swirlSpeed;
  float extraGlow = 0.0;
  float extraSize = 1.0;

  // =========================================================================
  // 1. 优雅沉静的动态编排（采用空间连贯微风，避免随机抖动导致画面躁动）
  // =========================================================================
  if (kind == 0 || kind == 1 || kind == 2 || kind == 4 || kind == 9 || kind == 10 || kind == 11) {
    float treeSpin = swirlT * 0.068;
    p.xz = rot2(p.xz, treeSpin);
    // 礼盒稳稳安放在树底地面，仅树冠与挂饰随柔和冬风轻轻舒展
    if (kind != 11) {
      float breezeAmp = (kind == 2) ? 0.008 : (kind == 9 || kind == 10 ? 0.016 : 0.014);
      float spatialPhase = p.y * 0.38 + p.x * 0.22 + p.z * 0.18;
      p.x += sin(u_time * 0.48 + spatialPhase) * breezeAmp;
      p.z += cos(u_time * 0.42 + spatialPhase * 0.9) * breezeAmp;
    }
  } else if (kind == 3) {
    // 螺旋魔法星尘丝带：丝滑旋转 + 缓慢上升的暖粉能量波
    float ribbonSpin = swirlT * 0.115;
    p.xz = rot2(p.xz, ribbonSpin);
    float isTrail = aFlow.z;
    float flutter = isTrail > 0.5 ? 0.065 : 0.016;
    float spatial = p.y * 0.5 + aFlow.x;
    p.x += sin(u_time * 0.72 + spatial) * flutter;
    p.z += cos(u_time * 0.65 + spatial) * flutter;
    float wavePhase = fract(aFlow.y - swirlT * 0.11);
    float energyWave = exp(-pow(min(wavePhase, 1.0 - wavePhase) * 6.5, 2.0));
    extraGlow += energyWave * 0.48;
    extraSize *= 1.0 + energyWave * 0.16;
  } else if (kind == 5) {
    // 100% 纯粒子星冠：稳重缓转，双星尘环交错巡行
    vec3 rel = p - vec3(0.0, ${TREE_METRICS.starY.toFixed(2)}, 0.0);
    float ringTag = aFlow.x;
    if (ringTag < 0.5) {
      rel.xz = rot2(rel.xz, swirlT * 0.34);
      rel.xy = rot2(rel.xy, sin(u_time * 0.65) * 0.045);
    } else if (ringTag < 1.5) {
      rel.xz = rot2(rel.xz, swirlT * 0.48);
    } else {
      rel.xz = rot2(rel.xz, -swirlT * 0.58);
    }
    p = vec3(0.0, ${TREE_METRICS.starY.toFixed(2)}, 0.0) + rel;
  } else if (kind == 6) {
    // 旋舞上升的魔法星尘流：温柔螺旋爬升
    float cycleH = 14.2;
    float rise = aSpeed * 0.42 * swirlT;
    float yNew = mod(p.y + rise + 0.35, cycleH) - 0.35;
    float hNorm = clamp((yNew + 0.35) / cycleH, 0.0, 1.0);

    float baseR = max(length(p.xz), 0.25);
    float baseAng = atan(p.z, p.x);
    float angularVel = (aFlow.z > 0.5 ? 0.24 : 0.10) * (1.2 - hNorm * 0.42);
    float ang = baseAng + swirlT * angularVel + hNorm * 2.15 + sin(u_time * 0.38 + aPhase) * 0.16;
    float targetR = mix(baseR * 1.06, baseR * 0.55 + 0.85, hNorm);
    targetR += sin(u_time * 0.55 + aPhase * 1.3 + hNorm * 4.2) * 0.20;
    p = vec3(cos(ang) * targetR, yNew, sin(ang) * targetR);

    float loopFade = smoothstep(0.0, 0.14, hNorm) * (1.0 - smoothstep(0.84, 1.0, hNorm));
    extraSize *= mix(0.55, 1.08, loopFade);
    extraGlow -= (1.0 - loopFade) * 1.0;
  } else if (kind == 7) {
    // 树底旋涡银河粉尘池：沉静优雅的星系慢转
    float rad = length(p.xz);
    float spin = swirlT * (0.036 + 0.068 / (1.0 + rad * 0.28));
    p.xz = rot2(p.xz, spin);
  } else if (kind == 8) {
    p.xz = rot2(p.xz, swirlT * 0.006);
  }

  // =========================================================================
  // 2. 两段式电影开场：彩带螺旋上升时隐藏树体 → 抵达树尖爆开，由星冠炸现全树！
  // =========================================================================
  float introFade = 1.0;
  float introScale = 1.0;
  float introLead = 0.0;

  if (u_intro < 0.999) {
    if (kind == 8) {
      // 远景深空星辰在暗夜中率先静谧浮现，衬托飞舞上升的魔法彩带
      introFade = smoothstep(0.0, 0.18, u_intro);
    } else if (u_burst <= 0.001) {
      // Act 1 彩带攀升阶段：树体与挂饰完全隐于星芒之中，留出纯净舞台给彩带
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    } else if (kind == 5) {
      // 树顶星冠在引爆瞬间率先璀璨绽放
      float starT = clamp(u_burst / 0.34, 0.0, 1.0);
      float easeStar = 1.0 - pow(1.0 - starT, 3.2);
      float pop = easeStar * (1.0 + 0.35 * sin(starT * 3.14159265) * (1.0 - starT * 0.4));
      vec3 starCenter = vec3(0.0, ${TREE_METRICS.starY.toFixed(2)}, 0.0);
      p = starCenter + (p - starCenter) * pop;
      introFade = smoothstep(0.0, 0.14, starT);
      introScale = mix(1.65, 1.0, easeStar) * introFade;
      introLead = pow(1.0 - easeStar, 1.8) * 1.45;
    } else {
      // Act 2 树尖星冠爆开：全树粒子、彩灯、挂饰、礼盒与银河底座如璀璨烟花瀑般由树尖瞬间向四周炸开落位！
      float h = clamp((position.y - 0.05) / 10.55, 0.0, 1.0);
      float jitter = fract(aPhase * 3.713) * 0.055;
      float extraDelay = (kind == 7) ? 0.05 : ((kind == 11) ? 0.06 : ((kind == 6) ? 0.03 : 0.0));
      float delay = (1.0 - h) * 0.10 + extraDelay + jitter;
      float localT = clamp((u_burst - delay) / max(0.42, 0.96 - delay), 0.0, 1.0);
      if (localT <= 0.001) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }

      // 高爆发初速 + 丝滑磁吸减速落位（Quartic Ease-Out）
      float e = 1.0 - pow(1.0 - localT, 3.8);
      vec3 apex = vec3(0.0, ${TREE_METRICS.starY.toFixed(2)}, 0.0);
      vec3 offsetFromApex = p - apex;

      // 爆开时的旋风扭转 + 向外向上的烟花穹顶抛物线弧度
      float swirlAng = (1.0 - e) * (1.75 + 1.05 * (1.0 - h));
      vec3 curRel = offsetFromApex * e;
      curRel.xz = rot2(curRel.xz, swirlAng);

      float xzLen = length(offsetFromApex.xz);
      vec2 radDir = xzLen > 0.001 ? (offsetFromApex.xz / xzLen) : vec2(cos(aPhase), sin(aPhase));
      float arc = sin(e * 3.14159265) * pow(1.0 - e, 0.42);
      float burstSpread = (kind == 7) ? 2.8 : (1.75 + 2.35 * (1.0 - h));
      curRel.xz += radDir * arc * burstSpread;
      curRel.y += arc * (2.55 + 1.25 * h);

      p = apex + curRel;

      introFade = smoothstep(0.0, 0.055, localT);
      introScale = mix(1.55, 1.0, e) * smoothstep(0.0, 0.04, localT);
      introLead = pow(1.0 - e, 1.75) * 1.45 * introFade;
    }
  }

  // =========================================================================
  // 3. 柔和交互反馈：指针轻拂星尘 + 圣诞许愿星温暖点亮彩灯（无生硬水波纹）
  // =========================================================================
  float warmGlow = introLead * 0.6;

  if (u_pointerForce > 0.01 && (kind == 6 || kind == 3 || kind == 7)) {
    vec3 diff = p - u_pointerWorld;
    float d2 = dot(diff, diff);
    float influence = exp(-d2 * 0.16) * u_pointerForce;
    if (influence > 0.004) {
      vec3 pushDir = normalize(diff + vec3(0.0001, 0.02, 0.0001));
      vec3 swirlTangent = normalize(vec3(-pushDir.z, 0.25, pushDir.x));
      p += (pushDir * 0.24 + swirlTangent * 0.46) * influence;
      warmGlow += influence * 0.42;
    }
  }

  // 圣诞许愿星升向树冠时的柔和暖光点亮（不扭曲树形，仅温柔提亮沿途彩灯与星冠）
  if (u_wishWarmth > 0.004 && kind != 8) {
    float hBand = exp(-pow((p.y - u_wishWaveY) * 0.55, 2.0));
    float festiveFactor = (kind == 9 || kind == 10 || kind == 5) ? 1.15 : 0.42;
    warmGlow += u_wishWarmth * (0.28 + 0.72 * hBand) * festiveFactor;
  }

  // =========================================================================
  // 4. 抗锯齿投影与防频闪尺寸补偿
  // =========================================================================
  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;

  float depthW = max(clip.w, 0.15);
  float rawSz = aSize * u_pixelScale * u_sizeBoost * introScale * extraSize / depthW;
  if (kind == 9 && aFlow.x > 0.5) rawSz *= 1.15;
  else if (kind == 10 && aFlow.x > 0.5) rawSz *= 1.25;
  else if (kind == 4) rawSz *= 1.10;

  if (warmGlow > 0.01) {
    rawSz *= 1.0 + min(0.24, warmGlow * 0.14);
  }

  // 最小像素直径 >= 2.6px，配合片段着色器自适应高斯宽度，根除旋转时的子像素闪烁
  float minPx = (kind == 8) ? 2.2 : ((kind == 9 && aFlow.x > 0.5) ? 5.2 : 2.8);
  float maxPx = (kind == 4) ? 26.0
    : ((kind == 9 && aFlow.x > 0.5) ? 15.0
    : ((kind == 10 && aFlow.x > 0.5) ? 18.0
    : ((kind == 5) ? 12.0
    : ((kind == 6) ? 11.0
    : ((kind == 8) ? 6.0 : 10.5)))));
  float clampedSz = clamp(rawSz, minPx, maxPx);
  gl_PointSize = clampedSz;

  // 若原始粒子小于最小抗锯齿尺寸，平滑按比例降低亮度，保持细腻 8K 质感且永不闪烁
  float aaEnergy = pow(clamp(rawSz / clampedSz, 0.28, 1.0), 1.35);

  float vortexLoopAlpha = (kind == 6) ? clamp(1.0 + extraGlow, 0.0, 1.0) : 1.0;
  float ribbonBoost = (kind == 3) ? (1.0 + max(extraGlow, 0.0)) : 1.0;
  vec3 col = resolvePinkPalette(aColorSpec.x, aColorSpec.z, p.y)
           * aColorSpec.y
           * introFade
           * vortexLoopAlpha
           * ribbonBoost
           * aaEnergy;

  // 圣诞许愿暖光到来时，柔和融入一丝香槟暖金光泽
  if (warmGlow > 0.01) {
    col = mix(col, col + u_palette[5] * 0.42, clamp(warmGlow * 0.48, 0.0, 0.55));
  }

  // 3D 前后立体明暗雕刻
  vec4 axisClip = projectionMatrix * vec4(modelViewMatrix[3].xyz + modelViewMatrix[1].xyz * p.y, 1.0);
  float facing = clamp((axisClip.w - clip.w) / max(length(p.xz), 0.08), -1.0, 1.0);
  if (kind == 0 || kind == 1) {
    col *= 0.30 + 0.82 * smoothstep(-0.75, 0.72, facing);
  } else if (kind == 3 || kind == 9 || kind == 10) {
    col *= 0.48 + 0.62 * smoothstep(-0.70, 0.70, facing);
  }

  // 轻微大气景深透视
  if (kind != 8 && kind != 5) {
    float depthNorm = clamp((depthW - 9.0) / 28.0, 0.0, 1.0);
    float depthAtten = mix(1.06, 0.70, depthNorm);
    col = mix(col, col * 0.80 + u_fogTint * 0.32, depthNorm * 0.16) * depthAtten;
  }

  if (kind == 7) {
    float outer = smoothstep(7.5, 15.2, length(p.xz));
    col *= (1.0 - outer * 0.60);
  }

  v_color = col;
  v_phase = aPhase;
  v_speed = aSpeed;
  v_pointSize = clampedSz;
  v_heroGlint = (kind == 4) ? aFlow.x : 0.0;
  v_isBulb = (kind == 9 || kind == 10) ? aFlow.x : 0.0;
  v_warmGlow = warmGlow;
  v_kind = kind;
}
`;

export const PINK_PARTICLE_FS = /* glsl */ `
uniform float u_time;
uniform float u_densityNorm;
uniform vec3 u_sparkleCore;

in vec3 v_color;
in float v_phase;
in float v_speed;
in float v_pointSize;
in float v_heroGlint;
in float v_isBulb;
in float v_warmGlow;
flat in int v_kind;

out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;

  // 像素尺寸自适应安全高斯指数：小粒子自动更柔滑，彻底杜绝旋转时子像素跳变闪烁！
  float maxSafeExp = clamp(0.30 * v_pointSize * v_pointSize, 2.2, 22.0);
  float smoothEdge = 1.0 - smoothstep(0.68, 1.0, sqrt(rr));

  float glow = 0.0;
  float gain = 0.20;
  // 极度沉静舒缓的呼吸韵律（默认几乎稳恒，拒绝杂乱频闪）
  float pulse = 0.95 + 0.05 * sin(u_time * 0.52 + v_phase * 2.3);

  if (v_kind == 0 || v_kind == 1 || v_kind == 2 || v_kind == 3) {
    float targetExp = (v_kind == 3) ? 14.0 : ((v_kind == 0) ? 12.0 : 9.5);
    float coreExp = min(targetExp, maxSafeExp);
    float haloAmp = (v_kind == 2) ? 0.045 : ((v_kind == 1) ? 0.036 : 0.028);
    glow = (0.92 * exp(-rr * coreExp) + haloAmp * exp(-rr * 2.8)) * smoothEdge;
    if (v_kind == 0) gain = 0.21;
    else if (v_kind == 1) gain = 0.14;
    else if (v_kind == 2) gain = 0.13;
    else {
      gain = 0.36;
      pulse = 0.91 + 0.09 * sin(u_time * 0.68 + v_phase * 2.0);
    }
  } else if (v_kind == 4) {
    // 精选舒缓闪烁星光：柔和缓慢的星钻呼吸，无高频频闪
    float ang = v_phase * 0.5;
    float ca = cos(ang);
    float sa = sin(ang);
    vec2 q = mat2(ca, -sa, sa, ca) * p;
    float raySharp = min(22.0, maxSafeExp * 1.45);
    float crossRay = exp(-abs(q.x) * raySharp) * exp(-abs(q.y) * 2.6)
                   + exp(-abs(q.y) * raySharp) * exp(-abs(q.x) * 2.6);
    float core = 1.05 * exp(-rr * min(24.0, maxSafeExp * 1.35)) + 0.12 * exp(-rr * 4.2);
    glow = (core + (0.24 + 0.14 * v_heroGlint) * crossRay) * smoothEdge;
    float calmBreath = pow(0.5 + 0.5 * sin(u_time * (0.55 + v_speed * 0.42) + v_phase * 2.0), 1.8);
    pulse = 0.58 + 0.42 * calmBreath;
    gain = 0.56;
  } else if (v_kind == 5) {
    // 100% 纯粒子树顶星冠微粒：稳恒璀璨，无躁动闪烁
    float coreExp = min(16.0, maxSafeExp);
    glow = (0.96 * exp(-rr * coreExp) + 0.075 * exp(-rr * 3.2)) * smoothEdge;
    pulse = 0.92 + 0.08 * sin(u_time * 0.9 + v_phase);
    gain = 0.29;
  } else if (v_kind == 6) {
    // 旋舞星尘流：丝滑沉静的流动粉尘
    float coreExp = min(13.0, maxSafeExp);
    glow = (0.92 * exp(-rr * coreExp) + 0.065 * exp(-rr * 2.8)) * smoothEdge;
    pulse = 0.90 + 0.10 * sin(u_time * 0.65 + v_phase * 2.2);
    gain = 0.42;
  } else if (v_kind == 7) {
    // 树底旋涡银河星尘池
    float coreExp = min(13.0, maxSafeExp);
    glow = (0.90 * exp(-rr * coreExp) + 0.045 * exp(-rr * 3.0)) * smoothEdge;
    gain = 0.29;
  } else if (v_kind == 8) {
    // 远景深空星辰：静谧缓慢呼吸
    float coreExp = min(14.0, maxSafeExp);
    glow = (0.94 * exp(-rr * coreExp) + 0.03 * exp(-rr * 3.4)) * smoothEdge;
    pulse = 0.84 + 0.16 * sin(u_time * (0.42 + v_speed * 0.35) + v_phase * 2.0);
    gain = 0.56;
  } else if (v_kind == 9) {
    // 圣诞垂弧香槟暖金彩灯串（灯珠柔润发亮 + 细腻灯线）
    if (v_isBulb > 0.5) {
      glow = (0.95 * exp(-rr * 7.5) + 0.24 * exp(-rr * 2.4)) * smoothEdge;
      pulse = 0.84 + 0.16 * sin(u_time * (0.75 + v_speed * 0.35) + v_phase * 2.0);
      gain = 0.62;
    } else {
      float coreExp = min(12.0, maxSafeExp);
      glow = (0.90 * exp(-rr * coreExp) + 0.05 * exp(-rr * 3.0)) * smoothEdge;
      gain = 0.25;
    }
  } else if (v_kind == 10) {
    // 纯粒子光雕圣诞圆球与晶钻挂饰
    if (v_isBulb > 0.5) {
      // 挂饰核心半透明玻璃柔光晕
      glow = (0.45 * exp(-rr * 3.6) + 0.25 * exp(-rr * 1.8)) * smoothEdge;
      gain = 0.38;
    } else {
      float coreExp = min(13.0, maxSafeExp);
      glow = (0.92 * exp(-rr * coreExp) + 0.045 * exp(-rr * 3.0)) * smoothEdge;
      gain = 0.24;
    }
  } else {
    // 树底纯粒子发光圣诞礼盒与蝴蝶结缎带 (kind 11)
    float coreExp = min(13.0, maxSafeExp);
    glow = (0.94 * exp(-rr * coreExp) + 0.055 * exp(-rr * 3.0)) * smoothEdge;
    gain = 0.31;
  }

  vec3 emission = v_color * glow;
  if (v_kind == 9 && v_isBulb > 0.5) {
    // 圣诞暖灯珠中心微白，呈现精致玻璃小灯泡感
    emission += vec3(1.0, 0.90, 0.78) * (0.28 * exp(-rr * 18.0));
  }
  if (v_warmGlow > 0.01) {
    emission *= 1.0 + min(0.55, v_warmGlow * 0.36);
  }

  float norm = (v_kind == 5 || v_kind == 4 || v_kind == 8 || (v_kind == 9 && v_isBulb > 0.5))
    ? mix(1.0, u_densityNorm, 0.30)
    : u_densityNorm;
  fragColor = vec4(emission * pulse * gain * norm, 1.0);
}
`;

/**
 * 2. 树顶粒子星冠的光学衍射星芒核心（单点精灵，沉静优雅）
 */
export const APEX_FLARE_VS = /* glsl */ `
uniform float u_pixelScale;
uniform float u_intro;
uniform float u_time;
uniform float u_wishWarmth;
uniform float u_burstFlash;

out float v_vis;
out float v_warmth;

void main() {
  float vis = smoothstep(0.51, 0.62, u_intro);
  v_vis = vis;
  v_warmth = clamp(u_wishWarmth + u_burstFlash * 1.25, 0.0, 1.6);
  if (vis <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float pop = vis * (1.0 + 0.25 * sin(vis * 3.14159265) + u_burstFlash * 0.72);
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;
  float breath = 1.0 + 0.04 * sin(u_time * 1.1) + u_wishWarmth * 0.22;
  float sz = 4.0 * u_pixelScale * pop * breath / max(clip.w, 0.2);
  gl_PointSize = clamp(sz, 4.0, 320.0);
}
`;

export const APEX_FLARE_FS = /* glsl */ `
uniform float u_time;
uniform vec3 u_primaryColor;
uniform vec3 u_coreColor;
uniform vec3 u_goldColor;

in float v_vis;
in float v_warmth;
out vec4 fragColor;

void main() {
  if (v_vis <= 0.001) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float edgeFade = 1.0 - smoothstep(0.68, 1.0, r);
  float ang = atan(p.y, p.x);

  float core = exp(-r * r * 85.0) * 0.65;
  float innerGlow = exp(-r * 8.0) * 0.28;
  float outerHalo = exp(-r * 3.5) * 0.11;

  float rays6 = pow(abs(cos((ang - u_time * 0.09) * 3.0)), 26.0) * exp(-r * 3.3) * 0.44;
  float rays4 = pow(abs(cos((ang + u_time * 0.06 + 0.7854) * 2.0)), 32.0) * exp(-r * 3.8) * 0.34;
  float anamorphic = exp(-abs(p.y) * 40.0) * exp(-abs(p.x) * 2.7) * 0.30;

  vec3 accent = mix(u_primaryColor, u_goldColor, 0.22 + 0.45 * v_warmth);
  vec3 col = u_coreColor * (core * 0.72 + innerGlow * 0.24 + anamorphic * 0.26)
           + accent * (innerGlow * 0.66 + outerHalo + rays6 + rays4 + anamorphic * 0.58);

  float boost = 1.0 + v_warmth * 0.48;
  fragColor = vec4(col * edgeFade * boost * v_vis, 1.0);
}
`;

/**
 * 3. 漫天飘落的六瓣结晶雪花着色器 (6-Pointed Crystal Snowfall, GLSL3)
 * 程序化生成精致的六瓣分形冰晶雪花，柔和旋转飘落，彻底替代单调背景。
 */
export const SNOWFLAKE_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_intro;
uniform float u_swirlSpeed;

attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute float aSpin;
attribute float aTint;

out float v_rot;
out float v_alpha;
out float v_tint;
out float v_warmth;

void main() {
  vec3 p = position;
  float t = u_time * (0.65 + 0.35 * u_swirlSpeed);
  float cycleH = 19.0;
  p.y = mod(position.y - t * aSpeed + 1.2, cycleH) - 1.2;
  // 轻柔的冬夜微风横向摆动
  p.x += sin(u_time * 0.36 + aPhase + p.y * 0.22) * 1.15;
  p.z += cos(u_time * 0.28 + aPhase * 1.3 + p.y * 0.18) * 0.85;

  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;

  float depthW = max(clip.w, 0.15);
  float nearFade = smoothstep(3.2, 7.2, depthW);
  float farFade = 1.0 - smoothstep(34.0, 52.0, depthW);
  float yFade = smoothstep(-1.1, 0.8, p.y) * (1.0 - smoothstep(15.2, 17.6, p.y));
  float introVis = smoothstep(0.55, 0.90, u_intro);

  // 靠近圣诞树时反射出柔和的粉暖光辉
  float distTree = length(p.xz);
  v_warmth = (1.0 - smoothstep(2.0, 11.5, distTree)) * smoothstep(0.0, 10.5, p.y);

  float sz = aSize * u_pixelScale / depthW;
  gl_PointSize = clamp(sz, 4.0, 28.0);
  v_rot = aPhase + u_time * aSpin;
  v_alpha = nearFade * farFade * yFade * introVis * 0.56;
  v_tint = aTint;
}
`;

export const SNOWFLAKE_FS = /* glsl */ `
uniform vec3 u_pinkTint;
uniform vec3 u_goldTint;

in float v_rot;
in float v_alpha;
in float v_tint;
in float v_warmth;

out vec4 fragColor;

float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float c = cos(v_rot);
  float s = sin(v_rot);
  vec2 q = mat2(c, -s, s, c) * p;

  // 折叠至 60° 扇区，绘制纤细如霜丝的六瓣晶花雪片
  float ang = atan(q.y, q.x);
  float sector = 1.04719755; // PI / 3
  ang = abs(mod(ang + sector * 0.5, sector) - sector * 0.5);
  vec2 f = vec2(cos(ang), sin(ang)) * r;

  float dMain = sdSeg(f, vec2(0.0, 0.0), vec2(0.78, 0.0));
  float dBranch1 = sdSeg(f, vec2(0.30, 0.0), vec2(0.49, 0.16));
  float dBranch2 = sdSeg(f, vec2(0.52, 0.0), vec2(0.68, 0.12));
  float dHex = abs(max(f.x * 0.866025 + f.y * 0.5, f.y) - 0.16);

  float d = min(min(dMain, dBranch1), min(dBranch2, dHex + 0.014));
  float crystal = 1.0 - smoothstep(0.014, 0.058, d);
  float coreGlow = exp(-r * r * 14.0) * 0.45;
  float softHalo = exp(-r * r * 4.5) * 0.24;
  float mask = (crystal * 0.82 + coreGlow + softHalo) * (1.0 - smoothstep(0.76, 1.0, r));

  vec3 snowBase = mix(vec3(1.55, 1.48, 1.65), u_pinkTint * 0.72, 0.32 + 0.42 * v_tint);
  vec3 col = mix(snowBase, u_goldTint * 0.72 + u_pinkTint * 0.35, v_warmth * 0.45);
  fragColor = vec4(col * mask * v_alpha, 1.0);
}
`;

/**
 * 4. 圣诞点击互动特效着色器：六瓣飞雪绽放 + 螺旋升空圣诞许愿流星 (GLSL3)
 * aShape = 0: 旋转飘落的粉光六瓣结晶雪花
 * aShape = 1: 许愿圣诞流星头部与拖尾暖金粉星尘
 */
export const CHRISTMAS_CLICK_VS = /* glsl */ `
uniform float u_pixelScale;

attribute float aSize;
attribute float aAlpha;
attribute float aRot;
attribute float aShape;
attribute vec3 aColor;

out vec3 v_color;
out float v_alpha;
out float v_rot;
out float v_shape;

void main() {
  if (aAlpha <= 0.004) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = clip;
  float sz = aSize * u_pixelScale / max(clip.w, 0.15);
  gl_PointSize = clamp(sz, 3.0, 52.0);
  v_color = aColor;
  v_alpha = aAlpha;
  v_rot = aRot;
  v_shape = aShape;
}
`;

export const CHRISTMAS_CLICK_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
in float v_rot;
in float v_shape;

out vec4 fragColor;

float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}

void main() {
  if (v_alpha <= 0.004) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float c = cos(v_rot);
  float s = sin(v_rot);
  vec2 q = mat2(c, -s, s, c) * p;
  float edgeFade = 1.0 - smoothstep(0.75, 1.0, r);

  if (v_shape < 0.5) {
    // 圣诞魔法结晶雪花
    float ang = atan(q.y, q.x);
    float sector = 1.04719755;
    ang = abs(mod(ang + sector * 0.5, sector) - sector * 0.5);
    vec2 f = vec2(cos(ang), sin(ang)) * r;
    float dMain = sdSeg(f, vec2(0.0, 0.0), vec2(0.78, 0.0));
    float dB1 = sdSeg(f, vec2(0.32, 0.0), vec2(0.50, 0.15));
    float dB2 = sdSeg(f, vec2(0.54, 0.0), vec2(0.70, 0.12));
    float d = min(dMain, min(dB1, dB2));
    float flake = 1.0 - smoothstep(0.016, 0.062, d);
    float halo = exp(-r * r * 5.2) * 0.38;
    fragColor = vec4(v_color * (flake * 0.88 + halo) * edgeFade * v_alpha, 1.0);
  } else if (v_shape < 1.5) {
    // 许愿圣诞流星头部（优雅四芒星）
    float crossRay = exp(-abs(q.x) * 18.0) * exp(-abs(q.y) * 2.2)
                   + exp(-abs(q.y) * 18.0) * exp(-abs(q.x) * 2.2);
    float core = exp(-r * r * 20.0) + 0.28 * exp(-r * r * 3.8);
    fragColor = vec4(v_color * (core + 0.58 * crossRay) * edgeFade * v_alpha, 1.0);
  } else {
    // 丝滑温暖的许愿流星拖尾光尘（柔和无频闪）
    float glow = (0.92 * exp(-r * r * 7.5) + 0.18 * exp(-r * r * 2.5)) * edgeFade;
    fragColor = vec4(v_color * glow * v_alpha, 1.0);
  }
}
`;

/**
 * 5. 高空梦幻粉紫极光帷幕着色器 (Ethereal Fantasy Aurora Curtain, GLSL3)
 * 为深邃夜空远景增添飘渺奇幻极光层次，彻底打破背景单调。
 */
export const AURORA_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const AURORA_FS = /* glsl */ `
uniform float u_time;
uniform float u_intro;
uniform float u_intensity;
uniform vec3 u_auroraA;
uniform vec3 u_auroraB;

in vec2 vUv;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  if (u_intensity <= 0.005 || u_intro <= 0.01) discard;
  float introVis = smoothstep(0.55, 0.94, u_intro);

  // 两道在深空远方轻轻摇曳的丝绸状极光折带
  float x = vUv.x;
  float y = vUv.y;

  float wave1 = 0.50 + 0.14 * sin(x * 7.5 + u_time * 0.16) + 0.07 * sin(x * 15.0 - u_time * 0.12);
  float band1 = exp(-pow((y - wave1) * 5.2, 2.0));
  float curtain1 = 0.55 + 0.45 * noise2(vec2(x * 16.0 + u_time * 0.08, y * 2.4 - u_time * 0.05));

  float wave2 = 0.62 + 0.12 * cos(x * 6.2 - u_time * 0.13 + 1.2) + 0.06 * sin(x * 12.5 + u_time * 0.10);
  float band2 = exp(-pow((y - wave2) * 6.4, 2.0));
  float curtain2 = 0.50 + 0.50 * noise2(vec2(x * 20.0 - u_time * 0.06, y * 3.0 + u_time * 0.04));

  // 上下柔羽化，绝无边界接缝
  float vFade = smoothstep(0.0, 0.28, y) * (1.0 - smoothstep(0.72, 1.0, y));
  float hFade = smoothstep(0.0, 0.12, x) * (1.0 - smoothstep(0.88, 1.0, x));

  vec3 col = u_auroraA * (band1 * curtain1 * 0.68)
           + u_auroraB * (band2 * curtain2 * 0.58);

  float alpha = vFade * hFade * introVis * u_intensity * 0.14;
  fragColor = vec4(col * alpha, 1.0);
}
`;

/**
 * 6. 电影大光圈光学散景着色器 (Optical Bokeh Discs)
 */
export const BOKEH_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_intro;
uniform float u_swirlSpeed;
uniform float u_bokehIntensity;
uniform vec3 u_bokehColors[4];

attribute float aSize;
attribute float aPhase;
attribute float aColorIdx;
attribute float aIntensity;
attribute float aSpeed;
attribute float aLayer;

out vec3 v_color;
out float v_alpha;
out float v_phase;
out float v_softness;

vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

void main() {
  if (u_bokehIntensity <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  vec3 p = position;
  float t = u_time * u_swirlSpeed;
  float orbitSpeed = (aLayer < 0.5) ? 0.025 : ((aLayer < 1.5) ? 0.038 : 0.014);
  p.xz = rot2(p.xz, t * orbitSpeed * (0.7 + aSpeed));
  p.y += sin(u_time * aSpeed * 0.72 + aPhase) * 0.45;
  p.x += cos(u_time * aSpeed * 0.52 + aPhase * 1.3) * 0.28;

  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;

  float depthW = max(clip.w, 0.1);
  float nearFade = smoothstep(2.4, 7.2, depthW);
  float farFade = 1.0 - smoothstep(38.0, 56.0, depthW);
  float introVis = smoothstep(0.55, 0.92, u_intro);

  float focusDist = abs(depthW - 22.0);
  float cocBoost = 1.0 + clamp(focusDist / 24.0, 0.0, 0.55);

  float sz = aSize * cocBoost * u_pixelScale / depthW;
  gl_PointSize = clamp(sz, 5.0, 74.0);

  int cIdx = int(clamp(floor(aColorIdx + 0.5), 0.0, 3.0));
  vec3 baseCol = u_bokehColors[0];
  if (cIdx == 1) baseCol = u_bokehColors[1];
  else if (cIdx == 2) baseCol = u_bokehColors[2];
  else if (cIdx == 3) baseCol = u_bokehColors[3];

  float layerAlpha = (aLayer < 0.5) ? 0.54 : ((aLayer < 1.5) ? 0.88 : 0.92);
  float breath = 0.84 + 0.16 * sin(u_time * (0.42 + aSpeed * 0.5) + aPhase * 2.1);

  v_color = baseCol;
  v_alpha = aIntensity * layerAlpha * nearFade * farFade * introVis * breath * u_bokehIntensity;
  v_phase = aPhase;
  v_softness = clamp(focusDist / 16.0, 0.35, 1.0);
}
`;

export const BOKEH_FS = /* glsl */ `
in vec3 v_color;
in float v_alpha;
in float v_phase;
in float v_softness;

out vec4 fragColor;

void main() {
  if (v_alpha <= 0.002) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;

  float r = length(p);
  if (r > 1.0) discard;

  float softDisc = 1.0 - smoothstep(0.46, 0.98, r);
  float creamyCore = exp(-r * r * 2.4);
  float subtleRim = smoothstep(0.55, 0.78, r) * (1.0 - smoothstep(0.78, 0.98, r)) * 0.14;

  float shape = softDisc * 0.42 + creamyCore * 0.44 + subtleRim;
  vec3 col = v_color * (0.88 + 0.18 * creamyCore);

  fragColor = vec4(col * shape * v_alpha, 1.0);
}
`;

/**
 * 7. 实时程序化体积雾与魔法圣光光束着色器 (Volumetric Fog & God-Ray Cones)
 */
export const VOLUMETRIC_FOG_VS = /* glsl */ `
out vec2 vUv;
out vec3 vNormalView;
out vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalView = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const VOLUMETRIC_FOG_FS = /* glsl */ `
uniform float u_time;
uniform float u_intro;
uniform float u_intensity;
uniform vec3 u_fogColor;
uniform vec3 u_rayColor;
uniform int u_mode; // 0: 地面漂浮体积雾盘, 1: 树体柔光光锥/丁达尔光束, 2: 核心梦幻雾晕

in vec2 vUv;
in vec3 vNormalView;
in vec3 vViewDir;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = m * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  if (u_intensity <= 0.005 || u_intro <= 0.01) discard;
  float burstVis = smoothstep(0.53, 0.88, u_intro);
  // 地面薄雾在彩带启程时先亮起一丝柔粉底韵，引爆瞬间全量舒展
  float introVis = (u_mode == 0)
    ? mix(0.26 * smoothstep(0.0, 0.22, u_intro), 1.0, burstVis)
    : burstVis;
  if (introVis <= 0.002) discard;

  if (u_mode == 0) {
    vec2 c = vUv * 2.0 - 1.0;
    float r = length(c);
    if (r > 1.0) discard;

    float ang = atan(c.y, c.x);
    vec2 swirlUv = vec2(cos(ang - u_time * 0.06 + r * 1.4), sin(ang - u_time * 0.06 + r * 1.4)) * r * 2.6;
    float mist1 = fbm(swirlUv + vec2(u_time * 0.04, -u_time * 0.03));
    float mist2 = fbm(swirlUv * 1.7 - vec2(u_time * 0.05, u_time * 0.025));
    float mist = mix(mist1, mist2, 0.45);

    float radial = exp(-r * r * 3.1) * (1.0 - smoothstep(0.62, 1.0, r));
    float centerBounce = exp(-r * r * 7.8) * 0.45;
    float density = (radial * (0.38 + 0.76 * mist) + centerBounce * 0.62) * u_intensity * introVis * 0.155;
    vec3 col = mix(u_fogColor, u_rayColor, centerBounce * 0.65 + mist * 0.35);
    fragColor = vec4(col * density, 1.0);
  } else if (u_mode == 1) {
    float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.9);
    float verticalFade = smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));

    float shafts = 0.45 + 0.55 * sin(vUv.x * 37.699 + u_time * 0.18) * cos(vUv.x * 18.85 - u_time * 0.14);
    float fogWisp = fbm(vec2(vUv.x * 5.0 + u_time * 0.03, vUv.y * 3.2 - u_time * 0.10));
    float beam = fresnel * verticalFade * (0.30 + 0.70 * shafts) * (0.40 + 0.75 * fogWisp);

    vec3 col = mix(u_fogColor, u_rayColor, vUv.y * 0.55 + 0.15);
    fragColor = vec4(col * beam * u_intensity * introVis * 0.095, 1.0);
  } else {
    vec2 c = vUv * 2.0 - 1.0;
    float r = length(c);
    if (r > 1.0) discard;

    float wisp = fbm(c * 2.4 + vec2(u_time * 0.035, -u_time * 0.06));
    float softShape = exp(-r * r * 3.0) * (1.0 - smoothstep(0.65, 1.0, r));
    vec3 col = mix(u_fogColor, u_rayColor, exp(-r * r * 5.0) * 0.45 + wisp * 0.25);
    fragColor = vec4(col * softShape * (0.52 + 0.64 * wisp) * u_intensity * introVis * 0.115, 1.0);
  }
}
`;

/**
 * 8. 四级多尺度电影 HDR Bloom 与霓虹粉保真合成着色器 (GLSL1 Fullscreen Quad)
 */
export const POST_QUAD_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const BLOOM_EXTRACT_FS = /* glsl */ `
uniform sampler2D u_scene;
uniform float u_threshold;
uniform float u_knee;
varying vec2 vUv;

void main() {
  vec3 c = max(texture2D(u_scene, vUv).rgb, vec3(0.0));
  float br = max(c.r, max(c.g, c.b));
  float rq = clamp(br - u_threshold + u_knee, 0.0, 2.0 * u_knee);
  rq = (rq * rq) / max(4.0 * u_knee, 0.0001);
  float contrib = max(rq, br - u_threshold) / max(br, 0.0001);
  gl_FragColor = vec4(c * contrib, 1.0);
}
`;

export const BLOOM_BLUR_FS = /* glsl */ `
uniform sampler2D u_tex;
uniform vec2 u_step;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(u_tex, vUv).rgb * 0.204164;
  c += texture2D(u_tex, vUv + u_step * 1.407333).rgb * 0.304005;
  c += texture2D(u_tex, vUv - u_step * 1.407333).rgb * 0.304005;
  c += texture2D(u_tex, vUv + u_step * 3.294215).rgb * 0.093913;
  c += texture2D(u_tex, vUv - u_step * 3.294215).rgb * 0.093913;
  gl_FragColor = vec4(c, 1.0);
}
`;

export const FINAL_COMPOSITE_FS = /* glsl */ `
uniform sampler2D u_scene;
uniform sampler2D u_bloom0;
uniform sampler2D u_bloom1;
uniform sampler2D u_bloom2;
uniform sampler2D u_bloom3;
uniform float u_bloomStrength;
uniform float u_exposure;
uniform float u_aspect;
uniform float u_time;
uniform float u_fogIntensity;
uniform vec3 u_voidBase;
uniform vec3 u_voidGlow;

varying vec2 vUv;

vec3 neonFilmic(vec3 x) {
  vec3 aces = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  vec3 expCurve = vec3(1.0) - exp(-x * 0.92);
  vec3 mixed = mix(expCurve, aces, 0.45);
  return pow(clamp(mixed, 0.0, 1.0), vec3(1.03));
}

void main() {
  vec3 sceneCol = texture2D(u_scene, vUv).rgb;

  vec3 b0 = texture2D(u_bloom0, vUv).rgb * 0.36;
  vec3 b1 = texture2D(u_bloom1, vUv).rgb * 0.28;
  vec3 b2 = texture2D(u_bloom2, vUv).rgb * 0.22;
  vec3 b3 = texture2D(u_bloom3, vUv).rgb * 0.14;
  vec3 bloomSum = (b0 + b1 + b2 + b3) * u_bloomStrength;

  vec2 uv = (vUv - 0.5) * vec2(u_aspect, 1.0);
  vec2 centerShift = uv - vec2(0.0, 0.02);
  float radialGlow = exp(-dot(centerShift, centerShift) * 2.4);
  vec2 floorShift = uv - vec2(0.0, -0.36);
  float floorBounce = exp(-((floorShift.x * floorShift.x) / 0.24 + (floorShift.y * floorShift.y) / 0.055));

  vec3 backdrop = u_voidBase
                + u_voidGlow * radialGlow * (0.42 + 0.58 * u_fogIntensity)
                + u_voidGlow * floorBounce * (0.48 * u_fogIntensity);

  vec3 hdr = backdrop + sceneCol + bloomSum;
  vec3 mapped = neonFilmic(max(hdr, vec3(0.0)) * u_exposure);

  float vig = 1.0 - 0.34 * smoothstep(0.32, 1.28, length(uv));
  vec3 finalCol = mapped * vig;

  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(u_time * 11.3) * 64.0, vec2(0.06711056, 0.00583715))));
  finalCol += (ign - 0.5) * (1.25 / 255.0);

  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
`;
