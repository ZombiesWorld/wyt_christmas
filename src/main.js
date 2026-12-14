import './style.css';
import { Experience } from './scene/Experience.js';
import { HandController } from './interaction/HandController.js';
import { Controls } from './ui/Controls.js';
import { WishNoteOverlay } from './ui/WishNoteOverlay.js';
import { LanternModal } from './ui/LanternModal.js';
import { GachaCardOverlay } from './ui/GachaCardOverlay.js';
import { StarlightPiano } from './ui/StarlightPiano.js';
import { setupMobileLandscape } from './ui/MobileLandscape.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { CHRISTMAS_TRACKS, ROMANTIC_TRACK } from './config/tracks.js';
import { GEMINI_STAR_NOTES } from './config/yuting.js';
import { PhotoStore } from './storage/PhotoStore.js';
import { readTreeShare, treeShareUrl } from './storage/TreeShare.js';

const canvas = document.getElementById('scene');
const errorOverlay = document.getElementById('webgl-error');
const errorTitle = document.getElementById('webgl-error-title');
const errorText = document.getElementById('webgl-error-text');
const sharedId = new URL(location.href).searchParams.get('s');
let sharedTree;

function showFatalError(msg) {
  errorText.textContent = msg;
  errorOverlay.classList.remove('hidden');
  if (sharedId === null) return;

  const fallback = document.getElementById('share-fallback');
  fallback.classList.remove('hidden');
  const makeTree = document.createElement('a');
  makeTree.href = treeShareUrl();
  makeTree.className = 'tool-btn';
  makeTree.textContent = '制作我的圣诞树';
  errorTitle.textContent = sharedTree?.greeting || '无法打开圣诞树分享';
  fallback.replaceChildren();
  if (sharedTree) {
    const blessing = document.createElement('p');
    blessing.textContent = [sharedTree.blessing?.to, ...(sharedTree.blessing?.lines || [])].filter(Boolean).join('\n');
    const grid = document.createElement('div');
    grid.className = 'photo-grid';
    for (const photo of sharedTree.photos) {
      const original = document.createElement('a');
      original.className = 'photo-thumb-card';
      original.href = photo.url;
      const img = document.createElement('img');
      img.src = photo.url;
      img.alt = '查看分享照片';
      img.loading = 'lazy';
      original.append(img);
      grid.append(original);
    }
    fallback.append(blessing, grid);
  }
  fallback.append(makeTree);
}

