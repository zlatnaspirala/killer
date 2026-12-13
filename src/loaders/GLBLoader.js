/** glTF 2.0 / GLB Binary Mesh & Skeletal Animation Loader */
import { Mat4 } from "../math/Mat4.js";

export class GLBLoaderExtension {
  slerpQuat(out, q0, q1, t) {
    let cosOmega = q0[0]*q1[0] + q0[1]*q1[1] + q0[2]*q1[2] + q0[3]*q1[3];
    let q1Copy = [q1[0], q1[1], q1[2], q1[3]];
    if (cosOmega < 0) {
      cosOmega = -cosOmega;
      for (let i = 0; i < 4; i++) q1Copy[i] = -q1Copy[i];
    }
    if (cosOmega > 0.9995) {
      for (let i = 0; i < 4; i++) out[i] = q0[i] + t * (q1Copy[i] - q0[i]);
    } else {
      const sinOmega = Math.sqrt(1.0 - cosOmega * cosOmega);
      const omega = Math.atan2(sinOmega, cosOmega);
      const s0 = Math.sin((1.0 - t) * omega) / sinOmega;
      const s1 = Math.sin(t * omega) / sinOmega;
      for (let i = 0; i < 4; i++) out[i] = s0 * q0[i] + s1 * q1Copy[i];
    }
  }

  evaluateSpecificSkeleton(skeletonData, animTime, preferredAnim = 'walk') {
    if (!skeletonData) return null;
    const { nodes, animations, jointsNodeIndices, inverseBindMatrices } = skeletonData;
    if (animations.length === 0) return null;

    let anim = null;
    if (preferredAnim) {
      if (preferredAnim === 'attack') {
        anim = animations.find(a => a.name.toLowerCase().includes('attack') && !a.name.toLowerCase().includes('dead'));
      } else if (preferredAnim === 'dead') {
        anim = animations.find(a => a.name.toLowerCase().includes('dead') || a.name.toLowerCase().includes('death') || a.name.toLowerCase().includes('die'));
      } else {
        anim = animations.find(a => a.name.toLowerCase().includes(preferredAnim.toLowerCase()));
      }
    }
    if (!anim) {
      anim = animations.find(a => a.name.toLowerCase().includes('walk')) || animations[0];
    }
    const duration = anim.duration;
    let time = 0;
    if (preferredAnim === 'dead') {
      // Freeze in the LAST FRAME of the dead animation: hero body stays lying down!
      time = Math.min(animTime, (duration && duration > 0.05) ? (duration - 0.03) : (duration || 0));
    } else {
      time = (duration && duration > 0) ? (animTime % duration) : 0;
      // Safety clamp: when attacking, never let time reach beyond 0.65s into any death keyframes
      if (preferredAnim === 'attack' && duration > 0.65 && anim.name.toLowerCase().includes('attack')) {
        time = animTime % 0.65;
      }
    }

    const fromRotationTranslationScale = (out, q, v, s) => {
      const x = q[0], y = q[1], z = q[2], w = q[3];
      const x2 = x + x, y2 = y + y, z2 = z + z;
      const xx = x * x2, xy = x * y2, xz = x * z2;
      const yy = y * y2, yz = y * z2, zz = z * z2;
      const wx = w * x2, wy = w * y2, wz = w * z2;
      const sx = s[0], sy = s[1], sz = s[2];

      out[0] = (1 - (yy + zz)) * sx;
      out[1] = (xy + wz) * sx;
      out[2] = (xz - wy) * sx;
      out[3] = 0;

      out[4] = (xy - wz) * sy;
      out[5] = (1 - (xx + zz)) * sy;
      out[6] = (yz + wx) * sy;
      out[7] = 0;

      out[8] = (xz + wy) * sz;
      out[9] = (yz - wx) * sz;
      out[10] = (1 - (xx + yy)) * sz;
      out[11] = 0;

      out[12] = v[0];
      out[13] = v[1];
      out[14] = v[2];
      out[15] = 1;
      return out;
    };

    nodes.forEach(node => {
      node.currTranslation = [node.translation[0], node.translation[1], node.translation[2]];
      node.currRotation = [node.rotation[0], node.rotation[1], node.rotation[2], node.rotation[3]];
      node.currScale = [node.scale[0], node.scale[1], node.scale[2]];
      node.hasAnimation = false;
    });

    anim.channels.forEach(chan => {
      const node = nodes[chan.targetNode];
      if (!node) return;

      node.hasAnimation = true;

      const ts = chan.timestamps;
      const vals = chan.values;
      const path = chan.targetPath;

      if (ts.length === 0) return;

      let k0 = 0;
      if (time <= ts[0]) {
        if (path === 'translation') node.currTranslation = vals.slice(0, 3);
        else if (path === 'rotation') node.currRotation = vals.slice(0, 4);
        else if (path === 'scale') node.currScale = vals.slice(0, 3);
        return;
      }
      if (time >= ts[ts.length - 1]) {
        k0 = ts.length - 1;
        const stride = path === 'rotation' ? 4 : 3;
        const start = k0 * stride;
        if (path === 'translation') node.currTranslation = vals.slice(start, start + 3);
        else if (path === 'rotation') node.currRotation = vals.slice(start, start + 4);
        else if (path === 'scale') node.currScale = vals.slice(start, start + 3);
        return;
      }

      for (let i = 0; i < ts.length - 1; i++) {
        if (time >= ts[i] && time <= ts[i+1]) {
          k0 = i;
          break;
        }
      }
      const k1 = k0 + 1;
      const t0 = ts[k0];
      const t1 = ts[k1];
      const factor = (time - t0) / ((t1 - t0) || 1);

      if (path === 'translation') {
        const v0 = k0 * 3, v1 = k1 * 3;
        node.currTranslation = [
          vals[v0] + factor * (vals[v1] - vals[v0]),
          vals[v0+1] + factor * (vals[v1+1] - vals[v0+1]),
          vals[v0+2] + factor * (vals[v1+2] - vals[v0+2])
        ];
      } else if (path === 'scale') {
        const v0 = k0 * 3, v1 = k1 * 3;
        node.currScale = [
          vals[v0] + factor * (vals[v1] - vals[v0]),
          vals[v0+1] + factor * (vals[v1+1] - vals[v0+1]),
          vals[v0+2] + factor * (vals[v1+2] - vals[v0+2])
        ];
      } else if (path === 'rotation') {
        const r0 = k0 * 4, r1 = k1 * 4;
        const q0 = [vals[r0], vals[r0+1], vals[r0+2], vals[r0+3]];
        const q1 = [vals[r1], vals[r1+1], vals[r1+2], vals[r1+3]];
        node.currRotation = [0,0,0,1];
        this.slerpQuat(node.currRotation, q0, q1, factor);
      }
    });

    nodes.forEach(node => {
      if (node.hasAnimation) {
        fromRotationTranslationScale(node.localMatrix, node.currRotation, node.currTranslation, node.currScale);
      } else if (node.matrix) {
        for (let i = 0; i < 16; i++) node.localMatrix[i] = node.matrix[i];
      } else {
        fromRotationTranslationScale(node.localMatrix, node.currRotation, node.currTranslation, node.currScale);
      }
    });

    const computeWorldMatrix = (nodeIdx, parentWorldMatrix) => {
      const node = nodes[nodeIdx];
      if (!node) return;
      if (parentWorldMatrix) {
        Mat4.multiply(node.worldMatrix, parentWorldMatrix, node.localMatrix);
      } else {
        for (let i = 0; i < 16; i++) node.worldMatrix[i] = node.localMatrix[i];
      }
      node.children.forEach(childIdx => {
        computeWorldMatrix(childIdx, node.worldMatrix);
      });
    };

    nodes.forEach(node => {
      if (node.parent === -1) {
        computeWorldMatrix(node.index, null);
      }
    });

    const skinMatrices = [];
    for (let i = 0; i < jointsNodeIndices.length; i++) {
      const jointNode = nodes[jointsNodeIndices[i]];
      const ibm = inverseBindMatrices[i];
      const skinMat = Mat4.create();
      if (jointNode && ibm) {
        Mat4.multiply(skinMat, jointNode.worldMatrix, ibm);
      }
      skinMatrices.push(skinMat);
    }
    return skinMatrices;
  }

