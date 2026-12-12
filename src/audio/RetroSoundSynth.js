/** Procedural Web Audio Synthesizer */
// Retro Web Audio Synthesizer (Instant procedural audio feedback for FPS gameplay)
export class RetroSoundSynth {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.zombieDensity = 'high'; // 'high', 'medium', 'low'

    // HTML5 Audio elements
    this.bgMusic = null;
    this.gunshotPool = [];
    this.gunshotPoolIndex = 0;
    this.zombieAudios = [];
    this.lastZombieTime = 0;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.initMusicAndSFX();
  }

  initMusicAndSFX() {
    try {
      if (!this.bgMusic) {
        this.bgMusic = new Audio('assets/audio/audionautix-black-fly.mp3');
        this.bgMusic.loop = true;
        this.bgMusic.volume = 0.04; // lowered background music volume for clear voice dialog
      }

      if (this.gunshotPool.length === 0) {
        // Multi-channel gunshot audio pool for overlapping fire support
        for (let i = 0; i < 8; i++) {
          const sfx = new Audio('assets/audio/gun/gunshot.mp3');
          sfx.volume = 0.50;
          this.gunshotPool.push(sfx);
        }
      }

      if (this.zombieAudios.length === 0) {
        // Load random selection of zombie audio files for immersive combat atmosphere
        const zombieIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];
        // Shuffle and take 12 to save bandwidth but retain high variety
        zombieIds.sort(() => 0.5 - Math.random());
        zombieIds.slice(0, 12).forEach(id => {
          const zAudio = new Audio(`assets/audio/zombie/zombie-${id}.mp3`);
          zAudio.volume = 0.40;
          this.zombieAudios.push(zAudio);
        });
      }
    } catch (e) {
      console.warn("Audio loading failed or blocked: ", e);
    }
  }

  setMusicVolume(vol) {
    const v = Math.max(0.0, Math.min(1.0, vol));
    this.musicVolume = v;
    if (this.bgMusic) {
      this.bgMusic.volume = v;
    }
  }

  updateSettings(musicOn, sfxOn, zombieDensity) {
    this.musicOn = musicOn;
    this.sfxOn = sfxOn;
    this.zombieDensity = zombieDensity;

    if (this.bgMusic) {
      if (this.musicOn && window.isMatchActive) {
        if (this.bgMusic.paused) {
          this.bgMusic.play().catch(e => console.log("Music play deferred until interaction: ", e));
        }
      } else {
        this.bgMusic.pause();
      }
    }
  }

  startMusic() {
    this.init();
    if (this.bgMusic && this.musicOn) {
      this.bgMusic.volume = this.musicVolume !== undefined ? this.musicVolume : 0.04; // Maintain subtle ambient background volume
      this.bgMusic.play().catch(e => console.log("Music play deferred: ", e));
    }
  }

  stopMusic() {
    if (this.bgMusic) {
      this.bgMusic.pause();
    }
  }

  playZombieSound() {
    if (!this.sfxOn || this.zombieDensity === 'low') return;

    const now = Date.now();
    const minDelay = this.zombieDensity === 'high' ? 1200 : 3500;
    if (now - this.lastZombieTime < minDelay) return;

    if (this.zombieAudios.length > 0) {
      this.lastZombieTime = now;
      const randIdx = Math.floor(Math.random() * this.zombieAudios.length);
      const audio = this.zombieAudios[randIdx];
      try {
        audio.currentTime = 0;
        audio.play().catch(e => {});
      } catch (err) {}
    }
  }

  play(type) {
    if (!this.sfxOn) return;

    try {
      this.init();

      // Custom real MP3 Audio sound effect override for firing
      if (type === 'fire') {
        if (this.gunshotPool.length > 0) {
          const audio = this.gunshotPool[this.gunshotPoolIndex];
          try {
            audio.currentTime = 0;
            audio.play().catch(e => {});
          } catch (err) {}
          this.gunshotPoolIndex = (this.gunshotPoolIndex + 1) % this.gunshotPool.length;
          return;
        }
      }

      // Legacy electronic synthesizer beeps are removed and routed to 4-case voice announcer
      const beepToVoiceAction = {
        'health': 'health',
        'health_small': 'health',
        'health_medium': 'health',
        'health_mega': 'health',
        'armor': 'armor',
        'armor_green': 'armor',
        'armor_yellow': 'armor',
        'armor_red': 'armor',
        'armor_heavy': 'armor',
        'ammo': 'ammo',
        'powerup': 'powerup',
        'powerup_quad': 'powerup',
        'powerup_haste': 'powerup',
        'powerup_regen': 'powerup',
        'teleport': 'teleport',
        'elevator': 'elevator',
        'damage': 'damage',
        'hit': 'damage',
        'pickup': 'ammo',
        'kill_major': 'kill'
      };

      if (beepToVoiceAction[type]) {
        if (window.app && window.app.speechAnnouncer) {
          window.app.speechAnnouncer.triggerActionVoice(beepToVoiceAction[type]);
        }
        return; // Eliminates legacy synthesizer beeps completely!
      }

      if (!this.ctx) return;
      const t = this.ctx.currentTime;

      if (type === 'health' || type === 'health_small' || type === 'health_medium') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, t);
        osc.frequency.exponentialRampToValueAtTime(880, t + 0.15);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      } else if (type === 'health_mega') {
        [440, 554, 659, 880, 1108].forEach((freq, i) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t + i * 0.05);
          gain.gain.setValueAtTime(0.22, t + i * 0.05);
          gain.gain.exponentialRampToValueAtTime(0.01, t + i * 0.05 + 0.28);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t + i * 0.05);
          osc.stop(t + i * 0.05 + 0.28);
        });
      } else if (type === 'armor' || type === 'armor_green' || type === 'armor_yellow' || type === 'armor_red' || type === 'armor_heavy') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(660, t + 0.18);
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.22);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.22);
      } else if (type === 'ammo') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.setValueAtTime(780, t + 0.06);
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.18);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
      } else if (type === 'powerup' || type === 'powerup_quad' || type === 'powerup_haste' || type === 'powerup_regen') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, t);
        osc.frequency.exponentialRampToValueAtTime(1280, t + 0.35);
        gain.gain.setValueAtTime(0.3, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.45);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.45);
      } else if (type === 'teleport') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, t);
        osc.frequency.exponentialRampToValueAtTime(1800, t + 0.18);
        osc.frequency.exponentialRampToValueAtTime(400, t + 0.35);
        gain.gain.setValueAtTime(0.35, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.38);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.38);
      } else if (type === 'elevator') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.linearRampToValueAtTime(440, t + 0.12);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.22);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.22);
      } else if (type === 'announcer_gong') {
        // Deep fantasy mystic temple gong for speech announcer intro
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(110, t);
        osc1.frequency.exponentialRampToValueAtTime(73.42, t + 0.8);
        osc2.frequency.setValueAtTime(220, t);
        osc2.frequency.exponentialRampToValueAtTime(146.8, t + 0.8);
        gain.gain.setValueAtTime(0.35, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.ctx.destination);
        osc1.start(t);
        osc2.start(t);
        osc1.stop(t + 0.85);
        osc2.stop(t + 0.85);
      } else if (type === 'announcer_chime') {
        // Crystalline ethereal arpeggio chord (C5 - E5 - G5)
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          const tOffset = t + idx * 0.07;
          osc.frequency.setValueAtTime(freq, tOffset);
          gain.gain.setValueAtTime(0.18, tOffset);
          gain.gain.exponentialRampToValueAtTime(0.001, tOffset + 0.4);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(tOffset);
          osc.stop(tOffset + 0.4);
        });
      }
    } catch(e) {}
  }
}

// Cross-Platform Web Speech API Announcer & Dynamic Voice Studio
