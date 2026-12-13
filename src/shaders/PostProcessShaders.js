/** Fullscreen Post-Processing (HZB Depth Pyramid + FXAA + Bloom + Volumetric God Rays + Tonemapping) Shaders */

// Post-Processing Quad Vertex Shader (Clip-space Fullscreen Quad)
export const VS_QUAD = `#version 300 es
layout(location = 0) in vec2 a_position;
out vec2 v_uv;
void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// Post-Processing Master Fragment Shader (HZB Depth Pyramid & Contact Occlusion, FXAA, HDR Small Bloom, & Tonemapping)
export const FS_POSTPROCESS = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_sceneColor;
uniform sampler2D u_sceneDepth;
uniform vec2 u_resolution;
uniform int u_sceneAlreadyTonemapped;
uniform vec3 u_camPos;
uniform vec3 u_sunScreenPos;
uniform highp float u_time;

// HZB uniforms
uniform int u_hzbEnabled;
uniform int u_hzbViewMode; // 0=none, 1=depth-mips, 2=linear-depth, 3=occlusion-boxes, 4=hiz-raymarch, 5=split-view
uniform int u_hzbMipLevel; // 0..4
uniform int u_hzbSteps;

// FXAA uniform
uniform int u_fxaaEnabled;

// Bloom uniforms
uniform int u_bloomEnabled;
uniform float u_bloomThreshold;
uniform float u_bloomSensitivity;
uniform float u_bloomIntensity;
uniform float u_bloomRadius;
uniform int u_bloomAnamorphic;
uniform int u_bloomChromatic;

// Volumetric lights uniforms
uniform int u_volumetricEnabled;
uniform int u_volumetricSamples;
uniform float u_volumetricDensity;
uniform float u_volumetricDecay;
uniform float u_volumetricWeight;
uniform vec3 u_volumetricColor;

out vec4 fragColor;

// Turbo colormap for HZB Depth Pyramid visualization
vec3 turboColormap(float x) {
    x = clamp(x, 0.0, 1.0);
    const vec4 kRedVec4 = vec4(0.13572138, 4.61539260, -42.66032258, 132.13108234);
    const vec4 kGreenVec4 = vec4(0.09140261, 2.19418839, 4.84296658, -14.18503333);
    const vec4 kBlueVec4 = vec4(0.10667330, 12.64194608, -60.58204836, 110.36276771);
    const vec2 kRedVec2 = vec2(-152.94239396, 59.28637943);
    const vec2 kGreenVec2 = vec2(4.27729857, 2.82956604);
    const vec2 kBlueVec2 = vec2(-89.90310912, 27.34824973);

    vec4 v4 = vec4(1.0, x, x * x, x * x * x);
    vec2 v2 = v4.zw * v4.z;

    return clamp(vec3(
        dot(v4, kRedVec4) + dot(v2, kRedVec2),
        dot(v4, kGreenVec4) + dot(v2, kGreenVec2),
        dot(v4, kBlueVec4) + dot(v2, kBlueVec2)
    ), 0.0, 1.0);
}

// Convert non-linear depth buffer value to linear view depth (near=0.1, far=150.0)
float linearizeDepth(float depth) {
    float near = 0.1;
    float far = 150.0;
    float z_ndc = depth * 2.0 - 1.0;
    return (2.0 * near * far) / (far + near - z_ndc * (far - near));
}

float rgbLuma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
}

// Fast Approximate Anti-Aliasing (FXAA 3.11 Edge-Directed Smoothing)
vec3 applyFXAA(sampler2D tex, vec2 uv, vec2 res) {
    vec2 texel = 1.0 / max(res, vec2(1.0));
    vec3 rgbM  = texture(tex, uv).rgb;
    vec3 rgbN  = texture(tex, uv + vec2(0.0, -texel.y)).rgb;
    vec3 rgbS  = texture(tex, uv + vec2(0.0,  texel.y)).rgb;
    vec3 rgbE  = texture(tex, uv + vec2( texel.x, 0.0)).rgb;
    vec3 rgbW  = texture(tex, uv + vec2(-texel.x, 0.0)).rgb;

    float lumaM = rgbLuma(rgbM);
    float lumaN = rgbLuma(rgbN);
    float lumaS = rgbLuma(rgbS);
    float lumaE = rgbLuma(rgbE);
    float lumaW = rgbLuma(rgbW);

    float lumaMin = min(lumaM, min(min(lumaN, lumaS), min(lumaE, lumaW)));
    float lumaMax = max(lumaM, max(max(lumaN, lumaS), max(lumaE, lumaW)));
    float lumaRange = lumaMax - lumaMin;

    // Skip flat surfaces for razor-sharp textures
    if (lumaRange < max(0.0312, lumaMax * 0.125)) {
        return rgbM;
    }

    float lumaNW = rgbLuma(texture(tex, uv + vec2(-texel.x, -texel.y)).rgb);
    float lumaNE = rgbLuma(texture(tex, uv + vec2( texel.x, -texel.y)).rgb);
    float lumaSW = rgbLuma(texture(tex, uv + vec2(-texel.x,  texel.y)).rgb);
    float lumaSE = rgbLuma(texture(tex, uv + vec2( texel.x,  texel.y)).rgb);

    float lumaNS = lumaN + lumaS;
    float lumaWE = lumaW + lumaE;
    float lumaNWSW = lumaNW + lumaSW;
    float lumaNESE = lumaNE + lumaSE;
    float lumaNWNE = lumaNW + lumaNE;
    float lumaSWSE = lumaSW + lumaSE;

    float edgeHorz = abs(-2.0 * lumaW + lumaNWSW) + abs(-2.0 * lumaM + lumaNS) * 2.0 + abs(-2.0 * lumaE + lumaNESE);
    float edgeVert = abs(-2.0 * lumaN + lumaNWNE) + abs(-2.0 * lumaM + lumaWE) * 2.0 + abs(-2.0 * lumaS + lumaSWSE);
    bool isHorizontal = (edgeHorz >= edgeVert);

    float stepLength = isHorizontal ? texel.y : texel.x;
    float luma1 = isHorizontal ? lumaN : lumaW;
    float luma2 = isHorizontal ? lumaS : lumaE;
    float gradient1 = luma1 - lumaM;
    float gradient2 = luma2 - lumaM;

    bool is1Steepest = abs(gradient1) >= abs(gradient2);
    float gradientScaled = 0.25 * max(abs(gradient1), abs(gradient2));

    if (is1Steepest) {
        stepLength = -stepLength;
    }

    vec2 currentUv = uv;
    if (isHorizontal) {
        currentUv.y += stepLength * 0.5;
    } else {
        currentUv.x += stepLength * 0.5;
    }

    vec2 offset = isHorizontal ? vec2(texel.x, 0.0) : vec2(0.0, texel.y);
    float lumaLocalAverage = 0.5 * ((is1Steepest ? luma1 : luma2) + lumaM);

    // Dual-tap tangent edge search
    float lumaEnd1 = rgbLuma(texture(tex, currentUv - offset * 1.5).rgb) - lumaLocalAverage;
    float lumaEnd2 = rgbLuma(texture(tex, currentUv + offset * 1.5).rgb) - lumaLocalAverage;

    // Subpixel edge blend factor
    float lumaAvgCross = (lumaNS + lumaWE) * 0.25;
    float subpixA = clamp(abs(lumaAvgCross - lumaM) / max(lumaRange, 0.0001), 0.0, 1.0);
    float subpixB = (-2.0 * subpixA + 3.0) * subpixA * subpixA;
    float subpixOffset = subpixB * subpixB * 0.75;

    float edgeSign1 = (lumaEnd1 < 0.0) != ((lumaM - lumaLocalAverage) < 0.0) ? 1.0 : 0.0;
    float edgeSign2 = (lumaEnd2 < 0.0) != ((lumaM - lumaLocalAverage) < 0.0) ? 1.0 : 0.0;
    float finalOffset = max(subpixOffset, max(edgeSign1, edgeSign2) * 0.45);

    vec2 aaUv = uv;
    if (isHorizontal) {
        aaUv.y += stepLength * finalOffset;
    } else {
        aaUv.x += stepLength * finalOffset;
    }

    vec3 rgbAA = texture(tex, aaUv).rgb;
    vec3 rgbBlur = (rgbN + rgbS + rgbE + rgbW + rgbM * 2.0) / 6.0;
    return mix(rgbAA, rgbBlur, subpixOffset * 0.35);
}

// High-Fidelity Color-Preserving Filmic Tonemapping
float evalAcesLuma(float x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 tonemapVivid(vec3 x) {
    float luma = dot(x, vec3(0.2126, 0.7152, 0.0722));
    if (luma <= 0.0001) return vec3(0.0);
    float mappedLuma = evalAcesLuma(luma);

    vec3 chrom = x / luma;
    vec3 pureColor = chrom * mappedLuma;
    vec3 perChannel = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    return clamp(mix(pureColor, perChannel, 0.15), 0.0, 1.0);
}

vec3 acesTonemap(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
    vec2 uv = v_uv;
    vec3 sceneCol = (u_fxaaEnabled == 1)
        ? applyFXAA(u_sceneColor, uv, u_resolution)
        : texture(u_sceneColor, uv).rgb;

    float rawDepth = texture(u_sceneDepth, uv).r;
    float linDepth = linearizeDepth(rawDepth);

    // 1. HZB Mip Downsample Emulation & Visualizers (debug view modes)
    if (u_hzbViewMode > 0) {
        float normDepth = clamp(linDepth / 45.0, 0.0, 1.0);

        float mipDiv = pow(2.0, float(u_hzbMipLevel));
        vec2 mipGrid = floor(uv * (u_resolution / mipDiv)) / (u_resolution / mipDiv);
        
        vec2 texel = 1.0 / u_resolution;
        float d0 = texture(u_sceneDepth, mipGrid).r;
        float d1 = texture(u_sceneDepth, mipGrid + vec2(texel.x * mipDiv, 0.0)).r;
        float d2 = texture(u_sceneDepth, mipGrid + vec2(0.0, texel.y * mipDiv)).r;
        float d3 = texture(u_sceneDepth, mipGrid + vec2(texel.x * mipDiv, texel.y * mipDiv)).r;
        float hzbDepth = max(max(d0, d1), max(d2, d3));
        float hzbLin = linearizeDepth(hzbDepth);
        float hzbNorm = clamp(hzbLin / 45.0, 0.0, 1.0);

        if (u_hzbViewMode == 1) {
            vec3 heat = turboColormap(hzbNorm);
            vec2 gridFract = fract(uv * (u_resolution / mipDiv));
            float border = (gridFract.x < 0.05 || gridFract.y < 0.05) ? 0.4 : 0.0;
            heat = mix(heat, vec3(0.0, 0.95, 1.0), border);
            fragColor = vec4(heat, 1.0);
            return;
        } else if (u_hzbViewMode == 2) {
            float contrastDepth = pow(1.0 - normDepth, 1.8);
            fragColor = vec4(vec3(contrastDepth), 1.0);
            return;
        } else if (u_hzbViewMode == 3) {
            vec3 base = sceneCol * 0.45;
            float depthDiff = abs(rawDepth - hzbDepth);
            vec3 cullHighlight = (depthDiff > 0.001) ? vec3(1.0, 0.15, 0.15) : vec3(0.1, 0.95, 0.35);
            float pulse = 0.5 + 0.5 * sin(u_time * 6.0 + uv.y * 30.0);
            fragColor = vec4(mix(base, cullHighlight, 0.65 + 0.35 * pulse), 1.0);
            return;
        } else if (u_hzbViewMode == 4) {
            float raySteps = float(u_hzbSteps);
            float sampleDensity = fract(hzbNorm * raySteps * 2.0);
            vec3 rayColor = turboColormap(sampleDensity);
            fragColor = vec4(rayColor, 1.0);
            return;
        } else if (u_hzbViewMode == 5) {
            if (uv.x > 0.5) {
                float splitX = (uv.x - 0.5) * 2.0;
                vec3 heat = turboColormap(hzbNorm);
                vec2 gridFract = fract(vec2(splitX, uv.y) * (u_resolution / mipDiv));
                float border = (gridFract.x < 0.05 || gridFract.y < 0.05) ? 0.4 : 0.0;
                heat = mix(heat, vec3(0.0, 0.95, 1.0), border);
                fragColor = vec4(heat, 1.0);
                return;
            } else if (abs(uv.x - 0.5) < 0.003) {
                fragColor = vec4(1.0, 1.0, 1.0, 1.0);
                return;
            }
        }
    }

    vec3 finalColor = sceneCol;

    // 1b. Hierarchical Z-Buffer (HZB) Screen-Space Depth Contact Occlusion
    if (u_hzbEnabled == 1 && rawDepth < 0.9992) {
        vec2 texel = 1.0 / max(u_resolution, vec2(1.0));
        vec2 aoDirs[8] = vec2[](
            vec2( 1.5,  0.0), vec2(-1.5,  0.0), vec2( 0.0,  1.5), vec2( 0.0, -1.5),
            vec2( 3.5,  3.5), vec2(-3.5,  3.5), vec2( 3.5, -3.5), vec2(-3.5, -3.5)
        );
        float occ = 0.0;
        float radiusScale = clamp(10.0 / max(linDepth, 0.6), 0.35, 2.2);
        for (int i = 0; i < 8; i++) {
            vec2 sampleUv = clamp(uv + aoDirs[i] * texel * radiusScale, vec2(0.001), vec2(0.999));
            float sLin = linearizeDepth(texture(u_sceneDepth, sampleUv).r);
            float diff = linDepth - sLin;
            // Occlude only from nearby geometry (crevices, corners, floor contact), ignore large depth jumps
            if (diff > 0.03 && diff < 1.35) {
                occ += (1.0 - smoothstep(0.25, 1.35, diff));
            }
        }
        float hzbAo = clamp(1.0 - (occ / 8.0) * 0.42, 0.72, 1.0);
        finalColor *= hzbAo;
    }

    // 2. HDR Multi-Scale Small Bloom & Glare Pass
    if (u_bloomEnabled == 1) {
        vec3 bloomAccum = vec3(0.0);
        float spread = u_bloomRadius * 0.0032;
        
        const int SAMPLES = 8;
        vec2 offsets[8] = vec2[](
            vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0), vec2(1.0, 1.0),
            vec2(-2.0, 0.0), vec2(2.0, 0.0), vec2(0.0, -2.0), vec2(0.0, 2.0)
        );

        for (int i = 0; i < SAMPLES; i++) {
            vec2 sampleUv = clamp(uv + offsets[i] * spread, vec2(0.0), vec2(1.0));
            vec3 sCol = texture(u_sceneColor, sampleUv).rgb;
            
            float luma = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
            float softKnee = clamp(luma - u_bloomThreshold, 0.0, max(u_bloomSensitivity * 2.0, 0.01));
            if (luma > u_bloomThreshold) {
                bloomAccum += sCol * softKnee;
            }
        }
        bloomAccum /= float(SAMPLES);

        if (u_bloomAnamorphic == 1) {
            vec3 streak = vec3(0.0);
            for (float x = -6.0; x <= 6.0; x += 1.0) {
                vec2 sUv = clamp(uv + vec2(x * spread * 2.5, 0.0), vec2(0.0), vec2(1.0));
                vec3 c = texture(u_sceneColor, sUv).rgb;
                float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
                if (l > u_bloomThreshold) streak += c * (l - u_bloomThreshold);
            }
            bloomAccum += (streak / 13.0) * 1.5;
        }

        if (u_bloomChromatic == 1) {
            vec3 cR = texture(u_sceneColor, clamp(uv + vec2(spread * 1.2, 0.0), vec2(0.0), vec2(1.0))).rgb;
            vec3 cB = texture(u_sceneColor, clamp(uv - vec2(spread * 1.2, 0.0), vec2(0.0), vec2(1.0))).rgb;
            float lR = dot(cR, vec3(0.2126, 0.7152, 0.0722));
            float lB = dot(cB, vec3(0.2126, 0.7152, 0.0722));
            if (lR > u_bloomThreshold) bloomAccum.r += cR.r * 0.12;
            if (lB > u_bloomThreshold) bloomAccum.b += cB.b * 0.12;
        }

        finalColor += bloomAccum * u_bloomIntensity;
    }

    // 3. Raymarched Volumetric Lights & Crepuscular God Rays
    if (u_volumetricEnabled == 1 && u_sunScreenPos.z > 0.001) {
        vec2 sunUV = u_sunScreenPos.xy;
        float visibility = u_sunScreenPos.z;
        
        vec2 deltaUV = (uv - sunUV);
        float distToSun = length(deltaUV);
        
        int marchSteps = clamp(u_volumetricSamples, 16, 64);
        vec2 rayDir = normalize(deltaUV + vec2(0.0001));
        float stepLength = min(distToSun, 0.75) / float(marchSteps);
        vec2 stepUV = rayDir * stepLength * u_volumetricDensity;
        
        vec2 curUV = uv;
        float illuminationDecay = 1.0;
        float accumulatedRay = 0.0;

        for (int s = 0; s < 64; s++) {
            if (s >= marchSteps) break;
            curUV -= stepUV;
            if (curUV.x < 0.0 || curUV.x > 1.0 || curUV.y < 0.0 || curUV.y > 1.0) break;

            vec3 sampleScene = texture(u_sceneColor, curUV).rgb;
            float sampleDepth = texture(u_sceneDepth, curUV).r;
            float occluder = (sampleDepth > 0.999) ? 1.0 : (dot(sampleScene, vec3(0.2126, 0.7152, 0.0722)) > u_bloomThreshold ? 0.35 : 0.02);
            
            accumulatedRay += occluder * illuminationDecay;
            illuminationDecay *= u_volumetricDecay;
        }

        accumulatedRay = (accumulatedRay / float(marchSteps)) * u_volumetricWeight * 2.5 * visibility;
        float sunRadialGlow = exp(-distToSun * 2.2) * 0.4 * visibility;
        vec3 godRays = u_volumetricColor * (accumulatedRay + sunRadialGlow);
        finalColor += godRays;
    }

    // PBR scenes are tone-mapped and gamma-encoded by their material shader already.
    finalColor = u_sceneAlreadyTonemapped == 1
        ? clamp(finalColor, 0.0, 1.0)
        : tonemapVivid(finalColor);

    fragColor = vec4(finalColor, 1.0);
}
`;

