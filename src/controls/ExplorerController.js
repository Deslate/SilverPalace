import * as THREE from 'three';

export const CAMERA_PRESETS = [
  {
    id: 'arcade',
    label: 'South Silver Arcade',
    pos: [0, 6.6, 193.5],
    lookAt: [0, 18.0, 48],
    fly: false
  },
  {
    id: 'hero_pavilion',
    label: 'Hero Pavilion',
    pos: [-13.2, 11.4, 34.8],
    lookAt: [0.6, 14.5, 15.2],
    fly: true
  },
  {
    id: 'eave_detail',
    label: 'Eave Brackets',
    pos: [-6.4, 12.1, 22.8],
    lookAt: [-2.8, 14.5, 18.2],
    fly: true
  },
  {
    id: 'mirror_cloister',
    label: 'Mirror Cloister',
    pos: [24.8, 14.2, -57.5],
    lookAt: [36.5, 14.4, -66.0],
    fly: false
  },
  {
    id: 'dragon_caisson',
    label: 'Dragon Caisson',
    pos: [0.0, 14.2, -40.5],
    lookAt: [0.0, 22.5, -44.2],
    fly: false
  },
  {
    id: 'upper_gallery',
    label: 'Upper Cloud Gallery',
    pos: [-28.0, 17.1, 4.5],
    lookAt: [4.0, 15.2, -40.0],
    fly: false
  },
  {
    id: 'west_garden',
    label: 'West Mirror Garden',
    pos: [-82.5, 14.4, -30.5],
    lookAt: [-110.0, 14.8, -44.2],
    fly: false
  },
  {
    id: 'east_cloister',
    label: 'Nine-Turn Gallery',
    pos: [94.0, 14.5, -24.0],
    lookAt: [108.0, 22.0, -112.0],
    fly: false
  },
  {
    id: 'sky_bridge',
    label: 'Cloud Sky-Bridge',
    pos: [-12.5, 19.5, -88.0],
    lookAt: [2.0, 21.0, -195.0],
    fly: true
  },
  {
    id: 'imperial_hall',
    label: 'Grand Imperial Hall',
    pos: [0.0, 22.8, -194.0],
    lookAt: [0.0, 34.5, -245.0],
    fly: false
  },
  {
    id: 'summit_panorama',
    label: 'Nine-Tier Summit',
    pos: [-26.0, 62.5, -426.0],
    lookAt: [6.0, 24.0, -140.0],
    fly: true
  },
  {
    id: 'east_citadel',
    label: 'East Cliff Citadel',
    pos: [248.0, 26.8, -110.0],
    lookAt: [286.0, 31.0, -126.0],
    fly: false
  },
  {
    id: 'ne_loop',
    label: 'NE Cloud Loop',
    pos: [208.0, 26.8, -206.0],
    lookAt: [242.0, 29.0, -230.0],
    fly: false
  },
  {
    id: 'west_labyrinth',
    label: 'West Mirror Terrace',
    pos: [-254.0, 26.8, -112.0],
    lookAt: [-290.0, 29.0, -126.0],
    fly: false
  },
  {
    id: 'nw_rotunda',
    label: 'Northwest Rotunda',
    pos: [-206.5, 27.2, -214.0],
    lookAt: [-224.0, 32.0, -214.0],
    fly: false
  },
  {
    id: 'summit_cliff',
    label: 'Cliffside Gallery',
    pos: [71.0, 33.8, -304.0],
    lookAt: [36.0, 39.5, -352.0],
    fly: true
  },
  {
    id: 'north_citadel',
    label: 'North Celestial Keep',
    pos: [-16.0, 62.0, -562.0],
    lookAt: [0.0, 74.0, -660.0],
    fly: true
  },
  {
    id: 'horizon_mirror',
    label: 'Four-Way Horizon',
    pos: [180.0, 224.0, -885.0],
    lookAt: [0.0, 146.0, -1380.0],
    fly: true
  },
  {
    id: 'aerial_realm',
    label: 'Realm Panorama',
    pos: [198.0, 166.0, 174.0],
    lookAt: [-10.0, 36.0, -280.0],
    fly: true
  }
];

/**
 * Geographically continuous cinematic walkthrough route traversing every curated district,
 * closed outer loop, and aerial panorama with ZERO blank-sky transitions or wall clips!
 */
const TOUR_KEYFRAMES = [
  { pos: [0, 6.6, 193.5], target: [0, 18.0, 48] },                // 0: Open-Sky Tiangong Grand Reflection Avenue -> Towering Paifang Gate & Soaring 325m Alpine Acropolis!
  { pos: [0, 6.2, 156], target: [0, 12.6, 48] },                  // 0a: Serene approach savoring wet marble reflections & openwork lotus medallion!
  { pos: [0, 6.3, 124], target: [0, 7.9, 42] },                   // 0b: Gliding calmly beneath the Silver Arcade, Lanterns & Receding Gates!
  { pos: [0, 6.6, 82], target: [0, 9.6, 16] },                    // 0c: Emerging smoothly toward the carved Danbi grand staircase!
  { pos: [0, 8.8, 52.0], target: [0, 13.0, 16.0] },               // 0d: Open Axial Approach over Danbi Staircase!
  { pos: [-12.2, 12.4, 33.5], target: [0.6, 14.2, 15.2] },        // 1: Classical ref8/ref3 Hero Xieshan Pavilion & 2-Story Wing
  { pos: [-7.4, 12.2, 23.6], target: [-2.4, 14.6, 17.8] },        // 2: Clean unobstructed Fluted Column, 3-Seg U-Dougong & Valance Curtain
  { pos: [-2.2, 13.8, 3.5], target: [0.0, 16.5, -44.0] },         // 2b: Open Axial Archway Glide (zero column graze!)
  { pos: [6.5, 14.8, -14.0], target: [0.0, 17.2, -44.0] },        // 3: Open Axial Glide into Central Mirror Courtyard (zero column graze!)
  { pos: [0.0, 14.2, -40.6], target: [0.0, 22.0, -44.2] },        // 4: Ref16 Dragon Caisson, Circular Halo Ring & Luminous Pearl!
  { pos: [12.5, 14.4, -44.0], target: [28.0, 15.0, -58.0] },      // 4b: Clean cardinal East-bay exit from Dragon Pavilion onto East Mirror Cloister (>3.5m column clearance!)
  { pos: [23.8, 14.2, -56.5], target: [36.5, 14.4, -65.5] },      // 5a: Entering East Mirror Cloister — showcasing real-time multi-pane silver glass walls!
  { pos: [24.8, 14.2, -68.0], target: [36.5, 14.4, -76.0] },      // 5b: Gliding along multi-pane real-time mirror wall reflection of courtyard pines & armillary!
  { pos: [-18.0, 14.8, -44.0], target: [-88.0, 14.8, -44.0] },    // 6: Crossing Arched Reflecting-Pool Bridge toward West Garden
  { pos: [-83.0, 15.2, -30.5], target: [-110.0, 15.0, -44.2] },   // 7: West Mirror-Water Garden, Micro-Ripples & 4 Arched Bridges
  { pos: [-246.0, 32.8, -120.0], target: [-280.0, 29.0, -124.0] },// 8: Far-West Mirror-Labyrinth Citadel (clean high clearance over foreground Chiwen ridge!)
  { pos: [-194.0, 28.6, -214.0], target: [-224.0, 31.8, -214.0] },// 9: North-West Walkable Double-Eave Circular Silver Rotunda (clears pines & columns!)
  { pos: [-108.0, 38.0, -154.0], target: [-18.0, 24.0, -172.0] }, // 9b: Elevated Cloud-Chasm Glide from NW Rotunda to Central Sky-Bridges
  { pos: [-14.5, 22.8, -100.0], target: [0.0, 24.5, -220.0] },    // 10: High Clear Overlook over Twin Sky-Bridges, Waterfalls & E-W Cross-Axis!
  { pos: [0.0, 22.8, -194.0], target: [0.0, 34.0, -244.0] },      // 11: Grand 7-Bay Double-Eave Hall + Matte Danbi Ramp + Forecourt Alcoves
  { pos: [46.0, 38.5, -118.0], target: [86.0, 18.0, -64.0] },     // 11b: High Scenic Sweep OVER East Alcove & Chasm (ZERO eave/column graze!)
  { pos: [93.5, 14.5, -24.0], target: [108.0, 22.0, -112.0] },    // 12: East Nine-Turn Covered Gallery & Twin Pool Bridges
  { pos: [158.0, 34.0, -92.0], target: [236.0, 28.0, -124.0] },   // 12b: High Scenic Overflight across East Sky-Bridge Gorge (ZERO terrace corner clip!)
  { pos: [248.0, 26.8, -110.0], target: [286.0, 31.0, -126.0] },  // 13: Far-East Cliff Citadel (东岳三重仙阁)
  { pos: [208.0, 26.8, -206.0], target: [242.0, 29.0, -230.0] },  // 14: North-East Closed Loop Open-Sanctuary Pagoda Terrace
  { pos: [134.0, 39.0, -266.0], target: [62.0, 35.5, -340.0] },   // 14b: Clear High Glide over East Mountain Terrace (ZERO obstacle clip!)
  { pos: [71.0, 33.8, -304.0], target: [36.0, 39.5, -352.0] },    // 15: East Summit Flanking Cliff Gallery & Ascent Staircase
  { pos: [-26.0, 63.0, -425.0], target: [6.0, 24.0, -140.0] },    // 16: Nine-Tier Celestial Summit Panorama & Bold Chiwen/Baoding Crowns!
  { pos: [-16.0, 62.0, -562.0], target: [0.0, 74.0, -660.0] },    // 17: North Beyond-Summit Cloud Bridge & 北溟天阙 Grand Ascent!
  { pos: [6.0, 71.8, -616.0], target: [0.0, 71.2, -662.0] },      // 17b: Heroic Eye-Level-Above-Rails Framing of North Citadel Braziers, Lotus & Real-Time Mirror Wall!
  { pos: [54.0, 110.0, -678.0], target: [0.0, 68.0, -650.0] },    // 17c: Majestic High Aerial Soar OVER North Citadel Roofs & Twin Pagodas!
  { pos: [180.0, 224.0, -885.0], target: [0.0, 146.0, -1380.0] }, // 18: 18-Variant 3-Tone Ink-Wash Mountain Peaks & Folded Mirror Horizon
  { pos: [198.0, 166.0, 174.0], target: [-10.0, 36.0, -280.0] }   // 19: Grand Lush Undulating Mountain Palace Panorama Finale
];

