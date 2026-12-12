/** MOBA Item Shop, Inventory Management & Recipe Merging */


export class MobaShopExtension {
  buyMobaItem(itemKey) {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;

    const MOBA_ITEM_CATALOG = {
      blade: { key: 'blade', name: 'Blade of Blood', price: 200, strength: 25, desc: '+25 Strength / Damage (3x Merges into Aether Fortis)' },
      boots: { key: 'boots', name: 'Boots of Speed', price: 160, speed: 1.3, desc: '+1.3 Speed (Limited to 1.3 max; 3x Merges into Caelum Feather)' },
      heart: { key: 'heart', name: 'Heart of Titan', price: 300, hp: 400, desc: '+400 Max HP (3x Merges into Sanguis Vita)' },
      scepter: { key: 'scepter', name: 'Archmage Scepter', price: 240, mp: 300, desc: '+300 Max Mana (3x Merges into Terra Sanctum)' },
      shield: { key: 'shield', name: 'Aegis Shield', price: 220, armor: 15, desc: '+15 HP Regen / Armor (3x Merges into Aether Scale)' },
      corona: { key: 'corona', name: 'Corona Ignifera', price: 280, strength: 30, hp: 200, desc: '+30 DMG, +200 HP (3x Merges into Corona Umbra)' },
      fulgur: { key: 'fulgur', name: 'Fulgur Stone', price: 240, mp: 250, intelligence: 25, desc: '+25 INT, +250 Mana (3x Merges into Fulgur Mortis)' },
      magic_reborn: { key: 'magic_reborn', name: 'Magic Reborn', price: 300, desc: 'One-time potion: Halves respawn time or +10 HP (3x Merges into Mortis Ultima)' }
    };

    const itemDetails = MOBA_ITEM_CATALOG[itemKey];
    if (!itemDetails) return;

    if (this.mobaState.gold < itemDetails.price) {
      this.log("🪙 Insufficient Gold!", "error");
      this.mobaPlaySound('back');
      return;
    }

    if (!Array.isArray(this.mobaState.inventory)) {
      this.mobaState.inventory = [null, null, null, null, null, null];
    }

    // Strict limit: maximum 3 of the same item allowed in inventory
    const sameItemCount = this.mobaState.inventory.filter(slot => slot && slot.key === itemKey).length;
    if (sameItemCount >= 3) {
      this.log(`⚠️ Maximum 3 of ${itemDetails.name} allowed!`, "error");
      this.showMobaAlert(`⚠️ MAX 3 OF ${itemDetails.name.toUpperCase()} ALLOWED! (Merge to Legendary)`, "text-amber-400");
      this.mobaPlaySound('back');
      return;
    }

    // Find empty slot in 3x2 grid inventory (6 slots)
    const freeIndex = this.mobaState.inventory.findIndex(slot => slot === null);
    if (freeIndex === -1) {
      this.log("🎒 Inventory is Full! Max 6 items. Merge 3 identical items to free slots.", "error");
      this.mobaPlaySound('back');
      return;
    }

    // Deduct gold and add item
    this.mobaState.gold -= itemDetails.price;
    this.mobaState.inventory[freeIndex] = { ...itemDetails, key: itemKey };

    // Strict recalculation of hero stats: speed item limited on 1.3 max (not 2.5)
    this.recalculateMobaHeroStatsFromInventory();

    this.log(`🎒 Purchased ${itemDetails.name}!`, "success");
    this.mobaPlaySound('confirm');

    // Auto check if 3 identical items can be merged into 1 legendary item
    const mergeKey = this.checkMobaMergeable();
    if (mergeKey) {
      this.tryMergeInventoryItems(mergeKey);
    } else {
      this.mobaUpdateInventoryUI();
    }
    this.updateMobaShopUI(this.mobaState.gold);
  }

