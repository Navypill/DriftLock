import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { TUNING } from './config/tuning.js';
import { createControls } from './core/controls.js';
import {
	loadStickMode,
	loadStickOpacity,
	saveStickMode,
	saveStickOpacity,
} from './core/controlSettings.js';
import { createGameState } from './core/gameState.js';
import { createDriftState, createMotionState, updateDrift } from './buggy/driftPhysics.js';
import { createBuggyMesh } from './buggy/buggyMesh.js';
import { createArena } from './world/arena.js';
import { createEnemySystem } from './world/enemies.js';
import { SpawnEntryManager } from './world/spawnEntries.js';
import { createScrapSystem } from './world/scrap.js';
import { createPowerupSystem, POWERUP_META } from './world/powerups.js';
import { ExplosionManager } from './world/explosions.js';
import { createParticleSystem } from './fx/particles.js';
import { createAudioSystem } from './fx/audio.js';
import { createWeapons } from './buggy/weapons.js';

const canvas = document.querySelector('#game-canvas');
const scoreElement = document.querySelector('#score-display');
const highScoreElement = document.querySelector('#highscore-display');
const multiplierElement = document.querySelector('#mult-display');
const waveElement = document.querySelector('#wave-display');
const hullElement = document.querySelector('#hull-display');
const gameOverOverlay = document.querySelector('#gameover-overlay');
const gameOverSummary = document.querySelector('#gameover-summary');
const powerupHud = document.querySelector('#powerup-hud');
const autoFireButton = document.querySelector('#autofire-btn');
const pauseButton = document.querySelector('#pause-btn');
const pauseBars = document.querySelector('#pause-icon-bars');
const pausePlay = document.querySelector('#pause-icon-play');
const pauseMenu = document.querySelector('#pause-menu');
const resumeButton = document.querySelector('#resume-btn');
const restartRunButton = document.querySelector('#restart-run-btn');
const stickModeSelect = document.querySelector('#stick-mode-select');
const stickOpacitySlider = document.querySelector('#stick-opacity-slider');
const stickOpacityValue = document.querySelector('#stick-opacity-value');
const resetButton = document.querySelector('#reset-btn');

if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Game canvas was not found.');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(TUNING.camera.fov, 1, TUNING.camera.near, TUNING.camera.far);
const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
rimLight.position.set(-14, 18, -16);
scene.add(rimLight);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.42, 0.35, 0.78);
composer.addPass(bloomPass);
const pmrem = new THREE.PMREMGenerator(renderer);
const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = environment.texture;
scene.environmentIntensity = 0.78;
pmrem.dispose();

const state = createGameState();
const buggyState = createDriftState();
const motion = createMotionState();
const arena = createArena(scene);
const buggy = createBuggyMesh();
scene.add(buggy.root);
const spawnEntries = new SpawnEntryManager(scene, { arenaRadius: TUNING.arena.radius });
const playerSpawnPos = { x: 0, z: -arena.config.endRadius + TUNING.player.collisionPadding };
const effects = createParticleSystem(scene, { surfaceProfile: arena.config.surfaceProfile });
const audio = createAudioSystem();
const scrap = createScrapSystem({ scene, arena: arena.config });
const powerups = createPowerupSystem({ scene, arena: arena.config });
const initialStickMode = loadStickMode();
stickModeSelect.value = initialStickMode;
const initialStickOpacity = loadStickOpacity();
stickOpacitySlider.value = String(Math.round(initialStickOpacity * 100));
const enemies = createEnemySystem({
	scene,
	arenaConfig: arena.config,
	getPlayerPosition: () => buggyState,
	spawnEntries,
	onWaveChange(wave) {
		state.wave = wave;
		updateHud();
	},
});
const controls = createControls({
	renderer,
	camera,
	leftZone: document.querySelector('#left-stick-zone'),
	leftPuck: document.querySelector('#left-stick-puck'),
	rightZone: document.querySelector('#right-stick-zone'),
	rightPuck: document.querySelector('#right-stick-puck'),
	stickMode: initialStickMode,
});
controls.setStickOpacity(initialStickOpacity);
stickOpacityValue.value = `${Math.round(initialStickOpacity * 100)}%`;

