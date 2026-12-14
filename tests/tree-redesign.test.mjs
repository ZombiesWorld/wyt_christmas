import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';
import { TREE_STYLES, TREE_STYLE_ORDER, treeBranchRadius } from '../src/scene/TreeParticles.js';
import { TreeOrnaments } from '../src/scene/TreeOrnaments.js';
import { TreeCrownStar } from '../src/scene/TreeCrownStar.js';
import { TreeOrbitHalo } from '../src/scene/TreeOrbitHalo.js';

function makeCamera() {
  const camera = new PerspectiveCamera(47, 16 / 9, 0.1, 180);
  camera.position.set(0, 12, -21.5);
  camera.lookAt(0, 4.25, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

test('treeBranchRadius builds distinct tiered silhouettes across all 3 tree styles', () => {
  assert.deepEqual(TREE_STYLE_ORDER, ['couture', 'princess', 'crystal']);
  for (const styleId of TREE_STYLE_ORDER) {
    assert.ok(TREE_STYLES[styleId]);
    const rLow = treeBranchRadius(0.05, 0, styleId);
    const rMid = treeBranchRadius(0.5, 0, styleId);
    const rTop = treeBranchRadius(0.95, 0, styleId);
    assert.ok(Number.isFinite(rLow) && Number.isFinite(rMid) && Number.isFinite(rTop));
    assert.ok(rLow > rMid && rMid > rTop && rTop > 0, `Expected tapering tree profile for ${styleId}`);
  }
  // 公主裙摆底部显著宽于冰雪尖塔
  assert.ok(treeBranchRadius(0.04, 0, 'princess') > treeBranchRadius(0.04, 0, 'crystal'));
});

test('TreeOrnaments builds 3D jewels/hearts/icicles/fairy lights, switches styles, and supports jiggle', () => {
  const camera = makeCamera();
  const ornaments = new TreeOrnaments('couture');
  try {
    assert.ok(ornaments.items.length >= 45, `Expected dense 3D ornament set, got ${ornaments.items.length}`);
    assert.ok(ornaments.items.some((i) => i.kind === 'ball'));
    assert.ok(ornaments.items.some((i) => i.kind === 'heart'));
    assert.ok(ornaments.items.some((i) => i.kind === 'icicle'));

    ornaments.update(0.1, 1.0, 600, 1.0, 0);
    assert.equal(ornaments.group.visible, true);

    const jiggled = ornaments.jiggleItem(0);
    assert.ok(jiggled);
    assert.equal(ornaments.items[0].jiggleAmp, 1.0);
    ornaments.update(0.25, 1.25, 600, 1.0, 0);
    assert.ok(ornaments.items[0].jiggleAmp < 1.0, 'Jiggle spring should damp smoothly');

    // 验证拾取某个正面挂件
    ornaments.group.updateMatrixWorld();
    const target = ornaments.items[0];
    const proj = target.basePos.clone().applyMatrix4(ornaments.group.matrixWorld).project(camera);
    const hit = ornaments.pickAtNDC(camera, proj.x, proj.y, 1280, 720, false);
    assert.ok(hit);

    // 验证切换造型与星云态隐退
    ornaments.rebuild('princess');
    assert.equal(ornaments.styleId, 'princess');
    ornaments.update(0.1, 2.0, 600, 1.0, 1.0);
    assert.equal(ornaments.group.visible, false);
  } finally {
    ornaments.dispose();
  }
});

test('TreeCrownStar and TreeOrbitHalo reveal after intro and hide cleanly when scattered', () => {
  const crown = new TreeCrownStar();
  const halo = new TreeOrbitHalo();
  try {
    crown.update(1.5, 1.0, 0);
    halo.update(1.5, 1.0, 0);
    assert.equal(crown.group.visible, true);
    assert.equal(halo.mesh.visible, true);

    crown.update(2.0, 1.0, 1.0);
    halo.update(2.0, 1.0, 1.0);
    assert.equal(crown.group.visible, false);
    assert.equal(halo.mesh.visible, false);
  } finally {
    crown.dispose();
    halo.dispose();
  }
});
