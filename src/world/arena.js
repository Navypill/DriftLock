import * as THREE from 'three';
import { TUNING } from '../config/tuning.js';

function createCapsuleShape(straightHalfLength, radius) {
	const shape = new THREE.Shape();
	shape.moveTo(-straightHalfLength, -radius);
	shape.lineTo(straightHalfLength, -radius);
	shape.absarc(straightHalfLength, 0, radius, -Math.PI / 2, Math.PI / 2, false);
	shape.lineTo(-straightHalfLength, radius);
	shape.absarc(-straightHalfLength, 0, radius, Math.PI / 2, Math.PI * 1.5, false);
	shape.closePath();
	return shape;
}

function createCapsulePerimeter(straightHalfLength, innerRadius, outerRadius) {
	const shape = createCapsuleShape(straightHalfLength, outerRadius);
	const hole = new THREE.Path();
	hole.moveTo(-straightHalfLength, innerRadius);
	hole.lineTo(straightHalfLength, innerRadius);
	hole.absarc(straightHalfLength, 0, innerRadius, Math.PI / 2, -Math.PI / 2, true);
	hole.lineTo(-straightHalfLength, -innerRadius);
	hole.absarc(-straightHalfLength, 0, innerRadius, -Math.PI / 2, -Math.PI * 1.5, true);
	hole.closePath();
	shape.holes.push(hole);
	return shape;
}

function createHazardTexture() {
	const canvas = document.createElement('canvas');
	canvas.width = 256;
	canvas.height = 64;
	const ctx = canvas.getContext('2d');
	ctx.fillStyle = '#eab308';
	ctx.fillRect(0, 0, 256, 64);
	ctx.fillStyle = '#18181b';
	for (let x = -64; x < 320; x += 48) {
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x + 24, 0);
		ctx.lineTo(x + 56, 64);
		ctx.lineTo(x + 32, 64);
		ctx.closePath();
		ctx.fill();
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(0.35, 0.35);
	return tex;
}

function createCorrugatedTexture() {
	const canvas = document.createElement('canvas');
	canvas.width = 256;
	canvas.height = 64;
	const ctx = canvas.getContext('2d');
	for (let x = 0; x < 256; x += 8) {
		ctx.fillStyle = (x / 8) % 2 === 0 ? '#574332' : '#33251a';
		ctx.fillRect(x, 0, 8, 64);
	}
	ctx.fillStyle = 'rgba(0,0,0,0.28)';
	ctx.fillRect(0, 0, 256, 8);
	ctx.fillRect(0, 54, 256, 10);
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(0.45, 0.45);
	return tex;
}

function createContainerTex(color = '#ffffff') {
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 128;
	const context = canvas.getContext('2d');
	context.fillStyle = color;
	context.fillRect(0, 0, canvas.width, canvas.height);

	for (let x = 0; x < canvas.width; x += 16) {
		context.fillStyle = 'rgba(20, 14, 11, 0.24)';
		context.fillRect(x, 0, 3, canvas.height);
		context.fillStyle = 'rgba(255, 220, 180, 0.12)';
		context.fillRect(x + 4, 0, 2, canvas.height);
	}

	context.fillStyle = 'rgba(20, 14, 11, 0.32)';
	context.fillRect(0, 7, canvas.width, 5);
	context.fillRect(0, canvas.height - 12, canvas.width, 5);
	for (let x = 18; x < canvas.width; x += 64) {
		context.fillStyle = 'rgba(20, 14, 11, 0.25)';
		context.fillRect(x, 15, 2, canvas.height - 30);
	}

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
	texture.anisotropy = 4;
	return texture;
}