function updateHud() {
	const score = Math.floor(state.score);
	state.highScore = Math.max(state.highScore, score);
	scoreElement.textContent = score.toLocaleString();
	highScoreElement.textContent = Math.floor(state.highScore).toLocaleString();
	multiplierElement.textContent = `${state.multiplier}x`;
	waveElement.textContent = String(state.wave);
	hullElement.textContent = `${state.hp}/${state.maxHp}`;

	const activeKeys = Object.keys(state.powerups).filter((k) => state.powerups[k] > 0);
	powerupHud.innerHTML = activeKeys
		.map((k) => {
			const pct = Math.max(0, Math.min(100, (state.powerups[k] / TUNING.powerups.durations[k]) * 100));
			const meta = POWERUP_META[k];
			const hex = `#${meta.color.toString(16).padStart(6, '0')}`;
			return `<div class="powerup-pill"><span>${meta.label}</span><div class="powerup-bar" style="width:${pct}%;background:${hex}"></div></div>`;
		})
		.join('');
}

function spawnScrapForEnemy(enemy, dirX = 0, dirZ = 0) {
	if (!enemy) return;
	if (enemy.type === 'bruiser') scrap.spawn(enemy.x, enemy.z, 4, 1.35, dirX, dirZ);
	else if (enemy.type === 'flanker') scrap.spawn(enemy.x, enemy.z, 2, 1.15, dirX, dirZ);
	else scrap.spawn(enemy.x, enemy.z, 1, 1, dirX, dirZ);
}

let shakeTimer = 0;
let shakeIntensity = 0;
let hitstopTimer = 0;
function addShake(intensity = 0.14, duration = 0.12) {
	shakeIntensity = Math.max(shakeIntensity, intensity);
	shakeTimer = Math.max(shakeTimer, duration);
}
function addHitstop(duration = 0.03) {
	hitstopTimer = Math.max(hitstopTimer, duration);
}

const impactDir = new THREE.Vector3();
const explosions = new ExplosionManager(scene, { poolSize: 32, onShake: addShake });

function handleEnemyDestroyed(enemy, dirX = 0, dirZ = 0, isRamKill = false) {
	const isBruiser = enemy?.type === 'bruiser';
	if (isRamKill && enemy) effects.spawnDeathBurst(enemy.x, enemy.z, 0xfef08a, dirX, dirZ);
	state.score += (enemy?.score ?? TUNING.weapons.scorePerTarget) * state.multiplier;
	spawnScrapForEnemy(enemy, dirX, dirZ);
	if (enemy) {
		impactDir.set(dirX, 0, dirZ);
		explosions.spawnEnemyDeathExplosion(enemy.type, enemy.buggy.root.position, impactDir);
	}
	if (enemy && (isBruiser || Math.random() < TUNING.powerups.dropChance)) {
		powerups.spawn(enemy.x, enemy.z);
	}
	audio.playExplosion();
	if (isRamKill) {
		addShake(0.14, 0.12);
	} else {
		addShake(isBruiser ? 0.28 : 0.12, isBruiser ? 0.16 : 0.12);
		if (isBruiser) addHitstop(0.032);
	}
	updateHud();
}

const weapons = createWeapons({
	scene,
	state: buggyState,
	buggy,
	enemies,
	effects,
	audio,
	onTargetDestroyed(enemy, dirX = 0, dirZ = 0) {
		handleEnemyDestroyed(enemy, dirX, dirZ);
	},
});

function spawnPlayerEntry(respawnPos = null) {
	const spawnPos = respawnPos ?? playerSpawnPos;
	buggyState.x = spawnPos.x;
	buggyState.z = spawnPos.z;
	buggyState.vx = 0;
	buggyState.vz = 0;
	buggyState.facingYaw = 0;
	buggyState.hullRoll = 0;
	buggyState.hullPitch = 0;
	buggyState.isSpawning = false;
	motion.forwardSpeed = 0;
	motion.lateralSpeed = 0;
	motion.speed = 0;
	motion.slipDeg = 0;
	motion.isMoving = false;
	motion.isDriftingHard = false;
	buggy.root.visible = true;
	spawnEntries.spawnEntry({
		type: 'player',
		mode: 'orbital_drop',
		rig: buggy,
		targetPos: spawnPos,
		targetYaw: buggyState.facingYaw,
		entity: buggyState,
		onComplete() {
			buggyState.vx = 0;
			buggyState.vz = 0;
		},
	});
}

