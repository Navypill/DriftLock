import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Default visual scale and hitbox metadata aligned with enemies.js archetypes.
 */
export const ENEMY_BUGGY_CONFIGS = {
  chaser: {
    key: 'chaser',
    hitboxRadius: 0.48,
    visualScale: 1.0
  },
  flanker: {
    key: 'flanker',
    hitboxRadius: 0.48,
    visualScale: 1.0
  },
  bruiser: {
    key: 'bruiser',
    hitboxRadius: 0.66,
    visualScale: 1.15
  }
};

// =========================================================================
// 1. SEEDED & CACHED PROCEDURAL LIVERY TEXTURES
// =========================================================================
function createSeededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const liveryTextureCache = new Map();

function getLiveryTexture(variantKey, primaryHex, secondaryHex, stripeHex, seed) {
  const cacheKey = `${variantKey}:${primaryHex}:${secondaryHex}:${stripeHex}:${seed}`;
  if (liveryTextureCache.has(cacheKey)) {
    return liveryTextureCache.get(cacheKey);
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(seed);

  // Base vibrant coat
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  // Secondary high-contrast racing bands
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, size * 0.14, size, size * 0.16);
  ctx.fillRect(0, size * 0.72, size, size * 0.14);

  // Crisp accent stripes
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, size * 0.31, size, size * 0.045);
  ctx.fillRect(0, size * 0.66, size, size * 0.045);

  // Subtle desert dust / grit speckles
  for (let i = 0; i < 140; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 5.5;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;

  liveryTextureCache.set(cacheKey, tex);
  return tex;
}

/**
 * Optional cleanup if unloading textures on scene teardown.
 */
export function disposeEnemyLiveryCache() {
  for (const tex of liveryTextureCache.values()) {
    tex.dispose();
  }
  liveryTextureCache.clear();
}

// =========================================================================
// 2. STATIC GEOMETRY BATCHER (MERGES STATIC PARTS BY MATERIAL)
// =========================================================================
function prepareForMerge(rawGeo) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const posAttr = geo.getAttribute('position');
  if (!geo.getAttribute('uv')) {
    const uvArr = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i += 1) {
      uvArr[i * 2] = posAttr.getX(i) * 0.5 + 0.5;
      uvArr[i * 2 + 1] = posAttr.getZ(i) * 0.5 + 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  }
  for (const attr of Object.keys(geo.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      geo.deleteAttribute(attr);
    }
  }
  return geo;
}

class StaticGeometryBatcher {
  constructor(parentGroup, trackGeo, trackMesh) {
    this.parentGroup = parentGroup;
    this.trackGeo = trackGeo;
    this.trackMesh = trackMesh;
    this.buckets = new Map();
  }

  add(rawGeo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    const mat4 = new THREE.Matrix4();
    const p = new THREE.Vector3(pos[0], pos[1], pos[2]);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'XYZ'));
    const s = new THREE.Vector3(scale[0], scale[1], scale[2]);
    mat4.compose(p, q, s);

    const prepared = prepareForMerge(rawGeo);
    prepared.applyMatrix4(mat4);
    this.trackGeo(prepared);

    if (!this.buckets.has(material)) {
      this.buckets.set(material, []);
    }
    this.buckets.get(material).push(prepared);
  }

  finalize() {
    for (const [material, list] of this.buckets.entries()) {
      const merged = mergeGeometries(list, false);
      if (merged) {
        this.trackGeo(merged);
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.parentGroup.add(mesh);
        this.trackMesh(mesh);
      }
    }
  }
}

// =========================================================================
// 3. ARTICULATED WISHBONE & WHEEL RIG BUILDER
// =========================================================================
function createWishboneGeometry(trackGeo) {
  const forkShape = new THREE.Shape();
  forkShape.moveTo(0, -0.085);
  forkShape.lineTo(1, -0.014);
  forkShape.lineTo(1, 0.014);
  forkShape.lineTo(0, 0.085);
  forkShape.lineTo(0, 0.036);
  forkShape.lineTo(0.68, 0);
  forkShape.lineTo(0, -0.036);
  forkShape.closePath();

  const geo = new THREE.ExtrudeGeometry(forkShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2
  });
  geo.translate(0, 0, -0.01);
  return trackGeo(geo);
}