function createWastelandTexture(profile) {
	const size = 1024;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const context = canvas.getContext('2d');
	const gradient = context.createRadialGradient(size * 0.42, size * 0.38, size * 0.08, size * 0.52, size * 0.5, size * 0.82);
	profile.palette.forEach((color, index) => gradient.addColorStop(index / (profile.palette.length - 1), color));
	context.fillStyle = gradient;
	context.fillRect(0, 0, size, size);

	for (let index = 0; index < 280; index += 1) {
		const x = Math.random() * size;
		const y = Math.random() * size;
		const radius = 18 + Math.random() * 110;
		const patch = context.createRadialGradient(x, y, 0, x, y, radius);
		patch.addColorStop(0, Math.random() > 0.5 ? profile.lightGrain : profile.darkGrain);
		patch.addColorStop(1, 'rgba(0, 0, 0, 0)');
		context.fillStyle = patch;
		context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
	}

	for (let index = 0; index < 9000; index += 1) {
		context.fillStyle = Math.random() > 0.5 ? profile.lightGrain : profile.darkGrain;
		context.beginPath();
		context.ellipse(Math.random() * size, Math.random() * size, 0.4 + Math.random() * 2.2, 0.4 + Math.random() * 1.5, Math.random() * Math.PI, 0, Math.PI * 2);
		context.fill();
	}

	context.lineCap = 'round';
	for (let index = 0; index < 130; index += 1) {
		const x = Math.random() * size;
		const y = Math.random() * size;
		const length = 20 + Math.random() * 160;
		context.beginPath();
		context.moveTo(x, y);
		context.bezierCurveTo(x + length * 0.25, y - 5, x + length * 0.65, y + 5, x + length, y);
		context.strokeStyle = Math.random() > 0.5 ? profile.roughColor : profile.roughLight;
		context.lineWidth = 1 + Math.random() * 4;
		context.stroke();
	}

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
	texture.anisotropy = 4;
	return texture;
}

