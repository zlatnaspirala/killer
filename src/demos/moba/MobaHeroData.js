/** MOBA Hero Selection, Stat Scaling & Ability Definitions */
import { Hero } from "../../core/KillerEngine.js";

export class MobaHeroDataExtension {
  isHeroAlive() {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return false;
    if (this._playerRespawnRemaining !== undefined && this._playerRespawnRemaining > 0) return false;
    if (this.mobaState.heroStats && this.mobaState.heroStats.hp <= 0) return false;
    return true;
  }

  canHeroReceiveGold() {
    return this.isHeroAlive();
  }

  // Developer sandbox companion methods

  selectMobaHero(heroName) {
    if (this.mobaState.lockedHero) return; // Cannot change selection after locking in
    this.mobaState.selectedHero = heroName;
    
    // Automatically swap the background 3D GLB character model
    this.mobaLoadHeroModel(heroName);

    // Update detail blocks dynamically using Hero class properties
    const activeHero = this.mobaState.lobbyHeroes.find(h => h.name === heroName);
    if (activeHero) {
      const nameEl = document.getElementById('moba-detail-name');
      const roleEl = document.getElementById('moba-detail-role');
      const descEl = document.getElementById('moba-detail-desc');
      const speedEl = document.getElementById('moba-detail-speed');
      const strengthEl = document.getElementById('moba-detail-streng');
      const agilityEl = document.getElementById('moba-detail-agil');
      const intelligenceEl = document.getElementById('moba-detail-intel');
      const hpEl = document.getElementById('moba-detail-hp');
      const mpEl = document.getElementById('moba-detail-mp');

      if (nameEl) nameEl.textContent = activeHero.name;
      if (roleEl) roleEl.textContent = activeHero.role;
      if (descEl) descEl.textContent = activeHero.longDesc || activeHero.desc;
      if (speedEl) speedEl.textContent = activeHero.speed;
      if (strengthEl) strengthEl.textContent = activeHero.strength;
      if (agilityEl) agilityEl.textContent = activeHero.agility;
      if (intelligenceEl) intelligenceEl.textContent = activeHero.intelligence;
      if (hpEl) hpEl.textContent = activeHero.energy;
      if (mpEl) mpEl.textContent = activeHero.mana;

      // Update always-visible hero loop selector pill
      const loopNameEl = document.getElementById('moba-loop-hero-name');
      const loopRoleEl = document.getElementById('moba-loop-hero-role');
      const loopIdxEl = document.getElementById('moba-loop-hero-index');
      if (loopNameEl) loopNameEl.textContent = activeHero.name;
      if (loopRoleEl) loopRoleEl.textContent = activeHero.role;
      if (loopIdxEl) {
        const heroList = ['Arissa', 'Bot', 'Erika', 'Monster', 'Skeletonz', 'Woman Mobile'];
        const num = heroList.indexOf(heroName) + 1;
        loopIdxEl.textContent = `Hero ${num || 1} of ${heroList.length} (Loop)`;
      }
    }

    // Announce selected hero with random 4-case spoken voice lines
    if (this.speechAnnouncer) {
      this.speechAnnouncer.triggerActionVoice('hero_' + heroName, true);
    }

    this.mobaUpdateAbilitiesUI();

    // Sync preview selection to remote players
    if (this.mobaState.activePartyId) {
      this.net.send('moba:select_hero', {
        partyId: this.mobaState.activePartyId,
        hero: heroName
      });
    }
  }

  mobaLoadHeroModel(heroName) {
    const glbPath = {
      Arissa: '/assets/models/moba-characters/arissa.glb',
      Bot: '/assets/models/moba-characters/bot.glb',
      Erika: '/assets/models/moba-characters/erika.glb',
      Monster: '/assets/models/moba-characters/monster.glb',
      Skeletonz: '/assets/models/moba-characters/skeletonz.glb',
      'Woman Mobile': '/assets/models/moba-characters/woman-mobile.glb'
    }[heroName] || '/assets/models/moba-characters/arissa.glb';

    if (this.currentGlbModel !== glbPath) {
      this.loadSoldierGLB(glbPath);
    }
  }

