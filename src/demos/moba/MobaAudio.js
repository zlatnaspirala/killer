/** MOBA Combat Sound Synthesizer, Zombie Voices & Music Playlist */


export class MobaAudioExtension {
  setMasterMusicVolume(vol) {
    const v = Math.max(0.0, Math.min(1.0, vol));
    this.masterMusicVolume = v;
    if (this.synth) {
      this.synth.setMusicVolume(v);
    }
    if (this.mobaAudioElement) {
      this.mobaAudioElement.volume = v;
    }
  }

  mobaToggleEffects() {
    this.mobaEffectsEnabled = !this.mobaEffectsEnabled;
    
    const lobbyLabel = document.getElementById('moba-effects-status-txt');
    if (lobbyLabel) {
      lobbyLabel.textContent = this.mobaEffectsEnabled ? 'ON' : 'OFF';
    }
    const gameLabel = document.getElementById('moba-game-effects-status-txt');
    if (gameLabel) {
      gameLabel.textContent = this.mobaEffectsEnabled ? 'ON' : 'OFF';
    }

    const lobbyBtn = document.getElementById('moba-btn-toggle-effects');
    if (lobbyBtn) {
      if (this.mobaEffectsEnabled) {
        lobbyBtn.className = "bg-amber-600/80 hover:bg-amber-500 border border-amber-400/40 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[10px] sm:text-xs font-bold text-white transition-all cursor-pointer flex items-center space-x-1";
      } else {
        lobbyBtn.className = "bg-slate-700/80 hover:bg-slate-600 border border-slate-500/40 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[10px] sm:text-xs font-bold text-slate-300 transition-all cursor-pointer flex items-center space-x-1";
      }
    }
    const gameBtn = document.getElementById('moba-game-btn-toggle-effects');
    if (gameBtn) {
      if (this.mobaEffectsEnabled) {
        gameBtn.className = "bg-black/60 hover:bg-black/80 border border-amber-500/50 px-2.5 py-1 rounded-xl text-[10px] sm:text-xs font-bold text-amber-400 transition-all cursor-pointer flex items-center space-x-1.5 shadow-lg";
      } else {
        gameBtn.className = "bg-black/60 hover:bg-black/80 border border-white/20 px-2.5 py-1 rounded-xl text-[10px] sm:text-xs font-bold text-slate-400 transition-all cursor-pointer flex items-center space-x-1.5 shadow-lg";
      }
    }

    this.mobaPlaySound('select');
  }


  initMobaMusic() {
    if (this._mobaMusicInitialized) return;
    this._mobaMusicInitialized = true;

    this.mobaMusicEnabled = true;
    this.mobaPlaylist = [
      'assets/audio/rpg/music.mp3',
      'assets/audio/rpg/wizard-rider.mp3'
    ];
    this.mobaCurrentTrackIndex = 0;
    this.mobaCurrentTrackPlayCount = 0;
    this.mobaAudioElement = null;

    const startMusicOnInteraction = () => {
      if (!this.mobaMusicEnabled) return;
      this.mobaPlayNextTrack();
      
      // Clean up all interaction listeners
      ['click', 'touchstart', 'mousedown', 'pointerdown'].forEach(evt => {
        document.removeEventListener(evt, startMusicOnInteraction);
      });
    };
    
    ['click', 'touchstart', 'mousedown', 'pointerdown'].forEach(evt => {
      document.addEventListener(evt, startMusicOnInteraction);
    });
  }

