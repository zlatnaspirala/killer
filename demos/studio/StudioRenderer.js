/** PBR studio scenes: metallic/roughness matrix, trefoil studio, single material preview. */
import { killer } from "../../src/index.js";
import { FILAMENT_MATERIALS_CATALOG } from "../../maps/index.js";

const { Mat4 } = killer;

export class StudioRendererExtension {
  renderMatrixScene(progInfo, timestamp, dt) {
    const gl = this.gl;
    const mesh = this.meshBuffers[this.state.activeMesh];
    if (mesh) {
      gl.bindVertexArray(mesh.vao);
      const rows = 5, cols = 5;
      const spacing = 1.35;
      const offsetX = (cols - 1) * spacing * 0.5;
      const offsetY = (rows - 1) * spacing * 0.5;
      const angle = (this.state.rotationAngle || 0);
      const cosY = Math.cos(angle * 0.5), sinY = Math.sin(angle * 0.5);

      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, 0);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, 1.0);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, 0.0);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, 0.0);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, 0.0);

      for (let r = 0; r < rows; r++) {
        const roughness = 0.05 + (r / (rows - 1)) * 0.95;
        if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, roughness);

        for (let c = 0; c < cols; c++) {
          const metallic = c / (cols - 1);
          if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, metallic);
          if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, this.gridColor);

          const posX = c * spacing - offsetX;
          const posY = (rows - 1 - r) * spacing - offsetY;

          this.instanceMatrix[0] = cosY * 0.65; this.instanceMatrix[1] = 0; this.instanceMatrix[2] = -sinY * 0.65; this.instanceMatrix[3] = 0;
          this.instanceMatrix[4] = 0; this.instanceMatrix[5] = 0.65; this.instanceMatrix[6] = 0; this.instanceMatrix[7] = 0;
          this.instanceMatrix[8] = sinY * 0.65; this.instanceMatrix[9] = 0; this.instanceMatrix[10] = cosY * 0.65; this.instanceMatrix[11] = 0;
          this.instanceMatrix[12] = posX; this.instanceMatrix[13] = posY; this.instanceMatrix[14] = 0; this.instanceMatrix[15] = 1;

          Mat4.normalFromMat4(this.normalMatrix, this.instanceMatrix);
          gl.uniformMatrix4fv(progInfo.uModel, false, this.instanceMatrix);
          if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
          gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
        }
      }
    }
  }

  renderSingleMeshScene(progInfo, timestamp, dt) {
    const gl = this.gl;
    const mesh = this.meshBuffers[this.state.activeMesh];
    if (mesh) {
      gl.bindVertexArray(mesh.vao);
      if (this.state.autoRotate) {
        this.state.rotationAngle = (this.state.rotationAngle || 0) + dt * this.state.speed;
      }
      const angle = this.state.rotationAngle || 0;

      const cx = Math.cos(0.25), sx = Math.sin(0.25);
      const cy = Math.cos(angle), sy = Math.sin(angle);
      this.modelMatrix[0] = cy; this.modelMatrix[1] = sx * sy; this.modelMatrix[2] = -cx * sy; this.modelMatrix[3] = 0;
      this.modelMatrix[4] = 0; this.modelMatrix[5] = cx; this.modelMatrix[6] = sx; this.modelMatrix[7] = 0;
      this.modelMatrix[8] = sy; this.modelMatrix[9] = -sx * cy; this.modelMatrix[10] = cx * cy; this.modelMatrix[11] = 0;
      this.modelMatrix[12] = 0; this.modelMatrix[13] = 0; this.modelMatrix[14] = 0; this.modelMatrix[15] = 1;

      Mat4.normalFromMat4(this.normalMatrix, this.modelMatrix);

      const mat = (this.activeTunedMaterial && FILAMENT_MATERIALS_CATALOG[this.activeTunedMaterial]) || null;
      const matType = mat ? (mat.matTypeId !== undefined ? mat.matTypeId : 0) : 0;
      const noiseScale = mat ? (mat.noiseScale || 1.0) : 1.0;
      const clearCoat = mat ? (mat.clearCoat || 0.0) : 0.0;
      const anisotropy = mat ? (mat.anisotropy || 0.0) : 0.0;
      const bumpStrength = mat ? (mat.bumpStrength || 1.2) : 0.0;

      gl.uniformMatrix4fv(progInfo.uModel, false, this.modelMatrix);
      if (progInfo.uNormalMatrix) gl.uniformMatrix3fv(progInfo.uNormalMatrix, false, this.normalMatrix);
      if (progInfo.uBaseColor) gl.uniform3fv(progInfo.uBaseColor, (mat && mat.color) ? mat.color : this.state.baseColor);
      if (progInfo.uRoughness) gl.uniform1f(progInfo.uRoughness, (mat && mat.roughness !== undefined) ? mat.roughness : this.state.roughness);
      if (progInfo.uMetallic) gl.uniform1f(progInfo.uMetallic, (mat && mat.metallic !== undefined) ? mat.metallic : this.state.metallic);
      if (progInfo.uMatType) gl.uniform1i(progInfo.uMatType, matType);
      if (progInfo.uNoiseScale) gl.uniform1f(progInfo.uNoiseScale, noiseScale);
      if (progInfo.uClearCoat) gl.uniform1f(progInfo.uClearCoat, clearCoat);
      if (progInfo.uAnisotropy) gl.uniform1f(progInfo.uAnisotropy, anisotropy);
      if (progInfo.uBumpStrength) gl.uniform1f(progInfo.uBumpStrength, bumpStrength);

      gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }
  }
}

export function registerStudioRenderer(Target) {
  for (const key of Object.getOwnPropertyNames(StudioRendererExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(Target.prototype, key, Object.getOwnPropertyDescriptor(StudioRendererExtension.prototype, key));
    }
  }
}
