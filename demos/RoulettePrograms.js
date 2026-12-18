/** GL programs used by the roulette demo (felt + actor shaders). */
export function createRoulettePrograms(engine) {
  const gl = engine.gl;
    const vsActSrc = `#version 300 es
layout(location = 0) in vec3 a_position;
layout(location = 2) in vec2 a_uv;
uniform mat4 u_model;
uniform mat4 u_viewProj;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = u_viewProj * u_model * vec4(a_position, 1.0);
}
`;
    const fsActSrc = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec3 u_color;
uniform float u_alpha;
uniform float u_borderWidth;
uniform vec3 u_borderColor;
out vec4 fragColor;
void main() {
  float d = min(min(v_uv.x, 1.0 - v_uv.x), min(v_uv.y, 1.0 - v_uv.y));
  if (u_borderWidth > 0.0001 && d < u_borderWidth) {
    fragColor = vec4(u_borderColor, min(1.0, u_alpha * 2.2 + 0.35));
  } else {
    fragColor = vec4(u_color, u_alpha);
  }
}
`;
    const vsAct = engine.compileShader(gl.VERTEX_SHADER, vsActSrc);
    const fsAct = engine.compileShader(gl.FRAGMENT_SHADER, fsActSrc);
    if (vsAct && fsAct) {
      const progAct = gl.createProgram();
      gl.attachShader(progAct, vsAct);
      gl.attachShader(progAct, fsAct);
      gl.linkProgram(progAct);
      engine.rouletteActorProg = {
        prog: progAct,
        uModel: gl.getUniformLocation(progAct, "u_model"),
        uViewProj: gl.getUniformLocation(progAct, "u_viewProj"),
        uColor: gl.getUniformLocation(progAct, "u_color"),
        uAlpha: gl.getUniformLocation(progAct, "u_alpha"),
        uBorderWidth: gl.getUniformLocation(progAct, "u_borderWidth"),
        uBorderColor: gl.getUniformLocation(progAct, "u_borderColor")
      };
    }

    const vsFeltSrc = `#version 300 es
layout(location = 0) in vec3 a_position;
layout(location = 2) in vec2 a_uv;
uniform mat4 u_model;
uniform mat4 u_viewProj;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = u_viewProj * u_model * vec4(a_position, 1.0);
}
`;
    const fsFeltSrc = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_feltTexture;
uniform float u_brightness;
uniform int u_mirrorUv;
out vec4 fragColor;
void main() {
  vec2 uv = v_uv;
  if (u_mirrorUv == 1) {
    uv.x = 1.0 - uv.x;
  } else if (u_mirrorUv == 2) {
    uv.y = 1.0 - uv.y;
  } else if (u_mirrorUv == 3) {
    uv.x = 1.0 - uv.x;
    uv.y = 1.0 - uv.y;
  }
  vec4 tex = texture(u_feltTexture, uv);
  vec2 cUv = uv - vec2(0.5, 0.5);
  float vignette = 1.0 - dot(cUv, cUv) * 0.12;
  fragColor = vec4(tex.rgb * vignette * u_brightness, 1.0);
}
`;
    const vsFelt = engine.compileShader(gl.VERTEX_SHADER, vsFeltSrc);
    const fsFelt = engine.compileShader(gl.FRAGMENT_SHADER, fsFeltSrc);
    if (vsFelt && fsFelt) {
      const progFelt = gl.createProgram();
      gl.attachShader(progFelt, vsFelt);
      gl.attachShader(progFelt, fsFelt);
      gl.linkProgram(progFelt);
      engine.rouletteFeltProg = {
        prog: progFelt,
        uModel: gl.getUniformLocation(progFelt, "u_model"),
        uViewProj: gl.getUniformLocation(progFelt, "u_viewProj"),
        uFeltTexture: gl.getUniformLocation(progFelt, "u_feltTexture"),
        uBrightness: gl.getUniformLocation(progFelt, "u_brightness"),
        uMirrorUv: gl.getUniformLocation(progFelt, "u_mirrorUv")
      };
    }
}
