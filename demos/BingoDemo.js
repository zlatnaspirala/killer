import { killer } from "../src/index.js";
import { registerExtension } from './registerExtension.js';

export class BingoDemoExtension {
  activateDemo({ camSelect } = {}) {
    if (camSelect) camSelect.value = '0';
    this.initBingoDemo();
  }

  updateDemo(dt) {
    this.updateBingoPhysics(dt);
  }

  renderDemoScene(progInfo, timestamp) {
    this.render3DBingo(progInfo, timestamp);
  }

  disposeDemo() {
    if (this.bingoState?.autoDrawTimer) clearInterval(this.bingoState.autoDrawTimer);
    this.bingoState = null;
    for (const id of ['bingo-overlay', 'bingo-banner', 'bingo-controls-panel', 'bingo-mobile-fab', 'bingo-desktop-show-btn']) {
      const element = document.getElementById(id);
      if (element) element.style.display = 'none';
    }
  }

  initBingoDemo() {
    const isMobile = this.isMobileDevice();
    this.state.cameraMode = 0;
    this.state.camRadius = isMobile ? 6.8 : 5.2;
    this.state.camPitch = 0.32;
    this.state.camYaw = 0.22;
    this.state.camTarget[0] = 0.0;
    this.state.camTarget[1] = 1.15;
    this.state.camTarget[2] = 0.0;

    // Hide Plinko and Roulette panels
    const plinkoOverlay = document.getElementById('plinko-overlay');
    if (plinkoOverlay) plinkoOverlay.style.display = 'none';
    const plinkoBanner = document.getElementById('plinko-banner');
    if (plinkoBanner) plinkoBanner.style.display = 'none';
    const rOverlay = document.getElementById('roulette-overlay');
    if (rOverlay) rOverlay.style.display = 'none';
    const rBanner = document.getElementById('roulette-banner');
    if (rBanner) rBanner.style.display = 'none';

    // Show Bingo UI
    const bingoOverlay = document.getElementById('bingo-overlay');
    if (bingoOverlay) bingoOverlay.style.display = 'flex';
    const bingoBanner = document.getElementById('bingo-banner');
    if (bingoBanner) bingoBanner.style.display = 'flex';
    const bingoControls = document.getElementById('bingo-controls-panel');
    if (bingoControls) bingoControls.style.display = 'block';

    const CATEGORY_COLORS = {
      B: [0.08, 0.62, 0.98], // Electric Cyan / Blue (1-15)
      I: [0.92, 0.18, 0.22], // Vivid Crimson Red (16-30)
      N: [0.95, 0.95, 0.98], // Polished Silver-White (31-45)
      G: [0.12, 0.82, 0.38], // Vibrant Emerald Green (46-60)
      O: [0.98, 0.58, 0.12]  // Warm Amber Gold (61-75)
    };

    const CALLER_PHRASES = {
      1: "Kelly's Eye", 2: "One Little Duck", 3: "Cup of Tea", 4: "Knock at the Door",
      5: "Man Alive", 7: "Lucky Seven", 11: "Legs Eleven", 12: "One Dozen",
      13: "Unlucky for Some", 15: "Young and Keen", 16: "Sweet Sixteen", 21: "Key of the Door",
      22: "Two Little Ducks", 30: "Dirty Gertie", 33: "All the Threes", 44: "Droopy Drawers",
      45: "Halfway There", 50: "Half a Century", 55: "Snakes Alive", 66: "Clickety Click",
      69: "Either Way Up", 75: "Strive and Strive"
    };

    this.bingoState = {
      active: true,
      isSpinning: true,
      drumAngle: 0.0,
      drumAngularVelocity: 2.8,
      drumTargetVelocity: 2.8,
      drumRadius: 0.88,
      drumLength: 1.30,
      drumCenter: [0.0, 1.25, 0.0],
      gravity: [0.0, -7.5, 0.0],
      restitution: 0.72,
      friction: 0.35,

      balls: [],
      drawnBalls: [],
      currentDrawnBall: null,
      isDrawing: false,
      exitProgress: 0.0,
      autoDraw: false,
      autoDrawInterval: 3500,
      autoDrawTimer: null,
      autoDaub: true,
      soundEnabled: true,
      hasWon: false,
      winPattern: "",
      winningCells: [],
      callerPhrases: CALLER_PHRASES,
      categoryColors: CATEGORY_COLORS,

      playerCard: {
        grid: Array(5).fill(null).map(() => Array(5).fill(0)),
        daubed: Array(5).fill(null).map(() => Array(5).fill(false))
      }
    };

    // Populate the 75 classic numbered balls with physics cascade intro
    const bs = this.bingoState;
    const cats = ['B', 'I', 'N', 'G', 'O'];
    for (let i = 1; i <= 75; i++) {
      const catIdx = Math.floor((i - 1) / 15);
      const cat = cats[catIdx];
      // Physics cascade intro: balls enter in a dynamic tumbling cascade inside the spinning drum
      const x = -bs.drumLength * 0.38 + Math.random() * (bs.drumLength * 0.76);
      const y = bs.drumCenter[1] + 0.12 + (i % 8) * 0.045 + Math.random() * 0.06;
      const z = (Math.random() - 0.5) * 0.28;

      bs.balls.push({
        num: i,
        category: cat,
        color: CATEGORY_COLORS[cat],
        pos: [x, y, z],
        vel: [(Math.random() - 0.5) * 0.5, -0.8 - Math.random() * 0.9, (Math.random() - 0.5) * 0.5],
        rot: [Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI],
        angVel: [(Math.random() - 0.5) * 6.0, (Math.random() - 0.5) * 6.0, (Math.random() - 0.5) * 6.0],
        radius: 0.072,
        isDrawn: false,
        isExiting: false,
        exitProgress: 0.0
      });
    }

    this.generateBingoCard();
    this.setupBingoUI();
    this.updateBingoUI();
    this.updateSceneEntitiesForActiveDemo();
    this.log("Demo 13 Initialized: 3D Diamond-Drum Physics Bingo loaded with 75 tumbling spheres!", "success");
  }

