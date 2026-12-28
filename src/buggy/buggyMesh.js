import * as THREE from 'three';
import { createWheels } from './wheels.js';
import { buildBarrierRig, updateBarrierRig, triggerBarrierImpactFlash, disposeBarrierRig } from './barrier.js';

function createRustTexture() {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 256;
	const context = canvas.getContext('2d');
	context.fillStyle = '#5c2f1a';
	context.fillRect(0, 0, 256, 256);
	const colors = ['#8c3614', '#a84718', '#422012', '#c2621d'];
	for (let index = 0; index < 200; index += 1) {
		const x = Math.random() * 256, y = Math.random() * 256, radius = 4 + Math.random() * 22;
		const gradient = context.createRadialGradient(x, y, 1, x, y, radius);
		gradient.addColorStop(0, colors[index % colors.length]);
		gradient.addColorStop(1, 'rgba(92, 47, 26, 0)');
		context.fillStyle = gradient;
		context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill();
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
	return texture;
}

export function createBuggyMesh() {
	const root = new THREE.Group();
	const hull = new THREE.Group();
	root.add(hull);
	const armor = new THREE.MeshStandardMaterial({ map: createRustTexture(), roughness: 0.58, metalness: 0.68 });
	const frame = new THREE.MeshStandardMaterial({ color: 0x262322, roughness: 0.38, metalness: 0.86 });
	const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.95 });
	const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.9 });
	const tire = new THREE.MeshStandardMaterial({ color: 0x171615, roughness: 0.86, metalness: 0.05 });
	const rim = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.32, metalness: 0.78 });

	function addMesh(parent, geometry, material, position, rotation = null, shadows = true) {
		const mesh = new THREE.Mesh(geometry, material);
		mesh.position.set(...position);
		if (rotation) mesh.rotation.set(...rotation);
		if (shadows) { mesh.castShadow = true; mesh.receiveShadow = true; }
		parent.add(mesh);
		return mesh;
	}

	addMesh(hull, new THREE.BoxGeometry(0.96, 0.28, 1.56), armor, [0, 0.44, 0]);
	addMesh(hull, new THREE.BoxGeometry(0.84, 0.14, 0.56), armor, [0, 0.58, 0.44], [0.14, 0, 0]);
	addMesh(hull, new THREE.BoxGeometry(0.36, 0.2, 0.42), chrome, [0, 0.72, 0.46]);
	addMesh(hull, new THREE.BoxGeometry(1.16, 0.2, 0.12), frame, [0, 0.44, 0.86]);
	for (const x of [-0.44, -0.22, 0, 0.22, 0.44]) {
		addMesh(hull, new THREE.ConeGeometry(0.04, 0.22, 8), chrome, [x, 0.46, 0.96], [Math.PI / 2, 0, 0], false);
	}
	addMesh(hull, new THREE.BoxGeometry(0.84, 0.07, 0.68), frame, [0, 0.84, -0.12]);
	for (const x of [-0.4, 0.4]) {
		addMesh(hull, new THREE.CylinderGeometry(0.032, 0.032, 0.46, 10), frame, [x, 0.66, 0.16], [-0.28, 0, 0], false);
		addMesh(hull, new THREE.CylinderGeometry(0.032, 0.032, 0.46, 10), frame, [x, 0.66, -0.42], [0.22, 0, 0], false);
	}
	for (const x of [-0.56, 0.56]) {
		addMesh(hull, new THREE.CylinderGeometry(0.055, 0.065, 0.68, 12), gunMetal, [x, 0.56, -0.58], [-0.55, 0, x > 0 ? -0.18 : 0.18]);
	}

	const turret = new THREE.Group();
	turret.position.set(0, 0.93, -0.12);
	hull.add(turret);
	addMesh(turret, new THREE.CylinderGeometry(0.22, 0.26, 0.14, 16), gunMetal, [0, 0, 0]);
	addMesh(turret, new THREE.BoxGeometry(0.32, 0.16, 0.38), gunMetal, [0, 0.11, 0.04]);
	const barrelGeometry = new THREE.CylinderGeometry(0.034, 0.04, 0.58, 12);
	barrelGeometry.rotateX(Math.PI / 2);
	const barrelLeft = addMesh(turret, barrelGeometry, chrome, [-0.09, 0.12, 0.36], null, false);
	const barrelRight = addMesh(turret, barrelGeometry, chrome, [0.09, 0.12, 0.36], null, false);
	const wheels = createWheels(root, tire, rim);
	const barrierRig = buildBarrierRig();
	hull.add(barrierRig);

	function updateVisuals(state, motion, elapsedTime, dt) {
		root.position.set(state.x, 0, state.z);
		root.rotation.y = state.facingYaw;
		hull.rotation.z = state.hullRoll;
		hull.rotation.x = state.hullPitch - (state.chassisPitchKick || 0);
		state.recoilOffset = THREE.MathUtils.lerp(state.recoilOffset, 0, dt * 18);
		barrelLeft.position.z = 0.36 - (state.barrelKickLeft || 0);
		barrelRight.position.z = 0.36 - (state.barrelKickRight || 0);
		for (let index = 0; index < wheels.length; index += 1) {
			const wheel = wheels[index];
			wheel.steerYawGroup.rotation.y = wheel.isRear ? THREE.MathUtils.clamp(-motion.lateralSpeed * 0.025, -0.16, 0.16) : motion.steerAngle;
			wheel.spinGroup.rotation.x += motion.rollDelta;
			const side = wheel.basePos.x < 0 ? -1 : 1;
			const suspension = state.hullRoll * side * 0.16 + Math.sin(elapsedTime * 18 + index) * Math.min(0.025, motion.speed * 0.002);
			wheel.rootGroup.position.y = THREE.MathUtils.clamp(wheel.basePos.y + suspension, 0.24, 0.44);
			wheel.rootGroup.rotation.z = -state.hullRoll * 0.65;
		}
	}

	function resetWeaponVisuals() {
		barrelLeft.position.z = 0.36;
		barrelRight.position.z = 0.36;
	}
	function updateBarrier(dt, remainingTime) {
		updateBarrierRig(barrierRig, dt, remainingTime);
	}
	function flashBarrier() {
		triggerBarrierImpactFlash(barrierRig);
	}
	function dispose() {
		disposeBarrierRig(barrierRig);
	}
	return { root, turretGroup: turret, barrelLeft, barrelRight, wheels, barrierRig, updateVisuals, resetWeaponVisuals, updateBarrier, flashBarrier, dispose };
}
