# Hex Studio V7

**[Open Hex Studio ↗](https://appleseye.github.io/Hex-Studio-Web/)** · [Try a design](#try-a-design) · [Make a physical piece](#make-a-physical-piece) · [Workshop guide](docs/workshop.md) · [Run locally](#run-locally)

Draw a pattern of tiles, turn it into a 3D relief and watch the shadows change as you shape it. Hex Studio runs in your browser. Play with color and light, save a design or take it to the workshop with numbered parts and assembly drawings.

V7 focuses on faster photo editing, smoother navigation and more reliable workshop files. Existing designs and browser histories still open. [See the review and test notes](docs/v7.md).

[![Vortex in Hex Studio with a stained oak preview and linked hex width and side length controls](docs/vortex.jpg)](https://appleseye.github.io/Hex-Studio-Web/)

*Vortex in oak with a Honey stain. Each hex has a 2-inch side. The 36 tiles form a relief about 22 × 24¼ inches across.*

## Design a polyhedron

Open **[Quills](https://appleseye.github.io/Hex-Studio-Web/?polyhedra=quills)** to shape one pointed piece and watch all 30 copies change together. Use **Assemble** to see how the last piece fits on the hidden frame. For flat panels, **[start with an outline](https://appleseye.github.io/Hex-Studio-Web/?polyhedra=piece)** and see which shells it can make. [Follow the polyhedra guide](docs/polyhedra.md) to test a clip, compare bevels or prepare a kit.

## Follow a build in 3D

**[Try Assembly V2 · Three walnut hexagons](https://appleseye.github.io/Hex-Studio-Web/?assembly=walnut)** opens a separate example and leaves your current design in place. Play through the build or drag the timeline. In **Dry fit**, release the corner shoes, then flip between the matching bevel marks and the seated cap. **Join** cuts through a joint so you can see how the key straddles both walls. **Assemble** follows the placement order in the guide.

On your own open-back, saw-cut panels with automatic, flat or U-keys, choose **Export to real life → Assembly V2**. Pick a tile and side, or select a wall in **Preview assembly** and choose **Follow**. A plain wall skips the slot and key stages. The walkthrough includes matching pattern pages and printable jigs where available. [How the example works and what it checks](docs/foundation-6.5.md).

## Try a design

**From a picture** — Open **Shape → Import image**. Choose a JPG, PNG or WebP, set the crop and drag to position it. Select any of the 13 layouts and switch between **Crop** and **Tiles** before choosing **Create new relief**.

| Height source | What rises | When to use it |
| --- | --- | --- |
| Brightness | Lighter pixels | Height maps, drawings and high-contrast photos |
| Blend | Overall form, ridges and surface detail | Start here to tune a building or portrait at three scales. |
| Depth | Surfaces estimated to be closer to the camera | Start here for buildings. Crop around the façade to give the corners and recesses more room. Distance and shape are estimates from one view. |

**Depth** and **Blend** share one estimate. The first pass uses a smaller image to reduce memory use. Choose **Refine full photo depth** to run the higher-resolution pass. After zooming in or cropping, choose **Estimate depth for this crop** to analyze just that area. **Use full photo depth** restores the full view’s estimate. Moving the crop switches back to the aligned full photo map.

For landscapes seen at an angle, try **Level terrain** under **Depth** or **Blend**. It subtracts the overall slope of the estimated inverse depth before mapping heights. Compare the rim and floor in **Depth map** before switching to **Tiles**. This is an artistic estimate. Leveling can flatten a real hillside and cannot recover surveyed elevations.

Change the mix or toggle leveling later in **Shape**. Tile positions, painted density and custom heights stay in place. New estimates save both views so switching back needs no second model run. Existing designs keep their saved map. **Estimate terrain from saved crop** adds the leveled view to earlier V2 estimates. For older depth formats, choose **Update depth from saved crop** first. The last color crop stays in this tab. Otherwise the estimator uses the saved grayscale crop.

**Blend** starts with **Photo detail** at 175% for new photos. With the other controls at 100%, slide from pure depth at 0% through the old refined 1% Blend at 100% and up to 400%. Extra detail tapers near the height limits to preserve highlights and recesses. **Reset to 100%** restores the old 1% look. Existing blends retain their saved balance.

Adjust three scales independently during import or in **Shape**. **Form** adjusts broad depth, **Structure** brings out features like window recesses or cheekbones, and **Texture** emphasizes fine light variations such as masonry or hair. Each runs from 0% to 200%. Try backing off Texture if shadows or reflections look embossed. All four controls affect exported heights. High settings can flatten peaks and valleys against your height limits. Tile size, surface spacing and printer resolution can soften fine detail.

**Shape → Refine relief** is on for new pictures. Turn it off for a direct mix of brightness and depth. It also filters small spikes on curved faces. For a measured height map, use Brightness and turn refinement off if you need the original samples. Large previews may use fewer triangles than the STL.

**Isolate subject** is available while importing and later in **Shape**. The mint overlay marks the selection. It uses estimated depth, or brightness if depth is unavailable. **Pick** a different area, then **Add** or **Remove** with the brush. **Subject lift** shifts the selected heights by a percentage of the height range. **Background depth** starts at zero for a flat base. Set it to 100% to restore the surrounding relief.

**Sculpt depth** lets you raise, lower or restore local detail. Each pass applies once, even when you move slowly. Lift and paint again to build up the effect. With a selection, the brush stays inside it unless you turn that limit off. Switch between **Selection** and **Relief** to inspect the crop. **Apply edits** shows how your actual tiles capture those details. Height steps and custom tile heights still apply.

**Shape → Tile surface** offers three ways to turn a picture into a 3D print. New images start in **Sculpted** across all 13 layouts. Each tile gets its own tilt and curvature from its part of the image. **Continuous** follows a single surface across tile boundaries at 100% detail with bevels off. **Flat** uses one height per tile. Saved designs keep their original surface. Manual height overrides stay flat.

**Adaptive bevels** keep Sculpted tiles distinct even when printed together. Set a target width and maximum height. The app reduces the cut on small tiles and skips bevels too fine for the selected nozzle and layer height. Defaults are 0.4 mm and 0.2 mm. These settings guide the geometry. Check the sliced result before printing.

**Print in sections** fuses adjacent image tiles into hollow, bed-sized pieces. Choose it in **Import image** or **Build**. A 24 × 24 inch image can have 180 × 180 square tiles but print as nine sections on a 256 mm bed. Only the sections need keys. **Custom size** in the crop menu sets the proportions, while **Shape → Finished size** scales the whole outline without changing its heights. Whole tiles may leave one dimension slightly short.

**Build → Inspect underside** shows section outlines and gold key positions on the simplified back. **Export to real life** shows the numbered map, neighbors and estimated PLA. Red sections need attention. If a low face leaves too little roof over a pocket, use the suggested lift to raise the relief without flattening it. One-piece prints have no joining keys. Print open rims down and check the ribs, pockets and first layer in your slicer.

**Download joint test** includes two small samples of the seam with the thinnest planned socket wall, plus one key. The samples have flat tops. Use the same print settings as the sections. Hex Studio adjusts the angle and position of each key to leave material around both ends. An older export may have different sockets. Print mating sections from the same kit.

Turn on **Print subject only** under **Isolate subject** to leave out the background, including the backing beneath it. The checkerboard shows the mask in Relief. The tile preview shows the actual outline. Hex Studio keeps the largest edge-connected group of tiles with at least half their area selected. Gaps inside the outline stay open. Turn the option off to restore the background, even after saving and reopening the design.

For a permanent crop, choose **Shape → Trim to subject**. Preview which tiles will remain before committing. Trimming renumbers the tiles. Undo restores the original layout. Check joint clearance in Export before making the piece.

**Adaptive Voronoi** concentrates tiles along changes in brightness. In **Draw → Density**, turn on **Show image beneath grid** to trace detail. Paint more or fewer cells, then clear a patch to return to automatic spacing. The crop stays fixed through those edits. Leave some room below the 2,048 individual or 32,400 fused tile limit if you plan to add detail. To try another layout, choose **Import image → Reuse this design’s crop**. Each import starts a new design. Undo brings the previous one back.

The picture stays in your browser. Choosing **Depth**, **Blend** or automatic subject selection loads about 42 MB on first use to run [Depth Anything V2 Small](depth-assets/README.md) on your device. Brightness and manual painting work without it. A portable design or manufacturing kit includes the grayscale crop up to 384 pixels on its longest side, plus any depth map, selection and sculpting edits. Even after trimming, that crop includes the background. Keep that in mind when sharing files.

**From a study**

1. **Pick a starting point.** Open **Browse layouts**, choose **Voronoi**, then select **Atoll** to try the ring below. Each of the 13 layouts has three editable studies and a blank canvas.
2. **Draw the footprint.** On desktop, use **Split** to edit the grid and see the sculpture side by side. On a phone, switch between **Draw** and **3D view**. **Wide draw** and **Wide erase** include every tile sharing an edge with the one under the pointer.
3. **Shape the surface.** Try Ripple or Dunes, adjust the height bounds, then drag **Select** across a few tiles to give them a shared height. **Use pattern** returns those tiles to the generated surface.
4. **Try a finish.** Compare stained oak under warm light with brushed metal or a textured print surface. Colors, textures and lighting affect the preview only.
5. **Save your work.** Choose **Save → Save version** to keep a numbered version in this browser. Choose **Open** to revisit an earlier version. The studio keeps unsaved changes as a recovery draft. For a portable copy use **Save → Download design**, then **Open → Browse files** to open the `.hex.json` file on another device.

![Atoll in Split view with an editable numbered Voronoi grid on the left and its turquoise relief on the right](docs/atoll.jpg)

**Try it on Atoll** — Move **Irregularity** to zero to see the underlying square grid. Raise it and press **Randomize cells** to explore different seams while keeping the drawn footprint and height edits. Saving the design preserves the generated arrangement.

### Explore the layouts

![Gallery of 11 classical uniform tilings and Voronoi, with a diagram of each](docs/layouts.jpg)

The numbers under a tiling describe the polygons meeting at one corner. For example, **4 · 8 · 8** means a square and two octagons. Voronoi uses the space nearest each seed point, so its cells can have different numbers of sides.

Both **Voronoi** layouts let you draw freely, adjust seed spacing, and randomize cells. **Adaptive Voronoi** concentrates smaller cells on steeper terrain. Each layout remembers its own draft. In **Underside**, gold highlights show the projecting tabs or installed keys. The button there changes the preview. **Build → Butterfly joints** changes the printed parts.

In **Adaptive Voronoi → Draw**, open the mint **Density** button beside the drawing tools. Brush **Denser** along a ridge and **Less dense** over quieter areas. Lift and paint again to generate more points. **Fine** targets one spot. Use **1 step** for subtle changes or **3 steps** to block in detail. **Clear area** restores automatic spacing locally. **Undo** reverses a stroke or clear.

Try **Ridge** for a fine crest, **Basin** for a curved rim or **Dunes** for alternating bands. Each study has editable density strokes. Use **Clear all density** and **Undo** to compare the original spacing with the painted result.

For 3D prints, **Shape → Keep room for joints** stops shrinking a connected design when its walls or connections would no longer fit. Denser can still add detail elsewhere in a stroke. Turn off the limit to explore freely up to 2,048 tiles. Export still checks geometry and bed fit. Print a sample to verify actual clearances.

**Export to real life** shows a quick PLA estimate as soon as the plates are arranged. Expand **PLA** for grams and meters per plate. Choose **Refine from 3D models** for a more detailed estimate before downloading.

Underside IDs shift or shrink to fit, keeping the same reading direction in the assembled sculpture. If a recess would cut into a wall or socket, the guide highlights that tile in red on its plate map. Label it before lifting it off the bed.

<details>
<summary><strong>Navigation, measurements and shortcuts</strong></summary>

**Inspect scale** — The dimensions below the design name show assembled width, depth and height in your selected units. In **Background**, turn on the floor or either vertical grid. Fine lines are ½ inch or 10 mm apart, with a bold line every 3 inches or 60 mm.

Switch **mm / in** beside the assembled dimensions. Type a fraction like `2 1/2` or adjust metric or inch snapping in **Shape**.

**Navigate** — Slide two fingers to pan or pinch to zoom. In 3D, drag or hold Shift and slide two fingers to orbit. With a mouse, use the wheel to zoom and Shift-drag to pan. Choose Touchpad or Mouse in Help if automatic detection gets it wrong. On touchscreens, use two fingers to pan and pinch. Press **F** to fit, **Esc** to leave fullscreen and **Ctrl/Cmd + Z** to undo.

</details>

## Make a physical piece

For 3D printing, open **Export to real life → Find printer**. Search by model or choose **Custom bed**. The [printer library](https://github.com/Appleseye/Hex-Printer-Profiles) loads on demand. Hex Studio saves the selected dimensions and clearance with the design. Center the supplied layout as one object and verify the sliced paths, brims and purge lines before printing.

For CNC panels or solid stock, choose a **CNC machine** in Build. The Shark SD110 and SD120 presets use [Next Wave’s published travel](https://nextwavecnc.com/shark-cnc-comparison/). Switch to **Custom travel** to reserve room for your setup. Panel layouts use the smaller of the available stock and machine travel on each axis. Precut larger stock to the listed sizes. Solid stock checks individual part bounds. Verify cutter reach, clamps and clearances in CAM.

In **Export to real life**, choose **Preview assembly** to step through the build. For a saw-cut panel design with a regular hexagon, **Preview build process → Corners** shows how the first cap registers against each stop as the blank changes shape. Choose **Replay turn** to see the next orientation again. The sled is schematic. Check workholding and clearance on your own equipment.

Choose a method in **Build**, then select **Export to real life → Download build guide PDF**. Each kit includes the illustrated guide and an editable design. Extract the ZIP and open the **00 - Start here** PDF. Match the IDs to the assembly diagrams. See [how to open a saved design or import tables into Google Sheets](docs/workshop.md#opening-your-files).

For panels and solid stock, the guide illustrates [workholding and assembly supports](docs/workshop.md#workholding-and-assembly-supports). The **Pack** column tells you how much to raise each face-down tile so its back lines up with its neighbors. Panel kits can include a pair of printable stops to register the taped wall ring during dry fitting.

| Method | What you get |
| --- | --- |
| [3D print](docs/workshop.md#3d-printing) | Ready-to-slice plate STLs, maps and PLA estimates. Add individual STLs for reprints if needed. **Download test fit** gives you two short wall sections with the same separate key or built-in tab as your design. |
| [Solid stock](docs/workshop.md#solid-stock) | Manual kits pair full-size Letter templates with dimensioned drawings. CNC kits include STEP models, suggested cutters and quantities. Layered DXFs are optional. |
| [Panel construction](docs/workshop.md#panel-construction) | For saw cuts, use the blank layouts, cut lists and full-size patterns. CNC kits group the nested STEP models and matching DXFs by sheet in **01 - CNC**. Add drawings, templates and individual part files in export review if needed. |

Both CNC methods reuse a pointed edge cutter for V-engraved tile numbers when possible. The [CNC handoff](docs/workshop.md#cnc-handoff) explains how to trace the ID centerlines and read the angle and depth in the build guide.

For panel designs, enter the usable board dimensions in **Build**. In export review, choose **Inspect jigs in 3D** to see how the printable guides sit on the wood. **Include printable jigs** adds the available STLs and an offline viewer to the ZIP.

![Vortex viewed from underneath, with the U-keys visible across adjacent walls and the panel settings open](docs/panel.jpg)

*The same Vortex from below. All 84 U-keys share one profile. In Panel construction, switch to Underside to inspect the empty slots or pockets. Use the button there to show the matching keys. Teal marks flat keys and gold marks U-keys or pocket keys. This preview leaves the cut list unchanged.*

**Before you build**, test one joint with your actual material. Keys align adjacent tiles and have no load rating. Support each tile independently. Verify tooling, clearance and workholding in CAM before machining. Hex Studio leaves toolpaths to your CAM software.

[Explore a CNC panel kit in 3D](https://appleseye.github.io/Hex-Studio-Web/cnc/). Turn the board over, lift the cap and slide a key into its slots. Both sample guides come from the same exports as the models.

[Read the workshop guide](docs/workshop.md) for print setup, paper template calibration, joinery and [CNC handoff](docs/workshop.md#cnc-handoff).

## Run locally

Use Node.js 24 and pnpm 11.25.0. The 3D view needs WebGL 2. Solid generation uses WebAssembly.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
pnpm studio
```

`pnpm test` runs quick local checks for the app, saved designs, tile IDs and photo print layouts. `pnpm studio` builds the editor without regenerating the CNC demonstration or copying the video. Use `node build.js` for the full site.

Double-click `site/index.html` to open the local studio in a browser. Keep the `local/` folder together so CNC exports can load the STEP engine offline. For a single portable HTML file, use `node build.js --studio-only --offline my-studio.html` and choose a new output filename. Local and live designs have separate browser histories. Use Save to download a design and Open to move it between them.

To test the hosted version, serve `dist/` over HTTP. For example, with Python installed, run `python -m http.server 8000 --bind 127.0.0.1 --directory dist` and open [localhost:8000](http://localhost:8000).

The [Pages workflow](.github/workflows/pages.yml) runs manufacturing, design, desktop and mobile tests on separate GitHub runners. All four must pass before a push to `main` goes live. See [dependency notices](https://appleseye.github.io/Hex-Studio-Web/licenses.txt) or [report an issue](https://github.com/Appleseye/Hex-Studio-Web/issues).
