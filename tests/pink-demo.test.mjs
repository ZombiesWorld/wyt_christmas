import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  PINK_MOODS,
  PINK_MOOD_ORDER,
  PINK_QUALITY_PRESETS,
  CAMERA_PRESETS,
  CAMERA_PRESET_ORDER,
  DEFAULT_ATMOSPHERE,
} from '../src/pink-demo/presets.js';
import {
  TREE_METRICS,
  PARTICLE_KINDS,
  pinkTreeRadius,
  pinkRibbonPoint,
  buildPinkTreeGeometry,
  buildSnowflakeGeometry,
  buildBokehGeometry,
} from '../src/pink-demo/PinkTreeGeometry.js';
import {
  INTRO_TIMING,
  computeIntroPhase,
  introRibbonCurvePoint,
  buildIntroRibbonGeometry,
  buildIntroRibbonDustGeometry,
} from '../src/pink-demo/IntroRibbon.js';

test('pink demo presets define valid 6-tone HDR pink+champagne palettes, qualities, and camera views', () => {
  assert.deepEqual(PINK_MOOD_ORDER, ['neonFantasy', 'sakuraDream', 'roseOrchid']);
  for (const id of PINK_MOOD_ORDER) {
    const mood = PINK_MOODS[id];
    assert.ok(mood, `Missing mood ${id}`);
    assert.equal(mood.palette.length, 6);
    assert.equal(mood.bokehColors.length, 4);
    assert.equal(mood.auroraColorA.length, 3);
    assert.equal(mood.auroraColorB.length, 3);
    // 霓虹粉主色必须显著偏向红蓝粉通道
    const [r, g, b] = mood.palette[0];
    assert.ok(r > g * 2.0 && b > g * 1.5, `Expected glowing pink primary color for ${id}, got [${r}, ${g}, ${b}]`);
    // 圣诞暖香槟金点缀色 (palette[5]): R > G > B
    const [gr, gg, gb] = mood.palette[5];
    assert.ok(gr > gg && gg > gb, `Expected warm champagne gold accent in palette[5] for ${id}`);
    // 深邃暗夜背景保证极低亮度以凸显霓虹粉粒子
    assert.ok(mood.voidBase.every((v) => v >= 0 && v < 0.02));
  }

  for (const qId of ['smooth', 'high', 'ultra']) {
    const q = PINK_QUALITY_PRESETS[qId];
    assert.ok(q && q.scaleDesktop > 0 && q.scaleDesktop <= 1 && q.bokehCount >= 50 && q.snowCount >= 100);
  }

  for (const camId of CAMERA_PRESET_ORDER) {
    const c = CAMERA_PRESETS[camId];
    assert.ok(c && Number.isFinite(c.distance) && c.distance > 5);
  }

  assert.ok(DEFAULT_ATMOSPHERE.fogIntensity > 0 && DEFAULT_ATMOSPHERE.bokehIntensity > 0);
});

test('pinkTreeRadius creates a tapering multi-tiered conifer silhouette', () => {
  const rBottom = pinkTreeRadius(0.02, 0);
  const rMid = pinkTreeRadius(0.5, 0);
  const rTop = pinkTreeRadius(0.95, 0);
  const rApex = pinkTreeRadius(1.0, 0);

  assert.ok(rBottom > rMid && rMid > rTop && rTop > 0);
  assert.equal(rApex, 0);

  const meanRadius = (t) => {
    let sum = 0;
    const samples = 48;
    for (let i = 0; i < samples; i++) {
      sum += pinkTreeRadius(t, (i / samples) * Math.PI * 2);
    }
    return sum / samples;
  };
  const tierBottom = meanRadius(1.02 / TREE_METRICS.tiers);
  const tierNeckBelow = meanRadius(0.96 / TREE_METRICS.tiers);
  assert.ok(tierBottom > tierNeckBelow, 'Expected lower bough skirt mean radius to flare wider than tier neck below it');

  const [ribR, ribA, ribY] = pinkRibbonPoint(0.5, 0);
  assert.ok(Number.isFinite(ribR) && Number.isFinite(ribA));
  assert.ok(ribY > TREE_METRICS.bottomY && ribY < TREE_METRICS.topY);
});

