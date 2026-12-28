import * as THREE from 'three';

export const PICKUP_CONFIG = Object.freeze({
	overdrive: Object.freeze({ color: 0x38bdf8, label: 'Overdrive' }),
	sponsons: Object.freeze({ color: 0xf59e0b, label: 'Sponsons' }),
	rearGuard: Object.freeze({ color: 0xf97316, label: 'Rear-Guard' }),
	swarmPods: Object.freeze({ color: 0xf43f5e, label: 'Swarm Pods' }),
	mines: Object.freeze({ color: 0xef4444, label: 'Mines' }),
	vacuum: Object.freeze({ color: 0xef4444, label: 'Vacuum' }),
	barrier: Object.freeze({ color: 0x22c55e, label: 'Barrier' }),
});

export function buildLayeredBeacon(colorHex, disposables = []) {
	const track = (geoOrMat) => {
		disposables.push(geoOrMat);
		return geoOrMat;
	};

	const group = new THREE.Group();
	group.position.y = 0.03;

	const glowGeo = track(new THREE.CircleGeometry(0.76, 32));
	glowGeo.rotateX(-Math.PI / 2);
	const glowMat = track(new THREE.MeshBasicMaterial({
		color: colorHex,
		transparent: true,
		opacity: 0.16,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	}));
	group.add(new THREE.Mesh(glowGeo, glowMat));

	const innerGeo = track(new THREE.RingGeometry(0.58, 0.64, 36));
	innerGeo.rotateX(-Math.PI / 2);
	const innerMat = track(new THREE.MeshBasicMaterial({
		color: colorHex,
		transparent: true,
		opacity: 0.85,
		side: THREE.DoubleSide,
		depthWrite: false,
	}));
	const innerRing = new THREE.Mesh(innerGeo, innerMat);
	innerRing.position.y = 0.005;
	group.add(innerRing);

	const arcGroup = new THREE.Group();
	arcGroup.position.y = 0.01;
	const arcGeo = track(new THREE.RingGeometry(0.74, 0.82, 12, 1, 0, Math.PI * 0.48));
	arcGeo.rotateX(-Math.PI / 2);
	const arcMat = track(new THREE.MeshBasicMaterial({
		color: colorHex,
		transparent: true,
		opacity: 0.65,
		side: THREE.DoubleSide,
		depthWrite: false,
	}));
	for (let i = 0; i < 3; i++) {
		const segment = new THREE.Mesh(arcGeo, arcMat);
		segment.rotation.y = (i * Math.PI * 2) / 3;
		arcGroup.add(segment);
	}
	group.add(arcGroup);

	const waveGeo = track(new THREE.RingGeometry(0.62, 0.67, 36));
	waveGeo.rotateX(-Math.PI / 2);
	const waveMat = track(new THREE.MeshBasicMaterial({
		color: colorHex,
		transparent: true,
		opacity: 0,
		side: THREE.DoubleSide,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	}));
	const waveRing = new THREE.Mesh(waveGeo, waveMat);
	waveRing.position.y = 0.008;
	group.add(waveRing);

	return {
		beacon: group,
		parts: { glowMat, innerMat, arcGroup, arcMat, waveRing, waveMat },
	};
}

export function updateLayeredBeacon(parts, elapsedTime, dt) {
	if (!parts) return;

	const breathe = 0.5 + 0.5 * Math.sin(elapsedTime * 3.0);
	parts.glowMat.opacity = 0.12 + breathe * 0.1;
	parts.innerMat.opacity = 0.72 + breathe * 0.25;

	parts.arcGroup.rotation.y -= dt * 0.85;

	const wavePhase = (elapsedTime * 0.65) % 1;
	parts.waveRing.scale.setScalar(0.92 + wavePhase * 0.65);
	parts.waveMat.opacity = (1 - wavePhase) * 0.45;
}

function trackDisposable(disposables, item) {
	disposables.push(item);
	return item;
}

function buildOverdriveModel(disposables) {
	const group = new THREE.Group();
	const shape = new THREE.Shape();
	shape.moveTo(0.18, 0.56);
	shape.lineTo(-0.34, 0.02);
	shape.lineTo(-0.04, 0.02);
	shape.lineTo(-0.22, -0.56);
	shape.lineTo(0.36, 0.04);
	shape.lineTo(0.06, 0.04);
	shape.closePath();

	const geo = trackDisposable(disposables, new THREE.ExtrudeGeometry(shape, {
		depth: 0.16,
		bevelEnabled: true,
		bevelSegments: 2,
		steps: 1,
		bevelSize: 0.03,
		bevelThickness: 0.03,
	}));
	geo.center();

	const mat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0x7dd3fc,
		emissive: 0x38bdf8,
		emissiveIntensity: 0.7,
		roughness: 0.25,
		metalness: 0.15,
	}));

	const bolt = new THREE.Mesh(geo, mat);
	bolt.rotation.x = -0.35;
	group.add(bolt);
	return group;
}

