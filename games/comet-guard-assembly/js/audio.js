/**
 * Synthesized Web Audio. No downloaded samples.
 * Nothing plays until a user gesture unlocks the context.
 * Pause, hide, and mute force silence.
 */

export function createAudio() {
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {GainNode | null} */
  let master = null;
  let volume = 0.8;
  let muted = false;
  let unlocked = false;
  let suppressed = false;
  /** @type {OscillatorNode[]} */
  let musicNodes = [];
  let musicGain = null;

  function outputGain() {
    if (muted || suppressed) return 0;
    return volume;
  }

  function applyGain() {
    if (!ctx || !master) return;
    master.gain.setValueAtTime(outputGain(), ctx.currentTime);
  }

  function ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = outputGain();
      master.connect(ctx.destination);
    }
    return ctx;
  }

  async function unlock() {
    const audio = ensure();
    if (!audio) return false;
    if (audio.state === 'suspended') {
      try {
        await audio.resume();
      } catch {
        return false;
      }
    }
    unlocked = audio.state === 'running';
    applyGain();
    return unlocked;
  }

  function canPlay() {
    return Boolean(ctx && master && unlocked && !muted && !suppressed && ctx.state === 'running' && volume > 0);
  }

  function tone(freq, dur, type, peak) {
    if (!canPlay() || !ctx || !master) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(peak, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, peak, frequency) {
    if (!canPlay() || !ctx || !master) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const env = 1 - i / length;
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = peak;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  function stopMusic() {
    for (const node of musicNodes) {
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
    }
    musicNodes = [];
    musicGain = null;
  }

  function startMusic() {
    if (!canPlay() || !ctx || !master || musicNodes.length > 0) return;
    const t = ctx.currentTime;
    musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(0.0001, t);
    musicGain.gain.exponentialRampToValueAtTime(0.045, t + 0.4);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    musicGain.connect(filter);
    filter.connect(master);
    for (const freq of [92, 138, 184]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(musicGain);
      osc.start();
      musicNodes.push(osc);
    }
  }

  return {
    get unlocked() {
      return unlocked;
    },
    get muted() {
      return muted;
    },
    get volume() {
      return volume;
    },
    unlock,
    setVolume(next) {
      volume = Math.min(1, Math.max(0, next));
      applyGain();
    },
    setMuted(next) {
      muted = Boolean(next);
      applyGain();
      if (muted) stopMusic();
      return muted;
    },
    suppress() {
      suppressed = true;
      stopMusic();
      applyGain();
    },
    restore() {
      suppressed = false;
      applyGain();
    },
    sync(phase) {
      if (phase === 'wave') startMusic();
      else stopMusic();
    },
    playFire(weaponId) {
      if (weaponId === 'secondary') {
        tone(720, 0.07, 'triangle', 0.08);
        tone(540, 0.09, 'sine', 0.04);
      } else {
        tone(460, 0.06, 'square', 0.045);
        noise(0.04, 0.05, 1800);
      }
    },
    playHit(destroyed) {
      if (destroyed) noise(0.18, 0.12, 900);
      else noise(0.06, 0.07, 1400);
    },
    playShield() {
      tone(110, 0.16, 'sine', 0.12);
      noise(0.1, 0.05, 240);
    },
  };
}
