import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';
import { GEMINI_LINKS, GEMINI_STARS, GeminiConstellation } from '../src/scene/GeminiConstellation.js';
import { HeartCenterBadge } from '../src/scene/HeartCenterBadge.js';
import { GACHA_CARDS, GEMINI_STAR_NOTES } from '../src/config/yuting.js';

function makeDefaultCamera() {
  const camera = new PerspectiveCamera(47, 16 / 9, 0.1, 180);
  // 与 Experience 默认相机一致 (yaw = -PI/2, pitch = 0.36, distance = 23)
  const pitch = 0.36;
  const dist = 23;
  camera.position.set(0, 4.25 + dist * Math.sin(pitch), -dist * Math.cos(pitch));
  camera.lookAt(0, 4.25, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

test('GeminiConstellation places Castor & Pollux in visible sky, supports pickAtNDC and ignite ceremony', () => {
  const camera = makeDefaultCamera();
  const ignitedPayloads = [];
  const gemini = new GeminiConstellation({
    onIgnite: (p) => ignitedPayloads.push(p),
  });
  try {
    assert.equal(GEMINI_STARS.length, 12);
    assert.equal(GEMINI_LINKS.length, 12);
    assert.equal(GEMINI_STARS[0].id, 'castor');
    assert.equal(GEMINI_STARS[1].id, 'pollux');

    gemini.update(0.2, camera, 1, false, false);
    assert.equal(gemini.group.visible, true);

    // 验证北河二位于默认镜头右上象限可见区且可被点击命中
    gemini.group.updateMatrixWorld();
    const castorWorld = gemini.stars[0].localPos.clone().applyMatrix4(gemini.group.matrixWorld);
    const proj = castorWorld.clone().project(camera);
    assert.ok(proj.x > 0 && proj.x < 1, `Expected Castor in right viewport, got ndcX=${proj.x}`);
    assert.ok(proj.y > 0 && proj.y < 1, `Expected Castor in upper viewport, got ndcY=${proj.y}`);

    const hit = gemini.pickAtNDC(camera, proj.x, proj.y, 1280, 720, false);
    assert.ok(hit);
    assert.equal(hit.star.id, 'castor');

    const payload = gemini.ignite();
    assert.equal(ignitedPayloads.length, 1);
    assert.ok(payload.castorPos.distanceTo(payload.polluxPos) > 1.0);
    assert.ok(gemini.igniteTimer > 0);
  } finally {
    gemini.dispose();
  }
});

test('HeartCenterBadge orbits twin Gemini guardian stars around the 3D heart', () => {
  const badge = new HeartCenterBadge();
  try {
    badge.update(1.0, 1.0);
    assert.equal(badge.sprite.visible, true);
    assert.equal(badge.castorStar.visible, true);
    assert.equal(badge.polluxStar.visible, true);
    assert.ok(badge.castorStar.position.distanceTo(badge.polluxStar.position) > 6.0);
  } finally {
    badge.dispose();
  }
});

test('Gemini notes and limited SSR twin-star gacha card are configured', () => {
  assert.ok(GEMINI_STAR_NOTES.length >= 6);
  assert.ok(GACHA_CARDS.some((c) => c.id === 'ssr-gemini-double-love' && c.rarity === 'SSR'));
});
