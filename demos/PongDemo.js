import { killer } from "../src/index.js";
import { registerExtension } from './registerExtension.js';

export class PongDemoExtension {
  activateDemo({ camSelect, isMobile } = {}) {
    this.state.cameraMode = 0;
    if (camSelect) camSelect.value = '0';
    this.state.camRadius = isMobile ? 8.4 : 7.2;
    this.state.camPitch = 0.88;
    this.state.camYaw = 0.0;
    this.state.camTarget[0] = 0.0;
    this.state.camTarget[1] = 0.15;
    this.state.camTarget[2] = 0.0;
    this.updateFPSOverlays?.();
    this.log('Loaded Demo 08: Retro 3D Arcade Pong Showcase', 'info');
    this.initPongDemo();
  }

  updateDemo(dt) {
    this.updatePongPhysics(dt);
  }

  renderDemoScene(progInfo, timestamp) {
    this.render3DPong(progInfo, timestamp);
  }

  disposeDemo() {
    this.leavePongMultiplayer?.();
    this.pongState = null;
    this.pongLocalStream?.getTracks?.().forEach((track) => track.stop());
    this.pongLocalStream = null;
    const banner = document.getElementById('pong-banner');
    const seats = document.getElementById('pong-video-seats-container');
    if (banner) banner.style.display = 'none';
    if (seats) seats.style.display = 'none';
  }

  initPongState() {
    if (this.pongState) return;
    this.pongState = {
      active: true,
      gameStarted: false, // Gameplay and Bot wait for UI validation (Start Match button)
      isModalOpen: true,
      mode: 'solo', // 'solo', 'local_2p', 'online'
      botDifficulty: 'medium', // 'easy', 'medium', 'hard'
      soundEnabled: true,
      isHost: true,
      serving: true,
      serveTimer: 1.8,
      serveDirection: 1, // 1: towards right, -1: towards left
      rallyCount: 0,
      highScore: 0,
      winner: null,
      tableRotY: 0.0,
      tableTiltX: 0.0,
      tableTiltZ: 0.0,
      tableRotVelY: 0.0,
      tableTiltVelX: 0.0,
      proffiMode: true,
      proffiTiltPhysics: true,
      paddles: {
        left: {
          x: -3.2,
          z: 0.0,
          targetZ: 0.0,
          width: 0.22,
          length: 1.0,
          speed: 15.0,
          score: 0,
          name: "Player 1",
          hitFlash: 0
        },
        right: {
          x: 3.2,
          z: 0.0,
          targetZ: 0.0,
          width: 0.22,
          length: 1.0,
          speed: 15.0,
          score: 0,
          name: "AI Bot",
          hitFlash: 0
        }
      },
      ball: {
        x: 0.0,
        y: 0.15,
        z: 0.0,
        vx: 0.0,
        vy: 0.0,
        vz: 0.0,
        radius: 0.14,
        speedMult: 1.0,
        maxSpeed: 14.0,
        trail: [],
        wallBounceFlash: 0
      },
      particles: [],
      online: {
        connected: false,
        roomId: 'pong-main',
        playerId: 'p_' + Math.random().toString(36).substr(2, 6),
        remotePlayerId: null,
        remotePlayerName: 'Opponent',
        hasVideo: false,
        remoteHasVideo: false
      }
    };
  }

  initPongDemo() {
    // Hide other HUDs and overlays
    const rouletteHUD = document.getElementById('roulette-banner');
    if (rouletteHUD) rouletteHUD.style.display = 'none';
    const plinkoHUD = document.getElementById('plinko-banner');
    if (plinkoHUD) plinkoHUD.style.display = 'none';
    const mobaOverlay = document.getElementById('moba-overlay');
    if (mobaOverlay) mobaOverlay.style.setProperty('display', 'none', 'important');
    const mobaStartupMenu = document.getElementById('moba-startup-menu');
    if (mobaStartupMenu) mobaStartupMenu.style.setProperty('display', 'none', 'important');

    // Show Pong banner HUD
    const pongBanner = document.getElementById('pong-banner');
    if (pongBanner) pongBanner.style.setProperty('display', 'flex', 'important');

    if (!this.pongState) {
      this.initPongState();
      this.initPongDOMEvents();
    } else {
      this.pongState.active = true;
      this.pongState.gameStarted = false;
      this.pongState.isModalOpen = true;
      this.pongState.ball.x = 0.0;
      this.pongState.ball.y = 0.15;
      this.pongState.ball.z = 0.0;
      this.pongState.ball.vx = 0.0;
      this.pongState.ball.vz = 0.0;
      this.pongState.paddles.left.z = 0.0;
      this.pongState.paddles.right.z = 0.0;
      this.pongState.tableRotY = 0.0;
      this.pongState.tableTiltX = 0.0;
      this.pongState.tableRotVelY = 0.0;
    }

    // Always pop up the Mode Selection modal when entering the demo
    this.openPongModeModal();
    this.updatePongHUD();
    this.updateMobileActionButtonsVisibility();
  }

  initPongDOMEvents() {
    if (this._pongDOMInitialized) return;
    this._pongDOMInitialized = true;

    // Mode card clicks in modal
    const modeCards = document.querySelectorAll('.pong-mode-card');
    const diffRow = document.getElementById('pong-bot-diff-row');

    modeCards.forEach(card => {
      const handleModeSelect = (e) => {
        if (e) e.stopPropagation();
        modeCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        const mode = card.dataset.mode;
        if (diffRow) {
          diffRow.style.display = mode === 'solo' ? 'flex' : 'none';
        }
        if (this.pongState) {
          this.pongState.mode = mode;
        }
      };
      card.addEventListener('click', handleModeSelect);
      card.addEventListener('pointerdown', handleModeSelect);
    });

    // Bot difficulty button clicks
    const diffButtons = document.querySelectorAll('.pong-diff-btn');
    diffButtons.forEach(btn => {
      const handleDiffSelect = (e) => {
        if (e) e.stopPropagation();
        diffButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (this.pongState) {
          this.pongState.botDifficulty = btn.dataset.diff;
        }
      };
      btn.addEventListener('click', handleDiffSelect);
      btn.addEventListener('pointerdown', handleDiffSelect);
    });

    // Modal START MATCH button (UI validation step)
    const startBtn = document.getElementById('btn-pong-start-match');
    if (startBtn) {
      const handleStart = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (!this.pongState) {
          this.initPongState();
        }
        const activeCard = document.querySelector('.pong-mode-card.active');
        const mode = activeCard ? activeCard.dataset.mode : (this.pongState.mode || 'solo');
        const camChk = document.getElementById('pong-enable-cam-chk');
        const wantsCam = camChk ? camChk.checked : false;
        const activeDiffBtn = document.querySelector('.pong-diff-btn.active');
        const diff = activeDiffBtn ? activeDiffBtn.dataset.diff : (this.pongState.botDifficulty || 'medium');

        this.selectPongMode(mode, wantsCam, diff);
        this.closePongModeModal();
      };
      startBtn.addEventListener('click', handleStart);
      startBtn.addEventListener('pointerdown', handleStart);
    }

