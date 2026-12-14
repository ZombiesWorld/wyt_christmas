import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { ClickRippleRings } from '../src/scene/ClickRippleRings.js';
import { StarlightButterflies } from '../src/scene/StarlightButterflies.js';
import { SakuraStarPetals } from '../src/scene/SakuraStarPetals.js';
import { ConstellationWeaver } from '../src/scene/ConstellationWeaver.js';

function makeCamera() {
  const camera = new PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 5, 24);
  camera.lookAt(0, 4.5, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

test('ClickRippleRings triggers facing ripple rings and retires them cleanly', () => {
  const camera = makeCamera();
  const rings = new ClickRippleRings();
  try {
    const slot = rings.trigger(new Vector3(1, 5, 0), 3.0);
    assert.equal(slot.active, true);
    assert.equal(slot.mesh.visible, true);

    rings.update(0.3, camera, false);
    assert.ok(slot.uniforms.u_progress.value > 0 && slot.uniforms.u_progress.value < 1);

    for (let i = 0; i < 20; i++) rings.update(0.1, camera, false);
    assert.equal(slot.active, false);
    assert.equal(slot.mesh.visible, false);
  } finally {
    rings.dispose();
  }
});

test('StarlightButterflies spawns flapping 3D butterflies, emits wing dust, and fades out', () => {
  const dustPoints = [];
  const butterflies = new StarlightButterflies({
    onWingDust: (pos) => dustPoints.push(pos.clone()),
  });
  try {
    assert.equal(butterflies.spawn(new Vector3(2, 4, 1), 3), 3);
    assert.equal(butterflies.activeCount(), 3);

    for (let i = 0; i < 16; i++) butterflies.update(0.08, false);
    assert.ok(dustPoints.length > 0, 'Expected flying butterflies to shed wing dust');

    for (let i = 0; i < 60; i++) butterflies.update(0.1, false);
    assert.equal(butterflies.activeCount(), 0);
  } finally {
    butterflies.dispose();
  }
});

test('SakuraStarPetals blooms and falls smoothly before expiring', () => {
  const petals = new SakuraStarPetals();
  try {
    assert.equal(petals.spawn(new Vector3(0, 6, 0), 14), 14);
    assert.equal(petals.activeCount(), 14);

    for (let i = 0; i < 10; i++) petals.update(0.1, false);
    assert.equal(petals.activeCount(), 14);

    for (let i = 0; i < 50; i++) petals.update(0.1, false);
    assert.equal(petals.activeCount(), 0);
  } finally {
    petals.dispose();
  }
});

test('ConstellationWeaver connects 5 stars into a completed constellation and expires cleanly', () => {
  const camera = makeCamera();
  let completedCount = 0;
  const weaver = new ConstellationWeaver({
    onConstellationComplete: () => {
      completedCount++;
    },
  });
  try {
    const pts = [
      new Vector3(-3, 5, 0),
      new Vector3(-1.5, 6.2, 0),
      new Vector3(0, 5.4, 0),
      new Vector3(1.8, 6.6, 0),
      new Vector3(3.1, 5.1, 0),
    ];
    let lastRes = null;
    for (const pt of pts) {
      lastRes = weaver.addStar(pt);
      weaver.update(0.1, camera, false);
    }
    assert.equal(lastRes.completed, true);
    assert.equal(completedCount, 1);
    assert.equal(weaver.nodes.length, 5);
    assert.equal(weaver.links.length, 4);

    for (let i = 0; i < 120; i++) weaver.update(0.1, camera, false);
    assert.equal(weaver.nodes.length, 0);
    assert.equal(weaver.links.length, 0);
  } finally {
    weaver.dispose();
  }
});
