import type { SeasonId } from './types';

// Retro procedural Web Audio synthesizer — zero external audio files needed
class RetroAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private activeSeason: SeasonId | null = null;
  private coinPitchChain = 0;
  private lastCoinTime = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem('bima_bros_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('bima_bros_muted', this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.muted) {
      this.stopMusic();
    } else if (this.activeSeason) {
      this.startMusic(this.activeSeason);
    }
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private tone(
    freq: number,
    endFreq: number | null,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.08,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playJump(isBig = false): void {
    this.unlock();
    if (isBig) {
      this.tone(190, 520, 0.14, 'square', 0.075);
    } else {
      this.tone(260, 660, 0.13, 'square', 0.07);
    }
  }

  public playSpring(): void {
    this.unlock();
    this.tone(180, 740, 0.19, 'triangle', 0.11);
    this.tone(280, 920, 0.18, 'square', 0.05, 0.04);
  }

  public playCoin(): void {
    this.unlock();
    const now = performance.now();
    if (now - this.lastCoinTime < 650) {
      this.coinPitchChain = Math.min(6, this.coinPitchChain + 1);
    } else {
      this.coinPitchChain = 0;
    }
    this.lastCoinTime = now;
    const mult = Math.pow(1.06, this.coinPitchChain);
    this.tone(987.77 * mult, null, 0.07, 'square', 0.065);
    this.tone(1318.5 * mult, null, 0.16, 'square', 0.065, 0.065);
  }

  public playStarCoin(): void {
    this.unlock();
    this.tone(659, null, 0.08, 'square', 0.075, 0);
    this.tone(784, null, 0.08, 'square', 0.075, 0.07);
    this.tone(1046, null, 0.09, 'square', 0.08, 0.14);
    this.tone(1318, null, 0.22, 'triangle', 0.1, 0.22);
  }

  public playStomp(combo = 1): void {
    this.unlock();
    const base = 180 + Math.min(combo, 6) * 45;
    this.tone(base, base * 0.45, 0.09, 'square', 0.09);
    this.tone(base * 1.6, base * 2.2, 0.07, 'triangle', 0.06, 0.04);
  }

  public playKick(): void {
    this.unlock();
    this.tone(220, 520, 0.08, 'sawtooth', 0.075);
  }

  public playBrickBreak(): void {
    this.unlock();
    this.tone(150, 55, 0.11, 'sawtooth', 0.09);
    this.tone(110, 42, 0.13, 'square', 0.06, 0.03);
  }

  public playBump(): void {
    this.unlock();
    this.tone(160, 95, 0.08, 'triangle', 0.09);
  }

  public playPowerUp(): void {
    this.unlock();
    const notes = [330, 392, 523, 659, 784, 1046];
    notes.forEach((n, i) => {
      this.tone(n, null, 0.075, 'square', 0.065, i * 0.055);
    });
  }

  public playFireball(): void {
    this.unlock();
    this.tone(680, 220, 0.09, 'sawtooth', 0.06);
  }

  public playCheckpoint(): void {
    this.unlock();
    this.tone(523, null, 0.1, 'triangle', 0.08, 0);
    this.tone(659, null, 0.1, 'triangle', 0.08, 0.08);
    this.tone(784, null, 0.2, 'square', 0.07, 0.16);
  }

  public playHurt(): void {
    this.unlock();
    this.tone(420, 140, 0.22, 'sawtooth', 0.085);
    this.tone(210, 95, 0.25, 'square', 0.06, 0.08);
  }

  public playStageClear(): void {
    this.stopMusic();
    this.unlock();
    const melody = [
      [523, 0, 0.1],
      [659, 0.1, 0.1],
      [784, 0.2, 0.1],
      [1046, 0.3, 0.18],
      [784, 0.5, 0.1],
      [1046, 0.62, 0.36],
    ];
    for (const [f, d, dur] of melody) {
      this.tone(f, null, dur, 'square', 0.07, d);
    }
  }

  public playGameOver(): void {
    this.stopMusic();
    this.unlock();
    const melody = [
      [392, 0, 0.18],
      [330, 0.2, 0.18],
      [262, 0.4, 0.2],
      [220, 0.62, 0.42],
    ];
    for (const [f, d, dur] of melody) {
      this.tone(f, null, dur, 'sawtooth', 0.065, d);
    }
  }

  public playClick(): void {
    this.unlock();
    this.tone(600, 740, 0.045, 'square', 0.04);
  }

  public startMusic(season: SeasonId): void {
    this.activeSeason = season;
    if (this.muted) return;
    this.unlock();
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }

    // Distinct melodic loops per season (Hz, 0 = rest)
    const patterns: Record<SeasonId, { tempo: number; lead: number[]; bass: number[]; wave: OscillatorType }> = {
      semi: {
        tempo: 155,
        wave: 'square',
        lead: [523, 0, 659, 523, 784, 0, 659, 0, 587, 0, 698, 587, 880, 0, 784, 0],
        bass: [131, 0, 196, 0, 131, 0, 196, 0, 147, 0, 220, 0, 196, 0, 147, 0],
      },
      panas: {
        tempo: 145,
        wave: 'triangle',
        lead: [440, 523, 554, 659, 0, 554, 523, 440, 392, 0, 440, 523, 659, 0, 587, 0],
        bass: [110, 0, 165, 0, 110, 0, 165, 0, 98, 0, 147, 0, 110, 0, 147, 0],
      },
      gugur: {
        tempo: 175,
        wave: 'triangle',
        lead: [392, 0, 494, 0, 587, 523, 494, 0, 440, 0, 523, 0, 659, 0, 587, 0],
        bass: [131, 0, 165, 0, 196, 0, 165, 0, 110, 0, 147, 0, 196, 0, 147, 0],
      },
      dingin: {
        tempo: 168,
        wave: 'sine',
        lead: [659, 0, 784, 988, 0, 880, 784, 659, 587, 0, 784, 0, 880, 784, 659, 0],
        bass: [165, 0, 247, 0, 165, 0, 247, 0, 147, 0, 220, 0, 196, 0, 165, 0],
      },
      badai: {
        tempo: 132,
        wave: 'sawtooth',
        lead: [294, 0, 311, 0, 392, 0, 311, 294, 262, 0, 294, 0, 440, 0, 392, 0],
        bass: [73, 73, 0, 110, 73, 0, 117, 0, 65, 65, 0, 98, 73, 0, 110, 0],
      },
    };

    const p = patterns[season];
    this.bgmStep = 0;
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const i = this.bgmStep % p.lead.length;
      const leadNote = p.lead[i];
      const bassNote = p.bass[i];
      if (leadNote > 0) {
        this.tone(leadNote, null, p.tempo / 1150, p.wave, season === 'badai' ? 0.022 : 0.028);
      }
      if (bassNote > 0) {
        this.tone(bassNote, null, p.tempo / 950, 'triangle', 0.036);
      }
      this.bgmStep += 1;
    }, p.tempo);
  }

  public stopMusic(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const audio = new RetroAudio();
