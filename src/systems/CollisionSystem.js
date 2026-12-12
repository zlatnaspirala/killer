/** Continuous Swept Capsule, AABB & Sphere Collision System */


export class CollisionSystemExtension {
  segmentIntersectsAABB(p1, p2, boxPos, boxScale) {
    const halfX = boxScale[0] * 0.5;
    const halfY = boxScale[1] * 0.5;
    const halfZ = boxScale[2] * 0.5;

    const minX = boxPos[0] - halfX;
    const maxX = boxPos[0] + halfX;
    const minY = boxPos[1] - halfY;
    const maxY = boxPos[1] + halfY;
    const minZ = boxPos[2] - halfZ;
    const maxZ = boxPos[2] + halfZ;

    let tmin = 0.0;
    let tmax = 1.0;

    for (let i = 0; i < 3; i++) {
      const origin = p1[i];
      const destination = p2[i];
      const delta = destination - origin;
      const bMin = i === 0 ? minX : (i === 1 ? minY : minZ);
      const bMax = i === 0 ? maxX : (i === 1 ? maxY : maxZ);

      if (Math.abs(delta) < 1e-8) {
        if (origin < bMin || origin > bMax) return false;
      } else {
        const invD = 1.0 / delta;
        let t1 = (bMin - origin) * invD;
        let t2 = (bMax - origin) * invD;
        if (t1 > t2) {
          const tmp = t1; t1 = t2; t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return false;
      }
    }

    return true;
  }

  pointInAABB(point, boxPos, boxScale, padding = 0.0) {
    const halfX = boxScale[0] * 0.5 + padding;
    const halfY = boxScale[1] * 0.5 + padding;
    const halfZ = boxScale[2] * 0.5 + padding;

    return (
      point[0] >= boxPos[0] - halfX && point[0] <= boxPos[0] + halfX &&
      point[1] >= boxPos[1] - halfY && point[1] <= boxPos[1] + halfY &&
      point[2] >= boxPos[2] - halfZ && point[2] <= boxPos[2] + halfZ
    );
  }

  checkLineOfSight(fromPos, toPos) {
    if (!this.sceneEntities) return true;

    for (let i = 0; i < this.sceneEntities.length; i++) {
      const ent = this.sceneEntities[i];
      if (ent.trigger || ent.isLight || ent.type === "Kinematic Character" || ent.name === "Player_Character") continue;
      if (ent.layer === "Layer_Light" || ent.layer === "Layer_Trigger") continue;
      if (!ent.pos || !ent.scale) continue;
      if (ent.name && ent.name.toLowerCase().includes("ground") && ent.pos[1] < 0.0) continue;

      if (this.segmentIntersectsAABB(fromPos, toPos, ent.pos, ent.scale)) {
        return false;
      }
    }
    return true;
  }


  renderCollisionRegister() {
    const tbody = document.getElementById('collision-register-tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    this.sceneEntities.forEach((ent) => {
      const row = document.createElement('tr');
      row.id = `col-row-${ent.id}`;
      
      let typeLabel = 'AABB Box';
      if (ent.collider.includes('Sphere')) typeLabel = 'Sphere';
      else if (ent.trigger) typeLabel = 'Trigger Zone';

      row.innerHTML = `
        <td class="font-mono text-cyan-400 font-bold">#${String(ent.id).padStart(2, '0')}</td>
        <td class="font-semibold text-slate-100">${ent.name}</td>
        <td><span class="badge-col-type">${typeLabel}</span></td>
        <td class="font-mono text-slate-300">[${ent.pos.map(v => v.toFixed(1)).join(', ')}]</td>
        <td class="font-mono text-slate-400">[${ent.scale.map(v => (v*0.5).toFixed(1)).join(', ')}]</td>
        <td><span class="badge-layer">${ent.layer}</span></td>
        <td class="text-center">${ent.trigger ? '<span class="text-cyan-400 font-bold">YES</span>' : '<span class="text-slate-500">NO</span>'}</td>
        <td id="col-status-${ent.id}">
          <span class="status-pill status-clear">CLEAR</span>
        </td>
      `;

      tbody.appendChild(row);
    });
  }


