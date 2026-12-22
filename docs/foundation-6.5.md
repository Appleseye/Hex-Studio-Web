# Hex Studio 6.5 · Studio and manufacturing

## Adaptive Voronoi

**Browse layouts** offers **Voronoi** and **Adaptive Voronoi** side by side. Each keeps its own draft. Choose Ridge, Basin or Dunes, then add or erase tiles anywhere on the grid. In Adaptive Voronoi, the points start scattered across the drawing area with a minimum distance between neighbors. Panning and zooming keep existing cell outlines fixed. The studio limit is 2,048 placed tiles. Above 256 tiles, the studio uses a simplified underside to keep editing responsive. **Fit** frames your drawing.

Both layouts use **Seed spacing**, **Mean edge length** and **Randomize cells**. Adaptive strength controls how closely the cells cluster on steep terrain. Changing the height pattern keeps the spacing map. Randomize moves the cells and keeps their manual density settings.

Under **Shape**, move **Regularity** left for a looser scatter or right for more even spacing. At 100% the cells still vary. Your tile count and custom heights stay fixed. As the outlines move, the terrain heights and available connections can change. Check **Underside** after adjusting the slider.

On every grid, **Wide draw** fills the target cell and its edge neighbors. It preserves existing tiles and their custom heights. **Wide erase** covers the same area.

In Adaptive Voronoi, open **Density** beside the drawing tools in **Draw** or **Split**. Choose **Denser** for smaller cells or **Less dense** for larger ones. Start with **Fine** to target one point, or **Broad** for a wide wash. The highlighted points show where the stroke will land. Use **[** and **]** to resize, or hold **Alt** to reverse direction. One stroke applies its strength once, even if you double back. Lift and paint again to apply another 1 or 3 steps.

The first three steps above and below automatic spacing retain the original scatter. Above +3, each new level generates more points locally, up to +15. A small patch may need another pass before a tile splits or merges. The detail map holds up to 8,192 extra points including painted background. A stroke that exceeds a limit tries fewer steps before stopping.

**Ridge**, **Basin** and **Dunes** start with editable brush marks. Compare the fine crest, curved rim and bands with their unpainted outlines using **Clear all density** and **Undo**.

For 3D printing, **Shape → Keep room for joints** is on by default. Reduce width or edge length on a connected design to find its limit at the current slider snap. Denser tries smaller steps and sections of a stroke when a full pass would lose a connection. For tight fits, the planner can change the assembly order and omit redundant joints to keep a full socket on the receiving tile. Tab reach and clearances stay fixed. The two sides of a seam share a working depth based on the available height. A loose-key set uses a single depth throughout.

The limit checks wall space and connections. Underside numbers can shift or shrink while staying upright. The guide marks tiles with no room for an ID in red on their plate maps. Empty areas, later edits, bed fit and actual printer calibration still need review. Switch off the limit for free exploration. Export always checks the finished design.

**Clear area** or a right drag restores automatic spacing locally in one pass. **Clear all** removes every density mark. **Undo** beside the brush size reverses the last stroke or clear. Use the main Undo and Redo controls for the full edit history. **Done** returns to the previous tool.

For 3D prints, select a fit warning in the viewer to jump to the affected setting. A short shared edge can stay empty when the tiles already connect through other neighbors. When a missing joint separates touching tiles into groups, the warning points to the tile size. Above 256 tiles the simplified underside still highlights fitted built-in tabs in gold. It omits detailed sockets and IDs.

Changing density can shift the outline and tile numbering. Each stroke projects the drawing from the same starting footprint until you draw, erase, randomize or edit heights. A divided cell passes its custom height to its new tiles. The editor rejects a merge of conflicting custom heights and edits over the tile limit. Inspect the underside and export checks before making parts.

### Earlier designs and the comparison

Saved 08–08b designs keep their original mirrored boundaries. Reviews 08c and 08d retain their staggered points. For the new scatter and Regularity slider, choose a fresh adaptive study or **Blank**.

**Underside** shows built-in print tabs in gold. Hide the highlights to see the original material. For loose keys, hide the installed keys to see their pockets. These controls only affect the preview. **Build → Butterfly joints** offers **Auto**, **Built-in tabs only** and **Separate keys only**.

