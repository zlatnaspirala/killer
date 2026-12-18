import { killer } from "../../src/index.js";
import { Hero } from "./Hero.js";
import { globalForestLayoutEngine } from "./ProceduralGeometryFactory.js";
import { registerExtension } from '../registerExtension.js';

export class MobaGameExtension {
  activateDemo({ camSelect } = {}) {
    this.state.cameraMode = 0;
    if (camSelect) camSelect.value = '0';
    this.state.camRadius = 16.0;
    this.state.camPitch = 1.05;
    this.state.camYaw = 0.0;
    this.state.camTarget[0] = 0.0;
    this.state.camTarget[1] = 0.0;
    this.state.camTarget[2] = 0.0;
    this.updateFPSOverlays?.();
    this.setShaderProgram(4);
    this.log('Loaded Demo 09: MOBA Forest of Hollow Blood', 'info');
    this.initMobaDemo();
  }

  updateDemo(dt) {
    this.updateMobaGame(dt);
  }

  disposeDemo() {
    this.leaveMobaParty?.();
    if (this.mobaAudioElement) {
      try {
        this.mobaAudioElement.pause();
        this.mobaAudioElement.src = '';
        this.mobaAudioElement.load();
      } catch (error) {}
      this.mobaAudioElement = null;
    }
    if (this._mobaAudioCtx && this._mobaAudioCtx.state !== 'closed') {
      try { this._mobaAudioCtx.suspend?.(); } catch (error) {}
    }
    if (this.mobaState) {
      this.mobaState.playing = false;
      for (const key of ['projectiles', 'creeps', 'players', 'lobbyHeroes', 'plants', 'vfxBursts', 'combatTexts']) {
        if (Array.isArray(this.mobaState[key])) this.mobaState[key] = [];
      }
      this.mobaState.inventory = [null, null, null, null, null, null];
    }
    this.mobaState = null;
    for (const id of ['moba-hud', 'moba-startup-modal', 'moba-startup-menu', 'moba-shop-modal']) {
      const element = document.getElementById(id);
      if (element) element.style.display = 'none';
    }
    document.getElementById('moba-respawn-overlay')?.classList.add('hidden');
  }

  initMobaDemo() {
    this.log("🎮 Initializing MOBA Forest of Hollow Blood Simulation Layer...", "info");

    // Strictly remove and hide all Pong UI elements and state
    if (this.pongState) {
      this.pongState.active = false;
      this.pongState.isModalOpen = false;
      this.pongState.gameStarted = false;
    }
    const pongBannerEl = document.getElementById('pong-banner');
    if (pongBannerEl) pongBannerEl.style.setProperty('display', 'none', 'important');
    const pongSeatsEl = document.getElementById('pong-video-seats-container');
    if (pongSeatsEl) pongSeatsEl.style.setProperty('display', 'none', 'important');
    const pongModalEl = document.getElementById('pong-mode-modal');
    if (pongModalEl) {
      pongModalEl.classList.remove('active');
      pongModalEl.style.setProperty('display', 'none', 'important');
    }
    if (typeof this.closePongModeModal === 'function') {
      this.closePongModeModal();
    }

    this.preloadAllMobaHeroes();
    this.loadTowerGLB();
    this.loadTronMesh();
    this.initSacredGeometryMeshes();
    this.setShaderProgram(4);
    this.toggleCheapMaterial(true);

    // Initialize/Reset MOBA Local State
    this.mobaState = {
      activePartyId: null,
      party: null,
      partiesList: [],
      selectedHero: 'Arissa',
      lockedHero: null,
      playing: false,
      gold: 150,
      goldTimer: 0.0,
      inventory: [null, null, null, null, null, null], // 3x2 grid = 6 items max
      heroStats: {
        hp: 550, maxHp: 550,
        mp: 240, maxMp: 240,
        speed: 6.5, strength: 18, agility: 28, intelligence: 14,
        attackRange: 5.0, damage: 45
      },
      currentPos: [0.0, 0.0, 0.0],
      targetPos: [0.0, 0.0, 0.0],
      velocity: [0.0, 0.0, 0.0],
      currentYaw: 0.0,
      rotation: 0.0,
      isWalking: false,
      team: 'RED', // Assigned by lobby joining
      spellsCooldown: [0, 0, 0, 0], // Q, W, E, R
      projectiles: [],
      creeps: [],
      players: [],
      lastAttackTime: 0,
      towers: [
        { id: 'red_tower', team: 'RED', pos: [-7.0, 0, -7.0], hp: 2400, maxHp: 2400 },
        { id: 'black_tower', team: 'BLACK', pos: [7.0, 0, 7.0], hp: 2400, maxHp: 2400 }
      ],
      trons: {
        RED: { id: 'tron_red', team: 'RED', hp: 2500, maxHp: 2500, pos: [-52.5, 0, -52.5], radius: 2.8 },
        BLACK: { id: 'tron_black', team: 'BLACK', hp: 2500, maxHp: 2500, pos: [52.5, 0, 52.5], radius: 2.8 }
      },
      spawnTimer: 0.0,
      lobbyHeroes: [
        new Hero('Arissa', 5.2, 18, 28, 14, 550, 240, 'Ranged Agility Bowmaster', 'Agility Assassin / Ranger', 'Devastates targets from range with deadly arrow streams and blinking maneuvers.', 0),
        new Hero('Bot', 4.4, 20, 20, 20, 600, 250, 'Support Android / Tactical Bot', 'Defensive Tank / Support', 'Wields high durability and defensive protocols to shield allies and lock down areas.', 1),
        new Hero('Erika', 4.0, 15, 16, 30, 450, 500, 'Sustained Magical Sorceress', 'Magical Mage / Support', 'Weaves elemental spell cascades to control territory and support allies from afar.', 2),
        new Hero('Monster', 3.8, 30, 12, 10, 750, 150, 'Heavy Chaos Bruiser / Colossus', 'Melee Heavy Bruiser', 'Smashes through ground lines with massive brute force, shrugging off incoming damage.', 3),
        new Hero('Skeletonz', 5.0, 22, 26, 12, 520, 200, 'Nimble Swift Blade / Assassin', 'Melee Swift Gladiator', 'Strikes from the shadows with relentless fury and exceptional mobility.', 4),
        new Hero('Woman Mobile', 4.6, 18, 25, 15, 580, 220, 'Savage Melee Skirmisher', 'Savage Melee Skirmisher', 'Rips through target defense with rapid consecutive slashes and high-speed dashes.', 5)
      ],
      clickRipples: [],
      vfxBursts: [],
      winner: null
    };

    // Set up PREVIOUS & NEXT champion select buttons (both floating and inline mobile)
    const handlePrevHero = (e) => {
      if (e) e.stopPropagation();
      this.cycleMobaHero(-1);
    };
    const handleNextHero = (e) => {
      if (e) e.stopPropagation();
      this.cycleMobaHero(1);
    };

    const btnPrev = document.getElementById('moba-btn-prev-hero');
    if (btnPrev) btnPrev.onclick = handlePrevHero;

    const btnNext = document.getElementById('moba-btn-next-hero');
    if (btnNext) btnNext.onclick = handleNextHero;

    const btnPrevLoop = document.getElementById('moba-btn-prev-hero-loop');
    if (btnPrevLoop) btnPrevLoop.onclick = handlePrevHero;

    const btnNextLoop = document.getElementById('moba-btn-next-hero-loop');
    if (btnNextLoop) btnNextLoop.onclick = handleNextHero;

    const btnPrevInline = document.getElementById('moba-btn-prev-hero-inline');
    if (btnPrevInline) btnPrevInline.onclick = handlePrevHero;

    const btnNextInline = document.getElementById('moba-btn-next-hero-inline');
    if (btnNextInline) btnNextInline.onclick = handleNextHero;

    // Mini-bar navigation controls
    const btnToggleLobby = document.getElementById('moba-btn-toggle-lobby');
    if (btnToggleLobby) {
      btnToggleLobby.onclick = (e) => {
        if (e) e.stopPropagation();
        this.setMobaMobileView('roster');
      };
    }

    const btnMinimizeLobby = document.getElementById('moba-btn-minimize-lobby');
    if (btnMinimizeLobby) {
      btnMinimizeLobby.onclick = (e) => {
        if (e) e.stopPropagation();
        this.setMobaMobileView('draft');
      };
    }

    const btnMinibarStart = document.getElementById('moba-btn-minibar-start');
    if (btnMinibarStart) {
      btnMinibarStart.onclick = (e) => {
        if (e) e.stopPropagation();
        if (this.mobaState.activePartyId) {
          this.net.send('moba:start_game', { partyId: this.mobaState.activePartyId });
        } else {
          this.startLocalMobaBattle();
        }
        this.mobaPlaySound('victory');
      };
    }

    // Stop event propagation for footer, bottom HUD, top HUD, and modals so clicks never leak to the 3D ground
    const stopProp = (e) => {
      if (e) e.stopPropagation();
    };
    const uiElementsToStop = [
      document.getElementById('moba-hud-bottom'),
      document.getElementById('moba-hud-top'),
      document.getElementById('moba-startup-menu'),
      document.getElementById('moba-col-draft'),
      document.getElementById('moba-col-rooms'),
      document.getElementById('moba-col-roster'),
      document.getElementById('moba-lobby-minibar'),
      document.getElementById('moba-shop-modal'),
      document.getElementById('moba-gameover-modal')
    ];
    const stopEvents = ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'touchmove', 'pointerdown', 'pointerup', 'contextmenu'];
    uiElementsToStop.forEach(el => {
      if (!el) return;
      stopEvents.forEach(evt => {
        el.addEventListener(evt, stopProp, { passive: evt === 'touchmove' });
      });
    });

    // Set up Lobby UI Interconnection
    const btnCreate = document.getElementById('moba-btn-create-party');
    if (btnCreate) {
      btnCreate.onclick = () => {
        this._justCreatedMobaRoom = true;
        this.net.send('moba:create_party', {});
        this.mobaPlaySound('select');
      };
    }

    const btnLeave = document.getElementById('moba-btn-leave-party');
    if (btnLeave) {
      btnLeave.onclick = () => {
        this.leaveMobaParty();
        this.mobaPlaySound('back');
      };
    }

    const btnLock = document.getElementById('moba-btn-lock');
    if (btnLock) {
      btnLock.onclick = () => {
        this.lockInMobaHero();
        this.mobaPlaySound('confirm');
      };
    }

    const btnAddBot = document.getElementById('moba-btn-add-bot');
    if (btnAddBot) {
      btnAddBot.onclick = () => {
        if (this.mobaState.activePartyId) {
          this.net.send('moba:add_bot', { partyId: this.mobaState.activePartyId });
          this.mobaPlaySound('select');
        } else {
          // Add bot to local preview roster
          const botNames = ['CyberBot', 'ErikaBot', 'MonsterBot', 'SkeletonBot', 'OperativeBot'];
          const botHeroes = ['Bot', 'Erika', 'Monster', 'Skeletonz', 'Woman Mobile'];
          const botIndex = (this.mobaState.players.filter(p => p.isBot).length) % botNames.length;
          const newBot = {
            id: 'local_bot_' + Date.now(),
            name: botNames[botIndex],
            team: this.mobaState.players.length % 2 === 0 ? 'RED' : 'BLACK',
            selectedHero: botHeroes[botIndex],
            hp: 600,
            maxHp: 600,
            pos: this.mobaState.players.length % 2 === 0 ? [-18, 0, -18] : [18, 0, 18],
            isBot: true
          };
          this.mobaState.players.push(newBot);
          this.mobaRenderLobbyUI({
            status: 'draft',
            players: [
              { id: 'local_me', name: 'Hero', team: 'RED', selectedHero: this.mobaState.selectedHero, isReady: true },
              ...this.mobaState.players
            ]
          });
          this.mobaPlaySound('select');
        }
      };
    }

    const btnClearBots = document.getElementById('moba-btn-clear-bots');
    if (btnClearBots) {
      btnClearBots.onclick = () => {
        if (this.mobaState.activePartyId) {
          this.net.send('moba:clear_bots', { partyId: this.mobaState.activePartyId });
        } else {
          this.mobaState.players = this.mobaState.players.filter(p => !p.isBot);
          this.mobaRenderLobbyUI({
            status: 'draft',
            players: [{ id: 'local_me', name: 'Hero', team: 'RED', selectedHero: this.mobaState.selectedHero, isReady: true }]
          });
        }
        this.mobaPlaySound('back');
      };
    }

    // Toggle Bot Play Automation Flag
    const toggleBotPlay = document.getElementById('moba-toggle-bot-play');
    if (toggleBotPlay) {
      toggleBotPlay.onclick = () => {
        this.mobaBotPlayEnabled = (this.mobaBotPlayEnabled === undefined) ? false : !this.mobaBotPlayEnabled;
        toggleBotPlay.textContent = this.mobaBotPlayEnabled ? 'ENABLED' : 'DISABLED';
        toggleBotPlay.className = this.mobaBotPlayEnabled
          ? 'bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[9px] px-2 py-0.5 rounded cursor-pointer transition-all active:scale-95'
          : 'bg-slate-700 hover:bg-slate-600 text-slate-300 font-bold text-[9px] px-2 py-0.5 rounded cursor-pointer transition-all active:scale-95';
        if (this.mobaState.activePartyId) {
          this.net.send('moba:toggle_bot_play', { partyId: this.mobaState.activePartyId, enabled: this.mobaBotPlayEnabled });
        }
        this.mobaPlaySound('select');
      };
    }