  recalculateMobaHeroStatsFromInventory() {
    if (!this.mobaState || !this.mobaState.heroStats) return;

    // Cache initial hero base stats if not already cached
    if (!this.mobaState.heroBaseStats) {
      const selected = this.mobaState.selectedHero || 'Arissa';
      const defaultSpeeds = { Arissa: 5.2, Erika: 5.4, 'Woman Mobile': 5.0, Bot: 4.8, Monster: 4.2, Skeletonz: 4.6 };
      this.mobaState.heroBaseStats = {
        maxHp: 800,
        maxMp: 400,
        damage: 55,
        speed: defaultSpeeds[selected] || 5.2,
        armor: 0,
        intelligence: 14
      };
    }

    const base = this.mobaState.heroBaseStats;
    let extraDamage = 0;
    let extraHp = 0;
    let extraMp = 0;
    let extraArmor = 0;
    let extraInt = 0;
    let rawItemSpeed = 0;

    if (Array.isArray(this.mobaState.inventory)) {
      this.mobaState.inventory.forEach(item => {
        if (!item) return;
        if (item.strength) extraDamage += item.strength;
        if (item.hp) extraHp += item.hp;
        if (item.mp) extraMp += item.mp;
        if (item.armor) extraArmor += item.armor;
        if (item.intelligence) extraInt += item.intelligence;
        if (item.speed) rawItemSpeed += item.speed;
      });
    }

    // Speed item must be strictly limited on 1.3 max (not 2.5)
    const cappedItemSpeed = Math.min(1.3, Math.max(0, rawItemSpeed));

    const prevMaxHp = this.mobaState.heroStats.maxHp || base.maxHp;
    const prevMaxMp = this.mobaState.heroStats.maxMp || base.maxMp;
    const newMaxHp = base.maxHp + extraHp;
    const newMaxMp = base.maxMp + extraMp;

    this.mobaState.heroStats.damage = base.damage + extraDamage;
    this.mobaState.heroStats.armor = extraArmor;
    this.mobaState.heroStats.intelligence = base.intelligence + extraInt;
    this.mobaState.heroStats.maxHp = newMaxHp;
    this.mobaState.heroStats.maxMp = newMaxMp;

    let finalSpeed = base.speed + cappedItemSpeed;
    if (this._mobaSuperSpeed) {
      finalSpeed *= 1.3; // Speed hack strictly limited to 1.3x
    }
    this.mobaState.heroStats.speed = finalSpeed;

    if (newMaxHp !== prevMaxHp) {
      this.mobaState.heroStats.hp = Math.min(newMaxHp, Math.max(0, (this.mobaState.heroStats.hp || newMaxHp) + (newMaxHp - prevMaxHp)));
    }
    if (newMaxMp !== prevMaxMp) {
      this.mobaState.heroStats.mp = Math.min(newMaxMp, Math.max(0, (this.mobaState.heroStats.mp || newMaxMp) + (newMaxMp - prevMaxMp)));
    }
  }

  checkMobaMergeable() {
    if (!this.mobaState || !Array.isArray(this.mobaState.inventory)) return null;
    const mergeRecipes = this.getMobaMergeRecipes();
    const counts = {};
    this.mobaState.inventory.forEach(item => {
      if (item && item.key && mergeRecipes[item.key]) {
        counts[item.key] = (counts[item.key] || 0) + 1;
      }
    });
    for (const k in counts) {
      if (counts[k] >= 3) return k;
    }
    return null;
  }