  cycleMobaHero(dir) {
    if (this.mobaState.lockedHero) return;
    const list = ['Arissa', 'Bot', 'Erika', 'Monster', 'Skeletonz', 'Woman Mobile'];
    let idx = list.indexOf(this.mobaState.selectedHero);
    if (idx === -1) idx = 0;
    idx = (idx + dir + list.length) % list.length;
    this.selectMobaHero(list[idx]);
  }

  lockInMobaHero() {
    this.mobaState.lockedHero = this.mobaState.selectedHero;
    
    const lockBtn = document.getElementById('moba-btn-lock');
    if (lockBtn) {
      lockBtn.disabled = true;
      lockBtn.textContent = 'LOCKED-IN';
      lockBtn.className = 'w-full py-2 bg-emerald-600 font-bold text-xs text-slate-100 rounded-lg cursor-not-allowed';
    }

    // Announce hero lock-in
    if (this.speechAnnouncer) {
      this.speechAnnouncer.triggerActionVoice('lockHero', true);
    }

    // Apply the active base hero stats to local state for the 6 approved heroes
    const baseStats = {
      Arissa: { hp: 550, mp: 240, speed: 5.2, strength: 18, agility: 28, intelligence: 14, range: 5.0, damage: 45 },
      Bot: { hp: 600, mp: 250, speed: 4.4, strength: 20, agility: 20, intelligence: 20, range: 2.0, damage: 42 },
      Erika: { hp: 450, mp: 500, speed: 4.0, strength: 15, agility: 16, intelligence: 30, range: 6.0, damage: 38 },
      Monster: { hp: 750, mp: 150, speed: 3.8, strength: 30, agility: 12, intelligence: 10, range: 1.8, damage: 55 },
      Skeletonz: { hp: 520, mp: 200, speed: 5.0, strength: 22, agility: 26, intelligence: 12, range: 1.5, damage: 48 },
      'Woman Mobile': { hp: 580, mp: 220, speed: 4.6, strength: 18, agility: 25, intelligence: 15, range: 1.5, damage: 46 }
    }[this.mobaState.selectedHero];

    if (baseStats) {
      this.mobaState.heroStats = {
        hp: baseStats.hp, maxHp: baseStats.hp,
        mp: baseStats.mp, maxMp: baseStats.mp,
        speed: baseStats.speed, strength: baseStats.strength, agility: baseStats.agility, intelligence: baseStats.intelligence,
        attackRange: baseStats.range, damage: baseStats.damage
      };
      this.mobaState.heroBaseStats = { ...this.mobaState.heroStats, armor: 0 };
    }

    if (this.mobaState.activePartyId) {
      this.net.send('moba:lock_hero', {
        partyId: this.mobaState.activePartyId,
        hero: this.mobaState.selectedHero
      });
    }
  }


