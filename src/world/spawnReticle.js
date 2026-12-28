import * as THREE from 'three';

export function buildClosingReticleSpawnRing(options = {}) {
	const {
		color = 0xef4444,
		startRadius = 1.55,
		endRadius = 0.58,
		thickness = 0.09,
		yOffset = 0.04,
	} = options;

	const disposables = [];
	const track = (item) => {
		disposables.push(item);
		return item;
	};

	const root = new THREE.Group();
	root.position.y = yOffset;

	const reticleGroup = new THREE.Group();
	root.add(reticleGroup);

	const innerRatio = Math.max(0.1, 1 - thickness);
	const arcLength = Math.PI * 0.28;
	const arcGeo = track(new THREE.RingGeometry(innerRatio, 1, 14, 1, -arcLength / 2, arcLength));
	arcGeo.rotateX(-Math.PI / 2);

	const arcMat = track(new THREE.MeshBasicMaterial({
		color,
		transparent: true,
		opacity: 0.72,
		side: THREE.DoubleSide,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
	}));

	const brackets = [];
	for (let i = 0; i < 4; i++) {
		const pivot = new THREE.Group();
		const baseAngle = (i * Math.PI) / 2;
		pivot.rotation.y = baseAngle;

		const mesh = new THREE.Mesh(arcGeo, arcMat);
		reticleGroup.add(pivot);
		pivot.add(mesh);
		brackets.push({ pivot, mesh, baseAngle });
	}

	root.userData = {
		reticleGroup,
		brackets,
		arcMat,
		disposables,
		startRadius,
		endRadius,
		spinAngle: 0,
		elapsed: 0,
	};

	return root;
}

export function updateClosingReticleSpawnRing(rig, progress, dt = 0) {
	const data = rig?.userData;
	if (!data) return;

	const t = THREE.MathUtils.clamp(progress, 0, 1);
	data.elapsed += dt;

	const easedClose = t * t * (3 - 2 * t);
	const currentRadius = THREE.MathUtils.lerp(data.startRadius, data.endRadius, easedClose);

	const spinSpeed = THREE.MathUtils.lerp(0.65, 3.4, t);
	data.spinAngle += dt * spinSpeed;
	data.reticleGroup.rotation.y = data.spinAngle;

	const lockSnap = THREE.MathUtils.smoothstep(t, 0.75, 1.0);
	for (const bracket of data.brackets) {
		bracket.pivot.rotation.y = bracket.baseAngle - lockSnap * 0.14;
	}

	data.reticleGroup.scale.setScalar(currentRadius);

	const pulseFreq = THREE.MathUtils.lerp(4.0, 16.0, t);
	const pulse = 0.5 + 0.5 * Math.sin(data.elapsed * pulseFreq);
	data.arcMat.opacity = THREE.MathUtils.lerp(0.45, 0.95, t) * (0.78 + 0.22 * pulse);
}

export function disposeClosingReticleSpawnRing(rig) {
	const list = rig?.userData?.disposables;
	if (!list) return;
	for (const item of list) {
		item.dispose();
	}
}
