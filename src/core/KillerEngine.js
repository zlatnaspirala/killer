/** LOD Policies & Hero Definition Model */
// ============================================================================
// KILLER ENGINE CORE ARCHITECTURE: Level Of Detail (LOD) & AAA Render Layout
// ============================================================================
export const KillerEngine = {
  version: '2.4.0-lod',
  name: 'Killer Engine Core',

  // Policies: Desktop forces maximum fidelity, Mobile enforces aggressive optimization
  LODPolicy: {
    DESKTOP_FORCE_QUALITY: 'desktop_force_quality',
    MOBILE_MAX_OPTIMISATION: 'mobile_max_optimisation',
    ADAPTIVE: 'adaptive'
  },

  // Levels of Detail
  LODLevel: {
    LOD0_ULTRA: 0,     // Full fidelity (e.g. 24x24 bands, 1152 tris)
    LOD1_BALANCED: 1,  // Intermediate (e.g. 14x14 bands, 392 tris)
    LOD2_DECIMATED: 2  // Aggressive decimation (e.g. 6x6 bands, 72 tris - 94% vertex decimation)
  },

  detectPlatformTier: () => {
    const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
                     (window.innerWidth <= 768 && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) ||
                     window.innerWidth <= 640;
    return isMobile ? 'mobile' : 'desktop';
  },

  getDefaultPolicy: () => {
    return KillerEngine.detectPlatformTier() === 'mobile'
      ? KillerEngine.LODPolicy.MOBILE_MAX_OPTIMISATION
      : KillerEngine.LODPolicy.DESKTOP_FORCE_QUALITY;
  }
};


// =========================================================================
// 🩸 MOBA Hero Definition Class
// =========================================================================
export class Hero {
  constructor(name, speed, strength, agility, intelligence, energy, mana, desc, role, longDesc, index) {
    this.name = name;
    this.speed = speed;
    this.strength = strength;
    this.agility = agility;
    this.intelligence = intelligence;
    this.energy = energy; // representing Max HP
    this.mana = mana;     // representing Max MP
    this.desc = desc;
    this.role = role;
    this.longDesc = longDesc;
    this.index = index;
  }
}
