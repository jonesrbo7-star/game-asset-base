/**
 * 从生成后的 JSON 组装关卡内容。仅供 Node 使用。
 * 浏览器里的集成方可以自行读取 JSON，再交给 createSession。
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent } from './validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function readJson(dir, relativePath) {
  return JSON.parse(readFileSync(join(dir, relativePath), 'utf8'));
}

export function loadContent(dir = root) {
  const index = readJson(dir, 'index.json');
  const { files, ...meta } = index;
  if (!files?.arena || !files?.copy || !Array.isArray(files.waves)) {
    throw new Error('index.json 缺少文件清单。');
  }
  const content = {
    ...meta,
    arena: readJson(dir, files.arena),
    copy: readJson(dir, files.copy),
    waves: files.waves.map((relativePath) => readJson(dir, relativePath)),
  };
  const checked = validateContent(content);
  if (!checked.ok) throw new Error(checked.errors.join('\n'));
  return content;
}