export class ExplorerController {
  constructor(
    camera,
    domElement,
    walkRegistry,
    {
      onStateChange = () => {},
      onToggleUi = () => {},
      onToggleQuality = () => {},
      onPointerLockError = () => {},
      onBeforeCanvasLock = () => false,
      joystickEl = null,
      joyKnobEl = null,
      onFirstTouchAction = null
    } = {}
  ) {
    this.camera = camera;
    this.dom = domElement;
    this.walk = walkRegistry;
    this.onStateChange = onStateChange;
    this.onToggleUi = onToggleUi;
    this.onToggleQuality = onToggleQuality;
    this.onPointerLockError = onPointerLockError;
    this.onBeforeCanvasLock = onBeforeCanvasLock;
    this.joystickEl = joystickEl;
    this.joyKnobEl = joyKnobEl;
    this.onFirstTouchAction = onFirstTouchAction;

    this.eyeHeight = 2.10; // c97 Grounded walking eye height above terraces/stairs (Shift lifts +0.36m into low-altitude ocean-current glide!)
    this.flyMode = false;
    this.tourActive = false;
    this.tourProgress = 0; // 0..1
    this.tourDuration = 66.0; // seconds for full serene grand continuous tour

    this.yaw = 0;
    this.pitch = 0;
    this.keys = new Set();

    // Desktop Pointer Lock state (c100: PC mouse look uses Pointer Lock free-move; no hold-and-drag!)
    this.isMouseDragging = false;
    this.mousePointerId = null;
    this.mouseLastX = 0;
    this.mouseLastY = 0;
    this.pointerLocked = false;
    this._pointerLockAcquiredAt = 0;
    this._lastCanvasPointerType = 'mouse';
    this._lastTouchTime = -1e9;

    // Double-tap Space flight toggle state (debounced against key-repeat, long-press, and flight ascend misfires)
    this._spaceDown = false;
    this._spaceDownTime = 0;
    this._spaceHeldSec = 0;
    this._spaceAscendBlocked = false;
    this._spaceDidAscend = false;
    this._lastSpaceTapEndTime = 0;
    this.spaceTapMaxHoldMs = 220;
    this.spaceDoubleTapWindowMs = 320;
    this.spaceAscendHoldDelayMs = 160;

    // Virtual Joystick + Simultaneous Dual-Touch Look state
    this.joyMaxRadius = 44;
    this.joyDeadzone = 0.12;
    this.joyX = 0; // -1..+1 (strafe left/right)
    this.joyY = 0; // -1..+1 (forward +1 / backward -1)
    this.joyTouchId = null;
    this.joyMousePointerId = null;
    this.lookTouchId = null;
    this.lookLastX = 0;
    this.lookLastY = 0;
    this._touchHintDismissed = false;

    // Ground safety & collision telemetry
    this.lastSafePos = new THREE.Vector3(0, 4.0 + this.eyeHeight, 193.5);
    this.lastEdgeBlocked = false;
    this.lastObstaclePushed = 0;

    // c97 Three-Mode Cohesive Locomotion Architecture:
    //   1) Walk Mode (!flyMode, !Shift): crisp distance-driven step-by-step cadence (heel-strike dip, push-off vault, L/R weight transfer, ZERO mushy sine float, stops immediately on stop!)
    //   2) Shift Ocean-Current Glide (Shift edge triggers IMMEDIATELY on Frame 1 — FOV + sway mode — no waiting for speed buildup; strong comfortable 3D spatial X/Y swell; stationary Shift stays anchored!)
    //   3) Free 3D Flight (flyMode): light airy buoyant suspension with periodic 3D spatial X/Y weave (NO footsteps!)
    //   STRICT RULE across ALL 3 modes: Straight flight/walk & pure mouse/touch look -> Roll === 0.000 deg! ONLY actual lateral input (ArrowLeft/Right, A/D, joystick X) triggers directional roll!
    this.motionConfig = {
      cruiseSpeed: 10.5,             // m/s brisk grounded exploration walk speed on grand palace avenues
      sprintSpeedMult: 2.25,         // 23.6 m/s Shift airy ocean-current glide speed
      freeFlySpeed: 24.0,            // m/s unrestricted 3D flight speed
      freeFlySprintMult: 3.0,
      // Asymmetric physical velocity dynamics (smooth launch & carving, crisp non-drifting stop!)
      accelRate: 8.5,                // 1/s responsive grounded walking start
      sprintAccelRate: 5.2,          // 1/s smooth Shift surge acceleration
      turnVelRateCruise: 10.5,       // 1/s crisp walking direction response
      turnVelRateSprint: 6.2,        // 1/s graceful ocean-current turning arc in Shift glide
      stopBrakeRate: 30.0,           // 1/s crisp stop on full input release (NO prolonged drift!)
      // Terrain altitude spring: crisp grounded stair tracking in walk, buoyant ocean-current follow in Shift!
      walkAltSpringK: 52.0,
      walkAltSpringC: 14.0,
      glideAltSpringK: 32.0,
      glideAltSpringC: 10.8,
      // Instant single-stage Shift edge transition & smooth settle rates
      moveInRate: 8.5,
      moveOutRate: 7.5,
      sprintInRate: 8.0,             // 1/s IMMEDIATE Frame-1 Shift sway mode switch!
      sprintOutRate: 5.2,            // 1/s smooth recovery on Shift release
      sprintThrustInRate: 5.2,
      sprintThrustOutRate: 3.8,
      walkSettleRate: 11.8,          // 1/s responsive natural step rhythm & smooth settle on stop
      glideSettleRate: 10.5,         // 1/s responsive spatial ocean-current tracking
      // Mode 1: Balanced Natural Walking Gait (sweet spot between c98 & c97: clear rhythmic steps + moderate spatial transfer, calm horizon, ZERO roll in ALL walk directions!)
      walkCycleDistM: 10.6,          // m per full L+R 2-step cycle (~1.98 steps/s = 119 spm natural brisk palace stroll at 10.5 m/s)
      walkStepDipY: 0.066,           // -6.6 cm distinct cushioned footfall compression
      walkStepVaultY: 0.052,         // +5.2 cm clear mid-stance vault (~7.5-8.0 cm natural perceptible step cadence!)
      walkWeightShiftX: 0.054,       // ±5.4 cm (~9.8 cm total) comfortable L/R spatial weight shift (clearer than c98, ~60% calmer than c97!)
      walkStrikePitchRad: 0.0028,    // -0.16 deg light grounded footfall feel (avoids c97 strong head-nod shake!)
      walkVaultPitchRad: 0.0012,     // +0.07 deg light push-off poise
      // Mode 2: Shift "Fish Riding an Ocean Current" Glide (stronger unmistakable periodic 3D X/Y spatial offset, ZERO roll!)
      glideWaveFreqY1: 0.74,         // Hz ocean-current vertical swell (~1.35s cycle)
      glideWaveFreqY2: 1.19,         // Hz incommensurate harmonic
      glideWaveFreqX1: 0.62,         // Hz fluid lateral current sweep (~1.61s left-right cycle)
      glideWaveFreqX2: 1.00,
      glideLiftY: 0.34,              // +34 cm buoyant lift off walking eye height into low-altitude glide!
      glideWaveY: 0.28,              // ±28 cm (~54 cm peak-to-peak) unmistakable ocean-current vertical swell
      glideWaveX: 0.42,              // ±42 cm (~80 cm peak-to-peak) unmistakable lateral spatial current weave (collision-probed!)
      glidePitchRad: 0.017,          // ±0.97 deg smooth pitch riding current crest
      stationaryShiftWaveScale: 0.42,// gentle in-place hover-ready float when holding Shift stationary (ZERO physical drift!)
      // Mode 3: Free 3D Flight (light airy buoyant suspension, NO footsteps, ZERO roll on straight flight!)
      freeFlyWaveFreqY1: 0.56,
      freeFlyWaveFreqY2: 0.91,
      freeFlyWaveFreqX1: 0.46,
      freeFlyWaveFreqX2: 0.74,
      freeFlyLiftY: 0.08,
      freeFlyWaveY: 0.19,            // ±19 cm light airy vertical float
      freeFlyWaveX: 0.26,            // ±26 cm light airy lateral spatial weave
      freeFlyPitchRad: 0.009,
      // Longitudinal thrust / brake body inertia (calm during walking, expressive during Shift surge!)
      walkAccelPitchGain: 0.00010,
      accelPitchGain: 0.00042,
      walkAccelSquatGain: 0.0006,
      accelSquatGain: 0.0020,
      // Immediate first-frame Shift FOV expansion & smooth recovery (single-stage, NOT waiting for speed!)
      sprintFovBoostDeg: 7.5,        // Desktop: 48.0 -> 55.5 deg (Frame 1 responds immediately!)
      sprintFovMaxDesktop: 57.0,
      sprintFovMaxPortrait: 79.0,
      fovInRate: 6.5,                // 1/s immediate visible Frame-1 FOV expansion (+0.77 deg on frame 1!)
      fovOutRate: 4.6,               // 1/s smooth recovery on Shift release
      // Gentle strafe-assisted auto-turn & STRICT lateral-input-only roll (ArrowLeft/Right, A/D, joystick X)
      strafeTurnCruiseRadPerSec: 0.42, // ~24.1 deg/s
      strafeTurnSprintRadPerSec: 0.62, // ~35.5 deg/s
      strafeTurnAccelRate: 5.5,
      strafeTurnStopRate: 10.5,
      strafeRollCruiseRad: 0.026,      // ±1.49 deg smooth lateral lean ONLY on lateral movement input
      strafeRollSprintRad: 0.042,      // ±2.41 deg fluid lateral bank ONLY on lateral movement input in Shift
      rollInRate: 6.5,
      rollOutRate: 7.5,
      manualLookSuppressSec: 0.35
    };

    // Physical velocity & separated visual camera offsets (NEVER pollute collision/ground height or user yaw/pitch!)
    this.baseFov = camera.fov || 48;
    this._fovBoost = 0;
    this._velX = 0;
    this._velY = 0;
    this._velZ = 0;
    this._altVelY = 0;
    this._prevPhysSpeed = 0;
    this._accelSmooth = 0;
    this._sprintInputBlend = 0;
    this._appliedPosOffset = new THREE.Vector3();
    this._appliedPitchOffset = 0;
    this._appliedRollOffset = 0;
    this._visY = 0;
    this._visX = 0;
    this._visPitch = 0;
    this._visRoll = 0;
    this._moveBlend = 0;
    this._sprintBlend = 0;
    this._walkStepPhase = 0;
    this._wasWalking = false;
    this._shiftHeld = false;
    this._freePhaseY1 = 0.35;
    this._freePhaseY2 = 0.80;
    this._freePhaseX1 = 0.45;
    this._freePhaseX2 = 0.90;
    this._glidePhaseY1 = 0.65;
    this._glidePhaseY2 = 1.05;
    this._glidePhaseX1 = 0.75;
    this._glidePhaseX2 = 1.15;
    this._strafeTurnVel = 0;
    this._manualLookTimer = 0;
    this._lastPhysSpeed = 0;
    this._lastFloorY = null;
    this._tmpProbe = new THREE.Vector3();

    // Smooth camera jump transition
    this.transition = null;

    // Precompute CatmullRom curves for silky-smooth continuous walkthrough
    this.tourPosCurve = new THREE.CatmullRomCurve3(
      TOUR_KEYFRAMES.map((k) => new THREE.Vector3(...k.pos)),
      false,
      'centripetal',
      0.5
    );
    this.tourTargetCurve = new THREE.CatmullRomCurve3(
      TOUR_KEYFRAMES.map((k) => new THREE.Vector3(...k.target)),
      false,
      'centripetal',
      0.5
    );

    this._tmpFwd = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpLook = new THREE.Vector3();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this._bindEvents();
    this.jumpToPreset('arcade', true);
  }

