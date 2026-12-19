# Hex Studio 6.5 · Assembly V2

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

Use Node 24 and the locked pnpm dependencies. Run serially.

- `node test.js` runs the existing geometry, packing, drawing, jig and export checks.
- `node regression.js` compares 60 cases and seven actual kits with the V6 baseline at commit 23524ec. The two CNC kits carry updated expectations for the tooling page and V-engraved geometry. It checks file paths, STL and DXF data, tables and PDF page counts. It does not compare PDF appearance or STEP bytes. Keep the local snapshot independent of operating system and browser CI until checked on Linux.
- `node foundation.test.js` checks saving, validation, source mapping, assembly order, component IDs and transferable geometry.
- `node build.js` then `node browser.test.js` exercises the bundled app with mouse and emulated touch. Windows uses installed Chrome. On Linux install Chromium with `pnpm exec playwright install --with-deps chromium`.
- `node build.js --review --local` writes a numbered standalone HTML file. Optionally set `HEX_REVIEW_DIR`, `HEX_REVIEW_DESIGN` and `HEX_REVIEW_UNITS` (in or mm). Pass the resulting path to `node browser.test.js` to check the actual file.

## Review 04 · First workpiece

Choose **Panel construction → Saw** with a regular hexagon, then **Export to real life → Preview build process**. The local link ending in `#cap` opens the preview once. Use the chapter buttons, scrubber, arrow keys or Play. Compare the stock just before each cut with the retained piece and remaining offcut. The orange band shows material removed by the kerf.

The **Layout** chapter includes the actual printable marker. Lift it to check both registration lips. Transfer the six points and use the short slots for optional pencil marks. The dashes button changes the marks shown on the wood. Both methods use one STL. Print lips up at 100% and check the corner spacing on scrap. Remove the marker before cutting. If the bed is too small, use the matching full-size paper pattern.

`cap-process.js` follows the first regular hex cap by part ID, board, strip and blank coordinates. `cad.js` splits the retained stock at each plane, accounts for kerf perpendicular to the cut and checks the final profile against the unnumbered CAD solid. The last frames use the production mesh including any recess. `cap-marker.js` supplies the guide dimensions to the preview, printable aids and PDF.

The offcut moves out for inspection. The preview does not validate a machine setup, insertion path or clamping force.