autoFireButton.addEventListener('click', () => {
	state.autoFireEnabled = !state.autoFireEnabled;
	autoFireButton.dataset.active = String(state.autoFireEnabled);
	autoFireButton.textContent = state.autoFireEnabled ? 'Auto: ON' : 'Auto: OFF';
	autoFireButton.setAttribute('aria-pressed', String(state.autoFireEnabled));
});

let lastFrameTime = performance.now();
function setPaused(paused) {
	state.isPaused = paused;
	pauseMenu.classList.toggle('is-hidden', !paused);
	pauseBars.classList.toggle('is-hidden', paused);
	pausePlay.classList.toggle('is-hidden', !paused);
	pauseButton.setAttribute('aria-label', paused ? 'Resume game' : 'Pause game');
	pauseButton.setAttribute('aria-pressed', String(paused));
	controls.setEnabled(!paused);
	accumulator = 0;
	lastFrameTime = performance.now();
}

pauseButton.addEventListener('click', () => setPaused(!state.isPaused));
resumeButton.addEventListener('click', () => setPaused(false));
restartRunButton.addEventListener('click', restartRun);
stickModeSelect.addEventListener('change', () => {
	controls.setStickMode(stickModeSelect.value);
	saveStickMode(stickModeSelect.value);
});
stickOpacitySlider.addEventListener('input', () => {
	const opacity = Number(stickOpacitySlider.value) / 100;
	controls.setStickOpacity(opacity);
	stickOpacityValue.value = `${stickOpacitySlider.value}%`;
	saveStickOpacity(opacity);
});
function handlePauseKey(event) {
	if (event.code !== 'Escape' || event.repeat) return;
	event.preventDefault();
	setPaused(!state.isPaused);
}
window.addEventListener('keydown', handlePauseKey);

function restartRun() {
	spawnEntries.reset();
	state.resetRun();
	setPaused(false);
	gameOverOverlay.classList.add('is-hidden');
	weapons.clear();
	enemies.reset();
	scrap.clear();
	powerups.clear();
	spawnPlayerEntry();
	updateHud();
}

resetButton.addEventListener('click', restartRun);
gameOverOverlay.addEventListener('pointerdown', (event) => {
	event.preventDefault();
	restartRun();
});

const cameraBasePos = new THREE.Vector3();
const cameraTarget = new THREE.Vector2(0, 0);
let cameraHeight = 26;

function positionCamera() {
	const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5);
	cameraHeight = (TUNING.camera.visibleHeight * 0.5) / tangent;
	cameraBasePos.set(cameraTarget.x, cameraHeight, cameraTarget.y + cameraHeight * TUNING.camera.zOffset);
	camera.position.copy(cameraBasePos);
	camera.lookAt(cameraTarget.x, 0, cameraTarget.y);
}

let lastWidth = 0;
let lastHeight = 0;
let lastPixelRatio = 0;
function resize() {
	const width = canvas.clientWidth || window.innerWidth;
	const height = canvas.clientHeight || window.innerHeight;
	const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
	if (width === lastWidth && height === lastHeight && pixelRatio === lastPixelRatio) return;
	lastWidth = width;
	lastHeight = height;
	lastPixelRatio = pixelRatio;
	camera.aspect = width / height;
	camera.updateProjectionMatrix();
	renderer.setPixelRatio(pixelRatio);
	renderer.setSize(width, height, false);
	composer.setPixelRatio(pixelRatio);
	composer.setSize(width, height);
	bloomPass.resolution.set(width * 0.5, height * 0.5);
	arena.resize(camera.aspect);
	enemies.setArenaConfig(arena.config);
	positionCamera();
}

const canvasResizeObserver = new ResizeObserver(resize);
canvasResizeObserver.observe(canvas);
resize();
enemies.setArenaConfig(arena.config);
enemies.reset();
spawnPlayerEntry();
window.addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);
window.addEventListener('pointerdown', audio.unlock, { once: true, passive: true });
window.addEventListener('keydown', audio.unlock, { once: true, passive: true });
updateHud();

