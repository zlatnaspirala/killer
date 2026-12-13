import { normalizeDemoId } from "../core/DemoRegistry.js";

export const VOICE_PROFILES = {
  narrator: {
    profileId: "profile_1",
    name: "Fantasy Narrator",
    voiceName: "System Default",
    lang: "en-US",
    pitch: 0.75,
    rate: 0.90,
    volume: 1.0,
    introChime: true,
    chimeType: "announcer_gong",
    chimeDelayMs: 150
  },
  combatAnnouncer: {
    profileId: "profile_2",
    name: "Arena Combat",
    voiceName: "System Default",
    lang: "en-US",
    pitch: 1.15,
    rate: 1.15,
    volume: 1.0,
    introChime: false,
    chimeType: "announcer_chime",
    chimeDelayMs: 0
  }
};

export class WebSpeechAnnouncer {
  constructor(game) {
    this.game = game;
    this.isSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    this.synth = this.isSupported ? window.speechSynthesis : null;
    this.voices = [];
    this.activeProfileId = 1; // 1: Fantasy Narrator, 2: Arena Combat
    this.activeUtterance = null;
    this.telemetryTimer = null;
    this.spokenStartTime = 0;
    this.isPaused = false;
    this.voiceFilterLang = 'en';
    this.voiceFilterSearch = '';
    this.keepAliveInterval = null;
    this.killCount = 0;
    this.lastKillTime = 0;

    // Dual Voice Profiles (Voice 1: Fantasy Lore, Voice 2: Arena Combat)
    this.profiles = {
      1: {
        id: 1,
        name: "Fantasy Narrator",
        voiceURI: "",
        voiceName: "",
        lang: "en-US",
        pitch: 0.75,
        rate: 0.90,
        volume: 1.0,
        introChime: true,
        chimeType: "announcer_gong",
        chimeDelay: 150
      },
      2: {
        id: 2,
        name: "Arena Combat",
        voiceURI: "",
        voiceName: "",
        lang: "en-US",
        pitch: 1.15,
        rate: 1.15,
        volume: 1.0,
        introChime: false,
        chimeType: "announcer_chime",
        chimeDelay: 0
      }
    };

    this.settings = {
      enabled: true,
      announceKills: true,
      announceStart: true,
      announceElevators: true,
      announcePowerups: true
    };

    // Default 4 cases of spoken words for each single in-game action
    this.defaultActionVoiceCases = {
      move: [
        "ok lets go",
        "I smell fight",
        "time for hero",
        "advancing into battle"
      ],
      jump: [
        "Heads up!",
        "Leap of faith!",
        "To the skies!",
        "Airborne!"
      ],
      attack: [
        "Take that!",
        "Eat plasma!",
        "Target locked!",
        "Fire in the hole!"
      ],
      damage: [
        "Ouch, direct hit!",
        "Armor breached!",
        "I'm hit!",
        "They will pay for that!"
      ],
      health: [
        "Vitality restored!",
        "I feel the healing light!",
        "Health replenished!",
        "Recharged and ready!"
      ],
      armor: [
        "Shields fortified!",
        "Battle armor locked!",
        "Plates reinforced!",
        "Defense maximized!"
      ],
      ammo: [
        "Loaded and lethal!",
        "Locked and stocked!",
        "Fresh rounds ready!",
        "More ammunition acquired!"
      ],
      powerup: [
        "Godlike power surges!",
        "Power overwhelming!",
        "Unlimited wrath!",
        "Feel the unstoppable surge!"
      ],
      teleport: [
        "Phase shifting!",
        "Into the rift!",
        "Warp complete!",
        "Through the void!"
      ],
      kill: [
        "Enemy eliminated!",
        "Down you go!",
        "Target obliterated!",
        "Another one bites the dust!"
      ],
      elevator: [
        "Elevator platform rising!",
        "Going up to the arena!",
        "Ascending to the heights!",
        "Platform in motion!"
      ],
      matchStart: [
        "Welcome to the Forest of Hollow Blood!",
        "The arena awaits your wrath!",
        "Prepare for glorious combat!",
        "Enter the battlefield and conquer!"
      ],
      hero_Arissa: [
        "Arissa, Bowmaster! Swift as the wind, deadly from afar.",
        "My arrows never miss their mark!",
        "I strike from the shadows before they even hear the bowstring.",
        "Arissa chosen! Ready to rain death upon our enemies."
      ],
      hero_Bot: [
        "Tactical Android Bot initialized. Defensive protocols engaged.",
        "Shields active. Heavy armor integrity at maximum.",
        "Tactical analysis complete: victory probability ninety-nine percent.",
        "Bot selected! Frontline bastion ready for combat."
      ],
      hero_Erika: [
        "Erika, the Sorceress! Elements bend to my command.",
        "Behold the fury of arcane sorcery!",
        "Spells woven and mana surging through my veins.",
        "Erika selected! Let the battlefield burn with mystic fire."
      ],
      hero_Monster: [
        "Colossus Monster awoken! None can stand against my fury!",
        "Crush them! Tear them apart!",
        "Raw power, unstoppable chaos!",
        "Monster selected! Heavy brute force unleashed upon the arena!"
      ],
      hero_Skeletonz: [
        "Skeletonz risen! My twin blades thirst for souls.",
        "Death walks silently in the hollow forest.",
        "Swift gladiator strikes from the dark!",
        "Skeletonz chosen! They will feel the chill of the grave."
      ],
      'hero_Woman Mobile': [
        "Woman Mobile, Savage Skirmisher! Ready for the hunt!",
        "Speed is lethal! Slash through their defenses!",
        "Agility and blade in deadly harmony.",
        "Woman Mobile chosen! Charge into the fray without fear!"
      ],
      lockHero: [
        "Champion locked in! Prepare for glorious combat!",
        "Hero confirmed! Enter the Forest of Hollow Blood!",
        "Your champion stands ready! To the battlefield!",
        "Lock-in confirmed! Victory awaits in the arena!"
      ],
      spell: [
        "Feel the power of my ability!",
        "Special attack engaged!",
        "Unleashing devastation!",
        "Taste true arcane wrath!"
      ]
    };

    this.actionVoiceCases = JSON.parse(JSON.stringify(this.defaultActionVoiceCases));

    this.actionCooldowns = {
      move: 3500,
      jump: 2500,
      attack: 2000,
      spell: 2000,
      damage: 1800,
      health: 1200,
      armor: 1200,
      ammo: 1500,
      powerup: 0,
      teleport: 1500,
      kill: 0,
      elevator: 3000,
      matchStart: 0,
      hero_Arissa: 400,
      hero_Bot: 400,
      hero_Erika: 400,
      hero_Monster: 400,
      hero_Skeletonz: 400,
      'hero_Woman Mobile': 400,
      lockHero: 0
    };
    this.lastActionVoiceTimes = {};

    this.loadFromStorage();
    this.initVoices();
  }

