import * as THREE from 'three';
import { TUNING } from '../config/tuning.js';

export function createDriftState() {
	return { x: 0, z: 0, vx: 0, vz: 0, facingYaw: 0, hullRoll: 0, hullPitch: 0, recoilOffset: 0, barrelKickLeft: 0, barrelKickRight: 0, chassisPitchKick: 0, fireCooldown: 0, barrelToggle: 0, isSpawning: false };
}

export function createMotionState() {
	return { forwardSpeed: 0, lateralSpeed: 0, speed: 0, yawDelta: 0, slipDeg: 0, isDriftingHard: false, isMoving: false, steerAngle: 0, rollDelta: 0 };
}

function shortestAngleDiff(from, to) {
	let difference = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
	if (difference < -Math.PI) difference += Math.PI * 2;
	return difference;
}

export function updateDrift(state, move, aim, arena, dt, motion) {
	const tuning = TUNING.player;
	state.vx += move.x * tuning.thrustAcceleration * dt;
	state.vz += move.z * tuning.thrustAcceleration * dt;
	let targetYaw = state.facingYaw;
	if (aim.active) targetYaw = aim.yaw;
	else if (move.mag > tuning.turnFromMoveThreshold) targetYaw = Math.atan2(move.x, move.z);
	const yawDelta = shortestAngleDiff(state.facingYaw, targetYaw);
	state.facingYaw += yawDelta * Math.min(1, (aim.active ? tuning.aimTurnRate : tuning.driveTurnRate) * dt);

	const fx = Math.sin(state.facingYaw), fz = Math.cos(state.facingYaw);
	const rx = Math.cos(state.facingYaw), rz = -Math.sin(state.facingYaw);
	let forward = state.vx * fx + state.vz * fz;
	let lateral = state.vx * rx + state.vz * rz;
	forward *= Math.exp(-(move.mag > tuning.movingInputThreshold ? tuning.movingDrag : tuning.idleDrag) * dt);
	const surfaceGrip = arena.surfaceProfile?.grip ?? 1;
	lateral *= Math.exp(-(aim.active ? tuning.aimLateralGrip : tuning.freeLateralGrip) * surfaceGrip * dt);
	let speed = Math.hypot(forward, lateral);
	if (speed > tuning.maxSpeed) {
		const scale = tuning.maxSpeed / speed;
		forward *= scale; lateral *= scale; speed = tuning.maxSpeed;
	}
	state.vx = fx * forward + rx * lateral;
	state.vz = fz * forward + rz * lateral;
	state.x += state.vx * dt;
	state.z += state.vz * dt;
	const attemptedX = state.x;
	const attemptedZ = state.z;
	if (arena.clampToBounds(state, tuning.collisionPadding)) {
		let normalX = attemptedX - state.x;
		let normalZ = attemptedZ - state.z;
		const normalLength = Math.hypot(normalX, normalZ) || 1;
		normalX /= normalLength;
		normalZ /= normalLength;
		const outwardSpeed = state.vx * normalX + state.vz * normalZ;
		if (outwardSpeed > 0) {
			const bounce = (1 + tuning.wallBounce) * outwardSpeed;
			state.vx -= normalX * bounce;
			state.vz -= normalZ * bounce;
		}
	}

	const slip = speed > tuning.slipSpeedThreshold
		? Math.atan2(Math.abs(lateral), Math.max(tuning.slipForwardFloor, Math.abs(forward))) : 0;
	const slipDeg = Math.round(THREE.MathUtils.radToDeg(slip));
	state.hullRoll = THREE.MathUtils.lerp(state.hullRoll, THREE.MathUtils.clamp(-lateral * 0.032, -0.18, 0.18), dt * 10);
	state.hullPitch = THREE.MathUtils.lerp(state.hullPitch, THREE.MathUtils.clamp(-forward * 0.012, -0.09, 0.09), dt * 10);
	motion.forwardSpeed = forward;
	motion.lateralSpeed = lateral;
	motion.speed = speed;
	motion.yawDelta = yawDelta;
	motion.slipDeg = slipDeg;
	motion.isDriftingHard = speed > tuning.hardDriftSpeedThreshold && slipDeg > tuning.hardDriftAngleThreshold;
	motion.isMoving = speed > tuning.movementSpeedThreshold;
	motion.steerAngle = THREE.MathUtils.clamp(yawDelta * 0.75 + lateral * 0.05, -0.45, 0.45);
	motion.rollDelta = forward * dt / 0.35;
	return motion;
}
