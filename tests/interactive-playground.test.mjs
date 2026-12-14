import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { SkyLanterns } from '../src/scene/SkyLanterns.js';
import { StarlightWand, WAND_PALETTES } from '../src/scene/StarlightWand.js';
import { GiftBoxOrnaments } from '../src/scene/GiftBoxOrnaments.js';
import { GachaCardOverlay } from '../src/ui/GachaCardOverlay.js';
import { StarlightPiano } from '../src/ui/StarlightPiano.js';
import { SoundEngine } from '../src/audio/SoundEngine.js';
import { ROMANTIC_TRACK } from '../src/config/tracks.js';
import { DEFAULT_LANTERNS, GACHA_CARDS, PIANO_MELODIES, PIANO_NOTES } from '../src/config/yuting.js';

function makeCamera() {
  const camera = new PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 5, 24);
  camera.lookAt(0, 4.5, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('SkyLanterns loads preset lanterns, launches & persists user wish, and supports pickAtNDC', () => {
  const storage = makeMemoryStorage();
  const camera = makeCamera();
  const sky = new SkyLanterns({ storage });
  try {
    assert.equal(sky.getAllWishes().length, DEFAULT_LANTERNS.length);

    const launched = sky.launch('想和王玉婷一起看海', camera, '王玉婷');
    assert.ok(launched);
    assert.equal(sky.getAllWishes().length, DEFAULT_LANTERNS.length + 1);

    // 推进升空动画，确认位置上升且可被点击命中
    for (let i = 0; i < 40; i++) {
      sky.update(0.1, 1, false);
    }
    const newest = sky.lanterns.at(-1);
    assert.ok(newest.holder.position.y > 4.0, 'Expected launched lantern to rise into the sky');

    const proj = newest.holder.position.clone().add(new Vector3(0, 0.55 * newest.scale, 0)).project(camera);
    const picked = sky.pickAtNDC(camera, proj.x, proj.y, 1280, 720, false);
    assert.ok(picked);
    assert.equal(picked.text, '想和王玉婷一起看海');

    // 验证新实例能从存储恢复用户愿望灯
    const restored = new SkyLanterns({ storage });
    try {
      assert.ok(restored.getAllWishes().some((item) => item.text === '想和王玉婷一起看海'));
    } finally {
      restored.dispose();
    }
  } finally {
    sky.dispose();
  }
});

test('StarlightWand draws 3D ribbon strokes, rotates after release, and supports undo & clear', () => {
  const camera = makeCamera();
  const wand = new StarlightWand();
  try {
    wand.setEnabled(true);
    wand.setPalette('auroraBlue');
    assert.equal(wand.paletteId, 'auroraBlue');
    assert.ok(WAND_PALETTES[wand.paletteId]);

    wand.beginStroke(new Vector3(-2, 5, 0), camera);
    assert.equal(wand.strokeCount, 1);
    assert.equal(wand.addPoint(new Vector3(-1, 6, 0), camera), true);
    assert.equal(wand.addPoint(new Vector3(0, 5.5, 0), camera), true);
    assert.equal(wand.addPoint(new Vector3(1, 6, 0), camera), true);
    wand.endStroke();

    const prevRot = wand.strokeGroup.rotation.y;
    wand.update(0.5, camera, 600, false);
    assert.ok(wand.strokeGroup.rotation.y > prevRot, 'Completed 3D strokes should gently rotate');

    assert.equal(wand.undo(), true);
    assert.equal(wand.strokeCount, 0);

    wand.beginStroke(new Vector3(0, 4, 0), camera);
    wand.addPoint(new Vector3(1, 5, 0), camera);
    wand.endStroke();
    assert.equal(wand.clearAll(), true);
    assert.equal(wand.strokeCount, 0);
  } finally {
    wand.dispose();
  }
});

test('GiftBoxOrnaments animates opening burst and respawns after cooldown', () => {
  const bursts = [];
  const gifts = new GiftBoxOrnaments({
    onOpenBurst: (pos, idx) => bursts.push({ pos, idx }),
  });
  try {
    gifts.update(0.1, 1, 0);
    assert.equal(gifts.group.visible, true);

    const opened = gifts.openBox(0);
    assert.ok(opened);
    assert.equal(opened.index, 0);

    // 推进开箱震动与弹盖阶段
    for (let i = 0; i < 12; i++) {
      gifts.update(0.08, 1, 0);
    }
    assert.equal(bursts.length, 1);
    assert.equal(bursts[0].idx, 0);

    // 推进冷却恢复
    for (let i = 0; i < 45; i++) {
      gifts.update(0.1, 1, 0);
    }
    assert.equal(gifts.boxes[0].state, 'idle');
    assert.equal(gifts.boxes[0].root.visible, true);
  } finally {
    gifts.dispose();
  }
});

test('GachaCardOverlay draws cards, persists collection, and toggles redemption state', (t) => {
  globalThis.document = { getElementById: () => null };
  t.after(() => { delete globalThis.document; });

  const storage = makeMemoryStorage();
  const overlay = new GachaCardOverlay({ storage });
  assert.equal(overlay.ownedCount, 0);

  const first = overlay.drawCard();
  assert.ok(GACHA_CARDS.some((c) => c.id === first.card.id));
  assert.equal(first.isNew, true);
  assert.equal(overlay.ownedCount, 1);

  assert.equal(overlay.toggleRedeemed(first.card.id), true);
  assert.equal(overlay.toggleRedeemed(first.card.id), false);

  const reloaded = new GachaCardOverlay({ storage });
  assert.equal(reloaded.ownedCount, 1);
});

test('StarlightPiano tracks melody guide progression and triggers completion reward', (t) => {
  globalThis.document = { getElementById: () => null };
  t.after(() => { delete globalThis.document; });

  const played = [];
  const completed = [];
  const piano = new StarlightPiano({
    onNotePlay: (info) => played.push(info.index),
    onMelodyComplete: (melody) => completed.push(melody.id),
  });

  piano.setOpen(true);
  assert.equal(piano.handleKey('z'), false);

  const targetMelody = PIANO_MELODIES[0];
  for (const noteIdx of targetMelody.notes) {
    const hotkey = PIANO_NOTES[noteIdx].key;
    assert.equal(piano.handleKey(hotkey), true);
  }
  assert.equal(played.length, targetMelody.notes.length);
  assert.deepEqual(completed, [targetMelody.id]);
});

test('ROMANTIC_TRACK aligns bars and SoundEngine new sfx/piano APIs are safe without AudioContext', () => {
  assert.equal(ROMANTIC_TRACK.melody.length % 8, 0);
  const bars = ROMANTIC_TRACK.melody.length / 8;
  assert.equal(ROMANTIC_TRACK.chords.length, bars);
  assert.equal(ROMANTIC_TRACK.bass.length, bars);

  const engine = new SoundEngine({ tracks: [ROMANTIC_TRACK] });
  assert.equal(engine.currentTrack.id, ROMANTIC_TRACK.id);
  assert.doesNotThrow(() => {
    engine.playPianoNote(523.25);
    engine.playPentatonicNote(0.5);
    engine.playSfx('lantern');
    engine.playSfx('gachaOpen');
    engine.playSfx('gachaSSR');
  });
  engine.dispose();
});
