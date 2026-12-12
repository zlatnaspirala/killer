/** Wavefront OBJ Mesh Parser & Serializer */

export function parseOBJ(objText) {
  const lines = objText.split('\n');
  const rawPositions = [];
  const rawNormals = [];
  const rawUVs = [];
  
  const parsedPositions = [];
  const parsedNormals = [];
  const parsedUVs = [];
  const indices = [];
  
  const uniqueVerts = {};
  let nextIndex = 0;
  
  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const type = parts[0];
    if (type === 'v') {
      rawPositions.push([parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]);
    } else if (type === 'vn') {
      rawNormals.push([parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]);
    } else if (type === 'vt') {
      rawUVs.push([parseFloat(parts[1]), parseFloat(parts[2])]);
    } else if (type === 'f') {
      const faceVerts = [];
      for (let i = 1; i < parts.length; i++) {
        const subparts = parts[i].split('/');
        const vIdx = parseInt(subparts[0], 10) - 1;
        const vtIdx = subparts[1] ? parseInt(subparts[1], 10) - 1 : -1;
        const vnIdx = subparts[2] ? parseInt(subparts[2], 10) - 1 : -1;
        faceVerts.push({ vIdx, vtIdx, vnIdx });
      }
      
      const tris = [];
      if (faceVerts.length === 3) {
        tris.push(faceVerts[0], faceVerts[1], faceVerts[2]);
      } else if (faceVerts.length === 4) {
        tris.push(faceVerts[0], faceVerts[1], faceVerts[2]);
        tris.push(faceVerts[0], faceVerts[2], faceVerts[3]);
      }
      
      for (const fv of tris) {
        const key = `${fv.vIdx}_${fv.vtIdx}_${fv.vnIdx}`;
        if (uniqueVerts[key] !== undefined) {
          indices.push(uniqueVerts[key]);
        } else {
          uniqueVerts[key] = nextIndex;
          indices.push(nextIndex);
          
          const pos = rawPositions[fv.vIdx] || [0,0,0];
          parsedPositions.push(pos[0], pos[1], pos[2]);
          
          const norm = rawNormals[fv.vnIdx] || [0,0,1];
          parsedNormals.push(norm[0], norm[1], norm[2]);
          
          const uv = rawUVs[fv.vtIdx] || [0,0];
          parsedUVs.push(uv[0], uv[1]);
          
          nextIndex++;
        }
      }
    }
  }
  
  const barys = [];
  for (let i = 0; i < parsedPositions.length / 3; i++) {
    const b = i % 3;
    if (b === 0) barys.push(1, 0, 0);
    else if (b === 1) barys.push(0, 1, 0);
    else barys.push(0, 0, 1);
  }
  
  return {
    positions: parsedPositions,
    normals: parsedNormals,
    uvs: parsedUVs,
    barys: barys,
    indices: indices
  };
}
