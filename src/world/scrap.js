import * as THREE from 'three';
import { createPool } from '../core/pool.js';
import { TUNING } from '../config/tuning.js';

export const VACUUM_CONFIG = Object.freeze({
	style: 'gravity_well',
	duration: 10.0,
	ringCount: 3,
	ringRadius: 2.5,
	ringCycleSpeed: 0.72,
	swirlStrength: 1.8,
	colors: Object.freeze({
		ring: 0xfff2c2,
		core: 0x3b4a59,
	}),
});

export function buildGravityWellRig(pullRadius) {
	const group = new THREE.Group();
	group.visible = false;

	// Minimal center anchor (kept near-invisible so it doesn't read as a dull disc)
	const coreGeo = new THREE.CircleGeometry(1.1, 24);
	coreGeo.rotateX(-Math.PI / 2);
	const coreMat = new THREE.MeshBasicMaterial({
		color: VACUUM_CONFIG.colors.core,
		transparent: true,
		opacity: 0.03,
		depthWrite: false,
	});
	const coreDisc = new THREE.Mesh(coreGeo, coreMat);
	coreDisc.position.y = 0.04;
	coreDisc.renderOrder = 1;
	coreDisc.castShadow = false;
	group.add(coreDisc);

	const rings = [];
	const baseGeo = new THREE.RingGeometry(0.96, 1.0, 56);
	baseGeo.rotateX(-Math.PI / 2);
	for (let i = 0; i < VACUUM_CONFIG.ringCount; i++) {
		const mat = new THREE.MeshBasicMaterial({
			color: VACUUM_CONFIG.colors.ring,
			transparent: true,
			opacity: 0.0,
			depthWrite: false,
			side: THREE.DoubleSide,
		});
		const mesh = new THREE.Mesh(baseGeo, mat);
		mesh.position.y = 0.08 + i * 0.01;
		mesh.renderOrder = 3;
		mesh.castShadow = false;
		group.add(mesh);
		rings.push({ mesh, mat, phaseOffset: i / VACUUM_CONFIG.ringCount });
	}

	group.userData = { rings, coreDisc, coreGeo, baseGeo, coreMat, timer: 0, pullRadius };
	return group;
}

export function updateGravityWellRig(rig, dt, playerPos, active, currentRadius) {
	rig.visible = active;
	if (!active) return;

	const data = rig.userData;
	const radius = Math.max(1.2, currentRadius ?? data.pullRadius);
	const innerTarget = Math.min(0.65, radius * 0.22);

	data.timer += dt * VACUUM_CONFIG.ringCycleSpeed;
	rig.position.set(playerPos.x, 0, playerPos.z);

	for (let i = 0; i < data.rings.length; i++) {
		const ring = data.rings[i];
		const t = (data.timer + ring.phaseOffset) % 1;
		const eased = t * t;
		const scale = THREE.MathUtils.lerp(radius, innerTarget, eased);
		ring.mesh.scale.set(scale, 1, scale);

		const visibility = t <= 0.5
			? THREE.MathUtils.lerp(0.12, 0.72, t * 2)
			: THREE.MathUtils.lerp(0.72, 0.08, (t - 0.5) * 2);
		ring.mat.opacity = visibility;
	}

	const pulse = 1 + Math.sin(data.timer * Math.PI * 4) * 0.04;
	data.coreDisc.scale.set(pulse, 1, pulse);
}

