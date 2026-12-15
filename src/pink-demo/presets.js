/**
 * 「幻粉星尘圣诞树」演示页配色氛围、画质与镜头预设
 * 包含电光霓虹粉、樱粉、珍珠白、深玫紫、粉钻星芒与香槟暖金六维 HDR 色板。
 */

export const PINK_MOODS = {
  neonFantasy: {
    id: 'neonFantasy',
    name: '霓虹幻粉',
    subtitle: 'Neon Pink Fantasy',
    swatch: 'linear-gradient(135deg, #ff2a9d 0%, #ff85cc 55%, #ffd9b3 100%)',
    accent: '#ff7bc4',
    palette: [
      [2.85, 0.22, 1.52], // 0: 纯正电光霓虹粉（枝梢亮边与主轮廓）
      [2.28, 0.62, 1.58], // 1: 梦幻樱桃粉（主树冠与柔和星尘）
      [2.95, 1.92, 2.52], // 2: 柔珠粉白（霜雾高光与丝带亮芯）
      [1.15, 0.07, 0.72], // 3: 深魅丝绒玫紫（树冠阴影层次与立体内腹）
      [3.95, 2.45, 3.35], // 4: 粉钻星芒（舒缓闪烁星光与树顶核心）
      [3.35, 2.08, 1.18], // 5: 圣诞香槟暖金（彩灯串、挂饰与礼盒缎带）
    ],
    voidBase: [0.004, 0.0015, 0.009],
    voidGlow: [0.032, 0.005, 0.026],
    fogColor: [0.85, 0.13, 0.50],
    rayColor: [1.12, 0.28, 0.68],
    auroraColorA: [1.08, 0.16, 0.68],
    auroraColorB: [0.52, 0.22, 1.15],
    bokehColors: [
      [1.88, 0.22, 1.08],
      [1.80, 0.64, 1.32],
      [2.15, 1.48, 1.05], // 暖香槟粉金散景光斑
      [1.22, 0.18, 0.98],
    ],
    bloomStrength: 0.45,
    exposure: 0.96,
  },
  sakuraDream: {
    id: 'sakuraDream',
    name: '樱雾梦境',
    subtitle: 'Ethereal Sakura Mist',
    swatch: 'linear-gradient(135deg, #ff7eb9 0%, #ffc2e2 55%, #ffe9cf 100%)',
    accent: '#ffaad6',
    palette: [
      [2.65, 0.56, 1.54], // 0: 柔霓虹樱粉
      [2.38, 1.06, 1.74], // 1: 柔雾粉樱
      [3.15, 2.32, 2.75], // 2: 暖珠粉白
      [1.24, 0.20, 0.84], // 3: 暮樱玫影
      [4.05, 2.90, 3.55], // 4: 月光粉钻
      [3.42, 2.32, 1.38], // 5: 柔暖香槟金
    ],
    voidBase: [0.006, 0.002, 0.010],
    voidGlow: [0.036, 0.010, 0.028],
    fogColor: [0.96, 0.30, 0.60],
    rayColor: [1.20, 0.46, 0.78],
    auroraColorA: [1.15, 0.36, 0.74],
    auroraColorB: [0.68, 0.36, 1.12],
    bokehColors: [
      [1.90, 0.52, 1.24],
      [2.00, 0.98, 1.50],
      [2.35, 1.72, 1.22],
      [1.38, 0.36, 1.06],
    ],
    bloomStrength: 0.48,
    exposure: 0.98,
  },
  roseOrchid: {
    id: 'roseOrchid',
    name: '星玫极光',
    subtitle: 'Orchid Magenta Glow',
    swatch: 'linear-gradient(135deg, #ff1e8a 0%, #c84bff 55%, #ffd2f0 100%)',
    accent: '#ff64cc',
    palette: [
      [3.02, 0.16, 1.60], // 0: 炽烈洋红霓虹
      [1.88, 0.36, 1.98], // 1: 魅惑兰紫粉
      [2.85, 1.68, 2.72], // 2: 丁香粉白
      [0.92, 0.06, 0.98], // 3: 暗夜深紫玫
      [4.12, 2.15, 3.78], // 4: 霓虹星钻
      [3.28, 1.92, 1.35], // 5: 玫瑰鎏金
    ],
    voidBase: [0.003, 0.001, 0.011],
    voidGlow: [0.026, 0.004, 0.036],
    fogColor: [0.78, 0.11, 0.65],
    rayColor: [1.02, 0.22, 0.84],
    auroraColorA: [1.05, 0.14, 0.88],
    auroraColorB: [0.42, 0.28, 1.35],
    bokehColors: [
      [1.96, 0.18, 1.18],
      [1.50, 0.36, 1.76],
      [2.18, 1.36, 1.28],
      [1.08, 0.14, 1.30],
    ],
    bloomStrength: 0.46,
    exposure: 0.96,
  },
};

export const PINK_MOOD_ORDER = ['neonFantasy', 'sakuraDream', 'roseOrchid'];

export const PINK_QUALITY_PRESETS = {
  smooth: {
    id: 'smooth',
    label: '流畅',
    scaleDesktop: 0.36,
    scaleMobile: 0.24,
    bokehCount: 68,
    snowCount: 150,
    maxDpr: 1.25,
    maxDim: 1600,
    sizeBoost: 1.12,
  },
  high: {
    id: 'high',
    label: '精细',
    scaleDesktop: 0.62,
    scaleMobile: 0.40,
    bokehCount: 92,
    snowCount: 220,
    maxDpr: 1.75,
    maxDim: 2560,
    sizeBoost: 1.04,
  },
  ultra: {
    id: 'ultra',
    label: '8K 极致',
    scaleDesktop: 1.0,
    scaleMobile: 0.64,
    bokehCount: 118,
    snowCount: 300,
    maxDpr: 2.0,
    maxDim: 3840,
    sizeBoost: 0.98,
  },
};

export const CAMERA_PRESETS = {
  cinema: {
    id: 'cinema',
    label: '电影全景',
    yaw: -Math.PI * 0.5,
    pitch: 0.15,
    distance: 24.4,
    targetY: 5.2,
    autoOrbitSpeed: 0.062,
  },
  heroLow: {
    id: 'heroLow',
    label: '仰望星冠',
    yaw: -Math.PI * 0.38,
    pitch: -0.04,
    distance: 20.6,
    targetY: 5.95,
    autoOrbitSpeed: 0.052,
  },
  macro: {
    id: 'macro',
    label: '特写微粒',
    yaw: -Math.PI * 0.62,
    pitch: 0.13,
    distance: 12.6,
    targetY: 5.85,
    autoOrbitSpeed: 0.04,
  },
  crown: {
    id: 'crown',
    label: '树冠俯瞰',
    yaw: -Math.PI * 0.5,
    pitch: 0.52,
    distance: 25.0,
    targetY: 4.75,
    autoOrbitSpeed: 0.07,
  },
};

export const CAMERA_PRESET_ORDER = ['cinema', 'heroLow', 'macro', 'crown'];

export const DEFAULT_ATMOSPHERE = {
  fogIntensity: 0.85,
  bokehIntensity: 0.85,
  bloomMultiplier: 1.0,
  swirlSpeed: 1.0,
};
