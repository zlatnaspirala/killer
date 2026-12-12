/** MOBA Ground Raycasting, Combat Damage, Advanced Magic & Screen Shake */
import { Mat4 } from "../../math/Mat4.js";
import { globalForestLayoutEngine } from "../../core/ProceduralGeometryFactory.js";

export class MobaCombatExtension {
  castMobaSpell(index) {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;
    if (this._playerRespawnRemaining !== undefined && this._playerRespawnRemaining > 0) {
      this.log("💀 You are dead! Cannot cast abilities.", "error");
      return;
    }
    if (this.mobaState.stunnedTimer && this.mobaState.stunnedTimer > 0) {
      this.log("❄️ You are STUNNED! Cannot cast abilities.", "error");
      return;
    }

    const heroName = this.mobaState.selectedHero || 'Arissa';
    const spells = this.getMobaHeroSpells(heroName);
    const spell = spells[index];
    if (!spell) return;

    if (this.mobaState.heroStats.mp < spell.cost) {
      this.log("🔮 Insufficient Mana!", "error");
      this.mobaPlaySound('back');
      return;
    }

    if (this.mobaState.spellsCooldown[index] > 0) {
      this.log("⏳ Ability is on Cooldown!", "error");
      this.mobaPlaySound('back');
      return;
    }

    // Spend Mana and trigger cooldown
    this.mobaState.heroStats.mp -= spell.cost;
    this.mobaState.spellsCooldown[index] = spell.cooldown;
    if (this.speechAnnouncer) {
      this.speechAnnouncer.triggerActionVoice('spell');
    }
    this.log(`🔮 Cast ${spell.name}!`, "info");

    const playerPos = this.mobaState.currentPos;
    const myTeam = this.mobaState.team;

    if (spell.cast) {
      this._mobaCurrentSpellCaster = 'player';
      try {
        spell.cast(this, playerPos, myTeam);
      } finally {
        this._mobaCurrentSpellCaster = null;
      }
    }

    // Broadcast cast spell to remote peers
    if (this.mobaState.activePartyId) {
      this.net.send('moba:action', {
        partyId: this.mobaState.activePartyId,
        action: {
          type: 'spell',
          hero: heroName,
          index: index,
          x: playerPos[0],
          z: playerPos[2]
        }
      });
    }
  }