  getMobaMergeRecipes() {
    return {
      blade: {
        resultKey: 'aether_fortis',
        name: 'Aether Fortis',
        desc: 'LEGENDARY BLADE: +95 Damage, +20% Critical Strike, +15 Armor',
        strength: 95,
        armor: 15,
        price: 600,
        image: 'aether-fortis.png'
      },
      boots: {
        resultKey: 'caelum_feather',
        name: 'Caelum Feather',
        desc: 'MYTHIC WINGS: +1.3 Speed (Limited to 1.3 max), +500 Max HP, +300 Mana',
        speed: 1.3,
        hp: 500,
        mp: 300,
        price: 480,
        image: 'caelum-dust.png'
      },
      heart: {
        resultKey: 'sanguis_vita',
        name: 'Sanguis Vita',
        desc: 'IMMORTAL HEART: +1500 Max HP, +20 Armor, +30 HP/s Regen',
        hp: 1500,
        armor: 20,
        price: 900,
        image: 'sanguis-vita.png'
      },
      scepter: {
        resultKey: 'terra_sanctum',
        name: 'Terra Sanctum',
        desc: 'ARCHMAGE RELIC: +1100 Max MP, +60 Intelligence, -25% Spell CD',
        mp: 1100,
        intelligence: 60,
        price: 720,
        image: 'terra-sanctum.png'
      },
      shield: {
        resultKey: 'aether_scale',
        name: 'Aether Scale',
        desc: 'DIVINE BULWARK: +48 Armor, +550 Max HP, 200 Shield',
        armor: 48,
        hp: 550,
        price: 660,
        image: 'aether-scale.png'
      },
      corona: {
        resultKey: 'corona_umbra',
        name: 'Corona Umbra',
        desc: 'SOLAR ECLIPSE: +90 DMG, +600 Max HP, +15 Armor',
        strength: 90,
        hp: 600,
        armor: 15,
        price: 840,
        image: 'corona-umbra.png'
      },
      fulgur: {
        resultKey: 'fulgur_mortis',
        name: 'Fulgur Mortis',
        desc: 'THUNDER SCEPTRE: +80 INT, +800 Max MP, +30 DMG',
        intelligence: 80,
        mp: 800,
        strength: 30,
        price: 720,
        image: 'fulgur-mortis.png'
      },
      magic_reborn: {
        resultKey: 'mortis_ultima',
        name: 'Mortis Ultima',
        desc: 'DIVINE RESURRECTION: Instantly revives with 100% HP & MP when fallen, or heals +800 HP!',
        price: 900,
        image: 'mortis-ultima.png'
      }
    };
  }

