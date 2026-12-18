/** glTF 2.0 / GLB Binary Mesh & Skeletal Animation Loader (engine core, game-agnostic) */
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

  /**
   * Maps a running clock to a time inside the chosen clip.
   * 'dead' clips freeze on their last frame; everything else loops.
   * Games can override this (e.g. to clamp a clip) on their own Engine subclass.
   */
  resolveAnimationTime(anim, animTime, preferredAnim) {
    const duration = anim.duration;
    if (preferredAnim === 'dead') {
      return Math.min(animTime, (duration && duration > 0.05) ? (duration - 0.03) : (duration || 0));
    }
    return (duration && duration > 0) ? (animTime % duration) : 0;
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
    const time = this.resolveAnimationTime(anim, animTime, preferredAnim);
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

        if (typeof this.onGLBAnimationsParsed === 'function') this.onGLBAnimationsParsed(url, animations);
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
        name: (url.split('/').pop() || 'GLB').replace(/\.glb$/i, '') + '_GLB',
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

}

export function registerGLBLoader(Target) {
  for (const key of Object.getOwnPropertyNames(GLBLoaderExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(Target.prototype, key, Object.getOwnPropertyDescriptor(GLBLoaderExtension.prototype, key));
    }
  }
}
