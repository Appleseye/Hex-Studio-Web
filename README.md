**V6 local preview** — Run `node build.js --offline` with the sibling V6 folder present to create a standalone HTML file. The public site remains on V5.

# Hex Studio for the web

**[Open the designer](https://appleseye.github.io/Hex-Studio-Web/)**

Draw a shape on a hex grid, sculpt the tile heights and turn the result into a 3D-printable kit. Three.js shows the sculpture from any angle. Flip it over to inspect the numbered recesses and butterfly sockets.

![Vortex sculpture render](site/vortex.jpg)

## Try it

1. Choose Vortex, Caldera or Drift. Switch to **Split** to draw and orbit side by side. Drag with Raise or Lower to change heights by 6 mm. Click a tile in 3D for an exact value.
2. Change **Hex width** to resize the tiles. Keys stay the same size. **Edge & finish** controls bevels, grooves, numbering and preview colors.
3. **Save** downloads a v5-compatible design. **Open** reads a local design. The last workspace also stays in this browser. Opening a study replaces that workspace, so save a copy first.
4. Use **Export** for an STL kit with assembly maps, an editable design and a tile list. No desktop installation is needed to create STLs.

| Caldera | Drift |
| --- | --- |
| ![Caldera render](site/caldera.jpg) | ![Drift render](site/drift.jpg) |

## Printing

Print tiles individually, face down as supplied. Each shared edge needs one butterfly key. Test two neighboring tiles and a key before printing the full sculpture. Check dimensions in your slicer. The new browser-generated parts have been tested digitally only.

The browser uses Manifold for solid geometry. During editing a simplified preview keeps the controls responsive. Detailed meshes load after the interaction. The browser uses segmented digits for recessed numbers. Preview colors depend on your screen and do not specify filament.

## Development

Use Node.js 24 and pnpm 11.25.0. Run `pnpm install --frozen-lockfile --ignore-scripts`, `node test.js` and `node build.js`. Serve the generated dist directory over HTTP. The 3D view requires WebGL 2 and export uses WebAssembly. Each push to main tests and deploys the static build through GitHub Actions. Dependency notices are included in the [build](https://appleseye.github.io/Hex-Studio-Web/licenses.txt).