  getMobaHeroSpells(heroName) {
    const raw = (heroName || (this.mobaState && this.mobaState.selectedHero) || 'Arissa').toString().trim();
    const key = raw.toLowerCase().replace(/[^a-z0-9]/g, '');

    const spellMap = {
      arissa: [
        {
          key: 'Q',
          name: 'Celestial Starfall',
          shortName: 'Starfall',
          cost: 40,
          cooldown: 10.0,
          desc: 'Calls down radiant celestial ball particles cascading from the heavens, dealing 145 magic damage and applying 35% slow for 2.5s.',
          icon: 'assets/textures/moba/magics/arissa-1.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'arissaStarfall',
              x: playerPos[0],
              z: playerPos[2],
              radius: 5.4,
              timer: 1.1,
              maxTimer: 1.1,
              color: [0.18, 0.92, 1.0]
            });
            app.spawnSkyBallParticleShower(playerPos[0], playerPos[2], 5.2, 80, [0.35, 0.9, 1.0, 0.7]);
            app.mobaDamageInRadius(playerPos, 5.2, 145, myTeam, true, false, 'slow', 2.5);
            app.addMobaCombatText(playerPos[0], 2.6, playerPos[2], "🌟 CELESTIAL STARFALL!", "#38bdf8");
            app.mobaPlaySound('magic');
          }
        },
        {
          key: 'W',
          name: 'Blink Dash',
          shortName: 'Blink',
          cost: 50,
          cooldown: 16.0,
          desc: '6.0m forward teleport with line damage & starburst',
          icon: 'assets/textures/moba/magics/arissa-2.png',
          cast: (app, playerPos, myTeam) => {
            const forwardAngle = app.mobaState.currentYaw || 0.0;
            const dx = Math.sin(forwardAngle) * 6.0;
            const dz = Math.cos(forwardAngle) * 6.0;
            const newPos = [playerPos[0] + dx, 0, playerPos[2] + dz];
            app.resolveMobaCollision(newPos, 0.7);

            app.mobaState.vfxBursts.push({
              type: 'blinkDepart',
              x: playerPos[0],
              z: playerPos[2],
              radius: 2.2,
              timer: 0.45,
              maxTimer: 0.45,
              color: [0.95, 0.25, 0.85]
            });

            playerPos[0] = newPos[0];
            playerPos[2] = newPos[2];
            app.mobaState.targetPos = null;

            app.mobaState.vfxBursts.push({
              type: 'blinkArrive',
              x: playerPos[0],
              z: playerPos[2],
              radius: 2.8,
              timer: 0.45,
              maxTimer: 0.45,
              color: [0.95, 0.25, 0.85]
            });

            app.mobaDamageInRadius(playerPos, 3.2, 80, myTeam, true);
          }
        },
        {
          key: 'E',
          name: 'Barrier Field',
          shortName: 'Barrier',
          cost: 60,
          cooldown: 22.0,
          desc: '240 HP sacred energy shield + radial pulse',
          icon: 'assets/textures/moba/magics/arissa-3.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.heroStats.shield = (app.mobaState.heroStats.shield || 0) + 240;
            app.mobaState.heroStats.shieldTimer = 5.0;
            app.mobaState.vfxBursts.push({
              type: 'barrier',
              x: playerPos[0],
              z: playerPos[2],
              radius: 3.8,
              timer: 0.85,
              maxTimer: 0.85,
              color: [0.15, 0.98, 0.45]
            });
            app.mobaDamageInRadius(playerPos, 3.5, 45, myTeam, true);
          }
        },
        {
          key: 'R',
          name: 'Hollow Eclipse Ultimate',
          shortName: 'ECLIPSE',
          cost: 110,
          cooldown: 65.0,
          desc: 'Massive 8.5m grand sacred ritual circle dealing 340 devastation',
          icon: 'assets/textures/moba/magics/arissa-4.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'ultimate',
              x: playerPos[0],
              z: playerPos[2],
              radius: 8.8,
              timer: 1.25,
              maxTimer: 1.25,
              color: [0.98, 0.12, 0.25]
            });
            app.mobaDamageInRadius(playerPos, 8.5, 340, myTeam, true, true);
            app.showMobaAlert("🌑 HOLLOW ECLIPSE NOVA UNLEASHED!");
          }
        }
      ],

      erika: [
        {
          key: 'Q',
          name: 'Poisonous Thistle Sowing',
          shortName: 'Poison Plant',
          cost: 45,
          cooldown: 11.0,
          desc: 'Sows a poisonous plant on the battlefield. Any enemy entering its 5.0m radius is slowed by 55% and contracts a disease dealing 18 damage/s. Destroyed after 3 enemy attacks.',
          icon: 'assets/textures/moba/magics/erika-1.png',
          cast: (app, playerPos, myTeam) => {
            const forward = app.mobaState.currentYaw || 0;
            const targetX = playerPos[0] + Math.sin(forward) * 2.5;
            const targetZ = playerPos[2] + Math.cos(forward) * 2.5;

            if (!app.mobaState.plants) app.mobaState.plants = [];
            app.mobaState.plants.push({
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

            app.mobaState.vfxBursts.push({
              type: 'scorchFire',
              x: targetX,
              z: targetZ,
              radius: 3.5,
              timer: 0.8,
              maxTimer: 0.8,
              color: [0.35, 0.95, 0.15]
            });

            app.mobaPlaySound('confirm');
            app.showMobaAlert("🤢 SOWED POISONOUS THISTLE PLANT!");
          }
        },
        {
          key: 'W',
          name: 'Flame Surge',
          shortName: 'Fire Dash',
          cost: 45,
          cooldown: 13.0,
          desc: 'Dashes forward leaving a trail of blazing fire, dealing 95 burn damage',
          icon: 'assets/textures/moba/magics/erika-2.png',
          cast: (app, playerPos, myTeam) => {
            const yaw = app.mobaState.currentYaw || 0;
            const dx = Math.sin(yaw) * 6.0;
            const dz = Math.cos(yaw) * 6.0;
            const newPos = [playerPos[0] + dx, 0, playerPos[2] + dz];
            app.resolveMobaCollision(newPos, 0.7);
            
            for (let t = 0.2; t <= 1.0; t += 0.2) {
              app.mobaState.vfxBursts.push({
                type: 'fireTrail',
                x: playerPos[0] + dx * t,
                y: 0.1,
                z: playerPos[2] + dz * t,
                radius: 1.6,
                timer: 0.8,
                maxTimer: 0.8,
                color: [1.0, 0.45, 0.08]
              });
            }

            playerPos[0] = newPos[0];
            playerPos[2] = newPos[2];
            app.mobaState.targetPos = null;
            app.mobaDamageInRadius(playerPos, 3.5, 95, myTeam, true);
            app.mobaPlaySound('fire');
          }
        },
        {
          key: 'E',
          name: 'Luminous Healing Herbs Sowing',
          shortName: 'Heal Herbs',
          cost: 55,
          cooldown: 19.0,
          desc: 'Plants a luminous healing herb on the battlefield. Any friendly character within its 5.0m radius recovers 25 HP per second. Destroyed after 3 enemy attacks.',
          icon: 'assets/textures/moba/magics/erika-3.png',
          cast: (app, playerPos, myTeam) => {
            const forward = app.mobaState.currentYaw || 0;
            const targetX = playerPos[0] + Math.sin(forward) * 2.5;
            const targetZ = playerPos[2] + Math.cos(forward) * 2.5;

            if (!app.mobaState.plants) app.mobaState.plants = [];
            app.mobaState.plants.push({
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

            app.mobaState.vfxBursts.push({
              type: 'scorchFire',
              x: targetX,
              z: targetZ,
              radius: 3.5,
              timer: 0.8,
              maxTimer: 0.8,
              color: [0.15, 0.85, 0.95]
            });

            app.mobaPlaySound('confirm');
            app.showMobaAlert("🌿 SOWED LUMINOUS HEALING HERBS!");
          }
        },
        {
          key: 'R',
          name: 'Sky Fireball (Meteor Strike)',
          shortName: 'METEOR',
          cost: 115,
          cooldown: 60.0,
          desc: 'Summons a colossal fiery meteor from the sky! Smashes ground for 380 damage and 1.6s stun',
          icon: 'assets/textures/moba/magics/erika-4.png',
          cast: (app, playerPos, myTeam) => {
            const forward = app.mobaState.currentYaw || 0;
            const targetX = playerPos[0] + Math.sin(forward) * 4.5;
            const targetZ = playerPos[2] + Math.cos(forward) * 4.5;

            if (!app.mobaState.skyMeteors) app.mobaState.skyMeteors = [];
            app.mobaState.skyMeteors.push({
              x: targetX,
              y: 24.0,
              z: targetZ,
              speed: 28.0,
              radius: 6.2,
              damage: 380,
              heroTeam: myTeam,
              statusEffect: 'stun',
              stunDuration: 1.6,
              color: [1.0, 0.35, 0.05],
              title: "☄️ SKY METEOR IMPACT! -380",
              alert: "☄️ CELESTIAL SKY FIREBALL CRASHED!",
              isPlayer: true,
              attacker: 'player'
            });

            app.mobaState.vfxBursts.push({
              type: 'scorchFire',
              x: targetX,
              z: targetZ,
              radius: 6.0,
              timer: 1.2,
              maxTimer: 1.2,
              color: [1.0, 0.2, 0.05]
            });

            app.showMobaAlert("☄️ INCOMING SKY FIREBALL METEOR!");
            app.mobaPlaySound('fire');
          }
        }
      ],

      monster: [
        {
          key: 'Q',
          name: 'Overgrowth Tree Roots',
          shortName: 'Tree Roots',
          cost: 45,
          cooldown: 11.0,
          desc: 'Subterranean thorny tree roots erupt in 5.2m, ROOTING enemies for 3.0s with 135 damage',
          icon: 'assets/textures/moba/magics/warrok-1.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'treeRoots',
              x: playerPos[0],
              z: playerPos[2],
              radius: 5.4,
              timer: 1.3,
              maxTimer: 1.3,
              color: [0.18, 0.85, 0.25]
            });
            app.mobaDamageInRadius(playerPos, 5.2, 135, myTeam, true, false, 'root', 3.0);
            app.showMobaAlert("🌿 OVERGROWTH ROOTS ENTANGLED ENEMIES!");
            app.mobaPlaySound('hit');
          }
        },
        {
          key: 'W',
          name: 'Earth Tremor Slam',
          shortName: 'Slam',
          cost: 40,
          cooldown: 12.0,
          desc: 'Smashes the ground with brute force, dealing 110 damage and slowing enemies by 60%',
          icon: 'assets/textures/moba/magics/warrok-2.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'areaBlast',
              x: playerPos[0],
              z: playerPos[2],
              radius: 4.8,
              timer: 0.7,
              maxTimer: 0.7,
              color: [0.65, 0.45, 0.2]
            });
            app.mobaDamageInRadius(playerPos, 4.5, 110, myTeam, true);
            app.triggerMobaScreenShake(0.5);
            app.mobaPlaySound('explosion');
          }
        },
        {
          key: 'E',
          name: 'Barkskin Armor',
          shortName: 'Barkskin',
          cost: 50,
          cooldown: 18.0,
          desc: 'Hardens skin into ancient ironwood, absorbing 340 damage',
          icon: 'assets/textures/moba/magics/warrok-3.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.heroStats.shield = (app.mobaState.heroStats.shield || 0) + 340;
            app.mobaState.heroStats.shieldTimer = 6.0;
            app.mobaState.vfxBursts.push({
              type: 'barrier',
              x: playerPos[0],
              z: playerPos[2],
              radius: 3.5,
              timer: 0.9,
              maxTimer: 0.9,
              color: [0.25, 0.75, 0.25]
            });
            app.mobaDamageInRadius(playerPos, 3.2, 45, myTeam, true);
          }
        },
        {
          key: 'R',
          name: 'Seismic Earth Cataclysm',
          shortName: 'CATACLYSM',
          cost: 110,
          cooldown: 55.0,
          desc: 'Leaps and ruptures the earth in 7.5m, dealing 360 damage and STUNNING for 2.0s',
          icon: 'assets/textures/moba/magics/warrok-4.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'ultimate',
              x: playerPos[0],
              z: playerPos[2],
              radius: 7.8,
              timer: 1.4,
              maxTimer: 1.4,
              color: [0.85, 0.35, 0.1]
            });
            app.mobaDamageInRadius(playerPos, 7.5, 360, myTeam, true, true, 'stun', 2.0);
            app.triggerMobaScreenShake(0.8);
            app.showMobaAlert("🌋 SEISMIC CATACLYSM SHATTERS THE EARTH!");
            app.mobaPlaySound('explosion');
          }
        }
      ],

      skeletonz: [
        {
          key: 'Q',
          name: 'Shadow Walk (Invisibility)',
          shortName: 'Invis',
          cost: 40,
          cooldown: 13.0,
          desc: 'Vanishes into INVISIBILITY for 6.0s with +35% speed! Next attack deals +140 bonus backstab crit',
          icon: 'assets/textures/moba/magics/skeletonz-1.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.invisibilityTimer = 6.0;
            app.mobaState.vfxBursts.push({
              type: 'shadowSmoke',
              x: playerPos[0],
              z: playerPos[2],
              radius: 3.0,
              timer: 0.8,
              maxTimer: 0.8,
              color: [0.4, 0.1, 0.6]
            });
            app.showMobaAlert("👤 VANISHED INTO INVISIBILITY! (Next strike crits!)");
            app.mobaPlaySound('teleport');
          }
        },
        {
          key: 'W',
          name: 'Mirror Clones (Shadow Illusions)',
          shortName: 'Clones',
          cost: 65,
          cooldown: 20.0,
          desc: 'Summons 2 mirror illusion CLONES that fight alongside you for 12.0 seconds!',
          icon: 'assets/textures/moba/magics/skeletonz-2.png',
          cast: (app, playerPos, myTeam) => {
            if (!app.mobaState.clones) app.mobaState.clones = [];
            for (let offset of [-2.0, 2.0]) {
              app.mobaState.clones.push({
                id: 'clone_' + Math.random().toString(36).substr(2, 6),
                hero: 'Skeletonz',
                team: myTeam,
                pos: [playerPos[0] + offset, 0, playerPos[2] + (Math.random() - 0.5)],
                yaw: app.mobaState.currentYaw || 0,
                hp: Math.round(app.mobaState.heroStats.hp * 0.65),
                maxHp: Math.round(app.mobaState.heroStats.maxHp * 0.65),
                damage: Math.round((app.mobaState.heroStats.damage || 55) * 0.5),
                speed: (app.mobaState.heroStats.speed || 6.2) * 0.9,
                duration: 12.0,
                attackTimer: 0.4
              });
            }
            app.mobaState.vfxBursts.push({
              type: 'cloneBurst',
              x: playerPos[0],
              z: playerPos[2],
              radius: 3.5,
              timer: 0.7,
              maxTimer: 0.7,
              color: [0.7, 0.2, 0.95]
            });
            app.showMobaAlert("👥 SUMMONED 2 SHADOW CLONES!");
            app.mobaPlaySound('magic');
          }
        },
        {
          key: 'E',
          name: 'Shadow Dagger',
          shortName: 'Dagger',
          cost: 45,
          cooldown: 9.0,
          desc: 'Flings a shadow dagger dealing 105 damage and slowing enemy by 50% for 3.0s',
          icon: 'assets/textures/moba/magics/skeletonz-3.png',
          cast: (app, playerPos, myTeam) => {
            const yaw = app.mobaState.currentYaw || 0;
            const targetX = playerPos[0] + Math.sin(yaw) * 6.5;
            const targetZ = playerPos[2] + Math.cos(yaw) * 6.5;
            app.mobaState.vfxBursts.push({
              type: 'fireTrail',
              x: targetX,
              y: 0.8,
              z: targetZ,
              radius: 2.2,
              timer: 0.5,
              maxTimer: 0.5,
              color: [0.65, 0.15, 0.9]
            });
            app.mobaDamageInRadius([targetX, 0, targetZ], 3.5, 105, myTeam, true);
            app.mobaPlaySound('attack');
          }
        },
        {
          key: 'R',
          name: 'Phantom Omnislash',
          shortName: 'OMNISLASH',
          cost: 110,
          cooldown: 58.0,
          desc: 'Rapidly strikes all nearby enemies in 7.0m for 420 total devastating damage',
          icon: 'assets/textures/moba/magics/skeletonz-4.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'ultimate',
              x: playerPos[0],
              z: playerPos[2],
              radius: 7.5,
              timer: 1.2,
              maxTimer: 1.2,
              color: [0.8, 0.1, 0.9]
            });
            app.mobaDamageInRadius(playerPos, 7.0, 420, myTeam, true, true);
            app.showMobaAlert("⚔️ PHANTOM OMNISLASH FLURRY!");
            app.mobaPlaySound('attack');
          }
        }
      ],

      bot: [
        {
          key: 'Q',
          name: 'Proximity Mine (Deploy Boom)',
          shortName: 'Boom Mine',
          cost: 35,
          cooldown: 7.0,
          desc: 'Plants a high-explosive land mine (boom) that detonates for 195 AOE damage when enemies approach!',
          icon: 'assets/textures/moba/magics/steelborn-1.png',
          cast: (app, playerPos, myTeam) => {
            if (!app.mobaState.mines) app.mobaState.mines = [];
            app.mobaState.mines.push({
              id: 'mine_' + Date.now() + '_' + Math.random(),
              team: myTeam,
              x: playerPos[0],
              z: playerPos[2],
              armTimer: 0.6,
              timer: 60.0,
              damage: 195,
              triggerRadius: 2.8,
              blastRadius: 4.8
            });
            app.mobaState.vfxBursts.push({
              type: 'barrier',
              x: playerPos[0],
              z: playerPos[2],
              radius: 1.8,
              timer: 0.4,
              maxTimer: 0.4,
              color: [1.0, 0.8, 0.1]
            });
            app.showMobaAlert("💣 PROXIMITY BOOM MINE ARMED!");
            app.mobaPlaySound('confirm');
          }
        },
        {
          key: 'W',
          name: 'EMP Static Shockwave',
          shortName: 'EMP Stun',
          cost: 45,
          cooldown: 12.0,
          desc: 'Discharges an electric EMP ring in 4.6m dealing 105 damage and STUNNING for 1.8s',
          icon: 'assets/textures/moba/magics/steelborn-2.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'areaBlast',
              x: playerPos[0],
              z: playerPos[2],
              radius: 4.8,
              timer: 0.6,
              maxTimer: 0.6,
              color: [0.1, 0.75, 1.0]
            });
            app.mobaDamageInRadius(playerPos, 4.6, 105, myTeam, true, false, 'stun', 1.8);
            app.showMobaAlert("⚡ EMP STATIC STUN DISCHARGED!");
            app.mobaPlaySound('magic');
          }
        },
        {
          key: 'E',
          name: 'Nanite Forcefield',
          shortName: 'Shield',
          cost: 50,
          cooldown: 18.0,
          desc: 'Engages high-density energy barrier absorbing 290 damage',
          icon: 'assets/textures/moba/magics/steelborn-3.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.heroStats.shield = (app.mobaState.heroStats.shield || 0) + 290;
            app.mobaState.heroStats.shieldTimer = 5.5;
            app.mobaState.vfxBursts.push({
              type: 'barrier',
              x: playerPos[0],
              z: playerPos[2],
              radius: 3.6,
              timer: 0.8,
              maxTimer: 0.8,
              color: [1.0, 0.85, 0.2]
            });
            app.mobaDamageInRadius(playerPos, 3.2, 40, myTeam, true);
          }
        },
        {
          key: 'R',
          name: 'Sky Orbital Bombardment',
          shortName: 'ORBITAL',
          cost: 120,
          cooldown: 65.0,
          desc: 'Calls down 3 tactical sky laser strikes from orbit for 440 total damage and 1.6s stun',
          icon: 'assets/textures/moba/magics/steelborn-4.png',
          cast: (app, playerPos, myTeam) => {
            const yaw = app.mobaState.currentYaw || 0;
            const targetX = playerPos[0] + Math.sin(yaw) * 5.0;
            const targetZ = playerPos[2] + Math.cos(yaw) * 5.0;

            if (!app.mobaState.skyMeteors) app.mobaState.skyMeteors = [];
            for (let k = 0; k < 3; k++) {
              const offsetX = (k - 1) * 2.2;
              app.mobaState.skyMeteors.push({
                x: targetX + offsetX,
                y: 22.0 + k * 4.0,
                z: targetZ,
                speed: 30.0,
                radius: 5.5,
                damage: 150,
                heroTeam: myTeam,
                statusEffect: 'stun',
                stunDuration: 1.5,
                color: [0.15, 0.85, 1.0],
                title: "🛰️ ORBITAL STRIKE! -150",
                alert: "🛰️ SKY ORBITAL BOMBARDMENT IMPACT!"
              });
            }
            app.showMobaAlert("🛰️ ORBITAL SKY BOMBARDMENT COMMENCED!");
            app.mobaPlaySound('explosion');
          }
        }
      ],

      womanmobile: [
        {
          key: 'Q',
          name: 'Decoy Illusion Clone',
          shortName: 'Decoy',
          cost: 40,
          cooldown: 11.0,
          desc: 'Dashes 5.5m leaving an illusion CLONE that attacks enemies for 10.0s!',
          icon: 'assets/textures/moba/magics/mariasword-1.png',
          cast: (app, playerPos, myTeam) => {
            const oldPos = [...playerPos];
            const yaw = app.mobaState.currentYaw || 0;
            const dx = Math.sin(yaw) * 5.5;
            const dz = Math.cos(yaw) * 5.5;
            const newPos = [playerPos[0] + dx, 0, playerPos[2] + dz];
            app.resolveMobaCollision(newPos, 0.7);

            playerPos[0] = newPos[0];
            playerPos[2] = newPos[2];
            app.mobaState.targetPos = null;

            if (!app.mobaState.clones) app.mobaState.clones = [];
            app.mobaState.clones.push({
              id: 'clone_' + Math.random().toString(36).substr(2, 6),
              hero: 'Woman Mobile',
              team: myTeam,
              pos: [...oldPos],
              yaw: yaw,
              hp: Math.round(app.mobaState.heroStats.hp * 0.6),
              maxHp: Math.round(app.mobaState.heroStats.maxHp * 0.6),
              damage: Math.round((app.mobaState.heroStats.damage || 55) * 0.5),
              speed: (app.mobaState.heroStats.speed || 6.2),
              duration: 10.0,
              attackTimer: 0.3
            });

            app.mobaState.vfxBursts.push({
              type: 'cloneBurst',
              x: oldPos[0],
              z: oldPos[2],
              radius: 3.0,
              timer: 0.6,
              maxTimer: 0.6,
              color: [0.25, 0.6, 1.0]
            });
            app.showMobaAlert("👥 DEPLOYED DECOY ILLUSION CLONE!");
            app.mobaPlaySound('teleport');
          }
        },
        {
          key: 'W',
          name: 'Smoke Cloak (Invisibility)',
          shortName: 'Cloak',
          cost: 45,
          cooldown: 14.0,
          desc: 'Drops smoke bomb entering INVISIBILITY for 5.0s with +35% speed and backstab crit!',
          icon: 'assets/textures/moba/magics/mariasword-2.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.invisibilityTimer = 5.0;
            app.mobaState.vfxBursts.push({
              type: 'shadowSmoke',
              x: playerPos[0],
              z: playerPos[2],
              radius: 3.2,
              timer: 0.8,
              maxTimer: 0.8,
              color: [0.2, 0.4, 0.7]
            });
            app.showMobaAlert("💨 INVISIBLE IN SMOKE! (Next attack crits!)");
            app.mobaPlaySound('teleport');
          }
        },
        {
          key: 'E',
          name: 'Whirlwind Slashes',
          shortName: 'Flurry',
          cost: 50,
          cooldown: 8.5,
          desc: 'Spins in a lethal blade flurry dealing 130 damage in 4.0m radius',
          icon: 'assets/textures/moba/magics/mariasword-3.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'areaBlast',
              x: playerPos[0],
              z: playerPos[2],
              radius: 4.2,
              timer: 0.55,
              maxTimer: 0.55,
              color: [0.4, 0.7, 1.0]
            });
            app.mobaDamageInRadius(playerPos, 4.0, 130, myTeam, true);
            app.mobaPlaySound('attack');
          }
        },
        {
          key: 'R',
          name: 'Blade Dance Execution',
          shortName: 'DANCE',
          cost: 105,
          cooldown: 55.0,
          desc: 'Supersonic multi-slash execution striking all nearby enemies for 370 damage!',
          icon: 'assets/textures/moba/magics/mariasword-4.png',
          cast: (app, playerPos, myTeam) => {
            app.mobaState.vfxBursts.push({
              type: 'ultimate',
              x: playerPos[0],
              z: playerPos[2],
              radius: 7.2,
              timer: 1.2,
              maxTimer: 1.2,
              color: [0.15, 0.5, 1.0]
            });
            app.mobaDamageInRadius(playerPos, 7.0, 370, myTeam, true, true);
            app.showMobaAlert("⚡ BLADE DANCE SUPERSONIC STRIKE!");
            app.mobaPlaySound('attack');
          }
        }
      ]
    };

    // Aliases
    spellMap.warrok = spellMap.monster;
    spellMap.slayzer = spellMap.bot;
    spellMap.steelborn = spellMap.bot;
    spellMap.mariasword = spellMap.womanmobile;
    spellMap.woman = spellMap.womanmobile;

    return spellMap[key] || spellMap.arissa;
  }

}

export function registerMobaHeroData(EngineApp) {
  for (const key of Object.getOwnPropertyNames(MobaHeroDataExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(MobaHeroDataExtension.prototype, key)
      );
    }
  }
}
