/** MOBA Creep Waves, Defense Towers, Ravens & AI Hero Bots */
import { Mat4 } from "../../math/Mat4.js";
import { globalForestLayoutEngine } from "../../core/ProceduralGeometryFactory.js";

export class MobaEntitiesExtension {
  spawnMobaCreepWave() {
    if (!this.mobaState) return;
    if (!this.mobaState.creeps) this.mobaState.creeps = [];
    if (!this.mobaState.laneCreepBuffs) {
      this.mobaState.laneCreepBuffs = {
        RED: { top: 1.0, mid: 1.0, bot: 1.0 },
        BLACK: { top: 1.0, mid: 1.0, bot: 1.0 }
      };
    }
    const idSuffix = Date.now().toString(36);
    const lanes = ['top', 'mid', 'bot'];

    lanes.forEach(lane => {
      const redWaypoints = globalForestLayoutEngine.getCreepWaypoints(lane, 'RED');
      const blackWaypoints = globalForestLayoutEngine.getCreepWaypoints(lane, 'BLACK');

      // 4 RED Creeps per lane (3 lanes * 4 = 12 RED creeps total)
      const redBuff = (this.mobaState.laneCreepBuffs.RED && this.mobaState.laneCreepBuffs.RED[lane]) || 1.0;
      const redHp = Math.round(300 * redBuff);
      const redDmg = Math.round(22 * redBuff);
      const isRedBuffed = redBuff > 1.05;

      for (let i = 0; i < 4; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const jitterX = (col - 0.5) * 1.3;
        const jitterZ = (row - 0.5) * 1.5;
        const startP = redWaypoints[0];
        this.mobaState.creeps.push({
          id: `creep_red_${lane}_${idSuffix}_${i}`,
          team: 'RED',
          lane,
          waypoints: redWaypoints,
          waypointIndex: 1,
          hp: redHp,
          maxHp: redHp,
          mp: 100,
          maxMp: 100,
          damage: redDmg,
          speed: 2.6,
          attackRange: 1.8,
          attackCooldown: 1.0,
          attackTimer: 0,
          pos: [startP[0] + jitterX, 0, startP[2] + jitterZ],
          type: 'melee',
          scaleMultiplier: redBuff,
          isBuffed: isRedBuffed
        });
      }

      // 4 BLACK Creeps per lane (3 lanes * 4 = 12 BLACK creeps total)
      const blackBuff = (this.mobaState.laneCreepBuffs.BLACK && this.mobaState.laneCreepBuffs.BLACK[lane]) || 1.0;
      const blackHp = Math.round(300 * blackBuff);
      const blackDmg = Math.round(22 * blackBuff);
      const isBlackBuffed = blackBuff > 1.05;

      for (let i = 0; i < 4; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const jitterX = (col - 0.5) * 1.3;
        const jitterZ = (row - 0.5) * 1.5;
        const startP = blackWaypoints[0];
        this.mobaState.creeps.push({
          id: `creep_black_${lane}_${idSuffix}_${i}`,
          team: 'BLACK',
          lane,
          waypoints: blackWaypoints,
          waypointIndex: 1,
          hp: blackHp,
          maxHp: blackHp,
          mp: 100,
          maxMp: 100,
          damage: blackDmg,
          speed: 2.6,
          attackRange: 1.8,
          attackCooldown: 1.0,
          attackTimer: 0,
          pos: [startP[0] + jitterX, 0, startP[2] + jitterZ],
          type: 'melee',
          scaleMultiplier: blackBuff,
          isBuffed: isBlackBuffed
        });
      }
    });
  }

  resolveMobaCollision(pos, radius = 0.65) {
    if (!pos) return;

    // 1. Resolve procedural forest tree collisions (tightly fitted to tree trunk dimensions)
    globalForestLayoutEngine.resolveTreeCollisions(pos, radius);

    // 1b. Resolve procedural forest stone / boulder collisions against characters
    if (globalForestLayoutEngine.resolveBoulderCollisions) {
      globalForestLayoutEngine.resolveBoulderCollisions(pos, radius);
    }

    // 2. Solid obstacles in arena (Active Trons and Defensive Towers)
    const obstacles = [];

    // Trons with dynamic positions and accurate collision base radius
    if (this.mobaState && this.mobaState.trons) {
      if (this.mobaState.trons.RED && this.mobaState.trons.RED.pos) {
        obstacles.push({ x: this.mobaState.trons.RED.pos[0], z: this.mobaState.trons.RED.pos[2], r: this.mobaState.trons.RED.radius || 2.8 });
      }
      if (this.mobaState.trons.BLACK && this.mobaState.trons.BLACK.pos) {
        obstacles.push({ x: this.mobaState.trons.BLACK.pos[0], z: this.mobaState.trons.BLACK.pos[2], r: this.mobaState.trons.BLACK.radius || 2.8 });
      }
    }

    // Active towers
    if (this.mobaState && this.mobaState.towers) {
      this.mobaState.towers.forEach(t => {
        if (t.hp > 0 && t.pos) {
          obstacles.push({ x: t.pos[0], z: t.pos[2], r: 1.25 });
        }
      });
    }

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const dx = pos[0] - obs.x;
      const dz = pos[2] - obs.z;
      const dist = Math.hypot(dx, dz);
      const minDist = radius + obs.r;
      if (dist < minDist && dist > 0.001) {
        const push = minDist - dist;
        pos[0] += (dx / dist) * push;
        pos[2] += (dz / dist) * push;
      }
    }

