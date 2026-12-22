/**
 * c104 Physical Celestial Daylight palette anchored to concept_celestial_palace.webp
 * ("Concept Reference — Atmosphere & Composition").
 *
 * Drives physical sky dome, analytical silver IBL, directional sunlight, hemisphere skylight,
 * height/distance atmospheric fog, volumetric clouds, mirror cloud twins, and avenue sun glint —
 * zero full-screen color-grading tint filter.
 */
export const CELESTIAL_DAYLIGHT_LOOK = {
  id: 'c104',
  label: 'Celestial Daylight · Pale Cerulean Sky, Warm-Lit Silver & Airy White Clouds',
  sceneBg: 0xd9e7f7,
  sky: {
    horizon: 0xe6effa,
    mid: 0x89b3e7,
    zenith: 0x5d8ed5,
    veilStrength: 0.56,
    shadowVeilCool: [0.54, 0.66, 0.87],
    shadowVeilSun: [0.87, 0.88, 0.91],
    litVeilCool: [0.99, 1.00, 1.02],
    litVeilSun: [1.30, 1.18, 0.96],
    sunTint: [1.26, 1.13, 0.90],
    belowTint: [0.81, 0.87, 0.95]
  },
  lights: {
    hemiSky: 0x9bc2f4,
    hemiGround: 0x75849a,
    hemiIntensity: 0.48,
    keyColor: 0xffdcac,
    keyIntensity: 3.85
  },
  ibl: {
    skyTint: [0.85, 0.96, 1.16],
    skyZenithDelta: [-0.14, -0.03, 0.12],
    bounceTint: [0.89, 0.95, 1.04],
    sunLobeTint: [1.06, 1.04, 1.00],
    rimFill: [0.27, 0.34, 0.44],
    irrBase: [0.58, 0.65, 0.77],
    irrUp: [0.06, 0.09, 0.14],
    irrSun: [0.51, 0.50, 0.48]
  },
  fog: {
    horizon: 0xe6effa,
    mid: 0xc0d5f0,
    zenith: 0x74a1de,
    mist: 0xf7f8fc,
    alleyShadow: [0.72, 0.81, 0.95],
    sunScatter: [1.18, 1.10, 0.95]
  },
  clouds: {
    seaShadow: [0.45, 0.57, 0.79],
    seaMid: [0.86, 0.89, 0.95],
    seaLit: [1.18, 1.13, 1.03],
    cumShadow: [0.47, 0.58, 0.79],
    cumMid: [0.87, 0.90, 0.95],
    cumLit: [1.17, 1.12, 1.02],
    fwdScatter: [1.24, 1.13, 0.94],
    stratumShadow: [0.61, 0.72, 0.88],
    stratumLit: [1.02, 1.01, 0.98],
    basePlane: 0xbfd2ea
  },
  fx: {
    courtyardCool: [0.77, 0.85, 0.96],
    courtyardSun: [1.14, 1.07, 0.93],
    shaftTint: [1.12, 1.02, 0.86],
    aveGlint: [1.82, 1.56, 1.14],
    poolBasin: [0.145, 0.18, 0.245]
  },
  grade: {
    contrast: 1.06,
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
