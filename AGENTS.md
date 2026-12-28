# Agent Guidelines

## Roadmap Tracking
- After completing and verifying any task from `ROADMAP.md`, mark its checkbox `[x]` in `ROADMAP.md` and report what was tested on PC and mobile before moving to the next item.

## Pooling Requirements
- Always apply object pooling anywhere objects are repeatedly created and destroyed during gameplay, including meshes, rigs, particles, projectiles, effects, enemies, pickups, and audio resources when pooling is applicable.
- Reuse pooled objects and reset all mutable state when acquiring and releasing them; never allocate and add a new runtime object per frame or per frequent event.
- Prefer the existing `src/core/pool.js` utility and project pool patterns. Replacing one pool primitive with another repeatedly changing object is also permitted only when all rigs/models remain reusable and are not recreated during ordinary gameplay.
- Dispose geometries and materials only when the pool or subsystem is disposed, not while returned objects are expected to remain reusable.
