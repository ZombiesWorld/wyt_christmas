import './style.css';
import {
  PINK_MOODS,
  PINK_MOOD_ORDER,
  CAMERA_PRESETS,
  CAMERA_PRESET_ORDER,
  DEFAULT_ATMOSPHERE,
} from './presets.js';
import { PinkTreeExperience } from './PinkTreeExperience.js';

const canvas = document.getElementById('pink-scene');
const statsPill = document.getElementById('stats-pill');
const moodGroup = document.getElementById('mood-group');
const cameraGroup = document.getElementById('camera-group');
const btnRotate = document.getElementById('btn-rotate');
const btnReplay = document.getElementById('btn-replay');
const btnTune = document.getElementById('btn-tune');
const tunePanel = document.getElementById('tune-panel');
const btnTuneReset = document.getElementById('btn-tune-reset');
const selectQuality = document.getElementById('select-quality');
const btnCapture = document.getElementById('btn-capture');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnHideUi = document.getElementById('btn-hide-ui');
const btnRestoreUi = document.getElementById('btn-restore-ui');
const fallbackBox = document.getElementById('webgl-fallback');
const fallbackMsg = document.getElementById('webgl-fallback-msg');

const sliders = {
  fogIntensity: {
    input: document.getElementById('slider-fog'),
    val: document.getElementById('val-fog'),
  },
  bokehIntensity: {
    input: document.getElementById('slider-bokeh'),
    val: document.getElementById('val-bokeh'),
  },
  bloomMultiplier: {
    input: document.getElementById('slider-bloom'),
    val: document.getElementById('val-bloom'),
  },
  swirlSpeed: {
    input: document.getElementById('slider-swirl'),
    val: document.getElementById('val-swirl'),
  },
};

function showFallback(message) {
  if (fallbackMsg && message) fallbackMsg.textContent = message;
  fallbackBox?.classList.remove('hidden');
}

function updateSliderDisplays(atmo) {
  for (const [key, pair] of Object.entries(sliders)) {
    const num = Number(atmo[key]);
    if (pair.input) pair.input.value = String(num);
    if (pair.val) pair.val.textContent = `${Math.round(num * 100)}%`;
  }
}

let experience = null;

try {
  const probeCanvas = document.createElement('canvas');
  const probeCtx = probeCanvas.getContext('webgl2');
  if (!probeCtx) {
    throw new Error('当前浏览器未开启或不支持 WebGL2，请检查硬件加速设置。');
  }

  experience = new PinkTreeExperience(canvas, {
    onStats: ({ particles, fps, resolution, mood }) => {
      if (!statsPill) return;
      statsPill.textContent = `${mood} · ${particles.toLocaleString()} 光粒 · ${resolution} · ${fps} FPS`;
    },
  });

  if (selectQuality) {
    selectQuality.value = experience.qualityId;
  }
} catch (err) {
  console.error(err);
  showFallback(err?.message || 'WebGL2 渲染器启动失败，请刷新页面或切换浏览器重试。');
}

