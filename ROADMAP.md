# DriftLock Development Roadmap

Step-by-step development roadmap for the mobile-first top-down twin-stick drift arena shooter.

### Phase 1: Object Pooling & Performance Foundation (`src/core/pool.js`, `src/config/tuning.js`)
- [x] Build a generic, zero-allocation object pool (`acquire()`, `release()`, `releaseAll()`, `forEachActive()`) in `src/core/pool.js`.
- [x] Migrate bullets (`src/buggy/weapons.js`) and skid/dust effects (`src/fx/particles.js`) onto the object pool so zero `new THREE.Mesh()` calls occur during gameplay.
- [x] Centralize pool capacities and baseline combat parameters in `src/config/tuning.js`.

### Phase 2: Core Enemy Waves & Survival Loop (`src/world/enemies.js`, `src/core/gameState.js`)
- [x] Remove legacy prototype target barrels and their hit-detection from `src/world/arena.js` and `src/buggy/weapons.js` to clear the arena for live enemy waves.
- [x] Implement telegraphed spawn markers (1-second floor warning rings) before enemies materialize.
- [x] Add Enemy Type 1 — **Chasers** (fast swarmers steering directly toward the buggy).
- [x] Add Enemy Type 2 — **Flankers** (predictive interceptors aiming ahead of buggy velocity).
- [x] Add Enemy Type 3 — **Bruisers** (slow, high-HP armored units that force circle-strafing).
- [x] Add wave progression logic (escalating spawn pacing, enemy mix, and wave counter on HUD).
- [x] Implement player hull/shield health, brief hit-flash invulnerability frames, Game Over state, and instant mobile tap-to-restart flow in `src/core/gameState.js`.

### Phase 3: Arcade Risk/Reward & Combat Flow (`src/core/gameState.js`, `src/buggy/weapons.js`)
- [x] Add expiring, short-radius magnetic glowing yellow **Scrap Cells** dropped by defeated enemies that directly increment the score multiplier on pickup (with multiplier penalty/reset on player damage), alongside optional front-bumper ramming against low-HP swarmers.

### Phase 4: Tactile Game Feel & Procedural Audio (`src/fx/particles.js`, `src/fx/audio.js`)
- [x] Add pooled hit-sparks, enemy death bursts, enemy white hit-flash feedback, and micro camera shake.
- [x] Build zero-asset Web Audio synthesis in `src/fx/audio.js` (turret fire, slip-angle-modulated tire screech, hit ticks, and explosions) unlocked safely on first mobile touch.

### Phase 5: Temporary Power-Up Pickups (`src/buggy/weapons.js`, `src/core/gameState.js`)
- [x] Implement timed weapon & utility pickups with clear HUD timer bars: **Overdrive** (rapid quad fire), **Side Sponsons** (45° split fire), **Rear-Guard** (reverse fire), **Swarm Pods** (homing missiles), **Proximity Mines** (trail bombs dropped behind the buggy), **Scrap Vacuum** (wide gem magnet radius), and **Barrier** (temporary invincibility shield).

### Phase 6: Visual Polish & Art Pass (`src/buggy/buggyMesh.js`, `src/world/arena.js`, `src/fx/particles.js`, `public/`)
- [ ] Replace primitive box geometries with sculpted low-poly `.glb` models or upgraded beveled procedural meshes for the buggy, turret, and enemies.
- [ ] Upgrade square dust particles to soft alpha-blended smoke sprites and connect skid marks into smooth ribbon trails.
- [ ] Add textured arena floor materials, rim lighting, and selective bloom post-processing while maintaining 60fps on mobile.