const wheelWorldPosition = new THREE.Vector3();
const fixedStep = TUNING.simulation.fixedStep;
let elapsedTime = 0;
let accumulator = 0;
let animationFrame = 0;
let running = true;

function update(dt) {
	elapsedTime += dt;
	spawnEntries.update(dt);
	if (state.isGameOver) {
		const sw = effects.getShockwave();
	if (sw.active) {
		enemies.vaporizeWithin(sw.x, sw.z, sw.radius, (enemy) => {
			effects.spawnDeathBurst(enemy.x, enemy.z, 0x38bdf8);
		});
		scrap.clearWithin(sw.x, sw.z, sw.radius);
	}
	effects.update(dt);
	explosions.update(dt);
		return;
	}
	if (state.invulnTimer > 0) {
		state.invulnTimer = Math.max(0, state.invulnTimer - dt);
		buggy.root.visible = state.invulnTimer === 0 || Math.floor(state.invulnTimer * 18) % 2 === 0;
	} else {
		buggy.root.visible = true;
	}
	state.updatePowerups(dt);
	buggy.updateBarrier(dt, state.powerups.barrier);
	if (!buggyState.isSpawning) {
		const input = controls.read(buggyState.x, buggyState.z);
		updateDrift(buggyState, input.movement, input.aim, arena.config, dt, motion);
		buggy.updateVisuals(buggyState, motion, elapsedTime, dt);
	}
	updateHud();

	if (!buggyState.isSpawning && motion.isMoving) {
		const count = motion.isDriftingHard ? 4 : 2;
		for (let index = 0; index < count; index += 1) {
			const wheel = buggy.wheels[2 + index % 2];
			wheel.rootGroup.getWorldPosition(wheelWorldPosition);
			effects.emitDust(wheelWorldPosition.x, wheelWorldPosition.z, buggyState.vx, buggyState.vz, motion.isDriftingHard ? 1.6 : 0.3);
			if (motion.isDriftingHard) effects.addSkid(wheelWorldPosition.x, wheelWorldPosition.z, buggyState.facingYaw);
		}
	}
	if (!buggyState.isSpawning) weapons.update(dt, state.autoFireEnabled, state.powerups);
	if (!buggyState.isSpawning) enemies.update(dt);
	const magnetRadius = state.powerups.vacuum > 0 ? TUNING.powerups.vacuumMagnetRadius : TUNING.scrap.magnetRadius;
	scrap.update(dt, buggyState.x, buggyState.z, () => {
		state.multiplier += 1;
		effects.spawnSparks(buggyState.x, buggyState.z, 0xfacc15);
		audio.playPickup();
		updateHud();
	}, magnetRadius, state.powerups.vacuum > 0);
	powerups.update(dt, buggyState.x, buggyState.z, (type) => {
		state.activatePowerup(type);
		effects.spawnSparks(buggyState.x, buggyState.z, POWERUP_META[type].color);
		audio.playPickup();
		updateHud();
	});
	const forwardX = Math.sin(buggyState.facingYaw);
	const forwardZ = Math.cos(buggyState.facingYaw);
	let deathRespawnPos = null;
	enemies.forEachEnemy((enemy) => {
		if (state.isGameOver || buggyState.isSpawning || enemy.isSpawning) return;
		const dx = enemy.x - buggyState.x;
		const dz = enemy.z - buggyState.z;
		const dist = Math.hypot(dx, dz);
		if (dist >= enemy.radius + TUNING.player.hitRadius) return;

		const isFrontRam =
			enemy.hp <= TUNING.scrap.ramMaxEnemyHp &&
			motion.speed >= TUNING.scrap.ramMinSpeed &&
			dist > 0.001 &&
			(dx / dist) * forwardX + (dz / dist) * forwardZ > 0.35;

		if (isFrontRam || state.powerups.barrier > 0) {
			if (state.powerups.barrier > 0) buggy.flashBarrier();
			if (enemies.damage(enemy)) {
				handleEnemyDestroyed(enemy, forwardX, forwardZ, true);
			}
			return;
		}

		if (state.invulnTimer <= 0 && state.damagePlayer()) {
			effects.spawnDeathBurst(buggyState.x, buggyState.z, 0xef4444);
			audio.playExplosion();
			addShake(0.42, 0.28);
			addHitstop(0.04);
			updateHud();
			if (state.isGameOver) {
				buggy.root.visible = false;
				gameOverSummary.textContent = `Wave ${state.wave} • Score ${Math.floor(state.score).toLocaleString()}`;
				gameOverOverlay.classList.remove('is-hidden');
			} else {
				effects.spawnShockwave(buggyState.x, buggyState.z, 0x38bdf8);
				explosions.spawnPlayerDeathExplosion(buggy.root.position, { arenaRadius: 44 });
				deathRespawnPos = { x: buggyState.x, z: buggyState.z };
			}
		}
	});
	if (deathRespawnPos) {
		spawnEntries.reset();
		enemies.clearActive();
		weapons.clear();
		scrap.clear();
		powerups.clear();
		spawnPlayerEntry(deathRespawnPos);
	}
	const halfVisH = TUNING.camera.visibleHeight * 0.5;
	const halfVisW = halfVisH * camera.aspect;
	const maxCamX = Math.max(0, arena.config.halfW - halfVisW + 1.5);
	const maxCamZ = Math.max(0, arena.config.halfD - halfVisH + 1.5);
	const goalX = THREE.MathUtils.clamp(buggyState.x, -maxCamX, maxCamX);
	const goalZ = THREE.MathUtils.clamp(buggyState.z, -maxCamZ, maxCamZ);
	const followAlpha = 1 - Math.exp(-TUNING.camera.followLerp * dt);
	cameraTarget.x += (goalX - cameraTarget.x) * followAlpha;
	cameraTarget.y += (goalZ - cameraTarget.y) * followAlpha;
	cameraBasePos.set(cameraTarget.x, cameraHeight, cameraTarget.y + cameraHeight * TUNING.camera.zOffset);
	camera.lookAt(cameraTarget.x, 0, cameraTarget.y);

	audio.updateScreech(motion.slipDeg, motion.speed, motion.isMoving);
	if (shakeTimer > 0) {
		shakeTimer = Math.max(0, shakeTimer - dt);
		const decay = shakeTimer > 0 ? shakeIntensity : 0;
		camera.position.set(
			cameraBasePos.x + (Math.random() * 2 - 1) * decay,
			cameraBasePos.y,
			cameraBasePos.z + (Math.random() * 2 - 1) * decay,
		);
		if (shakeTimer === 0) shakeIntensity = 0;
	} else {
		camera.position.copy(cameraBasePos);
	}
	const sw = effects.getShockwave();
	if (sw.active) {
		enemies.vaporizeWithin(sw.x, sw.z, sw.radius, (enemy) => {
			effects.spawnDeathBurst(enemy.x, enemy.z, 0x38bdf8);
		});
		scrap.clearWithin(sw.x, sw.z, sw.radius);
	}
	effects.update(dt);
	explosions.update(dt);
}

