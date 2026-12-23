/**
 * c111 Cinematic Forged .925 Sterling Silver + Pale Celestial Daylight
 * synthesizing the filmic silver luster & tonal harmony of c99/c104 with concept_celestial_palace.webp:
 *
 * 1. Restores Layer-4 wire-roof direct sun + skylight illumination (c110 Layer-4 light culling bug fixed!),
 *    recovering airy luminous translucent silver-lace roofs while preserving true 3D wire-vs-cloud occlusion.
 * 2. Replaces c107-c110's mustard-yellow sun tint (0xffe0b0 @ 4.25) with noble sunlit pearl-champagne
 *    (0xfff1dc @ 3.85) and restores authentic forged-silver metalness (brushed m=0.80, bright m=0.88,
 *    filigree m=0.76, wire m=0.78) so silver gleams like precious metal instead of chalky paint or brass.
 * 3. Preserves pale cerulean sky dome, airy white clouds & wet-avenue sky reflection while keeping
 *    architectural shadows crisp cool-neutral silver-gray with velvety filmic depth (0% dead black, 0 blue dye).
 */
export const CELESTIAL_DAYLIGHT_LOOK = {
  id: 'c111',
  label: 'Celestial Daylight · Cinematic Sterling Silver, Live Wall Mirrors & Zero-Coplanar Walkways',
  sceneBg: 0xd8e6f7,
  sky: {
    horizon: 0xe9f2fb,
    mid: 0x82aee6,
    zenith: 0x568ad4,
    veilStrength: 0.52,
    shadowVeilCool: [0.54, 0.66, 0.87],
    shadowVeilSun: [0.89, 0.90, 0.92],
    litVeilCool: [0.99, 1.00, 1.02],
    litVeilSun: [1.32, 1.22, 1.02],
    sunTint: [1.28, 1.18, 0.97],
    belowTint: [0.84, 0.89, 0.95]
  },
  lights: {
    hemiSky: 0xdce4f0,
    hemiGround: 0x8e939c,
    hemiIntensity: 0.38,
    keyColor: 0xfff3e2,
    keyIntensity: 4.15
  },
  ibl: {
    skyTint: [0.93, 0.97, 1.05],
    skyZenithDelta: [-0.12, -0.04, 0.07],
    bounceTint: [0.88, 0.91, 0.95],
    sunLobeTint: [1.10, 1.07, 1.02],
    rimFill: [0.22, 0.24, 0.26],
    irrBase: [0.46, 0.48, 0.51],
    irrUp: [0.06, 0.07, 0.10],
    irrSun: [0.54, 0.52, 0.49]
  },
  fog: {
    horizon: 0xe8f0fb,
    mid: 0xbfd5f0,
    zenith: 0x709fdd,
    mist: 0xf7f9fd,
    alleyShadow: [0.76, 0.83, 0.93],
    sunScatter: [1.20, 1.14, 1.00]
  },
  clouds: {
    seaShadow: [0.50, 0.61, 0.81],
    seaMid: [0.89, 0.92, 0.97],
    seaLit: [1.23, 1.19, 1.09],
    cumShadow: [0.51, 0.62, 0.81],
    cumMid: [0.90, 0.92, 0.97],
    cumLit: [1.22, 1.18, 1.08],
    fwdScatter: [1.28, 1.19, 1.00],
    stratumShadow: [0.65, 0.74, 0.89],
    stratumLit: [1.12, 1.10, 1.06],
    basePlane: 0xbfd2eb
  },
  fx: {
    courtyardCool: [0.80, 0.86, 0.95],
    courtyardSun: [1.15, 1.10, 0.99],
    shaftTint: [1.14, 1.08, 0.95],
    aveGlint: [1.86, 1.66, 1.26],
    poolBasin: [0.145, 0.17, 0.21]
  },
  materials: {
    gtaoIntensity: 1.16,
    brushed: { color: 0xd6d8dc, metalness: 0.82, roughness: 0.28, envScale: 0.88 },
    bright: { color: 0xecedf0, metalness: 0.90, roughness: 0.16, envScale: 0.98 },
    chrome: { color: 0xededf0, metalness: 0.95, roughness: 0.10, envScale: 1.02 },
    lod1: { color: 0xd6d8dc, metalness: 0.82, roughness: 0.28, envScale: 0.88 },
    pewter: { color: 0x6b6f78, metalness: 0.76, roughness: 0.39, envScale: 0.78 },
    filigree: { metalness: 0.79, roughnessAdd: 0.01, envScale: 0.90, normalScale: 1.38 },
    wire: { color: 0xd2d5dc, metalness: 0.82, roughness: 0.23, envScale: 0.95 },
    stone: { terraceEnv: 0.80, plinthEnv: 0.74, rampEnv: 0.64, rockEnv: 0.68, farEnv: 0.74 }
  },
  grade: {
    contrast: 1.065,
    monoMix: 1.0,
    exposure: 0.86
  }
};

export function resolveLookPreset() {
  return CELESTIAL_DAYLIGHT_LOOK;
}

export function glslVec3(arr) {
  return `vec3(${arr[0].toFixed(4)}, ${arr[1].toFixed(4)}, ${arr[2].toFixed(4)})`;
}
