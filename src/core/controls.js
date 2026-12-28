import * as THREE from 'three';
import { TUNING } from '../config/tuning.js';
import { STICK_MODES } from './controlSettings.js';

export function createControls({
	renderer,
	camera,
	leftZone,
	leftPuck,
	rightZone,
	rightPuck,
	stickMode = 'fixed',
}) {
	if (!STICK_MODES.includes(stickMode)) throw new TypeError(`Invalid stick mode: ${stickMode}`);

	const left = { side: 'left', zone: leftZone, puck: leftPuck, active: false, pointerId: null, captureTarget: null, x: 0, y: 0, originX: 0, originY: 0 };
	const right = { side: 'right', zone: rightZone, puck: rightPuck, active: false, pointerId: null, captureTarget: null, x: 0, y: 0, originX: 0, originY: 0 };
	const sticks = [left, right];
	const keys = new Set();
	const ndc = new THREE.Vector2(0, -1);
	const raycaster = new THREE.Raycaster();
	const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TUNING.controls.aimPlaneHeight);
	const hit = new THREE.Vector3();
	const input = { movement: { x: 0, z: 0, mag: 0 }, aim: { active: false, yaw: 0 } };
	const portrait = window.matchMedia('(orientation: portrait)');
	let mouseAimActive = false;
	let enabled = true;

	function isFloating(side) {
		return stickMode === 'float-both' || stickMode === `float-${side}`;
	}

	function getSide(clientX, clientY) {
		const sidePosition = portrait.matches ? clientY : clientX;
		const midpoint = portrait.matches ? window.innerHeight * 0.5 : window.innerWidth * 0.5;
		return sidePosition < midpoint ? 'left' : 'right';
	}

	function resetZonePosition(stick) {
		stick.zone.style.left = '';
		stick.zone.style.right = '';
		stick.zone.style.top = '';
		stick.zone.style.bottom = '';
	}

	function clamp(value, min, max) {
		return Math.min(Math.max(value, min), Math.max(min, max));
	}

	function anchorFloatingZone(event, stick) {
		const zone = stick.zone;
		const width = zone.offsetWidth || zone.getBoundingClientRect().width;
		const height = zone.offsetHeight || zone.getBoundingClientRect().height;
		const margin = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-margin')) || 16;
		const localWidth = portrait.matches ? window.innerHeight : window.innerWidth;
		const localHeight = portrait.matches ? window.innerWidth : window.innerHeight;
		const touchX = portrait.matches ? event.clientY : event.clientX;
		const touchY = portrait.matches ? window.innerWidth - event.clientX : event.clientY;
		const leftPx = clamp(touchX - width * 0.5, margin, localWidth - width - margin);
		const topPx = clamp(touchY - height * 0.5, margin, localHeight - height - margin);

		zone.style.left = `${leftPx}px`;
		zone.style.right = 'auto';
		zone.style.top = `${topPx}px`;
		zone.style.bottom = 'auto';

		const localCenterX = leftPx + width * 0.5;
		const localCenterY = topPx + height * 0.5;
		stick.originX = portrait.matches ? window.innerWidth - localCenterY : localCenterX;
		stick.originY = portrait.matches ? localCenterX : localCenterY;
	}

	function moveStick(event, stick) {
		const sx = event.clientX - stick.originX;
		const sy = event.clientY - stick.originY;
		const dx = portrait.matches ? sy : sx;
		const dy = portrait.matches ? -sx : sy;
		const distance = Math.hypot(dx, dy);
		const radius = Math.max(1, stick.zone.getBoundingClientRect().width * TUNING.controls.stickRadiusRatio);
		const clamped = Math.min(distance, radius);
		const angle = Math.atan2(dy, dx);
		const px = Math.cos(angle) * clamped;
		const py = Math.sin(angle) * clamped;
		stick.puck.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0px)`;
		const magnitude = distance < TUNING.controls.stickDeadZonePixels ? 0 : clamped / radius;
		stick.x = Math.cos(angle) * magnitude;
		stick.y = Math.sin(angle) * magnitude;
	}

	function isWithin(element, x, y) {
		const rect = element?.getBoundingClientRect();
		return Boolean(rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
	}

	function isUiInteraction(event) {
		const target = event.target;
		if (target instanceof Element && target.closest('#pause-menu, #gameover-overlay, button, select, input, textarea, a')) return true;
		return isWithin(document.querySelector('.hud'), event.clientX, event.clientY) ||
			isWithin(document.querySelector('#powerup-hud'), event.clientX, event.clientY);
	}

	function resetStick(stick) {
		const captureTarget = stick.captureTarget;
		const pointerId = stick.pointerId;
		stick.active = false;
		stick.pointerId = null;
		stick.captureTarget = null;
		stick.x = 0;
		stick.y = 0;
		stick.puck.style.transform = 'translate3d(0px, 0px, 0px)';
		resetZonePosition(stick);
		if (captureTarget?.hasPointerCapture?.(pointerId)) captureTarget.releasePointerCapture(pointerId);
	}

	function pointerDown(event) {
		if (!enabled || isUiInteraction(event)) return;
		const side = getSide(event.clientX, event.clientY);
		const stick = side === 'left' ? left : right;
		if (stick.active) return;

		const isTouch = event.pointerType === 'touch';
		const isOnZone = stick.zone.contains(event.target);
		if (!isOnZone && !(isTouch && isFloating(side))) return;
		if (event.pointerType === 'mouse' && !isOnZone) return;

		event.preventDefault();
		stick.active = true;
		stick.pointerId = event.pointerId;
		stick.captureTarget = event.target;
		if (typeof event.target?.setPointerCapture === 'function') event.target.setPointerCapture(event.pointerId);
		if (isFloating(side)) {
			anchorFloatingZone(event, stick);
		} else {
			const rect = stick.zone.getBoundingClientRect();
			stick.originX = rect.left + rect.width * 0.5;
			stick.originY = rect.top + rect.height * 0.5;
		}
		moveStick(event, stick);
	}

	function pointerMove(event) {
		const stick = sticks.find((candidate) => candidate.active && event.pointerId === candidate.pointerId);
		if (!stick) return;
		event.preventDefault();
		moveStick(event, stick);
	}

	function pointerUp(event) {
		const stick = sticks.find((candidate) => candidate.active && event.pointerId === candidate.pointerId);
		if (stick) resetStick(stick);
	}

	function keyDown(event) {
		if (enabled) keys.add(event.code);
	}
	function keyUp(event) { keys.delete(event.code); }
	function mouseMove(event) {
		if (!enabled || event.pointerType !== 'mouse') return;
		const rect = renderer.domElement.getBoundingClientRect();
		ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
		mouseAimActive = true;
	}

	window.addEventListener('pointerdown', pointerDown);
	window.addEventListener('pointermove', pointerMove);
	window.addEventListener('pointerup', pointerUp);
	window.addEventListener('pointercancel', pointerUp);
	window.addEventListener('keydown', keyDown);
	window.addEventListener('keyup', keyUp);
	renderer.domElement.addEventListener('pointermove', mouseMove);

	function read(playerX, playerZ) {
		let x = enabled ? left.x : 0;
		let z = enabled ? left.y : 0;
		if (enabled && (keys.has('KeyA') || keys.has('ArrowLeft'))) x -= 1;
		if (enabled && (keys.has('KeyD') || keys.has('ArrowRight'))) x += 1;
		if (enabled && (keys.has('KeyW') || keys.has('ArrowUp'))) z -= 1;
		if (enabled && (keys.has('KeyS') || keys.has('ArrowDown'))) z += 1;
		const length = Math.hypot(x, z);
		if (length > 1) { x /= length; z /= length; }
		input.movement.x = x;
		input.movement.z = z;
		input.movement.mag = Math.min(1, length);

		input.aim.active = false;
		if (enabled && right.active && Math.hypot(right.x, right.y) > TUNING.controls.aimDeadZone) {
			input.aim.active = true;
			input.aim.yaw = Math.atan2(right.x, right.y);
		} else if (enabled && mouseAimActive) {
			raycaster.setFromCamera(ndc, camera);
			if (raycaster.ray.intersectPlane(plane, hit)) {
				const dx = hit.x - playerX;
				const dz = hit.z - playerZ;
				if (Math.hypot(dx, dz) > TUNING.controls.mouseAimDeadZone) {
					input.aim.active = true;
					input.aim.yaw = Math.atan2(dx, dz);
				}
			}
		}
		return input;
	}

	return {
		read,
		setStickMode(mode) {
			if (!STICK_MODES.includes(mode)) throw new TypeError(`Invalid stick mode: ${mode}`);
			for (const stick of sticks) resetStick(stick);
			stickMode = mode;
		},
		setStickOpacity(value) {
			if (!Number.isFinite(value) || value < 0.15 || value > 1) {
				throw new RangeError(`Stick opacity must be between 0.15 and 1.0: ${value}`);
			}
			document.documentElement.style.setProperty('--stick-opacity', String(value));
		},
		setEnabled(value) {
			enabled = value;
			if (!enabled) {
				for (const stick of sticks) resetStick(stick);
				keys.clear();
				mouseAimActive = false;
				input.movement.x = 0;
				input.movement.z = 0;
				input.movement.mag = 0;
				input.aim.active = false;
			}
		},
		dispose() {
			for (const stick of sticks) resetStick(stick);
			window.removeEventListener('pointerdown', pointerDown);
			window.removeEventListener('pointermove', pointerMove);
			window.removeEventListener('pointerup', pointerUp);
			window.removeEventListener('pointercancel', pointerUp);
			window.removeEventListener('keydown', keyDown);
			window.removeEventListener('keyup', keyUp);
			renderer.domElement.removeEventListener('pointermove', mouseMove);
		},
	};
}
