import * as THREE from 'three';

/**
 * Tailored blast profiles per enemy archetype so deaths feel distinct
 * while staying compact, directional, and fast-clearing during swarm kills.
 */
export const ENEMY_DEATH_PROFILES = {
  chaser: {
    scale: 0.92,
    coreColor: 0xfef08a,
    fireHotColor: 0xfef08a,
    fireMidColor: 0xff8c24,
    sparkColor: 0xfacc15,
    // Solar Amber (#facc15), Blaze Orange (#f59e0b), Charcoal Frame (#1e1b18), White Stripe (#fafaf9)
    scrapColors: [0xfacc15, 0xf59e0b, 0x1e1b18, 0xfafaf9, 0xfacc15]
  },
  flanker: {
    scale: 1.0,
    coreColor: 0xffd6e7,
    fireHotColor: 0xfda4af,
    fireMidColor: 0xff1e56,
    sparkColor: 0x22d3ee,
    // Electric Crimson (#ff1e56), Hot Magenta (#ec4899), Cyan Trim (#22d3ee), Obsidian Frame (#111827)
    scrapColors: [0xff1e56, 0xec4899, 0x22d3ee, 0x111827, 0xff1e56]
  },
  bruiser: {
    scale: 1.42,
    coreColor: 0xecfccb,
    fireHotColor: 0xd9f99d,
    fireMidColor: 0x8b5cf6,
    sparkColor: 0xa3e635,
    // Vivid Violet (#8b5cf6), Deep Violet (#6d28d9), Acid Lime (#a3e635), Heavy Frame (#1c1917)
    scrapColors: [0x8b5cf6, 0xa3e635, 0x6d28d9, 0x1c1917, 0xa3e635]
  }
};

export const PLAYER_DEATH_PROFILE = {
  scale: 1.35,
  arenaRadius: 18.0,
  coreColor: 0xfffbeb,
  fireHotColor: 0xfef08a,
  fireMidColor: 0xff6a14,
  sparkColor: 0xfb923c,
  scrapColors: [0xa84718, 0x5c2f1a, 0xea580c, 0x262322, 0xe2e8f0]
};

