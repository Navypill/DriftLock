import * as THREE from 'three';

/**
 * Spawn entry profiles per buggy type.
 * - mode: 'orbital_drop' (vertical drop + suspension slam) | 'perimeter_drift' (berm hop + drift slide)
 * - duration: Total entry time (seconds) until active gameplay handoff.
 * - dropHeight: Starting altitude above ground (for 'orbital_drop').
 * - outwardOffset / lateralSweep / hopHeight: Trajectory parameters (for 'perimeter_drift').
 * - maxBank / counterSteer: Roll and front-wheel steer angles (radians).
 * - landBounce: Damped suspension/pitch bounce intensity on touchdown.
 * - dustRate: Continuous sand particles emitted per second (drift) or impact burst count (drop).
 */
export const SPAWN_ENTRY_PROFILES = Object.freeze({
  player: Object.freeze({
    mode: 'orbital_drop',
    duration: 0.68,
    dropHeight: 14.0,
    maxBank: 0.16,
    counterSteer: 0.12,
    landBounce: 0.28,
    dustRate: 28,
    exitSpeed: 10.0,
  }),
  bruiser: Object.freeze({
    mode: 'orbital_drop',
    duration: 0.78,
    dropHeight: 16.5,
    maxBank: 0.12,
    counterSteer: 0.08,
    landBounce: 0.36,
    dustRate: 36,
    exitSpeed: 7.5,
  }),
  chaser: Object.freeze({
    mode: 'perimeter_drift',
    duration: 0.42,
    outwardOffset: 6.2,
    lateralSweep: 2.6,
    hopHeight: 1.15,
    maxBank: 0.52,
    counterSteer: 0.44,
    landBounce: 0.14,
    dustRate: 36,
    exitSpeed: 13.5,
  }),
  flanker: Object.freeze({
    mode: 'perimeter_drift',
    duration: 0.48,
    outwardOffset: 6.8,
    lateralSweep: 4.2,
    hopHeight: 1.0,
    maxBank: 0.58,
    counterSteer: 0.48,
    landBounce: 0.12,
    dustRate: 42,
    exitSpeed: 14.5,
  }),
});

const DEFAULT_PROFILE = SPAWN_ENTRY_PROFILES.chaser;

// Reusable scratch objects to prevent per-frame / per-spawn GC allocations
const _radialOut = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _prevPos = new THREE.Vector3();
const _velDir = new THREE.Vector3();

function createSoftDustTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, 'rgba(235, 200, 148, 0.95)');
  grad.addColorStop(0.55, 'rgba(210, 170, 118, 0.45)');
  grad.addColorStop(1, 'rgba(190, 150, 100, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class SpawnEntryManager {
  /**
   * @param {THREE.Scene} scene
   * @param {object} [options]
   * @param {number} [options.arenaRadius=24]
   * @param {number} [options.maxEntries=32]
   * @param {number} [options.dustPoolSize=180]
   */
  constructor(scene, options = {}) {
    this.scene = scene;
    this.arenaRadius = options.arenaRadius ?? 24;
    this.maxEntries = options.maxEntries ?? 32;
    this.dustPoolSize = options.dustPoolSize ?? 180;

    this.entries = Array.from({ length: this.maxEntries }, () => ({
      active: false,
      entity: null,
      rig: null,
      profile: DEFAULT_PROFILE,
      mode: 'perimeter_drift',
      elapsed: 0,
      duration: 0.5,
      sweepSign: 1,
      dustAccum: 0,
      landedBurstDone: false,
      startPos: new THREE.Vector3(),
      ctrlPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      finalYaw: 0,
      exitVelocity: new THREE.Vector3(),
      onComplete: null,
    }));

    this._initDustPool();
  }

  _initDustPool() {
    const count = this.dustPoolSize;
    this.dustPositions = new Float32Array(count * 3);
    this.dustVelocities = new Float32Array(count * 3);
    this.dustAges = new Float32Array(count);
    this.dustMaxAges = new Float32Array(count);
    this.dustCursor = 0;
    this.activeDustCount = 0;

    for (let i = 0; i < count; i++) {
      this.dustPositions[i * 3 + 1] = -50;
      this.dustAges[i] = 1;
      this.dustMaxAges[i] = 1;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));

    const texture = createSoftDustTexture();
    const material = new THREE.PointsMaterial({
      size: 1.35,
      map: texture,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      color: 0xe6c28a,
    });

    this.dustPoints = new THREE.Points(geometry, material);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.visible = false;
    this.scene.add(this.dustPoints);
  }

  _emitDust(x, y, z, vx, vy, vz, maxAge = 0.42) {
    const idx = this.dustCursor;
    this.dustCursor = (this.dustCursor + 1) % this.dustPoolSize;

    const i3 = idx * 3;
    this.dustPositions[i3] = x;
    this.dustPositions[i3 + 1] = y;
    this.dustPositions[i3 + 2] = z;

    this.dustVelocities[i3] = vx;
    this.dustVelocities[i3 + 1] = vy;
    this.dustVelocities[i3 + 2] = vz;

    this.dustAges[idx] = 0;
    this.dustMaxAges[idx] = maxAge;
    this.dustPoints.visible = true;
  }

  _emitLandingRing(x, z, count, spreadSpeed = 5.5) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = spreadSpeed * (0.65 + Math.random() * 0.55);
      this._emitDust(
        x + Math.cos(angle) * 0.6,
        0.18,
        z + Math.sin(angle) * 0.6,
        Math.cos(angle) * speed,
        1.1 + Math.random() * 1.4,
        Math.sin(angle) * speed,
        0.45
      );
    }
  }

  /**
   * Starts a spawn entry animation ('orbital_drop' for player/bruiser, 'perimeter_drift' for chaser/flanker).
   */
  spawnEntry({
    type = 'chaser',
    mode,
    rig,
    targetPos,
    targetYaw,
    entity = null,
    sweepDirection,
    onComplete = null,
  }) {
    if (!rig || !rig.root || !targetPos) return null;

    let slot = null;
    let oldestElapsed = -1;
    let oldestSlot = this.entries[0];

    for (let i = 0; i < this.maxEntries; i++) {
      const candidate = this.entries[i];
      if (!candidate.active) {
        slot = candidate;
        break;
      }
      if (candidate.elapsed > oldestElapsed) {
        oldestElapsed = candidate.elapsed;
        oldestSlot = candidate;
      }
    }
    if (!slot) slot = oldestSlot;

    const profile = SPAWN_ENTRY_PROFILES[type] || DEFAULT_PROFILE;
    const resolvedMode =
      type === 'player'
        ? 'orbital_drop'
        : mode || profile.mode || 'perimeter_drift';

    _radialOut.set(targetPos.x, 0, targetPos.z);
    if (_radialOut.lengthSq() < 0.001) {
      _radialOut.set(0, 0, 1);
    } else {
      _radialOut.normalize();
    }

    _tangent.set(-_radialOut.z, 0, _radialOut.x);
    const sweepSign =
      sweepDirection === 1 || sweepDirection === -1
        ? sweepDirection
        : (targetPos.x + targetPos.z >= 0 ? 1 : -1);

    slot.endPos.set(targetPos.x, 0, targetPos.z);

    if (resolvedMode === 'orbital_drop') {
      slot.startPos.set(targetPos.x, profile.dropHeight ?? 14, targetPos.z);
      slot.ctrlPos.copy(slot.endPos);
    } else {
      const outward = profile.outwardOffset ?? 6.5;
      const lateral = profile.lateralSweep ?? 3.0;
      slot.startPos
        .copy(slot.endPos)
        .addScaledVector(_radialOut, outward)
        .addScaledVector(_tangent, lateral * sweepSign);
      slot.startPos.y = 0.25;

      slot.ctrlPos
        .copy(slot.endPos)
        .addScaledVector(_radialOut, outward * 0.32)
        .addScaledVector(_tangent, lateral * sweepSign * 0.85);
      slot.ctrlPos.y = 0;
    }

    slot.finalYaw =
      typeof targetYaw === 'number'
        ? targetYaw
        : Math.atan2(-_radialOut.x, -_radialOut.z);

    slot.active = true;
    slot.entity = entity;
    slot.rig = rig;
    slot.profile = profile;
    slot.mode = resolvedMode;
    slot.elapsed = 0;
    slot.duration = profile.duration;
    slot.sweepSign = sweepSign;
    slot.dustAccum = 0;
    slot.landedBurstDone = false;
    slot.onComplete = onComplete;

    slot.exitVelocity.set(
      Math.sin(slot.finalYaw) * profile.exitSpeed,
      0,
      Math.cos(slot.finalYaw) * profile.exitSpeed
    );

    if (entity) {
      entity.isSpawning = true;
    }

    this._applyEntryPose(slot, 0, 0.016);
    return slot;
  }

  _evalBezier(out, p0, p1, p2, t) {
    const inv = 1 - t;
    const a = inv * inv;
    const b = 2 * inv * t;
    const c = t * t;
    out.x = a * p0.x + b * p1.x + c * p2.x;
    out.y = 0;
    out.z = a * p0.z + b * p1.z + c * p2.z;
    return out;
  }

  _applyOrbitalDropPose(entry, t, dt) {
    const { rig, profile, sweepSign, endPos, finalYaw } = entry;
    const dropHeight = profile.dropHeight ?? 14;
    const slamRatio = 0.64;

    let heightY = 0;
    let hullPitch = 0;
    let hullRoll = 0;
    let speedFactor = 0;

    if (t < slamRatio) {
      // Accelerating drop from dropHeight down to 0
      const p = t / slamRatio;
      const fallCurve = p * p;
      heightY = (1 - fallCurve) * dropHeight;
      hullPitch = -0.14 * (1 - p * 0.6);
      hullRoll = Math.sin(p * Math.PI * 2) * (profile.maxBank ?? 0.14) * 0.35 * sweepSign;
      speedFactor = 0.25 + 0.75 * p;
    } else {
      // Impact dust burst once on touchdown
      if (!entry.landedBurstDone) {
        entry.landedBurstDone = true;
        this._emitLandingRing(endPos.x, endPos.z, profile.dustRate ?? 28, 5.2);
      }

      // Damped suspension slam & recovery
      const bounceT = (t - slamRatio) / (1 - slamRatio);
      const wave = Math.exp(-bounceT * 5.2) * Math.sin(bounceT * Math.PI * 2.4);
      const bounceAmp = profile.landBounce ?? 0.28;
      heightY = -Math.abs(wave) * bounceAmp * 0.55;
      hullPitch = wave * bounceAmp;
      hullRoll = -wave * (profile.maxBank ?? 0.14) * 0.5 * sweepSign;
      speedFactor = 0.35 + 0.65 * bounceT;
    }

    if (entry.entity) {
      if (entry.entity.position) {
        entry.entity.position.set(endPos.x, heightY, endPos.z);
      } else {
        entry.entity.x = endPos.x;
        entry.entity.z = endPos.z;
      }
      entry.entity.facingYaw = finalYaw;
    }

    if (typeof rig.updateVisuals === 'function') {
      rig.updateVisuals(
        {
          x: endPos.x,
          y: heightY,
          z: endPos.z,
          facingYaw: finalYaw,
          hullRoll,
          hullPitch,
        },
        {
          speed: profile.exitSpeed * speedFactor,
          lateralSpeed: 0,
          steerAngle: 0,
          rollDelta: profile.exitSpeed * speedFactor * dt * 2.0,
        },
        entry.elapsed,
        dt
      );
      rig.root.position.y = heightY;
    } else {
      rig.root.position.set(endPos.x, heightY, endPos.z);
      rig.root.rotation.y = finalYaw;
    }
  }

  _applyPerimeterDriftPose(entry, t, dt) {
    const { rig, profile, sweepSign, startPos, ctrlPos, endPos, finalYaw } = entry;

    const easeT = 1 - (1 - t) * (1 - t);
    this._evalBezier(_pos, startPos, ctrlPos, endPos, easeT);

    const hopPhase = Math.min(1, t / 0.68);
    const hopY = Math.sin(hopPhase * Math.PI) * (profile.hopHeight ?? 1.1);

    let bounceY = 0;
    let landPitch = 0;
    if (t >= 0.68) {
      const landT = (t - 0.68) / 0.32;
      const damp = Math.exp(-landT * 5.5) * Math.sin(landT * Math.PI * 2.2);
      const bounceAmp = profile.landBounce ?? 0.14;
      bounceY = -Math.abs(damp) * bounceAmp * 0.5;
      landPitch = damp * bounceAmp;
    }

    const prevT = Math.max(0, easeT - 0.04);
    this._evalBezier(_prevPos, startPos, ctrlPos, endPos, prevT);
    _velDir.subVectors(_pos, _prevPos);

    let travelYaw = finalYaw;
    if (_velDir.lengthSq() > 1e-6) {
      travelYaw = Math.atan2(_velDir.x, _velDir.z);
    }

    const slideEnv = Math.sin(Math.pow(t, 0.8) * Math.PI);
    const slipYawOffset = slideEnv * 0.42 * sweepSign;
    const currentYaw = this._lerpAngle(travelYaw, finalYaw, t * t) + slipYawOffset;

    const airPitch = hopPhase < 1 ? Math.cos(hopPhase * Math.PI) * -0.18 : 0;
    const hullPitch = airPitch + landPitch;
    const hullRoll = -slideEnv * (profile.maxBank ?? 0.5) * sweepSign;
    const steerAngle = slideEnv * (profile.counterSteer ?? 0.4) * sweepSign;

    if (entry.entity) {
      if (entry.entity.position) {
        entry.entity.position.set(_pos.x, hopY + bounceY, _pos.z);
      } else {
        entry.entity.x = _pos.x;
        entry.entity.z = _pos.z;
      }
      entry.entity.facingYaw = currentYaw;
    }

    if (typeof rig.updateVisuals === 'function') {
      rig.updateVisuals(
        {
          x: _pos.x,
          y: hopY + bounceY,
          z: _pos.z,
          facingYaw: currentYaw,
          hullRoll,
          hullPitch,
        },
        {
          speed: profile.exitSpeed * (1.25 - 0.25 * t),
          lateralSpeed: slideEnv * profile.exitSpeed * 0.65 * sweepSign,
          steerAngle,
          rollDelta: profile.exitSpeed * dt * 2.4,
        },
        entry.elapsed,
        dt
      );
      rig.root.position.y = hopY + bounceY;
    } else {
      rig.root.position.set(_pos.x, hopY + bounceY, _pos.z);
      rig.root.rotation.y = currentYaw;
    }

    if (t >= 0.65 && dt > 0) {
      entry.dustAccum += (profile.dustRate ?? 36) * dt;
      while (entry.dustAccum >= 1) {
        entry.dustAccum -= 1;
        const backX = -Math.sin(currentYaw) * 0.9 + (Math.random() - 0.5) * 0.7;
        const backZ = -Math.cos(currentYaw) * 0.9 + (Math.random() - 0.5) * 0.7;
        this._emitDust(
          _pos.x + backX,
          0.18,
          _pos.z + backZ,
          backX * 2.2 + (Math.random() - 0.5) * 1.4,
          1.2 + Math.random() * 1.1,
          backZ * 2.2 + (Math.random() - 0.5) * 1.4,
          0.38
        );
      }
    }
  }

  _applyEntryPose(entry, t, dt) {
    if (entry.mode === 'orbital_drop') {
      this._applyOrbitalDropPose(entry, t, dt);
    } else {
      this._applyPerimeterDriftPose(entry, t, dt);
    }
  }

  _lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  update(dt) {
    if (dt <= 0) return;

    for (let i = 0; i < this.maxEntries; i++) {
      const entry = this.entries[i];
      if (!entry.active) continue;

      entry.elapsed += dt;
      const t = Math.min(1, entry.elapsed / entry.duration);
      this._applyEntryPose(entry, t, dt);

      if (t >= 1) {
        entry.active = false;
        if (entry.rig && entry.rig.root) {
          entry.rig.root.position.y = 0;
        }
        if (entry.entity) {
          entry.entity.isSpawning = false;
        }
        if (typeof entry.onComplete === 'function') {
          entry.onComplete(entry.exitVelocity, entry);
        }
      }
    }

    if (this.dustPoints.visible) {
      let alive = 0;
      const posAttr = this.dustPoints.geometry.attributes.position;

      for (let i = 0; i < this.dustPoolSize; i++) {
        if (this.dustAges[i] >= this.dustMaxAges[i]) continue;

        this.dustAges[i] += dt;
        if (this.dustAges[i] >= this.dustMaxAges[i]) {
          this.dustPositions[i * 3 + 1] = -50;
          continue;
        }

        alive++;
        const i3 = i * 3;
        this.dustPositions[i3] += this.dustVelocities[i3] * dt;
        this.dustPositions[i3 + 1] += this.dustVelocities[i3 + 1] * dt;
        this.dustPositions[i3 + 2] += this.dustVelocities[i3 + 2] * dt;

        this.dustVelocities[i3] *= 0.92;
        this.dustVelocities[i3 + 1] -= 2.2 * dt;
        this.dustVelocities[i3 + 2] *= 0.92;
      }

      posAttr.needsUpdate = true;
      this.activeDustCount = alive;
      if (alive === 0) {
        this.dustPoints.visible = false;
      }
    }
  }

  reset() {
    for (let i = 0; i < this.maxEntries; i++) {
      const entry = this.entries[i];
      if (entry.active && entry.entity) {
        entry.entity.isSpawning = false;
      }
      entry.active = false;
      entry.entity = null;
      entry.rig = null;
      entry.onComplete = null;
    }

    for (let i = 0; i < this.dustPoolSize; i++) {
      this.dustAges[i] = this.dustMaxAges[i];
      this.dustPositions[i * 3 + 1] = -50;
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;
    this.dustPoints.visible = false;
    this.activeDustCount = 0;
  }

  dispose() {
    this.reset();
    this.scene.remove(this.dustPoints);
    this.dustPoints.geometry.dispose();
    if (this.dustPoints.material.map) this.dustPoints.material.map.dispose();
    this.dustPoints.material.dispose();
  }
}