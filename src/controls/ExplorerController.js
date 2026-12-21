import * as THREE from 'three';

export const CAMERA_PRESETS = [
  {
    id: 'arcade',
    label: '南天银廊',
    pos: [0, 6.6, 193.5],
    lookAt: [0, 18.0, 48],
    fly: false
  },
  {
    id: 'hero_pavilion',
    label: '代表亭阁',
    pos: [-13.2, 11.4, 34.8],
    lookAt: [0.6, 14.5, 15.2],
    fly: true
  },
  {
    id: 'eave_detail',
    label: '檐底斗拱',
    pos: [-6.4, 12.1, 22.8],
    lookAt: [-2.8, 14.5, 18.2],
    fly: true
  },
  {
    id: 'mirror_cloister',
    label: '镜壁回廊',
    pos: [24.8, 14.2, -57.5],
    lookAt: [36.5, 14.4, -66.0],
    fly: false
  },
  {
    id: 'dragon_caisson',
    label: '藻井龙亭',
    pos: [0.0, 14.2, -40.5],
    lookAt: [0.0, 22.5, -44.2],
    fly: false
  },
  {
    id: 'upper_gallery',
    label: '二层云廊',
    pos: [-28.0, 17.1, 4.5],
    lookAt: [4.0, 15.2, -40.0],
    fly: false
  },
  {
    id: 'west_garden',
    label: '西镜雅苑',
    pos: [-82.5, 14.4, -30.5],
    lookAt: [-110.0, 14.8, -44.2],
    fly: false
  },
  {
    id: 'east_cloister',
    label: '东塔九曲',
    pos: [94.0, 14.5, -24.0],
    lookAt: [108.0, 22.0, -112.0],
    fly: false
  },
  {
    id: 'sky_bridge',
    label: '云海飞虹',
    pos: [-12.5, 19.5, -88.0],
    lookAt: [2.0, 21.0, -195.0],
    fly: true
  },
  {
    id: 'imperial_hall',
    label: '重檐主殿',
    pos: [0.0, 22.8, -194.0],
    lookAt: [0.0, 34.5, -245.0],
    fly: false
  },
  {
    id: 'summit_panorama',
    label: '九重凌霄',
    pos: [-26.0, 62.5, -426.0],
    lookAt: [6.0, 24.0, -140.0],
    fly: true
  },
  {
    id: 'east_citadel',
    label: '东岳仙阁',
    pos: [248.0, 26.8, -110.0],
    lookAt: [286.0, 31.0, -126.0],
    fly: false
  },
  {
    id: 'ne_loop',
    label: '东极流云',
    pos: [208.0, 26.8, -206.0],
    lookAt: [242.0, 29.0, -230.0],
    fly: false
  },
  {
    id: 'west_labyrinth',
    label: '西岭镜台',
    pos: [-254.0, 26.8, -112.0],
    lookAt: [-290.0, 29.0, -126.0],
    fly: false
  },
  {
    id: 'nw_rotunda',
    label: '西极圆殿',
    pos: [-206.5, 27.2, -214.0],
    lookAt: [-224.0, 32.0, -214.0],
    fly: false
  },
  {
    id: 'summit_cliff',
    label: '绝壁云阁',
    pos: [71.0, 33.8, -304.0],
    lookAt: [36.0, 39.5, -352.0],
    fly: true
  },
  {
    id: 'north_citadel',
    label: '北溟天阙',
    pos: [-16.0, 62.0, -562.0],
    lookAt: [0.0, 74.0, -660.0],
    fly: true
  },
  {
    id: 'horizon_mirror',
    label: '四向镜界',
    pos: [180.0, 224.0, -885.0],
    lookAt: [0.0, 146.0, -1380.0],
    fly: true
  },
  {
    id: 'aerial_realm',
    label: '宫阙万间',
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
    { onStateChange = () => {}, joystickEl = null, joyKnobEl = null, onFirstTouchAction = null } = {}
  ) {
    this.camera = camera;
    this.dom = domElement;
    this.walk = walkRegistry;
    this.onStateChange = onStateChange;
    this.joystickEl = joystickEl;
    this.joyKnobEl = joyKnobEl;
    this.onFirstTouchAction = onFirstTouchAction;

    this.eyeHeight = 2.05;
    this.flyMode = false;
    this.tourActive = false;
    this.tourProgress = 0; // 0..1
    this.tourDuration = 66.0; // seconds for full serene grand continuous tour

    this.yaw = 0;
    this.pitch = 0;
    this.keys = new Set();

    // Desktop mouse drag & Pointer Lock state
    this.isMouseDragging = false;
    this.mousePointerId = null;
    this.mouseLastX = 0;
    this.mouseLastY = 0;
    this.pointerLocked = false;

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
    this._setJoystickVisual(0, 0, false);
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
    return Boolean(target.closest('button, a, input, select, textarea, #help-panel, #hud-bottom, .hud-top-right, .hud-restore'));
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
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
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

  recoverToSafeGround() {
    const p = this.camera.position;
    const safe = this.walk.findNearestSafePoint(p.x, p.z, p.y - this.eyeHeight);
    this.tourActive = false;
    this.transition = null;
    this.flyMode = false;
    this.camera.position.set(safe.x, safe.y + this.eyeHeight, safe.z);
    this.walk.resolveObstacles(this.camera.position, safe.y, 0.58);
    this.lastSafePos.copy(this.camera.position);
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
      lastEdgeBlocked: this.lastEdgeBlocked,
      lastObstaclePushed: +this.lastObstaclePushed.toFixed(3)
    };
  }

  _bindEvents() {
    // --- 1. Keyboard controls (PC) + Focus/Blur safety ---
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      // Prevent browser arrow/space page scrolling
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }
      this.keys.add(code);
      if (code === 'KeyF') {
        this.setFlyMode(!this.flyMode);
      } else if (code === 'KeyH') {
        document.body.classList.toggle('ui-collapsed');
      } else if (code === 'KeyR') {
        this.recoverToSafeGround();
      } else if (code === 'KeyL') {
        this.togglePointerLock();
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
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => this._clearAllInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._clearAllInputs();
    });

    // --- 2. PC Pointer Lock (FPS mouse look) ---
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.dom;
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
      this.onStateChange();
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      const dx = THREE.MathUtils.clamp(e.movementX || 0, -220, 220);
      const dy = THREE.MathUtils.clamp(e.movementY || 0, -220, 220);
      if (dx === 0 && dy === 0) return;
      if (this.tourActive) this.setTourActive(false);
      this.transition = null;
      this.yaw -= dx * 0.0024;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0022, -1.35, 1.38);
      this._applyOrientation();
    });

    this.dom.addEventListener('dblclick', (e) => {
      if (document.body.classList.contains('mobile-mode')) return;
      e.preventDefault();
      this.togglePointerLock();
    });

    // --- 3. PC Mouse/Pen Drag Look on Canvas (strictly ignore pointerType==='touch' to avoid double-firing!) ---
    this.dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0 || this.pointerLocked) return;
      this.isMouseDragging = true;
      this.mousePointerId = e.pointerId;
      this.mouseLastX = e.clientX;
      this.mouseLastY = e.clientY;
      try {
        this.dom.setPointerCapture(e.pointerId);
      } catch {}
      if (this.tourActive) this.setTourActive(false);
      this.transition = null;
    });

    this.dom.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || !this.isMouseDragging || e.pointerId !== this.mousePointerId) return;
      const dx = e.clientX - this.mouseLastX;
      const dy = e.clientY - this.mouseLastY;
      this.mouseLastX = e.clientX;
      this.mouseLastY = e.clientY;
      this.yaw -= dx * 0.0032;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0028, -1.35, 1.38);
      this._applyOrientation();
    });

    const endMouseDrag = (e) => {
      if (e.pointerType === 'touch' || !this.isMouseDragging || e.pointerId !== this.mousePointerId) return;
      this.isMouseDragging = false;
      this.mousePointerId = null;
      try {
        this.dom.releasePointerCapture(e.pointerId);
      } catch {}
    };
    this.dom.addEventListener('pointerup', endMouseDrag);
    this.dom.addEventListener('pointercancel', endMouseDrag);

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
    this._euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
  }

  setPose(pos, lookAt, fly = true) {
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
    const nextFly = !!enabled;
    this.flyMode = nextFly;
    // If returning from Fly Mode to Walk Mode while over empty air, recover cleanly onto nearest walkable terrace!
    if (!nextFly) {
      const p = this.camera.position;
      const fy = this.walk.sampleFloorY(p.x, p.z, p.y - this.eyeHeight, 3.0, 6.0);
      if (fy === null) {
        const safe = this.walk.findNearestSafePoint(p.x, p.z, p.y - this.eyeHeight);
        this.camera.position.set(safe.x, safe.y + this.eyeHeight, safe.z);
        this.walk.resolveObstacles(this.camera.position, safe.y, 0.58);
      } else {
        this.camera.position.y = fy + this.eyeHeight;
      }
      this.lastSafePos.copy(this.camera.position);
    }
    this.onStateChange();
  }

  setTourActive(active, startProgress = null) {
    this.tourActive = !!active;
    this.transition = null;
    if (startProgress !== null) {
      this.tourProgress = THREE.MathUtils.clamp(startProgress, 0, 1);
    }
    this.onStateChange();
  }

  setTourProgress(t) {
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
    const clampedDt = Math.min(dt, 0.08);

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

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const baseSpeed = this.flyMode ? 24.0 : 9.5;
    const speed = baseSpeed * (sprint ? (this.flyMode ? 3.2 : 2.2) : 1.0);

    let moveF = this.joyY;
    let moveR = this.joyX;
    let moveY = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;
    if (this.keys.has('KeyE') || (this.flyMode && this.keys.has('Space'))) moveY += 1;
    if (this.keys.has('KeyQ') || (this.flyMode && this.keys.has('KeyC'))) moveY -= 1;

    // Normalize diagonal keyboard+joystick speed cleanly (preserving analog joystick magnitude < 1.0!)
    const horizLen = Math.hypot(moveF, moveR);
    if (horizLen > 1.0) {
      moveF /= horizLen;
      moveR /= horizLen;
    }

    if (moveY !== 0 && !this.flyMode) {
      this.setFlyMode(true);
    }

    this.lastEdgeBlocked = false;
    this.lastObstaclePushed = 0;

    if (Math.abs(moveF) > 1e-3 || Math.abs(moveR) > 1e-3 || moveY !== 0) {
      this._tmpFwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
      this._tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

      const step = speed * clampedDt;
      if (this.flyMode) {
        const lookDir = this._tmpLook.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
        this.camera.position.addScaledVector(lookDir, moveF * step);
        this.camera.position.addScaledVector(this._tmpRight, moveR * step);
        this.camera.position.y += moveY * step;
      } else {
        // Honest Walk-Mode ground + drop guard (maxDrop=1.65m): NEVER step off high ledges or cliffs into empty air!
        const footY = this.camera.position.y - this.eyeHeight;
        const curX = this.camera.position.x;
        const curZ = this.camera.position.z;
        const dx = (this._tmpFwd.x * moveF + this._tmpRight.x * moveR) * step;
        const dz = (this._tmpFwd.z * moveF + this._tmpRight.z * moveR) * step;
        const nextX = curX + dx;
        const nextZ = curZ + dz;
        const maxUp = 2.4;
        const maxDown = 1.65;
        if (this.walk.sampleFloorY(nextX, nextZ, footY, maxUp, maxDown) !== null) {
          this.camera.position.x = nextX;
          this.camera.position.z = nextZ;
        } else if (this.walk.sampleFloorY(nextX, curZ, footY, maxUp, maxDown) !== null) {
          this.camera.position.x = nextX;
          this.lastEdgeBlocked = true;
        } else if (this.walk.sampleFloorY(curX, nextZ, footY, maxUp, maxDown) !== null) {
          this.camera.position.z = nextZ;
          this.lastEdgeBlocked = true;
        } else {
          this.lastEdgeBlocked = true;
        }
      }

      // Clamp cleanly inside the four-way mirror boundaries (±1172m)
      this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -1172, 1172);
      this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -1172, 1172);
      this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, 1.5, 240);
    }

    // Smooth surface height tracking, column/mirror collision & post-collision ledge guard in Walk Mode
    if (!this.flyMode) {
      const footY = this.camera.position.y - this.eyeHeight;
      const preX = this.camera.position.x;
      const preZ = this.camera.position.z;
      this.walk.resolveObstacles(this.camera.position, footY, 0.58);
      this.lastObstaclePushed = Math.hypot(this.camera.position.x - preX, this.camera.position.z - preZ);
      let floorY = this.walk.sampleFloorY(this.camera.position.x, this.camera.position.z, footY, 2.4, 1.8);
      if (floorY === null) {
        // Obstacle push grazed a terrace edge -> revert to last safe grounded XZ!
        this.camera.position.x = this.lastSafePos.x;
        this.camera.position.z = this.lastSafePos.z;
        floorY = this.walk.sampleFloorY(this.camera.position.x, this.camera.position.z, footY, 2.6, 3.0);
      }
      if (floorY !== null) {
        const targetY = floorY + this.eyeHeight;
        this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetY, Math.min(1, clampedDt * 14));
        this.lastSafePos.copy(this.camera.position);
      }
    }
  }
}
