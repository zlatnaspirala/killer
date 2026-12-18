import { killer } from "../src/index.js";
import { registerExtension } from './registerExtension.js';

export class SlidingPuzzleDemoExtension {
  activateDemo({ camSelect } = {}) {
    this.state.cameraMode = 0;
    if (camSelect) camSelect.value = '0';
    this.state.camRadius = 4.2;
    this.state.camPitch = 0.0;
    this.state.camYaw = 0.0;
    this.state.camTarget[0] = 0.0;
    this.state.camTarget[1] = 1.3;
    this.state.camTarget[2] = 0.0;
    this.updateFPSOverlays?.();
    this.log('Loaded Demo 04: Dynamic 3D Sliding Puzzle & UV Splitter', 'info');
    this.initSlidingPuzzleDemo();
  }

  renderDemoScene(progInfo, timestamp) {
    this.render3DSlidingPuzzle(progInfo, timestamp);
  }

  disposeDemo() {
    this.stopPuzzleWebcam?.();
    this.puzzleState = null;
    const overlay = document.getElementById('puzzle-overlay');
    const banner = document.getElementById('puzzle-banner');
    if (overlay) overlay.style.display = 'none';
    if (banner) banner.style.display = 'none';
  }

  initSlidingPuzzleDemo() {
    // Ensure high-quality PBR shader is selected so textures can be rendered
    this.state.activeShader = 0;
    this.state.fpsCheapMaterial = false;
    const shaderSelect = document.getElementById('shader-select');
    if (shaderSelect) shaderSelect.value = "0";

    if (!this.puzzleState) {
      this.puzzleState = {
        gridSize: 3,
        grid: [],
        originalImage: 'assets/textures/tex01.webp',
        uploadedImage: null,
        activeTexturePath: 'assets/textures/tex01.webp',
        texture: null,
        useWebcam: false,
        snapshotFrozen: false,
        webcamTexture: null,
        moves: 0,
        shuffled: false,
        solved: true,
        tilePositions: {},
        hoverR: -1,
        hoverC: -1
      };
      
      this.bindPuzzleUI();
    }
    
    this.resetPuzzleBoard();
  }

  bindPuzzleUI() {
    const sizeSelector = document.getElementById('puzzle-grid-size-selector');
    if (sizeSelector) {
      sizeSelector.addEventListener('click', (e) => {
        const btn = e.target.closest('.puzzle-size-btn');
        if (!btn) return;
        
        sizeSelector.querySelectorAll('.puzzle-size-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const size = parseInt(btn.dataset.size, 10);
        this.puzzleState.gridSize = size;
        this.resetPuzzleBoard();
        this.log(`Puzzle dimension reconfigured to: ${size}x${size} Grid (JS Solver Active)`, "info");
      });
    }

    const btnShuffle = document.getElementById('btn-puzzle-shuffle');
    if (btnShuffle) {
      btnShuffle.addEventListener('click', () => {
        this.shufflePuzzleBoard();
      });
    }

    const btnReset = document.getElementById('btn-puzzle-reset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this.resetPuzzleBoard();
      });
    }

    // Web Camera UI Controls for Live Puzzle Texture
    const btnWebcamToggle = document.getElementById('btn-puzzle-webcam-toggle');
    if (btnWebcamToggle) {
      btnWebcamToggle.addEventListener('click', () => {
        if (this.puzzleState.useWebcam) {
          this.stopPuzzleWebcam();
        } else {
          this.startPuzzleWebcam();
        }
      });
    }

    const btnWebcamSnap = document.getElementById('btn-puzzle-webcam-snap');
    if (btnWebcamSnap) {
      btnWebcamSnap.addEventListener('click', () => {
        this.freezePuzzleSnapshot();
      });
    }

    const btnWebcamLive = document.getElementById('btn-puzzle-webcam-live');
    if (btnWebcamLive) {
      btnWebcamLive.addEventListener('click', () => {
        this.resumePuzzleLive();
      });
    }

    const dropZone = document.getElementById('puzzle-drop-zone');
    const fileInput = document.getElementById('puzzle-image-file');