Choose **Compare Voronoi spacing** in the quick guide from any layout. In the local review, the version label also opens the comparison. Orbit either model, look straight down with **Top**, or choose **Joints** to inspect the print connections. Both sides use the same bounded terrain with 100 tiles. Uniform shows the adaptive field at zero strength.

The dashed section follows a slice through one peak. The white curve shows the source terrain. Each flat step shows the height assigned to the corresponding tile. The error figure uses the entire area of the square. It measures the root mean square difference between the terrain and the flat tops before beveling. Try a smaller footprint to see where dense cells leave too little room for joints or underside numbers. Connectivity is a geometric check. A physical test is still needed to assess fit.

**Edit in Studio** opens a new design. The saved file keeps the positions and sampled heights of all 100 cells, including erased cells. Drawing on a vacant cell restores its original profile. Switch back to the Terrain pattern to use sampled heights again. The regular Voronoi studies retain their repeating grid.

## Review 07 · Design history

Click the **Open** folder on the home screen or press **Ctrl/Cmd + O** to see local versions first. **Browse files** opens the system file picker. Canceling the picker returns to the same list.

Click **Save** or press **Ctrl/Cmd + S**. Save a numbered version, then change the pattern, finish or a tile height. Each new version stays with that sculpture through renames. Opening an old version keeps any unmatched edits as a recovery draft. **Undo** goes back immediately. After a reload you can still find that draft under **Save**. Saving a recovered draft gives it the next version number.

To switch projects, use the sculpture menu in **Version history**. Selecting a new study, importing a file or starting a blank creates an independent project, even when the name matches another one. The latest draft for each layout is still available by switching layouts.

Versions, recovery drafts and preview surfaces live in this browser. Clearing site data removes them. **Download design** saves the current editable design as a portable file. Local version numbers and preview surfaces stay out of that file and out of manufacturing revision numbers.

## Review 06 · From a board to three hexagons