function buildWheelsAndLinkages(
  root,
  hullPitchGroup,
  wheelLayout,
  materials,
  wishboneGeo,
  axleShaftGeo,
  trackGeo,
  trackMesh
) {
  const {
    tireMaterial,
    rimMaterial,
    frameMaterial,
    accentMaterial,
    wishboneMaterial,
    axleMaterial
  } = materials;

  const jointGeo = trackGeo(new THREE.SphereGeometry(0.028, 10, 10));
  const knuckleGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.024, 0.17, 8));
  const bracketGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.04, 0.18));

  const wheels = [];
  const linkages = [];

  for (const spec of wheelLayout) {
    const sideSign = spec.x < 0 ? -1 : 1;

    const rootGroup = new THREE.Group();
    const basePos = new THREE.Vector3(spec.x, spec.y, spec.z);
    rootGroup.position.copy(basePos);
    root.add(rootGroup);

    const steerYawGroup = new THREE.Group();
    rootGroup.add(steerYawGroup);

    // Steering knuckle & ball-joint anchors
    const knucklePost = new THREE.Mesh(knuckleGeo, frameMaterial);
    knucklePost.position.set(-sideSign * 0.055, 0, 0);
    knucklePost.castShadow = true;
    steerYawGroup.add(knucklePost);

    const upperKnuckleAnchor = new THREE.Object3D();
    upperKnuckleAnchor.position.set(-sideSign * 0.06, 0.075, 0);
    steerYawGroup.add(upperKnuckleAnchor);

    const lowerKnuckleAnchor = new THREE.Object3D();
    lowerKnuckleAnchor.position.set(-sideSign * 0.06, -0.075, 0);
    steerYawGroup.add(lowerKnuckleAnchor);

    const axleKnuckleAnchor = new THREE.Object3D();
    axleKnuckleAnchor.position.set(-sideSign * 0.05, 0, 0);
    steerYawGroup.add(axleKnuckleAnchor);

    upperKnuckleAnchor.add(new THREE.Mesh(jointGeo, accentMaterial));
    lowerKnuckleAnchor.add(new THREE.Mesh(jointGeo, accentMaterial));

    // Wheel spin group (merged tire, rim, and tread lugs per wheel = 2 draw calls per wheel)
    const spinGroup = new THREE.Group();
    steerYawGroup.add(spinGroup);

    const wheelBatcher = new StaticGeometryBatcher(spinGroup, trackGeo, trackMesh);

    const tireGeo = trackGeo(new THREE.CylinderGeometry(spec.radius, spec.radius, spec.width, 20));
    tireGeo.rotateZ(Math.PI * 0.5);
    wheelBatcher.add(tireGeo, tireMaterial);

    const lugCount = 10;
    const lugGeo = trackGeo(new THREE.BoxGeometry(spec.width * 0.84, 0.028, 0.052));
    for (let i = 0; i < lugCount; i += 1) {
      const angle = (i / lugCount) * Math.PI * 2;
      wheelBatcher.add(
        lugGeo,
        tireMaterial,
        [0, Math.cos(angle) * (spec.radius + 0.006), Math.sin(angle) * (spec.radius + 0.006)],
        [-angle, 0, 0]
      );
    }

    const rimRadius = spec.radius * 0.56;
    const rimGeo = trackGeo(new THREE.CylinderGeometry(rimRadius, rimRadius, spec.width + 0.012, 16));
    rimGeo.rotateZ(Math.PI * 0.5);
    wheelBatcher.add(rimGeo, rimMaterial);

    wheelBatcher.finalize();

    // Chassis brackets on hullPitchGroup
    const innerX = sideSign * (Math.abs(spec.x) * 0.52);
    const upperY = spec.y + 0.07;
    const lowerY = spec.y - 0.075;

    const upperBracket = new THREE.Mesh(bracketGeo, frameMaterial);
    upperBracket.position.set(innerX, upperY, spec.z);
    hullPitchGroup.add(upperBracket);

    const lowerBracket = new THREE.Mesh(bracketGeo, frameMaterial);
    lowerBracket.position.set(innerX, lowerY, spec.z);
    hullPitchGroup.add(lowerBracket);

    // Articulated wishbones & half-shaft in root space
    const upperArm = new THREE.Mesh(wishboneGeo, wishboneMaterial);
    upperArm.castShadow = true;
    trackMesh(upperArm);
    root.add(upperArm);

    const lowerArm = new THREE.Mesh(wishboneGeo, wishboneMaterial);
    lowerArm.castShadow = true;
    trackMesh(lowerArm);
    root.add(lowerArm);

    const halfShaft = new THREE.Mesh(axleShaftGeo, axleMaterial);
    halfShaft.castShadow = true;
    trackMesh(halfShaft);
    root.add(halfShaft);

    const wheelObj = {
      rootGroup,
      steerYawGroup,
      spinGroup,
      upperKnuckleAnchor,
      lowerKnuckleAnchor,
      axleKnuckleAnchor,
      isRear: spec.isRear,
      basePos
    };

    wheels.push(wheelObj);
    linkages.push({
      wheel: wheelObj,
      upperChassisLocal: new THREE.Vector3(innerX, upperY, spec.z),
      lowerChassisLocal: new THREE.Vector3(innerX, lowerY, spec.z),
      axleChassisLocal: new THREE.Vector3(sideSign * 0.14, spec.y, spec.z),
      upperArm,
      lowerArm,
      halfShaft
    });
  }

  return { wheels, linkages };
}