  evaluateSoldierSkeleton(animTime, preferredAnim = 'walk') {
    if (!this.soldierSkeletonData) return null;
    const { nodes, animations, jointsNodeIndices, inverseBindMatrices } = this.soldierSkeletonData;
    if (animations.length === 0) return null;

    // Pick requested animation (attack, dead, idle, walk, salute) or fallback
    let anim = null;
    if (preferredAnim) {
      if (preferredAnim === 'dead') {
        anim = animations.find(a => a.name.toLowerCase().includes('dead') || a.name.toLowerCase().includes('death') || a.name.toLowerCase().includes('die'));
      } else {
        anim = animations.find(a => a.name.toLowerCase().includes(preferredAnim.toLowerCase()));
      }
    }
    if (!anim) {
      anim = animations.find(a => a.name.toLowerCase().includes('walk')) || animations[0];
    }
    const duration = anim.duration;
    const time = (preferredAnim === 'dead')
      ? Math.min(animTime, (duration && duration > 0.05) ? (duration - 0.03) : (duration || 0))
      : ((duration && duration > 0) ? (animTime % duration) : 0);

    const fromRotationTranslationScale = (out, q, v, s) => {
      const x = q[0], y = q[1], z = q[2], w = q[3];
      const x2 = x + x, y2 = y + y, z2 = z + z;
      const xx = x * x2, xy = x * y2, xz = x * z2;
      const yy = y * y2, yz = y * z2, zz = z * z2;
      const wx = w * x2, wy = w * y2, wz = w * z2;

      const sx = s[0], sy = s[1], sz = s[2];

      out[0] = (1 - (yy + zz)) * sx;
      out[1] = (xy + wz) * sx;
      out[2] = (xz - wy) * sx;
      out[3] = 0;

      out[4] = (xy - wz) * sy;
      out[5] = (1 - (xx + zz)) * sy;
      out[6] = (yz + wx) * sy;
      out[7] = 0;

      out[8] = (xz + wy) * sz;
      out[9] = (yz - wx) * sz;
      out[10] = (1 - (xx + yy)) * sz;
      out[11] = 0;

      out[12] = v[0];
      out[13] = v[1];
      out[14] = v[2];
      out[15] = 1;
      return out;
    };

    // 1. Reset node local TRS and track animated nodes
    nodes.forEach(node => {
      node.currTranslation = [node.translation[0], node.translation[1], node.translation[2]];
      node.currRotation = [node.rotation[0], node.rotation[1], node.rotation[2], node.rotation[3]];
      node.currScale = [node.scale[0], node.scale[1], node.scale[2]];
      node.hasAnimation = false;
    });

    anim.channels.forEach(chan => {
      const node = nodes[chan.targetNode];
      if (!node) return;

      node.hasAnimation = true;

      const ts = chan.timestamps;
      const vals = chan.values;
      const path = chan.targetPath;

      if (ts.length === 0) return;

      let k0 = 0;
      if (time <= ts[0]) {
        if (path === 'translation') node.currTranslation = vals.slice(0, 3);
        else if (path === 'rotation') node.currRotation = vals.slice(0, 4);
        else if (path === 'scale') node.currScale = vals.slice(0, 3);
        return;
      }
      if (time >= ts[ts.length - 1]) {
        k0 = ts.length - 1;
        const stride = path === 'rotation' ? 4 : 3;
        const start = k0 * stride;
        if (path === 'translation') node.currTranslation = vals.slice(start, start + 3);
        else if (path === 'rotation') node.currRotation = vals.slice(start, start + 4);
        else if (path === 'scale') node.currScale = vals.slice(start, start + 3);
        return;
      }

      // Find keyframe
      for (let i = 0; i < ts.length - 1; i++) {
        if (time >= ts[i] && time <= ts[i+1]) {
          k0 = i;
          break;
        }
      }
      const k1 = k0 + 1;
      const t0 = ts[k0];
      const t1 = ts[k1];
      const factor = (time - t0) / ((t1 - t0) || 1);

      if (path === 'translation') {
        const v0 = k0 * 3, v1 = k1 * 3;
        node.currTranslation = [
          vals[v0] + factor * (vals[v1] - vals[v0]),
          vals[v0+1] + factor * (vals[v1+1] - vals[v0+1]),
          vals[v0+2] + factor * (vals[v1+2] - vals[v0+2])
        ];
      } else if (path === 'scale') {
        const v0 = k0 * 3, v1 = k1 * 3;
        node.currScale = [
          vals[v0] + factor * (vals[v1] - vals[v0]),
          vals[v0+1] + factor * (vals[v1+1] - vals[v0+1]),
          vals[v0+2] + factor * (vals[v1+2] - vals[v0+2])
        ];
      } else if (path === 'rotation') {
        const r0 = k0 * 4, r1 = k1 * 4;
        const q0 = [vals[r0], vals[r0+1], vals[r0+2], vals[r0+3]];
        const q1 = [vals[r1], vals[r1+1], vals[r1+2], vals[r1+3]];
        node.currRotation = [0,0,0,1];
        this.slerpQuat(node.currRotation, q0, q1, factor);
      }
    });

    // 2. Compute Local matrices
    nodes.forEach(node => {
      if (node.hasAnimation) {
        fromRotationTranslationScale(node.localMatrix, node.currRotation, node.currTranslation, node.currScale);
      } else if (node.matrix) {
        for (let i = 0; i < 16; i++) node.localMatrix[i] = node.matrix[i];
      } else {
        fromRotationTranslationScale(node.localMatrix, node.currRotation, node.currTranslation, node.currScale);
      }
    });

    // Recursive function to correctly propagate transforms regardless of node list order
    const computeWorldMatrix = (nodeIdx, parentWorldMatrix) => {
      const node = nodes[nodeIdx];
      if (!node) return;
      if (parentWorldMatrix) {
        Mat4.multiply(node.worldMatrix, parentWorldMatrix, node.localMatrix);
      } else {
        for (let i = 0; i < 16; i++) node.worldMatrix[i] = node.localMatrix[i];
      }
      node.children.forEach(childIdx => {
        computeWorldMatrix(childIdx, node.worldMatrix);
      });
    };

    // Evaluate root nodes recursively
    nodes.forEach(node => {
      if (node.parent === -1) {
        computeWorldMatrix(node.index, null);
      }
    });

    // 3. Compute skin matrices
    const skinMatrices = [];
    for (let i = 0; i < jointsNodeIndices.length; i++) {
      const jointNode = nodes[jointsNodeIndices[i]];
      const ibm = inverseBindMatrices[i];
      const skinMat = Mat4.create();
      if (jointNode && ibm) {
        Mat4.multiply(skinMat, jointNode.worldMatrix, ibm);
      }
      skinMatrices.push(skinMat);
    }
    return skinMatrices;
  }