// =========================================================================
// 1. PROCEDURAL SOFT GLOW, SMOKE, SCORCH & VOLUMETRIC SHOCKWAVE SHADERS
// =========================================================================
function createSoftFireTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
  grad.addColorStop(0.25, 'rgba(255, 210, 80, 0.95)');
  grad.addColorStop(0.55, 'rgba(249, 85, 18, 0.65)');
  grad.addColorStop(0.82, 'rgba(120, 24, 8, 0.22)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmokePuffTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const puffs = [
    { x: 64, y: 64, r: 54, a: 0.72 },
    { x: 46, y: 52, r: 36, a: 0.45 },
    { x: 82, y: 56, r: 34, a: 0.45 },
    { x: 56, y: 80, r: 38, a: 0.42 },
    { x: 76, y: 76, r: 32, a: 0.38 }
  ];

  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r);
    g.addColorStop(0.0, `rgba(215, 210, 205, ${p.a})`);
    g.addColorStop(0.55, `rgba(140, 134, 130, ${p.a * 0.65})`);
    g.addColorStop(1.0, 'rgba(60, 56, 54, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScorchMarkTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;

  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0.0, 'rgba(12, 9, 8, 0.92)');
  grad.addColorStop(0.48, 'rgba(24, 18, 15, 0.65)');
  grad.addColorStop(0.78, 'rgba(38, 28, 22, 0.22)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMachWaveTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;

  const grad = ctx.createRadialGradient(half, half, half * 0.35, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 160, 60, 0.0)');
  grad.addColorStop(0.45, 'rgba(255, 140, 40, 0.08)');
  grad.addColorStop(0.72, 'rgba(255, 210, 120, 0.55)');
  grad.addColorStop(0.84, 'rgba(255, 250, 225, 0.98)');
  grad.addColorStop(0.92, 'rgba(255, 180, 90, 0.35)');
  grad.addColorStop(1.0, 'rgba(255, 120, 30, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShockDomeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0.0 },
      uProgress: { value: 0.0 },
      uInnerColor: { value: new THREE.Color(0xf97316) },
      uRimColor: { value: new THREE.Color(0xfffbeb) }
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec2 vUv;
      uniform float uProgress;

      void main() {
        vUv = uv;
        float ripple = sin(uv.y * 28.0 - uProgress * 18.0) * 0.018 * (1.0 - uProgress);
        vec3 displaced = position + normal * ripple;

        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec2 vUv;
      uniform float uOpacity;
      uniform float uProgress;
      uniform vec3 uInnerColor;
      uniform vec3 uRimColor;

      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.6);
        float groundFeather = smoothstep(0.0, 0.16, vUv.y);
        float crest = smoothstep(0.35, 0.95, vUv.y) * 0.25;

        float shell = (fresnel * 1.15 + crest) * groundFeather;
        vec3 col = mix(uInnerColor, uRimColor, clamp(fresnel * 1.25, 0.0, 1.0));

        gl_FragColor = vec4(col, clamp(shell * uOpacity, 0.0, 1.0));
      }
    `
  });
}

// =========================================================================
// 2. ZERO-GC POOLED EXPLOSION MANAGER
// =========================================================================
export class ExplosionManager {
  /**
   * @param {THREE.Scene} scene
   * @param {{ poolSize?: number, onShake?: (intensity: number) => void, enableLights?: boolean }} [options]
   */
  constructor(scene, options = {}) {
    this.scene = scene;
    this.poolSize = options.poolSize || 28;
    this.onShake = options.onShake || (() => {});
    this.enableLights = options.enableLights !== false;

    this.fireTex = createSoftFireTexture();
    this.smokeTex = createSmokePuffTexture();
    this.scorchTex = createScorchMarkTexture();
    this.machWaveTex = createMachWaveTexture();

    // Shared geometries across all pooled blasts
    this.coreGeo = new THREE.SphereGeometry(0.45, 14, 14);
    this.domeGeo = new THREE.SphereGeometry(0.65, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this.machGeo = new THREE.PlaneGeometry(1.5, 1.5);
    this.machGeo.rotateX(-Math.PI * 0.5);
    this.scorchGeo = new THREE.PlaneGeometry(1.8, 1.8);
    this.scorchGeo.rotateX(-Math.PI * 0.5);
    this.sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.28);
    this.scrapGeo = new THREE.BoxGeometry(0.24, 0.05, 0.28);
    this.wheelScrapGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.14, 12);
    this.wheelScrapGeo.rotateZ(Math.PI * 0.5);

    this.lookVec = new THREE.Vector3();
    this.pool = [];
    this.cursor = 0;

    for (let i = 0; i < this.poolSize; i += 1) {
      this.pool.push(this._createInstance());
    }
  }

  _createInstance() {
    const group = new THREE.Group();
    group.visible = false;
    this.scene.add(group);

    // 1. Core flash
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const coreMesh = new THREE.Mesh(this.coreGeo, coreMat);
    group.add(coreMesh);

    // 2A. 3D Volumetric Fresnel Shockwave Dome (saved for Player Arena Wave)
    const domeMat = createShockDomeMaterial();
    const domeMesh = new THREE.Mesh(this.domeGeo, domeMat);
    domeMesh.position.y = 0.02;
    group.add(domeMesh);

    // 2B. Feathered Radial Ground Mach Wave (saved for Player Arena Wave)
    const machMat = new THREE.MeshBasicMaterial({
      map: this.machWaveTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const machMesh = new THREE.Mesh(this.machGeo, machMat);
    machMesh.position.y = 0.03;
    group.add(machMesh);

    // 2C. Ground dust skirt (6 forward-cone puffs on enemy deaths, 16 radial puffs on arena wave)
    const dustSkirt = [];
    for (let i = 0; i < 16; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: 0xa8927a,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      group.add(sprite);
      dustSkirt.push({
        sprite,
        mat,
        angle: 0,
        radialSpeed: 0,
        baseScale: 1,
        rotSpeed: 0
      });
    }

    // 3. Directional ground scorch smear
    const scorchMat = new THREE.MeshBasicMaterial({
      map: this.scorchTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const scorchMesh = new THREE.Mesh(this.scorchGeo, scorchMat);
    scorchMesh.position.y = 0.012;
    group.add(scorchMesh);

    // 4. Dynamic explosion light
    const light = this.enableLights ? new THREE.PointLight(0xff7b1c, 0, 8, 1.6) : null;
    if (light) {
      light.position.set(0, 0.75, 0);
      group.add(light);
    }

    // 5. Focused directional fireballs (6 sprites)
    const fireballs = [];
    for (let i = 0; i < 6; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: this.fireTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      group.add(sprite);
      fireballs.push({
        sprite,
        mat,
        vel: new THREE.Vector3(),
        baseScale: 1,
        rotSpeed: 0
      });
    }

    // 6. Lightweight fast-clearing smoke wisps (6 sprites)
    const smokes = [];
    for (let i = 0; i < 6; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: 0x3b3532,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      group.add(sprite);
      smokes.push({
        sprite,
        mat,
        vel: new THREE.Vector3(),
        baseScale: 1,
        rotSpeed: 0
      });
    }

    // 7. Directional incandescent sparks (18 streaks)
    const sparks = [];
    for (let i = 0; i < 18; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      group.add(mesh);
      sparks.push({
        mesh,
        mat,
        vel: new THREE.Vector3()
      });
    }

    // 8. Tumbling color-matched buggy scrap plates (5) & wheels (2)
    const debris = [];
    for (let i = 0; i < 7; i += 1) {
      const isWheel = i < 2;
      const mat = new THREE.MeshStandardMaterial({
        color: isWheel ? 0x171615 : 0xfacc15,
        roughness: 0.62,
        metalness: isWheel ? 0.1 : 0.72,
        emissive: 0xea580c,
        emissiveIntensity: 0
      });
      const mesh = new THREE.Mesh(isWheel ? this.wheelScrapGeo : this.scrapGeo, mat);
      mesh.castShadow = true;
      group.add(mesh);
      debris.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        isWheel
      });
    }

    return {
      active: false,
      age: 0,
      duration: 0.95,
      scale: 1.0,
      isPlayerArenaWave: false,
      arenaRadius: 18.0,
      fireHotColor: 0xfef08a,
      fireMidColor: 0xff8c24,
      group,
      coreMesh,
      coreMat,
      domeMesh,
      domeMat,
      machMesh,
      machMat,
      dustSkirt,
      scorchMesh,
      scorchMat,
      light,
      fireballs,
      smokes,
      sparks,
      debris
    };
  }

  /**
   * Tailored enemy death helper: spawns a directional blast matched to
   * 'chaser' | 'flanker' | 'bruiser', coloring the flying scrap pieces to match
   * the killed enemy's livery palette.
   *
   * @param {'chaser' | 'flanker' | 'bruiser'} enemyType
   * @param {THREE.Vector3 | { x: number, y?: number, z: number }} position
   * @param {THREE.Vector3 | { x: number, z: number }} [impactDir] Direction of the fatal hit
   */
  spawnEnemyDeathExplosion(enemyType, position, impactDir = null) {
    const profile = ENEMY_DEATH_PROFILES[enemyType] || ENEMY_DEATH_PROFILES.chaser;
    return this.spawn(position, {
      scale: profile.scale,
      impactDir,
      coreColor: profile.coreColor,
      fireHotColor: profile.fireHotColor,
      fireMidColor: profile.fireMidColor,
      sparkColor: profile.sparkColor,
      scrapColors: profile.scrapColors,
      includeDebris: true,
      isPlayerArenaWave: false
    });
  }

  /**
   * Saved Player Arena Volumetric Shockwave helper (3D Fresnel dome + Mach wave + dust skirt).
   */
  spawnPlayerArenaExplosion(position, arenaRadius = 18.0, scale = 1.15) {
    return this.spawn(position, {
      scale,
      arenaRadius,
      isPlayerArenaWave: true,
      includeDebris: true,
      scrapColors: [0xa84718, 0x262322, 0xea580c, 0x5c2f1a, 0xe2e8f0]
    });
  }

  spawnPlayerDeathExplosion(position, options = {}) {
    const scale = options.scale ?? PLAYER_DEATH_PROFILE.scale;
    const arenaRadius = options.arenaRadius ?? PLAYER_DEATH_PROFILE.arenaRadius;

    return this.spawn(position, {
      scale,
      arenaRadius,
      impactDir: options.impactDir ?? null,
      coreColor: PLAYER_DEATH_PROFILE.coreColor,
      fireHotColor: PLAYER_DEATH_PROFILE.fireHotColor,
      fireMidColor: PLAYER_DEATH_PROFILE.fireMidColor,
      sparkColor: PLAYER_DEATH_PROFILE.sparkColor,
      scrapColors: PLAYER_DEATH_PROFILE.scrapColors,
      includeDebris: true,
      isPlayerArenaWave: true
    });
  }

  /**
   * Core pooled explosion spawner.
   */
  spawn(position, options = {}) {
    const scale = options.scale ?? 1.0;
    const includeDebris = options.includeDebris !== false;
    const isPlayerArenaWave = Boolean(options.isPlayerArenaWave);
    const arenaRadius = options.arenaRadius ?? 18.0;

    const coreColor = options.coreColor ?? 0xfffbeb;
    const fireHotColor = options.fireHotColor ?? 0xfef08a;
    const fireMidColor = options.fireMidColor ?? 0xff8c24;
    const sparkColor = options.sparkColor ?? 0xfb923c;
    const scrapColors = options.scrapColors ?? [0xf59e0b, 0x292524, 0xdc2626, 0x57534e];

    // Normalize horizontal impact direction in XZ plane
    const dirX = options.impactDir ? options.impactDir.x : 0;
    const dirZ = options.impactDir ? options.impactDir.z : 0;
    const lenSq = dirX * dirX + dirZ * dirZ;
    let baseYaw;
    let normX;
    let normZ;

    if (lenSq > 1e-5) {
      const invLen = 1 / Math.sqrt(lenSq);
      normX = dirX * invLen;
      normZ = dirZ * invLen;
      baseYaw = Math.atan2(normZ, normX);
    } else {
      baseYaw = Math.random() * Math.PI * 2;
      normX = Math.cos(baseYaw);
      normZ = Math.sin(baseYaw);
    }

    const fx = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.poolSize;

    fx.active = true;
    fx.age = 0;
    fx.duration = isPlayerArenaWave ? 2.45 : (0.76 + scale * 0.2);
    fx.scale = scale;
    fx.isPlayerArenaWave = isPlayerArenaWave;
    fx.arenaRadius = arenaRadius;
    fx.fireHotColor = fireHotColor;
    fx.fireMidColor = fireMidColor;
    fx.group.visible = true;
    fx.group.position.set(position.x, position.y || 0, position.z);

    // 1. Core flash
    fx.coreMesh.position.set(normX * 0.14 * scale, 0.34 * scale, normZ * 0.14 * scale);
    fx.coreMesh.scale.setScalar((isPlayerArenaWave ? 0.25 : 0.14) * scale);
    fx.coreMat.color.setHex(coreColor);
    fx.coreMat.opacity = isPlayerArenaWave ? 1.0 : 0.88;

    // 2A & 2B. Volumetric Dome & Mach Wave (enabled only on Player Arena Wave)
    fx.domeMesh.visible = isPlayerArenaWave;
    fx.machMesh.visible = isPlayerArenaWave;
    if (isPlayerArenaWave) {
      fx.domeMesh.scale.set(0.25 * scale, 0.2 * scale, 0.25 * scale);
      fx.domeMat.uniforms.uInnerColor.value.setHex(0xff4500);
      fx.domeMat.uniforms.uRimColor.value.setHex(0xffffff);
      fx.domeMat.uniforms.uOpacity.value = 1.0;
      fx.domeMat.uniforms.uProgress.value = 0.0;

      fx.machMesh.rotation.y = Math.random() * Math.PI * 2;
      fx.machMesh.scale.setScalar(0.25 * scale);
      fx.machMat.opacity = 0.98;
    } else {
      fx.domeMat.uniforms.uOpacity.value = 0.0;
      fx.machMat.opacity = 0.0;
    }

    // 2C. Ground dust skirt
    const dustCount = fx.dustSkirt.length;
    for (let i = 0; i < dustCount; i += 1) {
      const ds = fx.dustSkirt[i];
      if (isPlayerArenaWave) {
        ds.sprite.visible = true;
        const jitterAngle = (i / dustCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        ds.angle = jitterAngle;
        ds.radialSpeed = arenaRadius * 1.45;
        ds.baseScale = (1.15 + Math.random() * 0.26) * scale;
        ds.rotSpeed = (Math.random() - 0.5) * 2.8;
        ds.sprite.position.set(
          Math.cos(jitterAngle) * 0.25 * scale,
          0.12 * scale,
          Math.sin(jitterAngle) * 0.25 * scale
        );
        ds.sprite.scale.setScalar(ds.baseScale * 0.4);
        ds.mat.rotation = Math.random() * Math.PI * 2;
        ds.mat.opacity = 0.85;
      } else {
        ds.sprite.visible = i < 6;
        const coneAngle = baseYaw + (Math.random() - 0.5) * 0.92;
        ds.angle = coneAngle;
        ds.radialSpeed = (2.8 + Math.random() * 2.2) * scale;
        ds.baseScale = (0.34 + Math.random() * 0.18) * scale;
        ds.rotSpeed = (Math.random() - 0.5) * 2.2;
        ds.sprite.position.set(
          Math.cos(coneAngle) * 0.18 * scale,
          0.10 * scale,
          Math.sin(coneAngle) * 0.18 * scale
        );
        ds.sprite.scale.setScalar(ds.baseScale * 0.35);
        ds.mat.rotation = Math.random() * Math.PI * 2;
        ds.mat.opacity = 0.36;
      }
    }

    // 3. Directional scorch smear along impact vector
    fx.scorchMesh.rotation.y = -baseYaw;
    if (isPlayerArenaWave) {
      fx.scorchMesh.position.set(0, 0.012, 0);
      fx.scorchMesh.scale.setScalar(scale * 1.45);
      fx.scorchMat.opacity = 0.88;
    } else {
      fx.scorchMesh.position.set(normX * 0.35 * scale, 0.012, normZ * 0.35 * scale);
      fx.scorchMesh.scale.set(scale * 0.95, 1, scale * 0.52);
      fx.scorchMat.opacity = 0.52;
    }

    // 4. Light
    if (fx.light) {
      fx.light.color.setHex(fireMidColor);
      fx.light.intensity = (isPlayerArenaWave ? 32 : 9) * scale;
      fx.light.distance = isPlayerArenaWave ? (arenaRadius * 1.5) : (6.0 * scale);
    }

    // 5. Focused directional fireballs (~52° forward cone)
    for (let i = 0; i < fx.fireballs.length; i += 1) {
      const fb = fx.fireballs[i];
      const spread = isPlayerArenaWave
        ? (i / fx.fireballs.length) * Math.PI * 2
        : baseYaw + (Math.random() - 0.5) * 0.9;
      const jetSpeed = isPlayerArenaWave
        ? (1.5 + Math.random() * 3.2) * scale
        : (2.7 + Math.random() * 3.8) * scale;
      const upSpeed = isPlayerArenaWave
        ? (2.0 + Math.random() * 3.2) * scale
        : (0.9 + Math.random() * 1.6) * scale;

      fb.sprite.position.set(
        normX * 0.15 * scale,
        (0.24 + Math.random() * 0.16) * scale,
        normZ * 0.15 * scale
      );
      fb.vel.set(Math.cos(spread) * jetSpeed, upSpeed, Math.sin(spread) * jetSpeed);
      fb.baseScale = (isPlayerArenaWave ? (0.85 + Math.random() * 0.75) : (0.40 + Math.random() * 0.32)) * scale;
      fb.sprite.scale.setScalar(fb.baseScale * 0.28);
      fb.mat.rotation = Math.random() * Math.PI * 2;
      fb.rotSpeed = (Math.random() - 0.5) * 3.6;
      fb.mat.color.setHex(i % 2 === 0 ? fireHotColor : fireMidColor);
      fb.mat.opacity = isPlayerArenaWave ? 0.95 : 0.78;
    }

    // 6. Lightweight translucent smoke wisps
    for (let i = 0; i < fx.smokes.length; i += 1) {
      const sm = fx.smokes[i];
      const spread = isPlayerArenaWave
        ? Math.random() * Math.PI * 2
        : baseYaw + (Math.random() - 0.5) * 1.05;
      const driftSpeed = isPlayerArenaWave
        ? (1.0 + Math.random() * 2.4) * scale
        : (1.8 + Math.random() * 2.6) * scale;
      const upSpeed = isPlayerArenaWave
        ? (1.6 + Math.random() * 2.8) * scale
        : (0.85 + Math.random() * 1.35) * scale;

      sm.sprite.position.set(
        normX * 0.2 * scale,
        (0.26 + Math.random() * 0.2) * scale,
        normZ * 0.2 * scale
      );
      sm.vel.set(Math.cos(spread) * driftSpeed, upSpeed, Math.sin(spread) * driftSpeed);
      sm.baseScale = (isPlayerArenaWave ? (1.1 + Math.random() * 0.85) : (0.52 + Math.random() * 0.36)) * scale;
      sm.sprite.scale.setScalar(sm.baseScale * 0.25);
      sm.mat.rotation = Math.random() * Math.PI * 2;
      sm.rotSpeed = (Math.random() - 0.5) * 1.8;
      sm.mat.color.setHex(i % 2 === 0 ? 0x292524 : 0x44403c);
      sm.mat.opacity = 0;
    }

    // 7. Directional sparks
    for (let i = 0; i < fx.sparks.length; i += 1) {
      const sp = fx.sparks[i];
      const theta = isPlayerArenaWave
        ? Math.random() * Math.PI * 2
        : baseYaw + (Math.random() - 0.5) * 1.12;
      const speed = (5.2 + Math.random() * 8.2) * scale;
      const up = (2.6 + Math.random() * 4.8) * scale;

      sp.mesh.position.set(0, 0.32 * scale, 0);
      sp.vel.set(Math.cos(theta) * speed, up, Math.sin(theta) * speed);
      sp.mesh.scale.set(scale * 0.85, scale * 0.85, scale * (0.9 + Math.random() * 0.9));
      sp.mat.color.setHex(i % 2 === 0 ? 0xfef9c3 : sparkColor);
      sp.mat.opacity = 1.0;
    }

    // 8. Color-matched buggy scrap plates & wheels
    let armorScrapIdx = 0;
    for (let i = 0; i < fx.debris.length; i += 1) {
      const db = fx.debris[i];
      db.mesh.visible = includeDebris;
      if (!includeDebris) continue;

      const theta = isPlayerArenaWave
        ? (i / fx.debris.length) * Math.PI * 2 + Math.random() * 0.4
        : baseYaw + (Math.random() - 0.5) * 1.02;
      const speed = (3.5 + Math.random() * 4.5) * scale;
      const up = (3.4 + Math.random() * 3.6) * scale;

      db.mesh.position.set(
        normX * 0.18 * scale,
        0.35 * scale,
        normZ * 0.18 * scale
      );
      db.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      db.mesh.scale.setScalar(scale * 0.92);
      db.vel.set(Math.cos(theta) * speed, up, Math.sin(theta) * speed);
      db.angVel.set(
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16
      );

      if (db.isWheel) {
        db.mat.color.setHex(0x171615);
      } else {
        const chosenColor = scrapColors[armorScrapIdx % scrapColors.length];
        armorScrapIdx += 1;
        db.mat.color.setHex(chosenColor);
      }
      db.mat.emissive.setHex(fireMidColor);
      db.mat.emissiveIntensity = 1.15;
    }

    this.onShake((isPlayerArenaWave ? 0.65 : 0.15) * scale);
    return fx;
  }

  update(dt) {
    let activeCount = 0;

    for (let i = 0; i < this.pool.length; i += 1) {
      const fx = this.pool[i];
      if (!fx.active) continue;

      fx.age += dt;
      if (fx.age >= fx.duration) {
        fx.active = false;
        fx.group.visible = false;
        continue;
      }

      activeCount += 1;
      const t = fx.age / fx.duration;

      // 1. Core flash
      const coreDur = fx.isPlayerArenaWave ? 0.22 : 0.12;
      const coreT = Math.min(1, fx.age / coreDur);
      fx.coreMesh.scale.setScalar((0.18 + coreT * (fx.isPlayerArenaWave ? 4.2 : 1.35)) * fx.scale);
      fx.coreMat.opacity = Math.max(0, (1 - coreT * coreT) * (fx.isPlayerArenaWave ? 1.0 : 0.85));

      // 2A & 2B. Player Arena Volumetric Wave
      if (fx.isPlayerArenaWave) {
        const domeT = Math.min(1, fx.age / 1.25);
        const easeDome = 1 - Math.pow(1 - domeT, 3);
        const targetDomeRadius = fx.arenaRadius / 0.65;
        const domeXZ = 0.25 * fx.scale + easeDome * targetDomeRadius;
        const domeY = 0.25 * fx.scale + Math.sin(domeT * Math.PI * 0.85) * (fx.arenaRadius * 0.42);
        fx.domeMesh.scale.set(domeXZ, domeY, domeXZ);
        fx.domeMat.uniforms.uProgress.value = domeT;
        fx.domeMat.uniforms.uOpacity.value = Math.max(0, Math.pow(1 - domeT, 1.15));

        const machT = Math.min(1, fx.age / 1.35);
        const easeMach = 1 - Math.pow(1 - machT, 3);
        const targetMachScale = (fx.arenaRadius * 2.0) / 1.5;
        fx.machMesh.scale.setScalar(0.25 * fx.scale + easeMach * targetMachScale);
        fx.machMat.opacity = Math.max(0, Math.pow(1 - machT, 1.25) * 0.96);
      }

      // 2C. Ground dust skirt
      const dustDur = fx.isPlayerArenaWave ? 1.55 : 0.55;
      const dustT = Math.min(1, fx.age / dustDur);
      const dustEase = 1 - Math.pow(1 - dustT, 2.4);
      for (let j = 0; j < fx.dustSkirt.length; j += 1) {
        const ds = fx.dustSkirt[j];
        if (!ds.sprite.visible) continue;
        const dist = (0.2 + dustEase * ds.radialSpeed * 0.55) * fx.scale;
        ds.sprite.position.set(
          Math.cos(ds.angle) * dist,
          (0.1 + dustEase * (fx.isPlayerArenaWave ? 0.55 : 0.26)) * fx.scale,
          Math.sin(ds.angle) * dist
        );
        ds.sprite.scale.setScalar(ds.baseScale * (0.45 + dustEase * 1.35));
        ds.mat.rotation += ds.rotSpeed * dt;
        ds.mat.opacity = Math.max(0, (1 - dustT) * (fx.isPlayerArenaWave ? 0.82 : 0.34));
      }

      // 3. Ground scorch smear
      const scorchFade = t > 0.45 ? Math.max(0, 1 - (t - 0.45) / 0.55) : 1;
      fx.scorchMat.opacity = scorchFade * (fx.isPlayerArenaWave ? 0.85 : 0.5);

      // 4. Light
      if (fx.light) {
        const flicker = 0.85 + Math.sin(fx.age * 55) * 0.15;
        const lightPeak = fx.isPlayerArenaWave ? 32 : 9;
        const lightDur = fx.isPlayerArenaWave ? 0.65 : 0.26;
        fx.light.intensity = Math.max(0, lightPeak * fx.scale * Math.pow(1 - Math.min(1, fx.age / lightDur), 2) * flicker);
      }

      // 5. Focused fireballs
      const fireDur = fx.isPlayerArenaWave ? (0.72 * Math.sqrt(fx.scale)) : (0.35 * Math.sqrt(fx.scale));
      const fireLife = Math.min(1, fx.age / fireDur);
      for (let j = 0; j < fx.fireballs.length; j += 1) {
        const fb = fx.fireballs[j];
        fb.vel.multiplyScalar(Math.max(0, 1 - dt * 4.4));
        fb.vel.y += (fx.isPlayerArenaWave ? 1.4 : 0.75) * dt * fx.scale;
        fb.sprite.position.addScaledVector(fb.vel, dt);

        const grow = 0.32 + Math.sin(fireLife * Math.PI * 0.75) * (fx.isPlayerArenaWave ? 1.25 : 0.85);
        fb.sprite.scale.setScalar(fb.baseScale * grow);
        fb.mat.rotation += fb.rotSpeed * dt;
        fb.mat.opacity = Math.max(0, (1 - fireLife * fireLife) * (fx.isPlayerArenaWave ? 0.92 : 0.75));
      }

      // 6. Lightweight translucent smoke wisps
      const smokeStart = fx.isPlayerArenaWave ? 0.08 : 0.04;
      const smokeT = Math.max(0, (fx.age - smokeStart) / (fx.duration - smokeStart));
      const maxSmokeOpacity = fx.isPlayerArenaWave ? 0.68 : 0.32;
      for (let j = 0; j < fx.smokes.length; j += 1) {
        const sm = fx.smokes[j];
        sm.vel.multiplyScalar(Math.max(0, 1 - dt * 2.8));
        sm.vel.y += (fx.isPlayerArenaWave ? 1.1 : 0.65) * dt * fx.scale;
        sm.sprite.position.addScaledVector(sm.vel, dt);

        const scaleCurve = 0.35 + Math.pow(smokeT, 0.6) * (fx.isPlayerArenaWave ? 1.75 : 1.12);
        sm.sprite.scale.setScalar(sm.baseScale * scaleCurve);
        sm.mat.rotation += sm.rotSpeed * dt;

        const fadeIn = Math.min(1, smokeT * 6);
        const fadeOut = smokeT > 0.35 ? Math.max(0, 1 - (smokeT - 0.35) / 0.65) : 1;
        sm.mat.opacity = fadeIn * fadeOut * maxSmokeOpacity;
      }

      // 7. Sparks
      const sparkLife = Math.min(1, fx.age / (fx.isPlayerArenaWave ? 0.85 : 0.56));
      for (let j = 0; j < fx.sparks.length; j += 1) {
        const sp = fx.sparks[j];
        sp.vel.y -= 16.5 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);

        if (sp.mesh.position.y < 0.02) {
          sp.mesh.position.y = 0.02;
          sp.vel.y *= -0.45;
          sp.vel.x *= 0.75;
          sp.vel.z *= 0.75;
        }

        this.lookVec.copy(sp.mesh.position).add(sp.vel);
        sp.mesh.lookAt(this.lookVec);
        sp.mat.opacity = Math.max(0, 1 - sparkLife);
      }

      // 8. Color-matched tumbling scrap debris
      for (let j = 0; j < fx.debris.length; j += 1) {
        const db = fx.debris[j];
        if (!db.mesh.visible) continue;

        db.vel.y -= 15.0 * dt;
        db.mesh.position.addScaledVector(db.vel, dt);
        db.mesh.rotation.x += db.angVel.x * dt;
        db.mesh.rotation.y += db.angVel.y * dt;
        db.mesh.rotation.z += db.angVel.z * dt;

        const floorY = db.isWheel ? 0.16 * fx.scale : 0.04 * fx.scale;
        if (db.mesh.position.y < floorY) {
          db.mesh.position.y = floorY;
          db.vel.y *= -0.42;
          db.vel.x *= 0.72;
          db.vel.z *= 0.72;
          db.angVel.multiplyScalar(0.68);
        }

        // Cool emissive glow quickly so the enemy's actual paint colors pop clearly
        db.mat.emissiveIntensity = Math.max(0, 1.15 * (1 - t * 3.5));
      }
    }

    return activeCount;
  }

  dispose() {
    for (const fx of this.pool) {
      this.scene.remove(fx.group);
      fx.coreMat.dispose();
      fx.domeMat.dispose();
      fx.machMat.dispose();
      fx.scorchMat.dispose();
      for (const ds of fx.dustSkirt) ds.mat.dispose();
      for (const fb of fx.fireballs) fb.mat.dispose();
      for (const sm of fx.smokes) sm.mat.dispose();
      for (const sp of fx.sparks) sp.mat.dispose();
      for (const db of fx.debris) db.mat.dispose();
    }
    this.pool = [];

    this.coreGeo.dispose();
    this.domeGeo.dispose();
    this.machGeo.dispose();
    this.scorchGeo.dispose();
    this.sparkGeo.dispose();
    this.scrapGeo.dispose();
    this.wheelScrapGeo.dispose();

    this.fireTex.dispose();
    this.smokeTex.dispose();
    this.scorchTex.dispose();
    this.machWaveTex.dispose();
  }
}