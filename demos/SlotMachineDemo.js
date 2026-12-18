import { killer } from "../src/index.js";
import { registerExtension } from './registerExtension.js';

export class SlotMachineDemoExtension {
  activateDemo({ camSelect, isMobile } = {}) {
    this.state.cameraMode = 0;
    if (camSelect) camSelect.value = '0';
    this.state.camRadius = isMobile ? 6.2 : 5.4;
    this.state.camPitch = 0.35;
    this.state.camYaw = 0.0;
    this.state.camTarget[0] = 0.0;
    this.state.camTarget[1] = 0.9;
    this.state.camTarget[2] = 0.0;
    this.updateFPSOverlays?.();
    this.initSlotMachineDemo();
    this.showSlotMobileUI();
  }

  updateDemo(dt) {
    this.updateSlotMachinePhysics(dt);
  }

  renderDemoScene(progInfo, timestamp) {
    this.render3DSlotMachine(progInfo, timestamp);
  }

  disposeDemo() {
    if (this.slotMachine?.autoSpinTimer) clearTimeout(this.slotMachine.autoSpinTimer);
    if (this.slotMachine) this.slotMachine.autoSpin = false;
    this.slotMachine = null;
    for (const id of ['slot-machine-overlay', 'slot-machine-banner', 'slot-mobile-bar', 'slot-mobile-fab', 'slot-desktop-show-btn', 'slot-mobile-spin-fab']) {
      const element = document.getElementById(id);
      if (element) element.style.display = 'none';
    }
  }

  createDynamicReelTexture() {
    const gl = this.gl;
    if (!gl) return null;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Fill background with a polished brushed silver/white metallic look
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#dadada');
    grad.addColorStop(0.15, '#f5f5f5');
    grad.addColorStop(0.5, '#eaeaea');
    grad.addColorStop(0.85, '#f5f5f5');
    grad.addColorStop(1, '#cccccc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 1024);

    // Draw vertical luxury gold side rails
    const goldGrad = ctx.createLinearGradient(0, 0, 512, 0);
    goldGrad.addColorStop(0, '#D4AF37');
    goldGrad.addColorStop(0.08, '#FFFDD0');
    goldGrad.addColorStop(0.12, '#AA7C11');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(0, 0, 48, 1024); // Left Rail

    const goldGradR = ctx.createLinearGradient(0, 0, 512, 0);
    goldGradR.addColorStop(0.88, '#AA7C11');
    goldGradR.addColorStop(0.92, '#FFFDD0');
    goldGradR.addColorStop(1, '#D4AF37');
    ctx.fillStyle = goldGradR;
    ctx.fillRect(512 - 48, 0, 48, 1024); // Right Rail

    const numSymbols = 5;
    const segHeight = 1024 / numSymbols;

    const symbols = [
      { emoji: '🍒', label: 'CHERRY' },
      { emoji: '🍩', label: 'DONUT' },
      { emoji: '💎', label: 'GEM' },
      { emoji: '🟨', label: 'GOLD' },
      { emoji: '🧬', label: 'TREFOIL' }
    ];

    for (let i = 0; i < numSymbols; i++) {
      const yOffset = i * segHeight;

      // Draw horizontal separator tracks with beautiful 3D groove bevel
      ctx.strokeStyle = '#555555';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(48, yOffset);
      ctx.lineTo(512 - 48, yOffset);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(48, yOffset + 3);
      ctx.lineTo(512 - 48, yOffset + 3);
      ctx.stroke();

      // Curved shadow to make each field look like a real three-dimensional cylinder slot section
      const cellGrad = ctx.createLinearGradient(0, yOffset, 0, yOffset + segHeight);
      cellGrad.addColorStop(0, 'rgba(0, 0, 0, 0.2)');
      cellGrad.addColorStop(0.18, 'rgba(0, 0, 0, 0.0)');
      cellGrad.addColorStop(0.82, 'rgba(0, 0, 0, 0.0)');
      cellGrad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
      ctx.fillStyle = cellGrad;
      ctx.fillRect(48, yOffset, 512 - 96, segHeight);

      // Save context to apply counter-squish transformation (pre-stretching)
      ctx.save();
      // Move origin to the center of the square cell (so stretching is symmetric around center)
      ctx.translate(256, yOffset + segHeight / 2);
      
      // Counter-squish: Scale context horizontally by 2.5 to counteract the cylinder's wrapping stretch
      ctx.scale(2.5, 1.0);

      // Draw beautiful luxury circular backing badge behind the emoji
      ctx.beginPath();
      ctx.arc(0, -12, 45, 0, Math.PI * 2);
      const badgeGrad = ctx.createRadialGradient(0, -12, 5, 0, -12, 45);
      badgeGrad.addColorStop(0, '#ffffff');
      badgeGrad.addColorStop(0.85, '#f0f0f0');
      badgeGrad.addColorStop(1, '#d0d0d0');
      ctx.fillStyle = badgeGrad;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.15)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.fill();

      // Outer gold ring of the backing badge
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 3;
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.stroke();

      // Draw the Emoji inside the badge
      ctx.font = '52px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbols[i].emoji, 0, -12);

      // Draw Label Text below the backing badge
      ctx.font = 'bold 15px sans-serif';
      ctx.fillStyle = '#222222';
      ctx.fillText(symbols[i].label, 0, 48);

      ctx.restore();
    }

    // Create WebGL texture from canvas
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

    return tex;
  }

