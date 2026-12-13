/** Procedural 3D Primitive Mesh Generators */
// Procedural Geometry Generators (Generated once on initialization)
export function createTorus(rTube = 0.28, rTorus = 1.1, segU = 96, segV = 48) {
  const positions = [], normals = [], uvs = [], barys = [], indices = [];
  for (let i = 0; i <= segU; i++) {
    const u = (i / segU) * Math.PI * 2;
    let cu = Math.cos(u);
    let su = Math.sin(u);
    // Numerical quadrant clamping to ensure 100% perfect mathematical symmetry
    if (i === 0 || i === segU) { cu = 1.0; su = 0.0; }
    else if (i === segU / 4) { cu = 0.0; su = 1.0; }
    else if (i === segU / 2) { cu = -1.0; su = 0.0; }
    else if (i === (3 * segU) / 4) { cu = 0.0; su = -1.0; }

    for (let j = 0; j <= segV; j++) {
      const v = (j / segV) * Math.PI * 2;
      let cv = Math.cos(v);
      let sv = Math.sin(v);
      if (j === 0 || j === segV) { cv = 1.0; sv = 0.0; }
      else if (j === segV / 4) { cv = 0.0; sv = 1.0; }
      else if (j === segV / 2) { cv = -1.0; sv = 0.0; }
      else if (j === (3 * segV) / 4) { cv = 0.0; sv = -1.0; }

      const rad = rTorus + rTube * cv;
      // Lie horizontally in X-Y plane; height/thickness along Z
      positions.push(rad * cu, rad * su, rTube * sv);
      normals.push(cv * cu, cv * su, sv);
      uvs.push(i / segU, j / segV);
      barys.push(j % 3 === 0 ? 1 : 0, j % 3 === 1 ? 1 : 0, j % 3 === 2 ? 1 : 0);
    }
  }
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * (segV + 1) + j;
      const b = (i + 1) * (segV + 1) + j;
      const c = (i + 1) * (segV + 1) + (j + 1);
      const d = i * (segV + 1) + (j + 1);
      // Correct CCW outward winding matching outward normal
      indices.push(a, c, b, a, d, c);
    }
  }
  return { name: "Torus", positions, normals, uvs, barys, indices };
}

export function createTrefoilKnot(slices = 120, stacks = 20, radius = 0.28) {
  const positions = [], normals = [], uvs = [], barys = [], indices = [];
  const evaluateTrefoil = (t) => {
    const phi = t * Math.PI * 2;
    const r = 0.8 + 0.4 * Math.cos(3 * phi);
    return [r * Math.cos(2 * phi), 0.6 * Math.sin(3 * phi), r * Math.sin(2 * phi)];
  };

  for (let i = 0; i <= slices; i++) {
    const t = i / slices;
    const p = evaluateTrefoil(t);
    const pNext = evaluateTrefoil(t + 0.001);
    const T = [pNext[0]-p[0], pNext[1]-p[1], pNext[2]-p[2]];
    const tLen = Math.hypot(...T) || 1;
    T[0]/=tLen; T[1]/=tLen; T[2]/=tLen;

    const N = [-T[2], 0, T[0]];
    const nLen = Math.hypot(...N) || 1;
    N[0]/=nLen; N[1]/=nLen; N[2]/=nLen;
    const B = [T[1]*N[2]-T[2]*N[1], T[2]*N[0]-T[0]*N[2], T[0]*N[1]-T[1]*N[0]];

    for (let j = 0; j <= stacks; j++) {
      const theta = (j / stacks) * Math.PI * 2;
      const cosT = Math.cos(theta), sinT = Math.sin(theta);
      const norm = [N[0]*cosT + B[0]*sinT, N[1]*cosT + B[1]*sinT, N[2]*cosT + B[2]*sinT];
      positions.push(p[0] + radius * norm[0], p[1] + radius * norm[1], p[2] + radius * norm[2]);
      normals.push(norm[0], norm[1], norm[2]);
      uvs.push(t, j / stacks);
      barys.push(j % 3 === 0 ? 1 : 0, j % 3 === 1 ? 1 : 0, j % 3 === 2 ? 1 : 0);
    }
  }

  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < stacks; j++) {
      const a = i * (stacks + 1) + j;
      const b = (i + 1) * (stacks + 1) + j;
      const c = (i + 1) * (stacks + 1) + (j + 1);
      const d = i * (stacks + 1) + (j + 1);
      indices.push(a, b, c, a, c, d);
    }
  }
  return { name: "TrefoilKnot", positions, normals, uvs, barys, indices };
}

