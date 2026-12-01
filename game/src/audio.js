// Crystal Comet — synthesized sound.
//
// No audio files: every effect is an oscillator or a burst of noise
// shaped by the Web Audio API, built the first time the player does
// anything. Nothing here touches the DOM except through the AudioContext
// itself, and every call is guarded so a browser without audio simply
// stays silent instead of throwing.

export function buildSoundboard() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
        if (!AudioCtx) return false;
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.5;
        // A gentle limiter so overlapping bursts never clip harshly.
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.ratio.value = 8;
        master.connect(limiter);
        limiter.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return true;
    } catch {
      return false;
    }
  }

  function blip(f0, f1, dur, type, vol, delay = 0) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // A failed note is never worth breaking the game over.
    }
  }

  function hiss(dur, vol, cutoff) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
    } catch {
      // Silence is an acceptable fallback for a burst that fails.
    }
  }

  return {
    /** Call from any user gesture so the browser unlocks audio. */
    unlock() {
      ensure();
    },
    toggleMuted() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      blip(920, 480, 0.07, 'square', 0.09);
    },
    twinShot() {
      blip(920, 480, 0.07, 'square', 0.07);
      blip(1240, 640, 0.07, 'square', 0.06, 0.03);
    },
    foeDown() {
      blip(210, 46, 0.18, 'sawtooth', 0.16);
      hiss(0.14, 0.12, 1400);
    },
    corePickup() {
      blip(660, 990, 0.12, 'sine', 0.14);
    },
    twinFanfare() {
      blip(523, 523, 0.1, 'sine', 0.14);
      blip(659, 659, 0.1, 'sine', 0.14, 0.06);
      blip(784, 784, 0.16, 'sine', 0.16, 0.12);
    },
    hurt() {
      blip(170, 55, 0.3, 'sawtooth', 0.2);
      hiss(0.25, 0.16, 900);
    },
    waveClear() {
      blip(392, 392, 0.14, 'triangle', 0.16);
      blip(523, 523, 0.22, 'triangle', 0.16, 0.14);
    },
    gameOver() {
      blip(392, 392, 0.2, 'triangle', 0.16);
      blip(311, 311, 0.2, 'triangle', 0.16, 0.2);
      blip(233, 180, 0.34, 'triangle', 0.16, 0.4);
    },
    launch() {
      blip(330, 660, 0.12, 'sine', 0.12);
      blip(494, 988, 0.14, 'sine', 0.12, 0.09);
    },
  };
}
