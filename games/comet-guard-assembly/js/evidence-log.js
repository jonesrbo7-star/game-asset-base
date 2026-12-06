/**
 * Assembly-only FPS and memory logger.
 * Intervals come from requestAnimationFrame timestamps (the performance.now clock).
 * It does not start a 10- or 30-minute run by itself, and it does not label a
 * browser as T-Chrome or T-Edge.
 */

const SECOND_MS = 1000;
const MEMORY_MS = 5000;

function wallClock(performanceNowMs) {
  const timestampMs = Date.now();
  return {
    timestampMs,
    timestampIso: new Date(timestampMs).toISOString(),
    performanceNowMs,
  };
}

function environment() {
  const hasWindow = typeof window !== 'undefined';
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  return {
    userAgent: nav && typeof nav.userAgent === 'string' ? nav.userAgent : '',
    innerWidth: hasWindow ? window.innerWidth : null,
    innerHeight: hasWindow ? window.innerHeight : null,
    clientWidth: hasWindow && document.documentElement ? document.documentElement.clientWidth : null,
    clientHeight: hasWindow && document.documentElement ? document.documentElement.clientHeight : null,
    devicePixelRatio: hasWindow ? window.devicePixelRatio || 1 : null,
  };
}

function memorySample(performanceNowMs) {
  const clock = wallClock(performanceNowMs);
  const memory = typeof performance !== 'undefined' ? performance.memory : undefined;
  if (memory && typeof memory.usedJSHeapSize === 'number') {
    return {
      ...clock,
      available: true,
      usedJSHeapSize: memory.usedJSHeapSize,
    };
  }
  return {
    ...clock,
    available: false,
    usedJSHeapSize: null,
    reason: 'performance.memory is not available in this browser',
  };
}

function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function createEvidenceLog() {
  let recording = false;
  let userTypedVersion = '';
  let origin = null;
  let lastFrameAt = null;
  let bucketStart = null;
  /** @type {number[]} */
  let bucketIntervals = [];
  let lastMemoryAt = null;
  /** @type {object[]} */
  let frameIntervals = [];
  /** @type {object[]} */
  let fpsPerSecond = [];
  /** @type {object[]} */
  let memorySamples = [];

  function header(extra) {
    return {
      note: 'Assembly evidence export. This file does not classify the browser as T-Chrome or T-Edge. A typed version string is not that classification.',
      browserClassification: null,
      userTypedVersion: userTypedVersion.trim() === '' ? null : userTypedVersion,
      ...environment(),
      recording,
      ...extra,
    };
  }

  function pushFpsLine(now, partial) {
    if (bucketIntervals.length === 0 || bucketStart == null) return;
    const windowMs = now - bucketStart;
    if (!(windowMs > 0)) return;
    const sum = bucketIntervals.reduce((total, value) => total + value, 0);
    const clock = wallClock(now);
    fpsPerSecond.push({
      ...clock,
      averageFps: bucketIntervals.length / (windowMs / 1000),
      meanIntervalMs: sum / bucketIntervals.length,
      frameCount: bucketIntervals.length,
      windowMs,
      partial: partial === true,
    });
    bucketIntervals = [];
    bucketStart = now;
  }

  function noteFrame(now) {
    if (!recording || typeof now !== 'number' || !Number.isFinite(now)) return;
    if (lastFrameAt == null) {
      lastFrameAt = now;
      bucketStart = now;
      lastMemoryAt = now;
      origin = wallClock(now);
      memorySamples.push(memorySample(now));
      return;
    }
    const intervalMs = now - lastFrameAt;
    lastFrameAt = now;
    if (!(intervalMs >= 0)) return;
    frameIntervals.push({ ...wallClock(now), intervalMs });
    bucketIntervals.push(intervalMs);
    if (now - bucketStart >= SECOND_MS) pushFpsLine(now, false);
    if (lastMemoryAt != null && now - lastMemoryAt >= MEMORY_MS) {
      memorySamples.push(memorySample(now));
      lastMemoryAt = now;
    }
  }

  function start() {
    recording = true;
    lastFrameAt = null;
    bucketStart = null;
    bucketIntervals = [];
    lastMemoryAt = null;
    frameIntervals = [];
    fpsPerSecond = [];
    memorySamples = [];
    origin = null;
  }

  function stop() {
    if (!recording) return;
    if (lastFrameAt != null) pushFpsLine(lastFrameAt, true);
    recording = false;
  }

  function fpsPayload() {
    return {
      header: header({
        kind: 'fps',
        startedAt: origin,
        frameIntervalCount: frameIntervals.length,
        fpsLineCount: fpsPerSecond.length,
      }),
      fpsPerSecond,
      frameIntervals,
    };
  }

  function memoryPayload() {
    return {
      header: header({
        kind: 'memory',
        startedAt: origin,
        sampleCount: memorySamples.length,
      }),
      samples: memorySamples,
    };
  }

  function statusText() {
    const env = environment();
    const size = env.innerWidth == null ? 'size unavailable' : `${env.innerWidth}×${env.innerHeight}`;
    const lastFps = fpsPerSecond.length ? fpsPerSecond[fpsPerSecond.length - 1] : null;
    const lastMem = memorySamples.length ? memorySamples[memorySamples.length - 1] : null;
    const fpsBit = lastFps ? `last second ${lastFps.averageFps.toFixed(1)} FPS` : 'no FPS second yet';
    const memBit = !lastMem
      ? 'no memory sample yet'
      : lastMem.available
        ? `usedJSHeapSize ${lastMem.usedJSHeapSize}`
        : 'performance.memory unavailable';
    const typed = userTypedVersion.trim() === '' ? '' : ` | typed version: ${userTypedVersion.trim()}`;
    return `${recording ? 'recording' : 'not recording'} | ${fpsBit} | ${memBit} | ${size}${typed} | ${env.userAgent}`;
  }

  return {
    noteFrame,
    start,
    stop,
    toggle() {
      if (recording) stop();
      else start();
      return recording;
    },
    setUserTypedVersion(value) {
      userTypedVersion = String(value ?? '');
    },
    isRecording() {
      return recording;
    },
    fpsPayload,
    memoryPayload,
    downloadFps() {
      downloadJson('comet-guard-fps.json', fpsPayload());
    },
    downloadMemory() {
      downloadJson('comet-guard-memory.json', memoryPayload());
    },
    statusText,
  };
}
