// Procedural Web Audio stadium soundscape: whistles, crisp passes, rising shots, post clangs, net swish, crowd roar.

export class StadiumAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.ambientGain = null;
    this.ambientFilter = null;
    this.initialized = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(2.0);
      this.startCrowdBed();
      this.initialized = true;
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(this.muted ? 0 : 0.025, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.1;
    }
    return buffer;
  }

  startCrowdBed() {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.024;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.ambientFilter = filter;
    this.ambientGain = gain;
  }

  playKick(power = 0.6, rising = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = rising ? 165 + power * 65 : 130 + power * 35;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18 + power * 0.18, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    // Leather snap
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = rising ? 950 : 700;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.09 + power * 0.1, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      nSrc.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.ctx.destination);
      nSrc.start(now);
      nSrc.stop(now + 0.07);
    }
  }

  playPostClang() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [520, 785, 1180];
    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    }
  }

  playNetSwish() {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1800, now);
    bp.frequency.exponentialRampToValueAtTime(650, now + 0.24);
    bp.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.28);
  }

  playWhistle(kind = 'short') {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const pattern = kind === 'fulltime'
      ? [[0, 0.2], [0.28, 0.2], [0.56, 0.52]]
      : kind === 'goal'
        ? [[0, 0.38]]
        : [[0, 0.24]];

    for (const [offset, dur] of pattern) {
      const start = now + offset;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2820, start);
      lfo.frequency.setValueAtTime(34, start);
      lfoGain.gain.setValueAtTime(95, start);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.setValueAtTime(0.1, start + dur - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + dur + 0.02);
      lfo.stop(start + dur + 0.02);
    }
  }

  playCrowdSwell(intensity = 0.5) {
    if (this.muted || !this.ctx || !this.ambientGain || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    const peakGain = Math.min(0.24, 0.04 + intensity * 0.19);
    const peakFreq = 680 + intensity * 720;
    const sustain = intensity > 0.75 ? 1.85 : 0.65;

    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(peakGain, now, 0.08);
    this.ambientGain.gain.setTargetAtTime(0.024, now + sustain, 0.55);

    this.ambientFilter.frequency.cancelScheduledValues(now);
    this.ambientFilter.frequency.setTargetAtTime(peakFreq, now, 0.1);
    this.ambientFilter.frequency.setTargetAtTime(540, now + sustain, 0.6);
  }
}
