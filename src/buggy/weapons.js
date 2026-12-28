import * as THREE from 'three';
import { createPool } from '../core/pool.js';
import { TUNING } from '../config/tuning.js';

export const SWARM_PODS_CONFIG = Object.freeze({
	style: 'mortar_arc',
	duration: 9.0,
	launchUpSpeed: 16.5,
	launchOutSpeed: 4.5,
	gravity: 22.0,
	apexDelay: 0.18,
	diveSpeed: 34.0,
	turnRate: 9.5,
	maxLife: 2.8,
	smokeInterval: 0.032,
	smokeLife: 0.42,
	colors: Object.freeze({
		body: 0x3a3f44,
		nose: 0xffa62b,
		exhaust: 0xfff0b3,
		smoke: 0xbda892,
		spark: 0xffc864,
	}),
});

export const MINES_CONFIG = Object.freeze({
	color: 0x30353a,
	hazard: 0xf6c945,
	beacon: 0xff4a20,
});

export const WEAPON_CONFIG = Object.freeze({
	fireRate: 9.0,
	projectileSpeed: 38.0,
	recoilMultiplier: 2.0,
	spreadDeg: 1.0,
	intensity: 0.70,
	style: 'kinetic',
	tracerColors: Object.freeze({
		core: 0xfff8d6,
		halo: 0xff9a2e,
		flash: 0xffb347,
		spark: 0xffc864,
		brass: 0xd9a84e,
	}),
});

