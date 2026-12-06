/**
 * 检查关卡内容是否自洽。
 * 这里拒绝伤害、生命、分数、护盾点数、速度和生成数量字段，不计算它们。
 */

const FORBIDDEN_KEYS = new Set([
  'hp',
  'health',
  'hitpoints',
  'damage',
  'score',
  'shield',
  'speed',
  'dps',
  'invuln',
  'invulnerable',
  'cooldown',
  'spawncount',
  'growth',
  'firerate',
  'difficulty',
  'armor',
]);

const PLAYBACK = 'announce-once-then-cycle-until-quota';
const SPAWN_CADENCE = new Set(['sparse', 'alternating', 'packed', 'paired', 'volley', 'rotating']);

function scanKeys(value, path, errors) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanKeys(item, `${path}[${index}]`, errors));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) {
      errors.push(`${path}.${key} 是数值或战斗字段，不能出现在关卡内容里。`);
    }
    scanKeys(value[key], path ? `${path}.${key}` : key, errors);
  }
}

function rectOf(region) {
  return region && [region.x, region.y, region.w, region.h].every((part) => typeof part === 'number' && Number.isFinite(part));
}

function insideCanvas(region) {
  return region.x >= -1e-9 && region.y >= -1e-9 && region.x + region.w <= 1 + 1e-9 && region.y + region.h <= 1 + 1e-9 && region.w > 0 && region.h > 0;
}

function pointInside(point, region) {
  return point.x >= region.x - 1e-9 && point.x <= region.x + region.w + 1e-9 && point.y >= region.y - 1e-9 && point.y <= region.y + region.h + 1e-9;
}

function sameSet(left, right) {
  if (left.length !== right.length) return false;
  const bag = new Set(left);
  return right.every((item) => bag.has(item));
}

function gateIdsOf(beat) {
  if (Array.isArray(beat.gates)) return beat.gates;
  if (Array.isArray(beat.sequence)) return beat.sequence;
  return [];
}

function sidePatternOf(gateIds, gates) {
  const sides = new Set(gateIds.map((id) => gates.find((gate) => gate.id === id)?.side));
  if (sides.size === 1 && sides.has('left')) return 'left-only';
  if (sides.size === 1 && sides.has('right')) return 'right-only';
  return 'both';
}

function checkBeat(beat, wave, gates, errors, seenIds) {
  const where = `${wave.id}.${beat && beat.id}`;
  if (!beat || typeof beat !== 'object') {
    errors.push(`${wave.id} 有无法识别的节拍。`);
    return;
  }
  if (typeof beat.id !== 'string' || !beat.id) errors.push(`${wave.id} 的节拍缺少 id。`);
  else if (seenIds.has(beat.id)) errors.push(`节拍 id 重复：${beat.id}。`);
  else seenIds.add(beat.id);
  if (typeof beat.note !== 'string' || !beat.note.trim()) errors.push(`${where} 缺少节奏注释。`);

  if (beat.kind === 'announce' || beat.kind === 'lull' || beat.kind === 'resolve') {
    if (beat.gates || beat.sequence || beat.cadence || beat.emits) {
      errors.push(`${where} 不是生成拍，不能带入口或生成方式。`);
    }
    return;
  }

  if (beat.kind !== 'spawn') {
    errors.push(`${where} 的节拍种类无法识别。`);
    return;
  }
  if (!SPAWN_CADENCE.has(beat.cadence)) errors.push(`${where} 的节奏无法识别。`);

  if (beat.cadence === 'rotating') {
    if (!Array.isArray(beat.sequence) || beat.sequence.length < 2) errors.push(`${where} 的轮转顺序至少要有两扇门。`);
    if (beat.gates) errors.push(`${where} 的轮转使用 sequence，不使用 gates。`);
    if (beat.emits !== 'sequence') errors.push(`${where} 的轮转必须一次走完序列。`);
    if (Array.isArray(beat.sequence) && new Set(beat.sequence).size !== beat.sequence.length) {
      errors.push(`${where} 的轮转顺序里有重复的门。`);
    }
  } else {
    if (!Array.isArray(beat.gates) || beat.gates.length < 1) errors.push(`${where} 缺少入口。`);
    if (beat.sequence) errors.push(`${where} 不是轮转，不能带 sequence。`);
    if (Array.isArray(beat.gates) && new Set(beat.gates).size !== beat.gates.length) {
      errors.push(`${where} 的入口有重复。`);
    }
  }

  const listed = gateIdsOf(beat);
  for (const id of listed) {
    if (!gates.some((gate) => gate.id === id)) errors.push(`${where} 使用了不存在的入口 ${id}。`);
  }
  if (beat.cadence === 'sparse' && beat.gates?.length !== 1) errors.push(`${where} 的疏落单发只能有一扇门。`);
  if (beat.cadence === 'paired' && beat.gates?.length !== 2) errors.push(`${where} 的成对必须是两扇门。`);
  if (beat.cadence === 'volley' && !(beat.gates?.length >= 3)) errors.push(`${where} 的齐射至少三扇门。`);
  if ((beat.cadence === 'alternating' || beat.cadence === 'packed') && !(beat.gates?.length >= 2)) {
    errors.push(`${where} 的轮流至少两扇门。`);
  }
  if (beat.cadence === 'sparse' || beat.cadence === 'alternating' || beat.cadence === 'packed') {
    if (beat.emits !== 'one') errors.push(`${where} 每次只能生成一架。`);
  }
  if (beat.cadence === 'paired' || beat.cadence === 'volley') {
    if (beat.emits !== 'one-per-gate-together') errors.push(`${where} 必须每扇门同时生成一架。`);
  }
}