[Open the walnut example](https://appleseye.github.io/Hex-Studio-Web/?assembly=walnut) or find it under Help. The example reads your display units. Close it to return to your own design. To edit the example, download **Example design** under **Guide, patterns & jigs** and open the file in the studio.

1. **Stock and Size** show the board, the strip and one selected wall. The stock marks refer to the original datum. The blank turns where required to put the outside face up and the rim at the bottom. Compare either side of a cut without changing the viewing angle.
2. **Slot and Miters** show which walls take a slot, the slot depth from the open rim and the end angles off square. A blue jig has its own downloadable STL. The selected wall's guide and Letter pattern page numbers follow the current layout. **Make cap** opens the corresponding regular hex cap in its own player. Closing it returns to the wall.
3. **Dry fit** shows the wall ring, compatible printed corner shoes and the matching cap. In the example, changing the tile changes the band position on the same shoes. Compare the face-down cap marks to the matching wall tops, then seat the cap.
4. **Join** isolates two mating walls and their assigned key. Check the section at the slot center, then see both complete tiles. **Follow** switches to the other wall of this joint.
5. **Assemble** uses the same placement order as the guide. Gold marks the tile or keys added at each step. In the finished view, choose **Back** to find the original key.

This first example covers open-back saw panels with rim slots. The timeline follows one wall at a time. Changing the wall starts again on the original board. Plain walls finish at the cap check. On slotted walls, designs with 3–12 tiles include the full placement sequence. Larger designs stop at the pair to limit memory use. **Preview assembly** still covers the full design. The walnut finish helps distinguish the layout marks from the stock.

Each wall is checked against its production solid after cutting. The views show part geometry at each operation. They do not simulate tool motion, clamp clearance, glue or holding strength. Web thickness is illustrative and buckles are omitted. Check setup and fit on scrap.

## Review 05 · Repeatable hex corners

In **Preview build process → Corners**, check the gauge on the trimmed rectangle. The first two cuts reference a square end. The last two seat against a finished slope. **Replay turn** repeats the change of orientation. The local link ending in `#corners` starts at stop A.

The finished tip span is W. Measure along the sled fence from the finished edge of the kerf to the point where the stop meets the fence. The square stop is 3W/4 away. The angled stop is W/2 away. Its bearing face follows the completed slope, 60° to the fence. At both stops the reference line runs from the quarter mark to the midpoint of the end. Rounded values are for identification. Transfer from the full-size layout when setting a stop.

The mint edges mark contact on the fence and stop. The blue gauge is a removable layout check and uses the same STL as the jig kit. The sled and stops are schematic. The tests check registration on the actual intermediate solids and clearance during the illustrated turns. They cannot verify your saw, workholding or guard clearance.

## Review 04b · Shop marks

For saw-cut panels with a regular hexagon, **Preview build process** follows the first hexagonal cap. The **Stock** chapter shows the full layout on walnut. Select another board or sheet to check the other blanks. The stock layout uses the guide’s key strips, which stay intact until the key operation. Choose **Shop marks** to hide the temporary IDs.

With a mitered cap, scrub to the end of **Finish**. Read the side numbers on the wall tops and the matching back bevels, then choose **Seat cap**. The cap is face down in the comparison, so its numbering runs in the opposite direction. The marks also appear on mitered panels under **Preview assembly → Explode tile**. Only the optional recessed tile number changes the manufactured cap.

## Review 04a · Export review

**Export to real life** opens a centered review from any tab. Escape closes the current preview first, then the review. **Edit shape** and **Edit build** return to the corresponding controls. If a build check fails, the first correction links to the relevant setting. Fresh sessions start in inches. Saved preferences and explicitly metric review examples still work.

Panel kits can offer a single alternative height increment. Try it in Shape and use **Undo** to compare. The estimate counts the actual finished heights, including individual overrides. It does not predict the number of unique wall cuts or boards saved.

The comparison tries the Shape presets from smallest to largest. It requires at least four initial heights, at least two remaining, a reduction of at least 20%, and a maximum height change within one eighth of the design range. It checks fit and blank placement again. These limits only filter suggestions.

Use `node build.js --review --local --revision=04a` for a lettered follow-up. The output cannot overwrite an earlier file. Open a local review with `#export` to start in the review window once.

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

Use Node 24 and the locked pnpm dependencies. For routine changes run `pnpm test` first, then `pnpm studio` to refresh the local copy. These commands use one esbuild processor and a single V8 background worker. They skip Chromium, CAD generation and large test cases.

The full Pages workflow runs four suites in parallel on separate GitHub machines. The mobile job includes offline launch and CNC export checks. The desktop job supplies the site artifact. Publication requires all jobs to pass. To reproduce an issue locally, run only the relevant command at a time.

- `node test.js` runs the existing geometry, packing, drawing, jig and export checks.
- `node regression.js` compares 60 cases and seven actual kits with the V6 baseline at commit 23524ec. The CNC kits include the tooling page and V-engraved geometry. The print kits include the deeper connectors and rounded flanges. It checks file paths, STL and DXF data, tables and PDF page counts. It does not compare PDF appearance or STEP bytes. Keep the local snapshot independent of operating system and browser CI until checked on Linux.
- `node foundation.test.js` checks saving, validation, source mapping, assembly order, component IDs and transferable geometry.
- `node build.js` then `node browser.test.js` exercises the bundled app with mouse and emulated touch. Windows uses installed Chrome. On Linux install Chromium with `pnpm exec playwright install --with-deps chromium`.
- `node build.js --review --local` writes a numbered standalone HTML file. Optionally set `HEX_REVIEW_DIR`, `HEX_REVIEW_DESIGN` and `HEX_REVIEW_UNITS` (in or mm). Pass the resulting path to `node browser.test.js` to check the actual file.

## Review 04 · First workpiece

Choose **Panel construction → Saw** with a regular hexagon, then **Export to real life → Preview build process**. The local link ending in `#cap` opens the preview once. Use the chapter buttons, scrubber, arrow keys or Play. Compare the stock just before each cut with the retained piece and remaining offcut. The orange band shows material removed by the kerf.

The **Layout** chapter includes the actual printable marker. Lift it to check both registration lips. Transfer the six points and use the short slots for optional pencil marks. The dashes button changes the marks shown on the wood. Both methods use one STL. Print lips up at 100% and check the corner spacing on scrap. Remove the marker before cutting. If the bed is too small, use the matching full-size paper pattern.

`cap-process.js` follows the first regular hex cap by part ID, board, strip and blank coordinates. `cad.js` splits the retained stock at each plane, accounts for kerf perpendicular to the cut and checks the final profile against the unnumbered CAD solid. The last frames use the production mesh including any recess. `cap-marker.js` supplies the guide dimensions to the preview, printable aids and PDF.

The offcut moves out for inspection. The preview does not validate a machine setup, insertion path or clamping force.