function alignBetween(mesh, startPos, endPos, dirVec, quat, xAxis) {
  dirVec.subVectors(endPos, startPos);
  const len = dirVec.length();
  if (len < 1e-5) return;
  mesh.position.copy(startPos);
  dirVec.divideScalar(len);
  quat.setFromUnitVectors(xAxis, dirVec);
  mesh.quaternion.copy(quat);
  mesh.scale.set(len, 1, 1);
}

// =========================================================================
// 4. MAIN ENEMY BUGGY BUILDER ('chaser' | 'flanker' | 'bruiser')
// =========================================================================
/**
 * Creates a colorful, silhouette-distinct enemy buggy rig matching your game's
 * `updateVisuals(state, motion, elapsedTime, dt)` contract.
 *
 * @param {'chaser' | 'flanker' | 'bruiser'} variantKey
 * @param {{ scale?: number }} [options]
 */
export function createEnemyBuggyMesh(variantKey = 'chaser', options = {}) {
  const normalizedKey = ENEMY_BUGGY_CONFIGS[variantKey] ? variantKey : 'chaser';
  const config = ENEMY_BUGGY_CONFIGS[normalizedKey];
  const scale = typeof options.scale === 'number' ? options.scale : config.visualScale;

  const trackedGeometries = new Set();
  const trackedMaterials = new Set();
  const trackedMeshes = new Set();

  const trackGeo = (g) => {
    trackedGeometries.add(g);
    return g;
  };
  const trackMat = (m) => {
    trackedMaterials.add(m);
    return m;
  };
  const trackMesh = (m) => {
    trackedMeshes.add(m);
    return m;
  };

  const root = new THREE.Group();
  root.name = `Enemy_${normalizedKey}`;
  root.scale.setScalar(scale);

  const hullPitchGroup = new THREE.Group();
  root.add(hullPitchGroup);

  const wishboneGeo = createWishboneGeometry(trackGeo);
  const axleShaftGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 8));
  axleShaftGeo.rotateZ(-Math.PI * 0.5);
  axleShaftGeo.translate(0.5, 0, 0);

  const batcher = new StaticGeometryBatcher(hullPitchGroup, trackGeo, trackMesh);

  let materials;
  let wheelLayout;
  let minWheelY = 0.22;
  let maxWheelY = 0.44;

  if (normalizedKey === 'chaser') {
    // CHASER: Solar Amber / Blaze Yellow (#facc15 / #f59e0b), compact wheelbase, crisp white racing stripe
    const bodyTex = getLiveryTexture('chaser', '#facc15', '#f59e0b', '#ffffff', 101);
    const bodyMaterial = trackMat(new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.36, metalness: 0.42 }));
    const stripeMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xfafaf9, roughness: 0.25, metalness: 0.25 }));
    const frameMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.45, metalness: 0.82 }));
    const accentMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3, metalness: 0.75 }));
    const tireMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x171615, roughness: 0.85, metalness: 0.05 }));
    const rimMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.8 }));
    const wishboneMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.4, metalness: 0.85 }));
    const axleMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.22, metalness: 0.92 }));

    materials = { tireMaterial, rimMaterial, frameMaterial, accentMaterial, wishboneMaterial, axleMaterial };

    const tubShape = new THREE.Shape();
    tubShape.moveTo(-0.34, -0.52);
    tubShape.lineTo(0.34, -0.52);
    tubShape.lineTo(0.34, 0.52);
    tubShape.lineTo(-0.34, 0.52);
    tubShape.closePath();

    const tubGeo = trackGeo(new THREE.ExtrudeGeometry(tubShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 2
    }));
    tubGeo.rotateX(-Math.PI * 0.5);
    batcher.add(tubGeo, bodyMaterial, [0, 0.24, 0]);

    const stripeGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.02, 0.96));
    batcher.add(stripeGeo, stripeMaterial, [0, 0.438, 0.02]);

    const bumperGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.14, 0.11));
    batcher.add(bumperGeo, frameMaterial, [0, 0.33, 0.58]);
    const prongGeo = trackGeo(new THREE.BoxGeometry(0.07, 0.08, 0.16));
    batcher.add(prongGeo, accentMaterial, [-0.22, 0.34, 0.64]);
    batcher.add(prongGeo, accentMaterial, [0.22, 0.34, 0.64]);

    const hoopGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.05, 0.46));
    batcher.add(hoopGeo, frameMaterial, [0, 0.62, -0.06]);
    const strutGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.26, 8));
    for (const sx of [-0.26, 0.26]) {
      batcher.add(strutGeo, frameMaterial, [sx, 0.51, 0.11], [-0.32, 0, 0]);
      batcher.add(strutGeo, frameMaterial, [sx, 0.51, -0.24], [0.28, 0, 0]);
    }

    const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.044, 0.46, 10));
    const tipGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 10));
    for (const ex of [-0.22, 0.22]) {
      batcher.add(exhaustGeo, frameMaterial, [ex, 0.52, -0.44], [-0.68, 0, ex > 0 ? -0.1 : 0.1]);
      batcher.add(tipGeo, stripeMaterial, [ex, 0.71, -0.61], [-0.68, 0, ex > 0 ? -0.1 : 0.1]);
    }

    batcher.finalize();

    wheelLayout = [
      { x: -0.45, y: 0.27, z: 0.38, radius: 0.27, width: 0.19, isRear: false },
      { x:  0.45, y: 0.27, z: 0.38, radius: 0.27, width: 0.19, isRear: false },
      { x: -0.48, y: 0.30, z: -0.36, radius: 0.30, width: 0.22, isRear: true },
      { x:  0.48, y: 0.30, z: -0.36, radius: 0.30, width: 0.22, isRear: true }
    ];
    minWheelY = 0.20;
    maxWheelY = 0.38;
  } else if (normalizedKey === 'flanker') {
    // FLANKER: Electric Crimson / Hot Magenta (#ff1e56 / #ec4899), wide stance, cyan trim, twin angled rear wings
    const bodyTex = getLiveryTexture('flanker', '#ff1e56', '#ec4899', '#22d3ee', 202);
    const bodyMaterial = trackMat(new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.26, metalness: 0.58 }));
    const trimMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.2, metalness: 0.75 }));
    const silverMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.2, metalness: 0.9 }));
    const frameMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.38, metalness: 0.88 }));
    const tireMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.8, metalness: 0.1 }));
    const rimMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xff1e56, roughness: 0.25, metalness: 0.82 }));
    const wishboneMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.88 }));
    const axleMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x67e8f9, roughness: 0.2, metalness: 0.92 }));

    materials = { tireMaterial, rimMaterial, frameMaterial, accentMaterial: trimMaterial, wishboneMaterial, axleMaterial };

    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-0.36, -0.62);
    wedgeShape.lineTo(0.36, -0.62);
    wedgeShape.lineTo(0.24, 0.66);
    wedgeShape.lineTo(0, 0.78);
    wedgeShape.lineTo(-0.24, 0.66);
    wedgeShape.closePath();

    const wedgeGeo = trackGeo(new THREE.ExtrudeGeometry(wedgeShape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2
    }));
    wedgeGeo.rotateX(-Math.PI * 0.5);
    batcher.add(wedgeGeo, bodyMaterial, [0, 0.20, 0]);

    const splitterGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.03, 0.24));
    batcher.add(splitterGeo, frameMaterial, [0, 0.21, 0.72]);
    const splitterBladeGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.018, 0.06));
    batcher.add(splitterBladeGeo, trimMaterial, [0, 0.225, 0.82]);

    const podGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.11, 0.76));
    const podTrimGeo = trackGeo(new THREE.BoxGeometry(0.155, 0.025, 0.72));
    for (const px of [-0.42, 0.42]) {
      batcher.add(podGeo, bodyMaterial, [px, 0.27, -0.04], [0, px > 0 ? -0.08 : 0.08, 0]);
      batcher.add(podTrimGeo, trimMaterial, [px, 0.33, -0.04], [0, px > 0 ? -0.08 : 0.08, 0]);
    }

    const canopyGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.04, 0.44));
    batcher.add(canopyGeo, silverMaterial, [0, 0.46, -0.08], [0.06, 0, 0]);

    const wingGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.025, 0.18));
    const pylonGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.18, 0.1));
    for (const wx of [-0.34, 0.34]) {
      const zTilt = wx > 0 ? -0.24 : 0.24;
      batcher.add(wingGeo, bodyMaterial, [wx, 0.52, -0.54], [-0.25, 0, zTilt]);
      batcher.add(wingGeo, trimMaterial, [wx, 0.535, -0.61], [-0.25, 0, zTilt]);
      batcher.add(pylonGeo, frameMaterial, [wx, 0.41, -0.52], [-0.15, 0, 0]);
    }

    batcher.finalize();

    wheelLayout = [
      { x: -0.56, y: 0.24, z: 0.44, radius: 0.24, width: 0.18, isRear: false },
      { x:  0.56, y: 0.24, z: 0.44, radius: 0.24, width: 0.18, isRear: false },
      { x: -0.60, y: 0.26, z: -0.42, radius: 0.26, width: 0.22, isRear: true },
      { x:  0.60, y: 0.26, z: -0.42, radius: 0.26, width: 0.22, isRear: true }
    ];
    minWheelY = 0.18;
    maxWheelY = 0.34;
  } else {
    // BRUISER: Vivid Violet / Acid Lime (#8b5cf6 / #a3e635), heavy push-bar, side skirts, wide tires, 1.15x scale
    const bodyTex = getLiveryTexture('bruiser', '#8b5cf6', '#6d28d9', '#a3e635', 303);
    const bodyMaterial = trackMat(new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.42, metalness: 0.62 }));
    const limeMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xa3e635, roughness: 0.28, metalness: 0.55 }));
    const frameMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.42, metalness: 0.88 }));
    const tireMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x141211, roughness: 0.88, metalness: 0.06 }));
    const rimMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xa3e635, roughness: 0.3, metalness: 0.78 }));
    const wishboneMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.38, metalness: 0.86 }));
    const axleMaterial = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9f99d, roughness: 0.24, metalness: 0.9 }));

    materials = { tireMaterial, rimMaterial, frameMaterial, accentMaterial: limeMaterial, wishboneMaterial, axleMaterial };

    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.46, -0.68);
    hullShape.lineTo(0.46, -0.68);
    hullShape.lineTo(0.46, 0.68);
    hullShape.lineTo(-0.46, 0.68);
    hullShape.closePath();

    const hullGeo = trackGeo(new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2
    }));
    hullGeo.rotateX(-Math.PI * 0.5);
    batcher.add(hullGeo, bodyMaterial, [0, 0.30, 0]);

    const skirtGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.18, 1.18));
    const skirtTrimGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.035, 1.06));
    for (const sx of [-0.52, 0.52]) {
      batcher.add(skirtGeo, frameMaterial, [sx, 0.42, 0]);
      batcher.add(skirtTrimGeo, limeMaterial, [sx, 0.49, 0]);
    }

    const pushBarGeo = trackGeo(new THREE.BoxGeometry(1.18, 0.24, 0.14));
    batcher.add(pushBarGeo, frameMaterial, [0, 0.42, 0.76]);

    const ramPlateGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.26, 0.05));
    batcher.add(ramPlateGeo, limeMaterial, [-0.34, 0.43, 0.84], [0, 0.38, 0]);
    batcher.add(ramPlateGeo, limeMaterial, [0.34, 0.43, 0.84], [0, -0.38, 0]);
    batcher.add(ramPlateGeo, bodyMaterial, [0, 0.43, 0.85], [0, 0, 0]);

    const cabGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.12, 0.58));
    batcher.add(cabGeo, bodyMaterial, [0, 0.76, -0.06]);
    const cabTrimGeo = trackGeo(new THREE.BoxGeometry(0.8, 0.03, 0.62));
    batcher.add(cabTrimGeo, limeMaterial, [0, 0.82, -0.06]);

    const stackGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.06, 0.68, 10));
    const stackCapGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 10));
    for (const rx of [-0.34, 0.34]) {
      batcher.add(stackGeo, frameMaterial, [rx, 0.64, -0.44], [-0.14, 0, 0]);
      batcher.add(stackCapGeo, limeMaterial, [rx, 0.98, -0.49], [-0.14, 0, 0]);
    }

    batcher.finalize();

    wheelLayout = [
      { x: -0.66, y: 0.34, z: 0.46, radius: 0.34, width: 0.28, isRear: false },
      { x:  0.66, y: 0.34, z: 0.46, radius: 0.34, width: 0.28, isRear: false },
      { x: -0.70, y: 0.38, z: -0.44, radius: 0.38, width: 0.34, isRear: true },
      { x:  0.70, y: 0.38, z: -0.44, radius: 0.38, width: 0.34, isRear: true }
    ];
    minWheelY = 0.24;
    maxWheelY = 0.46;
  }

  const { wheels, linkages } = buildWheelsAndLinkages(
    root,
    hullPitchGroup,
    wheelLayout,
    materials,
    wishboneGeo,
    axleShaftGeo,
    trackGeo,
    trackMesh
  );

  // Zero-GC scratch vectors for linkage kinematics
  const startVec = new THREE.Vector3();
  const endVec = new THREE.Vector3();
  const dirVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const xAxis = new THREE.Vector3(1, 0, 0);

  function updateLinkages() {
    root.updateMatrixWorld(true);
    for (let i = 0; i < linkages.length; i += 1) {
      const { wheel, upperChassisLocal, lowerChassisLocal, axleChassisLocal, upperArm, lowerArm, halfShaft } = linkages[i];

      startVec.copy(upperChassisLocal);
      hullPitchGroup.localToWorld(startVec);
      root.worldToLocal(startVec);
      wheel.upperKnuckleAnchor.getWorldPosition(endVec);
      root.worldToLocal(endVec);
      alignBetween(upperArm, startVec, endVec, dirVec, quat, xAxis);

      startVec.copy(lowerChassisLocal);
      hullPitchGroup.localToWorld(startVec);
      root.worldToLocal(startVec);
      wheel.lowerKnuckleAnchor.getWorldPosition(endVec);
      root.worldToLocal(endVec);
      alignBetween(lowerArm, startVec, endVec, dirVec, quat, xAxis);

      startVec.copy(axleChassisLocal);
      hullPitchGroup.localToWorld(startVec);
      root.worldToLocal(startVec);
      wheel.axleKnuckleAnchor.getWorldPosition(endVec);
      root.worldToLocal(endVec);
      alignBetween(halfShaft, startVec, endVec, dirVec, quat, xAxis);
    }
  }

  function updateVisuals(state, motion, elapsedTime = 0, dt = 0.016) {
    root.position.set(state.x, 0, state.z);
    root.rotation.y = state.facingYaw;
    hullPitchGroup.rotation.z = state.hullRoll || 0;
    hullPitchGroup.rotation.x = state.hullPitch || 0;

    const speed = motion ? (motion.speed || 0) : 0;
    const lateralSpeed = motion ? (motion.lateralSpeed || 0) : 0;
    const steerAngle = motion ? (motion.steerAngle || 0) : 0;
    const rollDelta = motion ? (motion.rollDelta || 0) : 0;

    for (let i = 0; i < wheels.length; i += 1) {
      const w = wheels[i];
      w.steerYawGroup.rotation.y = w.isRear
        ? THREE.MathUtils.clamp(-lateralSpeed * 0.025, -0.16, 0.16)
        : steerAngle;
      w.spinGroup.rotation.x += rollDelta;

      const sideSign = w.basePos.x < 0 ? -1 : 1;
      const frontRearSign = w.basePos.z >= 0 ? 1 : -1;
      const compression = (state.hullRoll || 0) * sideSign * 0.15
        - (state.hullPitch || 0) * frontRearSign * 0.16
        + Math.sin(elapsedTime * 18 + i * 1.35) * Math.min(0.025, Math.abs(speed) * 0.002);

      w.rootGroup.position.y = THREE.MathUtils.clamp(w.basePos.y + compression, minWheelY, maxWheelY);
      w.rootGroup.rotation.z = -(state.hullRoll || 0) * 0.65;
    }

    updateLinkages();
  }

  // Align suspension arms cleanly on initial spawn
  updateLinkages();

  function dispose() {
    for (const mesh of trackedMeshes) {
      if (mesh.parent) mesh.parent.remove(mesh);
    }
    trackedMeshes.clear();

    for (const geo of trackedGeometries) {
      geo.dispose();
    }
    trackedGeometries.clear();

    for (const mat of trackedMaterials) {
      mat.dispose();
    }
    trackedMaterials.clear();
  }

const HIT_FLASH_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const flashMeshes = [];
  root.traverse((child) => {
    if (child.isMesh) {
      flashMeshes.push({ mesh: child, originalMaterial: child.material });
    }
  });

  function setHitFlash(active) {
    for (let i = 0; i < flashMeshes.length; i += 1) {
      const entry = flashMeshes[i];
      entry.mesh.material = active ? HIT_FLASH_MATERIAL : entry.originalMaterial;
    }
  }

  return {
    type: normalizedKey,
    config,
    root,
    hullPitchGroup,
    wheels,
    setHitFlash,
    updateVisuals,
    dispose
  };
}

export const createChaserBuggyMesh = (options) => createEnemyBuggyMesh('chaser', options);
export const createFlankerBuggyMesh = (options) => createEnemyBuggyMesh('flanker', options);
export const createBruiserBuggyMesh = (options) => createEnemyBuggyMesh('bruiser', options);