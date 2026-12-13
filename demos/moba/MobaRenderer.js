import { killer } from "../../index.js";

export class MobaRendererExtension {
  drawHeroSacredCircle(progInfo, heroName, team, pos, timestamp, isLocal = false) {
    if (!this.sacredHeroMeshes) return;

    // In MOBA only: Replace Erika's under foot sacred symbol with dynamic golden vortex spiral effect!
    const isMoba = killer.isMobaDemo(this.state.demoScene);
    if (heroName === 'Erika' && isMoba) {
      this.drawErikaSpiralEffect(progInfo, team, pos, timestamp, isLocal);
      return;
    }

    const mesh = this.sacredHeroMeshes[heroName] || this.sacredHeroMeshes.Arissa;
    if (!mesh) return;

    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);

    const heroThemeColors = {
      Monster: [1.0, 0.02, 0.04],       // Pure Crimson Red
      Arissa: [1.0, 0.03, 0.05],        // Pure Sacred Crimson Red (Pentagram)
      'Woman Mobile': [0.05, 0.35, 1.0], // Pure Royal Sapphire Blue
      Bot: [1.0, 0.82, 0.02],           // Pure Solar Gold / Amber
      Erika: [0.0, 0.95, 1.0],          // Pure Electric Cyan
      Skeletonz: [0.86, 0.06, 1.0]      // Pure Amethyst Violet
    };

    const baseColor = heroThemeColors[heroName] || [0.9, 0.9, 0.3];
    const teamTint = team === 'RED' ? [1.0, 0.25, 0.2] : [0.25, 0.5, 1.0];
    const finalColor = [
      baseColor[0] * 0.75 + teamTint[0] * 0.25,
      baseColor[1] * 0.75 + teamTint[1] * 0.25,
      baseColor[2] * 0.75 + teamTint[2] * 0.25
    ];

    const spinSpeed = 0.00075;
    const spin = timestamp * spinSpeed * (team === 'RED' ? 1 : -1);
    const pulse = (isLocal ? 1.35 : 1.15) + Math.sin(timestamp * 0.004 + pos[0]) * 0.08;
    const cosS = Math.cos(spin) * pulse;
    const sinS = Math.sin(spin) * pulse;