  tryMergeInventoryItems(autoKey = null) {
    if (!this.mobaState || !this.mobaState.playing || this.mobaState.winner) return;
    const mergeKey = autoKey || this.checkMobaMergeable();
    if (!mergeKey) {
      this.log("🎒 Need 3 identical items in inventory to merge!", "info");
      this.showMobaAlert("Need 3 identical items to merge into 1 Legendary!", "text-yellow-300");
      return;
    }

    const recipes = this.getMobaMergeRecipes();
    const recipe = recipes[mergeKey];
    if (!recipe) return;

    // Locate the 3 slots with this item
    const matchingIndices = [];
    for (let i = 0; i < this.mobaState.inventory.length; i++) {
      const it = this.mobaState.inventory[i];
      if (it && it.key === mergeKey) {
        matchingIndices.push(i);
        if (matchingIndices.length === 3) break;
      }
    }

    if (matchingIndices.length < 3) return;

    // Deduct the 3 individual items' stats
    matchingIndices.forEach(idx => {
      const it = this.mobaState.inventory[idx];
      if (it) {
        if (it.strength) this.mobaState.heroStats.damage -= it.strength;
        if (it.speed) this.mobaState.heroStats.speed -= it.speed;
        if (it.armor) this.mobaState.heroStats.armor = Math.max(0, (this.mobaState.heroStats.armor || 0) - it.armor);
        if (it.hp) {
          this.mobaState.heroStats.maxHp -= it.hp;
          this.mobaState.heroStats.hp = Math.min(this.mobaState.heroStats.hp, this.mobaState.heroStats.maxHp);
        }
        if (it.mp) {
          this.mobaState.heroStats.maxMp -= it.mp;
          this.mobaState.heroStats.mp = Math.min(this.mobaState.heroStats.mp, this.mobaState.heroStats.maxMp);
        }
        if (it.intelligence) this.mobaState.heroStats.intelligence = Math.max(0, (this.mobaState.heroStats.intelligence || 0) - it.intelligence);
      }
      this.mobaState.inventory[idx] = null;
    });

    // Place the merged item in the first slot
    const targetSlot = matchingIndices[0];
    const mergedItem = {
      key: recipe.resultKey,
      name: recipe.name,
      desc: recipe.desc,
      strength: recipe.strength || 0,
      armor: recipe.armor || 0,
      speed: recipe.speed || 0,
      hp: recipe.hp || 0,
      mp: recipe.mp || 0,
      intelligence: recipe.intelligence || 0,
      price: recipe.price || 600,
      isMerged: true
    };
    this.mobaState.inventory[targetSlot] = mergedItem;

    // Add merged item stats
    if (mergedItem.strength) this.mobaState.heroStats.damage += mergedItem.strength;
    if (mergedItem.speed) this.mobaState.heroStats.speed += mergedItem.speed;
    if (mergedItem.armor) this.mobaState.heroStats.armor = (this.mobaState.heroStats.armor || 0) + mergedItem.armor;
    if (mergedItem.hp) {
      this.mobaState.heroStats.maxHp += mergedItem.hp;
      this.mobaState.heroStats.hp += mergedItem.hp;
    }
    if (mergedItem.mp) {
      this.mobaState.heroStats.maxMp += mergedItem.mp;
      this.mobaState.heroStats.mp += mergedItem.mp;
    }
    if (mergedItem.intelligence) this.mobaState.heroStats.intelligence = (this.mobaState.heroStats.intelligence || 0) + mergedItem.intelligence;

    // Celebratory effects
    this.mobaPlaySound('confirm');
    if (this.mobaState.currentPos) {
      this.addMobaCombatText(this.mobaState.currentPos[0], 2.5, this.mobaState.currentPos[2], `✨ 3x MERGED!`, '#f59e0b');
    }
    this.showMobaAlert(`✨ 3 ITEMS MERGED INTO ${mergedItem.name}! (+2 SLOTS FREED)`, 'text-amber-300');
    this.log(`✨ 3 items merged into 1: ${mergedItem.name}!`, "success");

    this.recalculateMobaHeroStatsFromInventory();
    this.mobaUpdateInventoryUI();
  }

  sellMobaItem(index) {
    if (!this.mobaState || !this.mobaState.playing || !Array.isArray(this.mobaState.inventory)) return;
    if (index < 0 || index >= this.mobaState.inventory.length) return;
    const item = this.mobaState.inventory[index];
    if (!item) return;

    // Refund 60% of original price
    const refund = Math.floor((item.price || 200) * 0.6);
    this.mobaState.gold += refund;

    this.mobaState.inventory[index] = null;
    this.recalculateMobaHeroStatsFromInventory();

    this.log(`🎒 Sold ${item.name} for 🪙 ${refund} Gold!`, "info");
    this.mobaPlaySound('back');

    this.mobaUpdateInventoryUI();
    this.updateMobaShopUI(this.mobaState.gold);
  }

  showMobaHudTooltip(text) {
    const el = document.getElementById('moba-hud-description');
    const txt = document.getElementById('moba-hud-description-text');
    if (el && txt) {
      txt.textContent = text;
      el.style.opacity = '1';
      if (this._mobaTooltipTimeout) clearTimeout(this._mobaTooltipTimeout);
      // Auto fadeout after 3.5 seconds so mobile touch users have time to read the popup
      this._mobaTooltipTimeout = setTimeout(() => {
        if (el) el.style.opacity = '0';
      }, 3500);
    }
    const footerTxt = document.getElementById('moba-footer-description-content');
    if (footerTxt) {
      footerTxt.textContent = text;
    }
  }

