/** GPU Point-Sprite Particle System Pool */


export class GpuParticleSystemExtension {
  initGpuParticleSystem() {
    if (this._gpuParticleSystemInitialized) return;
    this._gpuParticleSystemInitialized = true;
    const gl = this.gl;
    if (!gl) return;

    const vsSource = `#version 300 es
      layout(location = 0) in vec3 a_position;
      layout(location = 1) in vec4 a_color;
      layout(location = 2) in float a_size;

      uniform mat4 u_viewProj;

      out vec4 v_color;

      void main() {
        v_color = a_color;
        gl_Position = u_viewProj * vec4(a_position, 1.0);
        float w = max(0.1, gl_Position.w);
        gl_PointSize = clamp(a_size * (320.0 / w), 2.0, 72.0);
      }
    `;

    const fsSource = `#version 300 es
      precision mediump float;
      in vec4 v_color;
      out vec4 fragColor;

      void main() {
        vec2 coord = gl_PointCoord - vec2(0.5);
        float dist = length(coord);
        if (dist > 0.5) discard;
        float falloff = smoothstep(0.5, 0.05, dist);
        fragColor = vec4(v_color.rgb, v_color.a * falloff);
      }
    `;

    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSource);
    gl.compileShader(vs);

    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSource);
    gl.compileShader(fs);

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[GpuParticleSystem] Shader link failed:', gl.getProgramInfoLog(prog));
      return;
    }

    this._gpuParticleProg = {
      prog,
      uViewProj: gl.getUniformLocation(prog, 'u_viewProj')
    };

    // Circular particle pool on CPU: max 1200 particles
    this.MAX_GPU_PARTICLES = 1200;
    this._gpuParticles = [];
    for (let i = 0; i < this.MAX_GPU_PARTICLES; i++) {
      this._gpuParticles.push({
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        r: 1, g: 1, b: 1, a: 1,
        size: 10,
        life: 0,
        maxLife: 1
      });
    }
    this._gpuParticleNextIdx = 0;

    // Interleaved buffer: [x, y, z, r, g, b, a, size] = 8 floats per particle
    this.FLOATS_PER_PARTICLE = 8;
    this._gpuParticleBufferData = new Float32Array(this.MAX_GPU_PARTICLES * this.FLOATS_PER_PARTICLE);

    this._gpuParticleVao = gl.createVertexArray();
    gl.bindVertexArray(this._gpuParticleVao);

    this._gpuParticleVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this._gpuParticleVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this._gpuParticleBufferData.byteLength, gl.DYNAMIC_DRAW);

    const FSIZE = Float32Array.BYTES_PER_ELEMENT;
    const stride = this.FLOATS_PER_PARTICLE * FSIZE;

    // loc 0: position (vec3)
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);

    // loc 1: color (vec4)
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 3 * FSIZE);

    // loc 2: size (float)
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 7 * FSIZE);

    gl.bindVertexArray(null);
  }

  spawnMobaGpuParticles(x, y, z, count, color = [1.0, 0.7, 0.2, 1.0], speed = 2.5, size = 12.0, life = 0.5, spreadY = 1.0) {
    if (!this._gpuParticleSystemInitialized) this.initGpuParticleSystem();
    if (!this._gpuParticles) return;

    for (let c = 0; c < count; c++) {
      const p = this._gpuParticles[this._gpuParticleNextIdx];
      this._gpuParticleNextIdx = (this._gpuParticleNextIdx + 1) % this.MAX_GPU_PARTICLES;

      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.2) * spreadY;
      const spd = speed * (0.4 + Math.random() * 0.8);

      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.2;
      p.y = y + (Math.random() - 0.5) * 0.2;
      p.z = z + (Math.random() - 0.5) * 0.2;
      p.vx = Math.cos(angle) * spd;
      p.vy = elev * spd + 0.5;
      p.vz = Math.sin(angle) * spd;
      p.r = color[0] !== undefined ? color[0] : 1.0;
      p.g = color[1] !== undefined ? color[1] : 0.8;
      p.b = color[2] !== undefined ? color[2] : 0.3;
      p.a = color[3] !== undefined ? color[3] : 1.0;
      p.size = size * (0.7 + Math.random() * 0.6);
      p.life = life * (0.6 + Math.random() * 0.7);
      p.maxLife = p.life;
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

  updateGpuParticles(dt) {
    if (!this._gpuParticles) return;
    const gravity = -3.5;
    for (let i = 0; i < this.MAX_GPU_PARTICLES; i++) {
      const p = this._gpuParticles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy += gravity * dt;
      if (p.y <= 0.1 && p.vy < 0) {
        p.y = 0.1;
        p.vy = -p.vy * 0.22;
        p.vx *= 1.35;
        p.vz *= 1.35;
      }
    }
  }

  drawGpuParticles(progInfo) {
    if (!this._gpuParticleSystemInitialized || !this._gpuParticleProg || !this._gpuParticles) return;
    const gl = this.gl;
    if (!gl) return;

    let activeCount = 0;
    const buf = this._gpuParticleBufferData;
    const stride = this.FLOATS_PER_PARTICLE;

    for (let i = 0; i < this.MAX_GPU_PARTICLES; i++) {
      const p = this._gpuParticles[i];
      if (!p.active) continue;
      const lifeFrac = Math.max(0.0, p.life / p.maxLife);
      const idx = activeCount * stride;
      buf[idx] = p.x;
      buf[idx + 1] = p.y;
      buf[idx + 2] = p.z;
      buf[idx + 3] = p.r;
      buf[idx + 4] = p.g;
      buf[idx + 5] = p.b;
      buf[idx + 6] = p.a * lifeFrac;
      buf[idx + 7] = p.size;
      activeCount++;
    }

    if (activeCount === 0) return;

    gl.useProgram(this._gpuParticleProg.prog);
    gl.uniformMatrix4fv(this._gpuParticleProg.uViewProj, false, this.viewProjMatrix);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE); // Additive luminous glow!
    gl.depthMask(false);

    gl.bindVertexArray(this._gpuParticleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._gpuParticleVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, activeCount * stride));

    gl.drawArrays(gl.POINTS, 0, activeCount);

    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // Rebind main shader prog
    if (progInfo && progInfo.prog) {
      gl.useProgram(progInfo.prog);
    }
  }

}

export function registerGpuParticleSystem(EngineApp) {
  for (const key of Object.getOwnPropertyNames(GpuParticleSystemExtension.prototype)) {
    if (key !== "constructor") {
      Object.defineProperty(
        EngineApp.prototype,
        key,
        Object.getOwnPropertyDescriptor(GpuParticleSystemExtension.prototype, key)
      );
    }
  }
}