  mobaRaycastGround(mouseX, mouseY) {
    const canvasRect = this.canvas.getBoundingClientRect();
    const ndcX = (mouseX / canvasRect.width) * 2 - 1;
    const ndcY = 1 - (mouseY / canvasRect.height) * 2;

    const invVP = new Float32Array(16);
    if (!Mat4.invert(invVP, this.viewProjMatrix)) return null;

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

  mobaIntersectGroundPlane(ray) {
    if (!ray) return null;
    const ox = ray.origin[0], oy = ray.origin[1], oz = ray.origin[2];
    const dx = ray.dir[0], dy = ray.dir[1], dz = ray.dir[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return null;
    const nx = dx / len, ny = dy / len, nz = dz / len;

    // Raymarch through procedural terrain elevation heightfield
    let t = 0.5;
    const maxT = 160.0;
    const step = 0.8;
    while (t < maxT) {
      const rx = ox + nx * t;
      const ry = oy + ny * t;
      const rz = oz + nz * t;
      const groundH = globalForestLayoutEngine ? globalForestLayoutEngine.getTerrainHeight(rx, rz) : 0.0;
      if (ry <= groundH) {
        // Binary search refinement for sub-millimeter landing accuracy
        let t0 = t - step, t1 = t;
        for (let iter = 0; iter < 4; iter++) {
          const midT = (t0 + t1) * 0.5;
          const mx = ox + nx * midT;
          const my = oy + ny * midT;
          const mz = oz + nz * midT;
          const mh = globalForestLayoutEngine ? globalForestLayoutEngine.getTerrainHeight(mx, mz) : 0.0;
          if (my <= mh) t1 = midT;
          else t0 = midT;
        }
        const finalT = (t0 + t1) * 0.5;
        const fx = ox + nx * finalT;
        const fz = oz + nz * finalT;
        const fy = globalForestLayoutEngine ? globalForestLayoutEngine.getTerrainHeight(fx, fz) : 0.0;
        return [fx, fy, fz];
      }
      t += step;
    }

    // Flat plane fallback if ray didn't hit terrain hills directly
    if (Math.abs(ny) > 1e-5) {
      const planeT = -oy / ny;
      if (planeT > 0) {
        const fx = ox + nx * planeT;
        const fz = oz + nz * planeT;
        const fy = globalForestLayoutEngine ? globalForestLayoutEngine.getTerrainHeight(fx, fz) : 0.0;
        return [fx, fy, fz];
      }
    }
    return null;
  }

  mobaRaycastEntity(ray, pos, radius, height = 1.6) {
    if (!ray || !pos) return null;
    const ox = ray.origin[0], oy = ray.origin[1], oz = ray.origin[2];
    const dx = ray.dir[0], dy = ray.dir[1], dz = ray.dir[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return null;
    const nx = dx / len, ny = dy / len, nz = dz / len;

    const ex = pos[0], ey = pos[1] || 0.0, ez = pos[2];

    // 1. Vertical cylinder / capsule test (optimal for character models, creeps & towers)
    const v2x = ex - ox;
    const v2z = ez - oz;
    const dir2LenSq = nx * nx + nz * nz;
    if (dir2LenSq > 1e-6) {
      const t2 = (v2x * nx + v2z * nz) / dir2LenSq;
      if (t2 > 0.1) {
        const px = ox + nx * t2;
        const py = oy + ny * t2;
        const pz = oz + nz * t2;
        const distXZ_sq = (px - ex) * (px - ex) + (pz - ez) * (pz - ez);
        if (distXZ_sq <= radius * radius && py >= ey - 0.35 && py <= ey + height + 0.45) {
          return { t: t2, distSq: distXZ_sq };
        }
      }
    }

    // 2. Center-point sphere fallback (for steep/low angle views)
    const centerY = ey + height * 0.5;
    const vx = ex - ox, vy = centerY - oy, vz = ez - oz;
    const t = vx * nx + vy * ny + vz * nz;
    if (t > 0.1) {
      const px = ox + nx * t;
      const py = oy + ny * t;
      const pz = oz + nz * t;
      const distSq = (px - ex) * (px - ex) + (py - centerY) * (py - centerY) + (pz - ez) * (pz - ez);
      const effRadius = Math.max(radius, height * 0.55);
      if (distSq <= effRadius * effRadius) {
        return { t, distSq };
      }
    }

    return null;
  }

  mobaHandleGroundClick(mx, my) {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;
    const ray = this.mobaRaycastGround(mx, my);
    if (!ray) return;

    const playerPos = this.mobaState.currentPos;
    const isMobile = this.isMobileDevice();
    const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);
    const isFirstPerson = zoom <= 3.5;

    let clickedTarget = null;
    let targetId = null;
    let closestHitDist = Infinity;

    // Helper to evaluate hostile candidates via direct 3D raycast and screen-space proximity
    const testCandidate = (entity, id, radius, height, screenRadiusPx) => {
      if (!entity || entity.hp <= 0 || !entity.pos) return;
      const ePos = entity.pos;

      // 1. Direct 3D Ray-to-Entity collision
      const rayHit = this.mobaRaycastEntity(ray, ePos, radius, height);
      if (rayHit && rayHit.t > 0.1 && rayHit.t < closestHitDist) {
        closestHitDist = rayHit.t;
        clickedTarget = entity;
        targetId = id;
        return;
      }

      // 2. Screen-space touch tolerance (essential for touchscreens on mobile & precise clicks)
      const centerY = (ePos[1] || 0) + height * 0.5;
      const scr = this.mobaWorldToScreen(ePos[0], centerY, ePos[2]);
      if (scr) {
        const pxDist = Math.hypot(scr[0] - mx, scr[1] - my);
        const maxPx = isMobile ? (screenRadiusPx * 1.35) : screenRadiusPx;
        if (pxDist <= maxPx) {
          const camDist = Math.hypot(ePos[0] - this.state.camPos[0], centerY - this.state.camPos[1], ePos[2] - this.state.camPos[2]);
          if (camDist < closestHitDist) {
            closestHitDist = camDist;
            clickedTarget = entity;
            targetId = id;
          }
        }
      }
    };

    // A. Check Enemy Creeps (Priority 1 for farming & laning)
    if (this.mobaState.creeps) {
      for (const creep of this.mobaState.creeps) {
        if (creep.team !== this.mobaState.team && creep.hp > 0 && creep.pos) {
          testCandidate(creep, creep.id, 1.15, 1.25, 42);
        }
      }
    }

    // B. Check Enemy Champions / Bots
    if (this.mobaState.players) {
      for (const p of this.mobaState.players) {
        if (p.id !== this.net.localPlayerId && p.team !== this.mobaState.team && p.hp > 0 && p.pos) {
          testCandidate(p, p.id, 1.45, 2.0, 48);
        }
      }
    }

    // C. Check Enemy Towers
    if (this.mobaState.towers) {
      for (const t of this.mobaState.towers) {
        if (t.team !== this.mobaState.team && t.hp > 0 && t.pos) {
          testCandidate(t, t.id, 2.3, 5.5, 52);
        }
      }
    }

    // CC. Check Enemy Plants
    if (this.mobaState.plants) {
      for (const plant of this.mobaState.plants) {
        if (plant.team !== this.mobaState.team && plant.hp > 0 && plant.pos) {
          testCandidate(plant, plant.id, 1.2, 1.5, 45);
        }
      }
    }

    // D. Check Enemy Tron Base
    if (this.mobaState.trons) {
      const enemyTronTeam = this.mobaState.team === 'RED' ? 'BLACK' : 'RED';
      const enemyTron = this.mobaState.trons[enemyTronTeam];
      if (enemyTron && enemyTron.hp > 0 && enemyTron.pos) {
        testCandidate(enemyTron, `tron_${enemyTronTeam.toLowerCase()}`, 3.6, 4.0, 58);
      }
    }

    // E. Secondary Ground Proximity Fallback (Top-down RTS camera only, for clicking ground right next to unit)
    if (!clickedTarget && !isFirstPerson) {
      const groundIntersect = this.mobaIntersectGroundPlane(ray);
      if (groundIntersect) {
        if (this.mobaState.creeps) {
          for (const creep of this.mobaState.creeps) {
            if (creep.team !== this.mobaState.team && creep.hp > 0 && creep.pos) {
              const dx = creep.pos[0] - groundIntersect[0];
              const dz = creep.pos[2] - groundIntersect[2];
              if (dx * dx + dz * dz < 2.2) {
                clickedTarget = creep;
                targetId = creep.id;
                break;
              }
            }
          }
        }
        if (!clickedTarget && this.mobaState.players) {
          for (const p of this.mobaState.players) {
            if (p.id !== this.net.localPlayerId && p.team !== this.mobaState.team && p.hp > 0 && p.pos) {
              const dx = p.pos[0] - groundIntersect[0];
              const dz = p.pos[2] - groundIntersect[2];
              if (dx * dx + dz * dz < 2.8) {
                clickedTarget = p;
                targetId = p.id;
                break;
              }
            }
          }
        }
        if (!clickedTarget && this.mobaState.plants) {
          for (const plant of this.mobaState.plants) {
            if (plant.team !== this.mobaState.team && plant.hp > 0 && plant.pos) {
              const dx = plant.pos[0] - groundIntersect[0];
              const dz = plant.pos[2] - groundIntersect[2];
              if (dx * dx + dz * dz < 2.5) {
                clickedTarget = plant;
                targetId = plant.id;
                break;
              }
            }
          }
        }
      }
    }

    // Process Action (Attack Entity vs Move Ground)
    let rippleX, rippleZ;

    if (clickedTarget) {
      // Direct Attack Order on Target Entity
      this.mobaState.targetEntity = clickedTarget;
      this.mobaState.currentTargetId = targetId;
      this.mobaState.targetPos = null; // Clear manual move coordinate so hero focuses 100% on closing distance & attacking target
      this.mobaState.isWalking = true;

      rippleX = clickedTarget.pos[0];
      rippleZ = clickedTarget.pos[2];

      // Play attack ping sound
      this.mobaPlaySound('ping');

      // Attempt immediate attack if within range
      this.mobaTriggerPlayerAttack();

      // Send attack command to server if online
      if (this.mobaState.activePartyId) {
        this.net.send('moba:action', {
          partyId: this.mobaState.activePartyId,
          action: {
            type: 'attack',
            x: clickedTarget.pos[0],
            z: clickedTarget.pos[2],
            targetId: targetId
          }
        });
      }
    } else {
      // Manual Move Order to Ground Destination
      let walkX, walkZ;
      const groundIntersect = this.mobaIntersectGroundPlane(ray);

      if (isFirstPerson) {
        // In First-Person mode, avoid shooting waypoints 50-200m away due to shallow grazing angle!
        if (groundIntersect) {
          const gdx = groundIntersect[0] - playerPos[0];
          const gdz = groundIntersect[2] - playerPos[2];
          const gDist = Math.hypot(gdx, gdz);
          if (gDist > 18.0) {
            const scale = 18.0 / gDist;
            walkX = playerPos[0] + gdx * scale;
            walkZ = playerPos[2] + gdz * scale;
          } else {
            walkX = groundIntersect[0];
            walkZ = groundIntersect[2];
          }
        } else {
          // Clicked at or slightly above horizon in First-Person: walk 15m in that forward direction
          const dirLen2D = Math.hypot(ray.dir[0], ray.dir[2]);
          if (dirLen2D > 1e-4) {
            walkX = playerPos[0] + (ray.dir[0] / dirLen2D) * 15.0;
            walkZ = playerPos[2] + (ray.dir[2] / dirLen2D) * 15.0;
          } else {
            walkX = playerPos[0];
            walkZ = playerPos[2];
          }
        }
      } else {
        // Standard RTS top-down ground click
        if (!groundIntersect) return;
        walkX = groundIntersect[0];
        walkZ = groundIntersect[2];
      }

      this.mobaState.targetEntity = null;
      this.mobaState.currentTargetId = null;
      this.mobaState.targetPos = [walkX, 0, walkZ];
      this.mobaState.isWalking = true;

      rippleX = walkX;
      rippleZ = walkZ;

      if (this.speechAnnouncer) {
        this.speechAnnouncer.notifyPlayerMove();
      }

      this.mobaPlaySound('ping');

      if (this.mobaState.activePartyId) {
        this.net.send('moba:action', {
          partyId: this.mobaState.activePartyId,
          action: {
            type: 'move',
            x: walkX,
            z: walkZ,
            targetId: null
          }
        });
      }
    }

    // Draw fading green (move) or red (attack) click ripple
    if (!this.mobaState.clickRipples) this.mobaState.clickRipples = [];
    this.mobaState.clickRipples.push({
      x: rippleX,
      z: rippleZ,
      timer: 0.5,
      color: clickedTarget ? [1.0, 0.15, 0.15] : [0.15, 0.95, 0.25]
    });
  }


  updateMobaAdvancedMagic(dt) {
    if (!this.mobaState || !this.mobaState.playing) return;

    // 1. Sky Meteors / Fireballs from the sky (e.g. Erika's Celestial Fireball, Bot's Orbital Bombardment)
    if (this.mobaState.skyMeteors && this.mobaState.skyMeteors.length > 0) {
      this.mobaState.skyMeteors = this.mobaState.skyMeteors.filter(m => {
        m.y -= m.speed * dt;
        if (m.y <= 0.3) {
          // Impact ground!
          if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
          this.mobaState.vfxBursts.push({
            type: 'fireExplosion',
            x: m.x,
            y: 0.2,
            z: m.z,
            radius: m.radius || 5.5,
            timer: 0.75,
            maxTimer: 0.75,
            color: m.color || [1.0, 0.4, 0.05],
            isMagic: true
          });
          const meteorAttacker = m.attacker || (m.isPlayer ? 'player' : 'bot');
          this.mobaDamageInRadius([m.x, 0, m.z], m.radius || 5.5, m.damage || 350, m.heroTeam, true, true, m.statusEffect, m.stunDuration, meteorAttacker);
          this.triggerMobaScreenShake(0.7);
          this.mobaPlaySound('explosion');
          this.showMobaAlert(m.alert || "☄️ SKY FIREBALL CRASHED!");
          return false;
        }
        return true;
      });
    }

    // 2. Proximity Mines (e.g. Bot / Steelborn's Deploy Boom)
    if (this.mobaState.mines && this.mobaState.mines.length > 0) {
      this.mobaState.mines = this.mobaState.mines.filter(mine => {
        mine.armTimer -= dt;
        mine.timer -= dt;

        if (mine.armTimer <= 0) {
          let triggered = false;

          // Check enemy bots/players
          if (this.mobaState.players) {
            for (let p of this.mobaState.players) {
              if (p.team !== mine.team && p.hp > 0 && p.pos) {
                if (Math.hypot(p.pos[0] - mine.x, p.pos[2] - mine.z) <= (mine.triggerRadius || 2.8)) {
                  triggered = true;
                  break;
                }
              }
            }
          }

          // Check enemy creeps
          if (!triggered && this.mobaState.creeps) {
            for (let c of this.mobaState.creeps) {
              if (c.team !== mine.team && c.hp > 0 && c.pos) {
                if (Math.hypot(c.pos[0] - mine.x, c.pos[2] - mine.z) <= (mine.triggerRadius || 2.8)) {
                  triggered = true;
                  break;
                }
              }
            }
          }

          // Check player if on opposing team
          if (!triggered && this.mobaState.team !== mine.team && this.mobaState.heroStats.hp > 0) {
            if (Math.hypot(this.mobaState.currentPos[0] - mine.x, this.mobaState.currentPos[2] - mine.z) <= (mine.triggerRadius || 2.8)) {
              triggered = true;
            }
          }

          if (triggered || mine.timer <= 0) {
            if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
            this.mobaState.vfxBursts.push({
              type: 'fireExplosion',
              x: mine.x,
              y: 0.2,
              z: mine.z,
              radius: mine.blastRadius || 4.8,
              timer: 0.6,
              maxTimer: 0.6,
              color: [1.0, 0.7, 0.1],
              isMagic: true
            });
            const mineAttacker = mine.attacker || (mine.isPlayer ? 'player' : 'bot');
            this.mobaDamageInRadius([mine.x, 0, mine.z], mine.blastRadius || 4.8, mine.damage || 195, mine.team, true, true, null, 0, mineAttacker);
            this.triggerMobaScreenShake(0.5);
            this.mobaPlaySound('explosion');
            this.showMobaAlert("💥 PROXIMITY BOOM DETONATED! -195");
            return false;
          }
        }
        return true;
      });
    }

    // 3. Clones / Illusions (e.g. Skeletonz's Shadow Clones, Woman Mobile's Decoy)
    if (this.mobaState.clones && this.mobaState.clones.length > 0) {
      this.mobaState.clones = this.mobaState.clones.filter(clone => {
        clone.duration -= dt;
        clone.attackTimer = (clone.attackTimer || 0) - dt;

        if (clone.duration <= 0 || clone.hp <= 0) {
          if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
          this.mobaState.vfxBursts.push({
            type: 'cloneBurst',
            x: clone.pos[0],
            z: clone.pos[2],
            radius: 2.5,
            timer: 0.5,
            maxTimer: 0.5,
            color: [0.65, 0.25, 0.95]
          });
          return false;
        }

        // Target nearest hostile unit within 12m
        let closestTarget = null;
        let closestDist = 12.0;

        // Check creeps
        if (this.mobaState.creeps) {
          for (let c of this.mobaState.creeps) {
            if (c.team !== clone.team && c.hp > 0 && c.pos) {
              const d = Math.hypot(c.pos[0] - clone.pos[0], c.pos[2] - clone.pos[2]);
              if (d < closestDist) {
                closestDist = d;
                closestTarget = c;
              }
            }
          }
        }

        // Check enemy bots/players
        if (this.mobaState.players) {
          for (let p of this.mobaState.players) {
            if (p.team !== clone.team && p.hp > 0 && p.pos) {
              const d = Math.hypot(p.pos[0] - clone.pos[0], p.pos[2] - clone.pos[2]);
              if (d < closestDist) {
                closestDist = d;
                closestTarget = p;
              }
            }
          }
        }

        if (closestTarget) {
          const dx = closestTarget.pos[0] - clone.pos[0];
          const dz = closestTarget.pos[2] - clone.pos[2];
          const dist = Math.hypot(dx, dz);
          clone.yaw = Math.atan2(dx, dz);

          if (dist > 2.0) {
            const move = Math.min(dist, (clone.speed || 5.5) * dt);
            clone.pos[0] += (dx / dist) * move;
            clone.pos[2] += (dz / dist) * move;
            this.resolveMobaCollision(clone.pos, 0.6);
          } else if (clone.attackTimer <= 0) {
            clone.attackTimer = 0.85;
            this.applyMobaDamage(closestTarget, clone.damage || 35, clone.team, false, false, null, 0, clone);
            this.mobaPlaySound('hit');
          }
        }
        return true;
      });
    }

    // 4. Custom Plants & Herbs (Erika's Poisonous Plants and Luminous Herbs)
    if (this.mobaState.plants && this.mobaState.plants.length > 0) {
      this.mobaState.plants = this.mobaState.plants.filter(plant => {
        plant.timer -= dt;

        if (plant.timer <= 0 || plant.hp <= 0) {
          if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
          this.mobaState.vfxBursts.push({
            type: 'plantBurst',
            x: plant.pos[0],
            z: plant.pos[2],
            radius: 3.5,
            timer: 0.5,
            maxTimer: 0.5,
            color: plant.type === 'poisonous' ? [0.2, 0.8, 0.3] : [0.3, 0.9, 0.9]
          });
          return false;
        }

        plant.effectTick = (plant.effectTick || 0) + dt;
        const isTick = plant.effectTick >= 1.0;
        if (isTick) plant.effectTick = 0.0;

        const radius = plant.radius || 5.0;

        if (plant.type === 'poisonous') {
          // Slows and poisons enemy units in range
          if (this.mobaState.players) {
            this.mobaState.players.forEach(p => {
              if (p.team !== plant.team && p.hp > 0 && p.pos) {
                const dist = Math.hypot(p.pos[0] - plant.pos[0], p.pos[2] - plant.pos[2]);
                if (dist <= radius) {
                  p.slowTimer = 2.0;
                  if (isTick) {
                    this.applyMobaDamage(p, 18, plant.team, true, false, null, 0, 'poisonous_plant');
                    this.addMobaCombatText(p.pos[0], 2.2, p.pos[2], "🤢 DISEASE!", "#a3e635");
                  }
                }
              }
            });
          }

          if (this.mobaState.creeps) {
            this.mobaState.creeps.forEach(c => {
              if (c.team !== plant.team && c.hp > 0 && c.pos) {
                const dist = Math.hypot(c.pos[0] - plant.pos[0], c.pos[2] - plant.pos[2]);
                if (dist <= radius) {
                  c.slowTimer = 2.0;
                  if (isTick) {
                    this.applyMobaDamage(c, 12, plant.team, true, false, null, 0, 'poisonous_plant');
                    this.addMobaCombatText(c.pos[0], 1.8, c.pos[2], "🤢 POISON", "#a3e635");
                  }
                }
              }
            });
          }

          if (this.mobaState.team !== plant.team && this.mobaState.heroStats.hp > 0) {
            const dist = Math.hypot(this.mobaState.currentPos[0] - plant.pos[0], this.mobaState.currentPos[2] - plant.pos[2]);
            if (dist <= radius) {
              this.mobaState.slowTimer = 2.0;
              if (isTick) {
                this.applyMobaDamage({ isPlayer: true, pos: this.mobaState.currentPos }, 18, plant.team, true, false, null, 0, 'poisonous_plant');
                this.addMobaCombatText(this.mobaState.currentPos[0], 2.2, this.mobaState.currentPos[2], "🤢 DISEASE!", "#a3e635");
              }
            }
          }
        } else if (plant.type === 'luminous') {
          // Heals friendly characters in range
          if (isTick) {
            if (this.mobaState.players) {
              this.mobaState.players.forEach(p => {
                if (p.team === plant.team && p.hp > 0 && p.pos && p.hp < p.maxHp) {
                  const dist = Math.hypot(p.pos[0] - plant.pos[0], p.pos[2] - plant.pos[2]);
                  if (dist <= radius) {
                    p.hp = Math.min(p.maxHp, p.hp + 25);
                    this.addMobaCombatText(p.pos[0], 2.4, p.pos[2], "+25 💚", "#4ade80");
                    if (this.spawnMobaGpuParticles) {
                      this.spawnMobaGpuParticles(p.pos[0], 0.8, p.pos[2], 5, [0.3, 0.9, 0.5, 0.8], 1.2, 5.0, 0.3);
                    }
                  }
                }
              });
            }

            if (this.mobaState.creeps) {
              this.mobaState.creeps.forEach(c => {
                if (c.team === plant.team && c.hp > 0 && c.pos && c.hp < c.maxHp) {
                  const dist = Math.hypot(c.pos[0] - plant.pos[0], c.pos[2] - plant.pos[2]);
                  if (dist <= radius) {
                    c.hp = Math.min(c.maxHp, c.hp + 15);
                    this.addMobaCombatText(c.pos[0], 1.8, c.pos[2], "+15 💚", "#4ade80");
                  }
                }
              });
            }

            if (this.mobaState.team === plant.team && this.mobaState.heroStats.hp > 0 && this.mobaState.heroStats.hp < this.mobaState.heroStats.maxHp) {
              const dist = Math.hypot(this.mobaState.currentPos[0] - plant.pos[0], this.mobaState.currentPos[2] - plant.pos[2]);
              if (dist <= radius) {
                const stats = this.mobaState.heroStats;
                stats.hp = Math.min(stats.maxHp, stats.hp + 25);
                this.addMobaCombatText(this.mobaState.currentPos[0], 2.4, this.mobaState.currentPos[2], "+25 💚", "#4ade80");
                if (this.spawnMobaGpuParticles) {
                  this.spawnMobaGpuParticles(this.mobaState.currentPos[0], 0.8, this.mobaState.currentPos[2], 5, [0.3, 0.9, 0.5, 0.8], 1.2, 5.0, 0.3);
                }
              }
            }
          }
        }

        return true;
      });
    }
  }

  mobaTriggerPlayerAttack() {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;
    if (this.mobaState.heroStats.hp <= 0) return;

    // Check attack cooldown
    if (this.mobaState.attackTimer > 0) return;

    let target = this.mobaState.targetEntity;
    const stats = this.mobaState.heroStats;

    // If current target is invalid or dead, try to auto-acquire
    if (!target || target.hp <= 0) {
      target = this.mobaAutoAcquireTarget();
      this.mobaState.targetEntity = target;
    }

    if (!target) return;

    const tPos = target.pos;
    if (!tPos) return;

    const dx = tPos[0] - this.mobaState.currentPos[0];
    const dz = tPos[2] - this.mobaState.currentPos[2];
    const dist = Math.hypot(dx, dz);
    const targetRad = this.getMobaTargetRadius(target);

    if (dist <= stats.attackRange + targetRad) {
      // In range: perform attack!
      this.mobaState.attackTimer = stats.attackCooldown || 0.85;
      this.mobaState.lastAttackTime = performance.now();
      this.mobaState.currentYaw = Math.atan2(dx, dz);
      if (this.speechAnnouncer) {
        this.speechAnnouncer.triggerActionVoice('attack');
      }

      const isRanged = stats.attackRange > 3.0;
      if (isRanged) {
        if (!this.mobaState.projectiles) this.mobaState.projectiles = [];
        this.mobaState.projectiles.push({
          x: this.mobaState.currentPos[0],
          y: 1.2,
          z: this.mobaState.currentPos[2],
          targetEntity: target,
          speed: 18.0,
          damage: stats.damage || 55,
          color: this.mobaState.team === 'RED' ? [1.0, 0.4, 0.1] : [0.2, 0.6, 1.0],
          attackerTeam: this.mobaState.team,
          isPlayer: true,
          attacker: 'player'
        });
      } else {
        this.applyMobaDamage(target, stats.damage || 55, this.mobaState.team, false, false, null, 0, 'player');
      }
    } else {
      // Step closer to attack target
      this.mobaState.targetPos = [tPos[0], 0, tPos[2]];
      this.mobaState.isWalking = true;
      if (this.speechAnnouncer) {
        this.speechAnnouncer.notifyPlayerMove();
      }
    }
  }

  mobaAutoAcquireTarget() {
    if (!this.mobaState) return null;
    const isMobile = this.isMobileDevice();
    const zoom = this.mobaState.zoomLevel !== undefined ? this.mobaState.zoomLevel : (isMobile ? 18.5 : 16.5);
    const isFirstPerson = zoom <= 3.5;

    // In first-person mode, do not auto-snap hero orientation if player is actively rotating or rotated recently
    if (isFirstPerson) {
      if (this._mobaTouchState && (this._mobaTouchState.hasRotated || this._mobaTouchState.active)) {
        return null;
      }
      if (this._mobaMouseState && (this._mobaMouseState.hasDragged || this._mobaMouseState.isDown)) {
        return null;
      }
      if (this._mobaLastManualRotateTime && (Date.now() - this._mobaLastManualRotateTime < 1000)) {
        return null;
      }
    }

    const isInForwardVision = (pos) => {
      if (!isFirstPerson) return true;
      const dx = pos[0] - this.mobaState.currentPos[0];
      const dz = pos[2] - this.mobaState.currentPos[2];
      const toAngle = Math.atan2(dx, dz);
      let diff = Math.abs(toAngle - (this.mobaState.currentYaw || 0));
      while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
      return diff < Math.PI * 0.45; // ~81 degrees forward vision arc
    };

    let closest = null;
    let minDist = (this.mobaState.heroStats.attackRange || 6.0) + 4.0;

    // Check enemy creeps
    if (this.mobaState.creeps) {
      this.mobaState.creeps.forEach(c => {
        if (c.team !== this.mobaState.team && c.hp > 0 && c.pos) {
          const d = Math.hypot(c.pos[0] - this.mobaState.currentPos[0], c.pos[2] - this.mobaState.currentPos[2]);
          if (d < minDist && isInForwardVision(c.pos)) {
            minDist = d;
            closest = c;
          }
        }
      });
    }

    // Check enemy champions
    if (this.mobaState.players) {
      this.mobaState.players.forEach(p => {
        if (p.team !== this.mobaState.team && p.hp > 0 && p.pos) {
          const d = Math.hypot(p.pos[0] - this.mobaState.currentPos[0], p.pos[2] - this.mobaState.currentPos[2]);
          if (d < minDist && isInForwardVision(p.pos)) {
            minDist = d;
            closest = p;
          }
        }
      });
    }

    // Check enemy towers
    if (this.mobaState.towers) {
      this.mobaState.towers.forEach(t => {
        if (t.team !== this.mobaState.team && t.hp > 0 && t.pos) {
          const d = Math.hypot(t.pos[0] - this.mobaState.currentPos[0], t.pos[2] - this.mobaState.currentPos[2]);
          if (d < minDist && isInForwardVision(t.pos)) {
            minDist = d;
            closest = t;
          }
        }
      });
    }

    // Check enemy plants
    if (this.mobaState.plants) {
      this.mobaState.plants.forEach(plant => {
        if (plant.team !== this.mobaState.team && plant.hp > 0 && plant.pos) {
          const d = Math.hypot(plant.pos[0] - this.mobaState.currentPos[0], plant.pos[2] - this.mobaState.currentPos[2]);
          if (d < minDist && isInForwardVision(plant.pos)) {
            minDist = d;
            closest = plant;
          }
        }
      });
    }

    // Check enemy Tron
    const enemyTronTeam = this.mobaState.team === 'RED' ? 'BLACK' : 'RED';
    const enemyTron = this.mobaState.trons && this.mobaState.trons[enemyTronTeam];
    if (enemyTron && enemyTron.hp > 0 && enemyTron.pos) {
      const d = Math.hypot(enemyTron.pos[0] - this.mobaState.currentPos[0], enemyTron.pos[2] - this.mobaState.currentPos[2]);
      if (d < minDist && isInForwardVision(enemyTron.pos)) {
        closest = enemyTron;
      }
    }

    return closest;
  }

  applyMobaDamage(target, amount, attackerTeam, isSpell = false, isCrit = false, statusType = null, statusDuration = 0, attackerEntity = null) {
    if (!target || !this.mobaState) return;

    const isPlayerAttacker = (attackerEntity === 'player' || (attackerEntity && attackerEntity.isPlayer) || attackerEntity === this.mobaState);
    const isPlayerKill = this.isHeroAlive() && isPlayerAttacker;

    // Dev Hack: God Mode check
    const isPlayerTarget = (target.isPlayer || target === this.mobaState);
    if (isPlayerTarget && this._mobaGodMode) {
      this.addMobaCombatText(target.pos ? target.pos[0] : this.mobaState.currentPos[0], 2.8, target.pos ? target.pos[2] : this.mobaState.currentPos[2], "🛡️ IMMUNE", "#f59e0b");
      return;
    }

    let targetPos = target.pos || this.mobaState.currentPos;
    let finalDmg = Math.round(amount * (isCrit ? 1.6 : 1.0));

    // Dev Hack: One-Shot check
    if (attackerTeam === this.mobaState.team && !isPlayerTarget && this._mobaOneShot) {
      finalDmg = 9999;
    }

    // Scale damage to half if target is inactive (left tab / minimized)
    const isTargetInactive = isPlayerTarget ? this.mobaState.inactive : target.inactive;
    if (isTargetInactive) {
      finalDmg = Math.round(finalDmg * 0.5);
    }

    // Global magic damage reduction: tune spell damage down by ~25%
    if (isSpell) {
      finalDmg = Math.round(finalDmg * 0.75);
    }

    // Safety check: On level 1 / full energy hero, no single attack or spell can one-shot kill a full health player
    if ((target.isPlayer || target === this.mobaState) && this.mobaState.heroStats) {
      const stats = this.mobaState.heroStats;
      const totalEffectiveHp = (stats.hp || 0) + (stats.shield || 0);
      const isFullHealth = totalEffectiveHp >= (stats.maxHp || 500) * 0.95;
      if (isFullHealth) {
        // Cap single-hit damage so the player always retains at least 25% of their max HP
        const maxAllowedDamage = Math.max(1, Math.floor((stats.maxHp || 500) * 0.75));
        if (finalDmg >= maxAllowedDamage) {
          finalDmg = maxAllowedDamage;
        }
      }
    }

    // Status effect application
    if (statusType === 'stun' && statusDuration > 0) {
      if (target.isPlayer || target === this.mobaState) {
        this.mobaState.stunnedTimer = Math.max(this.mobaState.stunnedTimer || 0, statusDuration);
        this.addMobaCombatText(targetPos[0], 2.8, targetPos[2], "❄️ STUNNED!", "#38bdf8");
      } else {
        target.stunnedTimer = Math.max(target.stunnedTimer || 0, statusDuration);
        this.addMobaCombatText(targetPos[0], 2.4, targetPos[2], "❄️ STUNNED!", "#38bdf8");
      }
    } else if (statusType === 'root' && statusDuration > 0) {
      if (target.isPlayer || target === this.mobaState) {
        this.mobaState.rootedTimer = Math.max(this.mobaState.rootedTimer || 0, statusDuration);
        this.addMobaCombatText(targetPos[0], 2.8, targetPos[2], "🌿 ROOTED!", "#4ade80");
      } else {
        target.rootedTimer = Math.max(target.rootedTimer || 0, statusDuration);
        this.addMobaCombatText(targetPos[0], 2.4, targetPos[2], "🌿 ROOTED!", "#4ade80");
      }
    }

    // Towers custom logic: Magic immunity & physical damage resistance (armor)
    const isTower = (target.id && typeof target.id === 'string' && target.id.includes('tower'));
    if (isTower) {
      if (isSpell) {
        this.addMobaCombatText(targetPos[0], 2.2, targetPos[2], "IMMUNE", "#38bdf8");
        return;
      }
      // Apply 50% damage reduction for stronger armor resistance
      finalDmg = Math.round(finalDmg * 0.5);
    }

    // Plants custom logic: only take 1 damage from basic attacks and are immune to spells!
    if (target.isPlant) {
      if (isSpell) {
        this.addMobaCombatText(targetPos[0], 2.2, targetPos[2], "IMMUNE", "#38bdf8");
        return;
      }
      finalDmg = 1;
    }

    // Sound and visual impact
    this.mobaPlaySound('hit');
    if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
    this.mobaState.vfxBursts.push({
      x: targetPos[0],
      z: targetPos[2],
      radius: isSpell ? 1.6 : 0.42,
      timer: isSpell ? 0.38 : 0.18,
      maxTimer: isSpell ? 0.38 : 0.18,
      isSpell: Boolean(isSpell),
      color: isSpell ? [1.0, 0.4, 0.1] : [1.0, 0.85, 0.7]
    });

    // Cheap CPU forced GPU particle emission
    if (this.spawnMobaGpuParticles) {
      if (isSpell) {
        this.spawnMobaGpuParticles(targetPos[0], 0.9, targetPos[2], 28, [1.0, 0.5, 0.15, 0.9], 3.0, 14.0, 0.6);
      } else {
        // Less effect for normal attack: just 4 small subtle sparks
        this.spawnMobaGpuParticles(targetPos[0], 0.7, targetPos[2], 4, [1.0, 0.9, 0.7, 0.65], 1.4, 7.0, 0.25);
      }
    }

    // 1. Damage to Local Player
    if (target.isPlayer || target === this.mobaState) {
      const stats = this.mobaState.heroStats;
      if (stats.shield && stats.shield > 0) {
        const absorb = Math.min(stats.shield, finalDmg);
        stats.shield -= absorb;
        finalDmg -= absorb;
        this.addMobaCombatText(targetPos[0], 2.2, targetPos[2], `ABSORB ${absorb}`, '#38bdf8', true, false);
      }

      if (finalDmg > 0) {
        stats.hp = Math.max(0, stats.hp - finalDmg);
        const pDmgColor = isCrit ? '#fbbf24' : (isSpell ? '#f87171' : '#fca5a5');
        this.addMobaCombatText(targetPos[0], 2.2, targetPos[2], `-${finalDmg}`, pDmgColor, isSpell, isCrit);
        this.playMobaZombieVoice('damage', true);
        if (this.speechAnnouncer) {
          this.speechAnnouncer.triggerActionVoice('damage');
        }
      }

      if (stats.hp <= 0) {
        this.playMobaZombieVoice('dead', true);
        if (this.speechAnnouncer) {
          this.speechAnnouncer.speak("Hero fallen! Respawning at base...", { profileId: 1, introChime: false });
        }
        this._playerDeaths = (this._playerDeaths || 0) + 1;

        // Check if dead from creep or tower (+2sec penalty and shame label)
        const isCreepKill = Boolean(attackerEntity && (attackerEntity.isCreep || attackerEntity.type === 'melee' || attackerEntity.type === 'ranged' || (typeof attackerEntity.id === 'string' && attackerEntity.id.startsWith('creep_'))));
        const isTowerKill = Boolean(attackerEntity === 'tower' || (attackerEntity && (attackerEntity.isTower || (typeof attackerEntity.id === 'string' && attackerEntity.id.includes('tower')))));
        const isShamefulDeath = isCreepKill || isTowerKill;
        const shamePenalty = isShamefulDeath ? 2.0 : 0.0;

        // Base respawn 15.0s, increases by +3s per death, plus +2s shame penalty
        const respawnTime = 15.0 + Math.max(0, this._playerDeaths - 1) * 3.0 + shamePenalty;
        this._playerRespawnRemaining = respawnTime;
        this.mobaState.deathTimestamp = performance.now();
        this.mobaState.corpsePos = [...this.mobaState.currentPos];
        this.mobaState.corpseYaw = this.mobaState.currentYaw || this.mobaState.rotation || 0;
        this.spawnCorpseRavens(this.mobaState.corpsePos, 'player');
        this.mobaState.targetPos = null;
        this.mobaState.targetEntity = null;
        this.mobaState.currentTargetId = null;
        if (this.mobaState.kills && this.mobaState.kills[attackerTeam] !== undefined) {
          this.mobaState.kills[attackerTeam]++;
        }

        // Show the respawn overlay instantly with death penalty detail
        const respOverlay = document.getElementById('moba-respawn-overlay');
        if (respOverlay) {
          respOverlay.classList.remove('hidden');
        }
        const respCountdown = document.getElementById('moba-respawn-countdown');
        if (respCountdown) {
          respCountdown.textContent = `${respawnTime.toFixed(1)}s`;
        }

        // Shame badge label update
        const shameBadge = document.getElementById('moba-shame-badge');
        const shameText = document.getElementById('moba-shame-badge-text');
        if (shameBadge) {
          if (isShamefulDeath) {
            shameBadge.classList.remove('hidden');
            shameBadge.classList.add('flex');
            if (shameText) {
              const killerName = isTowerKill ? 'ENEMY TOWER' : 'CREEP MINION';
              shameText.textContent = `SHAME! EXECUTED BY ${killerName}! (+2s PENALTY)`;
            }
          } else {
            shameBadge.classList.add('hidden');
            shameBadge.classList.remove('flex');
          }
        }

        const respPenalty = document.getElementById('moba-respawn-penalty-text');
        if (respPenalty) {
          if (isShamefulDeath) {
            const killerName = isTowerKill ? 'Tower' : 'Creep';
            respPenalty.textContent = `+3s per death & +2s SHAME penalty applied (${killerName} kill • Death #${this._playerDeaths} • ${respawnTime.toFixed(0)}s total)`;
          } else {
            respPenalty.textContent = `+3s per death penalty applied (Death #${this._playerDeaths} • ${respawnTime.toFixed(0)}s total)`;
          }
        }

        if (isShamefulDeath) {
          const killerName = isTowerKill ? 'TOWER' : 'CREEP MINION';
          this.showMobaAlert(`🤦 SHAME! EXECUTED BY ${killerName}! +2s RESPAWN PENALTY (${respawnTime.toFixed(0)}s)`, 'text-rose-400');
          this.addMobaCombatText(targetPos[0], 3.2, targetPos[2], "🤦 SHAME! +2s PENALTY", "#ef4444");
        } else {
          this.showMobaAlert(`💀 HERO FALLEN! Respawning in ${respawnTime.toFixed(0)}s (+3s death penalty)`, 'text-rose-400');
        }
      }
      return;
    }

    // 2. Damage to Other Entities (Bots, Creeps, Towers, Tron)
    if (target.id && target.id.startsWith('tron_')) {
      const tronTeam = target.team;
      if (!this.isMobaTronVulnerable(tronTeam)) {
        const aliveCount = this.mobaState.towers ? this.mobaState.towers.filter(t => t.team === tronTeam && t.hp > 0).length : 0;
        this.addMobaCombatText(targetPos[0], 2.8, targetPos[2], "🛡️ TRON SHIELDED!", "#38bdf8", true, false);
        if (isPlayerAttacker && (!this._lastTronShieldMsg || performance.now() - this._lastTronShieldMsg > 4000)) {
          this._lastTronShieldMsg = performance.now();
          this.showMobaAlert(`🛡️ Enemy Tron is invulnerable! Destroy remaining ${aliveCount} lane towers first!`, 'text-amber-400');
          this.mobaPlaySound('back');
        }
        return;
      }

      // Backdoor protection: If vulnerable but no allied creeps near the Tron (< 18m), reduce damage by 65%
      const friendlyCreepsNearTron = this.mobaState.creeps && this.mobaState.creeps.some(c => c.team === attackerTeam && c.hp > 0 && Math.hypot(c.pos[0] - targetPos[0], c.pos[2] - targetPos[2]) < 18.0);
      if (!friendlyCreepsNearTron) {
        finalDmg = Math.max(1, Math.round(finalDmg * 0.35));
        this.addMobaCombatText(targetPos[0], 2.2, targetPos[2], "🛡️ BACKDOOR ARMOR (-65%)", "#94a3b8");
      }

      // Tron base armor reduction
      const tronArmor = target.armor || 35;
      finalDmg = Math.max(1, Math.round(finalDmg * (100 / (100 + tronArmor))));
    }

    if (target.shield && target.shield > 0) {
      const absorb = Math.min(target.shield, finalDmg);
      target.shield -= absorb;
      finalDmg -= absorb;
      this.addMobaCombatText(targetPos[0], 2.2, targetPos[2], `ABSORB ${absorb}`, '#38bdf8', true, false);
    }

    target.hp = Math.max(0, (target.hp || 0) - finalDmg);
    const entDmgColor = isCrit ? '#fbbf24' : (isSpell ? '#ef4444' : '#fca5a5');
    this.addMobaCombatText(targetPos[0], 1.8, targetPos[2], `-${finalDmg}`, entDmgColor, isSpell, isCrit);
    if (!isTower && (!target.id || !target.id.startsWith('tron_'))) {
      this.playMobaZombieVoice('damage', false);
    }

    if (target.hp <= 0) {
      if (target.isPlant) {
        if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
        this.mobaState.vfxBursts.push({
          type: 'plantBurst',
          x: target.pos[0],
          z: target.pos[2],
          radius: 3.5,
          timer: 0.5,
          maxTimer: 0.5,
          color: target.type === 'poisonous' ? [0.2, 0.8, 0.3] : [0.3, 0.9, 0.9]
        });
        this.addMobaCombatText(targetPos[0], 2.4, targetPos[2], "🥀 DESTROYED!", "#94a3b8");
        this.mobaPlaySound('confirm');
      }

      if (!isTower && (!target.id || !target.id.startsWith('tron_')) && !target.isPlant) {
        this.playMobaZombieVoice('dead', false);
      }
      // Bot champion kill
      if (target.isBot) {
        target.deathTimestamp = performance.now();
        target.corpsePos = [...target.pos];
        target.corpseYaw = target.yaw || 0;
        this.spawnCorpseRavens(target.corpsePos, target.id || 'bot');

        if (this.mobaState.kills && this.mobaState.kills[attackerTeam] !== undefined) {
          this.mobaState.kills[attackerTeam]++;
        }
        if (attackerTeam === this.mobaState.team) {
          if (isPlayerKill) {
            this.mobaState.gold = (this.mobaState.gold || 0) + 120;
            this.showMobaAlert(`⚔️ ENEMY CHAMPION SLAIN! +120 GOLD`, 'text-emerald-400');
            this.addMobaCombatText(targetPos[0], 2.4, targetPos[2], `+120 🪙`, '#fbbf24');
          } else {
            // Friendly kill (ally minion/bot/tower killed enemy) -> No gold for hero
            this.showMobaAlert(`⚔️ ALLY SLAIN ENEMY ${target.name || 'CHAMPION'}!`, 'text-emerald-400');
          }
          if (this.speechAnnouncer) {
            this.speechAnnouncer.triggerActionVoice('kill');
          }
        } else {
          this.showMobaAlert(`💀 ALLY ${target.name} HAS FALLEN!`, 'text-rose-400');
        }

        // Reward bot attacker with gold
        if (attackerEntity && attackerEntity.isBot) {
          attackerEntity.gold = (attackerEntity.gold || 0) + 120;
          this.addMobaCombatText(attackerEntity.pos ? attackerEntity.pos[0] : targetPos[0], 2.4, attackerEntity.pos ? attackerEntity.pos[2] : targetPos[2], `+120 🪙`, '#fbbf24');
        }

        // Bot respawn with +3s per death penalty (+2s if creep or tower shame death)
        const isBotCreepDeath = Boolean(attackerEntity && (attackerEntity.isCreep || attackerEntity.type === 'melee' || attackerEntity.type === 'ranged' || (typeof attackerEntity.id === 'string' && attackerEntity.id.startsWith('creep_'))));
        const isBotTowerDeath = Boolean(attackerEntity === 'tower' || (attackerEntity && (attackerEntity.isTower || (typeof attackerEntity.id === 'string' && attackerEntity.id.includes('tower')))));
        const isBotShameDeath = isBotCreepDeath || isBotTowerDeath;
        const botShamePenalty = isBotShameDeath ? 2000 : 0;

        target.deaths = (target.deaths || 0) + 1;
        const botRespawnDelay = 8000 + (target.deaths * 3000) + botShamePenalty;
        if (isBotShameDeath) {
          const killerName = isBotTowerDeath ? 'TOWER' : 'CREEP';
          this.addMobaCombatText(targetPos[0], 2.8, targetPos[2], `🤦 SHAME! +2s PENALTY`, '#ef4444');
          this.showMobaAlert(`🤦 SHAME! ${target.name} executed by ${killerName}! (+2s respawn penalty)`, 'text-orange-400');
        }
        setTimeout(() => {
          if (target && this.mobaState && this.mobaState.playing) {
            this.scatterCorpseRavens(target.id || 'bot');
            target.deathTimestamp = null;
            target.corpsePos = null;
            target.hp = target.maxHp;
            target.mp = target.maxMp || 400;
            target.shield = 0;
            target.shieldTimer = 0;
            target.invisibilityTimer = 0;
            target.stunnedTimer = 0;
            target.rootedTimer = 0;
            target.isRetreating = false;
            target.waypointIndex = 1;
            target.spellsCooldown = [0, 0, 0, 0];
            const botOffset = (target.id.charCodeAt(target.id.length - 1) % 3 - 1) * 2.5;
            const bBase = target.team === 'RED' ? [-46.5 + botOffset, 0, -46.5 - botOffset] : [46.5 - botOffset, 0, 46.5 + botOffset];
            target.pos = [...bBase];
          }
        }, botRespawnDelay);
      }

      // Creep kill
      if (target.type === 'melee' || (target.id && target.id.startsWith('creep_'))) {
        if (attackerTeam === this.mobaState.team && isPlayerKill) {
          this.mobaState.gold = (this.mobaState.gold || 0) + 24;
          this.addMobaCombatText(targetPos[0], 2.4, targetPos[2], `+24 🪙`, '#fbbf24');
        } else if (attackerEntity && attackerEntity.isBot) {
          attackerEntity.gold = (attackerEntity.gold || 0) + 24;
          this.addMobaCombatText(targetPos[0], 2.0, targetPos[2], `+24 🪙`, '#fbbf24');
        }
      }

      // Tower destruction -> Empower creeps on the same road by +30% size and power
      if (target.range && (target.id && target.id.includes('tower'))) {
        const destroyedLane = target.lane || 'mid';
        if (!this.mobaState.laneCreepBuffs) {
          this.mobaState.laneCreepBuffs = {
            RED: { top: 1.0, mid: 1.0, bot: 1.0 },
            BLACK: { top: 1.0, mid: 1.0, bot: 1.0 }
          };
        }
        if (this.mobaState.laneCreepBuffs[attackerTeam]) {
          const prevBuff = this.mobaState.laneCreepBuffs[attackerTeam][destroyedLane] || 1.0;
          this.mobaState.laneCreepBuffs[attackerTeam][destroyedLane] = prevBuff * 1.30;
        }

        // Immediately empower all alive creeps of attackerTeam on this road
        if (this.mobaState.creeps) {
          this.mobaState.creeps.forEach(c => {
            if (c.team === attackerTeam && c.lane === destroyedLane && c.hp > 0) {
              c.scaleMultiplier = (c.scaleMultiplier || 1.0) * 1.30;
              const bonusHp = Math.round(c.maxHp * 0.30);
              c.maxHp += bonusHp;
              c.hp += bonusHp;
              c.damage = Math.round((c.damage || 22) * 1.30);
              c.isBuffed = true;

              if (!this.mobaState.vfxBursts) this.mobaState.vfxBursts = [];
              this.mobaState.vfxBursts.push({
                x: c.pos[0],
                z: c.pos[2],
                radius: 2.0,
                color: attackerTeam === 'RED' ? [1.0, 0.45, 0.1] : [0.2, 0.65, 1.0]
              });
            }
          });
        }

        // Reward bot attacker with gold on tower destruction
        if (attackerEntity && attackerEntity.isBot) {
          attackerEntity.gold = (attackerEntity.gold || 0) + 180;
          this.addMobaCombatText(targetPos[0], 2.4, targetPos[2], `+180 🪙`, '#fbbf24');
        }

        const laneName = destroyedLane.toUpperCase();
        if (attackerTeam === this.mobaState.team) {
          if (isPlayerKill) {
            this.mobaState.gold = (this.mobaState.gold || 0) + 180;
            this.showMobaAlert(`🏰 ENEMY ${laneName} TOWER DESTROYED BY YOU! Our ${laneName} creeps empowered +30% size & power! +180 GOLD`, 'text-emerald-400');
            this.addMobaCombatText(targetPos[0], 2.5, targetPos[2], `+180 🪙`, '#fbbf24');
          } else {
            // Friendly kill (creeps/bots killed tower) -> No gold for hero
            this.showMobaAlert(`🏰 ENEMY ${laneName} TOWER DESTROYED! Our ${laneName} creeps empowered +30% size & power!`, 'text-emerald-400');
          }
          this.mobaPlaySound('confirm');
        } else {
          this.showMobaAlert(`🏰 OUR ${laneName} TOWER HAS FALLEN! Enemy ${laneName} creeps empowered +30% size & power!`, 'text-rose-400');
        }
      }

      // Tron destruction -> Victory / Defeat!
      if (target.id && target.id.startsWith('tron_')) {
        this.mobaState.winner = attackerTeam;
        const isVictory = attackerTeam === this.mobaState.team;
        if (this.speechAnnouncer) {
          this.speechAnnouncer.speak(isVictory ? "Victory is yours! Flawless triumph in the arena!" : "Defeat! Your Tron has fallen.", { profileId: 2, introChime: false });
        }
        this.showMobaAlert(isVictory ? '🏆 VICTORY! ENEMY TRON DESTROYED!' : '💀 DEFEAT! OUR TRON WAS OBLITERATED!');

        // Show game over modal
        const gameOverModal = document.getElementById('moba-gameover-modal');
        const gameOverTitle = document.getElementById('moba-gameover-title');
        const gameOverSubtitle = document.getElementById('moba-gameover-subtitle');
        if (gameOverModal) {
          gameOverModal.classList.remove('hidden');
          gameOverModal.style.display = 'flex';
        }
        if (gameOverTitle) {
          gameOverTitle.textContent = isVictory ? 'VICTORY' : 'DEFEAT';
          gameOverTitle.className = isVictory ? 'text-4xl font-black text-emerald-400 mb-2 tracking-widest' : 'text-4xl font-black text-rose-500 mb-2 tracking-widest';
        }
        if (gameOverSubtitle) {
          gameOverSubtitle.textContent = isVictory ? 'The Forest of Hollow Blood is yours! Enemy Tron was decimated.' : 'Your Tron core has collapsed. Regroup and fight again!';
        }
      }
    }
  }

  isMobaTronVulnerable(team) {
    if (!this.mobaState || !this.mobaState.towers) return true;
    const aliveTowers = this.mobaState.towers.filter(t => t.team === team && t.hp > 0);
    // Tron is protected by defensive towers: invulnerable as long as that team has at least 1 alive lane tower
    return aliveTowers.length === 0;
  }

  mobaDamageInRadius(center, radius, damage, myTeam, isSpell = true, isCrit = false, statusType = null, statusDuration = 0, attackerEntity = null) {
    if (!this.mobaState) return;

    const actualAttacker = attackerEntity || (this._mobaCurrentBotCaster ? this._mobaCurrentBotCaster : 'player');

    // Check player
    if (this.mobaState.team !== myTeam && this.mobaState.heroStats.hp > 0) {
      const d = Math.hypot(this.mobaState.currentPos[0] - center[0], this.mobaState.currentPos[2] - center[2]);
      if (d <= radius) {
        this.applyMobaDamage({ isPlayer: true, pos: this.mobaState.currentPos }, damage, myTeam, isSpell, isCrit, statusType, statusDuration, actualAttacker);
      }
    }

    // Check bots
    if (this.mobaState.players) {
      this.mobaState.players.forEach(p => {
        if (p.team !== myTeam && p.hp > 0 && p.pos) {
          const d = Math.hypot(p.pos[0] - center[0], p.pos[2] - center[2]);
          if (d <= radius) {
            this.applyMobaDamage(p, damage, myTeam, isSpell, isCrit, statusType, statusDuration, actualAttacker);
          }
        }
      });
    }

    // Check creeps
    if (this.mobaState.creeps) {
      this.mobaState.creeps.forEach(c => {
        if (c.team !== myTeam && c.hp > 0 && c.pos) {
          const d = Math.hypot(c.pos[0] - center[0], c.pos[2] - center[2]);
          if (d <= radius) {
            this.applyMobaDamage(c, damage, myTeam, isSpell, isCrit, statusType, statusDuration, actualAttacker);
          }
        }
      });
    }

    // Check towers
    if (this.mobaState.towers) {
      this.mobaState.towers.forEach(t => {
        if (t.team !== myTeam && t.hp > 0 && t.pos) {
          const d = Math.hypot(t.pos[0] - center[0], t.pos[2] - center[2]);
          if (d <= radius) {
            this.applyMobaDamage(t, damage, myTeam, isSpell, isCrit, null, 0, actualAttacker);
          }
        }
      });
    }

    // Check Tron
    const enemyTronTeam = myTeam === 'RED' ? 'BLACK' : 'RED';
    const enemyTron = this.mobaState.trons && this.mobaState.trons[enemyTronTeam];
    if (enemyTron && enemyTron.hp > 0 && enemyTron.pos) {
      const d = Math.hypot(enemyTron.pos[0] - center[0], enemyTron.pos[2] - center[2]);
      if (d <= radius + 1.5) {
        this.applyMobaDamage(enemyTron, damage, myTeam, isSpell, isCrit, null, 0, actualAttacker);
      }
    }
  }

  addMobaCombatText(wx, wy, wz, text, color = '#f87171', isSpell = false, isCrit = false) {
    if (!this.mobaState) return;
    if (!this.mobaState.combatTexts) this.mobaState.combatTexts = [];
    const spread = (isSpell || isCrit) ? 0.35 : 0.15;
    const dur = (isSpell || isCrit) ? 0.85 : 0.50;
    this.mobaState.combatTexts.push({
      x: wx + (Math.random() - 0.5) * spread,
      y: wy + ((isSpell || isCrit) ? 0.3 : 0.12),
      z: wz + (Math.random() - 0.5) * spread,
      text: text,
      color: color,
      timer: dur,
      maxTimer: dur,
      isSpell: Boolean(isSpell),
      isCrit: Boolean(isCrit)
    });
  }

  triggerMobaScreenShake(intensity = 0.5, duration = 0.35) {
    this._mobaScreenShakeTimer = duration || 0.35;
    this._mobaScreenShakeDuration = duration || 0.35;
    this._mobaScreenShakeIntensity = intensity || 0.5;

    const canvas = this.canvas || document.getElementById('gl-canvas');
    if (canvas) {
      const px = Math.min(8, Math.round(intensity * 10));
      const offX = (Math.random() - 0.5) * px;
      const offY = (Math.random() - 0.5) * px;
      canvas.style.transform = `translate(${offX.toFixed(1)}px, ${offY.toFixed(1)}px)`;
      setTimeout(() => {
        if (canvas) canvas.style.transform = '';
      }, 45);
    }
  }

  showMobaAlert(msg, colorClass = 'text-amber-400') {
    const alertEl = document.getElementById('moba-alert');
    if (!alertEl) return;
    alertEl.textContent = msg;
    alertEl.className = `bg-black/85 border border-amber-500/60 ${colorClass} px-3.5 py-1 sm:px-4 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-black tracking-wide shadow-2xl transition-all duration-300 transform scale-100 pointer-events-auto text-center truncate max-w-full backdrop-blur-sm`;
    clearTimeout(this._mobaAlertTimer);
    this._mobaAlertTimer = setTimeout(() => {
      alertEl.className = 'bg-black/60 border border-amber-500/40 text-amber-400 px-3.5 py-1 sm:px-4 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold tracking-wide shadow-xl transition-all duration-300 transform scale-0 pointer-events-auto text-center truncate max-w-full';
    }, 2800);
  }

  mobaWorldToScreen(wx, wy, wz) {
    if (!this.viewProjMatrix || !this.canvas) return null;
    const m = this.viewProjMatrix;
    const clipX = m[0]*wx + m[4]*wy + m[8]*wz + m[12];
    const clipY = m[1]*wx + m[5]*wy + m[9]*wz + m[13];
    const clipZ = m[2]*wx + m[6]*wy + m[10]*wz + m[14];
    const clipW = m[3]*wx + m[7]*wy + m[11]*wz + m[15];

    if (clipW <= 0.05) return null; // Behind camera

    const ndcX = clipX / clipW;
    const ndcY = clipY / clipW;
    if (ndcX < -1.2 || ndcX > 1.2 || ndcY < -1.2 || ndcY > 1.2) return null;

    const canvasRect = this.canvas.getBoundingClientRect();
    const screenX = (ndcX * 0.5 + 0.5) * canvasRect.width;
    const screenY = (-ndcY * 0.5 + 0.5) * canvasRect.height;
    return [screenX, screenY];
  }
}

export function registerMobaCombat(EngineApp) {
  for (const key of Object.getOwnPropertyNames(MobaCombatExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(MobaCombatExtension.prototype, key)
      );
    }
  }
}