test('buildPinkTreeGeometry produces deterministic Christmas tree layers including garlands, ornaments, and gift boxes', () => {
  const a = buildPinkTreeGeometry(0.36, 12345);
  const b = buildPinkTreeGeometry(0.36, 12345);
  try {
    assert.equal(a.particleCount, b.particleCount);
    assert.ok(a.particleCount > 50000, `Expected high-detail particle count, got ${a.particleCount}`);

    // 验证全部 12 类粒子层均存在（含新增的圣诞彩灯串、光粒挂饰与树底发光礼盒）
    for (const kindId of Object.values(PARTICLE_KINDS)) {
      assert.ok(a.kindCounts[kindId] > 0, `Expected non-zero count for particle kind ${kindId}`);
    }

    // 精选闪烁星芒数量克制，避免满屏杂乱频闪
    assert.ok(
      a.kindCounts[PARTICLE_KINDS.SPARKLE] < 300,
      `Expected restrained calm sparkle count at scale 0.36, got ${a.kindCounts[PARTICLE_KINDS.SPARKLE]}`,
    );

    const pos = a.geometry.getAttribute('position');
    const kinds = a.geometry.getAttribute('aKind');
    let starCount = 0;
    let starYMean = 0;
    let giftCount = 0;
    let giftMaxY = -Infinity;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `Non-finite particle at ${i}`);
      const k = Math.round(kinds.getX(i));
      if (k === PARTICLE_KINDS.STAR_CROWN) {
        starCount += 1;
        starYMean += y;
      } else if (k === PARTICLE_KINDS.GIFT_BOX) {
        giftCount += 1;
        giftMaxY = Math.max(giftMaxY, y);
      }
    }

    starYMean /= Math.max(1, starCount);
    assert.ok(
      Math.abs(starYMean - TREE_METRICS.starY) < 0.35,
      `Expected particle star crown centered near y=${TREE_METRICS.starY}, got ${starYMean}`,
    );
    assert.ok(giftCount > 1000 && giftMaxY < 2.0, `Expected particle gift boxes resting near base, got count=${giftCount}, maxY=${giftMaxY}`);

    assert.equal(pos.getX(42), b.geometry.getAttribute('position').getX(42));
  } finally {
    a.geometry.dispose();
    b.geometry.dispose();
  }
});

test('buildSnowflakeGeometry and buildBokehGeometry populate finite festive snowfall and bokeh layers', () => {
  const snow = buildSnowflakeGeometry(220, 42);
  const bokeh = buildBokehGeometry(300, 777);
  try {
    assert.equal(snow.count, 220);
    const sPos = snow.geometry.getAttribute('position');
    for (let i = 0; i < snow.count; i++) {
      assert.ok(Number.isFinite(sPos.getX(i)) && Number.isFinite(sPos.getY(i)) && Number.isFinite(sPos.getZ(i)));
    }

    assert.equal(bokeh.count, 300);
    const layerAttr = bokeh.geometry.getAttribute('aLayer');
    const sizeAttr = bokeh.geometry.getAttribute('aSize');
    const layerCounts = [0, 0, 0];
    for (let i = 0; i < bokeh.count; i++) {
      const layer = Math.round(layerAttr.getX(i));
      assert.ok(layer >= 0 && layer <= 2);
      layerCounts[layer] += 1;
      assert.ok(sizeAttr.getX(i) > 0.5);
    }
    assert.ok(layerCounts[0] > 20 && layerCounts[1] > 50 && layerCounts[2] > 50);
  } finally {
    snow.geometry.dispose();
    bokeh.geometry.dispose();
  }
});

test('IntroRibbon spirals monotonically from base to apex and transitions cleanly into apex detonation', () => {
  const start = computeIntroPhase(0);
  const midClimb = computeIntroPhase(INTRO_TIMING.climbEnd * 0.5);
  const atBurst = computeIntroPhase(INTRO_TIMING.burstStart + 0.04);
  const end = computeIntroPhase(1);

  assert.equal(start.climbHead, 0);
  assert.equal(start.burstProgress, 0);
  assert.ok(midClimb.climbHead > 0.35 && midClimb.climbHead < 0.75);
  assert.ok(midClimb.ribbonOpacity > 0.9);
  assert.equal(midClimb.burstProgress, 0);

  assert.ok(atBurst.burstProgress > 0 && atBurst.flashStrength > 0.3);
  assert.equal(end.burstProgress, 1);
  assert.equal(end.ribbonOpacity, 0);
  assert.equal(end.cameraLookYOffset, 0);

  // 验证螺旋彩带曲线从底座单调螺旋攀升至树顶星冠
  const [x0, y0, z0] = introRibbonCurvePoint(0, 0);
  const [xm, ym, zm] = introRibbonCurvePoint(0.5, 0);
  const [x1, y1, z1] = introRibbonCurvePoint(1, 0);
  assert.ok(y0 < ym && ym < y1);
  assert.ok(Math.abs(y1 - TREE_METRICS.starY) < 1e-4);
  assert.ok(Math.hypot(x0, z0) > Math.hypot(xm, zm) && Math.hypot(xm, zm) > Math.hypot(x1, z1));

  const ribbonGeo = buildIntroRibbonGeometry(120);
  const dust = buildIntroRibbonDustGeometry(600, 99);
  try {
    const rPos = ribbonGeo.getAttribute('position');
    assert.equal(rPos.count, 2 * (120 + 1) * 2);
    for (let i = 0; i < rPos.count; i++) {
      assert.ok(Number.isFinite(rPos.getX(i)) && Number.isFinite(rPos.getY(i)) && Number.isFinite(rPos.getZ(i)));
    }
    assert.equal(dust.count, 600);
  } finally {
    ribbonGeo.dispose();
    dust.geometry.dispose();
  }
});

test('pink-tree.html entry page and Vite multi-page config are wired together', async () => {
  const html = await readFile(new URL('../pink-tree.html', import.meta.url), 'utf8');
  const viteCfg = await readFile(new URL('../vite.config.js', import.meta.url), 'utf8');
  assert.match(html, /id="pink-scene"/);
  assert.match(html, /src="\/src\/pink-demo\/main\.js"/);
  assert.match(viteCfg, /pink-tree\.html/);
});
