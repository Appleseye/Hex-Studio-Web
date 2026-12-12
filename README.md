# Hex Studio for the web

**[Open the designer](https://appleseye.github.io/Hex-Studio-Web/)**

Choose from 11 uniform tilings or a Voronoi grid, draw a shape, sculpt the tile heights and turn the result into a 3D-printable kit. Three.js shows the sculpture from any angle. Flip it over to inspect the numbered recesses and butterfly sockets.

![Vortex sculpture render](site/vortex.jpg)

## Try it

1. Use **Browse layouts** to pick a tiling and choose a study or start blank. Desktop **Split** puts drawing and 3D side by side. Drag with Select to edit several heights together.
2. Adjust the size under **Shape** to resize the tiles. Keys stay the same size. **Edge & finish** controls bevels, numbering and preview colors.
3. **Save** downloads an editable design. **Open** reads V5 and V6 files. V5 grooves are removed when opened. The last workspace also stays in this browser. Opening a study replaces that workspace, so save a copy first.
4. Use **Export** for an STL kit with assembly maps, an editable design and a tile list. No desktop installation is needed to create STLs.

| Caldera | Drift |
| --- | --- |
| ![Caldera render](site/caldera.jpg) | ![Drift render](site/drift.jpg) |

## Printing

Print tiles individually, face down as supplied. Use the key count in PRINT.txt. Voronoi skips seams without room for connectors. Test two neighboring tiles and a key before printing the full sculpture. Check dimensions in your slicer. The new browser-generated parts have been tested digitally only.

The browser uses Manifold for solid geometry. During editing a simplified preview keeps the controls responsive. Detailed meshes load after the interaction. The browser uses segmented digits for recessed numbers. Preview colors depend on your screen and do not specify filament.

## Development

Use Node.js 24 and pnpm 11.25.0. Run `pnpm install --frozen-lockfile --ignore-scripts`, `node test.js` and `node build.js`. Serve the generated dist directory over HTTP. The 3D view requires WebGL 2 and export uses WebAssembly. Each push to main tests and deploys the static build through GitHub Actions. Dependency notices are included in the [build](https://appleseye.github.io/Hex-Studio-Web/licenses.txt).
