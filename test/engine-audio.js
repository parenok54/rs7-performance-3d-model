'use strict';

// RS 7 Sportback performance technical data, June 2024. The shift point is for this demo.
const engineGears = [4.714, 3.143, 2.106, 1.667, 1.285, 1.000, 0.839, 0.667];
const tireCircumference = Math.PI * (21 * 0.0254 + 2 * 0.275 * 0.35);
const idleRpm = 760;
const ignitionCatch = 0.62;

function engineRpm(speedKmh, ignitionAge) {
  if (ignitionAge < ignitionCatch) return 0;
  const sinceCatch = ignitionAge - ignitionCatch;
  const startupRpm = idleRpm + 760 * (sinceCatch / 0.19) * Math.exp(1 - sinceCatch / 0.19);
  const transmissionRpm = speedKmh / 3.6 / tireCircumference * 60 * 3.204;
  const ratio = engineGears.find(gear => transmissionRpm * gear <= 6200) ?? engineGears[engineGears.length - 1];
  return Math.max(startupRpm, Math.min(6500, transmissionRpm * ratio));
}

function exhaustWave(context) {
  const real = new Float32Array(65);
  const imag = new Float32Array(real.length);
  // The two banks emit at uneven intervals within a four-stroke cycle.
  const banks = [[0, 3, 5, 6], [1, 2, 4, 7]];
  for (let harmonic = 1; harmonic < real.length; harmonic++) {
    const decay = Math.exp(-harmonic / 19);
    const phaseStep = -2 * Math.PI * harmonic;
    banks.forEach((bank, side) => {
      bank.forEach((firing, cylinder) => {
        const offset = firing / 8 + side * 0.023;
        const level = decay * (side ? 0.69 : 1) * (1 - cylinder * 0.075);
        real[harmonic] += level * Math.cos(phaseStep * offset);
        imag[harmonic] += level * Math.sin(phaseStep * offset);
      });
    });
  }
  return context.createPeriodicWave(real, imag);
}

const engineAudio = (() => {
  let audio;
  let muted = true;
  const levels = { master: .72, ignition: 1, idle: 1, drive: 1 };
  function applyMaster() {
    if (audio) audio.master.gain.setTargetAtTime(muted ? 0 : levels.master, audio.context.currentTime, .025);
  }
  const recording = fetch('engine-v8.wav').then(response => {
    if (!response.ok) throw new Error('Engine recording unavailable');
    return response.arrayBuffer();
  }).catch(() => null);

  async function loadRecording(context, master) {
    const bytes = await recording;
    if (!bytes) return null;
    const buffer = await context.decodeAudioData(bytes);
    function track() {
      const source = context.createBufferSource();
      source.buffer = buffer;
      const gain = context.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(master);
      return { source, gain: gain.gain };
    }
    // The WAV contains ignition, idle and a pitch-stabilized acceleration loop.
    function loop(begin, end) {
      const layer = track();
      layer.source.loop = true;
      layer.source.loopStart = begin;
      layer.source.loopEnd = end;
      layer.source.start(0, begin);
      return layer;
    }
    let start = track();
    const idle = loop(4, 8);
    const drive = loop(8, 9.2);
    let started = false, playingStart = false;
    return (rpm, load, age, exhaustMix) => {
      if (age < 0) {
        if (started) {
          if (playingStart) start.source.stop();
          playingStart = false;
          start = track();
          started = false;
        }
        return;
      }
      const now = context.currentTime;
      if (!started) {
        if (age < 4) { start.source.start(now, age, 4 - age); playingStart = true; }
        started = true;
      }
      const blend = Math.min(1, Math.max(0, (rpm - 1100) / 2100));
      const running = Math.max(blend, Math.min(1, Math.max(0, (age - 3.5) * 2)));
      start.gain.setTargetAtTime(levels.ignition * (1 - blend), now, 0.03);
      idle.gain.setTargetAtTime(levels.idle * 0.52 * running * Math.sqrt(1 - blend), now, 0.06);
      drive.gain.setTargetAtTime((1 - exhaustMix) * levels.drive * (0.58 + 0.55 * load) * Math.sqrt(blend), now, 0.06);
      idle.source.playbackRate.setTargetAtTime(0.9 + 0.48 * blend, now, 0.06);
      drive.source.playbackRate.setTargetAtTime(Math.max(0.52, rpm / 4950), now, 0.045);
    };
  }

  function create(context) {
    const master = context.createGain();
    master.gain.value = 0;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 3;
    master.connect(compressor).connect(context.destination);

    const exhaust = context.createOscillator();
    exhaust.setPeriodicWave(exhaustWave(context));
    exhaust.frequency.value = idleRpm / 120;
    const lowCut = context.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = 33;
    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 300;
    tone.Q.value = 0.55;
    const exhaustGain = context.createGain();
    exhaustGain.gain.value = 0;
    exhaust.connect(lowCut).connect(tone).connect(exhaustGain).connect(master);
    exhaust.start();

    const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const texture = context.createBiquadFilter();
    texture.type = 'bandpass';
    texture.frequency.value = 650;
    const textureGain = context.createGain();
    textureGain.gain.value = 0;
    noise.connect(texture).connect(textureGain).connect(master);
    noise.start();

    const state = { context, master, exhaust, exhaustGain, tone, texture, textureGain };
    loadRecording(context, master).then(play => {
      if (!play) return;
      state.play = play;
      const now = context.currentTime;
      exhaustGain.gain.setTargetAtTime(0, now, 0.04);
      textureGain.gain.setTargetAtTime(0, now, 0.04);
      exhaust.stop(now + 0.3);
      noise.stop(now + 0.3);
    }).catch(() => { /* Keep synthesized sound if decoding fails. */ });
    return state;
  }

  return {
    async enable() {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      try {
        audio ??= create(new Context());
        await audio.context.resume();
        return true;
      } catch {
        return false;
      }
    },

    setMuted(value) {
      muted = value;
      applyMaster();
    },
    setLevel(channel, percent) {
      if (!Object.hasOwn(levels, channel) || !Number.isFinite(percent)) return;
      levels[channel] = Math.min(100, Math.max(0, percent)) / 100;
      if (channel === 'master') applyMaster();
    },

    update(rpm, load, ignitionAge, mix) {
      if (!audio) return;
      const exhaustMix = mix ? mix(audio.context, audio.master, levels.drive) : 0;
      if (audio.play) return audio.play(rpm, load, ignitionAge, exhaustMix);
      const { context, exhaust, exhaustGain, tone, texture, textureGain } = audio;
      const now = context.currentTime;
      const cranking = ignitionAge >= 0 && ignitionAge < ignitionCatch;
      const running = rpm > 0;
      const frequency = running ? rpm / 120 : 2;
      exhaust.frequency.setTargetAtTime(frequency, now, 0.045);
      const blend = Math.min(1, Math.max(0, (rpm - 1100) / 2100));
      const level = ignitionAge < 3.5 ? levels.ignition : levels.idle * (1-blend) + levels.drive * blend;
      const strength = running ? 0.26 + 0.36 * load : cranking ? 0.12 : 0;
      exhaustGain.gain.setTargetAtTime(level * strength * (1 - exhaustMix), now, 0.045);
      tone.frequency.setTargetAtTime(240 + rpm * 0.15 + 480 * load, now, 0.08);
      texture.frequency.setTargetAtTime(cranking ? 380 : 650 + rpm * 0.09, now, 0.08);
      textureGain.gain.setTargetAtTime(level * (cranking ? 0.09 : running ? 0.014 + 0.085 * load : 0), now, 0.06);
    },
  };
})();
