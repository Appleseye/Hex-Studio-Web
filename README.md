# Hex Studio · V6

**[Open Hex Studio ↗](https://appleseye.github.io/Hex-Studio-Web/)** · [Design your first piece](#design-your-first-piece) · [Choose a build](#choose-a-build) · [CNC handoff](#cnc-handoff) · [Run locally](#run-locally)

Design a tiled relief in your browser. Draw the outline, sculpt the heights and explore how light falls across the surface. When you want to build it, export numbered parts for a 3D printer, a CNC mill or a plywood project.

[![Vortex in Hex Studio with a stained oak preview and linked hex width and side length controls](docs/vortex.jpg)](https://appleseye.github.io/Hex-Studio-Web/)

*Vortex in stained oak. Each hex has a 2-inch side. The 36 tiles form a relief about 22 × 24¼ inches across.*

## Design your first piece

1. **Pick a starting point.** Open **Browse layouts**, choose **Voronoi**, then select **Atoll** to try the ring below. Each of the 12 layouts has three editable studies and a blank canvas.
2. **Draw the footprint.** On desktop, use **Split** to edit the grid and see the sculpture side by side. On a phone, switch between **Draw** and **3D view**. Draw adds tiles and Erase removes them.
3. **Shape the surface.** Try Ripple or Dunes, adjust the height bounds, then drag **Select** across a few tiles to give them a shared height. **Use pattern** returns those tiles to the generated surface.
4. **Finish the piece.** Set bevels in **Shape** and underside numbers in **Build**. In **Finish**, try a gradient to see how the heights flow, or a solid color to study shadows. In Finish, choose Matte, Smooth PEI, Textured PEI, Polished stone, Brushed metal or Chrome for gradients and solids. These surface effects stay in the browser session. Print lines approximate 0.2 mm layers on walls and bed contact on the finished face. They do not affect manufacturing files.
5. **Save a copy.** Download the editable `.hex.json` file before starting another study. Your browser remembers the last workspace. Other layout drafts last until you reload.

![Atoll in Split view with an editable numbered Voronoi grid on the left and its turquoise relief on the right](docs/atoll.jpg)

**Try it on Atoll** — Move **Irregularity** to zero to see the underlying square grid. Raise it and press **Randomize cells** to explore different seams while keeping the drawn footprint and height edits. Saving the design preserves the generated arrangement.

## Explore the layouts

![Gallery of 11 classical uniform tilings and Voronoi, with a diagram of each](docs/layouts.jpg)

The numbers under a tiling describe the polygons meeting at one corner. For example, **4 · 8 · 8** means a square and two octagons. Voronoi uses the space nearest each seed point, so its cells can have different numbers of sides.

**Inspect scale** — The dimensions below the design name show assembled width, depth and height in your selected units. In **Background**, turn on the floor or either vertical grid. Fine lines are 10 mm apart, with a bold line every 50 mm.

**Navigate** — Slide two fingers to pan or pinch to zoom. In 3D, drag or hold Shift and slide two fingers to orbit. With a mouse, use the wheel to zoom and Shift-drag to pan. Choose Touchpad or Mouse in Help if automatic detection gets it wrong. On touchscreens, use two fingers to pan and pinch. Press **F** to fit, **Esc** to leave fullscreen and **Ctrl/Cmd + Z** to undo.

## Choose a build

Open **Build** and select a manufacturing method. You can change the construction while keeping the same layout. Use **Export to real life** to review the fit checks and download a versioned ZIP.

| Build | Files for the workshop |
| --- | --- |
| 3D print | Arranged plates, individual face-down tile and key STLs, and a plate manifest |
| Solid stock · Manual | Dimensioned drawings, underside map, full-size Letter templates for blanks, pockets and keys, and a pattern index |
| Solid stock · CNC | STEP solids, layered DXF profiles and setup notes |
| Panel construction · Saw | Cut lists, numbered cap and wall drawings, sheet maps with kerf allowance and a workshop summary |
| Panel construction · CNC | Panel schedules plus multi-body STEP tiles, individual DXFs and nested sheet DXFs |

Every kit includes a PDF drawing set, an underside map, assembly notes and an editable design. The drawing set starts with the assembled sculpture. Wall detail pages show up to four unique outside faces, with matching template numbers, quantities, angles and slot instructions. Matching panel outlines share a cap drawing and a schedule that lists each tile’s wall height and connections.

![Vortex viewed from underneath, with the U-keys visible across adjacent walls and the panel settings open](docs/panel.jpg)

*The same Vortex from below. Turn off Bottom plate to reveal the open backs. Toggle Show installed U-keys to see the slots beneath them.*

> **Support each tile independently.** Keys align adjacent tiles. They have no load rating. Automatic key sizing checks geometric clearance only. Do not lift or suspend a sculpture by the keys.

### Print and assemble

![Underside of Arcade showing numbered octagons and squares with matching butterfly pockets along the seams](docs/underside.jpg)

*Arcade from below. Each pair of opposing pockets takes one butterfly key.*

Open **Export** and select the Bambu Lab A1, A1 mini or your custom rectangular build volume. The planner compares three layouts, prioritizing fewer plates and then lower combined stack heights. It reserves 6 mm at the edges and 4 mm between parts. Import each **02 - Print plates** STL once as one object at 100% scale. Slice by layer and check your printer profile, brims and purge lines. **03 - Individual parts** is for reprints. Disconnected groups and oversized parts block the kit download. Voronoi skips seams without room for both key supports.

Extract the ZIP and open **00 - Start here**. **01** holds the plans and assembly map. **02** contains print files, CAM geometry or panel cut lists. Both panel methods include **03 - Paper templates**, with CAM files in **04** for CNC panels. **90** holds the editable design and **99** holds optional references.

Print the template PDF on US Letter at **Actual size (100%)**. Verify both one-inch bars. Use the index to print one copy per pattern and the CSV to label every piece. For large parts, overlap matching crosses. Mark the finished edge, allow for kerf on the waste side and use the drawing set for miters and depth. Transfer IDs separately. Test a joint on scrap before repeating the cuts.

Exported parts carry the sculpture name and revision, for example `Pearl-v003-tile-008.stl`. Enable **Include extra reference files** to also get alternate formats, individual SVGs and reference models. The table shows suffixes across the available downloads.

| Inside the ZIP | How to use it |
| --- | --- |
| `Drawing set.pdf` | Open the complete A4 landscape set in a PDF reader. The assembly comes first. |
| `tile-001.stl`, `tile-002.stl`, … | Print each numbered tile once, face down as supplied. |
| `butterfly-key.stl` | Print the quantity in `PRINT.txt`. Included when the design has connections. |
| `front.svg` and `underside.svg` | Match tile numbers to the assembly from either side. |
| `tiles.csv` | Check heights, grid coordinates and connected neighbors. |
| `Drawing set.html` | Extract the ZIP first. Open the assembly and part sheets in a browser and print in landscape or save as PDF. |
| `parts.csv` | Find the sheet for each numbered STL. Repeated bodies share a sheet when the height, outline and pocket positions match after rotation. |
| `profiles/` | Use the 1:1 DXF layers as references in millimeters. Verify tooling and tolerances before machining. |
| `design.hex.json` | Reopen the design in Hex Studio. |

On shared sheets the ID target marks where to engrave one number per blank. Hold the part as shown in view 02 and rotate only the ID. Positive angles in the CSV are clockwise. If printing, use each tile STL once as supplied. The sheet quantity counts all copies together.

> **Test the fit first.** Slice the compact test plate before committing to a full set. Bring the walls flush together and press the key into the underside pockets. Check for cracks, sideways play and retention when turned over. The original hex joint was tested in PLA. The newer layouts have digital checks only. Export review does not certify strength or wall mounting.

## Build details

Choose the method in **Build**. The number and bevel settings carry across methods. The assembly map is common to all three.

- **3D print** uses an open shell and reinforced key seats. The printer bed limits apply here.
- **Solid stock** offers Manual and CNC cutting. Both keep the body solid. The pockets and optional marks are cut from the underside. The mass estimate uses uncut polygon prisms, excluding keys. The optional STL is a face-down reference mesh. DXFs use the assembled top view. Use BUILD.txt for setup notes. Verify workholding, cutter access, clearances and stock before cutting.
- **Panel construction** uses a 6 mm cap or a mitered cap matching the wall thickness, with an optional 9 mm base. Set actual side thickness before exporting. Studio and the assembly drawing show vertical miter joints and horizontal plate seams. The panel sheet shows the side ring with the cap removed and a side elevation. The cuts CSV gives finished sizes without kerf or glue allowance. Short edges may require thinner stock or a revised layout.

With extra reference files enabled, the root tile STL represents the bonded tile. For separate pieces, import the STLs in one tile's **components** folder together, keeping their shared origin. T01-S03 is tile 1, side 3. All pieces share the face-down orientation of the root STL. Seam lines represent contact surfaces and add no clearance.

Switch between **mm** and **in** beside the sculpture dimensions on any tab. Enter inches as decimals or fractions such as `2 1/2`. Saw drawings show exact fractions where available and mark approximate dimensions with ~ to the nearest 1/32 inch. Stock and joint callouts retain metric sizes where needed. Use the full-size template for fitting. Other drawings use fractions for exact 1/64-inch increments and decimals otherwise. In **Shape**, inch sliders snap to 1/16 inch by default. Select 1/8 inch or turn snapping off. Bevels use 1/64 inch when snapping is on. Typed measurements bypass the slider grid. A regular hex can be sized by one edge or across flats (edge × √3). Octagons and squares share one edge length. The remaining uniform tilings use the common edge directly. Voronoi shows the mean of all drawn tile sides, which varies with the selection of cells. The switch changes dimensional entries, drawing sets and dimensional CSV columns. DXFs, STLs, saved model coordinates and fabrication notes stay metric. Check actual stock thickness before cutting.

In **3D print → Export review**, choose **Download test fit** to print two cropped hex walls and a key on a single plate. Auto selects one 16.1, 20.1, 24.1, 28.1 or 32.1 mm key length across the kit, checking the shared edges and space for larger flanges. Depth stays 11.6 mm with 0.05 mm nominal side clearance. Choose Original deep for existing 16.1 mm sockets. These are alignment joints. Support the whole sculpture independently. The test pieces are separate from the full build. For replacement parts that match older 6.2 mm pockets, use the original ZIP.

For panels, choose **Shape → Height distribution → Increment** to lock the spacing between heights. A 2–4 inch range at 1/4 inch yields nine available heights. The last full step stays within the maximum. Individual height overrides remain fixed. Choose **Stepped** to set a level count instead and distribute levels evenly across the whole range.

For open-back U-key saw kits, start with **Wall blanks**. Cut rectangles from shortest to tallest. Each row splits the total into plain and slotted walls. Label them before routing. Measure slot centers from the left with the outside face toward you and the cap up. The wall cards and Letter templates follow the same height order.

For regular panels, cut caps and bases face up with **S01 along the bottom**. Mark that edge with tape. The schedule groups walls by height and joint pattern. Match the highlighted edge under each tile ID to place it on the assembly map. Voronoi keeps its numbered corners.

Panel export review and the workshop summary in the ZIP give piece counts, estimated mass, stock requirements and setup notes. Sheet counts use rectangular blanks grouped by thickness on 4 × 8 ft sheets with a user-set kerf or bit diameter. Saw layouts use strip cuts. CNC layouts reserve a bit diameter plus 5 mm at each edge and one diameter between blanks for shared straight passes. Keep walls in order to preserve face grain across consecutive sides. Vertical walls have their cap edge on the left. Mixed alternates direction by tile. Split runs are listed in the workshop summary. Under **Finish**, choose a wood, adjust stain strength and compare matte, satin or gloss under Studio, Warm or Raking light. Lights stay fixed as you orbit, so shadows remain on the same faces while reflections shift with your viewing angle. Preview species and stains are illustrative and do not change the reference density.

Each sheet has a map in the drawings. The combined placement CSV under sheet-layout lists all coordinates. Enable extra reference files to include the coordinate tables in the PDF too. CNC layouts also include a sheet DXF. Use the lower left as origin. The CNC sheet includes CUT_OUTSIDE profiles, rectangular wall and pad blanks, and applicable slots, bottom pockets and ID contours. Use either these nested positions or individual DXFs. Exclude overlapping REF layers. Plan tabs, clamping, tool compensation, slots and miters separately. Check supplier sizes, trim and defects separately.

For wood, select a Wall stock preset or enter the measured thickness directly below it (1–24 mm). In inches, enter fractions like `3/4` or `23/32`. New panel designs start at 12 mm. Panel and CNC width and height controls reach 600 mm. The full cap sits on the walls. The flush inset fits inside full-height walls. The 45° miter uses matching cap and wall stock with the outside edges long. Inset and miter use square exterior edges. Cap DXFs show the finished profiles.

Turning off **Bottom plate** selects a U-key cut from the same stock as the walls. Enter measured thickness. Auto uses a common router bit for saw kits or the selected sheet bit for CNC when it leaves 0.15 to 0.40 mm total clearance. Otherwise the slot is stock plus 0.2 mm. Select **Stock + 0.2 mm** to keep the previous fit. A 6 mm offcut fits a nominal 1/4 inch (6.35 mm) slot with 0.35 mm total clearance. Test a pair on scrap before routing the batch. Switch to Underside and toggle **Show installed U-keys** to inspect the through slots. Insert prongs toward the cap with the bridge flush at the rim. Glue prevents withdrawal. The profile, slot sizes and clearances appear on the U-key assembly sheet. Wall-face DXFs are outside views. Use the STEP parts and panel schedule for the miters. U-keys require no blocks. Short tiles reduce the prong length across the kit while keeping the bridge unchanged. The minimum clear height under the cap is 2.5 stock thicknesses plus 1 mm. All U-keys share one profile. Only unresolved conflicts get red markers. With true 1/4 inch stock, keep the offcuts full thickness and widen the slot symmetrically to 6.55 mm with a 1/4 inch bit. Alternatively, select separate 6 mm stock for the keys and Auto for a 1/4 inch slot. The opening still spans two full walls.

Straight keys are 16 × 8 × 6 mm glued strips with 0.1 mm clearance per side in square-ended seats. They align tiles during glue-up and rely on the bond for retention. Rounded butterflies remain available. For straight and butterfly keys, open walls 11 mm or thicker take pockets directly. Thinner walls get backing blocks at least 4 mm deep. Test the actual stock and adhesive on a joint first.

### CNC handoff

The first CNC export fetches the CAD engine (about 23 MB before compression). STEP generation runs locally. Each tile uses its own origin, top up. Open a panel tile as separate solids in place. The single key model is repeated as indicated in BUILD.txt. STEP uses planar faces and analytic circular arcs. The studio preview and optional STL approximate curves with chords.

Use **CUT_OUTSIDE** for profiles, **CUT_OUTSIDE_BLANK** for rectangular blanks, **SLOT_THROUGH** for wall slots, and **POCKET_BOTTOM** or **ENGRAVE_BOTTOM** for the indicated depth in millimeters. Keep ID islands. Plan views use assembled XY. When flipping around X, mirror Y for the underside setup. Wall faces are viewed from outside with the cap up. Ignore **REF** layers. For open-backed pocket joints, machine the rim after bonding supports. U-key slot corners and number recesses may require smaller tools or secondary finishing. Verify tooling, actual stock, setup and fit in CAM before fabrication.

Solid stock uses one project-wide key. Auto targets 38% of the smallest connected tile's flat dimension, stepping down to fit the available depth, other walls, neighboring pockets and ID area. This is a geometric heuristic. The two nominal size series are Hex Studio presets. New CNC projects default to the current unit family. Unit display changes preserve the selected geometry. Old solid designs retain the original 16 × 6.2 mm key until changed. Clearance stays 0.10 mm per side. Material controls gross mass only (wood 600, aluminum 2700, steel 7850 kg/m³). Keys are alignment features with no load rating.

STEP generation uses [Replicad](https://github.com/sgenoud/replicad) and [replicad-opencascadejs](https://www.npmjs.com/package/replicad-opencascadejs) under the licenses in the app credits. The separately loaded WASM can be replaced and the app rebuilt with the pinned dependencies.

The machining and panel exports are reference designs. They do not include machine code or certified tolerances.

## Opening older designs

V6 reads V5 design files and looks for the previous browser draft on first launch. Legacy vertical grooves are removed when opened. Keep the original file if you need that detail. V6 generates STL files directly in the browser with Manifold. OpenSCAD is no longer required or included in exports.

## Run locally

Use Node.js 24 and pnpm 11.25.0. The 3D view needs WebGL 2. Solid generation uses WebAssembly.

```sh
pnpm install --frozen-lockfile --ignore-scripts
node test.js
node build.js
```

Serve `dist/` over HTTP. For example, with Python installed, run `python -m http.server 8000 --bind 127.0.0.1 --directory dist` and open [localhost:8000](http://localhost:8000).

The [Pages workflow](.github/workflows/pages.yml) tests and publishes the build on pushes to `main`. See [dependency notices](https://appleseye.github.io/Hex-Studio-Web/licenses.txt) or [report an issue](https://github.com/Appleseye/Hex-Studio-Web/issues).
