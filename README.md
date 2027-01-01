# SWAT Clear

**Realistic 3D tactical SWAT room-clearing shooter** built with Three.js.

You and your AI teammates clear buildings room by room. Buy better weapons, attachments, grenades, flashbangs and gear between missions.

> Currently in **Phase 1 – Foundation**

## Live Demo
Once deployed: [https://lochlannulk-ui.github.io/swat-clear/](https://lochlannulk-ui.github.io/swat-clear/)

## Controls (Phase 1)
| Key | Action |
|-----|--------|
| `W A S D` | Move |
| `Shift` | Sprint |
| Mouse | Look |
| Left Click | Shoot |
| `R` | Reload |
| `Esc` | Unlock mouse |

## Tech Stack
- **Three.js** – 3D rendering
- **Vite** + **TypeScript**
- **PointerLockControls** – FPS camera
- GitHub Pages hosting

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Roadmap

### Phase 1 – Foundation (current)
- [x] Project setup + Vite + TypeScript
- [x] FPS controller
- [x] Simple multi-room test environment
- [x] Shooting + hit detection
- [x] Basic HUD (ammo, health, crosshair)
- [x] Dummy targets

### Phase 2 – Core Gameplay
- [ ] Proper weapon models + recoil + muzzle flash
- [ ] Door breaching system
- [ ] Enemy AI (cover, peeking, flanking)
- [ ] Friendly SWAT AI bots
- [ ] Flashbangs & grenades
- [ ] Health / armor system

### Phase 3 – Progression
- [ ] Between-mission hub
- [ ] Shop (weapons, attachments, grenades, flashbangs, armor)
- [ ] Loadout system
- [ ] Mission selection

### Phase 4 – Polish & Content
- [ ] Better environments & lighting
- [ ] Sound design
- [ ] More maps / procedural generation
- [ ] Optional multiplayer

## License
MIT