  mobaPlayNextTrack() {
    if (!this.mobaMusicEnabled) {
      if (this.mobaAudioElement) {
        this.mobaAudioElement.pause();
      }
      return;
    }

    const trackUrl = this.mobaPlaylist[this.mobaCurrentTrackIndex];
    const targetVol = this.masterMusicVolume !== undefined ? this.masterMusicVolume : 0.45;

    if (!this.mobaAudioElement) {
      this.mobaAudioElement = new Audio();
      this.mobaAudioElement.volume = targetVol;
      
      this.mobaAudioElement.addEventListener('ended', () => {
        this.mobaCurrentTrackPlayCount++;
        if (this.mobaCurrentTrackPlayCount < 3) {
          this.mobaAudioElement.currentTime = 0;
          this.mobaAudioElement.volume = this.masterMusicVolume !== undefined ? this.masterMusicVolume : 0.45;
          this.mobaAudioElement.play().catch(err => console.log("Music play failed:", err));
        } else {
          this.mobaCurrentTrackPlayCount = 0;
          this.mobaCurrentTrackIndex = (this.mobaCurrentTrackIndex + 1) % this.mobaPlaylist.length;
          this.mobaPlayNextTrack();
        }
      });
    }

    this.mobaAudioElement.volume = targetVol;
    this.mobaAudioElement.src = trackUrl;
    this.mobaAudioElement.load();
    this.mobaAudioElement.play()
      .then(() => {
        console.log(`Now playing: ${trackUrl} (Repeat ${this.mobaCurrentTrackPlayCount + 1}/3)`);
      })
      .catch(err => {
        console.log("Audio play deferred or blocked by browser policies:", err);
      });
  }

  mobaToggleMusic() {
    this.mobaMusicEnabled = !this.mobaMusicEnabled;
    
    const lobbyLabel = document.getElementById('moba-music-status-txt');
    if (lobbyLabel) {
      lobbyLabel.textContent = this.mobaMusicEnabled ? 'ON' : 'OFF';
    }
    const gameLabel = document.getElementById('moba-game-music-status-txt');
    if (gameLabel) {
      gameLabel.textContent = this.mobaMusicEnabled ? 'ON' : 'OFF';
    }

    const lobbyBtn = document.getElementById('moba-btn-toggle-music');
    if (lobbyBtn) {
      if (this.mobaMusicEnabled) {
        lobbyBtn.className = "bg-amber-600/80 hover:bg-amber-500 border border-amber-400/40 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[10px] sm:text-xs font-bold text-white transition-all cursor-pointer flex items-center space-x-1";
      } else {
        lobbyBtn.className = "bg-slate-700/80 hover:bg-slate-600 border border-slate-500/40 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[10px] sm:text-xs font-bold text-slate-300 transition-all cursor-pointer flex items-center space-x-1";
      }
    }
    const gameBtn = document.getElementById('moba-game-btn-toggle-music');
    if (gameBtn) {
      if (this.mobaMusicEnabled) {
        gameBtn.className = "bg-black/60 hover:bg-black/80 border border-amber-500/50 px-2.5 py-1 rounded-xl text-[10px] sm:text-xs font-bold text-amber-400 transition-all cursor-pointer flex items-center space-x-1.5 shadow-lg";
      } else {
        gameBtn.className = "bg-black/60 hover:bg-black/80 border border-white/20 px-2.5 py-1 rounded-xl text-[10px] sm:text-xs font-bold text-slate-400 transition-all cursor-pointer flex items-center space-x-1.5 shadow-lg";
      }
    }

    if (this.mobaMusicEnabled) {
      if (this.mobaAudioElement) {
        this.mobaAudioElement.play().catch(err => console.log("Music resume failed:", err));
      } else {
        this.mobaPlayNextTrack();
      }
    } else {
      if (this.mobaAudioElement) {
        this.mobaAudioElement.pause();
      }
    }
  }


  mobaPlaySound(type) {
    if (this.mobaEffectsEnabled === false) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._mobaAudioCtx || this._mobaAudioCtx.state === 'closed') {
        this._mobaAudioCtx = new AudioCtx();
      }
      const ctx = this._mobaAudioCtx;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      // Scale factor to make effects quieter and pleasant
      const sfxVol = 0.28;