  _clearAllInputs() {
    this.keys.clear();
    this.isMouseDragging = false;
    this.mousePointerId = null;
    this.joyTouchId = null;
    this.joyMousePointerId = null;
    this.lookTouchId = null;
    this._spaceDown = false;
    this._spaceDownTime = 0;
    this._spaceHeldSec = 0;
    this._spaceAscendBlocked = false;
    this._spaceDidAscend = false;
    this._lastSpaceTapEndTime = 0;
    this._setJoystickVisual(0, 0, false);
  }

  _isEditableTarget(target) {
    if (!target || target.nodeType !== 1) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    if (typeof target.closest === 'function' && target.closest('[contenteditable=""], [contenteditable="true"], [role="textbox"]')) {
      return true;
    }
    return false;
  }

  _handleSpaceDown() {
    const now = performance.now();
    this._spaceDown = true;
    this._spaceDownTime = now;
    this._spaceHeldSec = 0;
    this._spaceDidAscend = false;

    if (this._lastSpaceTapEndTime > 0 && now - this._lastSpaceTapEndTime <= this.spaceDoubleTapWindowMs) {
      // Valid double-tap Space -> toggle Free Flight cleanly & block ascend until Space is released!
      this._lastSpaceTapEndTime = 0;
      if (this.tourActive) this.setTourActive(false);
      this.transition = null;
      this.setFlyMode(!this.flyMode);
      this._spaceAscendBlocked = true;
    } else {
      this._spaceAscendBlocked = false;
    }
  }

  _handleSpaceUp(cancelled = false) {
    if (!this._spaceDown) return;
    const now = performance.now();
    const holdMs = now - this._spaceDownTime;
    if (!cancelled && !this._spaceAscendBlocked && !this._spaceDidAscend && holdMs <= this.spaceTapMaxHoldMs) {
      this._lastSpaceTapEndTime = now;
    } else {
      this._lastSpaceTapEndTime = 0;
    }
    this._spaceDown = false;
    this._spaceHeldSec = 0;
    this._spaceAscendBlocked = false;
    this._spaceDidAscend = false;
  }

  _setJoystickVisual(normX, normY, active) {
    this.joyX = normX;
    this.joyY = normY;
    if (this.joystickEl) {
      this.joystickEl.classList.toggle('active', Boolean(active));
    }
    if (this.joyKnobEl) {
      const px = normX * this.joyMaxRadius;
      const py = -normY * this.joyMaxRadius; // screen Y down -> forward(+1) pushes knob UP
      this.joyKnobEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    }
  }

  _updateJoystickFromClientPoint(clientX, clientY) {
    if (!this.joystickEl) return;
    const rect = this.joystickEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const maxR = Math.max(28, Math.min(this.joyMaxRadius, rect.width * 0.36));
    const clampedDist = Math.min(dist, maxR);
    const ratio = clampedDist / maxR;
    if (ratio < this.joyDeadzone) {
      this._setJoystickVisual(0, 0, true);
      return;
    }
    const scaled = (ratio - this.joyDeadzone) / (1.0 - this.joyDeadzone);
    const ux = dist > 1e-4 ? dx / dist : 0;
    const uy = dist > 1e-4 ? dy / dist : 0;
    // normX: right is +1; normY: up on screen (dy < 0) is forward (+1)
    this._setJoystickVisual(ux * scaled, -uy * scaled, true);
  }

  _isPointInJoystick(clientX, clientY) {
    if (!this.joystickEl) return false;
    const style = window.getComputedStyle(this.joystickEl);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = this.joystickEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const hitR = rect.width * 0.5 + 16; // generous touch hit margin
    return Math.hypot(clientX - cx, clientY - cy) <= hitR;
  }

