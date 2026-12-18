import { killer } from "../src/index.js";
import { FILAMENT_MATERIALS_CATALOG } from "../maps/index.js";
import { registerExtension } from './registerExtension.js';
import { getPhysicsWorkerUrl } from './physicsWorkerUrl.js';

export class RouletteDemoExtension {
  activateDemo({ camSelect, isMobile } = {}) {
    this.state.cameraMode = 0;
    if (camSelect) camSelect.value = '0';
    this.state.camRadius = isMobile ? 6.4 : 5.4;
    this.state.camPitch = 0.76;
    this.state.camYaw = 0.0;
    this.state.camTarget[0] = 0.15;
    this.state.camTarget[1] = 0.0;
    this.state.camTarget[2] = 0.05;
    this.updateFPSOverlays?.();
    this.log('Loaded Demo 06: 3D Physics-Engine Roulette Wheel Showcase', 'info');
    this.initRouletteDemo();
  }

  updateDemo(dt) {
    this.updateRoulettePhysics(dt);
  }

  renderDemoScene(progInfo, timestamp) {
    this.render3DRoulette(progInfo, timestamp);
  }

  disposeDemo() {
    this.leaveRouletteMultiplayer?.();
    if (this.rouletteTimerInterval) clearInterval(this.rouletteTimerInterval);
    this.rouletteTimerInterval = null;
    if (this.rouletteState) {
      this.rouletteState.active = false;
      this.rouletteState.spinning = false;
      this.rouletteState.ball = null;
      this.rouletteState.trail = [];
    }
    this.rouletteState = null;
    this.rouletteChips = [];
    this.rouletteActors?.forEach((actor) => { if (actor) actor.betTotal = 0; });

    for (const id of ['roulette-overlay', 'roulette-banner', 'roulette-mobile-fab', 'roulette-desktop-show-btn']) {
      const element = document.getElementById(id);
      if (element) element.style.display = 'none';
    }

    if (this.gl) {
      for (const key of ['rouletteTableTexture', 'rouletteWheelTexture', 'casinoFloorTexture']) {
        if (!this[key]) continue;
        try { this.gl.deleteTexture(this[key]); } catch (error) {}
        this[key] = null;
      }
    }
  }

  getRouletteNumberColor(num) {
    if (num === 0) return 'green';
    const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
    return reds.includes(num) ? 'red' : 'black';
  }

  hideRouletteUI() {
    const isMobile = this.isMobileDevice() || window.innerWidth <= 768;
    const rOverlayEl = document.getElementById('roulette-overlay');
    const rFabEl = document.getElementById('roulette-mobile-fab');
    const rDesktopBtn = document.getElementById('roulette-desktop-show-btn');
    const rBanner = document.getElementById('roulette-banner');

    if (rOverlayEl) {
      if (isMobile) {
        rOverlayEl.classList.add('mobile-minimized');
      } else {
        rOverlayEl.style.display = 'none';
      }
    }
    if (this.state.demoScene === 'roulette') {
      if (isMobile) {
        if (rFabEl) rFabEl.style.display = 'flex';
        if (rDesktopBtn) rDesktopBtn.style.display = 'none';
      } else {
        if (rDesktopBtn) rDesktopBtn.style.display = 'flex';
        if (rFabEl) rFabEl.style.display = 'none';
      }
      if (rBanner) {
        rBanner.classList.add('panel-closed');
      }
    }
  }

  showRouletteUI() {
    const isMobile = this.isMobileDevice() || window.innerWidth <= 768;
    const rOverlayEl = document.getElementById('roulette-overlay');
    const rFabEl = document.getElementById('roulette-mobile-fab');
    const rDesktopBtn = document.getElementById('roulette-desktop-show-btn');
    const rBanner = document.getElementById('roulette-banner');

    if (rOverlayEl) {
      rOverlayEl.style.display = 'block';
      rOverlayEl.classList.remove('mobile-minimized');
    }
    if (rFabEl) rFabEl.style.display = 'none';
    if (rDesktopBtn) rDesktopBtn.style.display = 'none';
    if (rBanner) {
      rBanner.classList.remove('panel-closed');
    }
  }

  hideRouletteMobileUI() {
    this.hideRouletteUI();
  }

  showRouletteMobileUI() {
    this.showRouletteUI();
  }


  initRouletteDemo() {
    this.state.activeShader = 0;
    this.state.fpsCheapMaterial = false;
    const shaderSelect = document.getElementById('shader-select');
    if (shaderSelect) shaderSelect.value = "0";

    if (!this.rouletteState) {
      this.rouletteState = {
        credits: 1000,
        highScore: 1000,
        betAmount: 10,
        betType: 'red',
        specificNumber: 'none',
        lastPayout: 0,
        lastOutcomePocket: null,
        lastDroppedNumber: null,
        last10Results: [32, 15, 19, 4, 21, 2, 25, 17, 34, 6],
        ball: null,
        wheelAngle: 0.0,
        wheelSpeed: -0.6,
        active: true,
        spinning: false,
        payoutHandled: false,
        trail: []
      };
    } else {
      this.rouletteState.active = true;
      if (!this.rouletteState.last10Results) {
        this.rouletteState.last10Results = [32, 15, 19, 4, 21, 2, 25, 17, 34, 6];
      }
    }

    // Hide Plinko and show Roulette panels
    const plinkoOverlay = document.getElementById('plinko-overlay');
    if (plinkoOverlay) plinkoOverlay.style.display = 'none';
    const plinkoBanner = document.getElementById('plinko-banner');
    if (plinkoBanner) plinkoBanner.style.display = 'none';

    const rOverlay = document.getElementById('roulette-overlay');
    if (rOverlay) {
      rOverlay.style.display = 'block';
      rOverlay.classList.remove('mobile-minimized');
    }
    const rBanner = document.getElementById('roulette-banner');
    if (rBanner) {
      rBanner.style.display = 'flex';
      rBanner.classList.remove('panel-closed');
    }
    const rDesktopBtn = document.getElementById('roulette-desktop-show-btn');
    if (rDesktopBtn) rDesktopBtn.style.display = 'none';
    const rFab = document.getElementById('roulette-mobile-fab');
    if (rFab) rFab.style.display = 'none';

    this.setupRouletteUI();
    this.updateRouletteUI();
    this.updateFPSOverlays();

    // Spawn/seed Web Worker
    if (!this.physicsWorker) {
      this.physicsWorker = new Worker(getPhysicsWorkerUrl());
      this.physicsWorker.onmessage = (e) => {
        const data = e.data;
        if (data && data.type === 'tickResult') {
          this.handlePhysicsWorkerTickResult(data);
        }
      };
    }

    this.rouletteTableTexture = this.createRouletteTableTexture();
    this.rouletteWheelTexture = this.createRouletteWheelTexture();
    this.casinoFloorTexture = this.createCasinoFloorTexture();
    this.initRouletteTableActors();
    this.updateSceneEntitiesForActiveDemo();
    if (!this.rouletteChips) {
      this.rouletteChips = [];
    }

    const isMobile = this.isMobileDevice();
    this.state.cameraMode = 0; // Ensure Orbit/Inspect camera mode for interactive felt betting
    this.state.camRadius = isMobile ? 6.4 : 5.0;
    this.state.camPitch = 0.76; // spacious angled vantage point (~43.5 deg above horizon)
    this.state.camYaw = 0.0;
    this.state.camTarget[0] = 0.20;
    this.state.camTarget[1] = 0.0;
    this.state.camTarget[2] = 0.05;

    this.physicsWorker.postMessage({
      type: 'initRoulette',
      wheelAngle: this.rouletteState.wheelAngle
    });

    // Setup server-authoritative Monaco Casino synchronization
    this.rouletteServerConnected = false;
    
    if (this.net) {
      // Subscribe to backend
      this.net.send('roulette:subscribe', {});

      // Setup dynamic listeners
      this._unsubRouletteState = this.net.on('roulette:state', (data) => {
        this.rouletteServerConnected = true;
        this.handleRouletteServerState(data);
      });

      this._unsubRouletteTick = this.net.on('roulette:tick', (data) => {
        this.rouletteServerConnected = true;
        this.handleRouletteServerTick(data);
      });

      this._unsubRouletteDraw = this.net.on('roulette:server_draw', (data) => {
        this.rouletteServerConnected = true;
        this.handleRouletteServerDraw(data);
      });

      // Quick ping / status check interval listener
      this.net.on('status', (evt) => {
        const badge = document.getElementById('roulette-connection-badge');
        const pulse = document.getElementById('roulette-sync-pulse');
        if (badge && pulse) {
          if (evt.state === 'connected') {
            badge.innerText = 'ONLINE';
            badge.style.background = 'rgba(52, 211, 153, 0.15)';
            badge.style.color = '#34d399';
            pulse.style.background = '#10b981';
            pulse.style.boxShadow = '0 0 8px #10b981';
            this.rouletteServerConnected = true;
          } else if (evt.state === 'error' || evt.state === 'disconnected') {
            badge.innerText = 'OFFLINE (LOCAL DRAW)';
            badge.style.background = 'rgba(239, 68, 68, 0.15)';
            badge.style.color = '#fca5a5';
            pulse.style.background = '#ef4444';
            pulse.style.boxShadow = '0 0 8px #ef4444';
            this.rouletteServerConnected = false;
          }
        }
      });
    }

    // Start a client-side timer fallback loop
    this.startRouletteClientTimerLoop();

    this.log("Roulette Demo Loaded! Click directly on the 3D felt or use DOM controls to drop chips.", "success");
  }

  startRouletteClientTimerLoop() {
    if (this.rouletteTimerInterval) {
      clearInterval(this.rouletteTimerInterval);
    }

    this.rouletteLocalTimeLeft = 120; // 2 minutes local countdown fallback

    this.rouletteTimerInterval = setInterval(() => {
      const rs = this.rouletteState;
      if (!rs) return;

      const badge = document.getElementById('roulette-connection-badge');
      
      // Determine if using online or offline
      if (this.net && this.net.activeTransport && this.net.activeTransport.connected) {
        this.rouletteServerConnected = true;
      } else {
        this.rouletteServerConnected = false;
      }

      if (badge) {
        if (this.rouletteServerConnected) {
          badge.innerText = 'ONLINE';
          badge.style.background = 'rgba(52, 211, 153, 0.15)';
          badge.style.color = '#34d399';
        } else {
          badge.innerText = 'OFFLINE (LOCAL DRAW)';
          badge.style.background = 'rgba(239, 68, 68, 0.15)';
          badge.style.color = '#fca5a5';
        }
      }

      if (!this.rouletteServerConnected) {
        // Disconnected fallback: tick client-side countdown
        if (this.rouletteLocalTimeLeft > 0) {
          this.rouletteLocalTimeLeft--;
        } else {
          this.triggerRouletteLocalDraw();
          this.rouletteLocalTimeLeft = 120; // Reset local timer
        }

        this.updateRouletteTimerDisplay(this.rouletteLocalTimeLeft);
      }
    }, 1000);
  }

  triggerRouletteLocalDraw() {
    const rs = this.rouletteState;
    if (!rs || rs.spinning) return;

    // Local secure random draw
    const randomArray = new Uint32Array(1);
    window.crypto.getRandomValues(randomArray);
    const winningNumber = randomArray[0] % 37;

    this.log(`[OFFLINE] Next draw cycle reached! Local cryptographically secure drawn number: ${winningNumber}`, "info");

    if (!rs.last10Results) rs.last10Results = [];
    rs.last10Results.unshift(winningNumber);
    if (rs.last10Results.length > 10) rs.last10Results.pop();

    this.updateRouletteHistoryUI(rs.last10Results);

    const startAngle = Math.random() * 2 * Math.PI;
    const initialTangentialSpeed = 5.2 + Math.random() * 1.0;
    const wheelSpeed = -1.15 - Math.random() * 0.25;

    if (!this.rouletteChips || this.rouletteChips.length === 0) {
      rs.lastRoundBets = [{
        actorId: `outside_${rs.betType}`,
        value: rs.betAmount,
        actorName: rs.betType.toUpperCase()
      }];
    } else {
      rs.lastRoundBets = this.rouletteChips.map(c => ({
        actorId: c.actorId,
        value: c.value,
        actorName: c.actorName
      }));
    }

    rs.spinning = true;
    rs.payoutHandled = false;
    rs.lastOutcomePocket = null;
    rs.trail = [];
    this.updateRouletteUI();

    if (this.speechAnnouncer) {
      this.speechAnnouncer.announceRouletteSpin();
    }

    if (this.synth) this.synth.play('teleport');

    const ROULETTE_NUMBERS = [
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 
      24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
    ];

    if (this.physicsWorker) {
      this.physicsWorker.postMessage({
        type: 'spinRoulette',
        startAngle,
        initialTangentialSpeed,
        wheelSpeed,
        forcedPocket: ROULETTE_NUMBERS.indexOf(winningNumber)
      });
    }
  }

  handleRouletteServerState(data) {
    const rs = this.rouletteState;
    if (!rs || !data) return;

    this.updateRouletteTimerDisplay(data.timeLeft);
    if (data.history && data.history.length > 0) {
      this.updateRouletteHistoryUI(data.history);
      rs.last10Results = [...data.history].slice(0, 10);
    }
  }

  handleRouletteServerTick(data) {
    if (!data) return;
    this.updateRouletteTimerDisplay(data.timeLeft);
    if (data.history) {
      this.updateRouletteHistoryUI(data.history);
    }
  }

  handleRouletteServerDraw(data) {
    const rs = this.rouletteState;
    if (!rs || !data) return;

    this.log(`[ONLINE] Monaco server initiated spin! Synchronized pocket target: ${data.winningNumber}`, "success");

    if (!this.rouletteChips || this.rouletteChips.length === 0) {
      rs.lastRoundBets = [{
        actorId: `outside_${rs.betType}`,
        value: rs.betAmount,
        actorName: rs.betType.toUpperCase()
      }];
    } else {
      rs.lastRoundBets = this.rouletteChips.map(c => ({
        actorId: c.actorId,
        value: c.value,
        actorName: c.actorName
      }));
    }

    rs.spinning = true;
    rs.payoutHandled = false;
    rs.lastOutcomePocket = null;
    rs.trail = [];
    this.updateRouletteUI();

    if (this.speechAnnouncer) {
      this.speechAnnouncer.announceRouletteSpin();
    }

    if (data.history) {
      this.updateRouletteHistoryUI(data.history);
      rs.last10Results = [...data.history].slice(0, 10);
    }

    if (this.synth) this.synth.play('teleport');

    const ROULETTE_NUMBERS = [
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 
      24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
    ];

    if (this.physicsWorker) {
      this.physicsWorker.postMessage({
        type: 'spinRoulette',
        startAngle: data.startAngle,
        initialTangentialSpeed: data.initialTangentialSpeed,
        wheelSpeed: data.wheelSpeed,
        forcedPocket: ROULETTE_NUMBERS.indexOf(data.winningNumber)
      });
    }
  }

  updateRouletteTimerDisplay(secondsLeft) {
    this.rouletteCurrentTimeLeft = secondsLeft;
    const timerEl = document.getElementById('roulette-countdown-timer');
    if (!timerEl) return;

    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    const formatMins = mins.toString().padStart(2, '0');
    const formatSecs = secs.toString().padStart(2, '0');
    timerEl.innerText = `${formatMins}:${formatSecs}`;

    if (secondsLeft <= 1) {
      timerEl.style.color = '#ef4444';
    } else {
      timerEl.style.color = '#fbbf24';
    }
  }

  updateRouletteHistoryUI(historyArray) {
    const container = document.getElementById('roulette-history-list');
    if (!container || !historyArray) return;

    const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];

