import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { levelPack } from '../catalog.mjs';
import { renderFiles } from '../render-diagrams.mjs';
import { createSession } from './session.mjs';
import { loadContent } from './load.mjs';
import { validateContent } from './validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('目录数据通过校验，并和生成的 JSON 一致', () => {
  const checked = validateContent(levelPack);
  assert.deepEqual(checked.errors, []);
  assert.equal(checked.ok, true);
  const loaded = loadContent(root);
  assert.deepEqual(loaded, levelPack);
  const session = createSession(loaded);
  assert.equal(session.getArena().camera.mode, 'fixed');
  assert.equal(session.start().waveNumber, 1);
});

test('生成的布局图和节奏注释与数据源一致', () => {
  const files = renderFiles(levelPack);
  assert.equal(files.length, 36);
  for (const file of files) {
    const disk = readFileSync(join(root, file.path), 'utf8');
    assert.equal(disk, file.contents, file.path);
  }
  for (const wave of levelPack.waves) {
    const markdown = readFileSync(join(root, wave.documents.layoutAndPacing), 'utf8');
    const svg = readFileSync(join(root, wave.documents.layoutSvg), 'utf8');
    assert.equal(markdown.includes(`## ${wave.documents.layoutHeading}`), true);
    assert.equal(markdown.includes(`## ${wave.documents.pacingHeading}`), true);
    assert.equal(svg.includes('节奏注释'), true);
    assert.equal(svg.includes(wave.title), true);
    for (const beat of wave.pacing.beats) assert.equal(markdown.includes(beat.note), true);
  }
  const wave5 = readFileSync(join(root, 'waves/wave-05.md'), 'utf8');
  assert.equal(wave5.includes('高强度'), true);
  const volley = levelPack.waves[4].pacing.beats.find((beat) => beat.cadence === 'volley');
  assert.ok(volley.gates.length >= 3);
  assert.equal(levelPack.waves.some((wave) => wave.number === 11), false);
});

test('关卡数据拒绝伤害和生命字段', () => {
  const broken = structuredClone(levelPack);
  broken.waves[0].hp = 3;
  const checked = validateContent(broken);
  assert.equal(checked.ok, false);
  assert.equal(checked.errors.some((error) => error.includes('hp')), true);
  assert.throws(() => createSession(broken));
});