function buildSponsonsModel(disposables) {
	const group = new THREE.Group();

	const hubGeo = trackDisposable(disposables, new THREE.BoxGeometry(0.26, 0.24, 0.34));
	const hubMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0x334155,
		roughness: 0.5,
		metalness: 0.65,
	}));
	group.add(new THREE.Mesh(hubGeo, hubMat));

	const barGeo = trackDisposable(disposables, new THREE.BoxGeometry(0.26, 0.12, 0.09));
	const chevMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0xfbbf24,
		emissive: 0xd97706,
		emissiveIntensity: 0.5,
		roughness: 0.3,
		metalness: 0.25,
	}));

	[-1, 1].forEach((side) => {
		[0.34, 0.56].forEach((offset) => {
			const chev = new THREE.Group();
			chev.position.set(side * offset, 0, 0);

			const topBar = new THREE.Mesh(barGeo, chevMat);
			topBar.position.set(0, 0, -0.08);
			topBar.rotation.y = side * -0.78;

			const botBar = new THREE.Mesh(barGeo, chevMat);
			botBar.position.set(0, 0, 0.08);
			botBar.rotation.y = side * 0.78;

			chev.add(topBar, botBar);
			group.add(chev);
		});
	});

	return group;
}

function buildRearGuardModel(disposables) {
	const group = new THREE.Group();

	const metalMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0x334155,
		roughness: 0.45,
		metalness: 0.7,
	}));
	const accentMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0xfb923c,
		emissive: 0xea580c,
		emissiveIntensity: 0.65,
		roughness: 0.3,
		metalness: 0.2,
	}));

	const hubGeo = trackDisposable(disposables, new THREE.CylinderGeometry(0.28, 0.32, 0.24, 12));
	group.add(new THREE.Mesh(hubGeo, metalMat));

	const barrelGeo = trackDisposable(disposables, new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8));
	barrelGeo.rotateX(Math.PI / 2);

	[-0.1, 0.1].forEach((x) => {
		const barrel = new THREE.Mesh(barrelGeo, metalMat);
		barrel.position.set(x, 0, 0.34);
		group.add(barrel);
	});

	const rearBarrel = new THREE.Mesh(barrelGeo, accentMat);
	rearBarrel.position.set(0, 0, -0.34);
	group.add(rearBarrel);

	const arrowShape = new THREE.Shape();
	arrowShape.moveTo(0, 0.22);
	arrowShape.lineTo(0.18, -0.02);
	arrowShape.lineTo(0.07, -0.02);
	arrowShape.lineTo(0.07, -0.2);
	arrowShape.lineTo(-0.07, -0.2);
	arrowShape.lineTo(-0.07, -0.02);
	arrowShape.lineTo(-0.18, -0.02);
	arrowShape.closePath();

	const arrowGeo = trackDisposable(disposables, new THREE.ExtrudeGeometry(arrowShape, {
		depth: 0.06,
		bevelEnabled: false,
	}));
	arrowGeo.rotateX(-Math.PI / 2);
	arrowGeo.center();

	const arrow = new THREE.Mesh(arrowGeo, accentMat);
	arrow.position.set(0, 0.17, -0.02);
	group.add(arrow);

	return group;
}

function buildSwarmPodsModel(disposables) {
	const group = new THREE.Group();

	const bodyGeo = trackDisposable(disposables, new THREE.CylinderGeometry(0.09, 0.09, 0.48, 8));
	const coneGeo = trackDisposable(disposables, new THREE.ConeGeometry(0.095, 0.22, 8));
	const bodyMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0xe2e8f0,
		roughness: 0.4,
		metalness: 0.35,
	}));
	const coneMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0xf43f5e,
		emissive: 0xe11d48,
		emissiveIntensity: 0.55,
		roughness: 0.3,
	}));

	const offsets = [
		[0, 0.09, 0],
		[-0.14, -0.08, 0.04],
		[0.14, -0.08, 0.04],
	];

	offsets.forEach(([x, y, z]) => {
		const rocket = new THREE.Group();
		rocket.position.set(x, y, z);

		const body = new THREE.Mesh(bodyGeo, bodyMat);
		const tip = new THREE.Mesh(coneGeo, coneMat);
		tip.position.y = 0.35;

		rocket.add(body, tip);
		rocket.rotation.x = Math.PI / 2;
		group.add(rocket);
	});

	group.rotation.x = -0.35;
	return group;
}