async function start() {
  const sound = new SoundEngine({
    deferStart: true,
    tracks: [ROMANTIC_TRACK, ...CHRISTMAS_TRACKS],
  });
  const tryUnlockAudio = (e) => {
    if (e.target?.closest?.('#btn-sound, #btn-music-next')) return;
    sound.unlock({ fromGesture: true });
  };
  for (const evt of ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown']) {
    window.addEventListener(evt, tryUnlockAudio, { capture: true, passive: true });
  }
  const unlockInWeChat = () => sound.unlock({ fromGesture: true });
  if (typeof window.WeixinJSBridge?.invoke === 'function') {
    window.WeixinJSBridge.invoke('getNetworkType', {}, unlockInWeChat);
  } else {
    document.addEventListener('WeixinJSBridgeReady', unlockInWeChat, { once: true });
  }
  document.addEventListener('visibilitychange', () => sound.setPageHidden(document.hidden));

  if (sharedId !== null) {
    errorTitle.textContent = '正在打开圣诞树分享';
    errorText.textContent = '正在读取照片和祝福…';
    errorOverlay.classList.remove('hidden');
    sharedTree = await readTreeShare(sharedId);
    errorOverlay.classList.add('hidden');
  }
  let controls = null;
  let landscape;
  let meteorSoundCooldown = 0;
  let geminiNoteIdx = 0;
  const syncPlayback = () => landscape?.setPlaying(
    !experience.introCompleted || Boolean(controls?.openingPlaying) || experience.photoFireworks.playing
  );

  const wishOverlay = new WishNoteOverlay({
    onTriggerShower: () => controls?.triggerMeteorShower(3),
    onCelebrateComplete: () => {
      experience?.triggerMeteorShower?.(4);
      sound.playFireworkEvent('burst', { pan: 0, big: true });
    },
    onSound: (type) => sound.playSfx(type),
  });

  const gachaOverlay = new GachaCardOverlay({
    onDrawRequest: () => experience?.openRandomGiftBox?.(),
    onSound: (type) => sound.playSfx(type),
    onSSRCelebrate: () => {
      experience?.triggerMeteorShower?.(3);
      sound.playFireworkEvent('burst', { pan: 0, big: true });
    },
  });

  const lanternModal = new LanternModal({
    onLaunch: (text, author) => {
      const launched = experience?.launchLantern?.(text, author);
      if (launched) {
        sound.playSfx('lantern');
        wishOverlay.showToast({
          tag: '🏮 许愿孔明灯已点亮升空',
          text: launched.text,
          meta: `署名：${launched.author} · 点击空中灯笼随时可重温愿望`,
          durationMs: 4200,
        });
      }
      return launched;
    },
    getLanterns: () => experience?.skyLanterns?.getAllWishes?.() || [],
  });

  const starlightPiano = new StarlightPiano({
    onNotePlay: ({ note, heightNorm }) => {
      sound.unlock({ fromGesture: true });
      sound.playPianoNote(note.freq);
      experience?.triggerPianoVisual?.(heightNorm, note.color);
    },
    onMelodyComplete: (melody) => {
      experience?.triggerMeteorShower?.(3);
      sound.playSfx('wish');
      sound.playFireworkEvent('burst', { pan: 0, big: true });
      wishOverlay.showToast({
        tag: `🎹 演奏完成 · ${melody.name}`,
        text: melody.rewardText,
        meta: '满天「王·玉·婷」流星雨已为你点亮 ✨',
        durationMs: 5200,
      });
    },
  });

  const photoStore = sharedTree ? null : new PhotoStore();

  const experience = new Experience(canvas, {
    onStatus: (info) => controls?.updateStatus(info),
    onError: (msg) => showFatalError(msg),
    onSpark: () => sound.playSpark((experience._ndc?.x || 0) * 0.65),
    onCanvasSpark: ({ clientX, clientY, isHeart }) => wishOverlay.spawnFloatingChar(clientX, clientY, isHeart),
    onMeteorLaunch: () => {
      const now = performance.now();
      if (now - meteorSoundCooldown > 1800) {
        meteorSoundCooldown = now;
        sound.playSfx('meteor');
      }
    },
    onMeteorCaught: (caught) => {
      wishOverlay.unlockFromMeteor(caught);
    },
    onHeartEgg: () => {
      controls?.syncModeUI();
      sound.playSfx('heart');
      wishOverlay.showToast({
        tag: '✦ 触发树顶星光彩蛋 ✦',
        text: '你点亮了最亮的那颗星！整片银河为你聚成一颗跳动的心 ♥',
        meta: '再次点击「心动」或按 Esc 可变回圣诞树',
        durationMs: 4200,
      });
    },
    onLanternTap: (lantern) => {
      sound.playSfx('lantern');
      wishOverlay.showToast({
        tag: '🏮 夜空中的许愿灯',
        text: lantern.text,
        meta: `— ${lantern.author} · 打开魔法盒「许愿灯」可继续放飞`,
        durationMs: 4800,
      });
    },
    onGiftBoxOpen: () => {
      gachaOverlay.revealDraw();
    },
    onWandNote: (heightNorm) => {
      sound.playPentatonicNote(heightNorm);
    },
    onWandStateChange: (st) => {
      controls?.syncWandUI(st);
    },
    onConstellationComplete: () => {
      sound.playSfx('wish');
      controls?._showToast?.('✨ 专属星座连成！高空双子座星宿为你共鸣闪耀 ♊', 3400);
    },
    onGeminiIgnite: () => {
      sound.playSfx('gemini');
      const note = GEMINI_STAR_NOTES[geminiNoteIdx++ % GEMINI_STAR_NOTES.length];
      wishOverlay.showToast({
        tag: '♊ 双子座守护星 · Castor & Pollux',
        text: note,
        meta: '直接点击夜空中的双子座星图或按 B 键可随时唤醒 ✨',
        durationMs: 5200,
      });
    },
    onOrnamentTap: () => {
      sound.playSfx('ornament');
    },
    onChargeUpdate: (st) => wishOverlay.updateChargeRing(st),
    onChargeRelease: ({ clientX, clientY, fullCharge, pan }) => {
      wishOverlay.spawnFloatingChar(clientX, clientY, true);
      sound.playFireworkEvent('burst', { pan, big: fullCharge });
      if (fullCharge) {
        controls?._showToast?.('♥ 蓄力满格！双层粉金大爱心礼花 & 流星雨为你绽放 ✨', 3200);
      }
    },
    onFireworkSound: (type, detail) => sound.playFireworkEvent(type, detail),
    onFirstFrame: () => {
      sound.markSceneReady();
      setTimeout(() => {
        if (sound.isPendingUnlock) controls?.showAutoplayHint();
      }, 180);
    },
    onIntroStart: () => {
      document.body.classList.add('intro-pending');
      controls?.cancelIntroPoetry();
      syncPlayback();
    },
    onIntroReveal: () => document.body.classList.remove('intro-pending'),
    onIntroComplete: () => {
      controls?.playIntroPoetry();
      syncPlayback();
      handController.schedulePreload();
    },
    onFocusChange: (photoId) => {
      controls?.syncModeUI();
      if (photoId) sound.playSfx('flip');
    },
    onReticleUpdate: (st) => controls?.updateReticle(st),
    onCanvasTap: () => landscape?.toggleControls(),
    onPhotoFireworksChange: (playing, failed) => {
      controls?.syncPhotoFireworksUI(playing, failed);
      syncPlayback();
    },
    playFireworksWithoutPhotos: (complete) => controls.playFireworksWithoutPhotos(complete),
  });

  const handController = new HandController({
    video: document.getElementById('webcam-video'),
    previewCanvas: document.getElementById('webcam-canvas'),
    onStateChange: (st) => controls?.handleCamState(st),
    onGestureLabel: (text, active) => controls?.handleGestureLabel(text, active),
    onFireworksGesture: () => controls?.startFireworks(),
    onModeCommand: (mode) => {
      if (experience.photoFireworks.playing) return;
      if (mode === 'SCATTER' && experience.mode === 'FOCUS') return;
      if (experience.mode !== mode) {
        experience.setMode(mode);
        controls?.syncModeUI();
        sound.playSfx(mode === 'SCATTER' ? 'explode' : 'gather');
      }
    },
    hasPhotos: () =>
      experience.photoWall.hasVisiblePhotos() &&
      (experience.mode === 'SCATTER' || experience.mode === 'FOCUS'),
    onPinchGrab: (ndcX, ndcY) => {
      experience.grabNearestPhoto(ndcX, ndcY, true);
    },
    onPinchRelease: () => experience.releasePinchedPhoto(),
    onPinchSpark: (ndcX, ndcY) => {
      experience.triggerSparkAtNDC(ndcX, ndcY);
    },
    onFrame: (handState, dt) => {
      experience.applyHandInput(handState, dt);
    },
  });

  controls = new Controls({
    experience,
    handController,
    photoStore,
    sharedTree,
    sound,
    wishOverlay,
    lanternModal,
    gachaOverlay,
    starlightPiano,
    onOpeningPlaybackChange: syncPlayback,
  });

  landscape = setupMobileLandscape(
    document.getElementById('btn-landscape'),
    document.getElementById('btn-toolbar-landscape'),
    experience.mobile,
    () => controls.setToolbarHidden(true)
  );
  syncPlayback();
  controls.updateStatus({
    count: experience.treeParticles.particleCount,
    mode: experience.mode,
    theme: experience.targetTheme.name,
  });
}

start().catch((err) => {
  console.error(err);
  showFatalError(err?.message || '初始化 WebGL 渲染环境失败，请检查浏览器硬件加速设置。');
});
