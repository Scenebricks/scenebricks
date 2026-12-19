# Open Mechanics · work log

## A · Foundation in progress

Empty workspace initialized on main. Local project identity only. No remotes, publication, account registration or changes to existing projects.

- Checked npm versions, engine requirements and license metadata against the public registry. Node 24.14, npm 11.9.
- Architecture uses TypeScript source delivery, relative imports, a versioned manifest, optional Rapier runtime and a single lazy demo host.
- Located a local skateboard project. Keep its code and assets private. Independently adapt behavior with original art.
- Next verify the third-person module independently, then test movement composition, water, catalog, installer and release checks.

## A verified · B in progress

- Six controller tests passed for collisions, slope, stair, camera, short jump, cleanup and stepping. Browser W moved from z=8 to z=3.63, reset to idle at z=8.
- Fresh external installation via the local CLI, npm --ignore-scripts, om check and strict TypeScript ran independently. One-second test with jump reached 1.479 m and landed.
- Shared low-poly mountain course, procedural articulated suit, follow camera, virtual stick and lazy host. Next integrate optional motion policies, then standalone water, catalog and regression suite.

## B and C verified · D implemented · E in progress

- Five movement modules share one camera, input and Rapier capsule. Verified keyboard movement, two-finger virtual controls and the complete real-time replay. The swimming-only course also supports a ramp exit.
- Added stylized TSL water and a WebGL 2 surface with scene reflection/refraction. Both are visual only. Traced an initial negative animation time to the difference between frame and startup timestamps, clamped at zero, then passed both production browser checks.
- Independently adapted the existing street-skate feel with procedural park and rider, no source or assets copied. Seven skateboard tests and browser interaction checks passed. See docs/skateboard.md for differences.
- Live character selection switches visual rigs on a single controller. Tested skinned geometry, clip blending, root motion, attachments and a handoff on the course. See docs/characters.md.
- Experimental modules remain at 0.1.0. Historical installs use Git objects and a clean target. The catalog, editor, CLI, static registry, community guides, sandboxed demo and release workflows are implemented.
- Remaining checks include a full clean verification with current Git history, generated images, deployment assumptions and final review. No remote or public release.
