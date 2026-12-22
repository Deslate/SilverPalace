# Licenses & Asset Rights

This document clarifies the separate licensing boundaries for original project code, third-party open-source dependencies, and visual inspiration reference images.

1. **Original Project Code & In-Engine Cover Render (MIT License)**
   - Original source code, shaders, procedural geometry/texture generators, frontend UI (`src/`, `index.html`, `vite.config.mjs`, `scripts/`), and the self-rendered real-time Three.js cover screenshot (`assets/cover_silver_palace.webp`) are licensed under the **MIT License** (see [`LICENSE`](./LICENSE)).
   - All 3D architectural geometry, filigree/metal/stone textures, Float32 HDR sky IBL, volumetric clouds, and post-processing passes are generated procedurally in code with no third-party commercial 3D models or texture packs.

2. **Third-Party Open-Source Dependencies (Original Licenses Retained)**
   - **Three.js (`0.185.1`)**: MIT License — https://github.com/mrdoob/three.js/blob/dev/LICENSE
   - **Vite (`7.3.6`)**: MIT License — https://github.com/vitejs/vite/blob/main/LICENSE
   - Exact versions are locked in `package.json` and `package-lock.json`, and each dependency's original license file is preserved inside `node_modules/`. This project does not re-license third-party dependencies.

3. **Visual Inspiration Reference Images (`insperations/`, Display Only)**
   - The compressed WebP concept artwork and architectural reference photos in `insperations/` (with all EXIF/GPS metadata stripped) are included **solely for visual inspiration display** in `README.md` and the in-app **About** modal. They are not used as 3D runtime textures, materials, or skybox projections.
   - **These inspiration images are NOT covered by the MIT code license.** Rights remain with their respective creators and photographers; original source files are left untouched in their local directories.
   - Unclear-license third-party web images and photos containing bystanders, personal info, or commercial signage were intentionally excluded and never bundled or published.
