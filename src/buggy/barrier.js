import * as THREE from 'three';

export const BARRIER_CONFIG = Object.freeze({
	duration: 7.0,
	expiryWarnTime: 2.0,
	colors: Object.freeze({
		primary: 0xfacc15,
		core: 0xfef08a,
		flash: 0xffffff,
	}),
	baseOpacity: 0.34,
	wireOpacity: 0.9,
});

export function buildBarrierRig() {
	const group = new THREE.Group();
	group.visible = false;

	const fillMat = new THREE.MeshBasicMaterial({
		color: BARRIER_CONFIG.colors.primary,
		transparent: true,
		opacity: BARRIER_CONFIG.baseOpacity,
		depthWrite: false,
		side: THREE.DoubleSide,
		blending: THREE.AdditiveBlending,
	});
	const rearFillMat = new THREE.MeshBasicMaterial({
		color: BARRIER_CONFIG.colors.primary,
		transparent: true,
		opacity: BARRIER_CONFIG.baseOpacity * 0.85,
		depthWrite: false,
		side: THREE.DoubleSide,
		blending: THREE.AdditiveBlending,
	});
	const wireMat = new THREE.LineBasicMaterial({
		color: BARRIER_CONFIG.colors.core,
		transparent: true,
		opacity: BARRIER_CONFIG.wireOpacity,
		blending: THREE.AdditiveBlending,
	});

	const disposables = [fillMat, rearFillMat, wireMat];

	const frontGroup = new THREE.Group();
	frontGroup.position.set(0, 0.34, 1.48);
	const wingGeo = new THREE.BoxGeometry(1.12, 0.44, 0.08);
	const wingEdgesGeo = new THREE.EdgesGeometry(wingGeo);
	disposables.push(wingGeo, wingEdgesGeo);

	for (const side of [-1, 1]) {
		const wing = new THREE.Group();
		wing.position.set(side * 0.56, 0, 0.06);
		wing.rotation.y = side * 0.42;
		wing.rotation.x = 0.14;
		const plate = new THREE.Mesh(wingGeo, fillMat);
		plate.castShadow = false;
		const edges = new THREE.LineSegments(wingEdgesGeo, wireMat);
		wing.add(plate, edges);
		frontGroup.add(wing);
	}

	const spikeGeo = new THREE.ConeGeometry(0.11, 0.56, 4);
	spikeGeo.rotateX(Math.PI / 2);
	const spikeEdgesGeo = new THREE.EdgesGeometry(spikeGeo);
	disposables.push(spikeGeo, spikeEdgesGeo);

	for (const xOffset of [-0.84, -0.42, 0, 0.42, 0.84]) {
		const zForward = 0.44 - Math.abs(xOffset) * 0.22;
		const spike = new THREE.Group();
		spike.position.set(xOffset, -0.08, zForward);
		const mesh = new THREE.Mesh(spikeGeo, fillMat);
		mesh.castShadow = false;
		const edges = new THREE.LineSegments(spikeEdgesGeo, wireMat);
		spike.add(mesh, edges);
		frontGroup.add(spike);
	}
	group.add(frontGroup);

	const rearGroup = new THREE.Group();
	rearGroup.position.set(0, 0.34, -0.15);
	const rearArcGeo = new THREE.CylinderGeometry(1.42, 1.42, 0.44, 28, 1, true, Math.PI * 0.68, Math.PI * 0.64);
	const rearArcEdgesGeo = new THREE.EdgesGeometry(rearArcGeo);
	disposables.push(rearArcGeo, rearArcEdgesGeo);

	const rearArcMesh = new THREE.Mesh(rearArcGeo, rearFillMat);
	rearArcMesh.castShadow = false;
	const rearArcWire = new THREE.LineSegments(rearArcEdgesGeo, wireMat);
	rearGroup.add(rearArcMesh, rearArcWire);
	group.add(rearGroup);

	group.userData = {
		fillMat,
		rearFillMat,
		wireMat,
		frontGroup,
		rearGroup,
		disposables,
		timer: 0,
		flashTimer: 0,
	};
	return group;
}

export function triggerBarrierImpactFlash(rig) {
	if (!rig?.userData) return;
	rig.userData.flashTimer = 0.14;
}

export function updateBarrierRig(rig, dt, remainingTime) {
	const active = remainingTime > 0;
	rig.visible = active;
	if (!active) return;

	const data = rig.userData;
	data.timer += dt;

	if (data.flashTimer > 0) data.flashTimer = Math.max(0, data.flashTimer - dt);
	const flashFactor = data.flashTimer / 0.14;

	let flicker = 1.0;
	if (remainingTime < BARRIER_CONFIG.expiryWarnTime) {
		const warnProgress = 1 - remainingTime / BARRIER_CONFIG.expiryWarnTime;
		const speed = 16 + warnProgress * 24;
		flicker = Math.sin(data.timer * speed) > -0.25 ? 1.0 : 0.22;
	}

	const pulse = 0.92 + Math.sin(data.timer * 9.0) * 0.08;
	data.fillMat.opacity = (BARRIER_CONFIG.baseOpacity * pulse + flashFactor * 0.45) * flicker;
	data.rearFillMat.opacity = (BARRIER_CONFIG.baseOpacity * 0.85 * pulse + flashFactor * 0.35) * flicker;
	data.wireMat.opacity = (BARRIER_CONFIG.wireOpacity + flashFactor * 0.1) * flicker;

	const useFlash = flashFactor > 0.3;
	data.fillMat.color.setHex(useFlash ? BARRIER_CONFIG.colors.flash : BARRIER_CONFIG.colors.primary);
	data.rearFillMat.color.setHex(useFlash ? BARRIER_CONFIG.colors.flash : BARRIER_CONFIG.colors.primary);
	data.wireMat.color.setHex(useFlash ? BARRIER_CONFIG.colors.flash : BARRIER_CONFIG.colors.core);
}

export function disposeBarrierRig(rig) {
	if (!rig?.userData?.disposables) return;
	for (const item of rig.userData.disposables) item.dispose();
}
