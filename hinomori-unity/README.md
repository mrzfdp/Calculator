# Hinomori — Original Samurai Action Vertical Slice (Unity / Android)

An **original, non-commercial, self-contained vertical slice** of a third-person
samurai action game for Android, built in **Unity 2022 LTS + URP**. It is inspired
by the combat feel and minimal UI philosophy of samurai action games, but it is an
**original IP** — no copyrighted assets, names, characters, story, audio, logos,
fonts, or exact content from Ghost of Tsushima, Sony, or Sucker Punch are used.

> **Original prototype inspired by samurai action games. Not affiliated with or endorsed by Sony or Sucker Punch.**

---

## ⚠️ Legal Disclaimer

This project is an **unofficial, non-commercial, original-inspired prototype**.
It is **not affiliated with, endorsed by, or connected to** Sony Interactive
Entertainment, Sucker Punch Productions, or the *Ghost of Tsushima* franchise.

All art, code, audio, names, and story in this project are **original or
placeholder** and created specifically for this prototype. Do **not** use any
Ghost of Tsushima assets, names, characters, story, audio, logos, fonts, or exact
content. This is a technical/gameplay demo only.

---

## Tech Stack

| Area | Choice |
|---|---|
| Engine | Unity 2022 LTS (or newer) |
| Render Pipeline | Universal Render Pipeline (URP) |
| Input | Input System (touch) + optional gamepad |
| Build | IL2CPP, ARM64, ASTC texture compression |
| Target | 60 FPS mid-range Android, 30 FPS low-end |

## Folder Structure

```
hinomori-unity/
├── Assets/
│   └── Scripts/
│       ├── Core/
│       │   ├── Enums.cs              # shared enums (stance, states, hit type)
│       │   ├── PlayerCombat.cs       # light/heavy/block/parry/dodge + state machine
│       │   ├── PlayerStance.cs       # 4-stance system + effectiveness
│       │   ├── PlayerStamina.cs      # stamina resource
│       │   ├── PlayerHealth.cs       # health + respawn
│       │   ├── ParrySystem.cs        # parry timing window + i-frames
│       │   └── StaggerSystem.cs      # player stagger tracker
│       ├── ScriptableObjects/
│       │   ├── StanceDefinition.cs   # stance data
│       │   └── EnemyArchetype.cs     # enemy archetype data
│       ├── Enemy/
│       │   ├── EnemyHealth.cs        # enemy health
│       │   ├── EnemyStagger.cs       # enemy stagger tracker
│       │   ├── EnemyAttackHit.cs     # incoming attack for parry resolution
│       │   └── EnemyAI.cs            # chase / telegraph / attack / block / stagger
│       ├── Input/
│       │   └── TouchControls.cs      # customizable virtual stick + buttons
│       ├── Environment/
│       │   └── GrassWindController.cs # wind + player-reactive grass (GPU instancing)
│       ├── Systems/
│       │   ├── SaveSystem.cs         # JSON checkpoint saves
│       │   ├── PerformanceSettings.cs# quality levels + thermal throttle
│       │   └── ObjectPool.cs         # generic pooling for enemies/particles/projectiles
│       └── UI/
│           └── MinimalHUD.cs         # health/stamina/stance HUD
└── Packages/
    └── manifest.json                 # URP, Input System, Addressables, ASTC
```

## Setup

1. Install **Unity Hub** and add **Unity 2022 LTS** (or newer) with the
   **Android** module.
2. Install the **Android SDK** (Unity Hub will prompt / download the required
   components).
3. Open this `hinomori-unity` folder as a Unity project.
4. Unity will restore packages (URP, Input System) from the manifest.
5. Create a URP asset and assign it in **Project Settings → Graphics**.
6. Create a scene, set up a **Directional Light** (baked/real-time hybrid),
   a ground plane, and a **Player** GameObject with the required components.

## Player GameObject Setup

Attach these components to the player:
- `PlayerCombat` (references: PlayerStamina, PlayerStance, ParrySystem, weaponHitOrigin)
- `PlayerStamina`
- `PlayerStance` (assign 4 `StanceDefinition` assets)
- `PlayerHealth`
- `ParrySystem`
- `StaggerSystem`
- Tag the object **Player**.

## Scene Setup

- Add a `GrassWindController` and populate `grassBlades` with your grass instances.
- Add `EnemyAI` / `EnemyHealth` / `EnemyStagger` to enemy prefabs and assign an
  `EnemyArchetype` asset.
- Add a `SaveSystem` with `Checkpoint[]` entries.
- Add a `PerformanceSettings` to apply quality at boot.
- Add a `TouchControls` and wire the buttons + stick.

## Build (APK)

1. **File → Build Settings** → switch platform to **Android**.
2. Ensure **ARM64** target and **IL2CPP** backend.
3. **Player Settings → Other Settings**: set **Texture Compression** to **ASTC**.
4. Pick a quality level in-game (Low / Medium / High) — persisted via PlayerPrefs.
5. Click **Build and Run**. The output APK is at
   `<project>/Build/Hinomori.apk`.

## Controls

| Action | Touch | Gamepad |
|---|---|---|
| Move | Left virtual stick | Left stick / D-pad |
| Light attack | Light button | X / Square |
| Heavy attack | Heavy button | Y / Triangle |
| Block / Parry | Block button (tap = parry, hold = block) | B / Circle |
| Dodge | Dodge button | A / X |
| Stance | Stance button (cycle) | L1 / LB |

## Performance Notes

- Object pooling for enemies, particles, projectiles (see `ObjectPool`).
- GPU instancing enabled on grass materials (`enableInstancing = true`).
- Prefer baked lighting + blob shadows; keep real-time shadow distance modest.
- `PerformanceSettings` caps frame rate per quality level and applies a
  thermal-aware soft cap on Android.
- Profile with **Unity Profiler** and **Android GPU Inspector**; document
  build size and memory for your target device.

## Test Checklist (Acceptance)

- [ ] Runs on mid-range Android at stable 60 FPS in the duel arena.
- [ ] Player can light-attack, heavy-attack, block, parry, dodge, switch stances.
- [ ] 3 enemy archetypes (swordsman, spearman, brute) can be defeated.
- [ ] Parry timing window gives clear visual/audio feedback.
- [ ] Stance system grants effectiveness against matching enemy types.
- [ ] Grass reacts to wind and player movement.
- [ ] Touch controls are usable and customizable; layout persists.
- [ ] Checkpoint save/load works.
- [ ] No copyrighted Ghost of Tsushima content is present.
- [ ] README includes this legal disclaimer.

## Deliverables Status

- ✅ Unity project structure & assembly layout
- ✅ Core combat scripts (light/heavy/block/parry/dodge/stamina/stagger)
- ✅ Enemy AI scripts (3 archetypes via ScriptableObjects)
- ✅ Stance system (4 stances + effectiveness)
- ✅ Touch controls (customizable)
- ✅ Grass/wind system (GPU-instanced)
- ✅ Minimal HUD
- ✅ Save system (JSON checkpoints)
- ✅ Performance settings (quality levels + thermal throttle)
- ✅ README with setup, build, and legal disclaimer
- ✅ Acceptance test checklist

> This is a **vertical slice / prototype**. It is intentionally scoped to a small
> explorable area and a duel arena, not a full open-world AAA game.
