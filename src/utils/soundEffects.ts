import { AttackVisualType, UnitSlot } from '../game/types';

class ProceduralSoundEffects {
  private ctx: AudioContext | null = null;
  private mutedState = false;

  public get muted(): boolean {
    return this.mutedState;
  }

  public set muted(value: boolean) {
    this.mutedState = value;
  }

  private ensureContext(): AudioContext | null {
    if (this.mutedState) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  public playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.055);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Crisp dawn-bell & harmonic chord signaling start of player's turn */
  public playTurnStartChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, delay: 0, dur: 0.28, vol: 0.065 }, // C5
      { freq: 659.25, delay: 0.075, dur: 0.3, vol: 0.07 }, // E5
      { freq: 783.99, delay: 0.15, dur: 0.42, vol: 0.075 }, // G5
      { freq: 1046.5, delay: 0.23, dur: 0.48, vol: 0.055 }, // C6
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + n.delay;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, start);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(n.freq * 2, start);

      const otGain = ctx.createGain();
      otGain.gain.setValueAtTime(0.18, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(n.vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur);

      osc.connect(gain);
      overtone.connect(otGain).connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      overtone.start(start);
      osc.stop(start + n.dur + 0.03);
      overtone.stop(start + n.dur + 0.03);
    }
  }

  /** Bright metallic gold coins chime */
  public playGoldCoinsChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chimes = [
      { freq: 1318.5, delay: 0, dur: 0.16, vol: 0.075 },
      { freq: 1760.0, delay: 0.055, dur: 0.2, vol: 0.08 },
      { freq: 2093.0, delay: 0.11, dur: 0.26, vol: 0.065 },
    ];
    for (const c of chimes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(c.freq, now + c.delay);
      osc.frequency.exponentialRampToValueAtTime(c.freq * 1.02, now + c.delay + c.dur);
      gain.gain.setValueAtTime(0.001, now + c.delay);
      gain.gain.linearRampToValueAtTime(c.vol, now + c.delay + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + c.delay + c.dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + c.delay);
      osc.stop(now + c.delay + c.dur + 0.02);
    }
  }

  /** Crisp unit movement: infantry footsteps, cavalry hooves, caravan wheels, or naval wake */
  public playUnitFootsteps(slot?: UnitSlot) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (slot === 'cavalry' || slot === 'caravan') {
      // Rhythmic galloping hooves cadence
      const beats = [
        { offset: 0, freq: 240, vol: 0.085 },
        { offset: 0.065, freq: 295, vol: 0.07 },
        { offset: 0.15, freq: 225, vol: 0.09 },
        { offset: 0.215, freq: 280, vol: 0.065 },
      ];
      for (const b of beats) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(b.freq, now + b.offset);
        osc.frequency.exponentialRampToValueAtTime(75, now + b.offset + 0.045);
        gain.gain.setValueAtTime(b.vol, now + b.offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + b.offset + 0.055);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + b.offset);
        osc.stop(now + b.offset + 0.06);
        this.playNoiseBurst(0.035, 1350, 0.035, b.offset);
      }
      return;
    }

    if (slot === 'trade_ship') {
      // Soft water wake whoosh
      this.playNoiseBurst(0.2, 540, 0.06, 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
      return;
    }

    // Standard armoured infantry marching boots
    [0, 0.095].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 126 : 112, now + offset);
      osc.frequency.exponentialRampToValueAtTime(46, now + offset + 0.075);
      gain.gain.setValueAtTime(0.115, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.09);
      this.playNoiseBurst(0.06, 880, 0.04, offset);
    });
  }

  /** Sword, arrow, cannon, or arcane/magic combat clash & impact */
  public playAttackImpact(visual: AttackVisualType) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (visual === 'sword') {
      // Steel blade clash ring + heavy shield thud
      [1180, 1740, 2420].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 2 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.18);
        gain.gain.setValueAtTime(0.065 / (i + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
      });
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(140, now);
      thud.frequency.exponentialRampToValueAtTime(48, now + 0.12);
      thudGain.gain.setValueAtTime(0.14, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      thud.connect(thudGain).connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.14);
      this.playNoiseBurst(0.14, 2800, 0.1);
    } else if (visual === 'arrow') {
      this.playNoiseBurst(0.1, 1950, 0.075);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.09);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (visual === 'cannon' || visual === 'bullet') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(visual === 'cannon' ? 140 : 220, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
      this.playNoiseBurst(0.24, visual === 'cannon' ? 420 : 1200, 0.16);
    } else if (visual === 'arcane' || visual === 'necrotic') {
      const base = visual === 'arcane' ? 440 : 260;
      [1, 1.5, 2].forEach((mult) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * mult, now);
        osc.frequency.exponentialRampToValueAtTime(base * mult * 1.4, now + 0.22);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.26);
      });
    } else if (visual === 'fire' || visual === 'acid') {
      this.playNoiseBurst(0.28, visual === 'fire' ? 680 : 1450, 0.14);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(visual === 'fire' ? 190 : 380, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.25);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    } else if (visual === 'laser') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1100, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.22);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  /** Architectural hammer strike + warm brass construction complete fanfare */
  public playConstructionCompleteFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Anvil/masonry hammer strike
    this.playNoiseBurst(0.07, 1600, 0.065, 0);
    const notes = [
      { freq: 261.63, delay: 0.03, dur: 0.18 }, // C4
      { freq: 329.63, delay: 0.11, dur: 0.18 }, // E4
      { freq: 392.0, delay: 0.19, dur: 0.34 }, // G4
      { freq: 523.25, delay: 0.19, dur: 0.36 }, // C5 octave harmony
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + n.delay;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.dur + 0.02);
    }
  }

  /** Majestic grand chord + bell chime when any faction completes a World Wonder */
  public playWonderCompletedFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 196.0, delay: 0, dur: 0.72, vol: 0.075, type: 'triangle' as OscillatorType }, // G3
      { freq: 293.66, delay: 0.08, dur: 0.68, vol: 0.075, type: 'triangle' as OscillatorType }, // D4
      { freq: 392.0, delay: 0.16, dur: 0.68, vol: 0.08, type: 'triangle' as OscillatorType }, // G4
      { freq: 493.88, delay: 0.24, dur: 0.76, vol: 0.07, type: 'sine' as OscillatorType }, // B4
      { freq: 587.33, delay: 0.34, dur: 0.9, vol: 0.085, type: 'sine' as OscillatorType }, // D5
      { freq: 783.99, delay: 0.34, dur: 0.95, vol: 0.06, type: 'sine' as OscillatorType }, // G5
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + n.delay;
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(n.vol, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.dur + 0.03);
    }
  }

  /** Research Complete ascending crystalline chime */
  public playTechResearchedFanfare() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99]; // D4, F#4, A4, D5, F#5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.06;
      const dur = idx === notes.length - 1 ? 0.45 : 0.22;
      osc.type = idx >= 3 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /** Deep brassy war horn alert (eras / crisis / major events) */
  public playWarHornAlert() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [146.83, 220.0, 293.66]; // D3, A3, D4
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.97, now);
      osc.frequency.linearRampToValueAtTime(freq, now + 0.14);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085 / (idx * 0.4 + 1), now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.88);
    });
  }

  /** Urgent two-tone brass War Declaration horn + war-drum boom */
  public playWarDeclarationHorn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // War drum strike
    const drum = ctx.createOscillator();
    const drumGain = ctx.createGain();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(115, now);
    drum.frequency.exponentialRampToValueAtTime(38, now + 0.34);
    drumGain.gain.setValueAtTime(0.2, now);
    drumGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    drum.connect(drumGain).connect(ctx.destination);
    drum.start(now);
    drum.stop(now + 0.38);

    // Dissonant minor-second-to-fifth brass blast
    const blasts = [
      { delay: 0, freqs: [130.81, 196.0], dur: 0.32 },
      { delay: 0.24, freqs: [116.54, 174.61, 233.08], dur: 0.72 },
    ];
    for (const blast of blasts) {
      blast.freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const t = now + blast.delay;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq * 0.96, t);
        osc.frequency.linearRampToValueAtTime(freq, t + 0.08);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1100, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.08 / (idx * 0.35 + 1), t + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, t + blast.dur);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + blast.dur + 0.03);
      });
    }
  }

  public playCityCapture() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 277.18, 329.63, 440].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.09, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.34);
    });
  }

  public playPromotionChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.05;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  public playRuinDiscovery() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.06;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playEndTurn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(392, now);
    osc.frequency.exponentialRampToValueAtTime(294, now + 0.15);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }
}

export const soundEffects = new ProceduralSoundEffects();
