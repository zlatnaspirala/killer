/** Fullscreen Post-Processing (Kawase Bloom + Volumetric God Rays + Tonemapping) Shaders */

// Post-Processing Quad Vertex Shader (Clip-space Fullscreen Quad)
export const VS_QUAD = `#version 300 es
layout(location = 0) in vec2 a_position;
out vec2 v_uv;
void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// Post-Processing Master Fragment Shader (HZB Depth Pyramid Visualizers, HDR Bloom, & Crepuscular Volumetric God Rays)
export const FS_POSTPROCESS = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_sceneColor;
uniform sampler2D u_sceneDepth;
uniform vec2 u_resolution;
uniform vec3 u_camPos;
uniform vec3 u_sunScreenPos;
uniform highp float u_time;

// HZB uniforms
uniform int u_hzbEnabled;
uniform int u_hzbViewMode; // 0=none, 1=depth-mips, 2=linear-depth, 3=occlusion-boxes, 4=hiz-raymarch, 5=split-view
uniform int u_hzbMipLevel; // 0..4
uniform int u_hzbSteps;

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

// Convert non-linear depth buffer value to linear view depth (near=0.2, far=150.0)
float linearizeDepth(float depth) {
    float near = 0.2;
    float far = 150.0;
    float z_ndc = depth * 2.0 - 1.0;
    return (2.0 * near * far) / (far + near - z_ndc * (far - near));
}

// High-Fidelity Color-Preserving Filmic Tonemapping
// Prevents glowing neon symbols, particles, and colored lasers from blowing out into chalky white/gray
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

    // Saturated chrominance vector (strictly preserves red, green, blue purity)
    vec3 chrom = x / luma;
    vec3 pureColor = chrom * mappedLuma;

    // Per-channel standard curve for soft dynamic compression
    vec3 perChannel = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    // 85% color purity retention keeps vivid primary & secondary color tones intact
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
    vec3 sceneCol = texture(u_sceneColor, uv).rgb;

    // 1. HZB Mip Downsample Emulation & Visualizers (only executed when an HZB debug view mode is active)
    if (u_hzbViewMode > 0) {
        float rawDepth = texture(u_sceneDepth, uv).r;
        float linDepth = linearizeDepth(rawDepth);
        float normDepth = clamp(linDepth / 45.0, 0.0, 1.0);

        float mipDiv = pow(2.0, float(u_hzbMipLevel));
        vec2 mipGrid = floor(uv * (u_resolution / mipDiv)) / (u_resolution / mipDiv);
        
        // Conservative Max-Depth Gather across 2x2 footprint
        vec2 texel = 1.0 / u_resolution;
        float d0 = texture(u_sceneDepth, mipGrid).r;
        float d1 = texture(u_sceneDepth, mipGrid + vec2(texel.x * mipDiv, 0.0)).r;
        float d2 = texture(u_sceneDepth, mipGrid + vec2(0.0, texel.y * mipDiv)).r;
        float d3 = texture(u_sceneDepth, mipGrid + vec2(texel.x * mipDiv, texel.y * mipDiv)).r;
        float hzbDepth = max(max(d0, d1), max(d2, d3));
        float hzbLin = linearizeDepth(hzbDepth);
        float hzbNorm = clamp(hzbLin / 45.0, 0.0, 1.0);

        // Check if view mode is an HZB debug mode
        if (u_hzbViewMode == 1) {
            // Mode 1: HZB Depth Pyramid False-Color Mip Heatmap
            vec3 heat = turboColormap(hzbNorm);
            
            // Overlay mip tile grid borders to clearly show pyramid resolution
            vec2 gridFract = fract(uv * (u_resolution / mipDiv));
            float border = (gridFract.x < 0.05 || gridFract.y < 0.05) ? 0.4 : 0.0;
            heat = mix(heat, vec3(0.0, 0.95, 1.0), border);

            fragColor = vec4(heat, 1.0);
            return;
        } else if (u_hzbViewMode == 2) {
            // Mode 2: Linear Depth Buffer (Near/Far Contrast)
            float contrastDepth = pow(1.0 - normDepth, 1.8);
            fragColor = vec4(vec3(contrastDepth), 1.0);
            return;
        } else if (u_hzbViewMode == 3) {
            // Mode 3: Early-Z Occlusion Culling Bounding Volumes (Green=Passed, Red=Culled)
            vec3 base = sceneCol * 0.45;
            float depthDiff = abs(rawDepth - hzbDepth);
            vec3 cullHighlight = (depthDiff > 0.001) ? vec3(1.0, 0.15, 0.15) : vec3(0.1, 0.95, 0.35);
            float pulse = 0.5 + 0.5 * sin(u_time * 6.0 + uv.y * 30.0);
            fragColor = vec4(mix(base, cullHighlight, 0.65 + 0.35 * pulse), 1.0);
            return;
        } else if (u_hzbViewMode == 4) {
            // Mode 4: Hi-Z SSR Raymarching Heatmap (Sample Density)
            float raySteps = float(u_hzbSteps);
            float sampleDensity = fract(hzbNorm * raySteps * 2.0);
            vec3 rayColor = turboColormap(sampleDensity);
            fragColor = vec4(rayColor, 1.0);
            return;
        } else if (u_hzbViewMode == 5) {
            // Mode 5: Split Screen (Scene Left / HZB Depth Right)
            if (uv.x > 0.5) {
                float splitX = (uv.x - 0.5) * 2.0;
                vec3 heat = turboColormap(hzbNorm);
                vec2 gridFract = fract(vec2(splitX, uv.y) * (u_resolution / mipDiv));
                float border = (gridFract.x < 0.05 || gridFract.y < 0.05) ? 0.4 : 0.0;
                heat = mix(heat, vec3(0.0, 0.95, 1.0), border);
                fragColor = vec4(heat, 1.0);
                return;
            } else if (abs(uv.x - 0.5) < 0.003) {
                // White divider line
                fragColor = vec4(1.0, 1.0, 1.0, 1.0);
                return;
            }
        }
    }

    vec3 finalColor = sceneCol;

    // 2. HDR Multi-Scale Bloom & Glare Pass
    if (u_bloomEnabled == 1) {
        vec3 bloomAccum = vec3(0.0);
        float spread = u_bloomRadius * 0.0035;
        
        // Multi-tap Kawase Blur Kernel
        const int SAMPLES = 8;
        vec2 offsets[8] = vec2[](
            vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(-1.0, 1.0), vec2(1.0, 1.0),
            vec2(-2.0, 0.0), vec2(2.0, 0.0), vec2(0.0, -2.0), vec2(0.0, 2.0)
        );

        for (int i = 0; i < SAMPLES; i++) {
            vec2 sampleUv = uv + offsets[i] * spread;
            vec3 sCol = texture(u_sceneColor, sampleUv).rgb;
            
            // Soft-knee thresholding with configurable sensitivity
            float luma = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
            float softKnee = clamp(luma - u_bloomThreshold, 0.0, max(u_bloomSensitivity * 2.0, 0.01));
            if (luma > u_bloomThreshold) {
                bloomAccum += sCol * softKnee;
            }
        }
        bloomAccum /= float(SAMPLES);

        // Anamorphic horizontal streak
        if (u_bloomAnamorphic == 1) {
            vec3 streak = vec3(0.0);
            for (float x = -6.0; x <= 6.0; x += 1.0) {
                vec2 sUv = uv + vec2(x * spread * 2.5, 0.0);
                vec3 c = texture(u_sceneColor, sUv).rgb;
                float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
                if (l > u_bloomThreshold) streak += c * (l - u_bloomThreshold);
            }
            bloomAccum += (streak / 13.0) * 1.5;
        }

        // Chromatic dispersion (balanced optical fringe without destroying green channel)
        if (u_bloomChromatic == 1) {
            vec3 cR = texture(u_sceneColor, uv + vec2(spread * 1.2, 0.0)).rgb;
            vec3 cB = texture(u_sceneColor, uv - vec2(spread * 1.2, 0.0)).rgb;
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
        
        // Ray direction towards light source
        vec2 rayDir = normalize(deltaUV + vec2(0.0001));
        // Clamp step size to avoid infinite intensity spikes when near sun or massive jumps when far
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
            
            // Sky background (depth ~ 1.0) passes light fully; scene geometry occludes light unless emissive/bright
            float occluder = (sampleDepth > 0.999) ? 1.0 : (dot(sampleScene, vec3(0.2126, 0.7152, 0.0722)) > u_bloomThreshold ? 0.35 : 0.02);
            
            accumulatedRay += occluder * illuminationDecay;
            illuminationDecay *= u_volumetricDecay;
        }

        // Normalize accumulator so step count doesn't scale brightness exponentially
        accumulatedRay = (accumulatedRay / float(marchSteps)) * u_volumetricWeight * 2.5 * visibility;
        
        // Smooth distance falloff from light source center
        float sunRadialGlow = exp(-distToSun * 2.2) * 0.4 * visibility;
        
        vec3 godRays = u_volumetricColor * (accumulatedRay + sunRadialGlow);
        finalColor += godRays;
    }

    // 4. Color-Preserving Filmic Tonemapping (Zero white-out desaturation)
    finalColor = tonemapVivid(finalColor);

    fragColor = vec4(finalColor, 1.0);
}
`;
