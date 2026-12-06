/**
 * Player-behavior JSONL record builder.
 * Pure data: no filesystem, no gameplay, no module imports.
 * Field names are the English keys in perception/schema/player-behavior.v1.json.
 */

export const SCHEMA_ID = 'game-asset-base.perception.player-behavior';
export const SCHEMA_VERSION = 1;
export const INDEX_PATH = 'index/templates/comet-guard.json';
export const INDEX_PULL_REQUEST = 'https://github.com/jonesrbo7-star/game-asset-base/pull/1';
export const ASSEMBLY_PATH = 'games/comet-guard-assembly';
export const ASSEMBLY_LOG_DIR = 'games/comet-guard-assembly/logs';

export const EVENT_TYPES = Object.freeze([
  'wave-start',
  'wave-end',
  'pause',
  'restart',
  'weapon-switch',
  'death',
  'victory',
]);

/** Required behavior fields. 中文名 are documented on the schema and in perception/README.md. */
export const REQUIRED_FIELDS = Object.freeze([
  'timestamp',
  'eventType',
  'wave',
  'score',
  'operationSequence',
  'result',
  'churnPoint',
]);

/**
 * Filterable tags copied from index/templates/comet-guard.json on PR #1.
 * citedGameJson is the game.json tag set quoted by that index record's evidence.
 * This object does not restate or revise the index assessment prose.
 */
export const COMET_GUARD_INDEX_TAGS = Object.freeze({
  templateId: 'comet-guard',
  title: 'Comet Guard',
  genre: 'shooter',
  engine: 'HTML5 Canvas 2D',
  artStyle: 'painted non-pixel 2D, top-down',
  sourcePath: 'templates/games/comet-guard',
  sourceRepository: 'https://github.com/jonesrbo7-star/opengame',
  sourceCommit: '629a925ad47fb3b35ca33a6b0de1b4fa9e032b4e',
  author: '',
  license: '',
  sourceUrl: '',
  logicLayerAssessment: 'rewrite',
  catalogNote: 'This record is from templates/games at the commit above. It is not a row in web/catalog/hyperframes.json or web/catalog/metadata.json.',
  citedGameJson: Object.freeze({
    genre: 'shooter',
    style: 'minimal',
    orientation: 'landscape',
    view: 'top-down',
    tagIds: Object.freeze(['format-2d', 'mechanic-shooting-fps', 'mechanic-roguelike-td']),
  }),
});

const EVENT_SET = new Set(EVENT_TYPES);

export function copyIndexTags() {
  return {
    templateId: COMET_GUARD_INDEX_TAGS.templateId,
    title: COMET_GUARD_INDEX_TAGS.title,
    genre: COMET_GUARD_INDEX_TAGS.genre,
    engine: COMET_GUARD_INDEX_TAGS.engine,
    artStyle: COMET_GUARD_INDEX_TAGS.artStyle,
    sourcePath: COMET_GUARD_INDEX_TAGS.sourcePath,
    sourceRepository: COMET_GUARD_INDEX_TAGS.sourceRepository,
    sourceCommit: COMET_GUARD_INDEX_TAGS.sourceCommit,
    author: COMET_GUARD_INDEX_TAGS.author,
    license: COMET_GUARD_INDEX_TAGS.license,
    sourceUrl: COMET_GUARD_INDEX_TAGS.sourceUrl,
    logicLayerAssessment: COMET_GUARD_INDEX_TAGS.logicLayerAssessment,
    catalogNote: COMET_GUARD_INDEX_TAGS.catalogNote,
    citedGameJson: {
      genre: COMET_GUARD_INDEX_TAGS.citedGameJson.genre,
      style: COMET_GUARD_INDEX_TAGS.citedGameJson.style,
      orientation: COMET_GUARD_INDEX_TAGS.citedGameJson.orientation,
      view: COMET_GUARD_INDEX_TAGS.citedGameJson.view,
      tagIds: [...COMET_GUARD_INDEX_TAGS.citedGameJson.tagIds],
    },
  };
}

/**
 * @param {object} input
 * @returns {object}
 */
export function buildRecord(input) {
  const nowMs = input.nowMs;
  const timestampMs = typeof nowMs === 'number' && Number.isFinite(nowMs) ? Math.trunc(nowMs) : Date.now();
  const record = {
    schema: SCHEMA_ID,
    schemaVersion: SCHEMA_VERSION,
    timestamp: new Date(timestampMs).toISOString(),
    timestampMs,
    eventType: input.eventType,
    wave: input.wave,
    score: input.score,
    operationSequence: Array.isArray(input.operationSequence) ? input.operationSequence.slice() : [],
    result: input.result ?? null,
    churnPoint: input.churnPoint == null ? null : {
      kind: input.churnPoint.kind,
      wave: input.churnPoint.wave,
      score: input.churnPoint.score,
      phase: input.churnPoint.phase,
    },
    session: {
      sessionId: input.session.sessionId,
      stream: 'player-behavior',
      templateId: COMET_GUARD_INDEX_TAGS.templateId,
      indexPath: INDEX_PATH,
      indexPullRequest: INDEX_PULL_REQUEST,
      assemblyPath: ASSEMBLY_PATH,
      startedAt: input.session.startedAt,
    },
    indexTags: copyIndexTags(),
    context: {
      phase: input.context?.phase ?? null,
      shield: input.context?.shield ?? null,
      weaponId: input.context?.weaponId ?? null,
      pauseCause: input.context?.pauseCause ?? null,
      weaponFrom: input.context?.weaponFrom ?? null,
      weaponTo: input.context?.weaponTo ?? null,
    },
  };
  const errors = validateRecord(record);
  if (errors.length > 0) {
    throw new Error(`player-behavior record is invalid: ${errors.join(', ')}`);
  }
  return record;
}

