/** Procedural Cosmic SkyDome GLSL ES 3.00 Shaders */
// Dedicated Ultra-High Quality Seamless Sky Dome Shaders with Crazy Cosmic FX
export const VS_SKY = `#version 300 es
layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_uv;

uniform mat4 u_model;
uniform mat4 u_viewProj;

out vec3 v_worldPos;
out vec3 v_localDir;
out vec2 v_uv;

void main() {
    v_localDir = a_position;
    v_uv = a_uv;
    vec4 worldPos = u_model * vec4(a_position, 1.0);
    v_worldPos = worldPos.xyz;
    vec4 clipPos = u_viewProj * worldPos;
    // Push depth to far plane so sky renders behind all scene geometry
    gl_Position = vec4(clipPos.xy, clipPos.w * 0.99999, clipPos.w);
}
`;

export const FS_SKY = `#version 300 es
precision highp float;

#define PI 3.14159265358979323846

in vec3 v_worldPos;
in vec3 v_localDir;
in vec2 v_uv;

uniform vec3 u_camPos;
uniform highp float u_time;
uniform float u_skyPulse;
uniform int u_skyMode; // 0 = pristine clean, 1 = cosmic nebula, 2 = crazy cyber shield
uniform sampler2D u_skyTex;

out vec4 fragColor;

void main() {
    vec3 dir = normalize(v_localDir);

    // 1. Continuous equirectangular spherical coordinates computed directly from 3D direction
    // Eliminates all geometric triangle seam artifacts across the sphere!
    float phi = atan(dir.z, dir.x); // [-PI, PI]
    float u = phi * (0.5 / PI) + 0.5; // [0.0, 1.0]
    // Zenith (+Y) is at top of dome (v = 1.0); Nadir (-Y) is at bottom (v = 0.0)
    float v = asin(clamp(dir.y, -1.0, 1.0)) * (1.0 / PI) + 0.5;

    // Seam-wrap gradient correction for derivative calculation to prevent mipmap seam lines:
    vec2 uv = vec2(u, v);
    vec2 dx = dFdx(uv);
    vec2 dy = dFdy(uv);
    if (dx.x > 0.5) dx.x -= 1.0;
    else if (dx.x < -0.5) dx.x += 1.0;
    if (dy.x > 0.5) dy.x -= 1.0;
    else if (dy.x < -0.5) dy.x += 1.0;

    // Sample panorama texture with corrected gradients
    vec4 baseSky = textureGrad(u_skyTex, uv, dx, dy);

    // Seamless boundary blending: Cross-fade boundary zone near u=0 and u=1
    // to guarantee 100% mathematical continuity even with non-seamless source photos
    float seamDist = min(uv.x, 1.0 - uv.x);
    if (seamDist < 0.035) {
        float blend = smoothstep(0.0, 0.035, seamDist);
        vec4 leftSample = textureGrad(u_skyTex, vec2(0.001, uv.y), dx, dy);
        vec4 rightSample = textureGrad(u_skyTex, vec2(0.999, uv.y), dx, dy);
        vec4 avgSample = mix(leftSample, rightSample, 0.5);
        baseSky = mix(avgSample, baseSky, blend);
    }

    // 2. Hide bottom imperfections completely under the arena floor
    // Arena platforms sit at y >= 0. Looking down towards the bottom abyss (dir.y < 0):
    // Smoothly blend the lower hemisphere into a deep cosmic abyss void
    float horizonFade = smoothstep(-0.25, 0.12, dir.y);
    vec3 abyssalVoid = vec3(0.003, 0.001, 0.003); // Deep dark interstellar void
    vec3 skyColor = mix(abyssalVoid, baseSky.rgb * vec3(0.24, 0.04, 0.06), horizonFade);

    if (u_skyMode > 0) {
        // 3. Cosmic Atmosphere: Soft Muted Dark Red Nebula Clouds (Darker & Subdued)
        vec3 pNebula = dir * 2.4;
        float tNebula = u_time * 0.06;
        float n1 = sin(pNebula.x * 2.0 + pNebula.y * 2.8 + tNebula * 1.5) * cos(pNebula.z * 1.8 - tNebula * 1.1);
        float n2 = sin(pNebula.y * 3.0 - pNebula.z * 2.2 + tNebula * 0.9) * cos(pNebula.x * 2.6 + tNebula * 0.8);
        float n3 = sin((pNebula.x + pNebula.z) * 2.4 + tNebula * 1.7) * sin(pNebula.y * 2.0 - tNebula * 1.3);
        float nebulaCurl = (n1 + n2 + n3) / 3.0;
        float nebulaWave = smoothstep(-0.10, 0.80, nebulaCurl);

        vec3 colDarkRed = vec3(0.24, 0.02, 0.035);
        vec3 colDeepCrimson = vec3(0.34, 0.035, 0.06);
        vec3 colWine = vec3(0.12, 0.01, 0.02);
        vec3 nebulaColor = mix(colWine, mix(colDarkRed, colDeepCrimson, sin(tNebula + dir.x * 1.8) * 0.5 + 0.5), nebulaWave);
        skyColor += nebulaColor * pow(nebulaWave, 2.0) * 0.24 * smoothstep(-0.05, 0.40, dir.y);

        // 4. Simple Blurred Points: Subtle, Soft Cosmic Embers (Subdued, Darker Red)
        // True Euclidean distance produces round blurred discs without harsh brightness
        vec2 pGrid = vec2(phi * 26.0, (dir.y + 1.0) * 18.0);
        vec2 cellId = floor(pGrid);
        vec2 cellUV = fract(pGrid) - 0.5; // [-0.5, 0.5] from point center
        float pHash = fract(sin(dot(cellId, vec2(127.1, 311.7))) * 43758.5453);

        if (pHash > 0.76 && dir.y > -0.05) {
            vec2 pOffset = vec2(
                sin(pHash * 23.4 + u_time * 0.16) * 0.22,
                cos(pHash * 19.8 + u_time * 0.14) * 0.22
            );
            float d = length(cellUV - pOffset);

            // Soft blurred falloff curve - gentle core plus diffuse Gaussian halo
            float ptRadius = 0.09 + 0.11 * fract(pHash * 13.7);
            float coreGlow = smoothstep(ptRadius, 0.0, d);
            float diffuseHalo = exp(-d * 7.2) * 0.35;
            float pointIntensity = coreGlow + diffuseHalo;

            float pulse = sin(u_time * (1.1 + pHash * 1.8) + pHash * 28.0) * 0.5 + 0.5;
            pointIntensity *= (0.35 + 0.65 * pulse);

            // Darker, subdued garnet & wine red (toned down, not harsh)
            vec3 darkRedTint = vec3(0.26, 0.02, 0.038);
            vec3 deepRubyTint = vec3(0.38, 0.035, 0.065);
            vec3 warmEmberTint = vec3(0.48, 0.06, 0.08);
            vec3 ptCol = mix(darkRedTint, mix(deepRubyTint, warmEmberTint, fract(pHash * 5.3)), pulse);

            skyColor += ptCol * pointIntensity * 0.45 * smoothstep(-0.05, 0.28, dir.y);
        }

        // Secondary layer: Out-of-focus subtle dark dust motes
        vec2 pGrid2 = vec2(phi * 13.0 + 4.2, (dir.y + 1.0) * 9.0 + 2.1);
        vec2 cellId2 = floor(pGrid2);
        vec2 cellUV2 = fract(pGrid2) - 0.5;
        float pHash2 = fract(sin(dot(cellId2, vec2(269.5, 183.3))) * 28371.123);

        if (pHash2 > 0.78 && dir.y > 0.0) {
            vec2 pOff2 = vec2(sin(pHash2 * 17.0 + u_time * 0.1) * 0.2, cos(pHash2 * 23.0 + u_time * 0.1) * 0.2);
            float d2 = length(cellUV2 - pOff2);
            float softBlur = exp(-d2 * 5.6);
            vec3 dustCol = vec3(0.18, 0.015, 0.025);
            skyColor += dustCol * softBlur * 0.25 * smoothstep(0.0, 0.35, dir.y);
        }
    }

    if (u_skyMode > 1) {
        // 5. Soft Blurred Cybernetic Shield in Subdued Dark Crimson & Ruby
        if (dir.y > 0.05) {
            vec2 hexUV = vec2(phi * 6.0, (dir.y + 0.05) * 12.0);
            vec2 r = vec2(1.0, 1.7320508);
            vec2 h = r * 0.5;
            vec2 a = mod(hexUV, r) - h;
            vec2 b = mod(hexUV - h, r) - h;
            vec2 gv = dot(a, a) < dot(b, b) ? a : b;
            float hexEdge = max(abs(gv.x), abs(gv.x) * 0.5 + abs(gv.y) * 0.8660254);
            
            // Soft blurred edges instead of sharp lines
            float hexGlow = smoothstep(0.34, 0.50, hexEdge) * (1.0 - smoothstep(0.49, 0.53, hexEdge));

            // Traveling energy scan waves across the dome in deep dark red
            float scanWave = sin(dir.y * 14.0 - u_time * 1.8);
            float pulseFlash = smoothstep(0.65, 0.98, scanWave);
            vec3 hexDarkRed = vec3(0.18, 0.012, 0.025);
            vec3 hexRuby = vec3(0.32, 0.03, 0.055);
            vec3 hexColor = mix(hexDarkRed, hexRuby, pulseFlash);

            // Weapon fire combat shockwave with soft blurred edge
            float combatShock = sin(length(dir.xz) * 10.0 - u_time * 5.0) * u_skyPulse;
            float hexIntensity = (hexGlow * 0.16 + pulseFlash * 0.15 + max(0.0, combatShock) * 0.30) * smoothstep(0.05, 0.55, dir.y);
            skyColor += hexColor * hexIntensity;
        }

        // 6. Swirling Zenith Singularity / Warp Accretion in Deep Crimson & Ruby (Muted & Darker)
        float zenithDist = 1.0 - clamp(dir.y, 0.0, 1.0); // 0 at zenith, 1 at horizon
        if (zenithDist < 0.42) {
            float vortexAngle = atan(dir.z, dir.x) + u_time * 0.28;
            float vortexR = zenithDist * 3.0;
            float vortexSpiral = sin(vortexAngle * 3.0 - vortexR * 10.0);
            float vortexGlow = exp(-vortexR * 2.8) * (0.60 + 0.40 * vortexSpiral);
            vec3 vortexColor = mix(vec3(0.26, 0.02, 0.04), vec3(0.38, 0.04, 0.07), sin(vortexR * 6.0 - u_time * 1.0) * 0.5 + 0.5);
            skyColor += vortexColor * vortexGlow * 0.35;
        }

        // 7. Radiant Horizon Aurora Ring (Subtle dark crimson barrier)
        float horizonRing = exp(-pow((dir.y - 0.02) * 12.0, 2.0));
        vec3 horizonGlow = vec3(0.28, 0.025, 0.045) * 0.60 + vec3(0.16, 0.01, 0.02) * 0.30;
        skyColor += horizonGlow * horizonRing;
    }

    fragColor = vec4(skyColor, 1.0);
}
`;