export function createCube(size = 1.0) {
  const s = size * 0.5;
  const rawPos = [
    -s,-s, s,  s,-s, s,  s, s, s, -s, s, s,
     s,-s,-s, -s,-s,-s, -s, s,-s,  s, s,-s,
    -s, s, s,  s, s, s,  s, s,-s, -s, s,-s,
    -s,-s,-s,  s,-s,-s,  s,-s, s, -s,-s, s,
     s,-s, s,  s,-s,-s,  s, s,-s,  s, s, s,
    -s,-s,-s, -s,-s, s, -s, s, s, -s, s,-s
  ];
  const rawNorm = [
    0,0,1, 0,0,1, 0,0,1, 0,0,1,
    0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1,
    0,1,0, 0,1,0, 0,1,0, 0,1,0,
    0,-1,0, 0,-1,0, 0,-1,0, 0,-1,0,
    1,0,0, 1,0,0, 1,0,0, 1,0,0,
    -1,0,0, -1,0,0, -1,0,0, -1,0,0
  ];
  const indices = [];
  const barys = [];
  const uvs = [];
  for (let f = 0; f < 6; f++) {
    const o = f * 4;
    indices.push(o, o+1, o+2, o, o+2, o+3);
    barys.push(1,0,0, 0,1,0, 0,0,1, 1,1,0);
    uvs.push(0,0, 1,0, 1,1, 0,1);
  }
  return { name: "Cube", positions: rawPos, normals: rawNorm, uvs, barys, indices };
}

export function createQuad(size = 1.0) {
  const hs = size * 0.5;
  const positions = [
    -hs, -hs, 0.0,
     hs, -hs, 0.0,
     hs,  hs, 0.0,
    -hs,  hs, 0.0
  ];
  const normals = [
    0.0, 0.0, 1.0,
    0.0, 0.0, 1.0,
    0.0, 0.0, 1.0,
    0.0, 0.0, 1.0
  ];
  const uvs = [
    0.0, 0.0,
    1.0, 0.0,
    1.0, 1.0,
    0.0, 1.0
  ];
  const barys = [
    1.0, 0.0, 0.0,
    0.0, 1.0, 0.0,
    0.0, 0.0, 1.0,
    1.0, 0.0, 0.0
  ];
  const indices = [
    0, 1, 2,
    0, 2, 3
  ];
  return { name: "BillboardQuad", positions, normals, uvs, barys, indices };
}

export function createPyramid(size = 1.0, height = 1.0) {
  const hs = size * 0.5;
  const p0 = [-hs, 0,  hs];
  const p1 = [ hs, 0,  hs];
  const p2 = [ hs, 0, -hs];
  const p3 = [-hs, 0, -hs];
  const apex = [0, height, 0];

  const positions = [];
  const normals = [];
  const uvs = [];
  const barys = [];
  const indices = [];

  const addTri = (a, b, c) => {
    const idx = positions.length / 3;
    positions.push(...a, ...b, ...c);
    const ab = [b[0]-a[0], b[1]-a[1], b[2]-a[2]];
    const ac = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
    let nx = ab[1]*ac[2] - ab[2]*ac[1];
    let ny = ab[2]*ac[0] - ab[0]*ac[2];
    let nz = ab[0]*ac[1] - ab[1]*ac[0];
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uvs.push(0, 0, 1, 0, 0.5, 1);
    barys.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
    indices.push(idx, idx + 1, idx + 2);
  };

  addTri(p0, p1, apex);
  addTri(p1, p2, apex);
  addTri(p2, p3, apex);
  addTri(p3, p0, apex);
  addTri(p3, p2, p1);
  addTri(p3, p1, p0);

  return { name: "Pyramid", positions, normals, uvs, barys, indices };
}

