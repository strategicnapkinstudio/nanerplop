(function (global) {
  'use strict';

  var BBC = (global.BBC = global.BBC || {});

  var ctx = null;
  var enabled = true;
  var masterVolume = 0.65;
  var noiseBuffer = null;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      try {
        ctx.resume();
      } catch (e) {
        // Ignore until user gesture
      }
    }
    return ctx;
  }

  function unlockOnGesture() {
    if (!global.addEventListener) return;
    var unlock = function () {
      ensureContext();
    };
    global.addEventListener('pointerdown', unlock, { passive: true });
    global.addEventListener('keydown', unlock, { passive: true });
  }

  function getNoiseBuffer(ac) {
    if (noiseBuffer) return noiseBuffer;
    var len = Math.floor(ac.sampleRate * 0.25);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buf;
    return buf;
  }

  function playTone(freqStart, freqEnd, duration, type, gainPeak, delay) {
    var ac = ensureContext();
    if (!ac || ac.state !== 'running') return;
    var t0 = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }
    var peak = Math.max(0.0001, (gainPeak || 0.15) * masterVolume);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function playNoiseBurst(duration, filterFreq, gainPeak, delay) {
    var ac = ensureContext();
    if (!ac || ac.state !== 'running') return;
    var t0 = ac.currentTime + (delay || 0);
    var src = ac.createBufferSource();
    src.buffer = getNoiseBuffer(ac);

    var filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 1100, t0);
    filter.Q.setValueAtTime(1.5, t0);

    var gain = ac.createGain();
    var peak = Math.max(0.0001, (gainPeak || 0.12) * masterVolume);
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + duration + 0.01);
  }

  function setOptions(isEnabled, vol) {
    enabled = Boolean(isEnabled);
    if (typeof vol === 'number' && Number.isFinite(vol)) {
      masterVolume = Math.max(0, Math.min(1, vol));
    }
  }

  function playSpawn(tierKey) {
    if (!enabled) return;
    if (tierKey === 'mini') {
      playTone(460, 620, 0.07, 'sine', 0.07);
    } else if (tierKey === 'legendary') {
      playLegendarySpawn();
    } else if (tierKey === 'epic') {
      playTone(320, 740, 0.18, 'triangle', 0.14);
      playTone(640, 960, 0.16, 'sine', 0.09, 0.06);
    } else {
      playTone(360, 560, 0.09, 'triangle', 0.09);
    }
  }

  function playRimBounce(intensity) {
    if (!enabled) return;
    var amp = Math.max(0.05, Math.min(0.22, (intensity || 0.7) * 0.16));
    playTone(230, 145, 0.08, 'triangle', amp);
    playNoiseBurst(0.05, 900, amp * 0.6);
  }

  function playCatch(tierKey, combo) {
    if (!enabled) return;
    var step = Math.min(12, Math.max(0, (combo || 1) - 1));
    var mult = Math.pow(1.059463, step);
    if (tierKey === 'mini') {
      playTone(540 * mult, 720 * mult, 0.09, 'sine', 0.1);
      return;
    }
    if (tierKey === 'legendary') {
      playTone(523.25, 523.25, 0.16, 'triangle', 0.2, 0);
      playTone(659.25, 659.25, 0.16, 'triangle', 0.2, 0.07);
      playTone(783.99, 783.99, 0.18, 'triangle', 0.22, 0.14);
      playTone(1046.5, 1174.6, 0.34, 'sine', 0.24, 0.21);
      return;
    }
    if (tierKey === 'epic') {
      playTone(440 * mult, 660 * mult, 0.13, 'triangle', 0.17, 0);
      playTone(880 * mult, 1046 * mult, 0.2, 'sine', 0.16, 0.07);
      return;
    }
    playTone(520 * mult, 780 * mult, 0.11, 'sine', 0.14, 0);
    playTone(780 * mult, 980 * mult, 0.11, 'triangle', 0.11, 0.05);
  }

  function playRimShot() {
    if (!enabled) return;
    playTone(660, 990, 0.11, 'triangle', 0.16, 0);
    playTone(990, 1320, 0.18, 'sine', 0.18, 0.07);
  }

  function playMiss(nearMiss) {
    if (!enabled) return;
    if (nearMiss) {
      playTone(300, 170, 0.18, 'sawtooth', 0.08);
    } else {
      playTone(190, 120, 0.12, 'sine', 0.05);
    }
  }

  function playFeverStart() {
    if (!enabled) return;
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      playTone(notes[i], notes[i] * 1.04, 0.16, 'sawtooth', 0.11, i * 0.065);
    }
  }

  function playLegendarySpawn() {
    if (!enabled) return;
    playTone(392, 784, 0.22, 'sawtooth', 0.12, 0);
    playTone(587.3, 1174.6, 0.26, 'triangle', 0.13, 0.1);
  }

  function playRoundTick() {
    if (!enabled) return;
    playTone(880, 660, 0.06, 'square', 0.07);
  }

  function playRoundWin() {
    if (!enabled) return;
    var fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (var i = 0; i < fanfare.length; i++) {
      playTone(fanfare[i], fanfare[i], 0.24, 'triangle', 0.18, i * 0.09);
    }
  }

  unlockOnGesture();

  BBC.Audio = {
    setOptions: setOptions,
    playSpawn: playSpawn,
    playRimBounce: playRimBounce,
    playCatch: playCatch,
    playRimShot: playRimShot,
    playMiss: playMiss,
    playFeverStart: playFeverStart,
    playLegendarySpawn: playLegendarySpawn,
    playRoundTick: playRoundTick,
    playRoundWin: playRoundWin
  };
})(typeof window !== 'undefined' ? window : globalThis);