export function createArena(scene, options = {}) {
	const surfaceProfile = { ...TUNING.arena.surfaceProfile, ...options.surfaceProfile };
	const config = {
		width: TUNING.arena.width,
		height: TUNING.arena.height,
		straightHalfLength: TUNING.arena.straightHalfLength,
		endRadius: TUNING.arena.endRadius,
		halfW: TUNING.arena.straightHalfLength + TUNING.arena.endRadius,
		halfD: TUNING.arena.endRadius,
		wallHeight: TUNING.arena.wallHeight,
		buggyLength: 1.72,
		surfaceProfile,
	};

	function containsPoint(x, z, padding = 0) {
		const radius = Math.max(0, config.endRadius - padding);
		const centerX = THREE.MathUtils.clamp(x, -config.straightHalfLength, config.straightHalfLength);
		return Math.hypot(x - centerX, z) <= radius;
	}

	function clampToBounds(point, padding = 0) {
		const radius = Math.max(0, config.endRadius - padding);
		const centerX = THREE.MathUtils.clamp(point.x, -config.straightHalfLength, config.straightHalfLength);
		const dx = point.x - centerX;
		const distance = Math.hypot(dx, point.z);
		if (distance <= radius || distance === 0) return false;
		const scale = Math.max(0, radius - 1e-4) / distance;
		point.x = centerX + dx * scale;
		point.z *= scale;
		return true;
	}

	function getRandomSpawnPoint(padding = 0, target = { x: 0, z: 0 }, avoidPoint = null, minDistance = 0) {
		const radius = Math.max(0, config.endRadius - padding);
		const halfWidth = config.straightHalfLength + radius;
		for (let attempt = 0; attempt < 96; attempt += 1) {
			target.x = (Math.random() * 2 - 1) * halfWidth;
			target.z = (Math.random() * 2 - 1) * radius;
			const clearOfPlayer = !avoidPoint || Math.hypot(target.x - avoidPoint.x, target.z - avoidPoint.z) >= minDistance;
			if (clearOfPlayer && containsPoint(target.x, target.z, padding)) return target;
		}

		let farthestDistance = -1;
		for (const [x, z] of [
			[-config.straightHalfLength, 0],
			[config.straightHalfLength, 0],
			[0, -radius],
			[0, radius],
		]) {
			const distance = avoidPoint ? Math.hypot(x - avoidPoint.x, z - avoidPoint.z) : Math.random();
			if (distance > farthestDistance) {
				farthestDistance = distance;
				target.x = x;
				target.z = z;
			}
		}
		return target;
	}

	function getRandomPerimeterSpawnPoint(padding = 0, target = { x: 0, z: 0 }, avoidPoint = null, minDistance = 0) {
		const radius = Math.max(0, config.endRadius - padding - 1e-4);
		const straightLength = config.straightHalfLength * 2;
		const rightCapLength = Math.PI * radius;
		const perimeterLength = straightLength * 2 + rightCapLength * 2;
		for (let attempt = 0; attempt < 96; attempt += 1) {
			const distance = Math.random() * perimeterLength;
			if (distance < straightLength) {
				target.x = -config.straightHalfLength + distance;
				target.z = -radius;
			} else if (distance < straightLength * 2) {
				target.x = config.straightHalfLength - (distance - straightLength);
				target.z = radius;
			} else if (distance < straightLength * 2 + rightCapLength) {
				const angle = -Math.PI * 0.5 + (distance - straightLength * 2) / radius;
				target.x = config.straightHalfLength + Math.cos(angle) * radius;
				target.z = Math.sin(angle) * radius;
			} else {
				const angle = Math.PI * 0.5 + (distance - straightLength * 2 - rightCapLength) / radius;
				target.x = -config.straightHalfLength + Math.cos(angle) * radius;
				target.z = Math.sin(angle) * radius;
			}

			if (!avoidPoint || Math.hypot(target.x - avoidPoint.x, target.z - avoidPoint.z) >= minDistance) return target;
		}

		let farthestDistance = -1;
		let candidateX = -config.halfW + padding + 1e-4;
		let candidateZ = 0;
		let distance = avoidPoint ? Math.hypot(candidateX - avoidPoint.x, candidateZ - avoidPoint.z) : Math.random();
		if (distance > farthestDistance) {
			farthestDistance = distance;
			target.x = candidateX;
			target.z = candidateZ;
		}
		candidateX = config.halfW - padding - 1e-4;
		distance = avoidPoint ? Math.hypot(candidateX - avoidPoint.x, candidateZ - avoidPoint.z) : Math.random();
		if (distance > farthestDistance) {
			farthestDistance = distance;
			target.x = candidateX;
			target.z = candidateZ;
		}
		candidateX = 0;
		candidateZ = -radius;
		distance = avoidPoint ? Math.hypot(candidateX - avoidPoint.x, candidateZ - avoidPoint.z) : Math.random();
		if (distance > farthestDistance) {
			farthestDistance = distance;
			target.x = candidateX;
			target.z = candidateZ;
		}
		candidateX = 0;
		candidateZ = radius;
		distance = avoidPoint ? Math.hypot(candidateX - avoidPoint.x, candidateZ - avoidPoint.z) : Math.random();
		if (distance > farthestDistance) {
			target.x = candidateX;
			target.z = candidateZ;
		}
		return target;
	}

	config.containsPoint = containsPoint;
	config.clampToBounds = clampToBounds;
	config.getRandomSpawnPoint = getRandomSpawnPoint;
	config.getRandomPerimeterSpawnPoint = getRandomPerimeterSpawnPoint;

	const floorTexture = createWastelandTexture(surfaceProfile);
	const floorGeometry = new THREE.ShapeGeometry(createCapsuleShape(config.straightHalfLength, config.endRadius), 32);
	const positions = floorGeometry.getAttribute('position');
	const uvs = floorGeometry.getAttribute('uv');
	for (let index = 0; index < positions.count; index += 1) {
		uvs.setXY(
			index,
			((positions.getX(index) + config.halfW) / config.width) * surfaceProfile.textureRepeatX,
			((positions.getY(index) + config.halfD) / config.height) * surfaceProfile.textureRepeatY,
		);
	}
	uvs.needsUpdate = true;
	floorGeometry.rotateX(-Math.PI / 2);
	const floorMaterial = new THREE.MeshStandardMaterial({
		color: surfaceProfile.baseColor,
		map: floorTexture,
		roughness: surfaceProfile.roughness,
		metalness: surfaceProfile.metalness,
	});
	const floor = new THREE.Mesh(floorGeometry, floorMaterial);
	floor.position.y = -0.035;
	floor.receiveShadow = true;
	scene.add(floor);

	const border = new THREE.Group();
	const wallMaterial = new THREE.MeshStandardMaterial({ map: createCorrugatedTexture(), roughness: 0.72, metalness: 0.45 });
	const wallGeometry = new THREE.ExtrudeGeometry(
		createCapsulePerimeter(config.straightHalfLength, config.endRadius, config.endRadius + TUNING.arena.wallThickness),
		{ depth: config.wallHeight, bevelEnabled: false, curveSegments: 32 },
	);
	wallGeometry.rotateX(-Math.PI / 2);
	const wall = new THREE.Mesh(wallGeometry, wallMaterial);
	wall.castShadow = true;
	wall.receiveShadow = true;
	border.add(wall);

	// Painted yellow/black hazard stripes along the top lip
	const lipGeometry = new THREE.ShapeGeometry(
		createCapsulePerimeter(config.straightHalfLength, config.endRadius, config.endRadius + TUNING.arena.wallThickness),
		32,
	);
	lipGeometry.rotateX(-Math.PI / 2);
	const lip = new THREE.Mesh(
		lipGeometry,
		new THREE.MeshStandardMaterial({ map: createHazardTexture(), roughness: 0.55, metalness: 0.2 }),
	);
	lip.position.y = config.wallHeight + 0.004;
	lip.castShadow = false;
	lip.receiveShadow = true;
	border.add(lip);

	// Welded steel ribs (InstancedMesh) around the capsule perimeter
	const dummy = new THREE.Object3D();
	const perimeterPts = createCapsuleShape(config.straightHalfLength, config.endRadius + TUNING.arena.wallThickness * 0.5).getSpacedPoints(36);
	const ribMesh = new THREE.InstancedMesh(
		new THREE.BoxGeometry(0.18, config.wallHeight + 0.12, TUNING.arena.wallThickness + 0.16),
		new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.5, metalness: 0.75 }),
		perimeterPts.length,
	);
	perimeterPts.forEach((pt, i) => {
		const next = perimeterPts[(i + 1) % perimeterPts.length];
		const angle = Math.atan2(-(next.y - pt.y), next.x - pt.x);
		dummy.position.set(pt.x, (config.wallHeight + 0.12) * 0.5, -pt.y);
		dummy.rotation.set(0, angle, 0);
		dummy.scale.setScalar(1);
		dummy.updateMatrix();
		ribMesh.setMatrixAt(i, dummy.matrix);
	});
	ribMesh.castShadow = true;
	ribMesh.receiveShadow = true;
	border.add(ribMesh);

	// Stacked tires on the curved ends (InstancedMesh)
	const tireTransforms = [];
	for (const side of [-1, 1]) {
		for (let a = -0.9; a <= 0.9; a += 0.45) {
			const r = config.endRadius - 0.35;
			const tx = side * (config.straightHalfLength + Math.cos(a) * r);
			const tz = Math.sin(a) * r;
			const stackH = Math.abs(a) < 0.25 ? 3 : 2;
			for (let h = 0; h < stackH; h += 1) {
				tireTransforms.push({ x: tx, y: 0.14 + h * 0.26, z: tz, rx: Math.PI / 2 + (Math.random() - 0.5) * 0.08, ry: Math.random() * Math.PI });
			}
		}
	}
	const tireMesh = new THREE.InstancedMesh(
		new THREE.TorusGeometry(0.26, 0.12, 8, 14),
		new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9, metalness: 0.1 }),
		tireTransforms.length,
	);
	tireTransforms.forEach((tr, i) => {
		dummy.position.set(tr.x, tr.y, tr.z);
		dummy.rotation.set(tr.rx, tr.ry, 0);
		dummy.scale.setScalar(1);
		dummy.updateMatrix();
		tireMesh.setMatrixAt(i, dummy.matrix);
	});
	tireMesh.castShadow = true;
	tireMesh.receiveShadow = true;
	border.add(tireMesh);

	// Wide flat dark-dirt ground skirt + raised embankment ring (no shadows)
	const skirt = new THREE.Mesh(
		new THREE.PlaneGeometry(160, 160),
		new THREE.MeshStandardMaterial({ color: 0x211810, roughness: 0.96, metalness: 0.02 }),
	);
	skirt.rotation.x = -Math.PI / 2;
	skirt.position.y = -0.05;
	skirt.receiveShadow = true;
	skirt.castShadow = false;
	border.add(skirt);

	const embGeo = new THREE.ExtrudeGeometry(
		createCapsulePerimeter(config.straightHalfLength, config.endRadius + TUNING.arena.wallThickness, config.endRadius + TUNING.arena.wallThickness + 3.4),
		{ depth: 0.22, bevelEnabled: false, curveSegments: 32 },
	);
	embGeo.rotateX(-Math.PI / 2);
	const embankment = new THREE.Mesh(
		embGeo,
		new THREE.MeshStandardMaterial({ color: 0x2a1e15, roughness: 0.95, metalness: 0.04 }),
	);
	embankment.position.y = -0.04;
	embankment.castShadow = false;
	embankment.receiveShadow = true;
	border.add(embankment);

	// Sample outer positions strictly outside the capsule wall, filling corners and north (-Z)
	function sampleOuterPos(minOff = 1.2, maxOff = 6.5, propRadius = 0.8) {
		const outerR = config.endRadius + TUNING.arena.wallThickness;
		const r = Math.random();
		const off = minOff + Math.random() * (maxOff - minOff) + propRadius;
		const dist = outerR + off;

		if (r < 0.38) {
			// North straight & upper shoulders (-Z)
			const x = (Math.random() * 2 - 1) * (config.straightHalfLength + 2.5);
			const cx = THREE.MathUtils.clamp(x, -config.straightHalfLength, config.straightHalfLength);
			const dx = x - cx;
			const nz = -Math.sqrt(Math.max(0.15, 1 - (dx * dx) / (dist * dist)));
			return [cx + dx, nz * dist];
		}
		if (r < 0.88) {
			// East & West curved corners/arcs (heavier on north-east / north-west corners)
			const side = Math.random() > 0.5 ? 1 : -1;
			const arcAngle = (Math.random() < 0.7 ? -0.95 + Math.random() * 1.15 : -1.1 + Math.random() * 2.2);
			const cx = side * config.straightHalfLength;
			return [cx + side * Math.cos(arcAngle) * dist, Math.sin(arcAngle) * dist];
		}
		// South straight (+Z, sparse)
		const x = (Math.random() * 2 - 1) * config.straightHalfLength;
		return [x, dist];
	}

	function addInstancedOuter(geometry, material, count, minOff, maxOff, yBase, scaleRange, propRadius, tilt = 0.08, instanceColors = null) {
		const inst = new THREE.InstancedMesh(geometry, material, count);
		inst.castShadow = false;
		inst.receiveShadow = true;
		const instanceColor = instanceColors ? new THREE.Color() : null;
		for (let i = 0; i < count; i += 1) {
			const s = scaleRange[0] + Math.random() * (scaleRange[1] - scaleRange[0]);
			const [x, z] = sampleOuterPos(minOff, maxOff, propRadius * s);
			dummy.position.set(x, yBase * s, z);
			dummy.rotation.set((Math.random() - 0.5) * tilt, Math.random() * Math.PI * 2, (Math.random() - 0.5) * tilt);
			dummy.scale.setScalar(s);
			dummy.updateMatrix();
			inst.setMatrixAt(i, dummy.matrix);
			if (instanceColors) inst.setColorAt(i, instanceColor.set(instanceColors[i % instanceColors.length]));
		}
		border.add(inst);
	}

	// Rusted containers retain their original randomized outer placement and are instanced without shadows.
	const containerColors = ['#8c3f28', '#2a5f66', '#9a6e29', '#703322'];
	const containerMaterial = new THREE.MeshStandardMaterial({
		map: createContainerTex(),
		roughness: 0.78,
		metalness: 0.35,
	});
	addInstancedOuter(
		new THREE.BoxGeometry(6.2, 2.6, 2.5),
		containerMaterial,
		14,
		1.2,
		5.8,
		1.3,
		[0.9, 1.15],
		1.85,
		0.05,
		containerColors,
	);
	addInstancedOuter(new THREE.BoxGeometry(1.9, 0.72, 1.05), new THREE.MeshStandardMaterial({ color: 0x4b3832, roughness: 0.82, metalness: 0.45 }), 18, 0.8, 5.4, 0.34, [0.85, 1.15], 1.1, 0.22);
	addInstancedOuter(new THREE.BoxGeometry(1.4, 0.55, 0.9), new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.78, metalness: 0.55 }), 12, 0.7, 4.8, 0.26, [0.9, 1.1], 0.85, 0.18);
	addInstancedOuter(new THREE.CylinderGeometry(0.28, 0.28, 0.78, 10), new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.7, metalness: 0.5 }), 22, 0.5, 4.0, 0.38, [0.9, 1.1], 0.4, 0.12);
	addInstancedOuter(new THREE.DodecahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.95, metalness: 0.05 }), 26, 0.6, 5.8, 0.22, [0.6, 1.5], 0.65, 0.5);
	addInstancedOuter(new THREE.DodecahedronGeometry(0.38, 1), new THREE.MeshStandardMaterial({ color: 0x3f4a28, roughness: 0.95, metalness: 0.02 }), 20, 0.7, 5.4, 0.18, [0.7, 1.35], 0.5, 0.3);

	const trimPoints = createCapsuleShape(config.straightHalfLength, config.endRadius)
		.getPoints(32)
		.map((point) => new THREE.Vector3(point.x, config.wallHeight + 0.008, -point.y));
	const trim = new THREE.LineLoop(
		new THREE.BufferGeometry().setFromPoints(trimPoints),
		new THREE.LineBasicMaterial({ color: 0xb77b43 }),
	);
	border.add(trim);
	scene.add(border);

	scene.background = new THREE.Color(0x211810);
	scene.fog = new THREE.Fog(0x211810, 28, 72);
	scene.add(new THREE.HemisphereLight(0xc2d4e8, 0x5c3d28, 0.75));
	const sunlight = new THREE.DirectionalLight(0xffd6a3, 2.4);
	sunlight.position.set(16, 12, 12);
	sunlight.castShadow = true;
	sunlight.shadow.mapSize.set(1024, 1024);
	sunlight.shadow.camera.near = 2;
	sunlight.shadow.camera.far = 65;
	sunlight.shadow.camera.left = -config.halfW - 3;
	sunlight.shadow.camera.right = config.halfW + 3;
	sunlight.shadow.camera.bottom = -config.halfD - 3;
	sunlight.shadow.camera.top = config.halfD + 3;
	sunlight.shadow.camera.updateProjectionMatrix();
	sunlight.shadow.bias = -0.0004;
	scene.add(sunlight);
	const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
	rim.position.set(-12, 10, -10);
	scene.add(rim);

	return {
		config,
		containsPoint,
		clampToBounds,
		getRandomSpawnPoint,
		getRandomPerimeterSpawnPoint,
		resize: () => config,
	};
}
