/** Project Workspace: Scene Hierarchy, Object Inspector, Materials, Post-Processing & Physics UI */
import { FILAMENT_MATERIALS_CATALOG } from "../../maps/index.js";
import {
  DEMO_SCENES,
  normalizeDemoId,
  isCharacterDemo,
  isFpsDemo,
  isPbrPreviewDemo,
  isMatrixDemo,
  isTrefoilStudioDemo,
  isSlotMachineDemo,
  isSlidingPuzzleDemo,
  isPlinkoDemo,
  isRouletteDemo,
  isBingoDemo
} from "../core/DemoRegistry.js";

export class WorkspaceUIExtension {
  populateUnifiedSelects() {
    this.unifiedDemoConfig = DEMO_SCENES;

    // 1. Populate demo-scene-select & viewport-demo-scene-select from pure JS DEMO_SCENES
    const demoSelect = document.getElementById('demo-scene-select');
    const viewportDemoSelect = document.getElementById('viewport-demo-scene-select');
    if (demoSelect) {
      demoSelect.innerHTML = '';
      if (viewportDemoSelect) viewportDemoSelect.innerHTML = '';
      const activeId = normalizeDemoId(this.state.demoScene);
      DEMO_SCENES.forEach(item => {
        const option = document.createElement('option');
        option.value = item.value;
        option.textContent = item.name;
        if (item.value === activeId) {
          option.selected = true;
        }
        demoSelect.appendChild(option);

        if (viewportDemoSelect) {
          const vpOption = document.createElement('option');
          vpOption.value = item.value;
          vpOption.textContent = item.name;
          if (item.value === activeId) {
            vpOption.selected = true;
          }
          viewportDemoSelect.appendChild(vpOption);
        }
      });
    }
  }


  syncControlsWithState() {
    const rSlider = document.getElementById('slider-roughness');
    if (rSlider) { rSlider.value = this.state.roughness; const v = document.getElementById('val-roughness'); if (v) v.textContent = this.state.roughness.toFixed(2); }
    const mSlider = document.getElementById('slider-metallic');
    if (mSlider) { mSlider.value = this.state.metallic; const v = document.getElementById('val-metallic'); if (v) v.textContent = this.state.metallic.toFixed(2); }
    const spSlider = document.getElementById('slider-speed');
    if (spSlider) { spSlider.value = this.state.speed; const v = document.getElementById('val-speed'); if (v) v.textContent = this.state.speed.toFixed(2); }

    const activeDemoId = normalizeDemoId(this.state.demoScene);
    const demoSelect = document.getElementById('demo-scene-select');
    if (demoSelect) demoSelect.value = activeDemoId;
    const viewportDemoSelect = document.getElementById('viewport-demo-scene-select');
    if (viewportDemoSelect) viewportDemoSelect.value = activeDemoId;

    this.updateHUDStats();
    this.updateSceneEntitiesForActiveDemo();
  }