    // Modal Close button
    const closeBtn = document.getElementById('btn-pong-modal-close');
    if (closeBtn) {
      const handleClose = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        this.closePongModeModal();
        if (!this.pongState) {
          this.initPongState();
        }
        if (!this.pongState.gameStarted) {
          const activeCard = document.querySelector('.pong-mode-card.active');
          const mode = activeCard ? activeCard.dataset.mode : (this.pongState.mode || 'solo');
          const camChk = document.getElementById('pong-enable-cam-chk');
          const wantsCam = camChk ? camChk.checked : false;
          const activeDiffBtn = document.querySelector('.pong-diff-btn.active');
          const diff = activeDiffBtn ? activeDiffBtn.dataset.diff : (this.pongState.botDifficulty || 'medium');
          this.selectPongMode(mode, wantsCam, diff);
        }
      };
      closeBtn.addEventListener('click', handleClose);
      closeBtn.addEventListener('pointerdown', handleClose);
    }

    // Banner HUD Buttons
    const btnOpenMode = document.getElementById('btn-pong-open-mode');
    if (btnOpenMode) {
      const handleOpenMode = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        this.openPongModeModal();
      };
      btnOpenMode.addEventListener('click', handleOpenMode);
      btnOpenMode.addEventListener('pointerdown', handleOpenMode);
    }

    const btnToggleVideo = document.getElementById('btn-pong-toggle-video');
    if (btnToggleVideo) {
      const handleToggleVideo = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        const seatsContainer = document.getElementById('pong-video-seats-container');
        if (seatsContainer) {
          const isVisible = seatsContainer.style.display !== 'none';
          if (isVisible) {
            seatsContainer.style.setProperty('display', 'none', 'important');
          } else {
            seatsContainer.style.setProperty('display', 'flex', 'important');
            if (!this.pongLocalStream) {
              this.startPongLocalMedia();
            }
          }
        }
      };
      btnToggleVideo.addEventListener('click', handleToggleVideo);
      btnToggleVideo.addEventListener('pointerdown', handleToggleVideo);
    }

    const btnReset = document.getElementById('btn-pong-reset');
    if (btnReset) {
      const handleReset = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (!this.pongState) {
          this.initPongState();
        }
        this.pongState.gameStarted = true;
        this.pongState.isModalOpen = false;
        this.closePongModeModal();
        this.resetPongMatch();
        this.log("Pong match scores reset.", "info");
      };
      btnReset.addEventListener('click', handleReset);
      btnReset.addEventListener('pointerdown', handleReset);
    }

    const btnResetTable = document.getElementById('btn-pong-reset-table');
    if (btnResetTable) {
      const handleResetTable = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (this.pongState) {
          this.pongState.tableRotY = 0.0;
          this.pongState.tableTiltX = 0.0;
          this.pongState.tableTiltZ = 0.0;
          this.pongState.tableRotVelY = 0.0;
          this.updatePongHUD();
          this.log("Proffi Pong: Table rotation & tilt reset to 0°.", "info");
        }
      };
      btnResetTable.addEventListener('click', handleResetTable);
      btnResetTable.addEventListener('pointerdown', handleResetTable);
    }

    // Video Seat Controls (Cam / Mic toggle)
    const btnCam = document.getElementById('btn-pong-toggle-cam');
    if (btnCam) {
      const handleCam = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (this.pongLocalStream) {
          const vTrack = this.pongLocalStream.getVideoTracks()[0];
          if (vTrack) {
            vTrack.enabled = !vTrack.enabled;
            btnCam.classList.toggle('off', !vTrack.enabled);
            btnCam.textContent = vTrack.enabled ? '📹 CAM' : '🚫 CAM';
          }
        } else {
          this.startPongLocalMedia();
        }
      };
      btnCam.addEventListener('click', handleCam);
      btnCam.addEventListener('pointerdown', handleCam);
    }

    const btnMic = document.getElementById('btn-pong-toggle-mic');
    if (btnMic) {
      const handleMic = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (this.pongLocalStream) {
          const aTrack = this.pongLocalStream.getAudioTracks()[0];
          if (aTrack) {
            aTrack.enabled = !aTrack.enabled;
            btnMic.classList.toggle('off', !aTrack.enabled);
            btnMic.textContent = aTrack.enabled ? '🎤 MIC' : '🔇 MUTE';
          }
        }
      };
      btnMic.addEventListener('click', handleMic);
      btnMic.addEventListener('pointerdown', handleMic);
    }
  }

  openPongModeModal() {
    const modal = document.getElementById('pong-mode-modal');
    if (modal) {
      modal.classList.add('active');
      modal.style.setProperty('display', 'flex', 'important');
      if (this.pongState) {
        this.pongState.isModalOpen = true;
      }
      const curMode = this.pongState ? this.pongState.mode : 'solo';
      document.querySelectorAll('.pong-mode-card').forEach(card => {
        card.classList.toggle('active', card.dataset.mode === curMode);
      });
      const diffRow = document.getElementById('pong-bot-diff-row');
      if (diffRow) {
        diffRow.style.display = curMode === 'solo' ? 'flex' : 'none';
      }
      const curDiff = this.pongState ? this.pongState.botDifficulty : 'medium';
      document.querySelectorAll('.pong-diff-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.diff === curDiff);
      });
    }
  }

  closePongModeModal() {
    const modal = document.getElementById('pong-mode-modal');
    if (modal) {
      modal.classList.remove('active');
      modal.style.setProperty('display', 'none', 'important');
    }
    if (this.pongState) {
      this.pongState.isModalOpen = false;
    }
  }

  selectPongMode(mode, wantsCamera, diff) {
    if (!this.pongState) {
      this.initPongState();
    }
    this.pongState.mode = mode;
    if (diff) this.pongState.botDifficulty = diff;
    this.pongState.gameStarted = true;
    this.pongState.isModalOpen = false;
    this.closePongModeModal();

    this.resetPongMatch();

    const seatRightTag = document.getElementById('pong-remote-tag');
    const seatRightName = document.getElementById('pong-seat-right-name');
    const seatCircle = document.getElementById('pong-remote-avatar-circle');

    if (mode === 'solo') {
      this.pongState.paddles.left.name = "Player 1 (You)";
      this.pongState.paddles.right.name = `AI Bot (${this.pongState.botDifficulty.toUpperCase()})`;
      if (seatRightTag) seatRightTag.textContent = "AI BOT";
      if (seatRightName) seatRightName.textContent = this.pongState.paddles.right.name;
      if (seatCircle) seatCircle.textContent = "BOT";
      this.leavePongMultiplayer();
    } else if (mode === 'local_2p') {
      this.pongState.paddles.left.name = "Player 1 [W/S]";
      this.pongState.paddles.right.name = "Player 2 [▲/▼]";
      if (seatRightTag) seatRightTag.textContent = "LOCAL P2";
      if (seatRightName) seatRightName.textContent = "Player 2 [▲/▼]";
      if (seatCircle) seatCircle.textContent = "P2";
      this.leavePongMultiplayer();
    } else if (mode === 'online') {
      this.pongState.paddles.left.name = "Host (You)";
      this.pongState.paddles.right.name = "Online Opponent";
      if (seatRightTag) seatRightTag.textContent = "PEER";
      if (seatRightName) seatRightName.textContent = "Online Opponent";
      if (seatCircle) seatCircle.textContent = "NET";
      this.joinPongMultiplayer(wantsCamera);
    }

    const seatsContainer = document.getElementById('pong-video-seats-container');
    if (seatsContainer) {
      seatsContainer.style.display = (mode === 'online' || wantsCamera) ? 'flex' : 'none';
    }

    if (wantsCamera && !this.pongLocalStream) {
      this.startPongLocalMedia();
    }

    this.closePongModeModal();
    this.updatePongHUD();
    this.log(`Pong Match Started: [${mode.toUpperCase()}]`, "success");
  }

  resetPongMatch() {
    if (!this.pongState) return;
    this.pongState.paddles.left.score = 0;
    this.pongState.paddles.right.score = 0;
    this.pongState.rallyCount = 0;
    this.pongState.winner = null;
    this.pongState.paddles.left.z = 0;
    this.pongState.paddles.right.z = 0;

    this.resetPongBall(1.0);
    this.updatePongHUD();
  }

  resetPongBall(dirX = 1.0) {
    if (!this.pongState) return;
    const b = this.pongState.ball;
    b.x = 0.0;
    b.y = 0.15;
    b.z = 0.0;
    b.speedMult = 1.0;
    b.vx = 4.8 * dirX;
    b.vz = ((Math.random() - 0.5) * 3.2);
    b.trail = [];
    this.pongState.serving = true;
    this.pongState.serveTimer = 1.5;
    this.pongState.serveDirection = dirX;
    this.updatePongHUD();
  }

  updatePongHUD() {
    if (!this.pongState) return;
    const leftEl = document.getElementById('pong-left-score');
    const rightEl = document.getElementById('pong-right-score');
    const badgeEl = document.getElementById('pong-mode-badge');
    const statusEl = document.getElementById('pong-hud-status');

    if (leftEl) leftEl.textContent = this.pongState.paddles.left.score;
    if (rightEl) rightEl.textContent = this.pongState.paddles.right.score;

    if (badgeEl) {
      if (this.pongState.mode === 'solo') {
        badgeEl.textContent = `🤖 SOLO BOT (${this.pongState.botDifficulty.toUpperCase()})`;
        badgeEl.style.color = "#38bdf8";
      } else if (this.pongState.mode === 'local_2p') {
        badgeEl.textContent = `👥 LOCAL 2-PLAYERS`;
        badgeEl.style.color = "#c084fc";
      } else {
        badgeEl.textContent = `🌐 ONLINE MULTIPLAYER`;
        badgeEl.style.color = "#34d399";
      }
    }

    if (statusEl) {
      if (this.pongState.winner) {
        statusEl.textContent = `🏆 ${this.pongState.winner} WINS!`;
        statusEl.style.color = "#fbbf24";
      } else if (!this.pongState.gameStarted || this.pongState.isModalOpen) {
        statusEl.textContent = `Select mode & press START MATCH`;
        statusEl.style.color = "#38bdf8";
      } else if (this.pongState.serving) {
        statusEl.textContent = `Serve in ${this.pongState.serveTimer.toFixed(1)}s...`;
        statusEl.style.color = "#94a3b8";
      } else {
        statusEl.textContent = `Rally: ${this.pongState.rallyCount} hits`;
        statusEl.style.color = "#f8fafc";
      }
    }

    const rotInfoEl = document.getElementById('pong-table-rot-info');
    if (rotInfoEl) {
      const rotDeg = Math.round((((this.pongState.tableRotY || 0) * 180 / Math.PI) % 360 + 360) % 360);
      const tiltDeg = Math.round((this.pongState.tableTiltX || 0) * 180 / Math.PI);
      rotInfoEl.textContent = `${rotDeg}° (${tiltDeg >= 0 ? '+' : ''}${tiltDeg}°)`;
    }
  }

  playPongTone(type) {
    if (!this.pongState || !this.pongState.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._pongAudioCtx) this._pongAudioCtx = new AudioCtx();
      if (this._pongAudioCtx.state === 'suspended') this._pongAudioCtx.resume();

      const ctx = this._pongAudioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      if (type === 'hit') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(460, now);
        osc.frequency.exponentialRampToValueAtTime(580, now + 0.05);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (type === 'wall') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(230, now);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (type === 'score') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.07);
        osc.frequency.setValueAtTime(783.99, now + 0.14);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.start(now);
        osc.stop(now + 0.32);
      } else if (type === 'win') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880.00, now + 0.10);
        osc.frequency.setValueAtTime(1174.66, now + 0.20);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      }
    } catch (e) {
      // Ignore autoplay policies
    }
  }

  startPongLocalMedia() {
    if (this.pongLocalStream) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

    this.log("🎥 Initializing webcam & microphone for Pong match...", "info");
    navigator.mediaDevices.getUserMedia({
      video: { width: 320, height: 240, frameRate: 15 },
      audio: true
    }).then(stream => {
      this.pongLocalStream = stream;
      const vEl = document.getElementById('pong-local-video');
      const avatarEl = document.getElementById('pong-local-avatar');
      if (vEl) {
        vEl.srcObject = stream;
        vEl.style.display = 'block';
      }
      if (avatarEl) avatarEl.style.display = 'none';

      // Attach tracks to active WebRTC peers if online
      if (this.pongPeerConnection) {
        stream.getTracks().forEach(track => {
          this.pongPeerConnection.addTrack(track, stream);
        });
      }
      this.log("🎥 Webcam & Audio connected for Pong match.", "success");
    }).catch(err => {
      this.log(`Webcam preview unavailable: ${err.message}`, "info");
    });
  }

  joinPongMultiplayer(wantsCamera) {
    if (wantsCamera) this.startPongLocalMedia();

    if (!this.net) return;
    this.pongMultiplayerActive = true;

    // Set up WebRTC peer connection
    this.setupPongPeerConnection();

    // Register net listeners
    this._netPongListeners = {
      'pong:join': (data) => this.handleRemotePongJoin(data),
      'pong:presence': (data) => this.handleRemotePongPresence(data),
      'pong:paddle': (data) => this.handleRemotePongPaddle(data),
      'pong:state': (data) => this.handleRemotePongState(data),
      'pong:signal': (data) => this.handleRemotePongSignal(data),
      'pong:left': (data) => this.handleRemotePongLeft(data)
    };

    for (const [evt, cb] of Object.entries(this._netPongListeners)) {
      this.net.on(evt, cb);
    }

    // Broadcast join event
    this.broadcastPongEvent('join', {
      playerId: this.net.localPlayerId || this.pongState.online.playerId,
      playerName: "Online Player",
      hasVideo: !!this.pongLocalStream
    });

    this.log("🌐 Connected to Pong multiplayer network lobby.", "success");
  }

  broadcastPongEvent(eventName, payload) {
    if (!this.net || !this.net.activeTransport || !this.net.activeTransport.send) return;
    try {
      this.net.activeTransport.send(JSON.stringify({
        event: `pong:${eventName}`,
        payload: payload,
        timestamp: performance.now()
      }));
    } catch (e) {
      // Ignore send errors
    }
  }

  setupPongPeerConnection() {
    if (this.pongPeerConnection) return;
    const pcConfig = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };

    try {
      const pc = new RTCPeerConnection(pcConfig);
      this.pongPeerConnection = pc;

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          this.broadcastPongEvent('signal', {
            type: 'candidate',
            candidate: event.candidate,
            targetId: this.pongState.online.remotePlayerId
          });
        }
      };

      pc.ontrack = (event) => {
        const remoteVideo = document.getElementById('pong-remote-video');
        const remoteAvatar = document.getElementById('pong-remote-avatar');
        if (remoteVideo && event.streams && event.streams[0]) {
          remoteVideo.srcObject = event.streams[0];
          remoteVideo.style.display = 'block';
          if (remoteAvatar) remoteAvatar.style.display = 'none';
        }
      };

      if (this.pongLocalStream) {
        this.pongLocalStream.getTracks().forEach(track => {
          pc.addTrack(track, this.pongLocalStream);
        });
      }
    } catch (e) {
      console.warn("RTCPeerConnection init error:", e);
    }
  }

  handleRemotePongJoin(data) {
    if (!this.pongState || !data || data.playerId === this.net.localPlayerId) return;
    this.pongState.online.remotePlayerId = data.playerId;
    this.pongState.online.remotePlayerName = data.playerName || 'Opponent';
    this.pongState.paddles.right.name = this.pongState.online.remotePlayerName;
    this.pongState.isHost = true;

    // Send presence back
    this.broadcastPongEvent('presence', {
      playerId: this.net.localPlayerId || this.pongState.online.playerId,
      playerName: "Host",
      hasVideo: !!this.pongLocalStream
    });

    // Create WebRTC Offer
    if (this.pongPeerConnection) {
      this.pongPeerConnection.createOffer().then(offer => {
        return this.pongPeerConnection.setLocalDescription(offer);
      }).then(() => {
        this.broadcastPongEvent('signal', {
          type: 'offer',
          sdp: this.pongPeerConnection.localDescription,
          targetId: data.playerId
        });
      }).catch(e => console.warn(e));
    }

    const statusEl = document.getElementById('pong-seat-right-status');
    if (statusEl) statusEl.textContent = "Peer Connected";
    this.log(`👤 Remote peer joined Pong match: [${this.pongState.online.remotePlayerName}]`, "success");
  }

  handleRemotePongPresence(data) {
    if (!this.pongState || !data || data.playerId === this.net.localPlayerId) return;
    this.pongState.online.remotePlayerId = data.playerId;
    this.pongState.online.remotePlayerName = data.playerName || 'Opponent';
    this.pongState.paddles.right.name = this.pongState.online.remotePlayerName;
    this.pongState.isHost = false;

    const statusEl = document.getElementById('pong-seat-right-status');
    if (statusEl) statusEl.textContent = "Connected to Host";
  }

  handleRemotePongPaddle(data) {
    if (!this.pongState || !data) return;
    if (data.side === 'right') {
      this.pongState.paddles.right.z = data.z;
    } else if (data.side === 'left' && !this.pongState.isHost) {
      this.pongState.paddles.left.z = data.z;
    }
  }

  handleRemotePongState(data) {
    if (!this.pongState || !data || this.pongState.isHost) return;
    // Guest client syncs from host
    const b = this.pongState.ball;
    b.x = data.bx;
    b.z = data.bz;
    b.vx = data.bvx;
    b.vz = data.bvz;
    this.pongState.paddles.left.score = data.ls;
    this.pongState.paddles.right.score = data.rs;
    this.pongState.rallyCount = data.rally;
    this.pongState.serving = data.serving;
    this.pongState.serveTimer = data.timer;
    this.updatePongHUD();
  }

  handleRemotePongSignal(data) {
    if (!this.pongPeerConnection || !data) return;
    const pc = this.pongPeerConnection;

    if (data.type === 'offer' && data.sdp) {
      pc.setRemoteDescription(new RTCSessionDescription(data.sdp)).then(() => {
        return pc.createAnswer();
      }).then(answer => {
        return pc.setLocalDescription(answer);
      }).then(() => {
        this.broadcastPongEvent('signal', {
          type: 'answer',
          sdp: pc.localDescription,
          targetId: data.targetId
        });
      }).catch(e => console.warn(e));
    } else if (data.type === 'answer' && data.sdp) {
      pc.setRemoteDescription(new RTCSessionDescription(data.sdp)).catch(e => console.warn(e));
    } else if (data.type === 'candidate' && data.candidate) {
      pc.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(e => console.warn(e));
    }
  }

  handleRemotePongLeft(data) {
    if (!this.pongState) return;
    this.pongState.online.remotePlayerId = null;
    const statusEl = document.getElementById('pong-seat-right-status');
    if (statusEl) statusEl.textContent = "Waiting for Player";
    const remoteVideo = document.getElementById('pong-remote-video');
    const remoteAvatar = document.getElementById('pong-remote-avatar');
    if (remoteVideo) remoteVideo.style.display = 'none';
    if (remoteAvatar) remoteAvatar.style.display = 'flex';
  }

  leavePongMultiplayer() {
    if (!this.pongMultiplayerActive) return;
    this.pongMultiplayerActive = false;

    if (this._netPongListeners && this.net) {
      for (const [evt, cb] of Object.entries(this._netPongListeners)) {
        if (this.net.off) this.net.off(evt, cb);
      }
      this._netPongListeners = null;
    }

    if (this.pongPeerConnection) {
      this.pongPeerConnection.close();
      this.pongPeerConnection = null;
    }
  }

  updatePongPointerMove(e) {
    if (!this.pongState) return;
    const modal = document.getElementById('pong-mode-modal');
    if (modal && modal.style.display !== 'none') return;

    const rect = this.canvas.getBoundingClientRect();
    if (rect.height <= 0 || rect.width <= 0) return;

    // Normalizing cursor/pointer position relative to canvas center
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;

    // Compensate for table rotation so dragging up/down tracks table length at any rotation angle
    const rot = this.pongState.tableRotY || 0;
    const effectiveScreenCoord = normY * Math.cos(rot) - normX * Math.sin(rot);
    // Increased sensitivity: 6.8x multiplier for swift, responsive paddle reach across board
    const targetZ = Math.max(-1.65, Math.min(1.65, effectiveScreenCoord * 6.8));

    if (this.pongState.mode === 'online' && !this.pongState.isHost) {
      this.pongState.paddles.right.targetZ = targetZ;
    } else if (this.pongState.mode === 'local_2p') {
      const isRightSide = (normX * Math.cos(rot) + normY * Math.sin(rot)) > 0;
      if (isRightSide) {
        this.pongState.paddles.right.targetZ = targetZ;
      } else {
        this.pongState.paddles.left.targetZ = targetZ;
      }
    } else {
      this.pongState.paddles.left.targetZ = targetZ;
    }
  }

  updatePongPhysics(dt) {
    const ps = this.pongState;
    if (!ps || !ps.active) return;

    // Check if game is waiting for UI validation (mode modal open or match not started yet)
    const modal = document.getElementById('pong-mode-modal');
    const isModalOpen = (modal && modal.style.display !== 'none') || ps.isModalOpen;
    if (!ps.gameStarted || isModalOpen) {
      // Gameplay and Bot wait: keep ball centered at rest, zero velocity, paddles at zero rest
      ps.ball.x = 0.0;
      ps.ball.y = 0.15;
      ps.ball.z = 0.0;
      ps.ball.vx = 0.0;
      ps.ball.vy = 0.0;
      ps.ball.vz = 0.0;
      ps.paddles.left.z = 0.0;
      ps.paddles.left.targetZ = 0.0;
      ps.paddles.right.z = 0.0;
      ps.paddles.right.targetZ = 0.0;
      return;
    }

    const boundedDt = Math.min(0.04, Math.max(0.001, dt));

    // 0. TABLE ROTATION & TILT VIA JOYSTICK & KEYS (PROFFI PONG MECHANIC)
    let joyRotY = 0;
    let joyTiltX = 0;

    if (this.joystickState && this.joystickState.active) {
      // Horizontal Joystick (dirX) rotates table yaw (spinning table 360°)
      if (Math.abs(this.joystickState.dirX) > 0.03) {
        const x = this.joystickState.dirX;
        // High-sensitivity rotation response curve
        joyRotY = Math.sign(x) * Math.pow(Math.abs(x), 1.05) * 3.6; // rad/s
      }
      // Vertical Joystick (dirY) tilts table pitch (forward/backward)
      if (Math.abs(this.joystickState.dirY) > 0.03) {
        const y = this.joystickState.dirY;
        joyTiltX = -y * 0.48; // max ~28 deg tilt
      }
    }

    // Keyboard rotation shortcuts for desktop players (Q / E or A / D or Left / Right arrow)
    let keyRotY = 0;
    if (this.state.keys.q || this.state.keys.a) keyRotY -= 2.8;
    if (this.state.keys.e || this.state.keys.d) keyRotY += 2.8;
    if (ps.mode !== 'local_2p') {
      if (this.state.keys.arrowLeft) keyRotY -= 2.8;
      if (this.state.keys.arrowRight) keyRotY += 2.8;
    }

    const targetRotVelY = joyRotY !== 0 ? joyRotY : keyRotY;
    if (targetRotVelY !== 0) {
      ps.tableRotVelY = (ps.tableRotVelY || 0) + (targetRotVelY - (ps.tableRotVelY || 0)) * Math.min(1.0, boundedDt * 16.0);
    } else {
      // Smooth gyro deceleration when input released
      ps.tableRotVelY = (ps.tableRotVelY || 0) * Math.max(0.0, 1.0 - boundedDt * 7.0);
    }

    ps.tableRotY = (ps.tableRotY || 0) + ps.tableRotVelY * boundedDt;
    while (ps.tableRotY > Math.PI) ps.tableRotY -= Math.PI * 2;
    while (ps.tableRotY < -Math.PI) ps.tableRotY += Math.PI * 2;

    // Pitch Tilt: Smooth spring return when joystick is released
    if (this.joystickState && this.joystickState.active && Math.abs(this.joystickState.dirY) > 0.03) {
      ps.tableTiltX = (ps.tableTiltX || 0) + (joyTiltX - (ps.tableTiltX || 0)) * Math.min(1.0, boundedDt * 12.0);
    } else {
      ps.tableTiltX = (ps.tableTiltX || 0) * Math.max(0.0, 1.0 - boundedDt * 7.0);
    }

    // 1. Move Player 1 (Left Paddle / Pin) - Increased sensitivity and swift response
    const leftPad = ps.paddles.left;
    const playerSpeed = leftPad.speed || 15.0;
    let moveLeft = 0;
    if (this.state.keys.w) moveLeft -= 1;
    if (this.state.keys.s) moveLeft += 1;
    if (ps.mode === 'solo' && (this.state.keys.arrowUp || this.state.keys.arrowDown)) {
      if (this.state.keys.arrowUp) moveLeft -= 1;
      if (this.state.keys.arrowDown) moveLeft += 1;
    }

    // Initialize targetZ if undefined
    if (leftPad.targetZ === undefined) leftPad.targetZ = leftPad.z;

    // Apply movement to targetZ
    if (moveLeft !== 0) {
      leftPad.targetZ = Math.max(-1.65, Math.min(1.65, leftPad.targetZ + moveLeft * playerSpeed * boundedDt));
    }

    // High responsiveness lerp (32.0) for razor-sharp reaction time
    const lerpRate = 32.0;
    const lerpAlpha = 1.0 - Math.exp(-lerpRate * boundedDt);
    leftPad.z += (leftPad.targetZ - leftPad.z) * lerpAlpha;
    leftPad.z = Math.max(-1.65, Math.min(1.65, leftPad.z));

    // Broadcast left paddle if online
    if (ps.mode === 'online' && ps.isHost) {
      this.broadcastPongEvent('paddle', { side: 'left', z: leftPad.z });
    }

    // 2. Move Player 2 (Right Paddle / Pin) - Increased sensitivity
    const rightPad = ps.paddles.right;
    const rightSpeed = rightPad.speed || 15.0;

    if (rightPad.targetZ === undefined) rightPad.targetZ = rightPad.z;

    if (ps.mode === 'solo') {
      // Bot AI with difficulty tuning and smooth lerp tracking
      let botTargetZ = ps.ball.z;
      let botLerpRate = 18.0;

      if (ps.botDifficulty === 'easy') {
        botLerpRate = 10.0;
        botTargetZ = ps.ball.z + Math.sin(performance.now() * 0.003) * 0.38;
      } else if (ps.botDifficulty === 'hard') {
        botLerpRate = 28.0;
        if (ps.ball.vx > 0) {
          const timeToIntercept = Math.max(0, (3.2 - ps.ball.x) / ps.ball.vx);
          botTargetZ = ps.ball.z + ps.ball.vz * timeToIntercept;
          while (botTargetZ > 2.1 || botTargetZ < -2.1) {
            if (botTargetZ > 2.1) botTargetZ = 4.2 - botTargetZ;
            if (botTargetZ < -2.1) botTargetZ = -4.2 - botTargetZ;
          }
        }
      }

      rightPad.targetZ = Math.max(-1.65, Math.min(1.65, botTargetZ));
      const botAlpha = 1.0 - Math.exp(-botLerpRate * boundedDt);
      rightPad.z += (rightPad.targetZ - rightPad.z) * botAlpha;
      rightPad.z = Math.max(-1.65, Math.min(1.65, rightPad.z));

    } else if (ps.mode === 'local_2p') {
      let moveRight = 0;
      if (this.state.keys.arrowUp) moveRight -= 1;
      if (this.state.keys.arrowDown) moveRight += 1;
      if (moveRight !== 0) {
        rightPad.targetZ = Math.max(-1.65, Math.min(1.65, rightPad.targetZ + moveRight * rightSpeed * boundedDt));
      }
      const p2Alpha = 1.0 - Math.exp(-lerpRate * boundedDt);
      rightPad.z += (rightPad.targetZ - rightPad.z) * p2Alpha;
      rightPad.z = Math.max(-1.65, Math.min(1.65, rightPad.z));

    } else if (ps.mode === 'online' && !ps.isHost) {
      let moveRight = 0;
      if (this.state.keys.w || this.state.keys.arrowUp) moveRight -= 1;
      if (this.state.keys.s || this.state.keys.arrowDown) moveRight += 1;

      if (moveRight !== 0) {
        rightPad.targetZ = Math.max(-1.65, Math.min(1.65, rightPad.targetZ + moveRight * rightSpeed * boundedDt));
      }
      const p2Alpha = 1.0 - Math.exp(-lerpRate * boundedDt);
      rightPad.z += (rightPad.targetZ - rightPad.z) * p2Alpha;
      rightPad.z = Math.max(-1.65, Math.min(1.65, rightPad.z));

      this.broadcastPongEvent('paddle', { side: 'right', z: rightPad.z });
    }

    // Flash decay for hit highlights
    if (leftPad.hitFlash > 0) leftPad.hitFlash = Math.max(0, leftPad.hitFlash - boundedDt * 4);
    if (rightPad.hitFlash > 0) rightPad.hitFlash = Math.max(0, rightPad.hitFlash - boundedDt * 4);
    if (ps.ball.wallBounceFlash > 0) ps.ball.wallBounceFlash = Math.max(0, ps.ball.wallBounceFlash - boundedDt * 4);

    // 3. Authoritative Ball Simulation (Simulated by Host or Solo Player)
    const isAuthoritative = (ps.mode !== 'online') || ps.isHost;
    if (isAuthoritative) {
      const b = ps.ball;

      if (ps.serving) {
        ps.serveTimer -= boundedDt;
        b.x = 0;
        b.z = 0;
        if (ps.serveTimer <= 0) {
          ps.serving = false;
          b.vx = 4.8 * ps.serveDirection;
          b.vz = (Math.random() - 0.5) * 3.2;
          this.playPongTone('wall');
        }
        this.updatePongHUD();
      } else {
        // Proffi Pong: Gravitational acceleration along tilt Z and Coriolis spin curvature
        if (ps.proffiTiltPhysics && !ps.serving) {
          const tiltGravity = 7.5;
          b.vz += Math.sin(ps.tableTiltX || 0) * tiltGravity * boundedDt;

          if (Math.abs(ps.tableRotVelY || 0) > 0.04) {
            const omega = ps.tableRotVelY;
            b.vx += 2.2 * omega * b.vz * 0.35 * boundedDt;
            b.vz += -2.2 * omega * b.vx * 0.35 * boundedDt;
          }
        }

        // Integrate ball position
        b.x += b.vx * b.speedMult * boundedDt;
        b.z += b.vz * b.speedMult * boundedDt;

        // Top and Bottom bumper collisions
        const tableHalfW = 2.1;
        if (b.z + b.radius >= tableHalfW) {
          b.z = tableHalfW - b.radius;
          b.vz = -Math.abs(b.vz);
          b.wallBounceFlash = 1.0;
          this.playPongTone('wall');
          this.spawnPongSparks(b.x, 2.1, [0.3, 0.9, 1.0]);
        } else if (b.z - b.radius <= -tableHalfW) {
          b.z = -tableHalfW + b.radius;
          b.vz = Math.abs(b.vz);
          b.wallBounceFlash = 1.0;
          this.playPongTone('wall');
          this.spawnPongSparks(b.x, -2.1, [0.3, 0.9, 1.0]);
        }

        // Left Paddle Collision (Player 1)
        const leftEdge = leftPad.x + leftPad.width * 0.5;
        if (b.x - b.radius <= leftEdge && b.x >= leftPad.x - 0.35 && b.vx < 0) {
          const halfLen = leftPad.length * 0.5;
          if (Math.abs(b.z - leftPad.z) <= halfLen + b.radius) {
            b.x = leftEdge + b.radius;
            b.vx = Math.abs(b.vx) * 1.04;
            // Angular deflection
            const offset = (b.z - leftPad.z) / halfLen;
            b.vz = offset * Math.abs(b.vx) * 0.85;
            b.speedMult = Math.min(2.5, b.speedMult + 0.05);
            leftPad.hitFlash = 1.0;
            ps.rallyCount++;
            this.playPongTone('hit');
            this.spawnPongSparks(leftEdge, b.z, [0.1, 0.8, 1.0]);
            this.updatePongHUD();
          }
        }

        // Right Paddle Collision (Player 2 / Bot)
        const rightEdge = rightPad.x - rightPad.width * 0.5;
        if (b.x + b.radius >= rightEdge && b.x <= rightPad.x + 0.35 && b.vx > 0) {
          const halfLen = rightPad.length * 0.5;
          if (Math.abs(b.z - rightPad.z) <= halfLen + b.radius) {
            b.x = rightEdge - b.radius;
            b.vx = -Math.abs(b.vx) * 1.04;
            const offset = (b.z - rightPad.z) / halfLen;
            b.vz = offset * Math.abs(b.vx) * 0.85;
            b.speedMult = Math.min(2.5, b.speedMult + 0.05);
            rightPad.hitFlash = 1.0;
            ps.rallyCount++;
            this.playPongTone('hit');
            this.spawnPongSparks(rightEdge, b.z, [1.0, 0.3, 0.4]);
            this.updatePongHUD();
          }
        }

        // Goals / Scoring
        if (b.x < -3.65) {
          // Right player scores!
          rightPad.score++;
          this.playPongTone('score');
          this.spawnPongSparks(-3.6, b.z, [1.0, 0.2, 0.3], 24);
          if (this.speechAnnouncer) {
            this.speechAnnouncer.announcePongScore(rightPad.name);
          }
          if (rightPad.score >= 7) {
            ps.winner = rightPad.name;
            this.playPongTone('win');
          }
          this.resetPongBall(1.0);
        } else if (b.x > 3.65) {
          // Left player scores!
          leftPad.score++;
          this.playPongTone('score');
          this.spawnPongSparks(3.6, b.z, [0.2, 0.8, 1.0], 24);
          if (this.speechAnnouncer) {
            this.speechAnnouncer.announcePongScore(leftPad.name);
          }
          if (leftPad.score >= 7) {
            ps.winner = leftPad.name;
            this.playPongTone('win');
          }
          this.resetPongBall(-1.0);
        }
      }

      // Broadcast state if online host
      if (ps.mode === 'online' && ps.isHost) {
        this.broadcastPongEvent('state', {
          bx: b.x,
          bz: b.z,
          bvx: b.vx,
          bvz: b.vz,
          ls: leftPad.score,
          rs: rightPad.score,
          rally: ps.rallyCount,
          serving: ps.serving,
          timer: ps.serveTimer
        });
      }
    }

    // Ball motion trail
    if (!ps.serving) {
      ps.ball.trail.push({ x: ps.ball.x, z: ps.ball.z, life: 0.18 });
    }
    for (let i = ps.ball.trail.length - 1; i >= 0; i--) {
      ps.ball.trail[i].life -= boundedDt;
      if (ps.ball.trail[i].life <= 0) ps.ball.trail.splice(i, 1);
    }

    // Update Spark Particles
    for (let i = ps.particles.length - 1; i >= 0; i--) {
      const p = ps.particles[i];
      p.x += p.vx * boundedDt;
      p.y += p.vy * boundedDt;
      p.z += p.vz * boundedDt;
      p.vy -= 9.8 * boundedDt;
      p.life -= boundedDt;
      if (p.y < 0.12) {
        p.y = 0.12;
        p.vy = -p.vy * 0.45;
      }
      if (p.life <= 0) ps.particles.splice(i, 1);
    }
  }

  spawnPongSparks(px, pz, color, count = 12) {
    if (!this.pongState) return;
    for (let i = 0; i < count; i++) {
      this.pongState.particles.push({
        x: px,
        y: 0.15,
        z: pz,
        vx: (Math.random() - 0.5) * 5.0,
        vy: 1.5 + Math.random() * 3.5,
        vz: (Math.random() - 0.5) * 5.0,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color: color
      });
    }
  }

  render3DPong(progInfo, timestamp) {
    const gl = this.gl;
    const ps = this.pongState;
    if (!ps) return;

    this.setupDefaultSceneLighting(progInfo);

    const cubeMesh = this.meshBuffers[1];
    const sphereMesh = this.meshBuffers[0];
    if (!cubeMesh || !sphereMesh) return;

    // Rotation matrix for Proffi rotating & tilting table
    const rotY = ps.tableRotY || 0.0;
    const tiltX = ps.tableTiltX || 0.0;
    const cy = Math.cos(rotY), sy = Math.sin(rotY);
    const cx = Math.cos(tiltX), sx = Math.sin(tiltX);

    // Matrix columns for R = R_yaw(rotY) * R_pitch(tiltX):
    const r00 = cy,       r01 = sy * sx,      r02 = sy * cx;
    const r10 = 0.0,      r11 = cx,           r12 = -sx;
    const r20 = -sy,      r21 = cy * sx,      r22 = cy * cx;

    // Stationary cube for arcade floor pedestal stand
    const drawStationaryCube = (px, py, pz, sx, sy, sz, color, rough = 0.35, metal = 0.85) => {
      gl.bindVertexArray(cubeMesh.vao);
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = sy; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);

      const uModel = progInfo.uModel || progInfo.uModelMatrix;
      if (uModel) gl.uniformMatrix4fv(uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // Zero-allocation rotating helpers for table components
    const drawCube = (px, py, pz, sx, sy, sz, color, rough = 0.25, metal = 0.85, matType = 0) => {
      gl.bindVertexArray(cubeMesh.vao);
      const wx = px * r00 + py * r01 + pz * r02;
      const wy = px * r10 + py * r11 + pz * r12;
      const wz = px * r20 + py * r21 + pz * r22;

      this.modelMatrix[0] = r00 * sx; this.modelMatrix[1] = r10 * sx; this.modelMatrix[2] = r20 * sx; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = r01 * sy; this.modelMatrix[5] = r11 * sy; this.modelMatrix[6] = r21 * sy; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = r02 * sz; this.modelMatrix[9] = r12 * sz; this.modelMatrix[10] = r22 * sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = wx; this.modelMatrix[13] = wy; this.modelMatrix[14] = wz; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);

      const uModel = progInfo.uModel || progInfo.uModelMatrix;
      if (uModel) gl.uniformMatrix4fv(uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.4);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawSphere = (px, py, pz, rx, ry, rz, color, rough = 0.15, metal = 0.90, emissive = false) => {
      gl.bindVertexArray(sphereMesh.vao);
      const wx = px * r00 + py * r01 + pz * r02;
      const wy = px * r10 + py * r11 + pz * r12;
      const wz = px * r20 + py * r21 + pz * r22;

      this.modelMatrix[0] = r00 * rx; this.modelMatrix[1] = r10 * rx; this.modelMatrix[2] = r20 * rx; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = r01 * ry; this.modelMatrix[5] = r11 * ry; this.modelMatrix[6] = r21 * ry; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = r02 * rz; this.modelMatrix[9] = r12 * rz; this.modelMatrix[10] = r22 * rz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = wx; this.modelMatrix[13] = wy; this.modelMatrix[14] = wz; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);

      const uModel = progInfo.uModel || progInfo.uModelMatrix;
      if (uModel) gl.uniformMatrix4fv(uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, emissive ? 3 : 0);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.5);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // 0. Stationary Heavy Arcade Pedestal (Anchored to Floor)
    drawStationaryCube(0.0, -0.36, 0.0, 4.4, 0.24, 3.2, [0.03, 0.04, 0.07], 0.65, 0.95);
    drawStationaryCube(0.0, -0.22, 0.0, 2.6, 0.06, 2.6, [0.08, 0.12, 0.20], 0.25, 0.90);
    // Rotating Bearing Turntable Core (Rotates with table)
    drawCube(0.0, -0.16, 0.0, 2.3, 0.05, 2.3, [0.18, 0.65, 0.95], 0.12, 0.35, 3);
    drawCube(0.0, -0.10, 0.0, 1.8, 0.08, 1.5, [0.05, 0.07, 0.12], 0.40, 0.85);

    // 1. Table Platform (Futuristic Obsidian with Beveled Outer Frame)
    drawCube(0.0, 0.0, 0.0, 7.2, 0.20, 4.4, [0.06, 0.09, 0.15], 0.28, 0.82); // Main Playing Field
    drawCube(0.0, -0.06, 0.0, 7.55, 0.24, 4.75, [0.02, 0.03, 0.06], 0.45, 0.95); // Beveled Outer Frame
    
    // 4 High-Tech Corner Pillars
    [[-3.65, -2.25], [3.65, -2.25], [-3.65, 2.25], [3.65, 2.25]].forEach(([cx, cz]) => {
      drawCube(cx, 0.12, cz, 0.28, 0.38, 0.28, [0.15, 0.20, 0.32], 0.18, 0.92);
      drawSphere(cx, 0.28, cz, 0.10, 0.06, 0.10, [0.38, 0.75, 1.0], 0.10, 0.95, true);
    });

    // 2. Center Dividing Net (Glowing Dashed Neon Strip)
    for (let z = -2.0; z <= 2.0; z += 0.40) {
      drawCube(0.0, 0.11, z, 0.07, 0.02, 0.22, [0.65, 0.85, 1.0], 0.15, 0.30);
    }

    // 3. Top and Bottom Bumper Rails (Pulsing Neon Guides)
    const topFlash = ps.ball.wallBounceFlash > 0;
    const bumperColor = topFlash ? [0.6, 0.95, 1.0] : [0.18, 0.45, 0.85];
    drawCube(0.0, 0.16, 2.22, 7.3, 0.26, 0.18, bumperColor, 0.12, 0.95);
    drawCube(0.0, 0.16, -2.22, 7.3, 0.26, 0.18, bumperColor, 0.12, 0.95);

    // Neon Glow Runners on rails
    drawCube(0.0, 0.28, 2.22, 7.1, 0.03, 0.06, [0.38, 0.85, 1.0], 0.08, 0.20);
    drawCube(0.0, 0.28, -2.22, 7.1, 0.03, 0.06, [0.38, 0.85, 1.0], 0.08, 0.20);

    // 4. 3D Digital Holographic Scores on Table Floor (7-Segment)
    const SEG_DEFS = [
      [1, 1, 1, 0, 1, 1, 1], // 0
      [0, 0, 1, 0, 0, 1, 0], // 1
      [1, 0, 1, 1, 1, 0, 1], // 2
      [1, 0, 1, 1, 0, 1, 1], // 3
      [0, 1, 1, 1, 0, 1, 0], // 4
      [1, 1, 0, 1, 0, 1, 1], // 5
      [1, 1, 0, 1, 1, 1, 1], // 6
      [1, 0, 1, 0, 0, 1, 0], // 7
      [1, 1, 1, 1, 1, 1, 1], // 8
      [1, 1, 1, 1, 0, 1, 1], // 9
    ];

    const draw3DDigit = (digit, posX, posZ, col) => {
      const d = Math.max(0, Math.min(9, Math.floor(digit)));
      const s = SEG_DEFS[d];
      const thick = 0.04;
      const len = 0.28;
      const half = len * 0.5;
      const y = 0.108;

      if (s[0]) drawCube(posX, y, posZ - len, len, 0.012, thick, col, 0.1, 0.7);
      if (s[1]) drawCube(posX - half, y, posZ - half, thick, 0.012, half, col, 0.1, 0.7);
      if (s[2]) drawCube(posX + half, y, posZ - half, thick, 0.012, half, col, 0.1, 0.7);
      if (s[3]) drawCube(posX, y, posZ, len, 0.012, thick, col, 0.1, 0.7);
      if (s[4]) drawCube(posX - half, y, posZ + half, thick, 0.012, half, col, 0.1, 0.7);
      if (s[5]) drawCube(posX + half, y, posZ + half, thick, 0.012, half, col, 0.1, 0.7);
      if (s[6]) drawCube(posX, y, posZ + len, len, 0.012, thick, col, 0.1, 0.7);
    };

    draw3DDigit(ps.paddles.left.score, -1.8, 0.0, [0.15, 0.75, 1.0]);
    draw3DDigit(ps.paddles.right.score, 1.8, 0.0, [1.0, 0.25, 0.35]);

    // 5. Left Paddle (Electric Cyan)
    const leftPad = ps.paddles.left;
    const leftCol = leftPad.hitFlash > 0 ? [0.75, 0.98, 1.0] : [0.10, 0.75, 1.0];
    drawCube(leftPad.x, 0.16, leftPad.z, leftPad.width, 0.28, leftPad.length, leftCol, 0.12, 0.88);
    drawCube(leftPad.x, 0.30, leftPad.z, leftPad.width * 0.7, 0.03, leftPad.length * 0.85, [0.65, 0.95, 1.0], 0.08, 0.20); // Top light bar

    // 6. Right Paddle (Electric Crimson)
    const rightPad = ps.paddles.right;
    const rightCol = rightPad.hitFlash > 0 ? [1.0, 0.85, 0.90] : [1.0, 0.25, 0.32];
    drawCube(rightPad.x, 0.16, rightPad.z, rightPad.width, 0.28, rightPad.length, rightCol, 0.12, 0.88);
    drawCube(rightPad.x, 0.30, rightPad.z, rightPad.width * 0.7, 0.03, rightPad.length * 0.85, [1.0, 0.70, 0.75], 0.08, 0.20); // Top light bar

    // 7. Motion Trail for Pong Ball
    for (let i = 0; i < ps.ball.trail.length; i++) {
      const t = ps.ball.trail[i];
      const scale = (t.life / 0.18) * 0.09;
      drawSphere(t.x, 0.14, t.z, scale, scale, scale, [1.0, 0.75, 0.15], 0.2, 0.8, true);
    }

    // 8. Ball Shadow & Active Ball Sphere (Vibrant Golden Orb)
    const b = ps.ball;
    drawCube(b.x, 0.104, b.z, b.radius * 1.8, 0.008, b.radius * 1.8, [0.02, 0.03, 0.05], 0.9, 0.0);
    drawSphere(b.x, b.y, b.z, b.radius, b.radius, b.radius, [1.0, 0.92, 0.25], 0.06, 0.95, true);

    // 9. Sparks / Collision Particles
    for (let i = 0; i < ps.particles.length; i++) {
      const p = ps.particles[i];
      const pScale = (p.life / p.maxLife) * 0.035;
      drawCube(p.x, p.y, p.z, pScale, pScale, pScale, p.color, 0.1, 0.6);
    }
  }

}

export function registerPongDemo(target) {
  return registerExtension(target, PongDemoExtension);
}
