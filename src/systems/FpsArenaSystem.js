/** First-Person Arena Shooter, Quake Map Loader, Pickups, Damage & AI Bots */
import { Mat4 } from "../math/Mat4.js";
import { MAP_DEFINITIONS, QUAKE_MAP_DEFINITIONS, ELEMENTAL_ITEMS_CATALOG } from "../../maps/index.js";
import { globalNetworkManager } from "../net/NetworkManager.js";
import {
  normalizeDemoId,
  isSlidingPuzzleDemo,
  isPlinkoDemo,
  isRouletteDemo,
  isFpsDemo,
  isMobaDemo
} from "../core/DemoRegistry.js";

export class FpsArenaExtension {
  initMapSettingsWorkspace() {
    // 1. Quake Map Load Buttons & Card Selection
    document.querySelectorAll('.btn-load-map').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mapId = e.currentTarget.dataset.mapId || 'q3dm17';
        this.loadQuakeMap(mapId, true);
      });
    });

    document.querySelectorAll('.quake-map-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const mapId = e.currentTarget.dataset.mapId || 'q3dm17';
        if (mapId !== this.currentMapId) {
          this.loadQuakeMap(mapId, true);
        }
      });
    });

    // 2. Add Spawn Point at Current Player/Camera Position
    const btnAddSpawnPose = document.getElementById('btn-add-spawn-pose');
    if (btnAddSpawnPose) {
      btnAddSpawnPose.addEventListener('click', () => {
        this.addPlayerSpawnAtCamPose();
      });
    }

    // 3. Respawn All Items in Map
    const btnRespawnItems = document.getElementById('btn-respawn-all-items');
    if (btnRespawnItems) {
      btnRespawnItems.addEventListener('click', () => {
        this.respawnAllItems();
      });
    }

    // 4. Place Item at Current Player Position
    const btnPlaceItem = document.getElementById('btn-place-item-at-cam');
    if (btnPlaceItem) {
      btnPlaceItem.addEventListener('click', () => {
        this.placeItemAtCamPose();
      });
    }

    // 5. Jump Pad Launch Velocity Slider
    const sliderJumpPad = document.getElementById('slider-jumppad-force');
    if (sliderJumpPad) {
      sliderJumpPad.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        const valLabel = document.getElementById('val-jumppad-force');
        if (valLabel) valLabel.textContent = `${val.toFixed(1)} m/s`;
      });
    }

    // 5b. Map Real Physics Engine Solver Selector
    const selectMapPhysics = document.getElementById('select-map-physics-lib');
    if (selectMapPhysics) {
      selectMapPhysics.value = this.state.physicsEngine || 'ammo';
      selectMapPhysics.addEventListener('change', (e) => {
        this.setPhysicsEngine(e.target.value);
      });
    }

    // 6. Arena Ambient Lighting Slider
    const sliderAmb = document.getElementById('slider-map-ambient');
    if (sliderAmb) {
      sliderAmb.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        const valLabel = document.getElementById('val-map-ambient');
        if (valLabel) {
          valLabel.textContent = val < 0.3 ? `Gothic Dark (${val.toFixed(2)})` : (val < 0.6 ? `Gothic Dusk (${val.toFixed(2)})` : `Full Bright (${val.toFixed(2)})`);
        }
      });
    }

    // 7. Hazard Floor Damage Slider
    const sliderHazard = document.getElementById('slider-hazard-dmg');
    if (sliderHazard) {
      sliderHazard.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        const valLabel = document.getElementById('val-hazard-dmg');
        if (valLabel) valLabel.textContent = `${val.toFixed(0)} HP / s`;
      });
    }

    this.renderQuakeMapCards();
    this.renderSpawnPointsList();
    this.renderItemSpawnsList();
  }

  initItemsWorkspace() {
    this.activeCategoryFilter = 'all';
    this.renderItemsCatalogCards('all');

    // Category Filter Buttons
    const catBtns = document.querySelectorAll('.item-cat-btn');
    catBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        catBtns.forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        this.activeCategoryFilter = e.currentTarget.dataset.itemCat || 'all';
        this.renderItemsCatalogCards(this.activeCategoryFilter);
      });
    });

    // Respawn All from Catalog
    const btnRespawnCatalog = document.getElementById('btn-respawn-all-catalog');
    if (btnRespawnCatalog) {
      btnRespawnCatalog.addEventListener('click', () => {
        this.respawnAllItems();
      });
    }

    // Clear Pickups / Reset to Map
    const btnClearPickups = document.getElementById('btn-clear-all-pickups');
    if (btnClearPickups) {
      btnClearPickups.addEventListener('click', () => {
        this.clearSpawnedPickups();
      });
    }

    // Instant Player Attribute Actions
    const btnHealFull = document.getElementById('btn-heal-player-full');
    if (btnHealFull) {
      btnHealFull.addEventListener('click', () => {
        this.playerHealth = 100.0;
        if (this.synth) this.synth.play('health_large');
        this.showPickupToast("Health Restored", "Player health refilled to 100 HP", "health");
        this.updateFpsPlayerHud();
        this.log("Restored player health to 100 HP.", "success");
      });
    }

    const btnGiveMega = document.getElementById('btn-give-megahealth');
    if (btnGiveMega) {
      btnGiveMega.addEventListener('click', () => {
        this.playerHealth = 200.0;
        if (this.synth) this.synth.play('megahealth');
        this.showPickupToast("MegaHealth Overheal", "+100 HP (200 Max Overheal Active)", "health");
        this.updateFpsPlayerHud();
        this.log("Applied MegaHealth overheal (Health: 200 HP).", "success");
      });
    }

    const btnGiveArmor = document.getElementById('btn-give-red-armor');
    if (btnGiveArmor) {
      btnGiveArmor.addEventListener('click', () => {
        this.playerArmor = 100.0;
        this.playerArmorType = 'red';
        if (this.synth) this.synth.play('armor_red');
        this.showPickupToast("Red Heavy Battle Armor", "+100 AP (75% Damage Mitigation)", "armor");
        this.updateFpsPlayerHud();
        this.log("Equipped Red Heavy Battle Armor (+100 AP, 75% absorption).", "success");
      });
    }

    const btnGiveQuad = document.getElementById('btn-give-quad-damage');
    if (btnGiveQuad) {
      btnGiveQuad.addEventListener('click', () => {
        this.activePowerups.quad.active = true;
        this.activePowerups.quad.timer = 30.0;
        if (this.synth) this.synth.play('powerup_quad');
        this.showPickupToast("Quad Damage Rune", "4.0x Weapon Damage Multiplier Active (30s)", "powerup");
        this.updateFpsPlayerHud();
        this.log("Activated Quad Damage Rune (400% Projectile Output for 30s)!", "danger");
      });
    }

    this.updateFpsPlayerHud();
  }

  loadQuakeMap(mapId, teleportPlayer = true) {
    const mapDef = QUAKE_MAP_DEFINITIONS[mapId];
    if (!mapDef) return;

    this.currentMapId = mapId;
    const qTitle = mapDef.quakeTitle || mapDef.tag || mapDef.name;
    this.log(`Loading Quake Map: "${mapDef.name}" (${qTitle}) - ${mapDef.desc}`, "cpp");

    const floorScale = mapDef.floorScale || (mapDef.groundFloor ? mapDef.groundFloor.scale : [26.0, 0.5, 26.0]);
    const floorColor = mapDef.floorColor || (mapDef.groundFloor ? mapDef.groundFloor.color : [0.22, 0.24, 0.28]);
    const floorRough = mapDef.floorRoughness || (mapDef.groundFloor ? mapDef.groundFloor.roughness : 0.85);
    const floorMetal = mapDef.floorMetallic || (mapDef.groundFloor ? mapDef.groundFloor.metallic : 0.15);

    // 1. Update Floor Entity
    const ground = this.sceneEntities.find(e => e.id === 1);
    if (ground) {
      ground.scale = [...floorScale];
      ground.color = [...floorColor];
      ground.roughness = floorRough;
      ground.metallic = floorMetal;
    }

    // 2. Rebuild Static Geometry Entities (Keep Player id=0 and Ground id=1)
    const staticGeom = mapDef.staticGeometry ? JSON.parse(JSON.stringify(mapDef.staticGeometry)) : [];
    this.sceneEntities = [
      this.sceneEntities[0] || { id: 0, name: "Player_Character", type: "Kinematic Capsule", pos: [0, 1.7, 0], scale: [1, 1, 1], color: [0.15, 0.45, 0.95], collider: "Capsule (r=1.20m, h=1.8m)", layer: "Layer_Player", trigger: false },
      this.sceneEntities[1] || { id: 1, name: "Arena_Floor", type: "Static Ground", pos: [0, -0.5, 0], scale: [...floorScale], color: [...floorColor], collider: "AABB Floor", layer: "Layer_Static", trigger: false },
      ...staticGeom
    ];

    // 3. Rebuild Player Spawns, Item Pickups, Teleporters, and Elevators
    this.spawnPoints = mapDef.playerSpawns ? JSON.parse(JSON.stringify(mapDef.playerSpawns)) : [];
    this.itemPickups = mapDef.itemSpawns ? JSON.parse(JSON.stringify(mapDef.itemSpawns)) : [];

    this.teleporters = mapDef.teleporters ? JSON.parse(JSON.stringify(mapDef.teleporters)).map(t => ({
      ...t,
      cooldown: 0.0
    })) : [];

    this.elevators = mapDef.elevators ? JSON.parse(JSON.stringify(mapDef.elevators)).map(e => ({
      ...e,
      pos: [...e.pos],
      movingUp: true,
      pauseTimer: 0.0
    })) : [];

    // Inject Elevator Platforms into sceneEntities for physics collision resolution
    this.elevators.forEach((el, idx) => {
      this.sceneEntities.push({
        id: 500 + idx,
        name: el.name || `Elevator_Lift_${el.id}`,
        type: "Dynamic Hydraulic Elevator",
        isElevator: true,
        elevatorId: el.id,
        pos: [...el.pos],
        scale: [...el.scale],
        roughness: 0.25,
        metallic: 0.85,
        color: el.color || [0.35, 0.40, 0.50],
        collider: `AABB Box (${el.scale.join('x')}m)`,
        layer: "Layer_Obstacle",
        trigger: false,
        badge: "Elevator Lift",
        contact: false
      });
    });

    // 4. Teleport Player to Spawn Point 1
    if (teleportPlayer && this.spawnPoints.length > 0) {
      const sp = this.spawnPoints[0];
      this.state.camPos[0] = sp.pos[0];
      this.state.camPos[1] = sp.pos[1] + 1.7;
      this.state.camPos[2] = sp.pos[2];
      this.state.camYaw = sp.yaw || 0.0;
      this.state.fpsVelocityY = 0.0;

      if (this.playerController) {
        this.playerController.pos = [...sp.pos];
        this.playerController.velocity = [0, 0, 0];
        this.playerController.yaw = sp.yaw || 0.0;
      }
      if (this.synth) this.synth.play('teleport');
    }

    // 5. Update UI Viewports
    this.renderQuakeMapCards();
    this.renderSpawnPointsList();
    this.renderItemSpawnsList();
    this.renderHierarchyTree();
    this.renderCollisionRegister();
    this.updateFpsPlayerHud();

    // Update active map badge in UI
    const activeBadge = document.getElementById('active-map-badge');
    if (activeBadge) activeBadge.textContent = `Active: ${mapDef.name} (${qTitle})`;
  }

  renderQuakeMapCards() {
    document.querySelectorAll('.quake-map-card').forEach(card => {
      const mapId = card.dataset.mapId;
      const isSelected = mapId === this.currentMapId;
      card.classList.toggle('active', isSelected);

      const btn = card.querySelector('.btn-load-map');
      if (btn) {
        btn.textContent = isSelected ? `✓ ${mapId.toUpperCase()} Active Arena` : `⚔️ Load ${mapId.toUpperCase()} Arena`;
        btn.style.background = isSelected ? 'rgba(56, 189, 248, 0.25)' : '';
        btn.style.borderColor = isSelected ? 'var(--accent-cyan)' : '';
      }
    });
  }

  renderSpawnPointsList() {
    const listContainer = document.getElementById('spawn-points-list');
    const countBadge = document.getElementById('player-spawns-count');

    if (countBadge) countBadge.textContent = `${this.spawnPoints ? this.spawnPoints.length : 0}`;

    if (!listContainer) return;
    if (!this.spawnPoints || this.spawnPoints.length === 0) {
      listContainer.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 18px; font-size: 12px;">No spawn points registered for this map.</div>`;
      return;
    }

    listContainer.innerHTML = '';
    this.spawnPoints.forEach((sp, idx) => {
      const card = document.createElement('div');
      card.className = 'spawn-node-card';
      card.innerHTML = `
        <div class="spawn-node-info">
          <span class="spawn-badge">SP-${sp.id}</span>
          <div class="spawn-node-meta">
            <span class="spawn-name">${sp.name}</span>
            <span class="spawn-coords">[${sp.pos.map(v => v.toFixed(1)).join(', ')}] · Yaw: ${(sp.yaw || 0).toFixed(1)} rad</span>
          </div>
        </div>
        <div class="spawn-actions">
          <button class="btn-xs btn-tp-spawn" data-spawn-idx="${idx}" title="Teleport player to this spawn">📍 Warp</button>
          <button class="btn-xs btn-del-spawn" data-spawn-idx="${idx}" style="color: #f43f5e;" title="Remove spawn point">✕</button>
        </div>
      `;

      card.querySelector('.btn-tp-spawn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.state.camPos[0] = sp.pos[0];
        this.state.camPos[1] = sp.pos[1] + 1.7;
        this.state.camPos[2] = sp.pos[2];
        this.state.camYaw = sp.yaw || 0.0;
        this.state.fpsVelocityY = 0.0;
        if (this.playerController) {
          this.playerController.pos = [...sp.pos];
          this.playerController.velocity = [0, 0, 0];
          this.playerController.yaw = sp.yaw || 0.0;
        }
        if (this.synth) this.synth.play('teleport');
        this.log(`Teleported to spawn point "${sp.name}" [${sp.pos.join(', ')}]`, "success");
      });

      card.querySelector('.btn-del-spawn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.spawnPoints.splice(idx, 1);
        this.renderSpawnPointsList();
        this.log(`Removed spawn point #${sp.id}`, "warning");
      });

      listContainer.appendChild(card);
    });
  }

  renderItemSpawnsList() {
    const listContainer = document.getElementById('item-spawns-list');
    const countBadge = document.getElementById('item-spawns-count');
    if (countBadge) countBadge.textContent = `${this.itemPickups ? this.itemPickups.length : 0}`;

    if (!listContainer) return;
    if (!this.itemPickups || this.itemPickups.length === 0) {
      listContainer.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 18px; font-size: 12px;">No item pedestals placed on this map arena.</div>`;
      return;
    }

    listContainer.innerHTML = '';
    this.itemPickups.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'item-node-card';
      const catColor = item.category === 'health' ? '#10b981' : (item.category === 'armor' ? '#3b82f6' : (item.category === 'ammo' ? '#f59e0b' : '#a855f7'));

      card.innerHTML = `
        <div class="item-node-info">
          <span style="font-size: 16px;">${item.icon || '📦'}</span>
          <div class="item-node-meta">
            <span class="item-node-title">${item.name} <span class="feat-pill" style="color: ${catColor}; border-color: ${catColor}44; font-size: 9px;">${item.category.toUpperCase()}</span></span>
            <span class="item-node-coords">[${item.pos.map(v => v.toFixed(1)).join(', ')}]</span>
          </div>
        </div>
        <div class="item-node-actions">
          <span class="item-status-pill" style="${item.active ? 'background: rgba(16,185,129,0.18); color: #10b981;' : 'background: rgba(245,158,11,0.18); color: #f59e0b;'}">
            ${item.active ? 'READY' : `${item.respawnTimer.toFixed(0)}s`}
          </span>
          <button class="btn-xs btn-collect-item" data-item-idx="${idx}" title="Collect item">⚡</button>
          <button class="btn-xs btn-del-item" data-item-idx="${idx}" style="color: #f43f5e;" title="Delete node">✕</button>
        </div>
      `;

      card.querySelector('.btn-collect-item')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.collectItemPickup(item);
      });

      card.querySelector('.btn-del-item')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.itemPickups.splice(idx, 1);
        this.renderItemSpawnsList();
        this.log(`Removed item spawn #${item.id} (${item.name})`, "warning");
      });

      listContainer.appendChild(card);
    });
  }

  addPlayerSpawnAtCamPose() {
    const eyeHeight = 1.7;
    const feetPos = [
      parseFloat(this.state.camPos[0].toFixed(2)),
      parseFloat(Math.max(0.0, (this.state.camPos[1] - eyeHeight)).toFixed(2)),
      parseFloat(this.state.camPos[2].toFixed(2))
    ];

    const nextId = (this.spawnPoints.length > 0 ? Math.max(...this.spawnPoints.map(s => s.id)) + 1 : 1);
    const newSp = {
      id: nextId,
      name: `Custom_Spawn_${nextId}`,
      pos: feetPos,
      yaw: parseFloat(this.state.camYaw.toFixed(2)),
      team: 'DM'
    };

    this.spawnPoints.push(newSp);
    this.renderSpawnPointsList();
    if (this.synth) this.synth.play('teleport');
    this.log(`Added new spawn point #${newSp.id} at [${feetPos.join(', ')}]`, "success");
  }

  placeItemAtCamPose() {
    const sel = document.getElementById('quick-place-item-select');
    const itemKey = sel ? sel.value : 'megahealth';
    const catalogItem = ELEMENTAL_ITEMS_CATALOG[itemKey] || ELEMENTAL_ITEMS_CATALOG.megahealth;

    const eyeHeight = 1.7;
    const placePos = [
      parseFloat(this.state.camPos[0].toFixed(2)),
      parseFloat(Math.max(0.3, (this.state.camPos[1] - eyeHeight + 0.6)).toFixed(2)),
      parseFloat(this.state.camPos[2].toFixed(2))
    ];

    const nextId = (this.itemPickups.length > 0 ? Math.max(...this.itemPickups.map(i => i.id)) + 1 : 1);
    const newItem = {
      id: nextId,
      itemKey: catalogItem.key,
      name: catalogItem.name,
      category: catalogItem.category,
      icon: catalogItem.icon,
      pos: placePos,
      scale: [...catalogItem.scale],
      color: [...catalogItem.color],
      meshType: catalogItem.meshType,
      effect: catalogItem.effect,
      respawnDelay: catalogItem.respawnDelay,
      respawnTimer: 0.0,
      active: true
    };

    this.itemPickups.push(newItem);
    this.renderItemSpawnsList();
    if (this.synth) this.synth.play(catalogItem.sound || 'ammo');
    this.log(`Placed item "${catalogItem.name}" at player position [${placePos.join(', ')}]`, "success");
  }

  respawnAllItems() {
    if (!this.itemPickups) return;
    this.itemPickups.forEach(item => {
      item.active = true;
      item.respawnTimer = 0.0;
    });
    this.renderItemSpawnsList();
    if (this.synth) this.synth.play('powerup_quad');
    this.log("Instantly respawned all map item pickups!", "success");
  }

  clearSpawnedPickups() {
    this.loadQuakeMap(this.currentMapId, false);
    this.log(`Reset all spawns and items for map "${this.currentMapId}" to template defaults.`, "info");
  }

  renderItemsCatalogCards(categoryFilter = 'all') {
    const grid = document.getElementById('items-cards-grid');
    if (!grid) return;

    grid.innerHTML = '';
    const filteredItems = Object.values(ELEMENTAL_ITEMS_CATALOG).filter(item => {
      if (categoryFilter === 'all') return true;
      return item.category === categoryFilter;
    });

    filteredItems.forEach(item => {
      const card = document.createElement('div');
      card.className = 'quake-map-card';
      card.id = `catalog-card-${item.key}`;

      const catColor = item.category === 'health' ? '#10b981' : (item.category === 'armor' ? '#3b82f6' : (item.category === 'ammo' ? '#f59e0b' : '#a855f7'));

      card.innerHTML = `
        <div class="map-card-banner" style="background: linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(10, 15, 26, 0.95));">
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 24px;">${item.icon}</span>
            <div>
              <span class="map-tag" style="color: ${catColor}; border-color: ${catColor}55;">${item.typePill}</span>
            </div>
          </div>
          <span class="map-spawns-count">⏱ ${item.respawnDelay.toFixed(0)}s Respawn</span>
        </div>

        <div class="map-card-content">
          <h4 class="map-title">${item.name}</h4>
          <p class="map-desc">${item.desc}</p>
          <div class="map-features-list">
            <span class="feat-pill" style="color: ${catColor}; border-color: ${catColor}44; font-weight: 600;">⚡ ${item.effect}</span>
            <span class="feat-pill">Mesh: ${item.meshType.toUpperCase()}</span>
          </div>
          <div style="display: flex; gap: 6px; margin-top: 6px;">
            <button class="btn-action btn-catalog-consume" data-item-key="${item.key}" style="flex: 1; padding: 7px 10px; font-size: 11px;">
              ⚡ Instant Give
            </button>
            <button class="btn-action btn-catalog-spawn-cam" data-item-key="${item.key}" style="padding: 7px 10px; font-size: 11px; background: rgba(56,189,248,0.15); border-color: var(--accent-cyan);" title="Spawn in front of camera">
              🎯 Spawn
            </button>
          </div>
        </div>
      `;

      card.querySelector('.btn-catalog-consume')?.addEventListener('click', () => {
        this.collectItemPickup({
          id: 999,
          itemKey: item.key,
          name: item.name,
          category: item.category,
          effect: item.effect,
          respawnDelay: item.respawnDelay
        });
      });

      card.querySelector('.btn-catalog-spawn-cam')?.addEventListener('click', () => {
        this.spawnItemInFrontOfPlayer(item.key);
      });

      grid.appendChild(card);
    });
  }

  spawnItemInFrontOfPlayer(itemKey) {
    const catalogItem = ELEMENTAL_ITEMS_CATALOG[itemKey] || ELEMENTAL_ITEMS_CATALOG.megahealth;
    const forwardDist = 2.0;

    const spawnPos = [
      parseFloat((this.state.camPos[0] + this.state.camFront[0] * forwardDist).toFixed(2)),
      parseFloat((this.state.camPos[1] - 0.9).toFixed(2)),
      parseFloat((this.state.camPos[2] + this.state.camFront[2] * forwardDist).toFixed(2))
    ];

    const nextId = (this.itemPickups.length > 0 ? Math.max(...this.itemPickups.map(i => i.id)) + 1 : 1);
    const newItem = {
      id: nextId,
      itemKey: catalogItem.key,
      name: catalogItem.name,
      category: catalogItem.category,
      icon: catalogItem.icon,
      pos: spawnPos,
      scale: [...catalogItem.scale],
      color: [...catalogItem.color],
      meshType: catalogItem.meshType,
      effect: catalogItem.effect,
      respawnDelay: catalogItem.respawnDelay,
      respawnTimer: 0.0,
      active: true
    };

    this.itemPickups.push(newItem);
    this.renderItemSpawnsList();
    if (this.synth) this.synth.play(catalogItem.sound || 'ammo');
    this.showPickupToast(catalogItem.name, `Spawned in world at [${spawnPos.join(', ')}]`, catalogItem.category);
    this.log(`Spawned item "${catalogItem.name}" in world at [${spawnPos.join(', ')}]`, "success");
  }

  collectItemPickup(item) {
    const key = item.itemKey || item.name.toLowerCase();
    
    // Play Web Audio procedural sound
    if (this.synth) {
      if (key.includes('mega')) this.synth.play('megahealth');
      else if (key.includes('armor_red')) this.synth.play('armor_red');
      else if (key.includes('armor')) this.synth.play('armor_heavy');
      else if (key.includes('quad')) this.synth.play('powerup_quad');
      else if (key.includes('haste') || key.includes('regen') || key.includes('powerup')) this.synth.play('powerup');
      else if (key.includes('health')) this.synth.play('health_large');
      else this.synth.play('ammo');
    }

    // Apply item gameplay effects
    if (key.includes('health_small')) {
      this.playerHealth = Math.min(100.0, this.playerHealth + 15.0);
    } else if (key.includes('health_medium')) {
      this.playerHealth = Math.min(100.0, this.playerHealth + 25.0);
    } else if (key.includes('health_large')) {
      this.playerHealth = Math.min(100.0, this.playerHealth + 50.0);
    } else if (key.includes('megahealth')) {
      this.playerHealth = Math.min(200.0, this.playerHealth + 100.0); // Overheal
    } else if (key.includes('armor_green')) {
      this.playerArmor = Math.min(100.0, this.playerArmor + 50.0);
      this.playerArmorType = 'green';
    } else if (key.includes('armor_yellow')) {
      this.playerArmor = Math.min(100.0, this.playerArmor + 75.0);
      this.playerArmorType = 'yellow';
    } else if (key.includes('armor_red')) {
      this.playerArmor = Math.min(100.0, this.playerArmor + 100.0);
      this.playerArmorType = 'red';
    } else if (key.includes('ammo_plasma')) {
      this.playerAmmo.plasma = Math.min(300, this.playerAmmo.plasma + 50);
    } else if (key.includes('ammo_slugs')) {
      this.playerAmmo.slugs = Math.min(150, this.playerAmmo.slugs + 30);
    } else if (key.includes('ammo_rockets')) {
      this.playerAmmo.rockets = Math.min(50, this.playerAmmo.rockets + 10);
    } else if (key.includes('ammo_railgun')) {
      this.playerAmmo.railgun = Math.min(50, this.playerAmmo.railgun + 15);
    } else if (key.includes('powerup_quad')) {
      this.activePowerups.quad.active = true;
      this.activePowerups.quad.timer = 30.0;
    } else if (key.includes('powerup_haste')) {
      this.activePowerups.haste.active = true;
      this.activePowerups.haste.timer = 25.0;
    } else if (key.includes('powerup_regen')) {
      this.activePowerups.regen.active = true;
      this.activePowerups.regen.timer = 30.0;
    }

    item.active = false;
    item.respawnTimer = item.respawnDelay || 25.0;

    this.showPickupToast(item.name, item.effect || "Item collected into inventory", item.category || "health");
    this.updateFpsPlayerHud();
    this.renderItemSpawnsList();
    this.log(`>> [ITEM PICKUP] Collected: "${item.name}" (+Effect applied: ${item.effect || ''})`, "success");
  }

  showPickupToast(title, desc, category = 'health') {
    const toast = document.getElementById('fps-pickup-toast');
    const toastTitle = document.getElementById('toast-item-title');
    const toastDesc = document.getElementById('toast-item-desc');

    if (toastTitle) toastTitle.textContent = title;
    if (toastDesc) toastDesc.textContent = desc;

    if (toast) {
      toast.classList.remove('active');
      void toast.offsetWidth; // reflow
      toast.classList.add('active');

      if (this.toastTimeout) clearTimeout(this.toastTimeout);
      this.toastTimeout = setTimeout(() => {
        toast.classList.remove('active');
      }, 2000);
    }
  }

  updateFpsPlayerHud() {
    // Health HUD
    const hudHp = document.getElementById('hud-val-health');
    const barHp = document.getElementById('hud-bar-health');
    if (hudHp) {
      hudHp.textContent = Math.round(this.playerHealth);
      if (this.playerHealth > 100) {
        hudHp.style.color = '#06b6d4'; // Cyan MegaHealth Overheal
      } else if (this.playerHealth <= 25) {
        hudHp.style.color = '#f43f5e';
      } else {
        hudHp.style.color = '#10b981';
      }
    }
    if (barHp) {
      const pct = Math.min(100, (this.playerHealth / 100.0) * 100);
      barHp.style.width = `${pct}%`;
      barHp.style.background = this.playerHealth > 100 ? '#06b6d4' : (this.playerHealth <= 25 ? '#f43f5e' : '#10b981');
    }

    // Armor HUD
    const hudAp = document.getElementById('hud-val-armor');
    const barAp = document.getElementById('hud-bar-armor');
    const armorBadge = document.getElementById('hud-armor-type-badge');
    if (hudAp) hudAp.textContent = Math.round(this.playerArmor);
    if (barAp) {
      const pct = Math.min(100, (this.playerArmor / 100.0) * 100);
      barAp.style.width = `${pct}%`;
      if (this.playerArmorType === 'red') barAp.style.background = '#f43f5e';
      else if (this.playerArmorType === 'yellow') barAp.style.background = '#f59e0b';
      else barAp.style.background = '#10b981';
    }
    if (armorBadge) {
      armorBadge.textContent = `${this.playerArmorType.toUpperCase()} ARMOR`;
      armorBadge.style.color = this.playerArmorType === 'red' ? '#f43f5e' : (this.playerArmorType === 'yellow' ? '#f59e0b' : '#10b981');
    }

    // Ammo HUD
    const hudAmmo = document.getElementById('hud-val-ammo');
    const ammoLabel = document.getElementById('hud-ammo-type-label');
    const wType = this.weaponConfig ? this.weaponConfig.type : 'plasma';
    if (hudAmmo) {
      if (wType === 'plasma') hudAmmo.textContent = this.playerAmmo.plasma;
      else if (wType === 'kinetic') hudAmmo.textContent = this.playerAmmo.slugs;
      else if (wType === 'railgun') hudAmmo.textContent = this.playerAmmo.railgun;
    }
    if (ammoLabel) {
      ammoLabel.textContent = wType.toUpperCase();
    }

    // Powerup Pills in Overlay
    const quadEl = document.getElementById('hud-powerup-quad');
    const hasteEl = document.getElementById('hud-powerup-haste');
    const regenEl = document.getElementById('hud-powerup-regen');

    if (quadEl) {
      if (this.activePowerups.quad.active) {
        quadEl.style.display = 'inline-flex';
        quadEl.textContent = `⚡ QUAD (${this.activePowerups.quad.timer.toFixed(0)}s)`;
      } else {
        quadEl.style.display = 'none';
      }
    }
    if (hasteEl) {
      if (this.activePowerups.haste.active) {
        hasteEl.style.display = 'inline-flex';
        hasteEl.textContent = `🏃 HASTE (${this.activePowerups.haste.timer.toFixed(0)}s)`;
      } else {
        hasteEl.style.display = 'none';
      }
    }
    if (regenEl) {
      if (this.activePowerups.regen.active) {
        regenEl.style.display = 'inline-flex';
        regenEl.textContent = `💚 REGEN (${this.activePowerups.regen.timer.toFixed(0)}s)`;
      } else {
        regenEl.style.display = 'none';
      }
    }

    // Sub-tab Items Live Status Pills & Telemetry Cards
    const telemHp = document.getElementById('telem-item-health');
    const telemAp = document.getElementById('telem-item-armor');
    const telemPower = document.getElementById('telem-item-powerups');
    const telemDmg = document.getElementById('telem-item-dmgmult');
    const telemSfx = document.getElementById('telem-item-sfx');

    const absorbRate = this.playerArmorType === 'red' ? '75%' : (this.playerArmorType === 'yellow' ? '60%' : '50%');
    if (telemHp) telemHp.textContent = `${Math.round(this.playerHealth)} / ${this.playerHealth > 100 ? '200 (Overheal)' : '100'}`;
    if (telemAp) telemAp.textContent = `${Math.round(this.playerArmor)} / 100 (${absorbRate} Absorb)`;
    if (telemDmg) telemDmg.textContent = this.activePowerups.quad.active ? '4.0x (Quad Active)' : '1.0x (Standard)';
    if (telemSfx) telemSfx.textContent = this.synth ? 'WebAudio Synth Active' : 'Muted';

    if (telemPower) {
      const activeList = [];
      if (this.activePowerups.quad.active) activeList.push(`Quad (${this.activePowerups.quad.timer.toFixed(0)}s)`);
      if (this.activePowerups.haste.active) activeList.push(`Haste (${this.activePowerups.haste.timer.toFixed(0)}s)`);
      if (this.activePowerups.regen.active) activeList.push(`Regen (${this.activePowerups.regen.timer.toFixed(0)}s)`);
      telemPower.textContent = activeList.length > 0 ? activeList.join(', ') : 'None';
    }
  }

  initFpsDamageWorkspace() {
    this.renderDamageActorsRoster();
    this.updateDamageEventsUI();

    // Weapon Type Switcher
    const weaponSelect = document.getElementById('fps-weapon-type');
    if (weaponSelect) {
      weaponSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        const dmgSlider = document.getElementById('slider-fps-dmg');
        const spdSlider = document.getElementById('slider-fps-speed');
        const lifeSlider = document.getElementById('slider-fps-lifetime');

        if (val === 'plasma') {
          this.weaponConfig = { type: 'plasma', name: 'High-Yield Plasma Bolt', damage: 25.0, speed: 50.0, lifetime: 3.0, color: [0.06, 0.85, 0.95] };
        } else if (val === 'kinetic') {
          this.weaponConfig = { type: 'kinetic', name: 'Heavy Kinetic Slug', damage: 40.0, speed: 75.0, lifetime: 2.5, color: [0.95, 0.65, 0.15] };
        } else if (val === 'railgun') {
          this.weaponConfig = { type: 'railgun', name: 'Quantum Railgun Pulse', damage: 75.0, speed: 120.0, lifetime: 2.0, color: [0.85, 0.35, 0.95] };
        }

        if (dmgSlider) { dmgSlider.value = this.weaponConfig.damage; document.getElementById('val-fps-dmg').textContent = this.weaponConfig.damage.toFixed(1); }
        if (spdSlider) { spdSlider.value = this.weaponConfig.speed; document.getElementById('val-fps-speed').textContent = this.weaponConfig.speed.toFixed(1); }
        if (lifeSlider) { lifeSlider.value = this.weaponConfig.lifetime; document.getElementById('val-fps-lifetime').textContent = this.weaponConfig.lifetime.toFixed(1); }

        const hudDmg = document.getElementById('hud-weapon-dmg');
        const hudVel = document.getElementById('hud-weapon-vel');
        if (hudDmg) hudDmg.textContent = `${this.weaponConfig.damage} HP`;
        if (hudVel) hudVel.textContent = `${this.weaponConfig.speed} m/s`;

        this.log(`Equipped weapon: ${this.weaponConfig.name} (DMG: ${this.weaponConfig.damage}, Vel: ${this.weaponConfig.speed} m/s)`, "cpp");
      });
    }

    // Sliders
    const sliderDmg = document.getElementById('slider-fps-dmg');
    if (sliderDmg) {
      sliderDmg.addEventListener('input', (e) => {
        this.weaponConfig.damage = parseFloat(e.target.value);
        document.getElementById('val-fps-dmg').textContent = this.weaponConfig.damage.toFixed(1);
        const hudDmg = document.getElementById('hud-weapon-dmg');
        if (hudDmg) hudDmg.textContent = `${this.weaponConfig.damage} HP`;
      });
    }

    const sliderSpeed = document.getElementById('slider-fps-speed');
    if (sliderSpeed) {
      sliderSpeed.addEventListener('input', (e) => {
        this.weaponConfig.speed = parseFloat(e.target.value);
        document.getElementById('val-fps-speed').textContent = this.weaponConfig.speed.toFixed(1);
        const hudVel = document.getElementById('hud-weapon-vel');
        if (hudVel) hudVel.textContent = `${this.weaponConfig.speed} m/s`;
      });
    }

    const sliderLifetime = document.getElementById('slider-fps-lifetime');
    if (sliderLifetime) {
      sliderLifetime.addEventListener('input', (e) => {
        this.weaponConfig.lifetime = parseFloat(e.target.value);
        document.getElementById('val-fps-lifetime').textContent = this.weaponConfig.lifetime.toFixed(1);
      });
    }

    // Action buttons
    const btnFire = document.getElementById('btn-fire-test-projectile');
    if (btnFire) {
      btnFire.addEventListener('click', () => {
        this.fireWeaponProjectile();
      });
    }

    const btnResetTargets = document.getElementById('btn-reset-damage-targets');
    if (btnResetTargets) {
      btnResetTargets.addEventListener('click', () => {
        this.resetAllDamageTargets();
      });
    }

    const btnClearLog = document.getElementById('btn-clear-damage-log');
    if (btnClearLog) {
      btnClearLog.addEventListener('click', () => {
        this.clearDamageLog();
      });
    }
  }

  renderDamageActorsRoster() {
    const rosterEl = document.getElementById('damage-actors-roster');
    if (!rosterEl) return;

    rosterEl.innerHTML = '';
    let aliveCount = 0;

    this.damageActors.forEach(actor => {
      if (actor.alive) aliveCount++;
      const hpPct = Math.max(0, Math.min(100, (actor.health / actor.maxHealth) * 100));
      
      let groupColor = '#3b82f6';
      if (actor.damageGroup === 'Enemies') groupColor = '#f43f5e';
      else if (actor.damageGroup === 'Destructibles') groupColor = '#f59e0b';
      else if (actor.damageGroup === 'Targets') groupColor = '#a855f7';

      const card = document.createElement('div');
      card.className = `damage-actor-card ${!actor.alive ? 'destroyed' : ''} ${actor.hitFlashTimer > 0 ? 'hit-flash' : ''}`;
      card.id = `actor-card-${actor.id}`;

      card.innerHTML = `
        <div class="damage-actor-header">
          <div>
            <div class="damage-actor-title">${actor.name}</div>
            <div class="damage-actor-meta" style="color: var(--text-muted); font-size: 11px;">${actor.type}</div>
          </div>
          <span class="damage-group-tag" style="background: ${groupColor}22; color: ${groupColor}; border: 1px solid ${groupColor}44;">
            ${actor.damageGroup}
          </span>
        </div>

        <div class="health-bar-container">
          <div class="health-bar-fill" style="width: ${hpPct}%; background: ${hpPct < 30 ? '#f43f5e' : (hpPct < 60 ? '#f59e0b' : '#10b981')};"></div>
        </div>

        <div class="health-label-row">
          <span class="health-label-text">Health:</span>
          <span class="health-hp-val">${actor.alive ? `${actor.health.toFixed(0)} / ${actor.maxHealth} HP` : `<span style="color: #f43f5e; font-weight: 700;">DESTROYED (Respawn: ${actor.respawnTimer.toFixed(1)}s)</span>`}</span>
        </div>

        <div class="damage-actor-actions">
          <button class="btn-xs btn-fire-at-target" data-actor-id="${actor.id}">🎯 Fire At Target</button>
          <button class="btn-xs btn-heal-target" data-actor-id="${actor.id}">💚 Heal Full</button>
        </div>
      `;

      card.querySelector('.btn-fire-at-target')?.addEventListener('click', () => {
        if (!actor.alive) return;
        // Apply direct damage to target
        const hitPos = [...actor.pos];
        this.applyDamageToActor(actor, this.weaponConfig.damage, hitPos, [0, 1, 0]);
      });

      card.querySelector('.btn-heal-target')?.addEventListener('click', () => {
        actor.health = actor.maxHealth;
        actor.alive = true;
        actor.respawnTimer = 0;
        this.log(`Restored target "${actor.name}" to ${actor.maxHealth} HP`, "success");
        this.renderDamageActorsRoster();
      });

      rosterEl.appendChild(card);
    });

    const countBadge = document.getElementById('active-damageables-count');
    if (countBadge) {
      countBadge.textContent = `${aliveCount} / ${this.damageActors.length} Active Targets`;
    }
  }

  updateDamageEventsUI() {
    const tbody = document.getElementById('damage-events-tbody');
    const countEl = document.getElementById('damage-events-count');
    if (countEl) countEl.textContent = `${this.damageEvents.length} Events Logged`;

    if (!tbody) return;
    if (this.damageEvents.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 18px;">
            No onDamage events emitted yet. Switch to First-Person Shooter camera mode and fire projectiles at targets!
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = '';
    this.damageEvents.slice(0, 25).forEach(evt => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="font-mono" style="color: var(--text-muted); font-size: 11px;">${evt.time}</td>
        <td style="font-weight: 600; color: #f8fafc;">${evt.targetName}</td>
        <td><span class="damage-group-tag" style="background: rgba(59,130,246,0.15); color: #60a5fa; border: 1px solid rgba(59,130,246,0.3); font-size: 11px;">${evt.damageGroup}</span></td>
        <td class="font-mono highlight" style="color: #f43f5e; font-weight: 700;">-${evt.damageAmount.toFixed(0)}</td>
        <td class="font-mono">${evt.remainingHealth.toFixed(0)} / ${evt.maxHealth}</td>
        <td class="font-mono" style="color: var(--text-muted); font-size: 11px;">[${evt.hitPoint.map(v => v.toFixed(1)).join(', ')}]</td>
        <td>
          <span class="status-pill ${evt.isDestroyed ? 'status-contact' : 'status-clear'}" style="${evt.isDestroyed ? 'background: rgba(244,63,94,0.2); color: #f43f5e; border-color: #f43f5e;' : 'background: rgba(16,185,129,0.2); color: #10b981; border-color: #10b981;'}">
            ${evt.isDestroyed ? 'DESTROYED' : 'HIT CONFIRMED'}
          </span>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }


  spawnFloatingDamageNumber(hitPos, damage, isDestroyed) {
    const container = document.getElementById('damage-container');
    if (!container) return;
    const screenPos = this.project3DToScreen(hitPos);
    if (!screenPos) return;

    const el = document.createElement('div');
    el.className = `damage-popup ${isDestroyed ? 'critical' : ''}`;
    el.textContent = `-${damage.toFixed(0)}${isDestroyed ? ' 💥' : ''}`;
    el.style.left = `${screenPos.x}px`;
    el.style.top = `${screenPos.y}px`;
    container.appendChild(el);

    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1100);
  }

  triggerHitmarker() {
    const hm = document.getElementById('fps-hitmarker');
    if (!hm) return;
    hm.classList.remove('active');
    void hm.offsetWidth; // Trigger reflow
    hm.classList.add('active');
    setTimeout(() => hm.classList.remove('active'), 180);
  }

  fireWeaponProjectile() {
    const ds = this.state.demoScene || '';
    const isSlidingPuzzle = isSlidingPuzzleDemo(ds);
    const isPlinko = isPlinkoDemo(ds);
    const isRoulette = isRouletteDemo(ds);
    const isFPS = (this.state.cameraMode === 3 || isFpsDemo(ds)) && !isSlidingPuzzle && !isPlinko && !isRoulette;
    if (!isFPS) return;

    // Auto-activate match state so weapon shoots immediately
    this.isMatchActive = true;
    window.isMatchActive = true;

    // Rate-of-fire cadence: 320ms cooldown between shots for deliberate, tactical firing
    const now = performance.now();
    if (this.lastFpsFireTime && (now - this.lastFpsFireTime < 320)) return;
    this.lastFpsFireTime = now;
    this.skyPulseTimer = 1.0; // Trigger cybernetic sky forcefield shockwave

    let proj = this.projectilePool.find(p => !p.active);
    if (!proj) {
      // Reuse oldest projectile if pool is temporarily saturated
      let oldest = this.projectilePool[0];
      for (let p of this.projectilePool) {
        if (p.age > oldest.age) oldest = p;
      }
      proj = oldest;
    }

    // Trigger FPS Weapon Recoil Kick & Muzzle Flash Flare
    if (this.weaponState) {
      this.weaponState.recoil = 1.0;
      this.weaponState.muzzleFlash = 1.0;
    }

    // Play weapon fire sound
    if (this.synth) {
      this.synth.play('fire');
    }
    if (this.speechAnnouncer) {
      this.speechAnnouncer.triggerActionVoice('attack');
    }

    // Check Quad Damage
    const isQuad = this.activePowerups && this.activePowerups.quad && this.activePowerups.quad.active;
    const dmgMultiplier = isQuad ? 4.0 : 1.0;

    // Calculate muzzle origin and direction
    let origin = [this.state.camPos[0], this.state.camPos[1] - 0.12, this.state.camPos[2]];
    let dir = [this.state.camFront[0], this.state.camFront[1], this.state.camFront[2]];

    // Offset slightly right in camera space
    origin[0] += this.state.camRight[0] * 0.20;
    origin[2] += this.state.camRight[2] * 0.20;

    proj.active = true;
    proj.pos = [...origin];
    proj.prevPos = [...origin];
    proj.velocity = [
      dir[0] * this.weaponConfig.speed,
      dir[1] * this.weaponConfig.speed,
      dir[2] * this.weaponConfig.speed
    ];
    proj.damage = this.weaponConfig.damage * dmgMultiplier;
    proj.lifetime = this.weaponConfig.lifetime;
    proj.age = 0.0;
    proj.radius = isQuad ? 0.32 : 0.2;
    proj.color = isQuad ? [0.20, 0.65, 1.0] : [...this.weaponConfig.color];

    // Deduct ammo pool
    if (this.weaponConfig.type === 'plasma' && this.playerAmmo.plasma > 0) this.playerAmmo.plasma--;
    else if (this.weaponConfig.type === 'kinetic' && this.playerAmmo.slugs > 0) this.playerAmmo.slugs--;
    else if (this.weaponConfig.type === 'railgun' && this.playerAmmo.railgun > 0) this.playerAmmo.railgun--;
    this.updateFpsPlayerHud();

    // Broadcast fire event to Free-Area FFA multiplayer peers
    if (this.fpsGameMode === 'multiplayer' && this.net) {
      this.net.sendFire(origin, dir, this.weaponConfig.type);
    }

    this.log(`Fired ${this.weaponConfig.name} [Speed: ${this.weaponConfig.speed}m/s, DMG: ${proj.damage.toFixed(0)}${isQuad ? ' (QUAD x4!)' : ''}]`, "info");
  }

  applyDamageToActor(actor, damageAmount, hitPos, hitNorm) {
    if (!actor.alive) return;
    actor.health = Math.max(0, actor.health - damageAmount);
    actor.hitFlashTimer = 0.3;
    const isDestroyed = actor.health <= 0;
    if (isDestroyed) {
      actor.alive = false;
      actor.respawnTimer = actor.respawnDelay || 4.0;
    }

    this.totalDamageDealt += damageAmount;

    // Visual feedback
    this.triggerHitmarker();
    this.spawnFloatingDamageNumber(hitPos, damageAmount, isDestroyed);

    // Record onDamage Event
    const evt = {
      time: new Date().toLocaleTimeString(),
      targetName: actor.name,
      damageGroup: actor.damageGroup,
      damageAmount: damageAmount,
      remainingHealth: actor.health,
      maxHealth: actor.maxHealth,
      hitPoint: hitPos,
      isDestroyed: isDestroyed
    };
    this.damageEvents.unshift(evt);
    if (this.damageEvents.length > 60) this.damageEvents.pop();

    this.log(`>> [onDamage EVENT] Target: "${actor.name}" [${actor.damageGroup}] | DMG: -${damageAmount} | HP: ${actor.health.toFixed(0)}/${actor.maxHealth}`, isDestroyed ? "danger" : "warning");
    if (isDestroyed) {
      this.log(`💥 [TARGET DESTROYED] "${actor.name}" in [${actor.damageGroup}] destroyed! Respawning in ${actor.respawnDelay}s...`, "danger");
    }

    this.updateDamageEventsUI();
    this.renderDamageActorsRoster();
    if (typeof this.updateFpsGameplayHubBar === 'function') this.updateFpsGameplayHubBar();
  }

  resetAllDamageTargets() {
    this.damageActors.forEach(actor => {
      actor.health = actor.maxHealth;
      actor.alive = true;
      actor.respawnTimer = 0;
      actor.hitFlashTimer = 0;
    });
    this.log("All DAMAGE group targets restored to full health!", "success");
    this.renderDamageActorsRoster();
  }

  clearDamageLog() {
    this.damageEvents = [];
    this.updateDamageEventsUI();
    this.log("Cleared onDamage event emission stream log.", "info");
  }

  updateProjectilesAndDamage(dt, timestamp) {
    if (!this.isMatchActive) return;
    // 0. Tick First-Person Weapon Animations (Bobbing, Recoil, Muzzle Flash)
    if (this.weaponState) {
      if (this.weaponState.recoil > 0) {
        this.weaponState.recoil = Math.max(0, this.weaponState.recoil - dt * 6.5);
      }
      if (this.weaponState.muzzleFlash > 0) {
        this.weaponState.muzzleFlash = Math.max(0, this.weaponState.muzzleFlash - dt * 16.0);
      }

      const isMoving = this.state.keys.w || this.state.keys.s || this.state.keys.a || this.state.keys.d ||
        (this.joystickState && this.joystickState.active);
      if (isMoving) {
        this.weaponState.bobTimer += dt * (this.state.keys.shift ? 12.0 : 8.0);
      } else {
        this.weaponState.bobTimer += dt * 1.5; // Gentle breathing idle
      }
    }

    // 1. Tick Powerup Durations & Regenerations
    if (this.activePowerups) {
      let hudNeedsUpdate = false;
      if (this.activePowerups.quad.active) {
        this.activePowerups.quad.timer -= dt;
        hudNeedsUpdate = true;
        if (this.activePowerups.quad.timer <= 0) {
          this.activePowerups.quad.active = false;
          this.activePowerups.quad.timer = 0.0;
          this.log("Quad Damage powerup expired.", "info");
        }
      }
      if (this.activePowerups.haste.active) {
        this.activePowerups.haste.timer -= dt;
        hudNeedsUpdate = true;
        if (this.activePowerups.haste.timer <= 0) {
          this.activePowerups.haste.active = false;
          this.activePowerups.haste.timer = 0.0;
          this.log("Haste Speed powerup expired.", "info");
        }
      }
      if (this.activePowerups.regen.active) {
        this.activePowerups.regen.timer -= dt;
        this.playerHealth = Math.min(200.0, this.playerHealth + 15.0 * dt);
        hudNeedsUpdate = true;
        if (this.activePowerups.regen.timer <= 0) {
          this.activePowerups.regen.active = false;
          this.activePowerups.regen.timer = 0.0;
          this.log("Regeneration powerup expired.", "info");
        }
      }
      if (hudNeedsUpdate) {
        this.updateFpsPlayerHud();
      }
    }

    // 2. Tick Item Pickups Respawns & Player Proximity Trigger
    if (this.itemPickups && this.itemPickups.length > 0) {
      const pEye = this.state.camPos;
      let needListUpdate = false;

      for (let i = 0; i < this.itemPickups.length; i++) {
        const item = this.itemPickups[i];
        if (!item.active) {
          item.respawnTimer -= dt;
          if (item.respawnTimer <= 0) {
            item.active = true;
            item.respawnTimer = 0.0;
            needListUpdate = true;
            this.log(`[ITEM RESPAWNED] ${item.name} ready for pickup!`, "success");
          }
        } else {
          // Check proximity to player
          const dx = pEye[0] - item.pos[0];
          const dy = (pEye[1] - 0.8) - item.pos[1];
          const dz = pEye[2] - item.pos[2];
          const dist = Math.hypot(dx, dy, dz);

          if (dist < 1.35 && this.isMatchActive) {
            this.collectItemPickup(item);
            needListUpdate = true;
          }
        }
      }

      if (needListUpdate) {
        this.renderItemSpawnsList();
      }
    }

    // 3. Tick Target Actors & Respawns
    let needsRosterUpdate = false;
    const numActors = this.damageActors ? this.damageActors.length : 0;
    for (let i = 0; i < numActors; i++) {
      const actor = this.damageActors[i];
      if (actor.hitFlashTimer > 0) {
        actor.hitFlashTimer = Math.max(0, actor.hitFlashTimer - dt);
      }
      if (!actor.alive) {
        actor.respawnTimer -= dt;
        if (actor.respawnTimer <= 0) {
          actor.alive = true;
          actor.health = actor.maxHealth;
          needsRosterUpdate = true;
          this.log(`[TARGET RESPAWNED] ${actor.name} in group [${actor.damageGroup}] restored with ${actor.maxHealth} HP!`, "success");
        }
      }
    }

    if (needsRosterUpdate) {
      this.renderDamageActorsRoster();
    }

    // 4. Tick Active Projectiles & Swept Collisions
    const numProjectiles = this.projectilePool ? this.projectilePool.length : 0;
    for (let pi = 0; pi < numProjectiles; pi++) {
      const p = this.projectilePool[pi];
      if (!p.active) continue;
      p.prevPos[0] = p.pos[0];
      p.prevPos[1] = p.pos[1];
      p.prevPos[2] = p.pos[2];

      p.pos[0] += p.velocity[0] * dt;
      p.pos[1] += p.velocity[1] * dt;
      p.pos[2] += p.velocity[2] * dt;
      p.age += dt;

      if (p.age >= p.lifetime || p.pos[1] < -2.0) {
        p.active = false;
        continue;
      }

      // Check wall / obstacle collision for player projectile
      let collidedWithMap = false;
      if (this.sceneEntities) {
        const numEntities = this.sceneEntities.length;
        for (let i = 0; i < numEntities; i++) {
          const ent = this.sceneEntities[i];
          if (ent.trigger || ent.isLight || ent.type === "Kinematic Character" || ent.name === "Player_Character") continue;
          if (ent.layer === "Layer_Light" || ent.layer === "Layer_Trigger") continue;
          if (!ent.pos || !ent.scale) continue;
          if (ent.name && ent.name.toLowerCase().includes("ground") && ent.pos[1] < 0.0) continue;

          if (this.segmentIntersectsAABB(p.prevPos, p.pos, ent.pos, ent.scale) ||
              this.pointInAABB(p.pos, ent.pos, ent.scale, p.radius || 0.2)) {
            p.active = false;
            collidedWithMap = true;
            break;
          }
        }
      }
      if (collidedWithMap) continue;

      // Check swept collision against DAMAGE Group Actors (Layer_Damageable)
      for (let ai = 0; ai < numActors; ai++) {
        const actor = this.damageActors[ai];
        if (!actor.alive) continue;
        const dx = p.pos[0] - actor.pos[0];
        const dy = p.pos[1] - actor.pos[1];
        const dz = p.pos[2] - actor.pos[2];
        const dist = Math.hypot(dx, dy, dz);
        const hitThreshold = actor.radius + p.radius;

        if (dist <= hitThreshold) {
          this._hitPos[0] = p.pos[0];
          this._hitPos[1] = p.pos[1];
          this._hitPos[2] = p.pos[2];
          if (dist > 0.0001) {
            this._hitNorm[0] = dx / dist;
            this._hitNorm[1] = dy / dist;
            this._hitNorm[2] = dz / dist;
          } else {
            this._hitNorm[0] = 0; this._hitNorm[1] = 1; this._hitNorm[2] = 0;
          }
          this.applyDamageToActor(actor, p.damage, this._hitPos, this._hitNorm);
          p.active = false;
          break;
        }
      }
    }

    // 5. Tick Active 3D AI Combat Bots & Bot Projectiles Shooting Player
    this.updateBotsAndProjectiles(dt, timestamp);

    // 6. Update Blood Spray Particles
    this.updateBloodParticles(dt);
  }

  updateBloodParticles(dt) {
    if (!this.bloodParticlePool) return;
    const count = this.bloodParticlePool.length;
    for (let i = 0; i < count; i++) {
      const p = this.bloodParticlePool[i];
      if (!p.active) continue;

      p.pos[0] += p.velocity[0] * dt;
      p.pos[1] += p.velocity[1] * dt;
      p.pos[2] += p.velocity[2] * dt;

      p.velocity[1] -= 9.8 * dt; // Gravity
      p.velocity[0] *= Math.exp(-0.8 * dt); // Drag
      p.velocity[1] *= Math.exp(-0.8 * dt);
      p.velocity[2] *= Math.exp(-0.8 * dt);

      p.age += dt;
      if (p.age >= p.lifetime) {
        p.active = false;
      }
    }
  }

  init3DBots() {
    this.active3DBots = [
      {
        id: 101,
        alias: 'Bot_Phantam',
        skin: 'Phantam',
        team: 'Red',
        pos: [-8.0, 0.0, -8.0],
        velocity: [0, 0, 0],
        yaw: 0.5,
        pitch: 0,
        health: 100.0,
        maxHealth: 100.0,
        alive: true,
        respawnTimer: 0.0,
        fireTimer: 1.2,
        color: [0.95, 0.25, 0.20],
        weapon: 'plasma',
        hitFlashTimer: 0.0,
        radius: 0.65,
        height: 1.8,
        kills: 0,
        deaths: 0,
        elevatorState: 'IDLE',
        elevatorCooldown: 2.0,
        ridingElevatorId: null,
        elevatorAttemptTimer: 0.0
      },
      {
        id: 102,
        alias: 'Bot_Anarki',
        skin: 'Anarki',
        team: 'Blue',
        pos: [8.0, 0.0, -8.0],
        velocity: [0, 0, 0],
        yaw: -0.8,
        pitch: 0,
        health: 100.0,
        maxHealth: 100.0,
        alive: true,
        respawnTimer: 0.0,
        fireTimer: 2.0,
        color: [0.15, 0.65, 0.95],
        weapon: 'rocket',
        hitFlashTimer: 0.0,
        radius: 0.65,
        height: 1.8,
        kills: 0,
        deaths: 0,
        elevatorState: 'IDLE',
        elevatorCooldown: 5.0,
        ridingElevatorId: null,
        elevatorAttemptTimer: 0.0
      },
      {
        id: 103,
        alias: 'Bot_Visor',
        skin: 'Visor',
        team: 'Red',
        pos: [0.0, 1.8, 8.0],
        velocity: [0, 0, 0],
        yaw: 3.14,
        pitch: 0,
        health: 100.0,
        maxHealth: 100.0,
        alive: true,
        respawnTimer: 0.0,
        fireTimer: 1.5,
        color: [0.95, 0.65, 0.15],
        weapon: 'railgun',
        hitFlashTimer: 0.0,
        radius: 0.65,
        height: 1.8,
        kills: 0,
        deaths: 0,
        elevatorState: 'IDLE',
        elevatorCooldown: 8.0,
        ridingElevatorId: null,
        elevatorAttemptTimer: 0.0
      }
    ];

    // Pool for Bot Projectiles (32 fixed size pool)
    this.botProjectilePool = [];
    for (let i = 0; i < 32; i++) {
      this.botProjectilePool.push({
        id: i + 1,
        active: false,
        attackerName: 'Bot',
        pos: [0, 0, 0],
        prevPos: [0, 0, 0],
        velocity: [0, 0, 0],
        speed: 40.0,
        damage: 18.0,
        lifetime: 3.5,
        age: 0.0,
        radius: 0.22,
        color: [0.95, 0.25, 0.20]
      });
    }
  }

  sync3DBotsFromLobby() {
    if (this.fpsGameMode === 'multiplayer') {
      this.active3DBots = [];
      if (typeof this.updateFpsGameplayHubBar === 'function') this.updateFpsGameplayHubBar();
      return;
    }
    if (!this.fpsBots || this.fpsBots.length === 0) {
      this.active3DBots = [];
      if (typeof this.updateFpsGameplayHubBar === 'function') this.updateFpsGameplayHubBar();
      return;
    }
    const spawnLocations = [
      [-8.0, 0.0, -8.0],
      [8.0, 0.0, -8.0],
      [0.0, 1.8, 8.0],
      [-6.0, 0.0, 6.0],
      [6.0, 0.0, 6.0],
      [0.0, 0.0, -12.0]
    ];
    const weapons = ['plasma', 'rocket', 'railgun'];

    this.active3DBots = this.fpsBots.map((bot, idx) => {
      const loc = spawnLocations[idx % spawnLocations.length];
      const wType = weapons[idx % weapons.length];
      return {
        id: 201 + idx,
        alias: bot.alias,
        skin: bot.skin || 'Phantam',
        team: bot.team || 'Red',
        pos: [...loc],
        velocity: [0, 0, 0],
        yaw: Math.random() * 6.28,
        pitch: 0,
        health: 100.0,
        maxHealth: 100.0,
        alive: true,
        respawnTimer: 0.0,
        fireTimer: 0.8 + Math.random() * 1.5,
        color: bot.team === 'Blue' ? [0.15, 0.65, 0.95] : (bot.team === 'Red' ? [0.95, 0.25, 0.20] : [0.95, 0.75, 0.15]),
        weapon: wType,
        hitFlashTimer: 0.0,
        radius: 0.65,
        height: 1.8,
        kills: 0,
        deaths: 0
      };
    });
    if (typeof this.updateFpsGameplayHubBar === 'function') this.updateFpsGameplayHubBar();
  }


  updateBotsAndProjectiles(dt, timestamp) {
    if (!this.active3DBots) return;

    this._pEye[0] = this.state.camPos[0];
    this._pEye[1] = this.state.camPos[1] - 0.2;
    this._pEye[2] = this.state.camPos[2];

    this._pFeet[0] = this.state.camPos[0];
    this._pFeet[1] = this.state.camPos[1] - 1.7;
    this._pFeet[2] = this.state.camPos[2];

    const isFpsMode = this.state.cameraMode === 3;
    const numBots = this.active3DBots.length;

    // 1. Tick Active 3D Bots AI
    for (let bi = 0; bi < numBots; bi++) {
      const bot = this.active3DBots[bi];
      if (bot.hitFlashTimer > 0) {
        bot.hitFlashTimer = Math.max(0, bot.hitFlashTimer - dt);
      }

      if (!bot.alive) {
        bot.ridingElevatorId = null;
        bot.elevatorState = 'IDLE';
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          bot.alive = true;
          bot.health = bot.maxHealth;
          const spawnLocations = [[-8.0, 0.0, -8.0], [8.0, 0.0, -8.0], [0.0, 1.8, 8.0], [-6.0, 0.0, 6.0], [6.0, 0.0, 6.0]];
          const loc = spawnLocations[Math.floor(Math.random() * spawnLocations.length)];
          bot.pos[0] = loc[0];
          bot.pos[1] = loc[1];
          bot.pos[2] = loc[2];
          bot.velocity[0] = 0;
          bot.velocity[1] = 0;
          bot.velocity[2] = 0;
          bot.isGrounded = false;
          bot.fireTimer = 1.0 + Math.random();
          bot.elevatorState = 'IDLE';
          bot.elevatorCooldown = 4.0;
          bot.ridingElevatorId = null;
          this.log(`🤖 [BOT RESPAWNED] ${bot.alias} re-entered the arena!`, "info");
        }
        continue;
      }

      // Randomly play active zombie ambient growl sounds if match is active
      if (this.isMatchActive && Math.random() < 0.002) {
        if (this.synth) {
          this.synth.playZombieSound();
        }
      }

      // Locate closest elevator for tactical routing
      let targetElevator = null;
      let minElDistSq = Infinity;
      if (this.elevators && this.elevators.length > 0) {
        for (let ei = 0; ei < this.elevators.length; ei++) {
          const e = this.elevators[ei];
          const edx = e.pos[0] - bot.pos[0];
          const edz = e.pos[2] - bot.pos[2];
          const dSq = edx * edx + edz * edz;
          if (dSq < minElDistSq) {
            minElDistSq = dSq;
            targetElevator = e;
          }
        }
      }

      if (bot.elevatorCooldown > 0) {
        bot.elevatorCooldown -= dt;
      }

      // AI Movement & Aiming Towards Player
      const dx = this._pEye[0] - bot.pos[0];
      const dy = this._pEye[1] - (bot.pos[1] + 1.2);
      const dz = this._pEye[2] - bot.pos[2];
      const distToPlayer = Math.hypot(dx, dz);
      const totalDist = Math.hypot(dx, dy, dz);

      // Continuously and accurately orient bot towards the player (yaw + pitch)
      if (distToPlayer > 0.05) {
        const targetYaw = Math.atan2(dx, dz);
        let diffYaw = targetYaw - (bot.yaw || 0);
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        bot.yaw = (bot.yaw || 0) + diffYaw * Math.min(1.0, 16.0 * dt);

        const targetPitch = Math.max(-0.6, Math.min(0.6, Math.atan2(-dy, distToPlayer)));
        bot.pitch = (bot.pitch || 0) + (targetPitch - (bot.pitch || 0)) * Math.min(1.0, 16.0 * dt);
      }

      // 1. Elevator AI State Machine: Learn bots to get up on elevator!
      let handlingElevatorMovement = false;
      if (targetElevator && isFpsMode && this.isMatchActive) {
        const el = targetElevator;
        const elCenterX = el.pos[0];
        const elCenterZ = el.pos[2];
        const halfW = el.scale[0] * 0.5;
        const halfD = el.scale[2] * 0.5;
        const distToEl = Math.hypot(elCenterX - bot.pos[0], elCenterZ - bot.pos[2]);
        const isElDown = (el.pos[1] <= el.startY + 0.65);
        const isElUp = (el.pos[1] >= el.endY - 0.50);

        // State Transition: Decide to take elevator
        if (!bot.elevatorState || bot.elevatorState === 'IDLE') {
          const playerIsHigh = (this._pEye[1] > 2.5);
          const botIsLow = (bot.pos[1] < 1.8);
          const playerIsLow = (this._pEye[1] < 1.8);
          const botIsHigh = (bot.pos[1] > 2.5);

          // Bots seek the elevator if player is on the upper floor, or periodically for tactical high ground!
          if ((playerIsHigh && botIsLow) || (botIsLow && (bot.elevatorCooldown || 0) <= 0 && distToEl < 32.0)) {
            bot.elevatorState = 'APPROACH_BOTTOM';
            bot.elevatorAttemptTimer = 0;
            this.log(`🤖 [BOT TACTICS] ${bot.alias} is moving to take the elevator to Floor 2!`, "info");
          } else if (playerIsLow && botIsHigh && (bot.elevatorCooldown || 0) <= 0 && distToEl < 32.0) {
            bot.elevatorState = 'APPROACH_TOP';
            bot.elevatorAttemptTimer = 0;
          }
        }

        if (bot.elevatorState && bot.elevatorState !== 'IDLE') {
          bot.elevatorAttemptTimer = (bot.elevatorAttemptTimer || 0) + dt;
          if (bot.elevatorAttemptTimer > 28.0) {
            // Safety timeout if navigation gets blocked
            bot.elevatorState = 'IDLE';
            bot.elevatorCooldown = 8.0;
            bot.ridingElevatorId = null;
          }
        }

        if (bot.elevatorState === 'APPROACH_BOTTOM') {
          handlingElevatorMovement = true;
          let targetX = elCenterX;
          let targetZ = elCenterZ;

          if (!isElDown) {
            // Elevator is currently elevated; wait at the approach threshold on the bridge
            const waitSideZ = (bot.pos[2] >= elCenterZ) ? (halfD + 1.6) : (-halfD - 1.6);
            targetX = elCenterX;
            targetZ = elCenterZ + waitSideZ;
          }

          const toTgtX = targetX - bot.pos[0];
          const toTgtZ = targetZ - bot.pos[2];
          const distToTgt = Math.hypot(toTgtX, toTgtZ);

          if (isElDown && distToEl <= halfW * 0.70) {
            // Successfully stepped onto elevator!
            bot.elevatorState = 'RIDING_UP';
            bot.ridingElevatorId = el.id;
            this.log(`🤖 [BOT AI] ${bot.alias} boarded the elevator to Floor 2!`, "info");
          } else if (distToTgt > 0.25) {
            const moveSpeed = 3.6;
            bot.velocity[0] = (toTgtX / distToTgt) * moveSpeed;
            bot.velocity[2] = (toTgtZ / distToTgt) * moveSpeed;
          } else {
            bot.velocity[0] *= 0.3;
            bot.velocity[2] *= 0.3;
          }
        } else if (bot.elevatorState === 'RIDING_UP') {
          handlingElevatorMovement = true;
          bot.ridingElevatorId = el.id;
          // Hold position securely at platform center while moving upward
          bot.velocity[0] = (elCenterX - bot.pos[0]) * 3.0;
          bot.velocity[2] = (elCenterZ - bot.pos[2]) * 3.0;
          bot.velocity[1] = 0;
          bot.isGrounded = true;

          // Arrived at Floor 2!
          if (el.pos[1] >= el.endY - 0.25) {
            bot.elevatorState = 'EXITING_TOP';
            bot.exitTimer = 1.4;
            this.log(`🚀 [BOT AI] ${bot.alias} reached Floor 2 via elevator!`, "success");
          }
        } else if (bot.elevatorState === 'EXITING_TOP') {
          handlingElevatorMovement = true;
          bot.exitTimer = (bot.exitTimer || 1.4) - dt;
          // Exit onto the Floor 2 deck towards the player's direction or sky bridge
          const exitDirZ = (this._pEye[2] >= elCenterZ) ? 1.0 : -1.0;
          const exitSpeed = 4.2;
          bot.velocity[0] = (elCenterX - bot.pos[0]) * 1.5;
          bot.velocity[2] = exitDirZ * exitSpeed;

          if (distToEl > halfD + 1.2 || bot.exitTimer <= 0) {
            bot.elevatorState = 'IDLE';
            bot.elevatorCooldown = 15.0 + Math.random() * 8.0;
            bot.ridingElevatorId = null;
          }
        } else if (bot.elevatorState === 'APPROACH_TOP') {
          handlingElevatorMovement = true;
          let targetX = elCenterX;
          let targetZ = elCenterZ;

          if (!isElUp) {
            const waitSideZ = (bot.pos[2] >= elCenterZ) ? (halfD + 1.6) : (-halfD - 1.6);
            targetX = elCenterX;
            targetZ = elCenterZ + waitSideZ;
          }

          const toTgtX = targetX - bot.pos[0];
          const toTgtZ = targetZ - bot.pos[2];
          const distToTgt = Math.hypot(toTgtX, toTgtZ);

          if (isElUp && distToEl <= halfW * 0.70) {
            bot.elevatorState = 'RIDING_DOWN';
            bot.ridingElevatorId = el.id;
            this.log(`🤖 [BOT AI] ${bot.alias} boarded elevator to descend!`, "info");
          } else if (distToTgt > 0.25) {
            const moveSpeed = 3.6;
            bot.velocity[0] = (toTgtX / distToTgt) * moveSpeed;
            bot.velocity[2] = (toTgtZ / distToTgt) * moveSpeed;
          } else {
            bot.velocity[0] *= 0.3;
            bot.velocity[2] *= 0.3;
          }
        } else if (bot.elevatorState === 'RIDING_DOWN') {
          handlingElevatorMovement = true;
          bot.ridingElevatorId = el.id;
          bot.velocity[0] = (elCenterX - bot.pos[0]) * 3.0;
          bot.velocity[2] = (elCenterZ - bot.pos[2]) * 3.0;
          bot.velocity[1] = 0;
          bot.isGrounded = true;

          if (el.pos[1] <= el.startY + 0.25) {
            bot.elevatorState = 'EXITING_BOTTOM';
            bot.exitTimer = 1.4;
            this.log(`🚀 [BOT AI] ${bot.alias} arrived at Floor 1 via elevator!`, "info");
          }
        } else if (bot.elevatorState === 'EXITING_BOTTOM') {
          handlingElevatorMovement = true;
          bot.exitTimer = (bot.exitTimer || 1.4) - dt;
          const exitDirZ = (this._pEye[2] >= elCenterZ) ? 1.0 : -1.0;
          const exitSpeed = 4.2;
          bot.velocity[0] = (elCenterX - bot.pos[0]) * 1.5;
          bot.velocity[2] = exitDirZ * exitSpeed;

          if (distToEl > halfD + 1.2 || bot.exitTimer <= 0) {
            bot.elevatorState = 'IDLE';
            bot.elevatorCooldown = 15.0 + Math.random() * 8.0;
            bot.ridingElevatorId = null;
          }
        }
      }

      // 2. Gravity & Vertical Position Integration for Bot
      const botGravity = -22.0;
      if (bot.ridingElevatorId) {
        bot.velocity[1] = 0;
        bot.isGrounded = true;
      } else {
        if (!bot.isGrounded) {
          bot.velocity[1] += botGravity * dt;
        }
        bot.pos[1] += bot.velocity[1] * dt;
      }

      // 3. Horizontal Locomotion & Collision
      if (handlingElevatorMovement) {
        bot.pos[0] += bot.velocity[0] * dt;
        bot.pos[2] += bot.velocity[2] * dt;
      } else if (distToPlayer > 3.0 && distToPlayer < 35.0 && isFpsMode && this.isMatchActive) {
        const moveSpeed = 3.2;
        const strafe = Math.sin(timestamp * 0.003 + bot.id) * 2.5;
        const dirX = dx / distToPlayer;
        const dirZ = dz / distToPlayer;

        bot.velocity[0] = dirX * moveSpeed + dirZ * strafe;
        bot.velocity[2] = dirZ * moveSpeed - dirX * strafe;

        bot.pos[0] += bot.velocity[0] * dt;
        bot.pos[2] += bot.velocity[2] * dt;
      } else {
        bot.velocity[0] *= Math.max(0, 1.0 - 8.0 * dt);
        bot.velocity[2] *= Math.max(0, 1.0 - 8.0 * dt);
      }

      // 4. Resolve Kinematic World Collision & Grounding for Bot (Stairs, Platforms, Ground)
      const botColRes = this.resolvePlayerCollision(bot.pos, bot.velocity, bot.radius || 0.65, bot.height || 1.8);
      if (botColRes) {
        bot.isGrounded = botColRes.isGrounded;
      }
      if (bot.ridingElevatorId) {
        bot.isGrounded = true;
      }

      // AI Shooting Logic: Bot shoots at player ONLY if line of sight is clear!
      bot.fireTimer -= dt;
      if (bot.fireTimer <= 0 && totalDist < 40.0 && isFpsMode && this.isMatchActive) {
        bot.fireTimer = 1.3 + Math.random() * 1.7; // Fire every 1.3s to 3.0s

        this._botEye[0] = bot.pos[0];
        this._botEye[1] = bot.pos[1] + 1.3;
        this._botEye[2] = bot.pos[2];

        const hasLOS = this.checkLineOfSight(this._botEye, this._pEye);

        if (hasLOS && this.botProjectilePool) {
          let proj = null;
          for (let pi = 0; pi < this.botProjectilePool.length; pi++) {
            if (!this.botProjectilePool[pi].active) {
              proj = this.botProjectilePool[pi];
              break;
            }
          }
          if (proj) {
            const invLen = 1.0 / (totalDist || 1.0);
            const aimSpread = 0.06;
            const dirX = (dx * invLen) + (Math.random() - 0.5) * aimSpread;
            const dirY = (dy * invLen) + (Math.random() - 0.5) * aimSpread;
            const dirZ = (dz * invLen) + (Math.random() - 0.5) * aimSpread;

            proj.active = true;
            proj.attackerName = bot.alias;
            this.skyPulseTimer = Math.max(this.skyPulseTimer || 0, 0.45);
            proj.pos[0] = this._botEye[0];
            proj.pos[1] = this._botEye[1];
            proj.pos[2] = this._botEye[2];
            proj.prevPos[0] = this._botEye[0];
            proj.prevPos[1] = this._botEye[1];
            proj.prevPos[2] = this._botEye[2];
            proj.speed = bot.weapon === 'railgun' ? 70.0 : (bot.weapon === 'rocket' ? 32.0 : 45.0);
            proj.velocity[0] = dirX * proj.speed;
            proj.velocity[1] = dirY * proj.speed;
            proj.velocity[2] = dirZ * proj.speed;
            proj.damage = bot.weapon === 'railgun' ? 28.0 : (bot.weapon === 'rocket' ? 38.0 : 18.0);
            proj.color = bot.weapon === 'railgun' ? [0.95, 0.2, 0.95] : (bot.weapon === 'rocket' ? [1.0, 0.5, 0.1] : [0.95, 0.25, 0.20]);
            proj.lifetime = 3.5;
            proj.age = 0.0;
            proj.radius = 0.25;

            if (this.synth) this.synth.play('fire');
            this.log(`🤖 [BOT SHOOTS] ${bot.alias} fired ${bot.weapon.toUpperCase()} at player!`, "warning");
          }
        }
      }
    }

    // 2. Tick Bot Projectiles & Check Collision against Player and Map Geometry Walls
    if (this.botProjectilePool) {
      const numBotProj = this.botProjectilePool.length;
      for (let bpi = 0; bpi < numBotProj; bpi++) {
        const bp = this.botProjectilePool[bpi];
        if (!bp.active) continue;

        if (!bp.prevPos) {
          bp.prevPos = [bp.pos[0], bp.pos[1], bp.pos[2]];
        } else {
          bp.prevPos[0] = bp.pos[0];
          bp.prevPos[1] = bp.pos[1];
          bp.prevPos[2] = bp.pos[2];
        }

        bp.pos[0] += bp.velocity[0] * dt;
        bp.pos[1] += bp.velocity[1] * dt;
        bp.pos[2] += bp.velocity[2] * dt;
        bp.age += dt;

        if (bp.age >= bp.lifetime || bp.pos[1] < -2.0) {
          bp.active = false;
          continue;
        }

        // Wall / Obstacle collision check for bot projectile
        let botProjHitWall = false;
        if (this.sceneEntities) {
          const numEnts = this.sceneEntities.length;
          for (let i = 0; i < numEnts; i++) {
            const ent = this.sceneEntities[i];
            if (ent.trigger || ent.isLight || ent.type === "Kinematic Character" || ent.name === "Player_Character") continue;
            if (ent.layer === "Layer_Light" || ent.layer === "Layer_Trigger") continue;
            if (!ent.pos || !ent.scale) continue;
            if (ent.name && ent.name.toLowerCase().includes("ground") && ent.pos[1] < 0.0) continue;

            if (this.segmentIntersectsAABB(bp.prevPos, bp.pos, ent.pos, ent.scale) ||
                this.pointInAABB(bp.pos, ent.pos, ent.scale, bp.radius || 0.25)) {
              bp.active = false;
              botProjHitWall = true;
              break;
            }
          }
        }
        if (botProjHitWall) continue;

        if (isFpsMode) {
          const dx = bp.pos[0] - this._pFeet[0];
          const dy = bp.pos[1] - (this._pFeet[1] + 0.9);
          const dz = bp.pos[2] - this._pFeet[2];
          const dist = Math.hypot(dx, dy, dz);

          if (dist <= 0.95) {
            // PLAYER WAS HIT BY BOT PROJECTILE!
            bp.active = false;
            this.applyDamageToPlayer(bp.damage, bp.attackerName);
          }
        }
      }
    }

    // 3. Check Player's Projectiles against Bots
    if (this.projectilePool) {
      const numProj = this.projectilePool.length;
      for (let pi = 0; pi < numProj; pi++) {
        const p = this.projectilePool[pi];
        if (!p.active) continue;

        for (let bi = 0; bi < numBots; bi++) {
          const bot = this.active3DBots[bi];
          if (!bot.alive) continue;
          const dx = p.pos[0] - bot.pos[0];
          const dy = p.pos[1] - (bot.pos[1] + 0.9);
          const dz = p.pos[2] - bot.pos[2];
          const dist = Math.hypot(dx, dy, dz);

          if (dist <= bot.radius + p.radius) {
            this._hitPos[0] = p.pos[0];
            this._hitPos[1] = p.pos[1];
            this._hitPos[2] = p.pos[2];
            this.applyDamageToBot(bot, p.damage, this._hitPos, p.velocity);
            p.active = false;
            break;
          }
        }
      }
    }
  }

  spawnBloodSpray(pos, incomingVelocity, count = 20) {
    if (!this.bloodParticlePool) return;
    
    let dx = incomingVelocity ? incomingVelocity[0] : 0;
    let dy = incomingVelocity ? incomingVelocity[1] : 0;
    let dz = incomingVelocity ? incomingVelocity[2] : 0;
    const len = Math.hypot(dx, dy, dz);
    if (len > 0.0001) {
      dx /= len;
      dy /= len;
      dz /= len;
    } else {
      dy = 1.0;
    }

    let spawned = 0;
    for (let i = 0; i < this.bloodParticlePool.length; i++) {
      const p = this.bloodParticlePool[i];
      if (p.active) continue;

      p.active = true;
      p.pos[0] = pos[0] + (Math.random() - 0.5) * 0.15;
      p.pos[1] = pos[1] + (Math.random() - 0.5) * 0.15;
      p.pos[2] = pos[2] + (Math.random() - 0.5) * 0.15;

      const speed = 3.0 + Math.random() * 8.0;
      const spread = 0.6;
      p.velocity[0] = (-dx * 0.4 + (Math.random() - 0.5) * spread) * speed;
      p.velocity[1] = (-dy * 0.4 + (Math.random() - 0.5) * spread + 0.3) * speed;
      p.velocity[2] = (-dz * 0.4 + (Math.random() - 0.5) * spread) * speed;

      p.size = 0.05 + Math.random() * 0.14;
      p.lifetime = 0.35 + Math.random() * 0.45;
      p.age = 0.0;
      
      const r = 0.45 + Math.random() * 0.25;
      const g = Math.random() * 0.04;
      const b = 0.02 + Math.random() * 0.05;
      p.color[0] = r;
      p.color[1] = g;
      p.color[2] = b;

      spawned++;
      if (spawned >= count) break;
    }
  }

  applyDamageToBot(bot, damageAmount, hitPos, projVel) {
    if (!bot.alive) return;
    bot.health = Math.max(0, bot.health - damageAmount);
    bot.hitFlashTimer = 0.3;
    const isDestroyed = bot.health <= 0;

    this.spawnBloodSpray(hitPos, projVel, isDestroyed ? 35 : 18);

    if (isDestroyed) {
      bot.alive = false;
      bot.respawnTimer = 4.0;
      bot.deaths++;
    }

    this.totalDamageDealt += damageAmount;
    this.triggerHitmarker();
    this.spawnFloatingDamageNumber(hitPos, damageAmount, isDestroyed);

    // Play a custom zombie grunting sound when damaged
    if (this.synth) {
      this.synth.playZombieSound();
    }

    const evt = {
      time: new Date().toLocaleTimeString(),
      targetName: bot.alias,
      damageGroup: `AI Bot (${bot.team})`,
      damageAmount: damageAmount,
      remainingHealth: bot.health,
      maxHealth: bot.maxHealth,
      hitPoint: hitPos,
      isDestroyed: isDestroyed
    };
    this.damageEvents.unshift(evt);
    if (this.damageEvents.length > 60) this.damageEvents.pop();

    this.log(`🎯 [PLAYER HIT BOT] Hit "${bot.alias}" | DMG: -${damageAmount.toFixed(0)} | Bot HP: ${bot.health.toFixed(0)}/${bot.maxHealth}`, isDestroyed ? "success" : "warning");

    if (isDestroyed) {
      if (this.synth) this.synth.play('megahealth');
      if (this.speechAnnouncer) this.speechAnnouncer.announceBotKill(bot.alias);
      this.showPickupToast("🎯 BOT ELIMINATED", `You killed ${bot.alias}! (+100 PTS)`, "powerup");
      this.log(`💥 [ELIMINATION] You eliminated AI Combat Bot "${bot.alias}"! Respawning in 4s...`, "success");
    }

    this.updateDamageEventsUI();
  }

  triggerPlayerDamageFlash() {
    const flash = document.getElementById('fps-damage-flash');
    if (!flash) return;
    flash.classList.remove('active');
    void flash.offsetWidth;
    flash.classList.add('active');
    setTimeout(() => flash.classList.remove('active'), 220);
  }

  applyDamageToPlayer(damageAmount, attackerName = 'Enemy Bot') {
    if (!this.isMatchActive) return;
    let absorbPct = 0.50;
    if (this.playerArmorType === 'red') absorbPct = 0.75;
    else if (this.playerArmorType === 'yellow') absorbPct = 0.60;

    let armorDmg = 0;
    if (this.playerArmor > 0) {
      armorDmg = Math.min(this.playerArmor, damageAmount * absorbPct);
      this.playerArmor -= armorDmg;
    }
    let hpDmg = damageAmount - armorDmg;
    this.playerHealth = Math.max(0, this.playerHealth - hpDmg);

    this.updateFpsPlayerHud();
    this.triggerPlayerDamageFlash();
    if (this.synth) this.synth.play('damage');

    this.log(`⚠️ [PLAYER HIT] Took -${damageAmount.toFixed(0)} HP damage from ${attackerName}! (HP: ${this.playerHealth.toFixed(0)} | AP: ${this.playerArmor.toFixed(0)})`, "danger");

    if (this.playerHealth <= 0) {
      this.handlePlayerDeath(attackerName);
    }
  }

  handlePlayerDeath(attackerName) {
    if (this.synth) this.synth.play('teleport');
    if (this.speechAnnouncer) this.speechAnnouncer.announcePlayerDeath(attackerName);
    this.showPickupToast("💥 YOU WERE ELIMINATED", `Killed by [${attackerName}]! Respawning...`, "health");
    this.log(`💀 [PLAYER DIED] Slain in combat by ${attackerName}! Respawning at spawn pad...`, "danger");

    setTimeout(() => {
      this.playerHealth = 100.0;
      this.playerArmor = 50.0;
      this.playerArmorType = 'green';
      const spawns = [[0, 0, 2], [-8, 0, -8], [8, 0, -8], [0, 1.8, 10]];
      const sp = spawns[Math.floor(Math.random() * spawns.length)];
      this.state.camPos[0] = sp[0];
      this.state.camPos[1] = sp[1] + 1.7;
      this.state.camPos[2] = sp[2];
      this.updateFpsPlayerHud();
      this.showPickupToast("⚡ RESPAWNED IN ARENA", "Fight back and eliminate the bots!", "powerup");
    }, 2000);
  }

  updateElevators(dt) {
    if (!this.elevators || this.elevators.length === 0) return;

    const pc = this.playerController;
    let playerPos = pc ? pc.pos : [this.state.camPos[0], this.state.camPos[1] - 1.7, this.state.camPos[2]];

    this.elevators.forEach((el) => {
      const prevY = el.pos[1];

      if (el.pauseTimer > 0) {
        el.pauseTimer -= dt;
      } else {
        const speed = el.speed || 3.0;
        if (el.movingUp) {
          el.pos[1] += speed * dt;
          if (el.pos[1] >= el.endY) {
            el.pos[1] = el.endY;
            el.movingUp = false;
            el.pauseTimer = 1.6;
          }
        } else {
          el.pos[1] -= speed * dt;
          if (el.pos[1] <= el.startY) {
            el.pos[1] = el.startY;
            el.movingUp = true;
            el.pauseTimer = 1.6;
          }
        }
      }

      const deltaY = el.pos[1] - prevY;

      // Sync entity in sceneEntities
      const entity = this.sceneEntities.find(e => e.isElevator && e.elevatorId === el.id);
      if (entity) {
        entity.pos[1] = el.pos[1];
      }

      // Check if player is standing on this elevator platform
      if (Math.abs(deltaY) > 0.0001 && playerPos) {
        const halfW = el.scale[0] * 0.5 + 0.6;
        const halfD = el.scale[2] * 0.5 + 0.6;
        const topY = el.pos[1] + el.scale[1] * 0.5;

        const onX = Math.abs(playerPos[0] - el.pos[0]) <= halfW;
        const onZ = Math.abs(playerPos[2] - el.pos[2]) <= halfD;
        const onY = playerPos[1] >= topY - 0.40 && playerPos[1] <= topY + 0.90;

        if (onX && onZ && onY) {
          if (pc) {
            pc.pos[1] += deltaY;
            pc.isGrounded = true;
          }
          this.state.camPos[1] += deltaY;
        }
      }

      // Check if any active 3D AI Combat Bots are standing on this elevator platform
      if (this.active3DBots && Math.abs(deltaY) > 0.0001) {
        const halfW = el.scale[0] * 0.5 + 0.35;
        const halfD = el.scale[2] * 0.5 + 0.35;
        const topY = el.pos[1] + el.scale[1] * 0.5;

        for (let bi = 0; bi < this.active3DBots.length; bi++) {
          const bot = this.active3DBots[bi];
          if (!bot.alive) continue;
          const onX = Math.abs(bot.pos[0] - el.pos[0]) <= halfW;
          const onZ = Math.abs(bot.pos[2] - el.pos[2]) <= halfD;
          const onY = bot.pos[1] >= topY - 0.55 && bot.pos[1] <= topY + 1.20;

          if (onX && onZ && onY) {
            bot.pos[1] += deltaY;
            bot.velocity[1] = 0;
            bot.isGrounded = true;
            bot.ridingElevatorId = el.id;
          } else if (bot.ridingElevatorId === el.id && (!onX || !onZ)) {
            bot.ridingElevatorId = null;
          }
        }
      }
    });
  }

  updateTeleporters(dt) {
    if (!this.teleporters || this.teleporters.length === 0) return;

    const pc = this.playerController;
    let playerPos = pc ? pc.pos : [this.state.camPos[0], this.state.camPos[1] - 1.7, this.state.camPos[2]];

    this.teleporters.forEach((tp) => {
      if (tp.cooldown > 0) {
        tp.cooldown -= dt;
        return;
      }

      const dx = playerPos[0] - tp.pos[0];
      const dy = playerPos[1] - tp.pos[1];
      const dz = playerPos[2] - tp.pos[2];
      const distSq = dx * dx + dy * dy + dz * dz;
      const triggerRadius = tp.radius || 1.8;

      if (distSq <= triggerRadius * triggerRadius && Math.abs(dy) <= 2.2) {
        const target = tp.targetPos;
        if (!target) return;

        if (pc) {
          pc.pos[0] = target[0];
          pc.pos[1] = target[1];
          pc.pos[2] = target[2];
          pc.velocity[0] = 0;
          pc.velocity[1] = 0;
          pc.velocity[2] = 0;
        }

        this.state.camPos[0] = target[0];
        this.state.camPos[1] = target[1] + 1.7;
        this.state.camPos[2] = target[2];
        this.state.fpsVelocityY = 0.0;

        tp.cooldown = 1.5;
        // Suppress destination teleporters within 3.5m so player isn't immediately bounced back
        this.teleporters.forEach(otherTp => {
          const tdx = otherTp.pos[0] - target[0];
          const tdy = otherTp.pos[1] - target[1];
          const tdz = otherTp.pos[2] - target[2];
          if (tdx * tdx + tdy * tdy + tdz * tdz < 16.0) {
            otherTp.cooldown = 1.5;
          }
        });

        if (this.synth) this.synth.play('teleport');
        this.showPickupToast("⚡ QUANTUM TELEPORT", `Warped to: [${target.map(v=>v.toFixed(1)).join(', ')}]`, "powerup");
        this.log(`Teleported via "${tp.name}" to [${target.join(', ')}]`, "success");

        // Broadcast teleport event across network transport
        if (this.net) this.net.sendTeleportEvent(tp.id, target);
      }
    });
  }

  initNetworkSystem() {
    this.net = globalNetworkManager;
    this.remotePlayers = new Map();
    this.lastNetTick = 0;

    // Listen to network manager events
    this.net.on('status', (evt) => {
      this.updateNetworkTelemetryUI(evt);
    });

    this.net.on('ping', (pingMs) => {
      const pingBadge = document.getElementById('net-ping-badge');
      if (pingBadge) pingBadge.textContent = `${pingMs} ms`;
      const telemPing = document.getElementById('net-telemetry-ping');
      if (telemPing) telemPing.textContent = `${pingMs} ms`;
    });

    this.net.on('playerTransform', (data) => {
      if (!data) return;
      const peerId = data.id || 'remote_peer';
      if (peerId === this.net.localPlayerId) return;
      const prev = this.remotePlayers.get(peerId);
      const rosterMatch = Array.isArray(this.serverLobbyPlayers)
        ? this.serverLobbyPlayers.find(p => p.id === peerId)
        : null;
      this.remotePlayers.set(peerId, {
        alias: (rosterMatch && rosterMatch.name) || (prev && prev.alias) || peerId,
        team: 'FFA',
        pos: data.pos,
        rot: data.rot,
        lastUpdate: performance.now()
      });
      if (typeof this.updateFpsGameplayHubBar === 'function') this.updateFpsGameplayHubBar();
    });

    this.net.on('lobby:state', (state) => {
      if (state && Array.isArray(state.players)) {
        this.serverLobbyPlayers = state.players;
        if (typeof this.renderFpsLobbyPlayers === 'function') this.renderFpsLobbyPlayers();
        if (typeof this.updateFpsGameplayHubBar === 'function') this.updateFpsGameplayHubBar();
      }
    });

    this.net.on('playerFire', (data) => {
      if (!data) return;
      if (data.id && data.id === this.net.localPlayerId) return;
      if (this.synth) this.synth.play('fire');
      this.spawnProjectile(data.origin || [0, 2, 0], data.dir || [0, 0, -1], data.weapon || 'plasma');
    });

    this.net.on('worldElevator', (data) => {
      if (!data || !this.elevators) return;
      const el = this.elevators.find(e => e.id === data.id);
      if (el) {
        el.pos[1] = data.y;
        el.movingUp = data.up;
      }
    });

    this.net.on('worldTeleport', (data) => {
      if (this.synth) this.synth.play('teleport');
      this.showPickupToast("⚡ REMOTE TELEPORT", `Peer ${data.playerId} warped via portal`, "powerup");
    });

    // Wire UI Controls
    const transportSelect = document.getElementById('net-transport-select');
    if (transportSelect) {
      transportSelect.value = this.net.transportName;
      transportSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        this.net.switchTransport(val);
        this.log(`Switched Network Transport to: ${val.toUpperCase()}`, "info");
      });
    }

    const mediaServerSelect = document.getElementById('net-mediaserver-select');
    if (mediaServerSelect) {
      mediaServerSelect.value = this.net.mediaServer;
      mediaServerSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        this.net.switchMediaServer(val);
        this.log(`Switched Media Server backend to: ${val.toUpperCase()}`, "info");
      });
    }

    const chkFallback = document.getElementById('chk-net-autofallback');
    if (chkFallback) {
      chkFallback.checked = this.net.isAutoFallbackEnabled;
      chkFallback.addEventListener('change', (e) => {
        this.net.isAutoFallbackEnabled = e.target.checked;
      });
    }

    const chkBinary = document.getElementById('chk-net-binary');
    if (chkBinary) {
      chkBinary.checked = this.net.config.enableBinaryPackets;
      chkBinary.addEventListener('change', (e) => {
        this.net.config.enableBinaryPackets = e.target.checked;
      });
    }

    // Initialize Network Manager
    this.net.init();
    this.updateNetworkTelemetryUI({ state: 'connecting', message: 'Initializing Network Transport...' });
  }

  updateNetworkTelemetryUI(evt) {
    const headerPill = document.getElementById('net-header-status-text');
    if (headerPill) {
      headerPill.textContent = `Net: ${this.net.transportName.toUpperCase()} / ${this.net.mediaServer.toUpperCase()}`;
    }

    const badge = document.getElementById('net-transport-badge');
    if (badge) {
      badge.textContent = `${this.net.transportName.toUpperCase()} (${this.net.mediaServer.toUpperCase()})`;
    }

    const statusEl = document.getElementById('net-telemetry-status');
    if (statusEl) {
      statusEl.textContent = (evt.state || 'CONNECTED').toUpperCase();
      statusEl.style.color = evt.state === 'connected' ? '#10b981' : (evt.state === 'error' ? '#ef4444' : '#f59e0b');
    }
  }

  tickNetworkSync(now) {
    if (!this.net || !this.net.activeTransport || !this.net.activeTransport.connected) return;

    // Send transform snapshot at snapshotRateHz (30 Hz = every 33.3ms)
    const interval = 1000 / (this.net.config.snapshotRateHz || 30);
    if (now - this.lastNetTick >= interval) {
      this.lastNetTick = now;

      const pc = this.playerController;
      const pos = pc ? pc.pos : [this.state.camPos[0], this.state.camPos[1] - 1.7, this.state.camPos[2]];
      const rot = [0, this.state.camYaw || 0, this.state.camPitch || 0];

      this.net.sendTransform(pos, rot, 0);
    }
  }

  initFpsStartupMenu() {
    if (this.fpsMenuInitialized) return;
    this.fpsMenuInitialized = true;

    const fpsOverlay = document.getElementById('fps-startup-overlay');

    const btnOpen = document.getElementById('btn-open-fps-menu');
    const btnClose = document.getElementById('btn-close-fps-menu');
    const btnStart = document.getElementById('btn-start-fps-match');

    const mapCards = document.querySelectorAll('#fps-map-select-grid .fps-map-card');
    const loadoutBtns = document.querySelectorAll('.fps-loadout-btn');
    const playerNameInput = document.getElementById('fps-player-name');
    const playerSkinSelect = document.getElementById('fps-player-skin');
    const playerTeamSelect = document.getElementById('fps-player-team');

    const btnAddBot = document.getElementById('btn-fps-add-bot');
    const btnClearBots = document.getElementById('btn-fps-clear-bots');
    const btnSyncLobby = document.getElementById('btn-fps-sync-lobby');

    this.fpsBots = [
      { alias: 'Bot_Phantam', skin: 'Phantam', ping: 5, isBot: true, team: 'Red' },
      { alias: 'Bot_Anarki', skin: 'Anarki', ping: 8, isBot: true, team: 'Blue' }
    ];

    this.selectedFpsMap = 'q3dm17';
    this.selectedFpsWeapon = 'plasma';
    this.fpsGameMode = this.fpsGameMode || 'single';

    // Gameplay HUB Mode Selection (Single Player vs Multiplayer Free-Area FFA Only)
    const modeCards = document.querySelectorAll('#fps-mode-selector .fps-mode-card');
    modeCards.forEach(card => {
      card.addEventListener('click', () => {
        const mode = card.dataset.fpsMode === 'multiplayer' ? 'multiplayer' : 'single';
        this.setFpsGameMode(mode);
      });
    });
    this.setFpsGameMode(this.fpsGameMode);

    // Map selection
    mapCards.forEach(card => {
      card.addEventListener('click', () => {
        mapCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        this.selectedFpsMap = card.dataset.map;
        this.currentMapId = this.selectedFpsMap;
        this.log(`FPS Arena Map set to [${this.selectedFpsMap}]`, "cpp");
      });
    });

    // Weapon Loadout selection
    loadoutBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        loadoutBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedFpsWeapon = btn.dataset.weapon;
        if (this.selectedFpsWeapon === 'rocket') {
          this.weaponConfig = { type: 'rocket', name: 'Rocket Launcher', damage: 85.0, speed: 38.0, lifetime: 4.0, color: [0.95, 0.45, 0.10] };
        } else if (this.selectedFpsWeapon === 'railgun') {
          this.weaponConfig = { type: 'railgun', name: 'Electro-Railgun', damage: 100.0, speed: 120.0, lifetime: 2.0, color: [0.90, 0.15, 0.95] };
        } else if (this.selectedFpsWeapon === 'hmg') {
          this.weaponConfig = { type: 'hmg', name: 'Heavy Machine Gun', damage: 15.0, speed: 65.0, lifetime: 2.5, color: [0.95, 0.85, 0.15] };
        } else {
          this.weaponConfig = { type: 'plasma', name: 'High-Yield Plasma Bolt', damage: 25.0, speed: 50.0, lifetime: 3.0, color: [0.06, 0.85, 0.95] };
        }
        this.updateHUDWeaponStats();
      });
    });

    // Open / Close actions
    if (btnOpen) {
      btnOpen.addEventListener('click', (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        this.showFpsStartupMenu();
      });
      btnOpen.onclick = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        this.showFpsStartupMenu();
      };
    }

    if (btnClose) {
      btnClose.addEventListener('click', (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        this.hideFpsStartupMenu();
      });
      btnClose.onclick = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        this.hideFpsStartupMenu();
      };
    }

    // Add Bot
    if (btnAddBot) {
      btnAddBot.addEventListener('click', () => {
        const botNames = ['Visor_AI', 'Sarge_Bot', 'Slayer_Bot', 'Xero_Bot', 'Doom_Bot'];
        const skins = ['Visor', 'Sarge', 'Doom', 'Phantam'];
        const randomName = botNames[Math.floor(Math.random() * botNames.length)] + '_' + (this.fpsBots.length + 1);
        const randomSkin = skins[Math.floor(Math.random() * skins.length)];
        this.fpsBots.push({ alias: randomName, skin: randomSkin, ping: Math.floor(Math.random() * 8) + 4, isBot: true, team: Math.random() > 0.5 ? 'Red' : 'Blue' });
        this.renderFpsLobbyPlayers();
        this.log(`Added AI Combat Bot: ${randomName}`, "info");
        if (this.synth) this.synth.play('pickup');
      });
    }

    // Clear Bots
    if (btnClearBots) {
      btnClearBots.addEventListener('click', () => {
        this.fpsBots = [];
        this.renderFpsLobbyPlayers();
        this.log(`Cleared all AI Bots from match lobby.`, "info");
      });
    }

    // Refresh State
    if (btnSyncLobby) {
      btnSyncLobby.addEventListener('click', () => {
        this.fetchLobbyStateFromServer();
      });
    }

    // Set up audio change listeners
    const musicToggle = document.getElementById('fps-music-toggle');
    const sfxToggle = document.getElementById('fps-sfx-toggle');
    const zombieDensitySelect = document.getElementById('fps-zombie-density');

    const updateAudioSettings = () => {
      const musicOn = musicToggle ? musicToggle.value === 'on' : true;
      const sfxOn = sfxToggle ? sfxToggle.value === 'on' : true;
      const density = zombieDensitySelect ? zombieDensitySelect.value : 'high';
      if (this.synth) {
        this.synth.updateSettings(musicOn, sfxOn, density);
      }
    };

    if (musicToggle) musicToggle.addEventListener('change', updateAudioSettings);
    if (sfxToggle) sfxToggle.addEventListener('change', updateAudioSettings);
    if (zombieDensitySelect) zombieDensitySelect.addEventListener('change', updateAudioSettings);

    // 3D GLB Combat Model Select (Monster / Soldier)
    const glbModelSelect = document.getElementById('fps-model-glb-select');
    if (glbModelSelect) {
      glbModelSelect.value = this.currentGlbModel || '/assets/models/character2/monster.glb';
      glbModelSelect.addEventListener('change', (e) => {
        const selectedPath = e.target.value;
        this.loadSoldierGLB(selectedPath);
        this.log(`Switched 3D GLB Combat Model to: [${selectedPath}]`, "info");
      });
    }

    if (playerSkinSelect) {
      playerSkinSelect.addEventListener('change', () => {
        const val = playerSkinSelect.value;
        if (val === 'soldier') {
          if (glbModelSelect) glbModelSelect.value = '/assets/models/character1/soldier.glb';
          this.loadSoldierGLB('/assets/models/character1/soldier.glb');
        } else if (val === 'Mutant') {
          if (glbModelSelect) glbModelSelect.value = '/assets/models/character2/monster.glb';
          this.loadSoldierGLB('/assets/models/character2/monster.glb');
        }
      });
    }

    // Render & Material Profile Select
    const matProfileSelect = document.getElementById('fps-material-profile-select');
    if (matProfileSelect) {
      matProfileSelect.value = this.state.activeShader === 2 ? 'normals' : (this.state.fpsCheapMaterial ? 'cheap' : 'filament_pbr');
      matProfileSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val === 'normals') this.setShaderProgram(2);
        else if (val === 'cheap') this.setShaderProgram(4);
        else this.setShaderProgram(0);
      });
    }

    // Sky Backdrop Select
    const skyFxSelect = document.getElementById('fps-sky-fx-select');
    if (skyFxSelect) {
      skyFxSelect.value = this.state.fpsSkyFX || 'minimal';
      skyFxSelect.addEventListener('change', (e) => {
        this.toggleSkyFX(e.target.value);
      });
    }

    // Top HUD Quick Sky FX & Render Mode Toggle Buttons
    const btnSkyToggle = document.getElementById('btn-fps-sky-fx-toggle');
    if (btnSkyToggle) {
      btnSkyToggle.addEventListener('click', () => {
        this.toggleSkyFX();
      });
    }
    const btnHubRender = document.getElementById('btn-fps-hub-render');
    if (btnHubRender) {
      btnHubRender.addEventListener('click', () => {
        this.toggleCheapMaterial();
      });
    }

    // Shoot / Fire Trigger Option Select
    const fireTriggerSelect = document.getElementById('fps-fire-trigger-select');
    if (fireTriggerSelect) {
      fireTriggerSelect.value = this.fpsFireOption;
      fireTriggerSelect.addEventListener('change', (e) => {
        this.fpsFireOption = e.target.value;
        const hudTrigger = document.getElementById('hud-fire-trigger');
        if (hudTrigger) {
          if (this.fpsFireOption === 'both') hudTrigger.textContent = 'Click / Dbl-Tap / [E]';
          else if (this.fpsFireOption === 'dblclick') hudTrigger.textContent = 'Dbl-Click / Dbl-Tap';
          else if (this.fpsFireOption === 'click') hudTrigger.textContent = 'Single Click / Tap';
          else hudTrigger.textContent = 'Keys [E], [Enter] & Button';
        }
        this.log(`FPS Fire Trigger Option set to: ${this.fpsFireOption}`, "info");
      });
    }

    // On-Screen Shoot Button Display Select
    const fireBtnDisplaySelect = document.getElementById('fps-fire-button-display');
    if (fireBtnDisplaySelect) {
      fireBtnDisplaySelect.value = this.fpsFireBtnMode;
      fireBtnDisplaySelect.addEventListener('change', (e) => {
        this.fpsFireBtnMode = e.target.value;
        if (this.updateFPSOverlays) this.updateFPSOverlays();
        this.log(`FPS On-Screen Fire Button mode set to: ${this.fpsFireBtnMode}`, "info");
      });
    }

    // Start Match
    if (btnStart) {
      btnStart.addEventListener('click', (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        this.startFpsMatch();
      });
      btnStart.onclick = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        this.startFpsMatch();
      };
    }

    // Listen to network lobbyStateUpdate if emitted
    if (this.net) {
      this.net.on('lobbyState', (state) => {
        if (state && state.players) {
          this.serverLobbyPlayers = state.players;
          this.renderFpsLobbyPlayers();
        }
      });
    }
  }

  setFpsGameMode(mode) {
    this.fpsGameMode = mode === 'multiplayer' ? 'multiplayer' : 'single';
    const isMulti = this.fpsGameMode === 'multiplayer';

    document.querySelectorAll('#fps-mode-selector .fps-mode-card').forEach(card => {
      card.classList.toggle('active', card.dataset.fpsMode === this.fpsGameMode);
    });

    const teamSelect = document.getElementById('fps-player-team');
    const ffaLockNote = document.getElementById('fps-ffa-lock-note');
    const netLobbyStatus = document.getElementById('fps-net-lobby-status');
    const btnAddBot = document.getElementById('btn-fps-add-bot');
    const btnClearBots = document.getElementById('btn-fps-clear-bots');

    if (teamSelect) {
      if (isMulti) {
        teamSelect.value = 'FFA';
        teamSelect.disabled = true;
      } else {
        teamSelect.disabled = false;
      }
    }
    if (ffaLockNote) {
      ffaLockNote.style.display = isMulti ? 'inline-block' : 'none';
    }
    if (netLobbyStatus) {
      netLobbyStatus.textContent = isMulti ? 'ONLINE FREE-AREA (FFA ONLY)' : 'SINGLE PLAYER ARENA READY';
    }
    if (btnAddBot) btnAddBot.style.display = isMulti ? 'none' : '';
    if (btnClearBots) btnClearBots.style.display = isMulti ? 'none' : '';

    if (isMulti) {
      this.fetchLobbyStateFromServer();
    }

    this.renderFpsLobbyPlayers();
    this.updateFpsGameplayHubBar();
  }

  updateFpsGameplayHubBar() {
    const modeTagEl = document.getElementById('fps-hub-mode-tag');
    const combatantsEl = document.getElementById('fps-hub-combatants');
    const dmgEl = document.getElementById('fps-hub-dmg');
    const isMulti = this.fpsGameMode === 'multiplayer';

    if (modeTagEl) {
      modeTagEl.textContent = isMulti ? 'MULTIPLAYER • FREE-AREA (FFA)' : 'SINGLE PLAYER';
      modeTagEl.classList.toggle('ffa', isMulti);
    }
    if (combatantsEl) {
      if (isMulti) {
        const peerCount = this.remotePlayers ? this.remotePlayers.size : 0;
        combatantsEl.textContent = `🌐 ${peerCount + 1} In Area (FFA)`;
      } else {
        const botCount = this.active3DBots ? this.active3DBots.length : 0;
        combatantsEl.textContent = `🤖 ${botCount} Bots`;
      }
    }
    if (dmgEl) {
      dmgEl.textContent = `💥 ${(this.totalDamageDealt || 0).toFixed(0)} DMG`;
    }
  }

  startFpsMatch() {
    const playerNameInput = document.getElementById('fps-player-name');
    const playerSkinSelect = document.getElementById('fps-player-skin');
    const playerTeamSelect = document.getElementById('fps-player-team');

    const isMulti = this.fpsGameMode === 'multiplayer';
    const name = (playerNameInput ? playerNameInput.value.trim() : '') || 'Ranger';
    const skin = playerSkinSelect ? playerSkinSelect.value : 'Mutant';
    const team = isMulti ? 'FFA' : (playerTeamSelect ? playerTeamSelect.value : 'Red');

    this.hideFpsStartupMenu();
    this.isMatchActive = true;
    window.isMatchActive = true;

    if (typeof this.loadQuakeMap === 'function') {
      this.loadQuakeMap(this.selectedFpsMap || 'q3dm17', true);
    }

    // Audio settings & music
    const musicToggle = document.getElementById('fps-music-toggle');
    const sfxToggle = document.getElementById('fps-sfx-toggle');
    const zombieDensitySelect = document.getElementById('fps-zombie-density');
    const musicOn = musicToggle ? musicToggle.value === 'on' : true;
    const sfxOn = sfxToggle ? sfxToggle.value === 'on' : true;
    const density = zombieDensitySelect ? zombieDensitySelect.value : 'high';
    if (this.synth) {
      this.synth.updateSettings(musicOn, sfxOn, density);
      this.synth.startMusic();
    }

    if (this.speechAnnouncer) {
      this.speechAnnouncer.announceMatchStart();
    }

    this.sync3DBotsFromLobby();
    this.state.cameraMode = 3; // FPS Mode
    const camSelect = document.getElementById('camera-mode-select');
    if (camSelect) camSelect.value = "3";

    if (this.updateFPSOverlays) {
      this.updateFPSOverlays();
    }
    this.updateFpsGameplayHubBar();

    // Lock mouse
    try {
      this.canvas.requestPointerLock?.();
    } catch(e) {}

    if (this.synth) this.synth.play('teleport');
    const modeSummary = isMulti ? 'Multiplayer Free-Area (FFA)' : 'Single Player Arena';
    this.showPickupToast("🔫 ARENA MATCH STARTED", `${modeSummary} — [${name}] Ready!`, "powerup");
    this.log(`Match Started! Mode: ${modeSummary} | Player: ${name} (${team}) | Map: ${this.selectedFpsMap || 'q3dm17'}`, "success");

    // Broadcast Free-Area join event over NetworkManager
    if (isMulti && this.net) {
      this.net.send('lobby:join', {
        id: this.net.localPlayerId,
        name: name,
        skin: skin,
        team: 'FFA',
        mode: 'multiplayer',
        area: 'free-area',
        map: this.selectedFpsMap || 'q3dm17'
      });
    }
  }

  setShaderProgram(shaderIdx) {
    const idx = parseInt(shaderIdx, 10);
    this.state.activeShader = (!isNaN(idx) && idx >= 0 && idx < this.programs.length) ? idx : 0;
    this.state.fpsCheapMaterial = (this.state.activeShader === 4 || this.state.activeShader === 2);
    this.updateShaderUI();
    const names = [
      "Filament Standard PBR",
      "GLES3 Standard Derivatives Wireframe",
      "Normal Vector Render (Vertex Normals)",
      "Fresnel Hologram Pulse",
      "Mobile Cheap Material (Blinn-Lambert)"
    ];
    this.log(`Switched active Shader Program to #${this.state.activeShader} (${names[this.state.activeShader] || 'Active'})`, "info");
  }

  toggleCheapMaterial(forceState) {
    let targetShader;
    if (typeof forceState === 'string') {
      targetShader = forceState === 'normals' ? 2 : (forceState === 'cheap' ? 4 : 0);
    } else if (forceState !== undefined) {
      targetShader = forceState ? 4 : 0;
    } else {
      targetShader = (this.state.activeShader === 2) ? 4 : ((this.state.activeShader === 4) ? 0 : 2);
    }
    this.setShaderProgram(targetShader);
  }

  updateShaderUI() {
    const btnCheap = document.getElementById('btn-fps-cheap-mat-toggle');
    const btnHubRender = document.getElementById('btn-fps-hub-render');
    if (btnCheap) {
      if (this.state.activeShader === 2) {
        btnCheap.textContent = "📐 Render: Normal";
        btnCheap.style.background = "rgba(56, 189, 248, 0.22)";
        btnCheap.style.borderColor = "#38bdf8";
        btnCheap.style.color = "#38bdf8";
      } else if (this.state.activeShader === 4) {
        btnCheap.textContent = "⚡ Render: Cheap";
        btnCheap.style.background = "rgba(16, 185, 129, 0.25)";
        btnCheap.style.borderColor = "#10b981";
        btnCheap.style.color = "#34d399";
      } else if (this.state.activeShader === 0) {
        btnCheap.textContent = "✨ Render: PBR";
        btnCheap.style.background = "rgba(147, 51, 234, 0.25)";
        btnCheap.style.borderColor = "#a855f7";
        btnCheap.style.color = "#c084fc";
      } else {
        const names = ["Filament PBR", "Wireframe HUD", "Normal Render", "Hologram FX", "Cheap Mat"];
        btnCheap.textContent = `🎨 ${names[this.state.activeShader] || 'Shader Active'}`;
        btnCheap.style.background = "rgba(56, 189, 248, 0.25)";
        btnCheap.style.borderColor = "#38bdf8";
        btnCheap.style.color = "#38bdf8";
      }
    }
    if (btnHubRender) {
      btnHubRender.textContent = this.state.activeShader === 2 ? "📐 Normal" : (this.state.activeShader === 4 ? "⚡ Cheap" : "✨ PBR");
    }

    const shaderSelect = document.getElementById('shader-select');
    if (shaderSelect && shaderSelect.value !== String(this.state.activeShader)) {
      shaderSelect.value = String(this.state.activeShader);
    }

    const matProfileSelect = document.getElementById('fps-material-profile-select');
    if (matProfileSelect) {
      matProfileSelect.value = this.state.activeShader === 2 ? 'normals' : (this.state.activeShader === 4 ? 'cheap' : 'filament_pbr');
    }
  }

  toggleSkyFX(mode) {
    if (mode) {
      this.state.fpsSkyFX = mode;
    } else {
      if (this.state.fpsSkyFX === 'minimal') this.state.fpsSkyFX = 'pristine';
      else if (this.state.fpsSkyFX === 'pristine') this.state.fpsSkyFX = 'cosmic';
      else if (this.state.fpsSkyFX === 'cosmic') this.state.fpsSkyFX = 'crazy';
      else this.state.fpsSkyFX = 'minimal';
    }

    const btnSky = document.getElementById('btn-fps-sky-fx-toggle');
    if (btnSky) {
      if (this.state.fpsSkyFX === 'minimal') {
        btnSky.textContent = "🌑 Sky: Neutral";
        btnSky.style.background = "rgba(148, 163, 184, 0.2)";
        btnSky.style.borderColor = "#64748b";
        btnSky.style.color = "#cbd5e1";
      } else if (this.state.fpsSkyFX === 'crazy') {
        btnSky.textContent = "🌌 Sky: Crazy";
        btnSky.style.background = "rgba(14, 165, 233, 0.25)";
        btnSky.style.borderColor = "#0ea5e9";
        btnSky.style.color = "#38bdf8";
      } else if (this.state.fpsSkyFX === 'cosmic') {
        btnSky.textContent = "✨ Sky: Cosmic";
        btnSky.style.background = "rgba(168, 85, 247, 0.25)";
        btnSky.style.borderColor = "#a855f7";
        btnSky.style.color = "#c084fc";
      } else {
        btnSky.textContent = "🌤️ Sky: Pristine";
        btnSky.style.background = "rgba(52, 211, 153, 0.25)";
        btnSky.style.borderColor = "#34d399";
        btnSky.style.color = "#6ee7b7";
      }
    }

    const skyFxSelect = document.getElementById('fps-sky-fx-select');
    if (skyFxSelect) skyFxSelect.value = this.state.fpsSkyFX;

    this.log(`🌑 Sky Backdrop set to: [${this.state.fpsSkyFX.toUpperCase()}]`, "info");
  }

  renderSkyDome(gl, viewProjMatrix, camPos, timestamp) {
    const skyTex = this.textureCatalog['sky1'];
    if (!skyTex || !this.skyMesh || !this.skyProg) return;

    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(this.skyProg.prog);
    gl.bindVertexArray(this.skyMesh.vao);

    const skyScale = 160.0;
    this.instanceMatrix[0] = skyScale; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = 0; this.instanceMatrix[3] = 0;
    this.instanceMatrix[4] = 0; this.instanceMatrix[5] = skyScale; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
    this.instanceMatrix[8] = 0; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = skyScale; this.instanceMatrix[11] = 0;
    this.instanceMatrix[12] = camPos[0];
    this.instanceMatrix[13] = camPos[1];
    this.instanceMatrix[14] = camPos[2];
    this.instanceMatrix[15] = 1;

    gl.uniformMatrix4fv(this.skyProg.uModel, false, this.instanceMatrix);
    gl.uniformMatrix4fv(this.skyProg.uViewProj, false, viewProjMatrix);
    if (this.skyProg.uCamPos) gl.uniform3fv(this.skyProg.uCamPos, camPos);
    if (this.skyProg.uTime) gl.uniform1f(this.skyProg.uTime, timestamp * 0.001);
    if (this.skyProg.uSkyPulse) gl.uniform1f(this.skyProg.uSkyPulse, this.skyPulseTimer || 0.0);
    const skyMode = (this.state.fpsSkyFX === 'pristine') ? 0 : (this.state.fpsSkyFX === 'cosmic' ? 1 : 2);
    if (this.skyProg.uSkyMode) gl.uniform1i(this.skyProg.uSkyMode, skyMode);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, skyTex);
    if (this.skyProg.uSkyTex) gl.uniform1i(this.skyProg.uSkyTex, 2);

    gl.drawElements(gl.TRIANGLES, this.skyMesh.indexCount, this.skyMesh.indexType || gl.UNSIGNED_SHORT, 0);

    gl.depthMask(true);
    if (this.state.cullFace) gl.enable(gl.CULL_FACE);
  }

  drawGunPart(progInfo, mesh, pPos, cF, cR, cU, fOffset, rOffset, uOffset, sx, sy, sz, col, rough, metal, wMatType = 0, wNoise = 1.0, wClearCoat = 0.0, wBump = 0.0) {
    if (!mesh) return;
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);
    const px = pPos[0] + cF[0] * fOffset + cR[0] * rOffset + cU[0] * uOffset;
    const py = pPos[1] + cF[1] * fOffset + cR[1] * rOffset + cU[1] * uOffset;
    const pz = pPos[2] + cF[2] * fOffset + cR[2] * rOffset + cU[2] * uOffset;

    this.instanceMatrix[0] = cR[0] * sx;
    this.instanceMatrix[1] = cR[1] * sx;
    this.instanceMatrix[2] = cR[2] * sx;
    this.instanceMatrix[3] = 0;

    this.instanceMatrix[4] = cU[0] * sy;
    this.instanceMatrix[5] = cU[1] * sy;
    this.instanceMatrix[6] = cU[2] * sy;
    this.instanceMatrix[7] = 0;

    this.instanceMatrix[8] = -cF[0] * sz;
    this.instanceMatrix[9] = -cF[1] * sz;
    this.instanceMatrix[10] = -cF[2] * sz;
    this.instanceMatrix[11] = 0;

    this.instanceMatrix[12] = px;
    this.instanceMatrix[13] = py;
    this.instanceMatrix[14] = pz;
    this.instanceMatrix[15] = 1;

    Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

    gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
    if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
    if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, col);
    if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
    if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
    if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, wMatType);
    if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, wNoise);
    if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, wClearCoat);
    if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, wBump);

    const idxType = mesh.indexType || gl.UNSIGNED_SHORT;
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, idxType, 0);
  }

  drawBotMeshPart(progInfo, mesh, charPos, charYaw, offsetX, offsetY, offsetZ, sizeX, sizeY, sizeZ, color, rough = 0.25, metal = 0.85, pMatType = 0, pClearCoat = 0.15, charPitch = 0) {
    if (!mesh) return;
    const gl = this.gl;
    gl.bindVertexArray(mesh.vao);

    const cy = Math.cos(charYaw);
    const sy = Math.sin(charYaw);
    const cp = Math.cos(charPitch);
    const sp = Math.sin(charPitch);

    // World position offset correctly rotated by yaw and pitch
    const wx = charPos[0] + (offsetX * cy + offsetZ * sy * cp + offsetY * sy * sp);
    const wy = charPos[1] + (offsetY * cp - offsetZ * sp);
    const wz = charPos[2] + (-offsetX * sy + offsetZ * cy * cp + offsetY * cy * sp);

    // Column 0: Local Right vector in world space
    this.instanceMatrix[0] = cy * sizeX;
    this.instanceMatrix[1] = 0;
    this.instanceMatrix[2] = -sy * sizeX;
    this.instanceMatrix[3] = 0;

    // Column 1: Local Up vector in world space
    this.instanceMatrix[4] = sy * sp * sizeY;
    this.instanceMatrix[5] = cp * sizeY;
    this.instanceMatrix[6] = cy * sp * sizeY;
    this.instanceMatrix[7] = 0;

    // Column 2: Local Forward vector in world space (aiming towards player)
    this.instanceMatrix[8] = sy * cp * sizeZ;
    this.instanceMatrix[9] = -sp * sizeZ;
    this.instanceMatrix[10] = cy * cp * sizeZ;
    this.instanceMatrix[11] = 0;

    // Column 3: Translation in world space
    this.instanceMatrix[12] = wx;
    this.instanceMatrix[13] = wy;
    this.instanceMatrix[14] = wz;
    this.instanceMatrix[15] = 1;

    Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);

    gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
    if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
    if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, (color instanceof Float32Array) ? color : new Float32Array(color || [1, 1, 1]));
    if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, rough);
    if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metal);
    if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, pMatType);
    if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
    if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, pClearCoat);
    if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);

    const activeTex = (mesh && mesh.texture) ? mesh.texture : ((mesh && (mesh.isCharacterMesh || mesh === this.soldierMesh || mesh === this.characterMesh)) ? this.characterTexture : null);
    if (activeTex && progInfo.uAlbedoMap && progInfo.uUseTexMaps) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, activeTex);
      gl.uniform1i(progInfo.uAlbedoMap, 2);
      gl.uniform1i(progInfo.uUseTexMaps, 1);
      
      // Authentic GLB model textures: only apply to MOBA heroes/units so other examples preserve their own shaders/materials
      const isMoba = isMobaDemo(this.state.demoScene);
      if (isMoba) {
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, 0.90);
        if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, 0.0);
        if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
        if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, new Float32Array([1.0, 1.0, 1.0]));
      }
    }

    const idxType = mesh.indexType || gl.UNSIGNED_SHORT;
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, idxType, 0);

    if (activeTex && progInfo.uUseTexMaps) {
      gl.uniform1i(progInfo.uUseTexMaps, 0);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }

  setupDefaultSceneLighting(progInfo) {
    const gl = this.gl;
    if (!gl || !progInfo) return;

    // Reset standard directional lights for a clear, bright studio lighting setup with luminous highlights for HDR bloom
    if (progInfo.uLightDir) gl.uniform3fv(progInfo.uLightDir, [0.4, 0.6, 1.8]);
    if (progInfo.uLightColor) gl.uniform3fv(progInfo.uLightColor, [3.8, 3.6, 3.3]);
    if (progInfo.uFillLightDir) gl.uniform3fv(progInfo.uFillLightDir, [-0.4, -0.6, 1.2]);
    if (progInfo.uFillLightColor) gl.uniform3fv(progInfo.uFillLightColor, [1.3, 1.25, 1.20]);

    // Reset point and spot lights to 0 to prevent light pollution from other demos (like MOBA)
    if (progInfo.uNumPointLights) {
      gl.uniform1i(progInfo.uNumPointLights, 0);
    }
    if (progInfo.uNumSpotLights) {
      gl.uniform1i(progInfo.uNumSpotLights, 0);
    }
  }


  showFpsStartupMenu() {
    this.initFpsStartupMenu();
    const overlay = document.getElementById('fps-startup-overlay');
    if (overlay) {
      overlay.style.display = 'flex';
      this.renderFpsLobbyPlayers();
      this.fetchLobbyStateFromServer();
    }
    this.isMatchActive = false;
    window.isMatchActive = false;
    if (this.synth) {
      this.synth.stopMusic();
    }
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch(e) {}
    }
  }

  hideFpsStartupMenu() {
    const overlay = document.getElementById('fps-startup-overlay');
    if (overlay) {
      overlay.style.display = 'none';
    }
    this.isMatchActive = true;
    window.isMatchActive = true;
    if (this.updateFPSOverlays) {
      this.updateFPSOverlays();
    }
    
    // Ensure music settings are up to date and play music
    const musicToggle = document.getElementById('fps-music-toggle');
    const sfxToggle = document.getElementById('fps-sfx-toggle');
    const zombieDensitySelect = document.getElementById('fps-zombie-density');
    const musicOn = musicToggle ? musicToggle.value === 'on' : true;
    const sfxOn = sfxToggle ? sfxToggle.value === 'on' : true;
    const density = zombieDensitySelect ? zombieDensitySelect.value : 'high';
    
    if (this.synth) {
      this.synth.updateSettings(musicOn, sfxOn, density);
      this.synth.startMusic();
    }
  }

  renderFpsLobbyPlayers() {
    const listEl = document.getElementById('fps-lobby-players-list');
    const countEl = document.getElementById('fps-lobby-player-count');
    if (!listEl) return;

    const playerNameInput = document.getElementById('fps-player-name');
    const playerSkinSelect = document.getElementById('fps-player-skin');
    const playerTeamSelect = document.getElementById('fps-player-team');

    const isMulti = this.fpsGameMode === 'multiplayer';
    const myAlias = (playerNameInput ? playerNameInput.value.trim() : '') || 'Ranger';
    const mySkin = playerSkinSelect ? playerSkinSelect.value : 'Mutant';
    const myTeam = isMulti ? 'FFA' : (playerTeamSelect ? playerTeamSelect.value : 'Red');

    let players = [
      { alias: `${myAlias} (YOU)`, skin: mySkin, ping: 0, isBot: false, team: myTeam }
    ];

    if (!isMulti && this.fpsBots && this.fpsBots.length > 0) {
      players = players.concat(this.fpsBots);
    }

    if (this.serverLobbyPlayers && Array.isArray(this.serverLobbyPlayers)) {
      this.serverLobbyPlayers.forEach(p => {
        if (isMulti && p.isBot) return;
        const pAlias = p.alias || p.name || p.id;
        if (pAlias !== myAlias && p.id !== this.net?.localPlayerId) {
          players.push({ alias: pAlias, skin: p.skin || 'Gladiator', ping: p.ping || 24, isBot: !!p.isBot, team: isMulti ? 'FFA' : (p.team || 'FFA') });
        }
      });
    }

    if (countEl) {
      countEl.textContent = `${players.length} / 10 Players`;
    }

    listEl.innerHTML = players.map(p => `
      <div class="fps-lobby-player-item">
        <div class="fps-player-left">
          <span class="fps-player-status-dot ${p.isBot ? 'bot' : ''}"></span>
          <span class="fps-player-alias">${p.alias}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 6px;">
          <span class="fps-player-badge">${p.skin}</span>
          <span class="fps-player-badge" style="color: ${p.team === 'Red' ? '#f87171' : (p.team === 'Blue' ? '#60a5fa' : '#fbbf24')};">${p.team}</span>
          <span class="fps-player-badge font-mono">${p.isBot ? 'BOT' : p.ping + 'ms'}</span>
        </div>
      </div>
    `).join('');
  }

  async fetchLobbyStateFromServer() {
    try {
      const res = await fetch('/api/matchmaking/lobby');
      if (res.ok) {
        const data = await res.json();
        const lobby = (data && data.lobby) || data;
        if (lobby) {
          const netTransport = document.getElementById('fps-net-transport-val');
          const netMedia = document.getElementById('fps-net-mediaserver-val');
          if (netTransport) netTransport.textContent = lobby.transport || 'WebSocket / WebRTC';
          if (netMedia) netMedia.textContent = lobby.mediaServer || 'OpenVidu / KMS';
          if (Array.isArray(lobby.players)) {
            this.serverLobbyPlayers = lobby.players;
            this.renderFpsLobbyPlayers();
          }
        }
      }
    } catch(e) {}
  }

  updateHUDWeaponStats() {
    const titleEl = document.querySelector('#fps-weapon-hud .weapon-title');
    const dmgEl = document.getElementById('hud-weapon-dmg');
    const velEl = document.getElementById('hud-weapon-vel');
    if (titleEl) titleEl.textContent = `🔫 AK-47 • ${this.weaponConfig.name}`;
    if (dmgEl) dmgEl.textContent = `${this.weaponConfig.damage} HP`;
    if (velEl) velEl.textContent = `${this.weaponConfig.speed} m/s`;
  }

}

export function registerFpsArenaSystem(EngineApp) {
  for (const key of Object.getOwnPropertyNames(FpsArenaExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(FpsArenaExtension.prototype, key)
      );
    }
  }
}
