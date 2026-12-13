import { killer } from "../index.js";
import { registerExtension } from './registerExtension.js';
import { getPhysicsWorkerUrl } from '../src/core/physicsWorkerUrl.js';

export class PlinkoDemoExtension {
  activateDemo({ camSelect, isMobile } = {}) {
    this.state.cameraMode = 0;
    if (camSelect) camSelect.value = '0';
    this.state.camRadius = isMobile ? 5.2 : 4.6;
    this.state.camPitch = isMobile ? 0.08 : 0.1;
    this.state.camYaw = 0.0;
    this.state.camTarget[0] = 0.0;
    this.state.camTarget[1] = 1.35;
    this.state.camTarget[2] = 0.0;
    this.updateFPSOverlays?.();
    this.log('Loaded Demo 05: 3D Plinko Cascade Showcase & Physics Engine', 'info');
    this.initPlinkoDemo();
  }

  updateDemo(dt) {
    this.updatePlinkoPhysics(dt);
  }

  renderDemoScene(progInfo, timestamp) {
    this.render3DPlinko(progInfo, timestamp);
  }

  disposeDemo() {
    this.leavePlinkoMultiplayer?.();
    if (this.plinkoState?.restoreTimeout) clearTimeout(this.plinkoState.restoreTimeout);
    if (this.plinkoState) {
      this.plinkoState.balls = [];
      this.plinkoState.particles = [];
      this.plinkoState.shockwaveRings = [];
      this.plinkoState.pegs = [];
    }
    this.plinkoState = null;
    for (const id of ['plinko-overlay', 'plinko-banner']) {
      const element = document.getElementById(id);
      if (element) element.style.display = 'none';
    }
  }

  initPlinkoDemo() {
    this.state.activeShader = 0;
    this.state.fpsCheapMaterial = false;
    const shaderSelect = document.getElementById('shader-select');
    if (shaderSelect) shaderSelect.value = "0";

    if (!this.plinkoState) {
      this.plinkoState = {
        credits: 1000,
        highScore: 1000,
        totalDropped: 0,
        lastPayout: 0,
        rows: 8,
        gravity: -4.0,
        bounciness: 0.55,
        physicsEngine: 'classic2d',
        balls: [],
        particles: [],
        recentPegHits: {},
        autoDrop: false,
        autoDropTimer: 0,
        ballType: 'neon',
        touchEffect: 'pulsering',
        trailMode: 'pulse',
        initializedUI: false,
        pegs: [],
        shockwaveRings: [],
        autoHiddenOnMobile: false,
        restoreTimeout: null
      };
      
      // Pre-allocate shockwave rings for expanding radius circles
      for (let i = 0; i < 60; i++) {
        this.plinkoState.shockwaveRings.push({
          pos: [0, 0, 0.015],
          active: false,
          startTime: 0,
          duration: 0.48,
          radius: 0.0,
          maxRadius: 0.24,
          color: [1, 1, 1],
          type: 'pulsering',
          phase: 0
        });
      }

      // Pre-allocate spark particles
      for (let i = 0; i < 60; i++) {
        this.plinkoState.particles.push({
          pos: [0, 0, 0],
          vel: [0, 0, 0],
          color: [1, 1, 1],
          active: false,
          scale: 0.05,
          lifetime: 0,
          maxLifetime: 1.0,
          type: 'pulsering',
          initialHue: 0.0
        });
      }
    }

    const ps = this.plinkoState;
    this.recomputePlinkoPegs();

    // Dynamically initialize the background Web Worker for Plinko physics
    if (!this.physicsWorker) {
      this.physicsWorker = new Worker(getPhysicsWorkerUrl());
      this.physicsWorker.onmessage = (e) => {
        const data = e.data;
        if (data && data.type === 'tickResult') {
          this.handlePhysicsWorkerTickResult(data);
        }
      };
    }

    // Seed/update configurations in the worker
    this.physicsWorker.postMessage({
      type: 'init',
      pegs: ps.pegs,
      rows: ps.rows,
      gravity: ps.gravity,
      bounciness: ps.bounciness
    });
    this.physicsWorker.postMessage({
      type: 'setEngine',
      engine: ps.physicsEngine || 'classic2d'
    });

    // Update UI
    this.updatePlinkoUI();
    this.updatePlinkoMultiplayerSeatsUI();

    if (!ps.initializedUI) {
      ps.initializedUI = true;
      this.setupPlinkoUI();
    }
  }

  recomputePlinkoPegs() {
    const ps = this.plinkoState;
    if (!ps) return;
    ps.pegs = [];
    const R = ps.rows;
    const topY = 2.15;
    const bottomY = 0.7;
    const yRange = topY - bottomY;
    const pegSpacingX = 1.84 / (R + 2);

    for (let r = 0; r < R; r++) {
      const y = topY - (r / (R - 1)) * yRange;
      const count = r + 3;
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * pegSpacingX;
        ps.pegs.push({
          row: r,
          col: i,
          x: x,
          y: y,
          id: `${r}_${i}`
        });
      }
    }