    // Outer arena boundary clamp (extent 66.0, scaled 1.5x from 44.0)
    pos[0] = Math.max(-66.0, Math.min(66.0, pos[0]));
    pos[2] = Math.max(-66.0, Math.min(66.0, pos[2]));
  }

  resolveUnitSeparation() {
    if (!this.mobaState) return;
    const units = [];
    if (this.mobaState.currentPos && this.mobaState.heroStats.hp > 0) {
      units.push({ pos: this.mobaState.currentPos, isPlayer: true });
    }
    if (this.mobaState.players) {
      this.mobaState.players.forEach(p => {
        if (p.hp > 0 && p.pos) units.push({ pos: p.pos });
      });
    }
    if (this.mobaState.creeps) {
      this.mobaState.creeps.forEach(c => {
        if (c.hp > 0 && c.pos) units.push({ pos: c.pos, isCreep: true, scale: c.scaleMultiplier || 1.0 });
      });
    }

    const n = units.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const u1 = units[i];
        const u2 = units[j];
        const dx = u2.pos[0] - u1.pos[0];
        const dz = u2.pos[2] - u1.pos[2];
        const dist = Math.hypot(dx, dz);
        const s1 = u1.scale || 1.0;
        const s2 = u2.scale || 1.0;
        const minDist = (u1.isCreep && u2.isCreep) ? (0.75 * (s1 + s2) * 0.5) : (1.0 * Math.max(s1, s2));
        if (dist < minDist && dist > 0.01) {
          const overlap = (minDist - dist) * 0.5;
          const nx = (dx / dist) * overlap;
          const nz = (dz / dist) * overlap;
          u1.pos[0] -= nx;
          u1.pos[2] -= nz;
          u2.pos[0] += nx;
          u2.pos[2] += nz;
        }
      }
    }
  }

  getMobaTargetRadius(target) {
    if (!target) return 0.0;

    // Check if target is a tower in the towers list
    if (this.mobaState && this.mobaState.towers) {
      if (this.mobaState.towers.some(t => t.id === target.id)) {
        return 1.25;
      }
    }

    // Check if target is a Tron
    if (target.id && typeof target.id === 'string' && target.id.includes('tron')) {
      return 4.8;
    }

    // Check if target is a player
    if (target.isPlayer || target === (this.mobaState && this.mobaState.heroStats)) {
      return 0.65;
    }

    // Check if target is a creep
    if (target.id && typeof target.id === 'string' && target.id.includes('creep')) {
      return 0.45;
    }

    // Check if target is a bot/player
    if (target.isBot || (this.mobaState && this.mobaState.players && this.mobaState.players.some(p => p.id === target.id))) {
      return 0.65;
    }

    return 0.0;
  }

  drawMobaRavens(progInfo, camX, camZ, timestamp, isCheapMat) {
    const flyingMesh = this.mobaRavenFlyingMesh;
    const perchedMesh = this.mobaRavenPerchedMesh;
    if (!flyingMesh && !perchedMesh) return;

    const gl = this.gl;
    if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0); // Standard PBR
    if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.35); // Sleek glossy feathers
    if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.15); // Specular iridescence
    if (progInfo.uBaseColor) {
      this._mobaColorBuf[0] = 0.05; this._mobaColorBuf[1] = 0.05; this._mobaColorBuf[2] = 0.06;
      gl.uniform3fv(progInfo.uBaseColor, this._mobaColorBuf);
    }

    const maxRavenDistSq = (isCheapMat ? 40.0 : 68.0) ** 2;
    const ravens = globalForestLayoutEngine.ravens;

    for (let i = 0; i < ravens.length; i++) {
      const r = ravens[i];
      const dx = r.x - camX, dz = r.z - camZ;
      if (dx * dx + dz * dz > maxRavenDistSq) continue;

      const sc = r.scale || 0.45;

      if (r.type === 'perched' && !r.isStartled && perchedMesh) {
        // Render Perched Raven atop sharp branch or boulder
        gl.bindVertexArray(perchedMesh.vao);

        // Alert head scanning twitch animation
        const alertTwitch = Math.sin(timestamp * 0.0025 + r.phase) > 0.65 
          ? Math.sin(timestamp * 0.015 + r.phase) * 0.28 
          : 0.0;
        const currentRotY = (r.rotY || 0) + alertTwitch;
        const cosR = Math.cos(currentRotY);
        const sinR = Math.sin(currentRotY);

        this.instanceMatrix[0] = cosR * sc; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinR * sc; this.instanceMatrix[3] = 0;
        this.instanceMatrix[4] = 0; this.instanceMatrix[5] = sc; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
        this.instanceMatrix[8] = sinR * sc; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosR * sc; this.instanceMatrix[11] = 0;
        this.instanceMatrix[12] = r.x; this.instanceMatrix[13] = r.y; this.instanceMatrix[14] = r.z; this.instanceMatrix[15] = 1.0;

        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        gl.drawElements(gl.TRIANGLES, perchedMesh.indexCount, gl.UNSIGNED_SHORT, 0);

      } else if (flyingMesh) {
        // Render Flying / Soaring Raven (or startled perched raven ascending)
        gl.bindVertexArray(flyingMesh.vao);

        const cosR = Math.cos(r.rotY || 0);
        const sinR = Math.sin(r.rotY || 0);
        const rollZ = r.rollZ || 0.0;
        const cosRoll = Math.cos(rollZ);
        const sinRoll = Math.sin(rollZ);

        // Natural wing flapping with intermittent soaring glides
        const flapPhase = timestamp * 0.009 + r.phase;
        const isGliding = (Math.sin(flapPhase * 0.3) > 0.45);
        const flap = isGliding ? 0.0 : Math.sin(flapPhase) * 0.35;

        // Construct 3D banking and flapping model matrix
        this.instanceMatrix[0] = cosR * sc * cosRoll; 
        this.instanceMatrix[1] = sinRoll * sc; 
        this.instanceMatrix[2] = -sinR * sc * cosRoll; 
        this.instanceMatrix[3] = 0;

        this.instanceMatrix[4] = -sinRoll * sc * sinR; 
        this.instanceMatrix[5] = sc * (1.0 + flap * 0.15); 
        this.instanceMatrix[6] = -sinRoll * sc * cosR; 
        this.instanceMatrix[7] = 0;

        this.instanceMatrix[8] = sinR * sc; 
        this.instanceMatrix[9] = 0; 
        this.instanceMatrix[10] = cosR * sc; 
        this.instanceMatrix[11] = 0;

        this.instanceMatrix[12] = r.x; 
        this.instanceMatrix[13] = r.y; 
        this.instanceMatrix[14] = r.z; 
        this.instanceMatrix[15] = 1.0;

        gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
        gl.drawElements(gl.TRIANGLES, flyingMesh.indexCount, gl.UNSIGNED_SHORT, 0);
      }
    }

    // 2. Render Corpse-Feasting Ravens (eating fallen hero / champion body)
    if (this.corpseRavens && this.corpseRavens.length > 0) {
      for (let i = 0; i < this.corpseRavens.length; i++) {
        const cr = this.corpseRavens[i];
        if (cr.stage === 'dispersed') continue;

        const cdx = cr.x - camX, cdz = cr.z - camZ;
        if (cdx * cdx + cdz * cdz > maxRavenDistSq) continue;

        const sc = cr.scale || 0.44;

        if (cr.stage === 'feeding' && perchedMesh) {
          // Feasting raven perched on or beside corpse pecking into the body!
          gl.bindVertexArray(perchedMesh.vao);

          const cosR = Math.cos(cr.rotY || 0);
          const sinR = Math.sin(cr.rotY || 0);
          const pitch = cr.pitch || 0.0;
          const cosP = Math.cos(pitch);
          const sinP = Math.sin(pitch);

          // 3D rotation: yaw facing corpse + downward pecking pitch
          this.instanceMatrix[0] = cosR * sc; 
          this.instanceMatrix[1] = 0; 
          this.instanceMatrix[2] = -sinR * sc; 
          this.instanceMatrix[3] = 0;

          this.instanceMatrix[4] = sinR * sinP * sc; 
          this.instanceMatrix[5] = cosP * sc; 
          this.instanceMatrix[6] = cosR * sinP * sc; 
          this.instanceMatrix[7] = 0;

          this.instanceMatrix[8] = sinR * cosP * sc; 
          this.instanceMatrix[9] = -sinP * sc; 
          this.instanceMatrix[10] = cosR * cosP * sc; 
          this.instanceMatrix[11] = 0;

          this.instanceMatrix[12] = cr.x; 
          this.instanceMatrix[13] = cr.y; 
          this.instanceMatrix[14] = cr.z; 
          this.instanceMatrix[15] = 1.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          gl.drawElements(gl.TRIANGLES, perchedMesh.indexCount, gl.UNSIGNED_SHORT, 0);

        } else if ((cr.stage === 'swooping' || cr.stage === 'scattering') && flyingMesh) {
          // Swooping in or scattering upward into sky with wings flapping
          gl.bindVertexArray(flyingMesh.vao);

          const cosR = Math.cos(cr.rotY || 0);
          const sinR = Math.sin(cr.rotY || 0);
          const rollZ = cr.rollZ || 0.0;
          const cosRoll = Math.cos(rollZ);
          const sinRoll = Math.sin(rollZ);

          const flapSpeed = cr.stage === 'scattering' ? 0.024 : 0.012;
          const flap = Math.sin(timestamp * flapSpeed + (cr.seed || 0)) * 0.40;

          this.instanceMatrix[0] = cosR * sc * cosRoll; 
          this.instanceMatrix[1] = sinRoll * sc; 
          this.instanceMatrix[2] = -sinR * sc * cosRoll; 
          this.instanceMatrix[3] = 0;

          this.instanceMatrix[4] = -sinRoll * sc * sinR; 
          this.instanceMatrix[5] = sc * (1.0 + flap * 0.22); 
          this.instanceMatrix[6] = -sinRoll * sc * cosR; 
          this.instanceMatrix[7] = 0;

          this.instanceMatrix[8] = sinR * sc; 
          this.instanceMatrix[9] = 0; 
          this.instanceMatrix[10] = cosR * sc; 
          this.instanceMatrix[11] = 0;

          this.instanceMatrix[12] = cr.x; 
          this.instanceMatrix[13] = cr.y; 
          this.instanceMatrix[14] = cr.z; 
          this.instanceMatrix[15] = 1.0;

          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          gl.drawElements(gl.TRIANGLES, flyingMesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
      }
    }
  }

  updateMobaRavens(dt) {
    // 1. Update corpse-feasting ravens (swooping to dead bodies, pecking, eating, scattering on respawn)
    this.updateCorpseRavens(dt, performance.now());

    if (!globalForestLayoutEngine.ravens || globalForestLayoutEngine.ravens.length === 0) return;

    const ravens = globalForestLayoutEngine.ravens;
    const playerPos = (this.mobaState && this.mobaState.currentPos) || [0, 0, 0];

    // Gather positions of active characters (player hero, bots, creeps) to trigger startled raven flight
    const unitPositions = [playerPos];
    if (this.mobaState && this.mobaState.players) {
      for (let i = 0; i < this.mobaState.players.length; i++) {
        const p = this.mobaState.players[i];
        if (p.hp > 0 && p.pos) unitPositions.push(p.pos);
      }
    }
    if (this.mobaState && this.mobaState.creeps) {
      for (let i = 0; i < this.mobaState.creeps.length; i++) {
        const c = this.mobaState.creeps[i];
        if (c.hp > 0 && c.pos) unitPositions.push(c.pos);
      }
    }

    for (let i = 0; i < ravens.length; i++) {
      const r = ravens[i];

      // Ambient periodic raven caws
      if (r.cawCooldown !== undefined) {
        r.cawCooldown -= dt;
        if (r.cawCooldown <= 0) {
          r.cawCooldown = 18.0 + Math.random() * 22.0;
          const distToCam = Math.hypot(r.x - playerPos[0], r.z - playerPos[2]);
          if (distToCam < 28.0) {
            this.mobaPlaySound('raven_caw');
          }
        }
      }

      if (r.type === 'perched') {
        if (!r.isStartled) {
          // Check proximity to any moving character
          for (let u = 0; u < unitPositions.length; u++) {
            const uPos = unitPositions[u];
            const distSq = (r.x - uPos[0]) ** 2 + (r.z - uPos[2]) ** 2;
            if (distSq < 22.0) { // ~4.7m startle radius
              r.isStartled = true;
              r.flightProgress = 0.0;
              this.mobaPlaySound('raven_caw');
              break;
            }
          }
        } else {
          // Raven is startled: flies upward in an evasive spiral into the sky!
          r.flightProgress += dt * 0.45;
          const spiralAngle = r.flightProgress * Math.PI * 3.0;
          const spiralRadius = r.flightProgress * 6.5;
          r.x = r.baseX + Math.cos(spiralAngle) * spiralRadius;
          r.z = r.baseZ + Math.sin(spiralAngle) * spiralRadius;
          r.y = r.baseY + Math.min(14.0, r.flightProgress * 12.0);
          r.rotY = -spiralAngle + Math.PI * 0.5;
          r.rollZ = 0.32;

          // After reaching high altitude, convert to soaring flight
          if (r.flightProgress >= 1.0) {
            r.type = 'flying';
            r.cx = r.x;
            r.cz = r.z;
            r.radius = 12.0;
            r.baseAltitude = r.y;
            r.speed = 0.42;
            r.angle = spiralAngle;
          }
        }

      } else if (r.type === 'flying') {
        // Soaring circular orbit across the map
        r.angle += (r.speed || 0.4) * dt;
        r.x = r.cx + Math.cos(r.angle) * r.radius;
        r.z = r.cz + Math.sin(r.angle) * r.radius;
        r.y = r.baseAltitude + Math.sin(r.angle * 2.0 + r.phase) * 0.8;
        // Direction tangent
        r.rotY = -r.angle + (r.speed > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        r.rollZ = (r.speed > 0 ? 0.22 : -0.22);
      }
    }
  }

  spawnCorpseRavens(pos, ownerId = 'player') {
    if (!pos) return;
    this.corpseRavens = this.corpseRavens || [];
    // Disperse previous ravens for this owner if any
    for (let i = 0; i < this.corpseRavens.length; i++) {
      if (this.corpseRavens[i].ownerId === ownerId) {
        this.corpseRavens[i].stage = 'dispersed';
      }
    }
    this.corpseRavens = this.corpseRavens.filter(r => r.stage !== 'dispersed');

    const cX = pos[0], cY = pos[1] || 0, cZ = pos[2];
    const ravenConfigs = [
      { ox: 0.32, oz: 0.18, oy: 0.02, sc: 0.44, peckSpeed: 3.2, delay: 0.2 },
      { ox: -0.28, oz: 0.40, oy: 0.02, sc: 0.42, peckSpeed: 2.8, delay: 0.5 },
      { ox: 0.12, oz: -0.38, oy: 0.02, sc: 0.46, peckSpeed: 3.6, delay: 0.8 },
      { ox: -0.06, oz: 0.10, oy: 0.24, sc: 0.40, peckSpeed: 4.2, delay: 1.1 }, // perched atop corpse chest!
      { ox: -0.42, oz: -0.15, oy: 0.02, sc: 0.45, peckSpeed: 2.6, delay: 1.4 },
      { ox: 0.42, oz: -0.52, oy: 0.02, sc: 0.41, peckSpeed: 3.1, delay: 1.7 }
    ];

    ravenConfigs.forEach((cfg, idx) => {
      const approachAngle = (idx / ravenConfigs.length) * Math.PI * 2 + Math.random() * 0.4;
      const approachDist = 10.0 + Math.random() * 6.0;
      const startX = cX + Math.cos(approachAngle) * approachDist;
      const startZ = cZ + Math.sin(approachAngle) * approachDist;
      const startY = cY + 9.0 + Math.random() * 4.0;

      const targetX = cX + cfg.ox;
      const targetY = cY + cfg.oy;
      const targetZ = cZ + cfg.oz;

      const rotY = Math.atan2(cX - targetX, cZ - targetZ);

      this.corpseRavens.push({
        id: `corpse_raven_${ownerId}_${idx}_${Date.now()}`,
        ownerId: ownerId,
        stage: 'swooping',
        swoopDelay: cfg.delay,
        swoopProgress: 0.0,
        startX: startX,
        startY: startY,
        startZ: startZ,
        targetX: targetX,
        targetY: targetY,
        targetZ: targetZ,
        x: startX,
        y: startY,
        z: startZ,
        rotY: rotY,
        pitch: 0.0,
        rollZ: 0.0,
        scale: cfg.sc,
        peckSpeed: cfg.peckSpeed,
        peckTimer: Math.random() * 3.0,
        cawCooldown: 2.0 + Math.random() * 4.0,
        scatterProgress: 0.0,
        scatterAngle: approachAngle + Math.PI * 0.8 + Math.random() * 0.4,
        hopTimer: Math.random() * 3.0,
        hopY: 0.0,
        seed: idx * 1.7
      });
    });
  }

  scatterCorpseRavens(ownerId = 'player') {
    if (!this.corpseRavens || this.corpseRavens.length === 0) return;
    let didCaw = false;
    for (let i = 0; i < this.corpseRavens.length; i++) {
      const r = this.corpseRavens[i];
      if (r.ownerId === ownerId && r.stage !== 'dispersed') {
        r.stage = 'scattering';
        r.scatterProgress = 0.0;
        r.baseScatterX = r.x;
        r.baseScatterY = r.y;
        r.baseScatterZ = r.z;
        if (!didCaw) {
          didCaw = true;
          this.mobaPlaySound('raven_caw');
        }
      }
    }
  }

  updateCorpseRavens(dt, timestamp) {
    if (!this.corpseRavens || this.corpseRavens.length === 0) return;
    const playerPos = (this.mobaState && this.mobaState.currentPos) || [0, 0, 0];

    for (let i = 0; i < this.corpseRavens.length; i++) {
      const r = this.corpseRavens[i];
      if (r.stage === 'dispersed') continue;

      if (r.stage === 'swooping') {
        r.swoopDelay -= dt;
        if (r.swoopDelay <= 0) {
          r.swoopProgress += dt * 0.85;
          if (r.swoopProgress >= 1.0) {
            r.swoopProgress = 1.0;
            r.stage = 'feeding';
            r.x = r.targetX;
            r.y = r.targetY;
            r.z = r.targetZ;
            r.pitch = 0.0;
            r.rollZ = 0.0;
          } else {
            const t = r.swoopProgress;
            const easeT = t * t * (3 - 2 * t);
            r.x = r.startX + (r.targetX - r.startX) * easeT;
            r.y = r.startY + (r.targetY - r.startY) * (t ** 1.3) + Math.sin(t * Math.PI) * 1.5;
            r.z = r.startZ + (r.targetZ - r.startZ) * easeT;
            r.rotY = Math.atan2(r.targetX - r.startX, r.targetZ - r.startZ);
            r.rollZ = Math.sin(t * Math.PI) * 0.28;
          }
        }
      } else if (r.stage === 'feeding') {
        r.x = r.targetX;
        r.z = r.targetZ;
        r.peckTimer += dt * r.peckSpeed;

        // Dynamic raven pecking motion: sharp downward jab into the body, then tilt up to swallow
        const peckVal = Math.sin(r.peckTimer);
        const isPecking = peckVal > 0.15;
        r.pitch = isPecking ? (0.28 + peckVal * 0.42) : -0.06;

        // Occasional little hop
        r.hopTimer += dt;
        if (r.hopTimer > 3.8) r.hopTimer = 0.0;
        r.hopY = (r.hopTimer < 0.3) ? Math.sin(r.hopTimer / 0.3 * Math.PI) * 0.10 : 0.0;
        r.y = r.targetY + r.hopY;

        // Feeding sounds
        if (r.cawCooldown !== undefined) {
          r.cawCooldown -= dt;
          if (r.cawCooldown <= 0) {
            r.cawCooldown = 7.0 + Math.random() * 11.0;
            const dist = Math.hypot(r.x - playerPos[0], r.z - playerPos[2]);
            if (dist < 32.0) {
              this.mobaPlaySound('raven_caw');
            }
          }
        }
      } else if (r.stage === 'scattering') {
        r.scatterProgress += dt * 0.65;
        const spAngle = r.scatterAngle + r.scatterProgress * Math.PI * 2.5;
        const spRadius = r.scatterProgress * 9.0;
        r.x = r.baseScatterX + Math.cos(spAngle) * spRadius;
        r.z = r.baseScatterZ + Math.sin(spAngle) * spRadius;
        r.y = r.baseScatterY + r.scatterProgress * 16.0;
        r.rotY = -spAngle + Math.PI * 0.5;
        r.rollZ = 0.35;

        if (r.scatterProgress >= 1.0) {
          r.stage = 'dispersed';
        }
      }
    }

    // Clean up dispersed ravens
    if (this.corpseRavens.some(r => r.stage === 'dispersed')) {
      this.corpseRavens = this.corpseRavens.filter(r => r.stage !== 'dispersed');
    }
  }

  updateMobaCreeps(dt) {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;

    // Periodic creep wave spawn
    this.mobaState.waveTimer = (this.mobaState.waveTimer || 0) + dt;
    if (this.mobaState.waveTimer >= 22.0) {
      this.mobaState.waveTimer = 0;
      this.spawnMobaCreepWave();
    }

    if (!this.mobaState.creeps) return;

    // Filter out dead creeps
    this.mobaState.creeps = this.mobaState.creeps.filter(c => c.hp > 0);

    // Enemy base locations (scaled to match 1.5x enlarged map)
    const enemyFountain = {
      RED: [52.5, 0, 52.5],
      BLACK: [-52.5, 0, -52.5]
    };

    this.mobaState.creeps.forEach(creep => {
      if (creep.slowTimer && creep.slowTimer > 0) {
        creep.slowTimer = Math.max(0, creep.slowTimer - dt);
      }
      if (!creep.baseSpeed) creep.baseSpeed = creep.speed || 3.0;
      const isSlowed = (creep.slowTimer && creep.slowTimer > 0);
      creep.speed = creep.baseSpeed * (isSlowed ? 0.45 : 1.0);

      // Stunned: cannot move or act
      if (creep.stunnedTimer && creep.stunnedTimer > 0) {
        creep.stunnedTimer = Math.max(0, creep.stunnedTimer - dt);
        creep.isMoving = false;
        creep.isAttacking = false;
        return;
      }
      // Rooted: cannot walk
      if (creep.rootedTimer && creep.rootedTimer > 0) {
        creep.rootedTimer = Math.max(0, creep.rootedTimer - dt);
      }

      creep.attackTimer = Math.max(0, (creep.attackTimer || 0) - dt);

      // Mana regeneration (+5 MP/s)
      creep.mp = Math.min(creep.maxMp || 100, (creep.mp || 0) + dt * 5);

      // Find closest enemy entity within 14.0m (scaled up from 7.0m for larger map)
      let target = null;
      let minDist = 14.0;

      // Check player
      if (this.mobaState.team !== creep.team && this.mobaState.heroStats.hp > 0) {
        const d = Math.hypot(this.mobaState.currentPos[0] - creep.pos[0], this.mobaState.currentPos[2] - creep.pos[2]);
        if (d < minDist) {
          minDist = d;
          target = { isPlayer: true, pos: this.mobaState.currentPos };
        }
      }

      // Check bots
      if (this.mobaState.players) {
        this.mobaState.players.forEach(p => {
          if (p.team !== creep.team && p.hp > 0 && p.pos) {
            const d = Math.hypot(p.pos[0] - creep.pos[0], p.pos[2] - creep.pos[2]);
            if (d < minDist) {
              minDist = d;
              target = p;
            }
          }
        });
      }

      // Check enemy creeps
      this.mobaState.creeps.forEach(otherCreep => {
        if (otherCreep.team !== creep.team && otherCreep.hp > 0 && otherCreep.pos) {
          const d = Math.hypot(otherCreep.pos[0] - creep.pos[0], otherCreep.pos[2] - creep.pos[2]);
          if (d < minDist) {
            minDist = d;
            target = otherCreep;
          }
        }
      });

      // Check enemy towers
      if (this.mobaState.towers) {
        this.mobaState.towers.forEach(t => {
          if (t.team !== creep.team && t.hp > 0 && t.pos) {
            const d = Math.hypot(t.pos[0] - creep.pos[0], t.pos[2] - creep.pos[2]);
            if (d < minDist) {
              minDist = d;
              target = t;
            }
          }
        });
      }

      // Check enemy Tron
      const enemyTronTeam = creep.team === 'RED' ? 'BLACK' : 'RED';
      const enemyTron = this.mobaState.trons && this.mobaState.trons[enemyTronTeam];
      if (enemyTron && enemyTron.hp > 0 && enemyTron.pos) {
        const d = Math.hypot(enemyTron.pos[0] - creep.pos[0], enemyTron.pos[2] - creep.pos[2]);
        if (d < minDist) {
          minDist = d;
          target = enemyTron;
        }
      }

      if (target) {
        const targetPos = target.pos;
        const dx = targetPos[0] - creep.pos[0];
        const dz = targetPos[2] - creep.pos[2];
        const dist = Math.hypot(dx, dz);
        const targetRad = this.getMobaTargetRadius(target);

        if (dist <= creep.attackRange + targetRad) {
          // Attack target
          creep.isMoving = false;
          creep.isAttacking = true;
          creep.yaw = Math.atan2(dx, dz);
          if (creep.attackTimer <= 0) {
            creep.attackTimer = creep.attackCooldown || 1.0;
            creep.lastAttackTime = performance.now();
            this.applyMobaDamage(target, creep.damage, creep.team, false, false, null, 0, creep);
          }
        } else if (!creep.rootedTimer || creep.rootedTimer <= 0) {
          // Walk toward target
          creep.isAttacking = false;
          const step = Math.min(dist, creep.speed * dt);
          creep.pos[0] += (dx / dist) * step;
          creep.pos[2] += (dz / dist) * step;
          this.resolveMobaCollision(creep.pos, 0.45);
          creep.yaw = Math.atan2(dx, dz);
          creep.isMoving = true;
        } else {
          creep.isMoving = false;
        }
      } else {
        creep.isAttacking = false;
        // Advance along classic Dota lane waypoints (around the map rather than direct diagonal fight)
        if ((!creep.rootedTimer || creep.rootedTimer <= 0) && creep.waypoints && creep.waypoints.length > 0) {
          if (creep.waypointIndex === undefined) creep.waypointIndex = 1;

          if (creep.waypointIndex < creep.waypoints.length) {
            const currentWp = creep.waypoints[creep.waypointIndex];
            const dx = currentWp[0] - creep.pos[0];
            const dz = currentWp[2] - creep.pos[2];
            const dist = Math.hypot(dx, dz);

            // Scaled waypoint tolerance to prevent getting stuck on friendly/enemy tower collisions (since min dist can be 1.7)
            if (dist < 3.0) {
              creep.waypointIndex++;
            } else {
              const step = Math.min(dist, creep.speed * dt);
              creep.pos[0] += (dx / dist) * step;
              creep.pos[2] += (dz / dist) * step;
              this.resolveMobaCollision(creep.pos, 0.45);
              creep.yaw = Math.atan2(dx, dz);
              creep.isMoving = true;
            }
          } else {
            // Reached base gate: attack enemy fountain/tron directly (scaled match location)
            const marchTarget = enemyFountain[creep.team] || [0, 0, 0];
            const dx = marchTarget[0] - creep.pos[0];
            const dz = marchTarget[2] - creep.pos[2];
            const dist = Math.hypot(dx, dz);
            if (dist > 1.2) {
              const step = Math.min(dist, creep.speed * dt);
              creep.pos[0] += (dx / dist) * step;
              creep.pos[2] += (dz / dist) * step;
              this.resolveMobaCollision(creep.pos, 0.45);
              creep.yaw = Math.atan2(dx, dz);
              creep.isMoving = true;
            } else {
              creep.isMoving = false;
            }
          }
        }
      }
    });
  }

  updateMobaTowers(dt) {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner || !this.mobaState.towers) return;

    this.mobaState.towers.forEach(t => {
      if (t.hp <= 0) return;
      t.attackTimer = Math.max(0, (t.attackTimer || 0) - dt);

      // Tower plasma capacitor mana regeneration
      t.mp = Math.min(t.maxMp || 400, (t.mp || 0) + dt * 10);

      // Find closest enemy in range (prioritize creeps, then heroes)
      let target = null;
      let minDist = t.range || 7.5;

      // 1. Check enemy creeps
      if (this.mobaState.creeps) {
        this.mobaState.creeps.forEach(c => {
          if (c.team !== t.team && c.hp > 0 && c.pos) {
            const d = Math.hypot(c.pos[0] - t.pos[0], c.pos[2] - t.pos[2]);
            if (d < minDist) {
              minDist = d;
              target = c;
            }
          }
        });
      }

      // 2. Check enemy heroes / player if no creep found
      if (!target) {
        if (this.mobaState.team !== t.team && this.mobaState.heroStats.hp > 0) {
          const d = Math.hypot(this.mobaState.currentPos[0] - t.pos[0], this.mobaState.currentPos[2] - t.pos[2]);
          if (d < minDist) {
            minDist = d;
            target = { isPlayer: true, pos: this.mobaState.currentPos };
          }
        }
        if (this.mobaState.players) {
          this.mobaState.players.forEach(p => {
            if (p.team !== t.team && p.hp > 0 && p.pos) {
              const d = Math.hypot(p.pos[0] - t.pos[0], p.pos[2] - t.pos[2]);
              if (d < minDist) {
                minDist = d;
                target = p;
              }
            }
          });
        }
      }

      if (target && t.attackTimer <= 0) {
        t.attackTimer = 1.35;
        if (t.mp >= 25) t.mp -= 25;
        this.mobaPlaySound('spell');
        if (!this.mobaState.projectiles) this.mobaState.projectiles = [];
        this.mobaState.projectiles.push({
          x: t.pos[0],
          y: 2.2,
          z: t.pos[2],
          targetEntity: target,
          speed: 15.0,
          damage: t.damage || 70,
          color: t.team === 'RED' ? [1.0, 0.25, 0.1] : [0.15, 0.6, 1.0],
          attackerTeam: t.team,
          isTower: true,
          attacker: 'tower'
        });
      }
    });
  }

  castMobaBotSpell(b, spellIndex, target) {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner || b.hp <= 0) return;
    if (b.stunnedTimer && b.stunnedTimer > 0) return;

    const heroName = b.selectedHero || 'Arissa';
    const spells = this.getMobaHeroSpells(heroName);
    const spell = spells && spells[spellIndex];
    if (!spell) return;

    if (!b.spellsCooldown) b.spellsCooldown = [0, 0, 0, 0];
    if (b.spellsCooldown[spellIndex] > 0) return;

    const cost = spell.cost || 40;
    if ((b.mp || 0) < cost) return;

    // Deduct mana & set cooldown
    b.mp = Math.max(0, b.mp - cost);
    b.spellsCooldown[spellIndex] = spell.cooldown || 12.0;

    this._mobaCurrentBotCaster = b;
    try {
      this._executeMobaBotSpell(b, heroName, spellIndex, target);
    } finally {
      this._mobaCurrentBotCaster = null;
    }
  }

  _executeMobaBotSpell(b, heroName, spellIndex, target) {

    const bPos = b.pos;
    const myTeam = b.team;
    const targetPos = target && target.pos ? target.pos : [bPos[0] + Math.sin(b.yaw || 0) * 5.0, 0, bPos[2] + Math.cos(b.yaw || 0) * 5.0];
    const dx = targetPos[0] - bPos[0];
    const dz = targetPos[2] - bPos[2];
    const distToTarget = Math.hypot(dx, dz);
    const aimYaw = distToTarget > 0.1 ? Math.atan2(dx, dz) : (b.yaw || 0);
    b.yaw = aimYaw;

    const heroKey = heroName.toLowerCase().replace(/[^a-z0-9]/g, '');

    if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];

    // Execute hero-specific magic for bot:
    if (heroKey === 'arissa') {
      if (spellIndex === 0) { // Celestial Starfall (Q)
        this.mobaState.vfxBursts.push({
          type: 'arissaStarfall',
          x: targetPos[0],
          z: targetPos[2],
          radius: 5.4,
          timer: 1.1,
          maxTimer: 1.1,
          color: [0.18, 0.92, 1.0]
        });
        this.spawnSkyBallParticleShower(targetPos[0], targetPos[2], 5.2, 70, [0.35, 0.9, 1.0, 0.7]);
        this.mobaDamageInRadius(targetPos, 5.2, 145, myTeam, true, false, 'slow', 2.5);
        this.addMobaCombatText(targetPos[0], 2.6, targetPos[2], "🌟 CELESTIAL STARFALL!", "#38bdf8");
        this.mobaPlaySound('magic');
      } else if (spellIndex === 1) { // Blink Dash (W)
        const dashDist = Math.min(6.0, distToTarget > 0.5 ? distToTarget : 5.5);
        const nx = bPos[0] + Math.sin(aimYaw) * dashDist;
        const nz = bPos[2] + Math.cos(aimYaw) * dashDist;
        const newPos = [nx, 0, nz];
        this.resolveMobaCollision(newPos, 0.7);

        this.mobaState.vfxBursts.push({
          type: 'blinkDepart',
          x: bPos[0],
          z: bPos[2],
          radius: 2.2,
          timer: 0.45,
          maxTimer: 0.45,
          color: [0.95, 0.25, 0.85]
        });

        b.pos[0] = newPos[0];
        b.pos[2] = newPos[2];

        this.mobaState.vfxBursts.push({
          type: 'blinkArrive',
          x: b.pos[0],
          z: b.pos[2],
          radius: 2.8,
          timer: 0.45,
          maxTimer: 0.45,
          color: [0.95, 0.25, 0.85]
        });
        this.mobaDamageInRadius(b.pos, 3.4, 90, myTeam, true);
        this.addMobaCombatText(b.pos[0], 2.4, b.pos[2], "⚡ BLINK DASH!", "#f472b6");
        this.mobaPlaySound('teleport');
      } else if (spellIndex === 2) { // Barrier Field (E)
        b.shield = (b.shield || 0) + 260;
        b.shieldTimer = 5.5;
        this.mobaState.vfxBursts.push({
          type: 'barrier',
          x: bPos[0],
          z: bPos[2],
          radius: 3.8,
          timer: 0.85,
          maxTimer: 0.85,
          color: [0.15, 0.98, 0.45]
        });
        this.mobaDamageInRadius(bPos, 3.5, 50, myTeam, true);
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "🛡️ BARRIER SHIELD!", "#4ade80");
        this.mobaPlaySound('magic');
      } else if (spellIndex === 3) { // Hollow Eclipse Ultimate (R)
        this.mobaState.vfxBursts.push({
          type: 'ultimate',
          x: bPos[0],
          z: bPos[2],
          radius: 8.8,
          timer: 1.25,
          maxTimer: 1.25,
          color: [0.98, 0.12, 0.25]
        });
        this.mobaDamageInRadius(bPos, 8.5, 360, myTeam, true, true);
        this.triggerMobaScreenShake(0.7);
        this.showMobaAlert(`🌑 ${b.name} UNLEASHED HOLLOW ECLIPSE!`);
        this.mobaPlaySound('explosion');
      }
    } else if (heroKey === 'erika') {
      if (spellIndex === 0) { // Poisonous Thistle Sowing (Q)
        const targetX = bPos[0] + Math.sin(aimYaw) * 2.5;
        const targetZ = bPos[2] + Math.cos(aimYaw) * 2.5;

        if (!this.mobaState.plants) this.mobaState.plants = [];
        this.mobaState.plants.push({
          id: 'plant_toxic_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          isPlant: true,
          type: 'poisonous',
          team: myTeam,
          pos: [targetX, 0, targetZ],
          hp: 3,
          maxHp: 3,
          radius: 5.0,
          timer: 20.0,
          maxTimer: 20.0
        });

        this.mobaState.vfxBursts.push({
          type: 'scorchFire',
          x: targetX,
          z: targetZ,
          radius: 3.5,
          timer: 0.8,
          maxTimer: 0.8,
          color: [0.35, 0.95, 0.15]
        });

        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "🤢 SOWED POISONOUS PLANT!", "#a2e635");
        this.mobaPlaySound('confirm');
        this.showMobaAlert(`🤢 ${b.name} SOWED POISONOUS THISTLE!`);
      } else if (spellIndex === 1) { // Flame Surge (W)
        const dashDist = 5.5;
        const nx = bPos[0] + Math.sin(aimYaw) * dashDist;
        const nz = bPos[2] + Math.cos(aimYaw) * dashDist;
        const newPos = [nx, 0, nz];
        this.resolveMobaCollision(newPos, 0.7);

        for (let t = 0.2; t <= 1.0; t += 0.2) {
          this.mobaState.vfxBursts.push({
            type: 'fireTrail',
            x: bPos[0] + (nx - bPos[0]) * t,
            y: 0.1,
            z: bPos[2] + (nz - bPos[2]) * t,
            radius: 1.8,
            timer: 0.8,
            maxTimer: 0.8,
            color: [1.0, 0.45, 0.08]
          });
        }
        b.pos[0] = newPos[0];
        b.pos[2] = newPos[2];
        this.mobaDamageInRadius(b.pos, 3.8, 105, myTeam, true);
        this.addMobaCombatText(b.pos[0], 2.4, b.pos[2], "🔥 FLAME SURGE!", "#fb923c");
        this.mobaPlaySound('fire');
      } else if (spellIndex === 2) { // Luminous Healing Herbs (E)
        const targetX = bPos[0] + Math.sin(aimYaw) * 2.5;
        const targetZ = bPos[2] + Math.cos(aimYaw) * 2.5;

        if (!this.mobaState.plants) this.mobaState.plants = [];
        this.mobaState.plants.push({
          id: 'plant_heal_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
          isPlant: true,
          type: 'luminous',
          team: myTeam,
          pos: [targetX, 0, targetZ],
          hp: 3,
          maxHp: 3,
          radius: 5.0,
          timer: 20.0,
          maxTimer: 20.0
        });

        this.mobaState.vfxBursts.push({
          type: 'scorchFire',
          x: targetX,
          z: targetZ,
          radius: 3.5,
          timer: 0.8,
          maxTimer: 0.8,
          color: [0.15, 0.85, 0.95]
        });

        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "🌿 SOWED HEALING HERBS!", "#4ade80");
        this.mobaPlaySound('confirm');
      } else if (spellIndex === 3) { // Celestial Meteor Strike (R)
        if (!this.mobaState.skyMeteors) this.mobaState.skyMeteors = [];
        this.mobaState.skyMeteors.push({
          x: targetPos[0],
          y: 24.0,
          z: targetPos[2],
          speed: 28.0,
          radius: 6.2,
          damage: 400,
          heroTeam: myTeam,
          statusEffect: 'stun',
          stunDuration: 1.6,
          color: [1.0, 0.35, 0.05],
          title: "☄️ SKY METEOR IMPACT! -400",
          alert: `☄️ ${b.name}'s SKY FIREBALL CRASHED!`
        });
        this.mobaState.vfxBursts.push({
          type: 'scorchFire',
          x: targetPos[0],
          z: targetPos[2],
          radius: 6.0,
          timer: 1.2,
          maxTimer: 1.2,
          color: [1.0, 0.2, 0.05]
        });
        this.showMobaAlert(`☄️ ${b.name} CALLS DOWN CELESTIAL METEOR!`);
        this.mobaPlaySound('fire');
      }
    } else if (heroKey === 'monster' || heroKey === 'warrok') {
      if (spellIndex === 0) { // Overgrowth Tree Roots (Q)
        this.mobaState.vfxBursts.push({
          type: 'treeRoots',
          x: bPos[0],
          z: bPos[2],
          radius: 5.5,
          timer: 1.3,
          maxTimer: 1.3,
          color: [0.18, 0.85, 0.25]
        });
        this.mobaDamageInRadius(bPos, 5.4, 140, myTeam, true, false, 'root', 3.0);
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "🌿 OVERGROWTH ROOTS!", "#4ade80");
        this.showMobaAlert(`🌿 ${b.name} ROOTED ENEMIES WITH OVERGROWTH!`);
        this.mobaPlaySound('hit');
      } else if (spellIndex === 1) { // Earth Tremor Slam (W)
        this.mobaState.vfxBursts.push({
          type: 'areaBlast',
          x: bPos[0],
          z: bPos[2],
          radius: 4.8,
          timer: 0.7,
          maxTimer: 0.7,
          color: [0.65, 0.45, 0.2]
        });
        this.mobaDamageInRadius(bPos, 4.6, 120, myTeam, true);
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "💥 TREMOR SLAM!", "#f59e0b");
        this.triggerMobaScreenShake(0.5);
        this.mobaPlaySound('explosion');
      } else if (spellIndex === 2) { // Barkskin Armor (E)
        b.shield = (b.shield || 0) + 360;
        b.shieldTimer = 6.0;
        this.mobaState.vfxBursts.push({
          type: 'barrier',
          x: bPos[0],
          z: bPos[2],
          radius: 3.6,
          timer: 0.9,
          maxTimer: 0.9,
          color: [0.25, 0.75, 0.25]
        });
        this.mobaDamageInRadius(bPos, 3.5, 50, myTeam, true);
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "🛡️ BARKSKIN!", "#4ade80");
      } else if (spellIndex === 3) { // Seismic Earth Cataclysm (R)
        if (distToTarget > 1.0) {
          const leapDist = Math.min(distToTarget, 6.0);
          b.pos[0] += Math.sin(aimYaw) * leapDist;
          b.pos[2] += Math.cos(aimYaw) * leapDist;
          this.resolveMobaCollision(b.pos, 0.7);
        }
        this.mobaState.vfxBursts.push({
          type: 'ultimate',
          x: b.pos[0],
          z: b.pos[2],
          radius: 7.8,
          timer: 1.4,
          maxTimer: 1.4,
          color: [0.85, 0.35, 0.1]
        });
        this.mobaDamageInRadius(b.pos, 7.5, 380, myTeam, true, true, 'stun', 2.0);
        this.triggerMobaScreenShake(0.8);
        this.showMobaAlert(`🌋 ${b.name} SEISMIC CATACLYSM SHATTERS EARTH!`);
        this.mobaPlaySound('explosion');
      }
    } else if (heroKey === 'skeletonz') {
      if (spellIndex === 0) { // Shadow Walk (Q)
        b.invisibilityTimer = 6.0;
        b.hasBackstab = true;
        this.mobaState.vfxBursts.push({
          type: 'shadowSmoke',
          x: bPos[0],
          z: bPos[2],
          radius: 3.0,
          timer: 0.8,
          maxTimer: 0.8,
          color: [0.4, 0.1, 0.6]
        });
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "👤 SHADOW WALK!", "#a855f7");
        this.mobaPlaySound('teleport');
      } else if (spellIndex === 1) { // Mirror Clones (W)
        if (!this.mobaState.clones) this.mobaState.clones = [];
        for (let offset of [-2.2, 2.2]) {
          this.mobaState.clones.push({
            id: 'clone_' + Math.random().toString(36).substr(2, 6),
            hero: 'Skeletonz',
            team: myTeam,
            pos: [bPos[0] + offset, 0, bPos[2] + (Math.random() - 0.5)],
            yaw: b.yaw || 0,
            hp: Math.round(b.hp * 0.65),
            maxHp: Math.round(b.maxHp * 0.65),
            damage: Math.round(b.damage * 0.55),
            speed: (b.speed || 4.2) * 1.0,
            duration: 12.0,
            attackTimer: 0.4
          });
        }
        this.mobaState.vfxBursts.push({
          type: 'cloneBurst',
          x: bPos[0],
          z: bPos[2],
          radius: 3.5,
          timer: 0.7,
          maxTimer: 0.7,
          color: [0.7, 0.2, 0.95]
        });
        this.showMobaAlert(`👥 ${b.name} SUMMONED 2 SHADOW CLONES!`);
        this.mobaPlaySound('magic');
      } else if (spellIndex === 2) { // Shadow Dagger (E)
        const tX = bPos[0] + Math.sin(aimYaw) * Math.min(distToTarget, 6.5);
        const tZ = bPos[2] + Math.cos(aimYaw) * Math.min(distToTarget, 6.5);
        this.mobaState.vfxBursts.push({
          type: 'fireTrail',
          x: tX,
          y: 0.8,
          z: tZ,
          radius: 2.4,
          timer: 0.5,
          maxTimer: 0.5,
          color: [0.65, 0.15, 0.9]
        });
        this.mobaDamageInRadius([tX, 0, tZ], 3.6, 120, myTeam, true);
        this.addMobaCombatText(tX, 2.2, tZ, "🗡️ SHADOW DAGGER!", "#c084fc");
        this.mobaPlaySound('attack');
      } else if (spellIndex === 3) { // Phantom Omnislash (R)
        this.mobaState.vfxBursts.push({
          type: 'ultimate',
          x: bPos[0],
          z: bPos[2],
          radius: 7.5,
          timer: 1.2,
          maxTimer: 1.2,
          color: [0.8, 0.1, 0.9]
        });
        this.mobaDamageInRadius(bPos, 7.0, 440, myTeam, true, true);
        this.showMobaAlert(`⚔️ ${b.name} PHANTOM OMNISLASH FLURRY!`);
        this.mobaPlaySound('attack');
      }
    } else if (heroKey === 'bot' || heroKey === 'steelborn' || heroKey === 'slayzer') {
      if (spellIndex === 0) { // Proximity Mine (Q)
        if (!this.mobaState.mines) this.mobaState.mines = [];
        this.mobaState.mines.push({
          id: 'mine_' + Date.now() + '_' + Math.random(),
          team: myTeam,
          x: bPos[0],
          z: bPos[2],
          armTimer: 0.5,
          timer: 60.0,
          damage: 210,
          triggerRadius: 2.8,
          blastRadius: 4.8
        });
        this.mobaState.vfxBursts.push({
          type: 'barrier',
          x: bPos[0],
          z: bPos[2],
          radius: 1.8,
          timer: 0.4,
          maxTimer: 0.4,
          color: [1.0, 0.8, 0.1]
        });
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "💣 BOOM MINE ARMED!", "#facc15");
        this.mobaPlaySound('confirm');
      } else if (spellIndex === 1) { // EMP Static Shockwave (W)
        this.mobaState.vfxBursts.push({
          type: 'areaBlast',
          x: bPos[0],
          z: bPos[2],
          radius: 4.8,
          timer: 0.6,
          maxTimer: 0.6,
          color: [0.1, 0.75, 1.0]
        });
        this.mobaDamageInRadius(bPos, 4.6, 120, myTeam, true, false, 'stun', 1.8);
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "⚡ EMP STUN!", "#38bdf8");
        this.mobaPlaySound('magic');
      } else if (spellIndex === 2) { // Nanite Forcefield (E)
        b.shield = (b.shield || 0) + 310;
        b.shieldTimer = 5.5;
        this.mobaState.vfxBursts.push({
          type: 'barrier',
          x: bPos[0],
          z: bPos[2],
          radius: 3.6,
          timer: 0.8,
          maxTimer: 0.8,
          color: [1.0, 0.85, 0.2]
        });
        this.mobaDamageInRadius(bPos, 3.2, 45, myTeam, true);
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "🛡️ NANITE SHIELD!", "#facc15");
      } else if (spellIndex === 3) { // Sky Orbital Bombardment (R)
        if (!this.mobaState.skyMeteors) this.mobaState.skyMeteors = [];
        for (let k = 0; k < 3; k++) {
          const offsetX = (k - 1) * 2.2;
          this.mobaState.skyMeteors.push({
            x: targetPos[0] + offsetX,
            y: 22.0 + k * 4.0,
            z: targetPos[2],
            speed: 30.0,
            radius: 5.5,
            damage: 160,
            heroTeam: myTeam,
            statusEffect: 'stun',
            stunDuration: 1.5,
            color: [0.15, 0.85, 1.0],
            title: "🛰️ ORBITAL STRIKE! -160",
            alert: `🛰️ ${b.name}'s ORBITAL BOMBARDMENT IMPACT!`
          });
        }
        this.showMobaAlert(`🛰️ ${b.name} COMMENCED ORBITAL BOMBARDMENT!`);
        this.mobaPlaySound('explosion');
      }
    } else { // woman mobile / default
      if (spellIndex === 0) { // Decoy Clone (Q)
        const oldPos = [...bPos];
        const dashDist = 5.5;
        b.pos[0] += Math.sin(aimYaw) * dashDist;
        b.pos[2] += Math.cos(aimYaw) * dashDist;
        this.resolveMobaCollision(b.pos, 0.7);

        if (!this.mobaState.clones) this.mobaState.clones = [];
        this.mobaState.clones.push({
          id: 'clone_' + Math.random().toString(36).substr(2, 6),
          hero: 'Woman Mobile',
          team: myTeam,
          pos: [...oldPos],
          yaw: aimYaw,
          hp: Math.round(b.hp * 0.6),
          maxHp: Math.round(b.maxHp * 0.6),
          damage: Math.round(b.damage * 0.55),
          speed: b.speed || 4.2,
          duration: 10.0,
          attackTimer: 0.3
        });
        this.mobaState.vfxBursts.push({
          type: 'cloneBurst',
          x: oldPos[0],
          z: oldPos[2],
          radius: 3.0,
          timer: 0.6,
          maxTimer: 0.6,
          color: [0.25, 0.6, 1.0]
        });
        this.addMobaCombatText(b.pos[0], 2.4, b.pos[2], "👥 DECOY CLONE!", "#60a5fa");
        this.mobaPlaySound('teleport');
      } else if (spellIndex === 1) { // Smoke Cloak (W)
        b.invisibilityTimer = 5.0;
        b.hasBackstab = true;
        this.mobaState.vfxBursts.push({
          type: 'shadowSmoke',
          x: bPos[0],
          z: bPos[2],
          radius: 3.2,
          timer: 0.8,
          maxTimer: 0.8,
          color: [0.2, 0.4, 0.7]
        });
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "💨 SMOKE CLOAK!", "#93c5fd");
        this.mobaPlaySound('teleport');
      } else if (spellIndex === 2) { // Whirlwind Slashes (E)
        this.mobaState.vfxBursts.push({
          type: 'areaBlast',
          x: bPos[0],
          z: bPos[2],
          radius: 4.2,
          timer: 0.55,
          maxTimer: 0.55,
          color: [0.4, 0.7, 1.0]
        });
        this.mobaDamageInRadius(bPos, 4.2, 145, myTeam, true);
        this.addMobaCombatText(bPos[0], 2.4, bPos[2], "🌀 WHIRLWIND!", "#3b82f6");
        this.mobaPlaySound('attack');
      } else if (spellIndex === 3) { // Blade Dance (R)
        this.mobaState.vfxBursts.push({
          type: 'ultimate',
          x: bPos[0],
          z: bPos[2],
          radius: 7.2,
          timer: 1.2,
          maxTimer: 1.2,
          color: [0.15, 0.5, 1.0]
        });
        this.mobaDamageInRadius(bPos, 7.0, 390, myTeam, true, true);
        this.showMobaAlert(`⚡ ${b.name} BLADE DANCE EXECUTION!`);
        this.mobaPlaySound('attack');
      }
    }
  }

  executeMobaBotShopping(b) {
    if (!b || b.hp <= 0) return;
    if (b.gold === undefined) b.gold = 200;
    if (!Array.isArray(b.inventory)) b.inventory = [];
    if (b.inventory.length >= 6) return;

    const MOBA_ITEM_CATALOG = {
      blade: { key: 'blade', name: 'Blade of Blood', price: 200, strength: 25 },
      boots: { key: 'boots', name: 'Boots of Speed', price: 160, speed: 0.65 },
      heart: { key: 'heart', name: 'Heart of Titan', price: 300, hp: 400 },
      scepter: { key: 'scepter', name: 'Archmage Scepter', price: 240, mp: 300 },
      shield: { key: 'shield', name: 'Aegis Shield', price: 220, armor: 15 },
      corona: { key: 'corona', name: 'Corona Ignifera', price: 280, strength: 30, hp: 200 },
      fulgur: { key: 'fulgur', name: 'Fulgur Stone', price: 240, mp: 250, intelligence: 25 },
      magic_reborn: { key: 'magic_reborn', name: 'Magic Reborn', price: 300 }
    };

    const heroKey = (b.selectedHero || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    let buildOrder = ['blade', 'boots', 'corona', 'heart', 'shield', 'magic_reborn'];
    if (heroKey === 'erika') {
      buildOrder = ['scepter', 'fulgur', 'boots', 'corona', 'magic_reborn', 'shield'];
    } else if (heroKey === 'monster' || heroKey === 'warrok') {
      buildOrder = ['heart', 'shield', 'blade', 'corona', 'boots', 'heart'];
    } else if (heroKey === 'arissa') {
      buildOrder = ['blade', 'boots', 'corona', 'heart', 'blade', 'magic_reborn'];
    } else if (heroKey === 'skeletonz') {
      buildOrder = ['blade', 'boots', 'blade', 'corona', 'magic_reborn', 'blade'];
    } else if (heroKey === 'bot' || heroKey === 'steelborn') {
      buildOrder = ['shield', 'heart', 'blade', 'fulgur', 'corona', 'boots'];
    }

    let chosenKey = null;
    for (const key of buildOrder) {
      // Disallow stacking boots (only 1 pair of boots per bot)
      if (key === 'boots' && b.inventory.some(it => it && (it.key === 'boots' || it.key === 'legendary_boots'))) {
        continue;
      }
      const ownedCount = b.inventory.filter(it => it && it.key === key).length;
      if (ownedCount < 3 && b.gold >= MOBA_ITEM_CATALOG[key].price) {
        chosenKey = key;
        break;
      }
    }

    if (!chosenKey) return;
    const item = MOBA_ITEM_CATALOG[chosenKey];
    b.gold -= item.price;
    b.inventory.push({ ...item });

    // Check for 3x identical item legendary merge!
    const keyCounts = {};
    b.inventory.forEach(it => { if (it && it.key) keyCounts[it.key] = (keyCounts[it.key] || 0) + 1; });
    for (const [k, count] of Object.entries(keyCounts)) {
      if (count >= 3) {
        b.inventory = b.inventory.filter(it => it.key !== k);
        const legendaryBonus = {
          blade: { name: 'Aether Fortis', bonusDmg: 45, bonusArmor: 10 },
          boots: { name: 'Caelum Feather', bonusHp: 350, bonusSpeed: 0.25 },
          heart: { name: 'Sanguis Vita', bonusHp: 600, bonusArmor: 15 },
          scepter: { name: 'Terra Sanctum', bonusMp: 450, bonusDmg: 35 },
          shield: { name: 'Aether Scale', bonusArmor: 25, bonusHp: 300 },
          corona: { name: 'Corona Umbra', bonusDmg: 45, bonusHp: 350 },
          fulgur: { name: 'Fulgur Mortis', bonusMp: 450, bonusDmg: 35 },
          magic_reborn: { name: 'Mortis Ultima', bonusHp: 250, bonusMp: 250 }
        }[k] || { name: 'Legendary Artifact', bonusDmg: 25, bonusHp: 250 };

        b.inventory.push({ key: 'legendary_' + k, name: legendaryBonus.name, isLegendary: true, ...legendaryBonus });
        this.addMobaCombatText(b.pos[0], 3.2, b.pos[2], `🌟 MERGED ${legendaryBonus.name}!`, '#fbbf24');
        this.showMobaAlert(`🌟 ${b.name} merged 3x ${k.toUpperCase()} into ${legendaryBonus.name}!`, b.team === this.mobaState.team ? 'text-emerald-400' : 'text-rose-400');
        break;
      }
    }

    // Recalculate bot stats cleanly from initial base stats + inventory
    let extraDamage = 0, extraHp = 0, extraMp = 0, extraArmor = 0, rawItemSpeed = 0;
    b.inventory.forEach(it => {
      if (!it) return;
      if (it.strength) extraDamage += it.strength;
      if (it.hp) extraHp += it.hp;
      if (it.mp) extraMp += it.mp;
      if (it.armor) extraArmor += it.armor;
      if (it.speed) rawItemSpeed += it.speed;
      if (it.bonusDmg) extraDamage += it.bonusDmg;
      if (it.bonusHp) extraHp += it.bonusHp;
      if (it.bonusMp) extraMp += it.bonusMp;
      if (it.bonusArmor) extraArmor += it.bonusArmor;
      if (it.bonusSpeed) rawItemSpeed += it.bonusSpeed;
    });

    const cappedItemSpeed = Math.min(0.65, rawItemSpeed); // Strictly capped to prevent speed inflation
    const initSpeed = b.initialSpeed || 4.2;
    b.baseSpeed = initSpeed + cappedItemSpeed;
    b.speed = b.baseSpeed;
    const initDmg = b.initialDamage || 65;
    b.damage = initDmg + extraDamage;
    const initHp = b.initialMaxHp || 750;
    const oldMaxHp = b.maxHp;
    b.maxHp = initHp + extraHp;
    b.hp = Math.min(b.maxHp, (b.hp || initHp) + Math.max(0, b.maxHp - oldMaxHp));
    const initMp = b.initialMaxMp || 400;
    b.maxMp = initMp + extraMp;
    b.armor = extraArmor;

    this.addMobaCombatText(b.pos[0], 2.6, b.pos[2], `🛍️ +${item.name}`, '#38bdf8');
    if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
    this.mobaState.vfxBursts.push({
      x: b.pos[0],
      z: b.pos[2],
      radius: 1.4,
      timer: 0.35,
      maxTimer: 0.35,
      color: [0.2, 0.8, 1.0]
    });
    this.showMobaAlert(`🛍️ [Shop] ${b.name} equipped ${item.name}!`, b.team === this.mobaState.team ? 'text-emerald-300' : 'text-amber-400');
  }

  updateMobaBots(dt) {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner || !this.mobaState.players) return;

    if (!this.mobaState.groupFocusTargets) {
      this.mobaState.groupFocusTargets = { RED: null, BLACK: null };
    }

    this.mobaState.players.forEach(b => {
      if (!b.isBot || b.hp <= 0) return;
      if (!b.pos) b.pos = [0, 0, 0];

      // Bot gold income at fair pace & balanced shopping cooldown
      b.gold = (b.gold !== undefined ? b.gold : 200) + dt * 0.20;
      b.itemBuyCooldown = Math.max(0, (b.itemBuyCooldown || 0) - dt);
      if (b.itemBuyCooldown <= 0) {
        b.itemBuyCooldown = 4.0 + Math.random() * 3.0;
        this.executeMobaBotShopping(b);
      }

      if (b.dashCooldown && b.dashCooldown > 0) {
        b.dashCooldown = Math.max(0, b.dashCooldown - dt);
      }

      if (b.slowTimer && b.slowTimer > 0) {
        b.slowTimer = Math.max(0, b.slowTimer - dt);
      }
      if (!b.initialSpeed) b.initialSpeed = b.speed || 4.2;
      if (!b.baseSpeed) b.baseSpeed = b.initialSpeed;
      const isSlowed = (b.slowTimer && b.slowTimer > 0);
      b.speed = b.baseSpeed * (isSlowed ? 0.45 : 1.0);

      // Stunned: cannot move or act
      if (b.stunnedTimer && b.stunnedTimer > 0) {
        b.stunnedTimer = Math.max(0, b.stunnedTimer - dt);
        b.moving = false;
        return;
      }
      // Rooted: cannot walk
      if (b.rootedTimer && b.rootedTimer > 0) {
        b.rootedTimer = Math.max(0, b.rootedTimer - dt);
      }

      b.attackTimer = Math.max(0, (b.attackTimer || 0) - dt);

      // Bot mana regeneration (+8 MP/s)
      b.mp = Math.min(b.maxMp || 450, (b.mp || 0) + dt * 8);

      // Decrement spell cooldowns
      if (!b.spellsCooldown) b.spellsCooldown = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        b.spellsCooldown[i] = Math.max(0, (b.spellsCooldown[i] || 0) - dt);
      }

      // Decrement shield and stealth timers
      if (b.shieldTimer) {
        b.shieldTimer = Math.max(0, b.shieldTimer - dt);
        if (b.shieldTimer <= 0) b.shield = 0;
      }
      if (b.invisibilityTimer) {
        b.invisibilityTimer = Math.max(0, b.invisibilityTimer - dt);
      }

      const botOffset = (b.id.charCodeAt(b.id.length - 1) % 3 - 1) * 2.5;
      const basePos = b.team === 'RED' ? [-48.0 + botOffset, 0, -48.0 - botOffset] : [48.0 - botOffset, 0, 48.0 + botOffset];
      const enemyBasePos = b.team === 'RED' ? [48.0, 0, 48.0] : [-48.0, 0, -48.0];

      // Low health tactical retreat to base fountain (< 25% HP), remains retreating until restored to >= 90% HP
      if (b.isRetreating || b.hp < b.maxHp * 0.25) {
        b.isRetreating = true;
        // If bot has mobility dash, use it with cooldown check
        const heroKey = (b.selectedHero || '').toLowerCase();
        if ((heroKey === 'arissa' || heroKey === 'erika') && b.spellsCooldown[1] <= 0 && b.mp >= 45 && (!b.dashCooldown || b.dashCooldown <= 0)) {
          b.dashCooldown = 15.0;
          this.castMobaBotSpell(b, 1, { pos: basePos });
        } else if ((heroKey === 'skeletonz' || heroKey.includes('woman')) && b.spellsCooldown[0] <= 0 && b.mp >= 40) {
          this.castMobaBotSpell(b, 0, null);
        }

        const dx = basePos[0] - b.pos[0];
        const dz = basePos[2] - b.pos[2];
        const dist = Math.hypot(dx, dz);
        if (dist > 2.8) {
          const retSpeed = Math.min(5.2, (b.speed || 4.2) * (b.invisibilityTimer > 0 ? 1.25 : 1.0));
          const step = Math.min(dist, retSpeed * dt);
          b.pos[0] += (dx / dist) * step;
          b.pos[2] += (dz / dist) * step;
          this.resolveMobaCollision(b.pos, 0.65);
          b.yaw = Math.atan2(dx, dz);
          b.moving = true;
        } else {
          b.moving = false;
        }

        // Base fountain healing when near staging platform (scaled 1.5x)
        const distToBaseCenter = Math.hypot(b.pos[0] - (b.team === 'RED' ? -48.0 : 48.0), b.pos[2] - (b.team === 'RED' ? -48.0 : 48.0));
        if (distToBaseCenter < 18.0) {
          b.hp = Math.min(b.maxHp, b.hp + dt * 160);
          b.mp = Math.min(b.maxMp || 450, (b.mp || 0) + dt * 100);

          if (Math.random() < 0.08) {
            if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
            this.mobaState.vfxBursts.push({
              x: b.pos[0] + (Math.random() - 0.5) * 1.5,
              z: b.pos[2] + (Math.random() - 0.5) * 1.5,
              radius: 0.6,
              color: [0.1, 0.9, 0.2]
            });
          }
        }

        // Once healed back to >= 90% HP, exit retreat mode and resume advancing along lane
        if (b.hp >= b.maxHp * 0.90) {
          b.isRetreating = false;
          b.waypointIndex = 1;
        }
        return;
      }

      // --- TACTICAL GROUPING & TEAMFIGHT ASSISTANCE EVALUATION ---
      let allyInCombat = null;
      let allyCombatEnemy = null;
      let minAllyCombatDist = 999;

      // 1. Check if human player on same team is in active combat nearby (< 35m)
      if (this.mobaState.team === b.team && this.mobaState.heroStats.hp > 0) {
        const pPos = this.mobaState.currentPos;
        const dP = Math.hypot(pPos[0] - b.pos[0], pPos[2] - b.pos[2]);
        if (dP < 35.0) {
          const enemyNearPlayer = this.mobaState.players.find(other => other.team !== b.team && other.hp > 0 && Math.hypot(other.pos[0] - pPos[0], other.pos[2] - pPos[2]) < 16.0);
          if (enemyNearPlayer) {
            allyInCombat = { isPlayer: true, pos: pPos, name: 'Hero' };
            allyCombatEnemy = enemyNearPlayer;
            minAllyCombatDist = dP;
          }
        }
      }

      // 2. Check other allied bots in combat nearby (< 32m)
      this.mobaState.players.forEach(otherAlly => {
        if (otherAlly !== b && otherAlly.team === b.team && otherAlly.hp > 0 && otherAlly.pos) {
          const dAlly = Math.hypot(otherAlly.pos[0] - b.pos[0], otherAlly.pos[2] - b.pos[2]);
          if (dAlly < 32.0 && dAlly < minAllyCombatDist) {
            const enemyFighting = this.mobaState.players.find(other => other.team !== b.team && other.hp > 0 && Math.hypot(other.pos[0] - otherAlly.pos[0], other.pos[2] - otherAlly.pos[2]) < 14.0);
            if (enemyFighting) {
              allyInCombat = otherAlly;
              allyCombatEnemy = enemyFighting;
              minAllyCombatDist = dAlly;
            } else if (this.mobaState.team !== b.team && this.mobaState.heroStats.hp > 0) {
              const dEnemyP = Math.hypot(this.mobaState.currentPos[0] - otherAlly.pos[0], this.mobaState.currentPos[2] - otherAlly.pos[2]);
              if (dEnemyP < 14.0) {
                allyInCombat = otherAlly;
                allyCombatEnemy = { isPlayer: true, pos: this.mobaState.currentPos, hp: this.mobaState.heroStats.hp, maxHp: this.mobaState.heroStats.maxHp };
                minAllyCombatDist = dAlly;
              }
            }
          }
        }
      });

      // 3. Coordinated Tower Siege Check (Group Push)
      let siegeTowerTarget = null;
      if (this.mobaState.towers) {
        this.mobaState.towers.forEach(t => {
          if (t.team !== b.team && t.hp > 0 && t.pos) {
            const distTower = Math.hypot(t.pos[0] - b.pos[0], t.pos[2] - b.pos[2]);
            if (distTower < 32.0) {
              const friendlyCreepsNear = this.mobaState.creeps && this.mobaState.creeps.filter(c => c.team === b.team && c.hp > 0 && Math.hypot(c.pos[0] - t.pos[0], c.pos[2] - t.pos[2]) < (t.range || 11.25) + 1.0).length;
              if (friendlyCreepsNear >= 2 || t.hp < (t.maxHp || 1000) * 0.65) {
                siegeTowerTarget = t;
              }
            }
          }
        });
      }

      // 4. Outnumbered Tactical Disengage (Kite back to friendly tower instead of suiciding)
      let nearbyEnemyHeroes = 0;
      if (this.mobaState.team !== b.team && this.mobaState.heroStats.hp > 0 && Math.hypot(this.mobaState.currentPos[0] - b.pos[0], this.mobaState.currentPos[2] - b.pos[2]) < 11.0) {
        nearbyEnemyHeroes++;
      }
      this.mobaState.players.forEach(p => {
        if (p.team !== b.team && p.hp > 0 && p.pos && Math.hypot(p.pos[0] - b.pos[0], p.pos[2] - b.pos[2]) < 11.0) {
          nearbyEnemyHeroes++;
        }
      });
      const nearbyAllies = this.mobaState.players.filter(p => p !== b && p.team === b.team && p.hp > 0 && p.pos && Math.hypot(p.pos[0] - b.pos[0], p.pos[2] - b.pos[2]) < 12.0).length;
      if (nearbyEnemyHeroes >= 2 && nearbyAllies === 0 && b.hp < b.maxHp * 0.38) {
        const nearestAlliedTower = this.mobaState.towers ? this.mobaState.towers.find(t => t.team === b.team && t.hp > 0) : null;
        const retreatSafePos = nearestAlliedTower ? nearestAlliedTower.pos : basePos;
        const rDx = retreatSafePos[0] - b.pos[0];
        const rDz = retreatSafePos[2] - b.pos[2];
        const rDist = Math.hypot(rDx, rDz) || 1.0;
        const step = Math.min(2.5, (b.speed || 4.2) * (b.invisibilityTimer > 0 ? 1.35 : 1.0) * dt);
        b.pos[0] += (rDx / rDist) * step;
        b.pos[2] += (rDz / rDist) * step;
        this.resolveMobaCollision(b.pos, 0.65);
        b.yaw = Math.atan2(rDx, rDz);
        b.moving = true;
        if (!b._lastFallbackMsg || performance.now() - b._lastFallbackMsg > 8000) {
          b._lastFallbackMsg = performance.now();
          this.addMobaCombatText(b.pos[0], 2.2, b.pos[2], "🛡️ FALLING BACK!", "#94a3b8");
        }
        return;
      }

      // --- INTELLIGENT TARGET SCORING & THREAT EVALUATION ---
      let bestTarget = null;
      let bestScore = -9999;
      let closestDist = 999;

      // Shared team focus target
      const sharedFocus = this.mobaState.groupFocusTargets ? this.mobaState.groupFocusTargets[b.team] : null;

      // 1. Check local player (High Priority Champion)
      if (this.mobaState.team !== b.team && this.mobaState.heroStats.hp > 0) {
        const pPos = this.mobaState.currentPos;
        const d = Math.hypot(pPos[0] - b.pos[0], pPos[2] - b.pos[2]);
        if (d < 24.0) {
          let score = (24.0 - d) * 2.2;
          // Finish off low-health player
          const pHealthPct = this.mobaState.heroStats.hp / Math.max(1, this.mobaState.heroStats.maxHp);
          if (pHealthPct < 0.40) score += 25.0;
          if (allyCombatEnemy && allyCombatEnemy.isPlayer) {
            score += 35.0; // Assist ally fighting player!
            if (!b._lastAssistAlert || performance.now() - b._lastAssistAlert > 12000) {
              b._lastAssistAlert = performance.now();
              this.showMobaAlert(`⚔️ [TEAM ASSIST] ${b.name} grouping to attack enemy Hero!`, 'text-rose-400');
            }
          }
          if (sharedFocus && sharedFocus.isPlayer) score += 20.0;
          if (score > bestScore) {
            bestScore = score;
            bestTarget = { isPlayer: true, pos: pPos, hp: this.mobaState.heroStats.hp, maxHp: this.mobaState.heroStats.maxHp };
            closestDist = d;
          }
        }
      }

      // 2. Check enemy bots (Champion vs Champion)
      this.mobaState.players.forEach(other => {
        if (other.team !== b.team && other.hp > 0 && other.pos) {
          const d = Math.hypot(other.pos[0] - b.pos[0], other.pos[2] - b.pos[2]);
          if (d < 22.0) {
            let score = (22.0 - d) * 2.0;
            if (other.hp < other.maxHp * 0.40) score += 25.0; // Focus fire execute
            if (allyCombatEnemy === other) {
              score += 35.0; // Grouping attack / assist
              if (!b._lastAssistAlert || performance.now() - b._lastAssistAlert > 12000) {
                b._lastAssistAlert = performance.now();
                this.showMobaAlert(`⚔️ [TEAM ASSIST] ${b.name} rushing to aid in combat!`, b.team === this.mobaState.team ? 'text-emerald-400' : 'text-rose-400');
              }
            }
            if (sharedFocus === other) score += 20.0;
            if (score > bestScore) {
              bestScore = score;
              bestTarget = other;
              closestDist = d;
            }
          }
        }
      });

      // 3. Check enemy creeps (Lane clearing & farming)
      if (this.mobaState.creeps) {
        this.mobaState.creeps.forEach(c => {
          if (c.team !== b.team && c.hp > 0 && c.pos) {
            const d = Math.hypot(c.pos[0] - b.pos[0], c.pos[2] - b.pos[2]);
            if (d < 12.0) {
              let score = (12.0 - d) * 1.0;
              if (c.hp < 40) score += 8.0; // Last hit creep for gold
              if (score > bestScore) {
                bestScore = score;
                bestTarget = c;
                closestDist = d;
              }
            }
          }
        });
      }

      // 4. Check enemy towers
      if (this.mobaState.towers) {
        this.mobaState.towers.forEach(t => {
          if (t.team !== b.team && t.hp > 0 && t.pos) {
            const d = Math.hypot(t.pos[0] - b.pos[0], t.pos[2] - b.pos[2]);
            if (d < 22.0) {
              let score = (22.0 - d) * 1.2;
              if (siegeTowerTarget === t) {
                score += 30.0; // Group siege priority!
                if (!b._lastSiegeAlert || performance.now() - b._lastSiegeAlert > 15000) {
                  b._lastSiegeAlert = performance.now();
                  this.showMobaAlert(`🏰 [GROUP SIEGE] ${b.name} grouping to siege ${t.lane ? t.lane.toUpperCase() : ''} TOWER!`, b.team === this.mobaState.team ? 'text-emerald-400' : 'text-rose-400');
                }
              }
              if (score > bestScore) {
                bestScore = score;
                bestTarget = t;
                closestDist = d;
              }
            }
          }
        });
      }

      // 5. Check enemy Tron (ONLY when enemy towers are destroyed and base is vulnerable!)
      const enemyTronTeam = b.team === 'RED' ? 'BLACK' : 'RED';
      const enemyTron = this.mobaState.trons && this.mobaState.trons[enemyTronTeam];
      const isTronVulnerable = this.isMobaTronVulnerable(enemyTronTeam);

      if (enemyTron && enemyTron.hp > 0 && enemyTron.pos && isTronVulnerable) {
        const d = Math.hypot(enemyTron.pos[0] - b.pos[0], enemyTron.pos[2] - b.pos[2]);
        const creepsNearBase = this.mobaState.creeps && this.mobaState.creeps.some(c => c.team === b.team && c.hp > 0 && Math.hypot(c.pos[0] - enemyTron.pos[0], c.pos[2] - enemyTron.pos[2]) < 22.0);
        if (d < 24.0 || creepsNearBase) {
          let score = (28.0 - Math.min(24.0, d)) * 1.8 + 32.0;
          if (score > bestScore) {
            bestScore = score;
            bestTarget = enemyTron;
            closestDist = d;
            if (!b._lastTronAlert || performance.now() - b._lastTronAlert > 25000) {
              b._lastTronAlert = performance.now();
              this.showMobaAlert(`⚡ [BASE ASSAULT] ${b.name} storming the vulnerable ENEMY TRON!`, b.team === this.mobaState.team ? 'text-emerald-400' : 'text-rose-400');
            }
          }
        }
      }

      // Update team shared focus target if bestTarget is a champion
      if (bestTarget && (bestTarget.isPlayer || bestTarget.isBot)) {
        if (this.mobaState.groupFocusTargets) {
          this.mobaState.groupFocusTargets[b.team] = bestTarget;
        }
      }

      // --- TOWER DIVE SAFETY AWARENESS ---
      // Intelligent bots check if an enemy tower is nearby and avoid suiciding unless friendly creeps are tanking
      if (bestTarget && this.mobaState.towers) {
        const nearestEnemyTower = this.mobaState.towers.find(t => t.team !== b.team && t.hp > 0 && Math.hypot(t.pos[0] - b.pos[0], t.pos[2] - b.pos[2]) < ((t.range || 11.25) + 2.0));
        if (nearestEnemyTower) {
          const towerRange = nearestEnemyTower.range || 11.25;
          const towerDist = Math.hypot(nearestEnemyTower.pos[0] - b.pos[0], nearestEnemyTower.pos[2] - b.pos[2]);
          const friendlyCreepsTanking = this.mobaState.creeps && this.mobaState.creeps.some(c => c.team === b.team && c.hp > 0 && Math.hypot(c.pos[0] - nearestEnemyTower.pos[0], c.pos[2] - nearestEnemyTower.pos[2]) < towerRange);
          if (!friendlyCreepsTanking && towerDist < towerRange) {
            // Dangerous! Back away from enemy tower range
            const towDx = b.pos[0] - nearestEnemyTower.pos[0];
            const towDz = b.pos[2] - nearestEnemyTower.pos[2];
            const towLen = Math.hypot(towDx, towDz) || 1.0;
            const step = Math.min(2.2, (b.speed || 4.2) * dt);
            b.pos[0] += (towDx / towLen) * step;
            b.pos[2] += (towDz / towLen) * step;
            this.resolveMobaCollision(b.pos, 0.65);
            b.yaw = Math.atan2(-towDx, -towDz);
            b.moving = true;
            return;
          }
        }
      }

      // --- COMBAT & SPELL CASTING INTELLIGENCE ---
      if (bestTarget) {
        const tPos = bestTarget.pos;
        const dx = tPos[0] - b.pos[0];
        const dz = tPos[2] - b.pos[2];
        const dist = Math.hypot(dx, dz);
        const targetRad = this.getMobaTargetRadius(bestTarget);
        const attackRange = b.attackRange || (b.isRanged ? 7.0 : 2.5);
        const isHeroTarget = bestTarget.isPlayer || bestTarget.isBot;
        const heroKey = (b.selectedHero || 'arissa').toLowerCase().replace(/[^a-z0-9]/g, '');

        b.yaw = Math.atan2(dx, dz);

        // --- 1. TACTICAL MAGIC CASTING EVALUATION ---
        // A. Defensive Shield Reactions (Slot 2 / E or Invisibility)
        if (b.hp < b.maxHp * 0.70 && (!b.shieldTimer || b.shieldTimer <= 0)) {
          if ((heroKey === 'arissa' || heroKey === 'erika' || heroKey === 'monster' || heroKey === 'warrok' || heroKey === 'bot' || heroKey === 'steelborn') && b.spellsCooldown[2] <= 0 && b.mp >= 45) {
            this.castMobaBotSpell(b, 2, bestTarget);
          } else if ((heroKey === 'skeletonz' || heroKey.includes('woman')) && b.spellsCooldown[0] <= 0 && b.mp >= 40) {
            this.castMobaBotSpell(b, 0, bestTarget);
          }
        }

        // B. Devastating Ultimate Abilities (Slot 3 / R)
        if (isHeroTarget && dist <= 7.8 && b.spellsCooldown[3] <= 0 && b.mp >= 105) {
          this.castMobaBotSpell(b, 3, bestTarget);
        }

        // C. Crowd Control: Stuns, Roots, EMP, Area Blast (Slot 0/1)
        if (dist <= 5.4 && isHeroTarget) {
          if (heroKey === 'erika' && b.spellsCooldown[0] <= 0 && b.mp >= 45) {
            this.castMobaBotSpell(b, 0, bestTarget); // Frostbite Ice Stun!
          } else if ((heroKey === 'monster' || heroKey === 'warrok') && b.spellsCooldown[0] <= 0 && b.mp >= 45) {
            this.castMobaBotSpell(b, 0, bestTarget); // Overgrowth Tree Roots!
          } else if ((heroKey === 'bot' || heroKey === 'steelborn') && b.spellsCooldown[1] <= 0 && b.mp >= 45) {
            this.castMobaBotSpell(b, 1, bestTarget); // EMP Static Shockwave!
          } else if (heroKey === 'arissa' && b.spellsCooldown[0] <= 0 && b.mp >= 40) {
            this.castMobaBotSpell(b, 0, bestTarget); // Area Blast Shockwave!
          }
        }

        // D. Secondary Burst, Clones, Traps & Dashes
        if (heroKey === 'skeletonz' && isHeroTarget && b.spellsCooldown[1] <= 0 && b.mp >= 65) {
          this.castMobaBotSpell(b, 1, bestTarget); // Summon 2 Mirror Clones!
        } else if (heroKey === 'skeletonz' && dist <= 6.5 && b.spellsCooldown[2] <= 0 && b.mp >= 45) {
          this.castMobaBotSpell(b, 2, bestTarget); // Shadow Dagger!
        } else if ((heroKey === 'monster' || heroKey === 'warrok') && dist <= 4.4 && b.spellsCooldown[1] <= 0 && b.mp >= 40) {
          this.castMobaBotSpell(b, 1, bestTarget); // Earth Tremor Slam!
        } else if ((heroKey === 'bot' || heroKey === 'steelborn') && b.spellsCooldown[0] <= 0 && b.mp >= 35) {
          this.castMobaBotSpell(b, 0, bestTarget); // Plant Proximity Boom Mine!
        } else if (heroKey.includes('woman') && dist <= 4.0 && b.spellsCooldown[2] <= 0 && b.mp >= 50) {
          this.castMobaBotSpell(b, 2, bestTarget); // Whirlwind Slashes!
        } else if (heroKey.includes('woman') && dist > 3.5 && dist < 7.0 && b.spellsCooldown[0] <= 0 && b.mp >= 40) {
          this.castMobaBotSpell(b, 0, bestTarget); // Decoy Illusion Clone!
        }

        // E. Gap-Closer Dash / Surge for Ranged / Melee (with internal cooldown)
        if (dist > 4.8 && dist < 8.5 && isHeroTarget && (!b.dashCooldown || b.dashCooldown <= 0)) {
          if (heroKey === 'arissa' && b.spellsCooldown[1] <= 0 && b.mp >= 50) {
            b.dashCooldown = 15.0;
            this.castMobaBotSpell(b, 1, bestTarget); // Blink Dash!
          } else if (heroKey === 'erika' && b.spellsCooldown[1] <= 0 && b.mp >= 45) {
            b.dashCooldown = 15.0;
            this.castMobaBotSpell(b, 1, bestTarget); // Flame Surge!
          }
        }

        // --- 2. MOVEMENT, KITING & AUTO-ATTACK EXECUTION ---
        const effectiveRange = attackRange + targetRad;
        const currentSpeed = Math.min(5.2, (b.speed || 4.2) * (b.invisibilityTimer > 0 ? 1.25 : 1.0));

        if (dist <= effectiveRange) {
          // RANGED KITING: If enemy is too close (< 3.8m), back up slightly to maintain safe firing distance!
          if (b.isRanged && dist < 3.8 && (!b.rootedTimer || b.rootedTimer <= 0)) {
            const step = Math.min(3.8 - dist, currentSpeed * 0.7 * dt);
            b.pos[0] -= (dx / dist) * step;
            b.pos[2] -= (dz / dist) * step;
            this.resolveMobaCollision(b.pos, 0.65);
            b.moving = true;
          } else {
            b.moving = false;
          }

          // Trigger basic attack / projectile
          if (b.attackTimer <= 0) {
            b.attackTimer = b.attackCooldown || 0.85;
            b.lastAttackTime = performance.now();
            this.mobaPlaySound('attack');

            let hitDamage = b.damage || 65;
            let isCrit = false;

            // Invisibility Backstab Critical Strike!
            if (b.invisibilityTimer > 0 || b.hasBackstab) {
              hitDamage += 140;
              isCrit = true;
              b.invisibilityTimer = 0;
              b.hasBackstab = false;
              this.addMobaCombatText(tPos[0], 2.6, tPos[2], "🗡️ BACKSTAB CRIT!", "#fbbf24");
            }

            if (b.isRanged) {
              if (!this.mobaState.projectiles) this.mobaState.projectiles = [];
              this.mobaState.projectiles.push({
                x: b.pos[0],
                y: 1.1,
                z: b.pos[2],
                targetEntity: bestTarget,
                speed: 18.0,
                damage: hitDamage,
                isCrit: isCrit,
                color: b.team === 'RED' ? [1.0, 0.3, 0.1] : [0.2, 0.6, 1.0],
                attackerTeam: b.team,
                isPlayer: false,
                attacker: b
              });
            } else {
              this.applyMobaDamage(bestTarget, hitDamage, b.team, false, isCrit, null, 0, b);
            }
          }
        } else if (!b.rootedTimer || b.rootedTimer <= 0) {
          // Move towards target
          const step = Math.min(dist, currentSpeed * dt);
          b.pos[0] += (dx / dist) * step;
          b.pos[2] += (dz / dist) * step;
          this.resolveMobaCollision(b.pos, 0.65);
          b.moving = true;
        } else {
          b.moving = false;
        }
      } else if (allyCombatEnemy && (!b.rootedTimer || b.rootedTimer <= 0)) {
        // Grouping move: rush towards active ally combat fight!
        const targetPos = allyCombatEnemy.pos;
        const dx = targetPos[0] - b.pos[0];
        const dz = targetPos[2] - b.pos[2];
        const dist = Math.hypot(dx, dz);
        if (dist > 2.0) {
          const step = Math.min(dist, (b.speed || 4.2) * dt);
          b.pos[0] += (dx / dist) * step;
          b.pos[2] += (dz / dist) * step;
          this.resolveMobaCollision(b.pos, 0.65);
          b.yaw = Math.atan2(dx, dz);
          b.moving = true;
        } else {
          b.moving = false;
        }
      } else if (siegeTowerTarget && (!b.rootedTimer || b.rootedTimer <= 0)) {
        // Grouping move: rush towards siege tower!
        const dx = siegeTowerTarget.pos[0] - b.pos[0];
        const dz = siegeTowerTarget.pos[2] - b.pos[2];
        const dist = Math.hypot(dx, dz);
        if (dist > 5.0) {
          const step = Math.min(dist, (b.speed || 4.2) * dt);
          b.pos[0] += (dx / dist) * step;
          b.pos[2] += (dz / dist) * step;
          this.resolveMobaCollision(b.pos, 0.65);
          b.yaw = Math.atan2(dx, dz);
          b.moving = true;
        } else {
          b.moving = false;
        }
      } else if ((!b.rootedTimer || b.rootedTimer <= 0) && b.waypoints && b.waypointIndex < b.waypoints.length) {
        // Advance along classic lane waypoints
        const wp = b.waypoints[b.waypointIndex];
        const dx = wp[0] - b.pos[0];
        const dz = wp[2] - b.pos[2];
        const dist = Math.hypot(dx, dz);
        if (dist < 3.2) {
          b.waypointIndex++;
        } else {
          const step = Math.min(dist, (b.speed || 4.2) * dt);
          b.pos[0] += (dx / dist) * step;
          b.pos[2] += (dz / dist) * step;
          this.resolveMobaCollision(b.pos, 0.65);
          b.yaw = Math.atan2(dx, dz);
          b.moving = true;
        }
      } else {
        // Advance toward enemy base
        const dx = enemyBasePos[0] - b.pos[0];
        const dz = enemyBasePos[2] - b.pos[2];
        const dist = Math.hypot(dx, dz);
        if (dist > 2.0) {
          const step = Math.min(dist, (b.speed || 4.2) * dt);
          b.pos[0] += (dx / dist) * step;
          b.pos[2] += (dz / dist) * step;
          this.resolveMobaCollision(b.pos, 0.65);
          b.yaw = Math.atan2(dx, dz);
          b.moving = true;
        } else {
          b.moving = false;
        }
      }
    });
  }

}

export function registerMobaEntities(EngineApp) {
  for (const key of Object.getOwnPropertyNames(MobaEntitiesExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(MobaEntitiesExtension.prototype, key)
      );
    }
  }
}
