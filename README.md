# Projection

Local projection-mapping app: `/control.html` on the Mac screen, `/stage.html` fullscreen on the projector.

```bash
npm install
npm run dev   # http://127.0.0.1:5173
```

1. Open http://127.0.0.1:5173 in **Chrome** (control).
2. Click **Open stage window**. Chrome asks for window-management permission so it can place the window on the projector. Otherwise drag the window there yourself.
3. Click the stage window (or press `F`) to go fullscreen.
4. Drag the corner handles in the control preview while you watch the wall. Fine-tune with the arrow keys.

Layout is saved in `localStorage`. The stage also works on its own and shows the last saved layout.

## Presets
The **Presets** panel saves the whole setup: every surface with its corners, effect, image/video, fit and sliders. Presets are written to `presets/<name>.json` in the project, so they work in any browser. Load one to restore it, use **Save** on a row to overwrite it, and click **✕** twice to delete. The name of the loaded preset turns yellow with "• unsaved" once you change something.

Images and videos from the `media/` folder work everywhere. A file you picked or dropped is stored only in that browser, so if a preset uses one and you load it in another browser, you'll need to pick the file again.

## Effects gallery
The strip under the preview shows every effect with a live thumbnail. Click one to apply it to the selected surface, ⇧-click to apply it to all surfaces, or use 🎲 to give every surface a random effect. Each surface has **Speed**, **Hue** and **Brightness** sliders; double-click a slider to reset it.

- GPU shaders (`src/scenes/shaders.ts`): plasma, neon tunnel, aurora, kaleidoscope, liquid metal, synthwave, cells, water caustics, fire, sonar rings, op-art moiré, neon truchet, color wash
- Canvas (`src/scenes/canvasfx.ts`): hyperspace, code rain, wireframe terrain, pixel life, neon edge chase

To add a shader effect, add one `shaderScene(id, name, glsl)` entry that defines `void mainImage(out vec3 col, vec2 fc)`. The helpers `uRes`, `uTime`, `pal()`, `noise()` and `fbm()` are already available (see `src/gl.ts`).

## Images & video
Set a surface's scene to **Image** or **Video**, then:
- put image files (`.png` / `.jpg` / `.webp` / `.gif` / `.svg`) or video files (`.mp4` / `.webm` / `.mov`) in `media/`. They show up in the Image or Video list and are kept across reloads, or
- click **Choose file…**, or drop an image or video onto the preview (the scene switches automatically). This lasts until the control page reloads.

Fit can be stretch, cover or contain. **Sound on stage** plays audio from the projector window after you click it once. **Restart** rewinds all clips together.

## Layout
- `src/homography.ts`: square→quad / quad→quad homographies, CSS `matrix3d`, inverse (for the camera step later)
- `src/state.ts`: shared state, `BroadcastChannel` messages, persistence
- `src/renderer.ts`: one warped canvas per surface (used by both stage and preview)
- `src/media.ts`: video sources (`media/` folder + files picked this session), one `<video>` per clip
- `src/scenes/`: scene registry. Add a file that exports a `Scene` with `draw({ctx,w,h,t,surface,color})`, then register it in `index.ts`
- `src/control.ts`, `src/stage.ts`: the two windows