  hideMobaHudTooltip() {
    const el = document.getElementById('moba-hud-description');
    if (el) {
      if (this._mobaTooltipTimeout) clearTimeout(this._mobaTooltipTimeout);
      el.style.opacity = '0';
    }
    const footerTxt = document.getElementById('moba-footer-description-content');
    if (footerTxt) {
      footerTxt.textContent = "Hover over an ability or item to view details.";
    }
  }

  useMobaItem(index) {
    if (!this.mobaState || !this.mobaState.playing || !Array.isArray(this.mobaState.inventory)) return;
    if (index < 0 || index >= this.mobaState.inventory.length) return;
    const item = this.mobaState.inventory[index];
    if (!item) return;

    if (item.key === 'magic_reborn') {
      const stats = this.mobaState.heroStats;
      if (stats.hp <= 0) {
        // Player is dead, cut remaining respawn time in half!
        if (this._playerRespawnRemaining !== undefined && this._playerRespawnRemaining > 0) {
          this._playerRespawnRemaining = this._playerRespawnRemaining / 2.0;
          this.log("🔮 Magic Reborn consumed! Respawn wait time halved!", "success");
          this.showMobaAlert(`✨ RESPAWN TIME HALVED: ${this._playerRespawnRemaining.toFixed(1)}s!`, 'text-blue-400');
          this.mobaPlaySound('confirm');
          
          this.mobaState.inventory[index] = null;
          this.mobaUpdateInventoryUI();
        } else {
          this.log("Cannot use Magic Reborn now.", "error");
        }
      } else {
        // Player is alive, drink for +10 HP heal
        stats.hp = Math.min(stats.maxHp, stats.hp + 10);
        if (this.mobaState.currentPos) {
          this.addMobaCombatText(this.mobaState.currentPos[0], 2.2, this.mobaState.currentPos[2], `+10 HP`, '#10b981');
        }
        this.log("🔮 Magic Reborn consumed! Healed +10 HP.", "success");
        this.mobaPlaySound('confirm');

        this.mobaState.inventory[index] = null;
        this.mobaUpdateInventoryUI();
      }
    } else if (item.key === 'mortis_ultima') {
      // Legendary Divine Rebirth Potion
      const stats = this.mobaState.heroStats;
      if (stats.hp <= 0) {
        // Instant full revival!
        this._playerRespawnRemaining = 0;
        this.scatterCorpseRavens('player');
        this.mobaState.deathTimestamp = null;
        this.mobaState.corpsePos = null;
        const respOverlay = document.getElementById('moba-respawn-overlay');
        if (respOverlay) respOverlay.classList.add('hidden');
        stats.hp = stats.maxHp;
        stats.mp = stats.maxMp;
        const basePos = this.mobaState.team === 'RED' ? [-46.5, 0, -46.5] : [46.5, 0, 46.5];
        this.mobaState.currentPos = [...basePos];
        this.mobaState.targetPos = null;
        this.mobaState.targetEntity = null;
        this.mobaState.currentTargetId = null;
        this.log("🌟 Mortis Ultima consumed! Instant divine rebirth!", "success");
        this.showMobaAlert("🌟 DIVINE REBIRTH! INSTANTLY RESURRECTED AT 100%!", "text-yellow-300");
        this.mobaPlaySound('confirm');
        this.mobaState.inventory[index] = null;
        this.mobaUpdateInventoryUI();
      } else {
        // Super heal +800 HP & +400 MP!
        stats.hp = Math.min(stats.maxHp, stats.hp + 800);
        stats.mp = Math.min(stats.maxMp, (stats.mp || 0) + 400);
        if (this.mobaState.currentPos) {
          this.addMobaCombatText(this.mobaState.currentPos[0], 2.2, this.mobaState.currentPos[2], `+800 HP!`, '#fbbf24');
        }
        this.log("🌟 Mortis Ultima consumed! Healed +800 HP & +400 MP!", "success");
        this.showMobaAlert("🌟 MORTIS ULTIMA: +800 HP & +400 MP RESTORED!", "text-yellow-300");
        this.mobaPlaySound('confirm');
        this.mobaState.inventory[index] = null;
        this.mobaUpdateInventoryUI();
      }
    } else {
      this.log(`🎒 ${item.name} is a passive stat item. It cannot be consumed.`, "info");
    }
  }


