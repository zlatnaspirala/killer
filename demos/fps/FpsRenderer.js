/** FPS arena renderer (world, bots, projectiles, pickups, view-model gun). Installed on the app class. */
import { killer } from "../../src/index.js";
import { FILAMENT_MATERIALS_CATALOG } from "../../maps/index.js";

const { Mat4 } = killer;

export class FpsRendererExtension {
  buildPrismVelocityMatrix(pos, vel, radius = 0.20) {
    let vx = vel ? vel[0] : 0;
    let vy = vel ? vel[1] : 0;
    let vz = vel ? vel[2] : -1;
    let len = Math.hypot(vx, vy, vz);
    if (len < 1e-5) {
      vx = 0; vy = 0; vz = -1; len = 1;
    }
    const fx = vx / len, fy = vy / len, fz = vz / len;

    // Choose non-collinear world up
    const uxRef = Math.abs(fy) > 0.94 ? 1 : 0;
    const uyRef = Math.abs(fy) > 0.94 ? 0 : 1;
    const uzRef = 0;

    // right = normalize(cross(worldUp, fwd))
    let rx = uyRef * fz - uzRef * fy;
    let ry = uzRef * fx - uxRef * fz;
    let rz = uxRef * fy - uyRef * fx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen; ry /= rLen; rz /= rLen;

    // up = cross(fwd, right)
    const ux = fy * rz - fz * ry;
    const uy = fz * rx - fx * rz;
    const uz = fx * ry - fy * rx;

    const xyScale = radius * 0.72;
    const zScale = radius * 1.15;

    this.instanceMatrix[0] = rx * xyScale; this.instanceMatrix[1] = ry * xyScale; this.instanceMatrix[2] = rz * xyScale; this.instanceMatrix[3] = 0;
    this.instanceMatrix[4] = ux * xyScale; this.instanceMatrix[5] = uy * xyScale; this.instanceMatrix[6] = uz * xyScale; this.instanceMatrix[7] = 0;
    this.instanceMatrix[8] = fx * zScale;  this.instanceMatrix[9] = fy * zScale;  this.instanceMatrix[10] = fz * zScale; this.instanceMatrix[11] = 0;
    this.instanceMatrix[12] = pos[0];      this.instanceMatrix[13] = pos[1];      this.instanceMatrix[14] = pos[2];      this.instanceMatrix[15] = 1;
  }

