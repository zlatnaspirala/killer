/** MOBA-specific mesh/asset setup (procedural forest, ravens, sacred geometry, sky particle shower). */
import { ProceduralGeometryFactory, globalForestLayoutEngine } from "./ProceduralGeometryFactory.js";
import { SacredGeometryFactory } from "./SacredGeometryFactory.js";

export class MobaAssetsExtension {
  initProceduralForestMeshes() {
    if (this._proceduralForestMeshesInitialized) return;
    this._proceduralForestMeshesInitialized = true;

    globalForestLayoutEngine.initMapLayout();

    const branchedTrunkData = ProceduralGeometryFactory.createBranchedTreeTrunk();
    branchedTrunkData.name = "ProceduralBranchedTreeTrunk";
    this.mobaBranchedTrunkMesh = this.buildMeshBuffer(branchedTrunkData);
    this.mobaBranchTips = branchedTrunkData.branchTips || [];

    const trunkData = ProceduralGeometryFactory.createCylinder(0.11, 0.22, 2.2, 12, 4, true);
    trunkData.name = "ProceduralTreeTrunk";
    this.mobaTreeTrunkMesh = this.buildMeshBuffer(trunkData);

    const sharpBranchesData = ProceduralGeometryFactory.createSharpDarkBranches(42);
    sharpBranchesData.name = "ProceduralSharpDarkBranches";
    this.mobaSharpBranchesMesh = this.buildMeshBuffer(sharpBranchesData);
    this.mobaOakCanopyMesh = this.mobaSharpBranchesMesh;

    const sharpSpireData = ProceduralGeometryFactory.createSharpSpireBranches(88);
    sharpSpireData.name = "ProceduralSharpSpireBranches";
    this.mobaSharpSpireBranchesMesh = this.buildMeshBuffer(sharpSpireData);
    this.mobaPineCanopyMesh = this.mobaSharpSpireBranchesMesh;

    const ravenFlyingData = ProceduralGeometryFactory.createRavenFlyingMesh();
    ravenFlyingData.name = "ProceduralRavenFlying";
    this.mobaRavenFlyingMesh = this.buildMeshBuffer(ravenFlyingData);

    const ravenPerchedData = ProceduralGeometryFactory.createRavenPerchedMesh();
    ravenPerchedData.name = "ProceduralRavenPerched";
    this.mobaRavenPerchedMesh = this.buildMeshBuffer(ravenPerchedData);

    const boulderData = ProceduralGeometryFactory.createBoulder(1.0, 77);
    boulderData.name = "ProceduralBoulder";
    this.mobaBoulderMesh = this.buildMeshBuffer(boulderData);

    const grassData = ProceduralGeometryFactory.createCurvedGrassTuft(5);
    grassData.name = "ProceduralCurvedGrass";
    this.mobaGrassMesh = this.buildMeshBuffer(grassData);

    const wheatGrassData = ProceduralGeometryFactory.createWheatGrassTuft(6);
    wheatGrassData.name = "ProceduralWheatGrass";
    this.mobaWheatGrassMesh = this.buildMeshBuffer(wheatGrassData);

    const cloverData = ProceduralGeometryFactory.createCloverGroundPatch(5);
    cloverData.name = "ProceduralCloverGround";
    this.mobaCloverMesh = this.buildMeshBuffer(cloverData);

    const reedData = ProceduralGeometryFactory.createRiverReedTuft(5);
    reedData.name = "ProceduralRiverReed";
    this.mobaRiverReedMesh = this.buildMeshBuffer(reedData);

    const waterLilyData = ProceduralGeometryFactory.createWaterLilyPad();
    waterLilyData.name = "ProceduralWaterLily";
    this.mobaWaterLilyMesh = this.buildMeshBuffer(waterLilyData);

    const wildFlowerData = ProceduralGeometryFactory.createWildFlowerTuft(4);
    wildFlowerData.name = "ProceduralWildflower";
    this.mobaWildflowerMesh = this.buildMeshBuffer(wildFlowerData);

    const frogData = ProceduralGeometryFactory.createLittleFrog();
    frogData.name = "ProceduralLittleFrog";
    this.mobaFrogMesh = this.buildMeshBuffer(frogData);

    const roadData = ProceduralGeometryFactory.createProceduralRoadRibbon(globalForestLayoutEngine.lanePaths);
    roadData.name = "ProceduralOrganicRoad";
    this.mobaRoadMesh = this.buildMeshBuffer(roadData);

    const riverData = ProceduralGeometryFactory.createProceduralRiverRibbon(globalForestLayoutEngine.riverPath);
    riverData.name = "ProceduralRiverRibbon";
    this.mobaRiverMesh = this.buildMeshBuffer(riverData);

    const terrainData = ProceduralGeometryFactory.createProceduralTerrainGrid(
      150,
      75,
      (x, z) => globalForestLayoutEngine.getTerrainHeight(x, z)
    );
    terrainData.name = "ProceduralTerrainGrid";
    this.mobaTerrainMesh = this.buildMeshBuffer(terrainData);
  }