if (experience) {
  // 1. 构建氛围按钮
  const moodButtons = new Map();
  for (const moodId of PINK_MOOD_ORDER) {
    const mood = PINK_MOODS[moodId];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-btn' + (moodId === experience.moodId ? ' active' : '');
    btn.title = `${mood.name} (${mood.subtitle})`;
    btn.innerHTML = `<span class="mood-dot" style="background:${mood.swatch}"></span><span>${mood.name}</span>`;
    btn.addEventListener('click', () => {
      experience.setMood(moodId);
      for (const [id, el] of moodButtons) {
        el.classList.toggle('active', id === moodId);
      }
    });
    moodButtons.set(moodId, btn);
    moodGroup?.appendChild(btn);
  }

  // 2. 构建镜头视角按钮
  const camButtons = new Map();
  for (const presetId of CAMERA_PRESET_ORDER) {
    const preset = CAMERA_PRESETS[presetId];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-btn' + (presetId === experience.cameraPresetId ? ' active' : '');
    btn.textContent = preset.label;
    btn.addEventListener('click', () => {
      experience.setCameraPreset(presetId);
      for (const [id, el] of camButtons) {
        el.classList.toggle('active', id === presetId);
      }
    });
    camButtons.set(presetId, btn);
    cameraGroup?.appendChild(btn);
  }

  // 3. 基础控制
  const syncRotateBtn = () => {
    if (!btnRotate) return;
    btnRotate.classList.toggle('active', experience.autoRotate);
    btnRotate.textContent = experience.autoRotate ? '❚❚ 环绕' : '▶ 环绕';
  };
  syncRotateBtn();

  btnRotate?.addEventListener('click', () => {
    experience.toggleAutoRotate();
    syncRotateBtn();
  });

  btnReplay?.addEventListener('click', () => {
    experience.replayIntro();
  });

  // 4. 光影氛围微调面板
  const setTuneOpen = (open) => {
    tunePanel?.classList.toggle('hidden', !open);
    btnTune?.classList.toggle('active', open);
    btnTune?.setAttribute('aria-expanded', String(open));
  };

  btnTune?.addEventListener('click', () => {
    const isHidden = tunePanel?.classList.contains('hidden');
    setTuneOpen(Boolean(isHidden));
  });

  for (const [key, pair] of Object.entries(sliders)) {
    pair.input?.addEventListener('input', () => {
      const val = Number(pair.input.value);
      if (pair.val) pair.val.textContent = `${Math.round(val * 100)}%`;
      experience.setAtmosphere({ [key]: val });
    });
  }

  btnTuneReset?.addEventListener('click', () => {
    experience.setAtmosphere({ ...DEFAULT_ATMOSPHERE });
    updateSliderDisplays(DEFAULT_ATMOSPHERE);
  });

  // 5. 画质切换
  selectQuality?.addEventListener('change', () => {
    experience.setQuality(selectQuality.value);
  });

  // 6. 保存高清壁纸 PNG
  const saveWallpaper = () => {
    try {
      const dataUrl = experience.captureWallpaper();
      const link = document.createElement('a');
      link.download = `magical-pink-christmas-tree-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('导出壁纸失败:', err);
    }
  };
  btnCapture?.addEventListener('click', saveWallpaper);

  // 7. 全屏切换
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // 忽略浏览器权限拦截
    }
  };
  btnFullscreen?.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    if (!btnFullscreen) return;
    const isFull = Boolean(document.fullscreenElement);
    btnFullscreen.classList.toggle('active', isFull);
    btnFullscreen.textContent = isFull ? '退出全屏' : '全屏';
  });

  // 8. 纯净隐藏界面模式
  const setUiHidden = (hidden) => {
    document.body.classList.toggle('ui-hidden', hidden);
    btnRestoreUi?.classList.toggle('hidden', !hidden);
    if (hidden) setTuneOpen(false);
  };
  btnHideUi?.addEventListener('click', () => setUiHidden(true));
  btnRestoreUi?.addEventListener('click', () => setUiHidden(false));

  // 9. 快捷键支持
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const key = e.key.toLowerCase();
    if (e.code === 'Space') {
      e.preventDefault();
      experience.toggleAutoRotate();
      syncRotateBtn();
    } else if (key === 'r') {
      experience.replayIntro();
    } else if (key === 'h') {
      setUiHidden(!document.body.classList.contains('ui-hidden'));
    } else if (key === 't') {
      setTuneOpen(Boolean(tunePanel?.classList.contains('hidden')));
    } else if (key === 'f') {
      toggleFullscreen();
    } else if (key === 'p') {
      saveWallpaper();
    } else if (key === 'escape') {
      if (document.body.classList.contains('ui-hidden')) {
        setUiHidden(false);
      } else {
        setTuneOpen(false);
      }
    }
  });

  // 暴露调试实例方便检查
  window.__pinkTreeExperience = experience;
}