  generateBingoCard() {
    const bs = this.bingoState;
    if (!bs) return;

    bs.hasWon = false;
    bs.winPattern = "";
    bs.winningCells = [];

    // Columns: B (1-15), I (16-30), N (31-45), G (46-60), O (61-75)
    for (let col = 0; col < 5; col++) {
      const pool = [];
      const start = col * 15 + 1;
      for (let n = start; n < start + 15; n++) pool.push(n);
      // Shuffle pool
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }

      for (let row = 0; row < 5; row++) {
        if (col === 2 && row === 2) {
          bs.playerCard.grid[row][col] = 0; // FREE space
          bs.playerCard.daubed[row][col] = true;
        } else {
          bs.playerCard.grid[row][col] = pool[row];
          bs.playerCard.daubed[row][col] = false;
        }
      }
    }
  }

  daubBingoCard(num) {
    const bs = this.bingoState;
    if (!bs) return false;

    let daubedAny = false;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (bs.playerCard.grid[r][c] === num) {
          bs.playerCard.daubed[r][c] = true;
          daubedAny = true;
        }
      }
    }
    if (daubedAny) {
      this.checkBingoWin();
    }
    return daubedAny;
  }

  checkBingoWin() {
    const bs = this.bingoState;
    if (!bs || bs.hasWon) return;

    const grid = bs.playerCard.daubed;
    let won = false;
    let pattern = "";
    let winCells = [];

    // 1. Horizontal Rows
    for (let r = 0; r < 5; r++) {
      if (grid[r].every(v => v)) {
        won = true;
        pattern = `Horizontal Row ${r + 1}`;
        winCells = [ [r,0], [r,1], [r,2], [r,3], [r,4] ];
        break;
      }
    }

    // 2. Vertical Columns
    if (!won) {
      const colLetters = ['B', 'I', 'N', 'G', 'O'];
      for (let c = 0; c < 5; c++) {
        if (grid.every(row => row[c])) {
          won = true;
          pattern = `Vertical Column ${colLetters[c]}`;
          winCells = [ [0,c], [1,c], [2,c], [3,c], [4,c] ];
          break;
        }
      }
    }

    // 3. Diagonals
    if (!won) {
      if ([0,1,2,3,4].every(i => grid[i][i])) {
        won = true;
        pattern = "Diagonal Line (Top-Left to Bottom-Right)";
        winCells = [ [0,0], [1,1], [2,2], [3,3], [4,4] ];
      } else if ([0,1,2,3,4].every(i => grid[i][4 - i])) {
        won = true;
        pattern = "Diagonal Line (Top-Right to Bottom-Left)";
        winCells = [ [0,4], [1,3], [2,2], [3,1], [4,0] ];
      }
    }

    // 4. Four Corners
    if (!won && grid[0][0] && grid[0][4] && grid[4][0] && grid[4][4]) {
      won = true;
      pattern = "Four Corners";
      winCells = [ [0,0], [0,4], [4,0], [4,4] ];
    }

    if (won) {
      bs.hasWon = true;
      bs.winPattern = pattern;
      bs.winningCells = winCells;
      this.playBingoSound('win');
      this.log(`🎉 BINGO! Player won with ${pattern}!`, "success");

      const banner = document.getElementById('bingo-banner');
      if (banner) {
        banner.innerHTML = `<span>🏆 <b>B-I-N-G-O! WINNER!</b> &bull; ${pattern} &bull; Congratulations!</span>`;
        banner.classList.add('bingo-win-highlight');
      }
    }
  }

  drawBingoBall() {
    const bs = this.bingoState;
    if (!bs || bs.isDrawing) return;

    const available = bs.balls.filter(b => !b.isDrawn && !b.isExiting);
    if (available.length === 0) {
      this.log("All 75 Bingo balls have been drawn!", "info");
      return;
    }

    bs.isDrawing = true;
    // Pick random available ball
    const pick = available[Math.floor(Math.random() * available.length)];
    pick.isExiting = true;
    pick.exitProgress = 0.0;
    bs.currentDrawnBall = pick;
    bs.drawnBalls.push(pick.num);

    this.playBingoSound('draw');
    this.log(`Drawn Ball: ${pick.category}-${pick.num} (${bs.callerPhrases[pick.num] || 'Called!'})`, "cpp");
    if (this.speechAnnouncer) {
      this.speechAnnouncer.announceBingoDraw(pick.num, pick.category, bs.callerPhrases[pick.num]);
    }

    if (bs.autoDaub) {
      this.daubBingoCard(pick.num);
    }
    this.updateBingoUI();
  }

  resetBingoRound() {
    const bs = this.bingoState;
    if (!bs) return;

    if (bs.autoDrawTimer) {
      clearInterval(bs.autoDrawTimer);
      bs.autoDrawTimer = null;
      bs.autoDraw = false;
    }

    bs.drawnBalls = [];
    bs.currentDrawnBall = null;
    bs.isDrawing = false;
    bs.hasWon = false;
    bs.winPattern = "";
    bs.winningCells = [];

    // Return balls to drum with physics cascade intro
    bs.balls.forEach((b, i) => {
      b.isDrawn = false;
      b.isExiting = false;
      b.exitProgress = 0.0;
      b.radius = 0.072;
      b.pos[0] = -bs.drumLength * 0.38 + Math.random() * (bs.drumLength * 0.76);
      b.pos[1] = bs.drumCenter[1] + 0.12 + (i % 8) * 0.045 + Math.random() * 0.06;
      b.pos[2] = (Math.random() - 0.5) * 0.28;
      b.vel = [(Math.random() - 0.5) * 0.5, -0.8 - Math.random() * 0.9, (Math.random() - 0.5) * 0.5];
      b.angVel = [(Math.random() - 0.5) * 6.0, (Math.random() - 0.5) * 6.0, (Math.random() - 0.5) * 6.0];
    });

    this.generateBingoCard();
    this.updateBingoUI();
    this.log("Bingo game reset. Fresh card generated and all 75 balls returned to diamond drum!", "success");
  }

  playBingoSound(type) {
    const bs = this.bingoState;
    if (!bs || !bs.soundEnabled) return;

    try {
      if (!this._audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this._audioCtx = new AudioCtx();
      }
      if (!this._audioCtx || this._audioCtx.state === 'suspended') {
        this._audioCtx?.resume?.();
      }
      const ctx = this._audioCtx;
      if (!ctx) return;

      const now = ctx.currentTime;
      if (type === 'tumble') {
        // Fast subtle plastic rattle click
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320 + Math.random() * 240, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.035);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.04);
      } else if (type === 'draw') {
        // Bell chime tone: C5 & E5
        [523.25, 659.25].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.08);
          gain.gain.setValueAtTime(0.12, now + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.08);
          osc.stop(now + idx * 0.08 + 0.5);
        });
      } else if (type === 'win') {
        // Triumphant BINGO fanfare: C5 -> E5 -> G5 -> C6
        [523.25, 659.25, 783.99, 1046.50].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + idx * 0.12);
          gain.gain.setValueAtTime(0.18, now + idx * 0.12);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.6);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.12);
          osc.stop(now + idx * 0.12 + 0.65);
        });
      }
    } catch(err) {}
  }

  setupBingoUI() {
    if (this._bingoUIInitialized) return;
    this._bingoUIInitialized = true;

    const bs = this.bingoState;
    if (!bs) return;

    // Viewport Overlay Isolation
    const overlay = document.getElementById('bingo-overlay');
    if (overlay && !overlay._eventsIsolated) {
      overlay._eventsIsolated = true;
      const stop = (e) => e.stopPropagation();
      overlay.addEventListener('wheel', stop, { passive: true });
    }

    // Toggle overlay visibility buttons (minimize / restore / close)
    const btnClose = document.getElementById('btn-bingo-close') || document.getElementById('bingo-btn-minimize');
    const fab = document.getElementById('bingo-mobile-fab');
    const desktopShowBtn = document.getElementById('bingo-desktop-show-btn');
    const bannerToggleBtn = document.getElementById('bingo-banner-toggle-card-btn');

    const minimizeOverlay = (e) => {
      if (e) {
        e.stopPropagation();
        e.preventDefault();
      }
      if (overlay) {
        overlay.classList.add('minimized');
        overlay.classList.add('mobile-minimized');
        overlay.style.display = 'none';
      }
      if (fab) fab.style.display = 'flex';
      if (desktopShowBtn) desktopShowBtn.style.display = 'block';
    };

    const restoreOverlay = (e) => {
      if (e) {
        e.stopPropagation();
        e.preventDefault();
      }
      if (overlay) {
        overlay.classList.remove('minimized');
        overlay.classList.remove('mobile-minimized');
        overlay.style.display = 'flex';
      }
      if (fab) fab.style.display = 'none';
      if (desktopShowBtn) desktopShowBtn.style.display = 'none';
    };

    if (btnClose) {
      btnClose.onclick = minimizeOverlay;
    }
    if (fab) fab.onclick = restoreOverlay;
    if (desktopShowBtn) desktopShowBtn.onclick = restoreOverlay;

    if (bannerToggleBtn) {
      bannerToggleBtn.onclick = (e) => {
        if (e) {
          e.stopPropagation();
          e.preventDefault();
        }
        if (overlay && (overlay.style.display === 'none' || overlay.classList.contains('minimized') || overlay.classList.contains('mobile-minimized'))) {
          restoreOverlay(e);
        } else {
          minimizeOverlay(e);
        }
      };
    }

    // Viewport Action Buttons
    const btnSpin = document.getElementById('btn-bingo-spin') || document.getElementById('bingo-btn-spin');
    if (btnSpin) {
      btnSpin.onclick = (e) => {
        if (e) {
          e.stopPropagation();
          e.preventDefault();
        }
        if (!bs.isSpinning) bs.isSpinning = true;
        this.drawBingoBall();
      };
    }

    const btnAuto = document.getElementById('btn-bingo-autodraw') || document.getElementById('bingo-btn-autodraw');
    const handleAutoToggle = (e) => {
      if (e) {
        e.stopPropagation();
        e.preventDefault();
      }
      bs.autoDraw = !bs.autoDraw;
      if (bs.autoDraw) {
        if (btnAuto) {
          btnAuto.classList.add('active');
          btnAuto.innerHTML = '<span>⏹ STOP AUTO</span>';
          btnAuto.style.background = '#dc2626';
        }
        const tabBtn = document.getElementById('tab-btn-bingo-autodraw');
        if (tabBtn) {
          tabBtn.textContent = '⏹ Stop Auto-Draw';
          tabBtn.style.background = '#dc2626';
        }
        bs.autoDrawTimer = setInterval(() => {
          if (!bs.hasWon && bs.drawnBalls.length < 75) {
            this.drawBingoBall();
          } else {
            handleAutoToggle();
          }
        }, bs.autoDrawInterval);
      } else {
        if (btnAuto) {
          btnAuto.classList.remove('active');
          btnAuto.innerHTML = '<span>⚡ AUTO DRAW</span>';
          btnAuto.style.background = '';
        }
        const tabBtn = document.getElementById('tab-btn-bingo-autodraw');
        if (tabBtn) {
          tabBtn.textContent = '⚡ Auto Draw: OFF';
          tabBtn.style.background = '';
        }
        if (bs.autoDrawTimer) {
          clearInterval(bs.autoDrawTimer);
          bs.autoDrawTimer = null;
        }
      }
    };
    if (btnAuto) btnAuto.onclick = handleAutoToggle;

    const btnNewCard = document.getElementById('btn-bingo-newcard') || document.getElementById('bingo-btn-newcard');
    if (btnNewCard) {
      btnNewCard.onclick = (e) => {
        if (e) {
          e.stopPropagation();
          e.preventDefault();
        }
        this.generateBingoCard();
        this.updateBingoUI();
        this.log("Generated fresh 5×5 Bingo card!", "info");
      };
    }

    const btnReset = document.getElementById('btn-bingo-reset') || document.getElementById('bingo-btn-reset');
    if (btnReset) {
      btnReset.onclick = (e) => {
        if (e) {
          e.stopPropagation();
          e.preventDefault();
        }
        this.resetBingoRound();
      };
    }

    // Controls & Demos Tab UI Controls
    const tabBtnSpin = document.getElementById('tab-btn-bingo-spin');
    if (tabBtnSpin) {
      tabBtnSpin.onclick = (e) => {
        if (e) {
          e.stopPropagation();
          e.preventDefault();
        }
        if (!bs.isSpinning) bs.isSpinning = true;
        this.drawBingoBall();
      };
    }

    const tabBtnAuto = document.getElementById('tab-btn-bingo-autodraw');
    if (tabBtnAuto) tabBtnAuto.onclick = handleAutoToggle;

    const tabBtnNewCard = document.getElementById('tab-btn-bingo-newcard');
    if (tabBtnNewCard) {
      tabBtnNewCard.onclick = (e) => {
        if (e) {
          e.stopPropagation();
          e.preventDefault();
        }
        this.generateBingoCard();
        this.updateBingoUI();
        this.log("Generated fresh 5×5 Bingo card!", "info");
      };
    }

    const tabBtnReset = document.getElementById('tab-btn-bingo-reset');
    if (tabBtnReset) {
      tabBtnReset.onclick = (e) => {
        if (e) {
          e.stopPropagation();
          e.preventDefault();
        }
        this.resetBingoRound();
      };
    }

    // Speed Slider
    const speedSlider = document.getElementById('tab-bingo-speed-slider');
    const speedVal = document.getElementById('tab-bingo-speed-val');
    if (speedSlider) {
      speedSlider.oninput = (e) => {
        const val = parseFloat(e.target.value);
        bs.drumTargetVelocity = val;
        if (speedVal) speedVal.textContent = val.toFixed(1) + " rad/s";
      };
    }

    // Auto-Daub Checkbox
    const chkAutoDaub = document.getElementById('tab-chk-bingo-autodaub');
    if (chkAutoDaub) {
      chkAutoDaub.checked = bs.autoDaub;
      chkAutoDaub.onchange = (e) => {
        bs.autoDaub = e.target.checked;
      };
    }

    // Sound Checkbox
    const chkAudio = document.getElementById('tab-chk-bingo-audio');
    if (chkAudio) {
      chkAudio.checked = bs.soundEnabled;
      chkAudio.onchange = (e) => {
        bs.soundEnabled = e.target.checked;
      };
    }
  }

  updateBingoUI() {
    const bs = this.bingoState;
    if (!bs) return;

    // 1. Update Caller Display (Active Drawn Ball)
    const callBallEl = document.getElementById('bingo-drawn-ball') || document.getElementById('bingo-current-ball');
    const callLetterEl = document.getElementById('bingo-drawn-letter') || document.getElementById('bingo-caller-letter');
    const callNumEl = document.getElementById('bingo-drawn-number') || document.getElementById('bingo-caller-num');
    const callPhraseEl = document.getElementById('bingo-drawn-text') || document.getElementById('bingo-caller-phrase');
    const curBall = bs.currentDrawnBall;

    if (curBall) {
      if (callLetterEl) callLetterEl.textContent = curBall.category;
      if (callNumEl) callNumEl.textContent = curBall.num;
      if (callPhraseEl) callPhraseEl.textContent = bs.callerPhrases[curBall.num] || `${curBall.category}-${curBall.num}!`;
      if (callBallEl) {
        callBallEl.className = `bingo-big-ball ball-cat-${curBall.category}`;
      }
    } else {
      if (callLetterEl) callLetterEl.textContent = "--";
      if (callNumEl) callNumEl.textContent = "--";
      if (callPhraseEl) callPhraseEl.textContent = "Press Spin Drum to Draw!";
      if (callBallEl) callBallEl.className = 'bingo-big-ball ball-cat-none';
    }

    // 2. Update Banner HUD
    const bannerBallEl = document.getElementById('bingo-banner-ball');
    const bannerTextEl = document.getElementById('bingo-banner-text');
    const bannerWinEl = document.getElementById('bingo-banner-win');
    const cardWinEl = document.getElementById('bingo-win-badge');

    if (bannerBallEl) {
      if (curBall) {
        bannerBallEl.textContent = `${curBall.category}${curBall.num}`;
        bannerBallEl.className = `bingo-mini-ball ball-cat-${curBall.category}`;
      } else {
        bannerBallEl.textContent = "--";
        bannerBallEl.className = 'bingo-mini-ball ball-cat-none';
      }
    }
    if (bannerTextEl) {
      if (curBall) {
        bannerTextEl.textContent = `${curBall.category}-${curBall.num} (${bs.callerPhrases[curBall.num] || 'Called'})`;
      } else {
        bannerTextEl.textContent = "Ready to Spin";
      }
    }

    if (bannerWinEl) bannerWinEl.style.display = bs.hasWon ? 'inline-block' : 'none';
    if (cardWinEl) cardWinEl.style.display = bs.hasWon ? 'inline-block' : 'none';

    // 3. Update Recent 5 Balls Strip
    const recentStrip = document.getElementById('bingo-history-strip') || document.getElementById('bingo-recent-strip');
    if (recentStrip) {
      recentStrip.innerHTML = '';
      const recent = bs.drawnBalls.slice(-5).reverse();
      recent.forEach(num => {
        const catIdx = Math.floor((num - 1) / 15);
        const cat = ['B', 'I', 'N', 'G', 'O'][catIdx];
        const mini = document.createElement('div');
        mini.className = `bingo-mini-ball ball-cat-${cat}`;
        mini.textContent = `${num}`;
        mini.title = `${cat}-${num}`;
        recentStrip.appendChild(mini);
      });
      if (recent.length === 0) {
        recentStrip.innerHTML = '<span style="font-size:10px; color:#64748b; font-style:italic;">None drawn yet</span>';
      }
    }

    // 4. Update Player 5x5 Bingo Card Grid
    const cardGrid = document.getElementById('bingo-card-grid');
    if (cardGrid) {
      cardGrid.innerHTML = '';

      // Column Headers: B, I, N, G, O
      const colHeaders = [
        { letter: 'B', color: '#0284c7' },
        { letter: 'I', color: '#dc2626' },
        { letter: 'N', color: '#64748b' },
        { letter: 'G', color: '#16a34a' },
        { letter: 'O', color: '#ea580c' }
      ];
      colHeaders.forEach(ch => {
        const hdr = document.createElement('div');
        hdr.className = 'bingo-col-header';
        hdr.style.background = ch.color;
        hdr.textContent = ch.letter;
        cardGrid.appendChild(hdr);
      });

      // 5 Rows x 5 Columns
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          const num = bs.playerCard.grid[r][c];
          const isDaubed = bs.playerCard.daubed[r][c];
          const isFree = (r === 2 && c === 2);
          const isWinning = bs.winningCells.some(([wr, wc]) => wr === r && wc === c);

          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className = 'bingo-cell';
          if (isDaubed) cell.classList.add('daubed');
          if (isFree) {
            cell.classList.add('free-cell');
            cell.innerHTML = '★<br><span style="font-size:8px;">FREE</span>';
          } else {
            cell.textContent = num;
          }
          if (isWinning) cell.classList.add('winning');

          cell.onclick = (e) => {
            if (e) {
              e.stopPropagation();
              e.preventDefault();
            }
            if (!isDaubed && (bs.drawnBalls.includes(num) || isFree)) {
              bs.playerCard.daubed[r][c] = true;
              this.playBingoSound('tumble');
              this.checkBingoWin();
              this.updateBingoUI();
            }
          };
          cardGrid.appendChild(cell);
        }
      }
    }

    // 5. Update Master 75-Ball Board in Sidebar Tab
    const tabDrawnCount = document.getElementById('tab-bingo-drawn-count');
    if (tabDrawnCount) tabDrawnCount.textContent = `Drawn: ${bs.drawnBalls.length} / 75`;

    const tabMasterBoard = document.getElementById('tab-bingo-master-board');
    if (tabMasterBoard) {
      tabMasterBoard.innerHTML = '';
      const catData = [
        { letter: 'B', start: 1, end: 15, bg: '#0284c7' },
        { letter: 'I', start: 16, end: 30, bg: '#dc2626' },
        { letter: 'N', start: 31, end: 45, bg: '#64748b' },
        { letter: 'G', start: 46, end: 60, bg: '#16a34a' },
        { letter: 'O', start: 61, end: 75, bg: '#ea580c' }
      ];
      catData.forEach(cat => {
        const row = document.createElement('div');
        row.className = 'bingo-master-row';

        const tag = document.createElement('div');
        tag.className = 'bingo-master-tag';
        tag.style.background = cat.bg;
        tag.textContent = cat.letter;
        row.appendChild(tag);

        const grid = document.createElement('div');
        grid.className = 'bingo-master-grid';
        for (let i = cat.start; i <= cat.end; i++) {
          const numEl = document.createElement('div');
          numEl.className = `bingo-master-num ${bs.drawnBalls.includes(i) ? 'active' : ''}`;
          numEl.textContent = i;
          grid.appendChild(numEl);
        }
        row.appendChild(grid);
        tabMasterBoard.appendChild(row);
      });
    }
  }

  updateBingoPhysics(dt) {
    const bs = this.bingoState;
    if (!bs) return;

    const safeDt = Math.min(dt, 0.033);

    // 1. Drum Rotation Kinematics
    if (bs.isSpinning) {
      bs.drumAngularVelocity += (bs.drumTargetVelocity - bs.drumAngularVelocity) * 3.0 * safeDt;
      bs.drumAngle += bs.drumAngularVelocity * safeDt;
      bs.drumAngle = bs.drumAngle % (2 * Math.PI);
    }

    const cosA = Math.cos(bs.drumAngle);
    const sinA = Math.sin(bs.drumAngle);

    // Diamond Rhombus has 4 facet planes in local coordinates:
    // (0, 1/sqrt(2), 1/sqrt(2)), (0, 1/sqrt(2), -1/sqrt(2)), (0, -1/sqrt(2), 1/sqrt(2)), (0, -1/sqrt(2), -1/sqrt(2))
    const invSqrt2 = 0.70710678;
    const localNormals = [
      [0.0, invSqrt2, invSqrt2],
      [0.0, invSqrt2, -invSqrt2],
      [0.0, -invSqrt2, invSqrt2],
      [0.0, -invSqrt2, -invSqrt2]
    ];

    const worldNormals = localNormals.map(([nx, ny, nz]) => {
      const wy = ny * cosA - nz * sinA;
      const wz = ny * sinA + nz * cosA;
      return [0.0, wy, wz];
    });

    const diamondFacetDist = bs.drumRadius * invSqrt2; // Perpendicular distance to flat diamond facet
    const halfLen = bs.drumLength * 0.5;
    const cy = bs.drumCenter[1];
    const cz = bs.drumCenter[2];

    let tumbleImpactCount = 0;

    // 2. Update Ball Kinematics & Collisions
    for (let i = 0; i < bs.balls.length; i++) {
      const b = bs.balls[i];

      // Ball Chute Delivery Animation
      if (b.isExiting) {
        b.exitProgress += safeDt * 1.5;
        if (b.exitProgress >= 1.0) {
          b.exitProgress = 1.0;
          b.isExiting = false;
          b.isDrawn = true;
          bs.isDrawing = false;
          this.checkBingoWin();
        }
        // Smooth spline glide from drum gate to caller cup
        const t = b.exitProgress;
        b.pos[0] = halfLen + 0.15 + t * 0.28;
        b.pos[1] = (cy - 0.10) - t * 0.70;
        b.pos[2] = 0.12 + Math.sin(t * Math.PI) * 0.24 + t * 0.10;
        continue;
      }

      if (b.isDrawn) {
        // Rests in the velvet-lined caller cup
        b.pos[0] = 0.95;
        b.pos[1] = 0.48;
        b.pos[2] = 0.35;
        continue;
      }

      // Gravity Integration
      b.vel[0] += bs.gravity[0] * safeDt;
      b.vel[1] += bs.gravity[1] * safeDt;
      b.vel[2] += bs.gravity[2] * safeDt;

      // Position Euler Step
      b.pos[0] += b.vel[0] * safeDt;
      b.pos[1] += b.vel[1] * safeDt;
      b.pos[2] += b.vel[2] * safeDt;

      // Relative to drum center
      const ry = b.pos[1] - cy;
      const rz = b.pos[2] - cz;

      // Collision with the 4 rotating diamond facets
      for (let w = 0; w < 4; w++) {
        const n = worldNormals[w];
        const dist = ry * n[1] + rz * n[2];

        if (dist + b.radius > diamondFacetDist) {
          const penetration = (dist + b.radius) - diamondFacetDist;
          b.pos[1] -= n[1] * penetration;
          b.pos[2] -= n[2] * penetration;

          // Tangential wall velocity from drum rotation around X axis:
          // v = omega x r => ( -omega * rz, omega * ry )
          const vWallY = -bs.drumAngularVelocity * rz;
          const vWallZ = bs.drumAngularVelocity * ry;

          const vRelY = b.vel[1] - vWallY;
          const vRelZ = b.vel[2] - vWallZ;
          const normalVel = vRelY * n[1] + vRelZ * n[2];

          if (normalVel > 0) {
            const vnY = n[1] * normalVel;
            const vnZ = n[2] * normalVel;
            const vtY = vRelY - vnY;
            const vtZ = vRelZ - vnZ;

            const frictionDecay = Math.max(0.0, 1.0 - bs.friction * safeDt * 25.0);
            b.vel[1] = vWallY - vnY * bs.restitution + vtY * frictionDecay;
            b.vel[2] = vWallZ - vnZ * bs.restitution + vtZ * frictionDecay;

            if (normalVel > 0.8) tumbleImpactCount++;
          }
        }
      }

      // Collision with End Caps (X Axis limits)
      if (b.pos[0] - b.radius < -halfLen + 0.05) {
        b.pos[0] = -halfLen + 0.05 + b.radius;
        if (b.vel[0] < 0) b.vel[0] = -b.vel[0] * bs.restitution;
      } else if (b.pos[0] + b.radius > halfLen - 0.05) {
        b.pos[0] = halfLen - 0.05 - b.radius;
        if (b.vel[0] > 0) b.vel[0] = -b.vel[0] * bs.restitution;
      }

      // Safety Radial Boundary Clamp (Keep balls strictly inside diamond cage perimeter)
      const distFromCenter = Math.hypot(ry, rz);
      const maxRadius = bs.drumRadius * 0.88;
      if (distFromCenter + b.radius > maxRadius) {
        const scale = (maxRadius - b.radius) / (distFromCenter || 1.0);
        b.pos[1] = cy + ry * scale;
        b.pos[2] = cz + rz * scale;
        const radNy = ry / (distFromCenter || 1.0);
        const radNz = rz / (distFromCenter || 1.0);
        const radVel = b.vel[1] * radNy + b.vel[2] * radNz;
        if (radVel > 0) {
          b.vel[1] -= (1.0 + bs.restitution) * radVel * radNy;
          b.vel[2] -= (1.0 + bs.restitution) * radVel * radNz;
        }
      }

      // Internal Lifter Baffles (2 scoops mounted to opposite vertices k=0 and k=2)
      // They lift balls smoothly up and drop them into a tumbling cascade
      [0, 2].forEach(k => {
        const apexAngle = bs.drumAngle + k * (Math.PI * 0.5);
        const scoopY = cy + (bs.drumRadius * 0.55) * Math.cos(apexAngle);
        const scoopZ = cz + (bs.drumRadius * 0.55) * Math.sin(apexAngle);
        const sDist = Math.hypot(b.pos[1] - scoopY, b.pos[2] - scoopZ);
        if (sDist < b.radius * 2.4) {
          const omega = bs.drumAngularVelocity;
          b.vel[1] += Math.abs(omega) * 0.95;
          b.vel[2] += omega * 0.55;
          tumbleImpactCount++;
        }
      });

      // Ball rotational tumble
      b.rot[0] += b.angVel[0] * safeDt;
      b.rot[1] += b.angVel[1] * safeDt;
      b.rot[2] += b.angVel[2] * safeDt;
    }

    // 3. Ball-to-Ball Collisions (Elastic impulses)
    const active = bs.balls.filter(b => !b.isDrawn && !b.isExiting);
    for (let i = 0; i < active.length; i++) {
      const bi = active[i];
      for (let j = i + 1; j < active.length; j++) {
        const bj = active[j];

        const dx = bj.pos[0] - bi.pos[0];
        const dy = bj.pos[1] - bi.pos[1];
        const dz = bj.pos[2] - bi.pos[2];
        const distSq = dx * dx + dy * dy + dz * dz;
        const minDist = bi.radius + bj.radius;

        if (distSq < minDist * minDist && distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          const overlap = 0.5 * (minDist - dist);

          bi.pos[0] -= nx * overlap;
          bi.pos[1] -= ny * overlap;
          bi.pos[2] -= nz * overlap;

          bj.pos[0] += nx * overlap;
          bj.pos[1] += ny * overlap;
          bj.pos[2] += nz * overlap;

          const vRelX = bj.vel[0] - bi.vel[0];
          const vRelY = bj.vel[1] - bi.vel[1];
          const vRelZ = bj.vel[2] - bi.vel[2];
          const sepVel = vRelX * nx + vRelY * ny + vRelZ * nz;

          if (sepVel < 0) {
            const impulse = -(1.0 + bs.restitution) * sepVel * 0.5;
            bi.vel[0] -= nx * impulse;
            bi.vel[1] -= ny * impulse;
            bi.vel[2] -= nz * impulse;

            bj.vel[0] += nx * impulse;
            bj.vel[1] += ny * impulse;
            bj.vel[2] += nz * impulse;
          }
        }
      }
    }

    if (tumbleImpactCount > 2 && Math.random() < 0.12) {
      this.playBingoSound('tumble');
    }
  }

  render3DBingo(progInfo, timestamp) {
    const gl = this.gl;
    const bs = this.bingoState;
    if (!bs) return;

    this.setupDefaultSceneLighting(progInfo);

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

    if (!sphereMesh || !cubeMesh) return;

    if (progInfo.uUseTexMaps) gl.uniform1i(progInfo.uUseTexMaps, 0);

    // Helper: draw simple aligned cube with full PBR uniforms & normal matrix
    const drawCube = (px, py, pz, sx, sy, sz, color, rough = 0.25, metal = 0.85, matType = 0) => {
      gl.bindVertexArray(cubeMesh.vao);
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0;  this.modelMatrix[2] = 0;  this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0;  this.modelMatrix[5] = sy; this.modelMatrix[6] = 0;  this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0;  this.modelMatrix[9] = 0;  this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;

      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.1);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // Helper: draw cube rotated around X axis with full PBR uniforms & normal matrix
    const drawRotatedCubeX = (px, py, pz, sx, sy, sz, rotX, color, rough = 0.20, metal = 0.90) => {
      gl.bindVertexArray(cubeMesh.vao);
      const c = Math.cos(rotX), s = Math.sin(rotX);
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0;      this.modelMatrix[2] = 0;     this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0;  this.modelMatrix[5] = sy * c; this.modelMatrix[6] = sy * s; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0;  this.modelMatrix[9] = -sz * s; this.modelMatrix[10] = sz * c; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py;   this.modelMatrix[14] = pz;   this.modelMatrix[15] = 1;

      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.1);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // Helper: draw sphere with full PBR uniforms & normal matrix
    const drawSphere = (px, py, pz, sx, sy, sz, color, rough = 0.08, metal = 0.15, clearCoat = 0.6) => {
      gl.bindVertexArray(sphereMesh.vao);
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0;  this.modelMatrix[2] = 0;  this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0;  this.modelMatrix[5] = sy; this.modelMatrix[6] = 0;  this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0;  this.modelMatrix[9] = 0;  this.modelMatrix[10] = sz; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;

      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // Helper: draw disk oriented in YZ plane (facing along X axis)
    const drawDiskX = (px, py, pz, radius, color, rough = 0.20, metal = 0.90) => {
      if (!diskMesh) return;
      gl.bindVertexArray(diskMesh.vao);
      this.modelMatrix[0] = 0; this.modelMatrix[1] = 0; this.modelMatrix[2] = -radius; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = radius; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = radius; this.modelMatrix[9] = 0; this.modelMatrix[10] = 0; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;

      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.1);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      gl.drawElements(gl.TRIANGLES, diskMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // Helper: draw ring oriented in YZ plane (facing along X axis)
    const drawRingX = (px, py, pz, radius, color, rough = 0.15, metal = 0.95) => {
      if (!ringMesh) return;
      gl.bindVertexArray(ringMesh.vao);
      this.modelMatrix[0] = 0; this.modelMatrix[1] = 0; this.modelMatrix[2] = -radius; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = radius; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = radius; this.modelMatrix[9] = 0; this.modelMatrix[10] = 0; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;

      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.2);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // 1. Table Platform (Rich Dark Mahogany with Polished Gold Trim & Legs)
    drawCube(0.0, 0.08, 0.0, 3.4, 0.16, 2.2, [0.22, 0.08, 0.03], 0.26, 0.08); // Mahogany Table Top
    drawCube(0.0, 0.17, 0.0, 3.44, 0.02, 2.24, [0.96, 0.80, 0.32], 0.12, 0.96); // Polished 24k Gold Beveled Trim
    // 4 Turned Brass Table Legs
    [[-1.5, -0.85], [1.5, -0.85], [-1.5, 0.85], [1.5, 0.85]].forEach(([lx, lz]) => {
      drawCube(lx, -0.22, lz, 0.10, 0.44, 0.10, [0.88, 0.72, 0.25], 0.22, 0.92);
      drawSphere(lx, -0.01, lz, 0.08, 0.04, 0.08, [0.95, 0.82, 0.35], 0.15, 0.95);
    });

    // 2. Twin A-Frame Support Stands (Antique Cast Bronze / Iron)
    const cy = bs.drumCenter[1];
    const cz = bs.drumCenter[2];
    [-0.75, 0.75].forEach(x => {
      // Upright angled legs
      drawCube(x, 0.68, -0.24, 0.10, 1.20, 0.08, [0.18, 0.15, 0.14], 0.32, 0.78);
      drawCube(x, 0.68, 0.24, 0.10, 1.20, 0.08, [0.18, 0.15, 0.14], 0.32, 0.78);
      // Horizontal cross-tie brace
      drawCube(x, 0.34, 0.0, 0.09, 0.06, 0.48, [0.18, 0.15, 0.14], 0.32, 0.78);
      // Polished brass pillow-block bearing housing
      drawCube(x, cy, cz, 0.18, 0.18, 0.18, [0.95, 0.78, 0.30], 0.14, 0.96);
      drawSphere(x, cy, cz, 0.11, 0.11, 0.11, [0.98, 0.82, 0.35], 0.10, 0.98);
    });

    // 3. Central Solid Brass Axle Shaft
    drawCube(0.0, cy, cz, 1.86, 0.05, 0.05, [0.95, 0.76, 0.28], 0.12, 0.96);

    // Left hand-crank flywheel and rotating handle
    const crankAngle = bs.drumAngle;
    const crankRadius = 0.20;
    drawDiskX(-0.84, cy, cz, 0.18, [0.92, 0.74, 0.26], 0.18, 0.95);
    drawRingX(-0.835, cy, cz, 0.18, [0.98, 0.82, 0.32], 0.12, 0.98);
    const armY = cy + Math.sin(crankAngle) * (crankRadius * 0.5);
    const armZ = cz + Math.cos(crankAngle) * (crankRadius * 0.5);
    const handleY = cy + Math.sin(crankAngle) * crankRadius;
    const handleZ = cz + Math.cos(crankAngle) * crankRadius;
    drawCube(-0.86, armY, armZ, 0.035, crankRadius, 0.035, [0.95, 0.78, 0.30], 0.15, 0.95);
    drawSphere(-0.90, handleY, handleZ, 0.045, 0.045, 0.08, [0.24, 0.09, 0.04], 0.25, 0.10); // Wooden handle

    // 4. Diamond-Shaped Tumbling Drum Assembly
    const theta = bs.drumAngle;
    const R = bs.drumRadius;
    const L = bs.drumLength;
    const halfL = L * 0.5;

    // 4 Apexes of the rotating diamond drum in YZ space:
    const apexes = [];
    for (let k = 0; k < 4; k++) {
      const a = theta + k * (Math.PI * 0.5);
      apexes.push({
        y: cy + R * Math.cos(a),
        z: cz + R * Math.sin(a)
      });
    }

    // 4 Longitudinal Corner Rails in polished 24k gold
    for (let k = 0; k < 4; k++) {
      const p = apexes[k];
      drawCube(0.0, p.y, p.z, L, 0.045, 0.045, [0.98, 0.82, 0.35], 0.12, 0.98);
    }

    // 3 Diamond Perimeter Frames (Left: x = -halfL, Middle: x = 0, Right: x = halfL)
    [-halfL, 0.0, halfL].forEach(x => {
      for (let k = 0; k < 4; k++) {
        const p1 = apexes[k];
        const p2 = apexes[(k + 1) % 4];
        const mx = x;
        const my = (p1.y + p2.y) * 0.5;
        const mz = (p1.z + p2.z) * 0.5;
        const ang = Math.atan2(p2.z - p1.z, p2.y - p1.y);
        const len = Math.hypot(p2.y - p1.y, p2.z - p1.z);
        drawRotatedCubeX(mx, my, mz, 0.038, len, 0.038, -ang, [0.96, 0.78, 0.32], 0.14, 0.96);
      }
    });

    // End-Cap Golden Rings and Radial Spokes connecting axle to apexes
    [-halfL, halfL].forEach(x => {
      drawRingX(x, cy, cz, R * 0.72, [0.95, 0.78, 0.32], 0.15, 0.96);
      for (let k = 0; k < 4; k++) {
        const p = apexes[k];
        const sy = (cy + p.y) * 0.5;
        const sz = (cz + p.z) * 0.5;
        const ang = Math.atan2(p.z - cz, p.y - cy);
        drawRotatedCubeX(x, sy, sz, 0.024, R, 0.024, -ang, [0.95, 0.76, 0.28], 0.16, 0.95);
      }
    });

    // Transparent Wire Cage Struts (24 fine brass wire slats forming the see-through cage)
    for (let w = 0; w < 24; w++) {
      const frac = w / 24.0;
      const k = Math.floor(frac * 4);
      const sub = (frac * 4) % 1.0;
      const p1 = apexes[k];
      const p2 = apexes[(k + 1) % 4];
      const wy = p1.y + (p2.y - p1.y) * sub;
      const wz = p1.z + (p2.z - p1.z) * sub;
      drawCube(0.0, wy, wz, L - 0.03, 0.012, 0.012, [0.90, 0.76, 0.36], 0.18, 0.94);
    }

    // 2 Internal Lifting Baffles (Paddles inside diamond drum scooping balls up)
    [0, 2].forEach(k => {
      const p = apexes[k];
      const my = cy + (p.y - cy) * 0.65;
      const mz = cz + (p.z - cz) * 0.65;
      const ang = Math.atan2(p.z - cz, p.y - cy);
      drawRotatedCubeX(0.0, my, mz, L - 0.08, 0.24, 0.022, -ang, [0.95, 0.76, 0.30], 0.16, 0.96);
    });

    // 5. Ball Extraction Funnel & Curved Delivery Chute
    const chuteStart = [halfL + 0.06, cy - 0.05, cz + 0.15];
    const chuteEnd = [0.95, 0.45, 0.35];

    // Chute hopper funnel at drum side
    drawCube(halfL + 0.08, cy - 0.06, cz + 0.15, 0.14, 0.15, 0.15, [0.95, 0.78, 0.32], 0.14, 0.96);

    // Chute double rail segments descending gracefully
    for (let s = 0; s <= 12; s++) {
      const t = s / 12.0;
      const sx = chuteStart[0] + (chuteEnd[0] - chuteStart[0]) * t;
      const sy = chuteStart[1] + (chuteEnd[1] - chuteStart[1]) * t;
      const sz = chuteStart[2] + (chuteEnd[2] - chuteStart[2]) * t + Math.sin(t * Math.PI) * 0.08;
      drawCube(sx, sy, sz - 0.04, 0.035, 0.015, 0.015, [0.96, 0.82, 0.35], 0.10, 0.98);
      drawCube(sx, sy, sz + 0.04, 0.035, 0.015, 0.015, [0.96, 0.82, 0.35], 0.10, 0.98);
    }

    // 6. Caller Presentation Cup & Velvet Cushion
    drawCube(chuteEnd[0], 0.26, chuteEnd[2], 0.16, 0.24, 0.16, [0.95, 0.78, 0.32], 0.15, 0.95); // Brass pedestal
    drawSphere(chuteEnd[0], chuteEnd[1], chuteEnd[2], 0.14, 0.06, 0.14, [0.98, 0.82, 0.36], 0.10, 0.98); // Outer cup rim
    drawSphere(chuteEnd[0], chuteEnd[1] + 0.018, chuteEnd[2], 0.11, 0.03, 0.11, [0.08, 0.14, 0.42], 0.85, 0.05); // Royal blue velvet lining

    // 7. Active Tumbling Balls (75 Numbered Spheres with Glossy PBR Finish)
    for (let i = 0; i < bs.balls.length; i++) {
      const b = bs.balls[i];
      if (b.isDrawn && b !== bs.currentDrawnBall) continue; // Only active current drawn ball displayed prominently
      drawSphere(b.pos[0], b.pos[1], b.pos[2], b.radius, b.radius, b.radius, b.color, 0.08, 0.20, 0.65);
    }

    // 8. Halo Ring around current drawn ball in caller cup
    if (bs.currentDrawnBall && !bs.currentDrawnBall.isExiting) {
      const cur = bs.currentDrawnBall;
      drawRingX(cur.pos[0], cur.pos[1] + 0.02, cur.pos[2], 0.10, [0.98, 0.85, 0.35], 0.10, 0.98);
    }

    // Restore culling if needed
    if (this.state.cullFace) {
      gl.enable(gl.CULL_FACE);
    }
  }

  // =========================================================================
  // DEMO 09: RETRO 3D ARCADE PONG (SOLO BOT, LOCAL 2P, ONLINE MULTIPLAYER)
  // =========================================================================
}

export function registerBingoDemo(target) {
  return registerExtension(target, BingoDemoExtension);
}