  renderFpsScene(progInfo, timestamp, dt) {
    const gl = this.gl;
    const ds = this.state.demoScene || '';

    const cubeMesh = this.meshBuffers[1];
    const sphereMesh = this.meshBuffers[0];
    const icosaMesh = this.meshBuffers[4];
    const pyramidMesh = this.meshBuffers[9];
    const prismMesh = this.prismMesh || this.meshBuffers[10] || pyramidMesh;

    if (this.state.fpsSkyFX && this.state.fpsSkyFX !== 'minimal') {
      this.renderSkyDome(gl, this.viewProjMatrix, this.state.camPos, timestamp);
      gl.useProgram(progInfo.prog);
    }

    const numSceneEnts = this.sceneEntities ? this.sceneEntities.length : 0;
    const doHzbFrustumCull = Boolean(this.postProcState && this.postProcState.hzb && this.postProcState.hzb.enabled && this.postProcState.hzb.culling);
    const vp = this.viewProjMatrix;
    let hzbTested = 0;
    let hzbCulled = 0;

    for (let i = 0; i < numSceneEnts; i++) {
      const ent = this.sceneEntities[i];
      if (ent.id === 0) continue;

      if (doHzbFrustumCull && ent.id !== 1 && ent.pos && ent.scale) {
        hzbTested++;
        const ex = ent.pos[0], ey = ent.pos[1], ez = ent.pos[2];
        const sx = ent.scale[0] * 0.55, sy = ent.scale[1] * 0.55, sz = ent.scale[2] * 0.55;
        // Conservative clip-space AABB visibility check for HZB / frustum culling
        let anyInFront = false;
        let minNdcX = Infinity, maxNdcX = -Infinity, minNdcY = Infinity, maxNdcY = -Infinity;
        for (let cx = -1; cx <= 1; cx += 2) {
          for (let cy = -1; cy <= 1; cy += 2) {
            for (let cz = -1; cz <= 1; cz += 2) {
              const px = ex + cx * sx;
              const py = ey + cy * sy;
              const pz = ez + cz * sz;
              const cw = vp[3] * px + vp[7] * py + vp[11] * pz + vp[15];
              if (cw > 0.05) {
                anyInFront = true;
                const ndcX = (vp[0] * px + vp[4] * py + vp[8] * pz + vp[12]) / cw;
                const ndcY = (vp[1] * px + vp[5] * py + vp[9] * pz + vp[13]) / cw;
                if (ndcX < minNdcX) minNdcX = ndcX;
                if (ndcX > maxNdcX) maxNdcX = ndcX;
                if (ndcY < minNdcY) minNdcY = ndcY;
                if (ndcY > maxNdcY) maxNdcY = ndcY;
              }
            }
          }
        }
        if (!anyInFront || maxNdcX < -1.35 || minNdcX > 1.35 || maxNdcY < -1.35 || minNdcY > 1.35) {
          hzbCulled++;
          continue;
        }
      }

      let meshToDraw = cubeMesh;
      if (ent.collider && ent.collider.includes('Sphere')) meshToDraw = sphereMesh;
      else if (ent.meshType === 'pyramid' || (ent.collider && ent.collider.includes('Pyramid'))) meshToDraw = pyramidMesh;
      else if (ent.trigger) meshToDraw = icosaMesh;

      if (!meshToDraw) continue;
      gl.bindVertexArray(meshToDraw.vao);

      const posX = ent.pos[0], posY = ent.pos[1], posZ = ent.pos[2];
      const scaX = ent.scale[0], scaY = ent.scale[1], scaZ = ent.scale[2];

      this.instanceMatrix[0] = scaX; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
      this.instanceMatrix[4] = 0; this.instanceMatrix[5] = scaY; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
      this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = scaZ; this.instanceMatrix[11] = 0;
      this.instanceMatrix[12] = posX; this.instanceMatrix[13] = posY; this.instanceMatrix[14] = posZ; this.instanceMatrix[15] = 1;

      Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

      const mat = (ent.materialKey && FILAMENT_MATERIALS_CATALOG[ent.materialKey]) || null;
      const matType = mat ? (mat.matTypeId !== undefined ? mat.matTypeId : 0) : 0;
      const noiseScale = mat ? (mat.noiseScale || 1.0) : 1.0;
      const clearCoat = mat ? (mat.clearCoat || 0.0) : 0.0;
      const bumpStrength = mat ? (mat.bumpStrength || 0.0) : 0.0;

      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, ent.color);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, ent.roughness !== undefined ? ent.roughness : 0.4);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, ent.metallic !== undefined ? ent.metallic : 0.3);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, noiseScale);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, bumpStrength);

      gl.drawElements(gl.TRIANGLES, meshToDraw.indexCount, gl.UNSIGNED_SHORT, 0);
    }
    if (hzbTested > 0) {
      this._hzbLastCullPct = (hzbCulled / hzbTested) * 100.0;
    }

    const numDmgActors = this.damageActors ? this.damageActors.length : 0;
    for (let i = 0; i < numDmgActors; i++) {
      const actor = this.damageActors[i];
      let meshToDraw = cubeMesh;
      if (actor.collider && actor.collider.includes('Sphere')) meshToDraw = sphereMesh;

      if (!meshToDraw) continue;
      gl.bindVertexArray(meshToDraw.vao);

      const posX = actor.pos[0];
      let posY = actor.pos[1];
      const posZ = actor.pos[2];
      const scaX = actor.scale[0];
      let scaY = actor.scale[1];
      const scaZ = actor.scale[2];

      let rotY = 0;
      if (actor.name.includes('Drone') && actor.alive) {
        posY += Math.sin(timestamp * 0.003 + actor.id) * 0.25;
        rotY = timestamp * 0.0015;
      } else if (actor.name.includes('Sphere') && actor.alive) {
        rotY = timestamp * 0.002;
      }

      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      if (!actor.alive) scaY *= 0.35;

      this.instanceMatrix[0] = cosR * scaX; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR * scaX; this.instanceMatrix[3] = 0;
      this.instanceMatrix[4] = 0; this.instanceMatrix[5] = scaY; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
      this.instanceMatrix[8] = sinR * scaZ; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR * scaZ; this.instanceMatrix[11] = 0;
      this.instanceMatrix[12] = posX; this.instanceMatrix[13] = posY; this.instanceMatrix[14] = posZ; this.instanceMatrix[15] = 1;

      Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

      gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);

      let drawColor = actor.color;
      let actMatType = 0, actBump = 0.0, actNoise = 1.0;

      if (actor.name.includes('Drone')) { actMatType = 3; actBump = 1.2; }
      else if (actor.name.includes('Monolith')) { actMatType = 2; actBump = 2.4; actNoise = 16.0; }
      else if (actor.name.includes('Sphere')) { actMatType = 7; actBump = 2.0; actNoise = 20.0; }
      else if (actor.name.includes('Crate')) { actMatType = 1; actBump = 1.6; actNoise = 22.0; }

      if (!actor.alive) {
        drawColor = [0.25, 0.25, 0.28];
        actMatType = 6;
        actBump = 2.0;
      } else if (actor.hitFlashTimer > 0) {
        drawColor = [1.0, 0.35, 0.35];
      }

      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, drawColor);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, actor.alive ? 0.20 : 0.85);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, actor.alive ? 0.90 : 0.10);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, actMatType);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, actNoise);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, actBump);

      gl.drawElements(gl.TRIANGLES, meshToDraw.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    if (prismMesh && this.projectilePool) {
      gl.bindVertexArray(prismMesh.vao);
      const numProj = this.projectilePool.length;
      for (let pi = 0; pi < numProj; pi++) {
        const p = this.projectilePool[pi];
        if (!p.active) continue;

        const r = p.radius || 0.20;
        this.buildPrismVelocityMatrix(p.pos, p.velocity, r);

        Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, p.color);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.05);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12);
        if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
        if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
        if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
        gl.drawElements(gl.TRIANGLES, prismMesh.indexCount, prismMesh.indexType || gl.UNSIGNED_SHORT, 0);
      }
    }

    if (this.active3DBots && cubeMesh && sphereMesh) {
      const numBots = this.active3DBots.length;
      for (let bi = 0; bi < numBots; bi++) {
        const bot = this.active3DBots[bi];
        if (!bot.alive && bot.respawnTimer < 1.2) continue;

        if (bot.alive) {
          const dx = this.state.camPos[0] - bot.pos[0];
          const dy = (this.state.camPos[1] - 0.2) - (bot.pos[1] + 1.2);
          const dz = this.state.camPos[2] - bot.pos[2];
          const dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - (bot.yaw || 0);
            while (diff < -Math.PI) diff += Math.PI * 2;
            while (diff > Math.PI) diff -= Math.PI * 2;
            bot.yaw = (bot.yaw || 0) + diff * 0.25;
            const targetPitch = Math.max(-0.6, Math.min(0.6, Math.atan2(-dy, dist)));
            bot.pitch = (bot.pitch || 0) + (targetPitch - (bot.pitch || 0)) * 0.25;
          }
        }

        const charYaw = bot.yaw || 0;
        const charPitch = bot.pitch || 0;
        const charPos = bot.pos;
        const swingAngle = Math.sin(timestamp * 0.008 + bot.id) * 0.45;
        const drawCol = bot.hitFlashTimer > 0 ? [1.0, 0.3, 0.3] : (bot.alive ? bot.color : [0.6, 0.2, 0.2]);

        if (this.soldierMesh) {
          if (this.soldierSkeletonData) {
            let skinMatrices = null;
            if (!bot.alive) {
              const deathTime = Math.min(2.35, Math.max(0, 4.0 - bot.respawnTimer));
              skinMatrices = this.evaluateSoldierSkeleton(deathTime, 'dead');
            } else {
              const animTime = timestamp * 0.0012 + bot.id * 1.35;
              const isMoving = Math.hypot(bot.velocity[0], bot.velocity[2]) > 0.25;
              const isAttacking = bot.fireTimer < 0.35;
              const animToPlay = isAttacking ? 'attack' : (isMoving ? 'walk' : 'idle');
              skinMatrices = this.evaluateSoldierSkeleton(animTime, animToPlay);
            }
            if (skinMatrices) {
              this.updateSoldierMeshBuffer(skinMatrices);
            }
          }
          const isMoving = bot.alive && Math.hypot(bot.velocity[0], bot.velocity[2]) > 0.25;
          const bob = isMoving ? Math.abs(Math.sin(timestamp * 0.008 + bot.id)) * 0.08 : 0;
          this.drawBotMeshPart(progInfo, this.soldierMesh, charPos, charYaw, 0, bob, 0, 1.0, 1.0, 1.0, drawCol, 0.3, 0.1, 3, 0.1, charPitch);
        } else {
          this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0, 1.1, 0, 0.45, 0.6, 0.25, drawCol, 0.25, 0.85, 3, 0.5, charPitch);
          this.drawBotMeshPart(progInfo, sphereMesh, charPos, charYaw, 0, 1.65, 0, 0.28, 0.28, 0.28, [0.85, 0.85, 0.88], 0.35, 0.10, 0, 0.0, charPitch);
          this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0, 1.68, 0.2, 0.24, 0.12, 0.1, [0.06, 0.85, 0.95], 0.05, 0.95, 12, 0.9, charPitch);
          this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, -0.32, 1.05 + Math.sin(swingAngle) * 0.08, Math.sin(swingAngle) * 0.2, 0.15, 0.5, 0.15, drawCol, 0.25, 0.85, 3, 0.3, charPitch);
          this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0.32, 1.05 - Math.sin(swingAngle) * 0.08, -Math.sin(swingAngle) * 0.2, 0.15, 0.5, 0.15, drawCol, 0.25, 0.85, 3, 0.3, charPitch);
          this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, -0.16, 0.45 - Math.sin(swingAngle) * 0.06, -Math.sin(swingAngle) * 0.25, 0.18, 0.6, 0.18, [0.15, 0.18, 0.22], 0.45, 0.30, 5, 0.8, 0);
          this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0.16, 0.45 + Math.sin(swingAngle) * 0.06, Math.sin(swingAngle) * 0.25, 0.18, 0.6, 0.18, [0.15, 0.18, 0.22], 0.45, 0.30, 5, 0.8, 0);
          this.drawBotMeshPart(progInfo, cubeMesh, charPos, charYaw, 0.35, 1.1, 0.35, 0.12, 0.15, 0.60, [0.2, 0.2, 0.25], 0.15, 0.9, 3, 0.2, charPitch);
        }
      }
    }

    if (this.fpsGameMode === 'multiplayer' && this.remotePlayers && this.remotePlayers.size > 0 && cubeMesh) {
      const nowTs = performance.now();
      for (const [peerId, peer] of this.remotePlayers.entries()) {
        if (peerId === this.net?.localPlayerId) continue;
        if (!peer.pos || (nowTs - (peer.lastUpdate || 0) > 12000)) {
          this.remotePlayers.delete(peerId);
          continue;
        }
        const peerYaw = (peer.rot && peer.rot[1]) || 0;
        const peerPitch = (peer.rot && peer.rot[2]) || 0;
        const pCol = [0.2, 0.85, 0.95];
        if (this.soldierMesh) {
          this.drawBotMeshPart(progInfo, this.soldierMesh, peer.pos, peerYaw, 0, 0, 0, 1.0, 1.0, 1.0, pCol, 0.3, 0.2, 3, 0.1, peerPitch);
        } else {
          this.drawBotMeshPart(progInfo, cubeMesh, peer.pos, peerYaw, 0, 1.0, 0, 0.55, 1.6, 0.45, pCol, 0.3, 0.4, 3, 0.1, peerPitch);
        }
      }
    }

    if (this.botProjectilePool && prismMesh) {
      gl.bindVertexArray(prismMesh.vao);
      const numBotProj = this.botProjectilePool.length;
      for (let bpi = 0; bpi < numBotProj; bpi++) {
        const bp = this.botProjectilePool[bpi];
        if (!bp.active) continue;
        const r = bp.radius || 0.22;
        this.buildPrismVelocityMatrix(bp.pos, bp.velocity, r);

        Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, bp.color || [1, 0.2, 0.2]);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.05);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.95);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12);
        if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
        if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
        if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
        gl.drawElements(gl.TRIANGLES, prismMesh.indexCount, prismMesh.indexType || gl.UNSIGNED_SHORT, 0);
      }
    }

    if (this.bloodParticlePool && sphereMesh) {
      gl.bindVertexArray(sphereMesh.vao);
      const numP = this.bloodParticlePool.length;
      for (let pi = 0; pi < numP; pi++) {
        const bp = this.bloodParticlePool[pi];
        if (!bp.active) continue;

        const lifeFrac = Math.max(0.01, 1.0 - (bp.age / bp.lifetime));
        const r = bp.size * lifeFrac;

        this.instanceMatrix[0] = r; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = r; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = r; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = bp.pos[0]; this.instanceMatrix[13] = bp.pos[1]; this.instanceMatrix[14] = bp.pos[2]; this.instanceMatrix[15] = 1;

        Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);

        const col = [bp.color[0] * lifeFrac, bp.color[1] * lifeFrac, bp.color[2] * lifeFrac];
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, col);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.15);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.45);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 3);
        if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
        if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.5);
        if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
        gl.drawElements(gl.TRIANGLES, sphereMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    if (this.itemPickups && this.itemPickups.length > 0) {
      const torusMesh = this.meshBuffers[3];
      const numItems = this.itemPickups.length;
      for (let i = 0; i < numItems; i++) {
        const item = this.itemPickups[i];
        if (!item.active) continue;

        let meshToDraw = cubeMesh;
        if (item.meshType === 'sphere' && sphereMesh) meshToDraw = sphereMesh;
        else if (item.meshType === 'torus' && torusMesh) meshToDraw = torusMesh;
        else if (item.meshType === 'icosa' && icosaMesh) meshToDraw = icosaMesh;
        else if (item.meshType === 'cube' && cubeMesh) meshToDraw = cubeMesh;

        if (!meshToDraw) continue;
        gl.bindVertexArray(meshToDraw.vao);

        const rotY = timestamp * 0.0028 + (item.id * 1.3);
        const floatY = item.pos[1] + Math.sin(timestamp * 0.0035 + item.id) * 0.12;
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);
        const scaX = item.scale[0] || 0.45;
        const scaY = item.scale[1] || 0.45;
        const scaZ = item.scale[2] || 0.45;

        this.instanceMatrix[0] = cosR * scaX; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR * scaX; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = scaY; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinR * scaZ; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR * scaZ; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = item.pos[0]; this.instanceMatrix[13] = floatY; this.instanceMatrix[14] = item.pos[2]; this.instanceMatrix[15] = 1;

        Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, item.color || [1, 1, 1]);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.15);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.85);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 12);
        if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
        if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.8);
        if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
        gl.drawElements(gl.TRIANGLES, meshToDraw.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    if (this.spawnPoints && this.spawnPoints.length > 0 && cubeMesh) {
      gl.bindVertexArray(cubeMesh.vao);
      const numSpawn = this.spawnPoints.length;
      for (let i = 0; i < numSpawn; i++) {
        const sp = this.spawnPoints[i];
        this.instanceMatrix[0] = 0.9; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.04; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = 0.9; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = sp.pos[0]; this.instanceMatrix[13] = sp.pos[1] + 0.02; this.instanceMatrix[14] = sp.pos[2]; this.instanceMatrix[15] = 1;

        Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, [0.20, 0.65, 0.95]);
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.2);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.9);
        if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 11);
        if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 20.0);
        if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
        if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);
        gl.drawElements(gl.TRIANGLES, cubeMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    if (cubeMesh && sphereMesh) {
      const bobT = this.weaponState ? this.weaponState.bobTimer : 0;
      const recoil = this.weaponState ? this.weaponState.recoil : 0;
      const mFlash = this.weaponState ? this.weaponState.muzzleFlash : 0;

      const bobX = Math.cos(bobT * 0.5) * 0.012;
      const bobY = Math.sin(bobT) * 0.008;

      const cF = this.state.camFront;
      const cR = this.state.camRight;
      this._cUp[0] = cR[1] * cF[2] - cR[2] * cF[1];
      this._cUp[1] = cR[2] * cF[0] - cR[0] * cF[2];
      this._cUp[2] = cR[0] * cF[1] - cR[1] * cF[0];

      const forwardDist = 0.48 - recoil * 0.055;
      const rightDist = 0.22 + bobX;
      const upDist = -0.18 + bobY + recoil * 0.015;

      this._gunAnchor[0] = this.state.camPos[0] + cF[0] * forwardDist + cR[0] * rightDist + this._cUp[0] * upDist;
      this._gunAnchor[1] = this.state.camPos[1] + cF[1] * forwardDist + cR[1] * rightDist + this._cUp[1] * upDist;
      this._gunAnchor[2] = this.state.camPos[2] + cF[2] * forwardDist + cR[2] * rightDist + this._cUp[2] * upDist;

      if (this.gunMesh) {
        const gunCol = this.gunMesh.texture ? [1.0, 1.0, 1.0] : [0.85, 0.85, 0.88];
        this.drawGunPart(progInfo, this.gunMesh, this._gunAnchor, cF, cR, this._cUp, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0, gunCol, 0.35, 0.72, 0, 1.0, 0.15, 0.0);
      } else {
        const wColor = this.weaponConfig ? this.weaponConfig.color : [0.06, 0.85, 0.95];
        this.drawGunPart(progInfo, cubeMesh, this._gunAnchor, cF, cR, this._cUp, 0.0, 0.0, 0.0, 0.065, 0.075, 0.22, [0.12, 0.14, 0.18], 0.30, 0.85, 5, 45.0, 0.9, 1.6);
        this.drawGunPart(progInfo, cubeMesh, this._gunAnchor, cF, cR, this._cUp, 0.14, 0.0, 0.015, 0.045, 0.045, 0.16, wColor, 0.20, 0.95, 3, 35.0, 0.0, 1.4);
      }

      if (mFlash > 0.05 && (prismMesh || sphereMesh)) {
        const flashScale = 0.075 * mFlash;
        this.drawGunPart(progInfo, prismMesh || sphereMesh, this._gunAnchor, cF, cR, this._cUp, 0.42, 0.0, 0.035, flashScale, flashScale, flashScale * 1.4, [1.0, 0.9, 0.5], 0.0, 1.0, 12, 1.0, 0.0, 0.0);
      }
    }
  }
}

export function registerFpsRenderer(Target) {
  for (const key of Object.getOwnPropertyNames(FpsRendererExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(Target.prototype, key, Object.getOwnPropertyDescriptor(FpsRendererExtension.prototype, key));
    }
  }
}