function animate(now = performance.now()) {
	if (!running) return;
	animationFrame = requestAnimationFrame(animate);
	const dt = Math.min((now - lastFrameTime) / 1000, TUNING.simulation.maxFrameDelta);
	lastFrameTime = now;
	if (state.isPaused) { accumulator = 0; composer.render(); return; }
	if (hitstopTimer > 0) {
		hitstopTimer = Math.max(0, hitstopTimer - dt);
		composer.render();
		return;
	}
	accumulator += dt;
	while (accumulator >= fixedStep) { update(fixedStep); accumulator -= fixedStep; }
	composer.render();
}

animationFrame = requestAnimationFrame(animate);
if (import.meta.hot) {
	import.meta.hot.dispose(() => {
		running = false;
		cancelAnimationFrame(animationFrame);
		window.removeEventListener('resize', resize);
		window.visualViewport?.removeEventListener('resize', resize);
		window.removeEventListener('keydown', handlePauseKey);
		canvasResizeObserver.disconnect();
		controls.dispose();
		weapons.dispose();
		enemies.dispose();
		spawnEntries.dispose();
		scrap.dispose();
		powerups.dispose();
		buggy.dispose();
		effects.dispose();
		explosions.dispose?.();
		audio.dispose();
		environment.dispose();
		composer.dispose();
		renderer.dispose();
	});
}
