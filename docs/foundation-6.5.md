# Hex Studio 6.5 · First local review

## A quick check in the studio

Open the numbered review in Chrome. The first run can start from a supplied example. Saved review drafts take priority on subsequent visits. The review has its own storage keys.

1. Open **Export to real life → Preview assembly**. Start the assembly or drag the slider. The stage count includes individual tile placements and batches of keys. The guide groups those placements into steps.
2. During a panel tile stage, choose **Explode tile**. Tap a wall or cap to see its part ID and source board or sheet. Saw-cut parts also have strip numbers. Turn the model over or advance to a key stage to inspect the underside.
3. Change the grain direction and compare the board IDs with the updated guide. Grain changes cutting layouts. Stain, lighting and sheen leave the physical parts alone.
4. Turn bevels on with a full cap, switch to a miter, save and reopen. Switching back to a compatible method restores the bevel preference.

## How a design reaches a finished kit

| Question | Owner |
| --- | --- |
| What did the designer choose? | `editor.js` records undo and redo. `settings.js` defines which build choices carry between studies. `storage.js` handles drafts and revision numbers. |
| What fits? | `model.js` resolves tile shapes, heights and adjacency. `checks.js` reports fit, layout and placement problems to the editor and worker. |
| What needs to be made? | `parts.js` assigns IDs to physical components and tracks each keyed seam. A tab is part of its tile. It never creates a loose key. |
| Where does each part come from? | `sheets.js` adds rough stock allowance and `plates.js` packs prints. `process.js` matches locations to instance IDs. Interchangeable print keys are assigned in plate order. |
| Which parts go together? | `assembly.js` determines placement order. `process.js` supplies the same steps and seams to the guide and the viewer and checks for missing or repeated parts. |
| What gets rendered? | `assembly-meshes.js` builds the physical parts on demand with the CAD kernel. `player.js` and the studio share navigation, shading and grain mapping. Closing the viewer releases its graphics resources. |
| What goes in the download? | `folders.js` supplies the review description, path rules and required file checks. `worker.js` builds and packages the selected outputs. |

## Checks before promoting a review

Use Node 24 and the locked pnpm dependencies. Run serially.

- `node test.js` runs the existing geometry, packing, drawing, jig and export checks.
- `node regression.js` compares 60 cases and seven actual kits with the V6 baseline at commit 23524ec. It checks file paths, STL and DXF data, tables and PDF page counts. It does not compare PDF appearance or STEP bytes. Keep the local snapshot independent of operating system and browser CI until checked on Linux.
- `node foundation.test.js` checks saving, validation, source mapping, assembly order, component IDs and transferable geometry.
- `node build.js` then `node browser.test.js` exercises the bundled app with mouse and emulated touch. Windows uses installed Chrome. On Linux install Chromium with `pnpm exec playwright install --with-deps chromium`.
- `node build.js --review --local` writes a numbered standalone HTML file. Optionally set `HEX_REVIEW_DIR`, `HEX_REVIEW_DESIGN` and `HEX_REVIEW_UNITS` (in or mm). Pass the resulting path to `node browser.test.js` to check the actual file.

## Next step

Use each part's ID and board position to link a blank to its finished component. Model intermediate cutting operations and their reference faces before animating them. The viewer currently shows assembly states. Exploded offsets are for inspection. They do not prove an insertion path, tool clearance, joint strength or a machining sequence. The PDF still owns the cutting illustrations, and some shape-specific drawing logic remains in the guide.