  updateMobaShopUI(goldVal) {
    const gold = goldVal !== undefined ? goldVal : ((this.mobaState && this.mobaState.gold !== undefined) ? this.mobaState.gold : 200);
    const shopGoldEl = document.getElementById('moba-shop-gold-display');
    if (shopGoldEl) {
      shopGoldEl.textContent = gold;
    }
    const hudGoldEl = document.getElementById('moba-gold');
    if (hudGoldEl) {
      hudGoldEl.textContent = gold;
    }

    // Dynamically update purchase buttons and affordability styling in the base shop
    const buyBtns = document.querySelectorAll('.moba-shop-buy-btn');
    buyBtns.forEach(btn => {
      const itemKey = btn.getAttribute('data-item-key');
      const sameCount = (this.mobaState && Array.isArray(this.mobaState.inventory)) ?
        this.mobaState.inventory.filter(s => s && s.key === itemKey).length : 0;
      const price = parseInt(btn.getAttribute('data-item-price') || '0', 10);

      if (sameCount >= 3) {
        btn.classList.remove('bg-amber-500', 'hover:bg-amber-400', 'text-slate-950', 'bg-slate-700', 'hover:bg-slate-600', 'text-slate-300', 'opacity-70');
        btn.classList.add('bg-slate-800', 'text-amber-400', 'opacity-60', 'cursor-not-allowed');
        btn.textContent = 'MAX 3';
        btn.title = `Maximum 3 of this item allowed in inventory (3 is max)`;
        btn.disabled = true;
      } else if (gold < price) {
        btn.classList.remove('bg-amber-500', 'hover:bg-amber-400', 'text-slate-950', 'bg-slate-800', 'text-amber-400', 'cursor-not-allowed');
        btn.classList.add('bg-slate-700', 'hover:bg-slate-600', 'text-slate-300', 'opacity-70');
        btn.textContent = 'BUY';
        btn.title = `Requires 🪙 ${price} Gold (Need ${price - gold} more)`;
        btn.disabled = true;
      } else {
        btn.classList.remove('bg-slate-700', 'hover:bg-slate-600', 'text-slate-300', 'opacity-70', 'bg-slate-800', 'text-amber-400', 'cursor-not-allowed');
        btn.classList.add('bg-amber-500', 'hover:bg-amber-400', 'text-slate-950');
        btn.textContent = 'BUY';
        btn.title = `Click to purchase for 🪙 ${price} Gold`;
        btn.disabled = false;
      }
    });
  }