export function createWeapons({ scene, state, buggy, enemies, effects, audio, onTargetDestroyed }) {
	const coreLen = 1.15;
	const haloLen = 1.65;
	const coreGeo = new THREE.CylinderGeometry(0.032, 0.055, coreLen, 6);
	coreGeo.rotateX(Math.PI / 2);
	const haloGeo = new THREE.CylinderGeometry(0.075, 0.135, haloLen, 6);
	haloGeo.rotateX(Math.PI / 2);
	const coreMat = new THREE.MeshBasicMaterial({
		color: WEAPON_CONFIG.tracerColors.core,
		transparent: true,
		opacity: 0.95 * WEAPON_CONFIG.intensity,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});
	const haloMat = new THREE.MeshBasicMaterial({
		color: WEAPON_CONFIG.tracerColors.halo,
		transparent: true,
		opacity: 0.45 * WEAPON_CONFIG.intensity,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});
	const pool = createPool(() => {
		const group = new THREE.Group();
		const core = new THREE.Mesh(coreGeo, coreMat);
		const halo = new THREE.Mesh(haloGeo, haloMat);
		core.castShadow = false;
		halo.castShadow = false;
		group.add(halo, core);
		group.visible = false;
		scene.add(group);
		return { mesh: group, vx: 0, vz: 0, life: 0 };
	}, (bolt) => { bolt.mesh.visible = false; bolt.life = 0; }, TUNING.weapons.projectilePoolSize);

	const mortarBodyGeo = new THREE.CylinderGeometry(0.11, 0.125, 0.52, 8);
	mortarBodyGeo.rotateX(Math.PI / 2);
	const mortarBodyMat = new THREE.MeshStandardMaterial({ color: SWARM_PODS_CONFIG.colors.body, roughness: 0.55, metalness: 0.45 });
	const mortarNoseGeo = new THREE.ConeGeometry(0.112, 0.24, 8);
	mortarNoseGeo.rotateX(Math.PI / 2);
	const mortarNoseMat = new THREE.MeshStandardMaterial({ color: SWARM_PODS_CONFIG.colors.nose, roughness: 0.35, metalness: 0.2 });
	const mortarExhaustGeo = new THREE.ConeGeometry(0.085, 0.36, 6);
	mortarExhaustGeo.rotateX(-Math.PI / 2);
	const mortarExhaustMat = new THREE.MeshBasicMaterial({
		color: SWARM_PODS_CONFIG.colors.exhaust,
		transparent: true,
		opacity: 0.9,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});
	const finGeo = new THREE.BoxGeometry(0.035, 0.16, 0.18);
	const finMat = new THREE.MeshStandardMaterial({ color: 0x25292d, roughness: 0.65, metalness: 0.5 });

	function buildMortarMissileMesh() {
		const group = new THREE.Group();
		group.add(new THREE.Mesh(mortarBodyGeo, mortarBodyMat));
		const nose = new THREE.Mesh(mortarNoseGeo, mortarNoseMat);
		nose.position.z = 0.38;
		group.add(nose);
		const exhaust = new THREE.Mesh(mortarExhaustGeo, mortarExhaustMat);
		exhaust.position.z = -0.44;
		exhaust.name = 'exhaust';
		group.add(exhaust);
		for (const x of [-1, 1]) {
			const fin = new THREE.Mesh(finGeo, finMat);
			fin.position.set(x * 0.12, 0, -0.2);
			group.add(fin);
		}
		group.traverse((obj) => { if (obj.isMesh) obj.castShadow = false; });
		return group;
	}

	const missilePool = createPool(() => {
		const mesh = buildMortarMissileMesh();
		mesh.visible = false;
		scene.add(mesh);
		return {
			mesh,
			pos: new THREE.Vector3(),
			vel: new THREE.Vector3(),
			targetPos: new THREE.Vector3(),
			desiredVel: new THREE.Vector3(),
			toTarget: new THREE.Vector3(),
			phase: 'loft',
			apexTimer: 0,
			smokeAcc: 0,
			age: 0,
			target: null,
		};
	}, (m) => {
		m.mesh.visible = false;
		m.phase = 'loft';
		m.apexTimer = 0;
		m.smokeAcc = 0;
		m.age = 0;
		m.target = null;
		m.pos.set(0, 0, 0);
		m.vel.set(0, 0, 0);
	}, TUNING.powerups.missilePoolSize);

	const smokeCanvas = document.createElement('canvas');
	smokeCanvas.width = 64;
	smokeCanvas.height = 64;
	const smokeCtx = smokeCanvas.getContext('2d');
	const smokeGradient = smokeCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
	smokeGradient.addColorStop(0, 'rgba(189,168,146,0.65)');
	smokeGradient.addColorStop(0.55, 'rgba(189,168,146,0.28)');
	smokeGradient.addColorStop(1, 'rgba(189,168,146,0)');
	smokeCtx.fillStyle = smokeGradient;
	smokeCtx.fillRect(0, 0, 64, 64);
	const smokeTexture = new THREE.CanvasTexture(smokeCanvas);
	const smokeGeometry = new THREE.PlaneGeometry(0.34, 0.34);
	smokeGeometry.rotateX(-Math.PI / 2);
	const smokeMaterial = new THREE.MeshBasicMaterial({
		map: smokeTexture,
		transparent: true,
		opacity: 0.58,
		depthWrite: false,
		blending: THREE.NormalBlending,
		side: THREE.DoubleSide,
	});
	const smokeMaterials = new Set();
	const smokePool = createPool(() => {
		const material = smokeMaterial.clone();
		smokeMaterials.add(material);
		const mesh = new THREE.Mesh(smokeGeometry, material);
		mesh.visible = false;
		mesh.castShadow = false;
		scene.add(mesh);
		return { mesh, life: 0 };
	}, (smoke) => { smoke.mesh.visible = false; smoke.life = 0; smoke.mesh.material.opacity = 0.58; }, 72);

	const impactFlashGeometry = new THREE.SphereGeometry(0.24, 8, 6);
	const impactFlashMaterial = new THREE.MeshBasicMaterial({
		color: SWARM_PODS_CONFIG.colors.nose,
		transparent: true,
		opacity: 0.9,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});
	const impactFlashMaterials = new Set();
	const impactFlashPool = createPool(() => {
		const material = impactFlashMaterial.clone();
		impactFlashMaterials.add(material);
		const mesh = new THREE.Mesh(impactFlashGeometry, material);
		mesh.visible = false;
		mesh.castShadow = false;
		scene.add(mesh);
		return { mesh, life: 0 };
	}, (flash) => { flash.mesh.visible = false; flash.life = 0; flash.mesh.scale.setScalar(1); flash.mesh.material.opacity = 0.9; }, 24);

	const mortarRingGeometry = new THREE.RingGeometry(0.16, 0.22, 20);
	mortarRingGeometry.rotateX(-Math.PI / 2);
	const mortarRingMaterial = new THREE.MeshBasicMaterial({
		color: SWARM_PODS_CONFIG.colors.nose,
		transparent: true,
		opacity: 0.75,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
	});
	const mortarRingMaterials = new Set();
	const mortarRingPool = createPool(() => {
		const material = mortarRingMaterial.clone();
		mortarRingMaterials.add(material);
		const mesh = new THREE.Mesh(mortarRingGeometry, material);
		mesh.visible = false;
		mesh.castShadow = false;
		scene.add(mesh);
		return { mesh, life: 0 };
	}, (ring) => { ring.mesh.visible = false; ring.life = 0; ring.mesh.scale.setScalar(1); ring.mesh.material.opacity = 0.75; }, 24);

	const mortarSparkGeo = new THREE.BoxGeometry(0.024, 0.024, 0.32);
	const mortarSparkMat = new THREE.MeshBasicMaterial({
		color: SWARM_PODS_CONFIG.colors.spark,
		transparent: true,
		opacity: 0.9,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});
	const mortarSparkPool = createPool(() => {
		const mesh = new THREE.Mesh(mortarSparkGeo, mortarSparkMat);
		mesh.visible = false;
		mesh.castShadow = false;
		scene.add(mesh);
		return { mesh, vx: 0, vy: 0, vz: 0, life: 0 };
	}, (spark) => { spark.mesh.visible = false; spark.life = 0; spark.mesh.scale.set(1, 1, 1); spark.mesh.material.opacity = 0.9; }, 96);

	let missileSide = -1;

	const mineDiscGeometry = new THREE.CylinderGeometry(0.34, 0.38, 0.12, 8);
	const mineDiscMaterial = new THREE.MeshStandardMaterial({
		color: MINES_CONFIG.color,
		roughness: 0.52,
		metalness: 0.68,
	});
	const mineTrimGeometry = new THREE.BoxGeometry(0.13, 0.035, 0.055);
	const mineHazardMaterial = new THREE.MeshStandardMaterial({
		color: MINES_CONFIG.hazard,
		roughness: 0.48,
		metalness: 0.42,
	});
	const mineDarkTrimMaterial = new THREE.MeshStandardMaterial({
		color: 0x202429,
		roughness: 0.58,
		metalness: 0.64,
	});
	const mineProngGeometry = new THREE.ConeGeometry(0.065, 0.24, 6);
	const mineProngMaterial = new THREE.MeshStandardMaterial({
		color: 0x252a2f,
		roughness: 0.48,
		metalness: 0.72,
	});
	const mineBeaconGeometry = new THREE.SphereGeometry(0.055, 8, 6);
	const mineBeaconMaterial = new THREE.MeshBasicMaterial({
		color: MINES_CONFIG.beacon,
		transparent: true,
		opacity: 0.95,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	});

	function buildMineMesh() {
		const group = new THREE.Group();
		const disc = new THREE.Mesh(mineDiscGeometry, mineDiscMaterial);
		disc.position.y = 0.09;
		group.add(disc);

		for (let index = 0; index < 8; index += 1) {
			const angle = index * Math.PI / 4;
			const trim = new THREE.Mesh(mineTrimGeometry, index % 2 === 0 ? mineHazardMaterial : mineDarkTrimMaterial);
			trim.position.set(Math.sin(angle) * 0.34, 0.16, Math.cos(angle) * 0.34);
			trim.rotation.y = angle;
			group.add(trim);
		}

		for (const x of [-1, 1]) {
			for (const z of [-1, 1]) {
				const prong = new THREE.Mesh(mineProngGeometry, mineProngMaterial);
				prong.position.set(x * 0.31, 0.02, z * 0.31);
				prong.rotation.z = x * 0.18;
				prong.rotation.x = z * 0.18;
				group.add(prong);
			}
		}

		const beacon = new THREE.Mesh(mineBeaconGeometry, mineBeaconMaterial);
		beacon.position.y = 0.23;
		beacon.name = 'mineBeacon';
		group.add(beacon);
		group.traverse((obj) => { if (obj.isMesh) obj.castShadow = false; });
		return group;
	}

	const minePool = createPool(() => {
		const mesh = buildMineMesh();
		mesh.visible = false;
		scene.add(mesh);
		return { mesh, x: 0, z: 0, vx: 0, vz: 0, vy: 0, life: 0, age: 0, settled: false, dusted: false };
	}, (mine) => {
		mine.mesh.visible = false;
		mine.life = 0;
		mine.age = 0;
		mine.vx = 0;
		mine.vz = 0;
		mine.vy = 0;
		mine.settled = false;
		mine.dusted = false;
		mine.mesh.position.y = 0.1;
		mine.mesh.scale.setScalar(1);
		mine.mesh.rotation.set(0, 0, 0);
		mineBeaconMaterial.opacity = 0.95;
		const beacon = mine.mesh.getObjectByName('mineBeacon');
		if (beacon) beacon.scale.setScalar(1);
	}, TUNING.powerups.minePoolSize);

	let missileCooldown = 0;
	let mineCooldown = 0;

	function createStarburstFlashTexture() {
		const size = 128;
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext('2d');
		const cx = size / 2;
		const cy = size / 2;
		ctx.clearRect(0, 0, size, size);
		const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, cx);
		grad.addColorStop(0.0, 'rgba(255, 252, 225, 1.0)');
		grad.addColorStop(0.28, 'rgba(255, 175, 65, 0.85)');
		grad.addColorStop(0.65, 'rgba(255, 95, 20, 0.28)');
		grad.addColorStop(1.0, 'rgba(255, 60, 0, 0.0)');
		ctx.fillStyle = grad;
		ctx.fillRect(0, 0, size, size);
		ctx.save();
		ctx.translate(cx, cy);
		ctx.fillStyle = 'rgba(255, 245, 200, 0.9)';
		for (let i = 0; i < 6; i++) {
			ctx.rotate(Math.PI / 3);
			ctx.beginPath();
			ctx.moveTo(0, -5);
			ctx.lineTo(cx * 0.95, 0);
			ctx.lineTo(0, 5);
			ctx.closePath();
			ctx.fill();
		}
		ctx.restore();
		const tex = new THREE.CanvasTexture(canvas);
		tex.needsUpdate = true;
		return tex;
	}

	const flashTexture = createStarburstFlashTexture();
	const flashGeometry = new THREE.PlaneGeometry(0.95, 0.95);
	const flashMaterial = new THREE.MeshBasicMaterial({
		map: flashTexture,
		color: WEAPON_CONFIG.tracerColors.flash,
		transparent: true,
		opacity: 0.92 * WEAPON_CONFIG.intensity,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
	});
	const flashPool = createPool(() => {
		const group = new THREE.Group();
		for (let i = 0; i < 3; i++) {
			const plane = new THREE.Mesh(flashGeometry, flashMaterial);
			plane.rotation.y = (i * Math.PI) / 3;
			plane.position.z = 0.28;
			plane.castShadow = false;
			group.add(plane);
		}
		group.visible = false;
		scene.add(group);
		return { mesh: group, life: 0 };
	}, (flash) => { flash.mesh.visible = false; flash.life = 0; flash.mesh.scale.setScalar(1); }, 12);

	const glowGeometry = new THREE.CircleGeometry(0.42, 10);
	glowGeometry.rotateX(-Math.PI / 2);
	const glowMaterial = new THREE.MeshBasicMaterial({
		color: WEAPON_CONFIG.tracerColors.flash,
		transparent: true,
		opacity: 0.22,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
	});
	const glowPool = createPool(() => {
		const mesh = new THREE.Mesh(glowGeometry, glowMaterial);
		mesh.visible = false;
		mesh.castShadow = false;
		scene.add(mesh);
		return { mesh, life: 0 };
	}, (glow) => { glow.mesh.visible = false; glow.life = 0; glow.mesh.scale.setScalar(1); glowMaterial.opacity = 0.22; }, 10);

	const casingGeometry = new THREE.CylinderGeometry(0.028, 0.028, 0.13, 6);
	casingGeometry.rotateZ(Math.PI / 2);
	const casingMaterial = new THREE.MeshBasicMaterial({
		color: WEAPON_CONFIG.tracerColors.brass,
		transparent: true,
		opacity: 1,
		depthWrite: false,
	});
	const casingPool = createPool(() => {
		const mesh = new THREE.Mesh(casingGeometry, casingMaterial);
		mesh.visible = false;
		mesh.castShadow = false;
		scene.add(mesh);
		return { mesh, vx: 0, vy: 0, vz: 0, spinX: 0, spinZ: 0, life: 0, bounced: false };
	}, (casing) => { casing.mesh.visible = false; casing.life = 0; casing.bounced = false; casingMaterial.opacity = 1; }, 24);

	function spawnBolt(yaw, sideOffset = 0) {
		const bolt = pool.acquire();
		if (!bolt) return;
		const spread = THREE.MathUtils.degToRad((Math.random() - 0.5) * WEAPON_CONFIG.spreadDeg);
		const shotYaw = yaw + spread;
		const dx = Math.sin(shotYaw);
		const dz = Math.cos(shotYaw);
		const rx = Math.cos(shotYaw);
		const rz = -Math.sin(shotYaw);
		bolt.mesh.position.set(state.x + dx * 0.72 + rx * sideOffset, 1.04, state.z + dz * 0.72 + rz * sideOffset);
		enemies.arenaConfig.clampToBounds(bolt.mesh.position, 0.12);
		bolt.mesh.rotation.set(0, shotYaw, 0);
		bolt.mesh.visible = true;
		bolt.vx = dx * WEAPON_CONFIG.projectileSpeed;
		bolt.vz = dz * WEAPON_CONFIG.projectileSpeed;
		bolt.life = TUNING.weapons.projectileLifetime;
	}

	function spawnMuzzleEffects(barrelIndex, yaw, sideOffset) {
		const flash = flashPool.acquire();
		if (flash) {
			const forwardX = Math.sin(yaw);
			const forwardZ = Math.cos(yaw);
			const rightX = Math.cos(yaw);
			const rightZ = -Math.sin(yaw);
			flash.mesh.position.set(
				state.x + forwardX * 0.88 + rightX * sideOffset,
				1.05,
				state.z + forwardZ * 0.88 + rightZ * sideOffset,
			);
			flash.mesh.rotation.set(0, yaw, Math.random() * Math.PI * 2);
			const scale = (0.85 + Math.random() * 0.35) * WEAPON_CONFIG.intensity;
			flash.mesh.scale.set(scale, scale, scale * 1.25);
			flash.mesh.visible = true;
			flash.life = 0.04;
		}

		const glow = glowPool.acquire();
		if (glow) {
			const rightX = Math.cos(yaw);
			const rightZ = -Math.sin(yaw);
			glow.mesh.position.set(state.x + rightX * sideOffset, 0.04, state.z + rightZ * sideOffset);
			glow.mesh.scale.setScalar(0.55 + Math.random() * 0.25);
			glow.mesh.visible = true;
			glow.life = 0.12;
		}

		const casing = casingPool.acquire();
		if (casing) {
			const rightX = Math.cos(yaw);
			const rightZ = -Math.sin(yaw);
			casing.mesh.position.set(state.x + rightX * (sideOffset + 0.08), 0.92, state.z + rightZ * (sideOffset + 0.08));
			casing.vx = rightX * (1.7 + Math.random() * 0.8) - Math.sin(yaw) * 0.25;
			casing.vz = rightZ * (1.7 + Math.random() * 0.8) - Math.cos(yaw) * 0.25;
			casing.vy = 2.2 + Math.random() * 0.8;
			casing.spinX = (Math.random() - 0.5) * 14;
			casing.spinZ = (Math.random() - 0.5) * 14;
			casing.bounced = false;
			casing.life = 0.75;
			casing.mesh.visible = true;
		}

		if (barrelIndex === 0) state.barrelKickLeft = 0.18 * WEAPON_CONFIG.recoilMultiplier;
		else state.barrelKickRight = 0.18 * WEAPON_CONFIG.recoilMultiplier;
		state.chassisPitchKick += 0.028 * WEAPON_CONFIG.recoilMultiplier;
	}

	function fire(powerups) {
		const yaw = state.facingYaw;
		const barrelIndex = state.barrelToggle;
		const leftBarrel = barrelIndex === 0;
		state.barrelToggle = 1 - barrelIndex;
		const side = leftBarrel ? -0.09 : 0.09;

		if (powerups?.overdrive > 0) {
			spawnBolt(yaw - 0.12, side);
			spawnBolt(yaw - 0.04, side);
			spawnBolt(yaw + 0.04, side);
			spawnBolt(yaw + 0.12, side);
		} else {
			spawnBolt(yaw, side);
		}

		if (powerups?.sponsons > 0) {
			spawnBolt(yaw - Math.PI / 4, 0);
			spawnBolt(yaw + Math.PI / 4, 0);
		}

		if (powerups?.rearguard > 0) {
			spawnBolt(yaw + Math.PI, 0);
		}

		spawnMuzzleEffects(barrelIndex, yaw, side);
		state.recoilOffset = TUNING.weapons.recoilAmount;
		audio?.playFire();
	}

	function findNearestAliveTarget(position) {
		let nearest = null;
		let bestDistance = Infinity;
		enemies.forEachEnemy((enemy) => {
			if (enemy.isSpawning || enemy.alive === false) return;
			const dx = enemy.x - position.x;
			const dz = enemy.z - position.z;
			const distance = dx * dx + dz * dz;
			if (distance < bestDistance) {
				bestDistance = distance;
				nearest = enemy;
			}
		});
		return nearest;
	}

	function spawnSmoke(position) {
		const smoke = smokePool.acquire();
		if (!smoke) return;
		smoke.mesh.position.set(position.x, Math.max(0.12, position.y - 0.12), position.z);
		smoke.mesh.rotation.y = Math.random() * Math.PI * 2;
		smoke.mesh.scale.setScalar(0.7 + Math.random() * 0.25);
		smoke.mesh.visible = true;
		smoke.life = SWARM_PODS_CONFIG.smokeLife;
	}

	function onMortarImpact(position, target) {
		const flash = impactFlashPool.acquire();
		if (flash) {
			flash.mesh.position.set(position.x, Math.max(0.18, position.y), position.z);
			flash.mesh.scale.setScalar(0.62);
			flash.mesh.visible = true;
			flash.life = 0.11;
		}
		const ring = mortarRingPool.acquire();
		if (ring) {
			ring.mesh.position.set(position.x, 0.055, position.z);
			ring.mesh.scale.setScalar(0.75);
			ring.mesh.visible = true;
			ring.life = 0.32;
		}
		for (let index = 0; index < 10; index += 1) {
			const spark = mortarSparkPool.acquire();
			if (!spark) break;
			const angle = Math.random() * Math.PI * 2;
			const speed = 3.2 + Math.random() * 5.5;
			spark.vx = Math.cos(angle) * speed;
			spark.vy = 1.4 + Math.random() * 3.2;
			spark.vz = Math.sin(angle) * speed;
			spark.mesh.position.set(position.x, Math.max(0.22, position.y), position.z);
			spark.mesh.visible = true;
			spark.life = 0.28 + Math.random() * 0.22;
		}
		audio?.playHit();
		if (target) {
			const dx = position.x - target.x;
			const dz = position.z - target.z;
			const length = Math.hypot(dx, dz) || 1;
			const dirX = dx / length;
			const dirZ = dz / length;
			if (enemies.damage(target)) {
				effects.spawnDeathBurst(target.x, target.z, 0xfef08a, dirX, dirZ);
				onTargetDestroyed(target, dirX, dirZ);
			} else {
				effects.spawnSparks(target.x, target.z, SWARM_PODS_CONFIG.colors.spark, 6, 1, dirX, dirZ);
			}
		}
	}

	function spawnMissile() {
		const m = missilePool.acquire();
		if (!m) return;
		const yaw = state.facingYaw;
		const forwardX = Math.sin(yaw);
		const forwardZ = Math.cos(yaw);
		const rightX = Math.cos(yaw);
		const rightZ = -Math.sin(yaw);
		const side = missileSide;
		missileSide = -missileSide;
		m.pos.set(
			state.x + rightX * side * 0.16,
			1.12,
			state.z + rightZ * side * 0.16,
		);
		enemies.arenaConfig.clampToBounds(m.pos, 0.18);
		m.vel.set(
			rightX * side * SWARM_PODS_CONFIG.launchOutSpeed,
			SWARM_PODS_CONFIG.launchUpSpeed,
			rightZ * side * SWARM_PODS_CONFIG.launchOutSpeed,
		);
		m.pos.x += forwardX * 0.18;
		m.pos.z += forwardZ * 0.18;
		m.phase = 'loft';
		m.apexTimer = 0;
		m.smokeAcc = 0;
		m.age = 0;
		m.target = findNearestAliveTarget(m.pos);
		m.mesh.position.copy(m.pos);
		m.mesh.visible = true;
	}

	function spawnMine() {
		const mine = minePool.acquire();
		if (!mine) return;
		const bx = -Math.sin(state.facingYaw) * 0.9;
		const bz = -Math.cos(state.facingYaw) * 0.9;
		mine.x = state.x + bx;
		mine.z = state.z + bz;
		enemies.arenaConfig.clampToBounds(mine, 0.32);
		mine.life = TUNING.powerups.mineLifetime;
		mine.age = 0;
		mine.vx = bx * 1.7;
		mine.vz = bz * 1.7;
		mine.vy = 1.35;
		mine.settled = false;
		mine.dusted = false;
		mine.mesh.position.set(mine.x, 0.62, mine.z);
		mine.mesh.rotation.set(0.12, Math.random() * Math.PI * 2, -0.08);
		mine.mesh.visible = true;
	}

	function update(dt, autoFire, powerups) {
		state.fireCooldown -= dt;
		const recoilDecay = Math.exp(-18 * dt);
		state.barrelKickLeft *= recoilDecay;
		state.barrelKickRight *= recoilDecay;
		state.chassisPitchKick *= Math.exp(-14 * dt);
		const interval = powerups?.overdrive > 0 ? (1 / WEAPON_CONFIG.fireRate) * 0.5 : (1 / WEAPON_CONFIG.fireRate);
		if (autoFire && state.fireCooldown <= 0) {
			fire(powerups);
			state.fireCooldown = interval;
		}

		if (powerups?.swarm > 0) {
			missileCooldown -= dt;
			if (missileCooldown <= 0) {
				spawnMissile();
				missileCooldown = TUNING.powerups.missileCooldown;
			}
		}

		if (powerups?.mines > 0) {
			mineCooldown -= dt;
			if (mineCooldown <= 0) {
				spawnMine();
				mineCooldown = TUNING.powerups.mineCooldown;
			}
		}

		pool.forEachActive((bolt) => {
			bolt.life -= dt;
			bolt.mesh.position.x += bolt.vx * dt;
			bolt.mesh.position.z += bolt.vz * dt;
			if (enemies.arenaConfig.clampToBounds(bolt.mesh.position, 0.12)) {
				 effects.spawnSparks(bolt.mesh.position.x, bolt.mesh.position.z, WEAPON_CONFIG.tracerColors.spark);
				pool.release(bolt);
				return;
			}
			let hit = false;
			enemies.forEachEnemy((enemy) => {
				if (hit || enemy.isSpawning) return;
				const distance = Math.hypot(bolt.mesh.position.x - enemy.x, bolt.mesh.position.z - enemy.z);
				if (distance >= enemy.radius + TUNING.weapons.hitRadius) return;
				hit = true;
				const bLen = Math.hypot(bolt.vx, bolt.vz) || 1;
				const dirX = bolt.vx / bLen;
				const dirZ = bolt.vz / bLen;
				effects.spawnSparks(bolt.mesh.position.x, bolt.mesh.position.z, WEAPON_CONFIG.tracerColors.spark, 8, 1, dirX, dirZ);
				audio?.playHit();
				if (enemies.damage(enemy)) {
					effects.spawnDeathBurst(enemy.x, enemy.z, 0xfef08a, dirX, dirZ);
					onTargetDestroyed(enemy, dirX, dirZ);
				}
			});
			if (hit || bolt.life <= 0) pool.release(bolt);
		});

		missilePool.forEachActive((m) => {
			m.age += dt;
			if (m.age >= SWARM_PODS_CONFIG.maxLife) {
				onMortarImpact(m.pos, null);
				missilePool.release(m);
				return;
			}
			if (!m.target || m.target.alive === false) m.target = findNearestAliveTarget(m.pos);

			if (m.phase === 'loft') {
				m.vel.y -= SWARM_PODS_CONFIG.gravity * dt;
				if (m.vel.y <= 0.5) {
					m.apexTimer += dt;
					if (m.apexTimer >= SWARM_PODS_CONFIG.apexDelay) m.phase = 'dive';
				}
			} else {
				if (m.target) {
					m.targetPos.set(m.target.x, 0.55, m.target.z);
					m.toTarget.subVectors(m.targetPos, m.pos).normalize();
					m.desiredVel.copy(m.toTarget).multiplyScalar(SWARM_PODS_CONFIG.diveSpeed);
					m.vel.lerp(m.desiredVel, Math.min(1, SWARM_PODS_CONFIG.turnRate * dt));
				} else {
					m.vel.y -= SWARM_PODS_CONFIG.gravity * 1.4 * dt;
				}
			}

			m.pos.addScaledVector(m.vel, dt);
			enemies.arenaConfig.clampToBounds(m.pos, 0.18);
			m.mesh.position.copy(m.pos);
			m.mesh.lookAt(m.pos.x + m.vel.x, m.pos.y + m.vel.y, m.pos.z + m.vel.z);
			const exhaust = m.mesh.getObjectByName('exhaust');
			if (exhaust) {
				const exhaustScale = m.phase === 'dive'
					? 0.9 + Math.random() * 0.45
					: 0.45 + Math.random() * 0.2;
				exhaust.scale.set(1, 1, exhaustScale);
			}

			m.smokeAcc += dt;
			if (m.smokeAcc >= SWARM_PODS_CONFIG.smokeInterval) {
				m.smokeAcc = 0;
				spawnSmoke(m.pos);
			}

			if (m.pos.y <= 0.15) {
				m.pos.y = 0.15;
				onMortarImpact(m.pos, null);
				missilePool.release(m);
				return;
			}
			if (m.target) {
				const dx = m.pos.x - m.target.x;
				const dz = m.pos.z - m.target.z;
				const horizontalDistanceSq = dx * dx + dz * dz;
				if (horizontalDistanceSq < 1.35 * 1.35 && Math.abs(m.pos.y - 0.55) < 1.1) {
					onMortarImpact(m.pos, m.target);
					missilePool.release(m);
				}
			}
		});

		flashPool.forEachActive((flash) => {
			flash.life -= dt;
			if (flash.life <= 0) flashPool.release(flash);
		});

		glowPool.forEachActive((glow) => {
			glow.life -= dt;
			glow.mesh.material.opacity = 0.22 * Math.max(0, glow.life / 0.12);
			if (glow.life <= 0) glowPool.release(glow);
		});

		casingPool.forEachActive((casing) => {
			casing.life -= dt;
			casing.vy -= 7.5 * dt;
			casing.mesh.position.x += casing.vx * dt;
			casing.mesh.position.y += casing.vy * dt;
			casing.mesh.position.z += casing.vz * dt;
			casing.mesh.rotation.x += casing.spinX * dt;
			casing.mesh.rotation.z += casing.spinZ * dt;
			casing.vx *= Math.pow(0.985, dt * 60);
			casing.vz *= Math.pow(0.985, dt * 60);
			if (casing.mesh.position.y <= 0.1) {
				casing.mesh.position.y = 0.1;
				if (!casing.bounced) {
					casing.vy = Math.abs(casing.vy) * 0.32;
					casing.bounced = true;
				} else {
					casing.vy = 0;
				}
			}
			casing.mesh.material.opacity = Math.min(1, casing.life * 2.5);
			if (casing.life <= 0) casingPool.release(casing);
		});

		smokePool.forEachActive((smoke) => {
			smoke.life -= dt;
			const lifeRatio = Math.max(0, smoke.life / SWARM_PODS_CONFIG.smokeLife);
			smoke.mesh.scale.setScalar(0.7 + (1 - lifeRatio) * 1.15);
			smoke.mesh.material.opacity = 0.58 * lifeRatio;
			if (smoke.life <= 0) smokePool.release(smoke);
		});

		impactFlashPool.forEachActive((flash) => {
			flash.life -= dt;
			const lifeRatio = Math.max(0, flash.life / 0.11);
			flash.mesh.scale.setScalar(0.62 + (1 - lifeRatio) * 0.9);
			flash.mesh.material.opacity = 0.9 * lifeRatio;
			if (flash.life <= 0) impactFlashPool.release(flash);
		});

		mortarRingPool.forEachActive((ring) => {
			ring.life -= dt;
			const progress = 1 - Math.max(0, ring.life / 0.32);
			ring.mesh.scale.setScalar(0.75 + progress * 4.5);
			ring.mesh.material.opacity = 0.75 * (1 - progress);
			if (ring.life <= 0) mortarRingPool.release(ring);
		});

		mortarSparkPool.forEachActive((spark) => {
			spark.life -= dt;
			spark.vy -= 11 * dt;
			spark.mesh.position.x += spark.vx * dt;
			spark.mesh.position.y = Math.max(0.04, spark.mesh.position.y + spark.vy * dt);
			spark.mesh.position.z += spark.vz * dt;
			spark.mesh.lookAt(
				spark.mesh.position.x + spark.vx,
				spark.mesh.position.y + spark.vy,
				spark.mesh.position.z + spark.vz,
			);
			const lifeRatio = Math.max(0.1, spark.life / 0.5);
			spark.mesh.scale.set(1, 1, lifeRatio * 1.25);
			spark.mesh.material.opacity = 0.9 * lifeRatio;
			if (spark.life <= 0) mortarSparkPool.release(spark);
		});

		minePool.forEachActive((mine) => {
			mine.life -= dt;
			mine.age += dt;
			if (!mine.settled) {
				mine.vy -= 5.8 * dt;
				mine.x += mine.vx * dt;
				mine.z += mine.vz * dt;
				mine.mesh.position.x = mine.x;
				mine.mesh.position.z = mine.z;
				mine.mesh.position.y += mine.vy * dt;
				mine.mesh.rotation.z += dt * 1.4;
				mine.vx *= Math.pow(0.82, dt);
				mine.vz *= Math.pow(0.82, dt);
				if (mine.mesh.position.y <= 0.1 && mine.vy < 0) {
					mine.mesh.position.y = 0.1;
					mine.settled = true;
					mine.vy = 0;
					mine.mesh.rotation.z = 0;
					mine.mesh.position.x = mine.x;
					mine.mesh.position.z = mine.z;
					mine.dusted = true;
					spawnSmoke(mine.mesh.position);
				}
			}

			const beacon = mine.mesh.getObjectByName('mineBeacon');
			if (beacon) {
				const remainingRatio = Math.max(0, mine.life / TUNING.powerups.mineLifetime);
				const pulseHz = 1.8 + (1 - remainingRatio) * 5.2;
				const pulse = 0.5 + 0.5 * Math.sin(mine.age * Math.PI * 2 * pulseHz);
				beacon.scale.setScalar(0.82 + pulse * 0.55);
				mineBeaconMaterial.opacity = 0.55 + pulse * 0.45;
			}

			let triggered = false;
			enemies.forEachEnemy((enemy) => {
				if (triggered || enemy.isSpawning) return;
				if (Math.hypot(enemy.x - mine.x, enemy.z - mine.z) < enemy.radius + 0.55) {
					triggered = true;
				}
			});
			if (triggered) {
				effects.spawnDeathBurst(mine.x, mine.z, 0xef4444);
				audio?.playExplosion();
				enemies.forEachEnemy((enemy) => {
					if (enemy.isSpawning) return;
					if (Math.hypot(enemy.x - mine.x, enemy.z - mine.z) <= TUNING.powerups.mineRadius + enemy.radius) {
						if (enemies.damage(enemy)) {
							effects.spawnDeathBurst(enemy.x, enemy.z, 0xfef08a);
							onTargetDestroyed(enemy);
						}
					}
				});
				minePool.release(mine);
			} else if (mine.life <= 0) {
				minePool.release(mine);
			}
		});
	}

	function clear() {
		pool.releaseAll();
		missilePool.releaseAll();
		minePool.releaseAll();
		flashPool.releaseAll();
		glowPool.releaseAll();
		casingPool.releaseAll();
		smokePool.releaseAll();
		impactFlashPool.releaseAll();
		mortarRingPool.releaseAll();
		mortarSparkPool.releaseAll();
		state.barrelKickLeft = 0;
		state.barrelKickRight = 0;
		state.chassisPitchKick = 0;
		state.recoilOffset = 0;
		buggy.resetWeaponVisuals?.();
	}

	return {
		fire,
		update,
		clear,
		dispose() {
			clear();
			coreGeo.dispose();
			coreMat.dispose();
			haloGeo.dispose();
			haloMat.dispose();
			flashTexture.dispose();
			flashGeometry.dispose();
			flashMaterial.dispose();
			glowGeometry.dispose();
			glowMaterial.dispose();
			casingGeometry.dispose();
			casingMaterial.dispose();
			mortarBodyGeo.dispose();
			mortarBodyMat.dispose();
			mortarNoseGeo.dispose();
			mortarNoseMat.dispose();
			mortarExhaustGeo.dispose();
			mortarExhaustMat.dispose();
			finGeo.dispose();
			finMat.dispose();
			smokeTexture.dispose();
			smokeGeometry.dispose();
			smokeMaterial.dispose();
			impactFlashGeometry.dispose();
			impactFlashMaterial.dispose();
			mortarRingGeometry.dispose();
			mortarRingMaterial.dispose();
			mortarSparkGeo.dispose();
			mortarSparkMat.dispose();
			for (const material of smokeMaterials) material.dispose();
			for (const material of impactFlashMaterials) material.dispose();
			for (const material of mortarRingMaterials) material.dispose();
			mineDiscGeometry.dispose();
			mineDiscMaterial.dispose();
			mineTrimGeometry.dispose();
			mineHazardMaterial.dispose();
			mineDarkTrimMaterial.dispose();
			mineProngGeometry.dispose();
			mineProngMaterial.dispose();
			mineBeaconGeometry.dispose();
			mineBeaconMaterial.dispose();
		},
	};
}
