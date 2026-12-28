import * as THREE from 'three';
import { createPool } from '../core/pool.js';
import { TUNING } from '../config/tuning.js';

const DEFAULT_SURFACE_FX = Object.freeze({
	dustColor: 0xd99b66,
	dustOpacity: 0.5,
	dustSize: 0.95,
	skidColor: 0x120a06,
	skidOpacity: 0.34,
});

export function createParticleSystem(scene, options = {}) {
	const surfaceProfile = options.surfaceProfile || DEFAULT_SURFACE_FX;
	const count = TUNING.effects.dustPoolSize;
	const positions = new Float32Array(count * 3);
	const velocities = new Float32Array(count * 3);
	const ages = new Float32Array(count);
	const maxAges = new Float32Array(count);
	let cursor = 0;
	for (let index = 0; index < count; index += 1) { positions[index * 3 + 1] = -20; ages[index] = maxAges[index] = 1; }
	const dustGeometry = new THREE.BufferGeometry();
	dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
	const smokeCanvas = document.createElement('canvas');
	smokeCanvas.width = 64;
	smokeCanvas.height = 64;
	const sctx = smokeCanvas.getContext('2d');
	const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
	grad.addColorStop(0, 'rgba(255,255,255,0.9)');
	grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
	grad.addColorStop(1, 'rgba(255,255,255,0)');
	sctx.fillStyle = grad;
	sctx.fillRect(0, 0, 64, 64);
	const smokeTexture = new THREE.CanvasTexture(smokeCanvas);

	const dustMaterial = new THREE.PointsMaterial({
		color: surfaceProfile.dustColor ?? DEFAULT_SURFACE_FX.dustColor,
		map: smokeTexture,
		size: surfaceProfile.dustSize ?? DEFAULT_SURFACE_FX.dustSize,
		transparent: true,
		opacity: surfaceProfile.dustOpacity ?? DEFAULT_SURFACE_FX.dustOpacity,
		depthWrite: false,
	});
	const dust = new THREE.Points(dustGeometry, dustMaterial);
	scene.add(dust);

	const skidGeometry = new THREE.PlaneGeometry(0.26, 0.46);
	skidGeometry.rotateX(-Math.PI / 2);
	let skidOpacity = surfaceProfile.skidOpacity ?? DEFAULT_SURFACE_FX.skidOpacity;
	const skidTemplate = new THREE.MeshBasicMaterial({
		color: surfaceProfile.skidColor ?? DEFAULT_SURFACE_FX.skidColor,
		transparent: true,
		opacity: skidOpacity,
		depthWrite: false,
	});
	const skidMaterials = new Set();
	const skidMeshes = [];
	const skidPool = createPool(() => {
		const material = skidTemplate.clone();
		skidMaterials.add(material);
		const mesh = new THREE.Mesh(skidGeometry, material);
		skidMeshes.push(mesh);
		mesh.visible = false;
		scene.add(mesh);
		return { mesh, age: 0 };
	}, (skid) => { skid.mesh.visible = false; skid.age = 0; skid.mesh.material.opacity = skidOpacity; }, TUNING.effects.maxSkidMarks);

	const sparkGeometry = new THREE.BoxGeometry(0.028, 0.028, 0.36);
	const sparkMaterials = new Set();
	const sparkMeshes = [];
	const sparkPool = createPool(() => {
		const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
		sparkMaterials.add(material);
		const mesh = new THREE.Mesh(sparkGeometry, material);
		mesh.castShadow = false;
		sparkMeshes.push(mesh);
		mesh.visible = false;
		scene.add(mesh);
		return { mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0 };
	}, (spark) => { spark.mesh.visible = false; spark.life = 0; }, TUNING.effects.sparkPoolSize);

	function emitDust(x, z, vx, vz, intensity = 1) {
		const index = cursor;
		cursor = (cursor + 1) % count;
		const offset = index * 3;
		positions[offset] = x + (Math.random() - 0.5) * 0.28;
		positions[offset + 1] = 0.14 + Math.random() * 0.18;
		positions[offset + 2] = z + (Math.random() - 0.5) * 0.28;
		velocities[offset] = -vx * 0.18 + (Math.random() - 0.5) * 1.4 * intensity;
		velocities[offset + 1] = 0.45 + Math.random() * 0.85 * intensity;
		velocities[offset + 2] = -vz * 0.18 + (Math.random() - 0.5) * 1.4 * intensity;
		ages[index] = 0;
		maxAges[index] = 0.45 + Math.random() * 0.45;
	}

	let lastSkidX = null;
	let lastSkidZ = null;
	function addSkid(x, z, yaw) {
		const skid = skidPool.acquire();
		if (!skid) return;
		if (lastSkidX !== null && Math.hypot(x - lastSkidX, z - lastSkidZ) < 1.4) {
			const dx = x - lastSkidX;
			const dz = z - lastSkidZ;
			const len = Math.max(0.46, Math.hypot(dx, dz) + 0.12);
			skid.mesh.position.set((x + lastSkidX) * 0.5, 0.02, (z + lastSkidZ) * 0.5);
			skid.mesh.rotation.y = Math.atan2(dx, dz);
			skid.mesh.scale.set(1, 1, len / 0.46);
		} else {
			skid.mesh.position.set(x, 0.02, z);
			skid.mesh.rotation.y = yaw;
			skid.mesh.scale.set(1, 1, 1);
		}
		lastSkidX = x;
		lastSkidZ = z;
		skid.mesh.visible = true;
	}

	function setSurfaceProfile(profile = DEFAULT_SURFACE_FX) {
		dustMaterial.color.setHex(profile.dustColor ?? DEFAULT_SURFACE_FX.dustColor);
		dustMaterial.opacity = profile.dustOpacity ?? DEFAULT_SURFACE_FX.dustOpacity;
		dustMaterial.size = profile.dustSize ?? DEFAULT_SURFACE_FX.dustSize;
		skidOpacity = profile.skidOpacity ?? DEFAULT_SURFACE_FX.skidOpacity;
		skidTemplate.color.setHex(profile.skidColor ?? DEFAULT_SURFACE_FX.skidColor);
		skidTemplate.opacity = skidOpacity;
		for (const material of skidMaterials) {
			material.color.copy(skidTemplate.color);
			material.opacity = skidOpacity;
		}
	}

	function spawnSparks(x, z, color = 0xfbbf24, count = TUNING.effects.sparkCount, speedScale = 1, dirX = 0, dirZ = 0) {
		const hasDir = dirX !== 0 || dirZ !== 0;
		const baseAngle = hasDir ? Math.atan2(dirZ, dirX) : 0;
		for (let index = 0; index < count; index += 1) {
			const spark = sparkPool.acquire();
			if (!spark) break;
			spark.mesh.position.set(x, 0.55 + Math.random() * 0.3, z);
			spark.mesh.visible = true;
			spark.mesh.material.color.setHex(color);
			spark.mesh.material.opacity = 1;
			const angle = hasDir ? baseAngle + (Math.random() - 0.5) * 1.4 : Math.random() * Math.PI * 2;
			const speed = (2.8 + Math.random() * 6.0) * speedScale;
			spark.vx = Math.cos(angle) * speed;
			spark.vy = (1.8 + Math.random() * 3.8) * speedScale;
			spark.vz = Math.sin(angle) * speed;
			spark.life = 0.35 + Math.random() * 0.2;
			spark.maxLife = 0.55;
		}
	}

	const shockwaveGeometry = new THREE.RingGeometry(0.45, 0.8, 36);
	shockwaveGeometry.rotateX(-Math.PI / 2);
	const shockwaveMaterial = new THREE.MeshBasicMaterial({
		color: 0x38bdf8,
		transparent: true,
		opacity: 0,
		side: THREE.DoubleSide,
		depthWrite: false,
	});
	const shockwaveMesh = new THREE.Mesh(shockwaveGeometry, shockwaveMaterial);
	shockwaveMesh.visible = false;
	scene.add(shockwaveMesh);
	let shockwaveAge = 0;
	const shockwaveDuration = 0.6;

	function spawnShockwave(x, z, color = 0x38bdf8) {
		shockwaveAge = 0.001;
		shockwaveMaterial.color.setHex(color);
		shockwaveMaterial.opacity = 0.9;
		shockwaveMesh.position.set(x, 0.06, z);
		shockwaveMesh.scale.setScalar(1);
		shockwaveMesh.visible = true;
	}

	function spawnDeathBurst(x, z, color = 0xfef08a, dirX = 0, dirZ = 0) {
		spawnSparks(x, z, color, 12, 1.45, dirX, dirZ);
		spawnSparks(x, z, 0x9a3412, 6, 1.15, dirX, dirZ);
	}

	function update(dt) {
		let dirty = false;
		for (let index = 0; index < count; index += 1) {
			if (ages[index] >= maxAges[index]) continue;
			ages[index] += dt;
			const offset = index * 3;
			positions[offset] += velocities[offset] * dt;
			positions[offset + 1] += velocities[offset + 1] * dt;
			positions[offset + 2] += velocities[offset + 2] * dt;
			velocities[offset] *= 0.96;
			velocities[offset + 2] *= 0.96;
			if (ages[index] >= maxAges[index]) positions[offset + 1] = -20;
			dirty = true;
		}
		if (dirty) dustGeometry.attributes.position.needsUpdate = true;
		skidPool.forEachActive((skid) => {
			skid.age += dt;
			skid.mesh.material.opacity = Math.max(0, 0.34 * (1 - skid.age / TUNING.effects.skidLifetime));
			if (skid.age >= TUNING.effects.skidLifetime) skidPool.release(skid);
		});
		sparkPool.forEachActive((spark) => {
			spark.life -= dt;
			spark.vy -= 12 * dt;
			spark.mesh.position.x += spark.vx * dt;
			spark.mesh.position.y = Math.max(0.04, spark.mesh.position.y + spark.vy * dt);
			spark.mesh.position.z += spark.vz * dt;
			spark.mesh.lookAt(
				spark.mesh.position.x + spark.vx,
				spark.mesh.position.y + spark.vy,
				spark.mesh.position.z + spark.vz,
			);
			const lifeRatio = Math.max(0.1, spark.life / spark.maxLife);
			spark.mesh.scale.set(1, 1, lifeRatio * 1.3);
			spark.mesh.material.opacity = Math.max(0, spark.life / spark.maxLife);
			if (spark.life <= 0) sparkPool.release(spark);
		});
		if (shockwaveAge > 0) {
			shockwaveAge += dt;
			const t = shockwaveAge / shockwaveDuration;
			if (t >= 1) {
				shockwaveAge = 0;
				shockwaveMesh.visible = false;
			} else {
				shockwaveMesh.scale.setScalar(1 + t * 54);
				shockwaveMaterial.opacity = 0.9 * (1 - t);
			}
		}
	}

	const shockwaveInfo = { active: false, x: 0, z: 0, radius: 0 };
	function getShockwave() {
		shockwaveInfo.active = shockwaveAge > 0;
		shockwaveInfo.x = shockwaveMesh.position.x;
		shockwaveInfo.z = shockwaveMesh.position.z;
		shockwaveInfo.radius = 0.8 * shockwaveMesh.scale.x;
		return shockwaveInfo;
	}

	return {
		emitDust, addSkid, setSurfaceProfile, spawnSparks, spawnDeathBurst, spawnShockwave, getShockwave, update,
		dispose() {
			scene.remove(dust);
			scene.remove(shockwaveMesh);
			for (const mesh of skidMeshes) scene.remove(mesh);
			for (const mesh of sparkMeshes) scene.remove(mesh);
			dustGeometry.dispose(); dustMaterial.dispose(); smokeTexture.dispose(); skidGeometry.dispose(); skidTemplate.dispose(); sparkGeometry.dispose();
			for (const material of skidMaterials) material.dispose();
			shockwaveGeometry.dispose(); shockwaveMaterial.dispose();
			for (const material of sparkMaterials) material.dispose();
		},
	};
}
