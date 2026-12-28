import * as THREE from 'three';

export function createWheels(parent, tireMaterial, rimMaterial) {
	const wheels = [];
	const specs = [
		{ x: -0.68, y: 0.35, z: 0.56, radius: 0.35, width: 0.28, isRear: false },
		{ x: 0.68, y: 0.35, z: 0.56, radius: 0.35, width: 0.28, isRear: false },
		{ x: -0.72, y: 0.37, z: -0.54, radius: 0.37, width: 0.34, isRear: true },
		{ x: 0.72, y: 0.37, z: -0.54, radius: 0.37, width: 0.34, isRear: true },
	];
	for (const spec of specs) {
		const rootGroup = new THREE.Group();
		rootGroup.position.set(spec.x, spec.y, spec.z);
		parent.add(rootGroup);
		const steerYawGroup = new THREE.Group();
		rootGroup.add(steerYawGroup);
		const spinGroup = new THREE.Group();
		steerYawGroup.add(spinGroup);
		const tireGeometry = new THREE.CylinderGeometry(spec.radius, spec.radius, spec.width, 28);
		tireGeometry.rotateZ(Math.PI / 2);
		const tire = new THREE.Mesh(tireGeometry, tireMaterial);
		tire.castShadow = true;
		tire.receiveShadow = true;
		spinGroup.add(tire);
		const lugGeometry = new THREE.BoxGeometry(spec.width * 0.92, 0.045, 0.065);
		for (let index = 0; index < 16; index += 1) {
			const angle = index / 16 * Math.PI * 2;
			const lug = new THREE.Mesh(lugGeometry, tireMaterial);
			const radius = spec.radius + 0.012;
			lug.position.set(0, Math.cos(angle) * radius, Math.sin(angle) * radius);
			lug.rotation.x = -angle;
			lug.castShadow = true;
			spinGroup.add(lug);
		}
		const rimGeometry = new THREE.CylinderGeometry(spec.radius * 0.54, spec.radius * 0.54, spec.width * 1.04, 18);
		rimGeometry.rotateZ(Math.PI / 2);
		spinGroup.add(new THREE.Mesh(rimGeometry, rimMaterial));
		wheels.push({ rootGroup, steerYawGroup, spinGroup, tireRadius: spec.radius, isRear: spec.isRear, basePos: new THREE.Vector3(spec.x, spec.y, spec.z) });
	}
	return wheels;
}
