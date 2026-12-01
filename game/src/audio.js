// Every sound is synthesized from oscillators — no audio files, no
// network. A laser chirp, a soft pop for a shattered foe, a bright pair
// of notes when a core is banked, a low thud when the hull is hit.
// The audio context is created lazily on the first gesture, as browsers
// require, and M toggles the mute.

export function createSoundBank() {
  let ctx = null;
  let muted = false;

  function audioCtx() {
    if (ctx === null) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function blip(fromHz, toHz, seconds, kind, loud, delay = 0) {
    const ac = audioCtx();
    if (ac === null || muted) return;
    const at = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = kind;
    osc.frequency.setValueAtTime(fromHz, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, toHz), at + seconds);
    gain.gain.setValueAtTime(loud, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(at);
    osc.stop(at + seconds + 0.02);
  }

  return {
    unlock() {
      audioCtx();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      blip(920, 320, 0.09, 'square', 0.05);
    },
    pop(big) {
      blip(big ? 220 : 340, 60, big ? 0.3 : 0.16, 'triangle', 0.16);
    },
    core(chain) {
      const root = 520 + Math.min(chain, 10) * 45;
      blip(root, root * 1.5, 0.12, 'sine', 0.14);
      blip(root * 1.25, root * 1.9, 0.12, 'sine', 0.08, 0.05);
    },
    twin() {
      // A rising three-note sparkle when the twin guns switch on.
      blip(660, 660, 0.09, 'sine', 0.13);
      blip(880, 880, 0.09, 'sine', 0.13, 0.08);
      blip(1320, 1760, 0.14, 'sine', 0.11, 0.16);
    },
    hurt() {
      blip(160, 45, 0.4, 'sawtooth', 0.2);
    },
    waveClear() {
      blip(440, 440, 0.1, 'sine', 0.12);
      blip(554, 554, 0.1, 'sine', 0.12, 0.1);
      blip(659, 880, 0.18, 'sine', 0.12, 0.2);
    },
    gameOver() {
      blip(392, 392, 0.16, 'triangle', 0.14);
      blip(330, 330, 0.16, 'triangle', 0.14, 0.17);
      blip(262, 196, 0.34, 'triangle', 0.14, 0.34);
    },
  };
}