    container.innerHTML = '';
    const sliceHistory = historyArray.slice(0, 10);
    sliceHistory.forEach(num => {
      const isRed = reds.includes(num);
      const isZero = num === 0;

      let bg = '#1e293b'; // Black
      if (isRed) bg = '#dc2626'; // Red
      if (isZero) bg = '#10b981'; // Green

      const tag = document.createElement('span');
      tag.style.fontSize = '11px';
      tag.style.background = bg;
      tag.style.color = '#ffffff';
      tag.style.padding = '2px 7px';
      tag.style.borderRadius = '4px';
      tag.style.fontWeight = '800';
      tag.style.minWidth = '22px';
      tag.style.textAlign = 'center';
      tag.style.boxShadow = '0 1px 3px rgba(0,0,0,0.3)';
      tag.innerText = num.toString();

      container.appendChild(tag);
    });
  }

  createRouletteTableTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 864;
    const ctx = canvas.getContext('2d');

    // 1. Table felt background with rich authentic Monaco casino emerald green gradient
    const feltGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    feltGrad.addColorStop(0, '#0d6b3e');
    feltGrad.addColorStop(0.5, '#0a5732');
    feltGrad.addColorStop(1, '#063f24');
    ctx.fillStyle = feltGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle luxury felt fabric texture pattern
    ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
    for (let py = 0; py < canvas.height; py += 4) {
      ctx.fillRect(0, py, canvas.width, 1.5);
    }

    // Grid coordinate measurements
    const padX = 20;
    const padY = 20;
    const zeroW = 124;
    const gridX = padX + zeroW + 8; // 152
    const gridW = 1680;
    const colW = gridW / 12; // 140.0px
    const rightX = gridX + gridW + 8; // 1840
    const rightW = canvas.width - padX - rightX; // 188px

    const row0Y = padY; // 20
    const rowH = 150; // 3 rows of numbers = 450px (20 to 470)
    const dozenY = row0Y + rowH * 3 + 14; // 484
    const dozenH = 150; // (484 to 634)
    const outsideY = dozenY + dozenH + 14; // 648
    const outsideH = 186; // (648 to 834)

    // Outer double felt gold trim
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 5;
    ctx.strokeRect(padX - 8, row0Y - 8, canvas.width - (padX * 2) + 16, outsideY + outsideH - row0Y + 16);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(padX - 4, row0Y - 4, canvas.width - (padX * 2) + 8, outsideY + outsideH - row0Y + 8);

    // 2. Draw Zero box (spanning rows 0, 1, 2)
    const zeroGrad = ctx.createLinearGradient(padX, row0Y, padX + zeroW, row0Y + rowH * 3);
    zeroGrad.addColorStop(0, '#16a34a');
    zeroGrad.addColorStop(1, '#15803d');
    ctx.fillStyle = zeroGrad;
    ctx.fillRect(padX, row0Y, zeroW, rowH * 3);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(padX, row0Y, zeroW, rowH * 3);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 6;
    ctx.fillText('0', padX + zeroW * 0.5, row0Y + rowH * 1.5);
    ctx.shadowBlur = 0;

    // Number rows definition:
    // Row 0 (top): 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36
    // Row 1 (mid): 2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35
    // Row 2 (bot): 1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34
    const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];

    for (let c = 0; c < 12; c++) {
      const cx = gridX + c * colW;
      for (let r = 0; r < 3; r++) {
        const cy = row0Y + r * rowH;
        const num = (c * 3) + (3 - r);
        const isRed = reds.includes(num);

        // Number cell background
        const cellGrad = ctx.createLinearGradient(cx, cy, cx + colW, cy + rowH);
        if (isRed) {
          cellGrad.addColorStop(0, '#dc2626');
          cellGrad.addColorStop(1, '#991b1b');
        } else {
          cellGrad.addColorStop(0, '#27272a');
          cellGrad.addColorStop(1, '#09090b');
        }
        ctx.fillStyle = cellGrad;
        ctx.fillRect(cx, cy, colW, rowH);

        // White border
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx, cy, colW, rowH);

        // Subtle center target plate highlighting single number zone
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(cx + 18, cy + 18, colW - 36, rowH - 36);

        // Bold Crisp Number text
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 72px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = 5;
        ctx.fillText(String(num), cx + colW * 0.5, cy + rowH * 0.5);
        ctx.shadowBlur = 0;
      }
    }

    // 3. 2to1 column boxes on right (one per row)
    for (let r = 0; r < 3; r++) {
      const cy = row0Y + r * rowH;
      const colGrad = ctx.createLinearGradient(rightX, cy, rightX + rightW, cy + rowH);
      colGrad.addColorStop(0, '#0a5c36');
      colGrad.addColorStop(1, '#043e23');
      ctx.fillStyle = colGrad;
      ctx.fillRect(rightX, cy, rightW, rowH);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.strokeRect(rightX, cy, rightW, rowH);

      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2 to 1', rightX + rightW * 0.5, cy + rowH * 0.5);
    }

    // 4. Dozens row ("1st 12", "2nd 12", "3rd 12")
    const dozLabels = ['1st 12', '2nd 12', '3rd 12'];
    const dozW = gridW / 3;
    for (let d = 0; d < 3; d++) {
      const dx = gridX + d * dozW;
      const dozGrad = ctx.createLinearGradient(dx, dozenY, dx + dozW, dozenY + dozenH);
      dozGrad.addColorStop(0, '#0a5c36');
      dozGrad.addColorStop(1, '#043e23');
      ctx.fillStyle = dozGrad;
      ctx.fillRect(dx, dozenY, dozW, dozenH);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(dx, dozenY, dozW, dozenH);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 50px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dozLabels[d], dx + dozW * 0.5, dozenY + dozenH * 0.5);
    }

    // 5. Outside Bets row (Halves & Even/Odd/Colors)
    const outW = gridW / 6;
    const outItems = [
      { label: '1 - 18\n(LOW)', isColor: false, sub: 'HALF' },
      { label: 'EVEN', isColor: false, sub: 'HALF' },
      { label: 'RED', isColor: true, color: '#dc2626', sub: 'COLOR' },
      { label: 'BLACK', isColor: true, color: '#18181b', sub: 'COLOR' },
      { label: 'ODD', isColor: false, sub: 'HALF' },
      { label: '19 - 36\n(HIGH)', isColor: false, sub: 'HALF' }
    ];

    for (let o = 0; o < 6; o++) {
      const ox = gridX + o * outW;
      const item = outItems[o];
      if (item.isColor) {
        const cGrad = ctx.createLinearGradient(ox, outsideY, ox + outW, outsideY + outsideH);
        cGrad.addColorStop(0, item.color);
        cGrad.addColorStop(1, item.color === '#dc2626' ? '#991b1b' : '#09090b');
        ctx.fillStyle = cGrad;
      } else {
        const outGrad = ctx.createLinearGradient(ox, outsideY, ox + outW, outsideY + outsideH);
        outGrad.addColorStop(0, '#0a5c36');
        outGrad.addColorStop(1, '#043e23');
        ctx.fillStyle = outGrad;
      }
      ctx.fillRect(ox, outsideY, outW, outsideH);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(ox, outsideY, outW, outsideH);

      // Distinct decorative diamond badge for RED and BLACK
      if (item.isColor) {
        ctx.save();
        ctx.translate(ox + outW * 0.5, outsideY + outsideH * 0.5 - 12);
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.fillStyle = item.color;
        ctx.beginPath();
        ctx.rect(-34, -34, 68, 68);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.label, ox + outW * 0.5, outsideY + outsideH - 30);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lines = item.label.split('\n');
        if (lines.length > 1) {
          ctx.fillText(lines[0], ox + outW * 0.5, outsideY + outsideH * 0.40);
          ctx.font = 'bold 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
          ctx.fillStyle = '#6ee7b7';
          ctx.fillText(lines[1], ox + outW * 0.5, outsideY + outsideH * 0.72);
        } else {
          ctx.fillText(item.label, ox + outW * 0.5, outsideY + outsideH * 0.50);
        }
      }
    }

    // 6. Action Buttons in Right Bottom Edge: CLEAR ALL, REPEAT, CLEAR LAST
    const actionX = rightX;
    const actionW = rightW;
    const gapY = 12;
    const totalH = outsideY + outsideH - dozenY; // 834 - 484 = 350px
    const actionH = Math.floor((totalH - 2 * gapY) / 3); // 108px

    const drawTableActionBtn = (bx, by, bw, bh, title, sub, icon, gradTop, gradBot, strokeColor, titleColor, subColor) => {
      ctx.save();
      const r = 8;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(bx, by, bw, bh, r);
      } else {
        ctx.rect(bx, by, bw, bh);
      }
      ctx.closePath();

      // Satin gradient fill
      const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
      grad.addColorStop(0, gradTop);
      grad.addColorStop(0.5, gradBot);
      grad.addColorStop(1.0, gradTop);
      ctx.fillStyle = grad;
      ctx.fill();

      // Outer bezel border
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Inner glass bevel highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(bx + 3, by + 3, bw - 6, bh - 6, Math.max(2, r - 3));
      } else {
        ctx.rect(bx + 3, by + 3, bw - 6, bh - 6);
      }
      ctx.stroke();

      // Corner gold filigree diamonds
      ctx.fillStyle = '#facc15';
      const drawCornerDiamond = (dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(dx, dy - 3);
        ctx.lineTo(dx + 3, dy);
        ctx.lineTo(dx, dy + 3);
        ctx.lineTo(dx - 3, dy);
        ctx.closePath();
        ctx.fill();
      };
      drawCornerDiamond(bx + 9, by + 9);
      drawCornerDiamond(bx + bw - 9, by + 9);
      drawCornerDiamond(bx + 9, by + bh - 9);
      drawCornerDiamond(bx + bw - 9, by + bh - 9);

      // Text and Icon layout
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 5;

      // Icon
      ctx.fillStyle = strokeColor;
      ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(icon, bx + bw * 0.5, by + bh * 0.26);

      // Main title
      ctx.fillStyle = titleColor;
      ctx.font = 'bold 23px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(title, bx + bw * 0.5, by + bh * 0.58);

      // Subtitle
      ctx.shadowBlur = 0;
      ctx.fillStyle = subColor;
      ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(sub, bx + bw * 0.5, by + bh * 0.83);

      ctx.restore();
    };

    // Button 1: CLEAR ALL
    const b0_y = dozenY;
    const b0_h = actionH;
    drawTableActionBtn(actionX, b0_y, actionW, b0_h, 'CLEAR ALL', 'RESET BETS', '✕', '#7f1d1d', '#3b0707', '#ef4444', '#ffffff', '#fca5a5');

    // Button 2: REPEAT
    const b1_y = dozenY + actionH + gapY;
    const b1_h = actionH;
    drawTableActionBtn(actionX, b1_y, actionW, b1_h, 'REPEAT', 'REBET LAST', '⟳', '#065f46', '#022c22', '#34d399', '#ffffff', '#a7f3d0');

    // Button 3: CLEAR LAST
    const b2_y = b1_y + actionH + gapY;
    const b2_h = outsideY + outsideH - b2_y;
    drawTableActionBtn(actionX, b2_y, actionW, b2_h, 'CLEAR LAST', 'UNDO CHIP', '↩', '#854d0e', '#381604', '#fbbf24', '#ffffff', '#fde68a');

    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    return tex;
  }

  createRouletteWheelTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const cx = 512, cy = 512;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Outer Polished Mahogany Wood Cabinet Rim ring (radius 430 to 510)
    const rimGrad = ctx.createRadialGradient(cx, cy, 430, cx, cy, 510);
    rimGrad.addColorStop(0.0, '#381408');
    rimGrad.addColorStop(0.35, '#4d1c0b');
    rimGrad.addColorStop(0.75, '#240a03');
    rimGrad.addColorStop(1.0, '#140502');
    ctx.beginPath();
    ctx.arc(cx, cy, 510, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    // Wood Grain concentric rings
    ctx.lineWidth = 1.5;
    for (let r = 434; r < 506; r += 3) {
      ctx.strokeStyle = (r % 6 === 0) ? 'rgba(77, 28, 11, 0.35)' : 'rgba(18, 5, 2, 0.4)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer Beveled Polished Gold Metal Lip (radius 426 to 434)
    const goldLipGrad = ctx.createRadialGradient(cx, cy, 426, cx, cy, 434);
    goldLipGrad.addColorStop(0.0, '#a16207');
    goldLipGrad.addColorStop(0.35, '#fef08a');
    goldLipGrad.addColorStop(0.7, '#eab308');
    goldLipGrad.addColorStop(1.0, '#713f12');
    ctx.beginPath();
    ctx.arc(cx, cy, 434, 0, Math.PI * 2);
    ctx.fillStyle = goldLipGrad;
    ctx.fill();

    // 2. Number Track Ring (radius 328 to 426)
    // 37 pockets in authentic European sequence
    const ROULETTE_NUMBERS = [
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5,
      24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
    ];
    const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
    const numPockets = 37;
    const step = (Math.PI * 2) / numPockets;

    for (let i = 0; i < numPockets; i++) {
      const startAngle = i * step - Math.PI * 0.5 - step * 0.5;
      const endAngle = startAngle + step;
      const num = ROULETTE_NUMBERS[i];

      // Pocket sector background
      ctx.beginPath();
      ctx.arc(cx, cy, 426, startAngle, endAngle);
      ctx.arc(cx, cy, 328, endAngle, startAngle, true);
      ctx.closePath();

      if (num === 0) {
        const gGrad = ctx.createRadialGradient(cx, cy, 328, cx, cy, 426);
        gGrad.addColorStop(0.0, '#15803d');
        gGrad.addColorStop(0.6, '#16a34a');
        gGrad.addColorStop(1.0, '#0f532b');
        ctx.fillStyle = gGrad;
      } else if (reds.includes(num)) {
        const rGrad = ctx.createRadialGradient(cx, cy, 328, cx, cy, 426);
        rGrad.addColorStop(0.0, '#991b1b');
        rGrad.addColorStop(0.55, '#dc2626');
        rGrad.addColorStop(1.0, '#7f1d1d');
        ctx.fillStyle = rGrad;
      } else {
        const bGrad = ctx.createRadialGradient(cx, cy, 328, cx, cy, 426);
        bGrad.addColorStop(0.0, '#111114');
        bGrad.addColorStop(0.6, '#27272a');
        bGrad.addColorStop(1.0, '#09090b');
        ctx.fillStyle = bGrad;
      }
      ctx.fill();

      // Radial Gold Fret Separator
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(startAngle) * 328, cy + Math.sin(startAngle) * 328);
      ctx.lineTo(cx + Math.cos(startAngle) * 426, cy + Math.sin(startAngle) * 426);
      ctx.stroke();

      // Pocket Number Text (Facing outwards radially)
      const midAngle = startAngle + step * 0.5;
      const textRadius = 376;
      const tx = cx + Math.cos(midAngle) * textRadius;
      const ty = cy + Math.sin(midAngle) * textRadius;

      ctx.save();
      ctx.translate(tx, ty);
      // Rotate text so that it stands radially (oriented facing outwards)
      ctx.rotate(midAngle + Math.PI * 0.5);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px "Arial Black", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 4;
      ctx.fillText(String(num), 0, 0);
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    // 3. Inner Gold Divider Ring between numbers and pocket cups (radius 322 to 328)
    const midGoldRing = ctx.createRadialGradient(cx, cy, 322, cx, cy, 328);
    midGoldRing.addColorStop(0.0, '#854d0e');
    midGoldRing.addColorStop(0.5, '#fef08a');
    midGoldRing.addColorStop(1.0, '#a16207');
    ctx.beginPath();
    ctx.arc(cx, cy, 328, 0, Math.PI * 2);
    ctx.arc(cx, cy, 322, 0, Math.PI * 2, true);
    ctx.fillStyle = midGoldRing;
    ctx.fill();

    // 4. Ball Pocket Wells / Cups track (radius 245 to 322)
    for (let i = 0; i < numPockets; i++) {
      const startAngle = i * step - Math.PI * 0.5 - step * 0.5;
      const endAngle = startAngle + step;
      const midAngle = startAngle + step * 0.5;

      ctx.beginPath();
      ctx.arc(cx, cy, 322, startAngle, endAngle);
      ctx.arc(cx, cy, 245, endAngle, startAngle, true);
      ctx.closePath();

      // Metallic cup depth gradient
      const cupGrad = ctx.createRadialGradient(cx + Math.cos(midAngle) * 285, cy + Math.sin(midAngle) * 285, 2, cx, cy, 322);
      cupGrad.addColorStop(0.0, '#1c1c20');
      cupGrad.addColorStop(0.7, '#0d0d10');
      cupGrad.addColorStop(1.0, '#050507');
      ctx.fillStyle = cupGrad;
      ctx.fill();

      // Pocket Divider Pins (Silver/Brass)
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(startAngle) * 245, cy + Math.sin(startAngle) * 245);
      ctx.lineTo(cx + Math.cos(startAngle) * 322, cy + Math.sin(startAngle) * 322);
      ctx.stroke();
    }

    // 5. Inner Inlay Mahogany Cone & Center Rosewood Disc (radius 0 to 245)
    const centerWood = ctx.createRadialGradient(cx, cy, 0, cx, cy, 245);
    centerWood.addColorStop(0.0, '#4a190b');
    centerWood.addColorStop(0.35, '#351107');
    centerWood.addColorStop(0.85, '#1e0803');
    centerWood.addColorStop(1.0, '#120401');
    ctx.beginPath();
    ctx.arc(cx, cy, 245, 0, Math.PI * 2);
    ctx.fillStyle = centerWood;
    ctx.fill();

    // Concentric Inlay Gold Filigree Rings
    const inlayRings = [90, 140, 190, 242];
    for (const ir of inlayRings) {
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(cx, cy, ir, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Central 8-Point Brass Star Filigree
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 1.5;
    for (let s = 0; s < 8; s++) {
      const a = s * (Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - 0.15) * 60, cy + Math.sin(a - 0.15) * 60);
      ctx.lineTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
      ctx.lineTo(cx + Math.cos(a + 0.15) * 60, cy + Math.sin(a + 0.15) * 60);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Center Gold Core Disc
    const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 65);
    coreGrad.addColorStop(0.0, '#fef9c3');
    coreGrad.addColorStop(0.3, '#facc15');
    coreGrad.addColorStop(0.8, '#ca8a04');
    coreGrad.addColorStop(1.0, '#713f12');
    ctx.beginPath();
    ctx.arc(cx, cy, 65, 0, Math.PI * 2);
    ctx.fillStyle = coreGrad;
    ctx.fill();

    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  createCasinoFloorTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Deep luxury casino carpet green
    ctx.fillStyle = '#07331d';
    ctx.fillRect(0, 0, 512, 512);

    // Fine wool/velvet carpet fibers
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let y = 0; y < 512; y += 4) {
      ctx.fillRect(0, y, 512, 1.5);
    }
    for (let x = 0; x < 512; x += 4) {
      ctx.fillRect(x, 0, 1.5, 512);
    }

    // Luxury repeating diamond & rosette casino pattern
    const tileSize = 64;
    for (let y = 0; y < 512; y += tileSize) {
      for (let x = 0; x < 512; x += tileSize) {
        const mx = x + tileSize * 0.5;
        const my = y + tileSize * 0.5;

        // Diamond border
        ctx.strokeStyle = 'rgba(234, 179, 8, 0.12)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(mx, y + 4);
        ctx.lineTo(x + tileSize - 4, my);
        ctx.lineTo(mx, y + tileSize - 4);
        ctx.lineTo(x + 4, my);
        ctx.closePath();
        ctx.stroke();

        // Inner rosette star
        ctx.fillStyle = 'rgba(234, 179, 8, 0.16)';
        ctx.beginPath();
        ctx.arc(mx, my, 4, 0, Math.PI * 2);
        ctx.fill();

        // Corner accents
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.15)';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 0.5);
        ctx.stroke();
      }
    }

    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return tex;
  }

  initRouletteTableActors() {
    const tableX = 2.50;
    const tableY = 0.0;
    const tableW = 4.46;
    const tableH = 1.86;

    const canvasW = 2048.0;
    const canvasH = 864.0;

    const padX = 20;
    const padY = 20;
    const zeroW = 124;
    const gridX = padX + zeroW + 8; // 152
    const gridW = 1680;
    const colW = gridW / 12; // 140.0px
    const rightX = gridX + gridW + 8; // 1840
    const rightW = canvasW - padX - rightX; // 188px

    const row0Y = padY; // 20
    const rowH = 150; // 3 rows of numbers = 450px (20 to 470)
    const dozenY = row0Y + rowH * 3 + 14; // 484
    const dozenH = 150; // (484 to 634)
    const outsideY = dozenY + dozenH + 14; // 648
    const outsideH = 186; // (648 to 834)

    const minWorldX = tableX - tableW * 0.5;
    const minWorldY = tableY - tableH * 0.5;

    const toBox = (px0, py0, px1, py1) => {
      const minX = minWorldX + (px0 / canvasW) * tableW;
      const maxX = minWorldX + (px1 / canvasW) * tableW;
      const minY = minWorldY + (1.0 - py1 / canvasH) * tableH;
      const maxY = minWorldY + (1.0 - py0 / canvasH) * tableH;
      return {
        minX, maxX, minY, maxY,
        chipPos: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, 0.008]
      };
    };

    // Margins around single number cells to make straight-number actors smaller
    // and dedicate boundaries to Splits, Corners, Streets, and Trios!
    const mx = 24;
    const my = 24;

    const actors = [];
    const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
    const blacks = [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35];

    // 1. Zero Actor (Straight 35:1) - sized nicely within zero box
    actors.push({
      id: 'num_0',
      name: 'Number 0',
      type: 'straight',
      payout: 35,
      numbers: [0],
      box: toBox(padX + mx, row0Y + my, padX + zeroW - mx, row0Y + rowH * 3 - my),
      fullBox: toBox(padX, row0Y, padX + zeroW, row0Y + rowH * 3)
    });

    // 2. Straight Numbers 1-36 (Single number actors made smaller than whole field)
    for (let c = 0; c < 12; c++) {
      const cx = gridX + c * colW;
      for (let r = 0; r < 3; r++) {
        const cy = row0Y + r * rowH;
        const num = (c * 3) + (3 - r);
        actors.push({
          id: `num_${num}`,
          name: `Number ${num}`,
          type: 'straight',
          payout: 35,
          numbers: [num],
          box: toBox(cx + mx, cy + my, cx + colW - mx, cy + rowH - my),
          fullBox: toBox(cx, cy, cx + colW, cy + rowH)
        });
      }
    }

    // 3. 2to1 Columns (Payout 2:1)
    for (let r = 0; r < 3; r++) {
      const cy = row0Y + r * rowH;
      const colNums = [];
      for (let c = 0; c < 12; c++) {
        colNums.push((c * 3) + (3 - r));
      }
      actors.push({
        id: `col_${3 - r}`,
        name: `Column ${3 - r} (2 to 1)`,
        type: 'column',
        payout: 2,
        numbers: colNums,
        box: toBox(rightX + mx, cy + my, rightX + rightW - mx, cy + rowH - my)
      });
    }

    // 4. Dozens (Payout 2:1)
    const dozLabels = ['1st 12', '2nd 12', '3rd 12'];
    const dozW = gridW / 3;
    for (let d = 0; d < 3; d++) {
      const dx = gridX + d * dozW;
      const dNums = [];
      for (let n = d * 12 + 1; n <= (d + 1) * 12; n++) dNums.push(n);
      actors.push({
        id: `dozen_${d + 1}`,
        name: `Dozen ${dozLabels[d]}`,
        type: 'dozen',
        payout: 2,
        numbers: dNums,
        box: toBox(dx + mx, dozenY + my, dx + dozW - mx, dozenY + dozenH - my)
      });
    }

    // 5. Outside Bets / Halves (Payout 1:1)
    const outW = gridW / 6;
    const outsideDefs = [
      { id: 'outside_low', name: 'Low (1-18) Half', numbers: Array.from({length: 18}, (_, i) => i + 1) },
      { id: 'outside_even', name: 'Even Half', numbers: Array.from({length: 18}, (_, i) => (i + 1) * 2) },
      { id: 'outside_red', name: 'Red Color', numbers: reds },
      { id: 'outside_black', name: 'Black Color', numbers: blacks },
      { id: 'outside_odd', name: 'Odd Half', numbers: Array.from({length: 18}, (_, i) => i * 2 + 1) },
      { id: 'outside_high', name: 'High (19-36) Half', numbers: Array.from({length: 18}, (_, i) => i + 19) }
    ];

    for (let o = 0; o < 6; o++) {
      const ox = gridX + o * outW;
      actors.push({
        id: outsideDefs[o].id,
        name: outsideDefs[o].name,
        type: 'outside',
        payout: 1,
        numbers: outsideDefs[o].numbers,
        box: toBox(ox + mx, outsideY + my, ox + outW - mx, outsideY + outsideH - my)
      });
    }

    // 6. Horizontal Splits (between col c and col c+1 in same row, Payout 17:1)
    for (let c = 0; c < 11; c++) {
      const bx = gridX + (c + 1) * colW;
      for (let r = 0; r < 3; r++) {
        const cy = row0Y + r * rowH;
        const nA = (c * 3) + (3 - r);
        const nB = ((c + 1) * 3) + (3 - r);
        actors.push({
          id: `split_${nA}_${nB}`,
          name: `Split ${nA}-${nB}`,
          type: 'split',
          payout: 17,
          numbers: [nA, nB],
          box: toBox(bx - mx, cy + my, bx + mx, cy + rowH - my)
        });
      }
    }

    // 7. Vertical Splits (between row r and row r+1 in same col, Payout 17:1)
    for (let c = 0; c < 12; c++) {
      const cx = gridX + c * colW;
      for (let r = 0; r < 2; r++) {
        const by = row0Y + (r + 1) * rowH;
        const nA = (c * 3) + (3 - r);
        const nB = (c * 3) + (3 - (r + 1));
        actors.push({
          id: `split_${nA}_${nB}`,
          name: `Split ${nA}-${nB}`,
          type: 'split',
          payout: 17,
          numbers: [nA, nB],
          box: toBox(cx + mx, by - my, cx + colW - mx, by + my)
        });
      }
    }

    // 8. Splits with 0 (0-1, 0-2, 0-3, Payout 17:1)
    actors.push({
      id: 'split_0_3',
      name: 'Split 0-3',
      type: 'split',
      payout: 17,
      numbers: [0, 3],
      box: toBox(gridX - mx, row0Y + my, gridX + mx, row0Y + rowH - my)
    });
    actors.push({
      id: 'split_0_2',
      name: 'Split 0-2',
      type: 'split',
      payout: 17,
      numbers: [0, 2],
      box: toBox(gridX - mx, row0Y + rowH + my, gridX + mx, row0Y + rowH * 2 - my)
    });
    actors.push({
      id: 'split_0_1',
      name: 'Split 0-1',
      type: 'split',
      payout: 17,
      numbers: [0, 1],
      box: toBox(gridX - mx, row0Y + rowH * 2 + my, gridX + mx, row0Y + rowH * 3 - my)
    });

    // 9. Corner Bets (Quads at 4-number crosses, Payout 8:1)
    for (let c = 0; c < 11; c++) {
      const bx = gridX + (c + 1) * colW;
      for (let r = 0; r < 2; r++) {
        const by = row0Y + (r + 1) * rowH;
        const nA = (c * 3) + (3 - r);
        const nB = ((c + 1) * 3) + (3 - r);
        const nC = (c * 3) + (3 - (r + 1));
        const nD = ((c + 1) * 3) + (3 - (r + 1));
        const cNums = [nA, nB, nC, nD];
        actors.push({
          id: `corner_${cNums.join('_')}`,
          name: `Corner ${cNums.join('-')}`,
          type: 'corner',
          payout: 8,
          numbers: cNums,
          box: toBox(bx - mx, by - my, bx + mx, by + my)
        });
      }
    }

    // 10. Street Bets (Rows of 3, clicked along top line of numbers, Payout 11:1)
    for (let c = 0; c < 12; c++) {
      const cx = gridX + c * colW;
      const by = row0Y;
      const stNums = [c * 3 + 1, c * 3 + 2, c * 3 + 3];
      actors.push({
        id: `street_${c + 1}`,
        name: `Street ${stNums[0]}-${stNums[2]}`,
        type: 'street',
        payout: 11,
        numbers: stNums,
        box: toBox(cx + mx, by - my, cx + colW - mx, by + my),
        boxAlt: toBox(cx + mx, row0Y + 3 * rowH - my, cx + colW - mx, row0Y + 3 * rowH + my)
      });
    }

    // 11. Six-Line / Double Street Bets (6 numbers across two adjacent columns, Payout 5:1)
    for (let c = 0; c < 11; c++) {
      const bx = gridX + (c + 1) * colW;
      const by = row0Y;
      const sixNums = [c * 3 + 1, c * 3 + 2, c * 3 + 3, (c + 1) * 3 + 1, (c + 1) * 3 + 2, (c + 1) * 3 + 3];
      actors.push({
        id: `sixline_${c + 1}`,
        name: `Six-Line ${sixNums[0]}-${sixNums[5]}`,
        type: 'sixline',
        payout: 5,
        numbers: sixNums,
        box: toBox(bx - mx, by - my, bx + mx, by + my),
        boxAlt: toBox(bx - mx, row0Y + 3 * rowH - my, bx + mx, row0Y + 3 * rowH + my)
      });
    }

    // 12. Table Action Buttons in Right Bottom Edge
    const gapY = 12;
    const totalActionH = outsideY + outsideH - dozenY;
    const actionBtnH = Math.floor((totalActionH - 2 * gapY) / 3);

    // Button 1: CLEAR ALL
    const b0_y = dozenY;
    const b0_h = actionBtnH;
    actors.push({
      id: 'btn_clear_all',
      name: 'Clear All Bets',
      type: 'action',
      action: 'clear_all',
      payout: 0,
      numbers: [],
      box: toBox(rightX, b0_y, rightX + rightW, b0_y + b0_h)
    });

    // Button 2: REPEAT
    const b1_y = dozenY + actionBtnH + gapY;
    const b1_h = actionBtnH;
    actors.push({
      id: 'btn_repeat',
      name: 'Repeat Previous Bets',
      type: 'action',
      action: 'repeat',
      payout: 0,
      numbers: [],
      box: toBox(rightX, b1_y, rightX + rightW, b1_y + b1_h)
    });

    // Button 3: CLEAR LAST
    const b2_y = b1_y + actionBtnH + gapY;
    const b2_h = outsideY + outsideH - b2_y;
    actors.push({
      id: 'btn_clear_last',
      name: 'Clear Last Bet',
      type: 'action',
      action: 'clear_last',
      payout: 0,
      numbers: [],
      box: toBox(rightX, b2_y, rightX + rightW, b2_y + b2_h)
    });

    this.rouletteActors = actors;
    this.rouletteActorsMap = new Map();
    actors.forEach(a => this.rouletteActorsMap.set(a.id, a));
  }

  getRouletteRay(clientX, clientY) {
    const canvasRect = this.canvas.getBoundingClientRect();
    const mouseX = clientX - canvasRect.left;
    const mouseY = clientY - canvasRect.top;

    if (mouseX < 0 || mouseX > canvasRect.width || mouseY < 0 || mouseY > canvasRect.height) {
      return null;
    }

    const ndcX = (mouseX / canvasRect.width) * 2 - 1;
    const ndcY = 1 - (mouseY / canvasRect.height) * 2;

    const invVP = new Float32Array(16);
    if (!killer.Mat4.invert(invVP, this.viewProjMatrix)) return null;

    const unproject = (x, y, z) => {
      const ox = invVP[0]*x + invVP[4]*y + invVP[8]*z + invVP[12];
      const oy = invVP[1]*x + invVP[5]*y + invVP[9]*z + invVP[13];
      const oz = invVP[2]*x + invVP[6]*y + invVP[10]*z + invVP[14];
      const ow = invVP[3]*x + invVP[7]*y + invVP[11]*z + invVP[15];
      if (Math.abs(ow) < 1e-6) return null;
      return [ox / ow, oy / ow, oz / ow];
    };

    const pNear = unproject(ndcX, ndcY, -1.0);
    const pFar = unproject(ndcX, ndcY, 1.0);
    if (!pNear || !pFar) return null;

    return {
      origin: pNear,
      dir: [pFar[0] - pNear[0], pFar[1] - pNear[1], pFar[2] - pNear[2]]
    };
  }

  intersectTablePlane(ray) {
    if (!ray || Math.abs(ray.dir[2]) < 1e-5) return null;
    const t = (0.005 - ray.origin[2]) / ray.dir[2];
    if (t < 0) return null;
    return [
      ray.origin[0] + ray.dir[0] * t,
      ray.origin[1] + ray.dir[1] * t
    ];
  }

  getRouletteActorAt(hitX, hitY) {
    if (!this.rouletteActors) return null;

    // 0. Table Action Buttons in Right Bottom Edge (Clear All, Repeat, Clear Last)
    for (const a of this.rouletteActors) {
      if (a.type === 'action' && hitX >= a.box.minX && hitX <= a.box.maxX && hitY >= a.box.minY && hitY <= a.box.maxY) {
        return a;
      }
    }

    // 1. Highest specificity: Corners (at intersections)
    for (const a of this.rouletteActors) {
      if (a.type === 'corner' && hitX >= a.box.minX && hitX <= a.box.maxX && hitY >= a.box.minY && hitY <= a.box.maxY) {
        return a;
      }
    }
    // 2. Splits (between 2 numbers)
    for (const a of this.rouletteActors) {
      if (a.type === 'split' && hitX >= a.box.minX && hitX <= a.box.maxX && hitY >= a.box.minY && hitY <= a.box.maxY) {
        return a;
      }
    }
    // 3. Six-line / Double street
    for (const a of this.rouletteActors) {
      if (a.type === 'sixline') {
        if (hitX >= a.box.minX && hitX <= a.box.maxX && hitY >= a.box.minY && hitY <= a.box.maxY) {
          a.activeBox = a.box;
          return a;
        }
        if (a.boxAlt && hitX >= a.boxAlt.minX && hitX <= a.boxAlt.maxX && hitY >= a.boxAlt.minY && hitY <= a.boxAlt.maxY) {
          a.activeBox = a.boxAlt;
          return a;
        }
      }
    }
    // 4. Streets (lines of 3)
    for (const a of this.rouletteActors) {
      if (a.type === 'street') {
        if (hitX >= a.box.minX && hitX <= a.box.maxX && hitY >= a.box.minY && hitY <= a.box.maxY) {
          a.activeBox = a.box;
          return a;
        }
        if (a.boxAlt && hitX >= a.boxAlt.minX && hitX <= a.boxAlt.maxX && hitY >= a.boxAlt.minY && hitY <= a.boxAlt.maxY) {
          a.activeBox = a.boxAlt;
          return a;
        }
      }
    }
    // 5. Straight Numbers (smaller than full field to leave room for splits)
    for (const a of this.rouletteActors) {
      if (a.type === 'straight' && hitX >= a.box.minX && hitX <= a.box.maxX && hitY >= a.box.minY && hitY <= a.box.maxY) {
        return a;
      }
    }
    // 6. Columns, Dozens, and Outside Bets (Halves)
    for (const a of this.rouletteActors) {
      if (hitX >= a.box.minX && hitX <= a.box.maxX && hitY >= a.box.minY && hitY <= a.box.maxY) {
        return a;
      }
    }

    // 7. Full-cell fallback for Straight Numbers and Zero (covers lines and borders between cells)
    for (const a of this.rouletteActors) {
      if (a.fullBox && hitX >= a.fullBox.minX && hitX <= a.fullBox.maxX && hitY >= a.fullBox.minY && hitY <= a.fullBox.maxY) {
        return a;
      }
    }

    // 8. Geometric proximity fallback for any hit within the active betting felt area
    const minTableX = 2.50 - 4.46 * 0.5 - 0.08;
    const maxTableX = 2.50 + 4.46 * 0.5 + 0.08;
    const minTableY = 0.0 - 1.86 * 0.5 - 0.08;
    const maxTableY = 0.0 + 1.86 * 0.5 + 0.08;
    if (hitX >= minTableX && hitX <= maxTableX && hitY >= minTableY && hitY <= maxTableY) {
      let closest = null;
      let minDist = Infinity;
      for (const a of this.rouletteActors) {
        if (!a.box || !a.box.chipPos) continue;
        const d = Math.hypot(hitX - a.box.chipPos[0], hitY - a.box.chipPos[1]);
        if (d < minDist) {
          minDist = d;
          closest = a;
        }
      }
      if (closest && minDist < 0.30) {
        return closest;
      }
    }

    return null;
  }

  updateRouletteHover(clientX, clientY) {
    if (!this.rouletteState || !this.rouletteState.active) return;
    const ray = this.getRouletteRay(clientX, clientY);
    const hit = this.intersectTablePlane(ray);
    if (hit) {
      const actor = this.getRouletteActorAt(hit[0], hit[1]);
      if (this._hoveredRouletteActor !== actor) {
        this._hoveredRouletteActor = actor;
        this.canvas.style.cursor = actor ? 'pointer' : 'default';

        const summaryEl = document.getElementById('roulette-stats-summary');
        if (summaryEl) {
          if (actor) {
            if (actor.type === 'action') {
              summaryEl.textContent = `⚡ ${actor.name} — Click to execute`;
              summaryEl.style.color = '#38bdf8';
            } else {
              summaryEl.textContent = `🎯 ${actor.name} (${actor.payout}:1) — Click to Drop $${this.rouletteState.betAmount || 10} Chip`;
              summaryEl.style.color = '#38bdf8';
            }
          } else {
            const betType = this.rouletteState.betType || 'red';
            summaryEl.textContent = `Active Bet: ${betType.toUpperCase()} | Click on any number, split, or half to bet!`;
            summaryEl.style.color = '#fca5a5';
          }
        }
      }
    } else if (this._hoveredRouletteActor) {
      this._hoveredRouletteActor = null;
      this.canvas.style.cursor = 'default';
    }
  }

  handleRouletteClick(clientX, clientY) {
    if (!this.rouletteState || !this.rouletteState.active || this.rouletteState.spinning) return;
    const ray = this.getRouletteRay(clientX, clientY);
    const hit = this.intersectTablePlane(ray);
    if (hit) {
      const actor = this.getRouletteActorAt(hit[0], hit[1]);
      if (actor) {
        if (actor.type === 'action') {
          if (actor.action === 'clear_all') {
            this.clearAllRouletteBets();
          } else if (actor.action === 'repeat') {
            this.repeatRouletteBets();
          } else if (actor.action === 'clear_last') {
            this.clearLastRouletteBet();
          }
        } else {
          this.placeRouletteBetOnActor(actor);
        }
      }
    }
  }

  getChipColor(val) {
    if (val >= 500) return [0.55, 0.15, 0.78]; // Purple 500
    if (val >= 100) return [0.10, 0.10, 0.14]; // Obsidian Black 100
    if (val >= 50)  return [0.85, 0.15, 0.18]; // Crimson Red 50
    return [0.12, 0.45, 0.88];                 // Royal Blue 10
  }

  placeRouletteBetOnActor(actor) {
    const rs = this.rouletteState;
    if (!rs) return;

    if (rs.spinning) {
      this.log("Wheel is spinning! Betting is CLOSED.", "error");
      if (this.synth) this.synth.play('damage');
      return;
    }

    if (this.rouletteCurrentTimeLeft !== undefined && this.rouletteCurrentTimeLeft <= 1) {
      this.log("⚠️ RED COUNTDOWN! Betting is CLOSED for the final second of the round.", "error");
      if (this.synth) this.synth.play('damage');
      return;
    }

    const betAmt = rs.betAmount || 10;
    if (rs.credits < betAmt) {
      this.log(`Insufficient credits ($${rs.credits}) for $${betAmt} bet.`, "error");
      if (this.synth) this.synth.play('damage');
      return;
    }

    // Deduct credits and track bet on actor
    rs.credits -= betAmt;
    actor.betTotal = (actor.betTotal || 0) + betAmt;

    // Sync with rouletteState and DOM UI
    if (actor.type === 'straight') {
      rs.betType = 'number';
      rs.specificNumber = String(actor.numbers[0]);
      const numSel = document.getElementById('roulette-specific-number');
      if (numSel) numSel.value = String(actor.numbers[0]);
    } else if (actor.type === 'street' || actor.type === 'sixline') {
      rs.betType = actor.id;
      rs.specificNumber = 'none';
      const numSel = document.getElementById('roulette-specific-number');
      if (numSel) numSel.value = actor.id;
    } else if (actor.id === 'outside_red') {
      rs.betType = 'red';
      rs.specificNumber = 'none';
    } else if (actor.id === 'outside_black') {
      rs.betType = 'black';
      rs.specificNumber = 'none';
    } else if (actor.id === 'outside_even') {
      rs.betType = 'even';
      rs.specificNumber = 'none';
    } else if (actor.id === 'outside_odd') {
      rs.betType = 'odd';
      rs.specificNumber = 'none';
    } else {
      rs.betType = actor.id;
      rs.specificNumber = 'none';
    }

    // Spawn 3D chip with physical gravity and bounce animation!
    if (!this.rouletteChips) this.rouletteChips = [];
    const existingChips = this.rouletteChips.filter(c => c.actorId === actor.id);
    const stackZ = 0.012 + existingChips.length * 0.008;

    const chipColor = this.getChipColor(betAmt);
    const activeBox = actor.activeBox || actor.box;
    const targetX = activeBox.chipPos[0] + (Math.random() - 0.5) * 0.010;
    const targetY = activeBox.chipPos[1] + (Math.random() - 0.5) * 0.010;

    const chip = {
      actorId: actor.id,
      actorName: actor.name,
      value: betAmt,
      pos: [targetX, targetY, 0.40 + Math.random() * 0.08],
      vel: [(Math.random() - 0.5) * 0.10, (Math.random() - 0.5) * 0.10, -0.22 - Math.random() * 0.14],
      rot: [Math.random() * 0.2, Math.random() * 0.2, Math.random() * Math.PI * 2],
      rotVel: [(Math.random() - 0.5) * 5.0, (Math.random() - 0.5) * 5.0, (Math.random() - 0.5) * 8.0],
      targetZ: stackZ,
      bounces: 0,
      settled: false,
      color: chipColor
    };
    this.rouletteChips.push(chip);

    if (this.rouletteMultiplayerActive) {
      this.broadcastRouletteEvent('bet', {
        actorId: actor.id,
        value: betAmt,
        ownerId: this.net.localPlayerId,
        ownerName: this.rouletteLocalName || 'You'
      });
    }

    if (this.synth) this.synth.play('pickup');
    this.log(`Placed $${betAmt} chip on [${actor.name}] (Payout ${actor.payout}:1). Total on spot: $${actor.betTotal}.`, "info");
    if (this.speechAnnouncer) {
      this.speechAnnouncer.announceRouletteBetPlaced();
    }
    this.updateRouletteUI();
  }

  clearAllRouletteBets() {
    const rs = this.rouletteState;
    if (!rs || rs.spinning) return;

    if (this.rouletteCurrentTimeLeft !== undefined && this.rouletteCurrentTimeLeft <= 1) {
      this.log("⚠️ RED COUNTDOWN! Cannot clear bets in the final second.", "error");
      if (this.synth) this.synth.play('damage');
      return;
    }

    if (this.rouletteChips && this.rouletteChips.length > 0) {
      // Stash cleared chips so REPEAT can restore them
      rs.lastClearedBets = this.rouletteChips.map(c => ({
        actorId: c.actorId,
        value: c.value,
        actorName: c.actorName
      }));

      let refund = 0;
      this.rouletteChips.forEach(c => { refund += c.value; });
      rs.credits += refund;
      this.rouletteChips = [];
      if (this.rouletteActors) {
        this.rouletteActors.forEach(a => { a.betTotal = 0; });
      }
      if (this.synth) this.synth.play('teleport');
      this.log(`🗑️ Cleared all chips from table. Refunded $${refund} to credits.`, "info");
      this.updateRouletteUI();
    } else {
      this.log("No active bets on table to clear.", "info");
    }
  }

  clearRouletteChips() {
    this.clearAllRouletteBets();
  }

  clearLastRouletteBet() {
    const rs = this.rouletteState;
    if (!rs || rs.spinning) return;

    if (this.rouletteCurrentTimeLeft !== undefined && this.rouletteCurrentTimeLeft <= 1) {
      this.log("⚠️ RED COUNTDOWN! Cannot clear last bet in the final second.", "error");
      if (this.synth) this.synth.play('damage');
      return;
    }

    if (this.rouletteChips && this.rouletteChips.length > 0) {
      const lastChip = this.rouletteChips.pop();
      rs.credits += lastChip.value;

      if (this.rouletteActorsMap) {
        const actor = this.rouletteActorsMap.get(lastChip.actorId);
        if (actor) {
          actor.betTotal = Math.max(0, (actor.betTotal || 0) - lastChip.value);
        }
      }

      if (this.synth) this.synth.play('pickup');
      const label = lastChip.actorName || lastChip.actorId;
      this.log(`↩️ Cleared last bet: $${lastChip.value} on [${label}]. Refunded to credits.`, "info");
      this.updateRouletteUI();
    } else {
      this.log("No bets to clear.", "info");
    }
  }

  repeatRouletteBets() {
    const rs = this.rouletteState;
    if (!rs || rs.spinning) return;

    if (this.rouletteCurrentTimeLeft !== undefined && this.rouletteCurrentTimeLeft <= 1) {
      this.log("⚠️ RED COUNTDOWN! Cannot repeat bets in the final second.", "error");
      if (this.synth) this.synth.play('damage');
      return;
    }

    const betsToRepeat = (rs.lastRoundBets && rs.lastRoundBets.length > 0)
      ? rs.lastRoundBets
      : rs.lastClearedBets;

    if (!betsToRepeat || betsToRepeat.length === 0) {
      this.log("No previous bets available to repeat.", "info");
      return;
    }

    const totalCost = betsToRepeat.reduce((sum, b) => sum + b.value, 0);
    if (rs.credits < totalCost) {
      this.log(`Insufficient credits ($${rs.credits}) to repeat bets ($${totalCost}).`, "error");
      if (this.synth) this.synth.play('damage');
      return;
    }

    // Deduct and spawn each chip onto table
    rs.credits -= totalCost;
    if (!this.rouletteChips) this.rouletteChips = [];

    betsToRepeat.forEach(b => {
      const actor = this.rouletteActorsMap ? this.rouletteActorsMap.get(b.actorId) : null;
      if (actor) {
        actor.betTotal = (actor.betTotal || 0) + b.value;
        const existingChips = this.rouletteChips.filter(c => c.actorId === actor.id);
        const stackZ = 0.012 + existingChips.length * 0.008;
        const chipColor = this.getChipColor(b.value);
        const activeBox = actor.activeBox || actor.box;
        const targetX = activeBox.chipPos[0] + (Math.random() - 0.5) * 0.010;
        const targetY = activeBox.chipPos[1] + (Math.random() - 0.5) * 0.010;

        this.rouletteChips.push({
          actorId: actor.id,
          actorName: actor.name,
          value: b.value,
          pos: [targetX, targetY, 0.40 + Math.random() * 0.08],
          vel: [(Math.random() - 0.5) * 0.10, (Math.random() - 0.5) * 0.10, -0.22 - Math.random() * 0.14],
          rot: [Math.random() * 0.2, Math.random() * 0.2, Math.random() * Math.PI * 2],
          rotVel: [(Math.random() - 0.5) * 5.0, (Math.random() - 0.5) * 5.0, (Math.random() - 0.5) * 8.0],
          targetZ: stackZ,
          bounces: 0,
          settled: false,
          color: chipColor
        });
      }
    });

    if (this.synth) this.synth.play('pickup');
    this.log(`⟳ Repeated previous bets: ${betsToRepeat.length} chip(s) placed ($${totalCost} total).`, "success");
    this.updateRouletteUI();
  }

  updateRouletteChipsPhysics(dt) {
    if (!this.rouletteChips || this.rouletteChips.length === 0) return;

    for (const chip of this.rouletteChips) {
      if (chip.settled) continue;

      // Gravity: -9.8 m/s²
      chip.vel[2] -= 9.8 * dt;

      // Position update
      chip.pos[0] += chip.vel[0] * dt;
      chip.pos[1] += chip.vel[1] * dt;
      chip.pos[2] += chip.vel[2] * dt;

      // Air drag
      chip.vel[0] *= Math.exp(-2.2 * dt);
      chip.vel[1] *= Math.exp(-2.2 * dt);

      // Rotation update & damping
      chip.rot[0] += chip.rotVel[0] * dt;
      chip.rot[1] += chip.rotVel[1] * dt;
      chip.rot[2] += chip.rotVel[2] * dt;
      chip.rotVel[0] *= Math.exp(-4.5 * dt);
      chip.rotVel[1] *= Math.exp(-4.5 * dt);
      chip.rotVel[2] *= Math.exp(-3.5 * dt);

      // Impact on felt or lower stacked chip
      if (chip.pos[2] <= chip.targetZ) {
        chip.pos[2] = chip.targetZ;
        chip.bounces++;

        if (chip.bounces < 3 && Math.abs(chip.vel[2]) > 0.15) {
          chip.vel[2] = -chip.vel[2] * 0.32; // restitution bounce
          chip.vel[0] *= 0.5;
          chip.vel[1] *= 0.5;
          if (this.synth) this.synth.play('footstep');
        } else {
          chip.vel = [0, 0, 0];
          chip.rot[0] = 0;
          chip.rot[1] = 0;
          chip.settled = true;
          if (this.synth) this.synth.play('pickup');
        }
      }
    }
  }

  setupRouletteUI() {
    const rs = this.rouletteState;
    if (!rs) return;

    const rOverlay = document.getElementById('roulette-overlay');
    if (rOverlay && !rOverlay._eventsIsolated) {
      rOverlay._eventsIsolated = true;
      const stopProp = (e) => {
        e.stopPropagation();
      };
      ['wheel', 'touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(evt => {
        rOverlay.addEventListener(evt, stopProp, { passive: true });
      });
      ['mousedown', 'mousemove', 'mouseup'].forEach(evt => {
        rOverlay.addEventListener(evt, stopProp);
      });
    }

    // Bet amount selection
    const amtBtns = document.querySelectorAll('.roulette-bet-amt-btn');
    amtBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        amtBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        rs.betAmount = parseInt(btn.getAttribute('data-amt')) || 10;
        this.updateRouletteUI();
        if (this.synth) this.synth.play('pickup');
      });
    });

    // Bet category choices
    const choiceBtns = document.querySelectorAll('.roulette-bet-choice');
    choiceBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        choiceBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        rs.betType = btn.getAttribute('data-bet') || 'red';
        rs.specificNumber = 'none';

        const numSelect = document.getElementById('roulette-specific-number');
        if (numSelect) numSelect.value = 'none';

        this.updateRouletteUI();
        if (this.synth) this.synth.play('pickup');

        // Drop chip on corresponding 3D actor
        let actorId = null;
        if (rs.betType === 'red') actorId = 'outside_red';
        else if (rs.betType === 'black') actorId = 'outside_black';
        else if (rs.betType === 'even') actorId = 'outside_even';
        else if (rs.betType === 'odd') actorId = 'outside_odd';
        else if (rs.betType === 'zero') actorId = 'num_0';
        if (actorId && this.rouletteActorsMap) {
          const actor = this.rouletteActorsMap.get(actorId);
          if (actor) this.placeRouletteBetOnActor(actor);
        }
      });
    });

    // Specific single-number, street, or double-street bet dropdown
    const numSelect = document.getElementById('roulette-specific-number');
    if (numSelect) {
      numSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val !== 'none') {
          choiceBtns.forEach(b => b.classList.remove('active'));
          let actorId = `num_${val}`;
          if (val.startsWith('street_') || val.startsWith('sixline_')) {
            actorId = val;
            rs.betType = val;
            rs.specificNumber = 'none';
          } else {
            rs.betType = 'number';
            rs.specificNumber = val;
          }
          if (this.rouletteActorsMap) {
            const actor = this.rouletteActorsMap.get(actorId);
            if (actor) this.placeRouletteBetOnActor(actor);
          }
        } else {
          rs.betType = 'red';
          const redBtn = document.querySelector('.roulette-bet-choice[data-bet="red"]');
          if (redBtn) redBtn.classList.add('active');
        }
        this.updateRouletteUI();
        if (this.synth) this.synth.play('pickup');
      });
    }

    // Clear chips & table bet action buttons
    const clearChipsBtn = document.getElementById('btn-roulette-clear-chips');
    if (clearChipsBtn) {
      clearChipsBtn.addEventListener('click', () => {
        this.clearAllRouletteBets();
      });
    }

    const clearAllBtn = document.getElementById('btn-roulette-clear-all');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => {
        this.clearAllRouletteBets();
      });
    }

    const repeatBtn = document.getElementById('btn-roulette-repeat');
    if (repeatBtn) {
      repeatBtn.addEventListener('click', () => {
        this.repeatRouletteBets();
      });
    }

    const clearLastBtn = document.getElementById('btn-roulette-clear-last');
    if (clearLastBtn) {
      clearLastBtn.addEventListener('click', () => {
        this.clearLastRouletteBet();
      });
    }

    // Real Physics Engine selector for Roulette
    const rEngineSelect = document.getElementById('select-roulette-physics-engine');
    if (rEngineSelect) {
      rEngineSelect.value = this.state.physicsEngine || 'ammo';
      rEngineSelect.addEventListener('change', (e) => {
        this.setPhysicsEngine(e.target.value);
      });
    }

    // Interactive spin trigger button
    const spinBtn = document.getElementById('btn-roulette-spin');
    if (spinBtn) {
      const newSpinBtn = spinBtn.cloneNode(true);
      spinBtn.parentNode.replaceChild(newSpinBtn, spinBtn);

      newSpinBtn.addEventListener('click', () => {
        if (rs.spinning) return;

        // If no physical chips were placed on the table, use DOM bet selection
        if (!this.rouletteChips || this.rouletteChips.length === 0) {
          if (rs.credits < rs.betAmount) {
            this.log("Insufficient Credits! Reset board or lower bet.", "error");
            if (this.synth) this.synth.play('damage');
            return;
          }
          rs.credits -= rs.betAmount;

          let actorId = 'outside_red';
          let actorName = 'Red Color';
          if (rs.betType === 'number' && rs.specificNumber !== 'none') {
            actorId = `num_${rs.specificNumber}`;
            actorName = `Number ${rs.specificNumber}`;
          } else if (rs.betType.startsWith('street_') || rs.betType.startsWith('sixline_') || rs.betType.startsWith('dozen_') || rs.betType.startsWith('col_')) {
            actorId = rs.betType;
            const act = this.rouletteActorsMap ? this.rouletteActorsMap.get(actorId) : null;
            if (act) actorName = act.name;
          } else if (rs.betType === 'black') {
            actorId = 'outside_black';
            actorName = 'Black Color';
          } else if (rs.betType === 'even') {
            actorId = 'outside_even';
            actorName = 'Even Half';
          } else if (rs.betType === 'odd') {
            actorId = 'outside_odd';
            actorName = 'Odd Half';
          } else if (rs.betType === 'zero') {
            actorId = 'num_0';
            actorName = 'Number 0';
          }
          rs.lastRoundBets = [{
            actorId,
            value: rs.betAmount,
            actorName
          }];
        } else {
          // Record current active chips for REPEAT
          rs.lastRoundBets = this.rouletteChips.map(c => ({
            actorId: c.actorId,
            value: c.value,
            actorName: c.actorName
          }));
        }

        rs.spinning = true;
        rs.payoutHandled = false;
        rs.lastOutcomePocket = null;
        rs.trail = [];
        this.updateRouletteUI();

        if (this.speechAnnouncer) {
          this.speechAnnouncer.announceRouletteSpin();
        }

        // For mobile variant hide bet ui after clicking drop
        const isMobile = this.isMobileDevice() || window.innerWidth <= 768;
        if (isMobile) {
          this.hideRouletteUI();
        }

        if (this.synth) this.synth.play('teleport');

        let betLabel = rs.betType === 'number' ? `NUMBER ${rs.specificNumber}` : rs.betType.toUpperCase();
        if ((rs.betType.startsWith('street_') || rs.betType.startsWith('sixline_')) && this.rouletteActorsMap) {
          const actor = this.rouletteActorsMap.get(rs.betType);
          if (actor) betLabel = actor.name.toUpperCase();
        }
        this.log(`Roulette wheel and ball spun! Bet: ${rs.betAmount} on [${betLabel}].`, "info");

        const startAngle = Math.random() * 2 * Math.PI;
        const initialTangentialSpeed = 5.2 + Math.random() * 1.0;
        const wheelSpeed = -1.15 - Math.random() * 0.25;

        if (this.rouletteMultiplayerActive) {
          this.broadcastRouletteEvent('spin', {
            startAngle,
            initialTangentialSpeed,
            wheelSpeed,
            spunBy: this.rouletteLocalName || 'Someone'
          });
        }

        if (this.physicsWorker) {
          this.physicsWorker.postMessage({
            type: 'spinRoulette',
            startAngle,
            initialTangentialSpeed,
            wheelSpeed
          });
        }
      });
    }

    // Panel minimize/close button
    const closeBtn = document.getElementById('btn-roulette-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        this.hideRouletteUI();
        if (this.synth) this.synth.play('pickup');
        this.log("Roulette bet panel closed. Reopen with 'SHOW BET UI' or 'BETS'.", "info");
      });
    }

    // Desktop button to show bet UI
    const rDesktopBtn = document.getElementById('roulette-desktop-show-btn');
    if (rDesktopBtn) {
      rDesktopBtn.addEventListener('click', () => {
        this.showRouletteUI();
        if (this.synth) this.synth.play('pickup');
      });
    }

    // Top banner toggle bets button
    const bannerBetsBtn = document.getElementById('roulette-banner-toggle-bets-btn');
    if (bannerBetsBtn) {
      bannerBetsBtn.addEventListener('click', () => {
        const rOverlay = document.getElementById('roulette-overlay');
        const isClosed = !rOverlay || rOverlay.style.display === 'none' || rOverlay.classList.contains('mobile-minimized');
        if (isClosed) {
          this.showRouletteUI();
        } else {
          this.hideRouletteUI();
        }
        if (this.synth) this.synth.play('pickup');
      });
    }

    // FAB floating mobile reopen trigger
    const rFab = document.getElementById('roulette-mobile-fab');
    if (rFab) {
      rFab.addEventListener('click', () => {
        this.showRouletteUI();
        if (this.synth) this.synth.play('pickup');
      });
    }

    // Multiplayer button bindings
    const btnJoinPublic = document.getElementById('btn-roulette-join-public');
    const btnLeavePublic = document.getElementById('btn-roulette-leave-public');
    const camModal = document.getElementById('roulette-camera-modal');
    const btnCamYes = document.getElementById('btn-roulette-cam-yes');
    const btnCamNo = document.getElementById('btn-roulette-cam-no');
    const btnCamCancel = document.getElementById('btn-roulette-cam-cancel');

    if (btnJoinPublic) {
      btnJoinPublic.onclick = () => {
        if (camModal) camModal.style.display = 'flex';
        if (this.synth) this.synth.play('pickup');
      };
    }

    if (btnLeavePublic) {
      btnLeavePublic.onclick = () => {
        this.leaveRouletteMultiplayer();
        if (this.synth) this.synth.play('teleport');
      };
    }

    if (btnCamYes) {
      btnCamYes.onclick = () => {
        if (camModal) camModal.style.display = 'none';
        this.joinRouletteMultiplayer(true);
        if (this.synth) this.synth.play('health');
      };
    }

    if (btnCamNo) {
      btnCamNo.onclick = () => {
        if (camModal) camModal.style.display = 'none';
        this.joinRouletteMultiplayer(false);
        if (this.synth) this.synth.play('pickup');
      };
    }

    if (btnCamCancel) {
      btnCamCancel.onclick = () => {
        if (camModal) camModal.style.display = 'none';
        if (this.synth) this.synth.play('pickup');
      };
    }

    // Setup Chat UI bindings inside setupRouletteUI
    const chatInput = document.getElementById('roulette-chat-input');
    const chatSendBtn = document.getElementById('btn-roulette-chat-send');
    const chatBox = document.getElementById('roulette-chat-box');

    if (chatBox) {
      const stopProp = (e) => {
        e.stopPropagation();
      };
      ['mousedown', 'mousemove', 'mouseup', 'click', 'keydown', 'keypress', 'keyup'].forEach(evt => {
        chatBox.addEventListener(evt, stopProp);
      });
    }

    const sendChatMessage = () => {
      if (!chatInput) return;
      const text = chatInput.value.trim();
      if (!text) return;

      chatInput.value = '';
      
      this.broadcastRouletteEvent('chat', {
        playerId: this.net.localPlayerId,
        playerName: this.rouletteLocalName || 'You',
        text: text
      });

      this.appendRouletteChatMessage('You', text, true, this.net.localPlayerId);
    };

    if (chatSendBtn) {
      chatSendBtn.onclick = () => sendChatMessage();
    }

    if (chatInput) {
      chatInput.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          sendChatMessage();
        }
      };
    }

    // Draggable feature implementation for Camera View UI & Table Chat UI using Pointer Events
    const makeDraggable = (elmnt, handle) => {
      if (!elmnt || !handle) return;
      let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;

      const onPointerDown = (e) => {
        // Exclude interactive elements
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
          return;
        }
        e.preventDefault();
        
        // Capture the pointer stream to this specific drag handle
        handle.setPointerCapture(e.pointerId);

        const rect = elmnt.getBoundingClientRect();
        const parentRect = elmnt.offsetParent ? elmnt.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
        
        elmnt.style.transform = 'none';
        elmnt.style.bottom = 'auto';
        elmnt.style.right = 'auto';
        elmnt.style.left = (rect.left - parentRect.left) + 'px';
        elmnt.style.top = (rect.top - parentRect.top) + 'px';

        pos3 = e.clientX;
        pos4 = e.clientY;

        handle.addEventListener('pointermove', onPointerMove);
        handle.addEventListener('pointerup', onPointerUp);
        handle.addEventListener('pointercancel', onPointerUp);
        handle.style.cursor = 'grabbing';
      };

      const onPointerMove = (e) => {
        pos1 = pos3 - e.clientX;
        pos2 = pos4 - e.clientY;
        pos3 = e.clientX;
        pos4 = e.clientY;
        elmnt.style.top = (elmnt.offsetTop - pos2) + "px";
        elmnt.style.left = (elmnt.offsetLeft - pos1) + "px";
      };

      const onPointerUp = (e) => {
        handle.releasePointerCapture(e.pointerId);
        handle.removeEventListener('pointermove', onPointerMove);
        handle.removeEventListener('pointerup', onPointerUp);
        handle.removeEventListener('pointercancel', onPointerUp);
        handle.style.cursor = 'grab';
      };

      handle.addEventListener('pointerdown', onPointerDown);
      handle.style.touchAction = 'none'; // Avoid browser scrolling gestures overriding drags on mobile
      handle.style.cursor = 'grab';
    };

    // Attach dragging to Camera seats wrapper
    const seatsWrapper = document.getElementById('roulette-multiplayer-seats-wrapper');
    const seatsHandle = document.getElementById('roulette-seats-drag-handle');
    if (seatsWrapper && seatsHandle) {
      makeDraggable(seatsWrapper, seatsHandle);
    }

    // Attach dragging to Chat Box
    const chatHeader = document.getElementById('roulette-chat-header');
    if (chatBox && chatHeader) {
      makeDraggable(chatBox, chatHeader);
    }
  }

  updateRouletteUI() {
    const rs = this.rouletteState;
    if (!rs) return;

    const credsVal = document.getElementById('roulette-credits-val');
    const payoutVal = document.getElementById('roulette-payout-val');
    const hitVal = document.getElementById('roulette-hit-val');
    const highVal = document.getElementById('roulette-highscore-val');

    if (credsVal) credsVal.textContent = rs.credits;
    if (payoutVal) payoutVal.textContent = rs.lastPayout > 0 ? `+${rs.lastPayout}` : "0";
    if (highVal) highVal.textContent = rs.highScore;

    if (hitVal) {
      if (rs.lastOutcomePocket !== null) {
        const ROULETTE_NUMBERS = [
          0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 
          24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
        ];
        const num = ROULETTE_NUMBERS[rs.lastOutcomePocket];
        let color = '#a7f3d0'; // Green 0
        if (num !== 0) {
          const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
          color = reds.includes(num) ? '#f87171' : '#94a3b8';
        }
        hitVal.style.color = color;
        hitVal.textContent = `${num}`;
      } else {
        hitVal.style.color = '#38bdf8';
        hitVal.textContent = rs.spinning ? 'ROLLING...' : '--';
      }
    }

    // Top Gameplay HUD: Last Dropped Ball Number
    const lastDropBadge = document.getElementById('roulette-last-drop-badge');
    if (lastDropBadge) {
      if (rs.lastDroppedNumber !== null && rs.lastDroppedNumber !== undefined) {
        const num = typeof rs.lastDroppedNumber === 'object' ? rs.lastDroppedNumber.num : rs.lastDroppedNumber;
        const color = this.getRouletteNumberColor(num);
        lastDropBadge.className = `roulette-ball-badge large ${color}`;
        lastDropBadge.textContent = `${num}`;
      } else {
        lastDropBadge.className = 'roulette-ball-badge large none';
        lastDropBadge.textContent = rs.spinning ? '...' : '--';
      }
    }

    // Top Gameplay HUD: Last 10 Results Strip
    const historyStrip = document.getElementById('roulette-last-10-strip');
    if (historyStrip) {
      if (!rs.last10Results || rs.last10Results.length === 0) {
        rs.last10Results = [32, 15, 19, 4, 21, 2, 25, 17, 34, 6];
      }
      historyStrip.innerHTML = '';
      const list = rs.last10Results.slice(0, 10);
      list.forEach((item, idx) => {
        const num = typeof item === 'object' ? item.num : item;
        const color = this.getRouletteNumberColor(num);
        const badge = document.createElement('div');
        badge.className = `roulette-ball-badge small ${color}`;
        badge.textContent = `${num}`;
        badge.title = `Result #${idx + 1}: ${num} (${color.toUpperCase()})`;
        historyStrip.appendChild(badge);
      });
    }

    // Update the spin button state and text based on server connectivity
    const spinBtn = document.getElementById('btn-roulette-spin');
    if (spinBtn) {
      if (rs.spinning) {
        spinBtn.disabled = true;
        spinBtn.textContent = '🎰 ROLLING...';
        spinBtn.style.opacity = '0.6';
        spinBtn.style.cursor = 'not-allowed';
      } else if (this.rouletteServerConnected) {
        spinBtn.disabled = true;
        spinBtn.textContent = '🔄 AUTOMATIC DRAW TIME';
        spinBtn.style.opacity = '0.75';
        spinBtn.style.cursor = 'not-allowed';
      } else {
        spinBtn.disabled = false;
        spinBtn.textContent = '🟢 SPIN & DROP BALL';
        spinBtn.style.opacity = '1.0';
        spinBtn.style.cursor = 'pointer';
      }
    }
  }

  joinRouletteMultiplayer(wantsCamera) {
    if (this.rouletteMultiplayerActive) return;

    this.rouletteMultiplayerActive = true;
    
    const defaultNames = ['Ares', 'Zeus', 'Hades', 'Poseidon', 'Apollo', 'Athena', 'Artemis', 'Hermes', 'Hera', 'Demeter'];
    this.rouletteLocalName = defaultNames[Math.floor(Math.random() * defaultNames.length)] + '_' + Math.floor(10 + Math.random() * 90);
    
    this.roulettePeers = new Map();
    this.rouletteParticipants = new Map();

    const joinSession = (stream = null) => {
      this.localStream = stream;
      this.updateRouletteMultiplayerSeatsUI();

      const netStatus = document.getElementById('roulette-net-status');
      if (netStatus) {
        netStatus.textContent = "Online Session";
        netStatus.style.color = "#10b981";
        netStatus.style.background = "rgba(16, 185, 129, 0.1)";
      }
      const btnJoin = document.getElementById('btn-roulette-join-public');
      const btnLeave = document.getElementById('btn-roulette-leave-public');
      if (btnJoin) btnJoin.style.display = 'none';
      if (btnLeave) btnLeave.style.display = 'block';

      // Show the Roulette Table Chat Box Overlay
      const chatBox = document.getElementById('roulette-chat-box');
      if (chatBox) chatBox.style.display = 'flex';

      this._netRouletteListeners = {
        'roulette:join': (data) => this.handleRemotePlayerJoined(data),
        'roulette:presence': (data) => this.handleRemotePlayerPresence(data),
        'roulette:signal': (data) => this.handleRemoteSignal(data),
        'roulette:bet': (data) => this.handleRemoteBet(data),
        'roulette:spin': (data) => this.handleRemoteSpin(data),
        'roulette:left': (data) => this.handleRemotePlayerLeft(data),
        'roulette:chat': (data) => this.handleRemoteChat(data)
      };

      for (const [evt, cb] of Object.entries(this._netRouletteListeners)) {
        this.net.on(evt, cb);
      }

      this.broadcastRouletteEvent('join', {
        playerId: this.net.localPlayerId,
        playerName: this.rouletteLocalName,
        hasVideo: !!stream,
        credits: this.rouletteState ? this.rouletteState.credits : 1000
      });

      this.log(`👥 Joined multiplayer table session as [${this.rouletteLocalName}].`, "success");
    };

    if (wantsCamera) {
      this.log("🎥 Requesting camera permissions for real-time video session...", "info");
      navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, frameRate: 15 },
        audio: true
      }).then(stream => {
        joinSession(stream);
      }).catch(err => {
        console.warn("Camera access denied or failed:", err);
        this.log("⚠️ Camera access denied or not available. Joining with avatar only.", "warning");
        joinSession(null);
      });
    } else {
      joinSession(null);
    }
  }

  leaveRouletteMultiplayer() {
    if (!this.rouletteMultiplayerActive) return;
    this.rouletteMultiplayerActive = false;
    
    this.broadcastRouletteEvent('left', { playerId: this.net.localPlayerId });

    if (this.roulettePeers) {
      for (const [peerId, pc] of this.roulettePeers.entries()) {
        pc.close();
      }
      this.roulettePeers.clear();
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
      this.localStream = null;
    }

    if (this._netRouletteListeners) {
      for (const [evt, cb] of Object.entries(this._netRouletteListeners)) {
        this.net.off(evt, cb);
      }
      this._netRouletteListeners = null;
    }

    this.rouletteParticipants = new Map();
    this.updateRouletteMultiplayerSeatsUI();
    
    const netStatus = document.getElementById('roulette-net-status');
    if (netStatus) {
      netStatus.textContent = "Single Player";
      netStatus.style.color = "#ef4444";
      netStatus.style.background = "rgba(239, 68, 68, 0.1)";
    }
    const btnJoin = document.getElementById('btn-roulette-join-public');
    const btnLeave = document.getElementById('btn-roulette-leave-public');
    if (btnJoin) btnJoin.style.display = 'block';
    if (btnLeave) btnLeave.style.display = 'none';

    const seatsWrapper = document.getElementById('roulette-multiplayer-seats-wrapper');
    if (seatsWrapper) seatsWrapper.style.display = 'none';
    const seatsContainer = document.getElementById('roulette-multiplayer-seats');
    if (seatsContainer) seatsContainer.style.display = 'none';

    // Hide the Roulette Table Chat Box Overlay and reset it
    const chatBox = document.getElementById('roulette-chat-box');
    if (chatBox) {
      chatBox.style.display = 'none';
      const messagesContainer = document.getElementById('roulette-chat-messages');
      if (messagesContainer) {
        messagesContainer.innerHTML = '<div style="color: #6ee7b7; font-style: italic; font-size: 10px; opacity: 0.85; margin-bottom: 4px;">Welcome to the multiplayer table! Chat is active.</div>';
      }
    }

    this.log("Disconnected from public table. Switched to single-player mode.", "info");
  }

  broadcastRouletteEvent(type, data) {
    if (this.net && this.net.activeTransport && this.net.activeTransport.connected) {
      this.net.activeTransport.send(`roulette:${type}`, data);
    }
  }

  handleRemoteChat(data) {
    if (!data || data.playerId === this.net.localPlayerId) return;
    this.appendRouletteChatMessage(data.playerName || 'Player', data.text, false, data.playerId);
  }

  appendRouletteChatMessage(senderName, text, isSelf = false, playerId = null) {
    const messagesContainer = document.getElementById('roulette-chat-messages');
    if (!messagesContainer) return;

    const messageEl = document.createElement('div');
    messageEl.style = "margin-bottom: 4px; line-height: 1.35; font-size: 11px;";

    let nameColor = "#10b981"; // Self color
    if (!isSelf && playerId) {
      const colFloat = this.getNetworkPlayerColor(playerId);
      nameColor = `rgb(${Math.round(colFloat[0]*255)}, ${Math.round(colFloat[1]*255)}, ${Math.round(colFloat[2]*255)})`;
    }

    const escapeHTML = (str) => {
      return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    };

    messageEl.innerHTML = `
      <span style="font-weight: bold; color: ${nameColor};">${senderName}:</span>
      <span style="color: #cbd5e1; word-break: break-all;">${escapeHTML(text)}</span>
    `;

    messagesContainer.appendChild(messageEl);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    if (!isSelf && this.synth) {
      this.synth.play('pickup');
    }
  }

  handleRemotePlayerJoined(data) {
    if (!data || data.playerId === this.net.localPlayerId) return;

    console.log(`[Multiplayer] Player joined: ${data.playerName} (${data.playerId})`);
    
    this.rouletteParticipants.set(data.playerId, {
      playerId: data.playerId,
      playerName: data.playerName,
      hasVideo: data.hasVideo,
      credits: data.credits || 1000,
      stream: null
    });

    this.broadcastRouletteEvent('presence', {
      playerId: this.net.localPlayerId,
      playerName: this.rouletteLocalName,
      hasVideo: !!this.localStream,
      credits: this.rouletteState ? this.rouletteState.credits : 1000
    });

    this.log(`👥 Player [${data.playerName}] joined the table.`, "info");

    this.initiatePeerConnection(data.playerId);
    this.updateRouletteMultiplayerSeatsUI();
  }

  handleRemotePlayerPresence(data) {
    if (!data || data.playerId === this.net.localPlayerId) return;

    console.log(`[Multiplayer] Received presence from: ${data.playerName} (${data.playerId})`);

    if (!this.rouletteParticipants.has(data.playerId)) {
      this.rouletteParticipants.set(data.playerId, {
        playerId: data.playerId,
        playerName: data.playerName,
        hasVideo: data.hasVideo,
        credits: data.credits || 1000,
        stream: null
      });

      this.log(`👥 Discovered player [${data.playerName}] at the table.`, "info");
    } else {
      const p = this.rouletteParticipants.get(data.playerId);
      p.credits = data.credits || p.credits;
    }

    this.initiatePeerConnection(data.playerId);
    this.updateRouletteMultiplayerSeatsUI();
  }

  handleRemotePlayerLeft(data) {
    if (!data || data.playerId === this.net.localPlayerId) return;

    const p = this.rouletteParticipants.get(data.playerId);
    if (p) {
      this.log(`👥 Player [${p.playerName}] left the table.`, "info");
      this.rouletteParticipants.delete(data.playerId);
    }

    const pc = this.roulettePeers.get(data.playerId);
    if (pc) {
      pc.close();
      this.roulettePeers.delete(data.playerId);
    }

    this.updateRouletteMultiplayerSeatsUI();
  }

  handleRemoteBet(data) {
    if (!data || data.ownerId === this.net.localPlayerId) return;
    this.spawnRemoteChip(data);

    const p = this.rouletteParticipants.get(data.ownerId);
    if (p) {
      p.credits = Math.max(0, (p.credits || 1000) - data.value);
      this.updateRouletteMultiplayerSeatsUI();
    }
  }

  handleRemoteSpin(data) {
    if (!data || !this.rouletteState) return;

    if (!this.rouletteState.spinning) {
      this.rouletteState.spinning = true;
      this.rouletteState.payoutHandled = false;
      this.rouletteState.lastOutcomePocket = null;
      this.rouletteState.trail = [];
      this.updateRouletteUI();

      if (this.synth) this.synth.play('teleport');
      this.log(`🎰 Roulette wheel spun deterministically by peer [${data.spunBy}]!`, "info");

      if (this.physicsWorker) {
        this.physicsWorker.postMessage({
          type: 'spinRoulette',
          startAngle: data.startAngle,
          initialTangentialSpeed: data.initialTangentialSpeed,
          wheelSpeed: data.wheelSpeed
        });
      }
    }
  }

  handleRemoteSignal(data) {
    if (!data || data.targetId !== this.net.localPlayerId) return;
    const remoteId = data.fromId;
    
    this.initiatePeerConnection(remoteId);
    const pc = this.roulettePeers.get(remoteId);
    if (!pc) return;

    try {
      if (data.type === 'offer') {
        console.log(`[WebRTC Mesh] Received offer from ${remoteId}`);
        pc.setRemoteDescription(new RTCSessionDescription(data.sdp))
          .then(() => pc.createAnswer())
          .then(answer => pc.setLocalDescription(answer))
          .then(() => {
            this.broadcastRouletteEvent('signal', {
              targetId: remoteId,
              fromId: this.net.localPlayerId,
              type: 'answer',
              sdp: pc.localDescription
            });
          }).catch(err => console.error("[WebRTC Mesh] Offer reply failed:", err));
      } else if (data.type === 'answer') {
        console.log(`[WebRTC Mesh] Received answer from ${remoteId}`);
        pc.setRemoteDescription(new RTCSessionDescription(data.sdp))
          .catch(err => console.error("[WebRTC Mesh] Set Answer failed:", err));
      } else if (data.type === 'candidate') {
        console.log(`[WebRTC Mesh] Received ICE candidate from ${remoteId}`);
        pc.addIceCandidate(new RTCIceCandidate(data.candidate))
          .catch(err => console.error("[WebRTC Mesh] Add ICE failed:", err));
      }
    } catch (err) {
      console.error(`[WebRTC Mesh] Signal error from ${remoteId}:`, err);
    }
  }

  initiatePeerConnection(remoteId) {
    if (!this.roulettePeers) this.roulettePeers = new Map();
    if (this.roulettePeers.has(remoteId)) return;

    console.log(`[WebRTC Mesh] Creating PeerConnection to: ${remoteId}`);

    const rtcConfig = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    };

    const pc = new RTCPeerConnection(rtcConfig);
    this.roulettePeers.set(remoteId, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        pc.addTrack(track, this.localStream);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.broadcastRouletteEvent('signal', {
          targetId: remoteId,
          fromId: this.net.localPlayerId,
          type: 'candidate',
          candidate: event.candidate
        });
      }
    };

    pc.onconnectionstatechange = () => {
      console.log(`[WebRTC Mesh] Connection state with ${remoteId}: ${pc.connectionState}`);
    };

    pc.ontrack = (event) => {
      console.log(`[WebRTC Mesh] Track received from remote ID: ${remoteId}`);
      const remoteStream = event.streams[0];
      this.setRemotePlayerStream(remoteId, remoteStream);
    };

    const isOfferer = this.net.localPlayerId < remoteId;
    if (isOfferer) {
      pc.onnegotiationneeded = async () => {
        try {
          console.log(`[WebRTC Mesh] Symmetrical rules: Local ID is smaller than ${remoteId}. Initiating negotiation Offer...`);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          this.broadcastRouletteEvent('signal', {
            targetId: remoteId,
            fromId: this.net.localPlayerId,
            type: 'offer',
            sdp: offer
          });
        } catch (err) {
          console.error(`[WebRTC Mesh] Offer generation failed to ${remoteId}:`, err);
        }
      };
    }
  }

  setRemotePlayerStream(remoteId, stream) {
    const p = this.rouletteParticipants.get(remoteId);
    if (p) {
      p.stream = stream;
      this.updateRouletteMultiplayerSeatsUI();
    }
  }

  updateRouletteMultiplayerSeatsUI() {
    const seatsWrapper = document.getElementById('roulette-multiplayer-seats-wrapper');
    const seatsContainer = document.getElementById('roulette-multiplayer-seats');
    if (!seatsContainer) return;

    if (!this.rouletteMultiplayerActive) {
      if (seatsWrapper) seatsWrapper.style.display = 'none';
      seatsContainer.style.display = 'none';
      return;
    }

    if (seatsWrapper) seatsWrapper.style.display = 'flex';
    seatsContainer.style.display = 'flex';
    seatsContainer.innerHTML = '';

    const localSeat = document.createElement('div');
    localSeat.className = 'roulette-seat';
    const localColor = '#10b981';
    const localCredits = this.rouletteState ? this.rouletteState.credits : 1000;
    
    localSeat.style = `pointer-events: auto; background: rgba(9, 21, 16, 0.85); border: 2px solid ${localColor}; border-radius: 12px; width: 130px; display: flex; flex-direction: column; align-items: center; padding: 6px; box-shadow: 0 4px 15px rgba(0,0,0,0.5); overflow: hidden; position: relative;`;
    
    if (this.localStream) {
      localSeat.innerHTML = `
        <div style="position: relative; width: 118px; height: 88px; background: #000; border-radius: 8px; overflow: hidden;">
          <video id="roulette-local-video" autoplay playsinline muted style="width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1);"></video>
          <div class="roulette-chips-indicator" style="position: absolute; bottom: 4px; right: 4px; background: rgba(16,185,129,0.95); padding: 2px 6px; border-radius: 10px; font-size: 10px; color: #fff; font-weight: bold; font-family: monospace; border: 1px solid rgba(255,255,255,0.2); text-shadow: 0 1px 1px #000;">$${localCredits}</div>
        </div>
        <span style="font-size: 11px; font-weight: bold; color: #6ee7b7; margin-top: 4px; text-shadow: 0 1px 2px #000; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">You (Cam)</span>
      `;
      seatsContainer.appendChild(localSeat);
      setTimeout(() => {
        const video = document.getElementById('roulette-local-video');
        if (video && this.localStream) {
          video.srcObject = this.localStream;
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

    if (this.rouletteParticipants) {
      for (const [id, p] of this.rouletteParticipants.entries()) {
        const remoteSeat = document.createElement('div');
        remoteSeat.className = 'roulette-seat';
        const pColorFloat = this.getNetworkPlayerColor(id);
        const pColorHex = `rgb(${Math.round(pColorFloat[0]*255)}, ${Math.round(pColorFloat[1]*255)}, ${Math.round(pColorFloat[2]*255)})`;
        const initials = p.playerName ? p.playerName.substr(0, 2).toUpperCase() : 'PN';

        remoteSeat.style = `pointer-events: auto; background: rgba(9, 21, 16, 0.85); border: 2px solid ${pColorHex}; border-radius: 12px; width: 130px; display: flex; flex-direction: column; align-items: center; padding: 6px; box-shadow: 0 4px 15px rgba(0,0,0,0.5); overflow: hidden; position: relative;`;

        if (p.hasVideo && p.stream) {
          const videoId = `roulette-video-${id}`;
          remoteSeat.innerHTML = `
            <div style="position: relative; width: 118px; height: 88px; background: #000; border-radius: 8px; overflow: hidden;">
              <video id="${videoId}" autoplay playsinline style="width: 100%; height: 100%; object-fit: cover;"></video>
              <div class="roulette-chips-indicator" style="position: absolute; bottom: 4px; right: 4px; background: rgba(16,185,129,0.95); padding: 2px 6px; border-radius: 10px; font-size: 10px; color: #fff; font-weight: bold; font-family: monospace; border: 1px solid rgba(255,255,255,0.2); text-shadow: 0 1px 1px #000;">$${p.credits || 1000}</div>
            </div>
            <span style="font-size: 11px; font-weight: bold; color: ${pColorHex}; margin-top: 4px; text-shadow: 0 1px 2px #000; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${p.playerName || 'Player'}</span>
          `;
          seatsContainer.appendChild(remoteSeat);
          setTimeout(() => {
            const v = document.getElementById(videoId);
            if (v && p.stream) {
              v.srcObject = p.stream;
            }
          }, 0);
        } else {
          remoteSeat.innerHTML = `
            <div style="position: relative; width: 118px; height: 88px; background: #1e293b; border-radius: 8px; display: flex; align-items: center; justify-content: center; border: 1px solid rgba(255,255,255,0.05);">
              <div style="width: 44px; height: 44px; border-radius: 50%; background: ${pColorHex}; color: #fff; font-weight: bold; font-size: 18px; display: flex; align-items: center; justify-content: center; border: 2px solid rgba(255,255,255,0.3); text-shadow: 0 1px 1px #000;">${initials}</div>
              <div class="roulette-chips-indicator" style="position: absolute; bottom: 4px; right: 4px; background: rgba(16,185,129,0.95); padding: 2px 6px; border-radius: 10px; font-size: 10px; color: #fff; font-weight: bold; font-family: monospace; border: 1px solid rgba(255,255,255,0.2); text-shadow: 0 1px 1px #000;">$${p.credits || 1000}</div>
            </div>
            <span style="font-size: 11px; font-weight: bold; color: ${pColorHex}; margin-top: 4px; text-shadow: 0 1px 2px #000; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${p.playerName || 'Player'}</span>
          `;
          seatsContainer.appendChild(remoteSeat);
        }
      }
    }
  }

  getNetworkPlayerColor(playerId) {
    if (!playerId || playerId === this.net.localPlayerId) return [0.95, 0.82, 0.35];
    const colors = [
      [0.23, 0.60, 0.96],
      [0.67, 0.32, 0.94],
      [1.00, 0.38, 0.10],
      [0.10, 0.74, 0.61],
      [0.91, 0.18, 0.45],
      [0.95, 0.77, 0.05]
    ];
    let hash = 0;
    for (let i = 0; i < playerId.length; i++) {
      hash += playerId.charCodeAt(i);
    }
    return colors[hash % colors.length];
  }

  spawnRemoteChip(payload) {
    const actor = this.rouletteActorsMap ? this.rouletteActorsMap.get(payload.actorId) : null;
    if (!actor) return;

    if (!this.rouletteChips) this.rouletteChips = [];
    const existingChips = this.rouletteChips.filter(c => c.actorId === actor.id);
    const stackZ = 0.012 + existingChips.length * 0.008;

    const chipColor = this.getChipColor(payload.value);
    const activeBox = actor.activeBox || actor.box;
    const targetX = activeBox.chipPos[0] + (Math.random() - 0.5) * 0.010;
    const targetY = activeBox.chipPos[1] + (Math.random() - 0.5) * 0.010;

    const ownerColor = this.getNetworkPlayerColor(payload.ownerId);

    const chip = {
      actorId: actor.id,
      actorName: actor.name,
      value: payload.value,
      pos: [targetX, targetY, 0.40 + Math.random() * 0.08],
      vel: [(Math.random() - 0.5) * 0.10, (Math.random() - 0.5) * 0.10, -0.22 - Math.random() * 0.14],
      rot: [Math.random() * 0.2, Math.random() * 0.2, Math.random() * Math.PI * 2],
      rotVel: [(Math.random() - 0.5) * 5.0, (Math.random() - 0.5) * 5.0, (Math.random() - 0.5) * 8.0],
      targetZ: stackZ,
      bounces: 0,
      settled: false,
      color: chipColor,
      ownerId: payload.ownerId,
      ownerColor: ownerColor,
      ownerName: payload.ownerName
    };
    this.rouletteChips.push(chip);

    if (this.synth) this.synth.play('pickup');
  }

  computeRoulettePayout(pocketIdx) {
    const rs = this.rouletteState;
    if (!rs) return;

    const ROULETTE_NUMBERS = [
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 
      24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
    ];
    const winningNum = ROULETTE_NUMBERS[pocketIdx];
    const color = this.getRouletteNumberColor(winningNum);

    rs.lastDroppedNumber = { num: winningNum, color: color };
    if (!rs.last10Results) rs.last10Results = [];
    rs.last10Results.unshift({ num: winningNum, color: color });
    if (rs.last10Results.length > 10) {
      rs.last10Results = rs.last10Results.slice(0, 10);
    }
    if (winningNum === 0) color = 'green';
    else {
      const reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
      if (reds.includes(winningNum)) color = 'red';
    }

    let localWon = 0;
    let localWinningChipsCount = 0;

    // 1. Evaluate chips placed on 3D table actors
    if (this.rouletteChips && this.rouletteChips.length > 0) {
      for (const chip of this.rouletteChips) {
        const actor = this.rouletteActorsMap ? this.rouletteActorsMap.get(chip.actorId) : null;
        if (actor && actor.numbers && actor.numbers.includes(winningNum)) {
          const winAmt = chip.value * (actor.payout + 1);
          chip.isWinner = true;

          const isLocal = !chip.ownerId || (this.net && chip.ownerId === this.net.localPlayerId);
          if (isLocal) {
            localWon += winAmt;
            localWinningChipsCount++;
          } else {
            // Update remote player credits in participant list
            const p = this.rouletteParticipants ? this.rouletteParticipants.get(chip.ownerId) : null;
            if (p) {
              p.credits = (p.credits || 1000) + winAmt;
            }
          }
        }
      }

      // Refresh dynamic player seats list in DOM
      this.updateRouletteMultiplayerSeatsUI();

      if (localWon > 0) {
        rs.credits += localWon;
        rs.lastPayout = localWon;
        if (this.synth) this.synth.play('health');
        this.log(`🎉 WINNER! Ball landed in slot ${winningNum} (${color.toUpperCase()})! ${localWinningChipsCount} winning chip(s) awarded $${localWon} credits!`, "success");
      } else {
        rs.lastPayout = 0;
        if (this.synth) this.synth.play('damage');
        this.log(`Round ended. Ball landed in slot ${winningNum} (${color.toUpperCase()}). No chips won. Better luck next spin!`, "info");
      }
      if (this.speechAnnouncer) {
        this.speechAnnouncer.announceRouletteOutcome(winningNum, color, localWon > 0, localWon);
      }
    } else {
      // 2. Legacy DOM UI evaluation
      let won = false;
      let multiplier = 0;

      if (rs.betType === 'red' && color === 'red') {
        won = true;
        multiplier = 2;
      } else if (rs.betType === 'black' && color === 'black') {
        won = true;
        multiplier = 2;
      } else if (rs.betType === 'even' && winningNum !== 0 && winningNum % 2 === 0) {
        won = true;
        multiplier = 2;
      } else if (rs.betType === 'odd' && winningNum !== 0 && winningNum % 2 !== 0) {
        won = true;
        multiplier = 2;
      } else if (rs.betType === 'zero' && winningNum === 0) {
        won = true;
        multiplier = 35;
      } else if (rs.betType === 'number' && rs.specificNumber !== 'none' && parseInt(rs.specificNumber) === winningNum) {
        won = true;
        multiplier = 36;
      }

      let payout = 0;
      if (won) {
        payout = rs.betAmount * multiplier;
        rs.credits += payout;
        rs.lastPayout = payout;
        if (this.synth) this.synth.play('health');
        this.log(`🎉 WINNER! Ball landed in slot ${winningNum} (${color.toUpperCase()}). Awarded ${payout} credits!`, "success");
      } else {
        rs.lastPayout = 0;
        if (this.synth) this.synth.play('damage');
        this.log(`Lost! Ball landed in slot ${winningNum} (${color.toUpperCase()}). Good luck next round!`, "info");
      }
      if (this.speechAnnouncer) {
        this.speechAnnouncer.announceRouletteOutcome(winningNum, color, won, payout);
      }
    }

    if (rs.credits > rs.highScore) {
      rs.highScore = rs.credits;
    }

    this.updateRouletteUI();

    if (this.rouletteMultiplayerActive) {
      this.broadcastRouletteEvent('presence', {
        playerId: this.net.localPlayerId,
        playerName: this.rouletteLocalName,
        hasVideo: !!this.localStream,
        credits: rs.credits
      });
    }
  }

  updateRoulettePhysics(dt) {
    if (this.physicsWorker && !this._physicsWorkerTickPending) {
      this._physicsWorkerTickPending = true;
      this.physicsWorker.postMessage({ type: 'tick', dt: dt });
    }
    this.updateRouletteChipsPhysics(dt);
  }

  render3DRoulette(progInfo, timestamp) {
    const gl = this.gl;
    const rs = this.rouletteState;
    if (!rs) return;

    this.setupDefaultSceneLighting(progInfo);

    // 1. Force completely opaque rendering pass: disable alpha blending, enable depth writing, and disable back-face culling to prevent see-through artifacts due to winding mismatch.
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);

    const sphereMesh = this.meshBuffers[0];
    const cubeMesh = this.meshBuffers[1];
    const torusMesh = this.meshBuffers[4];
    const quadMesh = this.meshBuffers[5];
    const ringMesh = this.meshBuffers[6];
    const diskMesh = this.meshBuffers[7];

    if (!sphereMesh || !cubeMesh || !torusMesh) return;

    const wheelX = -2.10;
    const wheelY = 0.0;
    const tableX = 2.50;
    const tableY = 0.0;
    const tableW = 4.46;
    const tableH = 1.86;

    // Helper: draw rotated cube with yaw angle rotZ (rigid rotation with scale)
    const drawRotatedCube = (px, py, pz, sx, sy, sz, rotZ, color, rough = 0.25, metal = 0.85, matType = 0, clearCoat = 0.1) => {
      gl.bindVertexArray(cubeMesh.vao);
      const c = Math.cos(rotZ), s = Math.sin(rotZ);
      // Column 0: X axis rotated and scaled by sx
      this.modelMatrix[0] = c * sx;
      this.modelMatrix[1] = s * sx;
      this.modelMatrix[2] = 0;
      this.modelMatrix[3] = 0;
      // Column 1: Y axis rotated and scaled by sy
      this.modelMatrix[4] = -s * sy;
      this.modelMatrix[5] = c * sy;
      this.modelMatrix[6] = 0;
      this.modelMatrix[7] = 0;
      // Column 2: Z axis scaled by sz
      this.modelMatrix[8] = 0;
      this.modelMatrix[9] = 0;
      this.modelMatrix[10] = sz;
      this.modelMatrix[11] = 0;
      // Column 3: Translation (px, py, pz)
      this.modelMatrix[12] = px;
      this.modelMatrix[13] = py;
      this.modelMatrix[14] = pz;
      this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawCube = (px, py, pz, sx, sy, sz, color, rough = 0.25, metal = 0.85, matType = 0, clearCoat = 0.1) => {
      drawRotatedCube(px, py, pz, sx, sy, sz, 0, color, rough, metal, matType, clearCoat);
    };

    const drawSphere = (px, py, pz, sx, sy, sz, color, rough = 0.15, metal = 0.95, matType = 0, rot = [0, 0, 0], clearCoat = 0.1) => {
      gl.bindVertexArray(sphereMesh.vao);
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
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
      gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // Helper: draw horizontal torus laying flat in X-Y plane (normal pointing up Z)
    const drawHorizontalTorus = (px, py, pz, sx, sy, sz, color, rough = 0.15, metal = 0.95, matType = 0, clearCoat = 0.1) => {
      gl.bindVertexArray(torusMesh.vao);
      this.modelMatrix[0] = sx;  this.modelMatrix[1] = 0;   this.modelMatrix[2] = 0;   this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0;   this.modelMatrix[5] = sy;  this.modelMatrix[6] = 0;   this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0;   this.modelMatrix[9] = 0;   this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
      gl.drawElements(gl.TRIANGLES, torusMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawDisk = (px, py, pz, sx, sy, sz, color, rough = 0.2, metal = 0.0, matType = 0, clearCoat = 0.1) => {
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
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
      gl.drawElements(gl.TRIANGLES, diskMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawRing = (px, py, pz, sx, sy, sz, color, rough = 0.2, metal = 0.0, matType = 0, clearCoat = 0.1) => {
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
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
      gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    if (progInfo.uUseTexMaps) gl.uniform1i(progInfo.uUseTexMaps, 0);
    if (progInfo.uLightDir) gl.uniform3fv(progInfo.uLightDir, [0.4, 0.6, 1.8]);
    if (progInfo.uLightColor) gl.uniform3fv(progInfo.uLightColor, [3.2, 3.0, 2.7]);
    if (progInfo.uFillLightDir) gl.uniform3fv(progInfo.uFillLightDir, [-0.4, -0.6, 1.2]);
    if (progInfo.uFillLightColor) gl.uniform3fv(progInfo.uFillLightColor, [1.0, 0.95, 0.90]);

    // 1. Draw luxury casino carpet floor
    if (quadMesh && this.casinoFloorTexture && this.rouletteFeltProg) {
      gl.useProgram(this.rouletteFeltProg.prog);
      gl.uniformMatrix4fv(this.rouletteFeltProg.uViewProj, false, this.viewProjMatrix);
      gl.uniform1i(this.rouletteFeltProg.uMirrorUv, 0);
      this.modelMatrix[0] = 16.0; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = 10.0; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = 1.0; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = 0; this.modelMatrix[13] = 0; this.modelMatrix[14] = -0.025; this.modelMatrix[15] = 1;
      gl.uniformMatrix4fv(this.rouletteFeltProg.uModel, false, this.modelMatrix);
      gl.uniform1f(this.rouletteFeltProg.uBrightness, 0.85);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.casinoFloorTexture);
      gl.uniform1i(this.rouletteFeltProg.uFeltTexture, 0);

      gl.bindVertexArray(quadMesh.vao);
      gl.drawElements(gl.TRIANGLES, quadMesh.indexCount, gl.UNSIGNED_SHORT, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);

      gl.useProgram(progInfo.prog);
      this.bindMaterialTextures(progInfo);
    } else if (quadMesh) {
      gl.bindVertexArray(quadMesh.vao);
      this.modelMatrix[0] = 16.0; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = 10.0; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = 1.0; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = 0; this.modelMatrix[13] = 0; this.modelMatrix[14] = -0.025; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, [0.05, 0.22, 0.12]);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.85);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 10);
      gl.drawElements(gl.TRIANGLES, quadMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // Retrieve dynamic entities from the Scene Graph
    const spindleEnt = this.sceneEntities ? this.sceneEntities.find(e => e.id === 0) : null;
    const wheelEnt = this.sceneEntities ? this.sceneEntities.find(e => e.id === 1) : null;
    const rimEnt = this.sceneEntities ? this.sceneEntities.find(e => e.id === 2) : null;
    const torusEnt = this.sceneEntities ? this.sceneEntities.find(e => e.id === 3) : null;

    // Resolve materials
    const spindleColor = spindleEnt ? spindleEnt.color : [0.96, 0.78, 0.30];
    const spindleRough = spindleEnt ? spindleEnt.roughness : 0.08;
    const spindleMetal = spindleEnt ? spindleEnt.metallic : 0.98;

    const wheelColor = wheelEnt ? wheelEnt.color : [0.32, 0.12, 0.06];
    const wheelRough = wheelEnt ? wheelEnt.roughness : 0.22;
    const wheelMetal = wheelEnt ? wheelEnt.metallic : 0.12;

    const rimColor = rimEnt ? rimEnt.color : [0.28, 0.10, 0.05];
    const rimRough = rimEnt ? rimEnt.roughness : 0.25;
    const rimMetal = rimEnt ? rimEnt.metallic : 0.08;

    const torusColor = torusEnt ? torusEnt.color : [0.04, 0.04, 0.05];
    const torusRough = torusEnt ? torusEnt.roughness : 0.03;
    const torusMetal = torusEnt ? torusEnt.metallic : 0.85;
    const torusMatKey = torusEnt ? torusEnt.materialKey : "obsidian";
    const torusMat = torusMatKey && FILAMENT_MATERIALS_CATALOG[torusMatKey];
    const torusMatType = torusMat ? torusMat.matTypeId : 0;

    // ==========================================
    // 2. BETTING TABLE SURFACE (SIDE-BY-SIDE)
    // ==========================================
    // 2a. Mahogany table wooden understructure / foundation beneath the felt
    drawRotatedCube(tableX, tableY, -0.012, tableW + 0.32, tableH + 0.32, 0.020, 0, rimColor, rimRough, rimMetal, 1);

    // 2b. Elevated padded mahogany leather armrest bumper rails around felt perimeter
    const bw = 0.12;
    drawRotatedCube(tableX, tableY + tableH * 0.5 + bw * 0.5, 0.014, tableW + bw * 2, bw, 0.024, 0, rimColor, 0.32, 0.05, 1);
    drawRotatedCube(tableX, tableY - tableH * 0.5 - bw * 0.5, 0.014, tableW + bw * 2, bw, 0.024, 0, rimColor, 0.32, 0.05, 1);
    drawRotatedCube(tableX - tableW * 0.5 - bw * 0.5, tableY, 0.014, bw, tableH, 0.024, 0, rimColor, 0.32, 0.05, 1);
    drawRotatedCube(tableX + tableW * 0.5 + bw * 0.5, tableY, 0.014, bw, tableH, 0.024, 0, rimColor, 0.32, 0.05, 1);

    // 2c. Inner gleaming 24k gold lip rails framing the playing field
    const lw = 0.016;
    drawRotatedCube(tableX, tableY + tableH * 0.5 + lw * 0.5, 0.008, tableW + lw * 2, lw, 0.012, 0, [0.96, 0.82, 0.35], 0.10, 0.96, 0);
    drawRotatedCube(tableX, tableY - tableH * 0.5 - lw * 0.5, 0.008, tableW + lw * 2, lw, 0.012, 0, [0.96, 0.82, 0.35], 0.10, 0.96, 0);
    drawRotatedCube(tableX - tableW * 0.5 - lw * 0.5, tableY, 0.008, lw, tableH, 0.012, 0, [0.96, 0.82, 0.35], 0.10, 0.96, 0);
    drawRotatedCube(tableX + tableW * 0.5 + lw * 0.5, tableY, 0.008, lw, tableH, 0.012, 0, [0.96, 0.82, 0.35], 0.10, 0.96, 0);

    // 2d. Textured betting felt plane (using dedicated pristine vibrant felt shader)
    if (quadMesh && this.rouletteTableTexture && this.rouletteFeltProg) {
      gl.useProgram(this.rouletteFeltProg.prog);
      gl.uniformMatrix4fv(this.rouletteFeltProg.uViewProj, false, this.viewProjMatrix);
      gl.uniform1i(this.rouletteFeltProg.uMirrorUv, 0);

      this.modelMatrix[0] = tableW; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = tableH; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = 1.0; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = tableX; this.modelMatrix[13] = tableY; this.modelMatrix[14] = 0.004; this.modelMatrix[15] = 1;
      gl.uniformMatrix4fv(this.rouletteFeltProg.uModel, false, this.modelMatrix);
      gl.uniform1f(this.rouletteFeltProg.uBrightness, 1.25);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.rouletteTableTexture);
      gl.uniform1i(this.rouletteFeltProg.uFeltTexture, 0);

      gl.bindVertexArray(quadMesh.vao);
      gl.drawElements(gl.TRIANGLES, quadMesh.indexCount, gl.UNSIGNED_SHORT, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);

      // Return back to main PBR program for rest of scene
      gl.useProgram(progInfo.prog);
      this.bindMaterialTextures(progInfo);
    }

    // ==========================================
    // 3. ROULETTE WHEEL ASSEMBLY (SIDE-BY-SIDE)
    // ==========================================
    // Outer mahogany housing cabinet base
    drawDisk(wheelX, wheelY, 0.002, 2.00, 2.00, 1.0, rimColor, rimRough, rimMetal, 1);

    // Ball track Torus (Polished Dark Obsidian with Ray Reflections)
    drawHorizontalTorus(wheelX, wheelY, 0.040, 1.46, 1.46, 0.16, torusColor, torusRough, torusMetal, torusMatType, 1.0);

    // Safety Ring Torus in 24k Gold
    drawHorizontalTorus(wheelX, wheelY, 0.076, 1.42, 1.42, 0.07, [0.96, 0.82, 0.36], 0.08, 0.98, 0);

    // Inner concave wood bowl slope
    drawDisk(wheelX, wheelY, 0.012, 1.40, 1.40, 1.0, rimColor, rimRough, rimMetal, 1);

    // 8 Brass Diamond Deflectors
    for (let k = 0; k < 8; k++) {
      const dAngle = k * (Math.PI / 4);
      drawRotatedCube(wheelX + 1.24 * Math.cos(dAngle), wheelY + 1.24 * Math.sin(dAngle), 0.054, 0.038, 0.038, 0.022, dAngle + 0.785, [0.96, 0.84, 0.36], 0.08, 0.98, 0);
    }

    // Central spinning wheel turntable disk
    const wheelAngle = rs.wheelAngle;
    if (diskMesh && this.rouletteWheelTexture && this.rouletteFeltProg) {
      gl.useProgram(this.rouletteFeltProg.prog);
      gl.uniformMatrix4fv(this.rouletteFeltProg.uViewProj, false, this.viewProjMatrix);
      gl.uniform1i(this.rouletteFeltProg.uMirrorUv, 1);

      const cW = Math.cos(wheelAngle), sW = Math.sin(wheelAngle);
      this.modelMatrix[0] = 1.05 * cW;  this.modelMatrix[1] = 1.05 * sW;  this.modelMatrix[2] = 0;   this.modelMatrix[3] = 0;
      this.modelMatrix[4] = -1.05 * sW; this.modelMatrix[5] = 1.05 * cW;  this.modelMatrix[6] = 0;   this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0;          this.modelMatrix[9] = 0;          this.modelMatrix[10] = 1.0; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = wheelX;    this.modelMatrix[13] = wheelY;    this.modelMatrix[14] = 0.024; this.modelMatrix[15] = 1;
      gl.uniformMatrix4fv(this.rouletteFeltProg.uModel, false, this.modelMatrix);
      gl.uniform1f(this.rouletteFeltProg.uBrightness, 1.25);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.rouletteWheelTexture);
      gl.uniform1i(this.rouletteFeltProg.uFeltTexture, 0);

      gl.bindVertexArray(diskMesh.vao);
      gl.drawElements(gl.TRIANGLES, diskMesh.indexCount, gl.UNSIGNED_SHORT, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);

      // Return back to main PBR program for rest of scene
      gl.useProgram(progInfo.prog);
      this.bindMaterialTextures(progInfo);
    } else if (diskMesh) {
      gl.bindVertexArray(diskMesh.vao);
      const cW = Math.cos(wheelAngle), sW = Math.sin(wheelAngle);
      this.modelMatrix[0] = 1.05 * cW;  this.modelMatrix[1] = 1.05 * sW;  this.modelMatrix[2] = 0;   this.modelMatrix[3] = 0;
      this.modelMatrix[4] = -1.05 * sW; this.modelMatrix[5] = 1.05 * cW;  this.modelMatrix[6] = 0;   this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0;          this.modelMatrix[9] = 0;          this.modelMatrix[10] = 1.0; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = wheelX;    this.modelMatrix[13] = wheelY;    this.modelMatrix[14] = 0.024; this.modelMatrix[15] = 1;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, wheelColor);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, wheelRough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, wheelMetal);
      gl.drawElements(gl.TRIANGLES, diskMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // =========================================================================
    // AAA RENDER PRINCIPLES: DRAW PER MATERIAL PASSES & LOD SPHERE OPTIMIZATION
    // Desktop: force quality (LOD0 high fidelity)
    // Mobile: max optimisation (LOD2 decimated 6x6 bands, 49 verts, 72 tris per sphere)
    // =========================================================================
    const holderSphereMesh = this.getSphereLOD(true);
    const heroSphereMesh = this.getSphereLOD(false);

    const ROULETTE_NUMBERS = [
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 
      24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
    ];
    const RED_NUMBERS_SET = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

    const pocketRadius = 0.581; // Align perfectly with the pocket track on the texture
    const pocketStep = (2 * Math.PI) / 37;

    // Group pockets by material to eliminate redundant GPU state & shader pipeline switching
    let greenPocket = null;
    const redPockets = [];
    const blackPockets = [];

    for (let i = 0; i < 37; i++) {
      const midAngle = wheelAngle - Math.PI * 0.5 + i * pocketStep;
      const fretAngle = midAngle - pocketStep * 0.5;
      const px = pocketRadius * Math.cos(midAngle);
      const py = pocketRadius * Math.sin(midAngle);
      const fretX = pocketRadius * Math.cos(fretAngle);
      const fretY = pocketRadius * Math.sin(fretAngle);
      const item = { i, midAngle, fretAngle, px, py, fretX, fretY };

      const num = ROULETTE_NUMBERS[i];
      if (num === 0) {
        greenPocket = item;
      } else if (RED_NUMBERS_SET.has(num)) {
        redPockets.push(item);
      } else {
        blackPockets.push(item);
      }
    }

    // Fast inline model and normal matrix upload
    const applyRotatedModel = (px, py, pz, sx, sy, sz, rotZ = 0) => {
      if (rotZ !== 0) {
        const c = Math.cos(rotZ), s = Math.sin(rotZ);
        this.modelMatrix[0] = c * sx;  this.modelMatrix[1] = s * sx;  this.modelMatrix[2] = 0;       this.modelMatrix[3] = 0;
        this.modelMatrix[4] = -s * sy; this.modelMatrix[5] = c * sy;  this.modelMatrix[6] = 0;       this.modelMatrix[7] = 0;
        this.modelMatrix[8] = 0;       this.modelMatrix[9] = 0;       this.modelMatrix[10] = sz;     this.modelMatrix[11] = 0;
        this.modelMatrix[12] = px;     this.modelMatrix[13] = py;     this.modelMatrix[14] = pz;     this.modelMatrix[15] = 1;
      } else {
        this.modelMatrix[0] = sx;  this.modelMatrix[1] = 0;   this.modelMatrix[2] = 0;   this.modelMatrix[3] = 0;
        this.modelMatrix[4] = 0;   this.modelMatrix[5] = sy;  this.modelMatrix[6] = 0;   this.modelMatrix[7] = 0;
        this.modelMatrix[8] = 0;   this.modelMatrix[9] = 0;   this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
        this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;
      }
      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
    };

    const bindMaterialParams = (color, rough = 0.25, metal = 0.85, matType = 0) => {
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
    };

    // -------------------------------------------------------------------------
    // PASS 1: 24k Polished Gold (Cube Mesh) - 37 Frets + 4 Spinner Cross Arms
    // -------------------------------------------------------------------------
    gl.bindVertexArray(cubeMesh.vao);
    bindMaterialParams([0.96, 0.82, 0.36], 0.08, 0.98, 0);

    // 37 Radial divider frets in gold
    for (let i = 0; i < 37; i++) {
      const fretAngle = wheelAngle - Math.PI * 0.5 + i * pocketStep - pocketStep * 0.5;
      applyRotatedModel(wheelX + pocketRadius * Math.cos(fretAngle), wheelY + pocketRadius * Math.sin(fretAngle), 0.028, 0.16, 0.012, 0.045, fretAngle);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // 4 Spinner arms (same gold material, same cube VAO!)
    for (let a = 0; a < 4; a++) {
      const armAng = wheelAngle + a * (Math.PI / 2);
      applyRotatedModel(wheelX + 0.08 * Math.cos(armAng), wheelY + 0.08 * Math.sin(armAng), 0.11, 0.135, 0.019, 0.019, armAng);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // -------------------------------------------------------------------------
    // PASS 2: Pocket Floor Cups (Cube Mesh - VAO remains bound!)
    // -------------------------------------------------------------------------
    // 2a. Green pocket floor (index 0)
    if (greenPocket) {
      bindMaterialParams([0.06, 0.75, 0.18], 0.25, 0.30, 0);
      applyRotatedModel(wheelX + greenPocket.px, wheelY + greenPocket.py, 0.024, 0.15, 0.092, 0.015, greenPocket.midAngle);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // 2b. Red pocket floors (18 pockets) - material uploaded once
    bindMaterialParams([0.85, 0.08, 0.08], 0.25, 0.30, 0);
    for (let j = 0; j < redPockets.length; j++) {
      const p = redPockets[j];
      applyRotatedModel(wheelX + p.px, wheelY + p.py, 0.024, 0.15, 0.092, 0.015, p.midAngle);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // 2c. Black pocket floors (18 pockets) - material uploaded once
    bindMaterialParams([0.03, 0.03, 0.03], 0.25, 0.30, 0);
    for (let j = 0; j < blackPockets.length; j++) {
      const p = blackPockets[j];
      applyRotatedModel(wheelX + p.px, wheelY + p.py, 0.024, 0.15, 0.092, 0.015, p.midAngle);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // -------------------------------------------------------------------------
    // PASS 3: 37 Pocket Indicator Spheres (Sphere Mesh with LOD)
    // Bound ONCE; uses decimated 6x6 mesh (LOD2) on mobile, high quality on desktop
    // -------------------------------------------------------------------------
    gl.bindVertexArray(holderSphereMesh.vao);

    // 3a. Green indicator sphere
    if (greenPocket) {
      bindMaterialParams([0.06, 0.75, 0.18], 0.06, 0.15, 0);
      applyRotatedModel(wheelX + greenPocket.px, wheelY + greenPocket.py, 0.028, 0.030, 0.030, 0.030);
      gl.drawElements(gl.TRIANGLES, holderSphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // 3b. Red indicator spheres (18 spheres)
    bindMaterialParams([0.85, 0.08, 0.08], 0.06, 0.15, 0);
    for (let j = 0; j < redPockets.length; j++) {
      const p = redPockets[j];
      applyRotatedModel(wheelX + p.px, wheelY + p.py, 0.028, 0.030, 0.030, 0.030);
      gl.drawElements(gl.TRIANGLES, holderSphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // 3c. Black indicator spheres (18 spheres)
    bindMaterialParams([0.03, 0.03, 0.03], 0.06, 0.15, 0);
    for (let j = 0; j < blackPockets.length; j++) {
      const p = blackPockets[j];
      applyRotatedModel(wheelX + p.px, wheelY + p.py, 0.028, 0.030, 0.030, 0.030);
      gl.drawElements(gl.TRIANGLES, holderSphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // -------------------------------------------------------------------------
    // PASS 4: Central Turret & 4-Arm Tip Gold Spheres
    // -------------------------------------------------------------------------
    gl.bindVertexArray(heroSphereMesh.vao);
    bindMaterialParams(spindleColor, spindleRough, spindleMetal, 0);

    applyRotatedModel(wheelX, wheelY, 0.035, 0.27, 0.27, 0.08);
    gl.drawElements(gl.TRIANGLES, heroSphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);

    applyRotatedModel(wheelX, wheelY, 0.075, 0.088, 0.088, 0.12);
    gl.drawElements(gl.TRIANGLES, heroSphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);

    applyRotatedModel(wheelX, wheelY, 0.13, 0.047, 0.047, 0.047);
    gl.drawElements(gl.TRIANGLES, heroSphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);

    for (let a = 0; a < 4; a++) {
      const armAng = wheelAngle + a * (Math.PI / 2);
      applyRotatedModel(wheelX + 0.15 * Math.cos(armAng), wheelY + 0.15 * Math.sin(armAng), 0.11, 0.024, 0.024, 0.024);
      gl.drawElements(gl.TRIANGLES, heroSphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // -------------------------------------------------------------------------
    // PASS 5: Physical Rolling Ivory Ball (No glowing trails, strong opaque solid)
    // -------------------------------------------------------------------------
    const b = rs.ball;
    if (b) {
      const ballScale = 0.854; // Aligns ball perfectly with pocket track (0.581 / 0.68)
      const rx = b.pos[0] * ballScale;
      const ry = b.pos[1] * ballScale;

      // Draw standard solid PBR ivory sphere (matType = 0, no glowing core pulse, clearCoat = 1.0)
      drawSphere(wheelX + rx, wheelY + ry, b.pos[2], 0.047, 0.047, 0.047, [0.97, 0.97, 0.95], 0.10, 0.01, 0, b.rot || [0, 0, 0], 1.0);
    }

    // ==========================================
    // 4. 3D CHIPS PASS (WITH STACKING & BOUNCES)
    // ==========================================
    if (this.rouletteChips && this.rouletteChips.length > 0) {
      for (const chip of this.rouletteChips) {
        const px = chip.pos[0];
        const py = chip.pos[1];
        const pz = chip.pos[2];

        // Soft ambient contact shadow under chip on felt
        drawDisk(px, py, 0.0048, 0.046, 0.046, 1.0, [0.02, 0.06, 0.03], 0.98, 0.0);

        if (chip.isWinner) {
          // Golden halo highlight under winning chip
          drawDisk(px, py, pz - 0.001, 0.052, 0.052, 1.0, [1.0, 0.90, 0.20], 0.1, 0.9);
        }

        // Draw player color ring indicator under remote players' chips
        if (chip.ownerColor && chip.ownerId && chip.ownerId !== this.net.localPlayerId) {
          drawDisk(px, py, pz - 0.0005, 0.046, 0.046, 1.0, chip.ownerColor, 0.2, 0.8);
        }

        // Chip main top & bottom disks
        drawDisk(px, py, pz + 0.0038, 0.038, 0.038, 1.0, chip.color, 0.22, 0.05);
        drawDisk(px, py, pz - 0.0038, 0.038, 0.038, 1.0, chip.color, 0.22, 0.05);

        // Chip outer thick rim with metallic sheen (tinted to player color or standard silver)
        const rimColor = chip.ownerColor || [0.94, 0.94, 0.96];
        drawHorizontalTorus(px, py, pz, 0.035, 0.035, 0.0075, rimColor, 0.16, 0.75, 0);

        // Chip central stamped gold/player crest seal
        const crestColor = chip.ownerColor || [0.95, 0.82, 0.35];
        drawDisk(px, py, pz + 0.0042, 0.022, 0.022, 1.0, crestColor, 0.12, 0.92);
      }
    }

    // ==========================================
    // 5. TRANSPARENT BETTING ACTORS OVERLAY PASS
    // ==========================================
    if (this.rouletteActorProg && this.rouletteActors && quadMesh) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);

      const actP = this.rouletteActorProg;
      gl.useProgram(actP.prog);
      gl.uniformMatrix4fv(actP.uViewProj, false, this.viewProjMatrix);
      gl.bindVertexArray(quadMesh.vao);

      const hoveredActor = this._hoveredRouletteActor;

      for (const actor of this.rouletteActors) {
        const isHovered = hoveredActor && hoveredActor.id === actor.id;
        const hasBets = (actor.betTotal || 0) > 0;

        // ONLY render visual overlay for actors currently hovered or with placed bets
        // Non-hovered actors are NEVER drawn, allowing the high-resolution felt texture to show with pure clarity
        if (!isHovered && !hasBets) {
          continue;
        }

        let color = [1.0, 0.90, 0.30];
        let alpha = 0.36;
        let borderWidth = 0.055;
        let borderColor = [1.0, 1.0, 0.70];

        if (isHovered) {
          if (actor.type === 'split') {
            color = [0.20, 0.92, 0.45]; // vibrant emerald green for split bets
            borderColor = [0.95, 1.0, 0.95];
          } else if (actor.type === 'corner' || actor.type === 'sixline') {
            color = [0.98, 0.72, 0.15]; // gold amber
            borderColor = [1.0, 0.96, 0.75];
          } else if (actor.type === 'street') {
            color = [0.25, 0.82, 1.0]; // celestial blue
            borderColor = [1.0, 1.0, 1.0];
          } else if (actor.type === 'outside') {
            color = [0.20, 0.88, 0.60]; // bright casino mint
            borderColor = [1.0, 1.0, 0.80];
          } else {
            color = [1.0, 0.88, 0.25]; // radiant gold highlight for single numbers / zero
            borderColor = [1.0, 1.0, 0.85];
          }
          alpha = 0.45;
          borderWidth = 0.065;
        } else if (hasBets) {
          color = [1.0, 0.82, 0.20]; // warm gold rim on bet actors
          alpha = 0.22;
          borderWidth = 0.045;
          borderColor = [1.0, 0.92, 0.40];
        }

        const w = actor.box.maxX - actor.box.minX;
        const h = actor.box.maxY - actor.box.minY;
        const cx = (actor.box.minX + actor.box.maxX) * 0.5;
        const cy = (actor.box.minY + actor.box.maxY) * 0.5;

        this.modelMatrix[0] = w; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
        this.modelMatrix[4] = 0; this.modelMatrix[5] = h; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
        this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = 1.0; this.modelMatrix[11] = 0;
        this.modelMatrix[12] = cx; this.modelMatrix[13] = cy; this.modelMatrix[14] = 0.005; this.modelMatrix[15] = 1;

        gl.uniformMatrix4fv(actP.uModel, false, this.modelMatrix);
        gl.uniform3fv(actP.uColor, color);
        gl.uniform1f(actP.uAlpha, alpha);
        gl.uniform1f(actP.uBorderWidth, borderWidth);
        gl.uniform3fv(actP.uBorderColor, borderColor);
        gl.drawElements(gl.TRIANGLES, quadMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }

      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.useProgram(progInfo.prog);
    }

    // Restore back-face culling if active globally
    if (this.state.cullFace) {
      gl.enable(gl.CULL_FACE);
    }
  }
}

export function registerRouletteDemo(target) {
  return registerExtension(target, RouletteDemoExtension);
}