  _isInteractiveUiTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(
      target.closest('button, a, input, select, textarea, #help-panel, #readme-panel, #places-panel, #menu-panel, #hud-bottom, .hud-top-right, .hud-restore')
    );
  }

  _dismissTouchHintOnce() {
    if (!this._touchHintDismissed) {
      this._touchHintDismissed = true;
      if (this.onFirstTouchAction) this.onFirstTouchAction();
    }
  }

  requestPointerLock() {
    if (this.pointerLocked || !this.dom || typeof this.dom.requestPointerLock !== 'function') return;
    try {
      const p = this.dom.requestPointerLock();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          this.pointerLocked = false;
          document.body.classList.remove('pointer-locked');
          this.onPointerLockError(err);
          this.onStateChange();
        });
      }
    } catch (err) {
      this.pointerLocked = false;
      document.body.classList.remove('pointer-locked');
      this.onPointerLockError(err);
      this.onStateChange();
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
      try {
        document.exitPointerLock();
      } catch {}
    }
  }

  togglePointerLock() {
    if (this.pointerLocked) this.exitPointerLock();
    else this.requestPointerLock();
  }

  setBaseFov(fov) {
    this.baseFov = fov;
    const nextFov = this.baseFov + this._fovBoost;
    if (Math.abs(this.camera.fov - nextFov) > 1e-4) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  _stripVisualOffset() {
    if (
      this._appliedPosOffset.x !== 0 ||
      this._appliedPosOffset.y !== 0 ||
      this._appliedPosOffset.z !== 0
    ) {
      this.camera.position.sub(this._appliedPosOffset);
      this._appliedPosOffset.set(0, 0, 0);
    }
  }

  _resetMotionFeel(resetFov = true) {
    this._stripVisualOffset();
    this._velX = 0;
    this._velY = 0;
    this._velZ = 0;
    this._altVelY = 0;
    this._prevPhysSpeed = 0;
    this._accelSmooth = 0;
    this._sprintInputBlend = 0;
    this._appliedPitchOffset = 0;
    this._appliedRollOffset = 0;
    this._visY = 0;
    this._visX = 0;
    this._visPitch = 0;
    this._visRoll = 0;
    this._moveBlend = 0;
    this._sprintBlend = 0;
    this._walkStepPhase = 0;
    this._wasWalking = false;
    this._shiftHeld = false;
    this._strafeTurnVel = 0;
    this._manualLookTimer = 0;
    this._lastPhysSpeed = 0;
    if (resetFov) {
      this._fovBoost = 0;
      if (Math.abs(this.camera.fov - this.baseFov) > 1e-4) {
        this.camera.fov = this.baseFov;
        this.camera.updateProjectionMatrix();
      }
    }
  }

  getMotionState() {
    const px = this.camera.position.x - this._appliedPosOffset.x;
    const py = this.camera.position.y - this._appliedPosOffset.y;
    const pz = this.camera.position.z - this._appliedPosOffset.z;
    const radToDeg = 180 / Math.PI;
    const locomotionMode = this._shiftHeld
      ? 'shift_glide'
      : this.flyMode
      ? 'free_fly'
      : 'walk';
    return {
      locomotionMode,
      shiftHeld: this._shiftHeld,
      walkStepPhase: +this._walkStepPhase.toFixed(4),
      baseFov: +this.baseFov.toFixed(3),
      currentFov: +this.camera.fov.toFixed(3),
      fovBoost: +this._fovBoost.toFixed(3),
      moveBlend: +this._moveBlend.toFixed(4),
      sprintBlend: +this._sprintBlend.toFixed(4),
      actualSpeed: +this._lastPhysSpeed.toFixed(3),
      strafeTurnVelRad: +this._strafeTurnVel.toFixed(4),
      strafeTurnVelDeg: +(this._strafeTurnVel * radToDeg).toFixed(2),
      visOffsetY: +this._visY.toFixed(4),
      visOffsetX: +this._visX.toFixed(4),
      visPitchDeg: +(this._visPitch * radToDeg).toFixed(3),
      visRollDeg: +(this._visRoll * radToDeg).toFixed(3),
      yaw: +this.yaw.toFixed(4),
      pitch: +this.pitch.toFixed(4),
      physPos: [+px.toFixed(3), +py.toFixed(3), +pz.toFixed(3)],
      camPos: [+this.camera.position.x.toFixed(3), +this.camera.position.y.toFixed(3), +this.camera.position.z.toFixed(3)],
      altitudeAboveFloor: this._lastFloorY !== null ? +(this.camera.position.y - this._lastFloorY).toFixed(3) : null,
      hoverBaseHeight: this.eyeHeight,
      flyMode: this.flyMode,
      edgeBlocked: this.lastEdgeBlocked,
      obstaclePushed: +this.lastObstaclePushed.toFixed(4),
      config: { ...this.motionConfig }
    };
  }

  recoverToSafeGround() {
    this._resetMotionFeel(true);
    const p = this.camera.position;
    const safe = this.walk.findNearestSafePoint(p.x, p.z, p.y - this.eyeHeight);
    this.tourActive = false;
    this.transition = null;
    this.flyMode = false;
    this.camera.position.set(safe.x, safe.y + this.eyeHeight, safe.z);
    this.walk.resolveObstacles(this.camera.position, safe.y, 0.58);
    this.lastSafePos.copy(this.camera.position);
    this._applyOrientation();
    this.onStateChange();
    return { x: +this.camera.position.x.toFixed(2), y: +this.camera.position.y.toFixed(2), z: +this.camera.position.z.toFixed(2) };
  }

  getControlState() {
    return {
      flyMode: this.flyMode,
      tourActive: this.tourActive,
      pointerLocked: this.pointerLocked,
      yaw: +this.yaw.toFixed(4),
      pitch: +this.pitch.toFixed(4),
      joyX: +this.joyX.toFixed(3),
      joyY: +this.joyY.toFixed(3),
      joyTouchActive: this.joyTouchId !== null || this.joyMousePointerId !== null,
      lookTouchActive: this.lookTouchId !== null || this.isMouseDragging,
      joyTouchId: this.joyTouchId,
      lookTouchId: this.lookTouchId,
      heldKeys: Array.from(this.keys),
      spaceDown: this._spaceDown,
      spaceAscendBlocked: this._spaceAscendBlocked,
      spaceDidAscend: this._spaceDidAscend,
      lastEdgeBlocked: this.lastEdgeBlocked,
      lastObstaclePushed: +this.lastObstaclePushed.toFixed(3)
    };
  }

  _bindEvents() {
    // --- 1. Keyboard controls (PC) + Focus/Blur safety ---
    window.addEventListener('keydown', (e) => {
      if (this._isEditableTarget(e.target)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const code = e.code;
      if (code === 'Escape' && this.pointerLocked) {
        this.exitPointerLock();
        return;
      }
      // Prevent browser arrow/space page scrolling & accidental Space activation of focused HUD buttons
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (code === 'Space') {
        if (e.repeat || this._spaceDown) return;
        this.keys.add(code);
        this._handleSpaceDown();
        return;
      }

      this.keys.add(code);

      if (!e.repeat && !e.shiftKey) {
        if (code === 'KeyF') {
          if (this.tourActive) this.setTourActive(false);
          this.transition = null;
          this.setFlyMode(!this.flyMode);
        } else if (code === 'KeyV' || code === 'KeyH') {
          this.onToggleUi();
        } else if (code === 'KeyG') {
          this.onToggleQuality();
        } else if (code === 'KeyR') {
          this.recoverToSafeGround();
        } else if (code === 'KeyL') {
          this.togglePointerLock();
        }
      }

      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'KeyQ' ||
        code === 'KeyE'
      ) {
        if (this.tourActive) this.setTourActive(false);
        this.transition = null;
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      this.keys.delete(code);
      if (code === 'Space') {
        if (!this._isEditableTarget(e.target) && !(e.ctrlKey || e.altKey || e.metaKey)) {
          e.preventDefault();
        }
        this._handleSpaceUp(e.ctrlKey || e.altKey || e.metaKey);
      }
    });

    window.addEventListener('blur', () => this._clearAllInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._clearAllInputs();
    });

    // --- 2. PC Pointer Lock (Click canvas to capture, move mouse freely without holding buttons, ESC to release) ---
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.dom;
      if (this.pointerLocked && !wasLocked) {
        this._pointerLockAcquiredAt = performance.now();
      }
      document.body.classList.toggle('pointer-locked', this.pointerLocked);
      if (!this.pointerLocked) {
        this.isMouseDragging = false;
        this.mousePointerId = null;
      }
      this.onStateChange();
    });
    document.addEventListener('pointerlockerror', () => {
      this.pointerLocked = false;
      document.body.classList.remove('pointer-locked');
      this.onPointerLockError();
      this.onStateChange();
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      const rawDx = e.movementX || 0;
      const rawDy = e.movementY || 0;
      // Ignore occasional browser warp spikes right after pointer lock acquisition
      if (performance.now() - this._pointerLockAcquiredAt < 80 && (Math.abs(rawDx) > 380 || Math.abs(rawDy) > 380)) {
        return;
      }
      const dx = THREE.MathUtils.clamp(rawDx, -220, 220);
      const dy = THREE.MathUtils.clamp(rawDy, -220, 220);
      if (dx === 0 && dy === 0) return;
      if (this.tourActive) this.setTourActive(false);
      this.transition = null;
      this._manualLookTimer = this.motionConfig.manualLookSuppressSec;
      this.yaw -= dx * 0.0024;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0022, -1.35, 1.38);
      this._applyOrientation();
    });

    // Track pointer type on canvas so touch taps never trigger desktop Pointer Lock
    this.dom.addEventListener('pointerdown', (e) => {
      this._lastCanvasPointerType = e.pointerType || 'mouse';
    });

    // User gesture click directly on the canvas captures Pointer Lock (unlocked HUD buttons & popovers are never hijacked)
    this.dom.addEventListener('click', (e) => {
      if (e.button !== 0 || e.target !== this.dom) return;
      if (this.pointerLocked) return;
      if (document.body.classList.contains('mobile-mode')) return;
      if (this._lastCanvasPointerType === 'touch' || performance.now() - this._lastTouchTime < 600) return;
      const hp = document.getElementById('help-panel');
      if (hp && !hp.hidden) return;
      const rp = document.getElementById('readme-panel');
      if (rp && !rp.hidden) return;
      // If a HUD popover (Places / Menu) was open, dismiss it cleanly on first canvas click instead of unexpectedly locking
      if (this.onBeforeCanvasLock()) return;
      this.requestPointerLock();
    });

    // Optional desktop mouse drag on the virtual joystick when previewing mobile mode on PC
    if (this.joystickEl) {
      this.joystickEl.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch' || e.button !== 0) return;
        e.stopPropagation();
        this.joyMousePointerId = e.pointerId;
        try {
          this.joystickEl.setPointerCapture(e.pointerId);
        } catch {}
        if (this.tourActive) this.setTourActive(false);
        this.transition = null;
        this._dismissTouchHintOnce();
        this._updateJoystickFromClientPoint(e.clientX, e.clientY);
      });
      this.joystickEl.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || e.pointerId !== this.joyMousePointerId) return;
        this._updateJoystickFromClientPoint(e.clientX, e.clientY);
      });
      const endJoyMouse = (e) => {
        if (e.pointerType === 'touch' || e.pointerId !== this.joyMousePointerId) return;
        this.joyMousePointerId = null;
        this._setJoystickVisual(0, 0, false);
        try {
          this.joystickEl.releasePointerCapture(e.pointerId);
        } catch {}
      };
      this.joystickEl.addEventListener('pointerup', endJoyMouse);
      this.joystickEl.addEventListener('pointercancel', endJoyMouse);
    }

    // --- 4. True Multi-Touch Mobile Engine (Simultaneous Bottom-Center Joystick + Outside-Ring Yaw/Pitch Look!) ---
    const onTouchStart = (e) => {
      this._lastTouchTime = performance.now();
      const target = e.target;
      // Allow native clicks/scroll inside HUD buttons, help panel & preset drawer
      if (this._isInteractiveUiTarget(target)) return;

      let handled = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (this.joyTouchId === null && this._isPointInJoystick(t.clientX, t.clientY)) {
          this.joyTouchId = t.identifier;
          if (this.tourActive) this.setTourActive(false);
          this.transition = null;
          this._dismissTouchHintOnce();
          this._updateJoystickFromClientPoint(t.clientX, t.clientY);
          handled = true;
        } else if (this.lookTouchId === null && !this._isPointInJoystick(t.clientX, t.clientY)) {
          this.lookTouchId = t.identifier;
          this.lookLastX = t.clientX;
          this.lookLastY = t.clientY;
          if (this.tourActive) this.setTourActive(false);
          this.transition = null;
          this._dismissTouchHintOnce();
          handled = true;
        }
      }
      if (handled && e.cancelable) e.preventDefault();
    };

    const onTouchMove = (e) => {
      let handled = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joyTouchId) {
          this._updateJoystickFromClientPoint(t.clientX, t.clientY);
          handled = true;
        } else if (t.identifier === this.lookTouchId) {
          const dx = t.clientX - this.lookLastX;
          const dy = t.clientY - this.lookLastY;
          this.lookLastX = t.clientX;
          this.lookLastY = t.clientY;
          if (dx !== 0 || dy !== 0) this._manualLookTimer = this.motionConfig.manualLookSuppressSec;
          // Natural responsive mobile touch look sensitivity (yaw left/right + pitch up/down)
          this.yaw -= dx * 0.0044;
          this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0038, -1.32, 1.36);
          this._applyOrientation();
          handled = true;
        }
      }
      if (handled && e.cancelable) e.preventDefault();
    };

    const onTouchEndOrCancel = (e) => {
      this._lastTouchTime = performance.now();
      let handled = false;
      const remainingIds = new Set();
      for (let i = 0; i < e.touches.length; i++) remainingIds.add(e.touches[i].identifier);
      const changedIds = new Set();
      for (let i = 0; i < e.changedTouches.length; i++) changedIds.add(e.changedTouches[i].identifier);

      if (
        this.joyTouchId !== null &&
        (e.type === 'touchcancel' || changedIds.has(this.joyTouchId) || !remainingIds.has(this.joyTouchId))
      ) {
        this.joyTouchId = null;
        this._setJoystickVisual(0, 0, false);
        handled = true;
      }
      if (
        this.lookTouchId !== null &&
        (e.type === 'touchcancel' || changedIds.has(this.lookTouchId) || !remainingIds.has(this.lookTouchId))
      ) {
        this.lookTouchId = null;
        handled = true;
      }
      if (handled && e.cancelable) e.preventDefault();
    };

    // Listen on window/document with { passive: false } so rapid finger movement across joystick boundary never drops tracking!
    window.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEndOrCancel, { passive: false });
    window.addEventListener('touchcancel', onTouchEndOrCancel, { passive: false });
  }

  _applyOrientation() {
    const effPitch = THREE.MathUtils.clamp(this.pitch + this._appliedPitchOffset, -1.42, 1.42);
    this._euler.set(effPitch, this.yaw, this._appliedRollOffset, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
  }

  setPose(pos, lookAt, fly = true) {
    this._resetMotionFeel(true);
    this.tourActive = false;
    this.transition = null;
    this.flyMode = fly;
    this.camera.position.set(pos[0], pos[1], pos[2]);
    this.camera.rotation.order = 'YXZ';
    this.camera.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    this._euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = this._euler.y;
    this.pitch = this._euler.x;
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (!fly && this.walk.sampleFloorY(pos[0], pos[2], pos[1] - this.eyeHeight) !== null) {
      this.lastSafePos.copy(this.camera.position);
    }
    this.onStateChange();
  }

  setFlyMode(enabled) {
    this._stripVisualOffset();
    this._lastSpaceTapEndTime = 0;
    const nextFly = !!enabled;
    this.flyMode = nextFly;
    if (!nextFly) {
      // Returning from unrestricted 3D Free Flight to Low-Altitude Hover: glide smoothly back to nearest terrace hover band!
      const p = this.camera.position;
      const fy = this.walk.sampleFloorY(p.x, p.z, p.y - this.eyeHeight, 3.0, 12.0);
      if (fy === null) {
        const safe = this.walk.findNearestSafePoint(p.x, p.z, p.y - this.eyeHeight);
        this.camera.position.set(safe.x, safe.y + this.eyeHeight, safe.z);
        this.walk.resolveObstacles(this.camera.position, safe.y, 0.58);
        this._lastFloorY = safe.y;
      } else {
        this.camera.position.y = fy + this.eyeHeight;
        this._lastFloorY = fy;
      }
      this.lastSafePos.copy(this.camera.position);
    }
    this.onStateChange();
  }

  setTourActive(active, startProgress = null) {
    if (active) this._resetMotionFeel(true);
    this.tourActive = !!active;
    this.transition = null;
    if (startProgress !== null) {
      this.tourProgress = THREE.MathUtils.clamp(startProgress, 0, 1);
    }
    this.onStateChange();
  }

  setTourProgress(t) {
    this._resetMotionFeel(true);
    this.flyMode = true;
    this.tourProgress = THREE.MathUtils.clamp(t, 0, 1);
    // Use getPoint (uniform keyframe index parameter) so camera position & lookAt target stay 100% locked!
    const p = this.tourPosCurve.getPoint(this.tourProgress);
    const tgt = this.tourTargetCurve.getPoint(this.tourProgress);
    this.camera.position.copy(p);
    this.camera.lookAt(tgt);
    this._euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = this._euler.y;
    this.pitch = this._euler.x;
  }

  jumpToPreset(id, instant = false) {
    const preset = CAMERA_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    this._resetMotionFeel(true);
    this.tourActive = false;
    this.flyMode = !!preset.fly;

    if (instant) {
      this.setPose(preset.pos, preset.lookAt, preset.fly);
      return;
    }

    const startPos = this.camera.position.clone();
    const startQuat = this.camera.quaternion.clone();
    const tmpCam = this.camera.clone();
    tmpCam.position.set(...preset.pos);
    tmpCam.lookAt(...preset.lookAt);
    const endQuat = tmpCam.quaternion.clone();

    this.transition = {
      t: 0,
      dur: 1.15,
      startPos,
      endPos: new THREE.Vector3(...preset.pos),
      startQuat,
      endQuat
    };
    this.onStateChange();
  }

  update(dt) {
    const clampedDt = Math.min(Math.max(dt, 0.0001), 0.08);
    // Always strip previous frame's visual bob/sway offset BEFORE physics, ground sampling & obstacle resolution!
    this._stripVisualOffset();

    if (this.transition) {
      this.transition.t += clampedDt / this.transition.dur;
      const u = Math.min(1, this.transition.t);
      const ease = u * u * (3 - 2 * u);
      this.camera.position.lerpVectors(this.transition.startPos, this.transition.endPos, ease);
      this.camera.quaternion.slerpQuaternions(this.transition.startQuat, this.transition.endQuat, ease);
      this._euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yaw = this._euler.y;
      this.pitch = this._euler.x;
      if (u >= 1) this.transition = null;
      return;
    }

    if (this.tourActive) {
      this.tourProgress = (this.tourProgress + clampedDt / this.tourDuration) % 1.0;
      this.setTourProgress(this.tourProgress);
      return;
    }

    const cfg = this.motionConfig;
    if (this._manualLookTimer > 0) {
      this._manualLookTimer = Math.max(0, this._manualLookTimer - clampedDt);
    }

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this._shiftHeld = sprint;

    // Unified movement input: Keyboard WASD + Arrow keys + Mobile analog joystick (gentle quadratic curve on joystick!)
    const joyMag = Math.hypot(this.joyX, this.joyY);
    const joyCurved = joyMag > 1e-4 ? (0.55 + 0.45 * Math.min(1.0, joyMag)) : 0;
    let moveF = this.joyY * joyCurved;
    let moveR = this.joyX * joyCurved;
    let moveY = 0;
    if (this._spaceDown && this.keys.has('Space')) {
      this._spaceHeldSec += clampedDt;
    } else {
      this._spaceHeldSec = 0;
    }
    const spaceAscendActive =
      this.flyMode &&
      this._spaceDown &&
      this.keys.has('Space') &&
      !this._spaceAscendBlocked &&
      (this._spaceHeldSec * 1000 >= this.spaceAscendHoldDelayMs ||
        performance.now() - this._spaceDownTime >= this.spaceAscendHoldDelayMs);
    if (spaceAscendActive) {
      this._spaceDidAscend = true;
    }

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;
    if (this.keys.has('KeyE') || spaceAscendActive) moveY += 1;
    if (this.keys.has('KeyQ') || (this.flyMode && this.keys.has('KeyC'))) moveY -= 1;

    // Normalize diagonal keyboard+joystick speed cleanly (preserving analog joystick magnitude < 1.0!)
    const horizLen = Math.hypot(moveF, moveR);
    if (horizLen > 1.0) {
      moveF /= horizLen;
      moveR /= horizLen;
    }
    const clampedHoriz = Math.min(1.0, horizLen);
    const hasLateralInput = Math.abs(moveR) > 0.04;
    const hasAnyMoveInput = clampedHoriz > 0.02 || Math.abs(moveY) > 0.02;

    if (moveY !== 0 && !this.flyMode) {
      this.setFlyMode(true);
    }

    // Immediate single-stage Shift edge target:
    // - Physical thrust blend ramps smoothly when Shift + movement are active
    // - Camera sway mode (_sprintBlend) and FOV (_fovBoost) respond IMMEDIATELY on the Shift key edge (Frame 1!),
    //   even before speed builds up or while stationary!
    const targetSprintThrust = sprint && hasAnyMoveInput ? 1.0 : 0.0;
    const spThrustRate = targetSprintThrust > this._sprintInputBlend ? cfg.sprintThrustInRate : cfg.sprintThrustOutRate;
    this._sprintInputBlend += (targetSprintThrust - this._sprintInputBlend) * (1.0 - Math.exp(-spThrustRate * clampedDt));
    if (this._sprintInputBlend < 1e-4 && targetSprintThrust === 0) this._sprintInputBlend = 0;

    const shiftEdgeTarget = sprint ? 1.0 : 0.0;
    const sprintModeRate = shiftEdgeTarget > this._sprintBlend ? cfg.sprintInRate : cfg.sprintOutRate;
    this._sprintBlend += (shiftEdgeTarget - this._sprintBlend) * (1.0 - Math.exp(-sprintModeRate * clampedDt));
    if (this._sprintBlend < 1e-4 && shiftEdgeTarget === 0) this._sprintBlend = 0;

    // c96 Gentle Strafe-Assisted Auto-Turn (ArrowLeft/ArrowRight, A/D, Mobile Joystick X treated identically!):
    // Sustained lateral input smoothly turns yaw in that direction; releasing stops cleanly; active mouse/touch look wins!
    const userActivelyLooking = this._manualLookTimer > 0 || this.isMouseDragging || this.lookTouchId !== null;
    let targetTurnVel = 0;
    if (!userActivelyLooking && hasLateralInput) {
      const turnRate = THREE.MathUtils.lerp(cfg.strafeTurnCruiseRadPerSec, cfg.strafeTurnSprintRadPerSec, this._sprintInputBlend);
      targetTurnVel = -moveR * turnRate; // moveR > 0 (right) -> turn right (-yaw); moveR < 0 (left) -> turn left (+yaw)
    }
    const turnBlendRate = Math.abs(targetTurnVel) > Math.abs(this._strafeTurnVel) ? cfg.strafeTurnAccelRate : cfg.strafeTurnStopRate;
    const turnAlpha = 1.0 - Math.exp(-turnBlendRate * clampedDt);
    this._strafeTurnVel += (targetTurnVel - this._strafeTurnVel) * turnAlpha;
    if (Math.abs(this._strafeTurnVel) < 1e-4 && targetTurnVel === 0) this._strafeTurnVel = 0;
    if (this._strafeTurnVel !== 0) {
      this.yaw += this._strafeTurnVel * clampedDt;
    }

    // c96 Asymmetric Physical Velocity Kinematics:
    // - Smooth thrust acceleration & fluid direction-change carving while input is held
    // - Crisp aerodynamic check-braking on full input release (NO prolonged drifting!)
    this._tmpFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this._tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    const baseSpeed = this.flyMode ? cfg.freeFlySpeed : cfg.cruiseSpeed;
    const sprintMult = this.flyMode ? cfg.freeFlySprintMult : cfg.sprintSpeedMult;
    const effSpeed = baseSpeed * THREE.MathUtils.lerp(1.0, sprintMult, this._sprintInputBlend);

    let targetVx = 0;
    let targetVy = 0;
    let targetVz = 0;
    if (hasAnyMoveInput) {
      if (this.flyMode) {
        const lookDir = this._tmpLook.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
        targetVx = (lookDir.x * moveF + this._tmpRight.x * moveR) * effSpeed;
        targetVy = (lookDir.y * moveF + moveY) * effSpeed;
        targetVz = (lookDir.z * moveF + this._tmpRight.z * moveR) * effSpeed;
      } else {
        targetVx = (this._tmpFwd.x * moveF + this._tmpRight.x * moveR) * effSpeed;
        targetVz = (this._tmpFwd.z * moveF + this._tmpRight.z * moveR) * effSpeed;
      }
    }

    if (hasAnyMoveInput) {
      const curSpd = Math.hypot(this._velX, this._velZ);
      const tgtSpd = Math.hypot(targetVx, targetVz);
      const isSurging = tgtSpd > curSpd + 0.5;
      const rate = isSurging
        ? THREE.MathUtils.lerp(cfg.accelRate, cfg.sprintAccelRate, this._sprintInputBlend)
        : THREE.MathUtils.lerp(cfg.turnVelRateCruise, cfg.turnVelRateSprint, this._sprintInputBlend);
      const vAlpha = 1.0 - Math.exp(-rate * clampedDt);
      this._velX += (targetVx - this._velX) * vAlpha;
      this._velY += (targetVy - this._velY) * vAlpha;
      this._velZ += (targetVz - this._velZ) * vAlpha;
    } else {
      // Crisp aerodynamic stop when all movement inputs are released (ZERO prolonged drift!)
      const bAlpha = 1.0 - Math.exp(-cfg.stopBrakeRate * clampedDt);
      this._velX *= 1.0 - bAlpha;
      this._velY *= 1.0 - bAlpha;
      this._velZ *= 1.0 - bAlpha;
      if (Math.hypot(this._velX, this._velZ) < 0.18) {
        this._velX = 0;
        this._velZ = 0;
      }
      if (Math.abs(this._velY) < 0.12) this._velY = 0;
    }

    this.lastEdgeBlocked = false;
    this.lastObstaclePushed = 0;
    const preMoveX = this.camera.position.x;
    const preMoveY = this.camera.position.y;
    const preMoveZ = this.camera.position.z;

    if (this._velX !== 0 || this._velY !== 0 || this._velZ !== 0) {
      const dx = this._velX * clampedDt;
      const dy = this._velY * clampedDt;
      const dz = this._velZ * clampedDt;
      if (this.flyMode) {
        this.camera.position.x += dx;
        this.camera.position.y += dy;
        this.camera.position.z += dz;
      } else {
        // Low-altitude buoyant hover-skim corridor & terrace safety (prevents dropping into chasms!)
        const footY = this.camera.position.y - this.eyeHeight;
        const curX = this.camera.position.x;
        const curZ = this.camera.position.z;
        const nextX = curX + dx;
        const nextZ = curZ + dz;
        const maxUp = 2.6;
        const maxDown = 2.0;
        if (this.walk.sampleFloorY(nextX, nextZ, footY, maxUp, maxDown) !== null) {
          this.camera.position.x = nextX;
          this.camera.position.z = nextZ;
        } else if (this.walk.sampleFloorY(nextX, curZ, footY, maxUp, maxDown) !== null) {
          this.camera.position.x = nextX;
          this._velZ = 0;
          this.lastEdgeBlocked = true;
        } else if (this.walk.sampleFloorY(curX, nextZ, footY, maxUp, maxDown) !== null) {
          this.camera.position.z = nextZ;
          this._velX = 0;
          this.lastEdgeBlocked = true;
        } else {
          this._velX = 0;
          this._velZ = 0;
          this.lastEdgeBlocked = true;
        }
      }

      // Clamp cleanly inside the four-way mirror boundaries (±1172m)
      this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -1172, 1172);
      this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -1172, 1172);
      this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, 2.0, 240);
    }

    // Solid column/mirror collision & second-order buoyant terrain-following spring!
    let currentFloorY = null;
    if (!this.flyMode) {
      const footY = this.camera.position.y - this.eyeHeight;
      const preX = this.camera.position.x;
      const preZ = this.camera.position.z;
      this.walk.resolveObstacles(this.camera.position, footY, 0.58);
      const pushX = this.camera.position.x - preX;
      const pushZ = this.camera.position.z - preZ;
      this.lastObstaclePushed = Math.hypot(pushX, pushZ);
      if (this.lastObstaclePushed > 1e-4) {
        // Cancel inward velocity component into solid obstacle so body slides cleanly without phantom momentum!
        const nx = pushX / this.lastObstaclePushed;
        const nz = pushZ / this.lastObstaclePushed;
        const vn = this._velX * nx + this._velZ * nz;
        if (vn < 0) {
          this._velX -= vn * nx;
          this._velZ -= vn * nz;
        }
      }
      let floorY = this.walk.sampleFloorY(this.camera.position.x, this.camera.position.z, footY, 2.6, 2.2);
      if (floorY === null) {
        this.camera.position.x = this.lastSafePos.x;
        this.camera.position.z = this.lastSafePos.z;
        this._velX = 0;
        this._velZ = 0;
        floorY = this.walk.sampleFloorY(this.camera.position.x, this.camera.position.z, footY, 2.8, 3.4);
      }
      if (floorY !== null) {
        currentFloorY = floorY;
        const targetY = floorY + this.eyeHeight;
        // Grounded crisp stair spring in walk mode, transitioning smoothly to buoyant ocean-current follow in Shift!
        const altK = THREE.MathUtils.lerp(cfg.walkAltSpringK, cfg.glideAltSpringK, this._sprintBlend);
        const altC = THREE.MathUtils.lerp(cfg.walkAltSpringC, cfg.glideAltSpringC, this._sprintBlend);
        const disp = targetY - this.camera.position.y;
        const springAcc = disp * altK - this._altVelY * altC;
        this._altVelY += springAcc * clampedDt;
        this._altVelY = THREE.MathUtils.clamp(this._altVelY, -14.0, 14.0);
        this.camera.position.y += this._altVelY * clampedDt;
        if (this.camera.position.y < floorY + 1.65) {
          this.camera.position.y = floorY + 1.65;
          if (this._altVelY < 0) this._altVelY = 0;
        }
        if (Math.abs(disp) < 1e-4 && Math.abs(this._altVelY) < 1e-3) {
          this.camera.position.y = targetY;
          this._altVelY = 0;
        }
        this.lastSafePos.copy(this.camera.position);
      }
    } else {
      // Low-altitude safety even in Free 3D Flight: keep solid column/wall collision & prevent clipping downward through terrace floors!
      const preX = this.camera.position.x;
      const preZ = this.camera.position.z;
      this.walk.resolveObstacles(this.camera.position, this.camera.position.y - 1.5, 0.58);
      this.lastObstaclePushed = Math.hypot(this.camera.position.x - preX, this.camera.position.z - preZ);
      const belowFloor = this.walk.sampleFloorY(this.camera.position.x, this.camera.position.z, this.camera.position.y - 1.2, 1.4, 24.0);
      if (belowFloor !== null) {
        currentFloorY = belowFloor;
        if (this.camera.position.y < belowFloor + 1.65) {
          this.camera.position.y = belowFloor + 1.65;
          if (this._velY < 0) this._velY = 0;
        }
      }
    }
    this._lastFloorY = currentFloorY;

    // c97 Three-Mode Visual Feedback:
    //   1) Walk (!flyMode, !Shift): crisp distance-driven step-by-step cadence (heel-strike dip, push-off vault, L/R weight transfer!)
    //   2) Shift Ocean-Current Glide (immediate on Shift edge!): expansive periodic 3D X/Y spatial swell + buoyant lift!
    //   3) Free 3D Flight (flyMode, !Shift): light airy buoyant suspension with periodic 3D X/Y weave (NO footsteps!)
    const actualDist = this.flyMode
      ? Math.hypot(this.camera.position.x - preMoveX, this.camera.position.y - preMoveY, this.camera.position.z - preMoveZ)
      : Math.hypot(this.camera.position.x - preMoveX, this.camera.position.z - preMoveZ);
    const actualSpeed = actualDist / clampedDt;
    const rawLongAccel = THREE.MathUtils.clamp((actualSpeed - this._prevPhysSpeed) / clampedDt, -35.0, 35.0);
    this._accelSmooth += (rawLongAccel - this._accelSmooth) * (1.0 - Math.exp(-9.5 * clampedDt));
    if (Math.abs(this._accelSmooth) < 0.05 && actualSpeed < 0.05) this._accelSmooth = 0;
    this._prevPhysSpeed = actualSpeed;
    this._lastPhysSpeed = actualSpeed;

    const refSpeed = this.flyMode ? cfg.freeFlySpeed : cfg.cruiseSpeed;
    const targetMoveBlend = THREE.MathUtils.clamp(actualSpeed / Math.max(refSpeed * 0.55, 1.0), 0.0, 1.0);
    const moveRate = targetMoveBlend > this._moveBlend ? cfg.moveInRate : cfg.moveOutRate;
    this._moveBlend += (targetMoveBlend - this._moveBlend) * (1.0 - Math.exp(-moveRate * clampedDt));
    if (this._moveBlend < 1e-4 && targetMoveBlend === 0) this._moveBlend = 0;

    let targetVisY = 0;
    let targetVisX = 0;
    let targetVisPitch = 0;

    const twoPiDt = clampedDt * Math.PI * 2;
    const baseW = this._moveBlend * (1.0 - this._sprintBlend);
    const glideW = this._sprintBlend * (this._moveBlend + (1.0 - this._moveBlend) * cfg.stationaryShiftWaveScale);

    // --- Mode 1 (Walk) vs Mode 3 (Free Flight) non-Shift contribution ---
    if (!this.flyMode) {
      // Poised distance-driven walking cadence:
      // Phase advances strictly with ACTUAL ground distance traveled (stops stepping immediately when movement stops!)
      if (actualDist > 1e-4 && this._sprintBlend < 0.92) {
        if (!this._wasWalking) {
          // Enter smoothly from neutral step start so starting to walk never snaps downward!
          this._walkStepPhase = 0.0;
          this._wasWalking = true;
        }
        this._walkStepPhase = (this._walkStepPhase + (actualDist / cfg.walkCycleDistM) * Math.PI * 2) % (Math.PI * 2);
      } else if (actualSpeed < 0.15) {
        this._wasWalking = false;
      }

      if (baseW > 0.002) {
        // Balanced inverted-pendulum human gait (c99 sweet spot between c98 & c97):
        //   - s ~ 0.15: distinct cushioned heel-strike settle (width 0.175 -> clear rhythm without jerky thump!)
        //   - s ~ 0.57: poised mid-stance vault over supporting leg
        //   - Restrained pitch (~0.25 deg) avoids c97 strong nodding while preserving grounded step cadence!
        const s = (this._walkStepPhase % Math.PI) / Math.PI;
        const strikeDip = Math.exp(-Math.pow((s - 0.15) / 0.175, 2));
        const stanceVault = Math.exp(-Math.pow((s - 0.57) / 0.265, 2));
        const lookCalm = userActivelyLooking ? 0.65 : 1.0;
        const strafeLatCalm = hasLateralInput ? 0.60 : 1.0;
        const walkY = (-strikeDip * cfg.walkStepDipY + stanceVault * cfg.walkStepVaultY) * lookCalm;
        const walkPitch = (-strikeDip * cfg.walkStrikePitchRad + stanceVault * cfg.walkVaultPitchRad) * lookCalm;
        // Moderate sculpted L/R weight transfer (perceptible left/right step rhythm without c97 wide waddle!)
        const walkWeightX = -(Math.tanh(1.35 * Math.sin(this._walkStepPhase)) / Math.tanh(1.35)) * cfg.walkWeightShiftX * lookCalm * strafeLatCalm;

        targetVisY += walkY * baseW;
        targetVisX += walkWeightX * baseW;
        targetVisPitch += walkPitch * baseW;
      }
    } else {
      this._wasWalking = false;
      if (baseW > 0.002) {
        // Mode 3: Light airy buoyant 3D Free Flight (NO footsteps, ZERO periodic roll!)
        this._freePhaseY1 = (this._freePhaseY1 + twoPiDt * cfg.freeFlyWaveFreqY1) % (Math.PI * 2);
        this._freePhaseY2 = (this._freePhaseY2 + twoPiDt * cfg.freeFlyWaveFreqY2) % (Math.PI * 2);
        this._freePhaseX1 = (this._freePhaseX1 + twoPiDt * cfg.freeFlyWaveFreqX1) % (Math.PI * 2);
        this._freePhaseX2 = (this._freePhaseX2 + twoPiDt * cfg.freeFlyWaveFreqX2) % (Math.PI * 2);
        const fY = cfg.freeFlyLiftY + (Math.sin(this._freePhaseY1) * 0.74 + Math.sin(this._freePhaseY2) * 0.26) * cfg.freeFlyWaveY;
        const fX = (Math.sin(this._freePhaseX1) * 0.74 + Math.sin(this._freePhaseX2) * 0.26) * cfg.freeFlyWaveX;
        const fPitch = Math.cos(this._freePhaseY1) * cfg.freeFlyPitchRad;
        targetVisY += fY * baseW;
        targetVisX += fX * baseW;
        targetVisPitch += fPitch * baseW;
      }
    }

    // --- Mode 2: Shift Ocean-Current Glide (IMMEDIATE on Shift key edge — moving OR stationary hover-ready!) ---
    if (glideW > 0.002) {
      this._glidePhaseY1 = (this._glidePhaseY1 + twoPiDt * cfg.glideWaveFreqY1) % (Math.PI * 2);
      this._glidePhaseY2 = (this._glidePhaseY2 + twoPiDt * cfg.glideWaveFreqY2) % (Math.PI * 2);
      this._glidePhaseX1 = (this._glidePhaseX1 + twoPiDt * cfg.glideWaveFreqX1) % (Math.PI * 2);
      this._glidePhaseX2 = (this._glidePhaseX2 + twoPiDt * cfg.glideWaveFreqX2) % (Math.PI * 2);

      // Expansive periodic left-right & up-down real 3D spatial ocean-current displacement (ZERO periodic roll!)
      const liftY = this.flyMode ? cfg.freeFlyLiftY : cfg.glideLiftY;
      const gY = liftY + (Math.sin(this._glidePhaseY1) * 0.76 + Math.sin(this._glidePhaseY2) * 0.24) * cfg.glideWaveY;
      const gX = (Math.sin(this._glidePhaseX1) * 0.76 + Math.sin(this._glidePhaseX2) * 0.24) * cfg.glideWaveX;
      const gPitch = Math.cos(this._glidePhaseY1) * cfg.glidePitchRad;

      targetVisY += gY * glideW;
      targetVisX += gX * glideW;
      targetVisPitch += gPitch * glideW;
    }

    // Coupled longitudinal thrust / brake body inertia (ultra-steady in calm walk, expressive in Shift!)
    if (Math.abs(this._accelSmooth) > 0.05) {
      const pitchGain = THREE.MathUtils.lerp(cfg.walkAccelPitchGain, cfg.accelPitchGain, this._sprintBlend);
      const squatGain = THREE.MathUtils.lerp(cfg.walkAccelSquatGain, cfg.accelSquatGain, this._sprintBlend);
      targetVisPitch += THREE.MathUtils.clamp(this._accelSmooth * pitchGain, -0.011, 0.011);
      if (this._accelSmooth > 0) {
        targetVisY -= Math.min(0.04, this._accelSmooth * squatGain);
      }
    }

    // STRICT Roll Rule (c99):
    //   - Normal Walking (!flyMode && !sprint): ALWAYS ZERO roll (0.000 deg!), EVEN on lateral movement (ArrowL/R, A/D, mobile joystick)!
    //     (Gentle strafe-assisted yaw auto-turn remains active in Walk Mode!)
    //   - Shift Ocean-Current Glide (sprint) & Free 3D Flight (flyMode):
    //       * Straight flight & pure manual mouse/touch look -> ZERO roll (0.000 deg!)
    //       * Actual lateral movement input (ArrowLeft/Right, A/D, joystick X) -> smooth directional bank, returning to 0.000 deg on release!
    let targetVisRoll = 0;
    const rollAllowed = this.flyMode || sprint;
    if (rollAllowed && hasLateralInput && (actualSpeed > 0.15 || !this.lastEdgeBlocked)) {
      const rollAmp = THREE.MathUtils.lerp(cfg.strafeRollCruiseRad, cfg.strafeRollSprintRad, this._sprintBlend);
      targetVisRoll = -moveR * rollAmp;
    }

    const settleRate = THREE.MathUtils.lerp(cfg.walkSettleRate, cfg.glideSettleRate, this._sprintBlend);
    const offAlpha = 1.0 - Math.exp(-settleRate * clampedDt);
    this._visY += (targetVisY - this._visY) * offAlpha;
    this._visX += (targetVisX - this._visX) * offAlpha;
    this._visPitch += (targetVisPitch - this._visPitch) * offAlpha;

    const rollRate = Math.abs(targetVisRoll) > Math.abs(this._visRoll) ? cfg.rollInRate : cfg.rollOutRate;
    this._visRoll += (targetVisRoll - this._visRoll) * (1.0 - Math.exp(-rollRate * clampedDt));

    if (Math.abs(this._visY) < 1e-4 && targetVisY === 0) this._visY = 0;
    if (Math.abs(this._visX) < 1e-4 && targetVisX === 0) this._visX = 0;
    if (Math.abs(this._visPitch) < 1e-5 && targetVisPitch === 0) this._visPitch = 0;
    if (Math.abs(this._visRoll) < 1e-5 && targetVisRoll === 0) this._visRoll = 0;

    // Collision-safe visual spatial offset probe: guarantees stronger ±42cm spatial current weave NEVER clips columns, walls, or floor!
    if (currentFloorY !== null && this.camera.position.y + this._visY < currentFloorY + 1.65) {
      this._visY = currentFloorY + 1.65 - this.camera.position.y;
    }
    this._visX = THREE.MathUtils.clamp(this._visX, -0.46, 0.46);

    this._tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this._tmpProbe.set(
      this.camera.position.x + this._tmpRight.x * this._visX,
      this.camera.position.y + this._visY,
      this.camera.position.z + this._tmpRight.z * this._visX
    );
    this.walk.resolveObstacles(this._tmpProbe, this.camera.position.y - this.eyeHeight, 0.46);
    this._appliedPosOffset.subVectors(this._tmpProbe, this.camera.position);
    this.camera.position.add(this._appliedPosOffset);
    this._appliedPitchOffset = this._visPitch;
    this._appliedRollOffset = this._visRoll;
    this._applyOrientation();

    // IMMEDIATE First-Frame Shift FOV Expansion & Smooth Recovery (single-stage directly driven by Shift key edge!)
    const isPortrait = this.camera.aspect < 1.0;
    const maxFov = isPortrait ? cfg.sprintFovMaxPortrait : cfg.sprintFovMaxDesktop;
    const maxBoost = Math.max(0, Math.min(cfg.sprintFovBoostDeg, maxFov - this.baseFov));
    const targetFovBoost = shiftEdgeTarget * maxBoost;
    const fovRate = targetFovBoost > this._fovBoost ? cfg.fovInRate : cfg.fovOutRate;
    this._fovBoost += (targetFovBoost - this._fovBoost) * (1.0 - Math.exp(-fovRate * clampedDt));
    if (this._fovBoost < 0.005 && targetFovBoost === 0) this._fovBoost = 0;
    const nextFov = this.baseFov + this._fovBoost;
    if (Math.abs(this.camera.fov - nextFov) > 1e-4) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }
}
