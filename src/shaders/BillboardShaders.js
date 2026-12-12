/** Billboard GLSL ES 3.00 Shaders */
export const VS_BILLBOARD = `#version 300 es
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

export const FS_BILLBOARD = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_textTexture;
out vec4 fragColor;

void main() {
    vec4 col = texture(u_textTexture, v_uv);
    if (col.a < 0.05) discard;
    fragColor = col;
}
`;
