import { TUNING } from '../config/tuning.js';

export function createGameState() {
	const state = {
		score: 0,
		highScore: 0,
		multiplier: 1,
		autoFireEnabled: true,
		isPaused: false,
		hp: TUNING.player.maxHealth,
		maxHp: TUNING.player.maxHealth,
		invulnTimer: 0,
		isGameOver: false,
		wave: 1,
		powerups: {
			overdrive: 0,
			sponsons: 0,
			rearguard: 0,
			swarm: 0,
			mines: 0,
			vacuum: 0,
			barrier: 0,
		},
		activatePowerup(type) {
			if (type in state.powerups) {
				state.powerups[type] = TUNING.powerups.durations[type];
			}
		},
		updatePowerups(dt) {
			for (const key of Object.keys(state.powerups)) {
				if (state.powerups[key] > 0) {
					state.powerups[key] = Math.max(0, state.powerups[key] - dt);
				}
			}
		},
		damagePlayer() {
			if (state.invulnTimer > 0 || state.isGameOver) return false;
			state.hp = Math.max(0, state.hp - 1);
			state.invulnTimer = TUNING.player.invulnerabilityDuration;
			if (state.hp === 0) state.isGameOver = true;
			return true;
		},
		resetRun() {
			state.score = 0;
			state.multiplier = 1;
			state.hp = state.maxHp;
			state.invulnTimer = 0;
			state.isGameOver = false;
			state.isPaused = false;
			state.wave = 1;
			for (const key of Object.keys(state.powerups)) {
				state.powerups[key] = 0;
			}
		},
	};
	return state;
}