  updateSoldierMeshBuffer(skinMatrices) {
    if (!this.soldierMesh || !this.soldierSkeletonData || !skinMatrices) return;
    const { originalPos, originalNorm, joints, weights } = this.soldierSkeletonData;
    const count = originalPos.length / 3;

    if (!this.skinnedPosArray || this.skinnedPosArray.length !== originalPos.length) {
      this.skinnedPosArray = new Float32Array(originalPos.length);
      this.skinnedNormArray = new Float32Array(originalNorm.length);
    }

    const pos = this.skinnedPosArray;
    const norm = this.skinnedNormArray;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;

      const px = originalPos[i3];
      const py = originalPos[i3 + 1];
      const pz = originalPos[i3 + 2];

      const nx = originalNorm[i3];
      const ny = originalNorm[i3 + 1];
      const nz = originalNorm[i3 + 2];

      const j0 = joints[i4];
      const j1 = joints[i4 + 1];
      const j2 = joints[i4 + 2];
      const j3 = joints[i4 + 3];

      const w0 = weights[i4];
      const w1 = weights[i4 + 1];
      const w2 = weights[i4 + 2];
      const w3 = weights[i4 + 3];

      const wsum = w0 + w1 + w2 + w3;
      if (wsum < 0.01) {
        pos[i3] = px;
        pos[i3 + 1] = py;
        pos[i3 + 2] = pz;
        norm[i3] = nx;
        norm[i3 + 1] = ny;
        norm[i3 + 2] = nz;
        continue;
      }

      const invW = 1.0 / wsum;
      const nw0 = w0 * invW;
      const nw1 = w1 * invW;
      const nw2 = w2 * invW;
      const nw3 = w3 * invW;

      let spx = 0, spy = 0, spz = 0;
      let snx = 0, sny = 0, snz = 0;

      if (nw0 > 0 && j0 >= 0 && j0 < skinMatrices.length) {
        const m = skinMatrices[j0];
        if (m) {
          spx += (m[0]*px + m[4]*py + m[8]*pz + m[12]) * nw0;
          spy += (m[1]*px + m[5]*py + m[9]*pz + m[13]) * nw0;
          spz += (m[2]*px + m[6]*py + m[10]*pz + m[14]) * nw0;

          snx += (m[0]*nx + m[4]*ny + m[8]*nz) * nw0;
          sny += (m[1]*nx + m[5]*ny + m[9]*nz) * nw0;
          snz += (m[2]*nx + m[6]*ny + m[10]*nz) * nw0;
        }
      }
      if (nw1 > 0 && j1 >= 0 && j1 < skinMatrices.length) {
        const m = skinMatrices[j1];
        if (m) {
          spx += (m[0]*px + m[4]*py + m[8]*pz + m[12]) * nw1;
          spy += (m[1]*px + m[5]*py + m[9]*pz + m[13]) * nw1;
          spz += (m[2]*px + m[6]*py + m[10]*pz + m[14]) * nw1;

          snx += (m[0]*nx + m[4]*ny + m[8]*nz) * nw1;
          sny += (m[1]*nx + m[5]*ny + m[9]*nz) * nw1;
          snz += (m[2]*nx + m[6]*ny + m[10]*nz) * nw1;
        }
      }
      if (nw2 > 0 && j2 >= 0 && j2 < skinMatrices.length) {
        const m = skinMatrices[j2];
        if (m) {
          spx += (m[0]*px + m[4]*py + m[8]*pz + m[12]) * nw2;
          spy += (m[1]*px + m[5]*py + m[9]*pz + m[13]) * nw2;
          spz += (m[2]*px + m[6]*py + m[10]*pz + m[14]) * nw2;

          snx += (m[0]*nx + m[4]*ny + m[8]*nz) * nw2;
          sny += (m[1]*nx + m[5]*ny + m[9]*nz) * nw2;
          snz += (m[2]*nx + m[6]*ny + m[10]*nz) * nw2;
        }
      }
      if (nw3 > 0 && j3 >= 0 && j3 < skinMatrices.length) {
        const m = skinMatrices[j3];
        if (m) {
          spx += (m[0]*px + m[4]*py + m[8]*pz + m[12]) * nw3;
          spy += (m[1]*px + m[5]*py + m[9]*pz + m[13]) * nw3;
          spz += (m[2]*px + m[6]*py + m[10]*pz + m[14]) * nw3;

          snx += (m[0]*nx + m[4]*ny + m[8]*nz) * nw3;
          sny += (m[1]*nx + m[5]*ny + m[9]*nz) * nw3;
          snz += (m[2]*nx + m[6]*ny + m[10]*nz) * nw3;
        }
      }

      if (isNaN(spx) || isNaN(spy) || isNaN(spz) || (spx === 0 && spy === 0 && spz === 0 && (px !== 0 || py !== 0 || pz !== 0))) {
        pos[i3] = px;
        pos[i3 + 1] = py;
        pos[i3 + 2] = pz;
        norm[i3] = nx;
        norm[i3 + 1] = ny;
        norm[i3 + 2] = nz;
      } else {
        pos[i3] = spx;
        pos[i3 + 1] = spy;
        pos[i3 + 2] = spz;
        const nlen = Math.hypot(snx, sny, snz) || 1;
        norm[i3] = snx / nlen;
        norm[i3 + 1] = sny / nlen;
        norm[i3 + 2] = snz / nlen;
      }
    }

    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.soldierMesh.vboPos);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.soldierMesh.vboNorm);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, norm);

    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  updateGenericMeshBuffer(mesh, skeletonData, skinMatrices) {
    if (!mesh || !skeletonData || !skinMatrices) return;
    const { originalPos, originalNorm, joints, weights } = skeletonData;
    const count = originalPos.length / 3;

    if (!mesh.skinnedPos || mesh.skinnedPos.length !== originalPos.length) {
      mesh.skinnedPos = new Float32Array(originalPos.length);
      mesh.skinnedNorm = new Float32Array(originalNorm.length);
    }

    const pos = mesh.skinnedPos;
    const norm = mesh.skinnedNorm;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;

      const px = originalPos[i3];
      const py = originalPos[i3 + 1];
      const pz = originalPos[i3 + 2];

      const nx = originalNorm[i3];
      const ny = originalNorm[i3 + 1];
      const nz = originalNorm[i3 + 2];

      const j0 = joints[i4];
      const j1 = joints[i4 + 1];
      const j2 = joints[i4 + 2];
      const j3 = joints[i4 + 3];

      const w0 = weights[i4];
      const w1 = weights[i4 + 1];
      const w2 = weights[i4 + 2];
      const w3 = weights[i4 + 3];

      const wsum = w0 + w1 + w2 + w3;
      if (wsum < 0.01) {
        pos[i3] = px; pos[i3 + 1] = py; pos[i3 + 2] = pz;
        norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
        continue;
      }

      const invW = 1.0 / wsum;
      const nw0 = w0 * invW;
      const nw1 = w1 * invW;
      const nw2 = w2 * invW;
      const nw3 = w3 * invW;

      let spx = 0, spy = 0, spz = 0;
      let snx = 0, sny = 0, snz = 0;

      if (nw0 > 0 && j0 >= 0 && j0 < skinMatrices.length) {
        const m = skinMatrices[j0];
        if (m) {
          spx += (m[0]*px + m[4]*py + m[8]*pz + m[12]) * nw0;
          spy += (m[1]*px + m[5]*py + m[9]*pz + m[13]) * nw0;
          spz += (m[2]*px + m[6]*py + m[10]*pz + m[14]) * nw0;
          snx += (m[0]*nx + m[4]*ny + m[8]*nz) * nw0;
          sny += (m[1]*nx + m[5]*ny + m[9]*nz) * nw0;
          snz += (m[2]*nx + m[6]*ny + m[10]*nz) * nw0;
        }
      }
      if (nw1 > 0 && j1 >= 0 && j1 < skinMatrices.length) {
        const m = skinMatrices[j1];
        if (m) {
          spx += (m[0]*px + m[4]*py + m[8]*pz + m[12]) * nw1;
          spy += (m[1]*px + m[5]*py + m[9]*pz + m[13]) * nw1;
          spz += (m[2]*px + m[6]*py + m[10]*pz + m[14]) * nw1;
          snx += (m[0]*nx + m[4]*ny + m[8]*nz) * nw1;
          sny += (m[1]*nx + m[5]*ny + m[9]*nz) * nw1;
          snz += (m[2]*nx + m[6]*ny + m[10]*nz) * nw1;
        }
      }
      if (nw2 > 0 && j2 >= 0 && j2 < skinMatrices.length) {
        const m = skinMatrices[j2];
        if (m) {
          spx += (m[0]*px + m[4]*py + m[8]*pz + m[12]) * nw2;
          spy += (m[1]*px + m[5]*py + m[9]*pz + m[13]) * nw2;
          spz += (m[2]*px + m[6]*py + m[10]*pz + m[14]) * nw2;
          snx += (m[0]*nx + m[4]*ny + m[8]*nz) * nw2;
          sny += (m[1]*nx + m[5]*ny + m[9]*nz) * nw2;
          snz += (m[2]*nx + m[6]*ny + m[10]*nz) * nw2;
        }
      }
      if (nw3 > 0 && j3 >= 0 && j3 < skinMatrices.length) {
        const m = skinMatrices[j3];
        if (m) {
          spx += (m[0]*px + m[4]*py + m[8]*pz + m[12]) * nw3;
          spy += (m[1]*px + m[5]*py + m[9]*pz + m[13]) * nw3;
          spz += (m[2]*px + m[6]*py + m[10]*pz + m[14]) * nw3;
          snx += (m[0]*nx + m[4]*ny + m[8]*nz) * nw3;
          sny += (m[1]*nx + m[5]*ny + m[9]*nz) * nw3;
          snz += (m[2]*nx + m[6]*ny + m[10]*nz) * nw3;
        }
      }

      if (isNaN(spx) || isNaN(spy) || isNaN(spz) || (spx === 0 && spy === 0 && spz === 0 && (px !== 0 || py !== 0 || pz !== 0))) {
        pos[i3] = px; pos[i3 + 1] = py; pos[i3 + 2] = pz;
        norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
      } else {
        pos[i3] = spx; pos[i3 + 1] = spy; pos[i3 + 2] = spz;
        const nlen = Math.hypot(snx, sny, snz) || 1;
        norm[i3] = snx / nlen;
        norm[i3 + 1] = sny / nlen;
        norm[i3 + 2] = snz / nlen;
      }
    }

    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboPos);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vboNorm);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, norm);

    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  async loadSpecificGLBModel(rawUrl) {
    if (!rawUrl) return null;
    let url = rawUrl;
    const candidates = [];
    if (url.startsWith('/') || url.startsWith('http')) {
      candidates.push(url);
      if (url.startsWith('/')) candidates.push(url.slice(1));
    } else {
      candidates.push('/' + url);
      candidates.push(url);
    }

    let response = null;
    let successfulUrl = null;
    let lastErr = null;

    for (const testUrl of candidates) {
      try {
        const res = await fetch(testUrl);
        if (res && res.ok) {
          response = res;
          successfulUrl = testUrl;
          break;
        }
      } catch (e) {
        lastErr = e;
      }
    }

    if (!response) {
      console.warn(`[loadSpecificGLBModel] Could not fetch ${rawUrl}:`, lastErr ? lastErr.message : 'HTTP status not OK');
      return null;
    }

    try {
      url = successfulUrl;
      const arrayBuffer = await response.arrayBuffer();

      const header = new DataView(arrayBuffer, 0, 12);
      const magic = header.getUint32(0, true);
      if (magic !== 0x46546C67) throw new Error('Invalid GLB magic');
      const version = header.getUint32(4, true);
      const length = header.getUint32(8, true);

      let offset = 12;
      let jsonChunk = null;
      let binChunk = null;

      while (offset < length) {
        if (offset + 8 > length) break;
        const chunkLength = new DataView(arrayBuffer, offset, 4).getUint32(0, true);
        const chunkType = new DataView(arrayBuffer, offset + 4, 4).getUint32(0, true);
        
        if (chunkType === 0x4E4F534A) { // JSON
          const jsonBytes = new Uint8Array(arrayBuffer, offset + 8, chunkLength);
          const jsonText = new TextDecoder().decode(jsonBytes);
          jsonChunk = JSON.parse(jsonText);
        } else if (chunkType === 0x004E4942) { // BIN
          binChunk = arrayBuffer.slice(offset + 8, offset + 8 + chunkLength);
        }
        offset += 8 + chunkLength;
      }

      if (!jsonChunk || !binChunk) throw new Error('Missing JSON or BIN chunk');

      let allPos = [];
      let allNorm = [];
      let allUV = [];
      let allIdx = [];
      let allJoints = [];
      let allWeights = [];
      let vertexOffset = 0;

      const getAccessorData = (accessorIndex) => {
        try {
          const accessor = jsonChunk.accessors[accessorIndex];
          const bufferView = jsonChunk.bufferViews[accessor.bufferView];
          const byteOffset = (bufferView.byteOffset || 0) + (accessor.byteOffset || 0);
          
          let typedArrayConstructor = Float32Array;
          let elementBytes = 4;
          if (accessor.componentType === 5126) { typedArrayConstructor = Float32Array; elementBytes = 4; }
          else if (accessor.componentType === 5123) { typedArrayConstructor = Uint16Array; elementBytes = 2; }
          else if (accessor.componentType === 5125) { typedArrayConstructor = Uint32Array; elementBytes = 4; }
          else if (accessor.componentType === 5121) { typedArrayConstructor = Uint8Array; elementBytes = 1; }
          else if (accessor.componentType === 5120) { typedArrayConstructor = Int8Array; elementBytes = 1; }
          else if (accessor.componentType === 5122) { typedArrayConstructor = Int16Array; elementBytes = 2; }

          let numComponents = 1;
          if (accessor.type === 'VEC2') numComponents = 2;
          else if (accessor.type === 'VEC3') numComponents = 3;
          else if (accessor.type === 'VEC4') numComponents = 4;
          else if (accessor.type === 'MAT4') numComponents = 16;

          const byteLength = accessor.count * numComponents * elementBytes;
          return new typedArrayConstructor(binChunk, byteOffset, accessor.count * numComponents);
        } catch(e) {
          console.warn("[GLB Parser] Accessor error:", e);
          return null;
        }
      };

      if (jsonChunk.meshes && jsonChunk.meshes.length > 0) {
        jsonChunk.meshes.forEach(mesh => {
          if (mesh.primitives && mesh.primitives.length > 0) {
            mesh.primitives.forEach(prim => {
              const posData = prim.attributes.POSITION !== undefined ? getAccessorData(prim.attributes.POSITION) : null;
              const normData = prim.attributes.NORMAL !== undefined ? getAccessorData(prim.attributes.NORMAL) : null;
              const uvData = prim.attributes.TEXCOORD_0 !== undefined ? getAccessorData(prim.attributes.TEXCOORD_0) : null;
              const indicesData = prim.indices !== undefined ? getAccessorData(prim.indices) : null;

              const jointsData = prim.attributes.JOINTS_0 !== undefined ? getAccessorData(prim.attributes.JOINTS_0) : null;
              const weightsData = prim.attributes.WEIGHTS_0 !== undefined ? getAccessorData(prim.attributes.WEIGHTS_0) : null;

              if (posData) {
                const count = posData.length / 3;
                for (let i = 0; i < posData.length; i++) allPos.push(posData[i]);
                
                if (normData) {
                  for (let i = 0; i < normData.length; i++) allNorm.push(normData[i]);
                } else {
                  for (let i = 0; i < count * 3; i++) allNorm.push(0);
                }

                if (uvData) {
                  for (let i = 0; i < uvData.length; i++) allUV.push(uvData[i]);
                } else {
                  for (let i = 0; i < count * 2; i++) allUV.push(0);
                }

                if (jointsData) {
                  for (let i = 0; i < jointsData.length; i++) allJoints.push(jointsData[i]);
                } else {
                  for (let i = 0; i < count * 4; i++) allJoints.push(0);
                }

                if (weightsData) {
                  for (let i = 0; i < weightsData.length; i++) allWeights.push(weightsData[i]);
                } else {
                  for (let i = 0; i < count * 4; i++) allWeights.push(0);
                }

                if (indicesData) {
                  for (let i = 0; i < indicesData.length; i++) {
                    allIdx.push(indicesData[i] + vertexOffset);
                  }
                } else {
                  for (let i = 0; i < count; i++) {
                    allIdx.push(i + vertexOffset);
                  }
                }

                vertexOffset += count;
              }
            });
          }
        });
      }

      if (allPos.length === 0) throw new Error('No mesh positions found in GLB');

      let jointsNodeIndices = [];
      let inverseBindMatrices = [];
      if (jsonChunk.skins && jsonChunk.skins.length > 0) {
        const skin = jsonChunk.skins[0];
        jointsNodeIndices = skin.joints;
        if (skin.inverseBindMatrices !== undefined) {
          const rawIbm = getAccessorData(skin.inverseBindMatrices);
          if (rawIbm) {
            for (let i = 0; i < rawIbm.length; i += 16) {
              inverseBindMatrices.push(rawIbm.slice(i, i + 16));
            }
          }
        }
      }

      let nodes = [];
      if (jsonChunk.nodes && jsonChunk.nodes.length > 0) {
        jsonChunk.nodes.forEach((node, idx) => {
          nodes.push({
            index: idx,
            name: node.name || `Node_${idx}`,
            parent: -1,
            children: node.children || [],
            translation: node.translation || [0, 0, 0],
            rotation: node.rotation || [0, 0, 0, 1],
            scale: node.scale || [1, 1, 1],
            matrix: node.matrix || null,
            localMatrix: Mat4.create(),
            worldMatrix: Mat4.create()
          });
        });

        nodes.forEach(node => {
          node.children.forEach(childIdx => {
            if (nodes[childIdx]) nodes[childIdx].parent = node.index;
          });
        });
      }

      let animations = [];
      if (jsonChunk.animations && jsonChunk.animations.length > 0) {
        jsonChunk.animations.forEach((anim, animIdx) => {
          let channels = [];
          anim.channels.forEach(chan => {
            const sampler = anim.samplers[chan.sampler];
            if (sampler) {
              const rawTimestamps = getAccessorData(sampler.input);
              const rawValues = getAccessorData(sampler.output);
              if (rawTimestamps && rawValues && rawTimestamps.length > 0) {
                const count = rawTimestamps.length;
                const stride = chan.target.path === 'rotation' ? 4 : 3;

                // Build keyframe list and sort by timestamp ascending to eliminate any out-of-order frames
                const keyframes = [];
                for (let i = 0; i < count; i++) {
                  const val = [];
                  for (let s = 0; s < stride; s++) {
                    val.push(rawValues[i * stride + s]);
                  }
                  keyframes.push({ t: rawTimestamps[i], val });
                }
                keyframes.sort((a, b) => a.t - b.t);

                // If first keyframe starts after 0.001s, prepend a t=0.0 frame copying initial pose for smooth start
                if (keyframes.length > 0 && keyframes[0].t > 0.001) {
                  keyframes.unshift({ t: 0.0, val: [...keyframes[0].val] });
                }

                const finalCount = keyframes.length;
                const sortedTs = new Float32Array(finalCount);
                const sortedVals = new Float32Array(finalCount * stride);
                for (let i = 0; i < finalCount; i++) {
                  sortedTs[i] = keyframes[i].t;
                  for (let s = 0; s < stride; s++) {
                    sortedVals[i * stride + s] = keyframes[i].val[s];
                  }
                }

                channels.push({
                  targetNode: chan.target.node,
                  targetPath: chan.target.path,
                  timestamps: sortedTs,
                  values: sortedVals
                });
              }
            }
          });
          if (channels.length > 0) {
            const maxDuration = Math.max(...channels.map(c => c.timestamps[c.timestamps.length - 1] || 0));
            animations.push({
              name: anim.name || `Anim_${animIdx}`,
              duration: maxDuration,
              channels: channels
            });
          }
        });

        // Fix Erika attack animation: now that channels are sorted, cleanly trim to upright strike (t <= 0.633s)
        // and smoothly loop back to ready attack pose without entering the falling/dead frames
        if (url && url.toLowerCase().includes('erika')) {
          const erikaAttack = animations.find(a => a.name.toLowerCase().includes('attack') && !a.name.toLowerCase().includes('dead'));
          if (erikaAttack) {
            const maxT = 0.633;
            erikaAttack.duration = 0.65;
            erikaAttack.channels.forEach(ch => {
              const ts = ch.timestamps;
              let cutIdx = 0;
              for (let i = 0; i < ts.length; i++) {
                if (ts[i] <= maxT) cutIdx = i;
                else break;
              }
              const stride = ch.targetPath === 'rotation' ? 4 : 3;
              const newTs = Array.from(ts.slice(0, cutIdx + 1));
              const newVals = Array.from(ch.values.slice(0, (cutIdx + 1) * stride));
              // Append smooth loop-back frame at t = 0.65s matching the initial ready strike pose
              newTs.push(0.65);
              for (let k = 0; k < stride; k++) {
                newVals.push(newVals[k]);
              }
              ch.timestamps = new Float32Array(newTs);
              ch.values = new Float32Array(newVals);
            });
          }
        }
      }

      if (allPos.length > 0) {
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        let minZ = Infinity, maxZ = -Infinity;
        for (let i = 0; i < allPos.length; i += 3) {
          const x = allPos[i];
          const y = allPos[i+1];
          const z = allPos[i+2];
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        }
        
        const modelHeight = maxY - minY;
        const targetHeight = 1.6;
        let scaleFactor = 1.0;
        
        if (modelHeight > 0.01) {
          if (modelHeight < 0.2 || modelHeight > 5.0) {
            scaleFactor = targetHeight / modelHeight;
            for (let i = 0; i < allPos.length; i++) {
              allPos[i] *= scaleFactor;
            }
            minY *= scaleFactor;
            maxY *= scaleFactor;

            if (nodes) {
              nodes.forEach(node => {
                node.translation[0] *= scaleFactor;
                node.translation[1] *= scaleFactor;
                node.translation[2] *= scaleFactor;
              });
            }
            if (inverseBindMatrices) {
              inverseBindMatrices.forEach(ibm => {
                ibm[12] /= scaleFactor;
                ibm[13] /= scaleFactor;
                ibm[14] /= scaleFactor;
              });
            }
          }
          
          if (Math.abs(minY) > 0.05) {
            const shiftY = -minY;
            for (let i = 1; i < allPos.length; i += 3) {
              allPos[i] += shiftY;
            }
            if (nodes) {
              nodes.forEach(node => {
                if (node.parent === -1) {
                  node.translation[1] += shiftY;
                }
              });
            }
          }
        }
      }

      const barys = [];
      for (let i = 0; i < allPos.length / 3; i++) {
        barys.push(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0);
      }

      let characterTexture = null;
      if (jsonChunk.images && jsonChunk.images.length > 0 && binChunk) {
        // Resolve the authentic baseColorTexture image index rather than blindly picking index 0 (which was specular/normal map!)
        let baseColorImgIdx = -1;
        if (jsonChunk.materials && jsonChunk.materials.length > 0) {
          for (const mat of jsonChunk.materials) {
            if (mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorTexture) {
              const texIdx = mat.pbrMetallicRoughness.baseColorTexture.index;
              if (jsonChunk.textures && jsonChunk.textures[texIdx] && jsonChunk.textures[texIdx].source !== undefined) {
                baseColorImgIdx = jsonChunk.textures[texIdx].source;
                break;
              }
            }
          }
        }
        if (baseColorImgIdx < 0 || baseColorImgIdx >= jsonChunk.images.length) {
          baseColorImgIdx = 0;
        }

        await new Promise((resolve) => {
          try {
            const imgDef = jsonChunk.images[baseColorImgIdx];
            if (imgDef.bufferView !== undefined) {
              const bv = jsonChunk.bufferViews[imgDef.bufferView];
              const bOffset = (bv.byteOffset || 0);
              const bLength = bv.byteLength;
              const imgSlice = binChunk.slice(bOffset, bOffset + bLength);
              const mime = imgDef.mimeType || 'image/png';
              const blob = new Blob([imgSlice], { type: mime });
              const imgUrl = URL.createObjectURL(blob);
              const img = new Image();
              img.onload = () => {
                const gl = this.gl;
                const tex = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, tex);
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); // GLTF UV coordinate convention
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
                gl.generateMipmap(gl.TEXTURE_2D);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
                characterTexture = tex;
                resolve();
              };
              img.onerror = () => { resolve(); };
              img.src = imgUrl;
            } else {
              resolve();
            }
          } catch (e) {
            resolve();
          }
        });
      }

      const meshData = {
        name: url.includes('monster') ? "Monster_GLB" : "Soldier_GLB",
        positions: allPos,
        normals: allNorm,
        uvs: allUV,
        barys: barys,
        indices: allIdx
      };

      const mesh = this.buildMeshBuffer(meshData, true);
      if (characterTexture) {
        mesh.texture = characterTexture;
      }

      return {
        soldierMesh: mesh,
        soldierSkeletonData: {
          nodes: nodes,
          animations: animations,
          jointsNodeIndices: jointsNodeIndices,
          inverseBindMatrices: inverseBindMatrices,
          originalPos: Float32Array.from(allPos),
          originalNorm: Float32Array.from(allNorm),
          joints: Uint16Array.from(allJoints),
          weights: Float32Array.from(allWeights)
        },
        characterTexture: characterTexture
      };
    } catch(err) {
      console.warn("[loadSpecificGLBModel] Failed:", err);
      return null;
    }
  }

  async loadSoldierGLB(customUrl = '/assets/models/character2/monster.glb') {
    const rawUrl = customUrl || '/assets/models/character2/monster.glb';
    const normUrl = rawUrl.startsWith('/') || rawUrl.startsWith('http') ? rawUrl : '/' + rawUrl;
    const cleanUrl = rawUrl.replace(/^\//, '');
    const url = normUrl;

    try {
      this.currentGlbModel = url;

      let loaded = (this.mobaHeroModels && (this.mobaHeroModels[url] || this.mobaHeroModels[cleanUrl])) || null;
      if (!loaded) {
        loaded = await this.loadSpecificGLBModel(url);
      }
      if (!loaded && cleanUrl !== url) {
        loaded = await this.loadSpecificGLBModel(cleanUrl);
      }

      if (loaded) {
        this.skinnedPosArray = null;
        this.skinnedNormArray = null;

        this.soldierMesh = loaded.soldierMesh;
        this.soldierSkeletonData = loaded.soldierSkeletonData;
        this.characterTexture = loaded.characterTexture;
        this.characterMesh = this.soldierMesh;
        this.monsterMesh = this.soldierMesh;

        const animNames = (this.soldierSkeletonData && this.soldierSkeletonData.animations)
          ? this.soldierSkeletonData.animations.map(a => a.name).join(', ')
          : 'none';
        console.log(`[GLB Loader Delegated] Successfully loaded ${url}. Animations:`, animNames);
        return;
      }

      console.warn(`[loadSoldierGLB] Could not load model: ${url}`);
      return;
    } catch(err) {
      console.warn(`[loadSoldierGLB] Error loading ${url}:`, err);
      return;
    }
  }

  async preloadAllMobaHeroes() {
    if (this._mobaHeroesPreloaded) return;
    this._mobaHeroesPreloaded = true;
    this.log("⏳ Preloading 3D Combat Hero models...", "info");
    const urls = [
      '/assets/models/moba-characters/arissa.glb',
      '/assets/models/moba-characters/bot.glb',
      '/assets/models/moba-characters/erika.glb',
      '/assets/models/moba-characters/monster.glb',
      '/assets/models/moba-characters/skeletonz.glb',
      '/assets/models/moba-characters/woman-mobile.glb'
    ];
    this.mobaHeroModels = this.mobaHeroModels || {};
    
    for (const heroUrl of urls) {
      try {
        const model = await this.loadSpecificGLBModel(heroUrl);
        if (model) {
          this.mobaHeroModels[heroUrl] = model;
          this.mobaHeroModels[heroUrl.replace(/^\//, '')] = model;
        }
      } catch (err) {
        console.warn(`[Hero Preload] Could not load ${heroUrl}:`, err);
      }
    }

    this.log("✅ All 3D Combat Hero models loaded successfully into the carousel system!", "success");
    await this.loadTowerGLB();
    await this.loadTronMesh();
    this.initSacredGeometryMeshes();
  }


  async loadTowerGLB(customUrl = '/assets/models/towers/tower.glb') {
    if (this.mobaTowerMesh) return this.mobaTowerMesh;
    const urls = ['/assets/models/towers/tower.glb', 'assets/models/towers/tower.glb', customUrl, '/towers/tower.glb', 'towers/tower.glb'];
    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const arrayBuffer = await res.arrayBuffer();
        const jsonLen = new DataView(arrayBuffer, 12, 4).getUint32(0, true);
        const jsonText = new TextDecoder().decode(new Uint8Array(arrayBuffer, 20, jsonLen));
        const jsonChunk = JSON.parse(jsonText);
        const binChunk = arrayBuffer.slice(20 + jsonLen + 8);

        const getAccessorData = (index, type = Float32Array) => {
          if (index === undefined || !jsonChunk.accessors || !jsonChunk.accessors[index]) return new type(0);
          const accessor = jsonChunk.accessors[index];
          const bufferView = jsonChunk.bufferViews[accessor.bufferView];
          const byteOffset = (bufferView ? (bufferView.byteOffset || 0) : 0) + (accessor.byteOffset || 0);
          const count = accessor.count * (accessor.type === "VEC3" ? 3 : accessor.type === "VEC2" ? 2 : 1);
          return new type(binChunk, byteOffset, count);
        };

        // Locate mesh node in glTF structure
        let meshNode = null;
        if (Array.isArray(jsonChunk.nodes)) {
          meshNode = jsonChunk.nodes.find(n => n.mesh !== undefined) || jsonChunk.nodes[0];
        }
        const q = (meshNode && meshNode.rotation) || [0, 0, 0, 1];
        const t = (meshNode && meshNode.translation) || [0, 0, 0];
        const s = (meshNode && meshNode.scale) || [1, 1, 1];

        const rotateVec = (v, quat) => {
          const qx = quat[0], qy = quat[1], qz = quat[2], qw = quat[3];
          const vx = v[0], vy = v[1], vz = v[2];
          const tx = 2 * (qy * vz - qz * vy);
          const ty = 2 * (qz * vx - qx * vz);
          const tz = 2 * (qx * vy - qy * tx);
          return [
            vx + qw * tx + (qy * tz - qz * ty),
            vy + qw * ty + (qz * tx - qx * tz),
            vz + qw * tz + (qx * ty - qy * tx)
          ];
        };

        const primitives = (jsonChunk.meshes && jsonChunk.meshes[0] && jsonChunk.meshes[0].primitives) || [];
        const allPositions = [];
        const allNormals = [];
        const allUvs = [];
        const allIndices = [];
        let vertexOffset = 0;

        for (const prim of primitives) {
          if (prim.attributes.POSITION === undefined) continue;
          const rawPos = getAccessorData(prim.attributes.POSITION, Float32Array);
          const rawNorm = prim.attributes.NORMAL !== undefined ? getAccessorData(prim.attributes.NORMAL, Float32Array) : null;
          const rawUv = prim.attributes.TEXCOORD_0 !== undefined ? getAccessorData(prim.attributes.TEXCOORD_0, Float32Array) : null;
          const numVerts = rawPos.length / 3;

          for (let i = 0; i < rawPos.length; i += 3) {
            const v = [rawPos[i] * s[0], rawPos[i+1] * s[1], rawPos[i+2] * s[2]];
            const rv = rotateVec(v, q);
            allPositions.push(rv[0] + t[0], rv[1] + t[1], rv[2] + t[2]);

            if (rawNorm) {
              const nv = [rawNorm[i], rawNorm[i+1], rawNorm[i+2]];
              const rnv = rotateVec(nv, q);
              allNormals.push(rnv[0], rnv[1], rnv[2]);
            } else {
              allNormals.push(0, 1, 0);
            }
          }

          if (rawUv) {
            for (let i = 0; i < rawUv.length; i++) allUvs.push(rawUv[i]);
          } else {
            for (let i = 0; i < numVerts * 2; i++) allUvs.push(0);
          }

          if (prim.indices !== undefined) {
            const idx = getAccessorData(prim.indices, Uint16Array);
            for (let j = 0; j < idx.length; j++) {
              allIndices.push(idx[j] + vertexOffset);
            }
          } else {
            for (let j = 0; j < numVerts; j++) {
              allIndices.push(vertexOffset + j);
            }
          }

          vertexOffset += numVerts;
        }

        // Compute model dimensions and ensure tower is standing vertically upright
        let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
        for (let i = 0; i < allPositions.length; i += 3) {
          const x = allPositions[i], y = allPositions[i+1], z = allPositions[i+2];
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
        }

        let spanX = maxX - minX;
        let spanY = maxY - minY;
        let spanZ = maxZ - minZ;

        // Auto-correct if tower was exported lying flat on the floor (wrong by 90 degrees)
        if (spanZ > spanY && spanZ >= spanX * 0.95) {
          // Lying horizontally along Z-axis: rotate 90 degrees around X to stand upright along Y
          for (let i = 0; i < allPositions.length; i += 3) {
            const y = allPositions[i+1], z = allPositions[i+2];
            allPositions[i+1] = z;
            allPositions[i+2] = -y;
            const ny = allNormals[i+1], nz = allNormals[i+2];
            allNormals[i+1] = nz;
            allNormals[i+2] = -ny;
          }
        } else if (spanX > spanY && spanX >= spanZ * 0.95) {
          // Lying horizontally along X-axis: rotate 90 degrees around Z to stand upright along Y
          for (let i = 0; i < allPositions.length; i += 3) {
            const x = allPositions[i], y = allPositions[i+1];
            allPositions[i] = y;
            allPositions[i+1] = -x;
            const nx = allNormals[i], ny = allNormals[i+1];
            allNormals[i] = ny;
            allNormals[i+1] = -nx;
          }
        }

        // Recompute bounds after orientation fix
        minX = 1e9; maxX = -1e9; minY = 1e9; maxY = -1e9; minZ = 1e9; maxZ = -1e9;
        for (let i = 0; i < allPositions.length; i += 3) {
          const x = allPositions[i], y = allPositions[i+1], z = allPositions[i+2];
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
        }

        // Verify if tower is upside down (a fortress base is wider than its apex pinnacle)
        let baseRadiusSum = 0, baseCount = 0;
        let topRadiusSum = 0, topCount = 0;
        const thresholdY = (maxY - minY) * 0.25;
        for (let i = 0; i < allPositions.length; i += 3) {
          const x = allPositions[i], y = allPositions[i+1], z = allPositions[i+2];
          const r = Math.hypot(x, z);
          if (y < minY + thresholdY) {
            baseRadiusSum += r; baseCount++;
          } else if (y > maxY - thresholdY) {
            topRadiusSum += r; topCount++;
          }
        }
        const avgBaseR = baseCount > 0 ? baseRadiusSum / baseCount : 1;
        const avgTopR = topCount > 0 ? topRadiusSum / topCount : 1;
        if (avgTopR > avgBaseR * 1.6) {
          // Flip upside down tower so base is at ground level
          for (let i = 0; i < allPositions.length; i += 3) {
            allPositions[i+1] = maxY - (allPositions[i+1] - minY);
            allNormals[i+1] = -allNormals[i+1];
          }
          minY = 1e9; maxY = -1e9;
          for (let i = 1; i < allPositions.length; i += 3) {
            minY = Math.min(minY, allPositions[i]);
            maxY = Math.max(maxY, allPositions[i]);
          }
        }

        // Center horizontally and seat base flat at ground level Y = 0.0
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;
        const by = minY;
        const positions = new Float32Array(allPositions.length);
        const normals = new Float32Array(allNormals.length);
        const uvs = new Float32Array(allUvs.length);

        for (let i = 0; i < allPositions.length; i += 3) {
          positions[i] = allPositions[i] - cx;
          positions[i+1] = allPositions[i+1] - by;
          positions[i+2] = allPositions[i+2] - cz;

          normals[i] = allNormals[i];
          normals[i+1] = allNormals[i+1];
          normals[i+2] = allNormals[i+2];
        }

        for (let i = 0; i < allUvs.length; i++) {
          uvs[i] = allUvs[i];
        }

        const barys = [];
        for (let i = 0; i < positions.length / 3; i++) {
          barys.push(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0);
        }

        let towerTexture = null;
        if (jsonChunk.images && jsonChunk.images.length > 0 && binChunk) {
          await new Promise(resImg => {
            try {
              const imgDef = jsonChunk.images[1] || jsonChunk.images[0];
              if (imgDef && imgDef.bufferView !== undefined) {
                const bv = jsonChunk.bufferViews[imgDef.bufferView];
                const bOffset = bv.byteOffset || 0;
                const bLen = bv.byteLength;
                const slice = binChunk.slice(bOffset, bOffset + bLen);
                const blob = new Blob([slice], { type: imgDef.mimeType || 'image/png' });
                const blobUrl = URL.createObjectURL(blob);
                const img = new Image();
                img.onload = () => {
                  const gl = this.gl;
                  const tex = gl.createTexture();
                  gl.bindTexture(gl.TEXTURE_2D, tex);
                  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
                  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
                  gl.generateMipmap(gl.TEXTURE_2D);
                  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
                  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
                  towerTexture = tex;
                  resImg();
                };
                img.onerror = () => resImg();
                img.src = blobUrl;
              } else {
                resImg();
              }
            } catch(e) { resImg(); }
          });
        }

        const meshData = {
          positions,
          normals,
          uvs,
          barys,
          indices: allIndices
        };

        const mesh = this.buildMeshBuffer(meshData);
        mesh.height = maxY - by;
        if (towerTexture) mesh.texture = towerTexture;
        this.mobaTowerMesh = mesh;
        this.log("🏰 3D GLB Tower Model loaded and perfectly aligned upright from " + url, "success");
        return mesh;
      } catch (err) {
        console.warn(`[loadTowerGLB] Failed to load from ${url}:`, err);
      }
    }
    return null;
  }

  async loadTronMesh() {
    if (this.mobaTronMesh) return this.mobaTronMesh;
    try {
      const res = await fetch('/assets/models/tron/tron.obj');
      if (!res.ok) throw new Error("Fetch failed");
      const text = await res.text();
      const rawData = this.parseOBJ(text);
      const mesh = this.buildMeshBuffer(rawData);
      this.mobaTronMesh = mesh;
      this.log("🏢 Tron OBJ model loaded successfully from assets/models/tron/tron.obj!", "success");
      return mesh;
    } catch(e) {
      console.warn("Failed to load Tron OBJ model, using high-quality procedural sphere:", e);
    }
    return null;
  }

  async loadGunGLB(customUrl = '/assets/models/guns/AK-47/gun.glb') {
    if (this.gunMesh) return this.gunMesh;
    const rawUrl = customUrl || '/assets/models/guns/AK-47/gun.glb';
    const normUrl = rawUrl.startsWith('/') || rawUrl.startsWith('http') ? rawUrl : '/' + rawUrl;
    const cleanUrl = rawUrl.replace(/^\//, '');
    const urls = Array.from(new Set([normUrl, cleanUrl, '/assets/models/guns/AK-47/gun.glb', 'assets/models/guns/AK-47/gun.glb']));

    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const arrayBuffer = await res.arrayBuffer();
        const dv = new DataView(arrayBuffer);
        if (dv.getUint32(0, true) !== 0x46546C67) continue; // 'glTF'

        const jsonLen = dv.getUint32(12, true);
        const jsonText = new TextDecoder().decode(new Uint8Array(arrayBuffer, 20, jsonLen));
        const jsonChunk = JSON.parse(jsonText);

        let binChunk = null;
        const binChunkStart = 20 + jsonLen;
        if (binChunkStart + 8 <= arrayBuffer.byteLength) {
          const binLen = dv.getUint32(binChunkStart, true);
          binChunk = arrayBuffer.slice(binChunkStart + 8, binChunkStart + 8 + binLen);
        }
        if (!binChunk) continue;

        const readAccessor = (accIndex) => {
          if (accIndex === undefined || !jsonChunk.accessors || !jsonChunk.accessors[accIndex]) return null;
          const acc = jsonChunk.accessors[accIndex];
          const bv = jsonChunk.bufferViews[acc.bufferView];
          const baseOffset = (bv ? (bv.byteOffset || 0) : 0) + (acc.byteOffset || 0);
          const compCount = acc.type === 'VEC4' ? 4 : (acc.type === 'VEC3' ? 3 : (acc.type === 'VEC2' ? 2 : 1));
          let TypedArr = Float32Array;
          let elemBytes = 4;
          if (acc.componentType === 5120) { TypedArr = Int8Array; elemBytes = 1; }
          else if (acc.componentType === 5121) { TypedArr = Uint8Array; elemBytes = 1; }
          else if (acc.componentType === 5122) { TypedArr = Int16Array; elemBytes = 2; }
          else if (acc.componentType === 5123) { TypedArr = Uint16Array; elemBytes = 2; }
          else if (acc.componentType === 5125) { TypedArr = Uint32Array; elemBytes = 4; }

          const stride = (bv && bv.byteStride) ? bv.byteStride : compCount * elemBytes;
          if (stride === compCount * elemBytes) {
            return new TypedArr(binChunk, baseOffset, acc.count * compCount);
          }
          const out = new TypedArr(acc.count * compCount);
          const srcView = new DataView(binChunk);
          for (let i = 0; i < acc.count; i++) {
            const rowOff = baseOffset + i * stride;
            for (let c = 0; c < compCount; c++) {
              const p = rowOff + c * elemBytes;
              if (TypedArr === Float32Array) out[i * compCount + c] = srcView.getFloat32(p, true);
              else if (TypedArr === Uint16Array) out[i * compCount + c] = srcView.getUint16(p, true);
              else if (TypedArr === Uint32Array) out[i * compCount + c] = srcView.getUint32(p, true);
              else if (TypedArr === Uint8Array) out[i * compCount + c] = srcView.getUint8(p);
            }
          }
          return out;
        };

        const mulMat4 = (a, b) => {
          const out = new Float32Array(16);
          for (let c = 0; c < 4; c++) {
            const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
            out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
            out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
            out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
            out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
          }
          return out;
        };

        const nodeLocalMat = (node) => {
          if (node.matrix && node.matrix.length === 16) return new Float32Array(node.matrix);
          const t = node.translation || [0, 0, 0];
          const r = node.rotation || [0, 0, 0, 1];
          const s = node.scale || [1, 1, 1];
          const x = r[0], y = r[1], z = r[2], w = r[3];
          const x2 = x + x, y2 = y + y, z2 = z + z;
          const xx = x * x2, xy = x * y2, xz = x * z2;
          const yy = y * y2, yz = y * z2, zz = z * z2;
          const wx = w * x2, wy = w * y2, wz = w * z2;
          const out = new Float32Array(16);
          out[0] = (1 - (yy + zz)) * s[0];
          out[1] = (xy + wz) * s[0];
          out[2] = (xz - wy) * s[0];
          out[3] = 0;
          out[4] = (xy - wz) * s[1];
          out[5] = (1 - (xx + zz)) * s[1];
          out[6] = (yz + wx) * s[1];
          out[7] = 0;
          out[8] = (xz + wy) * s[2];
          out[9] = (yz - wx) * s[2];
          out[10] = (1 - (xx + yy)) * s[2];
          out[11] = 0;
          out[12] = t[0];
          out[13] = t[1];
          out[14] = t[2];
          out[15] = 1;
          return out;
        };

        const nodes = jsonChunk.nodes || [];
        const sceneIdx = jsonChunk.scene !== undefined ? jsonChunk.scene : 0;
        let rootNodes = [];
        if (jsonChunk.scenes && jsonChunk.scenes[sceneIdx] && jsonChunk.scenes[sceneIdx].nodes) {
          rootNodes = jsonChunk.scenes[sceneIdx].nodes;
        } else {
          const childSet = new Set();
          nodes.forEach(n => (n.children || []).forEach(c => childSet.add(c)));
          rootNodes = nodes.map((_, i) => i).filter(i => !childSet.has(i));
        }

        const allPositions = [];
        const allNormals = [];
        const allUvs = [];
        const allIndices = [];
        let vertexOffset = 0;

        const identity = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);

        const visitNode = (nodeIdx, parentMat) => {
          const node = nodes[nodeIdx];
          if (!node) return;
          const worldMat = mulMat4(parentMat, nodeLocalMat(node));

          // Inverse transpose 3x3 for accurate vertex normals even with non-uniform scale
          const a00 = worldMat[0], a01 = worldMat[4], a02 = worldMat[8];
          const a10 = worldMat[1], a11 = worldMat[5], a12 = worldMat[9];
          const a20 = worldMat[2], a21 = worldMat[6], a22 = worldMat[10];
          const c00 = a11 * a22 - a12 * a21;
          const c01 = -(a10 * a22 - a12 * a20);
          const c02 = a10 * a21 - a11 * a20;
          const c10 = -(a01 * a22 - a02 * a21);
          const c11 = a00 * a22 - a02 * a20;
          const c12 = -(a00 * a21 - a01 * a20);
          const c20 = a01 * a12 - a02 * a11;
          const c21 = -(a00 * a12 - a02 * a10);
          const c22 = a00 * a11 - a01 * a10;

          if (node.mesh !== undefined && jsonChunk.meshes && jsonChunk.meshes[node.mesh]) {
            const prims = jsonChunk.meshes[node.mesh].primitives || [];
            for (const prim of prims) {
              if (prim.attributes.POSITION === undefined) continue;
              const rawPos = readAccessor(prim.attributes.POSITION);
              const rawNorm = prim.attributes.NORMAL !== undefined ? readAccessor(prim.attributes.NORMAL) : null;
              const rawUv = prim.attributes.TEXCOORD_0 !== undefined ? readAccessor(prim.attributes.TEXCOORD_0) : null;
              const numVerts = rawPos.length / 3;

              for (let i = 0; i < numVerts; i++) {
                const vx = rawPos[i * 3], vy = rawPos[i * 3 + 1], vz = rawPos[i * 3 + 2];
                const px = worldMat[0] * vx + worldMat[4] * vy + worldMat[8] * vz + worldMat[12];
                const py = worldMat[1] * vx + worldMat[5] * vy + worldMat[9] * vz + worldMat[13];
                const pz = worldMat[2] * vx + worldMat[6] * vy + worldMat[10] * vz + worldMat[14];
                allPositions.push(px, py, pz);

                if (rawNorm) {
                  const nx = rawNorm[i * 3], ny = rawNorm[i * 3 + 1], nz = rawNorm[i * 3 + 2];
                  const tx = c00 * nx + c01 * ny + c02 * nz;
                  const ty = c10 * nx + c11 * ny + c12 * nz;
                  const tz = c20 * nx + c21 * ny + c22 * nz;
                  const nLen = Math.hypot(tx, ty, tz) || 1;
                  allNormals.push(tx / nLen, ty / nLen, tz / nLen);
                } else {
                  allNormals.push(0, 1, 0);
                }

                if (rawUv) {
                  allUvs.push(rawUv[i * 2], rawUv[i * 2 + 1]);
                } else {
                  allUvs.push(0, 0);
                }
              }

              if (prim.indices !== undefined) {
                const idx = readAccessor(prim.indices);
                for (let j = 0; j < idx.length; j++) {
                  allIndices.push(idx[j] + vertexOffset);
                }
              } else {
                for (let j = 0; j < numVerts; j++) {
                  allIndices.push(vertexOffset + j);
                }
              }
              vertexOffset += numVerts;
            }
          }

          if (node.children) {
            for (const cIdx of node.children) visitNode(cIdx, worldMat);
          }
        };

        for (const rIdx of rootNodes) {
          visitNode(rIdx, identity);
        }

        if (allPositions.length === 0) continue;

        let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
        for (let i = 0; i < allPositions.length; i += 3) {
          const x = allPositions[i], y = allPositions[i + 1], z = allPositions[i + 2];
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        }

        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        const cz = (minZ + maxZ) * 0.5;
        const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ) || 1.0;
        const targetLength = 0.78;
        const normScale = targetLength / maxSpan;

        const positions = new Float32Array(allPositions.length);
        for (let i = 0; i < allPositions.length; i += 3) {
          positions[i] = (allPositions[i] - cx) * normScale;
          positions[i + 1] = (allPositions[i + 1] - cy) * normScale;
          positions[i + 2] = (allPositions[i + 2] - cz) * normScale;
        }

        const normals = new Float32Array(allNormals);
        const uvs = new Float32Array(allUvs);
        const barys = new Float32Array(positions.length);
        for (let i = 0; i < positions.length / 3; i++) {
          barys[i * 3 + (i % 3)] = 1.0;
        }

        let gunTexture = null;
        if (jsonChunk.images && jsonChunk.images.length > 0) {
          await new Promise(resImg => {
            try {
              const imgDef = jsonChunk.images[0];
              if (imgDef && imgDef.bufferView !== undefined) {
                const bv = jsonChunk.bufferViews[imgDef.bufferView];
                const bOffset = bv.byteOffset || 0;
                const bLen = bv.byteLength;
                const slice = binChunk.slice(bOffset, bOffset + bLen);
                const blob = new Blob([slice], { type: imgDef.mimeType || 'image/png' });
                const blobUrl = URL.createObjectURL(blob);
                const img = new Image();
                img.onload = () => {
                  const gl = this.gl;
                  const tex = gl.createTexture();
                  gl.bindTexture(gl.TEXTURE_2D, tex);
                  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
                  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
                  gl.generateMipmap(gl.TEXTURE_2D);
                  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
                  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
                  gunTexture = tex;
                  URL.revokeObjectURL(blobUrl);
                  resImg();
                };
                img.onerror = () => {
                  URL.revokeObjectURL(blobUrl);
                  resImg();
                };
                img.src = blobUrl;
              } else {
                resImg();
              }
            } catch (e) {
              resImg();
            }
          });
        }

        const mesh = this.buildMeshBuffer({
          name: 'AK-47_GLB',
          positions,
          normals,
          uvs,
          barys,
          indices: allIndices
        });
        if (gunTexture) mesh.texture = gunTexture;
        this.gunMesh = mesh;
        this.log(`🔫 AK-47 GLB weapon loaded (${positions.length / 3} vertices, ${allIndices.length / 3} tris) from ${url}`, "success");
        return mesh;
      } catch (err) {
        console.warn(`[loadGunGLB] Failed loading ${url}:`, err);
      }
    }
    return null;
  }

}

export function registerGLBLoader(EngineApp) {
  for (const key of Object.getOwnPropertyNames(GLBLoaderExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(GLBLoaderExtension.prototype, key)
      );
    }
  }
}
