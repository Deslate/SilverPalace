# Silver Palace · Celestial Filigree Realm

![Silver Palace — Real-Time Three.js Render](assets/cover_silver_palace.webp)

*Actual real-time Three.js render captured directly from this project.*

A pure-frontend, 100% procedural Three.js silver-filigree Chinese palace realm floating above a volumetric sea of clouds—explorable on both desktop and portrait mobile.

## Story & Motivation

The idea behind this project is simple: during a visit to the Silver Filigree Architecture (*Yinsi Gujian*) at Wansui Mountain Martial Arts City in Kaifeng, I was struck by the atmosphere of openwork silver-filigree Chinese architecture, mirror walls, and drifting mist, and wanted to bring that impression to life as an interactive 3D world you can walk and fly through.

Along the way, it also turned into a hands-on Three.js engineering exploration for this aesthetic—covering procedural filigree geometry and anti-aliased lattice shaders, large-scale coplanar planar reflections, hardware-depth volumetric clouds, batching, and frame-time / VRAM tuning. In an era where AI makes it easy to recreate similar scenes with completely different code, I am sharing this project and its engineering notes primarily for learning and discussion—hoping it gives anyone vibe coding their own dream scene a practical reference so AI does not have to reinvent wheels or rediscover rendering optimizations from scratch.

## Acknowledgments

Sincere thanks to the architects, designers, and builders behind the Silver Filigree Architecture at Wansui Mountain Martial Arts City in Kaifeng—whose openwork silver structures and mirrored spaces sparked this project ([on-site report via Jimu News / Huanqiu](https://hqtime.huanqiu.com/article/4PXT9qisYwS)). Public reporting available here does not list individual designer or studio credits; this acknowledgment is dedicated to everyone who envisioned and crafted those structures.

## Visual Inspirations

The images below capture the primary mood and architectural details referenced while building the scene (compressed to high-efficiency WebP with all EXIF/GPS metadata stripped):

| Concept Reference — Atmosphere & Composition | Tiered Openwork Silver Eaves |
| :---: | :---: |
| ![Concept reference](insperations/concept_celestial_palace.webp) | ![Tiered openwork silver eaves](insperations/ref_wire_eaves.webp) |

| Octagonal Dragon Caisson | Dougong Brackets & Bells | Openwork Tile-Ends & Ridge Beasts | Balustrades & Mirror Wall |
| :---: | :---: | :---: | :---: |
| ![Octagonal dragon caisson](insperations/ref_dragon_caisson.webp) | ![Dougong brackets and bells](insperations/ref_dougong_bracket.webp) | ![Openwork tile-ends and ridge beasts](insperations/ref_roof_finials.webp) | ![Silver balustrades and mirror wall](insperations/ref_mirror_balustrade.webp) |

> **Notice**: The concept artwork and reference photos in `insperations/` are included **solely for visual inspiration display**. They are not used as 3D runtime textures or assets, remain the property of their respective creators/photographers, and are **excluded** from the project's MIT code license.

## Three.js Engineering Highlights

If you are building a large stylized WebGL2 world with Three.js + AI, these modules may serve as useful starting references:

- **100% Procedural Pipeline (`src/architecture/`, `src/materials/`, `src/world/`)**: Every architectural archetype, openwork filigree normal/roughness/alpha map, silver Float32 HDR sky IBL, and walkable collision deck is generated in code with zero external model or texture packs.
- **Batching & Memory Discipline (`src/geometry/GeometryCollector.js`, `src/main.js`)**: Indexed streaming geometry collection, district-level `InstancedMesh` / `BatchedMesh` frustum culling, and boot-time GPU upload followed by CPU `TypedArray` release keep draw calls and transient JS heap low.
- **Coplanar-Merged Planar Reflections (`src/rendering/PlanarMirrorSystem.js`)**: Hundreds of mirror walls and pools merge into shared coplanar slots with homography caching and per-frame synchronous primary ground reflections.
- **Zero-Copy Fused Post-Processing & Volumetric Clouds (`src/rendering/PostPipeline.js`, `src/rendering/VolumetricCloudPass.js`)**: Combines hardware-depth-clipped 3D volumetric clouds, CSS-scaled GTAO, TAA, and half-res bloom while minimizing full-screen FBO bandwidth.
- **Cross-Device First-Person Navigation (`src/controls/ExplorerController.js`)**: Desktop Pointer Lock free-look, zero-roll grounded walking gait with Shift ocean-current glide, debounced double-Space flight toggle, and simultaneous dual-touch mobile controls (virtual joystick + outside-ring look).

Detailed historical iteration logs and benchmark tables are preserved in [`README_zh.md`](./README_zh.md) and [`VALIDATION_zh.md`](./VALIDATION_zh.md).

## Local Setup & Controls

```bash
npm ci
npm run dev      # Dev server (http://127.0.0.1:5318/)
npm run build    # Production build to dist/
npm run preview  # Local preview of dist/
```

- **Desktop (Mouse & Keyboard)**: Click the canvas (or press `L`) to capture Pointer Lock and move the mouse freely without holding a button (`ESC` releases the cursor for UI controls). Use `WASD` / Arrow keys to walk, hold `Shift` for ocean-current glide, double-tap `Space` (or press `F`) to toggle Free Flight (hold `Space` or `E` to ascend, `Q` / `C` to descend), `G` to toggle Ultra / Standard lighting, `V` to hide/restore UI, `R` for nearest safe ground, and `?` for the controls guide.
- **Mobile Portrait (Dual Touch)**: Use the bottom-center virtual joystick for 360° movement and drag anywhere outside the ring to rotate the view—both fingers work simultaneously. Use **Places** for landmarks, **Menu** for Tour / Mist / Lighting / UI, and **About** for the project overview and inspiration gallery.

## Open Sharing & Licensing

Original project code is released under the **MIT License** (see [`LICENSE`](./LICENSE)) to encourage learning, discussion, and remixing. Third-party open-source dependencies and visual inspiration image rights are documented separately in [`LICENSES.md`](./LICENSES.md).