  mobaUpdateInventoryUI() {
    const grid = document.getElementById('moba-inventory-grid');
    if (!grid) return;
    grid.innerHTML = '';

    // Toggle merge button visibility
    const mergeBtn = document.getElementById('moba-btn-merge');
    const mergeKey = this.checkMobaMergeable();
    if (mergeBtn) {
      if (mergeKey) {
        mergeBtn.classList.remove('hidden');
        mergeBtn.classList.add('flex');
        mergeBtn.innerHTML = `<span>✨ MERGE 3x</span>`;
        mergeBtn.title = `3x matching items found! Click to forge Legendary ${mergeKey.toUpperCase()}!`;
      } else {
        mergeBtn.classList.add('hidden');
        mergeBtn.classList.remove('flex');
      }
    }

    if (!Array.isArray(this.mobaState.inventory)) {
      this.mobaState.inventory = [null, null, null, null, null, null];
    }

    const itemImages = {
      blade: 'aether-gladius.png',
      boots: 'lux-feather.png',
      heart: 'silva-heart.png',
      scepter: 'vita-mindza.png',
      shield: 'ventus-aegis.png',
      corona: 'corona-ignifera.png',
      fulgur: 'fulgur-stone.png',
      magic_reborn: 'aqua-sanctum.png',
      aether_fortis: 'aether-fortis.png',
      caelum_feather: 'caelum-dust.png',
      sanguis_vita: 'sanguis-vita.png',
      terra_sanctum: 'terra-sanctum.png',
      aether_scale: 'aether-scale.png',
      corona_umbra: 'corona-umbra.png',
      fulgur_mortis: 'fulgur-mortis.png',
      mortis_ultima: 'mortis-ultima.png'
    };

    for (let i = 0; i < 6; i++) {
      const item = this.mobaState.inventory[i];
      const slot = document.createElement('div');
      const borderClass = item && item.isMerged ? 'border-yellow-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]' : 'border-slate-700';
      slot.className = `w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 border ${borderClass} bg-slate-950/80 rounded-md flex items-center justify-center text-center text-slate-400 select-none relative cursor-pointer hover:border-amber-400 overflow-hidden p-[0.5px] shadow-sm`;
      if (item) {
        const imageFile = itemImages[item.key] || 'aether-gladius.png';
        const imagePath = `assets/textures/moba/invertory/${imageFile}`;
        const starBadge = item.isMerged ? `<div class="absolute bottom-0 left-0 bg-yellow-500/90 text-slate-950 font-black text-[6.5px] sm:text-[8px] px-1 rounded-tr leading-tight z-20 shadow">★ LEG</div>` : '';

        slot.innerHTML = `
          <div class="absolute inset-0 bg-cover bg-center opacity-90 group-hover:scale-105 transition-transform" style="background-image: url('${imagePath}');"></div>
          <div class="absolute inset-0 bg-black/40 hover:bg-transparent transition-colors flex items-center justify-center">
            <span class="font-black text-slate-100 text-[7px] sm:text-[9.5px] md:text-[11px] leading-tight text-shadow z-10 bg-black/60 px-1 py-0.5 rounded truncate max-w-[95%]">${item.name.split(' ').pop()}</span>
          </div>
          ${starBadge}
          <div class="absolute top-0 right-0 bg-red-600 hover:bg-red-500 text-white rounded-full w-3 h-3 sm:w-4 sm:h-4 md:w-4.5 md:h-4.5 flex items-center justify-center font-bold text-[7.5px] sm:text-[9.5px] md:text-[11px] z-20 shadow-md cursor-pointer active:scale-90 transition-transform leading-none" onclick="event.stopPropagation(); app.sellMobaItem(${i})" title="Sell item for 60% gold">×</div>
        `;
        slot.title = `${item.name}: ${item.desc} (Click to consume/use, click top cross to SELL)`;
        slot.setAttribute('onclick', `app.useMobaItem(${i})`);
        
        // Tooltip description
        const tooltipStr = `${item.name}: ${item.desc} (Left-click to activate / Click '×' to sell for gold)`;
        slot.setAttribute('onmouseenter', `app.showMobaHudTooltip("${tooltipStr}")`);
        slot.setAttribute('onmouseleave', 'app.hideMobaHudTooltip()');
        slot.setAttribute('ontouchstart', `app.showMobaHudTooltip("${tooltipStr}")`);
        slot.setAttribute('ontouchend', 'app.hideMobaHudTooltip()');
      } else {
        slot.innerHTML = `<span class="opacity-35 text-[9px] sm:text-[11px] md:text-sm font-mono font-bold">${i + 1}</span>`;
        slot.setAttribute('onmouseenter', `app.showMobaHudTooltip("Empty Inventory Slot ${i + 1}")`);
        slot.setAttribute('onmouseleave', 'app.hideMobaHudTooltip()');
      }
      grid.appendChild(slot);
    }
  }

}

export function registerMobaShop(EngineApp) {
  for (const key of Object.getOwnPropertyNames(MobaShopExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(MobaShopExtension.prototype, key)
      );
    }
  }
}