export function createScrapSystem({ scene, arena }) {
	const gravityWell = buildGravityWellRig(TUNING.scrap.pickupRadius);
	const gravityWellPosition = new THREE.Vector3();
	scene.add(gravityWell);

	// Distinct Salvage Bar silhouette (avoids round/spiked mine look)
	const barGeo = new THREE.BoxGeometry(0.46, 0.12, 0.18);
	const barMat = new THREE.MeshStandardMaterial({
		color: 0xd4a24c,
		emissive: 0x7c4a0a,
		emissiveIntensity: 0.45,
		roughness: 0.35,
		metalness: 0.75,
	});

	const tipGeo = new THREE.BoxGeometry(0.08, 0.15, 0.21);
	const tipMat = new THREE.MeshStandardMaterial({
		color: 0xfef08a,
		emissive: 0xfacc15,
		emissiveIntensity: 0.85,
		roughness: 0.2,
		metalness: 0.3,
	});

	const finGeo = new THREE.BoxGeometry(0.14, 0.24, 0.05);
	const finMat = new THREE.MeshStandardMaterial({
		color: 0x94a3b8,
		roughness: 0.45,
		metalness: 0.8,
	});

	const buildSalvageCell = () => {
		const group = new THREE.Group();

		const bar = new THREE.Mesh(barGeo, barMat);
		group.add(bar);

		const leftTip = new THREE.Mesh(tipGeo, tipMat);
		leftTip.position.x = -0.24;
		group.add(leftTip);

		const rightTip = new THREE.Mesh(tipGeo, tipMat);
		rightTip.position.x = 0.24;
		group.add(rightTip);

		const fin = new THREE.Mesh(finGeo, finMat);
		fin.position.set(0, 0.08, 0);
		group.add(fin);

		group.visible = false;
		scene.add(group);
		return { mesh: group, x: 0, z: 0, life: 0, spin: 0 };
	};

	const pool = createPool(
		buildSalvageCell,
		(cell) => {
			cell.mesh.visible = false;
			cell.life = 0;
		},
		TUNING.scrap.poolSize,
	);

	function spawn(x, z, count = 1, scale = 1, dirX = 0, dirZ = 0) {
		const hasDir = dirX !== 0 || dirZ !== 0;
		const baseAngle = hasDir ? Math.atan2(dirZ, dirX) : 0;
		for (let i = 0; i < count; i += 1) {
			const cell = pool.acquire();
			if (!cell) return;
			const angle = hasDir
				? baseAngle + (Math.random() - 0.5) * 1.2
				: count > 1 ? (i / count) * Math.PI * 2 + Math.random() * 0.5 : 0;
			const offset = hasDir ? 0.55 + Math.random() * 0.45 : count > 1 ? 0.35 + Math.random() * 0.35 : 0;
			cell.x = x + Math.cos(angle) * offset;
			cell.z = z + Math.sin(angle) * offset;
			if (arena) arena.clampToBounds(cell, 0.28 * scale);
			cell.life = TUNING.scrap.lifetime;
			cell.spin = Math.random() * Math.PI * 2;
			cell.mesh.scale.setScalar(scale);
			cell.mesh.position.set(cell.x, 0.35, cell.z);
			cell.mesh.visible = true;
		}
	}

	function update(dt, playerX, playerZ, onCollect, magnetRadius = TUNING.scrap.magnetRadius, vacuumActive = false) {
		gravityWellPosition.set(playerX, 0, playerZ);
		updateGravityWellRig(gravityWell, dt, gravityWellPosition, vacuumActive, VACUUM_CONFIG.ringRadius);

		pool.forEachActive((cell) => {
			cell.life -= dt;
			if (cell.life <= 0) {
				pool.release(cell);
				return;
			}

			cell.spin += dt * 4.5;
			const dx = playerX - cell.x;
			const dz = playerZ - cell.z;
			const dist = Math.hypot(dx, dz);

			if (dist < TUNING.scrap.pickupRadius) {
				pool.release(cell);
				if (onCollect) onCollect(cell);
				return;
			}

			if (dist < magnetRadius && dist > 0.001) {
				const pull = TUNING.scrap.magnetSpeed * dt;
				cell.x += (dx / dist) * pull;
				cell.z += (dz / dist) * pull;
			}
			if (arena) arena.clampToBounds(cell, 0.28 * cell.mesh.scale.x);

			if (vacuumActive && dist < magnetRadius) {
				const lift = 0.55 * Math.max(0, 1 - dist / magnetRadius);
				cell.mesh.position.set(cell.x, 0.35 + lift + Math.sin(cell.spin * 2) * 0.08, cell.z);
				cell.mesh.rotation.y = cell.spin * VACUUM_CONFIG.swirlStrength;
			} else {
				cell.mesh.position.set(cell.x, 0.35 + Math.sin(cell.spin) * 0.08, cell.z);
				cell.mesh.rotation.y = cell.spin;
			}
			cell.mesh.visible = cell.life > 1.5 || Math.floor(cell.life * 10) % 2 === 0;
		});
	}

	function clearWithin(x, z, radius) {
		pool.forEachActive((cell) => {
			if (Math.hypot(cell.x - x, cell.z - z) <= radius) {
				pool.release(cell);
			}
		});
	}

	return {
		spawn,
		update,
		clearWithin,
		clear() {
			pool.releaseAll();
			gravityWell.visible = false;
			gravityWell.userData.timer = 0;
			for (const ring of gravityWell.userData.rings) ring.mat.opacity = 0;
		},
		dispose() {
			pool.releaseAll();
			scene.remove(gravityWell);
			gravityWell.userData.coreGeo.dispose();
			gravityWell.userData.baseGeo.dispose();
			gravityWell.userData.coreMat.dispose();
			for (const ring of gravityWell.userData.rings) ring.mat.dispose();
			barGeo.dispose();
			barMat.dispose();
			tipGeo.dispose();
			tipMat.dispose();
			finGeo.dispose();
			finMat.dispose();
		},
	};
}