export function createIcosahedron(radius = 1.3) {
  const t = (1.0 + Math.sqrt(5.0)) / 2.0;
  const verts = [
    -1, t, 0,  1, t, 0, -1,-t, 0,  1,-t, 0,
     0,-1, t,  0, 1, t,  0,-1,-t,  0, 1,-t,
     t, 0,-1,  t, 0, 1, -t, 0,-1, -t, 0, 1
  ];
  const positions = [], normals = [], barys = [], uvs = [], indices = [];
  for (let i = 0; i < verts.length; i += 3) {
    const len = Math.hypot(verts[i], verts[i+1], verts[i+2]) || 1;
    const nx = verts[i]/len, ny = verts[i+1]/len, nz = verts[i+2]/len;
    positions.push(nx * radius, ny * radius, nz * radius);
    normals.push(nx, ny, nz);
    uvs.push(0.5, 0.5);
    barys.push(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0);
  }
  const rawIdx = [
    0,11,5, 0,5,1, 0,1,7, 0,7,10, 0,10,11,
    1,5,9, 5,11,4, 11,10,2, 10,7,6, 7,1,8,
    3,9,4, 3,4,2, 3,2,6, 3,6,8, 3,8,9,
    4,9,5, 2,4,11, 6,2,10, 8,6,7, 9,8,1
  ];
  return { name: "Icosahedron", positions, normals, uvs, barys, indices: rawIdx };
}

export function createSphere(radius = 1.0, latBands = 24, longBands = 24) {
  const positions = [], normals = [], uvs = [], barys = [], indices = [];
  for (let lat = 0; lat <= latBands; lat++) {
    const theta = (lat * Math.PI) / latBands;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let lon = 0; lon <= longBands; lon++) {
      const phi = (lon * 2 * Math.PI) / longBands;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);

      const x = cosPhi * sinTheta;
      const y = cosTheta;
      const z = sinPhi * sinTheta;

      positions.push(radius * x, radius * y, radius * z);
      normals.push(x, y, z);
      uvs.push(lon / longBands, lat / latBands);
      barys.push((lat + lon) % 3 === 0 ? 1 : 0, (lat + lon) % 3 === 1 ? 1 : 0, (lat + lon) % 3 === 2 ? 1 : 0);
    }
  }

  for (let lat = 0; lat < latBands; lat++) {
    for (let lon = 0; lon < longBands; lon++) {
      const first = lat * (longBands + 1) + lon;
      const second = first + longBands + 1;
      indices.push(first, second, first + 1);
      indices.push(second, second + 1, first + 1);
    }
  }
  return { name: "Sphere", positions, normals, uvs, barys, indices };
}

export function createSkyDome(radius = 1.0, latBands = 64, longBands = 64) {
  const positions = [], normals = [], uvs = [], barys = [], indices = [];
  for (let lat = 0; lat <= latBands; lat++) {
    const theta = (lat * Math.PI) / latBands;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let lon = 0; lon <= longBands; lon++) {
      const phi = (lon * 2 * Math.PI) / longBands;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);

      const x = cosPhi * sinTheta;
      const y = cosTheta;
      const z = sinPhi * sinTheta;

      positions.push(radius * x, radius * y, radius * z);
      // Inward-facing normal vector for sky dome observation
      normals.push(-x, -y, -z);
      uvs.push(lon / longBands, 1.0 - (lat / latBands));
      barys.push((lat + lon) % 3 === 0 ? 1 : 0, (lat + lon) % 3 === 1 ? 1 : 0, (lat + lon) % 3 === 2 ? 1 : 0);
    }
  }

  for (let lat = 0; lat < latBands; lat++) {
    for (let lon = 0; lon < longBands; lon++) {
      const first = lat * (longBands + 1) + lon;
      const second = first + longBands + 1;
      // Inward winding for triangles so inside of dome is front-facing
      indices.push(first, first + 1, second);
      indices.push(second, first + 1, second + 1);
    }
  }
  return { name: "SkyDome", positions, normals, uvs, barys, indices };
}

export function createRing(innerR = 0.82, outerR = 1.0, segments = 64) {
  const positions = [], normals = [], uvs = [], barys = [], indices = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Outer vertex
    positions.push(cosT * outerR, sinT * outerR, 0.0);
    normals.push(0.0, 0.0, 1.0);
    uvs.push(cosT * 0.5 + 0.5, sinT * 0.5 + 0.5);
    barys.push(1, 0, 0);

    // Inner vertex
    positions.push(cosT * innerR, sinT * innerR, 0.0);
    normals.push(0.0, 0.0, 1.0);
    uvs.push(cosT * 0.5 * (innerR / outerR) + 0.5, sinT * 0.5 * (innerR / outerR) + 0.5);
    barys.push(0, 1, 0);
  }

  for (let i = 0; i < segments; i++) {
    const o1 = i * 2;
    const i1 = i * 2 + 1;
    const o2 = (i + 1) * 2;
    const i2 = (i + 1) * 2 + 1;
    indices.push(o1, i1, o2);
    indices.push(i1, i2, o2);
  }
  return { name: "Ring", positions, normals, uvs, barys, indices };
}