  initSacredGeometryMeshes() {
    if (this._sacredMeshesInitialized) return;
    this._sacredMeshesInitialized = true;

    try {
      this.sacredHeroMeshes = {
        Arissa: this.buildMeshBuffer(SacredGeometryFactory.createPentagramCircle(1.2)),
        Erika: this.buildMeshBuffer(SacredGeometryFactory.createHexagramCircle(1.2)),
        ErikaSpiral: this.buildMeshBuffer(SacredGeometryFactory.createSpiralVortexCircle(1.2)),
        Monster: this.buildMeshBuffer(SacredGeometryFactory.createTripleTriangleCircle(1.25)),
        Bot: this.buildMeshBuffer(SacredGeometryFactory.createOctagramCircle(1.2)),
        Skeletonz: this.buildMeshBuffer(SacredGeometryFactory.createHeptagramCircle(1.2)),
        'Woman Mobile': this.buildMeshBuffer(SacredGeometryFactory.createMetatronCircle(1.2))
      };

      this.sacredSpellMeshes = {
        nova: this.buildMeshBuffer(SacredGeometryFactory.createSacredNovaMesh(1.0)),
        shieldDome: this.buildMeshBuffer(SacredGeometryFactory.createSacredShieldDome(1.6)),
        ultimateCircle: this.buildMeshBuffer(SacredGeometryFactory.createSacredUltimateCircle(1.0)),
        volumetricCylinder: this.buildMeshBuffer(SacredGeometryFactory.createVolumetricHoloCylinder(1.0, 3.4, 7, 32)),
        volumetricMandala: this.buildMeshBuffer(SacredGeometryFactory.createVolumetricHoloMandala(1.2, 4)),
        holoGimbal: this.buildMeshBuffer(SacredGeometryFactory.createHolographicGimbal(0.52, 0.026))
      };
      this.log("Sacred Geometry mathematical glyphs and ritual circles initialized.", "success");
    } catch (err) {
      console.warn("[initSacredGeometryMeshes] Error generating sacred meshes:", err);
    }
  }

  spawnSkyBallParticleShower(x, z, radius = 5.2, count = 80, color = [0.35, 0.9, 1.0, 0.45]) {
    if (!this._gpuParticleSystemInitialized) this.initGpuParticleSystem();
    if (!this._gpuParticles) return;

    for (let c = 0; c < count; c++) {
      const p = this._gpuParticles[this._gpuParticleNextIdx];
      this._gpuParticleNextIdx = (this._gpuParticleNextIdx + 1) % this.MAX_GPU_PARTICLES;

      const r = Math.sqrt(Math.random()) * radius * 0.92;
      const th = Math.random() * Math.PI * 2;
      const px = x + Math.cos(th) * r;
      const pz = z + Math.sin(th) * r;
      const py = 7.5 + Math.random() * 5.0; // Cascading from high in the sky

      p.active = true;
      p.x = px;
      p.y = py;
      p.z = pz;
      // Tumbling / cascading down from the sky with soft air turbulence
      p.vx = (Math.random() - 0.5) * 1.6;
      p.vy = -5.0 - Math.random() * 4.0;
      p.vz = (Math.random() - 0.5) * 1.6;
      p.r = color[0] !== undefined ? color[0] : 0.35;
      p.g = color[1] !== undefined ? color[1] : 0.9;
      p.b = color[2] !== undefined ? color[2] : 1.0;
      p.a = color[3] !== undefined ? Math.min(0.45, color[3]) : 0.40; // High transparency for ethereal magic
      p.size = 8.0 + Math.random() * 9.0; // Small glowing ball particles
      p.life = 0.9 + Math.random() * 0.6;
      p.maxLife = p.life;
    }
  }
}

export function registerMobaAssets(Target) {
  for (const key of Object.getOwnPropertyNames(MobaAssetsExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(Target.prototype, key, Object.getOwnPropertyDescriptor(MobaAssetsExtension.prototype, key));
    }
  }
}
