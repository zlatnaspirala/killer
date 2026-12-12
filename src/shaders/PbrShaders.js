/** Physically Based Rendering & Utility Surface GLSL ES 3.00 Shaders */
export const VS_COMMON = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_uv;
layout(location = 3) in vec3 a_barycentric;

uniform mat4 u_model;
uniform mat4 u_viewProj;
uniform mat3 u_normalMatrix;
uniform highp float u_time;
uniform highp int u_matType;

out vec3 v_worldPos;
out vec3 v_normal;
out vec2 v_uv;
out vec3 v_barycentric;
out vec3 v_localPos;

void main() {
    vec3 pos = a_position;
    vec3 norm = a_normal;
    v_localPos = a_position;

    // Vertex animation for fire projectile (u_matType == 22)
    if (u_matType == 22) {
        float t = u_time * 6.5;
        // Smooth aerodynamic flame ripples (no jerky spiky frames)
        float disp1 = sin(pos.x * 5.0 + t * 3.5) * cos(pos.y * 4.5 - t * 2.8) * 0.07;
        float disp2 = sin(pos.z * 6.0 + t * 4.0) * 0.05;
        float flamePuff = disp1 + disp2;
        
        // Aerodynamic comet tail stretch along motion trajectory (-Z axis)
        float tailStretch = smoothstep(-0.15, 0.85, -pos.z) * 0.22 * (sin(t * 2.2) * 0.2 + 0.8);
        pos += norm * flamePuff;
        pos.z -= tailStretch;
        
        norm = normalize(norm + vec3(disp1 * 2.0, disp2 * 2.0, -flamePuff) * 0.3);
    }

    vec4 worldPos = u_model * vec4(pos, 1.0);
    v_worldPos = worldPos.xyz;
    v_normal = normalize(u_normalMatrix * norm);
    v_uv = a_uv;
    v_barycentric = a_barycentric;
    gl_Position = u_viewProj * worldPos;
}
`;

export const FS_PBR = `#version 300 es
// Cook-Torrance GGX Specular Microfacet BRDF with Procedural PBR Texture Synthesizer
// Filament Lighting Model & Material Profiling (GLES 3.0 / WebGL 2.0)
precision highp float;
precision highp int;

#define PI 3.14159265358979323846

in vec3 v_worldPos;
in vec3 v_normal;
in vec2 v_uv;
in vec3 v_localPos;

uniform vec3 u_camPos;
uniform vec3 u_baseColor;
uniform float u_roughness;
uniform float u_metallic;
uniform highp float u_time;

// Filament Advanced Material Controls
uniform highp int u_matType;        // 0..15 material type (Wood, Rock, Metal, Marble, etc.)
uniform float u_noiseScale;   // texture frequency
uniform float u_clearCoat;    // clearcoat reflection layer
uniform float u_anisotropy;   // anisotropic specular highlight
uniform float u_bumpStrength; // procedural bump normal intensity
uniform int u_useTexMaps;     // 1 to sample 2D texture samplers
uniform vec2 u_uvScale;       // Custom UV scaling for puzzle tiles
uniform vec2 u_uvOffset;      // Custom UV offset for puzzle tiles
uniform float u_alpha;        // Material alpha/transparency (0.0 to 1.0)

uniform vec3 u_lightDir;
uniform vec3 u_lightColor;
uniform vec3 u_fillLightDir;
uniform vec3 u_fillLightColor;

struct PointAreaLight {
    vec3 pos;
    vec3 color;
    float intensity;
    float radius;
};

struct SpotLight {
    vec3 pos;
    vec3 dir;
    vec3 color;
    float intensity;
    float cutoff;
    float outerCutoff;
};

uniform int u_numPointLights;
uniform PointAreaLight u_pointLights[6];

uniform int u_numSpotLights;
uniform SpotLight u_spotLights[4];

uniform sampler2D u_albedoMap;
uniform sampler2D u_pbrMap;

out vec4 fragColor;

// -------------------------------------------------------------
// NOISE & PROCEDURAL TEXTURE SYNTHESIS PRIMITIVES
// -------------------------------------------------------------
float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
}

vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
}

float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float noise3d(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash13(i);
    float b = hash13(i + vec3(1.0, 0.0, 0.0));
    float c = hash13(i + vec3(0.0, 1.0, 0.0));
    float d = hash13(i + vec3(1.0, 1.0, 0.0));
    float e = hash13(i + vec3(0.0, 0.0, 1.0));
    float f1 = hash13(i + vec3(1.0, 0.0, 1.0));
    float g = hash13(i + vec3(0.0, 1.0, 1.0));
    float h = hash13(i + vec3(1.0, 1.0, 1.0));
    return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y),
               mix(mix(e, f1, f.x), mix(g, h, f.x), f.y), f.z);
}

float fbm3d(vec3 p, int octaves) {
    float v = 0.0;
    float a = 0.5;
    vec3 shift = vec3(100.0);
    for (int i = 0; i < 4; ++i) {
        if (i >= octaves) break;
        v += a * noise3d(p);
        p = p * 2.02 + shift;
        a *= 0.5;
    }
    return v;
}

vec2 voronoi2d(vec2 x) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    vec2 mg, mr;
    float md = 8.0;
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash22(n + g);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md) {
                md = d;
                mr = r;
                mg = g;
            }
        }
    }
    return vec2(sqrt(md), hash12(n + mg));
}

// Tangent space normal perturbation from analytical height gradient
vec3 perturbNormal(vec3 N, vec3 pos, float height, float bumpScale) {
    vec3 dPdx = dFdx(pos);
    vec3 dPdy = dFdy(pos);
    float dhdx = dFdx(height);
    float dhdy = dFdy(height);
    vec3 r1 = cross(dPdy, N);
    vec3 r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) < 1e-7) return N;
    vec3 grad = (r1 * dhdx + r2 * dhdy) / det;
    return normalize(N - grad * bumpScale);
}

// -------------------------------------------------------------
// BRDF LIGHTING MATHEMATICS
// -------------------------------------------------------------
float DistributionGGX(float NoH, float roughness) {
    float a = roughness * roughness;
    float a2 = a * a;
    float d = (NoH * a2 - NoH) * NoH + 1.0;
    return a2 / (PI * d * d + 1e-7);
}

float GeometrySchlickGGX(float NdotV, float roughness) {
    float r = (roughness + 1.0);
    float k = (r * r) / 8.0;
    return NdotV / (NdotV * (1.0 - k) + k);
}

float GeometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
    float NdotV = max(dot(N, V), 0.0);
    float NdotL = max(dot(N, L), 0.0);
    float ggx2 = GeometrySchlickGGX(NdotV, roughness);
    float ggx1 = GeometrySchlickGGX(NdotL, roughness);
    return ggx1 * ggx2;
}

vec3 FresnelSchlick(float VoH, vec3 f0) {
    return f0 + (vec3(1.0) - f0) * pow(clamp(1.0 - VoH, 0.0, 1.0), 5.0);
}

