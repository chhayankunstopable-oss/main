# Temple Run 3D (Playable Prototype)

A browser-based endless runner inspired by Temple Run, implemented with Three.js.

## Recent improvements (bugs + visuals)

- Fixed runtime content spawning bug by introducing a forward-only `spawnCursor`, preventing duplicate chunk spawns and runaway object growth.
- Added explicit path cleanup API to properly dispose generated segment meshes on reset/restart.
- Improved segment geometry handling to avoid clone/dispose pitfalls for wall meshes.
- Added richer visual atmosphere:
  - gradient sky dome shader,
  - floating jungle particles/fireflies,
  - temple gate torches with emissive flames + point lights,
  - added vine details on generated path props.

## Gameplay features

- Difficulty scales during the run (speed and obstacle density increase).
- Powerups:
  - **Shield**: absorbs one obstacle impact.
  - **Boost**: temporary speed burst and larger gap from the beast.
- Combo scoring rewards fast consecutive coin pickups.
- Persistent **Best Score** is stored in `localStorage`.
- Pause/Resume support (`P` or the HUD button).
- Touch/swipe support for mobile controls.

## Controls

- `A / D` or `← / →` — move lanes
- `Space / W / ↑` — jump
- `S / ↓` — slide
- `P` — pause/resume
- Mobile: swipe left/right/up/down

## Run locally

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`.

## Structure

- `index.html`: HUD, overlays, and startup script.
- `src/game/TemplePathGenerator.js`: path streaming, cleanup, and lane coordinate sampling.
- `src/game/RunContentSystem.js`: obstacle/coin/powerup spawning, culling, and collection.
- `src/game/PlayerFoundation.js`: player controls, locomotion, speed profile, touch input.
- `src/game/GameBase.js`: game loop, scoring, difficulty scaling, powers, chase logic, pause/reset, visual atmosphere.
- `src/main.js`: entrypoint.