    if (this.physicsWorker) {
      this.physicsWorker.postMessage({
        type: 'init',
        pegs: ps.pegs,
        rows: ps.rows,
        gravity: ps.gravity,
        bounciness: ps.bounciness
      });
    }
  }


  hidePlinkoMobileUI() {
    const plinkoOverlayEl = document.getElementById('plinko-overlay');
    const plinkoFabEl = document.getElementById('plinko-mobile-fab');
    if (plinkoOverlayEl) {
      plinkoOverlayEl.classList.add('mobile-minimized');
    }
    if (plinkoFabEl && this.state.demoScene === 'plinko') {
      plinkoFabEl.style.display = 'flex';
    }
    if (this.plinkoState) {
      this.plinkoState.autoHiddenOnMobile = true;
    }
  }


  showPlinkoMobileUI() {
    const plinkoOverlayEl = document.getElementById('plinko-overlay');
    const plinkoFabEl = document.getElementById('plinko-mobile-fab');
    if (plinkoOverlayEl) {
      plinkoOverlayEl.classList.remove('mobile-minimized');
    }
    if (plinkoFabEl) {
      plinkoFabEl.style.display = 'none';
    }
    if (this.plinkoState) {
      this.plinkoState.autoHiddenOnMobile = false;
      this.plinkoState.userOpenedOnMobile = true;
      if (this.plinkoState.restoreTimeout) {
        clearTimeout(this.plinkoState.restoreTimeout);
        this.plinkoState.restoreTimeout = null;
      }
    }
  }


  setupPlinkoUI() {
    const ps = this.plinkoState;
    if (!ps) return;

    const plinkoOverlay = document.getElementById('plinko-overlay');
    if (plinkoOverlay && !plinkoOverlay._eventsIsolated) {
      plinkoOverlay._eventsIsolated = true;
      const stopProp = (e) => {
        e.stopPropagation();
      };
      ['wheel', 'touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(evt => {
        plinkoOverlay.addEventListener(evt, stopProp, { passive: true });
      });
      ['mousedown', 'mousemove', 'mouseup'].forEach(evt => {
        plinkoOverlay.addEventListener(evt, stopProp);
      });
    }

    const btnClose = document.getElementById('btn-plinko-close');
    if (btnClose) {
      btnClose.addEventListener('click', () => {
        if (ps) ps.userOpenedOnMobile = false;
        this.hidePlinkoMobileUI();
      });
    }

    const btnFab = document.getElementById('plinko-mobile-fab');
    if (btnFab) {
      btnFab.addEventListener('click', () => {
        this.showPlinkoMobileUI();
      });
    }

    const btnDrop = document.getElementById('btn-plinko-drop');
    if (btnDrop) {
      btnDrop.addEventListener('click', () => {
        if (ps) ps.userOpenedOnMobile = false;
        this.dropPlinkoBall();
      });
    }

    const btnAuto = document.getElementById('btn-plinko-autodrop');
    if (btnAuto) {
      btnAuto.addEventListener('click', () => {
        ps.autoDrop = !ps.autoDrop;
        btnAuto.textContent = ps.autoDrop ? '🔄 AUTO-DROP: ON' : '🔄 AUTO-DROP: OFF';
        btnAuto.style.background = ps.autoDrop ? 'rgba(16, 185, 129, 0.25)' : 'rgba(15, 23, 42, 0.6)';
        btnAuto.style.borderColor = ps.autoDrop ? '#10b981' : 'rgba(255, 255, 255, 0.1)';
        btnAuto.style.color = ps.autoDrop ? '#34d399' : '#94a3b8';
        if (ps.autoDrop && this.isMobileDevice()) {
          ps.userOpenedOnMobile = false;
          this.hidePlinkoMobileUI();
        } else if (!ps.autoDrop && ps.balls.length === 0 && this.isMobileDevice() && ps.autoHiddenOnMobile) {
          if (ps.restoreTimeout) clearTimeout(ps.restoreTimeout);
          ps.restoreTimeout = setTimeout(() => {
            if (this.state.demoScene === 'plinko' && ps.balls.length === 0 && !ps.autoDrop) {
              this.showPlinkoMobileUI();
            }
          }, 3000);
        }
      });
    }

    const btnReset = document.getElementById('btn-plinko-reset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        ps.balls = [];
        ps.lastPayout = 0;
        ps.credits = 1000;
        ps.totalDropped = 0;
        this.updatePlinkoUI();
        this.log("Plinko Board cleared and credits reset to 1000!", "success");
        if (this.synth) this.synth.play('armor');
      });
    }

    const rowButtons = document.querySelectorAll('#plinko-rows-selector button');
    rowButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        rowButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        ps.rows = parseInt(btn.getAttribute('data-rows'), 10);
        ps.balls = [];
        this.recomputePlinkoPegs();
        this.log(`Plinko board configured to ${ps.rows} rows of pegs!`, "info");
        if (this.synth) this.synth.play('elevator');
      });
    });

    const styleButtons = document.querySelectorAll('#plinko-style-selector button');
    styleButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        styleButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        ps.ballType = btn.getAttribute('data-type');
        this.log(`Plinko ball aesthetic updated: [${ps.ballType.toUpperCase()}]`, "info");
        if (this.synth) this.synth.play('elevator');
      });
    });

    const effectButtons = document.querySelectorAll('#plinko-effect-selector button');
    effectButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        effectButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        ps.touchEffect = btn.getAttribute('data-effect');
        this.log(`Plinko impact visual effect updated: [${ps.touchEffect.toUpperCase()}]`, "info");
        if (this.synth) this.synth.play('hit');
      });
    });

    const trailButtons = document.querySelectorAll('#plinko-trail-selector button');
    trailButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        trailButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        ps.trailMode = btn.getAttribute('data-trail');
        this.log(`Plinko ball trail effect updated: [${ps.trailMode.toUpperCase()}]`, "info");
        if (this.synth) this.synth.play('laser');
      });
    });

    const gravitySlider = document.getElementById('slider-plinko-gravity');
    const gravityLbl = document.getElementById('plinko-gravity-lbl');
    if (gravitySlider) {
      gravitySlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        ps.gravity = val;
        if (gravityLbl) gravityLbl.textContent = `${val.toFixed(1)} m/s²`;
        if (this.physicsWorker) {
          this.physicsWorker.postMessage({
            type: 'updateSettings',
            gravity: val
          });
        }
      });
    }

    const bouncinessSlider = document.getElementById('slider-plinko-bounciness');
    const bouncinessLbl = document.getElementById('plinko-bounciness-lbl');
    if (bouncinessSlider) {
      bouncinessSlider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        ps.bounciness = val;
        if (bouncinessLbl) bouncinessLbl.textContent = `${Math.round(val * 100)}%`;
        if (this.physicsWorker) {
          this.physicsWorker.postMessage({
            type: 'updateSettings',
            bounciness: val
          });
        }
      });
    }

    const engineSelect = document.getElementById('select-plinko-engine');
    if (engineSelect) {
      engineSelect.value = this.state.physicsEngine || 'ammo';
      engineSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        ps.balls = []; // Clear local active balls
        this.setPhysicsEngine(val);
      });
    }

    this.setupPlinkoMultiplayerUI();
  }

  setupPlinkoMultiplayerUI() {
    const btnPlinkoJoin = document.getElementById('btn-plinko-join-public');
    const btnPlinkoLeave = document.getElementById('btn-plinko-leave-public');
    const plinkoCamModal = document.getElementById('plinko-camera-modal');
    const btnPlinkoCamYes = document.getElementById('btn-plinko-cam-yes');
    const btnPlinkoCamNo = document.getElementById('btn-plinko-cam-no');
    const btnPlinkoCamCancel = document.getElementById('btn-plinko-cam-cancel');

    if (btnPlinkoJoin) {
      btnPlinkoJoin.onclick = () => {
        if (plinkoCamModal) plinkoCamModal.style.display = 'flex';
        if (this.synth) this.synth.play('pickup');
      };
    }

    if (btnPlinkoLeave) {
      btnPlinkoLeave.onclick = () => {
        this.leavePlinkoMultiplayer();
        if (this.synth) this.synth.play('teleport');
      };
    }

    if (btnPlinkoCamYes) {
      btnPlinkoCamYes.onclick = () => {
        if (plinkoCamModal) plinkoCamModal.style.display = 'none';
        this.joinPlinkoMultiplayer(true);
        if (this.synth) this.synth.play('health');
      };
    }

    if (btnPlinkoCamNo) {
      btnPlinkoCamNo.onclick = () => {
        if (plinkoCamModal) plinkoCamModal.style.display = 'none';
        this.joinPlinkoMultiplayer(false);
        if (this.synth) this.synth.play('pickup');
      };
    }

    if (btnPlinkoCamCancel) {
      btnPlinkoCamCancel.onclick = () => {
        if (plinkoCamModal) plinkoCamModal.style.display = 'none';
        if (this.synth) this.synth.play('damage');
      };
    }
  }

  joinPlinkoMultiplayer(wantsCamera) {
    if (this.plinkoMultiplayerActive) return;

    this.plinkoMultiplayerActive = true;
    this.plinkoParticipants = new Map();
    this.plinkoPeers = new Map();

    const defaultNames = ['Ares', 'Zeus', 'Hades', 'Poseidon', 'Apollo', 'Athena', 'Artemis', 'Hermes', 'Hera', 'Demeter'];
    this.plinkoLocalName = defaultNames[Math.floor(Math.random() * defaultNames.length)] + '_' + Math.floor(Math.random() * 90 + 10);

    const netStatus = document.getElementById('plinko-net-status');
    if (netStatus) {
      netStatus.textContent = 'Lobby Active';
      netStatus.style.color = '#10b981';
      netStatus.style.background = 'rgba(16, 185, 129, 0.15)';
    }

    const btnJoin = document.getElementById('btn-plinko-join-public');
    const btnLeave = document.getElementById('btn-plinko-leave-public');
    if (btnJoin) btnJoin.style.display = 'none';
    if (btnLeave) btnLeave.style.display = 'block';

    const handlePlinkoJoin = (stream) => {
      this.plinkoLocalStream = stream;

      // Listen to incoming Plinko multiplayer messages
      this._unsubPlinkoMsg = this.net.on('plinko:message', (evt) => {
        if (!evt || !evt.event) return;
        const data = evt.payload;
        if (evt.event === 'plinko:join') {
          this.handlePlinkoRemoteJoin(data);
        } else if (evt.event === 'plinko:presence') {
          this.handlePlinkoRemotePresence(data);
        } else if (evt.event === 'plinko:left') {
          this.handlePlinkoRemoteLeft(data);
        } else if (evt.event === 'plinko:drop') {
          this.handleRemotePlinkoDrop(data);
        }
      });

      // Send join event to other peers
      this.broadcastPlinkoEvent('join', {
        playerId: this.net.localPlayerId,
        playerName: this.plinkoLocalName,
        hasVideo: !!stream,
        credits: this.plinkoState ? this.plinkoState.credits : 1000
      });

      this.log(`👥 Joined multiplayer Plinko Lobby as [${this.plinkoLocalName}].`, "success");
      this.updatePlinkoMultiplayerSeatsUI();
    };

    if (wantsCamera) {
      this.log("🎥 Requesting camera permissions for real-time video session...", "info");
      navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, frameRate: 15 },
        audio: true
      }).then(stream => {
        handlePlinkoJoin(stream);
      }).catch(err => {
        console.warn("Camera access denied or failed:", err);
        this.log("⚠️ Camera access denied or not available. Joining with avatar only.", "warning");
        handlePlinkoJoin(null);
      });
    } else {
      handlePlinkoJoin(null);
    }
  }

  leavePlinkoMultiplayer() {
    if (!this.plinkoMultiplayerActive) return;
    this.plinkoMultiplayerActive = false;

    this.broadcastPlinkoEvent('left', { playerId: this.net.localPlayerId });

    if (this.plinkoLocalStream) {
      this.plinkoLocalStream.getTracks().forEach(track => track.stop());
      this.plinkoLocalStream = null;
    }

    if (this._unsubPlinkoMsg) {
      this._unsubPlinkoMsg();
      this._unsubPlinkoMsg = null;
    }

    this.plinkoParticipants = null;
    this.plinkoPeers = null;

    const netStatus = document.getElementById('plinko-net-status');
    if (netStatus) {
      netStatus.textContent = 'Single Player';
      netStatus.style.color = '#ef4444';
      netStatus.style.background = 'rgba(239, 68, 68, 0.1)';
    }

    const btnJoin = document.getElementById('btn-plinko-join-public');
    const btnLeave = document.getElementById('btn-plinko-leave-public');
    if (btnJoin) btnJoin.style.display = 'block';
    if (btnLeave) btnLeave.style.display = 'none';

    this.updatePlinkoMultiplayerSeatsUI();
    this.log("🔌 Left multiplayer Plinko session.", "info");
  }

  broadcastPlinkoEvent(type, data) {
    if (this.net && this.net.activeTransport && this.net.activeTransport.connected) {
      this.net.activeTransport.send('plinko:message', { event: `plinko:${type}`, payload: data });
    }
  }

  handlePlinkoRemoteJoin(data) {
    if (!data || data.playerId === this.net.localPlayerId) return;
    this.plinkoParticipants.set(data.playerId, {
      playerId: data.playerId,
      playerName: data.playerName,
      hasVideo: data.hasVideo,
      credits: data.credits || 1000,
      lastPresence: Date.now()
    });

    // Send reply presence back to the newcomer
    this.broadcastPlinkoEvent('presence', {
      playerId: this.net.localPlayerId,
      playerName: this.plinkoLocalName,
      hasVideo: !!this.plinkoLocalStream,
      credits: this.plinkoState ? this.plinkoState.credits : 1000
    });

    this.log(`👥 Player [${data.playerName}] joined the Plinko lobby.`, "info");
    this.updatePlinkoMultiplayerSeatsUI();
  }

  handlePlinkoRemotePresence(data) {
    if (!data || data.playerId === this.net.localPlayerId) return;
    this.plinkoParticipants.set(data.playerId, {
      playerId: data.playerId,
      playerName: data.playerName,
      hasVideo: data.hasVideo,
      credits: data.credits || 1000,
      lastPresence: Date.now()
    });
    this.updatePlinkoMultiplayerSeatsUI();
  }

  handlePlinkoRemoteLeft(data) {
    if (!data) return;
    if (this.plinkoParticipants && this.plinkoParticipants.has(data.playerId)) {
      this.plinkoParticipants.delete(data.playerId);
      this.log(`👥 Player left the Plinko lobby.`, "info");
    }
    this.updatePlinkoMultiplayerSeatsUI();
  }

  handleRemotePlinkoDrop(data) {
    const ps = this.plinkoState;
    if (!ps) return;

    // Determine ruby/chrome/aesthetic properties from data
    const ballObj = {
      id: data.id,
      pos: [data.startX, 2.45, 0.0],
      vel: [data.startVx, -0.5, 0.0],
      color: data.color || [1.0, 0.35, 0.0],
      metal: data.ballType === 'chrome' ? 0.95 : 0.0,
      rough: data.ballType === 'chrome' ? 0.05 : 0.1,
      matType: data.ballType === 'ruby' ? 12 : 0,
      radius: 0.032,
      lastPegHitId: "",
      trail: [],
      payoutHandled: true, // Remote balls don't award payout to local player
      isRemote: true,
      ownerName: data.playerName || 'Guest'
    };

    ps.balls.push(ballObj);

    if (this.physicsWorker) {
      this.physicsWorker.postMessage({
        type: 'dropBall',
        id: data.id,
        pos: ballObj.pos,
        vel: ballObj.vel,
        radius: ballObj.radius,
        color: ballObj.color
      });
    }
  }

  updatePlinkoMultiplayerSeatsUI() {
    const seatsWrapper = document.getElementById('roulette-multiplayer-seats-wrapper');
    const seatsContainer = document.getElementById('roulette-multiplayer-seats');
    if (!seatsContainer) return;

    if (!this.plinkoMultiplayerActive) {
      if (seatsWrapper) seatsWrapper.style.display = 'none';
      seatsContainer.style.display = 'none';
      return;
    }

    if (seatsWrapper) seatsWrapper.style.display = 'flex';
    seatsContainer.style.display = 'flex';
    seatsContainer.innerHTML = '';

    // Set the drag handle text dynamically
    const handleSpan = document.querySelector('#roulette-seats-drag-handle span');
    if (handleSpan) handleSpan.textContent = '✥ GRAB TO DRAG PLINKO LOBBY PEERS';

    const localSeat = document.createElement('div');
    localSeat.className = 'roulette-seat';
    const localColor = '#10b981';
    const localCredits = this.plinkoState ? this.plinkoState.credits : 1000;
    
    localSeat.style = `pointer-events: auto; background: rgba(9, 21, 16, 0.85); border: 2px solid ${localColor}; border-radius: 12px; width: 130px; display: flex; flex-direction: column; align-items: center; padding: 6px; box-shadow: 0 4px 15px rgba(0,0,0,0.5); overflow: hidden; position: relative;`;
    
    if (this.plinkoLocalStream) {
      localSeat.innerHTML = `
        <div style="position: relative; width: 118px; height: 88px; background: #000; border-radius: 8px; overflow: hidden;">
          <video id="plinko-local-video" autoplay playsinline muted style="width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1);"></video>
          <div class="roulette-chips-indicator" style="position: absolute; bottom: 4px; right: 4px; background: rgba(16,185,129,0.95); padding: 2px 6px; border-radius: 10px; font-size: 10px; color: #fff; font-weight: bold; font-family: monospace; border: 1px solid rgba(255,255,255,0.2); text-shadow: 0 1px 1px #000;">$${localCredits}</div>
        </div>
        <span style="font-size: 11px; font-weight: bold; color: #6ee7b7; margin-top: 4px; text-shadow: 0 1px 2px #000; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">You (Cam)</span>
      `;
      seatsContainer.appendChild(localSeat);
      setTimeout(() => {
        const video = document.getElementById('plinko-local-video');
        if (video && this.plinkoLocalStream) {
          video.srcObject = this.plinkoLocalStream;
        }
      }, 0);
    } else {
      localSeat.innerHTML = `
        <div style="position: relative; width: 118px; height: 88px; background: #1e293b; border-radius: 8px; display: flex; align-items: center; justify-content: center; border: 1px solid rgba(16,185,129,0.15);">
          <div style="width: 44px; height: 44px; border-radius: 50%; background: #10b981; color: #fff; font-weight: bold; font-size: 18px; display: flex; align-items: center; justify-content: center; border: 2px solid #34d399; text-shadow: 0 1px 1px #000;">ME</div>
          <div class="roulette-chips-indicator" style="position: absolute; bottom: 4px; right: 4px; background: rgba(16,185,129,0.95); padding: 2px 6px; border-radius: 10px; font-size: 10px; color: #fff; font-weight: bold; font-family: monospace; border: 1px solid rgba(255,255,255,0.2); text-shadow: 0 1px 1px #000;">$${localCredits}</div>
        </div>
        <span style="font-size: 11px; font-weight: bold; color: #6ee7b7; margin-top: 4px; text-shadow: 0 1px 2px #000; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">You</span>
      `;
      seatsContainer.appendChild(localSeat);
    }

    if (this.plinkoParticipants) {
      for (const [id, p] of this.plinkoParticipants.entries()) {
        const remoteSeat = document.createElement('div');
        remoteSeat.className = 'roulette-seat';
        const pColor = '#06b6d4';
        
        remoteSeat.style = `pointer-events: auto; background: rgba(9, 21, 16, 0.85); border: 2px solid ${pColor}; border-radius: 12px; width: 130px; display: flex; flex-direction: column; align-items: center; padding: 6px; box-shadow: 0 4px 15px rgba(0,0,0,0.5); overflow: hidden; position: relative;`;
        
        remoteSeat.innerHTML = `
          <div style="position: relative; width: 118px; height: 88px; background: #1e293b; border-radius: 8px; display: flex; align-items: center; justify-content: center; border: 1px solid rgba(6,182,212,0.15);">
            <div style="width: 44px; height: 44px; border-radius: 50%; background: #06b6d4; color: #fff; font-weight: bold; font-size: 18px; display: flex; align-items: center; justify-content: center; border: 2px solid #22d3ee; text-shadow: 0 1px 1px #000;">
              ${(p.playerName || 'PEER').substring(0, 2).toUpperCase()}
            </div>
            <div class="roulette-chips-indicator" style="position: absolute; bottom: 4px; right: 4px; background: rgba(6,182,212,0.95); padding: 2px 6px; border-radius: 10px; font-size: 10px; color: #fff; font-weight: bold; font-family: monospace; border: 1px solid rgba(255,255,255,0.2); text-shadow: 0 1px 1px #000;">$${p.credits || 1000}</div>
          </div>
          <span style="font-size: 11px; font-weight: bold; color: #22d3ee; margin-top: 4px; text-shadow: 0 1px 2px #000; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${p.playerName || 'Guest'}</span>
        `;
        seatsContainer.appendChild(remoteSeat);
      }
    }
  }

  updatePlinkoUI() {
    const ps = this.plinkoState;
    if (!ps) return;

    const creditsEl = document.getElementById('plinko-credits-val');
    if (creditsEl) creditsEl.textContent = ps.credits;

    const highScoreEl = document.getElementById('plinko-highscore-val');
    if (highScoreEl) highScoreEl.textContent = ps.highScore;

    const countEl = document.getElementById('plinko-dropped-val');
    if (countEl) countEl.textContent = ps.totalDropped;

    const payoutEl = document.getElementById('plinko-payout-val');
    if (payoutEl) {
      payoutEl.textContent = ps.lastPayout > 0 ? `+${ps.lastPayout}` : "0";
    }

    const summaryEl = document.getElementById('plinko-stats-summary');
    if (summaryEl) {
      summaryEl.textContent = `Cost: 10 | High Score: ${ps.highScore}`;
    }

    if (this.plinkoMultiplayerActive) {
      this.updatePlinkoMultiplayerSeatsUI();
      this.broadcastPlinkoEvent('presence', {
        playerId: this.net.localPlayerId,
        playerName: this.plinkoLocalName,
        hasVideo: !!this.plinkoLocalStream,
        credits: ps.credits
      });
    }
  }

  dropPlinkoBall() {
    const ps = this.plinkoState;
    if (!ps) return;

    if (ps.credits < 10) {
      this.log("Insufficient Credits! Please click RESET BOARD to get 1000 credits.", "warning");
      if (this.synth) this.synth.play('elevator');
      return;
    }

    ps.credits -= 10;
    ps.totalDropped++;
    this.updatePlinkoUI();
    if (this.speechAnnouncer) {
      this.speechAnnouncer.announcePlinkoDrop();
    }

    // On mobile devices, auto-hide UI popup when playing so board is unobstructed (unless user explicitly opened it)
    if (this.isMobileDevice() && !ps.userOpenedOnMobile) {
      this.hidePlinkoMobileUI();
      if (ps.restoreTimeout) {
        clearTimeout(ps.restoreTimeout);
        ps.restoreTimeout = null;
      }
    }

    const startX = (Math.random() - 0.5) * 0.12;
    const startY = 2.45;
    const startZ = 0.0;

    const startVx = (Math.random() - 0.5) * 0.4;
    const startVy = -0.5;

    let bColor = [1.0, 0.35, 0.0];
    let bMetal = 0.0;
    let bRough = 0.1;
    let bMatType = 0;

    if (ps.ballType === 'chrome') {
      bColor = [0.95, 0.95, 0.95];
      bMetal = 0.95;
      bRough = 0.05;
      bMatType = 0;
    } else if (ps.ballType === 'ruby') {
      bColor = [0.9, 0.05, 0.15];
      bMetal = 0.1;
      bRough = 0.08;
      bMatType = 12;
    }

    const ballId = Math.random().toString(36).substring(2, 9);
    const ballObj = {
      id: ballId,
      pos: [startX, startY, startZ],
      vel: [startVx, startVy, 0.0],
      color: bColor,
      metal: bMetal,
      rough: bRough,
      matType: bMatType,
      radius: 0.032,
      lastPegHitId: "",
      trail: [],
      payoutHandled: false
    };

    ps.balls.push(ballObj);

    if (this.physicsWorker) {
      this.physicsWorker.postMessage({
        type: 'dropBall',
        id: ballId,
        pos: ballObj.pos,
        vel: ballObj.vel,
        radius: ballObj.radius,
        color: bColor
      });
    }

    if (this.plinkoMultiplayerActive) {
      this.broadcastPlinkoEvent('drop', {
        id: ballId,
        startX: startX,
        startVx: startVx,
        ballType: ps.ballType,
        color: bColor,
        playerName: this.plinkoLocalName || 'Player'
      });
    }

    if (this.synth) this.synth.play('laser');
  }

  spawnPlinkoShockwave(px, py, color, effectType = null, customMaxRadius = 0.24) {
    const ps = this.plinkoState;
    if (!ps || !ps.shockwaveRings) return;

    const effect = effectType || ps.touchEffect || 'pulsering';
    const now = performance.now();

    // Spawn 1 or 2 concentric expanding radius circles (primary ring and echo ring)
    const numRings = (effect === 'pulsering' || effect === 'chromatic') ? 2 : 1;

    for (let r = 0; r < numRings; r++) {
      for (let i = 0; i < ps.shockwaveRings.length; i++) {
        const ring = ps.shockwaveRings[i];
        if (!ring.active) {
          ring.active = true;
          ring.pos[0] = px;
          ring.pos[1] = py;
          ring.pos[2] = 0.015 + r * 0.002;
          ring.startTime = now + r * 65; // slight delay for concentric echo ring
          ring.duration = (effect === 'electro' ? 0.32 : (effect === 'halo' ? 0.52 : 0.46));
          ring.radius = 0.02;
          ring.maxRadius = customMaxRadius * (r === 1 ? 1.25 : 1.0);
          ring.color = [color[0], color[1], color[2]];
          ring.type = effect;
          ring.phase = r;
          break;
        }
      }
    }
  }

  spawnPlinkoSparkles(px, py, color, count = 6) {
    // Forward to expanding radius shockwave circles with additive glow
    this.spawnPlinkoShockwave(px, py, color);
  }

  hslToRgb(h, s, l) {
    let r, g, b;
    if (s === 0) {
      r = g = b = l; // achromatic
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    return [r, g, b];
  }

  updatePlinkoPhysics(dt) {
    const ps = this.plinkoState;
    if (!ps) return;

    if (ps.autoDrop) {
      ps.autoDropTimer += dt;
      if (ps.autoDropTimer >= 0.35) {
        ps.autoDropTimer = 0.0;
        this.dropPlinkoBall();
      }
    }

    const now = performance.now();

    // Update expanding radius shockwave rings
    if (ps.shockwaveRings) {
      ps.shockwaveRings.forEach(ring => {
        if (ring.active) {
          if (now < ring.startTime) return;
          const elapsed = (now - ring.startTime) / 1000.0;
          if (elapsed >= ring.duration) {
            ring.active = false;
          } else {
            const progress = elapsed / ring.duration;
            const easeOut = 1.0 - Math.pow(1.0 - progress, 3.0);
            ring.radius = 0.02 + (ring.maxRadius - 0.02) * easeOut;
          }
        }
      });
    }

    // Tick the background Web Worker for Plinko physics
    if (this.physicsWorker && !this._physicsWorkerTickPending) {
      this._physicsWorkerTickPending = true;
      this.physicsWorker.postMessage({ type: 'tick', dt: dt });
    }
  }

  handlePhysicsWorkerTickResult(data) {
    this._physicsWorkerTickPending = false;

    // 1. If currently in 3D Roulette Scene, process Roulette updates
    if (this.state.demoScene === 'roulette' && this.rouletteState) {
      const rs = this.rouletteState;
      if (data.roulette) {
        rs.wheelAngle = data.roulette.wheelAngle;
        if (data.roulette.ball) {
          rs.ball = data.roulette.ball;
          if (data.roulette.winPocket !== null && !rs.payoutHandled) {
            rs.payoutHandled = true;
            rs.spinning = true; // Lock betting while waiting 2 seconds
            this.log("Ball dropped and settled! Resolving round in 2 seconds...", "info");

            setTimeout(() => {
              rs.spinning = false; // Open betting!
              rs.lastOutcomePocket = data.roulette.winPocket;

              // 1. Calculate win and add to balance
              this.computeRoulettePayout(data.roulette.winPocket);

              // 2. Record current active chips for REPEAT (before clearing them)
              if (this.rouletteChips && this.rouletteChips.length > 0) {
                rs.lastRoundBets = this.rouletteChips.map(c => ({
                  actorId: c.actorId,
                  value: c.value,
                  actorName: c.actorName
                }));
              }

              // 3. Clear all active bets from the table
              this.rouletteChips = [];
              if (this.rouletteActors) {
                this.rouletteActors.forEach(a => { a.betTotal = 0; });
              }

              // 4. Force state UI redraw
              this.updateRouletteUI();
              this.log("Betting is now OPEN again!", "success");
              if (this.speechAnnouncer) {
                this.speechAnnouncer.announceRouletteBettingOpen();
              }
            }, 2000);
          }
        } else {
          rs.ball = null;
        }

        // Play authentic clatter and pocket drop synthesizers
        if (data.roulette.hitSound && this.synth) {
          if (data.roulette.hitSound === 'pocket') {
            this.synth.play('health');
          } else if (data.roulette.hitSound === 'rim') {
            this.synth.play('ammo');
          } else {
            this.synth.play('pickup');
          }
        }
      }
      return;
    }

    const ps = this.plinkoState;
    if (!ps) return;

    // 1. Process peg impacts
    if (data.hits) {
      data.hits.forEach(hit => {
        // Trigger visual ripple / flash on peg
        this.spawnPlinkoShockwave(hit.x, hit.y, hit.color, ps.touchEffect);
        ps.recentPegHits[hit.pegId] = performance.now();
        if (this.synth) this.synth.play('hit');
      });
    }

    // 2. Synchronize ball lists
    const ballsMap = new Map();
    data.balls.forEach(wb => {
      ballsMap.set(wb.id, wb);
    });

    const activeBalls = [];
    ps.balls.forEach(b => {
      const wb = ballsMap.get(b.id);
      if (wb) {
        b.pos[0] = wb.pos[0];
        b.pos[1] = wb.pos[1];
        b.pos[2] = wb.pos[2];
        b.vel[0] = wb.vel[0];
        b.vel[1] = wb.vel[1];
        b.vel[2] = wb.vel[2];
        if (wb.rot) b.rot = wb.rot;
        if (wb.angVel) b.angVel = wb.angVel;

        // Add trail positions
        if (ps.trailMode !== 'off') {
          const now = performance.now();
          if (!b.trail) b.trail = [];
          const lastP = b.trail[b.trail.length - 1];
          if (!lastP || (now - lastP.time > 12)) {
            b.trail.push({
              x: b.pos[0],
              y: b.pos[1],
              z: b.pos[2],
              time: now,
              color: [b.color[0], b.color[1], b.color[2]]
            });
          }
          while (b.trail.length > 0 && (now - b.trail[0].time > 360)) {
            b.trail.shift();
          }
        }

        // Payout detection
        if (b.pos[1] <= 0.41 && !b.payoutHandled) {
          b.payoutHandled = true;
          this.handleBallLanding(b);
        }

        activeBalls.push(b);
      }
    });

    ps.balls = activeBalls;
  }

  handleBallLanding(b) {
    const ps = this.plinkoState;
    if (!ps) return;

    const R = ps.rows;
    const B = R + 2;
    const binW = 1.84 / B;
    const startBinX = -0.92;

    const landingX = b.pos[0];
    let binIdx = Math.floor((landingX - startBinX) / binW);
    binIdx = Math.max(0, Math.min(B - 1, binIdx));

    const halfBins = (B - 1) / 2;
    const distFromCenter = Math.abs(binIdx - halfBins) / halfBins;
    
    let multiplier = 0.2;
    if (distFromCenter < 0.2) {
      multiplier = 0.2;
    } else if (distFromCenter < 0.4) {
      multiplier = 0.5;
    } else if (distFromCenter < 0.6) {
      multiplier = 1.5;
    } else if (distFromCenter < 0.8) {
      multiplier = 4.0;
    } else {
      multiplier = 12.0;
    }

    const winAmount = Math.round(10 * multiplier);
    ps.credits += winAmount;
    ps.lastPayout = winAmount;

    if (ps.credits > ps.highScore) {
      ps.highScore = ps.credits;
    }

    this.updatePlinkoUI();
    this.log(`Ball landed in bin ${binIdx + 1} (Multiplier: ${multiplier}x). Payout: ${winAmount} credits!`, "success");
    if (this.speechAnnouncer) {
      this.speechAnnouncer.announcePlinkoWin(multiplier, winAmount);
    }
    
    let binHighlightColor = [0.1, 0.8, 1.0];
    if (multiplier >= 12.0) binHighlightColor = [1.0, 0.85, 0.1];
    else if (multiplier >= 4.0) binHighlightColor = [0.2, 1.0, 0.4];
    this.spawnPlinkoShockwave(landingX, 0.44, binHighlightColor, ps.touchEffect, 0.38);

    if (this.synth) {
      if (multiplier >= 4.0) {
        this.synth.play('health');
      } else {
        this.synth.play('elevator');
      }
    }

    // Restore popup on mobile if all balls are cleared and autoDrop is off
    if (ps.balls.length <= 1 && this.isMobileDevice() && ps.autoHiddenOnMobile && !ps.autoDrop) {
      if (ps.restoreTimeout) clearTimeout(ps.restoreTimeout);
      ps.restoreTimeout = setTimeout(() => {
        if (this.state.demoScene === 'plinko' && ps.balls.length === 0 && !ps.autoDrop) {
          this.showPlinkoMobileUI();
        }
      }, 3000);
    }
  }

  // =========================================================================
  // DEMO MEMORY MANAGEMENT & RESOURCE PURGE SYSTEM
  // =========================================================================

  render3DPlinko(progInfo, timestamp) {
    const gl = this.gl;
    const ps = this.plinkoState;
    if (!ps) return;

    this.setupDefaultSceneLighting(progInfo);

    const cubeMesh = this.meshBuffers[1];
    const sphereMesh = this.meshBuffers[0];
    const pegMesh = this.meshBuffers[2];
    const quadMesh = this.meshBuffers[5];
    const ringMesh = this.meshBuffers[6];
    const diskMesh = this.meshBuffers[7];

    if (!cubeMesh || !sphereMesh || !pegMesh || !quadMesh) return;

    const drawCube = (px, py, pz, sx, sy, sz, color, rough = 0.25, metal = 0.85, matType = 0) => {
      gl.bindVertexArray(cubeMesh.vao);
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = sy; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.1);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawSphere = (px, py, pz, sx, sy, sz, color, rough = 0.15, metal = 0.95, matType = 0, rot = [0, 0, 0]) => {
      gl.bindVertexArray(sphereMesh.vao);

      // Compute rotation matrix from Euler angles (Y * X * Z order)
      const cx = Math.cos(rot[0]), sx_ = Math.sin(rot[0]);
      const cy = Math.cos(rot[1]), sy_ = Math.sin(rot[1]);
      const cz = Math.cos(rot[2]), sz_ = Math.sin(rot[2]);

      const r00 = cy * cz + sy_ * sx_ * sz_;
      const r01 = cz * sy_ * sx_ - cy * sz_;
      const r02 = cx * sy_;
      const r10 = cx * sz_;
      const r11 = cx * cz;
      const r12 = -sx_;
      const r20 = cy * sy_ * sx_ - cz * sy_;
      const r21 = cy * cz * sx_ + sy_ * sz_;
      const r22 = cy * cx;

      this.modelMatrix[0] = r00 * sx;  this.modelMatrix[1] = r01 * sy;  this.modelMatrix[2] = r02 * sz;  this.modelMatrix[3] = 0;
      this.modelMatrix[4] = r10 * sx;  this.modelMatrix[5] = r11 * sy;  this.modelMatrix[6] = r12 * sz;  this.modelMatrix[7] = 0;
      this.modelMatrix[8] = r20 * sx;  this.modelMatrix[9] = r21 * sy;  this.modelMatrix[10] = r22 * sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px;        this.modelMatrix[13] = py;        this.modelMatrix[14] = pz;        this.modelMatrix[15] = 1;

      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawPeg = (px, py, pz, sx, sy, sz, color, rough = 0.1, metal = 0.9, matType = 0) => {
      gl.bindVertexArray(pegMesh.vao);
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = sy; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      gl.drawElements(gl.TRIANGLES, pegMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawRing = (px, py, pz, sx, sy, sz, color, rough = 0.01, metal = 0.0, matType = 12) => {
      if (!ringMesh) return;
      gl.bindVertexArray(ringMesh.vao);
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = sy; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawDisk = (px, py, pz, sx, sy, sz, color, rough = 0.01, metal = 0.0, matType = 12) => {
      if (!diskMesh) return;
      gl.bindVertexArray(diskMesh.vao);
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = sy; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      gl.drawElements(gl.TRIANGLES, diskMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    if (progInfo.uUseTexMaps) gl.uniform1i(progInfo.uUseTexMaps, 0);

    // Plinko Board Backing and Frame
    drawCube(0.0, 1.35, -0.05, 2.0, 2.4, 0.04, [0.06, 0.08, 0.11], 0.35, 0.1, 0);
    drawCube(-1.0, 1.35, 0.0, 0.04, 2.4, 0.08, [0.1, 0.8, 0.4], 0.2, 0.9, 0);
    drawCube(1.0, 1.35, 0.0, 0.04, 2.4, 0.08, [0.1, 0.8, 0.4], 0.2, 0.9, 0);
    drawCube(0.0, 2.55, 0.0, 2.0, 0.04, 0.08, [0.1, 0.8, 0.4], 0.2, 0.9, 0);

    const now = performance.now();
    ps.pegs.forEach(peg => {
      const lastHitTime = ps.recentPegHits[peg.id] || 0;
      const age = now - lastHitTime;
      
      let pColor = [0.8, 0.85, 0.9];
      let pRough = 0.1;
      let pMetal = 0.95;
      let pScale = 0.026;

      if (age < 150) {
        const t = 1.0 - (age / 150);
        pColor = [0.1 + t * 0.9, 0.9 + t * 0.1, 0.4 + t * 0.6];
        pScale = 0.026 * (1.0 + t * 0.45);
        pRough = 0.02;
        pMetal = 0.99;
      }

      drawPeg(peg.x, peg.y, 0.0, pScale, pScale, pScale * 1.5, pColor, pRough, pMetal, 0);
    });

    const R = ps.rows;
    const B = R + 2;
    const binW = 1.84 / B;
    const startBinX = -0.92;

    for (let bIdx = 0; bIdx < B; bIdx++) {
      const bCenterX = startBinX + (bIdx + 0.5) * binW;
      const halfBins = (B - 1) / 2;
      const distFromCenter = Math.abs(bIdx - halfBins) / halfBins;
      let binColor = [0.4, 0.45, 0.5];

      if (distFromCenter < 0.2) {
        binColor = [0.8, 0.2, 0.2];
      } else if (distFromCenter < 0.4) {
        binColor = [0.8, 0.5, 0.2];
      } else if (distFromCenter < 0.6) {
        binColor = [0.2, 0.6, 0.8];
      } else if (distFromCenter < 0.8) {
        binColor = [0.2, 0.8, 0.4];
      } else {
        binColor = [1.0, 0.85, 0.0];
      }

      if (bIdx > 0) {
        const dividerX = startBinX + bIdx * binW;
        drawCube(dividerX, 0.48, 0.0, 0.016, 0.16, 0.06, [0.3, 0.35, 0.4], 0.25, 0.6, 0);
      }

      drawCube(bCenterX, 0.41, 0.0, binW * 0.94, 0.02, 0.04, binColor, 0.1, 0.7, 0);
    }

    // Draw active solid Plinko balls
    ps.balls.forEach(b => {
      drawSphere(b.pos[0], b.pos[1], b.pos[2], b.radius, b.radius, b.radius, b.color, b.rough, b.metal, b.matType, b.rot || [0, 0, 0]);
    });

    // =============================================================
    // ADDITIVE BLENDING PASS FOR RADIUS CIRCLES, SHOCKWAVE RINGS & TRAILS
    // =============================================================
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);

    // 1. ADDITIVE BALL TRAILS (Pulsing luminous fluid light beam trailing each falling ball)
    if (ps.trailMode !== 'off') {
      ps.balls.forEach(b => {
        if (!b.trail || b.trail.length < 2) return;
        const trailLen = b.trail.length;
        for (let tIdx = 0; tIdx < trailLen; tIdx++) {
          const tp = b.trail[tIdx];
          const ageProgress = (now - tp.time) / 360.0;
          if (ageProgress < 0.0 || ageProgress > 1.0) continue;

          const taper = 1.0 - ageProgress * 0.65;
          const trailR = b.radius * taper * 0.85;

          let trailCol;
          if (ps.trailMode === 'rainbow') {
            const hue = (now * 0.0012 + tIdx * 0.07) % 1.0;
            const rgb = this.hslToRgb(hue, 1.0, 0.6);
            const fade = (1.0 - ageProgress) * 0.75;
            trailCol = [rgb[0] * fade, rgb[1] * fade, rgb[2] * fade];
          } else {
            // 'pulse'
            const pulse = Math.sin(now * 0.012 - tIdx * 0.35) * 0.5 + 0.5;
            const fade = (1.0 - ageProgress) * (0.45 + pulse * 0.45);
            const cR = tp.color[0] * (1.0 - pulse) + 0.1 * pulse;
            const cG = tp.color[1] * (1.0 - pulse) + 0.95 * pulse;
            const cB = tp.color[2] * (1.0 - pulse) + 0.85 * pulse;
            trailCol = [cR * fade, cG * fade, cB * fade];
          }

          drawDisk(tp.x, tp.y, tp.z - 0.005, trailR, trailR, 1.0, trailCol, 0.01, 0.0, 12);
          drawSphere(tp.x, tp.y, tp.z, trailR * 0.6, trailR * 0.6, trailR * 0.6, trailCol, 0.01, 0.0, 12);
        }
      });
    }

    // 2. EXPANDING RADIUS SHOCKWAVE CIRCLES & PULSING COLOR RINGS
    if (ps.shockwaveRings) {
      ps.shockwaveRings.forEach(ring => {
        if (!ring.active) return;
        if (now < ring.startTime) return;
        const elapsed = (now - ring.startTime) / 1000.0;
        const progress = Math.min(1.0, elapsed / ring.duration);
        if (progress >= 1.0) {
          ring.active = false;
          return;
        }

        const currentRadius = ring.radius;
        const fade = Math.sin(progress * Math.PI) * (1.0 - progress * 0.3);

        let ringCol;
        if (ring.type === 'chromatic') {
          // Rainbow chromatic wave pulsing continuously through the color spectrum
          const hue = (progress * 2.2 + now * 0.0025 + ring.phase * 0.3) % 1.0;
          const rgb = this.hslToRgb(hue, 1.0, 0.65);
          const pulse = Math.sin(progress * 16.0) * 0.25 + 0.75;
          const bright = fade * pulse * 1.1;
          ringCol = [rgb[0] * bright, rgb[1] * bright, rgb[2] * bright];
        } else if (ring.type === 'electro') {
          // High-voltage electric shockwave: sharp cyan-white lightning flash
          const flicker = 0.7 + 0.3 * Math.sin(now * 0.08 + progress * 20.0);
          const bright = fade * flicker * 1.3;
          if (progress < 0.25) {
            ringCol = [0.95 * bright, 0.98 * bright, 1.0 * bright];
          } else {
            ringCol = [0.15 * bright, 0.85 * bright, 1.0 * bright];
          }
        } else if (ring.type === 'halo') {
          // Radiant halo: soft expanding glowing disk + delicate ring with harmonic warmth
          const pulse = Math.sin(progress * 8.0) * 0.2 + 0.8;
          const bright = fade * pulse * 0.85;
          const hR = ring.color[0] * (1.0 - progress * 0.3);
          const hG = ring.color[1] * (0.8 + progress * 0.2);
          const hB = ring.color[2] * (0.9 + progress * 0.1);
          ringCol = [hR * bright, hG * bright, hB * bright];

          drawDisk(ring.pos[0], ring.pos[1], ring.pos[2] - 0.003, currentRadius * 0.85, currentRadius * 0.85, 1.0, [ringCol[0] * 0.35, ringCol[1] * 0.35, ringCol[2] * 0.35], 0.01, 0.0, 12);
        } else {
          // 'pulsering': concentric shockwave radius circles pulsing with neon luminance
          const pulse = Math.sin(progress * 18.0) * 0.35 + 0.65;
          const bright = fade * pulse * 1.0;
          const pR = (ring.color[0] * 0.7 + 0.2) * bright;
          const pG = (ring.color[1] * 0.7 + 0.8) * bright;
          const pB = (ring.color[2] * 0.7 + 0.4) * bright;
          ringCol = [pR, pG, pB];
        }

        drawRing(ring.pos[0], ring.pos[1], ring.pos[2], currentRadius, currentRadius, 1.0, ringCol, 0.01, 0.0, 12);
      });
    }

    // Restore standard opaque rendering state
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

}

export function registerPlinkoDemo(target) {
  return registerExtension(target, PlinkoDemoExtension);
}