/**
 * @param {object} record
 * @returns {string[]} empty when the record matches the format
 */
export function validateRecord(record) {
  const errors = [];
  if (record == null || typeof record !== 'object') return ['record'];
  for (const field of REQUIRED_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(record, field)) errors.push(`missing ${field}`);
  }
  if (record.schema !== SCHEMA_ID) errors.push('schema');
  if (record.schemaVersion !== SCHEMA_VERSION) errors.push('schemaVersion');
  if (typeof record.timestamp !== 'string' || Number.isNaN(Date.parse(record.timestamp))) errors.push('timestamp');
  if (!Number.isInteger(record.timestampMs) || record.timestampMs < 0) errors.push('timestampMs');
  if (!EVENT_SET.has(record.eventType)) errors.push('eventType');
  if (!Number.isInteger(record.wave) || record.wave < 1) errors.push('wave');
  if (!Number.isInteger(record.score) || record.score < 0) errors.push('score');
  if (!Array.isArray(record.operationSequence) || record.operationSequence.length < 1) {
    errors.push('operationSequence');
  } else if (record.operationSequence.some((item) => typeof item !== 'string' || item.length < 1 || item.length > 64)) {
    errors.push('operationSequence');
  } else if (record.operationSequence[record.operationSequence.length - 1] !== record.eventType) {
    errors.push('operationSequence tail');
  }
  if (record.result !== null && record.result !== 'win' && record.result !== 'loss') errors.push('result');
  if (record.churnPoint == null) {
    // 流失点 stays null until a drop.
  } else if (typeof record.churnPoint !== 'object') {
    errors.push('churnPoint');
  } else {
    if (record.churnPoint.kind !== 'defeat' && record.churnPoint.kind !== 'restart') errors.push('churnPoint.kind');
    if (!Number.isInteger(record.churnPoint.wave) || record.churnPoint.wave < 1) errors.push('churnPoint.wave');
    if (!Number.isInteger(record.churnPoint.score) || record.churnPoint.score < 0) errors.push('churnPoint.score');
    if (typeof record.churnPoint.phase !== 'string' || record.churnPoint.phase.length < 1) errors.push('churnPoint.phase');
  }
  const tags = record.indexTags;
  if (!tags || typeof tags !== 'object') {
    errors.push('indexTags');
  } else {
    if (tags.templateId !== COMET_GUARD_INDEX_TAGS.templateId) errors.push('indexTags.templateId');
    if (tags.genre !== COMET_GUARD_INDEX_TAGS.genre) errors.push('indexTags.genre');
    if (tags.engine !== COMET_GUARD_INDEX_TAGS.engine) errors.push('indexTags.engine');
    if (tags.artStyle !== COMET_GUARD_INDEX_TAGS.artStyle) errors.push('indexTags.artStyle');
    if (tags.sourcePath !== COMET_GUARD_INDEX_TAGS.sourcePath) errors.push('indexTags.sourcePath');
    if (tags.sourceCommit !== COMET_GUARD_INDEX_TAGS.sourceCommit) errors.push('indexTags.sourceCommit');
    if (tags.logicLayerAssessment !== COMET_GUARD_INDEX_TAGS.logicLayerAssessment) errors.push('indexTags.logicLayerAssessment');
    const cited = tags.citedGameJson;
    const expectedIds = COMET_GUARD_INDEX_TAGS.citedGameJson.tagIds;
    if (!cited || cited.style !== 'minimal' || cited.view !== 'top-down' || !Array.isArray(cited.tagIds)) {
      errors.push('indexTags.citedGameJson');
    } else if (expectedIds.some((tag, index) => cited.tagIds[index] !== tag)) {
      errors.push('indexTags.citedGameJson.tagIds');
    }
  }
  const session = record.session;
  if (!session || session.stream !== 'player-behavior' || session.templateId !== 'comet-guard') errors.push('session');
  if (!session || session.indexPath !== INDEX_PATH) errors.push('session.indexPath');
  if (!session || session.indexPullRequest !== INDEX_PULL_REQUEST) errors.push('session.indexPullRequest');
  if (!session || session.assemblyPath !== ASSEMBLY_PATH) errors.push('session.assemblyPath');
  if (!session || typeof session.sessionId !== 'string' || session.sessionId.length < 1) errors.push('session.sessionId');
  const context = record.context;
  if (!context || typeof context !== 'object') errors.push('context');
  else if (context.pauseCause != null && context.pauseCause !== 'user' && context.pauseCause !== 'focus') {
    errors.push('context.pauseCause');
  }
  return errors;
}

/**
 * @param {object[]} records
 * @returns {string}
 */
export function toJsonl(records) {
  if (!Array.isArray(records) || records.length === 0) return '';
  return `${records.map((record) => JSON.stringify(record)).join('\n')}\n`;
}

/**
 * @param {string} text
 * @returns {object[]}
 */
export function parseJsonl(text) {
  const lines = String(text).split('\n').filter((line) => line.length > 0);
  return lines.map((line, index) => {
    try {
      return JSON.parse(line);
    } catch (error) {
      throw new Error(`jsonl line ${index + 1} is not JSON`);
    }
  });
}