      if (type === 'select') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.12 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === 'confirm') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(600, ctx.currentTime);
        osc.frequency.setValueAtTime(1200, ctx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.15 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      } else if (type === 'attack') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(600, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.12 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } else if (type === 'hit') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.2 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === 'kill') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(554.37, ctx.currentTime + 0.1);
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.2);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.25 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
      } else if (type === 'spell') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.4);
        gain.gain.setValueAtTime(0.08 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } else if (type === 'ping') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(980, ctx.currentTime);
        gain.gain.setValueAtTime(0.1 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.08);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);
      } else if (type === 'victory') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.12); // E5
        osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.24); // G5
        osc.frequency.setValueAtTime(1046.50, ctx.currentTime + 0.36); // C6
        gain.gain.setValueAtTime(0.2 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
      } else if (type === 'back') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(380, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(220, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.15 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === 'freeze') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1400, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.35);
        gain.gain.setValueAtTime(0.2 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.35);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      } else if (type === 'fire') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(450, ctx.currentTime + 0.15);
        osc.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.45);
        gain.gain.setValueAtTime(0.22 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.45);
        osc.start();
        osc.stop(ctx.currentTime + 0.45);
      } else if (type === 'explosion') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.65);
        gain.gain.setValueAtTime(0.35 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.65);
        osc.start();
        osc.stop(ctx.currentTime + 0.65);
      } else if (type === 'magic') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.18 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      } else if (type === 'teleport') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(950, ctx.currentTime + 0.12);
        osc.frequency.exponentialRampToValueAtTime(160, ctx.currentTime + 0.28);
        gain.gain.setValueAtTime(0.2 * sfxVol, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.28);
        osc.start();
        osc.stop(ctx.currentTime + 0.28);
      } else if (type === 'raven_caw') {
        // Throat resonance & harsh downward formant for realistic gothic raven caw
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(320, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(260, ctx.currentTime + 0.14);
        osc.frequency.linearRampToValueAtTime(210, ctx.currentTime + 0.35);
        gain.gain.setValueAtTime(0.09 * sfxVol, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
        osc.start();
        osc.stop(ctx.currentTime + 0.38);
      }
    } catch (err) {
      // Audio context block by browser gesture
    }
  }

  initMobaZombieAudio() {
    if (this._zombieAudioInitialized) return;
    this._zombieAudioInitialized = true;
    this._zombieAudioPool = {
      damage: [],
      dead: []
    };
    this._lastZombieSoundTime = {
      damage: 0,
      dead: 0
    };

    // Damage pool: zombie-1.mp3 to zombie-12.mp3
    for (let i = 1; i <= 12; i++) {
      try {
        const aud = new Audio(`assets/audio/zombie/zombie-${i}.mp3`);
        aud.preload = 'auto';
        this._zombieAudioPool.damage.push(aud);
      } catch (e) {}
    }

    // Death pool: zombie-13.mp3 to zombie-24.mp3
    for (let i = 13; i <= 24; i++) {
      try {
        const aud = new Audio(`assets/audio/zombie/zombie-${i}.mp3`);
        aud.preload = 'auto';
        this._zombieAudioPool.dead.push(aud);
      } catch (e) {}
    }
  }

  playMobaZombieVoice(type = 'damage', isPlayer = false) {
    try {
      if (!this._zombieAudioInitialized) {
        this.initMobaZombieAudio();
      }
      const now = performance.now();
      const minInterval = (type === 'damage') ? 120 : 220;
      if (now - (this._lastZombieSoundTime[type] || 0) < minInterval) {
        return;
      }
      this._lastZombieSoundTime[type] = now;

      const pool = this._zombieAudioPool && this._zombieAudioPool[type];
      if (!pool || pool.length === 0) return;

      const randIdx = Math.floor(Math.random() * pool.length);
      const originalAudio = pool[randIdx];
      if (!originalAudio) return;

      // Clone audio element for simultaneous polyphonic audio playback
      const sound = originalAudio.cloneNode();
      sound.volume = isPlayer ? 0.65 : 0.40;
      // Slight pitch variation for acoustic diversity
      sound.playbackRate = 0.92 + Math.random() * 0.22;
      const playPromise = sound.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Handled if browser gesture not yet initiated
        });
      }
    } catch (err) {
      // Audio playback safety
    }
  }

}

export function registerMobaAudio(EngineApp) {
  for (const key of Object.getOwnPropertyNames(MobaAudioExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(MobaAudioExtension.prototype, key)
      );
    }
  }
}
