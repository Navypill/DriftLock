import { createPool } from '../core/pool.js';
import { TUNING } from '../config/tuning.js';
import { buildPickupRig, updatePickupRig, disposePickupRig } from './pickups.js';

export const POWERUP_META = Object.freeze({
	overdrive: { label: 'OVERDRIVE', color: 0x38bdf8 },
	sponsons: { label: 'SPONSONS', color: 0xf59e0b },
	rearguard: { label: 'REAR-GUARD', color: 0xf97316 },
	swarm: { label: 'SWARM PODS', color: 0xf43f5e },
	mines: { label: 'MINES', color: 0xef4444 },
	vacuum: { label: 'VACUUM', color: 0xef4444 },
	barrier: { label: 'BARRIER', color: 0x22c55e },
});

const POWERUP_KEYS = Object.keys(POWERUP_META);

const RIG_TYPE_BY_POWERUP = Object.freeze({
	overdrive: 'overdrive',
	sponsons: 'sponsons',
	rearguard: 'rearGuard',
	swarm: 'swarmPods',
	mines: 'mines',
	vacuum: 'vacuum',
	barrier: 'barrier',
});

export function createPowerupSystem({ scene, arena }) {
	const rigs = new Set();
	const pool = createPool(
		() => {
			const rig = buildPickupRig('overdrive');
			rig.visible = false;
			scene.add(rig);
			rigs.add(rig);
			return { rig, type: 'overdrive', x: 0, z: 0, life: 0 };
		},
		(item) => {
			item.rig.visible = false;
			item.life = 0;
		},
		TUNING.powerups.poolSize,
	);

	function spawn(x, z, type = POWERUP_KEYS[Math.floor(Math.random() * POWERUP_KEYS.length)]) {
		const item = pool.acquire();
		if (!item) return;
		const rigType = RIG_TYPE_BY_POWERUP[type];
		if (!rigType) {
			pool.release(item);
			return;
		}

		item.type = type;
		item.x = x;
		item.z = z;
		if (arena) arena.clampToBounds(item, 0.33);
		item.life = TUNING.powerups.lifetime;

		if (item.rig.userData.type !== rigType) {
			scene.remove(item.rig);
			disposePickupRig(item.rig);
			rigs.delete(item.rig);
			item.rig = buildPickupRig(rigType);
			scene.add(item.rig);
			rigs.add(item.rig);
		}

		item.rig.position.set(item.x, 0, item.z);
		item.rig.visible = true;
	}

	function update(dt, playerX, playerZ, onCollect) {
		pool.forEachActive((item) => {
			item.life -= dt;
			if (item.life <= 0) {
				pool.release(item);
				return;
			}
			updatePickupRig(item.rig, dt);
			item.rig.visible = item.life > 2 || Math.floor(item.life * 8) % 2 === 0;

			if (Math.hypot(playerX - item.x, playerZ - item.z) < TUNING.powerups.pickupRadius) {
				const collectedType = item.type;
				pool.release(item);
				if (onCollect) onCollect(collectedType);
			}
		});
	}

	return {
		spawn,
		update,
		clear() {
			pool.releaseAll();
		},
		dispose() {
			pool.releaseAll();
			for (const rig of rigs) {
				scene.remove(rig);
				disposePickupRig(rig);
			}
			rigs.clear();
		},
	};
}