void main() {
    vec3 N = normalize(v_normal);
    vec3 V = normalize(u_camPos - v_worldPos);
    float NoV_base = abs(dot(N, V)) + 1e-5;

    // Use triplanar / UV coordinates for uniform scale across all 3D geometries
    vec3 p = v_worldPos;
    float scale = (u_noiseScale > 0.1) ? u_noiseScale : 18.0;
    vec2 uv = v_uv * scale;
    if (length(v_uv) < 0.001) {
        uv = (abs(N.y) > 0.6) ? p.xz * scale : ((abs(N.x) > 0.6) ? p.yz * scale : p.xy * scale);
    }

    vec3 albedo = u_baseColor;
    float roughness = clamp(u_roughness, 0.04, 1.0);
    float metallic = clamp(u_metallic, 0.0, 1.0);
    float clearCoat = u_clearCoat;
    float clearCoatRoughness = 0.08;
    vec3 emissive = vec3(0.0);
    float ao = 1.0;
    float bumpScale = (u_bumpStrength > 0.0 ? u_bumpStrength : 1.2) * 0.035;

    // -------------------------------------------------------------
    // PROCEDURAL MATERIAL SYNTHESIZERS (u_matType)
    // -------------------------------------------------------------
    if (u_matType == 1) {
        // 1. SLEEK POLISHED MAHOGANY WOOD (NOISE-FREE)
        vec3 woodP = p * (scale * 0.15);
        float ringDist = length(woodP.xz) * 1.5 + sin(woodP.y * 3.0) * 0.5;
        float ring = sin(ringDist * 6.28) * 0.5 + 0.5;
        float grain = sin(woodP.x * 40.0) * sin(woodP.y * 10.0) * 0.5 + 0.5;

        vec3 darkWalnut = vec3(0.18, 0.08, 0.04);
        vec3 lightAmber = vec3(0.48, 0.24, 0.12);
        vec3 woodColor = mix(darkWalnut, lightAmber, ring * 0.7 + grain * 0.3);
        albedo = woodColor * (u_baseColor / vec3(0.35, 0.18, 0.09));

        N = perturbNormal(N, v_worldPos, ring * 0.1, bumpScale * 0.5);
        roughness = mix(0.12, 0.28, ring);
        metallic = 0.0;
        clearCoat = 0.95;
    }
    else if (u_matType == 2) {
        // 2. SCI-FI OBSIDIAN WITH GLOWING ENERGY CRACKS
        vec3 rockP = p * (scale * 0.2);
        float crackPattern = sin(rockP.x * 2.5 + sin(rockP.y * 2.0 + u_time)) * 
                             cos(rockP.z * 2.5 + cos(rockP.x * 2.0 - u_time));
        float crack = smoothstep(0.72, 0.98, abs(crackPattern));

        vec3 basaltColor = vec3(0.08, 0.09, 0.11);
        vec3 energyGlow = vec3(1.0, 0.35, 0.05);

        albedo = mix(basaltColor, energyGlow * 0.3, crack);
        emissive = energyGlow * crack * (3.0 + sin(u_time * 3.0) * 1.5);

        N = perturbNormal(N, v_worldPos, crackPattern * 0.2, bumpScale * 1.2);
        roughness = mix(0.85, 0.15, crack);
        metallic = 0.1;
    }
    else if (u_matType == 3) {
        // 3. SLEEK AEROSPACE POLISHED TITANIUM (NOISE-FREE SOLID METAL)
        albedo = vec3(0.85, 0.88, 0.92) * u_baseColor;
        roughness = clamp(u_roughness - 0.1, 0.05, 0.8);
        metallic = 0.98;
    }
    else if (u_matType == 4) {
        // 4. SCI-FI JADE MARBLE WITH GLOWING CYBER-VEINS
        vec3 marbleP = p * (scale * 0.2);
        float veins = sin(marbleP.x * 3.0 + cos(marbleP.y * 3.0 + u_time * 0.5)) * 
                      cos(marbleP.z * 3.0 + sin(marbleP.x * 2.0 - u_time * 0.5));
        float veinMask = smoothstep(0.85, 0.99, abs(veins));

        vec3 marbleWhite = vec3(0.92, 0.95, 0.98);
        vec3 cyanGlow = vec3(0.0, 0.8, 1.0);

        albedo = mix(marbleWhite, cyanGlow * 0.2, veinMask);
        emissive = cyanGlow * veinMask * (2.5 + cos(u_time * 2.0) * 1.0);

        N = perturbNormal(N, v_worldPos, veins * 0.05, bumpScale * 0.3);
        roughness = mix(0.08, 0.3, veinMask);
        metallic = 0.05;
        clearCoat = 0.98;
    }
    else if (u_matType == 5) {
        // 5. PERFECT MATHEMATICAL TWILL CARBON FIBER (NOISE-FREE SOLID)
        albedo = vec3(0.06, 0.07, 0.09) * u_baseColor;
        roughness = clamp(u_roughness, 0.04, 1.0);
        metallic = 0.85;
    }
    else if (u_matType == 6) {
        // 6. DAMASCUS TEMPERED STEEL WITH CHROMA GLOW
        vec3 damascusP = p * (scale * 0.25);
        float wave = sin(damascusP.x * 8.0 + sin(damascusP.y * 6.0 + u_time)) * 
                     cos(damascusP.z * 8.0 + cos(damascusP.x * 5.0 - u_time));
        float pattern = sin(wave * 5.0) * 0.5 + 0.5;

        vec3 deepBlue = vec3(0.05, 0.12, 0.35);
        vec3 steelSilver = vec3(0.85, 0.88, 0.92);
        vec3 goldAccent = vec3(0.85, 0.65, 0.25);

        vec3 metalColor = mix(deepBlue, steelSilver, pattern);
        if (pattern > 0.8) metalColor = mix(metalColor, goldAccent, 0.5);

        albedo = metalColor * u_baseColor;
        emissive = deepBlue * (1.0 - pattern) * 0.5;

        N = perturbNormal(N, v_worldPos, wave * 0.1, bumpScale * 0.6);
        roughness = mix(0.1, 0.35, pattern);
        metallic = 0.95;
    }
    else if (u_matType == 7) {
        // 7. SUPERFLUID LAVA FLOW & FLAME PLASMA (NOISE-FREE / HIGH-PERFORMANCE)
        vec2 lavaUV = uv * 0.15;
        float t = u_time * 0.6;
        float w1 = sin(lavaUV.x * 4.0 + t) + cos(lavaUV.y * 3.0 - t);
        float w2 = sin(lavaUV.y * 5.0 - t * 1.3) + cos(lavaUV.x * 4.0 + t * 0.8);
        vec2 warpedUV = lavaUV + vec2(sin(w1 + t), cos(w2 - t)) * 0.4;
        
        float fluidPattern = sin(warpedUV.x * 6.0 + t) * cos(warpedUV.y * 6.0 - t) * 0.5 + 0.5;
        float crustMask = smoothstep(0.4, 0.72, fluidPattern);

        vec3 basaltCrust = vec3(0.04, 0.03, 0.04);
        vec3 lavaYellow  = vec3(1.2, 0.92, 0.1);
        vec3 lavaOrange  = vec3(1.1, 0.32, 0.02);
        vec3 lavaRed     = vec3(0.7, 0.04, 0.0);

        vec3 fluidColor = mix(lavaYellow, lavaOrange, fluidPattern);
        fluidColor = mix(fluidColor, lavaRed, sin(u_time * 2.0 + w1) * 0.3 + 0.3);

        albedo = mix(fluidColor, basaltCrust, crustMask);
        emissive = fluidColor * (1.0 - crustMask) * (3.5 + sin(u_time * 2.0) * 1.5);

        N = perturbNormal(N, v_worldPos, fluidPattern * 0.3, bumpScale * 1.5);
        roughness = mix(0.1, 0.95, crustMask);
        metallic = 0.0;
    }
    else if (u_matType == 8) {
        // 8. FLAWLESS METALLIC CANDY CAR PAINT
        float fresnelRim = pow(1.0 - NoV_base, 3.0);
        vec3 candyColor = u_baseColor;
        vec3 rimColor = vec3(1.0, 0.9, 0.95);

        albedo = mix(candyColor, rimColor, fresnelRim * 0.4);
        roughness = 0.08;
        metallic = 0.9;
        clearCoat = 1.0;
        clearCoatRoughness = 0.02;
    }
    else if (u_matType == 9) {
        // 9. HIGH-TECH HOLOGRAPHIC CHROMATIC GLASS
        float fresnelGlass = pow(1.0 - NoV_base, 3.5);
        vec3 redChannel = vec3(0.95, 0.05, 0.1) * pow(NoV_base, 1.5);
        vec3 blueChannel = vec3(0.05, 0.3, 0.95) * pow(1.0 - NoV_base, 2.0);
        vec3 glassBody = mix(vec3(0.9, 0.98, 1.0), redChannel + blueChannel, 0.4);

        albedo = mix(glassBody * 0.2, glassBody, fresnelGlass);
        emissive = (redChannel * 0.3 + blueChannel * 0.6) * (1.5 + sin(u_time) * 0.5);
        roughness = 0.02;
        metallic = 0.0;
        clearCoat = 1.0;
    }
    else if (u_matType == 10) {
        // 10. LUXURY VELVET SHEEN CLOTH
        float sheenRim = pow(1.0 - NoV_base, 2.5);
        vec3 sheenCol = vec3(0.95, 0.35, 0.65);
        albedo = u_baseColor + sheenCol * sheenRim * 0.8;
        roughness = 0.85;
        metallic = 0.0;
    }
    else if (u_matType == 11) {
        // 11. QUANTUM DIGITAL HOLOGRAPHIC GRID
        float scanline = sin(v_worldPos.y * 30.0 - u_time * 6.0) * 0.5 + 0.5;
        scanline = pow(scanline, 5.0);
        float gridX = step(0.95, fract(v_worldPos.x * 5.0));
        float gridZ = step(0.95, fract(v_worldPos.z * 5.0));
        float grid = max(gridX, gridZ);

        float holoFresnel = pow(1.0 - NoV_base, 2.2);
        vec3 holoColor = vec3(0.0, 0.95, 0.72);

        emissive = holoColor * (holoFresnel * 2.0 + scanline * 1.5 + grid * 1.2 + 0.3);
        albedo = holoColor * 0.1;
        roughness = 0.05;
        metallic = 0.0;
    }
    else if (u_matType == 12) {
        // 12. SUPERCHARGED COHERENT LASER NEON
        float pulse = sin(u_time * 5.0) * 0.12 + 0.88;
        float edgeGlow = pow(1.0 - NoV_base, 2.5);
        
        vec3 neonColor = u_baseColor;
        // Deep saturated chromatic neon emission (no chalky white core washout)
        emissive = neonColor * (2.6 + edgeGlow * 1.4) * pulse;
        albedo = neonColor;
        roughness = 0.02;
        metallic = 0.0;
    }
    else if (u_matType == 13) {
        // 13. SCI-FI RIPPLE FLUID / ENERGY WATER
        vec2 wUv = uv * 0.15;
        float t = u_time * 1.5;
        float wave1 = sin(wUv.x * 5.0 + wUv.y * 3.0 + t);
        float wave2 = cos(wUv.x * 4.0 - wUv.y * 6.0 - t * 0.8);
        float totalWaves = (wave1 + wave2) * 0.5;

        vec3 deepWater = vec3(0.02, 0.22, 0.42);
        vec3 energyTeal = vec3(0.0, 0.9, 0.85);

        albedo = mix(deepWater, energyTeal * 0.4, totalWaves * 0.5 + 0.5);
        emissive = energyTeal * (totalWaves * 0.5 + 0.5) * 0.8;

        N = perturbNormal(N, v_worldPos, totalWaves * 0.2, bumpScale * 2.0);
        roughness = 0.04;
        metallic = 0.05;
        clearCoat = 0.95;
    }
    else if (u_matType == 14) {
        // 14. SCI-FI HEX-GRID METALLIC ARMOR PLATING (NOISE-FREE SOLID)
        albedo = vec3(0.08, 0.09, 0.12) * u_baseColor;
        roughness = clamp(u_roughness, 0.04, 1.0);
        metallic = 0.20;
    }
    else if (u_matType == 15) {
        // 15. HIGH-ENERGY GLOWING CORE / HYPER BALL
        float corePulse = sin(u_time * 3.0) * 0.15 + 0.85;
        albedo = u_baseColor;
        roughness = 0.9;
        metallic = 0.0;
        emissive = u_baseColor * (1.2 + corePulse * 1.5);
    }
    else if (u_matType == 16) {
        // 16. MIXED PROCEDURAL FOREST FOLIAGE (Evergreen needles + Deciduous broadleaves)
        vec3 leafP = p * 12.0; // Leaf size frequency
        
        // Use a 3D noise to create spatial clumps of evergreen vs deciduous leaves
        float clumpNoise = noise3d(p * 0.25);
        bool isEvergreenClump = clumpNoise > 0.45;

        // Leaf pattern 1: Deciduous Broadleaf structure using a cell/Voronoi pattern
        vec2 leafCell = voronoi2d(leafP.xy + leafP.z * 0.3);
        float leafShade = leafCell.x; // Cell borders represent leaf edges
        float veinPattern = sin(leafCell.y * 30.0) * 0.5 + 0.5;
        
        // Deciduous Colors (mix of vibrant light green, golden-yellow, and orange)
        vec3 deciduousColor = mix(vec3(0.12, 0.48, 0.14), vec3(0.20, 0.62, 0.18), leafShade);
        deciduousColor = mix(deciduousColor, vec3(0.65, 0.48, 0.10), veinPattern * 0.25); // yellowing highlights

        // Leaf Pattern 2: Evergreen Conifer Needle structure using high-frequency sine waves
        float needle1 = sin(leafP.x * 25.0) * cos(leafP.y * 12.0);
        float needle2 = cos(leafP.z * 25.0) * sin(leafP.y * 12.0);
        float needlePattern = max(needle1, needle2);
        
        // Evergreen Colors (mix of deep pine green and shadow spruce)
        vec3 evergreenColor = mix(vec3(0.04, 0.25, 0.12), vec3(0.06, 0.35, 0.16), needlePattern * 0.5 + 0.5);

        // Blending the two types of foliage spatially
        float blendFactor = smoothstep(0.35, 0.65, clumpNoise);
        albedo = mix(deciduousColor, evergreenColor, blendFactor) * u_baseColor * 1.25;

        // Custom organic normal perturbation for leafy fluffiness
        float heightPerturb = isEvergreenClump ? needlePattern * 0.10 : leafShade * 0.15;
        N = perturbNormal(N, v_worldPos, heightPerturb, bumpScale * 2.0);

        // Soft, non-metallic organic response
        roughness = mix(0.75, 0.90, blendFactor);
        metallic = 0.0;
    }
    else if (u_matType == 17) {
        // 17. ANCIENT COBBLESTONE PATHWAY WITH REALISTIC ORGANIC EDGES (NO STRAIGHT LINES)
        // Check cross-road coordinate (v_uv.x: 0.0 at left, 0.5 center, 1.0 right)
        float edgeDist = abs(v_uv.x - 0.5) * 2.0; // 0.0 at center, 1.0 at outer fringe

        // Organic edge jaggedness and natural erosion
        float edgeErosion = noise3d(v_worldPos * 2.6) * 0.35 + sin(v_worldPos.x * 4.2 + v_worldPos.z * 3.8) * 0.15;
        float stoneFactor = smoothstep(0.88 + edgeErosion * 0.4, 0.38, edgeDist);
        float fringeDirt = smoothstep(1.0, 0.65, edgeDist);

        vec3 pScale = p * 1.8; // Cobblestones grid
        vec2 cell = voronoi2d(pScale.xz + sin(pScale.y * 0.5) * 0.1);
        float stoneDist = cell.x;
        float isGap = smoothstep(0.04, 0.18, stoneDist);

        float rockDetails = sin(pScale.x * 12.0) * cos(pScale.z * 12.0) * 0.5 + 0.5;
        vec3 stoneColor = mix(vec3(0.20, 0.18, 0.15), vec3(0.32, 0.28, 0.24), rockDetails * 0.6);
        vec3 gapColor = vec3(0.07, 0.05, 0.04);
        vec3 roadCore = mix(gapColor, stoneColor, isGap);

        // Organic edge transition: stone -> dark wet dirt -> mossy green fringe -> terrain
        vec3 wetDirtColor = vec3(0.10, 0.08, 0.06);
        vec3 mossBorderColor = vec3(0.12, 0.32, 0.10);

        vec3 roadBlended = mix(wetDirtColor, roadCore, stoneFactor);
        roadBlended = mix(mossBorderColor, roadBlended, fringeDirt);

        albedo = roadBlended * u_baseColor * 1.6;
        roughness = mix(0.82, 0.28, stoneFactor * isGap);
        metallic = 0.05;
        clearCoat = 0.55 * stoneFactor;

        // High-fidelity normal bump for realistic stone bevels and eroded jagged edges
        float heightMap = mix(-0.25, rockDetails * 0.12, stoneFactor * isGap) - (1.0 - stoneFactor) * 0.15;
        N = perturbNormal(N, v_worldPos, heightMap, bumpScale * 2.8);
    }
    else if (u_matType == 18) {
        // 18. ANCIENT FOREST MOSS-COVERED BOULDER
        // Multi-frequency noise for deep rock stratification and moss growth
        float rockPattern = noise3d(p * scale * 0.4) * 0.5 + 0.5;
        float mossGrowth = noise3d(p * scale * 1.5 + vec3(0.0, u_time * 0.05, 0.0)) * 0.5 + 0.5;
        
        // Base rock color: cool slate grey
        vec3 rockColor = mix(vec3(0.22, 0.23, 0.25), vec3(0.35, 0.36, 0.38), rockPattern);
        // Moss color: rich organic forest green
        vec3 mossColor = vec3(0.12, 0.38, 0.08);
        
        // Moss grows on upper-facing surfaces (N.y > 0.25)
        float mossFactor = smoothstep(0.25, 0.75, N.y) * smoothstep(0.3, 0.8, mossGrowth);
        
        albedo = mix(rockColor, mossColor, mossFactor) * u_baseColor * 1.4;
        roughness = mix(0.42, 0.88, mossFactor); // reflective slate facets beneath soft moss
        metallic = 0.03;
        clearCoat = mix(0.35, 0.0, mossFactor);
        
        // Rich high-resolution normal perturbation for rock facets
        float heightMapDistort = rockPattern * 0.15 - mossFactor * 0.05;
        N = perturbNormal(N, v_worldPos, heightMapDistort, bumpScale * 2.2);
    }
    else if (u_matType == 19) {
        // 19. INTERESTING GRADIENT VIBRANT SWAYING GRASS SHADER
        // Create a beautiful gradient from roots to tips, with highlighting sun gleams and translucency!
        float heightFactor = v_worldPos.y * 1.2; // 0 at ground, up to ~1 at tips
        
        vec3 rootColor = vec3(0.04, 0.18, 0.05); // Deep dark forest roots
        vec3 tipColor = vec3(0.25, 0.68, 0.12);  // Bright vibrant sunlit grass tips
        
        vec3 baseGrass = mix(rootColor, tipColor, clamp(heightFactor, 0.0, 1.0));
        
        // Add dynamic wind shimmer highlight at the tips
        float shimmer = sin(u_time * 4.0 + v_worldPos.x + v_worldPos.z) * 0.5 + 0.5;
        vec3 sunGleam = vec3(0.48, 0.85, 0.22);
        
        albedo = mix(baseGrass, sunGleam, shimmer * heightFactor * 0.35) * u_baseColor * 1.5;
        roughness = mix(0.95, 0.75, heightFactor); // rough roots, shinier tips
        metallic = 0.0;
    }
    else if (u_matType == 20) {
        // 20. ADVANCED PHYSICAL DYNAMIC WATER SIMULATION
        // River current flow along coordinate V
        float flowSpeed = 0.95;
        vec2 flowUV = v_uv;
        flowUV.y += u_time * flowSpeed * 0.12;

        // 4 Harmonic Gerstner wave fronts creating realistic water interference swells
        vec2 w1 = vec2(0.707, -0.707);
        vec2 w2 = vec2(-0.5, 0.866);
        vec2 w3 = vec2(0.8, 0.6);
        vec2 w4 = vec2(-0.9, -0.4);

        float phase1 = dot(v_worldPos.xz, w1) * 1.6 - u_time * 2.2;
        float phase2 = dot(v_worldPos.xz, w2) * 2.8 + u_time * 1.9;
        float phase3 = dot(v_worldPos.xz, w3) * 5.2 - u_time * 3.4;
        float phase4 = dot(v_worldPos.xz, w4) * 9.0 + u_time * 4.6;

        float waveHeight = sin(phase1) * 0.035 + cos(phase2) * 0.022 + sin(phase3) * 0.012 + cos(phase4) * 0.006;

        // Analytical wave normal perturbation (accurate partial derivatives dH/dx and dH/dz)
        float dHdx = w1.x * cos(phase1) * 0.055 - w2.x * sin(phase2) * 0.045 + w3.x * cos(phase3) * 0.035;
        float dHdz = w1.y * cos(phase1) * 0.055 - w2.y * sin(phase2) * 0.045 + w3.y * cos(phase3) * 0.035;
        vec3 waveNormal = normalize(vec3(-dHdx * 3.5, 1.0, -dHdz * 3.5));
        N = normalize(mix(N, waveNormal, 0.85));

        // Animated sunlight caustics refracted through the water
        vec2 caustUv1 = v_worldPos.xz * 1.35 + vec2(u_time * 0.12, -u_time * 0.09);
        vec2 caustUv2 = v_worldPos.xz * 1.65 + vec2(-u_time * 0.08, u_time * 0.14);
        float caust1 = pow(voronoi2d(caustUv1).x, 2.2);
        float caust2 = pow(voronoi2d(caustUv2).x, 2.2);
        float caustics = (caust1 + caust2) * 1.4;

        // Shoreline / Bank foam and rapids
        float bankProximity = min(v_uv.x, 1.0 - v_uv.x); // 0 at bank edges, 0.5 in center
        float foamNoise = noise3d(v_worldPos * 3.5 + vec3(0.0, u_time * 0.8, 0.0)) * 0.5 + 0.5;
        float bankFoam = smoothstep(0.24, 0.03, bankProximity + (foamNoise - 0.5) * 0.12);

        // Water depth gradient: deep sapphire in channel, azure turquoise in shallows
        vec3 deepColor = vec3(0.02, 0.14, 0.25);
        vec3 shallowColor = vec3(0.06, 0.42, 0.50);
        vec3 foamColor = vec3(0.88, 0.96, 1.0);

        float depthFactor = smoothstep(0.0, 0.4, bankProximity);
        vec3 waterBase = mix(shallowColor, deepColor, depthFactor);

        // Add caustics shimmering beneath the surface
        waterBase += vec3(0.12, 0.28, 0.32) * caustics;

        // Blend surface foam at river banks and wave crests
        float crestFoam = smoothstep(0.045, 0.065, waveHeight) * 0.6;
        float totalFoam = clamp(bankFoam + crestFoam, 0.0, 1.0);

        albedo = mix(waterBase, foamColor, totalFoam);
        roughness = mix(0.02, 0.26, totalFoam); // mirror-smooth reflective water, slightly diffuse foam
        metallic = 0.12;
        clearCoat = 1.0;
    }
    else if (u_matType == 21) {
        // 21. HIGH-FIDELITY PROCEDURAL FOREST FLOOR TERRAIN
        // Rich, multi-frequency micro-grass blades, moss clumps, and fertile soil tones
        vec2 floorUV = v_worldPos.xz * 3.8;
        
        // Multi-layered organic color noise
        float colNoise1 = noise3d(vec3(v_worldPos.xz * 0.04, u_time * 0.015));
        float colNoise2 = noise3d(vec3(v_worldPos.xz * 0.28, 0.0));
        
        // Base dark organic soil, moss, and dense clover tones
        vec3 forestBase = vec3(0.05, 0.09, 0.06);
        vec3 cloverGreen = vec3(0.12, 0.26, 0.14);
        vec3 vibrantMoss = vec3(0.16, 0.36, 0.18);
        vec3 dryEarth    = vec3(0.08, 0.06, 0.04);
        
        vec3 terrainColor = mix(cloverGreen, vibrantMoss, colNoise1);
        terrainColor = mix(dryEarth, terrainColor, 0.88 - colNoise2 * 0.15);
        
        // Generate high-density Voronoi micro-blades
        vec2 voronoiGrass = voronoi2d(floorUV * 8.0);
        float bladeMask = smoothstep(0.12, 0.88, voronoiGrass.x);
        
        // Add random blade variations & micro-highlights
        float bladeHue = sin(voronoiGrass.y * 64.0) * 0.5 + 0.5;
        vec3 grassBladeCol = mix(cloverGreen * 0.65, vibrantMoss * 1.4, bladeHue);
        
        // Combine soil foundation and dynamic grass blade layers
        albedo = mix(terrainColor, grassBladeCol, bladeMask * 0.78) * (u_baseColor * 2.2);
        
        // Perturb normals to make the ground appear beautifully bumpy and lush instead of flat
        float normalPerturb = voronoiGrass.x * 0.22 + colNoise1 * 0.08;
        N = perturbNormal(N, v_worldPos, normalPerturb, bumpScale * 2.8);
        
        roughness = mix(0.68, 0.38, bladeMask);
        metallic = 0.02;
        clearCoat = 0.32 * bladeMask;
    }
    else if (u_matType == 22) {
        // 22. COMPACT, HIGH-EMISSION PROCEDURAL FIREBALL WITH RICH YELLOW & RED GLOW
        vec3 localP = v_localPos;
        float r = length(localP); // 0.0 at core, 1.0 at outer shell
        float t = u_time * 6.5;
        
        // Continuous fluid organic flame noise swirling around local coordinate frame
        vec3 swirlCoord = localP * 3.4 + vec3(sin(t * 1.8) * 0.35, cos(t * 1.4) * 0.35, -t * 2.6);
        float n1 = noise3d(swirlCoord);
        float n2 = noise3d(swirlCoord * 2.2 + vec3(0.0, -t * 3.6, 0.0));
        float flameTurb = n1 * 0.65 + n2 * 0.35;
        
        // Heat distribution: blistering hot molten core -> vibrant fiery mid-shell -> deep crimson licking boundary
        float coreMask = clamp(1.0 - r * 1.12 + flameTurb * 0.42, 0.0, 1.0);
        
        // Rich high-contrast palette:
        // Hot White-Yellow Core: vec3(4.8, 4.2, 1.4)
        // Blazing Golden Yellow: vec3(4.0, 2.8, 0.25)
        // Molten Flame Orange: vec3(3.4, 1.2, 0.04)
        // Deep Glowing Crimson Red: vec3(2.4, 0.14, 0.01)
        // Smoky Dark Edge: vec3(0.18, 0.02, 0.005)
        vec3 colCore = vec3(4.8, 4.2, 1.4);
        vec3 colYellow = vec3(4.0, 2.8, 0.25);
        vec3 colOrange = vec3(3.4, 1.2, 0.04);
        vec3 colRed = vec3(2.4, 0.14, 0.01);
        vec3 colSmoke = vec3(0.18, 0.02, 0.005);
        
        vec3 flameCol;
        if (coreMask > 0.72) {
            flameCol = mix(colYellow, colCore, (coreMask - 0.72) / 0.28);
        } else if (coreMask > 0.42) {
            flameCol = mix(colOrange, colYellow, (coreMask - 0.42) / 0.30);
        } else if (coreMask > 0.15) {
            flameCol = mix(colRed, colOrange, (coreMask - 0.15) / 0.27);
        } else {
            flameCol = mix(colSmoke, colRed, coreMask / 0.15);
        }
        
        // Modulate with baseColor tint if provided (e.g. blue fire for Frost projectile)
        if (length(u_baseColor - vec3(1.0)) > 0.08) {
            flameCol *= (u_baseColor * 1.25);
        }
        
        albedo = flameCol * 0.28;
        // Intense emissive burst of yellow and red
        emissive = flameCol * (3.8 + sin(t * 4.2) * 0.6);
        // Cheap, fast glowing Fresnel edge on projectile surface
        float projFresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        emissive += mix(flameCol, vec3(1.0, 0.95, 0.7), 0.5) * (projFresnel * 3.5);
        roughness = 0.04;
        metallic = 0.0;
        clearCoat = 0.6;
    }
    else if (u_matType == 25) {
        // 25. VOLUMETRIC HOLOGRAPHIC MAGIC & RUNIC LATTICE (with vertical scanlines, chromatic edge fresnel, and interference)
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);
        float scanline = sin(v_worldPos.y * 32.0 - u_time * 5.5) * 0.5 + 0.5;
        scanline = pow(scanline, 2.5);
        float interference = sin((v_worldPos.x + v_worldPos.z) * 16.0 + u_time * 3.5) * 0.15;
        vec3 holoTint = (length(u_baseColor - vec3(1.0)) > 0.05) ? u_baseColor : vec3(0.12, 0.88, 0.98);
        vec3 holoEdge = vec3(fresnel * 0.35, fresnel * 1.15, fresnel * 1.65);
        albedo = holoTint * 0.35;
        emissive = (holoTint * (0.95 + scanline * 0.95 + interference) + holoEdge * 2.8) * 1.65;
        roughness = 0.08;
        metallic = 0.95;
        clearCoat = 0.85;
    }

    // Blend optional 2D Texture Maps if active
    if (u_useTexMaps > 0) {
        vec2 texUv = v_uv;
        if (u_uvScale.x > 0.001 && u_uvScale.y > 0.001) {
            texUv = v_uv * u_uvScale + u_uvOffset;
        }
        vec4 texAlb = texture(u_albedoMap, texUv);
        if (length(u_baseColor - vec3(1.0)) < 0.05) {
            albedo = texAlb.rgb;
        } else {
            albedo = mix(texAlb.rgb, texAlb.rgb * u_baseColor, 0.35);
        }
        if (u_clearCoat > 0.05) {
            roughness = clamp(u_roughness, 0.25, 0.95);
            metallic = clamp(u_metallic, 0.0, 0.85);
        } else {
            roughness = clamp(u_roughness, 0.65, 0.95);
            metallic = clamp(u_metallic, 0.0, 0.04);
        }
    }

    // -------------------------------------------------------------
    // PBR LIGHTING EVALUATION
    // -------------------------------------------------------------
    float NoV = abs(dot(N, V)) + 1e-5;
    vec3 F0 = mix(vec3(0.04), albedo, metallic);
    vec3 Lo = vec3(0.0);

    // 1. Direct Key Light
    vec3 L1 = (length(u_lightDir) > 0.001) ? normalize(u_lightDir) : normalize(vec3(2.5, 4.0, 3.0));
    vec3 lCol1 = (length(u_lightColor) > 0.001) ? u_lightColor : vec3(2.8, 2.7, 2.5);
    vec3 H1 = normalize(V + L1);
    float NdotL1 = max(dot(N, L1), 0.0);

    if (NdotL1 > 0.0) {
        float NDF = DistributionGGX(max(dot(N, H1), 0.0), max(roughness, 0.04));
        float G = GeometrySmith(N, V, L1, max(roughness, 0.04));
        vec3 F = FresnelSchlick(max(dot(H1, V), 0.0), F0);

        vec3 specular = (NDF * G * F) / (4.0 * NoV * NdotL1 + 0.0001);
        if (clearCoat > 0.0) {
            float NDFc = DistributionGGX(max(dot(N, H1), 0.0), clearCoatRoughness);
            float Gc = GeometrySmith(N, V, L1, clearCoatRoughness);
            vec3 Fc = FresnelSchlick(max(dot(H1, V), 0.0), vec3(0.04)) * clearCoat;
            specular += (NDFc * Gc * Fc) / (4.0 * NoV * NdotL1 + 0.0001);
        }

        vec3 kS = F;
        vec3 kD = (vec3(1.0) - kS) * (1.0 - metallic);
        Lo += (kD * albedo / PI + specular) * lCol1 * NdotL1;
    }

    // 2. Secondary Fill Light
    vec3 L2 = (length(u_fillLightDir) > 0.001) ? normalize(u_fillLightDir) : normalize(vec3(-3.0, -1.0, -2.0));
    vec3 lCol2 = (length(u_fillLightColor) > 0.001) ? u_fillLightColor : vec3(0.4, 0.55, 0.75);
    vec3 H2 = normalize(V + L2);
    float NdotL2 = max(dot(N, L2), 0.0);

    if (NdotL2 > 0.0) {
        float NDF2 = DistributionGGX(max(dot(N, H2), 0.0), max(roughness, 0.04));
        float G2 = GeometrySmith(N, V, L2, max(roughness, 0.04));
        vec3 F2 = FresnelSchlick(max(dot(H2, V), 0.0), F0);

        vec3 specular2 = (NDF2 * G2 * F2) / (4.0 * NoV * NdotL2 + 0.0001);
        vec3 kS2 = F2;
        vec3 kD2 = (vec3(1.0) - kS2) * (1.0 - metallic);
        Lo += (kD2 * albedo / PI + specular2) * lCol2 * NdotL2 * 0.45;
    }

    // 3. Dynamic Point & Spheric Area Light Entities
    for (int i = 0; i < 6; i++) {
        if (i >= u_numPointLights) break;
        vec3 lightVec = u_pointLights[i].pos - v_worldPos;
        float dist = length(lightVec);
        float maxR = max(u_pointLights[i].radius, 1.0);
        if (dist > maxR * 3.5) continue;
        
        vec3 Lp = normalize(lightVec);
        float atten = u_pointLights[i].intensity / (1.0 + 0.1 * dist + 0.04 * dist * dist);
        float falloff = clamp(1.0 - pow(dist / (maxR * 3.5), 4.0), 0.0, 1.0);
        atten *= falloff * falloff;
        
        vec3 Hp = normalize(V + Lp);
        float NdotLp = max(dot(N, Lp), 0.0);
        if (NdotLp > 0.0) {
            float NDFp = DistributionGGX(max(dot(N, Hp), 0.0), max(roughness, 0.04));
            float Gp = GeometrySmith(N, V, Lp, max(roughness, 0.04));
            vec3 Fp = FresnelSchlick(max(dot(Hp, V), 0.0), F0);
            vec3 specularP = (NDFp * Gp * Fp) / (4.0 * NoV * NdotLp + 0.0001);
            vec3 kSp = Fp;
            float diffuseWeightP = max(1.0 - metallic, 0.45);
            vec3 kDp = (vec3(1.0) - kSp) * diffuseWeightP;
            float wrapNdotLp = max(dot(N, Lp) * 0.8 + 0.2, 0.0);
            Lo += (kDp * albedo / PI * wrapNdotLp + specularP * NdotLp) * u_pointLights[i].color * atten;
        }
    }

    // 4. Dynamic Spot Light Entities (Consistent Omnidirectional Visibility & Target Focused)
    for (int i = 0; i < 4; i++) {
        if (i >= u_numSpotLights) break;
        vec3 lightVec = u_spotLights[i].pos - v_worldPos;
        float dist = length(lightVec);
        vec3 Ls = normalize(lightVec);
        vec3 spotDir = length(u_spotLights[i].dir) > 0.001 ? normalize(u_spotLights[i].dir) : vec3(0.0, -1.0, 0.0);
        float spotCos = dot(-Ls, spotDir);
        
        if (spotCos < u_spotLights[i].outerCutoff) continue;
        
        float spotFactor = smoothstep(u_spotLights[i].outerCutoff, u_spotLights[i].cutoff, spotCos);
        float atten = u_spotLights[i].intensity / (1.0 + 0.08 * dist + 0.02 * dist * dist) * spotFactor;
        
        vec3 Hs = normalize(V + Ls);
        float NdotLs = max(dot(N, Ls), 0.0);
        float wrapNdotLs = max(dot(N, Ls) * 0.75 + 0.25, 0.0);
        float NDFs = DistributionGGX(max(dot(N, Hs), 0.0), max(roughness, 0.04));
        float Gs = GeometrySmith(N, V, Ls, max(roughness, 0.04));
        vec3 Fs = FresnelSchlick(max(dot(Hs, V), 0.0), F0);
        vec3 specularS = (NDFs * Gs * Fs) / (4.0 * NoV * NdotLs + 0.0001);
        if (u_useTexMaps > 0) {
            specularS *= 0.06;
        }
        vec3 kSs = Fs;
        float diffuseWeightS = max(1.0 - metallic, 0.45);
        vec3 kDs = (vec3(1.0) - kSs) * diffuseWeightS;
        Lo += (kDs * albedo / PI * wrapNdotLs + specularS * NdotLs) * u_spotLights[i].color * atten;
    }

    // 5. Filament IBL Hemisphere Ambient
    vec3 R = reflect(-V, N);
    vec3 skyColor = mix(vec3(0.012, 0.018, 0.030), vec3(0.06, 0.10, 0.16), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 groundColor = vec3(0.008, 0.006, 0.004);
    vec3 iblDiffuse = mix(groundColor, skyColor, N.y * 0.5 + 0.5) * albedo * (1.0 - metallic) * ao;

    vec3 iblSpecularColor = mix(vec3(0.02, 0.03, 0.06), vec3(0.20, 0.28, 0.38), clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 iblFresnel = FresnelSchlick(NoV, F0);
    vec3 iblSpecular = iblSpecularColor * iblFresnel * (1.0 - roughness * 0.75);

    if (clearCoat > 0.0) {
        vec3 clearCoatFresnel = FresnelSchlick(NoV, vec3(0.04)) * clearCoat;
        iblSpecular += iblSpecularColor * clearCoatFresnel * 0.8;
    }

    // Atmospheric ambient + crisp specular reflections
    float ambScale = clamp(length(u_lightColor) * 2.0, 0.15, 1.0);
    vec3 color = Lo + iblDiffuse * 0.35 * ambScale + iblSpecular * 1.15 + emissive;

    // HDR Reinhard Tone Mapping & Gamma Correction
    color = color / (color + vec3(1.0));
    color = pow(color, vec3(1.0 / 2.2));

    float finalPbrAlpha = (u_alpha > 0.0001) ? clamp(u_alpha, 0.0, 1.0) : 1.0;
    fragColor = vec4(color, finalPbrAlpha);
}
`;

export const FS_WIREFRAME = `#version 300 es
precision highp float;

in vec3 v_barycentric;
in vec3 v_normal;
uniform vec3 u_baseColor;

out vec4 fragColor;

void main() {
    float baryEdge = 1.0;
    if (length(v_barycentric) > 0.05) {
        vec3 d = fwidth(v_barycentric);
        vec3 a3 = smoothstep(vec3(0.0), d * 1.5, v_barycentric);
        baryEdge = min(min(a3.x, a3.y), a3.z);
    }
    
    // Screen-space geometric normal edge detection for all geometry
    vec3 nD = fwidth(normalize(v_normal));
    float normEdge = clamp(length(nD) * 1.8, 0.0, 1.0);
    float edgeFactor = min(baryEdge, 1.0 - normEdge);
    
    vec3 baseCol = (length(u_baseColor) > 0.01) ? u_baseColor : vec3(0.12, 0.25, 0.35);
    vec3 faceColor = baseCol * 0.20;
    vec3 edgeColor = vec3(0.25, 0.90, 1.0);
    
    fragColor = vec4(mix(edgeColor, faceColor, clamp(edgeFactor, 0.0, 1.0)), 1.0);
}
`;

export const FS_NORMALS = `#version 300 es
precision highp float;

in vec3 v_normal;
out vec4 fragColor;

void main() {
    vec3 n = normalize(v_normal) * 0.5 + 0.5;
    fragColor = vec4(n, 1.0);
}
`;

export const FS_HOLOGRAM = `#version 300 es
precision highp float;

in vec3 v_worldPos;
in vec3 v_normal;
uniform vec3 u_camPos;
uniform vec3 u_baseColor;
uniform highp float u_time;

out vec4 fragColor;

void main() {
    vec3 N = normalize(v_normal);
    vec3 V = (length(u_camPos - v_worldPos) > 0.001) ? normalize(u_camPos - v_worldPos) : vec3(0.0, 1.0, 0.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
    float scanline = sin(v_worldPos.y * 32.0 - u_time * 5.5) * 0.5 + 0.5;
    scanline = pow(scanline, 3.0);
    
    vec3 baseCol = (length(u_baseColor) > 0.01) ? u_baseColor : vec3(0.05, 0.85, 0.95);
    vec3 glow = baseCol * (fresnel * 1.6 + scanline * 0.5 + 0.2);
    fragColor = vec4(glow, 0.92);
}
`;

// Ultra-Fast Low-Cost Material Shader for Mobile Browsers & High FPS Arena Play (Zero Procedural Noise ALU)
export const FS_CHEAP_FPS = `#version 300 es
precision mediump float;
precision highp int;

in vec3 v_worldPos;
in vec3 v_normal;
in vec2 v_uv;
in vec3 v_localPos;

uniform vec3 u_baseColor;
uniform float u_roughness;
uniform float u_metallic;
uniform highp int u_matType;
uniform float u_alpha;
uniform highp float u_time;
uniform vec3 u_camPos;
uniform vec3 u_lightDir;
uniform vec3 u_lightColor;
uniform sampler2D u_albedoMap;
uniform int u_useTexMaps;

struct PointLight {
    vec3 pos;
    vec3 color;
    float intensity;
    float radius;
};
struct SpotLight {
    vec3 pos;
    vec3 dir;
    vec3 color;
    float intensity;
    float cutoff;
    float outerCutoff;
};

uniform int u_numPointLights;
uniform PointLight u_pointLights[6];
uniform int u_numSpotLights;
uniform SpotLight u_spotLights[4];

out vec4 fragColor;

void main() {
    vec3 N = normalize(v_normal);
    vec3 V = (length(u_camPos - v_worldPos) > 0.001) ? normalize(u_camPos - v_worldPos) : vec3(0.0, 1.0, 0.0);

    vec3 baseColor = (length(u_baseColor) > 0.001) ? u_baseColor : vec3(0.8, 0.8, 0.8);
    if (u_useTexMaps == 1) {
        vec4 texCol = texture(u_albedoMap, v_uv);
        baseColor *= texCol.rgb;
    }

    // Directional Key Light with Smooth Half-Lambert wrap (fast, zero branching, beautiful lighting)
    vec3 L = (length(u_lightDir) > 0.001) ? normalize(u_lightDir) : normalize(vec3(0.4, 0.85, 0.35));
    vec3 lCol = (length(u_lightColor) > 0.001) ? u_lightColor : vec3(1.0, 0.98, 0.94);
    float NdotL = max(dot(N, L), 0.0);

    // Fast Blinn-Phong Specular (Single pow instruction, no microfacet numerical integrations)
    vec3 H = normalize(V + L);
    float NdotH = max(dot(N, H), 0.0);
    float specPower = mix(10.0, 48.0, 1.0 - clamp(u_roughness, 0.0, 1.0));
    float spec = pow(NdotH, specPower) * u_metallic * 0.45;

    // Two-Tone Sky & Ground Ambient Fill
    vec3 ambient = mix(vec3(0.14, 0.16, 0.20), vec3(0.35, 0.38, 0.42), N.y * 0.5 + 0.5);

    vec3 diff = baseColor * (lCol * (NdotL * 0.72 + 0.20) + ambient);
    vec3 col = diff + vec3(spec);

    // Dynamic Point Lights in Cheap/Mobile Shader
    for (int i = 0; i < 6; i++) {
        if (i >= u_numPointLights) break;
        vec3 pVec = u_pointLights[i].pos - v_worldPos;
        float d = length(pVec);
        if (d < u_pointLights[i].radius && u_pointLights[i].intensity > 0.01) {
            vec3 Lp = normalize(pVec);
            float atten = (1.0 - d / u_pointLights[i].radius) * (u_pointLights[i].intensity / (1.0 + 0.1 * d + 0.03 * d * d));
            float pNdotL = max(dot(N, Lp) * 0.75 + 0.25, 0.0);
            vec3 Hp = normalize(V + Lp);
            float pSpec = pow(max(dot(N, Hp), 0.0), specPower) * u_metallic * 0.35;
            col += (baseColor * pNdotL + vec3(pSpec)) * u_pointLights[i].color * atten;
        }
    }

    // Dynamic Spot Lights in Cheap/Mobile Shader
    for (int i = 0; i < 4; i++) {
        if (i >= u_numSpotLights) break;
        vec3 sVec = u_spotLights[i].pos - v_worldPos;
        float d = length(sVec);
        if (u_spotLights[i].intensity > 0.01) {
            vec3 Ls = normalize(sVec);
            vec3 sDir = length(u_spotLights[i].dir) > 0.001 ? normalize(u_spotLights[i].dir) : vec3(0.0, -1.0, 0.0);
            float sCos = dot(-Ls, sDir);
            if (sCos >= u_spotLights[i].outerCutoff) {
                float sFactor = smoothstep(u_spotLights[i].outerCutoff, u_spotLights[i].cutoff, sCos);
                float atten = (u_spotLights[i].intensity / (1.0 + 0.08 * d + 0.02 * d * d)) * sFactor;
                float sNdotL = max(dot(N, Ls) * 0.75 + 0.25, 0.0);
                vec3 Hs = normalize(V + Ls);
                float sSpec = pow(max(dot(N, Hs), 0.0), specPower) * u_metallic * 0.4;
                col += (baseColor * sNdotL + vec3(sSpec)) * u_spotLights[i].color * atten;
            }
        }
    }

    // Fast Glow / Volumetric Holographic Highlight for Magic Spells & Projectiles
    if (u_matType == 25) {
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);
        float scanline = sin(v_worldPos.y * 32.0 - u_time * 5.5) * 0.5 + 0.5;
        scanline = pow(scanline, 2.5);
        float interference = sin((v_worldPos.x + v_worldPos.z) * 16.0 + u_time * 3.5) * 0.15;
        vec3 holoEdge = vec3(fresnel * 0.35, fresnel * 1.15, fresnel * 1.65);
        col = baseColor * (0.90 + scanline * 0.95 + interference) + holoEdge * 2.5;
    } else if (u_matType == 22) {
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        col += mix(baseColor, vec3(1.0, 0.95, 0.7), 0.4) * (fresnel * 3.2);
    } else if (u_matType == 11 || u_matType == 12 || u_matType == 7) {
        float fresnel = 1.0 - max(dot(N, V), 0.0);
        col = baseColor * (1.15 + fresnel * 0.65);
    }

    float finalAlpha = (u_alpha > 0.0001) ? clamp(u_alpha, 0.0, 1.0) : 1.0;
    if (u_matType == 25) {
        // High luminous transparency for volumetric holographic magic lattice & runes
        finalAlpha = min(finalAlpha, 0.38);
    } else if (u_matType == 22) {
        // Ethereal transparency for energy/fire magic bursts
        finalAlpha = min(finalAlpha, 0.50);
    }
    fragColor = vec4(col, finalAlpha);
}
`;

