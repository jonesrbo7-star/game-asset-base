/**
 * 把 catalog.mjs 写成 JSON、布局图和节奏注释。
 * 运行：node content/levels/render-diagrams.mjs
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { levelPack } from './catalog.mjs';

const CADENCE_LABEL = {
  sparse: '疏落单发',
  alternating: '轮流',
  packed: '加密轮流',
  paired: '成对',
  volley: '齐射',
  rotating: '轮转',
};

const EMIT_LABEL = {
  one: '每次一架',
  'one-per-gate-together': '每次每门一架，同时',
  sequence: '每次按顺序走完',
};

const ORIGIN_X = 130;
const ORIGIN_Y = 78;
const SPAN_X = 740;
const SPAN_Y = 390;

function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function num(value) {
  return JSON.stringify(value);
}

function esc(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function mapX(x) {
  return ORIGIN_X + x * SPAN_X;
}

function mapY(y) {
  return ORIGIN_Y + y * SPAN_Y;
}

function fmt(value) {
  return (Math.round(value * 100) / 100).toFixed(2);
}

function gateById(arena, id) {
  return arena.gates.find((gate) => gate.id === id);
}

function laneById(arena, id) {
  return arena.lanes.find((lane) => lane.id === id);
}

function gateLabel(arena, id) {
  const gate = gateById(arena, id);
  const lane = laneById(arena, gate.lane);
  return `${gate.side === 'left' ? '左' : '右'}${lane.name}`;
}

function beatTitle(beat, arena) {
  if (beat.kind === 'announce') return '宣告';
  if (beat.kind === 'lull') return '空窗';
  if (beat.kind === 'resolve') return '清场';
  const ids = beat.gates || beat.sequence;
  return `${CADENCE_LABEL[beat.cadence]}（${ids.map((id) => gateLabel(arena, id)).join('、')}）`;
}

function diagram(active, arenaMode) {
  const cell = (id) => (arenaMode ? '[门]' : active.has(id) ? '[*]' : '[ ]');
  const empty = '.   .   .   .   .   .   .   .   .';
  const mid = '.   .   .   P   .   .   S   .   .';
  const row = (label, leftId, rightId, middle) => `${label.padEnd(6, ' ')}${cell(leftId)}   ${middle}   ${cell(rightId)}`;
  return [
    row('high', 'gate-left-high', 'gate-right-high', empty),
    row('mid', 'gate-left-mid', 'gate-right-mid', mid),
    row('low', 'gate-left-low', 'gate-right-low', empty),
    '      ===================== ground =====================',
  ].join('\n');
}

function coordLine(label, x, y) {
  return `- ${label}：x ${num(x)}，y ${num(y)}`;
}

function regionLines(arena) {
  return Object.entries(arena.regions).map(([id, region]) => {
    return `- ${id}：x ${num(region.x)}，y ${num(region.y)}，宽 ${num(region.w)}，高 ${num(region.h)}。${region.note}`;
  });
}

export function arenaMarkdown(pack) {
  const { arena } = pack;
  const station = arena.anchors.station;
  const player = arena.anchors.playerStart;
  return [
    '<!-- 由 render-diagrams.mjs 根据 catalog.mjs 生成。改关卡请编辑 catalog.mjs 后重新运行。 -->',
    '',
    `# ${arena.name}`,
    '',
    '示意图，不是游戏画面。各波的节奏不画在总图上。',
    '',
    `## ${arena.documents.layoutHeading}`,
    '',
    '镜头固定。左右画布外各有三扇门，对应高空、中层和贴地。熔岩彗星从这些门进入，沿示意图上的方向接近空间站。',
    '',
    '```text',
    diagram(new Set(), true),
    '```',
    '',
    '图例：[门] 入口位置，P 玩家起始锚点，S 被保护的空间站。P 和 S 画在中行，精确位置见坐标。某一波打开哪些门，见该波的布局图。',
    '',
    '坐标是画布宽高的比例。原点在左上，x 向右，y 向下。',
    '',
    ...regionLines(arena),
    coordLine('玩家起始', player.x, player.y),
    `- 空间站中心：x ${num(station.x)}，y ${num(station.y)}，宽 ${num(station.w)}，高 ${num(station.h)}。底边贴着地面。`,
    ...arena.gates.map((gate) => `- ${gateLabel(arena, gate.id)}入口：x ${num(gate.x)}，y ${num(gate.y)}`),
    '',
    '矢量图：[`arena.svg`](arena.svg)。仓库路径：`content/levels/diagrams/arena.svg`。',
    '',
    '各波节奏见 `content/levels/waves/wave-01.md` 到 `content/levels/waves/wave-10.md` 的「节奏注释」，节拍词汇见 `content/levels/pacing-legend.md`。',
    '',
  ].join('\n');
}

export function waveMarkdown(wave, pack) {
  const { arena } = pack;
  const active = new Set(wave.challenge.activeGates);
  const station = arena.anchors.station;
  const player = arena.anchors.playerStart;
  const beatLines = wave.pacing.beats.map((beat, index) => {
    const emit = beat.emits ? ` · ${EMIT_LABEL[beat.emits]}` : '';
    return `${index + 1}. ${beatTitle(beat, arena)}${emit}：${beat.note}`;
  });
  const flow = wave.pacing.beats.map((beat) => beatTitle(beat, arena)).join(' → ');
  const gateLines = wave.challenge.activeGates.map((id) => {
    const gate = gateById(arena, id);
    return `- ${gateLabel(arena, id)}：x ${num(gate.x)}，y ${num(gate.y)}`;
  });
  const acceptance = wave.challenge.acceptanceScene ? ['', wave.challenge.acceptanceNote] : [];
  return [
    '<!-- 由 render-diagrams.mjs 根据 catalog.mjs 生成。改关卡请编辑 catalog.mjs 后重新运行。 -->',
    '',
    `# 第 ${wave.number} 波 · ${wave.title}`,
    '',
    '示意图，不是游戏画面。布局图在下一节，节奏注释在「节奏注释」。',
    '',
    `## ${wave.documents.layoutHeading}`,
    '',
    '镜头固定，本波不移动取景。共用空域见 `content/levels/diagrams/arena.md`。',
    '',
    '```text',
    diagram(active, false),
    '```',
    '',
    '图例：[*] 本波会打开的入口，[ ] 本波不打开，P 玩家起始锚点，S 被保护的空间站。P 和 S 画在中行，精确位置见坐标。',
    '',
    coordLine('玩家起始', player.x, player.y),
    `- 空间站中心：x ${num(station.x)}，y ${num(station.y)}，宽 ${num(station.w)}，高 ${num(station.h)}`,
    '本波入口：',
    ...gateLines,
    '',
    `矢量图：[${wave.id}.svg](${wave.id}.svg)。仓库路径：\`content/levels/${wave.documents.layoutSvg}\`。`,
    '',
    `## ${wave.documents.pacingHeading}`,
    '',
    '先宣告一次，然后循环中间的拍，直到配额用尽，最后才清场。配额是多少、每一拍占多少秒，都不在本包。词汇见 `content/levels/pacing-legend.md`。',
    '',
    ...beatLines,
    '',
    `节奏顺序：${flow}。`,
    '',
    '## 挑战',
    '',
    wave.challenge.summary,
    '',
    `玩家要做的事：${wave.challenge.playerTask}`,
    '',
    `空间站暴露的方向：${wave.challenge.stationExposure}`,
    ...acceptance,
    '',
  ].join('\n');
}

function svgFrame(title, body) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 720" width="1000" height="720" xml:lang="zh-Hans" role="img">`,
    `<title>${esc(title)}</title>`,
    '<desc>横版关卡示意图，不是游戏画面。</desc>',
    '<rect width="1000" height="720" fill="#101820"/>',
    `<text x="32" y="40" fill="#f7f1e4" font-family="sans-serif" font-size="22">${esc(title)}</text>`,
    `<text x="32" y="62" fill="#9eb0c0" font-family="sans-serif" font-size="13">示意图 · 镜头固定 · 原点在左上</text>`,
    ...body,
    '</svg>',
    '',
  ].join('\n');
}

function regionRect(region, fill, stroke) {
  const x = mapX(region.x);
  const y = mapY(region.y);
  return `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(mapX(region.x + region.w) - x)}" height="${fmt(mapY(region.y + region.h) - y)}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
}

function arenaShapes(arena, active) {
  const station = arena.anchors.station;
  const player = arena.anchors.playerStart;
  const shapes = [
    regionRect({ x: 0, y: 0, w: 1, h: 1 }, '#161d2c', '#8ea0b5'),
    regionRect(arena.regions.ground, '#3d3428', '#d9c7a4'),
    regionRect(arena.regions.playfield, 'none', '#8fb4c8'),
    regionRect(arena.regions.hud, '#243246', '#d5e4ef'),
    `<text x="${fmt(mapX(arena.regions.hud.x) + 8)}" y="${fmt(mapY(arena.regions.hud.y) + 18)}" fill="#d5e4ef" font-family="sans-serif" font-size="13">HUD 预留</text>`,
    `<text x="${fmt(mapX(0.02))}" y="${fmt(mapY(0.9))}" fill="#d9c7a4" font-family="sans-serif" font-size="13">地面</text>`,
  ];
  for (const gate of arena.gates) {
    const on = active.has(gate.id);
    if (on) {
      shapes.push(`<line x1="${fmt(mapX(gate.x))}" y1="${fmt(mapY(gate.y))}" x2="${fmt(mapX(station.x))}" y2="${fmt(mapY(station.y))}" stroke="#ff8a5b" stroke-width="2" stroke-dasharray="5 4"/>`);
    }
  }
  const stationX = mapX(station.x - station.w / 2);
  const stationY = mapY(station.y - station.h / 2);
  const sw = mapX(station.x + station.w / 2) - stationX;
  const sh = mapY(station.y + station.h / 2) - stationY;
  shapes.push(`<rect x="${fmt(stationX)}" y="${fmt(stationY)}" width="${fmt(sw)}" height="${fmt(sh)}" rx="8" fill="#d7efe4" stroke="#101820"/>`);
  shapes.push(`<text x="${fmt(mapX(station.x))}" y="${fmt(mapY(station.y) + 4)}" text-anchor="middle" fill="#101820" font-family="sans-serif" font-size="13">空间站</text>`);
  shapes.push(`<circle cx="${fmt(mapX(player.x))}" cy="${fmt(mapY(player.y))}" r="10" fill="#f2d48a" stroke="#101820"/>`);
  shapes.push(`<text x="${fmt(mapX(player.x) + 14)}" y="${fmt(mapY(player.y) + 4)}" fill="#f2d48a" font-family="sans-serif" font-size="13">玩家</text>`);
  for (const gate of arena.gates) {
    const on = active.has(gate.id);
    const fill = on ? '#ff8a5b' : '#5c6b7a';
    shapes.push(`<circle cx="${fmt(mapX(gate.x))}" cy="${fmt(mapY(gate.y))}" r="8" fill="${fill}" stroke="#f7f1e4"/>`);
    const anchor = gate.side === 'left' ? 'end' : 'start';
    const labelX = gate.side === 'left' ? mapX(gate.x) - 12 : mapX(gate.x) + 12;
    shapes.push(`<text x="${fmt(labelX)}" y="${fmt(mapY(gate.y) + 4)}" text-anchor="${anchor}" fill="${fill}" font-family="sans-serif" font-size="12">${esc(gateLabel(arena, gate.id))}</text>`);
  }
  return shapes;
}

function pacingText(wave, arena) {
  const lines = [`<text x="32" y="500" fill="#f7f1e4" font-family="sans-serif" font-size="16">节奏注释</text>`];
  wave.pacing.beats.forEach((beat, index) => {
    const y = 524 + index * 22;
    lines.push(`<text x="32" y="${y}" fill="#d5e4ef" font-family="sans-serif" font-size="14">${esc(`${index + 1}. ${beatTitle(beat, arena)}`)}</text>`);
  });
  const footer = 524 + wave.pacing.beats.length * 22 + 6;
  lines.push(`<text x="32" y="${footer}" fill="#9eb0c0" font-family="sans-serif" font-size="13">完整说明在同名 markdown 的「节奏注释」。</text>`);
  return lines;
}

export function arenaSvg(pack) {
  const active = new Set(pack.arena.gates.map((gate) => gate.id));
  return svgFrame(`${pack.arena.name}总图`, [
    ...arenaShapes(pack.arena, active),
    '<text x="32" y="520" fill="#f7f1e4" font-family="sans-serif" font-size="16">节奏不在总图上</text>',
    '<text x="32" y="546" fill="#d5e4ef" font-family="sans-serif" font-size="14">每一波的节奏注释写在该波的 markdown 和 svg 里。</text>',
  ]);
}

export function waveSvg(wave, pack) {
  return svgFrame(`第 ${wave.number} 波 · ${wave.title}`, [
    ...arenaShapes(pack.arena, new Set(wave.challenge.activeGates)),
    ...pacingText(wave, pack.arena),
  ]);
}

function indexDocument(pack) {
  const { arena, copy, waves, ...meta } = pack;
  return {
    ...meta,
    files: {
      arena: arena.documents.data,
      copy: 'copy.json',
      waves: waves.map((wave) => wave.documents.data),
    },
  };
}

export function renderFiles(pack) {
  const files = [
    { path: 'index.json', contents: json(indexDocument(pack)) },
    { path: 'arena.json', contents: json(pack.arena) },
    { path: 'copy.json', contents: json(pack.copy) },
    { path: pack.arena.documents.layout, contents: arenaMarkdown(pack) },
    { path: pack.arena.documents.layoutSvg, contents: arenaSvg(pack) },
  ];
  for (const wave of pack.waves) {
    files.push({ path: wave.documents.data, contents: json(wave) });
    files.push({ path: wave.documents.layoutAndPacing, contents: waveMarkdown(wave, pack) });
    files.push({ path: wave.documents.layoutSvg, contents: waveSvg(wave, pack) });
  }
  const listing = ['OUTPUTS.md', ...files.map((file) => file.path)];
  const outputs = [
    '# 生成文件',
    '',
    '下列文件由 `render-diagrams.mjs` 从 `catalog.mjs` 生成。',
    '每一波的布局图在同名 `.svg` 和 `.md` 的「布局图」；节奏注释在同名 `.md` 的「节奏注释」，并写在同名 `.svg` 底部。',
    '',
    ...listing.map((path) => `- \`${path}\``),
    '',
  ].join('\n');
  return [{ path: 'OUTPUTS.md', contents: outputs }, ...files];
}

export function writeRendered(directory, files) {
  for (const file of files) {
    const full = join(directory, file.path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, file.contents);
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const directory = dirname(fileURLToPath(import.meta.url));
  writeRendered(directory, renderFiles(levelPack));
}
