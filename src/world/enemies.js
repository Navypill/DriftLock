import { createPool } from '../core/pool.js';
import { TUNING } from '../config/tuning.js';
import { createEnemyBuggyMesh } from './enemyBuggies.js';
import { buildClosingReticleSpawnRing, updateClosingReticleSpawnRing, disposeClosingReticleSpawnRing } from './spawnReticle.js';

const ENEMY_TYPES = {
	chaser: TUNING.enemies.chaser,
	flanker: TUNING.enemies.flanker,
	bruiser: TUNING.enemies.bruiser,
};

export function createEnemySystem({ scene, getPlayerPosition, onWaveChange, arenaConfig: bounds, spawnEntries }) {
	const arenaConfig = bounds;
	const spawnPoint = { x: 0, z: 0 };

	const markerRigs = new Set();
	const markerPool = createPool(
		() => {
			const rig = buildClosingReticleSpawnRing({ color: 0xef4444 });
			rig.visible = false;
			scene.add(rig);
			markerRigs.add(rig);
			return { rig, x: 0, z: 0, timer: 0, type: 'chaser' };
		},
		(marker) => {
			marker.rig.visible = false;
			marker.rig.userData.elapsed = 0;
			marker.rig.userData.spinAngle = 0;
			marker.rig.userData.reticleGroup.rotation.y = 0;
			marker.rig.userData.reticleGroup.scale.setScalar(marker.rig.userData.startRadius);
			for (const bracket of marker.rig.userData.brackets) {
				bracket.pivot.rotation.y = bracket.baseAngle;
			}
			marker.timer = 0;
		},
		TUNING.enemies.markerPoolSize,
	);

	function makeBuggyPool(type, capacity) {
		return createPool(
			() => {
				const buggy = createEnemyBuggyMesh(type);
				buggy.root.visible = false;
				scene.add(buggy.root);
				return { buggy, meshRig: buggy, type, x: 0, z: 0, vx: 0, vz: 0, hp: 1, speed: 5, radius: 0.48, score: 150, hitFlash: 0, alive: false, isSpawning: false, entryHandoff: false };
			},
			(enemy) => {
				enemy.buggy.root.visible = false;
				enemy.buggy.root.scale.setScalar(1);
				enemy.buggy.setHitFlash(false);
				enemy.hitFlash = 0;
				enemy.alive = false;
					enemy.isSpawning = false;
				enemy.entryHandoff = false;
			},
			capacity,
		);
	}

	const enemyPools = {
		chaser: makeBuggyPool('chaser', 24),
		flanker: makeBuggyPool('flanker', 16),
		bruiser: makeBuggyPool('bruiser', 8),
	};

	function forEachEnemy(callback) {
		enemyPools.chaser.forEachActive(callback);
		enemyPools.flanker.forEachActive(callback);
		enemyPools.bruiser.forEachActive(callback);
	}

	function activeEnemyCount() {
		return enemyPools.chaser.activeCount + enemyPools.flanker.activeCount + enemyPools.bruiser.activeCount;
	}

	let wave = 1;
	let remainingToSpawn = 0;
	let spawnTimer = 0;
	let waveDelayTimer = 0;

	function startWave(waveNumber) {
		wave = waveNumber;
		remainingToSpawn = TUNING.enemies.baseWaveCount + (wave - 1) * TUNING.enemies.waveCountStep;
		spawnTimer = 0.25;
		waveDelayTimer = 0;
		if (onWaveChange) onWaveChange(wave);
	}

	function pickEnemyType() {
		const roll = Math.random();
		if (wave === 1) return 'chaser';
		if (wave === 2) return roll < 0.7 ? 'chaser' : 'flanker';
		if (roll < 0.5) return 'chaser';
		if (roll < 0.82) return 'flanker';
		return 'bruiser';
	}

	function spawnMarker() {
		const marker = markerPool.acquire();
		if (!marker) return;
		const player = getPlayerPosition();
		let x = 0;
		let z = 0;
		const point = arenaConfig.getRandomPerimeterSpawnPoint(
			TUNING.enemies.spawnPadding,
			spawnPoint,
			player,
			TUNING.enemies.playerClearance,
		);
		x = point.x;
		z = point.z;
		const type = pickEnemyType();
		const spec = ENEMY_TYPES[type];
		marker.x = x;
		marker.z = z;
		marker.type = type;
		marker.timer = TUNING.enemies.spawnTelegraphDuration;
		marker.rig.position.set(x, 0, z);
		marker.rig.userData.arcMat.color.setHex(spec.color);
		marker.rig.userData.elapsed = 0;
		marker.rig.userData.spinAngle = 0;
		marker.rig.userData.reticleGroup.rotation.y = 0;
		marker.rig.visible = true;
	}

	function materializeEnemy(type, spawnPos) {
		const enemy = enemyPools[type].acquire();
		if (!enemy) return;
		const spec = ENEMY_TYPES[type];
		enemy.type = type;
		enemy.x = spawnPos.x;
		enemy.z = spawnPos.z;
		enemy.vx = 0;
		enemy.vz = 0;
		enemy.hp = spec.hp;
		enemy.speed = spec.speed;
		enemy.radius = spec.radius;
		enemy.score = spec.score;
		enemy.hitFlash = 0;
		enemy.alive = true;
		enemy.entryHandoff = false;

		enemy.buggy.root.scale.setScalar(1);
		enemy.buggy.root.position.set(spawnPos.x, 0, spawnPos.z);
		enemy.buggy.root.visible = true;
		if (spawnEntries) {
			spawnEntries.spawnEntry({
				type: enemy.type,
				rig: enemy.meshRig,
				targetPos: spawnPos,
				entity: enemy,
				onComplete(exitVelocity) {
					enemy.vx = exitVelocity.x;
					enemy.vz = exitVelocity.z;
					enemy.entryHandoff = true;
				},
			});
		}
	}

	function damage(enemy) {
		if (enemy.isSpawning) return false;
		enemy.hp -= 1;
		enemy.hitFlash = 1 / 60;
		if (enemy.hp > 0) return false;
		enemy.alive = false;
		enemyPools[enemy.type].release(enemy);
		return true;
	}

	function update(dt) {
		if (remainingToSpawn > 0) {
			spawnTimer -= dt;
			if (spawnTimer <= 0) {
				spawnMarker();
				remainingToSpawn -= 1;
				spawnTimer = Math.max(TUNING.enemies.minSpawnInterval, TUNING.enemies.baseSpawnInterval - (wave - 1) * 0.03);
			}
		} else if (activeEnemyCount() === 0 && markerPool.activeCount === 0) {
			waveDelayTimer += dt;
			if (waveDelayTimer >= TUNING.enemies.waveClearDelay) {
				startWave(wave + 1);
			}
		}

		markerPool.forEachActive((marker) => {
			marker.timer -= dt;
			const progress = 1 - Math.max(0, marker.timer) / TUNING.enemies.spawnTelegraphDuration;
			updateClosingReticleSpawnRing(marker.rig, progress, dt);
			if (marker.timer <= 0) {
				const { type } = marker;
				markerPool.release(marker);
				materializeEnemy(type, marker);
			}
		});

		const player = getPlayerPosition();
		forEachEnemy((enemy) => {
			if (enemy.isSpawning) return;
			if (!enemy.entryHandoff) {
				let targetX = player.x;
				let targetZ = player.z;
				if (enemy.type === 'flanker') {
					const lead = TUNING.enemies.flanker.leadTime;
					targetX += (player.vx || 0) * lead;
					targetZ += (player.vz || 0) * lead;
				}
				const dx = targetX - enemy.x;
				const dz = targetZ - enemy.z;
				const dist = Math.hypot(dx, dz) || 1;
				enemy.vx = (dx / dist) * enemy.speed;
				enemy.vz = (dz / dist) * enemy.speed;
			}
			enemy.entryHandoff = false;
			enemy.x += enemy.vx * dt;
			enemy.z += enemy.vz * dt;
			const attemptedX = enemy.x;
			const attemptedZ = enemy.z;
			if (arenaConfig.clampToBounds(enemy, enemy.radius)) {
				let normalX = attemptedX - enemy.x;
				let normalZ = attemptedZ - enemy.z;
				const normalLength = Math.hypot(normalX, normalZ) || 1;
				normalX /= normalLength;
				normalZ /= normalLength;
				const outwardSpeed = enemy.vx * normalX + enemy.vz * normalZ;
				if (outwardSpeed > 0) {
					const bounce = (1 + TUNING.player.wallBounce) * outwardSpeed;
					enemy.vx -= normalX * bounce;
					enemy.vz -= normalZ * bounce;
				}
			}
			enemy.buggy.root.position.set(enemy.x, 0, enemy.z);
			enemy.buggy.root.rotation.y = Math.atan2(enemy.vx, enemy.vz);

			if (enemy.hitFlash > 0) {
				enemy.hitFlash -= dt;
				enemy.buggy.setHitFlash(true);
				enemy.buggy.root.scale.setScalar(1.06);
			} else {
				enemy.buggy.setHitFlash(false);
				enemy.buggy.root.scale.setScalar(1);
			}
		});
	}

	function clearMarkers() {
		markerPool.releaseAll();
	}

	function vaporizeWithin(x, z, radius, onVaporize) {
		forEachEnemy((enemy) => {
			if (enemy.isSpawning) return;
			if (Math.hypot(enemy.x - x, enemy.z - z) <= radius + enemy.radius) {
				enemyPools[enemy.type].release(enemy);
				if (onVaporize) onVaporize(enemy);
			}
		});
	}

	function clearActive() {
		markerPool.releaseAll();
		enemyPools.chaser.releaseAll();
		enemyPools.flanker.releaseAll();
		enemyPools.bruiser.releaseAll();
	}

	function reset() {
		clearActive();
		startWave(1);
	}

	return {
		arenaConfig,
		get wave() {
			return wave;
		},
		forEachEnemy,
		damage,
		clearMarkers,
		vaporizeWithin,
		clearActive,
		reset,
		update,
		setArenaConfig(config) {
			if (config !== arenaConfig) Object.assign(arenaConfig, config);
		},
		dispose() {
			markerPool.releaseAll();
			enemyPools.chaser.releaseAll();
			enemyPools.flanker.releaseAll();
			enemyPools.bruiser.releaseAll();
			for (const rig of markerRigs) {
				scene.remove(rig);
				disposeClosingReticleSpawnRing(rig);
			}
			markerRigs.clear();
		},
	};
}
