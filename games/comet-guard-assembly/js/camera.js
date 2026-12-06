/**
 * Fixed camera. The whole 1280×720 playfield stays in frame.
 * The camera center does not follow the ship, so frame-to-frame
 * camera travel is zero. Window fitting letterboxes; it does not stretch.
 */

import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './sim.js';

export function layoutViewport(viewWidth, viewHeight, dockHeight) {
  const availH = Math.max(1, viewHeight - dockHeight);
  const scale = Math.min(viewWidth / LOGICAL_WIDTH, availH / LOGICAL_HEIGHT);
  const cssWidth = LOGICAL_WIDTH * scale;
  const cssHeight = LOGICAL_HEIGHT * scale;
  return {
    scale,
    cssWidth,
    cssHeight,
    cameraX: LOGICAL_WIDTH / 2,
    cameraY: LOGICAL_HEIGHT / 2,
  };
}

export function clientToLogical(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const width = rect.width || 1;
  const height = rect.height || 1;
  return {
    x: ((event.clientX - rect.left) / width) * LOGICAL_WIDTH,
    y: ((event.clientY - rect.top) / height) * LOGICAL_HEIGHT,
  };
}
