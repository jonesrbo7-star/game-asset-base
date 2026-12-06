/**
 * Keyboard move, mouse aim, hold-to-fire, and edge keys.
 * Space is a held fire button (auto-aim), not an edge.
 */

const MOVE_KEYS = new Set(['keya', 'keyd', 'keyw', 'keys', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown']);

export function createInput(canvas) {
  const held = new Set();
  const edges = [];
  let mouseDown = false;
  let pointer = { x: 640, y: 360 };
  let pointerStamp = 0;

  function edge(name, event) {
    if (event.repeat) return;
    edges.push({ name, t: performance.now() });
  }

  function typing(event) {
    const tag = event.target && event.target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA';
  }

  function onKeyDown(event) {
    if (typing(event)) return;
    const code = event.code.toLowerCase();
    if (code === 'space' || MOVE_KEYS.has(code) || code === 'keyp' || code === 'escape' || code === 'keyr' || code === 'keyq' || code === 'enter') {
      event.preventDefault();
    }
    if (code === 'space' || MOVE_KEYS.has(code)) held.add(code);
    if (code === 'keyp' || code === 'escape') edge('pause', event);
    else if (code === 'keyr') edge('restart', event);
    else if (code === 'keyq') edge('weapon', event);
    else if (code === 'enter') edge('confirm', event);
    else if (!event.repeat && MOVE_KEYS.has(code)) edge('move', event);
  }

  function onKeyUp(event) {
    held.delete(event.code.toLowerCase());
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    mouseDown = true;
    pointer = { x: pointer.x, y: pointer.y };
    edges.push({ name: 'fire', t: performance.now() });
  }

  function onPointerUp(event) {
    if (event.button !== 0) return;
    mouseDown = false;
  }

  function onBlur() {
    held.clear();
    mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    setPointer(next, stamp) {
      pointer = next;
      if (stamp != null) pointerStamp = stamp;
    },
    snapshot() {
      const taken = edges.splice(0, edges.length);
      return {
        left: held.has('keya') || held.has('arrowleft'),
        right: held.has('keyd') || held.has('arrowright'),
        up: held.has('keyw') || held.has('arrowup'),
        down: held.has('keys') || held.has('arrowdown'),
        mouseDown,
        spaceDown: held.has('space'),
        pointer: { x: pointer.x, y: pointer.y },
        edges: taken,
        pointerStamp,
      };
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