    if (dropZone && fileInput) {
      dropZone.addEventListener('click', () => fileInput.click());

      dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
      });

      dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
      });

      dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
          this.handlePuzzleImageFile(files[0]);
        }
      });

      fileInput.addEventListener('change', (e) => {
        const files = e.target.files;
        if (files && files.length > 0) {
          this.handlePuzzleImageFile(files[0]);
        }
      });
    }

    const presetGrid = document.getElementById('puzzle-preset-grid');
    if (presetGrid) {
      presetGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.puzzle-preset-card');
        if (!card) return;

        if (this.puzzleState.useWebcam) {
          this.stopPuzzleWebcam();
        }

        presetGrid.querySelectorAll('.puzzle-preset-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');

        const texPath = card.dataset.texture;
        this.puzzleState.activeTexturePath = texPath;
        this.puzzleState.uploadedImage = null;
        this.log(`Puzzle texture changed to preset: ${card.title || 'Preset Material'}`, "success");
      });
    }
  }

  startPuzzleWebcam() {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 640 }, facingMode: 'user' },
        audio: false
      }).then((stream) => {
        this.puzzleWebcamStream = stream;
        const video = document.getElementById('puzzle-webcam-video');
        if (video) {
          video.srcObject = stream;
          video.play();
          this.puzzleWebcamVideo = video;
        }
        this.puzzleState.useWebcam = true;
        this.puzzleState.snapshotFrozen = false;
        this.puzzleState.uploadedImage = null;

        const previewContainer = document.getElementById('puzzle-webcam-preview-container');
        if (previewContainer) previewContainer.style.display = 'block';

        const btnText = document.getElementById('puzzle-webcam-btn-text');
        if (btnText) btnText.textContent = "STOP LIVE CAMERA PUZZLE";

        const btnToggle = document.getElementById('btn-puzzle-webcam-toggle');
        if (btnToggle) {
          btnToggle.style.borderColor = "#ef4444";
          btnToggle.style.color = "#fca5a5";
        }

        const statusLabel = document.getElementById('puzzle-webcam-status-label');
        if (statusLabel) statusLabel.textContent = "LIVE STREAMING TO PUZZLE";

        const dot = document.getElementById('puzzle-webcam-dot');
        if (dot) dot.style.background = "#10b981";

        this.log("📹 Player Web Camera stream linked directly to 3D Puzzle GPU tiles!", "success");
      }).catch((err) => {
        this.log(`Web Camera access: ${err.message}`, "error");
      });
    } else {
      this.log("getUserMedia is not supported by your browser environment.", "error");
    }
  }

  stopPuzzleWebcam() {
    if (this.puzzleWebcamStream) {
      this.puzzleWebcamStream.getTracks().forEach(t => t.stop());
      this.puzzleWebcamStream = null;
    }
    this.puzzleState.useWebcam = false;
    this.puzzleState.snapshotFrozen = false;

    const previewContainer = document.getElementById('puzzle-webcam-preview-container');
    if (previewContainer) previewContainer.style.display = 'none';

    const btnText = document.getElementById('puzzle-webcam-btn-text');
    if (btnText) btnText.textContent = "START LIVE CAMERA PUZZLE";

    const btnToggle = document.getElementById('btn-puzzle-webcam-toggle');
    if (btnToggle) {
      btnToggle.style.borderColor = "#10b981";
      btnToggle.style.color = "#a7f3d0";
    }

    this.log("Web Camera disconnected from puzzle. Reverted to standard texture.", "info");
  }

  freezePuzzleSnapshot() {
    if (!this.puzzleState || !this.puzzleState.useWebcam) return;
    this.puzzleState.snapshotFrozen = true;
    const statusLabel = document.getElementById('puzzle-webcam-status-label');
    if (statusLabel) statusLabel.textContent = "SNAPSHOT FROZEN ON PUZZLE";
    const dot = document.getElementById('puzzle-webcam-dot');
    if (dot) dot.style.background = "#f59e0b";
    this.log("📸 Web Camera frame frozen as custom puzzle selfie!", "success");
  }

  resumePuzzleLive() {
    if (!this.puzzleState || !this.puzzleState.useWebcam) return;
    this.puzzleState.snapshotFrozen = false;
    const statusLabel = document.getElementById('puzzle-webcam-status-label');
    if (statusLabel) statusLabel.textContent = "LIVE STREAMING TO PUZZLE";
    const dot = document.getElementById('puzzle-webcam-dot');
    if (dot) dot.style.background = "#10b981";
    this.log("▶ Resumed live video feed streaming directly into puzzle!", "info");
  }

  raycastSlidingPuzzle(clientX, clientY) {
    if (!this.puzzleState) return null;
    const canvasRect = this.canvas.getBoundingClientRect();
    const mouseX = clientX - canvasRect.left;
    const mouseY = clientY - canvasRect.top;

    const N = this.puzzleState.gridSize;
    const tileW = 1.0 / N;
    const halfSize = 0.5;

    let bestR = -1;
    let bestC = -1;
    let minD = Infinity;

    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const wx = -halfSize + (c + 0.5) * tileW;
        const wy = 1.3 + (halfSize - (r + 0.5) * tileW);
        const wz = 0.0;

        const scr = this.project3DToScreen([wx, wy, wz]);
        if (scr) {
          const d = Math.hypot(scr.x - mouseX, scr.y - mouseY);
          if (d < minD) {
            minD = d;
            bestR = r;
            bestC = c;
          }
        }
      }
    }

    const scrCenter1 = this.project3DToScreen([0, 1.3, 0]);
    const scrCenter2 = this.project3DToScreen([tileW, 1.3, 0]);
    let threshold = 80;
    if (scrCenter1 && scrCenter2) {
      threshold = Math.hypot(scrCenter1.x - scrCenter2.x, scrCenter1.y - scrCenter2.y) * 0.72;
    }

    if (bestR !== -1 && minD <= Math.max(threshold, 30)) {
      return { r: bestR, c: bestC };
    }
    return null;
  }

  updatePuzzleHover(clientX, clientY) {
    const hit = this.raycastSlidingPuzzle(clientX, clientY);
    if (hit) {
      this.puzzleState.hoverR = hit.r;
      this.puzzleState.hoverC = hit.c;
      this.canvas.style.cursor = 'pointer';
    } else {
      this.puzzleState.hoverR = -1;
      this.puzzleState.hoverC = -1;
      this.canvas.style.cursor = 'default';
    }
  }

  handlePuzzleImageFile(file) {
    if (!file.type.startsWith('image/')) {
      this.log("Unsupported file type! Please upload an image.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      this.puzzleState.uploadedImage = dataUrl;
      this.createCustomPuzzleTexture(dataUrl);
      
      const presetGrid = document.getElementById('puzzle-preset-grid');
      if (presetGrid) {
        presetGrid.querySelectorAll('.puzzle-preset-card').forEach(c => c.classList.remove('active'));
      }
      this.log(`Successfully imported custom file: ${file.name} (${Math.round(file.size / 1024)} KB)`, "success");
    };
    reader.readAsDataURL(file);
  }

  createCustomPuzzleTexture(imageSource) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([120, 120, 120, 255]));

    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.puzzleState.texture = tex;
      this.log("Custom puzzle image successfully mapped to GPU WebGL sampler!", "success");
    };
    img.onerror = () => {
      this.log("Failed to process custom puzzle image texture mapping.", "error");
    };
    img.src = imageSource;
  }

  getTextureForPath(path) {
    if (this.puzzleState && this.puzzleState.useWebcam && this.puzzleState.webcamTexture) {
      return this.puzzleState.webcamTexture;
    }
    if (this.puzzleState && this.puzzleState.uploadedImage && this.puzzleState.texture) {
      return this.puzzleState.texture;
    }
    if (path.includes('tex01')) return this.textureCatalog['tex01'];
    if (path.includes('matrix1')) return this.textureCatalog['matrix1'];
    if (path.includes('dark-rock')) return this.textureCatalog['darkRock'] || this.textureCatalog['rust'];
    if (path.includes('floor1')) return this.textureCatalog['floor1'] || this.textureCatalog['wood'];
    if (path.includes('gold-2')) return this.textureCatalog['gold2'] || this.textureCatalog['whiteMetal2'];
    if (path.includes('xrp')) return this.textureCatalog['xrp'];
    return this.textureCatalog['tex01'];
  }

  resetPuzzleBoard() {
    const size = this.puzzleState.gridSize;
    this.puzzleState.grid = [];
    this.puzzleState.moves = 0;
    this.puzzleState.shuffled = false;
    this.puzzleState.solved = true;
    
    let id = 0;
    for (let r = 0; r < size; ++r) {
      const rowArr = [];
      for (let c = 0; c < size; ++c) {
        if (r === size - 1 && c === size - 1) {
          rowArr.push(-1); // Empty slot
        } else {
          rowArr.push(id++);
        }
      }
      this.puzzleState.grid.push(rowArr);
    }
    
    this.puzzleState.tilePositions = {};
    this.updatePuzzleUI();
  }

  shufflePuzzleBoard() {
    this.resetPuzzleBoard();
    const size = this.puzzleState.gridSize;
    
    // Simulate valid moves to guarantee solvability
    let emptyR = size - 1;
    let emptyC = size - 1;
    
    const iterations = size === 3 ? 150 : (size === 4 ? 250 : 400);
    for (let i = 0; i < iterations; ++i) {
      const moves = [];
      if (emptyR > 0) moves.push([-1, 0]);
      if (emptyR < size - 1) moves.push([1, 0]);
      if (emptyC > 0) moves.push([0, -1]);
      if (emptyC < size - 1) moves.push([0, 1]);
      
      const chosen = moves[Math.floor(Math.random() * moves.length)];
      const nextR = emptyR + chosen[0];
      const nextC = emptyC + chosen[1];
      
      this.puzzleState.grid[emptyR][emptyC] = this.puzzleState.grid[nextR][nextC];
      this.puzzleState.grid[nextR][nextC] = -1;
      
      emptyR = nextR;
      emptyC = nextC;
    }
    
    this.puzzleState.moves = 0;
    this.puzzleState.shuffled = true;
    this.puzzleState.solved = false;
    this.updatePuzzleUI();
    this.log("Puzzle grid successfully scrambled using solvable grid constraints!", "success");
    if (this.synth) this.synth.play('teleport');
  }

  checkPuzzleSolved() {
    const size = this.puzzleState.gridSize;
    let expectedId = 0;
    for (let r = 0; r < size; ++r) {
      for (let c = 0; c < size; ++c) {
        if (r === size - 1 && c === size - 1) {
          if (this.puzzleState.grid[r][c] !== -1) return false;
        } else {
          if (this.puzzleState.grid[r][c] !== expectedId++) return false;
        }
      }
    }
    return true;
  }

  handleSlidingPuzzleClick(clickR, clickC) {
    if (!this.puzzleState) return;

    const size = this.puzzleState.gridSize;
    if (clickR < 0 || clickR >= size || clickC < 0 || clickC >= size) return;
    if (this.puzzleState.grid[clickR][clickC] === -1) return;

    // Find empty slot
    let emptyR = -1, emptyC = -1;
    for (let r = 0; r < size; ++r) {
      for (let c = 0; c < size; ++c) {
        if (this.puzzleState.grid[r][c] === -1) {
          emptyR = r;
          emptyC = c;
          break;
        }
      }
      if (emptyR !== -1) break;
    }

    if (emptyR === -1) return;

    let moved = false;
    // Multi-tile sliding along column
    if (clickC === emptyC) {
      const step = clickR < emptyR ? 1 : -1;
      for (let r = emptyR; r !== clickR; r -= step) {
        this.puzzleState.grid[r][emptyC] = this.puzzleState.grid[r - step][emptyC];
      }
      this.puzzleState.grid[clickR][emptyC] = -1;
      moved = true;
    } 
    // Multi-tile sliding along row
    else if (clickR === emptyR) {
      const step = clickC < emptyC ? 1 : -1;
      for (let c = emptyC; c !== clickC; c -= step) {
        this.puzzleState.grid[emptyR][c] = this.puzzleState.grid[emptyR][c - step];
      }
      this.puzzleState.grid[emptyR][clickC] = -1;
      moved = true;
    }

    if (moved) {
      this.puzzleState.moves++;
      this.puzzleState.shuffled = true;
      
      const solved = this.checkPuzzleSolved();
      this.puzzleState.solved = solved;
      
      if (solved) {
        this.puzzleState.shuffled = false;
        this.log(`🏆 CONGRATULATIONS! Puzzle Solved in ${this.puzzleState.moves} moves!`, "success");
        if (this.synth) this.synth.play('kill_major');
      } else {
        if (this.synth) this.synth.play('shoot_rifle');
      }
      
      this.updatePuzzleUI();
    }
  }

  updatePuzzleUI() {
    const movesVal = document.getElementById('puzzle-moves-val');
    const statusVal = document.getElementById('puzzle-status-val');
    const statsSummary = document.getElementById('puzzle-stats-summary');
    
    if (movesVal) movesVal.textContent = this.puzzleState.moves;
    if (statusVal) {
      if (this.puzzleState.solved) {
        statusVal.textContent = "SOLVED";
        statusVal.style.color = "#10b981";
      } else {
        statusVal.textContent = "PLAYING";
        statusVal.style.color = "#38bdf8";
      }
    }
    if (statsSummary) {
      statsSummary.textContent = `Moves: ${this.puzzleState.moves} | Grid: ${this.puzzleState.gridSize}x${this.puzzleState.gridSize}`;
    }
  }

  // 🟢 Demo 11: 3D Plinko Cascade Implementation Methods

  render3DSlidingPuzzle(progInfo, timestamp) {
    const gl = this.gl;
    const ps = this.puzzleState;
    if (!ps) return;

    this.setupDefaultSceneLighting(progInfo);

    const cubeMesh = this.meshBuffers[1];
    const quadMesh = this.meshBuffers[5];
    if (!cubeMesh || !quadMesh) return;

    // Standard draw function helper (no inner allocation)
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
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);

      gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    const drawQuad = (px, py, pz, sx, sy, color, rough = 0.25, metal = 0.85, matType = 0) => {
      gl.bindVertexArray(quadMesh.vao);
      
      this.modelMatrix[0] = sx; this.modelMatrix[1] = 0; this.modelMatrix[2] = 0; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = sy; this.modelMatrix[6] = 0; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = 0; this.modelMatrix[9] = 0; this.modelMatrix[10] = 1.0; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = px; this.modelMatrix[13] = py; this.modelMatrix[14] = pz; this.modelMatrix[15] = 1;

      killer.Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);

      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.1);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);

      gl.drawElements(gl.TRIANGLES, quadMesh.indexCount, gl.UNSIGNED_SHORT, 0);
    };

    // 1. Draw elegant Backboard frame behind the sliding puzzle board
    // Backboard is positioned at [0.0, 1.3, -0.05] with scale [1.03, 1.03, 0.02] (giving slightly wider margins)
    drawCube(0.0, 1.3, -0.05, 1.03, 1.03, 0.02, [0.08, 0.1, 0.14], 0.35, 0.15, 0);

    // 2. Render each active tile block
    const N = ps.gridSize;
    const tileW = 1.0 / N;
    const halfSize = 0.5;
    
    // Scale for standard tile block, leaving 0% spacer gap (Unit size 1.0)
    const tileScaleX = tileW;
    const tileScaleY = tileW;

    // Update live Web Camera texture if active and streaming
    if (ps.useWebcam && this.puzzleWebcamVideo && this.puzzleWebcamVideo.readyState >= 2 && !ps.snapshotFrozen) {
      if (!ps.webcamTexture) {
        ps.webcamTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, ps.webcamTexture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      gl.bindTexture(gl.TEXTURE_2D, ps.webcamTexture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.puzzleWebcamVideo);
    }

    // Bind texture
    const activeTex = this.getTextureForPath(ps.activeTexturePath);
    if (activeTex && progInfo.uUseTexMaps) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, activeTex);
      if (progInfo.uAlbedoMap) gl.uniform1i(progInfo.uAlbedoMap, 2);
      if (progInfo.uPbrMap) gl.uniform1i(progInfo.uPbrMap, 2);
      gl.uniform1i(progInfo.uUseTexMaps, 1);
    } else if (progInfo.uUseTexMaps) {
      gl.uniform1i(progInfo.uUseTexMaps, 0);
    }

    for (let r = 0; r < N; ++r) {
      for (let c = 0; c < N; ++c) {
        const id = ps.grid[r][c];
        if (id === -1) continue; // Skip rendering for empty cell

        // Original location to map slice uv
        const origR = Math.floor(id / N);
        const origC = id % N;

        // Initialize smooth animation target coordinate
        if (!ps.tilePositions[id]) {
          ps.tilePositions[id] = { cx: c, cy: r };
        }
        const pos = ps.tilePositions[id];
        
        // Fast asymptotic lerping towards grid slots
        pos.cx += (c - pos.cx) * 0.16;
        pos.cy += (r - pos.cy) * 0.16;

        // Map to world positions
        const worldX = -halfSize + (pos.cx + 0.5) * tileW;
        const worldY = 1.3 + (halfSize - (pos.cy + 0.5) * tileW);

        // Bind custom scale and offset for texture slices (mirror horizontally if user webcam)
        const uScale = [1.0 / N, 1.0 / N];
        const uOffset = ps.useWebcam ? [(N - 1 - origC) / N, (N - 1 - origR) / N] : [origC / N, (N - 1 - origR) / N];
        if (progInfo.uUvScale) gl.uniform2fv(progInfo.uUvScale, uScale);
        if (progInfo.uUvOffset) gl.uniform2fv(progInfo.uUvOffset, uOffset);

        const isHovered = (ps.hoverR === r && ps.hoverC === c);
        const tileColor = isHovered ? [1.15, 1.15, 1.15] : [1.0, 1.0, 1.0];
        const tileZ = isHovered ? 0.012 : 0.0;

        // Render flat quad sliced tile block with pristine finish
        drawQuad(worldX, worldY, tileZ, tileScaleX, tileScaleY, tileColor, 0.15, 0.05, 0);
      }
    }

    // Reset uniforms
    if (progInfo.uUvScale) gl.uniform2f(progInfo.uUvScale, 0.0, 0.0);
    if (progInfo.uUvOffset) gl.uniform2f(progInfo.uUvOffset, 0.0, 0.0);
    if (progInfo.uUseTexMaps) gl.uniform1i(progInfo.uUseTexMaps, 0);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

}

export function registerSlidingPuzzleDemo(target) {
  return registerExtension(target, SlidingPuzzleDemoExtension);
}