function buildMinesModel(disposables) {
	const group = new THREE.Group();

	const sphereGeo = trackDisposable(disposables, new THREE.IcosahedronGeometry(0.32, 1));
	const mineMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0x1e293b,
		roughness: 0.55,
		metalness: 0.65,
	}));
	group.add(new THREE.Mesh(sphereGeo, mineMat));

	const spikeGeo = trackDisposable(disposables, new THREE.ConeGeometry(0.06, 0.24, 6));
	const spikeMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0x94a3b8,
		emissive: 0xef4444,
		emissiveIntensity: 0.25,
		metalness: 0.7,
		roughness: 0.35,
	}));

	const dirs = [
		[1, 0, 0], [-1, 0, 0],
		[0, 1, 0], [0, -1, 0],
		[0, 0, 1], [0, 0, -1],
		[0.7, 0.7, 0], [-0.7, 0.7, 0],
		[0, 0.7, 0.7], [0, 0.7, -0.7],
	];

	dirs.forEach(([x, y, z]) => {
		const v = new THREE.Vector3(x, y, z).normalize();
		const spike = new THREE.Mesh(spikeGeo, spikeMat);
		spike.position.copy(v).multiplyScalar(0.36);
		spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
		group.add(spike);
	});

	const beaconGeo = trackDisposable(disposables, new THREE.SphereGeometry(0.09, 10, 10));
	const beaconMat = trackDisposable(disposables, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
	const beacon = new THREE.Mesh(beaconGeo, beaconMat);
	beacon.position.y = 0.28;
	group.add(beacon);

	group.userData.beaconMat = beaconMat;
	return group;
}

function buildVacuumModel(disposables) {
	const group = new THREE.Group();

	const redMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0xef4444,
		emissive: 0x991b1b,
		emissiveIntensity: 0.35,
		roughness: 0.3,
		metalness: 0.2,
	}));
	const whiteMat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0xf8fafc,
		roughness: 0.35,
		metalness: 0.3,
	}));

	const arcGeo = trackDisposable(disposables, new THREE.TorusGeometry(0.28, 0.09, 10, 20, Math.PI));
	const arc = new THREE.Mesh(arcGeo, redMat);
	arc.rotation.z = Math.PI;
	arc.position.y = 0.02;
	group.add(arc);

	const armGeo = trackDisposable(disposables, new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10));
	const tipGeo = trackDisposable(disposables, new THREE.CylinderGeometry(0.092, 0.092, 0.14, 10));

	[-0.28, 0.28].forEach((x) => {
		const arm = new THREE.Mesh(armGeo, redMat);
		arm.position.set(x, 0.12, 0);
		const tip = new THREE.Mesh(tipGeo, whiteMat);
		tip.position.set(x, 0.28, 0);
		group.add(arm, tip);
	});

	group.rotation.x = -Math.PI / 2;
	return group;
}

function buildBarrierModel(disposables) {
	const group = new THREE.Group();
	const shape = new THREE.Shape();
	shape.moveTo(0, 0.5);
	shape.lineTo(0.4, 0.34);
	shape.quadraticCurveTo(0.42, -0.1, 0, -0.52);
	shape.quadraticCurveTo(-0.42, -0.1, -0.4, 0.34);
	shape.closePath();

	const geo = trackDisposable(disposables, new THREE.ExtrudeGeometry(shape, {
		depth: 0.14,
		bevelEnabled: true,
		bevelSegments: 2,
		steps: 1,
		bevelSize: 0.03,
		bevelThickness: 0.03,
	}));
	geo.center();

	const mat = trackDisposable(disposables, new THREE.MeshStandardMaterial({
		color: 0x22c55e,
		emissive: 0x15803d,
		emissiveIntensity: 0.6,
		roughness: 0.28,
		metalness: 0.2,
	}));

	const shield = new THREE.Mesh(geo, mat);
	shield.rotation.x = -Math.PI / 2;
	group.add(shield);
	return group;
}

const BUILDERS = Object.freeze({
	overdrive: buildOverdriveModel,
	sponsons: buildSponsonsModel,
	rearGuard: buildRearGuardModel,
	swarmPods: buildSwarmPodsModel,
	mines: buildMinesModel,
	vacuum: buildVacuumModel,
	barrier: buildBarrierModel,
});

export function buildPickupRig(type) {
	const config = PICKUP_CONFIG[type];
	const builder = BUILDERS[type];
	if (!config || !builder) {
		throw new Error(`Unknown pickup type: "${type}"`);
	}

	const root = new THREE.Group();
	const disposables = [];

	const icon = builder(disposables);
	icon.position.y = 0.72;

	const beacon = buildLayeredBeacon(config.color, disposables);

	root.add(beacon.beacon, icon);
	root.userData = {
		type,
		icon,
		beaconParts: beacon.parts,
		disposables,
		timer: Math.random() * Math.PI * 2,
		baseY: 0.72,
	};

	return root;
}

export function updatePickupRig(rig, dt) {
	const data = rig?.userData;
	if (!data) return;

	data.timer += dt;

	data.icon.position.y = data.baseY + Math.sin(data.timer * 3.0) * 0.1;
	data.icon.rotation.y += dt * 1.45;
	updateLayeredBeacon(data.beaconParts, data.timer, dt);

	if (data.icon.userData?.beaconMat) {
		const blink = Math.sin(data.timer * 7.5) > 0;
		data.icon.userData.beaconMat.color.setHex(blink ? 0xff4d4d : 0x5c1111);
	}
}

export function disposePickupRig(rig) {
	const list = rig?.userData?.disposables;
	if (!list) return;
	for (const item of list) {
		item.dispose();
	}
}