  resolvePlayerCollision(pos, velocity, radius, height) {
    let isGrounded = false;
    let groundContactCount = 0;

    // 1. Level Ground Plane Collision (y = 0.0)
    if (pos[1] <= 0.0) {
      pos[1] = 0.0;
      if (velocity && velocity[1] < 0) velocity[1] = 0.0;
      isGrounded = true;
      groundContactCount++;
    }

    // Run 4 iterative relaxation passes to resolve complex multi-box corners and tight stair intersections
    for (let pass = 0; pass < 4; pass++) {
      // 2. Iterate through Scene Entities (Ground, Pillars, Jump Platforms, Physical Prop Boulders, Collectibles, Quake Brushes)
      if (this.sceneEntities) {
        for (let i = 0; i < this.sceneEntities.length; i++) {
          const ent = this.sceneEntities[i];
          if (ent.id === 0) continue; // Skip Player's own entity

          if (ent.layer === 'Layer_Ground') {
            ent.contact = (pos[1] <= 0.05);
            if (ent.contact) isGrounded = true;
            continue;
          }

          ent.contact = false;

          // Layer: Triggers and Collectibles
          if (ent.layer === 'Layer_Trigger' || ent.trigger) {
            const dx = pos[0] - ent.pos[0];
            const dy = (pos[1] + height * 0.5) - ent.pos[1];
            const dz = pos[2] - ent.pos[2];
            const scaleX = Array.isArray(ent.scale) ? (ent.scale[0] || 1.0) : (typeof ent.scale === 'number' ? ent.scale : 1.0);
            const scaleY = Array.isArray(ent.scale) ? (ent.scale[1] || 1.0) : (typeof ent.scale === 'number' ? ent.scale : 1.0);
            const scaleZ = Array.isArray(ent.scale) ? (ent.scale[2] || 1.0) : (typeof ent.scale === 'number' ? ent.scale : 1.0);
            const triggerRad = Math.max(scaleX, scaleY, scaleZ) * 0.75 + radius;
            if (Math.hypot(dx, dy, dz) <= triggerRad) {
              ent.contact = true;
            }
            continue;
          }

          // Layer: Solid Obstacles, Platforms, Walls, Statics, Props
          const isSolidObstacle = (ent.layer === 'Layer_Obstacle' || ent.layer === 'Layer_Static' || ent.layer === 'Layer_Wall' || ent.layer === 'Layer_Prop' || !ent.layer);
          if (isSolidObstacle) {
            const scaleX = Array.isArray(ent.scale) ? (ent.scale[0] || 1.0) : (typeof ent.scale === 'number' ? ent.scale : 1.0);
            const scaleY = Array.isArray(ent.scale) ? (ent.scale[1] || 1.0) : (typeof ent.scale === 'number' ? ent.scale : 1.0);
            const scaleZ = Array.isArray(ent.scale) ? (ent.scale[2] || 1.0) : (typeof ent.scale === 'number' ? ent.scale : 1.0);

            if (ent.collider && ent.collider.includes('Sphere')) {
              // Sphere Collider vs Player Capsule
              const sRadius = scaleX * 0.5 || 1.0;
              const clampY = Math.max(pos[1] + radius, Math.min(ent.pos[1], pos[1] + height - radius));
              const dx = pos[0] - ent.pos[0];
              const dy = clampY - ent.pos[1];
              const dz = pos[2] - ent.pos[2];
              const distSq = dx * dx + dy * dy + dz * dz;
              const minDist = radius + sRadius;

              if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq) || 0.0001;
                const pen = minDist - dist;
                const nx = dx / dist;
                const ny = dy / dist;
                const nz = dz / dist;

                pos[0] += nx * pen;
                pos[1] += ny * pen;
                pos[2] += nz * pen;

                if (velocity) {
                  const vDotN = velocity[0] * nx + velocity[1] * ny + velocity[2] * nz;
                  if (vDotN < 0) {
                    velocity[0] -= nx * vDotN;
                    velocity[1] -= ny * vDotN;
                    velocity[2] -= nz * vDotN;
                  }
                }
                ent.contact = true;
                if (ny > 0.5) {
                  isGrounded = true;
                  groundContactCount++;
                }
              }
            } else {
              // AABB Box Collider vs Player Capsule (Robust Minkowski Sum Solver for Big Scaled Cubes)
              const halfX = scaleX * 0.5;
              const halfY = scaleY * 0.5;
              const halfZ = scaleZ * 0.5;
              const minX = ent.pos[0] - halfX;
              const maxX = ent.pos[0] + halfX;
              const minY = ent.pos[1] - halfY;
              const maxY = ent.pos[1] + halfY;
              const minZ = ent.pos[2] - halfZ;
              const maxZ = ent.pos[2] + halfZ;

              const pMinY = pos[1];
              const pMaxY = pos[1] + height;

              // Check vertical interval overlap
              if (pMaxY > minY && pMinY < maxY) {
                // Find closest horizontal point on AABB rectangle to player center
                const cx = Math.max(minX, Math.min(pos[0], maxX));
                const cz = Math.max(minZ, Math.min(pos[2], maxZ));
                const dx = pos[0] - cx;
                const dz = pos[2] - cz;
                const distSq = dx * dx + dz * dz;

                if (distSq < radius * radius) {
                  ent.contact = true;

                  // Step-up / Landing on top of stair tread or platform
                  const stepUpMax = 0.55;
                  const isLandingOrSteppingOnTop = (pMinY >= maxY - stepUpMax) && (!velocity || velocity[1] <= 1.5);
                  if (isLandingOrSteppingOnTop) {
                    pos[1] = Math.max(pos[1], maxY);
                    if (velocity && velocity[1] < 0) velocity[1] = 0.0;
                    isGrounded = true;
                    groundContactCount++;
                  } else if (pMaxY <= minY + 0.35 && velocity && velocity[1] > 0) {
                    // Hitting ceiling / platform underside
                    pos[1] = minY - height;
                    if (velocity) velocity[1] = 0.0;
                  } else {
                    // Lateral push-out & solid barrier resolution
                    if (distSq > 0.00001) {
                      const dist = Math.sqrt(distSq);
                      const pen = radius - dist;
                      const nx = dx / dist;
                      const nz = dz / dist;

                      pos[0] += nx * pen;
                      pos[2] += nz * pen;

                      if (velocity) {
                        const vDotN = velocity[0] * nx + velocity[2] * nz;
                        if (vDotN < 0) {
                          velocity[0] -= nx * vDotN;
                          velocity[2] -= nz * vDotN;
                        }
                      }
                    } else {
                      // Deeply penetrating inside big scaled cube - project along shortest boundary axis
                      const penLeft = (pos[0] - minX) + radius;
                      const penRight = (maxX - pos[0]) + radius;
                      const penFront = (pos[2] - minZ) + radius;
                      const penBack = (maxZ - pos[2]) + radius;
                      const minPen = Math.min(penLeft, penRight, penFront, penBack);

                      if (minPen === penLeft) {
                        pos[0] = minX - radius;
                        if (velocity && velocity[0] > 0) velocity[0] = 0;
                      } else if (minPen === penRight) {
                        pos[0] = maxX + radius;
                        if (velocity && velocity[0] < 0) velocity[0] = 0;
                      } else if (minPen === penFront) {
                        pos[2] = minZ - radius;
                        if (velocity && velocity[2] > 0) velocity[2] = 0;
                      } else {
                        pos[2] = maxZ + radius;
                        if (velocity && velocity[2] < 0) velocity[2] = 0;
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }

      // 3. Iterate through Active Damageable Actors (Monoliths, Drones, Destructible Crates)
      if (this.damageActors) {
        for (let j = 0; j < this.damageActors.length; j++) {
          const actor = this.damageActors[j];
          if (!actor.alive) continue;

          const scaleX = Array.isArray(actor.scale) ? (actor.scale[0] || 1.0) : (typeof actor.scale === 'number' ? actor.scale : 1.0);
          const scaleY = Array.isArray(actor.scale) ? (actor.scale[1] || 1.0) : (typeof actor.scale === 'number' ? actor.scale : 1.0);
          const scaleZ = Array.isArray(actor.scale) ? (actor.scale[2] || 1.0) : (typeof actor.scale === 'number' ? actor.scale : 1.0);

          if (actor.collider && actor.collider.includes('Sphere')) {
            const sRadius = actor.radius || (scaleX * 0.5) || 0.8;
            const clampY = Math.max(pos[1] + radius, Math.min(actor.pos[1], pos[1] + height - radius));
            const dx = pos[0] - actor.pos[0];
            const dy = clampY - actor.pos[1];
            const dz = pos[2] - actor.pos[2];
            const distSq = dx * dx + dy * dy + dz * dz;
            const minDist = radius + sRadius;

            if (distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq) || 0.0001;
              const pen = minDist - dist;
              const nx = dx / dist;
              const ny = dy / dist;
              const nz = dz / dist;

              pos[0] += nx * pen;
              pos[1] += ny * pen;
              pos[2] += nz * pen;

              if (velocity) {
                const vDotN = velocity[0] * nx + velocity[1] * ny + velocity[2] * nz;
                if (vDotN < 0) {
                  velocity[0] -= nx * vDotN;
                  velocity[1] -= ny * vDotN;
                  velocity[2] -= nz * vDotN;
                }
              }
              if (ny > 0.5) isGrounded = true;
            }
          } else {
            // AABB Box Damageable Actor
            const halfX = scaleX * 0.5;
            const halfY = scaleY * 0.5;
            const halfZ = scaleZ * 0.5;
            const minX = actor.pos[0] - halfX;
            const maxX = actor.pos[0] + halfX;
            const minY = actor.pos[1] - halfY;
            const maxY = actor.pos[1] + halfY;
            const minZ = actor.pos[2] - halfZ;
            const maxZ = actor.pos[2] + halfZ;

            const pMinY = pos[1];
            const pMaxY = pos[1] + height;

            if (pMaxY > minY && pMinY < maxY) {
              const cx = Math.max(minX, Math.min(pos[0], maxX));
              const cz = Math.max(minZ, Math.min(pos[2], maxZ));
              const dx = pos[0] - cx;
              const dz = pos[2] - cz;
              const distSq = dx * dx + dz * dz;

              if (distSq < radius * radius) {
                const isLandingOnTop = (pMinY >= maxY - 0.40) && (!velocity || velocity[1] <= 0.5);
                if (isLandingOnTop) {
                  pos[1] = maxY;
                  if (velocity) velocity[1] = 0.0;
                  isGrounded = true;
                } else if (pMaxY <= minY + 0.35 && velocity && velocity[1] > 0) {
                  pos[1] = minY - height;
                  if (velocity) velocity[1] = 0.0;
                } else {
                  if (distSq > 0.00001) {
                    const dist = Math.sqrt(distSq);
                    const pen = radius - dist;
                    const nx = dx / dist;
                    const nz = dz / dist;

                    pos[0] += nx * pen;
                    pos[2] += nz * pen;

                    if (velocity) {
                      const vDotN = velocity[0] * nx + velocity[2] * nz;
                      if (vDotN < 0) {
                        velocity[0] -= nx * vDotN;
                        velocity[2] -= nz * vDotN;
                      }
                    }
                  } else {
                    const penLeft = (pos[0] - minX) + radius;
                    const penRight = (maxX - pos[0]) + radius;
                    const penFront = (pos[2] - minZ) + radius;
                    const penBack = (maxZ - pos[2]) + radius;
                    const minPen = Math.min(penLeft, penRight, penFront, penBack);

                    if (minPen === penLeft) {
                      pos[0] = minX - radius;
                      if (velocity && velocity[0] > 0) velocity[0] = 0;
                    } else if (minPen === penRight) {
                      pos[0] = maxX + radius;
                      if (velocity && velocity[0] < 0) velocity[0] = 0;
                    } else if (minPen === penFront) {
                      pos[2] = minZ - radius;
                      if (velocity && velocity[2] > 0) velocity[2] = 0;
                    } else {
                      pos[2] = maxZ + radius;
                      if (velocity && velocity[2] < 0) velocity[2] = 0;
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    this._colResult.isGrounded = isGrounded;
    return this._colResult;
  }

}

export function registerCollisionSystem(EngineApp) {
  for (const key of Object.getOwnPropertyNames(CollisionSystemExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(CollisionSystemExtension.prototype, key)
      );
    }
  }
}