  initProjectWorkspace() {
    // 1. Sub-Tab Switching inside "Project" Main Tab
    const subtabBtns = document.querySelectorAll('.proj-subtab-btn');
    const subContents = document.querySelectorAll('.proj-subcontent');

    const activateSubtab = (subtabKey) => {
      subtabBtns.forEach(b => {
        if (b.dataset.subtab === subtabKey) {
          b.classList.add('active');
        } else {
          b.classList.remove('active');
        }
      });
      subContents.forEach(c => {
        if (c.id === `subtab-${subtabKey}`) {
          c.classList.add('active');
          c.style.display = 'flex';
        } else {
          c.classList.remove('active');
          c.style.display = 'none';
        }
      });
    };

    this.activateProjectSubtab = activateSubtab;

    subtabBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        this._userSelectedProjectSubtab = true;
        const subtabKey = btn.dataset.subtab || (e.currentTarget && e.currentTarget.dataset.subtab);
        if (subtabKey) {
          activateSubtab(subtabKey);
        }
      });
    });

    // 2. Hierarchy Tree & Object Inspector
    this.renderHierarchyTree();
    this.bindInspectorControls();
    this.bindPlayerControllerUI();
    this.initPhysicsEngineUI();
    this.renderCollisionRegister();
    this.initFpsDamageWorkspace();
    this.initMapSettingsWorkspace();
    this.initItemsWorkspace();
    this.initMaterialsWorkspace();
    this.initHzbWorkspace();
    if (this.speechAnnouncer) {
      this.speechAnnouncer.initWorkspace();
    }
    this.loadQuakeMap('q3dm17', false);
  }


  initMaterialsWorkspace() {
    this.currentMaterialFilter = 'all';
    this.activeTunedMaterial = 'wood';

    // 1. Material Filter buttons
    const filterBtns = document.querySelectorAll('.btn-mat-filter');
    filterBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        filterBtns.forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        this.currentMaterialFilter = e.currentTarget.dataset.filter || 'all';
        this.renderMaterialsCatalogCards(this.currentMaterialFilter);
      });
    });

    // 2. Initial Grid Render
    this.renderMaterialsCatalogCards('all');

    // 3. Tuner Slider Event Listeners
    const bindTunerSlider = (id, valId, prop, suffix = '') => {
      const el = document.getElementById(id);
      const valEl = document.getElementById(valId);
      if (el) {
        el.addEventListener('input', (e) => {
          const val = parseFloat(e.target.value);
          if (valEl) valEl.textContent = `${val.toFixed(2)}${suffix}`;
          
          const mat = FILAMENT_MATERIALS_CATALOG[this.activeTunedMaterial];
          if (mat) {
            mat[prop] = val;
          }

          // Apply live to selected scene entity
          const entity = this.sceneEntities[this.selectedEntityIndex];
          if (entity && entity.materialKey === this.activeTunedMaterial) {
            if (prop === 'roughness') entity.roughness = val;
            if (prop === 'metallic') entity.metallic = val;
          }

          this.updateMobileCostStats(mat);
        });
      }
    };

    bindTunerSlider('tuner-roughness', 'val-tuner-roughness', 'roughness');
    bindTunerSlider('tuner-metallic', 'val-tuner-metallic', 'metallic');
    bindTunerSlider('tuner-clearcoat', 'val-tuner-clearcoat', 'clearCoat');
    bindTunerSlider('tuner-noisescale', 'val-tuner-noisescale', 'noiseScale', 'x');
    bindTunerSlider('tuner-anisotropy', 'val-tuner-anisotropy', 'anisotropy');

    const colorPicker = document.getElementById('tuner-basecolor');
    if (colorPicker) {
      colorPicker.addEventListener('input', (e) => {
        const hex = e.target.value;
        const r = parseInt(hex.slice(1, 3), 16) / 255.0;
        const g = parseInt(hex.slice(3, 5), 16) / 255.0;
        const b = parseInt(hex.slice(5, 7), 16) / 255.0;
        const mat = FILAMENT_MATERIALS_CATALOG[this.activeTunedMaterial];
        if (mat) {
          mat.color = [r, g, b];
        }
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity && entity.materialKey === this.activeTunedMaterial) {
          entity.color = [r, g, b];
        }
      });
    }

    // Apply button
    const btnApply = document.getElementById('btn-apply-active-mat');
    if (btnApply) {
      btnApply.addEventListener('click', () => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          this.applyMaterialToEntity(entity, this.activeTunedMaterial);
        }
      });
    }

    this.selectTunedMaterial('wood');
  }

  selectTunedMaterial(matKey) {
    const mat = FILAMENT_MATERIALS_CATALOG[matKey];
    if (!mat) return;
    this.activeTunedMaterial = matKey;

    const nameEl = document.getElementById('tuner-mat-name');
    const descEl = document.getElementById('tuner-mat-desc');
    const swatchEl = document.getElementById('tuner-preview-swatch');
    const badgeEl = document.getElementById('tuner-mat-cost-badge');

    if (nameEl) nameEl.textContent = mat.name;
    if (descEl) descEl.textContent = mat.desc;
    if (swatchEl) swatchEl.style.background = mat.swatch;
    if (badgeEl) {
      badgeEl.textContent = `MAT COST: ${mat.matCost.rating}`;
      badgeEl.className = `mat-cost-badge ${mat.matCost.badgeClass}`;
    }

    // Update Tuner sliders
    const rEl = document.getElementById('tuner-roughness');
    const mEl = document.getElementById('tuner-metallic');
    const cEl = document.getElementById('tuner-clearcoat');
    const sEl = document.getElementById('tuner-noisescale');
    const aEl = document.getElementById('tuner-anisotropy');

    if (rEl) rEl.value = mat.roughness;
    if (mEl) mEl.value = mat.metallic;
    if (cEl) cEl.value = mat.clearCoat || 0;
    if (sEl) sEl.value = mat.noiseScale || 1;
    if (aEl) aEl.value = mat.anisotropy || 0;

    const rVal = document.getElementById('val-tuner-roughness');
    const mVal = document.getElementById('val-tuner-metallic');
    const cVal = document.getElementById('val-tuner-clearcoat');
    const sVal = document.getElementById('val-tuner-noisescale');
    const aVal = document.getElementById('val-tuner-anisotropy');

    if (rVal) rVal.textContent = mat.roughness.toFixed(2);
    if (mVal) mVal.textContent = mat.metallic.toFixed(2);
    if (cVal) cVal.textContent = (mat.clearCoat || 0).toFixed(2);
    if (sVal) sVal.textContent = `${(mat.noiseScale || 1).toFixed(1)}x`;
    if (aVal) aVal.textContent = (mat.anisotropy || 0).toFixed(2);

    const cp = document.getElementById('tuner-basecolor');
    if (cp && mat.color) {
      const hexR = Math.round(mat.color[0] * 255).toString(16).padStart(2, '0');
      const hexG = Math.round(mat.color[1] * 255).toString(16).padStart(2, '0');
      const hexB = Math.round(mat.color[2] * 255).toString(16).padStart(2, '0');
      cp.value = `#${hexR}${hexG}${hexB}`;
    }

    this.updateMobileCostStats(mat);
  }

  updateMobileCostStats(mat) {
    if (!mat) return;
    const aluEl = document.getElementById('stat-mat-alus');
    const bandEl = document.getElementById('stat-mat-bandwidth');
    const timeEl = document.getElementById('stat-mat-frametime');
    const verdEl = document.getElementById('stat-mat-verdict');

    if (aluEl) aluEl.textContent = mat.matCost.alus;
    if (bandEl) bandEl.textContent = mat.matCost.bandwidth;
    if (timeEl) timeEl.textContent = mat.matCost.fpsEstimate;
    if (verdEl) {
      verdEl.textContent = mat.matCost.mobileVerdict;
      verdEl.style.color = mat.matCost.rating === 'LOW' ? '#10b981' : (mat.matCost.rating === 'MEDIUM' ? '#f59e0b' : '#f43f5e');
    }
  }

  renderMaterialsCatalogCards(categoryFilter = 'all') {
    const grid = document.getElementById('materials-cards-grid');
    if (!grid) return;

    grid.innerHTML = '';
    const filtered = Object.values(FILAMENT_MATERIALS_CATALOG).filter(mat => {
      if (categoryFilter === 'all') return true;
      return mat.category === categoryFilter;
    });

    filtered.forEach(mat => {
      const card = document.createElement('div');
      card.className = `mat-card ${mat.key === this.activeTunedMaterial ? 'active' : ''}`;
      card.id = `mat-card-${mat.key}`;

      card.innerHTML = `
        <div class="mat-card-header">
          <div class="mat-card-header-left">
            <span class="mat-card-icon">${mat.icon}</span>
            <h4 class="mat-card-title">${mat.name}</h4>
          </div>
          <span class="mat-cost-badge ${mat.matCost.badgeClass}">MAT COST: ${mat.matCost.rating}</span>
        </div>

        <div class="mat-swatch-banner" style="background: ${mat.swatch};"></div>

        <div class="mat-card-body">
          <p class="mat-card-desc">${mat.desc}</p>
          <div class="mat-cost-breakdown">
            <div class="cost-item">
              <span class="cost-label">ALUs:</span>
              <span class="cost-val font-mono">${mat.matCost.alus}</span>
            </div>
            <div class="cost-item">
              <span class="cost-label">Tex Samplers:</span>
              <span class="cost-val font-mono">${mat.matCost.texSamplers}</span>
            </div>
            <div class="cost-item">
              <span class="cost-label">VRAM Bandwidth:</span>
              <span class="cost-val font-mono">${mat.matCost.bandwidth}</span>
            </div>
            <div class="cost-item">
              <span class="cost-label">Mobile Safety:</span>
              <span class="cost-val font-mono" style="color: ${mat.matCost.rating === 'LOW' ? '#10b981' : (mat.matCost.rating === 'MEDIUM' ? '#f59e0b' : '#f43f5e')};">${mat.matCost.mobileVerdict}</span>
            </div>
          </div>

          <div class="mat-card-actions">
            <button class="btn-action btn-mat-tune" data-mat-key="${mat.key}" style="flex: 1; padding: 7px 10px; font-size: 11px; background: rgba(56,189,248,0.15); border-color: var(--accent-cyan);">
              🎛 Tune in Lab
            </button>
            <button class="btn-action btn-mat-apply-direct" data-mat-key="${mat.key}" style="flex: 1; padding: 7px 10px; font-size: 11px; background: rgba(16,185,129,0.15); border-color: #10b981;">
              ⚡ Apply Object
            </button>
          </div>
        </div>
      `;

      card.querySelector('.btn-mat-tune')?.addEventListener('click', (e) => {
        e.stopPropagation();
        document.querySelectorAll('.mat-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        this.selectTunedMaterial(mat.key);
      });

      card.querySelector('.btn-mat-apply-direct')?.addEventListener('click', (e) => {
        e.stopPropagation();
        document.querySelectorAll('.mat-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        this.selectTunedMaterial(mat.key);
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          this.applyMaterialToEntity(entity, mat.key);
        }
      });

      card.addEventListener('click', () => {
        document.querySelectorAll('.mat-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        this.selectTunedMaterial(mat.key);
      });

      grid.appendChild(card);
    });
  }

  applyMaterialToEntity(entity, matKey) {
    const mat = FILAMENT_MATERIALS_CATALOG[matKey];
    if (!entity || !mat) return;

    entity.materialKey = matKey;
    entity.roughness = mat.roughness;
    entity.metallic = mat.metallic;
    entity.color = [...mat.color];

    // Persist material override on a per-scene, per-entity-id basis
    const ds = this.state.demoScene || '';
    const overrideKey = `${ds}:${entity.id}`;
    if (!this.state.materialOverrides) {
      this.state.materialOverrides = {};
    }
    this.state.materialOverrides[overrideKey] = matKey;

    // If this is the active inspectable mesh in Demo 1 / Demo 3 (where id is 0)
    if (entity.id === 0 || entity.layer === 'PBR Inspect Target') {
      this.activeTunedMaterial = matKey;
      this.state.roughness = mat.roughness;
      this.state.metallic = mat.metallic;
      this.state.baseColor = [...mat.color];
      
      // Update the sliders in Materials catalog UI if they exist
      const sliderRough = document.getElementById('slider-material-roughness');
      const valRough = document.getElementById('val-material-roughness');
      if (sliderRough) {
        sliderRough.value = mat.roughness;
        if (valRough) valRough.textContent = mat.roughness.toFixed(2);
      }
      const sliderMetal = document.getElementById('slider-material-metallic');
      const valMetal = document.getElementById('val-material-metallic');
      if (sliderMetal) {
        sliderMetal.value = mat.metallic;
        if (valMetal) valMetal.textContent = mat.metallic.toFixed(2);
      }
    }

    this.renderHierarchyTree();
    this.populateInspector(entity);
    this.showPickupToast(mat.name, `Applied to ${entity.name} (MAT COST: ${mat.matCost.rating})`, 'ammo');
    this.log(`Applied material [${mat.name}] to scene entity "${entity.name}" (ALUs: ${mat.matCost.alus})`, "success");
  }

  initPostProcessingWorkspace() {
    this.postProcState = {
      hzb: {
        enabled: true,
        culling: true,
        ssr: true,
        viewMode: 'none',
        mipLevel: 0,
        steps: 8,
        cullRate: 48.2
      },
      bloom: {
        enabled: true,
        threshold: 0.38,
        sensitivity: 0.65,
        intensity: 2.10,
        radius: 1.75,
        passes: 4,
        anamorphic: false,
        chromatic: true
      },
      volumetric: {
        enabled: false,
        sunTracking: true,
        colorPreset: 'golden',
        color: [1.0, 0.85, 0.45],
        samples: 24,
        density: 0.80,
        decay: 0.95,
        weight: 0.20
      }
    };

    // Alias for legacy references
    this.hzbState = this.postProcState.hzb;

    // Post-Processing Sub-Tab Navigation (HZB, Bloom, Volumetric)
    const postTabBtns = document.querySelectorAll('[data-post-tab]');
    postTabBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        postTabBtns.forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.post-proc-view').forEach(v => v.style.display = 'none');
        e.currentTarget.classList.add('active');
        const targetView = document.getElementById(`post-view-${e.currentTarget.dataset.postTab}`);
        if (targetView) targetView.style.display = 'block';
        this.log(`Post-Processing Sub-Tab Selected: ${e.currentTarget.dataset.postTab.toUpperCase()}`, "info");
      });
    });

    // HZB Controls
    const toggleHzb = document.getElementById('toggle-hzb-enable');
    if (toggleHzb) {
      toggleHzb.checked = this.postProcState.hzb.enabled;
      toggleHzb.addEventListener('change', (e) => {
        this.postProcState.hzb.enabled = e.target.checked;
        this.log(`HZB Hierarchical Z-Buffer: ${e.target.checked ? 'ACTIVE' : 'DISABLED'}`, "info");
      });
    }

    const toggleCulling = document.getElementById('toggle-hzb-culling');
    if (toggleCulling) {
      toggleCulling.checked = this.postProcState.hzb.culling;
      toggleCulling.addEventListener('change', (e) => {
        this.postProcState.hzb.culling = e.target.checked;
        this.log(`HZB Early-Z Occlusion Culling: ${e.target.checked ? 'ACTIVE' : 'BYPASS'}`, "info");
      });
    }

    const toggleSsr = document.getElementById('toggle-hzb-ssr');
    if (toggleSsr) {
      toggleSsr.checked = this.postProcState.hzb.ssr;
      toggleSsr.addEventListener('change', (e) => {
        this.postProcState.hzb.ssr = e.target.checked;
        this.log(`HZB SSR Raymarching: ${e.target.checked ? 'ACTIVE' : 'BYPASS'}`, "info");
      });
    }

    const selectHzbView = document.getElementById('select-hzb-viewmode');
    if (selectHzbView) {
      selectHzbView.value = this.postProcState.hzb.viewMode;
      selectHzbView.addEventListener('change', (e) => {
        this.postProcState.hzb.viewMode = e.target.value;
        this.log(`HZB Viewport Visualizer Mode: ${e.target.value}`, "success");
      });
    }

    const sliderMip = document.getElementById('slider-hzb-miplevel');
    const valMip = document.getElementById('val-hzb-miplevel');
    if (sliderMip) {
      sliderMip.addEventListener('input', (e) => {
        this.postProcState.hzb.mipLevel = parseInt(e.target.value);
        if (valMip) valMip.textContent = `Mip ${this.postProcState.hzb.mipLevel} (${Math.pow(2, 5 - this.postProcState.hzb.mipLevel)}x${Math.pow(2, 5 - this.postProcState.hzb.mipLevel)})`;
      });
    }

    const sliderSteps = document.getElementById('slider-hzb-steps');
    const valSteps = document.getElementById('val-hzb-steps');
    if (sliderSteps) {
      sliderSteps.addEventListener('input', (e) => {
        this.postProcState.hzb.steps = parseInt(e.target.value);
        if (valSteps) valSteps.textContent = `${this.postProcState.hzb.steps} steps`;
      });
    }

    // Bloom Controls
    const toggleBloom = document.getElementById('toggle-bloom-enable');
    if (toggleBloom) {
      toggleBloom.checked = this.postProcState.bloom.enabled;
      toggleBloom.addEventListener('change', (e) => {
        this.postProcState.bloom.enabled = e.target.checked;
        this.log(`HDR Bloom: ${e.target.checked ? 'ACTIVE' : 'DISABLED'}`, "info");
      });
    }

    const toggleAnamorphic = document.getElementById('toggle-bloom-anamorphic');
    if (toggleAnamorphic) {
      toggleAnamorphic.checked = this.postProcState.bloom.anamorphic;
      toggleAnamorphic.addEventListener('change', (e) => {
        this.postProcState.bloom.anamorphic = e.target.checked;
      });
    }

    const toggleChromatic = document.getElementById('toggle-bloom-chromatic');
    if (toggleChromatic) {
      toggleChromatic.checked = this.postProcState.bloom.chromatic;
      toggleChromatic.addEventListener('change', (e) => {
        this.postProcState.bloom.chromatic = e.target.checked;
      });
    }

    const sliderThreshold = document.getElementById('slider-bloom-threshold');
    const valThreshold = document.getElementById('val-bloom-threshold');
    if (sliderThreshold) {
      sliderThreshold.value = this.postProcState.bloom.threshold;
      if (valThreshold) valThreshold.textContent = this.postProcState.bloom.threshold.toFixed(2);
      sliderThreshold.addEventListener('input', (e) => {
        this.postProcState.bloom.threshold = parseFloat(e.target.value);
        if (valThreshold) valThreshold.textContent = this.postProcState.bloom.threshold.toFixed(2);
      });
    }

    const sliderSensitivity = document.getElementById('slider-bloom-sensitivity');
    const valSensitivity = document.getElementById('val-bloom-sensitivity');
    if (sliderSensitivity) {
      sliderSensitivity.value = this.postProcState.bloom.sensitivity;
      if (valSensitivity) valSensitivity.textContent = this.postProcState.bloom.sensitivity.toFixed(2);
      sliderSensitivity.addEventListener('input', (e) => {
        this.postProcState.bloom.sensitivity = parseFloat(e.target.value);
        if (valSensitivity) valSensitivity.textContent = this.postProcState.bloom.sensitivity.toFixed(2);
      });
    }

    const sliderIntensity = document.getElementById('slider-bloom-intensity');
    const valIntensity = document.getElementById('val-bloom-intensity');
    if (sliderIntensity) {
      sliderIntensity.value = this.postProcState.bloom.intensity;
      if (valIntensity) valIntensity.textContent = `${this.postProcState.bloom.intensity.toFixed(2)}x`;
      sliderIntensity.addEventListener('input', (e) => {
        this.postProcState.bloom.intensity = parseFloat(e.target.value);
        if (valIntensity) valIntensity.textContent = `${this.postProcState.bloom.intensity.toFixed(2)}x`;
      });
    }

    const sliderRadius = document.getElementById('slider-bloom-radius');
    const valRadius = document.getElementById('val-bloom-radius');
    if (sliderRadius) {
      sliderRadius.value = this.postProcState.bloom.radius;
      if (valRadius) valRadius.textContent = this.postProcState.bloom.radius.toFixed(2);
      sliderRadius.addEventListener('input', (e) => {
        this.postProcState.bloom.radius = parseFloat(e.target.value);
        if (valRadius) valRadius.textContent = this.postProcState.bloom.radius.toFixed(2);
      });
    }

    const sliderPasses = document.getElementById('slider-bloom-passes');
    const valPasses = document.getElementById('val-bloom-passes');
    if (sliderPasses) {
      sliderPasses.value = this.postProcState.bloom.passes;
      if (valPasses) valPasses.textContent = `${this.postProcState.bloom.passes} Passes (Dual-Filter)`;
      sliderPasses.addEventListener('input', (e) => {
        this.postProcState.bloom.passes = parseInt(e.target.value);
        if (valPasses) valPasses.textContent = `${this.postProcState.bloom.passes} Passes (Dual-Filter)`;
      });
    }

    // Volumetric Controls
    const toggleVolumetric = document.getElementById('toggle-volumetric-enable');
    if (toggleVolumetric) {
      toggleVolumetric.checked = this.postProcState.volumetric.enabled;
      toggleVolumetric.addEventListener('change', (e) => {
        this.postProcState.volumetric.enabled = e.target.checked;
        this.log(`Volumetric Light Shafts: ${e.target.checked ? 'ACTIVE' : 'DISABLED'}`, "info");
      });
    }

    const toggleSun = document.getElementById('toggle-volumetric-sun');
    if (toggleSun) {
      toggleSun.checked = this.postProcState.volumetric.sunTracking;
      toggleSun.addEventListener('change', (e) => {
        this.postProcState.volumetric.sunTracking = e.target.checked;
      });
    }

    const selectColor = document.getElementById('select-volumetric-color');
    if (selectColor) {
      selectColor.value = this.postProcState.volumetric.colorPreset;
      selectColor.addEventListener('change', (e) => {
        this.postProcState.volumetric.colorPreset = e.target.value;
        switch (e.target.value) {
          case 'cyan': this.postProcState.volumetric.color = [0.2, 0.85, 1.0]; break;
          case 'crimson': this.postProcState.volumetric.color = [1.0, 0.35, 0.2]; break;
          case 'violet': this.postProcState.volumetric.color = [0.85, 0.3, 1.0]; break;
          case 'white': this.postProcState.volumetric.color = [0.95, 0.95, 1.0]; break;
          case 'golden': default: this.postProcState.volumetric.color = [1.0, 0.85, 0.45]; break;
        }
        this.log(`Volumetric Tint: ${e.target.value.toUpperCase()}`, "info");
      });
    }

    const sliderSamples = document.getElementById('slider-volumetric-samples');
    const valSamples = document.getElementById('val-volumetric-samples');
    if (sliderSamples) {
      sliderSamples.addEventListener('input', (e) => {
        this.postProcState.volumetric.samples = parseInt(e.target.value);
        if (valSamples) valSamples.textContent = `${this.postProcState.volumetric.samples} Steps`;
      });
    }

    const sliderDensity = document.getElementById('slider-volumetric-density');
    const valDensity = document.getElementById('val-volumetric-density');
    if (sliderDensity) {
      sliderDensity.addEventListener('input', (e) => {
        this.postProcState.volumetric.density = parseFloat(e.target.value);
        if (valDensity) valDensity.textContent = this.postProcState.volumetric.density.toFixed(2);
      });
    }

    const sliderDecay = document.getElementById('slider-volumetric-decay');
    const valDecay = document.getElementById('val-volumetric-decay');
    if (sliderDecay) {
      sliderDecay.addEventListener('input', (e) => {
        this.postProcState.volumetric.decay = parseFloat(e.target.value);
        if (valDecay) valDecay.textContent = this.postProcState.volumetric.decay.toFixed(3);
      });
    }

    const sliderWeight = document.getElementById('slider-volumetric-weight');
    const valWeight = document.getElementById('val-volumetric-weight');
    if (sliderWeight) {
      sliderWeight.addEventListener('input', (e) => {
        this.postProcState.volumetric.weight = parseFloat(e.target.value);
        if (valWeight) valWeight.textContent = this.postProcState.volumetric.weight.toFixed(2);
      });
    }
  }

  initHzbWorkspace() {
    this.initPostProcessingWorkspace();
  }

  updateHzbTelemetry(dt) {
    if (!this.postProcState) return;

    const hzb = this.postProcState.hzb;
    const baseCull = hzb.culling ? 48.0 : 0.0;
    const dynamicOffset = Math.sin(Date.now() * 0.001) * 3.5;
    const cullPct = Math.max(0, Math.min(95, baseCull + dynamicOffset));

    const telemCull = document.getElementById('telem-hzb-cullrate');
    if (telemCull) telemCull.textContent = `${cullPct.toFixed(1)}% Culled`;

    const telemBloom = document.getElementById('telem-bloom-luma');
    if (telemBloom && this.postProcState.bloom) {
      telemBloom.textContent = `Threshold: ${this.postProcState.bloom.threshold.toFixed(2)}`;
    }

    const telemVol = document.getElementById('telem-volumetric-steps');
    if (telemVol && this.postProcState.volumetric) {
      telemVol.textContent = `${this.postProcState.volumetric.samples} March Steps`;
    }

    const telemTime = document.getElementById('telem-postproc-time');
    if (telemTime) {
      telemTime.textContent = `${(0.12 + Math.random() * 0.03).toFixed(2)} ms`;
    }
  }

  updateSceneEntitiesForActiveDemo() {
    this.updateMobileActionButtonsVisibility();
    const ds = this.state.demoScene || '';
    
    // For character (Demo 01) and FPS (Demo 02) scenes, we let loadQuakeMap handle entities.
    if (isCharacterDemo(ds) || isFpsDemo(ds)) {
      this.loadQuakeMap(this.currentMapId || 'q3dm17', false);
      return;
    }

    let entities = [];

    if (isPbrPreviewDemo(ds)) {
      const activeMeshName = ["Sphere (GGX UV)", "Cube (Box UV)", "Peg Pillar", "Trefoil Knot Model", "High-Poly Torus", "Procedural Quad Canvas", "Sleek Ring", "Convex Disk"][this.state.activeMesh || 0] || "Active Mesh";
      entities = [
        { id: 0, name: activeMeshName, type: "Inspectable PBR Mesh", materialKey: this.activeTunedMaterial || 'wood', pos: [0, 0, 0], scale: [1, 1, 1], roughness: this.state.roughness, metallic: this.state.metallic, color: this.state.baseColor || [0.9, 0.9, 0.95], collider: "Visual Mesh Bounds", layer: "PBR Inspect Target", badge: "GGX PBR", trigger: false },
        { id: 1, name: "Studio_Sun_Light", type: "Directional Light", materialKey: "neon", pos: [4.0, 5.0, 4.0], scale: [1, 1, 1], roughness: 0.0, metallic: 0.0, color: [1.0, 0.95, 0.9], collider: "None", layer: "Layer_Light", badge: "Sun Light", trigger: false },
        { id: 101, name: "Key_PBR_Spotlight", type: "Spot Light", isLight: true, lightType: "spot", pos: [2.5, 3.8, 3.0], target: [0.0, 0.0, 0.0], lightDir: [-0.47, -0.71, -0.56], scale: [1, 1, 1], color: [1.0, 0.94, 0.86], intensity: 28.0, spotCutoffAngle: 38, spotCutoff: 0.788, outerCutoff: 0.60, roughness: 0.1, metallic: 0.9, collider: "Spot Light Cone", layer: "Layer_Light", badge: "Key Spot", trigger: false }
      ];
    } else if (isMatrixDemo(ds)) {
      entities = [
        { id: 100, name: "Matrix_Floor_Pad", type: "Static Environment", materialKey: "obsidian", pos: [0, -1.2, 0], scale: [8.0, 0.2, 8.0], roughness: 0.8, metallic: 0.1, color: [0.15, 0.16, 0.18], collider: "AABB Box", layer: "Layer_Ground", badge: "Ground", trigger: false }
      ];
      const rows = 5, cols = 5;
      const spacing = 1.35;
      const offsetX = (cols - 1) * spacing * 0.5;
      const offsetY = (rows - 1) * spacing * 0.5;
      for (let r = 0; r < rows; r++) {
        const roughness = 0.05 + (r / (rows - 1)) * 0.95;
        for (let c = 0; c < cols; c++) {
          const metallic = c / (cols - 1);
          entities.push({
            id: 200 + r * 5 + c,
            name: `PBR_Sphere_R${r}_C${c} (Rough=${roughness.toFixed(2)}, Metal=${metallic.toFixed(2)})`,
            type: "PBR Specular Model",
            materialKey: "gold",
            pos: [c * spacing - offsetX, (rows - 1 - r) * spacing - offsetY, 0],
            scale: [0.65, 0.65, 0.65],
            roughness: roughness,
            metallic: metallic,
            color: Array.isArray(this.gridColor) ? this.gridColor : (this.gridColor ? Array.from(this.gridColor) : [0.85, 0.12, 0.12]),
            collider: "Bounding Box",
            layer: "Layer_PBR_Matrix",
            badge: `R:${roughness.toFixed(1)} M:${metallic.toFixed(1)}`,
            trigger: false
          });
        }
      }
    } else if (isTrefoilStudioDemo(ds)) {
      entities = [
        { id: 0, name: "Trefoil_Knot_Mesh", type: "Studio PBR Mesh", materialKey: this.activeTunedMaterial || 'chrome', pos: [0, 0, 0], scale: [1, 1, 1], roughness: this.state.roughness || 0.15, metallic: this.state.metallic || 0.95, color: this.state.baseColor || [0.9, 0.9, 0.95], collider: "Mesh Face Bounds", layer: "PBR Inspect Target", badge: "Studio Model", trigger: false },
        { id: 1, name: "Key_Studio_Light", type: "Directional Light", materialKey: "neon", pos: [3.0, 3.5, 3.0], scale: [1, 1, 1], roughness: 0.0, metallic: 0.0, color: [1.0, 0.92, 0.85], collider: "None", layer: "Layer_Light", badge: "Key Light", trigger: false },
        { id: 2, name: "Fill_Studio_Light", type: "Directional Light", materialKey: "neon", pos: [-3.0, 2.0, 2.0], scale: [1, 1, 1], roughness: 0.0, metallic: 0.0, color: [0.85, 0.9, 1.0], collider: "None", layer: "Layer_Light", badge: "Fill Light", trigger: false },
        { id: 3, name: "Rim_Studio_Light", type: "Directional Light", materialKey: "neon", pos: [0.0, 2.0, -4.0], scale: [1, 1, 1], roughness: 0.0, metallic: 0.0, color: [0.95, 0.95, 1.0], collider: "None", layer: "Layer_Light", badge: "Rim Light", trigger: false },
        { id: 101, name: "Studio_Key_Spotlight", type: "Spot Light", isLight: true, lightType: "spot", pos: [2.8, 3.6, 2.8], target: [0.0, 0.0, 0.0], lightDir: [-0.53, -0.68, -0.53], scale: [1, 1, 1], color: [1.0, 0.94, 0.86], intensity: 28.0, spotCutoffAngle: 38, spotCutoff: 0.788, outerCutoff: 0.60, roughness: 0.1, metallic: 0.9, collider: "Spot Light Cone", layer: "Layer_Light", badge: "Key Spot", trigger: false }
      ];
    } else if (isSlotMachineDemo(ds)) {
      entities = [
        { id: 0, name: "Slot_Machine_Cabinet_Chassis", type: "Heavy Metal Housing", materialKey: "obsidian", pos: [0, 0.2, -1.0], scale: [4.4, 3.2, 0.6], roughness: 0.18, metallic: 0.9, color: [0.08, 0.1, 0.14], collider: "Chassis Bounding Box", layer: "Layer_Interactive", badge: "Cabinet Chassis", trigger: false },
        { id: 1, name: "Gold_Glowing_Marquee_Header", type: "Luminescent Accent Frame", materialKey: "neon", pos: [0, 1.8, -0.7], scale: [4.4, 0.12, 0.3], roughness: 0.05, metallic: 0.98, color: [0.95, 0.64, 0.08], collider: "None", layer: "Layer_Interactive", badge: "Marquee Header", trigger: false },
        { id: 2, name: "Pedestal_Bottom_Base", type: "Slate Alloy Mount", materialKey: "rock", pos: [0, -1.15, -0.5], scale: [4.4, 0.3, 1.4], roughness: 0.35, metallic: 0.9, color: [0.14, 0.16, 0.2], collider: "Pedestal Base Bounding Box", layer: "Layer_Ground", badge: "Base Pedestal", trigger: false },
        { id: 3, name: "Slot_Lever_Crank_Handle", type: "Physical Leverage Actuator", materialKey: "chrome", pos: [2.35, 0.35, -0.2], scale: [0.1, 0.8, 0.1], roughness: 0.1, metallic: 0.95, color: [0.85, 0.85, 0.88], collider: "Lever Crank Capsule", layer: "Layer_Interactive", badge: "Lever Actuator", trigger: false },
        { id: 4, name: "Reel_Column_01_Left", type: "Sleek Rotational Cylindrical Spool", materialKey: "white_metal", pos: [-1.2, 0.45, -0.4], scale: [0.85, 0.85, 0.72], roughness: 0.2, metallic: 0.9, color: [1, 1, 1], collider: "Cylinder Collision Bounds", layer: "Layer_Interactive", badge: "Reel Column 1", trigger: false },
        { id: 5, name: "Reel_Column_02_Center", type: "Sleek Rotational Cylindrical Spool", materialKey: "white_metal", pos: [0, 0.45, -0.4], scale: [0.85, 0.85, 0.72], roughness: 0.2, metallic: 0.9, color: [1, 1, 1], collider: "Cylinder Collision Bounds", layer: "Layer_Interactive", badge: "Reel Column 2", trigger: false },
        { id: 6, name: "Reel_Column_03_Right", type: "Sleek Rotational Cylindrical Spool", materialKey: "white_metal", pos: [1.2, 0.45, -0.4], scale: [0.85, 0.85, 0.72], roughness: 0.2, metallic: 0.9, color: [1, 1, 1], collider: "Cylinder Collision Bounds", layer: "Layer_Interactive", badge: "Reel Column 3", trigger: false }
      ];
    } else if (isSlidingPuzzleDemo(ds)) {
      entities = [
        { id: 10, name: "Sliding_Puzzle_Backboard", type: "Polished Rosewood Backing", materialKey: "wood", pos: [0, 1.3, -0.1], scale: [2.65, 2.65, 0.12], roughness: 0.25, metallic: 0.05, color: [0.18, 0.08, 0.05], collider: "AABB board", layer: "Layer_Interactive", badge: "Wood Board", trigger: false }
      ];
      if (this.slidingPuzzle && this.slidingPuzzle.tiles) {
        this.slidingPuzzle.tiles.forEach((tile, idx) => {
          if (tile.isEmpty) return;
          entities.push({
            id: 400 + idx,
            name: `Sliding_Tile_${tile.val} (GridPos:[${tile.currentCol},${tile.currentRow}])`,
            type: "Movable PBR Tile Block",
            materialKey: "gold",
            pos: [tile.pos[0], tile.pos[1], tile.pos[2]],
            scale: [0.72, 0.72, 0.1],
            roughness: 0.12,
            metallic: 0.9,
            color: tile.color || [0.95, 0.64, 0.08],
            collider: "AABB Tile",
            layer: "Layer_Interactive",
            badge: `Tile ${tile.val}`,
            trigger: false
          });
        });
      }
    } else if (isPlinkoDemo(ds)) {
      entities = [
        { id: 0, name: "Plinko_Backing_Wall", type: "Textured Carbon Obsidian Support", materialKey: "carbon_fiber", pos: [0, 1.4, -0.05], scale: [2.5, 1.7, 0.05], roughness: 0.55, metallic: 0.45, color: [0.08, 0.09, 0.12], collider: "Support Wall AABB", layer: "Layer_Static", badge: "Backboard", trigger: false },
        { id: 1, name: "Left_Deflector_Wall", type: "Channeled Steel Guide Block", materialKey: "metal", pos: [-1.15, 1.4, 0.05], scale: [0.06, 1.5, 0.18], roughness: 0.2, metallic: 0.85, color: [0.24, 0.28, 0.35], collider: "AABB Guardrail", layer: "Layer_Static", badge: "Deflector Wall", trigger: false },
        { id: 2, name: "Right_Deflector_Wall", type: "Channeled Steel Guide Block", materialKey: "metal", pos: [1.15, 1.4, 0.05], scale: [0.06, 1.5, 0.18], roughness: 0.2, metallic: 0.85, color: [0.24, 0.28, 0.35], collider: "AABB Guardrail", layer: "Layer_Static", badge: "Deflector Wall", trigger: false }
      ];
      const ps = this.plinkoState;
      if (ps && ps.pegs) {
        ps.pegs.forEach((peg, idx) => {
          entities.push({
            id: 500 + idx,
            name: `Plinko_Peg_Row${peg.row}_Col${peg.col}`,
            type: "Static Collision Pin",
            materialKey: "gold",
            pos: [peg.x, peg.y, 0.05],
            scale: [0.024, 0.024, 0.08],
            roughness: 0.15,
            metallic: 0.95,
            color: [0.95, 0.64, 0.08],
            collider: "Cylinder Pin",
            layer: "Layer_Plinko_Peg",
            badge: "Peg",
            trigger: false
          });
        });
      }
      if (ps && ps.balls) {
        ps.balls.forEach((ball, idx) => {
          if (!ball.active) return;
          entities.push({
            id: 600 + idx,
            name: `Dropped_Ball_${idx + 1}`,
            type: "Dynamic Gravity Sphere",
            materialKey: "cyber_grid",
            pos: [ball.pos[0], ball.pos[1], ball.pos[2]],
            scale: [0.06, 0.06, 0.06],
            roughness: 0.08,
            metallic: 0.95,
            color: ball.color || [0.06, 0.85, 0.95],
            collider: "Dynamic Sphere Collision",
            layer: "Layer_Plinko_Ball",
            badge: "Ball",
            trigger: false
          });
        });
      }
    } else if (isRouletteDemo(ds)) {
      entities = [
        { id: 0, name: "Roulette_Central_Gold_Spindle", type: "Faceted Gold Hub Spindle", materialKey: "gold", pos: [0, 0, 0.09], scale: [0.15, 0.15, 0.18], roughness: 0.08, metallic: 0.98, color: [0.96, 0.78, 0.30], collider: "Faceted Hub Cylinder", layer: "Layer_Interactive", badge: "Central Spindle", trigger: false },
        { id: 1, name: "Mahogany_Turntable_Wheel", type: "Segmented Number Turntable Wheel", materialKey: "wood", pos: [0, 0, 0], scale: [1.1, 1.1, 0.08], roughness: 0.22, metallic: 0.12, color: [0.32, 0.12, 0.06], collider: "Rotating Cylinder Wheel", layer: "Layer_Interactive", badge: "Spindle Wheel", trigger: false },
        { id: 2, name: "Polished_Mahogany_Rim", type: "Outer Static Mahogany Guide Rim", materialKey: "wood", pos: [0, 0, -0.04], scale: [1.3, 1.3, 0.08], roughness: 0.25, metallic: 0.08, color: [0.28, 0.10, 0.05], collider: "Static Outer Ring Rim", layer: "Layer_Static", badge: "Outer Rim", trigger: false },
        { id: 3, name: "Ball_Track_Torus", type: "Polished Dark Guide Track Torus", materialKey: "obsidian", pos: [0, 0, 0.04], scale: [1.46, 1.46, 0.16], roughness: 0.03, metallic: 0.85, color: [0.04, 0.04, 0.05], collider: "Static Torus Track", layer: "Layer_Static", badge: "Track Torus", trigger: false },
        { id: 101, name: "Wheel_Chandelier_Spotlight", type: "Chandelier Spot Light", isLight: true, lightType: "spot", pos: [-2.10, 0.0, 3.2], target: [-2.10, 0.0, 0.0], lightDir: [0.0, 0.0, -1.0], scale: [1.0, 1.0, 1.0], color: [1.0, 0.94, 0.82], intensity: 36.0, spotCutoffAngle: 42, spotCutoff: 0.74, outerCutoff: 0.55, roughness: 0.1, metallic: 0.9, collider: "Spot Light Cone", layer: "Layer_Light", trigger: false, badge: "Spot Light", contact: false },
        { id: 102, name: "Table_Chandelier_Spotlight", type: "Chandelier Spot Light", isLight: true, lightType: "spot", pos: [2.50, 0.0, 3.2], target: [2.50, 0.0, 0.0], lightDir: [0.0, 0.0, -1.0], scale: [1.0, 1.0, 1.0], color: [1.0, 0.96, 0.88], intensity: 36.0, spotCutoffAngle: 42, spotCutoff: 0.74, outerCutoff: 0.55, roughness: 0.1, metallic: 0.9, collider: "Spot Light Cone", layer: "Layer_Light", trigger: false, badge: "Spot Light", contact: false },
        { id: 103, name: "Casino_Hall_Ambient_Fill", type: "Warm Ambient Chandelier Fill", isLight: true, lightType: "point", pos: [0.0, -2.0, 2.5], scale: [1.0, 1.0, 1.0], color: [1.0, 0.88, 0.70], intensity: 16.0, radius: 14.0, roughness: 0.1, metallic: 0.9, collider: "Point Light Sphere", layer: "Layer_Light", trigger: false, badge: "Ambient Fill", contact: false }
      ];
      if (this.rouletteState && this.rouletteState.ball) {
        const ball = this.rouletteState.ball;
        entities.push({
          id: 700,
          name: "Roulette_Ball",
          type: "Frictionless Rolling Ivory Sphere",
          materialKey: "white_metal",
          pos: [ball.pos[0], ball.pos[1], ball.pos[2]],
          scale: [0.038, 0.038, 0.038],
          roughness: 0.05,
          metallic: 0.05,
          color: [0.98, 0.98, 0.95],
          collider: "Dynamic Ball Contact",
          layer: "Layer_Interactive",
          badge: "Ivory Ball",
          trigger: false
        });
      }
    } else if (isBingoDemo(ds)) {
      entities = [
        { id: 0, name: "Diamond_Tumbler_Drum", type: "Rotating Diamond Wire Cage", materialKey: "gold", pos: [0, 1.25, 0], scale: [1.3, 0.88, 0.88], roughness: 0.15, metallic: 0.95, color: [0.95, 0.78, 0.32], collider: "Diamond Rhombus Hull", layer: "Layer_Interactive", badge: "Diamond Drum", trigger: false },
        { id: 1, name: "Central_Drive_Axle", type: "Machined Solid Brass Shaft", materialKey: "gold", pos: [0, 1.25, 0], scale: [1.7, 0.05, 0.05], roughness: 0.12, metallic: 0.96, color: [0.92, 0.72, 0.28], collider: "Cylinder Axle", layer: "Layer_Static", badge: "Axle Shaft", trigger: false },
        { id: 2, name: "Left_A_Frame_Pedestal", type: "Cast Bronze Bearing Upright", materialKey: "obsidian", pos: [-0.75, 0.65, 0], scale: [0.15, 1.15, 0.45], roughness: 0.35, metallic: 0.75, color: [0.22, 0.18, 0.16], collider: "A-Frame Static Collider", layer: "Layer_Static", badge: "Left Stand", trigger: false },
        { id: 3, name: "Right_A_Frame_Pedestal", type: "Cast Bronze Bearing Upright", materialKey: "obsidian", pos: [0.75, 0.65, 0], scale: [0.15, 1.15, 0.45], roughness: 0.35, metallic: 0.75, color: [0.22, 0.18, 0.16], collider: "A-Frame Static Collider", layer: "Layer_Static", badge: "Right Stand", trigger: false },
        { id: 4, name: "Mahogany_Pedestal_Base", type: "Lacquered Hardwood Display Foundation", materialKey: "wood", pos: [0, 0.10, 0], scale: [2.6, 0.18, 1.6], roughness: 0.25, metallic: 0.08, color: [0.28, 0.10, 0.05], collider: "Base Box Collider", layer: "Layer_Static", badge: "Pedestal Base", trigger: false },
        { id: 5, name: "Spiral_Ball_Extraction_Chute", type: "Curved Brass Delivery Rails", materialKey: "gold", pos: [0.82, 0.85, 0.18], scale: [0.45, 0.70, 0.45], roughness: 0.15, metallic: 0.92, color: [0.95, 0.80, 0.35], collider: "Helical Rail Collider", layer: "Layer_Static", badge: "Exit Chute", trigger: false },
        { id: 6, name: "Caller_Presentation_Pedestal", type: "Velvet-Lined Gold Display Cup", materialKey: "gold", pos: [0.95, 0.45, 0.35], scale: [0.25, 0.12, 0.25], roughness: 0.18, metallic: 0.90, color: [0.92, 0.75, 0.25], collider: "Cup Cylinder", layer: "Layer_Interactive", badge: "Caller Cup", trigger: false },
        { id: 101, name: "Drum_Spotlight_Warm", type: "Spot Key Light", isLight: true, lightType: "spot", pos: [0.0, 3.5, 2.5], target: [0.0, 1.25, 0.0], lightDir: [0.0, -0.67, -0.74], scale: [1, 1, 1], color: [1.0, 0.92, 0.82], intensity: 28.0, spotCutoffAngle: 40, spotCutoff: 0.766, outerCutoff: 0.58, roughness: 0.0, metallic: 0.0, collider: "Spot Light Cone", layer: "Layer_Light", trigger: false, badge: "Drum Key", contact: false },
        { id: 102, name: "Caller_Spotlight_Accent", type: "Accent Display Spot", isLight: true, lightType: "spot", pos: [1.2, 2.2, 1.4], target: [0.95, 0.45, 0.35], lightDir: [-0.14, -0.82, -0.56], scale: [1, 1, 1], color: [1.0, 0.96, 0.88], intensity: 25.0, spotCutoffAngle: 38, spotCutoff: 0.788, outerCutoff: 0.62, roughness: 0.0, metallic: 0.0, collider: "Spot Light Cone", layer: "Layer_Light", trigger: false, badge: "Cup Spot", contact: false }
      ];
      if (this.bingoState && this.bingoState.balls) {
        const activeBalls = this.bingoState.balls.filter(b => !b.isDrawn);
        for (let i = 0; i < Math.min(8, activeBalls.length); i++) {
          const b = activeBalls[i];
          entities.push({
            id: 800 + i,
            name: `Bingo_Ball_${b.category}-${b.num}`,
            type: "Kinematic Tumbling Numbered Sphere",
            materialKey: "plastic",
            pos: [b.pos[0], b.pos[1], b.pos[2]],
            scale: [0.06, 0.06, 0.06],
            roughness: 0.10,
            metallic: 0.15,
            color: b.color || [0.9, 0.9, 0.9],
            collider: "Rigid Sphere Collider",
            layer: "Layer_Dynamic_Balls",
            badge: `${b.category}-${b.num}`,
            trigger: false
          });
        }
      }
    }

    if (entities.length > 0) {
      // Apply persistent material overrides
      if (this.state.materialOverrides) {
        entities.forEach(ent => {
          const overrideKey = `${ds}:${ent.id}`;
          const overriddenMatKey = this.state.materialOverrides[overrideKey];
          if (overriddenMatKey) {
            const mat = FILAMENT_MATERIALS_CATALOG[overriddenMatKey];
            if (mat) {
              ent.materialKey = overriddenMatKey;
              ent.roughness = mat.roughness;
              ent.metallic = mat.metallic;
              ent.color = [...mat.color];
            }
          }
        });
      }

      this.sceneEntities = entities;
      this.selectedEntityIndex = 0;
      this.renderHierarchyTree();
      this.populateInspector(this.sceneEntities[0]);
    }
  }

  renderHierarchyTree() {
    const treeList = document.getElementById('hierarchy-tree-list');
    if (!treeList) return;

    const countEl = document.getElementById('scene-obj-count');
    if (countEl) {
      countEl.textContent = this.sceneEntities.length;
    }

    treeList.innerHTML = '';
    this.sceneEntities.forEach((entity, idx) => {
      const isSelected = (idx === this.selectedEntityIndex);
      const item = document.createElement('div');
      item.className = `hierarchy-item ${isSelected ? 'selected' : ''}`;
      item.dataset.index = idx;
      item.id = `hierarchy-item-${idx}`;

      let badgeColor = '#64748b';
      let lightIcon = '';
      if (entity.isLight || entity.layer === 'Layer_Light') {
        badgeColor = '#eab308';
        if (entity.lightType === 'spot') lightIcon = '🔦 ';
        else if (entity.lightType === 'directional') lightIcon = '☀️ ';
        else lightIcon = '💡 ';
      }
      else if (entity.layer === 'Layer_Player') badgeColor = '#3b82f6';
      else if (entity.layer === 'Layer_Ground') badgeColor = '#10b981';
      else if (entity.layer === 'Layer_Obstacle') badgeColor = '#f59e0b';
      else if (entity.layer === 'Layer_Trigger') badgeColor = '#06b6d4';
      else if (entity.layer === 'Layer_Damageable') badgeColor = '#f43f5e';

      const matInfo = FILAMENT_MATERIALS_CATALOG[entity.materialKey] || FILAMENT_MATERIALS_CATALOG.wood;

      item.innerHTML = `
        <div class="hierarchy-item-left">
          <span class="hierarchy-selection-indicator"></span>
          <span class="hierarchy-badge" style="background: ${badgeColor}22; color: ${badgeColor}; border: 1px solid ${badgeColor}44;">
            ${lightIcon}${entity.badge || entity.type}
          </span>
          <span class="hierarchy-name" id="hierarchy-name-${idx}">${entity.name}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="hierarchy-mat-tag" style="font-size: 10px; padding: 2px 6px; border-radius: 4px; background: rgba(255,255,255,0.06); color: #94a3b8;">${matInfo.icon} ${matInfo.key.toUpperCase()}</span>
          <span class="hierarchy-coord font-mono">[${entity.pos[0].toFixed(1)}, ${entity.pos[1].toFixed(1)}, ${entity.pos[2].toFixed(1)}]</span>
        </div>
      `;

      item.addEventListener('click', () => {
        document.querySelectorAll('.hierarchy-item').forEach(el => el.classList.remove('selected'));
        item.classList.add('selected');
        this.selectedEntityIndex = idx;
        this.populateInspector(this.sceneEntities[idx]);
      });

      treeList.appendChild(item);
    });

    if (this.sceneEntities[this.selectedEntityIndex]) {
      this.populateInspector(this.sceneEntities[this.selectedEntityIndex]);
    }
  }

  populateInspector(entity) {
    if (!entity) return;
    const nameEl = document.getElementById('insp-obj-name');
    const nameEdit = document.getElementById('insp-name-edit');
    const typeEl = document.getElementById('insp-obj-type');
    const badgeEl = document.getElementById('insp-obj-badge');
    const colliderEl = document.getElementById('insp-collider-type');

    if (nameEl) nameEl.textContent = entity.name;
    if (nameEdit) nameEdit.value = entity.name;
    if (typeEl) typeEl.textContent = `Type: ${entity.type} (${entity.layer})`;
    if (badgeEl) badgeEl.textContent = entity.badge || 'Active';
    if (colliderEl) colliderEl.textContent = entity.collider || 'None';

    const colShape = document.getElementById('insp-collider-shape');
    const colLayer = document.getElementById('insp-collider-layer');
    const colTrigger = document.getElementById('insp-collider-trigger');
    if (colShape) colShape.textContent = entity.collider.includes('Sphere') ? 'SPHERE' : 'AABB BOX';
    if (colLayer) colLayer.textContent = entity.layer || 'Default';
    if (colTrigger) colTrigger.textContent = entity.trigger ? 'YES (Overlap Zone)' : 'NO (Solid Physics)';

    // Populate Material Select & Swatch
    const matSelect = document.getElementById('insp-material-select');
    if (matSelect) {
      matSelect.innerHTML = '';
      Object.values(FILAMENT_MATERIALS_CATALOG).forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.key;
        opt.textContent = `${m.icon} ${m.name} [${m.matCost.rating}]`;
        if (entity.materialKey === m.key) opt.selected = true;
        matSelect.appendChild(opt);
      });
      if (!entity.materialKey) {
        entity.materialKey = 'wood';
      }
      matSelect.value = entity.materialKey;
    }

    const curMat = FILAMENT_MATERIALS_CATALOG[entity.materialKey] || FILAMENT_MATERIALS_CATALOG.wood;
    const matBadge = document.getElementById('insp-mat-cost-badge');
    const matSwatch = document.getElementById('insp-mat-swatch');
    const matDesc = document.getElementById('insp-mat-desc');

    if (matBadge) {
      matBadge.textContent = `MAT COST: ${curMat.matCost.rating} (${curMat.matCost.alus})`;
      matBadge.className = `mat-cost-badge ${curMat.matCost.badgeClass}`;
    }
    if (matSwatch) matSwatch.style.background = curMat.swatch;
    if (matDesc) matDesc.textContent = curMat.desc;

    // Transform Values
    const posX = document.getElementById('insp-pos-x');
    const posY = document.getElementById('insp-pos-y');
    const posZ = document.getElementById('insp-pos-z');
    if (posX) posX.value = entity.pos[0];
    if (posY) posY.value = entity.pos[1];
    if (posZ) posZ.value = entity.pos[2];

    const scaX = document.getElementById('insp-scale-x');
    const scaY = document.getElementById('insp-scale-y');
    const scaZ = document.getElementById('insp-scale-z');
    if (scaX) scaX.value = entity.scale[0];
    if (scaY) scaY.value = entity.scale[1];
    if (scaZ) scaZ.value = entity.scale[2];

    const rough = document.getElementById('insp-roughness');
    const metal = document.getElementById('insp-metallic');
    const roughVal = document.getElementById('insp-roughness-val');
    const metalVal = document.getElementById('insp-metallic-val');

    const curRough = entity.roughness !== undefined ? entity.roughness : curMat.roughness;
    const curMetal = entity.metallic !== undefined ? entity.metallic : curMat.metallic;

    if (rough) rough.value = curRough;
    if (metal) metal.value = curMetal;
    if (roughVal) roughVal.textContent = curRough.toFixed(2);
    if (metalVal) metalVal.textContent = curMetal.toFixed(2);

    const cp = document.getElementById('insp-basecolor');
    if (cp && entity.color) {
      const hexR = Math.round(entity.color[0] * 255).toString(16).padStart(2, '0');
      const hexG = Math.round(entity.color[1] * 255).toString(16).padStart(2, '0');
      const hexB = Math.round(entity.color[2] * 255).toString(16).padStart(2, '0');
      cp.value = `#${hexR}${hexG}${hexB}`;
    }

    // Populate Light Entity Section
    const lightSec = document.getElementById('insp-light-section');
    if (entity.isLight || entity.layer === 'Layer_Light') {
      if (lightSec) lightSec.style.display = 'block';
      const lightTypeSel = document.getElementById('insp-light-type');
      const lightColorPick = document.getElementById('insp-light-color');
      const lightColorHex = document.getElementById('insp-light-color-hex');
      const lightInten = document.getElementById('insp-light-intensity');
      const lightIntenVal = document.getElementById('insp-light-intensity-val');
      const lightRad = document.getElementById('insp-light-radius');
      const lightRadVal = document.getElementById('insp-light-radius-val');
      const lightCutoff = document.getElementById('insp-light-cutoff');
      const lightCutoffVal = document.getElementById('insp-light-cutoff-val');

      if (lightTypeSel) lightTypeSel.value = entity.lightType || 'point';
      if (lightInten) {
        lightInten.value = entity.intensity !== undefined ? entity.intensity : 15.0;
        if (lightIntenVal) lightIntenVal.textContent = parseFloat(lightInten.value).toFixed(1);
      }
      if (lightRad) {
        lightRad.value = entity.radius !== undefined ? entity.radius : 10.0;
        if (lightRadVal) lightRadVal.textContent = `${parseFloat(lightRad.value).toFixed(1)}m`;
      }
      if (entity.color) {
        const hexR = Math.round(entity.color[0] * 255).toString(16).padStart(2, '0');
        const hexG = Math.round(entity.color[1] * 255).toString(16).padStart(2, '0');
        const hexB = Math.round(entity.color[2] * 255).toString(16).padStart(2, '0');
        if (lightColorPick) lightColorPick.value = `#${hexR}${hexG}${hexB}`;
        if (lightColorHex) lightColorHex.textContent = `#${hexR.toUpperCase()}${hexG.toUpperCase()}${hexB.toUpperCase()}`;
      }

      const isSpot = entity.lightType === 'spot';
      const rowSpotCutoff = document.getElementById('insp-row-spot-cutoff');
      const rowSpotTarget = document.getElementById('insp-row-spot-target');
      const rowSpotActions = document.getElementById('insp-row-spot-actions');
      const rowSpotDir = document.getElementById('insp-row-spot-dir');
      const rowLightRadius = document.getElementById('insp-row-light-radius');
      const rowLightGizmo = document.getElementById('insp-row-light-gizmo');

      if (rowSpotCutoff) rowSpotCutoff.style.display = isSpot ? 'flex' : 'none';
      if (rowSpotTarget) rowSpotTarget.style.display = isSpot ? 'flex' : 'none';
      if (rowSpotActions) rowSpotActions.style.display = isSpot ? 'flex' : 'none';
      if (rowSpotDir) rowSpotDir.style.display = isSpot ? 'flex' : 'none';
      if (rowLightRadius) rowLightRadius.style.display = (entity.lightType === 'directional') ? 'none' : 'flex';
      if (rowLightGizmo) rowLightGizmo.style.display = 'flex';

      const gizmoCheck = document.getElementById('insp-light-gizmo-toggle');
      if (gizmoCheck) gizmoCheck.checked = (this.state.showLightGizmos !== false);

      if (isSpot) {
        const deg = Math.round(entity.spotCutoffAngle !== undefined ? entity.spotCutoffAngle : 35);
        if (lightCutoff) lightCutoff.value = deg;
        if (lightCutoffVal) lightCutoffVal.textContent = `${deg}°`;

        if (!entity.target && entity.pos) {
          const d = entity.lightDir || [0, -1, 0];
          entity.target = [entity.pos[0] + d[0] * 6.0, entity.pos[1] + d[1] * 6.0, entity.pos[2] + d[2] * 6.0];
        }
        const target = entity.target || [0, 0, 0];
        const targetX = document.getElementById('insp-light-target-x');
        const targetY = document.getElementById('insp-light-target-y');
        const targetZ = document.getElementById('insp-light-target-z');
        if (targetX) targetX.value = target[0].toFixed(1);
        if (targetY) targetY.value = target[1].toFixed(1);
        if (targetZ) targetZ.value = target[2].toFixed(1);

        const dirX = document.getElementById('insp-light-dir-x');
        const dirY = document.getElementById('insp-light-dir-y');
        const dirZ = document.getElementById('insp-light-dir-z');
        const dir = entity.lightDir || [0, -1, 0];
        if (dirX) dirX.value = dir[0].toFixed(2);
        if (dirY) dirY.value = dir[1].toFixed(2);
        if (dirZ) dirZ.value = dir[2].toFixed(2);
      }
    } else {
      if (lightSec) lightSec.style.display = 'none';
    }
  }

  bindInspectorControls() {
    const updateEntity = () => {
      const entity = this.sceneEntities[this.selectedEntityIndex];
      if (!entity) return;

      const posX = parseFloat(document.getElementById('insp-pos-x')?.value) || 0;
      const posY = parseFloat(document.getElementById('insp-pos-y')?.value) || 0;
      const posZ = parseFloat(document.getElementById('insp-pos-z')?.value) || 0;
      entity.pos = [posX, posY, posZ];

      if (entity.lightType === 'spot' && entity.target) {
        const vx = entity.target[0] - posX, vy = entity.target[1] - posY, vz = entity.target[2] - posZ;
        const len = Math.hypot(vx, vy, vz) || 1.0;
        entity.lightDir = [vx / len, vy / len, vz / len];
        const dirX = document.getElementById('insp-light-dir-x');
        const dirY = document.getElementById('insp-light-dir-y');
        const dirZ = document.getElementById('insp-light-dir-z');
        if (dirX) dirX.value = entity.lightDir[0].toFixed(2);
        if (dirY) dirY.value = entity.lightDir[1].toFixed(2);
        if (dirZ) dirZ.value = entity.lightDir[2].toFixed(2);
      }

      if (entity.layer === 'Layer_Player') {
        this.playerController.pos = [posX, posY, posZ];
      }

      const scaX = parseFloat(document.getElementById('insp-scale-x')?.value) || 1;
      const scaY = parseFloat(document.getElementById('insp-scale-y')?.value) || 1;
      const scaZ = parseFloat(document.getElementById('insp-scale-z')?.value) || 1;
      entity.scale = [scaX, scaY, scaZ];

      const rough = parseFloat(document.getElementById('insp-roughness')?.value) || 0.35;
      const metal = parseFloat(document.getElementById('insp-metallic')?.value) || 0.8;
      entity.roughness = rough;
      entity.metallic = metal;

      const roughVal = document.getElementById('insp-roughness-val');
      const metalVal = document.getElementById('insp-metallic-val');
      if (roughVal) roughVal.textContent = rough.toFixed(2);
      if (metalVal) metalVal.textContent = metal.toFixed(2);
    };

    // Name rename input listener
    const nameEdit = document.getElementById('insp-name-edit');
    if (nameEdit) {
      nameEdit.addEventListener('input', (e) => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          entity.name = e.target.value || `Entity_${entity.id}`;
          const nameEl = document.getElementById('insp-obj-name');
          if (nameEl) nameEl.textContent = entity.name;
          const treeNameEl = document.getElementById(`hierarchy-name-${this.selectedEntityIndex}`);
          if (treeNameEl) treeNameEl.textContent = entity.name;
        }
      });
    }

    // Material Dropdown Listener
    const matSelect = document.getElementById('insp-material-select');
    if (matSelect) {
      matSelect.addEventListener('change', (e) => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          this.applyMaterialToEntity(entity, e.target.value);
        }
      });
    }

    ['insp-pos-x', 'insp-pos-y', 'insp-pos-z', 'insp-scale-x', 'insp-scale-y', 'insp-scale-z', 'insp-roughness', 'insp-metallic'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', updateEntity);
      }
    });

    const cp = document.getElementById('insp-basecolor');
    if (cp) {
      cp.addEventListener('input', (e) => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          const hex = e.target.value;
          entity.color = [
            parseInt(hex.slice(1, 3), 16) / 255.0,
            parseInt(hex.slice(3, 5), 16) / 255.0,
            parseInt(hex.slice(5, 7), 16) / 255.0
          ];
        }
      });
    }

    // Light Entity Controls Listeners
    const lightTypeSel = document.getElementById('insp-light-type');
    if (lightTypeSel) {
      lightTypeSel.addEventListener('change', (e) => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          entity.lightType = e.target.value;
          entity.type = entity.lightType === 'spot' ? "Spot Light" : (entity.lightType === 'directional' ? "Directional Light" : "Spheric Area Light");
          entity.badge = entity.lightType === 'spot' ? "Spot Light" : (entity.lightType === 'directional' ? "Sun Light" : "Area Light");
          entity.collider = entity.lightType === 'spot' ? "Spot Light Cone" : "Point Light Sphere";
          this.renderHierarchyTree();
          this.populateInspector(entity);
        }
      });
    }

    const lightColorPick = document.getElementById('insp-light-color');
    if (lightColorPick) {
      lightColorPick.addEventListener('input', (e) => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          const hex = e.target.value;
          entity.color = [
            parseInt(hex.slice(1, 3), 16) / 255.0,
            parseInt(hex.slice(3, 5), 16) / 255.0,
            parseInt(hex.slice(5, 7), 16) / 255.0
          ];
          const hexLabel = document.getElementById('insp-light-color-hex');
          if (hexLabel) hexLabel.textContent = hex.toUpperCase();
        }
      });
    }

    const lightInten = document.getElementById('insp-light-intensity');
    if (lightInten) {
      lightInten.addEventListener('input', (e) => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          entity.intensity = parseFloat(e.target.value);
          const valLabel = document.getElementById('insp-light-intensity-val');
          if (valLabel) valLabel.textContent = entity.intensity.toFixed(1);
        }
      });
    }

    const lightRad = document.getElementById('insp-light-radius');
    if (lightRad) {
      lightRad.addEventListener('input', (e) => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          entity.radius = parseFloat(e.target.value);
          const valLabel = document.getElementById('insp-light-radius-val');
          if (valLabel) valLabel.textContent = `${entity.radius.toFixed(1)}m`;
        }
      });
    }

    const lightCutoff = document.getElementById('insp-light-cutoff');
    if (lightCutoff) {
      lightCutoff.addEventListener('input', (e) => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          const deg = parseFloat(e.target.value);
          entity.spotCutoffAngle = deg;
          const rad = deg * Math.PI / 180;
          entity.spotCutoff = Math.cos(rad);
          entity.outerCutoff = Math.cos(rad * 1.35);
          const valLabel = document.getElementById('insp-light-cutoff-val');
          if (valLabel) valLabel.textContent = `${deg}°`;
        }
      });
    }

    const updateSpotFromTarget = () => {
      const entity = this.sceneEntities[this.selectedEntityIndex];
      if (entity && entity.lightType === 'spot') {
        const tx = parseFloat(document.getElementById('insp-light-target-x')?.value) || 0;
        const ty = parseFloat(document.getElementById('insp-light-target-y')?.value) || 0;
        const tz = parseFloat(document.getElementById('insp-light-target-z')?.value) || 0;
        entity.target = [tx, ty, tz];
        const px = entity.pos ? entity.pos[0] : 0;
        const py = entity.pos ? entity.pos[1] : 0;
        const pz = entity.pos ? entity.pos[2] : 0;
        const vx = tx - px, vy = ty - py, vz = tz - pz;
        const len = Math.hypot(vx, vy, vz) || 1.0;
        entity.lightDir = [vx / len, vy / len, vz / len];
        const dirX = document.getElementById('insp-light-dir-x');
        const dirY = document.getElementById('insp-light-dir-y');
        const dirZ = document.getElementById('insp-light-dir-z');
        if (dirX) dirX.value = entity.lightDir[0].toFixed(2);
        if (dirY) dirY.value = entity.lightDir[1].toFixed(2);
        if (dirZ) dirZ.value = entity.lightDir[2].toFixed(2);
      }
    };
    ['insp-light-target-x', 'insp-light-target-y', 'insp-light-target-z'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateSpotFromTarget);
    });

    const updateSpotDir = () => {
      const entity = this.sceneEntities[this.selectedEntityIndex];
      if (entity && entity.lightType === 'spot') {
        const dx = parseFloat(document.getElementById('insp-light-dir-x')?.value) || 0;
        const dy = parseFloat(document.getElementById('insp-light-dir-y')?.value) || -1;
        const dz = parseFloat(document.getElementById('insp-light-dir-z')?.value) || 0;
        const len = Math.hypot(dx, dy, dz) || 1.0;
        entity.lightDir = [dx / len, dy / len, dz / len];
        const dist = 6.0;
        const px = entity.pos ? entity.pos[0] : 0;
        const py = entity.pos ? entity.pos[1] : 0;
        const pz = entity.pos ? entity.pos[2] : 0;
        entity.target = [px + entity.lightDir[0] * dist, py + entity.lightDir[1] * dist, pz + entity.lightDir[2] * dist];
        const targetX = document.getElementById('insp-light-target-x');
        const targetY = document.getElementById('insp-light-target-y');
        const targetZ = document.getElementById('insp-light-target-z');
        if (targetX) targetX.value = entity.target[0].toFixed(1);
        if (targetY) targetY.value = entity.target[1].toFixed(1);
        if (targetZ) targetZ.value = entity.target[2].toFixed(1);
      }
    };
    ['insp-light-dir-x', 'insp-light-dir-y', 'insp-light-dir-z'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateSpotDir);
    });

    // Quick Aim Action Handlers
    document.getElementById('btn-spot-aim-origin')?.addEventListener('click', () => {
      const entity = this.sceneEntities[this.selectedEntityIndex];
      if (entity && entity.lightType === 'spot') {
        entity.target = [0.0, 0.0, 0.0];
        const px = entity.pos ? entity.pos[0] : 0;
        const py = entity.pos ? entity.pos[1] : 0;
        const pz = entity.pos ? entity.pos[2] : 0;
        const vx = -px, vy = -py, vz = -pz;
        const len = Math.hypot(vx, vy, vz) || 1.0;
        entity.lightDir = [vx / len, vy / len, vz / len];
        this.populateInspector(entity);
        this.log(`Aim Spotlight [${entity.name}] at World Origin [0, 0, 0]`, "info");
      }
    });

    document.getElementById('btn-spot-aim-camera')?.addEventListener('click', () => {
      const entity = this.sceneEntities[this.selectedEntityIndex];
      if (entity && entity.lightType === 'spot') {
        const camPos = this.state.camPos || [0, 2, 5];
        const camTarget = this.state.camTarget || [0, 0, 0];
        entity.pos = [camPos[0], camPos[1], camPos[2]];
        entity.target = [camTarget[0], camTarget[1], camTarget[2]];
        const vx = camTarget[0] - camPos[0], vy = camTarget[1] - camPos[1], vz = camTarget[2] - camPos[2];
        const len = Math.hypot(vx, vy, vz) || 1.0;
        entity.lightDir = [vx / len, vy / len, vz / len];
        this.populateInspector(entity);
        this.log(`Moved & Aimed Spotlight [${entity.name}] from Camera View`, "info");
      }
    });

    document.getElementById('btn-spot-aim-selected')?.addEventListener('click', () => {
      const entity = this.sceneEntities[this.selectedEntityIndex];
      if (entity && entity.lightType === 'spot') {
        const targetEnt = this.sceneEntities.find(e => !e.isLight && e.layer !== 'Layer_Light' && e.id !== entity.id);
        const tgtPos = targetEnt && targetEnt.pos ? targetEnt.pos : [0, 0, 0];
        entity.target = [tgtPos[0], tgtPos[1], tgtPos[2]];
        const px = entity.pos ? entity.pos[0] : 0;
        const py = entity.pos ? entity.pos[1] : 0;
        const pz = entity.pos ? entity.pos[2] : 0;
        const vx = tgtPos[0] - px, vy = tgtPos[1] - py, vz = tgtPos[2] - pz;
        const len = Math.hypot(vx, vy, vz) || 1.0;
        entity.lightDir = [vx / len, vy / len, vz / len];
        this.populateInspector(entity);
        this.log(`Aim Spotlight [${entity.name}] at Object [${targetEnt ? targetEnt.name : 'Origin'}]`, "info");
      }
    });

    document.getElementById('insp-light-gizmo-toggle')?.addEventListener('change', (e) => {
      this.state.showLightGizmos = e.target.checked;
      this.log(`Light Scene Gizmos: ${this.state.showLightGizmos ? 'Visible' : 'Hidden'}`, "info");
    });

    const addLight = (type) => {
      const newId = 500 + this.sceneEntities.length;
      const isSpot = (type === 'spot');
      const camYaw = this.state.camYaw || 0;
      const camPos = this.state.camPos || [0, 5, 10];
      const lightPos = [camPos[0] - Math.sin(camYaw) * 4.0, camPos[1] + 1.5, camPos[2] - Math.cos(camYaw) * 4.0];
      const targetPos = [0, 0, 0];
      const vx = targetPos[0] - lightPos[0], vy = targetPos[1] - lightPos[1], vz = targetPos[2] - lightPos[2];
      const len = Math.hypot(vx, vy, vz) || 1.0;
      const newLight = {
        id: newId,
        name: isSpot ? `Spot_Light_${newId}` : `Area_Spheric_Light_${newId}`,
        type: isSpot ? "Spot Light" : "Spheric Area Light",
        isLight: true,
        lightType: isSpot ? "spot" : "point",
        pos: lightPos,
        target: isSpot ? targetPos : undefined,
        lightDir: isSpot ? [vx / len, vy / len, vz / len] : [0, -1, 0],
        scale: [1.2, 1.2, 1.2],
        color: isSpot ? [0.2, 0.85, 1.0] : [1.0, 0.65, 0.2],
        intensity: 24.0,
        radius: 12.0,
        spotCutoffAngle: 35,
        spotCutoff: Math.cos(35 * Math.PI / 180),
        outerCutoff: Math.cos(35 * 1.35 * Math.PI / 180),
        roughness: 0.1,
        metallic: 0.9,
        collider: isSpot ? "Spot Light Cone" : "Point Light Sphere",
        layer: "Layer_Light",
        trigger: false,
        badge: isSpot ? "Spot Light" : "Area Light",
        contact: false
      };
      this.sceneEntities.push(newLight);
      this.selectedEntityIndex = this.sceneEntities.length - 1;
      this.renderHierarchyTree();
      this.populateInspector(newLight);
      this.log(`Added new ${newLight.type} entity [${newLight.name}] to scene at [${newLight.pos.map(n=>n.toFixed(1)).join(', ')}]`, "success");
    };

    document.getElementById('btn-add-light-point')?.addEventListener('click', () => addLight('point'));
    document.getElementById('btn-add-light-spot')?.addEventListener('click', () => addLight('spot'));

    const btnFocus = document.getElementById('btn-focus-obj');
    if (btnFocus) {
      btnFocus.addEventListener('click', () => {
        const entity = this.sceneEntities[this.selectedEntityIndex];
        if (entity) {
          this.state.camTarget[0] = entity.pos[0];
          this.state.camTarget[1] = entity.pos[1];
          this.state.camTarget[2] = entity.pos[2];
          this.state.camRadius = Math.max(3.0, Math.hypot(entity.scale[0], entity.scale[1], entity.scale[2]) * 2.5);
          this.log(`Focused Camera on: ${entity.name} at [${entity.pos.join(', ')}]`, "cpp");
        }
      });
    }

    const btnRefreshHierarchy = document.getElementById('btn-refresh-hierarchy');
    if (btnRefreshHierarchy) {
      btnRefreshHierarchy.addEventListener('click', () => {
        this.updateSceneEntitiesForActiveDemo();
        this.log("Manually refreshed active Scene Graph from live simulation context.", "success");
      });
    }
  }


  bindPlayerControllerUI() {
    const sliderWalk = document.getElementById('slider-player-walk');
    const valWalk = document.getElementById('val-player-walk');
    if (sliderWalk) {
      sliderWalk.addEventListener('input', (e) => {
        this.playerController.walkSpeed = parseFloat(e.target.value);
        if (valWalk) valWalk.textContent = `${this.playerController.walkSpeed.toFixed(1)} m/s`;
      });
    }

    const sliderSprint = document.getElementById('slider-player-sprint');
    const valSprint = document.getElementById('val-player-sprint');
    if (sliderSprint) {
      sliderSprint.addEventListener('input', (e) => {
        this.playerController.sprintSpeed = parseFloat(e.target.value);
        if (valSprint) valSprint.textContent = `${this.playerController.sprintSpeed.toFixed(1)} m/s`;
      });
    }

    const sliderJump = document.getElementById('slider-player-jump');
    const valJump = document.getElementById('val-player-jump');
    if (sliderJump) {
      sliderJump.addEventListener('input', (e) => {
        this.playerController.jumpForce = parseFloat(e.target.value);
        if (valJump) valJump.textContent = `${this.playerController.jumpForce.toFixed(1)} m/s`;
      });
    }

    const sliderGrav = document.getElementById('slider-player-gravity');
    const valGrav = document.getElementById('val-player-gravity');
    if (sliderGrav) {
      sliderGrav.addEventListener('input', (e) => {
        this.playerController.gravity = parseFloat(e.target.value);
        if (valGrav) valGrav.textContent = `${this.playerController.gravity.toFixed(1)} m/s²`;
      });
    }

    const camViewSelect = document.getElementById('player-cam-view-select');
    if (camViewSelect) {
      camViewSelect.addEventListener('change', (e) => {
        this.playerController.cameraViewMode = e.target.value;
        this.log(`Player Camera View set to: ${e.target.value}`, "info");
      });
    }

    const btnJump = document.getElementById('btn-player-jump');
    if (btnJump) {
      btnJump.addEventListener('click', () => {
        if (this.playerController.isGrounded) {
          this.playerController.velocity[1] = this.playerController.jumpForce;
          this.playerController.isGrounded = false;
          this.log(`Manual Jump Triggered (Velocity: +${this.playerController.jumpForce.toFixed(1)} m/s)`, "cpp");
        }
      });
    }

    const btnReset = document.getElementById('btn-player-reset-pos');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this.playerController.pos = [0.0, 0.0, 2.0];
        this.playerController.velocity = [0.0, 0.0, 0.0];
        this.playerController.isGrounded = true;
        this.log("Player Character position reset to spawn [0, 0, 2].", "info");
      });
    }

    const toggleDebug = document.getElementById('toggle-debug-colliders');
    if (toggleDebug) {
      toggleDebug.addEventListener('change', (e) => {
        this.playerController.debugColliders = e.target.checked;
        this.log(`Collision Geometry Wireframes: ${e.target.checked ? 'ENABLED' : 'DISABLED'}`, "info");
      });
    }

    const playerPhysicsSelect = document.getElementById('select-player-physics-lib');
    if (playerPhysicsSelect) {
      playerPhysicsSelect.value = this.state.physicsEngine || 'ammo';
      playerPhysicsSelect.addEventListener('change', (e) => {
        this.setPhysicsEngine(e.target.value);
      });
    }
  }

  initPhysicsEngineUI() {
    const projectSelect = document.getElementById('select-project-physics-lib');
    if (projectSelect) {
      projectSelect.value = this.state.physicsEngine || 'ammo';
      projectSelect.addEventListener('change', (e) => {
        this.setPhysicsEngine(e.target.value);
      });
    }

    const reinitBtn = document.getElementById('btn-reinit-physics-lib');
    if (reinitBtn) {
      reinitBtn.addEventListener('click', () => {
        this.setPhysicsEngine(this.state.physicsEngine || 'ammo');
        this.log("Physics Simulation Engine reinitialized & worker cache reset.", "cpp");
      });
    }

    this.setPhysicsEngine(this.state.physicsEngine || 'ammo', true);
  }

  setPhysicsEngine(engine, silent = false) {
    if (!engine) return;
    this.state.physicsEngine = engine;
    if (this.plinkoState) this.plinkoState.physicsEngine = engine;

    // Ensure background physics worker is initialized
    if (!this.physicsWorker) {
      this.physicsWorker = new Worker('./physics-worker.js');
      this.physicsWorker.onmessage = (e) => {
        const data = e.data;
        if (data && data.type === 'tickResult' && typeof this.handlePhysicsWorkerTickResult === 'function') {
          this.handlePhysicsWorkerTickResult(data);
        }
      };
    }

    if (this.physicsWorker) {
      this.physicsWorker.postMessage({ type: 'reset' });
      this.physicsWorker.postMessage({ type: 'setEngine', engine: engine });
    }

    // Sync all dropdowns across all tabs and demo overlays
    const dropdownIds = [
      'select-project-physics-lib',
      'select-map-physics-lib',
      'select-player-physics-lib',
      'select-plinko-engine',
      'select-roulette-physics-engine'
    ];
    dropdownIds.forEach(id => {
      const el = document.getElementById(id);
      if (el && el.value !== engine) {
        el.value = engine;
      }
    });

    const labels = {
      ammo: 'Ammo.js / Bullet 3D CCD',
      jolt: 'Jolt Physics 3D Constraint',
      cannon: 'Cannon.js 3D Rigid Body',
      rapier: 'Rapier 3D SIMD WASM',
      physx: 'PhysX / NVIDIA Kinematic Core',
      classic2d: 'Native Micro-Solver (JS)'
    };
    const engineLabel = labels[engine] || engine.toUpperCase();

    const activeBadge = document.getElementById('active-physics-lib-label');
    if (activeBadge) activeBadge.textContent = `Active: ${engineLabel}`;

    const mapVal = document.getElementById('val-map-physics-engine');
    if (mapVal) mapVal.textContent = engineLabel;

    const solverDetail = document.getElementById('physics-detail-solver');
    if (solverDetail) {
      const solvers = {
        ammo: 'Symplectic Euler / Continuous Collision Sweep',
        jolt: 'Projected Gauss-Seidel Constraint Solver',
        cannon: 'Semi-Implicit Euler & Friction Impulse Matrix',
        rapier: 'SIMD-Optimized Contact Manifold Dynamics',
        physx: 'NVIDIA Kinematic Multi-Body Pipeline',
        classic2d: 'Microsecond Analytical Trajectory Integrator'
      };
      solverDetail.textContent = solvers[engine] || 'Real-time Rigid Body Solver';
    }

    const realismDetail = document.getElementById('physics-detail-realism');
    if (realismDetail) {
      realismDetail.textContent = engine === 'classic2d' ? 'Analytical JS Solver' : 'AAA Deterministic Real Physics';
    }

    if (!silent) {
      this.log(`Authoritative Physics Engine switched to: [${engineLabel}] (Web Worker)`, 'cpp');
      if (this.synth) this.synth.play('armor');
    }
  }

}

export function registerWorkspaceUI(EngineApp) {
  for (const key of Object.getOwnPropertyNames(WorkspaceUIExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(WorkspaceUIExtension.prototype, key)
      );
    }
  }
}