  async loadSlotReelMesh() {
    if (this.slotReelMeshLoaded) return;
    try {
      const res = await fetch('/assets/textures/slot/reel.obj');
      if (!res.ok) throw new Error("Fetch failed");
      const text = await res.text();
      const rawData = this.parseOBJ(text);
      this.slotReelMesh = this.buildMeshBuffer(rawData);
      this.slotReelMeshLoaded = true;
      this.log("🎰 Slot Machine Reel OBJ model loaded successfully!", "success");
    } catch(e) {
      console.warn("Failed to load slot reel OBJ model, using high-quality procedural cylinder:", e);
    }
  }

  initSlotMachineDemo() {
    // Dynamically generate the beautiful custom reel symbols texture
    if (this.textureCatalog) {
      this.textureCatalog.slotReel = this.createDynamicReelTexture();
    }

    if (!this.slotReelMesh) {
      try {
        const cylData = this.createHorizontalCylinder(1.0, 1.0, 32);
        cylData.name = "HorizontalCylinderReel";
        this.slotReelMesh = this.buildMeshBuffer(cylData);
      } catch (err) {
        console.warn("Failed to generate fallback horizontal cylinder:", err);
      }
    }
    this.loadSlotReelMesh();

    if (!this.slotMachine) {
      this.slotMachine = {
        credits: 1000,
        bet: 10,
        reels: [
          { angle: 0, speed: 0, spinning: false, stopTimer: 0, currentSymbol: 'cherry', destSymbol: 'cherry' },
          { angle: 0, speed: 0, spinning: false, stopTimer: 0, currentSymbol: 'cherry', destSymbol: 'cherry' },
          { angle: 0, speed: 0, spinning: false, stopTimer: 0, currentSymbol: 'cherry', destSymbol: 'cherry' }
        ],
        leverAngle: 0,
        leverVelocity: 0,
        leverPulled: false,
        coins: [],
        currentWin: 0,
        autoSpin: false,
        wasSpinActive: false,
        stats: { spins: 0, wins: 0, totalBet: 0, totalWin: 0 },
        symbolsList: ['cherry', 'torus', 'gem', 'cube', 'trefoil'],
        symbolProps: {
          cherry: { meshId: 0, color: [1.0, 0.1, 0.1], matType: 0, label: '🍒 Cherry' },
          torus: { meshId: 4, color: [1.0, 0.5, 0.0], matType: 0, label: '🍩 Donut' },
          gem: { meshId: 2, color: [0.1, 0.8, 1.0], matType: 12, label: '💎 Gem' },
          cube: { meshId: 1, color: [1.0, 0.84, 0.0], matType: 1, label: '🟨 Gold' },
          trefoil: { meshId: 3, color: [0.8, 0.1, 1.0], matType: 3, label: '🧬 Trefoil' }
        },
        initializedUI: false
      };

      // Pre-allocate coin particles
      for (let i = 0; i < 80; i++) {
        this.slotMachine.coins.push({
          pos: [0, 0, 0],
          vel: [0, 0, 0],
          active: false,
          rot: [0, 0, 0],
          rotSpeed: [0, 0, 0],
          scale: 0.12,
          lifetime: 0,
          maxLifetime: 2.5 + Math.random() * 1.0
        });
      }
    }

    const sm = this.slotMachine;

    // Set UI displays to current values
    const creditsEl = document.getElementById('slot-credits-val');
    if (creditsEl) creditsEl.textContent = sm.credits;
    const winEl = document.getElementById('slot-win-val');
    if (winEl) winEl.textContent = sm.currentWin;

    // Setup DOM Listeners only once
    if (!sm.initializedUI) {
      sm.initializedUI = true;

      // Event isolation on slotMachine overlay to prevent touch/wheel leaking to 3D canvas
      const slotOverlay = document.getElementById('slot-machine-overlay');
      if (slotOverlay && !slotOverlay._eventsIsolated) {
        slotOverlay._eventsIsolated = true;
        const stopProp = (e) => {
          e.stopPropagation();
        };
        ['wheel', 'touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(evt => {
          slotOverlay.addEventListener(evt, stopProp, { passive: true });
        });
        ['mousedown', 'mousemove', 'mouseup'].forEach(evt => {
          slotOverlay.addEventListener(evt, stopProp);
        });
      }

      // Close button (minimizes panel on mobile and desktop)
      const btnClose = document.getElementById('btn-slot-close');
      if (btnClose) {
        btnClose.addEventListener('click', () => {
          this.hideSlotMobileUI();
        });
      }

      // Mobile FAB to reopen controls
      const btnSlotFab = document.getElementById('slot-mobile-fab');
      if (btnSlotFab) {
        btnSlotFab.addEventListener('click', () => {
          this.showSlotMobileUI();
        });
      }

      // Mobile Quick Spin FAB
      const btnSlotMobileSpin = document.getElementById('slot-mobile-spin-fab');
      if (btnSlotMobileSpin) {
        btnSlotMobileSpin.addEventListener('click', () => {
          this.pullSlotLever();
        });
      }

      // Banner Toggle Button
      const btnSlotBannerToggle = document.getElementById('slot-banner-toggle-btn');
      if (btnSlotBannerToggle) {
        btnSlotBannerToggle.addEventListener('click', () => {
          this.toggleSlotMobileUI();
        });
      }

      // Desktop Show Button
      const btnSlotDesktop = document.getElementById('slot-desktop-show-btn');
      if (btnSlotDesktop) {
        btnSlotDesktop.addEventListener('click', () => {
          this.showSlotMobileUI();
        });
      }

      // Bet select buttons
      const betButtons = document.querySelectorAll('.slot-bet-btn');
      betButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
          if (sm.reels[0].spinning || sm.reels[1].spinning || sm.reels[2].spinning) return;
          betButtons.forEach(b => b.classList.remove('active'));
          e.target.classList.add('active');
          sm.bet = parseInt(e.target.getAttribute('data-bet'), 10);
          this.updateSlotMobileSpinButtonText();
          if (this.synth) this.synth.play('ammo');
          this.log(`Bet size adjusted to: ${sm.bet} Credits`, "cpp");
        });
      });

      // Spin button
      const spinBtn = document.getElementById('btn-slot-spin');
      if (spinBtn) {
        spinBtn.addEventListener('click', () => {
          this.pullSlotLever();
        });
      }

      // Auto Spin button
      const autoBtn = document.getElementById('btn-slot-auto');
      if (autoBtn) {
        autoBtn.addEventListener('click', () => {
          sm.autoSpin = !sm.autoSpin;
          autoBtn.textContent = sm.autoSpin ? "🔄 Auto Spin: ON" : "🔄 Auto Spin: OFF";
          autoBtn.style.background = sm.autoSpin ? "rgba(245, 158, 11, 0.2)" : "rgba(30, 41, 59, 0.4)";
          autoBtn.style.borderColor = sm.autoSpin ? "#f59e0b" : "rgba(255, 255, 255, 0.08)";
          if (this.synth) this.synth.play('ammo');
          this.log(`Auto Spin set to: ${sm.autoSpin ? "ON" : "OFF"}`, "cpp");
          if (sm.autoSpin && (this.isMobileDevice() || window.innerWidth <= 768)) {
            this.hideSlotMobileUI();
          }
        });
      }

      // Add Credits button
      const addBtn = document.getElementById('btn-slot-add-funds');
      if (addBtn) {
        addBtn.addEventListener('click', () => {
          sm.credits += 500;
          const creditsVal = document.getElementById('slot-credits-val');
          if (creditsVal) creditsVal.textContent = sm.credits;
          if (this.synth) this.synth.play('health_mega');
          this.log(`Purchased 500 Credits! Total: ${sm.credits}`, "success");
          
          // Enable spin buttons
          const btnSpin = document.getElementById('btn-slot-spin');
          if (btnSpin) btnSpin.removeAttribute('disabled');
          const mobileSpin = document.getElementById('slot-mobile-spin-fab');
          if (mobileSpin) {
            mobileSpin.removeAttribute('disabled');
            mobileSpin.classList.remove('disabled');
          }
        });
      }

      this.updateSlotMobileSpinButtonText();
    }
  }

  pullSlotLever() {
    const sm = this.slotMachine;
    if (!sm) return;

    if (sm.reels[0].spinning || sm.reels[1].spinning || sm.reels[2].spinning) return;

    if (sm.credits < sm.bet) {
      this.log("⚠️ Insufficient credits! Click 'Add +500 Credits' to buy-in.", "error");
      if (this.synth) this.synth.play('health_small');
      if (this.isMobileDevice() || window.innerWidth <= 768) {
        this.showSlotMobileUI();
      }
      return;
    }

    // On mobile devices, auto-hide the popup immediately after clicking spin so player sees the 3D reels & physics
    if (this.isMobileDevice() || window.innerWidth <= 768) {
      this.hideSlotMobileUI();
    }

    // Deduct credits
    sm.credits -= sm.bet;
    const creditsEl = document.getElementById('slot-credits-val');
    if (creditsEl) creditsEl.textContent = sm.credits;

    // Trigger lever tilt
    sm.leverPulled = true;
    sm.leverVelocity = 18.0; // downwards snap

    // Clear previous win display
    sm.currentWin = 0;
    const winEl = document.getElementById('slot-win-val');
    if (winEl) winEl.textContent = "0";

    if (this.synth) this.synth.play('powerup'); // whoosh start sound

    // Choose winning destination symbol states according to a certified, mathematically exact 95.0% RTP profile
    sm.stats.spins++;
    sm.stats.totalBet += sm.bet;
    sm.wasSpinActive = true;

    // Update banner with real-time spin status
    const statsEl = document.getElementById('slot-stats-summary');
    if (statsEl) {
      statsEl.textContent = `Spinning #${sm.stats.spins}... | Bet: ${sm.bet} Cr | Credits: ${sm.credits}`;
    }

    // Calibrated professional 95.0% RTP selector
    // Triples/Jackpots contribute 72.0% RTP, Pairs contribute 23.0% RTP
    const roll = Math.random();
    let r1, r2, r3;

    if (roll < 0.0015) {
      // Triple Trefoil (100x Bet)
      r1 = r2 = r3 = 'trefoil';
    } else if (roll < 0.0045) {
      // Triple Gold (50x Bet)
      r1 = r2 = r3 = 'cube';
    } else if (roll < 0.0095) {
      // Triple Gem (30x Bet)
      r1 = r2 = r3 = 'gem';
    } else if (roll < 0.0195) {
      // Triple Donut (15x Bet)
      r1 = r2 = r3 = 'torus';
    } else if (roll < 0.0345) {
      // Triple Cherry (8x Bet)
      r1 = r2 = r3 = 'cherry';
    } else if (roll < 0.111167) {
      // Pair Match (3x Bet)
      const symbols = ['cherry', 'torus', 'gem', 'cube', 'trefoil'];
      const pairSym = symbols[Math.floor(Math.random() * symbols.length)];
      
      // Select non-matching symbol for the third reel to prevent unwanted triples
      const otherSymbols = symbols.filter(s => s !== pairSym);
      const otherSym = otherSymbols[Math.floor(Math.random() * otherSymbols.length)];
      
      const pairType = Math.floor(Math.random() * 3);
      if (pairType === 0) {
        r1 = r2 = pairSym; r3 = otherSym;
      } else if (pairType === 1) {
        r2 = r3 = pairSym; r1 = otherSym;
      } else {
        r1 = r3 = pairSym; r2 = otherSym;
      }
    } else {
      // Loss (No matches, 0x Bet)
      const symbols = ['cherry', 'torus', 'gem', 'cube', 'trefoil'];
      // Shuffle list and choose first 3 elements to guarantee 3 distinct symbols
      const shuffled = [...symbols].sort(() => Math.random() - 0.5);
      r1 = shuffled[0];
      r2 = shuffled[1];
      r3 = shuffled[2];
    }

    const destSymbols = [r1, r2, r3];

    // Sequential trigger for stopping
    sm.reels.forEach((reel, idx) => {
      reel.spinning = true;
      reel.speed = 15.0 + idx * 8.0 + Math.random() * 4.0;
      reel.stopTimer = 1.4 + idx * 0.75;
      reel.destSymbol = destSymbols[idx];
    });

    // Disable Spin UI while rolling
    const spinBtn = document.getElementById('btn-slot-spin');
    if (spinBtn) spinBtn.setAttribute('disabled', 'true');
    const mobileSpinBtn = document.getElementById('slot-mobile-spin-fab');
    if (mobileSpinBtn) {
      mobileSpinBtn.setAttribute('disabled', 'true');
      mobileSpinBtn.classList.add('disabled');
    }

    this.log(`Spin #${sm.stats.spins} Triggered! Bet: ${sm.bet} Credits | Remaining: ${sm.credits}`, "cpp");
    if (this.speechAnnouncer) {
      this.speechAnnouncer.announceSlotsSpin();
    }
  }

  evaluateSlotResult() {
    const sm = this.slotMachine;
    if (!sm) return;

    const r1 = sm.reels[0].currentSymbol;
    const r2 = sm.reels[1].currentSymbol;
    const r3 = sm.reels[2].currentSymbol;

    let payout = 0;
    let description = "";
    let winType = "loss";

    const symbolProps = sm.symbolProps;

    if (r1 === r2 && r2 === r3) {
      // Triple Jackpot!
      winType = "jackpot";
      const mult = r1 === 'trefoil' ? 100 : (r1 === 'cube' ? 50 : (r1 === 'gem' ? 30 : (r1 === 'torus' ? 15 : 8)));
      payout = sm.bet * mult;
      description = `💥 TRIPLE JACKPOT!!! 3x ${symbolProps[r1].label}!`;
      this.spawnSlotCoins(60);
      if (this.synth) this.synth.play('health_mega');
    } else if (r1 === r2 || r2 === r3 || r1 === r3) {
      // Pair match!
      winType = "pair";
      payout = sm.bet * 3;
      const matchedSym = (r1 === r2 || r1 === r3) ? r1 : r2;
      description = `✨ Pair Match! 2x ${symbolProps[matchedSym].label}!`;
      this.spawnSlotCoins(20);
      if (this.synth) this.synth.play('health_medium');
    } else {
      description = "No Matches. Better luck next roll!";
    }

    if (payout > 0) {
      sm.credits += payout;
      sm.currentWin = payout;
      sm.stats.wins++;
      sm.stats.totalWin += payout;

      const creditsEl = document.getElementById('slot-credits-val');
      if (creditsEl) creditsEl.textContent = sm.credits;
      const winEl = document.getElementById('slot-win-val');
      if (winEl) {
        winEl.textContent = `+${payout}!`;
        winEl.classList.add('win-animate');
        setTimeout(() => winEl.classList.remove('win-animate'), 800);
      }
      this.log(`🎉 Payout Won: +${payout} Credits! (${description})`, "success");
      if (this.speechAnnouncer) {
        this.speechAnnouncer.announceSlotsWin(payout);
      }
    } else {
      this.log(`💀 Spin Outcome: Missed.`, "cpp");
    }

    // Re-enable Spin buttons
    const spinBtn = document.getElementById('btn-slot-spin');
    const mobileSpinBtn = document.getElementById('slot-mobile-spin-fab');
    if (spinBtn) {
      if (sm.credits >= sm.bet) {
        spinBtn.removeAttribute('disabled');
      } else {
        spinBtn.setAttribute('disabled', 'true');
      }
    }
    if (mobileSpinBtn) {
      if (sm.credits >= sm.bet) {
        mobileSpinBtn.removeAttribute('disabled');
        mobileSpinBtn.classList.remove('disabled');
      } else {
        mobileSpinBtn.setAttribute('disabled', 'true');
        mobileSpinBtn.classList.add('disabled');
      }
    }

    // Update History Ledger panel
    const ledger = document.getElementById('slot-history-list');
    if (ledger) {
      const item = document.createElement('div');
      item.className = `slot-history-item ${payout > 0 ? 'win' : ''}`;
      
      const textSpan = document.createElement('span');
      textSpan.className = `slot-history-text ${payout > 0 ? 'win' : ''}`;
      textSpan.textContent = payout > 0 ? description : "Roll: No Matches";
      
      const paySpan = document.createElement('span');
      paySpan.className = "slot-history-payout";
      paySpan.textContent = payout > 0 ? `+${payout}` : "-";

      item.appendChild(textSpan);
      item.appendChild(paySpan);
      
      ledger.insertBefore(item, ledger.firstChild);
      if (ledger.childNodes.length > 8) {
        ledger.removeChild(ledger.lastChild);
      }
    }

    // Update Stats Summary Banner
    const rate = Math.round((sm.stats.wins / sm.stats.spins) * 100) || 0;
    const statsEl = document.getElementById('slot-stats-summary');
    if (statsEl) {
      statsEl.textContent = `Spins: ${sm.stats.spins} | Win Rate: ${rate}% | Net: ${sm.stats.totalWin - sm.stats.totalBet} Cr`;
    }
  }

  spawnSlotCoins(count) {
    const sm = this.slotMachine;
    if (!sm) return;

    let spawned = 0;
    for (let i = 0; i < sm.coins.length; i++) {
      const coin = sm.coins[i];
      if (!coin.active) {
        coin.active = true;
        // Discharge from center coin tray hopper (X=0, Y=-0.2, Z=0.2)
        coin.pos[0] = (Math.random() - 0.5) * 0.4;
        coin.pos[1] = -0.2;
        coin.pos[2] = 0.2;

        coin.vel[0] = (Math.random() - 0.5) * 4.5;
        coin.vel[1] = 4.5 + Math.random() * 4.0;
        coin.vel[2] = 1.0 + Math.random() * 2.5;

        coin.rot[0] = Math.random() * Math.PI * 2;
        coin.rot[1] = Math.random() * Math.PI * 2;
        coin.rot[2] = Math.random() * Math.PI * 2;

        coin.rotSpeed[0] = (Math.random() - 0.5) * 15;
        coin.rotSpeed[1] = (Math.random() - 0.5) * 15;
        coin.rotSpeed[2] = (Math.random() - 0.5) * 15;

        coin.lifetime = 0;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  updateSlotMachinePhysics(dt) {
    const sm = this.slotMachine;
    if (!sm) return;

    let anyReelSpinning = false;
    let stoppedThisFrameIdx = -1;

    sm.reels.forEach((reel, idx) => {
      if (reel.spinning) {
        anyReelSpinning = true;
        reel.angle += reel.speed * dt;
        reel.stopTimer -= dt;
        
        // Rapid visual rotation symbol cycling
        const cycleIdx = Math.floor(reel.angle * 4.5) % sm.symbolsList.length;
        reel.currentSymbol = sm.symbolsList[cycleIdx];

        if (reel.stopTimer <= 0) {
          reel.spinning = false;
          reel.speed = 0;
          // Snap strictly to destSymbol index
          const symIdx = sm.symbolsList.indexOf(reel.destSymbol);
          reel.currentSymbol = reel.destSymbol;
          reel.angle = symIdx * (Math.PI * 2 / sm.symbolsList.length);
          stoppedThisFrameIdx = idx;
        }
      }
    });

    if (stoppedThisFrameIdx !== -1) {
      if (this.synth) this.synth.play('elevator');
      if (!sm.reels[0].spinning && !sm.reels[1].spinning && !sm.reels[2].spinning && sm.wasSpinActive) {
        sm.wasSpinActive = false;
        this.evaluateSlotResult();
      }
    }

    // Damped harmonic lever oscillator
    if (sm.leverPulled) {
      sm.leverAngle += sm.leverVelocity * dt;
      if (sm.leverAngle > 0.8) {
        sm.leverAngle = 0.8;
        sm.leverVelocity = -14.0; // bounce-back force
        if (this.synth) this.synth.play('armor'); // bottom-out clank
      }
      // Spring stiffness return force
      sm.leverVelocity += (0.0 - sm.leverAngle) * 45 * dt;
      sm.leverVelocity *= Math.exp(-8.0 * dt); // damping drag

      if (Math.abs(sm.leverAngle) < 0.01 && Math.abs(sm.leverVelocity) < 0.02) {
        sm.leverAngle = 0.0;
        sm.leverVelocity = 0.0;
        sm.leverPulled = false;
      }
    }

    // Coin particles dynamics
    sm.coins.forEach(coin => {
      if (coin.active) {
        coin.lifetime += dt;
        if (coin.lifetime >= coin.maxLifetime) {
          coin.active = false;
          return;
        }
        coin.vel[1] -= 9.81 * dt; // gravity
        coin.pos[0] += coin.vel[0] * dt;
        coin.pos[1] += coin.vel[1] * dt;
        coin.pos[2] += coin.vel[2] * dt;

        coin.rot[0] += coin.rotSpeed[0] * dt;
        coin.rot[1] += coin.rotSpeed[1] * dt;
        coin.rot[2] += coin.rotSpeed[2] * dt;

        // Collision with payout tray floor at Y = -0.7
        if (coin.pos[1] <= -0.7) {
          coin.pos[1] = -0.7;
          coin.vel[1] = -coin.vel[1] * 0.45; // restitution bounce
          coin.vel[0] *= 0.8; // drag friction
          coin.vel[2] *= 0.8;
          if (this.synth && Math.random() < 0.25) this.synth.play('health_small'); // coin chime clink
        }
      }
    });

    // Auto spin scheduler
    if (sm.autoSpin && !anyReelSpinning && !sm.leverPulled && sm.autoSpinTimer === undefined) {
      sm.autoSpinTimer = setTimeout(() => {
        sm.autoSpinTimer = undefined;
        if (this.state.demoScene === 'slot_machine') {
          this.pullSlotLever();
        }
      }, 1000);
    }
  }

  // 🧩 3D Sliding Puzzle Implementation Methods

  hideSlotMobileUI() {
    const isMobile = this.isMobileDevice() || window.innerWidth <= 768;
    const slotOverlayEl = document.getElementById('slot-machine-overlay');
    const slotMobileBarEl = document.getElementById('slot-mobile-bar');
    const slotDesktopBtn = document.getElementById('slot-desktop-show-btn');
    const slotBanner = document.getElementById('slot-machine-banner');

    if (slotOverlayEl) {
      slotOverlayEl.classList.add('mobile-minimized');
    }

    const isSlotMachine = this.state.demoScene === 'slot_machine';
    if (isSlotMachine) {
      if (isMobile) {
        if (slotMobileBarEl) slotMobileBarEl.style.display = 'flex';
        if (slotDesktopBtn) slotDesktopBtn.style.display = 'none';
      } else {
        if (slotDesktopBtn) slotDesktopBtn.style.display = 'flex';
        if (slotMobileBarEl) slotMobileBarEl.style.display = 'none';
      }
      if (slotBanner) {
        slotBanner.classList.add('panel-closed');
      }
    }

    if (this.slotMachine) {
      this.slotMachine.autoHiddenOnMobile = true;
    }
  }

  showSlotMobileUI() {
    const slotOverlayEl = document.getElementById('slot-machine-overlay');
    const slotMobileBarEl = document.getElementById('slot-mobile-bar');
    const slotDesktopBtn = document.getElementById('slot-desktop-show-btn');
    const slotBanner = document.getElementById('slot-machine-banner');

    if (slotOverlayEl) {
      slotOverlayEl.style.display = 'flex';
      slotOverlayEl.classList.remove('mobile-minimized');
    }

    if (slotMobileBarEl) {
      slotMobileBarEl.style.display = 'none';
    }
    if (slotDesktopBtn) {
      slotDesktopBtn.style.display = 'none';
    }
    if (slotBanner) {
      slotBanner.classList.remove('panel-closed');
    }

    if (this.slotMachine) {
      this.slotMachine.autoHiddenOnMobile = false;
    }
  }

  toggleSlotMobileUI() {
    const slotOverlayEl = document.getElementById('slot-machine-overlay');
    if (!slotOverlayEl) return;
    if (slotOverlayEl.classList.contains('mobile-minimized') || slotOverlayEl.style.display === 'none') {
      this.showSlotMobileUI();
    } else {
      this.hideSlotMobileUI();
    }
  }

  updateSlotMobileSpinButtonText() {
    const sm = this.slotMachine;
    const mobileSpinBtn = document.getElementById('slot-mobile-spin-fab');
    if (mobileSpinBtn && sm) {
      mobileSpinBtn.innerHTML = `<span>🎰 SPIN (${sm.bet} Cr)</span>`;
    }
  }


  render3DSlotMachine(progInfo, timestamp) {
    const gl = this.gl;
    const sm = this.slotMachine;
    if (!sm) return;

    this.setupDefaultSceneLighting(progInfo);

    const cubeMesh = this.meshBuffers[1];
    const sphereMesh = this.meshBuffers[0];
    const torusMesh = this.meshBuffers[4];

    if (!cubeMesh || !sphereMesh) return;

    // Zero-allocation inner rendering function
    const drawCube = (px, py, pz, sx, sy, sz, color, rough = 0.25, metal = 0.85, matType = 0, pClearCoat = 0.15) => {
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
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, pClearCoat);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);

      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawSphere = (px, py, pz, sx, sy, sz, color, rough = 0.15, metal = 0.95, matType = 0) => {
      gl.bindVertexArray(sphereMesh.vao);
      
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
      gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // 1. Draw Slot Machine Cabinet Body (Adapted deeper design for large wheels)
    // Deeper backing chassis cabinet
    drawCube(0, 0.2, -0.7, 4.4, 3.2, 1.2, [0.08, 0.1, 0.14], 0.18, 0.9, 0, 0.25); // Sleek metallic main chassis
    // Gold glowing frame accents on top (moved forward flush with bezel)
    drawCube(0, 1.8, -0.15, 4.4, 0.12, 0.3, [0.95, 0.64, 0.08], 0.05, 0.98, 12); // Yellow/gold glowing sign plate
    // Cabinet bottom pedestal base
    drawCube(0, -1.3, -0.4, 4.4, 1.4, 1.8, [0.05, 0.06, 0.09], 0.2, 0.8, 0, 0.1);

    // 2. High-Fidelity Front Bezel Aperture Plates & Backing Display Screens
    // Screen backings sitting deep inside cabinet at Z = -0.95
    const colX = [-1.2, 0, 1.2];
    colX.forEach(x => {
      drawCube(x, 0.5, -0.95, 1.0, 1.5, 0.1, [0.01, 0.02, 0.03], 0.95, 0.0, 0); // Flat non-reflective display backgrounds
    });
    
    // Front Titanium Bezel casing plate system forming three real, physical 3D window slits (apertures) at Z = -0.12
    const bezelColor = [0.12, 0.14, 0.16]; // Titanium Charcoal
    const bezelRough = 0.12;
    const bezelMetal = 0.92;

    // Top and Bottom Horizontal border bars
    drawCube(0, 1.35, -0.12, 4.4, 0.2, 0.1, bezelColor, bezelRough, bezelMetal);
    drawCube(0, -0.35, -0.12, 4.4, 0.2, 0.1, bezelColor, bezelRough, bezelMetal);

    // Left and Right edge bars
    drawCube(-2.1, 0.5, -0.12, 0.2, 1.5, 0.1, bezelColor, bezelRough, bezelMetal);
    drawCube(2.1, 0.5, -0.12, 0.2, 1.5, 0.1, bezelColor, bezelRough, bezelMetal);

    // Vertical Divider plates creating the 3 windows (each window is 0.80 wide, matching the 0.8168 reels perfectly)
    drawCube(-1.8, 0.5, -0.12, 0.4, 1.5, 0.1, bezelColor, bezelRough, bezelMetal);
    drawCube(-0.6, 0.5, -0.12, 0.4, 1.5, 0.1, bezelColor, bezelRough, bezelMetal);
    drawCube(0.6, 0.5, -0.12, 0.4, 1.5, 0.1, bezelColor, bezelRough, bezelMetal);
    drawCube(1.8, 0.5, -0.12, 0.4, 1.5, 0.1, bezelColor, bezelRough, bezelMetal);

    // Premium glowing divider column indicators mounted on top of the bezel
    drawCube(-0.6, 0.5, -0.07, 0.08, 1.5, 0.03, [0.95, 0.64, 0.08], 0.1, 0.98, 12);
    drawCube(0.6, 0.5, -0.07, 0.08, 1.5, 0.03, [0.95, 0.64, 0.08], 0.1, 0.98, 12);
    drawCube(-1.8, 0.5, -0.07, 0.08, 1.5, 0.03, [0.95, 0.64, 0.08], 0.1, 0.98, 12);
    drawCube(1.8, 0.5, -0.07, 0.08, 1.5, 0.03, [0.95, 0.64, 0.08], 0.1, 0.98, 12);

    // 3. Draw the Right-Side Lever Handle Mechanics
    const lx = 2.4;
    const ly = -0.1;
    const lz = -0.4;
    // Base hub pivot
    drawCube(lx, ly, lz, 0.3, 0.3, 0.3, [0.15, 0.16, 0.18], 0.1, 0.95, 1);
    
    // Animated Lever Handle Stick (pivots about X axis based on sm.leverAngle)
    const sinTilt = Math.sin(-sm.leverAngle);
    const cosTilt = Math.cos(-sm.leverAngle);
    const sLen = 1.1; // Stick length
    const sEndY = ly + cosTilt * sLen;
    const sEndZ = lz + sinTilt * sLen;
    
    // Draw the stick as multiple points or a rotated segment
    for (let j = 1; j <= 5; j++) {
      const t = j / 5;
      const px = lx;
      const py = ly + (sEndY - ly) * t;
      const pz = lz + (sEndZ - lz) * t;
      drawSphere(px, py, pz, 0.08, 0.08, 0.08, [0.75, 0.75, 0.8], 0.05, 0.98);
    }
    // Pull Red ball handle sphere at end of stick
    drawSphere(lx, sEndY, sEndZ, 0.28, 0.28, 0.28, [0.9, 0.05, 0.05], 0.1, 0.1, 0, 0.4); // Red shiny plastic

    // 4. Draw Payout Tray Basin at Bottom Center
    drawCube(0, -0.7, 0.4, 2.2, 0.12, 0.8, [0.12, 0.14, 0.16], 0.15, 0.95); // Basin tray bottom floor
    drawCube(-1.1, -0.6, 0.4, 0.08, 0.3, 0.8, [0.12, 0.14, 0.16], 0.15, 0.95); // left lip
    drawCube(1.1, -0.6, 0.4, 0.08, 0.3, 0.8, [0.12, 0.14, 0.16], 0.15, 0.95); // right lip
    drawCube(0, -0.6, 0.8, 2.2, 0.3, 0.08, [0.12, 0.14, 0.16], 0.15, 0.95); // front lip

    // 5. Render 3D Cylindrical Reel Wheels with Slot Fields Texture
    sm.reels.forEach((reel, colIdx) => {
      const rx = colX[colIdx];
      const ry = 0.5;

      const reelMesh = this.slotReelMesh;
      if (reelMesh) {
        gl.bindVertexArray(reelMesh.vao);

        // Continuous physical angle (spinning vertically around X-axis)
        const angleX = -reel.angle;
        const cosX = Math.cos(angleX);
        const sinX = Math.sin(angleX);

        // Cylinder scale matching screens perfectly & making fields perfectly square!
        // Radius scaleY = scaleZ = 0.65 (making wheels larger and highly visible!)
        // Width scaleX = 1.2566 * scaleY = 0.8168 (making fields perfect squares!)
        const scaleX = 0.8168;
        const scaleY = 0.65;
        const scaleZ = 0.65;

        // Recessed slot position centered in depth inside bezel apertures
        const rzCoord = -0.68;

        // Construct model matrix rotating around X-axis
        this.modelMatrix[0] = scaleX;
        this.modelMatrix[1] = 0;
        this.modelMatrix[2] = 0;
        this.modelMatrix[3] = 0;

        this.modelMatrix[4] = 0;
        this.modelMatrix[5] = cosX * scaleY;
        this.modelMatrix[6] = sinX * scaleZ;
        this.modelMatrix[7] = 0;

        this.modelMatrix[8] = 0;
        this.modelMatrix[9] = -sinX * scaleY;
        this.modelMatrix[10] = cosX * scaleZ;
        this.modelMatrix[11] = 0;

        this.modelMatrix[12] = rx;
        this.modelMatrix[13] = ry;
        this.modelMatrix[14] = rzCoord;
        this.modelMatrix[15] = 1;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);

        gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, [1.0, 1.0, 1.0]); // White base for texture
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.25);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.1);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // standard PBR
        if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.1);

        // Bind the Slot Reel texture!
        const slotReelTex = this.textureCatalog ? this.textureCatalog.slotReel : null;
        this.bindMaterialTextures(progInfo, slotReelTex);

        gl.drawElements(gl.TRIANGLES, reelMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    });

    // Reset texture mapping uniforms to avoid spilling into coins
    if (progInfo.uUseTexMaps) gl.uniform1i(progInfo.uUseTexMaps, 0);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, null);

    // 6. Render Spinning Gold Coin Particles falling in 3D Tray Space!
    sm.coins.forEach(coin => {
      if (coin.active) {
        // Render each gold coin as a small flat Torus or Cube, colored yellow gold!
        if (torusMesh) {
          gl.bindVertexArray(torusMesh.vao);

          const cx = Math.cos(coin.rot[0]), sx = Math.sin(coin.rot[0]);
          const cy = Math.cos(coin.rot[1]), sy = Math.sin(coin.rot[1]);

          // Scale and rotate
          const s = coin.scale;
          this.modelMatrix[0] = cy * s;
          this.modelMatrix[1] = sx * sy * s;
          this.modelMatrix[2] = -cx * sy * s;
          this.modelMatrix[3] = 0;

          this.modelMatrix[4] = 0;
          this.modelMatrix[5] = cx * s;
          this.modelMatrix[6] = sx * s;
          this.modelMatrix[7] = 0;

          this.modelMatrix[8] = sy * s;
          this.modelMatrix[9] = -sx * cy * s;
          this.modelMatrix[10] = cx * cy * s;
          this.modelMatrix[11] = 0;

          this.modelMatrix[12] = coin.pos[0];
          this.modelMatrix[13] = coin.pos[1];
          this.modelMatrix[14] = coin.pos[2];
          this.modelMatrix[15] = 1;

          killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);

          gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, [0.95, 0.72, 0.05]); // Golden Coin yellow color
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.08); // High shiny gloss
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.98); // pure metal coins
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 1); // gold reflective
          if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.1);

          gl.drawElements(gl.TRIANGLES, torusMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
      }
    });
  }

}

export function registerSlotMachineDemo(target) {
  return registerExtension(target, SlotMachineDemoExtension);
}
