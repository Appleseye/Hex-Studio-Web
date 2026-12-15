# Hex Studio workshop guide

[Open Hex Studio](https://appleseye.github.io/Hex-Studio-Web/) · [Back to the project](../README.md)

[Measurements](#measurements) · [Kit contents](#kit-contents) · [3D printing](#3d-printing) · [Solid stock](#solid-stock) · [Panel construction](#panel-construction) · [CNC handoff](#cnc-handoff)

Open **Build** and select a manufacturing method. You can change the construction while keeping the same layout. Use **Export to real life** to review the fit checks and download a versioned ZIP.

> **Support each tile independently.** Keys align adjacent tiles. They have no load rating. Automatic key sizing checks geometric clearance only. Do not lift or suspend a sculpture by the keys.

## Measurements

Switch between **mm** and **in** beside the sculpture dimensions on any tab. Enter inches as decimals or fractions such as `2 1/2`. In **Shape**, inch sliders snap to 1/16 inch by default. Select 1/8 inch or turn snapping off. Bevels use 1/64 inch when snapping is on.

For saw-cut panels, the inch guide, drawings and templates preserve exact fractions and mark approximate tape measurements with **~** to the nearest 1/16 inch. Leave extra stock at rounded marks. Use the full-size outlines or cut-list values for final sizing. Keys, slots and stock thickness use finer precision so their fit stays visible. Rounding only changes the printed labels.

Typed measurements bypass the slider grid. A regular hex can be sized by one edge or across flats (edge × √3). Octagons and squares share one edge length. The remaining uniform tilings use the common edge directly. Voronoi shows the mean of all drawn tile sides, which varies with the selection of cells.

The switch changes dimensional entries, drawing sets and dimensional CSV columns. DXFs, STLs, saved model coordinates and fabrication notes stay metric. Check actual stock thickness before cutting.

## Kit contents

Choose **Export to real life → Download build guide PDF** for a printable copy in the selected units. The same pages are in **01 - Plan and assemble → Build guide.pdf** in each full kit. For panels, match the blank quantities on each sheet to the pattern IDs on the following pages. Each unique part is shown before and after shaping. Use the full-size patterns and dimensioned drawings for fabrication.

Extract the ZIP and open **00 - Start here**. **01** holds the plans and assembly map. **02** contains print plates, manual solid-stock templates, CAM geometry or panel cut lists. Both panel methods include **03 - Paper templates**, with CAM files in **04** for CNC panels. **90** holds the editable design and **99** holds optional references.

Every kit includes a PDF drawing set, an underside map, assembly notes and an editable design. The drawing set starts with the assembled sculpture. Wall detail pages show up to four unique outside faces, with matching template numbers, quantities, angles and slot instructions. Matching panel outlines share a cap drawing and a schedule that lists each tile’s wall height and connections.

### Paper templates

Print the template PDF on US Letter at **Actual size (100%)**. Verify both calibration bars. Use the index to print one copy per pattern and the CSV to label every piece. For large parts, overlap matching crosses. Mark the finished edge, allow for kerf on the waste side and use the drawing set for miters and depth. Transfer IDs separately. Test a joint on scrap before repeating the cuts.

### File reference

Exported parts carry the sculpture name and revision, for example `Pearl-v003-tile-008.stl`. Enable **Include extra reference files** to also get alternate formats, individual SVGs and reference models. The table shows suffixes across the available downloads.

| Inside the ZIP | How to use it |
| --- | --- |
| `Build guide.pdf` | Follow the illustrated assembly sequence. Print landscape, scaled to fit your paper. |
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

## 3D printing

**3D print** uses an open shell and reinforced key seats. The printer bed limits apply here.

![Underside of Arcade showing numbered octagons and squares with matching butterfly pockets along the seams](underside.jpg)

*Arcade from below. Each pair of opposing pockets takes one butterfly key.*

### Miniatures

Choose **Shape → Make miniature** to reduce the footprint, heights, wavelength and bevels together. Undo restores the previous design. Drag individual sliders for more control. Hexagons go down to 28 mm across flats, Voronoi seed spacing to 24 mm and heights to 12 mm. The minimum varies with the tiling. Seed spacing controls the distance between unperturbed seeds. Individual Voronoi cells vary in size.

Compact prints use one 8.1 × 6 mm butterfly key, smaller flanges and smaller recessed IDs. The 2.4 mm face and wall thickness stay unchanged. Crowded Voronoi seams may have no key. Increase spacing or reduce irregularity if a group disconnects. Check the fit before printing a full set. These dimensions have been checked digitally only.

### Built-in butterfly tabs

For miniature tabletop prints, try **Shape → Make miniature**, then **Build → Built-in butterfly tabs**. The switch starts off and appears only when the design uses compact joints. Enlarging the design can switch it back to loose keys. A sloped tab grows from one wall while the opposite wall prints with a matching socket. The plate planner includes the projecting tabs. The tab and its socket use a different fit from the loose keys.

Print the two-wall test first and check the ramp in your slicer. Turn both pieces finished face up. Set the tabbed piece on a flat surface and lower the socket straight over the tab until both rims sit flat. The tab resists sideways separation but allows vertical removal. Keep the assembly supported.

Follow the **Build guide** in order. Each tile drops over all its installed neighbors. Remove tiles in reverse order. Editing the layout can change which tile owns a tab, so use the saved design from the same kit for reprints.

### Test one connection

Studio automatically sizes one butterfly key for the entire print. **Build** shows the dimensions. Older designs keep their saved key size for reprints until you change the geometry. Standard key lengths are 16.1, 20.1, 24.1, 28.1 or 32.1 mm at 11.6 mm deep. Loose keys have 0.05 mm nominal side clearance.

In **3D print → Export review**, choose **Download test fit** for two cropped walls with either a matching loose key or an integrated tab and socket. The test pieces are separate from the full build.

> **Test the fit first.** Slice the compact test plate before committing to a full set. Bring the walls flush together and press the key into the underside pockets. Check for cracks, sideways play and retention when turned over. The original hex joint was tested in PLA. The newer layouts have digital checks only. Export review does not certify strength or wall mounting.

### Print the kit

Expand **PLA** under the printer to see estimated grams and meters per plate, including keys. The estimate samples cross sections of the generated models, retaining the solid skins and perimeters and applying sparse infill only to the remaining core. The ZIP includes the same figures in the print notes. The test plate and duplicate spare files are excluded.

Both estimates assume 1.75 mm generic PLA at 1.24 g/cm³, 0.20 mm layers and 15% tile infill. **Standard** uses two walls, five top and three bottom layers and 15% key infill. **Reinforced** uses four walls, six top and bottom layers and solid keys. These estimates do not configure the slicer. Check sliced usage for your profile, supports, brims and purge.

Open **Export to real life** and select the Bambu Lab A1, A1 mini or your custom rectangular build volume. The planner compares three layouts, prioritizing fewer plates and then lower combined stack heights. It reserves 6 mm at the edges and 4 mm between parts. Import each **02 - Print plates** STL once as one object at 100% scale. Slice by layer and check your printer profile, brims and purge lines. **03 - Individual parts** is for reprints. Disconnected groups and oversized parts block the kit download. Voronoi skips seams without room for both key supports.

## Solid stock

**Solid stock** offers Manual and CNC cutting. Both keep the body solid. The pockets and optional marks are cut from the underside. The mass estimate uses uncut polygon prisms, excluding keys. The optional STL is a face-down reference mesh. DXFs use the assembled top view. Use BUILD.txt for setup notes. Verify workholding, cutter access, clearances and stock before cutting.

For manual cutting, use the Letter templates and pattern index to transfer the outlines and underside pockets. For CNC, start with the STEP solids and use the layered DXFs for the operations in the [CNC handoff](#cnc-handoff).

Solid stock uses one project-wide key. Auto targets 38% of the smallest connected tile's flat dimension, stepping down to fit the available depth, other walls, neighboring pockets and ID area. This is a geometric heuristic. The two nominal size series are Hex Studio presets. New CNC projects default to the current unit family. Unit display changes preserve the selected geometry. Clearance stays 0.10 mm per side.

Material controls gross mass only (wood 600, aluminum 2700, steel 7850 kg/m³). Keys are alignment features with no load rating.

## Panel construction

**Panel construction** uses the wall stock for caps by default. The optional bottom plate uses 9 mm stock. Set actual side thickness before exporting. Studio and the assembly drawing show vertical miter joints and horizontal plate seams. The panel sheet shows the side ring with the cap removed and a side elevation. The cuts CSV gives finished sizes without kerf or glue allowance. Short edges may require thinner stock or a revised layout.

### Stock and height increments

For wood, select a Wall stock preset or enter the measured thickness directly below it (1–24 mm). In inches, enter fractions like `3/4` or `23/32`. New panel designs start at 12 mm.

Under **Build → Cap stock**, leave **Match wall stock** selected to cut both from the same sheet when space allows. For a full or inset cap, choose a different preset or enter a custom thickness. A 45° miter always matches the wall. Older designs keep their original 6 mm full or inset cap until you choose **Match wall stock**.

Changing cap thickness preserves the finished tile height. A thicker full cap shortens the wall blanks. Inset walls stay full height. Both change the space available for keys. Use the cut lists, keys and templates from the same export.

Panel and CNC width and height controls reach 600 mm. The full cap sits on the walls. The flush inset fits inside full-height walls. The 45° miter uses matching cap and wall stock with the outside edges long. Inset and miter use square exterior edges. Cap DXFs show the finished profiles.

For panels, choose **Shape → Height distribution → Increment** to lock the spacing between heights. A 2–4 inch range at 1/4 inch yields nine available heights. The last full step stays within the maximum. Individual height overrides remain fixed. Choose **Stepped** to set a level count instead and distribute levels evenly across the whole range.

### Cut, label and assemble

For open-back saw kits using U-keys or flat keys, start with **Wall blanks**. Cut rectangles from shortest to tallest. Each row splits the total into plain and slotted walls. Label them before routing. Measure slot centers from the left with the outside face toward you and the cap up. The wall cards and Letter templates follow the same height order.

For regular panels, cut caps and bases face up with **S01 along the bottom**. Mark that edge with tape. The schedule groups walls by height and joint pattern. Match the highlighted edge under each tile ID to place it on the assembly map. Voronoi keeps its numbered corners.

With extra reference files enabled, the root tile STL represents the bonded tile. For separate pieces, import the STLs in one tile's **components** folder together, keeping their shared origin. T01-S03 is tile 1, side 3. All pieces share the face-down orientation of the root STL. Seam lines represent contact surfaces and add no clearance.

### Sheet layouts and grain

Panel export review and the workshop summary in the ZIP give piece counts, estimated mass, stock requirements and setup notes. Sheet counts use rectangular blanks grouped by thickness on 4 × 8 ft sheets with a user-set kerf or bit diameter. Saw layouts use strip cuts. CNC layouts reserve a bit diameter plus 5 mm at each edge and one diameter between blanks for shared straight passes.

Keep walls in order to preserve face grain across consecutive sides. Vertical walls have their cap edge on the left. Mixed alternates direction by tile. Split runs are listed in the workshop summary.

Under **Finish**, choose a wood, adjust stain strength and compare matte, satin or gloss under Studio, Warm or Raking light. Lights stay fixed as you orbit, so shadows remain on the same faces while reflections shift with your viewing angle. Preview species and stains are illustrative and do not change the reference density.

Each sheet has a map in the drawings. The combined placement CSV under sheet-layout lists all coordinates. Enable extra reference files to include the coordinate tables in the PDF too. CNC layouts also include a sheet DXF. Use the lower left as origin. The CNC sheet includes CUT_OUTSIDE profiles, rectangular wall and pad blanks, and applicable slots, bottom pockets and ID contours. Use either these nested positions or individual DXFs. Exclude overlapping REF layers. Plan tabs, clamping, tool compensation, slots and miters separately. Check supplier sizes, trim and defects separately.

### Open backs and glue-in keys

Turn off **Bottom plate** and choose **Tile connection**. **Auto** uses U-keys where the prongs fit. Crowded tiles get flat keys. Auto gives a seam that connects two otherwise separate sections priority for a U-key if the prongs fit. **Flat keys only** uses rectangular strips that span the two walls without projecting inside. **U-keys only** flags tight spots for you to adjust. Both profiles need glue and share one router setup.

Choose **Key stock** once for the whole job. Use wall offcuts, separate ⅛-inch, 6 mm or ¼-inch stock, or enter the measured thickness. The stock sets the slot width and limits how far each leg projects into the tile.

**Key sizing** defaults to inch tooling for fractional inch wall stock and metric tooling for other thicknesses. Choose **Inch bits & fractions** or **Metric bits & stops** to override it for measured boards. Switching the display units leaves the cut sizes unchanged. Bridge heights and prong lengths use fractional inch or millimeter stops, with finer steps where space is tight.

With ½-inch offcuts the nominal slot is ½ inch wide. With 12 mm offcuts it is 12 mm wide. A bit up to 0.4 mm wider can accommodate slightly undersized stock. Otherwise the slot follows the measured thickness. The U opening spans both walls. Check the slot, opening and flush fit on scrap before cutting the batch. CNC sheet cutters too wide for a slot require a separate tool.

Switch to Underside and toggle **Show installed keys**. Gold U-keys point toward the caps. Teal flat keys sit centered across the two walls. Dry fit, then glue flush with the rim. Neither profile needs backing blocks. Use the key schedule in Cut lists to match wall IDs. Mixed kits also include a placement sheet in the drawing set. **ONLY LINK** marks a seam whose removal splits the layout. Support both sides independently. Auto checks geometry only. It cannot predict holding strength.

All connections use one slot width and depth. The shortest connected tile limits the shared base height. Only walls receiving U-keys limit the prongs, with 1 mm left clear below the caps. Taller designs can use prongs up to three times their width. In shallow designs the bridge gets shorter too. This changes the routing depth on **every** slotted wall. Use the wall and key patterns from the same ZIP. Keep the original ZIP for replacement parts.

The sizing limits are design estimates. Test one pair in the actual material before routing the batch, particularly with a reduced bridge. Check that the bridge stays intact, both legs clear the cap and the rim sits flush. These are glued alignment pieces with no load rating. If a corner is crowded, try thinner key stock or a longer edge. If there is too little height, raise the low tiles or use a thinner cap.

If the nominal fit binds, **Extra clearance** uses the original bridge sizing with 0.2 mm added to the slot width and U opening and 0.1 mm to the slot depth. Regenerate the entire kit together. For parts already cut to an earlier design, use the original ZIP.

### Straight and butterfly keys

Straight keys are 16 × 8 × 6 mm glued strips with 0.1 mm clearance per side in square-ended seats. They align tiles during glue-up and rely on the bond for retention. Rounded butterflies remain available. For straight and butterfly keys, open walls 11 mm or thicker take pockets directly. Thinner walls get backing blocks at least 4 mm deep. Test the actual stock and adhesive on a joint first.

## CNC handoff

The first CNC export fetches the CAD engine (about 23 MB before compression). STEP generation runs locally. Each tile uses its own origin, top up. Open a panel tile as separate solids in place. The single key model is repeated as indicated in BUILD.txt. STEP uses planar faces and analytic circular arcs. The studio preview and optional STL approximate curves with chords.

Use **CUT_OUTSIDE** for profiles, **CUT_OUTSIDE_BLANK** for rectangular blanks, **SLOT_THROUGH** for wall slots, and **POCKET_BOTTOM** or **ENGRAVE_BOTTOM** for the indicated depth in millimeters. Keep ID islands.

Plan views use assembled XY. When flipping around X, mirror Y for the underside setup. Wall faces are viewed from outside with the cap up. Ignore **REF** layers. For open-backed pocket joints, machine the rim after bonding supports. Rim slot corners and number recesses may require smaller tools or secondary finishing. Verify tooling, actual stock, setup and fit in CAM before fabrication.

The machining and panel exports are reference designs. They do not include machine code or certified tolerances.

STEP generation uses [Replicad](https://github.com/sgenoud/replicad) and [replicad-opencascadejs](https://www.npmjs.com/package/replicad-opencascadejs) under the licenses in the app credits. The separately loaded WASM can be replaced and the app rebuilt with the pinned dependencies.