export function createDisk(radius = 1.0, segments = 48) {
  const positions = [0.0, 0.0, 0.0];
  const normals = [0.0, 0.0, 1.0];
  const uvs = [0.5, 0.5];
  const barys = [1, 0, 0];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    positions.push(cosT * radius, sinT * radius, 0.0);
    normals.push(0.0, 0.0, 1.0);
    uvs.push(cosT * 0.5 + 0.5, sinT * 0.5 + 0.5);
    barys.push(0, 1, 0);
  }

  for (let i = 1; i <= segments; i++) {
    indices.push(0, i, i + 1);
  }
  return { name: "Disk", positions, normals, uvs, barys, indices };
}

export function createHorizontalCylinder(radius = 1.0, height = 1.0, segments = 32) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const barys = [];
  const indices = [];

  // Length along X from -height/2 to height/2
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    // Wrap theta to go around the cylinder (circumference)
    const theta = u * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Left ring (x = -height/2)
    positions.push(-height * 0.5, cosT * radius, sinT * radius);
    normals.push(0, cosT, sinT);
    uvs.push(0, u);
    barys.push(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0);

    // Right ring (x = height/2)
    positions.push(height * 0.5, cosT * radius, sinT * radius);
    normals.push(0, cosT, sinT);
    uvs.push(1, u);
    barys.push((i + 1) % 3 === 0 ? 1 : 0, (i + 1) % 3 === 1 ? 1 : 0, (i + 1) % 3 === 2 ? 1 : 0);
  }

  // Build faces (2 triangles per segment)
  for (let i = 0; i < segments; i++) {
    const idx0 = i * 2;
    const idx1 = i * 2 + 1;
    const idx2 = (i + 1) * 2;
    const idx3 = (i + 1) * 2 + 1;

    // Triangle 1
    indices.push(idx0, idx1, idx2);
    // Triangle 2
    indices.push(idx2, idx1, idx3);
  }

  return {
    positions,
    normals,
    uvs,
    barys,
    indices
  };
}

export function createPrism(radius = 0.7, length = 2.2) {
  const halfL = length * 0.5;
  const r = radius;
  const xOff = r * 0.8660254;
  const yLow = -r * 0.5;

  // Equilateral triangle cross-section in XY plane, extruded along Z (-halfL to +halfL)
  const v0f = [0.0, r, halfL];
  const v1f = [-xOff, yLow, halfL];
  const v2f = [xOff, yLow, halfL];

  const v0b = [0.0, r, -halfL];
  const v1b = [-xOff, yLow, -halfL];
  const v2b = [xOff, yLow, -halfL];

  const positions = [];
  const normals = [];
  const uvs = [];
  const barys = [];
  const indices = [];

  const addTri = (a, b, c, uvA = [0, 0], uvB = [1, 0], uvC = [0.5, 1]) => {
    const idx = positions.length / 3;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);

    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz) || 1.0;
    nx /= len; ny /= len; nz /= len;

    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uvs.push(uvA[0], uvA[1], uvB[0], uvB[1], uvC[0], uvC[1]);
    barys.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
    indices.push(idx, idx + 1, idx + 2);
  };

  // Front (+Z) and Back (-Z) triangular end caps
  addTri(v0f, v1f, v2f, [0.5, 1], [0, 0], [1, 0]);
  addTri(v0b, v2b, v1b, [0.5, 1], [1, 0], [0, 0]);

  // 3 rectangular side faces (2 triangles each, CCW outward)
  addTri(v0f, v0b, v1b, [0, 1], [0, 0], [1, 0]);
  addTri(v0f, v1b, v1f, [0, 1], [1, 0], [1, 1]);

  addTri(v1f, v1b, v2b, [0, 1], [0, 0], [1, 0]);
  addTri(v1f, v2b, v2f, [0, 1], [1, 0], [1, 1]);

  addTri(v2f, v2b, v0b, [0, 1], [0, 0], [1, 0]);
  addTri(v2f, v0b, v0f, [0, 1], [1, 0], [1, 1]);

  return { name: "Prism", positions, normals, uvs, barys, indices };
}

