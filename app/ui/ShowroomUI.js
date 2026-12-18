/** PBR Material Showroom Layout & Inspection Controller */
import { FILAMENT_MATERIALS_CATALOG } from "../../maps/index.js";

export class ShowroomUIExtension {
  initShowroomUI() {
    const strip = document.getElementById('showroom-materials-strip');
    if (strip) {
      strip.innerHTML = '';
      const keys = Object.keys(FILAMENT_MATERIALS_CATALOG);
      keys.forEach((key) => {
        const mat = FILAMENT_MATERIALS_CATALOG[key];
        const chip = document.createElement('button');
        chip.className = `showroom-mat-chip ${key === this.state.showroomFocusedMatKey ? 'active' : ''}`;
        chip.id = `showroom-chip-${key}`;
        chip.title = `${mat.name} (${mat.matCost.rating} Cost)`;
        
        const badgeClass = mat.matCost.rating === 'LOW' ? '' : (mat.matCost.rating === 'MEDIUM' ? 'med' : 'high');
        chip.innerHTML = `
          <span class="showroom-chip-dot" style="background: ${mat.swatch};"></span>
          <span>${mat.name}</span>
          <span class="showroom-chip-badge ${badgeClass}">${mat.matCost.rating}</span>
        `;

        chip.addEventListener('click', () => {
          this.focusShowroomMaterial(key);
        });

        strip.appendChild(chip);
      });
    }

    // Layout Mode Buttons
    const layoutBtns = document.querySelectorAll('.showroom-mode-btn');
    layoutBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        layoutBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.showroomLayout = btn.getAttribute('data-layout') || 'circular';
        this.log(`Showroom Layout switched to: [${this.state.showroomLayout.toUpperCase()}]`, "info");
        this.focusShowroomMaterial(this.state.showroomFocusedMatKey);
      });
    });

    // Mesh Selector Buttons
    const meshBtns = document.querySelectorAll('.showroom-mesh-btn');
    meshBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        meshBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.showroomMesh = parseInt(btn.getAttribute('data-mesh') || '0', 10);
        this.log(`Showroom Sample Mesh switched to: [${btn.textContent.trim()}]`, "info");
        this.updateHUDStats();
      });
    });

    // Turntable controls
    const chkTurntable = document.getElementById('chk-showroom-turntable');
    if (chkTurntable) {
      chkTurntable.checked = this.state.showroomTurntable;
      chkTurntable.addEventListener('change', (e) => {
        this.state.showroomTurntable = e.target.checked;
      });
    }

    const sliderSpeed = document.getElementById('slider-showroom-speed');
    if (sliderSpeed) {
      sliderSpeed.value = this.state.showroomSpeed;
      sliderSpeed.addEventListener('input', (e) => {
        this.state.showroomSpeed = parseFloat(e.target.value);
      });
    }

    this.updateShowroomSpecCard(this.state.showroomFocusedMatKey);
  }

  updateShowroomSpecCard(key) {
    const mat = FILAMENT_MATERIALS_CATALOG[key];
    if (!mat) return;

    const swatchEl = document.getElementById('showroom-card-swatch');
    const nameEl = document.getElementById('showroom-card-name');
    const badgeEl = document.getElementById('showroom-card-badge');
    const catEl = document.getElementById('showroom-card-category');
    const descEl = document.getElementById('showroom-card-desc');
    const roughEl = document.getElementById('showroom-card-rough');
    const metalEl = document.getElementById('showroom-card-metal');
    const clearEl = document.getElementById('showroom-card-clearcoat');
    const anisoEl = document.getElementById('showroom-card-anisotropy');
    const alusEl = document.getElementById('showroom-card-alus');
    const verdictEl = document.getElementById('showroom-card-verdict');

    if (swatchEl) swatchEl.style.background = mat.swatch;
    if (nameEl) nameEl.textContent = mat.name;
    if (badgeEl) {
      badgeEl.textContent = mat.matCost.rating;
      badgeEl.className = `spec-cost-badge ${mat.matCost.rating === 'MEDIUM' ? 'med' : (mat.matCost.rating === 'HIGH' ? 'high' : '')}`;
    }
    if (catEl) catEl.textContent = `CATEGORY: ${mat.category.toUpperCase()} PBR`;
    if (descEl) descEl.textContent = mat.desc;
    if (roughEl) roughEl.textContent = mat.roughness.toFixed(2);
    if (metalEl) metalEl.textContent = mat.metallic.toFixed(2);
    if (clearEl) clearEl.textContent = (mat.clearCoat || 0.0).toFixed(2);
    if (anisoEl) anisoEl.textContent = (mat.anisotropy || 0.0).toFixed(2);
    if (alusEl) alusEl.textContent = mat.matCost.alus;
    if (verdictEl) {
      verdictEl.textContent = mat.matCost.fpsEstimate;
      verdictEl.style.color = mat.matCost.rating === 'LOW' ? '#10b981' : (mat.matCost.rating === 'MEDIUM' ? '#f59e0b' : '#f43f5e');
    }
  }

  focusShowroomMaterial(key) {
    this.state.showroomFocusedMatKey = key;
    this.updateShowroomSpecCard(key);

    // Update active class on chips
    document.querySelectorAll('.showroom-mat-chip').forEach(c => c.classList.remove('active'));
    const activeChip = document.getElementById(`showroom-chip-${key}`);
    if (activeChip) {
      activeChip.classList.add('active');
      activeChip.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }

    // Move camera focus smoothly to pedestal location
    const keys = Object.keys(FILAMENT_MATERIALS_CATALOG);
    const idx = keys.indexOf(key);
    if (idx !== -1) {
      const pos = this.getShowroomPedestalPos(idx, keys.length, this.state.showroomLayout);
      this.state.camTarget[0] = pos[0];
      this.state.camTarget[1] = pos[1] + 1.25;
      this.state.camTarget[2] = pos[2];
      this.state.camRadius = 3.6;
      this.state.camPitch = 0.22;
    }
  }

  getShowroomPedestalPos(idx, total, layout = 'circular') {
    if (layout === 'linear') {
      const spacing = 2.0;
      const startX = -((total - 1) * spacing * 0.5);
      return [startX + idx * spacing, 0.0, 0.0];
    } else if (layout === 'grid') {
      const cols = 6;
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const spX = 2.4;
      const spZ = 2.8;
      const offX = (cols - 1) * spX * 0.5;
      const offZ = 2 * spZ * 0.5;
      return [col * spX - offX, 0.0, row * spZ - offZ];
    } else {
      // Circular Ring (radius 7.5m)
      const radius = 7.5;
      const angle = (idx / total) * Math.PI * 2;
      return [Math.sin(angle) * radius, 0.0, Math.cos(angle) * radius];
    }
  }

}

export function registerShowroomUI(EngineApp) {
  for (const key of Object.getOwnPropertyNames(ShowroomUIExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(ShowroomUIExtension.prototype, key)
      );
    }
  }
}