    // 2 Players Agree to Start Shortcut
    const btnAgreeStart = document.getElementById('moba-btn-agree-start');
    if (btnAgreeStart) {
      btnAgreeStart.onclick = () => {
        if (this.mobaState.activePartyId) {
          this.net.send('moba:agree_start', { partyId: this.mobaState.activePartyId });
        } else {
          this.startLocalMobaBattle();
        }
        this.mobaPlaySound('victory');
      };
    }

    const btnStart = document.getElementById('moba-btn-start-game');
    if (btnStart) {
      btnStart.onclick = () => {
        if (this.mobaState.activePartyId) {
          this.net.send('moba:start_game', { partyId: this.mobaState.activePartyId });
        } else {
          this.startLocalMobaBattle();
        }
        this.mobaPlaySound('victory');
      };
    }

    // Mobile Column Navigation Tabs
    const tabDraft = document.getElementById('moba-tab-draft');
    const tabRooms = document.getElementById('moba-tab-rooms');
    const tabRoster = document.getElementById('moba-tab-roster');
    if (tabDraft) tabDraft.onclick = () => this.setMobaMobileView('draft');
    if (tabRooms) tabRooms.onclick = () => this.setMobaMobileView('rooms');
    if (tabRoster) tabRoster.onclick = () => this.setMobaMobileView('roster');

    // Spell Mobile Touch & Click Buttons
    ['q', 'w', 'e', 'r'].forEach((k, idx) => {
      const el = document.getElementById(`moba-spell-${k}`);
      if (el) {
        el.onclick = (e) => {
          e.stopPropagation();
          e.preventDefault();
          this.castMobaSpell(idx);
        };
      }
    });

