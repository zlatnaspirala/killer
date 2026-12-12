/** Keyboard, Mouse Pointer Lock, Mobile Virtual Joystick & Zoom Input Controller */
import {
  normalizeDemoId,
  isMobaDemo,
  isRouletteDemo,
  isPlinkoDemo,
  isPongDemo,
  isBingoDemo,
  isSlidingPuzzleDemo,
  isSlotMachineDemo,
  isFpsDemo
} from "../core/DemoRegistry.js";

export class InputControllerExtension {
  preventBrowserZoom() {
    // 1. Handle Safari iOS gesture zoom events on window/document for two-finger pinch-to-zoom
    let lastGestureScale = 1.0;
    const onGestureStart = (e) => {
      e.preventDefault();
      lastGestureScale = 1.0;
      if (this.pinchZoomState) {
        this.pinchZoomState.active = true;
        this.pinchZoomState.lastPinchTime = Date.now();
      }
    };
    const onGestureChange = (e) => {
      e.preventDefault();
      const scaleDelta = e.scale - lastGestureScale;
      lastGestureScale = e.scale;
      if (this.pinchZoomState) {
        this.pinchZoomState.active = true;
        this.pinchZoomState.lastPinchTime = Date.now();
      }

      const isMoba = isMobaDemo(this.state.demoScene) && this.mobaState && this.mobaState.playing;
      if (isMoba) {
        if (this.mobaState.zoomLevel === undefined) {
          this.mobaState.zoomLevel = this.isMobileDevice() ? 18.5 : 16.5;
        }
        // scale > 1 (scaleDelta > 0) is spreading fingers -> ZOOM IN (lower zoomLevel)
        // scale < 1 (scaleDelta < 0) is pinching fingers together -> ZOOM OUT (higher zoomLevel)
        const zoomSens = Math.max(0.02, 0.05 * (this.mobaState.zoomLevel / 16.0));
        this.mobaState.zoomLevel = Math.max(1.8, Math.min(32.0, this.mobaState.zoomLevel - scaleDelta * 12.0));
        this.showMobileZoomIndicator(this.mobaState.zoomLevel);
        return;
      }

      const ds = this.state.demoScene || '';
      const isRoulette = isRouletteDemo(ds) || (this.rouletteState && this.rouletteState.active);
      const isTableGame = isRoulette || isPlinkoDemo(ds) || isMobaDemo(ds) || isPongDemo(ds) || isBingoDemo(ds) || isSlidingPuzzleDemo(ds) || isSlotMachineDemo(ds);

      if (isRoulette) {
        // Deep zoom for Roulette wheel & ball inspection down to 0.20m; strictly remain in orbit mode
        this.state.camRadius = Math.max(0.20, Math.min(22.0, this.state.camRadius - scaleDelta * 4.0));
        this.showMobileZoomIndicator(this.state.camRadius, `Roulette View (${this.state.camRadius.toFixed(2)}m)`);
      } else if (this.state.cameraMode === 0 || isTableGame) {
        const zoomSens = 0.014 * Math.max(0.4, this.state.camRadius * 0.22);
        this.state.camRadius = Math.max(0.4, Math.min(26.0, this.state.camRadius - scaleDelta * 4.0));
        if (this.state.camRadius <= 0.6 && scaleDelta > 0.08 && !isTableGame) {
          this.state.cameraMode = 1;
          const camSelect = document.getElementById('camera-mode-select');
          if (camSelect) camSelect.value = "1";
          this.showMobileZoomIndicator(this.state.camRadius, 'First-Person Mode');
        } else {
          this.showMobileZoomIndicator(this.state.camRadius, `Orbit View (${this.state.camRadius.toFixed(1)}m)`);
        }
      } else if (this.state.cameraMode === 1 && scaleDelta < -0.08) {
        this.state.cameraMode = 0;
        this.state.camRadius = 1.3;
        const camSelect = document.getElementById('camera-mode-select');
        if (camSelect) camSelect.value = "0";
        this.showMobileZoomIndicator(this.state.camRadius, 'Orbit View');
      }
    };
    const onGestureEnd = (e) => {
      e.preventDefault();
      if (this.pinchZoomState) {
        this.pinchZoomState.active = false;
        this.pinchZoomState.lastPinchTime = Date.now();
      }
    };

    document.addEventListener('gesturestart', onGestureStart, { passive: false });
    document.addEventListener('gesturechange', onGestureChange, { passive: false });
    document.addEventListener('gestureend', onGestureEnd, { passive: false });

    // 2. Prevent Ctrl + Wheel browser zooming on desktop browsers and touchpads
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
      }
    }, { passive: false });

    // 3. Prevent Ctrl + '+' / '-' / '=' / '0' browser zoom keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')) {
        e.preventDefault();
      }
    });

    // 4. Prevent mobile double-tap zoom on quick taps across non-input UI elements
    let lastTapTime = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTapTime <= 300) {
        const tag = e.target ? e.target.tagName : '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          if (e.target.closest && e.target.closest('.plinko-overlay-panel, .slot-machine-overlay-panel, .puzzle-overlay-panel, .tab-content, .panel, .modal-overlay')) {
            return;
          }
          e.preventDefault();
        }
      }
      lastTapTime = now;
    }, { passive: false });
  }

  initMobileJoystick() {
    this.joystickState = {
      active: false,
      touchId: null,
      startX: 0,
      startY: 0,
      currX: 0,
      currY: 0,
      dirX: 0,
      dirY: 0,
      maxRadius: 42
    };

    this.touchLookState = {
      active: false,
      touchId: null,
      lastX: 0,
      lastY: 0,
      startX: 0,
      startY: 0,
      startTime: 0
    };
    this.fpsSecondaryFireTouchId = null;
    this.lastFpsTapTime = 0;

    const overlay = document.getElementById('mobile-touch-overlay');
    const joystickBase = document.getElementById('joystick-left-base');
    const joystickKnob = document.getElementById('joystick-left-knob');
    const lookHint = document.getElementById('touch-look-hint');
    const btnToggleJoy = document.getElementById('btn-toggle-joystick');

    const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || (window.innerWidth <= 900);
    this.mobileControlsMode = 'auto'; // 'auto' | 'always' | 'off'

    const updateOverlayVisibility = () => {
      if (!overlay) return;
      const ds = this.state.demoScene || '';
      const isMoba = isMobaDemo(ds);
      const isRoulette = isRouletteDemo(ds);
      const isPong = isPongDemo(ds);

      document.body.classList.toggle('moba-active', isMoba);
      document.body.classList.toggle('roulette-active', isRoulette);
      document.body.classList.toggle('pong-active', isPong);

      const joyLeftContainer = document.getElementById('joystick-left-container');

      // Strictly remove joystick from MOBA and Roulette
      if (isMoba || isRoulette) {
        if (joyLeftContainer) joyLeftContainer.style.display = 'none';
        overlay.classList.add('hidden');
        if (btnToggleJoy) btnToggleJoy.style.display = 'none';
        if (this.joystickState) {
          this.joystickState.active = false;
          this.joystickState.touchId = null;
          this.joystickState.dirX = 0;
          this.joystickState.dirY = 0;
        }
        this.updateMobileActionButtonsVisibility();
        return;
      }

      if (joyLeftContainer) joyLeftContainer.style.display = '';

      // In Pong mode, always make the joystick available for rotating & tilting the 3D table (Proffi Pong)
      if (isPong) {
        overlay.classList.remove('hidden');
        if (btnToggleJoy) {
          btnToggleJoy.style.display = '';
          btnToggleJoy.textContent = '🕹️ Table Joystick: ON';
        }
        this.updateMobileActionButtonsVisibility();
        return;
      }

      if (this.mobileControlsMode === 'always') {
        overlay.classList.remove('hidden');
        if (btnToggleJoy) btnToggleJoy.textContent = '🎮 Joystick: ON';
      } else if (this.mobileControlsMode === 'off') {
        overlay.classList.add('hidden');
        if (btnToggleJoy) btnToggleJoy.textContent = '🎮 Joystick: OFF';
      } else {
        // Auto - Hide on desktop/non-touch devices, show on mobile
        if (isTouchDevice) {
          overlay.classList.remove('hidden');
        } else {
          overlay.classList.add('hidden');
        }
        if (btnToggleJoy) btnToggleJoy.textContent = '🎮 Joystick: AUTO';
      }
      this.updateMobileActionButtonsVisibility();
    };
    this.updateOverlayVisibility = updateOverlayVisibility;

    if (btnToggleJoy) {
      btnToggleJoy.addEventListener('click', () => {
        if (this.mobileControlsMode === 'auto') this.mobileControlsMode = 'always';
        else if (this.mobileControlsMode === 'always') this.mobileControlsMode = 'off';
        else this.mobileControlsMode = 'auto';
        updateOverlayVisibility();
        this.log(`Mobile Joystick mode: ${this.mobileControlsMode.toUpperCase()}`, "info");
      });
    }

    updateOverlayVisibility();

    // Joystick Touch Handlers
    if (joystickBase && joystickKnob) {
      const handleJoyStart = (clientX, clientY, touchId = null) => {
        const rect = joystickBase.getBoundingClientRect();
        this.joystickState.active = true;
        this.joystickState.touchId = touchId;
        this.joystickState.startX = rect.left + rect.width / 2;
        this.joystickState.startY = rect.top + rect.height / 2;
        joystickBase.classList.add('active');
        handleJoyMove(clientX, clientY);
      };

      const handleJoyMove = (clientX, clientY) => {
        if (!this.joystickState.active) return;
        const dx = clientX - this.joystickState.startX;
        const dy = clientY - this.joystickState.startY;
        const dist = Math.hypot(dx, dy);
        const maxR = this.joystickState.maxRadius;
        const angle = Math.atan2(dy, dx);
        const clampedDist = Math.min(dist, maxR);

        const knobX = Math.cos(angle) * clampedDist;
        const knobY = Math.sin(angle) * clampedDist;

        joystickKnob.style.transform = `translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px))`;

        // Normalize direction -1.0 to 1.0 (X: strafe left/right, Y: forward/back)
        this.joystickState.dirX = knobX / maxR;
        this.joystickState.dirY = knobY / maxR;
      };

      const handleJoyEnd = () => {
        this.joystickState.active = false;
        this.joystickState.touchId = null;
        this.joystickState.dirX = 0;
        this.joystickState.dirY = 0;
        joystickKnob.style.transform = 'translate(-50%, -50%)';
        joystickBase.classList.remove('active');
      };

      // Touch events on Joystick
      const startJoyTouch = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.joystickState.active) return;
        const touch = e.changedTouches[0];
        handleJoyStart(touch.clientX, touch.clientY, touch.identifier);
      };

      joystickBase.addEventListener('touchstart', startJoyTouch, { passive: false });
      const joyContainer = document.getElementById('joystick-left-container');
      if (joyContainer) {
        joyContainer.addEventListener('touchstart', startJoyTouch, { passive: false });
      }

      window.addEventListener('touchmove', (e) => {
        if (!this.joystickState.active) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.joystickState.touchId) {
            e.preventDefault();
            handleJoyMove(t.clientX, t.clientY);
            break;
          }
        }
      }, { passive: false });

      window.addEventListener('touchend', (e) => {
        if (!this.joystickState.active) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.joystickState.touchId) {
            handleJoyEnd();
            break;
          }
        }
      });

      window.addEventListener('touchcancel', (e) => {
        if (!this.joystickState.active) return;
        if (e && e.changedTouches) {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === this.joystickState.touchId) {
              handleJoyEnd();
              break;
            }
          }
        } else {
          handleJoyEnd();
        }
      });

      // Mouse fallback for testing joystick on desktop
      joystickBase.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        handleJoyStart(e.clientX, e.clientY);
        const onMouseMove = (ev) => handleJoyMove(ev.clientX, ev.clientY);
        const onMouseUp = () => {
          handleJoyEnd();
          window.removeEventListener('mousemove', onMouseMove);
          window.removeEventListener('mouseup', onMouseUp);
        };
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
      });
    }

    // Touch Look / Rotate on Viewport Canvas & Multi-Touch FPS Controls
    const canvasContainer = document.getElementById('canvas-container');
    if (canvasContainer) {
      this.pinchZoomState = {
        active: false,
        startDist: 0,
        lastDist: 0,
        lastTapTime: 0
      };

      const getTouchDist = (t1, t2) => {
        return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      };

      // Helper to check if currently in FPS Shooter mode or first-person view
      const checkIsFPS = () => {
        const ds = this.state.demoScene || '';
        const isSlotMachine = isSlotMachineDemo(ds);
        const isSlidingPuzzle = isSlidingPuzzleDemo(ds);
        const isPlinko = isPlinkoDemo(ds);
        const isRoulette = isRouletteDemo(ds) || (this.rouletteState && this.rouletteState.active);
        const isBingo = isBingoDemo(ds);
        const isPong = isPongDemo(ds);
        const isMoba = isMobaDemo(ds);
        return (this.state.cameraMode === 3 || this.state.cameraMode === 1 || isFpsDemo(ds)) && !isSlotMachine && !isSlidingPuzzle && !isPlinko && !isRoulette && !isBingo && !isPong && !isMoba;
      };

      canvasContainer.addEventListener('touchstart', (e) => {
        // If touch occurred inside any overlay dialog, buttons, or scrollable panels, do NOT trigger camera orbit
        if (e.target.closest && e.target.closest('.plinko-overlay-panel, .slot-machine-overlay-panel, .puzzle-overlay-panel, #fps-startup-overlay, .modal-overlay, .plinko-mobile-fab, button, input, select, textarea, #moba-shop-modal, #pong-mode-modal, .pong-modal-backdrop, .pong-modal-card, #joystick-left-container, #joystick-left-base, .joystick-container, .joystick-base, .mobile-action-pad, .btn-touch-action, .fps-floating-fire-btn')) {
          return;
        }
        e.preventDefault();

        const isFPS = checkIsFPS();
        const now = Date.now();

        if (isFPS) {
          // 🎮 FPS MULTI-TOUCH CONTROLS:
          // Fully concurrent dual-touch: Joystick thumb moves, Viewport thumb aims simultaneously!
          for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            if (touch.identifier === this.joystickState.touchId) continue;

            if (!this.touchLookState.active) {
              // Primary Look Finger: assigns this finger to direct look/aim
              this.touchLookState.active = true;
              this.touchLookState.touchId = touch.identifier;
              this.touchLookState.lastX = touch.clientX;
              this.touchLookState.lastY = touch.clientY;
              this.touchLookState.startX = touch.clientX;
              this.touchLookState.startY = touch.clientY;
              this.touchLookState.startTime = now;
              if (lookHint) lookHint.classList.add('faded');

              // Check for Double-Tap Shoot on this primary finger
              if (now - this.lastFpsTapTime < 350) {
                if (this.fpsFireOption !== 'keys_only') {
                  this.fireWeaponProjectile();
                }
              }
              this.lastFpsTapTime = now;
            } else if (touch.identifier !== this.touchLookState.touchId) {
              // SECONDARY FINGER TOUCHED DOWN WHILE AIMING!
              // Multi-Touch Tap to Shoot: fires weapon while continuing to aim with the first finger!
              this.fpsSecondaryFireTouchId = touch.identifier;
              if (this.fpsFireOption !== 'keys_only') {
                this.fireWeaponProjectile();
              }
            }
          }
          return;
        }

        // --- NON-FPS MODES (Plinko, Roulette, Showroom, Orbit Camera) ---
        const nonJoyTouches = [];
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier !== this.joystickState.touchId) {
            nonJoyTouches.push(e.touches[i]);
          }
        }

        // ✌️ Classic Two-Finger Pinch-to-Zoom Gesture (excludes joystick thumb)
        if (nonJoyTouches.length >= 2) {
          const t0 = nonJoyTouches[0];
          const t1 = nonJoyTouches[1];
          const dist = getTouchDist(t0, t1);
          this.pinchZoomState.active = true;
          this.pinchZoomState.startDist = dist;
          this.pinchZoomState.lastDist = dist;
          this.pinchZoomState.lastPinchTime = now;
          this.pinchZoomState.lastCenterX = (t0.clientX + t1.clientX) / 2;
          this.pinchZoomState.lastCenterY = (t0.clientY + t1.clientY) / 2;
          // Temporarily pause single-finger look to prevent jumpy camera yaw/pitch
          this.touchLookState.active = false;
          return;
        }

        // 👆 Single Finger Orbit Look or Double-Tap Zoom Reset (non-FPS)
        if (nonJoyTouches.length === 1) {
          // In MOBA demo, taps/clicks are dedicated to ground movement & abilities - never orbit look or double-tap camera reset!
          if (isMobaDemo(this.state.demoScene)) {
            return;
          }

          const touch = nonJoyTouches[0];
          const ds = this.state.demoScene || '';
          const isRoulette = isRouletteDemo(ds) || (this.rouletteState && this.rouletteState.active);

          if (now - this.pinchZoomState.lastTapTime < 320) {
            // Quick double tap resets camera on 3D table / orbit mode (excluding roulette)
            if (!isRoulette && (isPlinkoDemo(ds) || this.state.cameraMode === 0)) {
              const isMobile = this.isMobileDevice();
              this.state.camRadius = isMobile ? 5.2 : 4.6;
              this.state.camPitch = isMobile ? 0.08 : 0.1;
              this.state.camYaw = 0.0;
              this.state.camTarget[0] = 0.0;
              this.state.camTarget[1] = 1.35;
              this.state.camTarget[2] = 0.0;
              this.log("3D Plinko Camera View Reset to Default", "info");
            }
          }
          this.pinchZoomState.lastTapTime = now;

          if (isPongDemo(ds)) {
            const pongModal = document.getElementById('pong-mode-modal');
            if (pongModal && pongModal.style.display !== 'none') {
              return;
            }
            for (let i = 0; i < e.changedTouches.length; i++) {
              const t = e.changedTouches[i];
              if (t.identifier !== this.joystickState.touchId) {
                this.updatePongPointerMove(t);
              }
            }
            return;
          }

          if (touch.identifier !== this.joystickState.touchId && !this.touchLookState.active) {
            this.touchLookState.active = true;
            this.touchLookState.touchId = touch.identifier;
            this.touchLookState.lastX = touch.clientX;
            this.touchLookState.lastY = touch.clientY;
            this.touchLookState.startX = touch.clientX;
            this.touchLookState.startY = touch.clientY;
            this.touchLookState.startTime = now;
            if (lookHint) lookHint.classList.add('faded');
          }
        }
      }, { passive: false });

      const handleTouchMove = (e) => {
        const isFPS = checkIsFPS();

        if (isFPS) {
          // In FPS mode, ALWAYS track and update look if touchLookState is active, regardless of other touches!
          // Can move joystick with one finger and swipe camera look with another finger simultaneously!
          if (!this.touchLookState.active || this.touchLookState.touchId === null) return;
          const invX = this.state.invertMouseX ? -1 : 1;
          const invY = this.state.invertMouseY ? -1 : 1;

          for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            if (touch.identifier === this.touchLookState.touchId) {
              e.preventDefault();
              const dx = touch.clientX - this.touchLookState.lastX;
              const dy = touch.clientY - this.touchLookState.lastY;
              this.touchLookState.lastX = touch.clientX;
              this.touchLookState.lastY = touch.clientY;

              // Smooth FPS Swipe Look at the same time as joystick locomotion!
              this.state.camYaw += dx * 0.005 * invX;
              this.state.camPitch = Math.max(-1.5, Math.min(1.5, this.state.camPitch - dy * 0.005 * invY));
              break;
            }
          }
          return;
        }

        // --- NON-FPS MODES ---
        const nonJoyTouches = [];
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier !== this.joystickState.touchId) {
            nonJoyTouches.push(e.touches[i]);
          }
        }

        // ✌️ Universal Two-Finger Pinch-to-Zoom / Translation Gestures (non-FPS)
        if (nonJoyTouches.length >= 2) {
          if (e.target.closest && e.target.closest('.plinko-overlay-panel, .slot-machine-overlay-panel, .puzzle-overlay-panel, #fps-startup-overlay, .modal-overlay, .plinko-mobile-fab, button, input, select, textarea, #moba-shop-modal')) {
            return;
          }
          e.preventDefault();

          const t0 = nonJoyTouches[0];
          const t1 = nonJoyTouches[1];
          const currentDist = getTouchDist(t0, t1);
          const currentCenterX = (t0.clientX + t1.clientX) / 2;
          const currentCenterY = (t0.clientY + t1.clientY) / 2;

          if (!this.pinchZoomState.active) {
            this.pinchZoomState.active = true;
            this.pinchZoomState.startDist = currentDist;
            this.pinchZoomState.lastDist = currentDist;
            this.pinchZoomState.lastCenterX = currentCenterX;
            this.pinchZoomState.lastCenterY = currentCenterY;
          }

          const deltaDist = currentDist - this.pinchZoomState.lastDist;
          this.pinchZoomState.lastDist = currentDist;
          this.pinchZoomState.lastPinchTime = Date.now();

          // Two-Finger swipe translation (left-right and Z-depth panning) for Roulette
          const ds = this.state.demoScene || '';
          const isRoulette = isRouletteDemo(ds) || (this.rouletteState && this.rouletteState.active);
          const isTableGame = isRoulette || isPlinkoDemo(ds) || isMobaDemo(ds) || isPongDemo(ds) || isBingoDemo(ds) || isSlidingPuzzleDemo(ds) || isSlotMachineDemo(ds);

          if (isRoulette) {
            if (this.pinchZoomState.lastCenterX !== undefined && this.pinchZoomState.lastCenterY !== undefined) {
              const dx = currentCenterX - this.pinchZoomState.lastCenterX;
              const dy = currentCenterY - this.pinchZoomState.lastCenterY;

              const cosY = Math.cos(this.state.camYaw);
              const sinY = Math.sin(this.state.camYaw);
              // Camera right vector in XZ plane: [cosY, 0, -sinY]
              // Camera forward/depth vector in XZ plane: [-sinY, 0, -cosY]
              // Two fingers pan along X (left/right) and Z depth (forward/back) relative to camera!
              const panSens = 0.0035 * Math.max(0.8, this.state.camRadius);
              this.state.camTarget[0] += (-dx * cosY - dy * sinY) * panSens;
              this.state.camTarget[2] += (dx * sinY - dy * cosY) * panSens;

              // Keep within casino table arena bounds
              this.state.camTarget[0] = Math.max(-14.0, Math.min(14.0, this.state.camTarget[0]));
              this.state.camTarget[2] = Math.max(-14.0, Math.min(14.0, this.state.camTarget[2]));
            }
          }

          this.pinchZoomState.lastCenterX = currentCenterX;
          this.pinchZoomState.lastCenterY = currentCenterY;

          if (Math.abs(deltaDist) > 0.05) {
            const isMoba = isMobaDemo(ds) && this.mobaState && this.mobaState.playing;
            if (isMoba) {
              if (this.mobaState.zoomLevel === undefined) {
                this.mobaState.zoomLevel = this.isMobileDevice() ? 18.5 : 16.5;
              }
              const zoomSens = Math.max(0.018, 0.05 * (this.mobaState.zoomLevel / 16.0));
              this.mobaState.zoomLevel = Math.max(1.8, Math.min(32.0, this.mobaState.zoomLevel - deltaDist * zoomSens));
              this.showMobileZoomIndicator(this.mobaState.zoomLevel);
              return;
            }

            if (isRoulette) {
              // Deep zoom for Roulette wheel & ball inspection down to 0.20m; strictly remain in orbit mode
              const zoomSens = 0.014 * Math.max(0.35, this.state.camRadius * 0.22);
              this.state.camRadius = Math.max(0.20, Math.min(22.0, this.state.camRadius - deltaDist * zoomSens));
              this.showMobileZoomIndicator(this.state.camRadius, `Roulette View (${this.state.camRadius.toFixed(2)}m)`);
              return;
            }

            // In 3D Plinko table / Orbit Camera mode:
            if (this.state.cameraMode === 0 || isPlinkoDemo(ds) || isTableGame) {
              const zoomSens = 0.014 * Math.max(0.4, this.state.camRadius * 0.22);
              this.state.camRadius = Math.max(0.4, Math.min(26.0, this.state.camRadius - deltaDist * zoomSens));
              if (this.state.camRadius <= 0.6 && deltaDist > 0.4 && !isTableGame) {
                // Smooth transition into First-Person view
                this.state.cameraMode = 1;
                const camSelect = document.getElementById('camera-mode-select');
                if (camSelect) camSelect.value = "1";
                this.showMobileZoomIndicator(this.state.camRadius, 'First-Person Mode');
              } else {
                this.showMobileZoomIndicator(this.state.camRadius, `Orbit View (${this.state.camRadius.toFixed(1)}m)`);
              }
            } else if (this.state.cameraMode === 1) {
              // In First Person: pinch fingers together to zoom back out to Orbit
              if (deltaDist < -0.4) {
                this.state.cameraMode = 0;
                this.state.camRadius = 1.3;
                const camSelect = document.getElementById('camera-mode-select');
                if (camSelect) camSelect.value = "0";
                this.showMobileZoomIndicator(this.state.camRadius, 'Orbit View');
              }
            } else {
              this.state.moveSpeed = Math.max(0.5, Math.min(30.0, this.state.moveSpeed + deltaDist * 0.02));
              this.showMobileZoomIndicator(this.state.moveSpeed, `Cam Speed: ${this.state.moveSpeed.toFixed(1)} u/s`);
            }
          }
          return;
        }

        // 👆 Single Finger Orbit / Swipe Look (non-FPS)
        if (e.target.closest && e.target.closest('.plinko-overlay-panel, .slot-machine-overlay-panel, .puzzle-overlay-panel, #fps-startup-overlay, .modal-overlay, .plinko-mobile-fab, button, input, select, textarea, #moba-shop-modal, #pong-mode-modal, .pong-modal-backdrop, .pong-modal-card')) {
          return;
        }
        e.preventDefault();

        // In Pong demo, touch dragging moves the player paddle ("player pin") directly, NOT the camera orbit!
        if (isPongDemo(this.state.demoScene)) {
          const pongModal = document.getElementById('pong-mode-modal');
          if (pongModal && pongModal.style.display !== 'none') {
            return;
          }
          for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            if (touch.identifier !== this.joystickState.touchId) {
              this.updatePongPointerMove(touch);
            }
          }
          return;
        }

        if (isMobaDemo(this.state.demoScene)) return;
        if (!this.touchLookState.active || this.pinchZoomState.active) return;
        const invX = this.state.invertMouseX ? -1 : 1;
        const invY = this.state.invertMouseY ? -1 : 1;

        for (let i = 0; i < e.changedTouches.length; i++) {
          const touch = e.changedTouches[i];
          if (touch.identifier === this.touchLookState.touchId) {
            const dx = touch.clientX - this.touchLookState.lastX;
            const dy = touch.clientY - this.touchLookState.lastY;
            this.touchLookState.lastX = touch.clientX;
            this.touchLookState.lastY = touch.clientY;

            if (this.state.cameraMode === 0 || isPlinkoDemo(this.state.demoScene)) {
              // Orbit mode swipe
              this.state.camYaw += dx * 0.008 * invX;
              this.state.camPitch = Math.max(-1.45, Math.min(1.45, this.state.camPitch + dy * 0.008 * invY));
            } else {
              // First-Person swipe look
              this.state.camYaw += dx * 0.005 * invX;
              this.state.camPitch = Math.max(-1.5, Math.min(1.5, this.state.camPitch - dy * 0.005 * invY));
            }
            break;
          }
        }
      };

      canvasContainer.addEventListener('touchmove', (e) => {
        e._canvasMoveHandled = true;
        handleTouchMove(e);
      }, { passive: false });

      window.addEventListener('touchmove', (e) => {
        if (e._canvasMoveHandled) return;
        // Window listener ensures FPS look continues seamlessly even if finger moves over controls or edges
        if (checkIsFPS() && this.touchLookState.active) {
          handleTouchMove(e);
        }
      }, { passive: false });

      const endTouchLook = (e) => {
        const isFPS = checkIsFPS();

        if (isFPS) {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            if (touch.identifier === this.fpsSecondaryFireTouchId) {
              this.fpsSecondaryFireTouchId = null;
            }
            if (touch.identifier === this.touchLookState.touchId) {
              const dx = touch.clientX - (this.touchLookState.startX || 0);
              const dy = touch.clientY - (this.touchLookState.startY || 0);
              const dist = Math.hypot(dx, dy);
              const duration = Date.now() - (this.touchLookState.startTime || 0);

              // Quick stationary tap triggers shoot
              if (duration < 350 && dist < 15) {
                if (this.fpsFireOption !== 'dblclick' && this.fpsFireOption !== 'keys_only') {
                  this.fireWeaponProjectile();
                }
              }

              this.touchLookState.active = false;
              this.touchLookState.touchId = null;

              // Check if another touch is still on the canvas to seamlessly continue looking
              for (let j = 0; j < e.touches.length; j++) {
                const rem = e.touches[j];
                if (rem.identifier !== touch.identifier && rem.identifier !== this.joystickState.touchId && rem.identifier !== this.fpsSecondaryFireTouchId) {
                  this.touchLookState.active = true;
                  this.touchLookState.touchId = rem.identifier;
                  this.touchLookState.lastX = rem.clientX;
                  this.touchLookState.lastY = rem.clientY;
                  this.touchLookState.startX = rem.clientX;
                  this.touchLookState.startY = rem.clientY;
                  this.touchLookState.startTime = Date.now();
                  break;
                }
              }
            }
          }
          return;
        }

        // NON-FPS MODES:
        const nonJoyTouches = [];
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier !== this.joystickState.touchId) {
            nonJoyTouches.push(e.touches[i]);
          }
        }
        if (nonJoyTouches.length < 2) {
          this.pinchZoomState.active = false;
        }

        if (this.touchLookState.active) {
          let touchEnded = null;
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === this.touchLookState.touchId) {
              touchEnded = e.changedTouches[i];
              break;
            }
          }
          if (touchEnded) {
            const dx = touchEnded.clientX - (this.touchLookState.startX || 0);
            const dy = touchEnded.clientY - (this.touchLookState.startY || 0);
            const dist = Math.hypot(dx, dy);
            const duration = Date.now() - (this.touchLookState.startTime || 0);

            if (duration < 350 && dist < 15) {
              const ds = this.state.demoScene || '';
              if (isRouletteDemo(ds) || (this.rouletteState && this.rouletteState.active)) {
                this.handleRouletteClick(touchEnded.clientX, touchEnded.clientY);
              } else if (isSlidingPuzzleDemo(ds) && this.puzzleState) {
                this.handleSlidingPuzzleTouch(touchEnded.clientX, touchEnded.clientY);
              }
            }
          }
        }

        if (nonJoyTouches.length === 1 && !this.touchLookState.active) {
          // Seamless transition from pinch to single-touch orbit without camera jerk
          const remainingTouch = nonJoyTouches[0];
          if (remainingTouch.identifier !== this.joystickState.touchId) {
            this.touchLookState.active = true;
            this.touchLookState.touchId = remainingTouch.identifier;
            this.touchLookState.lastX = remainingTouch.clientX;
            this.touchLookState.lastY = remainingTouch.clientY;
            this.touchLookState.startX = remainingTouch.clientX;
            this.touchLookState.startY = remainingTouch.clientY;
            this.touchLookState.startTime = Date.now();
          }
        }
        if (!this.touchLookState.active) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === this.touchLookState.touchId) {
            this.touchLookState.active = false;
            this.touchLookState.touchId = null;
            break;
          }
        }
      };

      canvasContainer.addEventListener('touchend', endTouchLook, { passive: false });
      canvasContainer.addEventListener('touchcancel', endTouchLook, { passive: false });
      window.addEventListener('touchend', (e) => {
        if (this.touchLookState.active) {
          endTouchLook(e);
        }
      }, { passive: false });
      window.addEventListener('touchcancel', (e) => {
        if (this.touchLookState.active) {
          endTouchLook(e);
        }
      }, { passive: false });
    }

    // Mobile Action Pad Buttons
    const btnShoot = document.getElementById('btn-touch-shoot');
    const btnFloatingShoot = document.getElementById('fps-floating-fire-btn');
    const btnUp = document.getElementById('btn-touch-up');
    const btnDown = document.getElementById('btn-touch-down');
    const btnSprint = document.getElementById('btn-touch-sprint');
    const btnCam = document.getElementById('btn-touch-cam');
    const btnReset = document.getElementById('btn-touch-reset');

    const bindTouchButton = (elem, onDown, onUp) => {
      if (!elem) return;
      elem.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        elem.classList.add('active');
        onDown();
      }, { passive: false });

      elem.addEventListener('touchend', (e) => {
        e.preventDefault();
        e.stopPropagation();
        elem.classList.remove('active');
        onUp();
      }, { passive: false });

      elem.addEventListener('mousedown', (e) => {
        elem.classList.add('active');
        onDown();
      });

      window.addEventListener('mouseup', () => {
        elem.classList.remove('active');
        onUp();
      });
    };

    // SHOOT / FIRE (Mobile Action Pad & Floating Fire Buttons - Multi-Touch Independent)
    const setupShootButton = (elem) => {
      if (!elem) return;
      let buttonTouchId = null;

      const triggerFireStart = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
          if (e.changedTouches && e.changedTouches.length > 0) {
            buttonTouchId = e.changedTouches[0].identifier;
          }
        }
        elem.classList.add('active');
        elem.classList.add('firing');
        this.fireWeaponProjectile();
        if (!this.fpsAutoFireInterval) {
          this.fpsAutoFireInterval = setInterval(() => {
            this.fireWeaponProjectile();
          }, 160);
        }
      };

      const triggerFireEnd = (e) => {
        if (e && e.changedTouches && buttonTouchId !== null) {
          let matches = false;
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === buttonTouchId) {
              matches = true;
              break;
            }
          }
          if (!matches) return; // A different touch ended, keep firing!
        }
        buttonTouchId = null;
        elem.classList.remove('active');
        elem.classList.remove('firing');
        if (this.fpsAutoFireInterval) {
          clearInterval(this.fpsAutoFireInterval);
          this.fpsAutoFireInterval = null;
        }
      };

      elem.addEventListener('touchstart', triggerFireStart, { passive: false });
      elem.addEventListener('touchend', triggerFireEnd, { passive: false });
      elem.addEventListener('touchcancel', triggerFireEnd, { passive: false });
      window.addEventListener('touchend', triggerFireEnd, { passive: false });
      window.addEventListener('touchcancel', triggerFireEnd, { passive: false });

      elem.addEventListener('mousedown', triggerFireStart);
      window.addEventListener('mouseup', triggerFireEnd);
    };

    setupShootButton(btnShoot);
    setupShootButton(btnFloatingShoot);

    // JUMP / UP (Space key / E in Free-Fly)
    bindTouchButton(btnUp, () => {
      this.state.keys.space = true;
      this.state.keys.e = true;
    }, () => {
      this.state.keys.space = false;
      this.state.keys.e = false;
    });

    // DOWN / Descend (Q key in Free-Fly)
    bindTouchButton(btnDown, () => { this.state.keys.q = true; }, () => { this.state.keys.q = false; });

    // SPRINT Toggle (Shift)
    if (btnSprint) {
      btnSprint.addEventListener('click', (e) => {
        e.preventDefault();
        this.state.keys.shift = !this.state.keys.shift;
        if (this.state.keys.shift) {
          btnSprint.classList.add('active');
          this.log("Mobile Sprint Boost: ACTIVE (2.5x speed)", "info");
        } else {
          btnSprint.classList.remove('active');
          this.log("Mobile Sprint Boost: NORMAL speed", "info");
        }
      });
    }

    // CAMERA Mode Cycle
    if (btnCam) {
      btnCam.addEventListener('click', (e) => {
        e.preventDefault();
        const isMoba = isMobaDemo(this.state.demoScene) && this.mobaState && this.mobaState.playing;
        if (isMoba) {
          if (this.mobaState.zoomLevel === undefined) {
            this.mobaState.zoomLevel = this.isMobileDevice() ? 18.5 : 16.5;
          }
          if (this.mobaState.zoomLevel <= 3.5) {
            this.mobaState.zoomLevel = this.isMobileDevice() ? 18.5 : 16.5;
          } else {
            this.mobaState.zoomLevel = 2.2;
          }
          this.showMobileZoomIndicator(this.mobaState.zoomLevel);
          return;
        }

        this.state.cameraMode = (this.state.cameraMode + 1) % 3;
        const camSelect = document.getElementById('camera-mode-select');
        if (camSelect) camSelect.value = String(this.state.cameraMode);
        const modeNames = ["Arc Orbit", "First-Person", "6-DOF Free-Fly"];
        this.log(`Camera switched to [${modeNames[this.state.cameraMode]}]`, "cpp");
        const fpHelp = document.getElementById('fp-help');
        if (fpHelp) fpHelp.style.display = this.state.cameraMode !== 0 ? 'block' : 'none';
        this.showMobileZoomIndicator(this.state.camRadius, `Mode: ${modeNames[this.state.cameraMode]}`);
      });
    }

    // RESET Camera View
    if (btnReset) {
      btnReset.addEventListener('click', (e) => {
        e.preventDefault();
        this.state.camYaw = 0.0;
        this.state.camPitch = 0.25;
        this.state.camRadius = this.state.demoScene === 'matrix' ? 9.5 : 4.5;
        this.state.camPos[0] = 0; this.state.camPos[1] = 1.2; this.state.camPos[2] = this.state.camRadius;
        this.state.camTarget[0] = 0; this.state.camTarget[1] = 0; this.state.camTarget[2] = 0;
        this.log("Mobile camera pose reset.", "info");
        this.showMobileZoomIndicator(this.state.camRadius, 'Camera Reset');
      });
    }
    this.updateMobileActionButtonsVisibility();
  }

  showMobileZoomIndicator(zoomVal, customLabel = null) {
    let el = document.getElementById('mobile-zoom-indicator');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mobile-zoom-indicator';
      el.className = 'pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-black/85 backdrop-blur-md border border-cyan-400/50 text-cyan-300 px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wide shadow-2xl transition-opacity duration-300 opacity-0 flex items-center space-x-2';
      document.body.appendChild(el);
    }
    const isMoba = isMobaDemo(this.state.demoScene);
    let text = '';
    let icon = '🔍';
    if (customLabel) {
      text = customLabel;
      icon = customLabel.toLowerCase().includes('first') ? '🎥' : '🔄';
    } else if (isMoba) {
      if (zoomVal <= 3.5) {
        text = `First-Person View (${zoomVal.toFixed(1)}x)`;
        icon = '🎥';
      } else {
        text = `RTS Bird's-Eye View (${zoomVal.toFixed(1)}x)`;
        icon = '🗺️';
      }
    } else {
      text = `Zoom: ${zoomVal.toFixed(1)}m`;
    }
    el.innerHTML = `<span>${icon}</span> <span>${text}</span>`;
    el.style.opacity = '1';

    // Sync HUD button in MOBA overlay
    const camLabel = document.getElementById('moba-cam-label');
    const camIcon = document.getElementById('moba-cam-icon');
    if (camLabel && isMoba) {
      camLabel.textContent = zoomVal <= 3.5 ? 'CAM: 1ST PERSON' : 'CAM: RTS';
    }
    if (camIcon && isMoba) {
      camIcon.textContent = zoomVal <= 3.5 ? '🎥' : '🗺️';
    }

    if (this._zoomIndicatorTimer) clearTimeout(this._zoomIndicatorTimer);
    this._zoomIndicatorTimer = setTimeout(() => {
      if (el) el.style.opacity = '0';
    }, 1300);
  }


  isMobileDevice() {
    return /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
           (window.innerWidth <= 768 && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) ||
           window.innerWidth <= 640;
  }


  updateMobileActionButtonsVisibility() {
    const ds = this.state.demoScene || '';
    const isMoba = isMobaDemo(ds);
    const isRoulette = isRouletteDemo(ds);
    const isFPS = (isFpsDemo(ds) || this.state.cameraMode === 3) && !isMoba && !isRoulette;
    const isPong = isPongDemo(ds);

    const joyLeftContainer = document.getElementById('joystick-left-container');
    const overlay = document.getElementById('mobile-touch-overlay');
    if (isMoba || isRoulette) {
      if (joyLeftContainer) joyLeftContainer.style.display = 'none';
      if (overlay) overlay.classList.add('hidden');
      if (this.joystickState) {
        this.joystickState.active = false;
        this.joystickState.touchId = null;
        this.joystickState.dirX = 0;
        this.joystickState.dirY = 0;
      }
    } else {
      if (joyLeftContainer) joyLeftContainer.style.display = '';
    }

    const btnUp = document.getElementById('btn-touch-up');
    const btnDown = document.getElementById('btn-touch-down');
    const btnSprint = document.getElementById('btn-touch-sprint');
    const btnCam = document.getElementById('btn-touch-cam');
    const btnReset = document.getElementById('btn-touch-reset');
    const pad = document.getElementById('mobile-action-pad');

    // Adapt Joystick Label and Screen Touch Hint for Pong Table Rotation
    const joyLabel = document.querySelector('.joystick-label');
    const lookHintText = document.querySelector('.touch-look-text');
    const jN = document.querySelector('.j-axis.j-n');
    const jS = document.querySelector('.j-axis.j-s');
    const jW = document.querySelector('.j-axis.j-w');
    const jE = document.querySelector('.j-axis.j-e');
    if (joyLabel) {
      if (isPong) {
        joyLabel.textContent = '🕹️ ROTATE & TILT TABLE (PRO)';
        if (jN) jN.textContent = '▲ TILT';
        if (jS) jS.textContent = '▼ TILT';
        if (jW) jW.textContent = '◀ ROT';
        if (jE) jE.textContent = 'ROT ▶';
      } else if (isFPS) {
        joyLabel.textContent = 'JOYSTICK (WASD)';
        if (jN) jN.textContent = 'W';
        if (jS) jS.textContent = 'S';
        if (jW) jW.textContent = 'A';
        if (jE) jE.textContent = 'D';
      } else {
        joyLabel.textContent = 'JOYSTICK (ORBIT)';
        if (jN) jN.textContent = '▲';
        if (jS) jS.textContent = '▼';
        if (jW) jW.textContent = '◀';
        if (jE) jE.textContent = '▶';
      }
    }
    if (lookHintText) {
      if (isPong) {
        lookHintText.textContent = '🏓 JOYSTICK: ROTATE TABLE • TOUCH / DRAG: MOVE PADDLE';
      } else if (isFPS) {
        lookHintText.textContent = '👆 SWIPE CANVAS TO LOOK / ROTATE';
      } else {
        lookHintText.textContent = '👆 SWIPE CANVAS TO LOOK / ROTATE';
      }
    }
    const lookHintContainer = document.getElementById('touch-look-hint');
    if (lookHintContainer) {
      lookHintContainer.style.top = isPong ? '72px' : '20px';
    }

    if (isFPS) {
      if (btnUp) btnUp.style.display = 'block';
      if (btnSprint) btnSprint.style.display = 'block';
      if (btnDown) btnDown.style.display = 'none';
      if (btnCam) btnCam.style.display = 'none';
      if (btnReset) btnReset.style.display = 'none';
      if (pad) pad.style.display = 'flex';
    } else {
      if (btnUp) btnUp.style.display = 'none';
      if (btnSprint) btnSprint.style.display = 'none';
      if (btnDown) btnDown.style.display = 'none';
      if (btnCam) btnCam.style.display = 'none';
      if (btnReset) btnReset.style.display = 'none';
      if (pad) pad.style.display = 'none';
    }
  }

  handleSlidingPuzzleTouch(clientX, clientY) {
    const hit = this.raycastSlidingPuzzle(clientX, clientY);
    if (hit) {
      this.handleSlidingPuzzleClick(hit.r, hit.c);
    }
  }

}

export function registerInputController(EngineApp) {
  for (const key of Object.getOwnPropertyNames(InputControllerExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(InputControllerExtension.prototype, key)
      );
    }
  }
}