export function validateContent(content) {
  const errors = [];
  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    return { ok: false, errors: ['关卡内容必须是对象。'] };
  }
  scanKeys(content, 'content', errors);

  if (content.schemaVersion !== 1) errors.push('schemaVersion 必须为 1。');
  if (content.generatedFrom !== 'catalog.mjs') errors.push('generatedFrom 必须指向 catalog.mjs。');
  if (content.outputDirectory !== 'content/levels') errors.push('输出目录必须是 content/levels。');
  if (content.finalWaveNumber !== 10) errors.push('终局波次必须是第 10 波。');
  if (content.template?.repository !== 'https://github.com/jonesrbo7-star/opengame') errors.push('模板仓库不正确。');
  if (content.template?.path !== 'templates/games/comet-guard') errors.push('模板路径不正确。');
  if (content.template?.commit !== 'ea55c73cc96c466b317fcfa50458babc8d68f9dd') errors.push('模板对照 commit 不正确。');
  const requiredScope = ['碰撞检测与物理', '伤害、生命、护盾点数、分数、生成数量、成长和难度曲线', '敌人 AI'];
if (!Array.isArray(content.outOfScope) || !requiredScope.every((item) => content.outOfScope.includes(item))) {
  errors.push('范围外声明不完整。');
}

  const arena = content.arena;
  const gates = arena?.gates ?? [];
  const lanes = arena?.lanes ?? [];
  if (!arena || arena.camera?.mode !== 'fixed') errors.push('镜头必须固定。');
  if (arena?.space?.xAxis !== 'right' || arena?.space?.yAxis !== 'down' || arena?.space?.origin !== 'top-left') {
    errors.push('坐标轴必须是左上原点、向右、向下。');
  }
  if (arena?.documents?.layout !== 'diagrams/arena.md' || arena?.documents?.layoutSvg !== 'diagrams/arena.svg') {
    errors.push('总图路径不正确。');
  }
  if (arena?.documents?.layoutHeading !== '布局图') errors.push('总图必须包含布局图一节。');
  if (arena?.corridor?.intent !== 'toward-station') errors.push('入口方向必须指向空间站。');

  const regions = arena?.regions;
  if (!regions?.hud || !regions?.playfield || !regions?.ground) errors.push('必须有 HUD 预留、活动区和地面。');
  for (const name of ['hud', 'playfield', 'ground']) {
    const region = regions?.[name];
    if (!rectOf(region) || !insideCanvas(region)) errors.push(`${name} 区域必须落在画布内。`);
  }
  if (regions?.hud && regions?.playfield && regions.hud.y + regions.hud.h > regions.playfield.y + 1e-9) {
    errors.push('HUD 预留不能压住活动区。');
  }
  if (regions?.playfield && !(regions.playfield.w > regions.playfield.h)) errors.push('活动区必须宽于高。');
  if (regions?.playfield && regions?.ground && regions.ground.y + 1e-9 < regions.playfield.y + regions.playfield.h) {
    errors.push('地面必须位于活动区下沿或更低。');
  }

  const station = arena?.anchors?.station;
  const player = arena?.anchors?.playerStart;
  if (!station || station.role !== 'protected' || station.id !== 'station') errors.push('缺少被保护的空间站锚点。');
  if (!player || player.role !== 'player' || player.id !== 'player-start') errors.push('缺少玩家起始锚点。');
  if (station && regions?.ground) {
    const bottom = station.y + station.h / 2;
    if (Math.abs(bottom - regions.ground.y) > 1e-6) errors.push('空间站底边必须贴在地面线上。');
    const stationRect = { x: station.x - station.w / 2, y: station.y - station.h / 2, w: station.w, h: station.h };
    if (!insideCanvas(stationRect)) errors.push('空间站必须完整落在画布内。');
  }
  if (player && regions?.playfield && !pointInside(player, regions.playfield)) errors.push('玩家起始点必须在活动区内。');

  if (!Array.isArray(lanes) || lanes.map((lane) => lane.id).join(',') !== 'high,mid,low') errors.push('航线必须是高空、中层、贴地。');
  for (let index = 0; index < lanes.length; index += 1) {
    const lane = lanes[index];
    if (typeof lane.y !== 'number') errors.push('航线缺少高度。');
    if (index > 0 && !(lane.y > lanes[index - 1].y)) errors.push('航线必须自上而下排列。');
    if (regions?.playfield && typeof lane.y === 'number' && !pointInside({ x: regions.playfield.x + regions.playfield.w / 2, y: lane.y }, regions.playfield)) {
      errors.push(`航线 ${lane.id} 必须落在活动区的高度内。`);
    }
  }

  if (!Array.isArray(gates) || gates.length !== 6) errors.push('必须有左右各三扇入口。');
  const seenGates = new Set();
  for (const gate of gates) {
    if (seenGates.has(gate.id)) errors.push(`入口重复：${gate.id}。`);
    seenGates.add(gate.id);
    const lane = lanes.find((item) => item.id === gate.lane);
    if (!lane) errors.push(`入口 ${gate.id} 的航线不存在。`);
    else if (typeof gate.y === 'number' && Math.abs(gate.y - lane.y) > 1e-6) errors.push(`入口 ${gate.id} 的高度和航线不一致。`);
    if (gate.approach !== 'toward-station') errors.push(`入口 ${gate.id} 必须指向空间站。`);
    if (gate.side === 'left' && !(gate.x < 0 && gate.x > -0.2)) errors.push(`左侧入口 ${gate.id} 必须紧贴画面左外。`);
    if (gate.side === 'right' && !(gate.x > 1 && gate.x < 1.2)) errors.push(`右侧入口 ${gate.id} 必须紧贴画面右外。`);
    if (gate.side !== 'left' && gate.side !== 'right') errors.push(`入口 ${gate.id} 的方向无法识别。`);
  }

  if (!Array.isArray(content.requiredAttackers) || content.requiredAttackers.length !== 1 || content.requiredAttackers[0].id !== 'lava-comet') {
    errors.push('必验来袭目标只能是熔岩彗星。');
  }

  const copy = content.copy;
  if (copy?.titleScreen?.primaryAction !== 'start') errors.push('开始界面的主动作必须是开始。');
  if (copy?.paused?.primaryAction !== 'resume' || copy?.paused?.secondaryAction !== 'restart') errors.push('暂停界面必须能继续和重新开始。');
  if (copy?.unfocused?.primaryAction !== 'resume') errors.push('失焦界面的主动作必须是继续。');
  if (copy?.victory?.primaryAction !== 'restart') errors.push('胜利界面必须能重新开始。');
  if (copy?.defeat?.primaryAction !== 'restart') errors.push('失败界面必须能重新开始。');
  if (!copy?.victory?.body?.includes('第 10 波') || !copy?.victory?.body?.includes('护盾仍在')) errors.push('胜利文案必须写出第 10 波清完且护盾仍在。');
  if (!copy?.defeat?.body?.includes('护盾已归零')) errors.push('失败文案必须写出护盾已归零。');
  if (!copy?.defeat?.resultFields?.includes('wave') || !copy?.defeat?.resultFields?.includes('external-score-label')) {
    errors.push('失败界面必须显示波次，并留出外部分数文本。');
  }
  if (!copy?.controls?.pause?.includes('P') || !copy?.controls?.pause?.includes('Esc')) errors.push('暂停必须接受 P 和 Esc。');
  if (copy?.focusRule !== '获得焦点不会继续，必须再调用继续。') errors.push('获得焦点不能自动继续。');

  if (!Array.isArray(content.waves) || content.waves.length !== 10) errors.push('必须且只能有 10 波。');
  const seenIds = new Set();
  let acceptanceScenes = 0;
  (content.waves ?? []).forEach((wave, index) => {
    if (!wave) return;
    const expected = index + 1;
    if (wave.number !== expected) errors.push(`第 ${expected} 个条目的波次编号不正确。`);
    if (wave.id !== `wave-${String(expected).padStart(2, '0')}`) errors.push(`第 ${expected} 波的 id 不正确。`);
    if (wave.final !== (expected === 10)) errors.push(`${wave.id} 的终局标记不正确。`);
    if (wave.camera !== 'fixed') errors.push(`${wave.id} 的镜头必须固定。`);
    if (wave.enemyType !== 'lava-comet') errors.push(`${wave.id} 的来袭目标必须是熔岩彗星。`);
    if (typeof wave.title !== 'string' || !wave.title.trim()) errors.push(`${wave.id} 缺少标题。`);
    if (wave.documents?.data !== `waves/${wave.id}.json`) errors.push(`${wave.id} 的数据路径不正确。`);
    if (wave.documents?.layoutAndPacing !== `waves/${wave.id}.md`) errors.push(`${wave.id} 的布局与节奏路径不正确。`);
    if (wave.documents?.layoutSvg !== `waves/${wave.id}.svg`) errors.push(`${wave.id} 的布局图路径不正确。`);
    if (wave.documents?.layoutHeading !== '布局图' || wave.documents?.pacingHeading !== '节奏注释') {
      errors.push(`${wave.id} 必须同时有布局图和节奏注释。`);
    }

    const challenge = wave.challenge ?? {};
    for (const field of ['summary', 'playerTask', 'stationExposure']) {
      if (typeof challenge[field] !== 'string' || !challenge[field].trim()) errors.push(`${wave.id} 的挑战缺少 ${field}。`);
    }
    if (!Array.isArray(challenge.activeGates)) errors.push(`${wave.id} 缺少活动入口。`);
    if (challenge.acceptanceScene === true) {
      acceptanceScenes += 1;
      if (wave.number !== 5) errors.push('高强度取景只能是第 5 波。');
      if (typeof challenge.acceptanceNote !== 'string' || !challenge.acceptanceNote.includes('第 5 波')) {
        errors.push('第 5 波必须说明它是高强度取景。');
      }
    } else if (challenge.acceptanceScene !== false || challenge.acceptanceNote) {
      errors.push(`${wave.id} 的高强度取景标记不正确。`);
    }

    const beats = wave.pacing?.beats;
    if (wave.pacing?.playback !== PLAYBACK) errors.push(`${wave.id} 的播放方式不正确。`);
    if (!Array.isArray(beats) || beats.length < 3) errors.push(`${wave.id} 的节拍不完整。`);
    if (beats?.[0]?.kind !== 'announce') errors.push(`${wave.id} 必须以宣告开始。`);
    if (beats?.[beats.length - 1]?.kind !== 'resolve') errors.push(`${wave.id} 必须以清场结束。`);
    if (beats?.filter((beat) => beat.kind === 'announce').length !== 1) errors.push(`${wave.id} 只能宣告一次。`);
    if (beats?.filter((beat) => beat.kind === 'resolve').length !== 1) errors.push(`${wave.id} 只能有一次清场。`);
    if (!beats?.some((beat) => beat.kind === 'spawn')) errors.push(`${wave.id} 必须有生成拍。`);
    (beats ?? []).forEach((beat) => checkBeat(beat, wave, gates, errors, seenIds));

    const used = [];
    for (const beat of beats ?? []) {
      if (beat.kind !== 'spawn') continue;
      for (const id of gateIdsOf(beat)) if (!used.includes(id)) used.push(id);
    }
    if (Array.isArray(challenge.activeGates) && !sameSet(challenge.activeGates, used)) {
      errors.push(`${wave.id} 的活动入口和节拍不一致。`);
    }
    if (Array.isArray(challenge.activeGates) && challenge.sidePattern !== sidePatternOf(challenge.activeGates, gates)) {
      errors.push(`${wave.id} 的左右压力和入口不一致。`);
    }
  });
  if (acceptanceScenes !== 1) errors.push('必须有且只有第 5 波作为高强度取景。');

  return { ok: errors.length === 0, errors };
}