    // Main Attack Button [A]
    const btnAttack = document.getElementById('moba-btn-attack');
    if (btnAttack) {
      btnAttack.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.mobaTriggerPlayerAttack();
      };
    }

    // Set up Shop & Camera Toggle buttons
    const btnCamToggle = document.getElementById('moba-btn-cam-toggle');
    if (btnCamToggle) {
      btnCamToggle.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (this.mobaState.zoomLevel === undefined) {
          this.mobaState.zoomLevel = this.isMobileDevice() ? 18.5 : 16.5;
        }
        if (this.mobaState.zoomLevel <= 3.5) {
          this.mobaState.zoomLevel = this.isMobileDevice() ? 18.5 : 16.5;
        } else {
          this.mobaState.zoomLevel = 2.2;
        }
        this.mobaPlaySound('select');
        this.showMobileZoomIndicator(this.mobaState.zoomLevel);
      };
    }

    const btnShop = document.getElementById('moba-btn-shop');
    const modalShop = document.getElementById('moba-shop-modal');
    if (btnShop && modalShop) {
      btnShop.onclick = () => {
        modalShop.classList.remove('hidden');
        modalShop.style.display = 'flex';
        this.updateMobaShopUI();
        this.mobaPlaySound('select');
      };
    }

    const btnCloseShop = document.getElementById('moba-btn-close-shop');
    if (btnCloseShop && modalShop) {
      btnCloseShop.onclick = () => {
        modalShop.classList.add('hidden');
        modalShop.style.display = 'none';
        this.mobaPlaySound('back');
      };
    }

    const btnCloseGameover = document.getElementById('moba-btn-gameover-close');
    const modalGameover = document.getElementById('moba-gameover-modal');
    if (btnCloseGameover && modalGameover) {
      btnCloseGameover.onclick = () => {
        modalGameover.classList.add('hidden');
        modalGameover.style.display = 'none';
        this.leaveMobaParty();
      };
    }

    // Bind purchase hooks inside the Shop grid
    const shopContainer = document.getElementById('moba-shop-items-grid');
    if (shopContainer) {
      shopContainer.innerHTML = '';
      const shopItems = [
        { key: 'blade', name: 'Blade of Blood', price: 200, desc: '+25 Strength / Damage (3x Merges into Aether Fortis: +95 DMG, +15 Armor)', color: 'border-red-600/50' },
        { key: 'boots', name: 'Boots of Speed', price: 160, desc: '+1.3 Speed (Limited to +1.3 max; 3x Merges into Caelum Feather: +1.3 Speed, +500 HP)', color: 'border-emerald-600/50' },
        { key: 'heart', name: 'Heart of Titan', price: 300, desc: '+400 Max Health (3x Merges into Sanguis Vita: +1500 HP, +20 Armor)', color: 'border-cyan-600/50' },
        { key: 'scepter', name: 'Archmage Scepter', price: 240, desc: '+300 Max Mana (3x Merges into Terra Sanctum: +1100 MP, +60 INT)', color: 'border-purple-600/50' },
        { key: 'shield', name: 'Aegis Shield', price: 220, desc: '+15 Health Regen / Armor (3x Merges into Aether Scale: +48 Armor, +550 HP)', color: 'border-amber-600/50' },
        { key: 'corona', name: 'Corona Ignifera', price: 280, desc: '+30 DMG, +200 HP (3x Merges into Corona Umbra: +90 DMG, +600 HP)', color: 'border-orange-500/50' },
        { key: 'fulgur', name: 'Fulgur Stone', price: 240, desc: '+25 INT, +250 Mana (3x Merges into Fulgur Mortis: +80 INT, +800 MP)', color: 'border-yellow-400/50' },
        { key: 'magic_reborn', name: 'Magic Reborn', price: 300, desc: 'One-time potion: Halves respawn time or +10 HP (3x Merges into Mortis Ultima: Divine Instant Revive)', color: 'border-blue-600/50' }
      ];

      shopItems.forEach(item => {
        const itemImages = {
          blade: 'aether-gladius.png',
          boots: 'lux-feather.png',
          heart: 'silva-heart.png',
          scepter: 'vita-mindza.png',
          shield: 'ventus-aegis.png',
          corona: 'corona-ignifera.png',
          fulgur: 'fulgur-stone.png',
          magic_reborn: 'aqua-sanctum.png'
        };
        const imageFile = itemImages[item.key] || 'aether-gladius.png';
        const imagePath = `assets/textures/moba/invertory/${imageFile}`;

        const card = document.createElement('div');
        card.className = `p-3 border rounded-lg bg-slate-900/90 hover:bg-slate-800 transition-all ${item.color} flex items-center space-x-3 cursor-pointer group`;
        card.ondblclick = () => this.buyMobaItem(item.key);
        card.innerHTML = `
          <div class="w-12 h-12 bg-cover bg-center rounded border border-white/10 shrink-0" style="background-image: url('${imagePath}');"></div>
          <div class="flex-1 flex flex-col justify-between h-full">
            <div>
              <div class="font-bold text-slate-100 text-xs">${item.name}</div>
              <div class="text-[10px] text-slate-400 mt-0.5 leading-snug">${item.desc}</div>
            </div>
            <div class="flex items-center justify-between mt-1.5">
              <span class="text-[10px] text-amber-400 font-bold font-mono">🪙 ${item.price} Gold</span>
              <button class="moba-shop-buy-btn bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[9px] py-0.5 px-2 rounded active:scale-95 transition-all cursor-pointer" data-item-key="${item.key}" data-item-price="${item.price}" onclick="app.buyMobaItem('${item.key}')">BUY</button>
            </div>
          </div>
        `;
        shopContainer.appendChild(card);
      });
      this.updateMobaShopUI();
    }

    // Connect Keyboard input listener hooks for abilities Q, W, E, R or 1, 2, 3, 4, or B for Shop
    if (this._mobaKeyHandler) window.removeEventListener('keydown', this._mobaKeyHandler);
    this._mobaKeyHandler = (e) => {
      if (!this.mobaState || !this.mobaState.playing) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const key = e.key.toLowerCase();
      if (key === 'q' || key === '1') this.castMobaSpell(0);
      else if (key === 'w' || key === '2') this.castMobaSpell(1);
      else if (key === 'e' || key === '3') this.castMobaSpell(2);
      else if (key === 'r' || key === '4') this.castMobaSpell(3);
      else if (key === 'b') {
        const modalShop = document.getElementById('moba-shop-modal');
        if (modalShop) {
          const isOpen = modalShop.style.display === 'flex' && !modalShop.classList.contains('hidden');
          if (isOpen) {
            modalShop.classList.add('hidden');
            modalShop.style.display = 'none';
            this.mobaPlaySound('back');
          } else {
            modalShop.classList.remove('hidden');
            modalShop.style.display = 'flex';
            this.updateMobaShopUI();
            this.mobaPlaySound('select');
          }
        }
      }
    };
    window.addEventListener('keydown', this._mobaKeyHandler);

    // Setup direct mouse and touch listener on Canvas for movement/attacks
    if (this._mobaCtxMenuHandler) this.canvas.removeEventListener('contextmenu', this._mobaCtxMenuHandler);
    this._mobaCtxMenuHandler = (e) => {
      if (this.state.demoScene === 'moba') {
        e.preventDefault();
      }
    };
    this.canvas.addEventListener('contextmenu', this._mobaCtxMenuHandler);

    // Desktop Mouse Drag / Click Handler for MOBA
    this._mobaMouseState = { isDown: false, startX: 0, startY: 0, lastX: 0, lastY: 0, hasDragged: false };
    if (this._mobaMouseDownHandler) this.canvas.removeEventListener('mousedown', this._mobaMouseDownHandler);
    this._mobaMouseDownHandler = (e) => {
      if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;
      if (e.target !== this.canvas) return;
      if (e.button === 0 || e.button === 2) { // Left or Right click
        const isMobile = this.isMobileDevice();
        const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);
        const isFirstPerson = zoom <= 3.5;

        this._mobaMouseState.isDown = true;
        this._mobaMouseState.startX = e.clientX;
        this._mobaMouseState.startY = e.clientY;
        this._mobaMouseState.lastX = e.clientX;
        this._mobaMouseState.lastY = e.clientY;
        this._mobaMouseState.hasDragged = false;

        if (!isFirstPerson) {
          // In RTS top-down mode: immediate response on click
          const rect = this.canvas.getBoundingClientRect();
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;
          this.mobaHandleGroundClick(mx, my);
        }
      }
    };
    this.canvas.addEventListener('mousedown', this._mobaMouseDownHandler);

    if (this._mobaMouseMoveHandler) window.removeEventListener('mousemove', this._mobaMouseMoveHandler);
    this._mobaMouseMoveHandler = (e) => {
      if (!this._mobaMouseState || !this._mobaMouseState.isDown) return;
      if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;

      const isMobile = this.isMobileDevice();
      const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);
      const isFirstPerson = zoom <= 3.5;

      if (isFirstPerson) {
        const dx = e.clientX - this._mobaMouseState.lastX;
        this._mobaMouseState.lastX = e.clientX;
        this._mobaMouseState.lastY = e.clientY;

        const totalDist = Math.hypot(e.clientX - this._mobaMouseState.startX, e.clientY - this._mobaMouseState.startY);
        if (totalDist > 4 || this._mobaMouseState.hasDragged) {
          this._mobaMouseState.hasDragged = true;
          this._mobaLastManualRotateTime = Date.now();

          const invX = this.state.invertMouseX ? -1 : 1;
          const sens = 0.0065;
          const deltaYaw = dx * sens * invX;

          this.mobaState.currentYaw = (this.mobaState.currentYaw || 0) + deltaYaw;
          while (this.mobaState.currentYaw > Math.PI) this.mobaState.currentYaw -= Math.PI * 2;
          while (this.mobaState.currentYaw < -Math.PI) this.mobaState.currentYaw += Math.PI * 2;
          this.mobaState.rotation = this.mobaState.currentYaw;

          this.mobaState.targetPos = null;
          this.mobaState.targetEntity = null;
          this.updateMobaCamera();
        }
      }
    };
    window.addEventListener('mousemove', this._mobaMouseMoveHandler);

    if (this._mobaMouseUpHandler) window.removeEventListener('mouseup', this._mobaMouseUpHandler);
    this._mobaMouseUpHandler = (e) => {
      if (!this._mobaMouseState || !this._mobaMouseState.isDown) return;
      const isMobile = this.isMobileDevice();
      const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);
      const isFirstPerson = zoom <= 3.5;

      if (isFirstPerson && !this._mobaMouseState.hasDragged) {
        const rect = this.canvas.getBoundingClientRect();
        const mx = this._mobaMouseState.startX - rect.left;
        const my = this._mobaMouseState.startY - rect.top;
        this.mobaHandleGroundClick(mx, my);
      }
      this._mobaMouseState.isDown = false;
      this._mobaMouseState.hasDragged = false;
    };
    window.addEventListener('mouseup', this._mobaMouseUpHandler);

    // Mobile Touch Controllers: Touchstart, Touchmove (Swipe to Rotate in First-Person), Touchend
    this._mobaTouchState = {
      active: false,
      touchId: null,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      startTime: 0,
      hasRotated: false
    };

    if (this._mobaTouchStartHandler) this.canvas.removeEventListener('touchstart', this._mobaTouchStartHandler);
    if (this._mobaTouchHandler) this.canvas.removeEventListener('touchstart', this._mobaTouchHandler);
    this._mobaTouchStartHandler = (e) => {
      if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;
      if (e.target !== this.canvas) return;

      // Two-finger pinch to zoom gesture handled by pinchZoomState
      if (e.touches && e.touches.length >= 2) {
        this._mobaTouchState.active = false;
        return;
      }
      if (this.pinchZoomState && this.pinchZoomState.active) {
        this._mobaTouchState.active = false;
        return;
      }
      if (this.pinchZoomState && this.pinchZoomState.lastPinchTime && (Date.now() - this.pinchZoomState.lastPinchTime < 400)) {
        this._mobaTouchState.active = false;
        return;
      }

      if (e.touches && e.touches.length === 1) {
        const touch = e.touches[0];
        const isMobile = this.isMobileDevice();
        const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);
        const isFirstPerson = zoom <= 3.5;

        this._mobaTouchState.active = true;
        this._mobaTouchState.touchId = touch.identifier;
        this._mobaTouchState.startX = touch.clientX;
        this._mobaTouchState.startY = touch.clientY;
        this._mobaTouchState.lastX = touch.clientX;
        this._mobaTouchState.lastY = touch.clientY;
        this._mobaTouchState.startTime = Date.now();
        this._mobaTouchState.hasRotated = false;

        if (!isFirstPerson) {
          // Classic top-down RTS view: immediate click response
          const rect = this.canvas.getBoundingClientRect();
          const mx = touch.clientX - rect.left;
          const my = touch.clientY - rect.top;
          this.mobaHandleGroundClick(mx, my);
        }
      }
    };
    this.canvas.addEventListener('touchstart', this._mobaTouchStartHandler, { passive: true });

    if (this._mobaTouchMoveHandler) {
      this.canvas.removeEventListener('touchmove', this._mobaTouchMoveHandler);
      window.removeEventListener('touchmove', this._mobaTouchMoveHandler);
    }
    this._mobaTouchMoveHandler = (e) => {
      if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;
      if (!this._mobaTouchState || !this._mobaTouchState.active) return;
      if (this.pinchZoomState && this.pinchZoomState.active) return;
      if (e.touches && e.touches.length >= 2) return;

      let currentTouch = null;
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].identifier === this._mobaTouchState.touchId) {
          currentTouch = e.touches[i];
          break;
        }
      }
      if (!currentTouch) return;

      const dx = currentTouch.clientX - this._mobaTouchState.lastX;
      const dy = currentTouch.clientY - this._mobaTouchState.lastY;
      this._mobaTouchState.lastX = currentTouch.clientX;
      this._mobaTouchState.lastY = currentTouch.clientY;

      const totalDist = Math.hypot(
        currentTouch.clientX - this._mobaTouchState.startX,
        currentTouch.clientY - this._mobaTouchState.startY
      );

      const isMobile = this.isMobileDevice();
      const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);
      const isFirstPerson = zoom <= 3.5;

      if (isFirstPerson) {
        // Simple moving touchmove to rotate left or right
        if (totalDist > 5 || this._mobaTouchState.hasRotated) {
          this._mobaTouchState.hasRotated = true;
          this._mobaLastManualRotateTime = Date.now();

          const invX = this.state.invertMouseX ? -1 : 1;
          const sens = 0.0075;
          const deltaYaw = dx * sens * invX;

          this.mobaState.currentYaw = (this.mobaState.currentYaw || 0) + deltaYaw;
          while (this.mobaState.currentYaw > Math.PI) this.mobaState.currentYaw -= Math.PI * 2;
          while (this.mobaState.currentYaw < -Math.PI) this.mobaState.currentYaw += Math.PI * 2;
          this.mobaState.rotation = this.mobaState.currentYaw;

          // Free up target coordinates so hero steers directly into player's rotation
          this.mobaState.targetPos = null;
          this.mobaState.targetEntity = null;

          // Real-time camera matrix update
          this.updateMobaCamera();

          if (e.cancelable) {
            e.preventDefault();
          }
        }
      }
    };
    this.canvas.addEventListener('touchmove', this._mobaTouchMoveHandler, { passive: false });
    window.addEventListener('touchmove', this._mobaTouchMoveHandler, { passive: false });

    if (this._mobaTouchEndHandler) {
      this.canvas.removeEventListener('touchend', this._mobaTouchEndHandler);
      this.canvas.removeEventListener('touchcancel', this._mobaTouchEndHandler);
      window.removeEventListener('touchend', this._mobaTouchEndHandler);
      window.removeEventListener('touchcancel', this._mobaTouchEndHandler);
    }
    this._mobaTouchEndHandler = (e) => {
      if (!this._mobaTouchState || !this._mobaTouchState.active) return;

      let endedTouch = null;
      if (e.changedTouches) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this._mobaTouchState.touchId) {
            endedTouch = e.changedTouches[i];
            break;
          }
        }
      }
      if (!endedTouch && e.type !== 'touchcancel') return;

      const isMobile = this.isMobileDevice();
      const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);
      const isFirstPerson = zoom <= 3.5;

      // If in First-Person mode and finger was not dragged/swiped: clean stationary tap!
      if (isFirstPerson && !this._mobaTouchState.hasRotated) {
        const rect = this.canvas.getBoundingClientRect();
        const mx = this._mobaTouchState.startX - rect.left;
        const my = this._mobaTouchState.startY - rect.top;
        this.mobaHandleGroundClick(mx, my);
      }

      this._mobaTouchState.active = false;
      this._mobaTouchState.touchId = null;
      this._mobaTouchState.hasRotated = false;
    };
    this.canvas.addEventListener('touchend', this._mobaTouchEndHandler, { passive: true });
    this.canvas.addEventListener('touchcancel', this._mobaTouchEndHandler, { passive: true });
    window.addEventListener('touchend', this._mobaTouchEndHandler, { passive: true });
    window.addEventListener('touchcancel', this._mobaTouchEndHandler, { passive: true });

    // Register WebSockets event listeners
    if (this._unsubMobaList) this._unsubMobaList();
    if (this._unsubMobaState) this._unsubMobaState();
    if (this._unsubMobaAction) this._unsubMobaAction();
    if (this._unsubMobaCreateSuccess) this._unsubMobaCreateSuccess();
    if (this._unsubMobaError) this._unsubMobaError();

    this._unsubMobaCreateSuccess = this.net.on('moba:create_success', (partyId) => {
      this.joinMobaParty(partyId);
      this.setMobaMobileView('draft');
    });

    this._unsubMobaError = this.net.on('moba:error', (errMsg) => {
      console.warn("[MOBA Matchmaking Error]", errMsg);
      this.log(`⚠️ ${errMsg}`, "error");
      const toast = document.getElementById('moba-error-toast');
      if (toast) {
        toast.textContent = `⚠️ ${errMsg}`;
        toast.style.display = 'block';
        setTimeout(() => {
          toast.style.display = 'none';
        }, 5000);
      }
    });

    this._unsubMobaList = this.net.on('moba:parties_list', (data) => {
      if (!this.mobaState) return;
      let parties = [];
      if (Array.isArray(data)) {
        parties = data;
      } else if (data && Array.isArray(data.parties)) {
        parties = data.parties;
      } else if (data && data.payload && Array.isArray(data.payload)) {
        parties = data.payload;
      }
      
      // Ensure each party has a teams property grouping RED and BLACK players
      parties.forEach(p => {
        if (!p.teams) {
          p.teams = {
            RED: p.players ? p.players.filter(pl => pl.team === 'RED') : [],
            BLACK: p.players ? p.players.filter(pl => pl.team === 'BLACK') : []
          };
        }
      });
      
      this.mobaState.partiesList = parties;
      this.mobaRenderPartiesListUI();
    });

    this._unsubMobaState = this.net.on('moba:party_state', (party) => {
      if (!party || !this.mobaState) return;
      
      // Ensure the teams property is built dynamically from players list if not provided by server
      if (!party.teams) {
        party.teams = {
          RED: party.players ? party.players.filter(p => p.team === 'RED') : [],
          BLACK: party.players ? party.players.filter(p => p.team === 'BLACK') : []
        };
      }
      
      this.mobaState.party = party;
      this.mobaState.activePartyId = party.id;
      
      // Determine our local team
      const meInRed = party.teams.RED.find(p => p.id === this.net.localPlayerId);
      const meInBlack = party.teams.BLACK.find(p => p.id === this.net.localPlayerId);
      if (meInRed) this.mobaState.team = 'RED';
      else if (meInBlack) this.mobaState.team = 'BLACK';

      // Lock-in state sync
      const me = meInRed || meInBlack;
      if (me && me.hero) {
        this.mobaState.lockedHero = me.hero;
      }

      // Check if match transition happened
      if (party.status === 'playing' && !this.mobaState.playing) {
        this.startMobaMatch(party);
      }

      this.mobaRenderLobbyUI(party);
    });

    this._unsubMobaAction = this.net.on('moba:action', (data) => {
      // Receive state sync update from the authoritative server
      if (data && data.state) {
        this.mobaSyncGameState(data.state);
      }
      if (data && data.action) {
        const act = data.action;
        if (act.type === 'set_inactive' && this.mobaState && this.mobaState.players) {
          const p = this.mobaState.players.find(player => player.id === act.playerId);
          if (p) {
            p.inactive = act.inactive;
            this.log(`👤 Player [${p.name || p.id}] has become ${act.inactive ? 'INACTIVE (damage halved)' : 'ACTIVE'}.`, act.inactive ? "info" : "success");
          }
        }
      }
    });

    // Query active games
    this.net.send('moba:get_parties', {});

    this.selectMobaHero('Arissa');

    const placeholder = document.getElementById('moba-lobby-placeholder');
    const activePanel = document.getElementById('moba-lobby-active-panel');
    if (placeholder && activePanel) {
      placeholder.style.display = 'flex';
      activePanel.style.display = 'none';
    }

    // Set initial view on mobile to Battle Arenas / Rooms so Join & Create are initially shown
    const isMobile = window.innerWidth < 640 || this.isMobileDevice();
    this.setMobaMobileView(isMobile ? 'rooms' : 'draft');

    // Initialize sound effects flag if not defined
    if (this.mobaEffectsEnabled === undefined) {
      this.mobaEffectsEnabled = true;
    }

    // Bind music toggle buttons
    const btnMusicLobby = document.getElementById('moba-btn-toggle-music');
    if (btnMusicLobby) {
      btnMusicLobby.onclick = (e) => {
        if (e) e.stopPropagation();
        this.mobaToggleMusic();
      };
    }
    const btnMusicGame = document.getElementById('moba-game-btn-toggle-music');
    if (btnMusicGame) {
      btnMusicGame.onclick = (e) => {
        if (e) e.stopPropagation();
        this.mobaToggleMusic();
      };
    }

    // Bind sound effects toggle buttons
    const btnSfxLobby = document.getElementById('moba-btn-toggle-effects');
    if (btnSfxLobby) {
      btnSfxLobby.onclick = (e) => {
        if (e) e.stopPropagation();
        this.mobaToggleEffects();
      };
    }
    const btnSfxGame = document.getElementById('moba-game-btn-toggle-effects');
    if (btnSfxGame) {
      btnSfxGame.onclick = (e) => {
        if (e) e.stopPropagation();
        this.mobaToggleEffects();
      };
    }

    // Bind About modal buttons
    const btnAboutTag = document.getElementById('moba-btn-about-tag');
    if (btnAboutTag) {
      btnAboutTag.onclick = (e) => {
        if (e) e.stopPropagation();
        this.showMobaAbout();
      };
    }
    const btnAboutLobby = document.getElementById('moba-btn-about');
    if (btnAboutLobby) {
      btnAboutLobby.onclick = (e) => {
        if (e) e.stopPropagation();
        this.showMobaAbout();
      };
    }
    const btnAboutGame = document.getElementById('moba-game-btn-about');
    if (btnAboutGame) {
      btnAboutGame.onclick = (e) => {
        if (e) e.stopPropagation();
        this.showMobaAbout();
      };
    }
    const btnCloseAbout = document.getElementById('moba-btn-close-about');
    if (btnCloseAbout) {
      btnCloseAbout.onclick = (e) => {
        if (e) e.stopPropagation();
        this.hideMobaAbout();
      };
    }
    const btnAboutOk = document.getElementById('moba-btn-about-ok');
    if (btnAboutOk) {
      btnAboutOk.onclick = (e) => {
        if (e) e.stopPropagation();
        this.hideMobaAbout();
      };
    }

    if (this.updateFPSOverlays) {
      this.updateFPSOverlays();
    }
  }


  showMobaAbout() {
    const modal = document.getElementById('moba-about-modal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.style.display = 'flex';
      this.mobaPlaySound('select');
    }
  }

  hideMobaAbout() {
    const modal = document.getElementById('moba-about-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.display = 'none';
      this.mobaPlaySound('back');
    }
  }

  updateProjectTabs() {
    const ds = this.state.demoScene || '';
    const isSlidingPuzzle = ds === 'sliding_puzzle';
    const isPlinko = ds === 'plinko';
    const isRoulette = ds === 'roulette';
    const isPong = ds === 'pong';
    const isMinigames = isSlidingPuzzle || isPlinko || isRoulette || isPong;
    const isMoba = ds === 'moba';
    const isFPS = (this.state.cameraMode === 3 || ds === 'fps_shooter') && !isMinigames && !isMoba;

    // The project page layout ALWAYS remains visible with proper flex column layout
    const projLayout = document.querySelector('.project-page-layout');
    if (projLayout) {
      projLayout.style.display = 'flex';
      projLayout.style.flexDirection = 'column';
    }

    // Keep all project tabs visible and accessible to the user
    const allSubtabBtns = document.querySelectorAll('.proj-subtab-btn');
    allSubtabBtns.forEach(btn => {
      btn.style.display = '';
    });

    // Auto-select the most relevant subtab if user hasn't explicitly clicked one yet
    const activeBtn = document.querySelector('.proj-subtab-btn.active');
    if (!activeBtn || !this._userSelectedProjectSubtab) {
      let targetSubtab = 'scene-objects';
      if (isMoba) targetSubtab = 'moba-dashboard';
      else if (isMinigames) targetSubtab = 'minigames-dashboard';
      else if (isFPS) targetSubtab = 'map-settings';

      if (typeof this.activateProjectSubtab === 'function') {
        this.activateProjectSubtab(targetSubtab);
      }
    }

    // Sync stats displays for MOBA
    if (isMoba) {
      const lvlEl = document.getElementById('moba-dash-level');
      const dmgEl = document.getElementById('moba-dash-damage');
      const rangeEl = document.getElementById('moba-dash-range');
      const speedEl = document.getElementById('moba-dash-speed');
      const buffsEl = document.getElementById('moba-dash-buffs');

      if (this.mobaState && this.mobaState.heroStats) {
        if (lvlEl) lvlEl.textContent = `Level ${this.mobaState.heroStats.level || 1}`;
        if (dmgEl) dmgEl.textContent = `${this.mobaState.heroStats.damage || 55} AD`;
        if (rangeEl) rangeEl.textContent = `${this.mobaState.heroStats.attackRange || 1.5} Units`;
        if (speedEl) speedEl.textContent = `${(this.mobaState.heroStats.speed || 6.2).toFixed(1)} Units/s`;
        
        let activeBuffs = [];
        if (this._mobaGodMode) activeBuffs.push('✨ God Mode');
        if (this._mobaOneShot) activeBuffs.push('🔥 One-Shot');
        if (this._mobaSuperSpeed) activeBuffs.push('⚡ Super Speed');
        if (this.mobaState.heroStats.hasWeapon) activeBuffs.push('⚔️ Demonic Glaive');
        if (this.mobaState.heroStats.hasBoots) activeBuffs.push('🥾 Hermes Boots');
        if (this.mobaState.heroStats.hasShield) activeBuffs.push('🛡️ Aegis Shield');

        if (buffsEl) {
          buffsEl.textContent = activeBuffs.length > 0 ? activeBuffs.join(', ') : 'No Buffs Active';
          buffsEl.className = activeBuffs.length > 0 ? 'font-bold text-amber-400 text-[11px]' : 'text-slate-500 italic text-[11px]';
        }
      }
    }
  }


  mobaInjectGold(amount) {
    if (this.mobaState && this.mobaState.playing) {
      this.mobaState.gold = (this.mobaState.gold || 0) + amount;
      this.log(`💰 Dev Hack: Injected ${amount} Gold!`, "success");
      this.mobaPlaySound('confirm');
      this.updateProjectTabs();
      this.updateMobaShopUI(this.mobaState.gold);
    } else {
      this.log("⚠️ No active MOBA match running.", "error");
    }
  }

  mobaResetCooldowns() {
    if (this.mobaState && this.mobaState.spellsCooldown) {
      this.mobaState.spellsCooldown = [0, 0, 0, 0];
      this.log("⏳ Dev Hack: Cleared all Ability Cooldowns!", "success");
      this.mobaPlaySound('confirm');
      this.updateProjectTabs();
    } else {
      this.log("⚠️ No active MOBA match running.", "error");
    }
  }

  mobaInstaKillCreeps() {
    if (this.mobaState && this.mobaState.creeps) {
      const myTeam = this.mobaState.team;
      const enemyTeam = myTeam === 'RED' ? 'BLACK' : 'RED';
      let count = 0;
      this.mobaState.creeps.forEach(c => {
        if (c.team === enemyTeam && c.hp > 0) {
          c.hp = 0;
          count++;
        }
      });
      this.log(`💀 Dev Hack: Annihilated ${count} enemy creeps!`, "success");
      this.mobaPlaySound('explosion');
      this.updateProjectTabs();
    } else {
      this.log("⚠️ No active MOBA match running.", "error");
    }
  }

  mobaSetSpawnInterval(val) {
    const ms = parseInt(val, 10) || 30000;
    if (this.mobaState) {
      this.mobaState.spawnIntervalMs = ms;
      this.log(`⏳ Creep spawn interval adjusted to ${ms / 1000} seconds.`, "info");
      this.mobaPlaySound('select');
    }
  }

  mobaToggleGodMode() {
    this._mobaGodMode = !this._mobaGodMode;
    const btn = document.getElementById('moba-dash-toggle-god');
    if (btn) {
      btn.textContent = this._mobaGodMode ? 'ON' : 'OFF';
      btn.className = this._mobaGodMode 
        ? "bg-gradient-to-r from-amber-600 to-amber-500 text-slate-950 font-black px-3 py-1 rounded-lg active:scale-95 transition-all cursor-pointer shadow-[0_0_10px_rgba(245,158,11,0.3)]"
        : "bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold px-3 py-1 rounded-lg";
    }
    this.log(`✨ God Mode: ${this._mobaGodMode ? 'ENABLED (Damage Immature)' : 'DISABLED'}`, "info");
    this.mobaPlaySound('confirm');
    this.updateProjectTabs();
  }

  mobaToggleOneShot() {
    this._mobaOneShot = !this._mobaOneShot;
    const btn = document.getElementById('moba-dash-toggle-oneshot');
    if (btn) {
      btn.textContent = this._mobaOneShot ? 'ON' : 'OFF';
      btn.className = this._mobaOneShot 
        ? "bg-gradient-to-r from-amber-600 to-amber-500 text-slate-950 font-black px-3 py-1 rounded-lg active:scale-95 transition-all cursor-pointer shadow-[0_0_10px_rgba(245,158,11,0.3)]"
        : "bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold px-3 py-1 rounded-lg";
    }
    this.log(`🔥 One-Shot attacks: ${this._mobaOneShot ? 'ENABLED (9999 True Damage)' : 'DISABLED'}`, "info");
    this.mobaPlaySound('confirm');
    this.updateProjectTabs();
  }

  mobaToggleSuperSpeed() {
    this._mobaSuperSpeed = !this._mobaSuperSpeed;
    if (this.recalculateMobaHeroStatsFromInventory) {
      this.recalculateMobaHeroStatsFromInventory();
    } else if (this.mobaState && this.mobaState.heroStats) {
      this.mobaState.heroStats.speed = this._mobaSuperSpeed ? (6.2 * 1.3) : 6.2;
    }
    const btn = document.getElementById('moba-dash-toggle-speed');
    if (btn) {
      btn.textContent = this._mobaSuperSpeed ? 'ON' : 'OFF';
      btn.className = this._mobaSuperSpeed 
        ? "bg-gradient-to-r from-amber-600 to-amber-500 text-slate-950 font-black px-3 py-1 rounded-lg active:scale-95 transition-all cursor-pointer shadow-[0_0_10px_rgba(245,158,11,0.3)]"
        : "bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold px-3 py-1 rounded-lg";
    }
    this.log(`⚡ Speed Boost: ${this._mobaSuperSpeed ? 'ENABLED (1.3x)' : 'DISABLED'}`, "info");
    this.mobaPlaySound('confirm');
    this.updateProjectTabs();
  }

  setArcadeSpeed(val) {
    const mult = parseFloat(val) || 1.0;
    this.arcadeSpeedMultiplier = mult;
    this.log(`⚙️ Arcade target physics speed scaled to ${mult}x.`, "info");
  }

  injectArcadeCredits() {
    if (this.setCredits) {
      this.setCredits((this.credits || 0) + 100);
    } else if (this.addSlotCredits) {
      this.addSlotCredits(100);
    } else {
      if (this.state) {
        this.state.credits = (this.state.credits || 0) + 100;
        this.state.userCoins = (this.state.userCoins || 0) + 100;
        this.state.userBalance = (this.state.userBalance || 0) + 100;
      }
    }
    this.log("💰 Injected 100 Arcade Credits / Tokens!", "success");
    this.mobaPlaySound('confirm');
  }


  joinMobaParty(partyId) {
    const nameInput = document.getElementById('moba-player-name-input');
    const playerName = nameInput ? nameInput.value.trim() : `HeroPlayer_${Math.floor(100 + Math.random() * 900)}`;
    this.net.send('moba:join_party', {
      partyId,
      playerId: this.net.localPlayerId,
      playerName: playerName || `HeroPlayer_${Math.floor(100 + Math.random() * 900)}`
    });
    this.mobaPlaySound('select');

    // On mobile, switch to hero selection draft and reveal the compact lobby minibar
    this.setMobaMobileView('draft');
    const minibar = document.getElementById('moba-lobby-minibar');
    if (minibar) minibar.classList.remove('hidden');
  }

  leaveMobaParty() {
    if (this.mobaState && this.mobaState.activePartyId) {
      this.net.send('moba:leave_party', { partyId: this.mobaState.activePartyId });
    }
    if (this.mobaState) {
      this.mobaState.activePartyId = null;
      this.mobaState.party = null;
      this.mobaState.playing = false;
      this.mobaState.winner = null;
      this.mobaState.lockedHero = null;
      this.mobaState.deathTimestamp = null;
      this.mobaState.corpsePos = null;
    }
    this._playerRespawnRemaining = 0;
    
    const placeholder = document.getElementById('moba-lobby-placeholder');
    const activePanel = document.getElementById('moba-lobby-active-panel');
    if (placeholder && activePanel) {
      placeholder.style.display = 'flex';
      activePanel.style.display = 'none';
    }

    const minibar = document.getElementById('moba-lobby-minibar');
    if (minibar) minibar.classList.add('hidden');

    const startupMenu = document.getElementById('moba-startup-menu');
    if (startupMenu) {
      startupMenu.classList.remove('hidden');
      startupMenu.style.display = 'flex';
    }
    const mobaOverlay = document.getElementById('moba-overlay');
    if (mobaOverlay) {
      mobaOverlay.classList.add('hidden');
      mobaOverlay.style.display = 'none';
    }
    const mobaHud = document.getElementById('moba-hud');
    if (mobaHud) {
      mobaHud.classList.add('hidden');
      mobaHud.style.display = 'none';
    }
    const respOverlay = document.getElementById('moba-respawn-overlay');
    if (respOverlay) {
      respOverlay.classList.add('hidden');
      respOverlay.style.display = 'none';
    }
    const modalGameover = document.getElementById('moba-gameover-modal');
    if (modalGameover) {
      modalGameover.classList.add('hidden');
      modalGameover.style.display = 'none';
    }
    const isMobile = window.innerWidth < 640 || this.isMobileDevice();
    this.setMobaMobileView(isMobile ? 'rooms' : 'draft');

    if (this.updateFPSOverlays) this.updateFPSOverlays();

    // Query active games list
    this.net.send('moba:get_parties', {});
  }


  mobaSyncGameState(serverState) {
    if (!this.mobaState || !this.mobaState.playing) return;

    if (serverState.towers) {
      serverState.towers.forEach(t => {
        const found = this.mobaState.towers.find(localT => localT.id === t.id);
        if (found) found.hp = t.hp;
      });
    }

    if (serverState.trons) {
      this.mobaState.trons.RED.hp = serverState.trons.RED;
      this.mobaState.trons.BLACK.hp = serverState.trons.BLACK;
    }

    if (serverState.players) {
      this.mobaState.players = serverState.players;
      const me = serverState.players.find(p => p.id === this.net.localPlayerId);
      if (me) {
        this.mobaState.heroStats.hp = me.hp;
        this.mobaState.heroStats.mp = Math.min(this.mobaState.heroStats.mp, this.mobaState.heroStats.maxMp);
        this.mobaState.currentPos = [me.pos[0], 0, me.pos[2]];
      }
    }

    if (serverState.winner && !this.mobaState.winner) {
      this.mobaState.winner = serverState.winner;
      this.mobaPlaySound('victory');
      const modalGameover = document.getElementById('moba-gameover-modal');
      const textWinner = document.getElementById('moba-gameover-title');
      if (modalGameover && textWinner) {
        textWinner.textContent = `${serverState.winner.toUpperCase()} TEAM WINS!`;
        modalGameover.classList.remove('hidden');
        modalGameover.style.display = 'flex';
      }
    }
  }

  updateMobaGame(dt) {
    if (!this.mobaState) return;

    // Lobby preview character showroom / camera interpolation
    if (!this.mobaState.playing) {
      const isMobile = this.isMobileDevice();
      this.state.camTarget[0] = 0.0;
      this.state.camTarget[1] = isMobile ? 1.15 : 1.1;
      this.state.camTarget[2] = 0.0;
      this.state.camRadius = isMobile ? 5.2 : 4.4;
      this.state.camPitch = 0.02;
      this.state.camYaw = 0.0;
      return;
    }

    // =========================================================================
    // ACTIVE GAME STATE UPDATE (dt ticks)
    // =========================================================================

    // Hero is ALWAYS locked in exact middle center of screen
    const playerPos = this.mobaState.currentPos;
    this.updateMobaCamera();

    // Ensure Main Light follows the player hero (exact middle of screen) with big radius covering whole screen
    if (this.sceneEntities) {
      let playerSpotlight = this.sceneEntities.find(e => e.id === 'playerSpotlight');
      if (!playerSpotlight) {
        playerSpotlight = {
          id: 'playerSpotlight',
          isLight: true,
          lightType: 'spot',
          pos: [playerPos[0], 14.0, playerPos[2]],
          lightDir: [0, -1, 0],
          color: [1.2, 1.15, 1.05],
          intensity: 45.0,
          spotCutoff: Math.cos(65 * Math.PI / 180), // wide cone covering viewport
          outerCutoff: Math.cos(78 * Math.PI / 180)
        };
        this.sceneEntities.push(playerSpotlight);
      } else {
        playerSpotlight.pos[0] = playerPos[0];
        playerSpotlight.pos[1] = 14.0;
        playerSpotlight.pos[2] = playerPos[2];
        playerSpotlight.lightDir = [0, -1, 0];
        playerSpotlight.intensity = 45.0;
        playerSpotlight.spotCutoff = Math.cos(65 * Math.PI / 180);
        playerSpotlight.outerCutoff = Math.cos(78 * Math.PI / 180);
      }

      let playerMainPointLight = this.sceneEntities.find(e => e.id === 'playerMainPointLight');
      if (!playerMainPointLight) {
        playerMainPointLight = {
          id: 'playerMainPointLight',
          isLight: true,
          lightType: 'point',
          pos: [playerPos[0], 7.5, playerPos[2]],
          color: [1.25, 1.22, 1.15],
          intensity: 48.0,
          radius: 46.0 // Large radius covering almost the whole screen
        };
        this.sceneEntities.push(playerMainPointLight);
      } else {
        playerMainPointLight.pos[0] = playerPos[0];
        playerMainPointLight.pos[1] = 7.5;
        playerMainPointLight.pos[2] = playerPos[2];
        playerMainPointLight.radius = 46.0;
        playerMainPointLight.intensity = 48.0;
      }
    }

    // Advance match clock
    this.mobaState.matchTimer = (this.mobaState.matchTimer || 0) + dt;

    // Advance screen shake timer
    if (this._mobaScreenShakeTimer && this._mobaScreenShakeTimer > 0) {
      this._mobaScreenShakeTimer = Math.max(0, this._mobaScreenShakeTimer - dt);
    }

    // Handle player respawn timer & countdown update
    if (this._playerRespawnRemaining !== undefined && this._playerRespawnRemaining > 0) {
      this._playerRespawnRemaining -= dt;
      
      const respCountdown = document.getElementById('moba-respawn-countdown');
      if (respCountdown) {
        respCountdown.textContent = `${Math.max(0, this._playerRespawnRemaining).toFixed(1)}s`;
      }

      if (this._playerRespawnRemaining <= 0) {
        this._playerRespawnRemaining = 0;
        
        // Hide overlay
        const respOverlay = document.getElementById('moba-respawn-overlay');
        if (respOverlay) {
          respOverlay.classList.add('hidden');
        }
        const shameBadge = document.getElementById('moba-shame-badge');
        if (shameBadge) {
          shameBadge.classList.add('hidden');
          shameBadge.classList.remove('flex');
        }

        // Scatter feasting ravens into the sky on respawn
        this.scatterCorpseRavens('player');
        this.mobaState.deathTimestamp = null;
        this.mobaState.corpsePos = null;

        // Restore health and mana
        if (this.mobaState.heroStats) {
          this.mobaState.heroStats.hp = this.mobaState.heroStats.maxHp;
          this.mobaState.heroStats.mp = this.mobaState.heroStats.maxMp;
          const basePos = this.mobaState.team === 'RED' ? [-46.5, 0, -46.5] : [46.5, 0, 46.5];
          this.mobaState.currentPos = [...basePos];
          this.mobaState.targetPos = null;
          this.mobaState.targetEntity = null;
          this.mobaState.currentTargetId = null;
          this.showMobaAlert("✨ RESPAWNED AT FOUNTAIN!");
          this.mobaPlaySound('confirm');
        }
      }

      // Force velocity to zero and walking to false when dead
      this.mobaState.velocity = [0, 0, 0];
      this.mobaState.isWalking = false;
      this.mobaState.targetPos = null;
      this.mobaState.targetEntity = null;
    }

    // Force inactivity when tab is inactive
    if (this.mobaState.inactive) {
      this.mobaState.velocity = [0, 0, 0];
      this.mobaState.isWalking = false;
      this.mobaState.targetPos = null;
      this.mobaState.targetEntity = null;
    }

    // Status effects and invisibility timers
    if (this.mobaState.stunnedTimer && this.mobaState.stunnedTimer > 0) {
      this.mobaState.stunnedTimer = Math.max(0, this.mobaState.stunnedTimer - dt);
      this.mobaState.velocity = [0, 0, 0];
      this.mobaState.isWalking = false;
    }
    if (this.mobaState.rootedTimer && this.mobaState.rootedTimer > 0) {
      this.mobaState.rootedTimer = Math.max(0, this.mobaState.rootedTimer - dt);
      this.mobaState.velocity = [0, 0, 0];
      this.mobaState.isWalking = false;
    }
    if (this.mobaState.invisibilityTimer && this.mobaState.invisibilityTimer > 0) {
      this.mobaState.invisibilityTimer = Math.max(0, this.mobaState.invisibilityTimer - dt);
    }
    if (this.mobaState.slowTimer && this.mobaState.slowTimer > 0) {
      this.mobaState.slowTimer = Math.max(0, this.mobaState.slowTimer - dt);
    }

    const isStunned = (this.mobaState.stunnedTimer || 0) > 0;
    const isRooted = (this.mobaState.rootedTimer || 0) > 0;
    const isStealthed = (this.mobaState.invisibilityTimer || 0) > 0;
    const isSlowed = (this.mobaState.slowTimer || 0) > 0;

    // Cooldown on player basic attack
    this.mobaState.attackTimer = Math.max(0, (this.mobaState.attackTimer || 0) - dt);

    const baseSpeed = (this.mobaState.heroStats && this.mobaState.heroStats.speed) || 6.2;
    let speed = baseSpeed * (isStealthed ? 1.35 : 1.0);
    if (isSlowed) {
      speed *= 0.45;
    }
    const attackRange = (this.mobaState.heroStats && this.mobaState.heroStats.attackRange) || 5.0;

    // 1. Player targeting & combat movement
    if (this._playerRespawnRemaining !== undefined && this._playerRespawnRemaining > 0) {
      // Do nothing, player is dead
    } else if (isStunned) {
      // Stunned: completely immobilized and silenced
      this.mobaState.velocity = [0, 0, 0];
      this.mobaState.isWalking = false;
    } else if (this.mobaState.targetEntity) {
      const target = this.mobaState.targetEntity;
      if (target.hp <= 0) {
        this.mobaState.targetEntity = null;
      } else {
        const dx = target.pos[0] - playerPos[0];
        const dz = target.pos[2] - playerPos[2];
        const dist = Math.hypot(dx, dz);
        const targetRad = this.getMobaTargetRadius(target);

        if (dist > attackRange + targetRad) {
          if (!isRooted) {
            // Walk into range
            const moveDist = Math.min(dist, speed * dt);
            playerPos[0] += (dx / dist) * moveDist;
            playerPos[2] += (dz / dist) * moveDist;
            this.resolveMobaCollision(playerPos, 0.7);
            this.mobaState.rotation = Math.atan2(dx, dz);
            this.mobaState.currentYaw = this.mobaState.rotation;
            this.mobaState.velocity = [(dx / dist) * speed, 0, (dz / dist) * speed];
            this.mobaState.isWalking = true;
            if (this.speechAnnouncer) {
              this.speechAnnouncer.notifyPlayerMove();
            }
          } else {
            this.mobaState.velocity = [0, 0, 0];
            this.mobaState.isWalking = false;
          }
        } else {
          // In range: stop and attack!
          this.mobaState.velocity = [0, 0, 0];
          this.mobaState.isWalking = false;
          this.mobaState.rotation = Math.atan2(dx, dz);
          this.mobaState.currentYaw = this.mobaState.rotation;

          if (this.mobaState.attackTimer <= 0) {
            this.mobaState.attackTimer = this.mobaState.heroStats.attackCooldown || 0.85;
            this.mobaState.lastAttackTime = performance.now();
            if (this.speechAnnouncer) {
              this.speechAnnouncer.triggerActionVoice('attack');
            }

            let isCrit = false;
            let totalDmg = this.mobaState.heroStats.damage || 55;
            if (this.mobaState.invisibilityTimer && this.mobaState.invisibilityTimer > 0) {
              isCrit = true;
              totalDmg += 140; // Critical shadow backstab
              this.mobaState.invisibilityTimer = 0; // Break stealth
              this.showMobaAlert("⚡ SHADOW BACKSTAB CRIT! +140", "text-amber-400");
              this.mobaPlaySound('hit');
            }

            const isRanged = attackRange > 3.0;
            if (isRanged) {
              if (!this.mobaState.projectiles) this.mobaState.projectiles = [];
              this.mobaState.projectiles.push({
                x: playerPos[0],
                y: 1.1,
                z: playerPos[2],
                targetEntity: target,
                speed: 18.0,
                damage: totalDmg,
                color: this.mobaState.team === 'RED' ? [1.0, 0.4, 0.1] : [0.2, 0.7, 1.0],
                attackerTeam: this.mobaState.team,
                isPlayer: true,
                attacker: 'player',
                isMagic: false,
                isCrit: isCrit
              });
            } else {
              this.applyMobaDamage(target, totalDmg, this.mobaState.team, false, isCrit, null, 0, 'player');
            }
          }
        }
      }
    } else if (this.mobaState.targetPos) {
      if (isRooted) {
        this.mobaState.velocity = [0, 0, 0];
        this.mobaState.isWalking = false;
      } else {
        const target = this.mobaState.targetPos;
        const dx = target[0] - playerPos[0];
        const dz = target[2] - playerPos[2];
        const dist = Math.hypot(dx, dz);

        if (dist > 0.25) {
          const moveDist = Math.min(dist, speed * dt);
          playerPos[0] += (dx / dist) * moveDist;
          playerPos[2] += (dz / dist) * moveDist;
          this.resolveMobaCollision(playerPos, 0.7);
          this.mobaState.rotation = Math.atan2(dx, dz);
          this.mobaState.currentYaw = this.mobaState.rotation;
          this.mobaState.velocity = [(dx / dist) * speed, 0, (dz / dist) * speed];
          this.mobaState.isWalking = true;
          if (this.speechAnnouncer) {
            this.speechAnnouncer.notifyPlayerMove();
          }
        } else {
          this.mobaState.velocity = [0, 0, 0];
          this.mobaState.isWalking = false;
          this.mobaState.targetPos = null;
        }
      }
    } else {
      this.mobaState.velocity = [0, 0, 0];
      this.mobaState.isWalking = false;

      // Auto-target nearest hostile if idle and within range + 1.2m
      if (!isStunned && this.mobaState.attackTimer <= 0) {
        const autoT = this.mobaAutoAcquireTarget();
        if (autoT) {
          this.mobaState.targetEntity = autoT;
        }
      }
    }

    // 2. Update all in-flight projectiles
    if (this.mobaState.projectiles && this.mobaState.projectiles.length > 0) {
      this.mobaState.projectiles = this.mobaState.projectiles.filter(proj => {
        const target = proj.targetEntity;
        if (!target || target.hp <= 0) return false;

        const targetPos = target.pos || (target === this.mobaState.heroStats ? this.mobaState.currentPos : null);
        if (!targetPos) return false;

        const dx = targetPos[0] - proj.x;
        const dy = (targetPos[1] || 0.8) - proj.y;
        const dz = targetPos[2] - proj.z;
        const dist = Math.hypot(dx, dy, dz);

        // Initialize trail history and ember sparks
        if (!proj.trail) proj.trail = [];
        if (!proj.sparks) proj.sparks = [];

        // Record trailing path points for continuous fire trail
        proj.trail.unshift({ x: proj.x, y: proj.y, z: proj.z, age: 0.0 });
        if (proj.trail.length > 14) proj.trail.pop();
        for (let i = 0; i < proj.trail.length; i++) {
          proj.trail[i].age += dt * 3.5;
        }

        // Spawn buoyant fiery sparks trailing in the wake of the fireball
        const sparkCount = Math.min(3, Math.floor(Math.random() * 3) + 1);
        for (let s = 0; s < sparkCount; s++) {
          proj.sparks.push({
            x: proj.x + (Math.random() - 0.5) * 0.25,
            y: proj.y + (Math.random() - 0.5) * 0.25,
            z: proj.z + (Math.random() - 0.5) * 0.25,
            vx: (Math.random() - 0.5) * 3.6,
            vy: Math.random() * 2.2 + 0.8,
            vz: (Math.random() - 0.5) * 3.6,
            life: 0.38 + Math.random() * 0.22,
            maxLife: 0.6,
            size: 0.09 + Math.random() * 0.07,
            color: proj.color || [1.0, 0.45, 0.1]
          });
        }

        // Advance active ember sparks
        proj.sparks = proj.sparks.filter(spk => {
          spk.x += spk.vx * dt;
          spk.y += spk.vy * dt;
          spk.z += spk.vz * dt;
          spk.life -= dt;
          return spk.life > 0;
        });

        if (dist <= proj.speed * dt + 0.35) {
          const projAttacker = proj.attacker || (proj.isPlayer ? 'player' : proj.attackerTeam);
          this.applyMobaDamage(target, proj.damage, proj.attackerTeam, proj.isSpell, false, null, 0, projAttacker);
          // Spawn fiery impact detonation
          if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
          this.mobaState.vfxBursts.push({
            x: targetPos[0],
            y: targetPos[1] || 0.8,
            z: targetPos[2],
            radius: proj.isTower ? 3.0 : 1.8,
            timer: 0.45,
            maxTimer: 0.45,
            type: 'fireExplosion',
            color: proj.color || [1.0, 0.45, 0.1],
            isMagic: !!proj.isMagic
          });
          return false;
        }

        proj.x += (dx / dist) * proj.speed * dt;
        proj.y += (dy / dist) * proj.speed * dt;
        proj.z += (dz / dist) * proj.speed * dt;
        return true;
      });
    }

    // 3. Update Creeps minion simulation
    this.updateMobaCreeps(dt);

    // 4. Update Towers cannon defense
    this.updateMobaTowers(dt);

    // 5. Update intelligent bot champions simulation
    if (this.mobaBotPlayEnabled !== false) {
      this.updateMobaBots(dt);
    }

    // 5b. Update advanced magic systems (sky meteors, clones, proximity mines)
    this.updateMobaAdvancedMagic(dt);

    // 5c. Update atmospheric ravens (flight paths, startle physics, ambient cawing)
    this.updateMobaRavens(dt);

    // 6. Resolve unit-to-unit soft separation
    this.resolveUnitSeparation();

    // =========================================================================
    // BASE FOUNTAIN HEALING ZONE
    // =========================================================================
    if (this.mobaState.playing && !this.mobaState.winner) {
      const healRateHP = 160.0; // 160 HP per second fast fountain healing
      const healRateMP = 100.0; // 100 MP per second

      // 1. Heal the local player if near their team's base fountain platform
      if (this.mobaState.heroStats && this.mobaState.heroStats.hp > 0) {
        const playerTeam = this.mobaState.team;
        const playerPos = this.mobaState.currentPos;
        const baseCenter = playerTeam === 'RED' ? [-49.5, 0, -49.5] : [49.5, 0, 49.5];
        const distToBase = Math.hypot(playerPos[0] - baseCenter[0], playerPos[2] - baseCenter[2]);

        // Healing radius strictly covers the fountain platform & courtyard (16.5m)
        if (distToBase < 16.5) {
          const stats = this.mobaState.heroStats;
          const oldHp = stats.hp;
          stats.hp = Math.min(stats.maxHp, stats.hp + dt * healRateHP);
          stats.mp = Math.min(stats.maxMp || 250, (stats.mp || 0) + dt * healRateMP);
          
          // Trigger a subtle green heal effect sometimes
          if (Math.random() < 0.08 && stats.hp > oldHp && !this.mobaState.winner) {
            if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
            this.mobaState.vfxBursts.push({
              x: playerPos[0] + (Math.random() - 0.5) * 1.5,
              z: playerPos[2] + (Math.random() - 0.5) * 1.5,
              radius: 0.6,
              color: [0.1, 0.9, 0.2] // green healing spark
            });
          }
        }
      }

      // 2. Heal friendly bot players if near their team's base fountain platform
      if (this.mobaState.players) {
        this.mobaState.players.forEach(b => {
          if (b.hp > 0 && b.pos) {
            const botTeam = b.team;
            const baseCenter = botTeam === 'RED' ? [-49.5, 0, -49.5] : [49.5, 0, 49.5];
            const distToBase = Math.hypot(b.pos[0] - baseCenter[0], b.pos[2] - baseCenter[2]);

            // Healing radius covers the fountain platform & courtyard (16.5m)
            if (distToBase < 16.5) {
              const oldHp = b.hp;
              b.hp = Math.min(b.maxHp, b.hp + dt * healRateHP);
              b.mp = Math.min(b.maxMp || 250, (b.mp || 0) + dt * healRateMP);

              // Spark effect for bots
              if (Math.random() < 0.08 && b.hp > oldHp) {
                if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
                this.mobaState.vfxBursts.push({
                  x: b.pos[0] + (Math.random() - 0.5) * 1.5,
                  z: b.pos[2] + (Math.random() - 0.5) * 1.5,
                  radius: 0.6,
                  color: [0.1, 0.9, 0.2] // green healing spark
                });
              }
            }
          }
        });
      }
    }

    // 7. Shield countdown & decay
    if (this.mobaState.heroStats.shieldTimer > 0) {
      this.mobaState.heroStats.shieldTimer -= dt;
      if (this.mobaState.heroStats.shieldTimer <= 0) {
        this.mobaState.heroStats.shield = 0;
      }
    }

    // 8. Cooldown management
    for (let i = 0; i < 4; i++) {
      if (this.mobaState.spellsCooldown[i] > 0) {
        this.mobaState.spellsCooldown[i] = Math.max(0, this.mobaState.spellsCooldown[i] - dt);
      }
    }
    this.mobaUpdateAbilitiesCooldownUI();

    // 9. Passive Gold & Mana regeneration (+2 gold per 1 minute = +1 gold every 30s, +5 mana per 1s)
    this.mobaState.goldTimer = (this.mobaState.goldTimer || 0) + dt;
    if (this.mobaState.goldTimer >= 1.0) {
      this.mobaState.goldTimer -= 1.0;
      if (this.canHeroReceiveGold()) {
        this.mobaState.heroStats.mp = Math.min(this.mobaState.heroStats.maxMp, this.mobaState.heroStats.mp + 5);
      }
      
      // Auto increase per one minute will be +2 only (+1 gold per 30 seconds)
      // When hero is dead: NO GOLD
      if (this.canHeroReceiveGold()) {
        this.mobaState.passiveGoldTicks = (this.mobaState.passiveGoldTicks || 0) + 1;
        if (this.mobaState.passiveGoldTicks >= 30) {
          this.mobaState.passiveGoldTicks = 0;
          this.mobaState.gold = (this.mobaState.gold || 0) + 1;
        }
      } else {
        this.mobaState.passiveGoldTicks = 0;
      }
    }

    // 10. Click ripples & VFX bursts timers
    this.mobaState.clickRipples = (this.mobaState.clickRipples || []).filter(ripple => {
      ripple.timer -= dt;
      return ripple.timer > 0;
    });

    this.mobaState.vfxBursts = (this.mobaState.vfxBursts || []).filter(burst => {
      burst.timer -= dt;
      return burst.timer > 0;
    });

    // 10b. Update GPU particles
    this.updateGpuParticles(dt);

    // 11. Combat floating text timers
    if (this.mobaState.combatTexts) {
      this.mobaState.combatTexts = this.mobaState.combatTexts.filter(item => {
        item.timer -= dt;
        return item.timer > 0;
      });
    }

    // 12. Final camera update after player movement & rotation
    this.updateMobaCamera();

    // 13. Redraw HUD floating elements
    this.mobaUpdateInGameHUD();
  }

  updateMobaCamera() {
    if (!this.mobaState || !this.mobaState.playing) return;
    const playerPos = this.mobaState.currentPos;
    const isMobile = this.isMobileDevice();
    const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);

    if (zoom <= 3.5) {
      // First-Person hero camera: positioned in front and upper to avoid clipping into hero model during locomotion & anims
      const playerYaw = this.mobaState.currentYaw || this.mobaState.rotation || 0;
      const forwardOffset = 0.85; // Placed comfortably ahead of character mesh
      const eyeHeight = 1.95;     // Upper at eye-level above character mesh
      const lookPitch = 0.08;     // Natural forward line-of-sight
      const radius = zoom;

      this.state.camTarget[0] = playerPos[0] + Math.sin(playerYaw) * (forwardOffset + radius * Math.cos(lookPitch));
      this.state.camTarget[1] = playerPos[1] + eyeHeight - radius * Math.sin(lookPitch);
      this.state.camTarget[2] = playerPos[2] + Math.cos(playerYaw) * (forwardOffset + radius * Math.cos(lookPitch));

      this.state.camRadius = radius;
      this.state.camPitch = lookPitch;
      this.state.camYaw = playerYaw + Math.PI;
    } else if (zoom < 6.0) {
      // Smooth intermediate blend between First-Person and RTS perspective
      const t = (zoom - 3.5) / (6.0 - 3.5); // 0 at 3.5, 1 at 6.0
      const playerYaw = this.mobaState.currentYaw || this.mobaState.rotation || 0;
      const forwardOffset = 0.85;
      const eyeHeight = 1.95;
      const lookPitch = 0.08;

      const fpTargetX = playerPos[0] + Math.sin(playerYaw) * (forwardOffset + zoom * Math.cos(lookPitch));
      const fpTargetY = playerPos[1] + eyeHeight - zoom * Math.sin(lookPitch);
      const fpTargetZ = playerPos[2] + Math.cos(playerYaw) * (forwardOffset + zoom * Math.cos(lookPitch));

      this.state.camTarget[0] = fpTargetX + t * (playerPos[0] - fpTargetX);
      this.state.camTarget[1] = fpTargetY + t * (1.0 - fpTargetY);
      this.state.camTarget[2] = fpTargetZ + t * (playerPos[2] - fpTargetZ);

      this.state.camRadius = zoom;
      this.state.camPitch = lookPitch + t * (0.98 - lookPitch);
      this.state.camYaw = (1 - t) * (playerYaw + Math.PI);
    } else {
      // Classic top-down / RTS MOBA perspective
      this.state.camTarget[0] = playerPos[0];
      this.state.camTarget[1] = 1.0;
      this.state.camTarget[2] = playerPos[2];

      this.state.camRadius = zoom;
      this.state.camPitch = 0.98; // Traditional MOBA steep tilt angle
      this.state.camYaw = 0.0;
    }

    // Apply active screen shake to camera target and subtle orientation jitter
    if (this._mobaScreenShakeTimer && this._mobaScreenShakeTimer > 0) {
      const progress = this._mobaScreenShakeTimer / (this._mobaScreenShakeDuration || 0.35);
      const intensity = (this._mobaScreenShakeIntensity || 0.5) * progress;
      const shakeX = (Math.random() - 0.5) * 1.5 * intensity;
      const shakeY = (Math.random() - 0.5) * 0.8 * intensity;
      const shakeZ = (Math.random() - 0.5) * 1.5 * intensity;
      this.state.camTarget[0] += shakeX;
      this.state.camTarget[1] += shakeY;
      this.state.camTarget[2] += shakeZ;
      this.state.camPitch += (Math.random() - 0.5) * 0.03 * intensity;
      this.state.camYaw += (Math.random() - 0.5) * 0.03 * intensity;
    }
  }

  mobaUpdateInGameHUD() {
    if (!this._mobaHudElements) {
      this._mobaHudElements = {
        progressHp: document.getElementById('moba-hero-hp-bar'),
        progressMp: document.getElementById('moba-hero-mp-bar'),
        textHp: document.getElementById('moba-hero-hp-text'),
        textMp: document.getElementById('moba-hero-mp-text'),
        statAtk: document.getElementById('moba-stat-atk'),
        statSpeed: document.getElementById('moba-stat-speed'),
        statDef: document.getElementById('moba-stat-def'),
        statInt: document.getElementById('moba-stat-int'),
        hpRedBase: document.getElementById('moba-red-tron-hp'),
        hpBlackBase: document.getElementById('moba-black-tron-hp'),
        textRedBase: document.getElementById('moba-red-tron-hp-text'),
        textBlackBase: document.getElementById('moba-black-tron-hp-text'),
        textRedKills: document.getElementById('moba-red-kills'),
        textBlackKills: document.getElementById('moba-black-kills'),
        textTimer: document.getElementById('moba-timer'),
        textGold: document.getElementById('moba-gold'),
        shopGoldDisplay: document.getElementById('moba-shop-gold-display'),
        textHeroName: document.getElementById('moba-hero-name'),
        heroImg: document.getElementById('moba-portrait-img'),
        placeholder: document.getElementById('moba-portrait-placeholder'),
        teamTag: document.getElementById('moba-team-tag'),
        combatTextContainer: document.getElementById('moba-combat-text-container')
      };
      this._mobaHudCache = {};
    }
    const el = this._mobaHudElements;
    const c = this._mobaHudCache;

    // 1. Hero HP and Mana bars & numeric values (dirty checked to avoid DOM layout thrashing)
    const s = this.mobaState.heroStats;
    const hpPct = Math.round(Math.max(0, (s.hp / s.maxHp) * 100));
    const mpPct = Math.round(Math.max(0, (s.mp / s.maxMp) * 100));
    const hpCur = Math.round(s.hp);
    const mpCur = Math.round(s.mp);

    if (c.hpPct !== hpPct && el.progressHp) {
      c.hpPct = hpPct;
      el.progressHp.style.width = `${hpPct}%`;
    }
    if (c.mpPct !== mpPct && el.progressMp) {
      c.mpPct = mpPct;
      el.progressMp.style.width = `${mpPct}%`;
    }
    if ((c.hpCur !== hpCur || c.maxHp !== s.maxHp) && el.textHp) {
      c.hpCur = hpCur;
      c.maxHp = s.maxHp;
      el.textHp.textContent = `${hpCur}/${s.maxHp}`;
    }
    if ((c.mpCur !== mpCur || c.maxMp !== s.maxMp) && el.textMp) {
      c.mpCur = mpCur;
      c.maxMp = s.maxMp;
      el.textMp.textContent = `${mpCur}/${s.maxMp}`;
    }

    // Real-time Hero Stats
    const atkVal = Math.round(s.damage || 45);
    const speedVal = (s.speed || 6.5).toFixed(1);
    const defVal = Math.round((s.agility || 28) * 0.4 + (s.armor || 0));
    const intVal = Math.round(s.intelligence || 14);

    if (c.atk !== atkVal && el.statAtk) { c.atk = atkVal; el.statAtk.textContent = atkVal; }
    if (c.speed !== speedVal && el.statSpeed) { c.speed = speedVal; el.statSpeed.textContent = speedVal; }
    if (c.def !== defVal && el.statDef) { c.def = defVal; el.statDef.textContent = defVal; }
    if (c.int !== intVal && el.statInt) { c.int = intVal; el.statInt.textContent = intVal; }

    // 2. Base Trons HP bars & numeric values
    const redTronHp = (this.mobaState.trons && this.mobaState.trons.RED) ? Math.round(this.mobaState.trons.RED.hp) : 2500;
    const blackTronHp = (this.mobaState.trons && this.mobaState.trons.BLACK) ? Math.round(this.mobaState.trons.BLACK.hp) : 2500;

    if (c.redTronHp !== redTronHp) {
      c.redTronHp = redTronHp;
      if (el.hpRedBase) el.hpRedBase.style.width = `${Math.max(0, (redTronHp / 2500) * 100)}%`;
      if (el.textRedBase) el.textRedBase.textContent = `${redTronHp}/2500`;
    }
    if (c.blackTronHp !== blackTronHp) {
      c.blackTronHp = blackTronHp;
      if (el.hpBlackBase) el.hpBlackBase.style.width = `${Math.max(0, (blackTronHp / 2500) * 100)}%`;
      if (el.textBlackBase) el.textBlackBase.textContent = `${blackTronHp}/2500`;
    }

    // 3. Match Kills and Clock
    const rKills = (this.mobaState.kills && this.mobaState.kills.RED) || 0;
    const bKills = (this.mobaState.kills && this.mobaState.kills.BLACK) || 0;
    const goldVal = this.mobaState.gold !== undefined ? this.mobaState.gold : 200;

    if (c.rKills !== rKills && el.textRedKills) { c.rKills = rKills; el.textRedKills.textContent = rKills; }
    if (c.bKills !== bKills && el.textBlackKills) { c.bKills = bKills; el.textBlackKills.textContent = bKills; }
    if (c.gold !== goldVal) {
      c.gold = goldVal;
      if (el.textGold) el.textGold.textContent = goldVal;
      const shopGold = el.shopGoldDisplay || document.getElementById('moba-shop-gold-display');
      if (shopGold) shopGold.textContent = goldVal;
      this.updateMobaShopUI(goldVal);
    }

    const totalSec = Math.floor(this.mobaState.matchTimer || 0);
    if (c.timerSec !== totalSec && el.textTimer) {
      c.timerSec = totalSec;
      const mins = Math.floor(totalSec / 60).toString().padStart(2, '0');
      const secs = (totalSec % 60).toString().padStart(2, '0');
      el.textTimer.textContent = `${mins}:${secs}`;
    }

    // 4. Hero details and Team Badge (cached)
    const activeHero = this.mobaState.selectedHero || 'Arissa';
    if (this._lastMobaHudHero !== activeHero) {
      this._lastMobaHudHero = activeHero;
      if (el.textHeroName) el.textHeroName.textContent = activeHero;
      if (el.heroImg) {
        const heroMap = {
          'arissa': 'arissa.png',
          'erika': 'erika.png',
          'skeletonz': 'skeletonz.png',
          'monster': 'warrok.png',
          'bot': 'slayzer.png',
          'womanmobile': 'mariasword.png',
          'slayzer': 'slayzer.png',
          'steelborn': 'steelborn.png',
          'warrok': 'warrok.png',
          'mariasword': 'mariasword.png'
        };
        const key = activeHero.toLowerCase().replace(/[^a-z0-9]/g, '');
        const filename = heroMap[key] || 'arissa.png';
        el.heroImg.src = `assets/textures/moba/hero-image/${filename}`;
        el.heroImg.style.display = 'block';
        if (el.placeholder) el.placeholder.style.display = 'none';
      }
    }

    const currentTeam = this.mobaState.team || 'RED';
    if (this._lastMobaHudTeam !== currentTeam) {
      this._lastMobaHudTeam = currentTeam;
      if (el.teamTag) {
        el.teamTag.textContent = currentTeam;
        el.teamTag.className = currentTeam === 'RED'
          ? 'absolute bottom-0 left-0 right-0 text-center text-[6px] sm:text-[7px] font-black text-white uppercase py-0.2 bg-red-600'
          : 'absolute bottom-0 left-0 right-0 text-center text-[6px] sm:text-[7px] font-black text-white uppercase py-0.2 bg-sky-600';
      }
    }

    // 5. Floating 3D Combat Damage indicators projected to screen
    const container = el.combatTextContainer;
    if (container && this.mobaState.combatTexts && this.mobaState.combatTexts.length > 0) {
      let html = '';
      this.mobaState.combatTexts.forEach(item => {
        const floatProgress = 1.0 - (item.timer / item.maxTimer);
        const floatY = (item.isSpell || item.isCrit ? 1.4 : 0.7) * floatProgress;
        const screen = this.mobaWorldToScreen(item.x, item.y + floatY, item.z);
        if (screen) {
          const alpha = Math.min(1.0, item.timer / 0.22);
          const fontSize = item.isCrit ? '18px' : (item.isSpell ? '15px' : '11px');
          const fontWeight = (item.isSpell || item.isCrit) ? '900' : '600';
          const shadow = (item.isSpell || item.isCrit)
            ? '0 0 5px rgba(0,0,0,0.9), 0 1px 2px #000'
            : '0 1px 2px rgba(0,0,0,0.7)';
          html += `<div style="position:absolute; left:${screen[0]}px; top:${screen[1]}px; transform:translate(-50%, -50%); color:${item.color}; font-size:${fontSize}; font-weight:${fontWeight}; text-shadow:${shadow}; pointer-events:none; opacity:${alpha}; font-family:monospace; user-select:none;">${item.text}</div>`;
        }
      });
      container.innerHTML = html;
      c.hadCombatText = true;
    } else if (container && c.hadCombatText) {
      container.innerHTML = '';
      c.hadCombatText = false;
    }
  }


  mobaUpdateAbilitiesUI() {
    const heroName = (this.mobaState && this.mobaState.selectedHero) || 'Arissa';
    const spells = this.getMobaHeroSpells(heroName);
    const spellKeys = ['q', 'w', 'e', 'r'];

    for (let i = 0; i < 4; i++) {
      const spell = spells[i];
      if (!spell) continue;

      const costEl = document.getElementById(`moba-spell-${spellKeys[i]}-cost`);
      if (costEl) costEl.textContent = spell.cost;

      const nameEl = document.getElementById(`moba-spell-${spellKeys[i]}-name`);
      if (nameEl) nameEl.textContent = spell.shortName || spell.name.split(' ')[0];

      const imgEl = document.getElementById(`moba-spell-${spellKeys[i]}-img`);
      if (imgEl && spell.icon) {
        imgEl.style.backgroundImage = `url('${spell.icon}')`;
      }

      const slotEl = document.getElementById(`moba-spell-${spellKeys[i]}`);
      if (slotEl) {
        const tooltipStr = `[${spellKeys[i].toUpperCase()} / ${i + 1}]: ${spell.name} - ${spell.desc} (Cost: ${spell.cost} Mana, CD: ${spell.cooldown}s)`;
        slotEl.setAttribute('onmouseenter', `app.showMobaHudTooltip("${tooltipStr}")`);
        slotEl.setAttribute('ontouchstart', `app.showMobaHudTooltip("${tooltipStr}")`);
      }
    }
  }

  mobaUpdateAbilitiesCooldownUI() {
    const spellKeys = ['q', 'w', 'e', 'r'];
    for (let i = 0; i < 4; i++) {
      const cdEl = document.getElementById(`moba-spell-${spellKeys[i]}-cooldown`);
      if (cdEl) {
        const cd = (this.mobaState.spellsCooldown && this.mobaState.spellsCooldown[i]) || 0;
        if (cd > 0) {
          cdEl.style.display = 'flex';
          cdEl.textContent = `${cd.toFixed(1)}s`;
        } else {
          cdEl.style.display = 'none';
        }
      }
    }
  }

  mobaRenderPartiesListUI() {
    const listEl = document.getElementById('moba-party-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    if (!this.mobaState || !this.mobaState.partiesList || this.mobaState.partiesList.length === 0) {
      listEl.innerHTML = `
        <div class="text-xs text-slate-400 text-center py-4">No active battle lobbies. Create one above!</div>
      `;
      return;
    }

    this.mobaState.partiesList.forEach(party => {
      if (!party) return;
      if (!party.teams) {
        party.teams = {
          RED: party.players ? party.players.filter(p => p.team === 'RED') : [],
          BLACK: party.players ? party.players.filter(p => p.team === 'BLACK') : []
        };
      }
      const card = document.createElement('div');
      card.className = 'p-3 border border-slate-800/80 bg-slate-900/60 rounded-xl flex items-center justify-between mb-2';
      
      const redCount = party.teams.RED.length;
      const blackCount = party.teams.BLACK.length;
      const totalCount = redCount + blackCount;

      card.innerHTML = `
        <div>
          <div class="font-bold text-slate-100 text-xs">Battle Arena #${party.id.slice(0, 5)}</div>
          <div class="text-[10px] text-slate-400 mt-1">Lobby Status: <span class="text-cyan-400 capitalize">${party.status}</span> | Players: ${totalCount} / 6</div>
        </div>
        <button class="bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs py-1.5 px-3 rounded-lg active:scale-95 transition-all" onclick="app.joinMobaParty('${party.id}')">JOIN</button>
      `;
      listEl.appendChild(card);
    });
  }

  mobaRenderLobbyUI(party) {
    if (!party) return;
    if (!party.teams) {
      party.teams = {
        RED: party.players ? party.players.filter(p => p.team === 'RED') : [],
        BLACK: party.players ? party.players.filter(p => p.team === 'BLACK') : []
      };
    }
    // Show matchmaking room panels
    const viewLobby = document.getElementById('moba-lobby-view');
    const viewJoin = document.getElementById('moba-join-view');
    if (viewLobby && viewJoin) {
      viewJoin.classList.add('hidden');
      viewLobby.classList.remove('hidden');
    }

    const placeholder = document.getElementById('moba-lobby-placeholder');
    const activePanel = document.getElementById('moba-lobby-active-panel');
    if (placeholder && activePanel) {
      placeholder.style.display = 'none';
      activePanel.style.display = 'flex';
    }

    // Render team roster details
    const redContainer = document.getElementById('moba-lobby-red');
    const blackContainer = document.getElementById('moba-lobby-black');

    if (redContainer) {
      redContainer.innerHTML = '';
      party.teams.RED.forEach(p => {
        const row = document.createElement('div');
        row.className = 'text-xs py-1.5 px-2 bg-slate-950/40 rounded border border-red-950/40 flex justify-between';
        row.innerHTML = `
          <span class="text-red-400 font-bold">${p.name.slice(0, 10)}</span>
          <span class="text-slate-300 font-bold">${p.hero ? p.hero.toUpperCase() : 'Selecting...'}</span>
        `;
        redContainer.appendChild(row);
      });
      // Pad empty slots
      for (let i = party.teams.RED.length; i < 3; i++) {
        const row = document.createElement('div');
        row.className = 'text-xs py-1.5 px-2 bg-slate-950/20 rounded border border-dashed border-slate-800 text-slate-500 text-center';
        row.textContent = 'Waiting for player...';
        redContainer.appendChild(row);
      }
    }

    if (blackContainer) {
      blackContainer.innerHTML = '';
      party.teams.BLACK.forEach(p => {
        const row = document.createElement('div');
        row.className = 'text-xs py-1.5 px-2 bg-slate-950/40 rounded border border-slate-950/40 flex justify-between';
        row.innerHTML = `
          <span class="text-cyan-400 font-bold">${p.name.slice(0, 10)}</span>
          <span class="text-slate-300 font-bold">${p.hero ? p.hero.toUpperCase() : 'Selecting...'}</span>
        `;
        blackContainer.appendChild(row);
      });
      // Pad empty slots
      for (let i = party.teams.BLACK.length; i < 3; i++) {
        const row = document.createElement('div');
        row.className = 'text-xs py-1.5 px-2 bg-slate-950/20 rounded border border-dashed border-slate-800 text-slate-500 text-center';
        row.textContent = 'Waiting for player...';
        blackContainer.appendChild(row);
      }
    }

    // Toggle start game button for lobby owner
    const btnStart = document.getElementById('moba-btn-start-game');
    if (btnStart) {
      const isOwner = party.teams.RED[0] && party.teams.RED[0].id === this.net.localPlayerId;
      btnStart.style.display = isOwner ? 'block' : 'none';
    }

    // Update top mini-bar for quick mobile navigation
    const minibar = document.getElementById('moba-lobby-minibar');
    const minibarRoom = document.getElementById('moba-minibar-room');
    const minibarCount = document.getElementById('moba-minibar-count');
    const redCount = (party.teams && party.teams.RED) ? party.teams.RED.length : 0;
    const blackCount = (party.teams && party.teams.BLACK) ? party.teams.BLACK.length : 0;
    const totalCount = redCount + blackCount;

    if (minibar) {
      minibar.classList.remove('hidden');
      if (minibarRoom) minibarRoom.textContent = `Room #${(party.id || '').slice(0, 5)}`;
      if (minibarCount) minibarCount.textContent = `(${totalCount}/6)`;
    }

    // After creating or joining room, auto-minimize lobby to show 3D hero draft preview
    if (this._justCreatedMobaRoom) {
      this._justCreatedMobaRoom = false;
      this.setMobaMobileView('draft');
    }
  }


  setMobaMobileView(view) {
    const isDesktop = window.innerWidth >= 640;
    const colDraft = document.getElementById('moba-col-draft');
    const colRooms = document.getElementById('moba-col-rooms');
    const colRoster = document.getElementById('moba-col-roster');

    const tabDraft = document.getElementById('moba-tab-draft');
    const tabRooms = document.getElementById('moba-tab-rooms');
    const tabRoster = document.getElementById('moba-tab-roster');

    if (isDesktop) {
      if (colDraft) {
        colDraft.classList.remove('hidden');
        colDraft.classList.add('flex');
      }
      if (colRooms) {
        colRooms.classList.remove('hidden');
        colRooms.classList.add('flex');
      }
      if (colRoster) {
        colRoster.classList.remove('hidden');
        colRoster.classList.add('flex');
      }
    } else {
      if (colDraft) {
        if (view === 'draft') {
          colDraft.classList.remove('hidden');
          colDraft.classList.add('flex');
        } else {
          colDraft.classList.add('hidden');
          colDraft.classList.remove('flex');
        }
      }

      if (colRooms) {
        if (view === 'rooms') {
          colRooms.classList.remove('hidden');
          colRooms.classList.add('flex');
        } else {
          colRooms.classList.add('hidden');
          colRooms.classList.remove('flex');
        }
      }

      if (colRoster) {
        if (view === 'roster') {
          colRoster.classList.remove('hidden');
          colRoster.classList.add('flex');
        } else {
          colRoster.classList.add('hidden');
          colRoster.classList.remove('flex');
        }
      }
    }

    // Update active tab styles
    [
      { el: tabRooms, active: view === 'rooms' },
      { el: tabDraft, active: view === 'draft' },
      { el: tabRoster, active: view === 'roster' }
    ].forEach(({ el, active }) => {
      if (!el) return;
      if (active) {
        el.className = 'px-2.5 py-1 rounded font-bold transition-all bg-red-600 text-white cursor-pointer';
      } else {
        el.className = 'px-2.5 py-1 rounded font-bold transition-all text-slate-300 hover:text-white cursor-pointer';
      }
    });
  }

  startMobaMatch(party) {
    this.log("⚔️ MOBA Forest of Hollow Blood has BEGUN! Protect your TRON!", "success");
    if (!this.mobaState) this.initMobaEngineState();
    this.toggleCheapMaterial(true);

    this.mobaState.playing = true;
    this.mobaState.winner = null;
    this.mobaState.gold = 200;
    this.mobaState.goldTimer = 0;
    this.mobaState.passiveGoldTicks = 0;
    this.mobaState.zoomLevel = this.isMobileDevice() ? 18.5 : 16.5;
    this.mobaState.matchTimer = 0;
    this.mobaState.attackTimer = 0;
    this.mobaState.waveTimer = 0;
    this.mobaState.spellsCooldown = [0, 0, 0, 0];
    this.mobaState.clickRipples = [];
    this.mobaState.vfxBursts = [];
    this.mobaState.projectiles = [];
    this.mobaState.combatTexts = [];
    this.mobaState.kills = { RED: 0, BLACK: 0 };
    this.mobaState.inventory = [null, null, null, null, null, null];
    this.mobaState.plants = [];
    this.mobaState.targetEntity = null;
    this.mobaState.currentTargetId = null;
    this.mobaState.deathTimestamp = null;
    this.mobaState.corpsePos = null;
    this.mobaState.corpseYaw = 0;
    this.corpseRavens = [];
    this._playerRespawnRemaining = 0;
    this._playerDeaths = 0;

    this.mobaState.groupFocusTargets = { RED: null, BLACK: null };

    const respOverlay = document.getElementById('moba-respawn-overlay');
    if (respOverlay) {
      respOverlay.classList.add('hidden');
    }
    const shameBadge = document.getElementById('moba-shame-badge');
    if (shameBadge) {
      shameBadge.classList.add('hidden');
      shameBadge.classList.remove('flex');
    }

    if (this.sceneEntities) {
      this.sceneEntities = this.sceneEntities.filter(e => e.id !== 'playerSpotlight');
    }

    if (!this.mobaState.team) this.mobaState.team = 'RED';
    if (!this.mobaState.lockedHero) this.lockInMobaHero();

    const isRanged = ['Arissa', 'Erika', 'Woman Mobile'].includes(this.mobaState.selectedHero);
    this.mobaState.heroStats = {
      hp: 600,
      maxHp: 600,
      mp: 260,
      maxMp: 260,
      damage: 55,
      speed: 6.2,
      attackRange: isRanged ? 7.2 : 2.4,
      attackCooldown: 0.85,
      shield: 0,
      shieldTimer: 0
    };
    this.mobaState.heroBaseStats = { ...this.mobaState.heroStats, armor: 0, intelligence: 14 };

    const startPos = this.mobaState.team === 'RED' ? [-46.5, 0, -46.5] : [46.5, 0, 46.5];
    this.mobaState.currentPos = [...startPos];
    this.mobaState.targetPos = null;
    this.mobaState.velocity = [0, 0, 0];
    this.mobaState.currentYaw = this.mobaState.team === 'RED' ? Math.PI * 0.25 : -Math.PI * 0.75;

    // Trons with dual HP & Mana energy reservoirs (fortified to 4500 HP with 35 armor, invulnerable until towers fall)
    this.mobaState.trons = {
      RED: { id: 'tron_red', team: 'RED', hp: 4500, maxHp: 4500, mp: 1000, maxMp: 1000, pos: [-52.5, 0, -52.5], radius: 2.8, armor: 35 },
      BLACK: { id: 'tron_black', team: 'BLACK', hp: 4500, maxHp: 4500, mp: 1000, maxMp: 1000, pos: [52.5, 0, 52.5], radius: 2.8, armor: 35 }
    };

    // Initialize Procedural Map Layout & 8 Classic Defensive Towers across all 3 lanes (Halved attack radius)
    globalForestLayoutEngine.initMapLayout();
    this.mobaState.towers = globalForestLayoutEngine.towers.map(t => ({
      id: t.id,
      team: t.team,
      lane: t.lane,
      pos: [...t.pos],
      hp: t.hp,
      maxHp: t.maxHp,
      mp: t.mp || 400,
      maxMp: t.maxMp || 400,
      attackTimer: 0,
      range: t.range || 11.25,
      damage: t.damage || 70
    }));

    // Bots deployed across Top, Mid, and Bot lanes (scaled up 1.5x, normalized speeds)
    this.mobaState.players = [
      { id: 'bot_ally_1', name: 'Bot-Erika', team: 'RED', lane: 'top', selectedHero: 'Erika', hp: 680, maxHp: 680, mp: 500, maxMp: 500, damage: 62, speed: 4.2, baseSpeed: 4.2, initialSpeed: 4.2, initialDamage: 62, initialMaxHp: 680, initialMaxMp: 500, attackRange: 7.0, attackCooldown: 0.85, attackTimer: 0, spellsCooldown: [0, 0, 0, 0], pos: [-49.5, 0, -42.0], isBot: true, isRanged: true, waypoints: globalForestLayoutEngine.getCreepWaypoints('top', 'RED'), waypointIndex: 1, gold: 200, inventory: [], itemBuyCooldown: 3.5, dashCooldown: 0 },
      { id: 'bot_ally_2', name: 'Bot-Monster', team: 'RED', lane: 'bot', selectedHero: 'Monster', hp: 950, maxHp: 950, mp: 350, maxMp: 350, damage: 78, speed: 4.0, baseSpeed: 4.0, initialSpeed: 4.0, initialDamage: 78, initialMaxHp: 950, initialMaxMp: 350, attackRange: 2.5, attackCooldown: 0.95, attackTimer: 0, spellsCooldown: [0, 0, 0, 0], pos: [-42.0, 0, -49.5], isBot: true, isRanged: false, waypoints: globalForestLayoutEngine.getCreepWaypoints('bot', 'RED'), waypointIndex: 1, gold: 200, inventory: [], itemBuyCooldown: 4.0, dashCooldown: 0 },
      { id: 'bot_enemy_1', name: 'Bot-Arissa', team: 'BLACK', lane: 'top', selectedHero: 'Arissa', hp: 740, maxHp: 740, mp: 450, maxMp: 450, damage: 65, speed: 4.3, baseSpeed: 4.3, initialSpeed: 4.3, initialDamage: 65, initialMaxHp: 740, initialMaxMp: 450, attackRange: 7.2, attackCooldown: 0.82, attackTimer: 0, spellsCooldown: [0, 0, 0, 0], pos: [49.5, 0, 42.0], isBot: true, isRanged: true, waypoints: globalForestLayoutEngine.getCreepWaypoints('top', 'BLACK'), waypointIndex: 1, gold: 200, inventory: [], itemBuyCooldown: 3.5, dashCooldown: 0 },
      { id: 'bot_enemy_2', name: 'Bot-Skeletonz', team: 'BLACK', lane: 'bot', selectedHero: 'Skeletonz', hp: 780, maxHp: 780, mp: 380, maxMp: 380, damage: 72, speed: 4.4, baseSpeed: 4.4, initialSpeed: 4.4, initialDamage: 72, initialMaxHp: 780, initialMaxMp: 380, attackRange: 2.5, attackCooldown: 0.85, attackTimer: 0, spellsCooldown: [0, 0, 0, 0], pos: [42.0, 0, 49.5], isBot: true, isRanged: false, waypoints: globalForestLayoutEngine.getCreepWaypoints('bot', 'BLACK'), waypointIndex: 1, gold: 200, inventory: [], itemBuyCooldown: 4.5, dashCooldown: 0 },
      { id: 'bot_enemy_3', name: 'Bot-Tactician', team: 'BLACK', lane: 'mid', selectedHero: 'Bot', hp: 880, maxHp: 880, mp: 450, maxMp: 450, damage: 75, speed: 4.2, baseSpeed: 4.2, initialSpeed: 4.2, initialDamage: 75, initialMaxHp: 880, initialMaxMp: 450, attackRange: 2.5, attackCooldown: 0.88, attackTimer: 0, spellsCooldown: [0, 0, 0, 0], pos: [48.0, 0, 48.0], isBot: true, isRanged: false, waypoints: globalForestLayoutEngine.getCreepWaypoints('mid', 'BLACK'), waypointIndex: 1, gold: 200, inventory: [], itemBuyCooldown: 4.0, dashCooldown: 0 }
    ];

    // Track creep buff multipliers per team & lane (+30% when team destroys a tower on that road)
    this.mobaState.laneCreepBuffs = {
      RED: { top: 1.0, mid: 1.0, bot: 1.0 },
      BLACK: { top: 1.0, mid: 1.0, bot: 1.0 }
    };

    // Spawn first creep wave (3 lanes * 4 creeps = 12 creeps per team)
    this.mobaState.creeps = [];
    this.spawnMobaCreepWave();

    // Toggle UI panels
    const startupModal = document.getElementById('moba-startup-modal');
    if (startupModal) {
      startupModal.classList.add('hidden');
      startupModal.style.display = 'none';
    }

    const startupMenu = document.getElementById('moba-startup-menu');
    if (startupMenu) {
      startupMenu.classList.add('hidden');
      startupMenu.style.display = 'none';
    }

    const hud = document.getElementById('moba-hud');
    if (hud) {
      hud.classList.remove('hidden');
      hud.style.display = 'block';
    }

    const overlay = document.getElementById('moba-overlay');
    if (overlay) {
      overlay.classList.remove('hidden');
      overlay.style.display = 'flex';
    }

    this.mobaUpdateAbilitiesUI();
    this.mobaUpdateInventoryUI();
    this.updateMobaShopUI(this.mobaState.gold);
    this.updateFPSOverlays();
    if (this.speechAnnouncer) {
      this.speechAnnouncer.triggerActionVoice('matchStart', true);
    }
    this.showMobaAlert("⚔️ BATTLE HAS BEGUN! DEFEND YOUR LANES & SLAY THE ENEMY TRON!");
  }

  startLocalMobaBattle() {
    this.startMobaMatch(null);
  }

}

export function registerMobaGame(target) {
  return registerExtension(target, MobaGameExtension);
}