  loadFromStorage() {
    try {
      const stored = localStorage.getItem('killer_speech_announcer_profiles');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed[1]) this.profiles[1] = { ...this.profiles[1], ...parsed[1] };
        if (parsed[2]) this.profiles[2] = { ...this.profiles[2], ...parsed[2] };
      }
      const storedSettings = localStorage.getItem('killer_speech_announcer_settings');
      if (storedSettings) {
        this.settings = { ...this.settings, ...JSON.parse(storedSettings) };
      }
      const storedActions = localStorage.getItem('killer_action_voice_cases');
      if (storedActions) {
        this.actionVoiceCases = { ...this.defaultActionVoiceCases, ...JSON.parse(storedActions) };
      }
    } catch(e) {}
  }

  saveToStorage() {
    try {
      localStorage.setItem('killer_speech_announcer_profiles', JSON.stringify(this.profiles));
      localStorage.setItem('killer_speech_announcer_settings', JSON.stringify(this.settings));
      localStorage.setItem('killer_action_voice_cases', JSON.stringify(this.actionVoiceCases));
    } catch(e) {}
  }

  initVoices() {
    if (!this.isSupported) return;

    // Global user-interaction unlocker to ensure browser autoplay policy permits TTS audio output
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const unlockSpeech = () => {
        try {
          if (window.speechSynthesis && window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch(e) {}
      };
      ['click', 'pointerdown', 'keydown', 'touchstart'].forEach(evt => {
        window.addEventListener(evt, unlockSpeech, { passive: true });
      });
    }

    const fetchVoices = () => {
      const list = this.synth.getVoices() || [];
      if (list && list.length > 0) {
        this.voices = list;
        this.updateVoiceDropdown();
        this.updateVoiceConfigSnippet();
      }
    };

    fetchVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        fetchVoices();
      };
    }
    setTimeout(fetchVoices, 250);
    setTimeout(fetchVoices, 1000);
    setTimeout(fetchVoices, 2500);
  }

  getFilteredVoices() {
    if (!this.voices || this.voices.length === 0) return [];
    return this.voices.filter(v => {
      if (this.voiceFilterLang === 'en') {
        if (!v.lang.toLowerCase().startsWith('en')) return false;
      } else if (this.voiceFilterLang === 'local') {
        if (!v.localService) return false;
      }
      if (this.voiceFilterSearch) {
        const q = this.voiceFilterSearch.toLowerCase();
        if (!v.name.toLowerCase().includes(q) && !v.lang.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }

  updateVoiceDropdown() {
    const select = document.getElementById('voice-select');
    const infoPill = document.getElementById('voice-count-info');
    const typeInfo = document.getElementById('voice-type-info');
    if (!select) return;

    const currentProfile = this.profiles[this.activeProfileId];
    const filtered = this.getFilteredVoices();

    select.innerHTML = '';

    if (filtered.length === 0) {
      const opt = document.createElement('option');
      opt.value = "";
      opt.textContent = this.voices.length > 0 ? "No voices match current filter" : "Default System Voice (Loading...)";
      select.appendChild(opt);
    } else {
      filtered.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.voiceURI || v.name;
        const tag = v.localService ? "[Offline]" : "[Cloud]";
        opt.textContent = `${v.name} (${v.lang}) ${tag}`;
        if (currentProfile && (v.voiceURI === currentProfile.voiceURI || v.name === currentProfile.voiceName)) {
          opt.selected = true;
        }
        select.appendChild(opt);
      });
    }

    if (infoPill) {
      infoPill.textContent = `${filtered.length} of ${this.voices.length} voices visible`;
    }
    if (typeInfo) {
      const selectedVoice = this.getSelectedVoice();
      if (selectedVoice) {
        typeInfo.textContent = selectedVoice.localService ? "✓ Local / Zero Latency" : "☁ High Quality Natural";
      } else {
        typeInfo.textContent = "Default OS Synthesizer";
      }
    }
  }

  getSelectedVoice() {
    const select = document.getElementById('voice-select');
    const uri = select ? select.value : (this.profiles[this.activeProfileId]?.voiceURI || "");
    if (!uri && this.voices.length > 0) return this.voices[0];
    return this.voices.find(v => v.voiceURI === uri || v.name === uri) || this.voices[0] || null;
  }

  loadProfile(id) {
    if (!this.profiles[id]) return;
    this.activeProfileId = id;

    // Update profile button states
    const btn1 = document.getElementById('btn-load-profile-1');
    const btn2 = document.getElementById('btn-load-profile-2');
    if (btn1) {
      btn1.style.background = id === 1 ? '#0284c7' : 'rgba(15,23,42,0.8)';
      btn1.style.borderColor = id === 1 ? '#38bdf8' : 'rgba(255,255,255,0.15)';
      btn1.style.color = id === 1 ? '#fff' : '#cbd5e1';
    }
    if (btn2) {
      btn2.style.background = id === 2 ? '#0284c7' : 'rgba(15,23,42,0.8)';
      btn2.style.borderColor = id === 2 ? '#38bdf8' : 'rgba(255,255,255,0.15)';
      btn2.style.color = id === 2 ? '#fff' : '#cbd5e1';
    }

    const p = this.profiles[id];

    // Update voice select
    this.updateVoiceDropdown();
    const select = document.getElementById('voice-select');
    if (select && p.voiceURI) {
      select.value = p.voiceURI;
    }

    // Update inputs
    const langInput = document.getElementById('voice-lang-override');
    if (langInput) langInput.value = p.lang || "en-US";

    const sPitch = document.getElementById('slider-voice-pitch');
    const nPitch = document.getElementById('num-voice-pitch');
    const vPitch = document.getElementById('val-voice-pitch');
    if (sPitch) sPitch.value = p.pitch;
    if (nPitch) nPitch.value = p.pitch;
    if (vPitch) vPitch.textContent = Number(p.pitch).toFixed(2);

    const sRate = document.getElementById('slider-voice-rate');
    const nRate = document.getElementById('num-voice-rate');
    const vRate = document.getElementById('val-voice-rate');
    if (sRate) sRate.value = p.rate;
    if (nRate) nRate.value = p.rate;
    if (vRate) vRate.textContent = Number(p.rate).toFixed(2);

    const sVol = document.getElementById('slider-voice-volume');
    const nVol = document.getElementById('num-voice-volume');
    const vVol = document.getElementById('val-voice-volume');
    if (sVol) sVol.value = p.volume;
    if (nVol) nVol.value = p.volume;
    if (vVol) vVol.textContent = Number(p.volume).toFixed(2);

    const chkChime = document.getElementById('chk-voice-chime');
    if (chkChime) chkChime.checked = !!p.introChime;

    const selChimeType = document.getElementById('select-voice-chime-type');
    if (selChimeType && p.chimeType) selChimeType.value = p.chimeType;

    const selChimeDelay = document.getElementById('select-voice-chime-delay');
    if (selChimeDelay && p.chimeDelay !== undefined) selChimeDelay.value = p.chimeDelay;

    this.logTelemetry(`Loaded Voice Profile ${id}: "${p.name}" (Pitch: ${p.pitch}, Rate: ${p.rate})`);
    this.updateVoiceConfigSnippet();
  }

  saveActiveProfile() {
    const id = this.activeProfileId;
    const voice = this.getSelectedVoice();
    const langInput = document.getElementById('voice-lang-override');
    const sPitch = document.getElementById('slider-voice-pitch');
    const sRate = document.getElementById('slider-voice-rate');
    const sVol = document.getElementById('slider-voice-volume');
    const chkChime = document.getElementById('chk-voice-chime');
    const selChimeType = document.getElementById('select-voice-chime-type');
    const selChimeDelay = document.getElementById('select-voice-chime-delay');

    this.profiles[id] = {
      ...this.profiles[id],
      voiceURI: voice ? voice.voiceURI : "",
      voiceName: voice ? voice.name : "System Default",
      lang: langInput ? langInput.value.trim() : (voice ? voice.lang : "en-US"),
      pitch: sPitch ? parseFloat(sPitch.value) : 1.0,
      rate: sRate ? parseFloat(sRate.value) : 1.0,
      volume: sVol ? parseFloat(sVol.value) : 1.0,
      introChime: chkChime ? chkChime.checked : false,
      chimeType: selChimeType ? selChimeType.value : "announcer_gong",
      chimeDelay: selChimeDelay ? parseInt(selChimeDelay.value, 10) : 0
    };

    this.saveToStorage();
    this.logTelemetry(`✓ Saved settings to Profile ${id} (${this.profiles[id].name})!`);
    this.updateVoiceConfigSnippet();

    if (this.game && this.game.showPickupToast) {
      this.game.showPickupToast("Voice Profile Saved", `Updated Profile ${id}: ${this.profiles[id].name}`, "powerup");
    }
  }

  resetDefaults() {
    const id = this.activeProfileId;
    if (id === 1) {
      this.profiles[1] = {
        id: 1,
        name: "Fantasy Narrator",
        voiceURI: "",
        voiceName: "",
        lang: "en-US",
        pitch: 0.75,
        rate: 0.90,
        volume: 1.0,
        introChime: true,
        chimeType: "announcer_gong",
        chimeDelay: 150
      };
    } else {
      this.profiles[2] = {
        id: 2,
        name: "Arena Combat",
        voiceURI: "",
        voiceName: "",
        lang: "en-US",
        pitch: 1.15,
        rate: 1.15,
        volume: 1.0,
        introChime: false,
        chimeType: "announcer_chime",
        chimeDelay: 0
      };
    }
    this.loadProfile(id);
    this.saveToStorage();
    this.logTelemetry(`Reset Profile ${id} to factory defaults.`);
  }

  setTelemetryStatus(status, text) {
    const pill = document.getElementById('speech-live-status-pill');
    const label = document.getElementById('speech-status-text');
    if (!pill || !label) return;

    label.textContent = text || `Status: ${status}`;
    if (status === 'SPEAKING') {
      pill.style.background = 'rgba(34,197,94,0.2)';
      pill.style.borderColor = 'rgba(34,197,94,0.4)';
      pill.style.color = '#4ade80';
    } else if (status === 'PAUSED') {
      pill.style.background = 'rgba(234,179,8,0.2)';
      pill.style.borderColor = 'rgba(234,179,8,0.4)';
      pill.style.color = '#fde047';
    } else if (status === 'ERROR') {
      pill.style.background = 'rgba(239,68,68,0.2)';
      pill.style.borderColor = 'rgba(239,68,68,0.4)';
      pill.style.color = '#f87171';
    } else {
      pill.style.background = 'rgba(100,116,139,0.2)';
      pill.style.borderColor = 'rgba(100,116,139,0.4)';
      pill.style.color = '#94a3b8';
    }
  }

  logTelemetry(msg) {
    const logBox = document.getElementById('speech-telemetry-log');
    if (!logBox) return;
    const time = new Date().toLocaleTimeString();
    logBox.innerHTML = `[${time}] ${msg}<br>` + logBox.innerHTML;
  }

  speak(text, options = {}) {
    if (!this.isSupported) {
      this.setTelemetryStatus('ERROR', 'Web Speech API Not Supported');
      return;
    }

    if (!text || text.trim() === '') return;

    // Fallback/profile resolution
    const profileId = options.profileId || this.activeProfileId;
    const p = this.profiles[profileId] || this.profiles[1];

    const voice = options.voice || this.getSelectedVoice();
    const pitch = options.pitch !== undefined ? options.pitch : (document.getElementById('slider-voice-pitch') ? parseFloat(document.getElementById('slider-voice-pitch').value) : p.pitch);
    const rate = options.rate !== undefined ? options.rate : (document.getElementById('slider-voice-rate') ? parseFloat(document.getElementById('slider-voice-rate').value) : p.rate);
    const volume = options.volume !== undefined ? options.volume : (document.getElementById('slider-voice-volume') ? parseFloat(document.getElementById('slider-voice-volume').value) : p.volume);
    const lang = options.lang || (document.getElementById('voice-lang-override') ? document.getElementById('voice-lang-override').value.trim() : p.lang) || "en-US";
    const playChime = options.introChime !== undefined ? options.introChime : (document.getElementById('chk-voice-chime') ? document.getElementById('chk-voice-chime').checked : p.introChime);
    const chimeType = options.chimeType || (document.getElementById('select-voice-chime-type') ? document.getElementById('select-voice-chime-type').value : p.chimeType) || "announcer_gong";
    const chimeDelay = options.chimeDelay !== undefined ? options.chimeDelay : (document.getElementById('select-voice-chime-delay') ? parseInt(document.getElementById('select-voice-chime-delay').value, 10) : p.chimeDelay) || 0;

    // Cancel active speech to prevent overlap or queue stalling
    const executeSpeech = () => {
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        if (voice && typeof voice === 'object' && voice.voiceURI) {
          utterance.voice = voice;
        }
        utterance.pitch = Math.max(0.0, Math.min(2.0, pitch));
        utterance.rate = Math.max(0.1, Math.min(3.0, rate));
        utterance.volume = Math.max(0.0, Math.min(1.0, volume));
        utterance.lang = lang || "en-US";

        this.activeUtterance = utterance;
        this.spokenStartTime = performance.now();
        this.isPaused = false;

        // UI Telemetry bindings
        utterance.onstart = () => {
          this.setTelemetryStatus('SPEAKING', 'Status: Speaking...');
          const activeVoiceName = (utterance.voice && utterance.voice.name) ? utterance.voice.name : "System Default";
          const voiceBadge = document.getElementById('speech-telemetry-voice');
          if (voiceBadge) voiceBadge.textContent = `${activeVoiceName} (${utterance.lang})`;

          if (this.telemetryTimer) clearInterval(this.telemetryTimer);
          this.telemetryTimer = setInterval(() => {
            if (this.spokenStartTime) {
              const elapsed = ((performance.now() - this.spokenStartTime) / 1000).toFixed(2);
              const timeEl = document.getElementById('speech-telemetry-time');
              if (timeEl) timeEl.textContent = `Elapsed: ${elapsed}s`;
            }
          }, 60);

          this.logTelemetry(`▶ Speaking: "${text.substring(0, 42)}${text.length > 42 ? '...' : ''}"`);
        };

        utterance.onboundary = (e) => {
          const boundaryEl = document.getElementById('speech-telemetry-boundary');
          if (boundaryEl && text) {
            const charIdx = e.charIndex || 0;
            const sub = text.substring(charIdx);
            const word = sub.split(/\s+/)[0] || '';
            boundaryEl.textContent = `Word: "${word}" (Char: ${charIdx})`;
          }
        };

        utterance.onpause = () => {
          this.isPaused = true;
          this.setTelemetryStatus('PAUSED', 'Status: Paused');
        };

        utterance.onresume = () => {
          this.isPaused = false;
          this.setTelemetryStatus('SPEAKING', 'Status: Speaking...');
        };

        utterance.onend = () => {
          const elapsed = ((performance.now() - this.spokenStartTime) / 1000).toFixed(2);
          if (this.telemetryTimer) clearInterval(this.telemetryTimer);
          this.setTelemetryStatus('IDLE', 'Status: Finished');
          this.logTelemetry(`✓ Speech completed in ${elapsed}s`);
          this.activeUtterance = null;
        };

        utterance.onerror = (e) => {
          if (this.telemetryTimer) clearInterval(this.telemetryTimer);
          if (e.error === 'interrupted' || e.error === 'canceled') {
            this.setTelemetryStatus('IDLE', 'Status: Idle');
          } else {
            this.setTelemetryStatus('ERROR', `Error: ${e.error || 'Speech failed'}`);
            this.logTelemetry(`❌ Speech error: ${e.error || 'Unknown error'}`);
          }
          this.activeUtterance = null;
        };

        // Workaround for Chrome long-utterance freeze bug
        if (this.keepAliveInterval) clearInterval(this.keepAliveInterval);
        this.keepAliveInterval = setInterval(() => {
          if (this.synth.speaking && !this.synth.paused) {
            this.synth.pause();
            this.synth.resume();
          } else {
            clearInterval(this.keepAliveInterval);
          }
        }, 12000);

        if (this.synth.paused) {
          this.synth.resume();
        }
        this.synth.speak(utterance);
      } catch(err) {
        console.warn("Speech synthesis trigger failed: ", err);
        this.setTelemetryStatus('ERROR', 'Exception occurred');
      }
    };

    const doSpeak = () => {
      if (playChime && this.game && this.game.synth) {
        this.game.synth.init();
        this.game.synth.play(chimeType);
        if (chimeDelay > 0) {
          setTimeout(executeSpeech, chimeDelay);
        } else {
          executeSpeech();
        }
      } else {
        executeSpeech();
      }
    };

    if (this.synth.speaking || this.synth.pending) {
      this.synth.cancel();
      // Tick delay allows Chrome to flush the cancelled utterance
      setTimeout(doSpeak, 40);
    } else {
      doSpeak();
    }
  }

  pause() {
    if (!this.synth) return;
    if (this.synth.speaking && !this.synth.paused) {
      this.synth.pause();
      this.setTelemetryStatus('PAUSED', 'Status: Paused');
      this.logTelemetry("⏸ Speech paused.");
    }
  }

  resume() {
    if (!this.synth) return;
    if (this.synth.paused) {
      this.synth.resume();
      this.setTelemetryStatus('SPEAKING', 'Status: Resumed');
      this.logTelemetry("⏯ Speech resumed.");
    }
  }

  stop() {
    if (!this.synth) return;
    this.synth.cancel();
    if (this.telemetryTimer) clearInterval(this.telemetryTimer);
    if (this.keepAliveInterval) clearInterval(this.keepAliveInterval);
    this.setTelemetryStatus('IDLE', 'Status: Cancelled / IDLE');
    this.logTelemetry("⏹ Speech cancelled by user.");
  }

  updateVoiceConfigSnippet() {
    const codeEl = document.getElementById('voice-js-snippet');
    if (!codeEl) return;

    const p1 = this.profiles[1];
    const p2 = this.profiles[2];

    codeEl.textContent = `// Web Speech API Dual Voice Profile Configuration (src/audio/WebSpeechAnnouncer.js)
export const VOICE_PROFILES = {
  narrator: {
    profileId: "profile_1",
    name: ${JSON.stringify(p1.name)},
    voiceName: ${JSON.stringify(p1.voiceName || 'System Default')},
    lang: ${JSON.stringify(p1.lang || 'en-US')},
    pitch: ${Number(p1.pitch).toFixed(2)},
    rate: ${Number(p1.rate).toFixed(2)},
    volume: ${Number(p1.volume).toFixed(2)},
    introChime: ${Boolean(p1.introChime)},
    chimeType: ${JSON.stringify(p1.chimeType)},
    chimeDelayMs: ${p1.chimeDelay}
  },
  combatAnnouncer: {
    profileId: "profile_2",
    name: ${JSON.stringify(p2.name)},
    voiceName: ${JSON.stringify(p2.voiceName || 'System Default')},
    lang: ${JSON.stringify(p2.lang || 'en-US')},
    pitch: ${Number(p2.pitch).toFixed(2)},
    rate: ${Number(p2.rate).toFixed(2)},
    volume: ${Number(p2.volume).toFixed(2)},
    introChime: ${Boolean(p2.introChime)},
    chimeType: ${JSON.stringify(p2.chimeType)},
    chimeDelayMs: ${p2.chimeDelay}
  }
};`;
  }

  initWorkspace() {
    // Check Web Speech API Support
    const badge = document.getElementById('speech-support-badge');
    if (badge) {
      if (this.isSupported) {
        badge.textContent = "Web Speech API Ready";
        badge.style.background = "rgba(34,197,94,0.2)";
        badge.style.color = "#4ade80";
      } else {
        badge.textContent = "Web Speech API Unsupported in Browser";
        badge.style.background = "rgba(239,68,68,0.2)";
        badge.style.color = "#f87171";
      }
    }

    // Profile Load Buttons
    const btnP1 = document.getElementById('btn-load-profile-1');
    if (btnP1) btnP1.addEventListener('click', () => this.loadProfile(1));

    const btnP2 = document.getElementById('btn-load-profile-2');
    if (btnP2) btnP2.addEventListener('click', () => this.loadProfile(2));

    // Save Profile Button
    const btnSave = document.getElementById('btn-save-active-profile');
    if (btnSave) btnSave.addEventListener('click', () => this.saveActiveProfile());

    // Reset Defaults Button
    const btnReset = document.getElementById('btn-reset-voice-defaults');
    if (btnReset) btnReset.addEventListener('click', () => this.resetDefaults());

    // Reload Voices Button
    const btnReload = document.getElementById('btn-refresh-voices');
    if (btnReload) btnReload.addEventListener('click', () => {
      this.initVoices();
      this.logTelemetry("Refreshing system voice registry...");
    });

    // Language Filter
    const selFilterLang = document.getElementById('voice-filter-lang');
    if (selFilterLang) {
      selFilterLang.addEventListener('change', (e) => {
        this.voiceFilterLang = e.target.value;
        this.updateVoiceDropdown();
      });
    }

    // Search Voice Input
    const searchInput = document.getElementById('voice-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.voiceFilterSearch = e.target.value.trim();
        this.updateVoiceDropdown();
      });
    }

    // Voice Selection Dropdown Change
    const voiceSelect = document.getElementById('voice-select');
    if (voiceSelect) {
      voiceSelect.addEventListener('change', () => {
        const v = this.getSelectedVoice();
        if (v) {
          const langInput = document.getElementById('voice-lang-override');
          if (langInput && v.lang) langInput.value = v.lang;
          const typeInfo = document.getElementById('voice-type-info');
          if (typeInfo) {
            typeInfo.textContent = v.localService ? "✓ Local / Zero Latency" : "☁ High Quality Natural";
          }
          this.logTelemetry(`Selected voice: ${v.name} (${v.lang})`);
          this.updateVoiceConfigSnippet();
        }
      });
    }

    // Language Override Input
    const langInput = document.getElementById('voice-lang-override');
    if (langInput) {
      langInput.addEventListener('input', () => this.updateVoiceConfigSnippet());
    }

    // Pitch Controls (Slider & Number)
    const sPitch = document.getElementById('slider-voice-pitch');
    const nPitch = document.getElementById('num-voice-pitch');
    const vPitch = document.getElementById('val-voice-pitch');
    if (sPitch && nPitch && vPitch) {
      sPitch.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        nPitch.value = val;
        vPitch.textContent = val.toFixed(2);
        this.updateVoiceConfigSnippet();
      });
      nPitch.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        sPitch.value = val;
        vPitch.textContent = val.toFixed(2);
        this.updateVoiceConfigSnippet();
      });
    }

    // Pitch Presets
    document.querySelectorAll('.btn-pitch-preset').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const p = parseFloat(e.currentTarget.dataset.pitch);
        if (sPitch) sPitch.value = p;
        if (nPitch) nPitch.value = p;
        if (vPitch) vPitch.textContent = p.toFixed(2);
        this.updateVoiceConfigSnippet();
      });
    });

    // Rate Controls (Slider & Number)
    const sRate = document.getElementById('slider-voice-rate');
    const nRate = document.getElementById('num-voice-rate');
    const vRate = document.getElementById('val-voice-rate');
    if (sRate && nRate && vRate) {
      sRate.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        nRate.value = val;
        vRate.textContent = val.toFixed(2);
        this.updateVoiceConfigSnippet();
      });
      nRate.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        sRate.value = val;
        vRate.textContent = val.toFixed(2);
        this.updateVoiceConfigSnippet();
      });
    }

    // Rate Presets
    document.querySelectorAll('.btn-rate-preset').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const r = parseFloat(e.currentTarget.dataset.rate);
        if (sRate) sRate.value = r;
        if (nRate) nRate.value = r;
        if (vRate) vRate.textContent = r.toFixed(2);
        this.updateVoiceConfigSnippet();
      });
    });

    // Volume Controls (Slider & Number)
    const sVol = document.getElementById('slider-voice-volume');
    const nVol = document.getElementById('num-voice-volume');
    const vVol = document.getElementById('val-voice-volume');
    if (sVol && nVol && vVol) {
      sVol.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        nVol.value = val;
        vVol.textContent = val.toFixed(2);
        this.updateVoiceConfigSnippet();
      });
      nVol.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        sVol.value = val;
        vVol.textContent = val.toFixed(2);
        this.updateVoiceConfigSnippet();
      });
    }

    // Chime Settings
    const chkChime = document.getElementById('chk-voice-chime');
    const selChimeType = document.getElementById('select-voice-chime-type');
    const selChimeDelay = document.getElementById('select-voice-chime-delay');
    if (chkChime) chkChime.addEventListener('change', () => this.updateVoiceConfigSnippet());
    if (selChimeType) selChimeType.addEventListener('change', () => this.updateVoiceConfigSnippet());
    if (selChimeDelay) selChimeDelay.addEventListener('change', () => this.updateVoiceConfigSnippet());

    // Textarea Char/Word Counter
    const testText = document.getElementById('voice-test-text');
    const counter = document.getElementById('voice-text-counter');
    if (testText && counter) {
      const updateCount = () => {
        const str = testText.value || '';
        const words = str.trim() ? str.trim().split(/\s+/).length : 0;
        counter.textContent = `${str.length} chars | ${words} words`;
      };
      testText.addEventListener('input', updateCount);
      updateCount();
    }

    // Preset Phrase Buttons
    document.querySelectorAll('.btn-voice-preset').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const txt = e.currentTarget.dataset.text;
        if (testText && txt) {
          testText.value = txt;
          if (counter) {
            const words = txt.trim().split(/\s+/).length;
            counter.textContent = `${txt.length} chars | ${words} words`;
          }
        }
      });
    });

    // Transport Buttons
    const btnSpeak = document.getElementById('btn-voice-speak');
    if (btnSpeak) {
      btnSpeak.addEventListener('click', () => {
        const text = testText ? testText.value.trim() : "Testing voice announcer.";
        this.speak(text);
      });
    }

    const btnPause = document.getElementById('btn-voice-pause');
    if (btnPause) btnPause.addEventListener('click', () => this.pause());

    const btnResume = document.getElementById('btn-voice-resume');
    if (btnResume) btnResume.addEventListener('click', () => this.resume());

    const btnStop = document.getElementById('btn-voice-stop');
    if (btnStop) btnStop.addEventListener('click', () => this.stop());

    // In-Game Announcer Settings Checkboxes
    const chkMain = document.getElementById('chk-ingame-announcer-enable');
    const chkKills = document.getElementById('chk-announce-kills');
    const chkStart = document.getElementById('chk-announce-start');
    const chkElev = document.getElementById('chk-announce-elevators');
    const chkPow = document.getElementById('chk-announce-powerups');

    if (chkMain) {
      chkMain.checked = this.settings.enabled;
      chkMain.addEventListener('change', (e) => {
        this.settings.enabled = e.target.checked;
        this.saveToStorage();
      });
    }
    if (chkKills) {
      chkKills.checked = this.settings.announceKills;
      chkKills.addEventListener('change', (e) => {
        this.settings.announceKills = e.target.checked;
        this.saveToStorage();
      });
    }
    if (chkStart) {
      chkStart.checked = this.settings.announceStart;
      chkStart.addEventListener('change', (e) => {
        this.settings.announceStart = e.target.checked;
        this.saveToStorage();
      });
    }
    if (chkElev) {
      chkElev.checked = this.settings.announceElevators;
      chkElev.addEventListener('change', (e) => {
        this.settings.announceElevators = e.target.checked;
        this.saveToStorage();
      });
    }
    if (chkPow) {
      chkPow.checked = this.settings.announcePowerups;
      chkPow.addEventListener('change', (e) => {
        this.settings.announcePowerups = e.target.checked;
        this.saveToStorage();
      });
    }

    // Copy Voice JS Config Button
    const btnCopyVoiceJs = document.getElementById('btn-copy-voice-js');
    if (btnCopyVoiceJs) {
      btnCopyVoiceJs.addEventListener('click', () => {
        const snippet = document.getElementById('voice-js-snippet');
        if (snippet && navigator.clipboard) {
          navigator.clipboard.writeText(snippet.textContent).then(() => {
            btnCopyVoiceJs.textContent = "✓ Copied!";
            setTimeout(() => { btnCopyVoiceJs.textContent = "Copy JS Config"; }, 2000);
          });
        }
      });
    }

    // Background Music Volume Slider
    const sMusicVol = document.getElementById('slider-bg-music-volume');
    const vMusicVol = document.getElementById('val-bg-music-volume');
    if (sMusicVol) {
      sMusicVol.addEventListener('input', (e) => {
        const v = parseFloat(e.target.value);
        if (vMusicVol) vMusicVol.textContent = Math.round(v * 100) + '%';
        if (this.game) {
          if (this.game.setMasterMusicVolume) {
            this.game.setMasterMusicVolume(v);
          } else {
            if (this.game.synth) this.game.synth.setMusicVolume(v);
            if (this.game.mobaAudioElement) this.game.mobaAudioElement.volume = v;
          }
        }
      });
    }

    // Save & Reset Action Voice Cases Buttons
    const btnSaveCases = document.getElementById('btn-save-action-voice-cases');
    if (btnSaveCases) {
      btnSaveCases.addEventListener('click', () => this.saveActionVoiceCasesFromUI());
    }
    const btnResetCases = document.getElementById('btn-reset-action-voice-cases');
    if (btnResetCases) {
      btnResetCases.addEventListener('click', () => this.resetActionVoiceCasesToDefault());
    }

    // Render the 4-case voice lines matrix
    this.renderActionVoiceCasesUI();

    // Initial population
    this.loadProfile(1);
  }

  notifyPlayerMove() {
    this.triggerActionVoice('move', false);
  }

  triggerActionVoice(actionName, force = false) {
    if (!this.settings.enabled) return;
    if (actionName === 'pickup') actionName = 'ammo';
    const cases = this.actionVoiceCases[actionName];
    if (!cases || cases.length === 0) return;

    const now = performance.now();
    const cooldown = this.actionCooldowns[actionName] || 0;
    const last = this.lastActionVoiceTimes[actionName] || 0;

    if (!force && cooldown > 0 && (now - last < cooldown)) {
      return;
    }
    this.lastActionVoiceTimes[actionName] = now;

    // Pick 1 of 4 cases randomly
    const randomIndex = Math.floor(Math.random() * cases.length);
    const spokenText = cases[randomIndex];

    // Profile 1 (Fantasy Lore / Player) or Profile 2 (Arena Announcer)
    const profileId = (actionName === 'kill' || actionName === 'powerup' || actionName === 'matchStart' || actionName === 'lockHero') ? 2 : 1;

    this.logTelemetry(`[ACTION: ${actionName.toUpperCase()}] Random Case ${randomIndex + 1}/4: "${spokenText}"`);

    // Live action display element in UI
    const lastActionEl = document.getElementById('voice-last-action-text');
    if (lastActionEl) {
      lastActionEl.innerHTML = `<span style="color:#38bdf8; font-weight:700;">[${actionName.toUpperCase()}] Case #${randomIndex + 1}:</span> "${spokenText}"`;
    }

    this.speak(spokenText, { profileId, introChime: false });
  }

  saveActionVoiceCasesFromUI() {
    const actionKeys = Object.keys(this.actionVoiceCases);
    actionKeys.forEach(action => {
      for (let i = 0; i < 4; i++) {
        const input = document.getElementById(`voice-case-${action}-${i}`);
        if (input && input.value.trim()) {
          this.actionVoiceCases[action][i] = input.value.trim();
        }
      }
    });
    this.saveToStorage();
    if (this.game && this.game.showPickupToast) {
      this.game.showPickupToast("Voice Cases Saved", "Updated custom 4-case voice lines matrix", "powerup");
    }
    this.logTelemetry("Saved custom 4-case voice action lines to storage.");
  }

  resetActionVoiceCasesToDefault() {
    this.actionVoiceCases = JSON.parse(JSON.stringify(this.defaultActionVoiceCases));
    this.saveToStorage();
    this.renderActionVoiceCasesUI();
    if (this.game && this.game.showPickupToast) {
      this.game.showPickupToast("Voice Cases Reset", "Restored default 4-case action lines", "ammo");
    }
    this.logTelemetry("Restored default 4-case action voice lines.");
  }

  renderActionVoiceCasesUI() {
    const container = document.getElementById('action-voice-matrix-container');
    if (!container) return;

    const actionMeta = [
      { key: 'move', label: '🏃 Moving Player', desc: 'Locomotion via WASD / Mobile Joystick' },
      { key: 'jump', label: '🦘 Player Jump', desc: 'Spacebar / Jump kinematics' },
      { key: 'attack', label: '🎯 Weapon Attack', desc: 'Firing projectile plasma / weapon' },
      { key: 'damage', label: '💥 Taking Damage', desc: 'Struck by enemy fire / hazards' },
      { key: 'health', label: '❤️ Health Restored', desc: 'Health kit / vial pickups' },
      { key: 'armor', label: '🛡️ Armor Equipped', desc: 'Battle armor / shield pickups' },
      { key: 'ammo', label: '📦 Ammo Restocked', desc: 'Ammunition restock pickups' },
      { key: 'powerup', label: '⚡ Powerup Surge', desc: 'Quad Damage / Haste / Regen' },
      { key: 'teleport', label: '🌀 Teleport Warp', desc: 'Quantum portal step-in' },
      { key: 'kill', label: '💀 Enemy Elimination', desc: 'Eliminating bot in combat' },
      { key: 'elevator', label: '🛗 Elevator Platform', desc: 'Platform vertical ascent / descent' },
      { key: 'matchStart', label: '⚔️ Match Start', desc: 'Match initiation & arena entry' },
      { key: 'spell', label: '✨ Hero Ability / Spell', desc: 'Casting Q, W, E, R MOBA abilities' },
      { key: 'hero_Arissa', label: '🏹 Hero Select: Arissa', desc: 'Selecting Bowmaster champion' },
      { key: 'hero_Bot', label: '🤖 Hero Select: Bot', desc: 'Selecting Android Guardian champion' },
      { key: 'hero_Erika', label: '🔮 Hero Select: Erika', desc: 'Selecting Sorceress champion' },
      { key: 'hero_Monster', label: '👹 Hero Select: Monster', desc: 'Selecting Colossus Brute champion' },
      { key: 'hero_Skeletonz', label: '💀 Hero Select: Skeletonz', desc: 'Selecting Dual Blade champion' },
      { key: 'hero_Woman Mobile', label: '🗡️ Hero Select: Woman Mobile', desc: 'Selecting Savage Skirmisher champion' },
      { key: 'lockHero', label: '🔒 Hero Locked In', desc: 'Confirming champion selection in lobby' }
    ];

    container.innerHTML = '';

    actionMeta.forEach(meta => {
      const cases = this.actionVoiceCases[meta.key] || ["", "", "", ""];
      const card = document.createElement('div');
      card.style.background = 'rgba(15,23,42,0.65)';
      card.style.border = '1px solid rgba(56,189,248,0.2)';
      card.style.borderRadius = '8px';
      card.style.padding = '10px 12px';
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.gap = '6px';

      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <span style="font-weight:700; font-size:12px; color:#f8fafc;">${meta.label}</span>
            <span style="font-size:10px; color:#64748b; margin-left:6px;">(${meta.desc})</span>
          </div>
          <button class="btn-xs btn-test-action-rnd" data-action="${meta.key}" style="font-size:10px; padding:3px 8px; background:rgba(2,132,199,0.3); border:1px solid #38bdf8; color:#38bdf8; cursor:pointer; border-radius:4px;">
            🎲 Test Random Case
          </button>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:2px;">
          ${cases.map((c, idx) => `
            <div style="display:flex; align-items:center; gap:4px; background:rgba(10,15,26,0.6); padding:4px 6px; border-radius:4px; border:1px solid rgba(255,255,255,0.06);">
              <span style="font-size:10px; color:#38bdf8; font-weight:700; width:16px;">#${idx+1}:</span>
              <input type="text" id="voice-case-${meta.key}-${idx}" class="action-case-input" data-action="${meta.key}" data-idx="${idx}" value="${c.replace(/"/g, '&quot;')}" style="width:100%; background:transparent; border:none; color:#e2e8f0; font-size:11px; outline:none;">
            </div>
          `).join('')}
        </div>
      `;
      container.appendChild(card);
    });

    // Bind Test Random buttons
    container.querySelectorAll('.btn-test-action-rnd').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = e.currentTarget.dataset.action;
        this.triggerActionVoice(action, true);
      });
    });

    // Bind real-time input change updates
    container.querySelectorAll('.action-case-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const act = e.currentTarget.dataset.action;
        const idx = parseInt(e.currentTarget.dataset.idx, 10);
        if (this.actionVoiceCases[act]) {
          this.actionVoiceCases[act][idx] = e.currentTarget.value;
          this.saveToStorage();
        }
      });
    });
  }

  // In-Game Automatic Event Announcements
  announceMatchStart() {
    if (!this.settings.enabled || !this.settings.announceStart) return;
    this.killCount = 0;
    this.triggerActionVoice('matchStart', true);
  }

  announceBotKill(alias) {
    if (!this.settings.enabled || !this.settings.announceKills) return;
    const now = performance.now();
    if (now - this.lastKillTime < 6000) {
      this.killCount++;
    } else {
      this.killCount = 1;
    }
    this.lastKillTime = now;

    if (this.currentDemoType === 'fps') {
      if (this.killCount === 2) {
        this.speak("Double Kill! Lightning precision!", { profileId: 2, pitch: 0.82, rate: 1.15 });
      } else if (this.killCount === 3) {
        this.speak("Triple Kill! Dominating the arena!", { profileId: 2, pitch: 0.80, rate: 1.18 });
      } else if (this.killCount === 4) {
        this.speak("Mega Kill! Total destruction!", { profileId: 2, pitch: 0.78, rate: 1.20 });
      } else if (this.killCount >= 5) {
        this.speak("Rampage! An unstoppable slaughter in the combat zone!", { profileId: 2, pitch: 0.75, rate: 1.22 });
      } else {
        const phrases = ["Enemy eliminated!", "Target down!", "Frag confirmed!", "Direct kill!"];
        const phrase = phrases[Math.floor(Math.random() * phrases.length)];
        this.speak(phrase, { profileId: 2, pitch: 0.84, rate: 1.15 });
      }
      return;
    }

    if (this.killCount >= 2) {
      let phrase = "Double Kill! Unstoppable fury!";
      if (this.killCount === 3) phrase = "Triple Kill! A legend is born!";
      if (this.killCount >= 4) phrase = "Rampage! Slaughter in the hollow blood!";
      this.speak(phrase, { profileId: 2 });
    } else {
      this.triggerActionVoice('kill', true);
    }
  }

  announcePlayerDeath(attacker) {
    if (!this.settings.enabled || !this.settings.announceKills) return;
    this.killCount = 0;
    if (this.currentDemoType === 'fps') {
      const phrases = [
        "Humiliation! You have fallen in combat.",
        "Fragged by enemy fire! Respawning in 3, 2, 1...",
        "Down in the arena! Get back in the fight."
      ];
      this.speak(phrases[Math.floor(Math.random() * phrases.length)], { profileId: 2, pitch: 0.82, rate: 1.10 });
    } else {
      this.speak("Humiliation! You have fallen in combat.", { profileId: 1 });
    }
  }

  announceElevator(name) {
    if (!this.settings.enabled || !this.settings.announceElevators) return;
    this.triggerActionVoice('elevator', false);
  }

  announcePowerup(pickupName) {
    if (!this.settings.enabled || !this.settings.announcePowerups) return;
    this.triggerActionVoice('powerup', true);
  }

  adaptForDemo(demoScene) {
    if (!demoScene) return;
    const ds = normalizeDemoId(demoScene);
    this.currentDemoScene = demoScene;

    if (ds === 'roulette') {
      this.currentDemoType = 'roulette';
      this.activeProfileId = 1;
      this.profiles[1].name = "Casino Croupier";
      this.profiles[1].pitch = 1.02;
      this.profiles[1].rate = 0.98;
      this.profiles[1].introChime = false;
      this.profiles[1].chimeType = "announcer_chime";
      this.logTelemetry("🎰 Voice adapted for 3D Roulette: Casino Croupier profile active.");
    } else if (ds === 'fps_shooter') {
      this.currentDemoType = 'fps';
      this.activeProfileId = 2;
      this.profiles[2].name = "Arena Combat Announcer";
      this.profiles[2].pitch = 0.82;
      this.profiles[2].rate = 1.15;
      this.profiles[2].introChime = false;
      this.profiles[2].chimeType = "laser";
      this.logTelemetry("🔫 Voice adapted for FPS Arena: Unreal/Quake Announcer profile active.");
    } else if (ds === 'moba') {
      this.currentDemoType = 'moba';
      this.activeProfileId = 1;
      this.profiles[1].name = "Fantasy Narrator";
      this.profiles[1].pitch = 0.88;
      this.profiles[1].rate = 1.02;
      this.profiles[2].name = "Arena Combat";
      this.profiles[2].pitch = 1.10;
      this.profiles[2].rate = 1.12;
      this.logTelemetry("🛡️ Voice adapted for MOBA: Forest of Hollow Blood narrator active.");
    } else if (ds === 'plinko') {
      this.currentDemoType = 'plinko';
      this.activeProfileId = 2;
      this.profiles[2].name = "Arcade Plinko Host";
      this.profiles[2].pitch = 1.10;
      this.profiles[2].rate = 1.06;
      this.profiles[2].chimeType = "elevator";
      this.logTelemetry("🎯 Voice adapted for Plinko: Arcade Host profile active.");
    } else if (ds === 'slot_machine') {
      this.currentDemoType = 'slots';
      this.activeProfileId = 1;
      this.profiles[1].name = "Vegas Slots Host";
      this.profiles[1].pitch = 1.05;
      this.profiles[1].rate = 1.05;
      this.profiles[1].chimeType = "pickup";
      this.logTelemetry("🎰 Voice adapted for Slot Machine: Vegas Host profile active.");
    } else if (ds === 'sliding_puzzle') {
      this.currentDemoType = 'puzzle';
      this.activeProfileId = 1;
      this.profiles[1].name = "Puzzle Master";
      this.profiles[1].pitch = 0.92;
      this.profiles[1].rate = 0.92;
      this.logTelemetry("🧩 Voice adapted for Sliding Puzzle: Puzzle Master profile active.");
    } else if (ds === 'bingo') {
      this.currentDemoType = 'bingo';
      this.activeProfileId = 1;
      this.profiles[1].name = "Bingo Caller";
      this.profiles[1].pitch = 1.0;
      this.profiles[1].rate = 0.96;
      this.logTelemetry("🎱 Voice adapted for 3D Bingo: Bingo Caller profile active.");
    } else if (ds === 'pong') {
      this.currentDemoType = 'pong';
      this.activeProfileId = 2;
      this.profiles[2].name = "Retro Referee";
      this.profiles[2].pitch = 1.08;
      this.profiles[2].rate = 1.12;
      this.logTelemetry("🏓 Voice adapted for Retro Pong: Arcade Referee profile active.");
    } else {
      this.currentDemoType = 'studio';
      this.activeProfileId = 1;
      this.profiles[1].name = "Studio Curator";
      this.profiles[1].pitch = 0.95;
      this.profiles[1].rate = 0.95;
    }
  }

  announceRouletteSpin() {
    if (!this.settings.enabled) return;
    const phrases = [
      "No more bets! Bets are closed!",
      "Ball is spinning! Bets are closed, ladies and gentlemen!",
      "Rien ne va plus! All bets are locked!",
      "Wheel in motion! Bets are closed!"
    ];
    const phrase = phrases[Math.floor(Math.random() * phrases.length)];
    this.speak(phrase, { profileId: 1, pitch: 1.02, rate: 0.98, introChime: false });
  }

  announceRouletteBettingOpen() {
    if (!this.settings.enabled) return;
    const phrases = [
      "Place your bets, ladies and gentlemen.",
      "Betting is now open. Place your chips.",
      "New round started. Place your wagers."
    ];
    const phrase = phrases[Math.floor(Math.random() * phrases.length)];
    this.speak(phrase, { profileId: 1, pitch: 1.02, rate: 0.98, introChime: false });
  }

  announceRouletteBetPlaced() {
    if (!this.settings.enabled) return;
    const now = performance.now();
    if (this.lastRouletteBetSpoken && (now - this.lastRouletteBetSpoken < 2500)) return;
    this.lastRouletteBetSpoken = now;
    const phrases = [
      "Bet placed.",
      "Chips down on the table.",
      "Wager accepted."
    ];
    const phrase = phrases[Math.floor(Math.random() * phrases.length)];
    this.speak(phrase, { profileId: 1, pitch: 1.02, rate: 1.02, introChime: false });
  }

  announceRouletteOutcome(winningNum, color, isWon, payout) {
    if (!this.settings.enabled) return;
    let text = "";
    if (winningNum === 0) {
      text = isWon ? `Green Zero! Outstanding win! Payout of $${payout} credited to your stack!` : "Green Zero. House takes this spin. Place your bets for the next round.";
    } else {
      const col = (color || "").toUpperCase();
      text = isWon ? `Number ${winningNum}, ${col}! Winner! Payout of $${payout} credited to your balance!` : `Number ${winningNum}, ${col}. Better luck on the next spin.`;
    }
    this.speak(text, { profileId: 1, pitch: 1.02, rate: 0.98, introChime: true, chimeType: "announcer_chime" });
  }

  announcePlinkoDrop() {
    if (!this.settings.enabled) return;
    const now = performance.now();
    if (this.lastPlinkoDropSpoken && (now - this.lastPlinkoDropSpoken < 2500)) return;
    this.lastPlinkoDropSpoken = now;
    const phrases = ["Ball dropped!", "Down through the pins!", "Rolling the pyramid!"];
    this.speak(phrases[Math.floor(Math.random() * phrases.length)], { profileId: 2, pitch: 1.10, rate: 1.08 });
  }

  announcePlinkoWin(multiplier, winAmount) {
    if (!this.settings.enabled) return;
    if (multiplier >= 12.0) {
      this.speak(`Massive 12X Jackpot! Awarded ${winAmount} credits!`, { profileId: 2, pitch: 1.15, rate: 1.12 });
    } else if (multiplier >= 4.0) {
      this.speak(`Big multiplier! 4X scored!`, { profileId: 2, pitch: 1.12, rate: 1.10 });
    }
  }

  announceSlotsSpin() {
    if (!this.settings.enabled) return;
    const now = performance.now();
    if (this.lastSlotSpinSpoken && (now - this.lastSlotSpinSpoken < 2500)) return;
    this.lastSlotSpinSpoken = now;
    const phrases = ["Pulling the lever! Spin to win!", "Reels spinning! Good luck!"];
    this.speak(phrases[Math.floor(Math.random() * phrases.length)], { profileId: 1, pitch: 1.05, rate: 1.05 });
  }

  announceSlotsWin(amount) {
    if (!this.settings.enabled) return;
    this.speak(`Jackpot! Golden coins overflowing! ${amount} credits won!`, { profileId: 1, pitch: 1.10, rate: 1.08 });
  }

  announceBingoDraw(ballNum, letter, phrase) {
    if (!this.settings.enabled) return;
    const callerText = phrase ? `${letter} ${ballNum}, ${phrase}!` : `${letter} ${ballNum}!`;
    this.speak(callerText, { profileId: 1, pitch: 1.0, rate: 0.95 });
  }

  announcePongScore(scorer) {
    if (!this.settings.enabled) return;
    const now = performance.now();
    if (this.lastPongScoreSpoken && (now - this.lastPongScoreSpoken < 2000)) return;
    this.lastPongScoreSpoken = now;
    const phrases = ["Point scored!", "Ace return!", "Past the paddle!"];
    this.speak(phrases[Math.floor(Math.random() * phrases.length)], { profileId: 2, pitch: 1.08, rate: 1.12 });
  }

  announceDemoLoad(demoScene) {
    if (!this.settings.enabled) return;
    const ds = normalizeDemoId(demoScene);
    let text = "";
    let profileId = 1;
    if (ds === 'roulette') {
      text = "Welcome to 3D Real-Physics Roulette. Place your bets, ladies and gentlemen.";
    } else if (ds === 'fps_shooter') {
      text = "Combat Arena active. Lock and load! Eliminate all enemy combatants.";
      profileId = 2;
    } else if (ds === 'plinko') {
      text = "Plinko Cascade active. Drop your balls and hit the maximum multipliers.";
      profileId = 2;
    } else if (ds === 'slot_machine') {
      text = "3D Casino Slot Machine active. Spin the reels to win!";
    } else if (ds === 'sliding_puzzle') {
      text = "3D Sliding Puzzle initialized. Rearrange the tiles.";
    } else if (ds === 'bingo') {
      text = "3D Physics Bingo ready. The diamond drum awaits.";
    } else if (ds === 'pong') {
      text = "Retro 3D Arcade Pong active. Serve the ball!";
      profileId = 2;
    } else if (ds === 'moba') {
      text = "Welcome to the Forest of Hollow Blood!";
    }
    if (text) {
      this.speak(text, { profileId, introChime: false });
    }
  }
}
