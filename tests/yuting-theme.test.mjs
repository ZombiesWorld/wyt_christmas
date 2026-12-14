import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { NameMeteorShower } from '../src/scene/NameMeteorShower.js';
import { METEOR_CHARS, TARGET_NAME, WISH_NOTES } from '../src/config/yuting.js';

function makeCamera() {
  const camera = new PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 5, 24);
  camera.lookAt(0, 4.5, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

test('NameMeteorShower launches 王·玉·婷 in readable left-to-right order in both flight directions', () => {
  const camera = makeCamera();
  for (const direction of [-1, 1]) {
    const shower = new NameMeteorShower({ chars: METEOR_CHARS });
    try {
      const count = shower.launchWave(camera, {
        direction,
        baseDelay: 0,
        spacingDelay: 0.4,
        duration: 3.0,
      });
      assert.equal(count, 3);
      // 推进到三颗字同时在空中飞行的时刻
      for (let i = 0; i < 36; i++) {
        shower.update(0.05, camera, 600, 1, null, null, null, true);
      }
      const flying = shower.meteors
        .filter((m) => m.active && m.sprite.visible)
        .map((m) => {
          const proj = m.headPos.clone().project(camera);
          return { char: m.char, ndcX: proj.x };
        })
        .sort((a, b) => a.ndcX - b.ndcX);

      assert.equal(flying.length, 3);
      assert.equal(flying.map((item) => item.char).join(''), TARGET_NAME);
    } finally {
      shower.dispose();
    }
  }
});

test('NameMeteorShower pickAtNDC catches a flying name meteor and clears it', () => {
  const camera = makeCamera();
  const shower = new NameMeteorShower({ chars: METEOR_CHARS });
  try {
    shower.launchWave(camera, { direction: -1, baseDelay: 0, spacingDelay: 0.35, duration: 3.0 });
    for (let i = 0; i < 30; i++) {
      shower.update(0.05, camera, 600, 1, null, null, null, true);
    }
    const target = shower.meteors.find((m) => m.active && m.sprite.visible);
    assert.ok(target, 'Expected at least one visible flying meteor');

    const proj = new Vector3().copy(target.headPos).project(camera);
    const caught = shower.pickAtNDC(camera, proj.x, proj.y, 1280, 720, false);
    assert.ok(caught, 'Expected pickAtNDC to catch the meteor');
    assert.equal(caught.char, target.char);
    assert.equal(target.active, false);
    assert.equal(target.sprite.visible, false);
  } finally {
    shower.dispose();
  }
});

test('Yuting config provides 12 unique wish notes containing target name', () => {
  assert.equal(TARGET_NAME, '王玉婷');
  assert.equal(WISH_NOTES.length, 12);
  assert.equal(new Set(WISH_NOTES).size, 12);
  assert.ok(WISH_NOTES.some((line) => line.includes(TARGET_NAME)));
});

test('NameMeteorShower triggerShower unleashes 40+ background rain meteors with delicate text scale', () => {
  const camera = makeCamera();
  const shower = new NameMeteorShower({ chars: METEOR_CHARS });
  try {
    const total = shower.triggerShower(camera, 2);
    assert.ok(total >= 46, `Expected full meteor rain + name waves, got ${total}`);
    assert.ok(shower.activeRainCount() >= 40, `Expected >= 40 rain meteors, got ${shower.activeRainCount()}`);

    // 推进到流星暴雨活跃期，确认文字缩放精致小巧 (< 1.3) 且多颗细流星在空中可见
    for (let i = 0; i < 36; i++) {
      shower.update(0.06, camera, 600, 1, null, null, null, true);
    }
    const visibleText = shower.meteors.filter((m) => m.active && m.sprite.visible);
    assert.ok(visibleText.length >= 1);
    for (const m of visibleText) {
      assert.ok(m.sprite.scale.x < 1.3, `Expected refined delicate font scale < 1.3, got ${m.sprite.scale.x}`);
      assert.equal(m.headStar.visible, true);
    }
    const visibleRain = shower.rainMeteors.filter((r) => r.active && r.mesh.visible);
    assert.ok(visibleRain.length >= 4, `Expected multiple concurrent rain meteors visible, got ${visibleRain.length}`);
  } finally {
    shower.dispose();
  }
});