    this.instanceMatrix[0] = cosS;  this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinS; this.instanceMatrix[3] = 0;
    this.instanceMatrix[4] = 0;     this.instanceMatrix[5] = 0.03; this.instanceMatrix[6] = 0;  this.instanceMatrix[7] = 0;
    this.instanceMatrix[8] = sinS;  this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosS; this.instanceMatrix[11] = 0;
    // Lift outer ring above road level to remain beautifully visible on cobblestones
    const baseY = typeof pos[1] === 'number' ? pos[1] : 0.0;
    this.instanceMatrix[12] = pos[0]; this.instanceMatrix[13] = baseY + 0.075; this.instanceMatrix[14] = pos[2]; this.instanceMatrix[15] = 1.0;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const alphaVal = 0.36 + 0.08 * Math.sin(timestamp * 0.003);
    if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, alphaVal);

    killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
    gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
    if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
    if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.15);
    if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.85);
    if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(finalColor));
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);

    if (isLocal && this.meshBuffers[6]) {
      const innerRing = this.meshBuffers[6];
      gl.bindVertexArray(innerRing.vao);
      const revSpin = -spin * 1.5;
      const cR = Math.cos(revSpin) * 0.65, sR = Math.sin(revSpin) * 0.65;
      this.instanceMatrix[0] = cR;  this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sR; this.instanceMatrix[3] = 0;
      this.instanceMatrix[4] = 0;   this.instanceMatrix[5] = 0.035; this.instanceMatrix[6] = 0;  this.instanceMatrix[7] = 0;
      this.instanceMatrix[8] = sR;  this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cR; this.instanceMatrix[11] = 0;
      // Lift inner ring above road level to remain beautifully visible on cobblestones
      this.instanceMatrix[12] = pos[0]; this.instanceMatrix[13] = baseY + 0.08; this.instanceMatrix[14] = pos[2]; this.instanceMatrix[15] = 1.0;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(baseColor));
      if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, alphaVal * 0.9);
      gl.drawElements(gl.TRIANGLES, innerRing.indexCount, gl.UNSIGNED_SHORT, 0);
    }
    if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
    gl.disable(gl.BLEND);
  }

  drawErikaSpiralEffect(progInfo, team, pos, timestamp, isLocal = false, customScale = null) {
    const spiralMesh = (this.sacredHeroMeshes && this.sacredHeroMeshes.ErikaSpiral) ||
                       (this.sacredHeroMeshes && this.sacredHeroMeshes.Erika);
    if (!spiralMesh) return;

    const gl = this.gl;
    const isPedestal = customScale !== null;
    const baseY = typeof pos[1] === 'number' ? pos[1] : 0.0;
    const yPos = isPedestal ? baseY : (baseY + 0.075);
    const yThick = isPedestal ? 0.028 : 0.03;

    // Erika Sorceress Mystic Cyan / Arcane Teal Palette with team tint
    const baseColor = [0.0, 0.95, 1.0]; // Pure Electric Sorceress Cyan
    const teamTint = team === 'RED' ? [1.0, 0.25, 0.2] : [0.15, 0.55, 1.0];
    const finalColor = [
      baseColor[0] * 0.78 + teamTint[0] * 0.22,
      baseColor[1] * 0.78 + teamTint[1] * 0.22,
      baseColor[2] * 0.78 + teamTint[2] * 0.22
    ];

    // Scale calculation: exact same dimension logic as all other heroes
    const effScale = isPedestal
      ? customScale
      : ((isLocal ? 1.35 : 1.15) + Math.sin(timestamp * 0.004 + pos[0]) * 0.08);

    // Swirling vortex dynamics: smooth, hypnotic rotation
    const spinSpeed = isPedestal ? 0.0008 : 0.0009;
    const vortexSpin = timestamp * spinSpeed * (team === 'RED' ? 1 : -1);
    const cS = Math.cos(vortexSpin) * effScale;
    const sS = Math.sin(vortexSpin) * effScale;

    // 1. PRIMARY SPIRAL DISC - translucent swirling mystic mandala
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const spiralAlpha = isPedestal ? 0.75 : (0.35 + 0.08 * Math.sin(timestamp * 0.004));

    gl.bindVertexArray(spiralMesh.vao);
    this.instanceMatrix[0] = cS;   this.instanceMatrix[1] = 0;      this.instanceMatrix[2] = -sS;  this.instanceMatrix[3] = 0;
    this.instanceMatrix[4] = 0;    this.instanceMatrix[5] = yThick; this.instanceMatrix[6] = 0;    this.instanceMatrix[7] = 0;
    this.instanceMatrix[8] = sS;   this.instanceMatrix[9] = 0;      this.instanceMatrix[10] = cS;  this.instanceMatrix[11] = 0;
    this.instanceMatrix[12] = pos[0]; this.instanceMatrix[13] = yPos; this.instanceMatrix[14] = pos[2]; this.instanceMatrix[15] = 1.0;

    killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
    gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
    if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
    if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, isPedestal ? 0.35 : 0.15);
    if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, isPedestal ? 0.15 : 0.85);
    if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(finalColor));
    if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, spiralAlpha);
    gl.drawElements(gl.TRIANGLES, spiralMesh.indexCount, gl.UNSIGNED_SHORT, 0);

    // 2. INNER ACCENT RING for local hero in gameplay (identical to other heroes using meshBuffers[6])
    if (isLocal && !isPedestal && this.meshBuffers && this.meshBuffers[6]) {
      const innerRing = this.meshBuffers[6];
      gl.bindVertexArray(innerRing.vao);
      const revSpin = -vortexSpin * 1.5;
      const cR = Math.cos(revSpin) * 0.65, sR = Math.sin(revSpin) * 0.65;
      this.instanceMatrix[0] = cR;  this.instanceMatrix[1] = 0;      this.instanceMatrix[2] = -sR;  this.instanceMatrix[3] = 0;
      this.instanceMatrix[4] = 0;   this.instanceMatrix[5] = 0.035;  this.instanceMatrix[6] = 0;    this.instanceMatrix[7] = 0;
      this.instanceMatrix[8] = sR;  this.instanceMatrix[9] = 0;      this.instanceMatrix[10] = cR;  this.instanceMatrix[11] = 0;
      this.instanceMatrix[12] = pos[0]; this.instanceMatrix[13] = baseY + 0.08; this.instanceMatrix[14] = pos[2]; this.instanceMatrix[15] = 1.0;
      killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(baseColor));
      if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, spiralAlpha * 0.85);
      gl.drawElements(gl.TRIANGLES, innerRing.indexCount, gl.UNSIGNED_SHORT, 0);
    }
    if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
    gl.disable(gl.BLEND);
  }


  renderMobaScene(progInfo, timestamp) {
    const gl = this.gl;
    if (!this.mobaState || !progInfo) return;

    // Reset standard opaque 3D states to avoid stale translucent blending
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);

    // Main Light follows player hero (exact middle of screen) with big radius covering almost whole screen
    const pCenterPos = (this.mobaState && this.mobaState.playing && this.mobaState.currentPos) ? this.mobaState.currentPos : [0, 0, 0];
    const isLobby = !this.mobaState.playing;

    if (progInfo.uLightDir) {
      gl.uniform3fv(progInfo.uLightDir, new Float32Array(isLobby ? [0.45, 0.85, 0.25] : [0.35, 0.92, 0.4]));
    }
    // Atmospheric dark night lighting for MOBA gameplay (moody moonlight), refined studio key in lobby
    if (progInfo.uLightColor) {
      gl.uniform3fv(progInfo.uLightColor, new Float32Array(isLobby ? [1.10, 1.05, 1.00] : [0.242, 0.231, 0.275]));
    }
    if (progInfo.uFillLightDir) {
      gl.uniform3fv(progInfo.uFillLightDir, new Float32Array(isLobby ? [-0.5, 0.6, -0.4] : [-0.4, 0.65, -0.35]));
    }
    if (progInfo.uFillLightColor) {
      gl.uniform3fv(progInfo.uFillLightColor, new Float32Array(isLobby ? [0.35, 0.38, 0.45] : [0.088, 0.099, 0.132]));
    }

    // Mobile-adaptive positioning metrics: on mobile portrait screens, bring trees and backdrop closer to center
    const canvasW = this.canvas.width || 1280;
    const canvasH = this.canvas.height || 720;
    const mobaAspect = canvasW / (canvasH || 1);
    const isPortrait = mobaAspect < 1.0;
    const treeDistX = isPortrait ? Math.max(1.10, Math.min(1.42, mobaAspect * 2.35)) : (mobaAspect < 1.4 ? 2.6 : (mobaAspect < 1.6 ? 3.4 : 4.4));
    const treeBaseY = isPortrait ? -0.22 : -0.55;
    const treeZ = isPortrait ? -3.4 : -5.4;
    const treeScale = isPortrait ? 0.95 : 1.22;

    if (progInfo.uNumPointLights && progInfo.pointLights) {
      gl.uniform1i(progInfo.uNumPointLights, 4);
      const activeProjectiles = (this.mobaState && this.mobaState.projectiles) ? this.mobaState.projectiles : [];
      const proj0 = activeProjectiles[0] || null;
      const proj1 = activeProjectiles[1] || null;

      const u0 = progInfo.pointLights[0];
      if (u0) {
        // Spotlight 0: Studio key light in lobby, localized hero lantern in gameplay
        if (u0.pos) gl.uniform3fv(u0.pos, new Float32Array(isLobby ? [0.0, 3.4, 4.0] : [pCenterPos[0], pCenterPos[1] + 4.5, pCenterPos[2]]));
        if (u0.color) gl.uniform3fv(u0.color, new Float32Array(isLobby ? [1.05, 1.02, 0.98] : [0.65, 0.60, 0.55]));
        if (u0.intensity) gl.uniform1f(u0.intensity, isLobby ? 5.8 : 3.84);
        if (u0.radius) gl.uniform1f(u0.radius, isLobby ? 16.0 : 10.8);
      }
      const u1 = progInfo.pointLights[1];
      if (u1) {
        if (isLobby) {
          // Spotlight 1: Balanced soft fill light in lobby menu
          if (u1.pos) gl.uniform3fv(u1.pos, new Float32Array([0.0, 2.5, -4.5]));
          if (u1.color) gl.uniform3fv(u1.color, new Float32Array([0.40, 0.45, 0.55]));
          if (u1.intensity) gl.uniform1f(u1.intensity, 2.4);
          if (u1.radius) gl.uniform1f(u1.radius, 12.0);
        } else if (proj0) {
          const pFlicker = Math.sin(timestamp * 0.02) * 0.6;
          if (u1.pos) gl.uniform3fv(u1.pos, new Float32Array([proj0.x, (proj0.y || 1.0) + 0.35, proj0.z]));
          if (u1.color) gl.uniform3fv(u1.color, new Float32Array([1.6, 0.8, 0.1]));
          if (u1.intensity) gl.uniform1f(u1.intensity, 4.5 + pFlicker);
          if (u1.radius) gl.uniform1f(u1.radius, 6.0);
        } else {
          if (u1.pos) gl.uniform3fv(u1.pos, new Float32Array([0.0, 4.0, 0.0]));
          if (u1.color) gl.uniform3fv(u1.color, new Float32Array([0.32, 0.50, 0.80]));
          if (u1.intensity) gl.uniform1f(u1.intensity, 2.42);
          if (u1.radius) gl.uniform1f(u1.radius, 22.0);
        }
      }
      const u2 = progInfo.pointLights[2];
      if (u2) {
        if (isLobby) {
          // Left Tree Crimson Ambient Spotlight
          if (u2.pos) gl.uniform3fv(u2.pos, new Float32Array([-treeDistX, 2.2, treeZ + 1.2]));
          if (u2.color) gl.uniform3fv(u2.color, new Float32Array([1.25, 0.35, 0.20]));
          if (u2.intensity) gl.uniform1f(u2.intensity, 4.2);
          if (u2.radius) gl.uniform1f(u2.radius, 12.0);
        } else if (proj1) {
          const pFlicker = Math.cos(timestamp * 0.025) * 0.6;
          if (u2.pos) gl.uniform3fv(u2.pos, new Float32Array([proj1.x, (proj1.y || 1.0) + 0.35, proj1.z]));
          if (u2.color) gl.uniform3fv(u2.color, new Float32Array([1.6, 0.8, 0.1]));
          if (u2.intensity) gl.uniform1f(u2.intensity, 4.5 + pFlicker);
          if (u2.radius) gl.uniform1f(u2.radius, 6.0);
        } else {
          if (u2.pos) gl.uniform3fv(u2.pos, new Float32Array([-52.5, 4.5, -52.5]));
          if (u2.color) gl.uniform3fv(u2.color, new Float32Array([0.85, 0.32, 0.15]));
          if (u2.intensity) gl.uniform1f(u2.intensity, 2.42);
          if (u2.radius) gl.uniform1f(u2.radius, 22.0);
        }
      }
      const u3 = progInfo.pointLights[3];
      if (u3) {
        if (isLobby) {
          // Right Tree Sapphire Ambient Spotlight
          if (u3.pos) gl.uniform3fv(u3.pos, new Float32Array([treeDistX, 2.2, treeZ + 1.2]));
          if (u3.color) gl.uniform3fv(u3.color, new Float32Array([0.30, 0.55, 1.25]));
          if (u3.intensity) gl.uniform1f(u3.intensity, 4.2);
          if (u3.radius) gl.uniform1f(u3.radius, 12.0);
        } else {
          if (u3.pos) gl.uniform3fv(u3.pos, new Float32Array([52.5, 4.5, 52.5]));
          if (u3.color) gl.uniform3fv(u3.color, new Float32Array([0.18, 0.55, 0.95]));
          if (u3.intensity) gl.uniform1f(u3.intensity, 2.42);
          if (u3.radius) gl.uniform1f(u3.radius, 22.0);
        }
      }
    }
    if (progInfo.uNumSpotLights) {
      gl.uniform1i(progInfo.uNumSpotLights, 0);
    }

    // Render Ground plate (undulating forest terrain with small hills during gameplay only; removed in lobby for pure pitch-black abyss)
    const groundMesh = this.mobaTerrainMesh || this.meshBuffers[1];
    if (groundMesh && !isLobby) {
      gl.bindVertexArray(groundMesh.vao);

      if (this.mobaTerrainMesh && groundMesh === this.mobaTerrainMesh) {
        // Procedural terrain mesh has baked 3D coordinates and heights for the entire map
        this.instanceMatrix[0] = 1.0; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 1.0; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 1.0; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = 0; this.instanceMatrix[13] = 0; this.instanceMatrix[14] = 0; this.instanceMatrix[15] = 1.0;
      } else {
        // Fallback cube scaled wide for terrain
        this.instanceMatrix[0] = 160.0; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.1; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 160.0; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = 0; this.instanceMatrix[13] = -0.05; this.instanceMatrix[14] = 0; this.instanceMatrix[15] = 1.0;
      }

      killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);

      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.90);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.10, 0.18, 0.11])); // Forest deep green rock & fertile soil base
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Cheap material: simple clean color, let dynamic lighting provide realism

      gl.drawElements(gl.TRIANGLES, groundMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Restore default material type
    }

    // Render Lobby Setup view Lineup
    if (!this.mobaState.playing) {
      const list = ['Arissa', 'Bot', 'Erika', 'Monster', 'Skeletonz', 'Woman Mobile'];
      let selectedIdx = list.indexOf(this.mobaState.selectedHero);
      if (selectedIdx === -1) selectedIdx = 0;

      if (this.mobaCarouselX === undefined) {
        this.mobaCarouselX = selectedIdx;
      }
      this.mobaCarouselX += (selectedIdx - this.mobaCarouselX) * 0.12;

      const pedestalMesh = this.meshBuffers[7]; // Circular disk surface
      const ringMesh = this.meshBuffers[6];     // Pulsing concentric ring
      const particleMesh = this.meshBuffers[0]; // Orbiting particles
      const trunkMesh = this.mobaBranchedTrunkMesh || this.mobaTreeTrunkMesh || this.meshBuffers[1];
      const sharpBranchesMesh = this.mobaSharpBranchesMesh || this.mobaOakCanopyMesh || this.meshBuffers[0];

      // --- PASS 1: OPAQUE HERO MODELS, OBSIDIAN PEDESTALS & DECORATIVE BACKGROUND TREES ---
      
      const drawLobbyCrown = (progInfo, pos, scale, rotY, bIdx) => {
        const ringMesh = this.meshBuffers[6]; // Ring mesh for crown rim
        const crownMesh = this.meshBuffers[0]; // Sphere/gem mesh
        if (!ringMesh) return;
        const gl = this.gl;

        const cPulse = 1.0 + 0.05 * Math.sin(timestamp * 0.003 + bIdx);
        const crSc = scale * cPulse;
        const cosR = Math.cos(rotY) * crSc;
        const sinR = Math.sin(rotY) * crSc;

        // 1. Imperial Golden Crown Base Rim
        gl.bindVertexArray(ringMesh.vao);
        this.instanceMatrix[0] = cosR; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = crSc * 0.45; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinR; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = pos[0]; this.instanceMatrix[13] = pos[1]; this.instanceMatrix[14] = pos[2]; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.22);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.85);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.0, 0.85, 0.18])); // Radiant pure gold
        gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // 2. Crown Points / Jewels (4 imperial spikes around the crown)
        if (crownMesh) {
          gl.bindVertexArray(crownMesh.vao);
          for (let sp = 0; sp < 4; sp++) {
            const spAng = rotY + sp * (Math.PI * 0.5);
            const spRad = crSc * 0.72;
            const sx = pos[0] + Math.cos(spAng) * spRad;
            const sz = pos[2] + Math.sin(spAng) * spRad;
            const sy = pos[1] + crSc * 0.22;

            this.instanceMatrix[0] = crSc * 0.16; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = crSc * 0.38; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = crSc * 0.16; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = sx; this.instanceMatrix[13] = sy; this.instanceMatrix[14] = sz; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.1, 0.9, 0.25]));
            gl.drawElements(gl.TRIANGLES, crownMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }

          // Center Crown Ruby Jewel (glowing talisman)
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12);
          this.instanceMatrix[0] = crSc * 0.18; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = crSc * 0.24; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = crSc * 0.18; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = pos[0]; this.instanceMatrix[13] = pos[1] + crSc * 0.12; this.instanceMatrix[14] = pos[2]; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([2.2, 0.12, 0.08])); // Glowing blood ruby
          gl.drawElements(gl.TRIANGLES, crownMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }
      };

      const drawLobbyRaven = (progInfo, pos, yaw, bIdx) => {
        const bodyMesh = this.meshBuffers[0]; // Sphere mesh
        if (!bodyMesh) return;

        const gl = this.gl;
        gl.bindVertexArray(bodyMesh.vao);

        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);

        // Raven breathing/bobbing animation
        const rBob = 0.005 * Math.sin(timestamp * 0.0028 + bIdx * 2.3);
        const ry = pos[1] + rBob;

        // 1. Draw Body (elongated dark charcoal sphere)
        this.instanceMatrix[0] = cosY * 0.038; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinY * 0.054; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.028; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinY * 0.038; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosY * 0.054; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = pos[0]; this.instanceMatrix[13] = ry + 0.015; this.instanceMatrix[14] = pos[2]; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.88);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.05);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.025, 0.025, 0.035]));
        gl.drawElements(gl.TRIANGLES, bodyMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // 2. Draw Head (small dark sphere offset upwards and forwards)
        const hTurn = 0.22 * Math.sin(timestamp * 0.0018 + bIdx * 1.6);
        const hCos = Math.cos(yaw + hTurn);
        const hSin = Math.sin(yaw + hTurn);
        const hx = pos[0] + sinY * 0.022;
        const hz = pos[2] + cosY * 0.022;
        const hy = ry + 0.038;

        this.instanceMatrix[0] = hCos * 0.022; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -hSin * 0.022; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.022; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = hSin * 0.022; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = hCos * 0.022; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = hx; this.instanceMatrix[13] = hy; this.instanceMatrix[14] = hz; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.025, 0.025, 0.035]));
        gl.drawElements(gl.TRIANGLES, bodyMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // 3. Draw Beak (pointed cone pointing forwards from head)
        const bx = hx + hSin * 0.016;
        const bz = hz + hCos * 0.016;
        const by = hy - 0.003;

        this.instanceMatrix[0] = hCos * 0.006; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -hSin * 0.016; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.006; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = hSin * 0.006; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = hCos * 0.016; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = bx; this.instanceMatrix[13] = by; this.instanceMatrix[14] = bz; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.01, 0.01, 0.012]));
        gl.drawElements(gl.TRIANGLES, bodyMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // 4. Draw Ominous Glowing Red Eyes (glowing magical particles)
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12); // Neon emissive glow material

        // Left eye
        const lex = hx - hCos * 0.008 + hSin * 0.012;
        const ley = hy + 0.004;
        const lez = hz + hSin * 0.008 + hCos * 0.012;
        this.instanceMatrix[0] = 0.004; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.004; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.004; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = lex; this.instanceMatrix[13] = ley; this.instanceMatrix[14] = lez; this.instanceMatrix[15] = 1.0;
        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([2.8, 0.04, 0.01])); // Glowing red eye
        gl.drawElements(gl.TRIANGLES, bodyMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Right eye
        const rex = hx + hCos * 0.008 + hSin * 0.012;
        const rey = hy + 0.004;
        const rez = hz - hSin * 0.008 + hCos * 0.012;
        this.instanceMatrix[12] = rex; this.instanceMatrix[13] = rey; this.instanceMatrix[14] = rez;
        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        gl.drawElements(gl.TRIANGLES, bodyMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Restore default material shader state
      };

      // Render Two Distant Trees in the Lobby Background (Mobile-Adaptive, with Crowns and Ravens on branches)
      if (trunkMesh && sharpBranchesMesh) {
        // 1. Red-tinted Left Tree (Trunk + Central Canopy)
        this.drawBotMeshPart(
          progInfo, 
          trunkMesh, 
          [-treeDistX, treeBaseY, treeZ], 
          0.0, 
          0, 0, 0, 
          treeScale, treeScale, treeScale, 
          [0.18, 0.12, 0.08], 
          0.85, 0.0
        );
        this.drawBotMeshPart(
          progInfo, 
          sharpBranchesMesh, 
          [-treeDistX, treeBaseY + 1.55 * treeScale, treeZ], 
          0.0, 
          0, 0, 0, 
          treeScale, treeScale, treeScale, 
          [0.12, 0.06, 0.06], // Deep gothic red-charred canopy
          0.88, 0.04
        );

        // Secondary Branch Crowns, Ornate Golden Crowns & Ravens for Left Tree
        if (this.mobaBranchTips && this.mobaBranchTips.length > 0) {
          for (let bIdx = 0; bIdx < this.mobaBranchTips.length; bIdx++) {
            const tip = this.mobaBranchTips[bIdx];
            if (!tip || tip.length < 3) continue;
            const tipX = -treeDistX + tip[0] * treeScale;
            const tipY = treeBaseY + tip[1] * treeScale;
            const tipZ = treeZ + tip[2] * treeScale;
            const cSc = treeScale * 0.45;
            const branchRot = bIdx * 1.05;

            // Secondary sharp branch cluster crown
            this.drawBotMeshPart(
              progInfo,
              sharpBranchesMesh,
              [tipX, tipY, tipZ],
              branchRot,
              0, 0, 0,
              cSc, cSc, cSc,
              [0.11, 0.05, 0.05],
              0.88, 0.04
            );

            // Add Ornate Golden Crowns on branch crowns
            if (bIdx % 2 === 0) {
              const crownPos = [tipX, tipY + cSc * 0.15, tipZ];
              drawLobbyCrown(progInfo, crownPos, cSc * 0.38, branchRot + timestamp * 0.0005, bIdx);
            }

            // Add Resting Ravens perched on branches / crowns
            if (bIdx % 2 === 1 || bIdx === 0) {
              const ravenPos = [tipX, tipY + cSc * (bIdx % 2 === 0 ? 0.32 : 0.14), tipZ];
              const ravenYaw = branchRot + Math.PI * 0.5 + Math.sin(timestamp * 0.001 + bIdx) * 0.2;
              drawLobbyRaven(progInfo, ravenPos, ravenYaw, bIdx);
            }
          }
        }

        // 2. Blue-tinted Right Tree (Trunk + Central Canopy)
        this.drawBotMeshPart(
          progInfo, 
          trunkMesh, 
          [treeDistX, treeBaseY, treeZ], 
          0.0, 
          0, 0, 0, 
          treeScale, treeScale, treeScale, 
          [0.18, 0.12, 0.08], 
          0.85, 0.0
        );
        this.drawBotMeshPart(
          progInfo, 
          sharpBranchesMesh, 
          [treeDistX, treeBaseY + 1.55 * treeScale, treeZ], 
          0.0, 
          0, 0, 0, 
          treeScale, treeScale, treeScale, 
          [0.06, 0.08, 0.12], // Deep gothic blue-charred canopy
          0.88, 0.04
        );

        // Secondary Branch Crowns, Ornate Golden Crowns & Ravens for Right Tree
        if (this.mobaBranchTips && this.mobaBranchTips.length > 0) {
          for (let bIdx = 0; bIdx < this.mobaBranchTips.length; bIdx++) {
            const tip = this.mobaBranchTips[bIdx];
            if (!tip || tip.length < 3) continue;
            const tipX = treeDistX + tip[0] * treeScale;
            const tipY = treeBaseY + tip[1] * treeScale;
            const tipZ = treeZ + tip[2] * treeScale;
            const cSc = treeScale * 0.45;
            const branchRot = bIdx * 1.05;

            // Secondary sharp branch cluster crown
            this.drawBotMeshPart(
              progInfo,
              sharpBranchesMesh,
              [tipX, tipY, tipZ],
              branchRot,
              0, 0, 0,
              cSc, cSc, cSc,
              [0.05, 0.07, 0.11],
              0.88, 0.04
            );

            // Add Ornate Golden Crowns on branch crowns
            if (bIdx % 2 === 0) {
              const crownPos = [tipX, tipY + cSc * 0.15, tipZ];
              drawLobbyCrown(progInfo, crownPos, cSc * 0.38, branchRot - timestamp * 0.0005, bIdx);
            }

            // Add Resting Ravens perched on branches / crowns
            if (bIdx % 2 === 1 || bIdx === 2) {
              const ravenPos = [tipX, tipY + cSc * (bIdx % 2 === 0 ? 0.32 : 0.14), tipZ];
              const ravenYaw = branchRot + Math.PI * 0.5 + Math.sin(timestamp * 0.001 + bIdx) * 0.2;
              drawLobbyRaven(progInfo, ravenPos, ravenYaw, bIdx);
            }
          }
        }
      }

      for (let i = 0; i < list.length; i++) {
        const heroName = list[i];
        const posX = (i - this.mobaCarouselX) * 2.4;
        
        // Organic floating/breathing wave offset on the Y-axis so heroes look animated, alive and hovering!
        const bobOffset = 0.05 * Math.sin(timestamp * 0.0022 + i * 1.6);
        const charPos = [posX, bobOffset, 0.0];
        
        // Gentle rotation of the character mesh to show off the gorgeous 3D model
        const charYaw = timestamp * 0.0012 + i * 0.6;
        
        const distToCenter = Math.abs(i - this.mobaCarouselX);
        const scale = Math.max(0.65, 1.25 - distToCenter * 0.35);

        const glbPath = {
          Arissa: 'assets/models/moba-characters/arissa.glb',
          Bot: 'assets/models/moba-characters/bot.glb',
          Erika: 'assets/models/moba-characters/erika.glb',
          Monster: 'assets/models/moba-characters/monster.glb',
          Skeletonz: 'assets/models/moba-characters/skeletonz.glb',
          'Woman Mobile': 'assets/models/moba-characters/woman-mobile.glb'
        }[heroName];

        const model = (this.mobaHeroModels && this.mobaHeroModels[glbPath]);

        // Distinct vibrant saturated theme colors for each hero (Red, Green, Blue, Gold, Cyan, Violet)
        const themeColor = {
          Monster: [1.0, 0.02, 0.04],       // Pure Vivid Crimson Red
          Arissa: [1.0, 0.03, 0.05],        // Pure Sacred Crimson Red (Pentagram)
          'Woman Mobile': [0.05, 0.35, 1.0], // Pure Vivid Royal Sapphire Blue
          Bot: [1.0, 0.82, 0.02],           // Pure Vivid Solar Gold / Amber
          Erika: [0.0, 0.95, 1.0],          // Pure Vivid Electric Cyan
          Skeletonz: [0.86, 0.06, 1.0]      // Pure Vivid Amethyst Violet
        }[heroName] || [0.2, 0.85, 1.0];

        // 1. Sleek dark obsidian pedestal on the bottom of GLB legs
        if (pedestalMesh) {
          gl.bindVertexArray(pedestalMesh.vao);
          const pedRadius = 0.95 * scale;
          this.instanceMatrix[0] = pedRadius; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.025; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = pedRadius; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = posX; this.instanceMatrix[13] = 0.012; this.instanceMatrix[14] = 0.0; this.instanceMatrix[15] = 1.0;

          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.30);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.50);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.01, 0.01, 0.015]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
          gl.drawElements(gl.TRIANGLES, pedestalMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // 2. Concentric pulsing theme ring around the circle surface
        if (ringMesh) {
          gl.bindVertexArray(ringMesh.vao);
          const pulse = 1.0 + 0.09 * Math.sin(timestamp * 0.0035 + i * 1.5);
          const ringRad = 1.05 * scale * pulse;
          const spin = timestamp * 0.0008;
          const cosS = Math.cos(spin), sinS = Math.sin(spin);

          this.instanceMatrix[0] = cosS * ringRad; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinS * ringRad; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.04; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinS * ringRad; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosS * ringRad; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = posX; this.instanceMatrix[13] = 0.02; this.instanceMatrix[14] = 0.0; this.instanceMatrix[15] = 1.0;

          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.40);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.15);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(themeColor));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
          gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // 2b. Sacred Geometry Magic Circle on pedestal floor
        if (heroName === 'Erika') {
          // In MOBA only: Replace Erika's under foot sacred symbol with dynamic golden vortex spiral effect (matching other heroes' dimensions)
          this.drawErikaSpiralEffect(progInfo, 'BLUE', [posX, 0.024, 0.0], timestamp, distToCenter < 0.6, 0.85 * scale);
        } else {
          const sacredMesh = this.sacredHeroMeshes && this.sacredHeroMeshes[heroName];
          if (sacredMesh) {
            gl.bindVertexArray(sacredMesh.vao);
            const sacredSpin = timestamp * 0.0006 * (i % 2 === 0 ? 1 : -1);
            const cSec = Math.cos(sacredSpin) * (0.85 * scale);
            const sSec = Math.sin(sacredSpin) * (0.85 * scale);

            this.instanceMatrix[0] = cSec; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sSec; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.028; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = sSec; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cSec; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = posX; this.instanceMatrix[13] = 0.024; this.instanceMatrix[14] = 0.0; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.35);
            if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.15);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(themeColor));
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
            gl.drawElements(gl.TRIANGLES, sacredMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }

        // 3. Render Hero Character with authentic UV textures, organic hover height and idle skeletal animation
        if (model && model.soldierMesh) {
          if (model.soldierSkeletonData) {
            try {
              // Apply unique staggered animation timers per carousel index so they are asynchronous and beautifully alive!
              const skinMatrices = this.evaluateSpecificSkeleton(model.soldierSkeletonData, timestamp * 0.0016 + i * 3.3, 'idle');
              if (skinMatrices) {
                this.updateGenericMeshBuffer(model.soldierMesh, model.soldierSkeletonData, skinMatrices);
              }
            } catch (skErr) {
              // Safe fallback: continue rendering hero mesh even if animation evaluation encounters an unexpected frame
            }
          }
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.9);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);
          this.drawBotMeshPart(progInfo, model.soldierMesh, charPos, charYaw, 0, 0, 0, scale, scale, scale, [1.0, 1.0, 1.0], 0.0, 0.0, 0, 0.0);
        } else {
          const sphereMesh = this.meshBuffers[0];
          if (sphereMesh) {
            gl.bindVertexArray(sphereMesh.vao);
            const size = 1.0 * scale;
            const rotateSpeed = 1.5;
            const angle = timestamp * 0.001 * rotateSpeed;
            const cosY = Math.cos(angle), sinY = Math.sin(angle);

            this.instanceMatrix[0] = cosY * size; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinY * size; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = size; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = sinY * size; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosY * size; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = posX; this.instanceMatrix[13] = 0.5 * size + bobOffset; this.instanceMatrix[14] = 0.0; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(themeColor));
            gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }
      }

      // --- PASS 2: ADDITIVE GLOW & BLEND PASS FOR BACKGROUND EFFECTS, PARTICLES, PROJECTILES & TRAILS ---
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Radiant additive blend with true alpha transparency
      gl.depthMask(false);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12); // Neon emissive glow material
      if (progInfo.uUseTexMaps) gl.uniform1i(progInfo.uUseTexMaps, 0); // Disallow model texture leakage into VFX

      // 🎇 RENDER CRAZY LOBBY BACKGROUND: Flying Sacred Geometry Projectiles & Ambient Falling Star Particles!
      const projMesh = (this.sacredSpellMeshes && (this.sacredSpellMeshes.nova || this.sacredSpellMeshes.ultimateCircle)) || this.meshBuffers[0];
      const activeProjMesh = this.meshBuffers[0]; // fallback sphere mesh for ambient particles
      if (projMesh) {
        gl.bindVertexArray(projMesh.vao);

        const projSpin = timestamp * 0.0035;
        const cosP = Math.cos(projSpin);
        const sinP = Math.sin(projSpin);

        // Projectile trajectory bounds linked adaptively to the Left & Right tree positions:
        const pStartX = -treeDistX * 1.08;
        const pEndX = treeDistX * 1.08;
        const pSpanX = pEndX - pStartX;

        // A. Flying Red Sacred Geometry Projectile (arcs from left tree to right tree across screen)
        const loopTime1 = (timestamp * 0.00095) % 4.0; // loops every ~4s
        const p1 = loopTime1 / 4.0;
        const px1 = pStartX + p1 * pSpanX;
        const py1 = treeBaseY + 2.4 - p1 * 1.0 + Math.sin(p1 * Math.PI) * 2.2; // beautiful high arc
        const pz1 = treeZ + Math.cos(p1 * Math.PI) * 1.2;

        const pScale1 = 0.055; // Small just like particles!
        this.instanceMatrix[0] = cosP * pScale1; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinP * pScale1; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = pScale1; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinP * pScale1; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosP * pScale1; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = px1; this.instanceMatrix[13] = py1; this.instanceMatrix[14] = pz1; this.instanceMatrix[15] = 1.0;
        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.8, 0.05, 0.02])); // Pure glowing RED
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.9);
        gl.drawElements(gl.TRIANGLES, projMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Render Red projectile trailing particles (small spinning red sacred geometry slices)
        for (let j = 1; j <= 4; j++) {
          const lag = j * 0.028;
          const lagP = Math.max(0.0, p1 - lag);
          const lx = pStartX + lagP * pSpanX;
          const ly = treeBaseY + 2.4 - lagP * 1.0 + Math.sin(lagP * Math.PI) * 2.2;
          const lz = treeZ + Math.cos(lagP * Math.PI) * 1.2;
          const tScale = 0.038 * (1.0 - j * 0.18);

          const lagSpin = projSpin - j * 0.15;
          const cosL = Math.cos(lagSpin);
          const sinL = Math.sin(lagSpin);

          this.instanceMatrix[0] = cosL * tScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinL * tScale; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = tScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinL * tScale; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosL * tScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = lx; this.instanceMatrix[13] = ly; this.instanceMatrix[14] = lz; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.2, 0.10, 0.04])); // Pure RED spark tail
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.6 * (1.0 - j * 0.2));
          gl.drawElements(gl.TRIANGLES, projMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // B. Flying Red Sacred Geometry Projectile (arcs from right tree to left tree across screen)
        const loopTime2 = ((timestamp * 0.00095) + 2.0) % 4.0; // offset by 2s so projectiles alternate
        const p2 = loopTime2 / 4.0;
        const px2 = pEndX - p2 * pSpanX; // flies from right to left
        const py2 = treeBaseY + 2.4 - p2 * 1.0 + Math.sin(p2 * Math.PI) * 2.2; // beautiful high arc
        const pz2 = treeZ - Math.cos(p2 * Math.PI) * 1.2;

        const pScale2 = 0.055; // Small just like particles!
        const projSpinB = -projSpin;
        const cosPB = Math.cos(projSpinB);
        const sinPB = Math.sin(projSpinB);

        this.instanceMatrix[0] = cosPB * pScale2; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinPB * pScale2; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = pScale2; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinPB * pScale2; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosPB * pScale2; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = px2; this.instanceMatrix[13] = py2; this.instanceMatrix[14] = pz2; this.instanceMatrix[15] = 1.0;
        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.8, 0.05, 0.02])); // Pure glowing RED core
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.9);
        gl.drawElements(gl.TRIANGLES, projMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Render Red projectile trailing particles (small spinning red sacred geometry slices)
        for (let j = 1; j <= 4; j++) {
          const lag = j * 0.028;
          const lagP = Math.max(0.0, p2 - lag);
          const lx = pEndX - lagP * pSpanX;
          const ly = treeBaseY + 2.4 - lagP * 1.0 + Math.sin(lagP * Math.PI) * 2.2;
          const lz = treeZ - Math.cos(lagP * Math.PI) * 1.2;
          const tScale = 0.038 * (1.0 - j * 0.18);

          const lagSpinB = projSpinB + j * 0.15;
          const cosLB = Math.cos(lagSpinB);
          const sinLB = Math.sin(lagSpinB);

          this.instanceMatrix[0] = cosLB * tScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinLB * tScale; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = tScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinLB * tScale; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosLB * tScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = lx; this.instanceMatrix[13] = ly; this.instanceMatrix[14] = lz; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.2, 0.10, 0.04])); // Pure RED spark tail
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.6 * (1.0 - j * 0.2));
          gl.drawElements(gl.TRIANGLES, projMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // C. Ambient Falling Magic particles from the sky (Magical Trouble/Tumble) - Smaller and pure RED!
        if (activeProjMesh) {
          gl.bindVertexArray(activeProjMesh.vao);
          const isLobbyCheap = !!(this.state.fpsCheapMaterial || this.isMobileDevice());
          const totalAmbientParticles = isLobbyCheap ? 10 : 25;
          for (let p = 0; p < totalAmbientParticles; p++) {
            const startY = 6.5;
            const py = startY - ((timestamp * 0.00065 + p * 0.32) % 7.5); // wraps around
            const px = Math.sin(timestamp * 0.00045 + p * 3.33) * (treeDistX * 1.15);
            const pz = treeZ + Math.cos(timestamp * 0.00025 + p * 2.15) * 1.5;
            const pScale = 0.006 + (p % 3) * 0.002; // Smaller particles (was 0.012+)

            this.instanceMatrix[0] = pScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = pScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = pScale; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = px; this.instanceMatrix[13] = py; this.instanceMatrix[14] = pz; this.instanceMatrix[15] = 1.0;
            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);

            const sparkColor = [1.8, 0.03, 0.02]; // Pure radiant RED
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(sparkColor));
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.55 * (1.0 - (startY - py) / 7.5));
            gl.drawElements(gl.TRIANGLES, activeProjMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }
      }

      const isLobbyCheap = !!(this.state.fpsCheapMaterial || this.isMobileDevice());
      if (!this._mobaLobbyColorBuf) this._mobaLobbyColorBuf = new Float32Array(3);

      for (let i = 0; i < list.length; i++) {
        const heroName = list[i];
        const posX = (i - this.mobaCarouselX) * 2.4;
        const distToCenter = Math.abs(i - this.mobaCarouselX);
        if (distToCenter > (isLobbyCheap ? 1.5 : 3.0)) continue; // In cheap material mode, cull off-center carousel heroes
        const scale = Math.max(0.65, 1.25 - distToCenter * 0.35);

        // Distinct, saturated chromatic neon colors for each hero (pure Red, Green, Blue, Gold, Cyan, Violet)
        const themeColor = {
          Monster: [1.0, 0.02, 0.04],       // Pure Vivid Crimson Red
          Arissa: [1.0, 0.03, 0.05],        // Pure Sacred Crimson Red (Pentagram)
          'Woman Mobile': [0.05, 0.35, 1.0], // Pure Vivid Royal Sapphire Blue
          Bot: [1.0, 0.82, 0.02],           // Pure Vivid Solar Gold / Amber
          Erika: [0.0, 0.95, 1.0],          // Pure Vivid Electric Cyan
          Skeletonz: [0.86, 0.06, 1.0]      // Pure Vivid Amethyst Violet
        }[heroName] || [0.2, 0.85, 1.0];

        this._mobaLobbyColorBuf[0] = themeColor[0];
        this._mobaLobbyColorBuf[1] = themeColor[1];
        this._mobaLobbyColorBuf[2] = themeColor[2];

        // 1. Orbiting Luminous Particles: Tiny, transparent glowing motes (no large gray balls) - Smaller and pure RED!
        if (particleMesh) {
          gl.bindVertexArray(particleMesh.vao);
          const numParticles = isLobbyCheap ? 3 : 6;
          for (let p = 0; p < numParticles; p++) {
            const isAscending = (p % 2 === 0);
            const orbitDir = isAscending ? 1 : -1;
            const pAngle = timestamp * 0.0022 * orbitDir + p * (Math.PI * 2 / numParticles) + i * 0.85;
            const pRad = (0.75 + 0.15 * Math.sin(timestamp * 0.0032 + p * 1.6)) * scale;
            const normHeight = isAscending ? (p / (numParticles - 1)) : (1.0 - p / (numParticles - 1));
            const pY = 0.14 + (normHeight * 1.92 + Math.sin(timestamp * 0.0028 + p) * 0.14) * scale;
            const pX = posX + Math.cos(pAngle) * pRad;
            const pZ = Math.sin(pAngle) * pRad;
            
            // Ultra-tiny particle scale (delicate red sparkling motes)
            const pSize = (0.0035 + 0.001 * Math.sin(timestamp * 0.0045 + p)) * scale;

            // Layer A: Translucent soft colored blur aura
            const auraSize = pSize * 2.2;
            this.instanceMatrix[0] = auraSize; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = auraSize; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = auraSize; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = pX; this.instanceMatrix[13] = pY; this.instanceMatrix[14] = pZ; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.25); // Transparent soft halo
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.8, 0.03, 0.02])); // Pure red halo
            gl.drawElements(gl.TRIANGLES, particleMesh.indexCount, gl.UNSIGNED_SHORT, 0);

            // Layer B: Luminous transparent inner spark core (skipped in cheap mode to halve particle draw calls)
            if (!isLobbyCheap) {
              this.instanceMatrix[0] = pSize; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
              this.instanceMatrix[4] = 0; this.instanceMatrix[5] = pSize; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
              this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = pSize; this.instanceMatrix[11] = 0;
              this.instanceMatrix[12] = pX; this.instanceMatrix[13] = pY; this.instanceMatrix[14] = pZ; this.instanceMatrix[15] = 1.0;

              killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
              gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
              if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
              if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.80); // Transparent core
              if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.8, 0.03, 0.02])); // Pure red core
              gl.drawElements(gl.TRIANGLES, particleMesh.indexCount, gl.UNSIGNED_SHORT, 0);
            }
          }
        }

        // 2. SACRED GEOMETRY SYMBOLISM SCANNER GOING FROM HEAD TO FOOT WITH INSTANCED TRAILS
        if (distToCenter <= 1.2) {
          const sacredSymbolMesh = (heroName === 'Erika' && this.sacredHeroMeshes && this.sacredHeroMeshes.ErikaSpiral)
            ? this.sacredHeroMeshes.ErikaSpiral
            : ((this.sacredHeroMeshes && this.sacredHeroMeshes[heroName]) || ringMesh);
          const footY = 0.04;
          const headY = 2.15 * (scale / 1.25);
          const scanCycle = 3.6; // Fluid sinusoidal vertical scan cycle
          const scanPhase = timestamp * 0.001 * (Math.PI * 2 / scanCycle) + i * 0.5;
          const scanNorm = Math.sin(scanPhase) * 0.5 + 0.5; // 0.0 at feet, 1.0 at head
          const scanY = footY + scanNorm * (headY - footY); // Continuously traverses between head and foot
          const scanVel = Math.cos(scanPhase);             // Positive moving up, negative moving down

          // Body contour scaling that hugs the hero silhouette
          const bodyContour = 0.88 + 0.16 * Math.sin(scanNorm * Math.PI);
          const baseRadius = 0.96 * scale * bodyContour;

          // A) INSTANCED TRAIL DRAWS: Crisp holographic ribbon slices
          const NUM_TRAILS = isLobbyCheap ? 2 : 5;
          for (let tr = NUM_TRAILS; tr >= 1; tr--) {
            const lagY = scanY + tr * 0.046 * (scanVel >= 0 ? -1 : 1);
            if (lagY < footY - 0.03 || lagY > headY + 0.06) continue;

            const trSpin = (timestamp * 0.0018) - tr * 0.15 * (scanVel >= 0 ? 1 : -1);
            const trTaper = 1.0 - (tr / (NUM_TRAILS + 1.0)) * 0.18;
            const trRadius = baseRadius * trTaper;
            const cTr = Math.cos(trSpin) * trRadius;
            const sTr = Math.sin(trSpin) * trRadius;
            const trAlpha = Math.pow(1.0 - tr / (NUM_TRAILS + 1.0), 1.6) * 0.35;

            // Instanced draw of the Hero's unique Sacred Symbol for trail slice
            if (sacredSymbolMesh) {
              gl.bindVertexArray(sacredSymbolMesh.vao);
              this.instanceMatrix[0] = cTr; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sTr; this.instanceMatrix[3] = 0;
              this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.024; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
              this.instanceMatrix[8] = sTr; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cTr; this.instanceMatrix[11] = 0;
              this.instanceMatrix[12] = posX; this.instanceMatrix[13] = lagY; this.instanceMatrix[14] = 0.0; this.instanceMatrix[15] = 1.0;

              killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
              gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
              if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
              if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, trAlpha);
              if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, this._mobaLobbyColorBuf);
              gl.drawElements(gl.TRIANGLES, sacredSymbolMesh.indexCount, gl.UNSIGNED_SHORT, 0);
            }
          }

          // B) LEAD SACRED SYMBOL AT CURRENT SCAN PLANE (sweeping between crown and feet)
          const leadSpin = timestamp * 0.0022;
          const cLead = Math.cos(leadSpin) * baseRadius;
          const sLead = Math.sin(leadSpin) * baseRadius;

          // Main Sacred Geometry Ritual Glyphs
          if (sacredSymbolMesh) {
            gl.bindVertexArray(sacredSymbolMesh.vao);
            this.instanceMatrix[0] = cLead; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sLead; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.034; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = sLead; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cLead; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = posX; this.instanceMatrix[13] = scanY; this.instanceMatrix[14] = 0.0; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.85);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, this._mobaLobbyColorBuf);
            gl.drawElements(gl.TRIANGLES, sacredSymbolMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }

          // Concentric outer glowing perimeter ring
          if (ringMesh) {
            gl.bindVertexArray(ringMesh.vao);
            const rRad = baseRadius * 1.08;
            const cR = Math.cos(-leadSpin * 0.7) * rRad;
            const sR = Math.sin(-leadSpin * 0.7) * rRad;
            this.instanceMatrix[0] = cR; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sR; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.026; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = sR; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cR; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = posX; this.instanceMatrix[13] = scanY; this.instanceMatrix[14] = 0.0; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.55);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(themeColor));
            gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }

          // Counter-rotating inner sacred glyph core
          if (sacredSymbolMesh) {
            gl.bindVertexArray(sacredSymbolMesh.vao);
            const rInner = baseRadius * 0.62;
            const cIn = Math.cos(-leadSpin * 1.6) * rInner;
            const sIn = Math.sin(-leadSpin * 1.6) * rInner;
            this.instanceMatrix[0] = cIn; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sIn; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.022; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = sIn; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cIn; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = posX; this.instanceMatrix[13] = scanY; this.instanceMatrix[14] = 0.0; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.65);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(themeColor));
            gl.drawElements(gl.TRIANGLES, sacredSymbolMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }

          // C) Vertical Holographic Containment Guide Beams from Foot to Head
          const beamCubeMesh = this.meshBuffers[1];
          if (beamCubeMesh) {
            gl.bindVertexArray(beamCubeMesh.vao);
            const beamH = headY - footY;
            const midY = (footY + headY) * 0.5;
            for (let bIdx = 0; bIdx < 4; bIdx++) {
              const bAngle = bIdx * (Math.PI * 0.5) + timestamp * 0.0008;
              const bx = posX + Math.cos(bAngle) * (baseRadius * 1.06);
              const bz = Math.sin(bAngle) * (baseRadius * 1.06);
              this.instanceMatrix[0] = 0.008; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
              this.instanceMatrix[4] = 0; this.instanceMatrix[5] = beamH * 0.5; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
              this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.008; this.instanceMatrix[11] = 0;
              this.instanceMatrix[12] = bx; this.instanceMatrix[13] = midY; this.instanceMatrix[14] = bz; this.instanceMatrix[15] = 1.0;

              killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
              gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
              if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
              if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.28);
              if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(themeColor));
              gl.drawElements(gl.TRIANGLES, beamCubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
            }
          }
        }
      }

      // Restore standard opaque pipeline states
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      return;
    }

    // =========================================================================
    // RENDER IN-GAME PLAYING MOBA WORLD ELEMENTS (Forest / Trons / Creeps)
    // =========================================================================
    const isCheapMat = !!(this.state.fpsCheapMaterial || (this.isMobileDevice && this.isMobileDevice()));
    const camX = pCenterPos[0], camZ = pCenterPos[2];

    // 0. Render Flowing River with Dynamic Physical Water Simulation
    const riverMesh = this.mobaRiverMesh || this.meshBuffers[1];
    if (riverMesh) {
      gl.bindVertexArray(riverMesh.vao);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 20); // Dynamic Physical Water Simulation with Gerstner Waves & Caustics!
      
      this.instanceMatrix[0] = 1.0; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
      this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 1.0; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
      this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 1.0; this.instanceMatrix[11] = 0;
      this.instanceMatrix[12] = 0; this.instanceMatrix[13] = 0.012; this.instanceMatrix[14] = 0; this.instanceMatrix[15] = 1.0;

      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.04);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.08);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.05, 0.35, 0.45]));
      gl.drawElements(gl.TRIANGLES, riverMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
    }

    // 0.1 Render Continuous Organic 3-Lane Road Ribbon with Wavy, Realistic Non-Straight Edges
    const roadMesh = this.mobaRoadMesh || this.meshBuffers[1];
    if (roadMesh) {
      gl.bindVertexArray(roadMesh.vao);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Cheap material: simple clean color, let dynamic lighting give realistic depth!

      this.instanceMatrix[0] = 1.0; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
      this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 1.0; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
      this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 1.0; this.instanceMatrix[11] = 0;
      this.instanceMatrix[12] = 0; this.instanceMatrix[13] = 0.018; this.instanceMatrix[14] = 0; this.instanceMatrix[15] = 1.0;

      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.82);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.02);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.32, 0.30, 0.26])); // Warm weathered cobblestone gray
      gl.drawElements(gl.TRIANGLES, roadMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
    }

    // 0.1b Render Road Trotoar From Rocks (Stone curb sidewalk lining both sides of the roads)
    const trotoarMesh = this.mobaBoulderMesh || this.meshBuffers[1];
    if (trotoarMesh && killer.globalForestLayoutEngine.roadTrotoarRocks && killer.globalForestLayoutEngine.roadTrotoarRocks.length > 0) {
      gl.bindVertexArray(trotoarMesh.vao);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Simple rock color, not procedural mat!
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.85);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.02);

      const maxTrotoarDistSq = (isCheapMat ? 38.0 : 56.0) ** 2;
      for (let i = 0; i < killer.globalForestLayoutEngine.roadTrotoarRocks.length; i++) {
        const rk = killer.globalForestLayoutEngine.roadTrotoarRocks[i];
        const dx = rk.x - camX, dz = rk.z - camZ;
        if (dx * dx + dz * dz > maxTrotoarDistSq) continue; // Distance culling

        const sc = rk.scale;
        const cosR = Math.cos(rk.rotY || 0);
        const sinR = Math.sin(rk.rotY || 0);

        this.instanceMatrix[0] = cosR * sc; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR * sc; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sc * 0.72; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinR * sc; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR * sc; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = rk.x; this.instanceMatrix[13] = (rk.y || 0.0) + sc * 0.28; this.instanceMatrix[14] = rk.z; this.instanceMatrix[15] = 1.0;

        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, rk.color || [0.35, 0.34, 0.32]);
        gl.drawElements(gl.TRIANGLES, trotoarMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    // 0.1 Render Procedural Forest Trees (Trunks & Natural Canopies)
    const trunkMesh = this.mobaBranchedTrunkMesh || this.mobaTreeTrunkMesh || this.meshBuffers[1];
    const oakMesh = this.mobaOakCanopyMesh || this.meshBuffers[0];
    const pineMesh = this.mobaPineCanopyMesh || this.meshBuffers[0];
    const boulderMesh = this.mobaBoulderMesh || this.meshBuffers[1];

    if (killer.globalForestLayoutEngine.trees && killer.globalForestLayoutEngine.trees.length > 0) {
      if (!this._mobaColorBuf) this._mobaColorBuf = new Float32Array(3);
      const maxTreeDistSq = (isCheapMat ? 38.0 : 54.0) ** 2;

      // Draw Tree Trunks (with distance culling and branched trunks where enabled)
      if (trunkMesh) {
        gl.bindVertexArray(trunkMesh.vao);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.85);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);

        for (let i = 0; i < killer.globalForestLayoutEngine.trees.length; i++) {
          const t = killer.globalForestLayoutEngine.trees[i];
          const dx = t.x - camX, dz = t.z - camZ;
          if (dx * dx + dz * dz > maxTreeDistSq) continue; // Distance culling

          const sc = t.scale;
          const cosY = Math.cos(t.rotY || 0);
          const sinY = Math.sin(t.rotY || 0);
          this.instanceMatrix[0] = cosY * sc; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinY * sc; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sc * (t.heightScale || 1.0); this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinY * sc; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosY * sc; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = t.x; this.instanceMatrix[13] = t.y || 0.0; this.instanceMatrix[14] = t.z; this.instanceMatrix[15] = 1.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) {
            this._mobaColorBuf[0] = t.trunkColor[0]; this._mobaColorBuf[1] = t.trunkColor[1]; this._mobaColorBuf[2] = t.trunkColor[2];
            gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
          }
          gl.drawElements(gl.TRIANGLES, trunkMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
      }

      // Draw Sharp, Dark-Looking Branches (Replacing all leafy and conical canopies)
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Standard PBR dark bark/wood shader

      const timeFactor = timestamp * 0.0016; // smooth wind wave speed
      const sharpBranchesMesh = this.mobaSharpBranchesMesh || this.mobaOakCanopyMesh;
      const sharpSpireMesh = this.mobaSharpSpireBranchesMesh || this.mobaPineCanopyMesh || sharpBranchesMesh;

      for (let i = 0; i < killer.globalForestLayoutEngine.trees.length; i++) {
        const t = killer.globalForestLayoutEngine.trees[i];
        const dx = t.x - camX, dz = t.z - camZ;
        if (dx * dx + dz * dz > maxTreeDistSq) continue; // Distance culling

        const sc = t.scale;
        const groundY = t.y || 0.0;

        // Subtle wind sway for rigid sharp branches
        const treePhase = t.x * 0.22 + t.z * 0.18;
        const windSwayAmp = 0.09 * sc;
        const swayX = Math.sin(timeFactor + treePhase) * windSwayAmp;
        const swayZ = Math.cos(timeFactor * 0.85 + treePhase) * (windSwayAmp * 0.7);

        const isSpire = (t.type === 'pine' || t.type === 'ancient_spire');
        const activeBranchMesh = isSpire ? sharpSpireMesh : sharpBranchesMesh;
        if (!activeBranchMesh) continue;

        gl.bindVertexArray(activeBranchMesh.vao);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.88);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.04);
        if (progInfo.uBaseColor) {
          // Dark charred gothic branch color
          this._mobaColorBuf[0] = (t.foliageColor && t.foliageColor[0]) || 0.09;
          this._mobaColorBuf[1] = (t.foliageColor && t.foliageColor[1]) || 0.08;
          this._mobaColorBuf[2] = (t.foliageColor && t.foliageColor[2]) || 0.08;
          gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
        }

        // Draw central sharp branch crown atop trunk
        const cosT = Math.cos(t.rotY || 0);
        const sinT = Math.sin(t.rotY || 0);
        const crownY = groundY + (isSpire ? 1.35 : 1.55) * sc * (t.heightScale || 1.0);

        this.instanceMatrix[0] = cosT * sc; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinT * sc; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sc * (t.heightScale || 1.0); this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinT * sc; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosT * sc; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = t.x + swayX; this.instanceMatrix[13] = crownY; this.instanceMatrix[14] = t.z + swayZ; this.instanceMatrix[15] = 1.0;

        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        gl.drawElements(gl.TRIANGLES, activeBranchMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Secondary sharp branch clusters on spreading limbs (fractal gothic branches)
        if (!isCheapMat && this.mobaBranchTips && this.mobaBranchTips.length > 0 && !isSpire) {
          for (let bIdx = 0; bIdx < this.mobaBranchTips.length; bIdx++) {
            const tip = this.mobaBranchTips[bIdx];
            const rx = tip[0] * cosT - tip[2] * sinT;
            const rz = tip[0] * sinT + tip[2] * cosT;
            const tipX = t.x + rx * sc + swayX * 0.7;
            const tipY = groundY + tip[1] * sc * (t.heightScale || 1.0);
            const tipZ = t.z + rz * sc + swayZ * 0.7;
            const cSc = sc * 0.44;
            const branchRot = (t.rotY || 0) + bIdx * 1.05;
            const bCos = Math.cos(branchRot);
            const bSin = Math.sin(branchRot);

            this.instanceMatrix[0] = bCos * cSc; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -bSin * cSc; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = cSc * 1.1; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = bSin * cSc; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = bCos * cSc; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = tipX; this.instanceMatrix[13] = tipY; this.instanceMatrix[14] = tipZ; this.instanceMatrix[15] = 1.0;

            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            gl.drawElements(gl.TRIANGLES, activeBranchMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }
      }

      // Restore standard material type (0) for subsequent objects (boulders, etc.)
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);

      // Draw Procedural Underbrush Boulders
      if (boulderMesh && killer.globalForestLayoutEngine.boulders) {
        gl.bindVertexArray(boulderMesh.vao);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Simple clean rock color, let dynamic lighting give depth!
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.88);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.02);
        if (progInfo.uBaseColor) {
          this._mobaColorBuf[0] = 0.34; this._mobaColorBuf[1] = 0.33; this._mobaColorBuf[2] = 0.31;
          gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
        }

        const maxBoulderDistSq = (isCheapMat ? 26.0 : 42.0) ** 2;
        for (let i = 0; i < killer.globalForestLayoutEngine.boulders.length; i++) {
          const b = killer.globalForestLayoutEngine.boulders[i];
          const dx = b.x - camX, dz = b.z - camZ;
          if (dx * dx + dz * dz > maxBoulderDistSq) continue; // Distance culling

          const bSc = b.scale;
          this.instanceMatrix[0] = bSc; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = bSc * 0.7; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = bSc; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = b.x; this.instanceMatrix[13] = (b.y || 0.0) + bSc * 0.25; this.instanceMatrix[14] = b.z; this.instanceMatrix[15] = 1.0;
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          gl.drawElements(gl.TRIANGLES, boulderMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      }

      // Draw Procedural Diverse Grass Tufts with distance culling & zero allocations
      const wheatMesh = this.mobaWheatGrassMesh;
      const cloverMesh = this.mobaCloverMesh;
      const curvedMesh = this.mobaGrassMesh || pineMesh;

      if (killer.globalForestLayoutEngine.grass) {
        const swayTime = timestamp * 0.0022;
        const maxGrassDistSq = (isCheapMat ? 14.0 : 34.0) ** 2;
        const grassStride = isCheapMat ? 6 : 1; // In cheap material mode, sample 1/6 of tufts for high mobile FPS
        const grassList = killer.globalForestLayoutEngine.grass;

        for (let i = 0; i < grassList.length; i += grassStride) {
          const g = grassList[i];
          const dx = g.x - camX, dz = g.z - camZ;
          if (dx * dx + dz * dz > maxGrassDistSq) continue; // Distance culling eliminates 95% of off-screen grass draw calls

          let activeMesh = curvedMesh;
          let matType = 19; // Gradient swaying grass shader

          if (g.variety === 'wheat' && wheatMesh) {
            activeMesh = wheatMesh;
            matType = 19;
          } else if (g.variety === 'clover' && cloverMesh) {
            activeMesh = cloverMesh;
            matType = 0; // standard shaded foliage
          }

          if (!activeMesh) continue;

          gl.bindVertexArray(activeMesh.vao);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.95);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);

          const swayPhase = g.x * 0.45 + g.z * 0.35;
          const grassSway = Math.sin(swayTime + swayPhase) * 0.09 * g.scaleY;

          this.instanceMatrix[0] = g.scaleX; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = grassSway; this.instanceMatrix[5] = g.scaleY; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = g.scaleX; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = g.x; this.instanceMatrix[13] = (g.y || 0.0) - 0.02; this.instanceMatrix[14] = g.z; this.instanceMatrix[15] = 1.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) {
            this._mobaColorBuf[0] = g.color[0]; this._mobaColorBuf[1] = g.color[1]; this._mobaColorBuf[2] = g.color[2];
            gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
          }
          gl.drawElements(gl.TRIANGLES, activeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      }

      // Draw Blooming Wildflower Clusters throughout the forest
      const flowerMesh = this.mobaWildflowerMesh;
      if (flowerMesh && killer.globalForestLayoutEngine.wildFlowers) {
        gl.bindVertexArray(flowerMesh.vao);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.85);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);

        const maxFlowerDistSq = (isCheapMat ? 18.0 : 38.0) ** 2;
        const flowerStride = isCheapMat ? 2 : 1;
        for (let i = 0; i < killer.globalForestLayoutEngine.wildFlowers.length; i += flowerStride) {
          const f = killer.globalForestLayoutEngine.wildFlowers[i];
          const dx = f.x - camX, dz = f.z - camZ;
          if (dx * dx + dz * dz > maxFlowerDistSq) continue;

          const fSc = f.scale;
          const cosF = Math.cos(f.rotY || 0);
          const sinF = Math.sin(f.rotY || 0);

          this.instanceMatrix[0] = cosF * fSc; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinF * fSc; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = fSc; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinF * fSc; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosF * fSc; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = f.x; this.instanceMatrix[13] = f.y || 0.0; this.instanceMatrix[14] = f.z; this.instanceMatrix[15] = 1.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) {
            this._mobaColorBuf[0] = f.color[0]; this._mobaColorBuf[1] = f.color[1]; this._mobaColorBuf[2] = f.color[2];
            gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
          }
          gl.drawElements(gl.TRIANGLES, flowerMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
      }

      // Draw Floating Water Lilies and Lotus Blossoms on the river
      const lilyMesh = this.mobaWaterLilyMesh;
      if (lilyMesh && killer.globalForestLayoutEngine.waterLilies) {
        gl.bindVertexArray(lilyMesh.vao);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.6);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.05);

        const maxLilyDistSq = (isCheapMat ? 18.0 : 40.0) ** 2;
        const lilyStride = isCheapMat ? 2 : 1;
        for (let i = 0; i < killer.globalForestLayoutEngine.waterLilies.length; i += lilyStride) {
          const l = killer.globalForestLayoutEngine.waterLilies[i];
          const dx = l.x - camX, dz = l.z - camZ;
          if (dx * dx + dz * dz > maxLilyDistSq) continue;

          const lSc = l.scale;
          const cosL = Math.cos(l.rotY || 0);
          const sinL = Math.sin(l.rotY || 0);
          const bob = Math.sin(timestamp * 0.002 + l.x * 0.4) * 0.015;

          this.instanceMatrix[0] = cosL * lSc; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinL * lSc; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = lSc; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinL * lSc; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosL * lSc; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = l.x; this.instanceMatrix[13] = (l.y || 0.02) + bob; this.instanceMatrix[14] = l.z; this.instanceMatrix[15] = 1.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) {
            this._mobaColorBuf[0] = l.color[0]; this._mobaColorBuf[1] = l.color[1]; this._mobaColorBuf[2] = l.color[2];
            gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
          }
          gl.drawElements(gl.TRIANGLES, lilyMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
      }

      // Draw Wetland River Reeds & Cattails along riverbanks
      const reedMesh = this.mobaRiverReedMesh;
      if (reedMesh && killer.globalForestLayoutEngine.riverReeds) {
        gl.bindVertexArray(reedMesh.vao);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 19);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.9);

        const reedTime = timestamp * 0.0018;
        const maxReedDistSq = (isCheapMat ? 18.0 : 40.0) ** 2;
        const reedStride = isCheapMat ? 2 : 1;
        for (let i = 0; i < killer.globalForestLayoutEngine.riverReeds.length; i += reedStride) {
          const r = killer.globalForestLayoutEngine.riverReeds[i];
          const dx = r.x - camX, dz = r.z - camZ;
          if (dx * dx + dz * dz > maxReedDistSq) continue;

          const rSway = Math.sin(reedTime + r.x * 0.3 + r.z * 0.3) * 0.06 * r.scaleY;

          this.instanceMatrix[0] = r.scaleX; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = rSway; this.instanceMatrix[5] = r.scaleY; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = r.scaleX; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = r.x; this.instanceMatrix[13] = r.y || 0.0; this.instanceMatrix[14] = r.z; this.instanceMatrix[15] = 1.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) {
            this._mobaColorBuf[0] = r.color[0]; this._mobaColorBuf[1] = r.color[1]; this._mobaColorBuf[2] = r.color[2];
            gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
          }
          gl.drawElements(gl.TRIANGLES, reedMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      }

      // Draw Neutral Riverbank Frogs (with hop & breathing animation)
      const frogMesh = this.mobaFrogMesh;
      if (frogMesh && killer.globalForestLayoutEngine.frogs) {
        gl.bindVertexArray(frogMesh.vao);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.7);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);

        const maxFrogDistSq = (isCheapMat ? 22.0 : 36.0) ** 2;
        for (let i = 0; i < killer.globalForestLayoutEngine.frogs.length; i++) {
          const fr = killer.globalForestLayoutEngine.frogs[i];
          const dx = fr.x - camX, dz = fr.z - camZ;
          if (dx * dx + dz * dz > maxFrogDistSq) continue;

          const frSc = fr.scale;

          // Periodic hop every 3.5 seconds
          const hopCycle = (timestamp * 0.001 + fr.phase) % 3.5;
          let hopY = 0.0;
          let hopForward = 0.0;
          if (hopCycle < 0.55) {
            const normHop = hopCycle / 0.55;
            hopY = Math.sin(normHop * Math.PI) * 0.38;
            hopForward = Math.sin(normHop * Math.PI * 0.5) * 0.25;
          }
          // Subtle breathing / ribbit expansion
          const breathe = 1.0 + Math.sin(timestamp * 0.005 + fr.phase * 2.0) * 0.06;

          const cosFr = Math.cos(fr.rotY || 0);
          const sinFr = Math.sin(fr.rotY || 0);
          const posX = fr.x + sinFr * hopForward;
          const posZ = fr.z + cosFr * hopForward;
          const posY = (fr.baseY || 0.0) + hopY;

          this.instanceMatrix[0] = cosFr * frSc * breathe; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinFr * frSc * breathe; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = frSc * breathe; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinFr * frSc * breathe; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosFr * frSc * breathe; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = posX; this.instanceMatrix[13] = posY; this.instanceMatrix[14] = posZ; this.instanceMatrix[15] = 1.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) {
            this._mobaColorBuf[0] = fr.color[0]; this._mobaColorBuf[1] = fr.color[1]; this._mobaColorBuf[2] = fr.color[2];
            gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
          }
          gl.drawElements(gl.TRIANGLES, frogMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
      }
    }

    // Draw Procedural Ravens (Perched on high sharp branches/stones & soaring in the sky)
    if (killer.globalForestLayoutEngine.ravens && killer.globalForestLayoutEngine.ravens.length > 0) {
      this.drawMobaRavens(progInfo, camX, camZ, timestamp, isCheapMat);
    }

    // 1. Draw RED and BLACK Base Trons and Base circular fields
    const baseSphere = this.meshBuffers[0];
    const baseCube = this.meshBuffers[1];

    if (baseSphere && baseCube) {
      const redPos = (this.mobaState.trons && this.mobaState.trons.RED && this.mobaState.trons.RED.pos) || [-52.5, 0, -52.5];
      const blackPos = (this.mobaState.trons && this.mobaState.trons.BLACK && this.mobaState.trons.BLACK.pos) || [52.5, 0, 52.5];

      // Draw Red Base Tron (Scaled down per user request so it is well-proportioned on base)
      const redMesh = this.mobaTronMesh || baseSphere;
      const isRedTronObj = redMesh === this.mobaTronMesh;
      gl.bindVertexArray(redMesh.vao);
      let sizeRed = isRedTronObj ? (0.46 + Math.sin(timestamp * 0.003) * 0.03) : (1.1 + Math.sin(timestamp * 0.003) * 0.08);
      const redMaxHp = (this.mobaState.trons && this.mobaState.trons.RED && this.mobaState.trons.RED.maxHp) || 4500;
      const redHpFactor = (this.mobaState.trons && this.mobaState.trons.RED ? this.mobaState.trons.RED.hp : 4500) / redMaxHp;
      if (redHpFactor <= 0) sizeRed = 0.0; // Destroyed

      if (isRedTronObj) {
        // Spin the Tron model slowly on Y axis
        const rotY = timestamp * 0.0003;
        const cosR = Math.cos(rotY) * sizeRed;
        const sinR = Math.sin(rotY) * sizeRed;
        this.instanceMatrix[0] = cosR; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sizeRed; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinR; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = redPos[0]; this.instanceMatrix[13] = 0.05; this.instanceMatrix[14] = redPos[2]; this.instanceMatrix[15] = 1.0;
      } else {
        this.instanceMatrix[0] = sizeRed; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sizeRed; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = sizeRed; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = redPos[0]; this.instanceMatrix[13] = 0.8; this.instanceMatrix[14] = redPos[2]; this.instanceMatrix[15] = 1.0;
      }

      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.1);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.9, 0.1 * redHpFactor, 0.1 * redHpFactor])); // Shuts down when dying
      gl.drawElements(gl.TRIANGLES, redMesh.indexCount, gl.UNSIGNED_SHORT, 0);

      // Protective Invulnerability Energy Shield around RED Tron while lane towers stand
      if (baseSphere && !this.isMobaTronVulnerable('RED') && redHpFactor > 0) {
        gl.bindVertexArray(baseSphere.vao);
        const shieldPulse = 1.6 + Math.sin(timestamp * 0.003) * 0.06;
        this.instanceMatrix[0] = shieldPulse; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = shieldPulse; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = shieldPulse; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = redPos[0]; this.instanceMatrix[13] = 0.8; this.instanceMatrix[14] = redPos[2]; this.instanceMatrix[15] = 1.0;
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 15); // Luminous Shield Shader
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.25, 0.65, 1.0])); // Celestial protective cyan-blue
        gl.drawElements(gl.TRIANGLES, baseSphere.indexCount, gl.UNSIGNED_SHORT, 0);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      }

      // Draw decorative base columns for RED (proportional to scaled-down Tron)
      gl.bindVertexArray(baseCube.vao);
      const redRot = timestamp * 0.001;
      this.instanceMatrix[0] = Math.cos(redRot) * 0.32; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -Math.sin(redRot) * 0.32; this.instanceMatrix[3] = 0;
      this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 1.6; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
      this.instanceMatrix[8] = Math.sin(redRot) * 0.32; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = Math.cos(redRot) * 0.32; this.instanceMatrix[11] = 0;
      this.instanceMatrix[12] = redPos[0]; this.instanceMatrix[13] = 0.8; this.instanceMatrix[14] = redPos[2]; this.instanceMatrix[15] = 1.0;
      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      gl.drawElements(gl.TRIANGLES, baseCube.indexCount, gl.UNSIGNED_SHORT, 0);

      // Draw Black Base Tron (At dynamic blackPos, scaled down per user request)
      const blackMesh = this.mobaTronMesh || baseSphere;
      const isBlackTronObj = blackMesh === this.mobaTronMesh;
      gl.bindVertexArray(blackMesh.vao);
      let sizeBlack = isBlackTronObj ? (0.46 + Math.sin(timestamp * 0.003 + 2.0) * 0.03) : (1.1 + Math.sin(timestamp * 0.003 + 2.0) * 0.08);
      const blackMaxHp = (this.mobaState.trons && this.mobaState.trons.BLACK && this.mobaState.trons.BLACK.maxHp) || 4500;
      const blackHpFactor = (this.mobaState.trons && this.mobaState.trons.BLACK ? this.mobaState.trons.BLACK.hp : 4500) / blackMaxHp;
      if (blackHpFactor <= 0) sizeBlack = 0.0;

      if (isBlackTronObj) {
        // Spin the Tron model slowly on Y axis (opposite direction for black base)
        const rotY = -timestamp * 0.0003;
        const cosR = Math.cos(rotY) * sizeBlack;
        const sinR = Math.sin(rotY) * sizeBlack;
        this.instanceMatrix[0] = cosR; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sizeBlack; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinR; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = blackPos[0]; this.instanceMatrix[13] = 0.05; this.instanceMatrix[14] = blackPos[2]; this.instanceMatrix[15] = 1.0;
      } else {
        this.instanceMatrix[0] = sizeBlack; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sizeBlack; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = sizeBlack; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = blackPos[0]; this.instanceMatrix[13] = 0.8; this.instanceMatrix[14] = blackPos[2]; this.instanceMatrix[15] = 1.0;
      }

      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.15 * blackHpFactor, 0.05 * blackHpFactor, 0.9 * blackHpFactor])); // Violet/Black energy core
      gl.drawElements(gl.TRIANGLES, blackMesh.indexCount, gl.UNSIGNED_SHORT, 0);

      // Protective Invulnerability Energy Shield around BLACK Tron while lane towers stand
      if (baseSphere && !this.isMobaTronVulnerable('BLACK') && blackHpFactor > 0) {
        gl.bindVertexArray(baseSphere.vao);
        const shieldPulse = 1.6 + Math.sin(timestamp * 0.003 + 2.0) * 0.06;
        this.instanceMatrix[0] = shieldPulse; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = shieldPulse; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = shieldPulse; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = blackPos[0]; this.instanceMatrix[13] = 0.8; this.instanceMatrix[14] = blackPos[2]; this.instanceMatrix[15] = 1.0;
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 15); // Luminous Shield Shader
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.25, 0.65, 1.0])); // Celestial protective cyan-blue
        gl.drawElements(gl.TRIANGLES, baseSphere.indexCount, gl.UNSIGNED_SHORT, 0);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      }

      // Draw decorative columns for BLACK
      gl.bindVertexArray(baseCube.vao);
      const blackRot = -timestamp * 0.001;
      this.instanceMatrix[0] = Math.cos(blackRot) * 0.32; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -Math.sin(blackRot) * 0.32; this.instanceMatrix[3] = 0;
      this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 1.6; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
      this.instanceMatrix[8] = Math.sin(blackRot) * 0.32; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = Math.cos(blackRot) * 0.32; this.instanceMatrix[11] = 0;
      this.instanceMatrix[12] = blackPos[0]; this.instanceMatrix[13] = 0.8; this.instanceMatrix[14] = blackPos[2]; this.instanceMatrix[15] = 1.0;
      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      gl.drawElements(gl.TRIANGLES, baseCube.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // 2. Draw towers along lanes (GLB Tower Model "/towers/tower.glb" with sacred defense wards & apex crystal)
    const towerMesh = this.mobaTowerMesh || this.meshBuffers[1];
    // Using pyramidMesh (meshBuffers[9]) instead of torusMesh (meshBuffers[4]) for the apex sentinel per user request
    const orbMesh = this.meshBuffers[9] || (this.sphereLODs && this.sphereLODs[0]);
    const towerWardMesh = (this.sacredHeroMeshes && this.sacredHeroMeshes.Bot) || this.meshBuffers[6];

    if (towerMesh) {
      this.mobaState.towers.forEach(t => {
        if (t.hp <= 0) return; // Destroyed

        const factor = Math.max(0.12, t.hp / (t.maxHp || 2400));
        const isRed = t.team === 'RED';
        const teamColor = isRed ? [0.95, 0.25, 0.2] : [0.22, 0.45, 0.95];
        const crystalColor = isRed ? [1.0 * factor, 0.3 * factor, 0.2 * factor] : [0.25 * factor, 0.6 * factor, 1.0 * factor];

        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Standard non-emissive base

        // 2a. Ground Defense Ward Circle beneath tower
        if (towerWardMesh) {
          gl.bindVertexArray(towerWardMesh.vao);
          const wardPulse = 2.4 + Math.sin(timestamp * 0.003 + t.pos[0]) * 0.12;
          const wardAngle = timestamp * 0.0004 * (isRed ? 1 : -1);
          const cW = Math.cos(wardAngle) * wardPulse, sW = Math.sin(wardAngle) * wardPulse;

          this.instanceMatrix[0] = cW; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sW; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.04; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sW; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cW; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = t.pos[0]; this.instanceMatrix[13] = 0.02; this.instanceMatrix[14] = t.pos[2]; this.instanceMatrix[15] = 1.0;

          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.2);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.8);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(teamColor));
          gl.drawElements(gl.TRIANGLES, towerWardMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // 2b. Tower Structure (GLB Model or Primitive)
        gl.bindVertexArray(towerMesh.vao);
        const hasTex = !!towerMesh.texture;
        if (hasTex && progInfo.uAlbedoMap && progInfo.uUseTexMaps) {
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, towerMesh.texture);
          gl.uniform1i(progInfo.uAlbedoMap, 2);
          gl.uniform1i(progInfo.uUseTexMaps, 1);
        }

        const isGlb = !!this.mobaTowerMesh;
        const scale = isGlb ? 0.72 : 0.7;
        this.instanceMatrix[0] = scale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = isGlb ? scale : 2.0; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = scale; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = t.pos[0]; this.instanceMatrix[13] = isGlb ? 0.0 : 1.0; this.instanceMatrix[14] = t.pos[2]; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.75);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.15);
        if (progInfo.uBaseColor) {
          gl.uniform3fv(progInfo.uBaseColor, isRed 
            ? new Float32Array([0.95 * factor, 0.65 * factor, 0.65 * factor]) 
            : new Float32Array([0.65 * factor, 0.75 * factor, 0.95 * factor]));
        }
        const idxType = towerMesh.indexType || gl.UNSIGNED_SHORT;
        gl.drawElements(gl.TRIANGLES, towerMesh.indexCount, idxType, 0);

        if (hasTex && progInfo.uUseTexMaps) {
          gl.uniform1i(progInfo.uUseTexMaps, 0);
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, null);
        }

          // 2c. Tower Apex Floating Energy Sentinel Crystal
          if (orbMesh) {
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 15); // Glowing Core Material type for stunning glow
            gl.bindVertexArray(orbMesh.vao);
            const spin = timestamp * 0.002;
            const bob = Math.sin(timestamp * 0.0035 + t.pos[0]) * 0.12;
            const orbScale = 0.42 * factor;
            const cO = Math.cos(spin) * orbScale, sO = Math.sin(spin) * orbScale;

            this.instanceMatrix[0] = cO; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sO; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = orbScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = sO; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cO; this.instanceMatrix[11] = 0;
            const apexY = isGlb ? (towerMesh.height ? towerMesh.height * scale + 0.35 : 4.4) : 5.2;
            this.instanceMatrix[12] = t.pos[0]; this.instanceMatrix[13] = apexY + bob; this.instanceMatrix[14] = t.pos[2]; this.instanceMatrix[15] = 1.0;

          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.1);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(crystalColor));
          gl.drawElements(gl.TRIANGLES, orbMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Reset material type
        }
      });
    }

    // 3. Draw active Creeps (Using bot.glb, scaled smaller than heroes, with skeletal animations)
    const botGlbPath = 'assets/models/moba-characters/bot.glb';
    const botModel = (this.mobaHeroModels && this.mobaHeroModels[botGlbPath]);
    const creepFallbackMesh = this.meshBuffers[4]; // Torus / robot fallback

    this.mobaState.creeps.forEach(creep => {
      if (creep.hp <= 0) return;

      const mult = creep.scaleMultiplier || 1.0;
      const isBuffed = mult > 1.05 || creep.isBuffed;
      const creepColor = creep.team === 'RED'
        ? (isBuffed ? [1.0, 0.45, 0.15] : [0.95, 0.25, 0.25])
        : (isBuffed ? [0.18, 0.70, 1.0] : [0.25, 0.35, 0.95]);
      const cYaw = creep.yaw || 0;
      const cScale = 0.65 * mult;

      if (botModel && botModel.soldierMesh) {
        // Animate creeps: Use 'attack' when attacking or engaged in combat, 'walk' when moving, 'idle' when standing
        const timeSinceAttack = timestamp - (creep.lastAttackTime || 0);
        const isAttacking = creep.isAttacking || timeSinceAttack < 750;
        const animToPlay = isAttacking ? 'attack' : (creep.isMoving ? 'walk' : 'idle');
        const animTime = isAttacking 
          ? (timeSinceAttack * 0.0018) 
          : (timestamp * 0.0016 + (creep.id ? creep.id.charCodeAt(0) : 0));

        if (botModel.soldierSkeletonData) {
          const skinMatrices = this.evaluateSpecificSkeleton(botModel.soldierSkeletonData, animTime, animToPlay);
          if (skinMatrices) {
            this.updateGenericMeshBuffer(botModel.soldierMesh, botModel.soldierSkeletonData, skinMatrices);
          }
        }
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.85);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.05);
        // Draw at cScale (0.65 baseline * mult, +30% bigger when empowered)
        this.drawBotMeshPart(progInfo, botModel.soldierMesh, creep.pos, cYaw, 0, 0, 0, cScale, cScale, cScale, creepColor, 0.3, 0.2, 0, 0.1);
      } else if (creepFallbackMesh) {
        gl.bindVertexArray(creepFallbackMesh.vao);
        const size = 0.55 * mult;
        this.instanceMatrix[0] = size; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = size; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = size; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = creep.pos[0]; this.instanceMatrix[13] = 0.35 * mult; this.instanceMatrix[14] = creep.pos[2]; this.instanceMatrix[15] = 1.0;

        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(creepColor));
        gl.drawElements(gl.TRIANGLES, creepFallbackMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    });

    // 4. Draw other active players & bot heroes
    const charMesh = this.meshBuffers[0]; // Use sphere as fallback representation
    if (this.mobaState.players) {
      this.mobaState.players.forEach(p => {
        if (p.id === this.net.localPlayerId) return; // Drawn separately next

        const isBotDead = (p.hp <= 0);
        if (isBotDead) {
          if (!p.corpsePos && p.pos) {
            p.corpsePos = [...p.pos];
            p.corpseYaw = p.yaw || 0;
            p.deathTimestamp = timestamp;
            this.spawnCorpseRavens(p.corpsePos, p.id || 'bot');
          }
        } else if (p.corpsePos) {
          // Bot respawned: scatter feeding ravens
          this.scatterCorpseRavens(p.id || 'bot');
          p.corpsePos = null;
          p.deathTimestamp = null;
        }

        const bPos = isBotDead ? (p.corpsePos || p.pos) : p.pos;
        const pYaw = isBotDead ? (p.corpseYaw || p.yaw || 0) : (p.yaw || 0);
        const color = p.team === 'RED' ? [0.9, 0.2, 0.2] : [0.2, 0.4, 0.9];
        const heroName = p.selectedHero || 'Arissa';

        // Draw unique sacred geometry circle under hero feet ONLY if alive
        if (!isBotDead) {
          this.drawHeroSacredCircle(progInfo, heroName, p.team, p.pos, timestamp, false);
        }

        const glbPath = {
          Arissa: 'assets/models/moba-characters/arissa.glb',
          Bot: 'assets/models/moba-characters/bot.glb',
          Erika: 'assets/models/moba-characters/erika.glb',
          Monster: 'assets/models/moba-characters/monster.glb',
          Skeletonz: 'assets/models/moba-characters/skeletonz.glb',
          'Woman Mobile': 'assets/models/moba-characters/woman-mobile.glb'
        }[heroName] || 'assets/models/moba-characters/arissa.glb';

        const model = (this.mobaHeroModels && this.mobaHeroModels[glbPath]);

        if (model && model.soldierMesh) {
          let animToPlay = 'idle';
          let animTime = 0;
          if (isBotDead) {
            animToPlay = 'dead';
            const deathElapsed = Math.max(0, (timestamp - (p.deathTimestamp || timestamp)) * 0.001);
            const deadAnim = model.soldierSkeletonData && model.soldierSkeletonData.animations.find(a => a.name.toLowerCase().includes('dead'));
            const deadDuration = (deadAnim && deadAnim.duration) ? deadAnim.duration : 2.4;
            // Freeze in last frame of dead anim
            animTime = Math.min(deathElapsed, Math.max(0, deadDuration - 0.03));
          } else {
            const timeSinceAttack = timestamp - (p.lastAttackTime || 0);
            const isAttacking = timeSinceAttack < 400;
            const isMoving = p.moving || false;
            animToPlay = isAttacking ? 'attack' : (isMoving ? 'walk' : 'idle');
            animTime = isAttacking
              ? (timeSinceAttack * 0.0016)
              : (timestamp * 0.0012 + (p.id ? p.id.charCodeAt(0) : 0));
          }
          if (model.soldierSkeletonData) {
            const skinMatrices = this.evaluateSpecificSkeleton(model.soldierSkeletonData, animTime, animToPlay);
            if (skinMatrices) {
              this.updateGenericMeshBuffer(model.soldierMesh, model.soldierSkeletonData, skinMatrices);
            }
          }
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, isBotDead ? 0.95 : 0.85);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.05);
          const drawCol = isBotDead ? [0.65, 0.50, 0.50] : color;
          this.drawBotMeshPart(progInfo, model.soldierMesh, bPos, pYaw, 0, 0, 0, 1.25, 1.25, 1.25, drawCol, 0.3, 0.2, 0, 0.1);
        } else if (charMesh) {
          gl.bindVertexArray(charMesh.vao);
          this.instanceMatrix[0] = 0.85; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.85; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.85; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = bPos[0]; this.instanceMatrix[13] = 0.42; this.instanceMatrix[14] = bPos[2]; this.instanceMatrix[15] = 1.0;
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(color));
          gl.drawElements(gl.TRIANGLES, charMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // Draw holographic barrier dome around bot if shielded and alive
        if (!isBotDead && p.shield && p.shield > 0 && this.sacredSpellMeshes && this.sacredSpellMeshes.shieldDome) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          gl.depthMask(false);
          const shieldMesh = this.sacredSpellMeshes.shieldDome;
          gl.bindVertexArray(shieldMesh.vao);
          const sPulse = 1.35 + Math.sin(timestamp * 0.006 + (p.pos[0] || 0)) * 0.05;
          const sSpin = timestamp * 0.0015;
          const cS = Math.cos(sSpin) * sPulse, sS = Math.sin(sSpin) * sPulse;
          this.instanceMatrix[0] = cS; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sS; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sPulse * 1.1; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sS; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cS; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = p.pos[0]; this.instanceMatrix[13] = 0.85; this.instanceMatrix[14] = p.pos[2]; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.05);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.38 + 0.1 * Math.sin(timestamp * 0.005));
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12);
          const sColor = p.team === 'RED' ? [1.0, 0.35, 0.2] : [0.1, 0.9, 0.95];
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(sColor));
          gl.drawElements(gl.TRIANGLES, shieldMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      });
    }

    // 5. Draw Local Player Hero
    if (!this.mobaState.winner) {
      const isDead = (this._playerRespawnRemaining !== undefined && this._playerRespawnRemaining > 0) || (this.mobaState.heroStats && this.mobaState.heroStats.hp <= 0);
      const playerPos = (isDead && this.mobaState.corpsePos) ? this.mobaState.corpsePos : this.mobaState.currentPos;
      const playerYaw = (isDead && this.mobaState.corpseYaw !== undefined) ? this.mobaState.corpseYaw : (this.mobaState.currentYaw || this.mobaState.rotation || 0);
      const myColor = this.mobaState.team === 'RED' ? [0.9, 0.25, 0.25] : [0.25, 0.35, 0.95];
      const myHeroName = this.mobaState.selectedHero || 'Arissa';

      // Draw local hero's unique sacred geometry circle under feet ONLY when alive!
      if (!isDead) {
        this.drawHeroSacredCircle(progInfo, myHeroName, this.mobaState.team, playerPos, timestamp, true);
      }

      // Render active barrier shield dome if active and alive
      if (!isDead && this.mobaState.heroStats.shield > 0 && this.sacredSpellMeshes && this.sacredSpellMeshes.shieldDome) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Additive neon glow blending
        gl.depthMask(false); // Disable depth writing for seamless translucent rendering
        
        const shieldMesh = this.sacredSpellMeshes.shieldDome;
        gl.bindVertexArray(shieldMesh.vao);
        const sPulse = 1.45 + Math.sin(timestamp * 0.006) * 0.06;
        const sSpin = timestamp * 0.001;
        const cS = Math.cos(sSpin) * sPulse, sS = Math.sin(sSpin) * sPulse;
        this.instanceMatrix[0] = cS; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sS; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sPulse * 1.1; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sS; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cS; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = playerPos[0]; this.instanceMatrix[13] = 0.85; this.instanceMatrix[14] = playerPos[2]; this.instanceMatrix[15] = 1.0;
        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.05);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.38 + 0.1 * Math.sin(timestamp * 0.005));
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12); // Emissive neon glow material!
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.0, 0.95, 0.85])); // Cyan energy sphere
        gl.drawElements(gl.TRIANGLES, shieldMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Render 6 sharp, rotating neon-magenta spikes protruding from the sphere
        const spikeMesh = this.meshBuffers[9]; // Sharp Pyramid Mesh
        if (spikeMesh) {
          gl.bindVertexArray(spikeMesh.vao);
          const baseRot = timestamp * 0.0022; // Dynamic spin speed
          const dist = 1.25; // Distance of spikes from center
          const spikeScale = [0.15, 0.65, 0.15]; // Sharp elongated dimensions

          const directions = [
            { pos: [0, dist, 0] },          // Top
            { pos: [0, -dist, 0] },         // Bottom
            { pos: [dist, 0.4, 0] },        // Right
            { pos: [-dist, 0.4, 0] },       // Left
            { pos: [0, 0.4, dist] },        // Forward
            { pos: [0, 0.4, -dist] }        // Backward
          ];

          directions.forEach(dir => {
            // Spin positions in the horizontal XZ plane
            const origX = dir.pos[0];
            const origZ = dir.pos[2];
            const cosS = Math.cos(baseRot), sinS = Math.sin(baseRot);
            const rotX = origX * cosS - origZ * sinS;
            const rotZ = origX * sinS + origZ * cosS;

            this.instanceMatrix[0] = spikeScale[0] * cosS; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -spikeScale[2] * sinS; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = spikeScale[1]; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = spikeScale[0] * sinS; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = spikeScale[2] * cosS; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = playerPos[0] + rotX; this.instanceMatrix[13] = 0.45 + dir.pos[1]; this.instanceMatrix[14] = playerPos[2] + rotZ; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.80);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.0, 0.15, 0.75])); // Glowing magenta/pink spike
            gl.drawElements(gl.TRIANGLES, spikeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          });
        }

        // Restore standard opaque pipeline states
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      }

      const isInvisible = !isDead && (this.mobaState.invisibilityTimer && this.mobaState.invisibilityTimer > 0);
      if (isInvisible) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.35);
      }

      const glbPath = {
        Arissa: 'assets/models/moba-characters/arissa.glb',
        Bot: 'assets/models/moba-characters/bot.glb',
        Erika: 'assets/models/moba-characters/erika.glb',
        Monster: 'assets/models/moba-characters/monster.glb',
        Skeletonz: 'assets/models/moba-characters/skeletonz.glb',
        'Woman Mobile': 'assets/models/moba-characters/woman-mobile.glb'
      }[myHeroName] || 'assets/models/moba-characters/arissa.glb';

      const model = (this.mobaHeroModels && this.mobaHeroModels[glbPath]);

      if (model && model.soldierMesh) {
        let animToPlay = 'idle';
        let animTime = 0;
        if (isDead) {
          animToPlay = 'dead';
          // Calculate elapsed death time
          const deathElapsed = Math.max(0, (timestamp - (this.mobaState.deathTimestamp || timestamp)) * 0.001);
          // Find duration of dead animation
          const deadAnim = model.soldierSkeletonData && model.soldierSkeletonData.animations.find(a => a.name.toLowerCase().includes('dead'));
          const deadDuration = (deadAnim && deadAnim.duration) ? deadAnim.duration : 2.4;
          // Clamp at the final frame of the dead animation (freeze lying on the ground!)
          animTime = Math.min(deathElapsed, Math.max(0, deadDuration - 0.03));
        } else {
          const timeSinceAttack = timestamp - (this.mobaState.lastAttackTime || 0);
          const isAttacking = timeSinceAttack < 400;
          const isMoving = !!this.mobaState.isWalking || (this.mobaState.velocity && Math.hypot(this.mobaState.velocity[0], this.mobaState.velocity[2]) > 0.1);
          animToPlay = isAttacking ? 'attack' : (isMoving ? 'walk' : 'idle');
          animTime = isAttacking
            ? (timeSinceAttack * 0.0016)
            : (timestamp * 0.0012);
        }
        if (model.soldierSkeletonData) {
          const skinMatrices = this.evaluateSpecificSkeleton(model.soldierSkeletonData, animTime, animToPlay);
          if (skinMatrices) {
            this.updateGenericMeshBuffer(model.soldierMesh, model.soldierSkeletonData, skinMatrices);
          }
        }
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, isDead ? 0.95 : 0.9);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);
        const heroTint = isDead ? [0.68, 0.65, 0.70] : [1.0, 1.0, 1.0];
        this.drawBotMeshPart(progInfo, model.soldierMesh, playerPos, playerYaw, 0, 0, 0, 1.25, 1.25, 1.25, heroTint, 0.0, 0.0, 0, 0.0);
      } else if (charMesh) {
        gl.bindVertexArray(charMesh.vao);
        this.instanceMatrix[0] = 0.85; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.85; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.85; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = playerPos[0]; this.instanceMatrix[13] = 0.42; this.instanceMatrix[14] = playerPos[2]; this.instanceMatrix[15] = 1.0;
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(myColor));
        gl.drawElements(gl.TRIANGLES, charMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }

      if (isInvisible) {
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.disable(gl.BLEND);
      }
    }

    // 5c. Render Hero Clones / Illusions (e.g. Skeletonz & Woman Mobile clones)
    if (this.mobaState.clones && this.mobaState.clones.length > 0) {
      this.mobaState.clones.forEach(clone => {
        const cloneGlb = {
          Arissa: 'assets/models/moba-characters/arissa.glb',
          Bot: 'assets/models/moba-characters/bot.glb',
          Erika: 'assets/models/moba-characters/erika.glb',
          Monster: 'assets/models/moba-characters/monster.glb',
          Skeletonz: 'assets/models/moba-characters/skeletonz.glb',
          'Woman Mobile': 'assets/models/moba-characters/woman-mobile.glb'
        }[clone.hero] || 'assets/models/moba-characters/skeletonz.glb';
        const cModel = (this.mobaHeroModels && this.mobaHeroModels[cloneGlb]);

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.72);

        if (cModel && cModel.soldierMesh) {
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.8);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.1);
          this.drawBotMeshPart(progInfo, cModel.soldierMesh, clone.pos, clone.yaw, 0, 0, 0, 1.25, 1.25, 1.25, [0.8, 0.45, 1.0], 0.0, 0.0, 0, 0.0);
        } else if (charMesh) {
          gl.bindVertexArray(charMesh.vao);
          this.instanceMatrix[0] = 0.85; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.85; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.85; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = clone.pos[0]; this.instanceMatrix[13] = 0.42; this.instanceMatrix[14] = clone.pos[2]; this.instanceMatrix[15] = 1.0;
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.75, 0.35, 1.0]));
          gl.drawElements(gl.TRIANGLES, charMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.disable(gl.BLEND);
      });
    }

    // 5d. Render Proximity Boom Mines (e.g. Bot / Steelborn mines)
    if (this.mobaState.mines && this.mobaState.mines.length > 0) {
      const cylMesh = this.meshBuffers[3] || this.meshBuffers[0];
      const sphereMesh = this.meshBuffers[0];
      this.mobaState.mines.forEach(mine => {
        if (cylMesh) {
          gl.bindVertexArray(cylMesh.vao);
          this.instanceMatrix[0] = 0.55; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.12; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.55; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = mine.x; this.instanceMatrix[13] = 0.06; this.instanceMatrix[14] = mine.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.22, 0.24, 0.28]));
          gl.drawElements(gl.TRIANGLES, cylMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        if (sphereMesh) {
          gl.bindVertexArray(sphereMesh.vao);
          const isPulse = Math.sin(timestamp * 0.012) > 0;
          const beaconColor = isPulse ? [2.0, 0.3, 0.1] : [0.5, 0.1, 0.05];
          this.instanceMatrix[0] = 0.2; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.2; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.2; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = mine.x; this.instanceMatrix[13] = 0.18; this.instanceMatrix[14] = mine.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(beaconColor));
          gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }
      });
    }

    // 5cc. Render Erika's Poisonous Plants and Luminous Herbs
    if (this.mobaState.plants && this.mobaState.plants.length > 0) {
      const cylMesh = this.meshBuffers[3] || this.meshBuffers[0];
      const sphereMesh = this.meshBuffers[0];
      const ringMesh = this.meshBuffers[6] || sphereMesh;

      this.mobaState.plants.forEach(plant => {
        // A. Draw active effect radius boundary on ground
        if (ringMesh) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.bindVertexArray(ringMesh.vao);

          const rScale = plant.radius || 5.0;
          const spin = timestamp * 0.0003;
          const cR = Math.cos(spin) * rScale;
          const sR = Math.sin(spin) * rScale;

          this.instanceMatrix[0] = cR; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sR; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.02; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sR; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cR; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = plant.pos[0]; this.instanceMatrix[13] = 0.02; this.instanceMatrix[14] = plant.pos[2]; this.instanceMatrix[15] = 1.0;

          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 0.28);

          // Poisonous = green-purple ring; Luminous = glowing teal-green ring
          const ringColor = plant.type === 'poisonous' ? [0.4, 0.05, 0.55] : [0.05, 0.75, 0.45];
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(ringColor));

          gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }

        // B. Draw Stem/Stalk (Cylinder)
        if (cylMesh) {
          gl.bindVertexArray(cylMesh.vao);
          const stemW = 0.22;
          const stemH = 1.35;
          this.instanceMatrix[0] = stemW; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = stemH; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = stemW; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = plant.pos[0]; this.instanceMatrix[13] = stemH * 0.5; this.instanceMatrix[14] = plant.pos[2]; this.instanceMatrix[15] = 1.0;

          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);

          // Deep green stalk color
          const stemColor = plant.type === 'poisonous' ? [0.15, 0.42, 0.12] : [0.08, 0.52, 0.22];
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(stemColor));
          gl.drawElements(gl.TRIANGLES, cylMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // C. Draw Flower Bulb/Bud (Sphere on top)
        if (sphereMesh) {
          gl.bindVertexArray(sphereMesh.vao);
          const bulbSize = 0.48 + 0.08 * Math.sin(timestamp * 0.006);
          this.instanceMatrix[0] = bulbSize; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = bulbSize; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = bulbSize; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = plant.pos[0]; this.instanceMatrix[13] = 1.35 + bulbSize * 0.5; this.instanceMatrix[14] = plant.pos[2]; this.instanceMatrix[15] = 1.0;

          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);

          // Highly luminescent neon core
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          const bulbColor = plant.type === 'poisonous' ? [1.5, 0.15, 2.0] : [0.15, 2.0, 0.45];
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(bulbColor));
          gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }
      });
    }

    // 5e. Render Celestial Sky Meteors / Fireballs from the Sky
    if (this.mobaState.skyMeteors && this.mobaState.skyMeteors.length > 0) {
      const sphereMesh = this.meshBuffers[0];
      const ringM = this.meshBuffers[6] || sphereMesh;
      this.mobaState.skyMeteors.forEach(m => {
        if (sphereMesh) {
          gl.bindVertexArray(sphereMesh.vao);
          this.instanceMatrix[0] = 1.35; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 1.35; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 1.35; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = m.x; this.instanceMatrix[13] = m.y; this.instanceMatrix[14] = m.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(m.color || [1.8, 0.5, 0.1]));
          gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }
        if (ringM) {
          gl.bindVertexArray(ringM.vao);
          const tScale = (m.radius || 5.0) * (0.8 + 0.2 * Math.sin(timestamp * 0.01));
          this.instanceMatrix[0] = tScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.06; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = tScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = m.x; this.instanceMatrix[13] = 0.04; this.instanceMatrix[14] = m.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.6, 0.2, 0.05]));
          gl.drawElements(gl.TRIANGLES, ringM.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }
      });
    }

    // 6. Draw dynamic Sacred Geometry VFX bursts & spell circles
    const ringMesh = this.meshBuffers[6];
    const ultimateMesh = this.sacredSpellMeshes && this.sacredSpellMeshes.ultimateCircle;
    const novaMesh = this.sacredSpellMeshes && this.sacredSpellMeshes.nova;
    const shieldMesh = this.sacredSpellMeshes && this.sacredSpellMeshes.shieldDome;
    const volCylinder = this.sacredSpellMeshes && this.sacredSpellMeshes.volumetricCylinder;
    const volMandala = this.sacredSpellMeshes && this.sacredSpellMeshes.volumetricMandala;
    const holoGimbal = this.sacredSpellMeshes && this.sacredSpellMeshes.holoGimbal;

    this.mobaState.vfxBursts.forEach(vfx => {
      const maxT = vfx.maxTimer || 1.0;
      const progress = Math.max(0, Math.min(1.0, (maxT - vfx.timer) / maxT));
      const isUltimate = vfx.type === 'ultimate' || vfx.radius >= 6.0;
      const isBarrier = vfx.type === 'barrier';
      const isBlink = vfx.type === 'blinkDepart' || vfx.type === 'blinkArrive';

      if (isUltimate && ultimateMesh) {
        // Grand multi-tier sacred mandala on the arena ground with luminous transparency
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        gl.bindVertexArray(ultimateMesh.vao);
        const uScale = vfx.radius * (0.65 + 0.45 * progress);
        const spin = timestamp * 0.001;
        const cU = Math.cos(spin) * uScale, sU = Math.sin(spin) * uScale;

        this.instanceMatrix[0] = cU; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sU; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.04; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sU; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cU; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.035; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.1);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.04, 0.22 * (1.0 - progress * 0.35)));
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(vfx.color));
        gl.drawElements(gl.TRIANGLES, ultimateMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Volumetric Holographic Trick Pillar of Ritual Light (Multi-slice vertical column)
        if (volCylinder) {
          gl.bindVertexArray(volCylinder.vao);
          const pSpin = -timestamp * 0.002;
          const pRad = vfx.radius * 0.42 * (1.0 - progress * 0.25);
          const cP = Math.cos(pSpin) * pRad, sP = Math.sin(pSpin) * pRad;
          this.instanceMatrix[0] = cP; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sP; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 5.2; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sP; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cP; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.1; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25); // Volumetric Holographic Shader!
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.0, 0.25, 0.45]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.18 * (1.0 - progress * 0.35)));
          gl.drawElements(gl.TRIANGLES, volCylinder.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // Ascending Volumetric Holographic Mandala Rings
        if (volMandala) {
          gl.bindVertexArray(volMandala.vao);
          const mSpin = timestamp * 0.003;
          const mRad = vfx.radius * 0.65;
          const cM = Math.cos(mSpin) * mRad, sM = Math.sin(mSpin) * mRad;
          this.instanceMatrix[0] = cM; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sM; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 2.4; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sM; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cM; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.4 + progress * 7.5; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.95, 0.35, 0.95]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.18 * (1.0 - progress * 0.35)));
          gl.drawElements(gl.TRIANGLES, volMandala.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // Core Gimbal Ring Vortex
        if (holoGimbal) {
          gl.bindVertexArray(holoGimbal.vao);
          const gRad = vfx.radius * 0.38;
          const gSpin = -timestamp * 0.005;
          const cG = Math.cos(gSpin) * gRad, sG = Math.sin(gSpin) * gRad;
          this.instanceMatrix[0] = cG; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sG; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = gRad; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sG; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cG; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 2.2; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.0, 0.9, 0.2]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.20 * (1.0 - progress * 0.35)));
          gl.drawElements(gl.TRIANGLES, holoGimbal.indexCount, gl.UNSIGNED_SHORT, 0);
        }

        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else if (vfx.type === 'arissaStarfall') {
        // ✨ Arissa 1st Magic: Celestial Starfall with small 3D glowing ball particles tumbling from the sky!
        const sphereM = this.meshBuffers[0];
        const ringM = this.meshBuffers[6] || sphereM;
        
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Additive luminous ethereal glow
        gl.depthMask(false);
        
        // A. Translucent ground celestial rune rings
        if (ringM) {
          gl.bindVertexArray(ringM.vao);
          const rScale = vfx.radius * (0.82 + 0.18 * Math.sin(progress * Math.PI));
          const spin = timestamp * 0.0012;
          const cR = Math.cos(spin) * rScale, sR = Math.sin(spin) * rScale;
          this.instanceMatrix[0] = cR; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sR; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.035; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sR; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cR; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.035; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.1);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.9);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.28 * (1.0 - progress * 0.4)));
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.25, 0.85, 1.2]));
          gl.drawElements(gl.TRIANGLES, ringM.indexCount, gl.UNSIGNED_SHORT, 0);
          
          // Concentric inner counter-rotating ring
          const inScale = rScale * 0.52;
          const inSpin = -timestamp * 0.0022;
          const cIn = Math.cos(inSpin) * inScale, sIn = Math.sin(inSpin) * inScale;
          this.instanceMatrix[0] = cIn; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sIn; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.03; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sIn; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cIn; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.04; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.02, 0.22 * (1.0 - progress * 0.45)));
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.8, 0.95, 1.4]));
          gl.drawElements(gl.TRIANGLES, ringM.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        
        // B. Small glowing ball particles tumbling and cascading from the sky!
        if (sphereM) {
          gl.bindVertexArray(sphereM.vao);
          const numSkyBalls = 18;
          for (let i = 0; i < numSkyBalls; i++) {
            const seedAng = (i * 2.39996) + (vfx.x * 0.3); // Golden ratio angle spread
            const seedRad = (((i * 7 + 3) % 11) / 11.0) * (vfx.radius * 0.78);
            const ballX = vfx.x + Math.cos(seedAng) * seedRad;
            const ballZ = vfx.z + Math.sin(seedAng) * seedRad;
            
            // Staggered tumbling drop timing so particles cascade from the sky in waves
            const dropOffset = (i / numSkyBalls) * 0.45;
            const dropFrac = Math.max(0.0, Math.min(1.0, (progress - dropOffset) / (0.55 + dropOffset * 0.1)));
            
            const startY = 10.5 + ((i % 5) * 1.2);
            let ballY = startY * (1.0 - Math.pow(dropFrac, 1.8)) + 0.2;
            if (dropFrac >= 0.92) {
              const bounceT = (dropFrac - 0.92) / 0.08;
              ballY = 0.2 + Math.sin(bounceT * Math.PI) * 0.35;
            }
            
            const baseScale = 0.18 + ((i % 4) * 0.03);
            const bScale = baseScale * (dropFrac < 0.92 ? 1.0 : (1.0 + Math.sin((dropFrac - 0.92) / 0.08 * Math.PI) * 0.4));
            
            // Tumbling 3-axis rotation for authentic tumbling celestial spheres
            const tumbleX = timestamp * 0.007 + i * 1.5;
            const tumbleY = timestamp * 0.009 + i * 2.1;
            const cTX = Math.cos(tumbleX), sTX = Math.sin(tumbleX);
            const cTY = Math.cos(tumbleY), sTY = Math.sin(tumbleY);
            
            this.instanceMatrix[0] = cTY * bScale; this.instanceMatrix[1] = sTX * sTY * bScale; this.instanceMatrix[2] = -cTX * sTY * bScale; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = cTX * bScale; this.instanceMatrix[6] = sTX * bScale; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = sTY * bScale; this.instanceMatrix[9] = -sTX * cTY * bScale; this.instanceMatrix[10] = cTX * cTY * bScale; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = ballX; this.instanceMatrix[13] = ballY; this.instanceMatrix[14] = ballZ; this.instanceMatrix[15] = 1.0;
            
            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
            
            const ballColor = (i % 3 === 0) 
              ? [0.3, 0.95, 1.4]
              : (i % 3 === 1)
              ? [0.65, 0.85, 1.5]
              : [1.2, 1.1, 0.6];
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(ballColor));
            
            // High transparency for ethereal magic effect
            const ballAlpha = Math.max(0.04, 0.40 * (1.0 - progress * 0.35));
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, ballAlpha);
            gl.drawElements(gl.TRIANGLES, sphereM.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }
        
        // C. Ascending celestial starlight column with high transparency
        if (volCylinder) {
          gl.bindVertexArray(volCylinder.vao);
          const cScale = vfx.radius * 0.52 * (1.0 - progress * 0.3);
          const cSpin = timestamp * 0.002;
          const cC = Math.cos(cSpin) * cScale, sC = Math.sin(cSpin) * cScale;
          this.instanceMatrix[0] = cC; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sC; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 4.5; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sC; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cC; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.1; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.3, 0.9, 1.3]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.22 * (1.0 - progress)));
          gl.drawElements(gl.TRIANGLES, volCylinder.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else if (isBarrier && shieldMesh) {
        // Expanding sacred barrier dome with translucent glass-like transparency
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        gl.bindVertexArray(shieldMesh.vao);
        const bScale = vfx.radius * (0.8 + 0.3 * Math.sin(progress * Math.PI));
        this.instanceMatrix[0] = bScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = bScale * 0.9; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = bScale; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.5; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.15);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.85);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(vfx.color));
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.04, 0.30 * (1.0 - progress * 0.3)));
        gl.drawElements(gl.TRIANGLES, shieldMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Volumetric Holographic Shield Column & Orbital Gimbal
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        if (volCylinder) {
          gl.bindVertexArray(volCylinder.vao);
          const cScale = bScale * 0.85;
          this.instanceMatrix[0] = cScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.8; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.05; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.15, 0.98, 0.45]));
          gl.drawElements(gl.TRIANGLES, volCylinder.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        if (holoGimbal) {
          gl.bindVertexArray(holoGimbal.vao);
          const gScale = bScale * 0.72;
          const gSpin = timestamp * 0.004;
          const cG = Math.cos(gSpin) * gScale, sG = Math.sin(gSpin) * gScale;
          this.instanceMatrix[0] = cG; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sG; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = gScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sG; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cG; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 1.0; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.2, 0.95, 0.85]));
          gl.drawElements(gl.TRIANGLES, holoGimbal.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else if (isBlink) {
        // Volumetric Holographic Warp Cylinder & Gimbal Disintegration / Reassembly
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        if (volCylinder) {
          gl.bindVertexArray(volCylinder.vao);
          const wScale = vfx.radius * (1.2 - progress * 0.4);
          this.instanceMatrix[0] = wScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 1.2; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = wScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.05; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(vfx.color));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.28 * (1.0 - progress)));
          gl.drawElements(gl.TRIANGLES, volCylinder.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        if (holoGimbal) {
          gl.bindVertexArray(holoGimbal.vao);
          const gScale = vfx.radius * (0.8 + progress * 0.6);
          const gSpin = timestamp * 0.008;
          const cG = Math.cos(gSpin) * gScale, sG = Math.sin(gSpin) * gScale;
          this.instanceMatrix[0] = cG; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sG; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = gScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sG; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cG; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.9; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.95, 0.45, 1.0]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.28 * (1.0 - progress)));
          gl.drawElements(gl.TRIANGLES, holoGimbal.indexCount, gl.UNSIGNED_SHORT, 0);
        }
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else if (novaMesh) {
        // Sacred Nova expanding starburst & triangle mandala on ground with soft transparency
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        gl.bindVertexArray(novaMesh.vao);
        const nScale = vfx.radius * (0.5 + 0.7 * progress);
        const spin = timestamp * 0.0015;
        const cN = Math.cos(spin) * nScale, sN = Math.sin(spin) * nScale;

        this.instanceMatrix[0] = cN; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sN; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.04; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sN; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cN; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.03; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.12);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.9);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.26 * (1.0 - progress * 0.4)));
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(vfx.color));
        gl.drawElements(gl.TRIANGLES, novaMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Volumetric Holographic Mandala Shockwave Ascending
        if (volMandala) {
          gl.bindVertexArray(volMandala.vao);
          const vScale = nScale * 0.95;
          const vSpin = -timestamp * 0.0025;
          const cV = Math.cos(vSpin) * vScale, sV = Math.sin(vSpin) * vScale;
          this.instanceMatrix[0] = cV; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sV; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.9; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sV; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cV; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.15 + progress * 2.2; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.15, 0.95, 1.0]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.24 * (1.0 - progress)));
          gl.drawElements(gl.TRIANGLES, volMandala.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else if (vfx.type === 'fireExplosion') {
        // High-energy fiery projectile detonation shockwave & fireball blast with translucent flame glow
        const sphereM = this.meshBuffers[0];
        const ringM = this.meshBuffers[6] || this.meshBuffers[0];
        const blastScale = vfx.radius * Math.sin(progress * Math.PI * 0.5);
        
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);

        // 1. Expanding fireball blast
        if (sphereM) {
          gl.bindVertexArray(sphereM.vao);
          this.instanceMatrix[0] = blastScale * 0.75; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = blastScale * 0.75; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = blastScale * 0.75; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = (vfx.y || 0.8) + blastScale * 0.2; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(vfx.color || [1.0, 0.4, 0.1]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.04, 0.35 * (1.0 - progress * 0.5)));
          gl.drawElements(gl.TRIANGLES, sphereM.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }
        
        // 2. Expanding fiery shockwave ring on the ground
        if (ringM) {
          gl.bindVertexArray(ringM.vao);
          const shockR = vfx.radius * (0.8 + progress * 1.4);
          this.instanceMatrix[0] = shockR; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.08; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = shockR; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.04; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.6, 0.6, 0.15]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.28 * (1.0 - progress)));
          gl.drawElements(gl.TRIANGLES, ringM.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }

        // 3. Holographic Detonation Gimbal Scatter
        if (holoGimbal && vfx.isMagic) {
          gl.bindVertexArray(holoGimbal.vao);
          const gScale = blastScale * 1.1;
          const gSpin = timestamp * 0.005;
          const cG = Math.cos(gSpin) * gScale, sG = Math.sin(gSpin) * gScale;
          this.instanceMatrix[0] = cG; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sG; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = gScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sG; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cG; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = (vfx.y || 0.8) + blastScale * 0.3; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.8, 0.8, 0.2]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.26 * (1.0 - progress)));
          gl.drawElements(gl.TRIANGLES, holoGimbal.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else if (vfx.type === 'treeRoots') {
        // AAA Dota-style Overgrowth: Erupting ancient thorny wooden roots & briar ring
        const ringM = this.meshBuffers[6] || this.meshBuffers[0];
        const spikeM = this.meshBuffers[9] || this.meshBuffers[3] || this.meshBuffers[0];
        const growHeight = Math.sin(progress * Math.PI) * 2.4;

        if (ringM) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          gl.bindVertexArray(ringM.vao);
          const rScale = vfx.radius * (0.85 + progress * 0.3);
          this.instanceMatrix[0] = rScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.08; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = rScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.03; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.15, 0.68, 0.2]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.04, 0.35 * (1.0 - progress * 0.4)));
          gl.drawElements(gl.TRIANGLES, ringM.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }

        if (spikeM && growHeight > 0.05) {
          gl.bindVertexArray(spikeM.vao);
          for (let i = 0; i < 6; i++) {
            const angle = (i / 6) * Math.PI * 2 + 0.3;
            const dist = vfx.radius * 0.55;
            const rx = vfx.x + Math.sin(angle) * dist;
            const rz = vfx.z + Math.cos(angle) * dist;
            this.instanceMatrix[0] = 0.45; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = growHeight; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.45; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = rx; this.instanceMatrix[13] = growHeight * 0.45; this.instanceMatrix[14] = rz; this.instanceMatrix[15] = 1.0;
            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.95);
            if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.05);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.38, 0.24, 0.12]));
            gl.drawElements(gl.TRIANGLES, spikeM.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }
      } else if (vfx.type === 'iceStunNova') {
        // AAA Dota-style Glacial Frostbite: Sharp crystalline ice spires bursting from ground with transparent crystal ice
        const ringM = this.meshBuffers[6] || this.meshBuffers[0];
        const spikeM = this.meshBuffers[9] || this.meshBuffers[0];
        const iceHeight = Math.sin(progress * Math.PI) * 2.8;

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);

        if (ringM) {
          gl.bindVertexArray(ringM.vao);
          const iScale = vfx.radius * (0.8 + progress * 0.4);
          this.instanceMatrix[0] = iScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.08; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = iScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.03; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.4, 0.9, 1.6]));
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.04, 0.32 * (1.0 - progress)));
          gl.drawElements(gl.TRIANGLES, ringM.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
        }

        if (spikeM && iceHeight > 0.05) {
          gl.bindVertexArray(spikeM.vao);
          for (let i = 0; i < 6; i++) {
            const angle = (i / 6) * Math.PI * 2;
            const dist = vfx.radius * 0.5;
            const ix = vfx.x + Math.sin(angle) * dist;
            const iz = vfx.z + Math.cos(angle) * dist;
            this.instanceMatrix[0] = 0.5; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = iceHeight; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.5; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = ix; this.instanceMatrix[13] = iceHeight * 0.45; this.instanceMatrix[14] = iz; this.instanceMatrix[15] = 1.0;
            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.65, 1.1, 1.8]));
            if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.04, 0.38 * (1.0 - progress * 0.3)));
            gl.drawElements(gl.TRIANGLES, spikeM.indexCount, gl.UNSIGNED_SHORT, 0);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
          }
        }
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      } else if (vfx.type === 'shadowSmoke') {
        // Invisibility Smoke Cloak: Dense shadowy dark void puff with ethereal transparency
        const sphereM = this.meshBuffers[0];
        if (sphereM) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.bindVertexArray(sphereM.vao);
          const sScale = vfx.radius * (0.6 + progress * 0.8);
          this.instanceMatrix[0] = sScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sScale * 0.8; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = sScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.9; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, (1.0 - progress) * 0.38);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([0.2, 0.06, 0.35]));
          gl.drawElements(gl.TRIANGLES, sphereM.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
          gl.disable(gl.BLEND);
        }
      } else if (vfx.type === 'cloneBurst') {
        // Holographic Clone Summoning Mandala Pulse with ethereal transparency
        const ringM = this.meshBuffers[6] || this.meshBuffers[0];
        if (ringM) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          gl.depthMask(false);
          gl.bindVertexArray(ringM.vao);
          const cScale = vfx.radius * (0.5 + progress * 1.2);
          this.instanceMatrix[0] = cScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.08; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.04; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.03, 0.26 * (1.0 - progress)));
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.2, 0.4, 1.8]));
          gl.drawElements(gl.TRIANGLES, ringM.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      } else if (vfx.type === 'fireTrail') {
        // Blazing Flame Dash Trail Patch with high transparency
        const sphereM = this.meshBuffers[0];
        if (sphereM) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          gl.depthMask(false);
          gl.bindVertexArray(sphereM.vao);
          const fScale = vfx.radius * (1.0 - progress * 0.4);
          this.instanceMatrix[0] = fScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = fScale * 0.5; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = fScale; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.25; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.04, 0.30 * (1.0 - progress)));
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.9, 0.6, 0.1]));
          gl.drawElements(gl.TRIANGLES, sphereM.indexCount, gl.UNSIGNED_SHORT, 0);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
          if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      } else if (ringMesh) {
        // Transparent Expanding Spell Burst Ring
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        gl.bindVertexArray(ringMesh.vao);
        const scale = vfx.radius * (1.2 + 0.8 * progress);
        const ringAlpha = Math.max(0.04, (1.0 - progress) * (vfx.isSpell ? 0.52 : 0.28));
        this.instanceMatrix[0] = scale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.05; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = scale; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = vfx.x; this.instanceMatrix[13] = 0.04; this.instanceMatrix[14] = vfx.z; this.instanceMatrix[15] = 1.0;
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, ringAlpha);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(vfx.color));
        gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    });

    // Render movement green/red clicks ripples using sacred star with soft fade
    if (ringMesh) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.bindVertexArray(ringMesh.vao);
      this.mobaState.clickRipples.forEach(ripple => {
        const t = (0.5 - ripple.timer) / 0.5;
        const scale = 1.2 * t;

        this.instanceMatrix[0] = scale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.04; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = scale; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = ripple.x; this.instanceMatrix[13] = 0.02; this.instanceMatrix[14] = ripple.z; this.instanceMatrix[15] = 1.0;

        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, Math.max(0.05, (1.0 - t) * 0.65));
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(ripple.color));
        gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      });
      if (progInfo.uAlpha) gl.uniform1f(progInfo.uAlpha, 1.0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      // Render red targeting reticle underneath current targetEntity
      if (this.mobaState.targetEntity && this.mobaState.targetEntity.hp > 0) {
        const tPos = this.mobaState.targetEntity.pos || this.mobaState.currentPos;
        const pulse = 1.4 + Math.sin(timestamp * 0.008) * 0.15;
        this.instanceMatrix[0] = pulse; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.06; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = pulse; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = tPos[0]; this.instanceMatrix[13] = 0.03; this.instanceMatrix[14] = tPos[2]; this.instanceMatrix[15] = 1.0;

        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.0, 0.2, 0.1]));
        gl.drawElements(gl.TRIANGLES, ringMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    // 7. Render Spectacular Fire Projectiles with Vertex Animation, Coronal Aura, Trails & Ember Sparks
    const sphereMesh = this.meshBuffers[0];
    const ringMeshForProj = this.meshBuffers[6] || sphereMesh;
    if (sphereMesh && this.mobaState.projectiles && this.mobaState.projectiles.length > 0) {
      this.mobaState.projectiles.forEach(p => {
        // Compact, crisp fireball core scale
        const pCoreScale = p.isTower ? 0.34 : 0.20;
        const pCol = p.color || [1.0, 0.45, 0.1];
        
        // Calculate velocity heading angle for teardrop vertex animation orientation
        let headingAngle = 0.0;
        if (p.targetEntity) {
          const tPos = p.targetEntity.pos || (p.targetEntity === this.mobaState.heroStats ? this.mobaState.currentPos : null);
          if (tPos) {
            headingAngle = Math.atan2(tPos[0] - p.x, tPos[2] - p.z);
          }
        }
        const cosH = Math.cos(headingAngle);
        const sinH = Math.sin(headingAngle);

        // A. Fiery Flame Trail Nodes (Rich yellow/red fading comets)
        if (p.trail && p.trail.length > 0) {
          gl.bindVertexArray(sphereMesh.vao);
          for (let i = 0; i < p.trail.length; i++) {
            const trNode = p.trail[i];
            const tFrac = (i + 1) / p.trail.length;
            const trScale = pCoreScale * (0.88 - tFrac * 0.70) * (0.85 + Math.sin(tFrac * 12.0 + timestamp * 0.015) * 0.15);
            if (trScale <= 0.02) continue;

            this.instanceMatrix[0] = trScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = trScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = trScale; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = trNode.x; this.instanceMatrix[13] = trNode.y || (p.y || 1.0); this.instanceMatrix[14] = trNode.z; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22); // Fire shader!
            
            // Shifting flame trail color from glowing golden yellow to burning orange to deep crimson red
            const trailTint = [
              pCol[0] * (3.4 - tFrac * 1.6),
              pCol[1] * (2.4 - tFrac * 2.1),
              pCol[2] * (0.2 * (1.0 - tFrac))
            ];
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(trailTint));
            gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }

        // B. Flying Ember / Spark Particles
        if (p.sparks && p.sparks.length > 0) {
          gl.bindVertexArray(sphereMesh.vao);
          for (let s = 0; s < p.sparks.length; s++) {
            const spk = p.sparks[s];
            const lifeFrac = Math.max(0, spk.life / spk.maxLife);
            const spkScale = (spk.size * 0.75) * lifeFrac;
            if (spkScale <= 0.008) continue;

            this.instanceMatrix[0] = spkScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
            this.instanceMatrix[4] = 0; this.instanceMatrix[5] = spkScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
            this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = spkScale; this.instanceMatrix[11] = 0;
            this.instanceMatrix[12] = spk.x; this.instanceMatrix[13] = spk.y; this.instanceMatrix[14] = spk.z; this.instanceMatrix[15] = 1.0;

            killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
            gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
            if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
            if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22);
            if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([3.6 * lifeFrac, 1.8 * lifeFrac, 0.15 * lifeFrac]));
            gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
          }
        }

        // C. Fireball Core with Fluid Aerodynamic Vertex Animation
        gl.bindVertexArray(sphereMesh.vao);
        this.instanceMatrix[0] = cosH * pCoreScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinH * pCoreScale; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = pCoreScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinH * pCoreScale; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosH * pCoreScale; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = p.x; this.instanceMatrix[13] = p.y || 1.0; this.instanceMatrix[14] = p.z; this.instanceMatrix[15] = 1.0;

        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 22); // Procedural Fire + Vertex Animation
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([4.2, 3.2, 0.6])); // Incandescent yellow core
        gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // D. Secondary Coronal Swirling Flame Shell (Tight, intense yellow/red emission)
        const coronaScale = pCoreScale * 1.25;
        const spinA = -timestamp * 0.005;
        const cSp = Math.cos(spinA) * coronaScale, sSp = Math.sin(spinA) * coronaScale;
        this.instanceMatrix[0] = cSp; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sSp; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = coronaScale * 0.92; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sSp; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cSp; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = p.x; this.instanceMatrix[13] = p.y || 1.0; this.instanceMatrix[14] = p.z; this.instanceMatrix[15] = 1.0;
        killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([3.2, 0.85, 0.04])); // Fiery flame orange-red
        gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // E. Volumetric Holographic Orbit Gimbal (Reserved exclusively for magic attacks, not default shoot)
        const projHoloGimbal = this.sacredSpellMeshes && this.sacredSpellMeshes.holoGimbal;
        if (p.isMagic && projHoloGimbal) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          gl.depthMask(false);
          gl.bindVertexArray(projHoloGimbal.vao);
          const gScale = pCoreScale * 1.6;
          const gSpin1 = timestamp * 0.007;
          const gSpin2 = -timestamp * 0.005;
          const cG1 = Math.cos(gSpin1) * gScale, sG1 = Math.sin(gSpin1) * gScale;
          this.instanceMatrix[0] = cG1; this.instanceMatrix[1] = Math.sin(gSpin2) * 0.15 * gScale; this.instanceMatrix[2] = -sG1; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = gScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sG1; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cG1; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = p.x; this.instanceMatrix[13] = p.y || 1.0; this.instanceMatrix[14] = p.z; this.instanceMatrix[15] = 1.0;
          killer.Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 25); // Volumetric Hologram!
          const holoColor = p.isTower ? [1.0, 0.85, 0.2] : (pCol[0] > 0.6 ? [0.2, 0.95, 1.0] : [0.95, 0.25, 0.85]);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array(holoColor));
          gl.drawElements(gl.TRIANGLES, projHoloGimbal.indexCount, gl.UNSIGNED_SHORT, 0);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }

        // Reset matType
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      });
    }

    // 8. Render Overhead 3D Dual Resource Bars (Green Energy for Allies, Red Energy for Enemies & Blue Mana - Always Visible for All Actors)
    const cubeMesh = this.meshBuffers[1];
    if (cubeMesh) {
      gl.bindVertexArray(cubeMesh.vao);

      if (!this._mobaHpDarkBuf) {
        this._mobaHpDarkBuf = new Float32Array([0.05, 0.05, 0.08]);
        this._mobaHpRedBuf = new Float32Array([2.5, 0.1, 0.15]);
        this._mobaHpGreenBuf = new Float32Array([0.16, 1.9, 0.44]);
        this._mobaMpDarkBuf = new Float32Array([0.03, 0.05, 0.12]);
        this._mobaMpBlueBuf = new Float32Array([0.36, 1.16, 1.96]);
      }
      const cheapBarMat = typeof isCheapMat !== 'undefined' ? isCheapMat : !!(this.state.fpsCheapMaterial || (this.isMobileDevice && this.isMobileDevice()));
      const maxBarDistSq = (cheapBarMat ? 26.0 : 45.0) ** 2;

      const drawDualBar3D = (pos, yOffset, curHp, maxHp, curMp, maxMp, width = 1.6, height = 0.11, isEnemy = false) => {
        if (!pos) return;
        const cX = typeof camX !== 'undefined' ? camX : (pCenterPos ? pCenterPos[0] : 0);
        const cZ = typeof camZ !== 'undefined' ? camZ : (pCenterPos ? pCenterPos[2] : 0);
        const dx = pos[0] - cX, dz = pos[2] - cZ;
        if (dx * dx + dz * dz > maxBarDistSq) return;

        const hpPct = Math.max(0, Math.min(1.0, (curHp || 0) / Math.max(1, maxHp || 1)));
        const mpPct = Math.max(0, Math.min(1.0, (curMp || 0) / Math.max(1, maxMp || 1)));

        // --- 1. HEALTH BAR (Energy / Vitality) ---
        // Dark background bar
        this.instanceMatrix[0] = width; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = height; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = height; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = pos[0]; this.instanceMatrix[13] = pos[1] + yOffset + height * 0.65; this.instanceMatrix[14] = pos[2]; this.instanceMatrix[15] = 1.0;
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, this._mobaHpDarkBuf);
        gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Foreground Energy fill
        const hpFillW = Math.max(0.01, width * hpPct);
        const hpShiftX = (hpFillW - width) * 0.5;
        this.instanceMatrix[0] = hpFillW;
        this.instanceMatrix[12] = pos[0] + hpShiftX;
        // Separated Y offset to exactly 0.015 (1.5cm) to completely avoid depth Z-fighting flickering!
        this.instanceMatrix[13] = pos[1] + yOffset + height * 0.65 + 0.015;
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        
        // Emissive Color selection: ENEMY has RED energy bar, ALLY has GREEN energy bar
        const energyColor = isEnemy ? this._mobaHpRedBuf : this._mobaHpGreenBuf;
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, energyColor);
        gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // --- 2. BLUE BAR (Mana / Spellpower) ---
        // Dark background bar
        this.instanceMatrix[0] = width;
        this.instanceMatrix[12] = pos[0];
        this.instanceMatrix[13] = pos[1] + yOffset - height * 0.65;
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, this._mobaMpDarkBuf);
        gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        // Foreground Blue Mana fill
        const mpFillW = Math.max(0.01, width * mpPct);
        const mpShiftX = (mpFillW - width) * 0.5;
        this.instanceMatrix[0] = mpFillW;
        this.instanceMatrix[12] = pos[0] + mpShiftX;
        // Separated Y offset to exactly 0.015 (1.5cm) to completely avoid depth Z-fighting flickering!
        this.instanceMatrix[13] = pos[1] + yOffset - height * 0.65 + 0.015;
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, this._mobaMpBlueBuf);
        gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      };

      // 1. Player hero dual overhead bar (Green Energy + Blue Mana, never Enemy)
      const pStats = this.mobaState.heroStats;
      if (pStats && pStats.hp > 0) {
        drawDualBar3D(this.mobaState.currentPos, 2.4, pStats.hp, pStats.maxHp, pStats.mana, pStats.maxMana, 1.8, 0.12, false);
      }

      // 2. Bot heroes dual overhead bars (Green Energy for Allies, Red for Enemies)
      if (this.mobaState.players) {
        this.mobaState.players.forEach(p => {
          if (p.hp > 0 && p.pos) {
            const isEnemy = p.team !== this.mobaState.team;
            drawDualBar3D(p.pos, 2.35, p.hp, p.maxHp, p.mp || 250, p.maxMp || 250, 1.7, 0.11, isEnemy);
          }
        });
      }

      // 3. Creeps dual overhead bars (Green Energy for Allies, Red for Enemies)
      if (this.mobaState.creeps) {
        this.mobaState.creeps.forEach(c => {
          if (c.hp > 0 && c.pos) {
            const isEnemy = c.team !== this.mobaState.team;
            const mult = c.scaleMultiplier || 1.0;
            const barHeight = 1.3 * mult;
            const barWidth = 1.25 * mult;
            drawDualBar3D(c.pos, barHeight, c.hp, c.maxHp, c.mp || 100, c.maxMp || 100, barWidth, 0.09, isEnemy);
          }
        });
      }

      // 4. Towers dual overhead bars (Green Energy for Allies, Red for Enemies)
      if (this.mobaState.towers) {
        this.mobaState.towers.forEach(t => {
          if (t.hp > 0 && t.pos) {
            const isEnemy = t.team !== this.mobaState.team;
            drawDualBar3D(t.pos, 3.9, t.hp, t.maxHp, t.mp || 400, t.maxMp || 400, 2.8, 0.18, isEnemy);
          }
        });
      }

      // 5. Trons dual overhead bars (Green Energy for Allies, Red for Enemies)
      if (this.mobaState.trons) {
        if (this.mobaState.trons.RED && this.mobaState.trons.RED.hp > 0) {
          const isEnemy = 'RED' !== this.mobaState.team;
          const maxHpR = this.mobaState.trons.RED.maxHp || 4500;
          drawDualBar3D(this.mobaState.trons.RED.pos, 3.8, this.mobaState.trons.RED.hp, maxHpR, this.mobaState.trons.RED.mp || 1000, 1000, 3.6, 0.20, isEnemy);
        }
        if (this.mobaState.trons.BLACK && this.mobaState.trons.BLACK.hp > 0) {
          const isEnemy = 'BLACK' !== this.mobaState.team;
          const maxHpB = this.mobaState.trons.BLACK.maxHp || 4500;
          drawDualBar3D(this.mobaState.trons.BLACK.pos, 3.8, this.mobaState.trons.BLACK.hp, maxHpB, this.mobaState.trons.BLACK.mp || 1000, 1000, 3.6, 0.20, isEnemy);
        }
      }
    }

    // 9. Draw high-performance cheap GPU particles for magic bursts, sparks, and ambient stardust
    this.drawGpuParticles(progInfo);
  }

}

export function registerMobaRenderer(EngineApp) {
  for (const key of Object.getOwnPropertyNames(MobaRendererExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(MobaRendererExtension.prototype, key)
      );
    }
  }
}
