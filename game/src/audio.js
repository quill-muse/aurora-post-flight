// Sound from oscillators and filtered noise only — no audio files. A puttering
// piston engine that follows the throttle, wind that rises with speed, a
// two-note chime for objectives, a stall warble, touchdown thumps and a
// little fanfare. Everything stays silent until the first interaction.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, master = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(master);
    wind.start();
  }

  function tone(freq, delay, length, type = "sine", volume = 0.16) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }

  return {
    unlock() { ensureStarted(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    // Called every frame while flying; silent on menus and when parked.
    setEngine(throttle, speed, engineOn, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = engineOn ? 46 + throttle * 74 : 0;
      engineOsc.frequency.setTargetAtTime(Math.max(rpm, 1), t, 0.08);
      engineGain.gain.setTargetAtTime(flying && engineOn ? 0.028 + throttle * 0.05 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.075, speed * 0.0011) : 0, t, 0.2);
    },
    chime() { tone(880, 0, 0.35); tone(1318, 0.11, 0.5); },
    photoClick() { tone(1900, 0, 0.07, "square", 0.07); tone(1250, 0.08, 0.16, "sine", 0.1); },
    thud(hard) { tone(hard ? 58 : 84, 0, hard ? 0.55 : 0.3, "sine", hard ? 0.4 : 0.22); },
    stallWarble() { tone(660, 0, 0.14, "square", 0.05); tone(520, 0.16, 0.14, "square", 0.05); },
    gearClunk() { tone(140, 0, 0.18, "triangle", 0.18); tone(96, 0.1, 0.22, "triangle", 0.14); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.14, 0.55, "triangle", 0.16)); },
  };
}
