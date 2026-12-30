# Hex Studio workshop guide

[Open Hex Studio](https://appleseye.github.io/Hex-Studio-Web/) · [Back to the project](../README.md)

[Measurements](#measurements) · [Kit contents](#kit-contents) · [3D printing](#3d-printing) · [Solid stock](#solid-stock) · [Panel construction](#panel-construction) · [CNC handoff](#cnc-handoff)

Open **Build** and select a manufacturing method. You can change the construction while keeping the same layout. Use **Export to real life** to review the fit checks and download a versioned ZIP.

> **Support each tile independently.** Keys align adjacent tiles. They have no load rating. Automatic key sizing checks geometric clearance only. Do not lift or suspend a sculpture by the keys.

## Measurements

Switch between **mm** and **in** beside the sculpture dimensions on any tab. Enter inches as decimals or fractions such as `2 1/2`. In **Shape**, inch sliders snap to 1/16 inch by default. Select 1/8 inch or turn snapping off. Bevels use 1/64 inch when snapping is on. In millimeters, **Slider snap** offers 0.1, 0.5, 1, 2, 5 and 10 mm. Metric snapping starts off. With it enabled bevels use 0.1 mm. Typed dimensions remain independent of snapping.

**Finish** separates surface appearance from gradient and solid colors. Matte, smooth and textured PEI, polished stone, brushed metal and chrome affect the studio view only. In **Build**, expand **Underside numbers** to turn off the recessed IDs when needed.

For saw-cut panels, the inch guide, drawings and templates preserve exact fractions and mark approximate tape measurements with **~** to the nearest 1/16 inch. Leave extra stock at rounded marks. Use the full-size outlines or cut-list values for final sizing. Keys, slots and stock thickness use finer precision so their fit stays visible. Rounding only changes the printed labels.

Typed measurements bypass the slider grid. A regular hex can be sized by one edge or across flats (edge × √3). Octagons and squares share one edge length. The remaining uniform tilings use the common edge directly. Voronoi shows the mean of all drawn tile sides, which varies with the selection of cells.

The switch changes dimensional entries, drawing sets and dimensional CSV columns. DXFs, STLs, saved model coordinates and fabrication notes stay metric. Check actual stock thickness before cutting.

## Kit contents

Extract the ZIP and open **00 - Start here**. Choose **Export to real life → Download build guide PDF** for just the illustrated guide in your selected units.

**CNC panels** start with a single PDF at the top of the ZIP. It covers stock, face registration, edge sections, a map for each sheet and assembly. **01 - CNC** holds the setup data and one folder per sheet. Send the guide and that folder together to the shop. See [CNC handoff](#cnc-handoff). For the full drawing set, paper templates, cut lists and individual models, select **Add drawings, paper templates and individual part files**. These go in **99 - Reference**.

**3D print** includes the arranged STLs in **01 - Print plates**. The guide identifies tiles on each plate and estimates filament. Print each plate once. Select the extra files at export if you need **02 - Replacement parts**.

Leave **Build → Underside numbers** on for mosaics. The ID stays upright relative to the sculpture, even when a tile is rotated for packing. The short line belongs below the digits. Check small strokes in the slicer preview. The narrowest strokes are 0.46 mm. If an ID cannot clear the walls and socket ramps, the tile prints blank. Keep the supplied plate arrangement and transfer the red tile numbers from the plate map before removing those parts.

**Solid stock** includes **01 - CNC models** for machining or **01 - Patterns and drawings** for manual cuts. Send the shop the guide and folder 01. Include optional 2D DXFs if the shop requests them.

**Saw-cut panels** start with the stock list in the guide. Use **01 - Cut list** for finished sizes and **02 - Patterns and drawings** for full-size outlines. The kit adds the key schedule when profiles differ, placement tables for pockets or irregular seams, and dimensioned drawings when needed. Printable shop aids go in **05 - Printable shop aids** when selected. The export review offers alternate geometry and tables in **99 - Reference**.

### Opening your files

- **JSON** saves the editable sculpture. Extract the ZIP, save your current work, then choose **Open** in [Hex Studio](https://appleseye.github.io/Hex-Studio-Web/) and select the file ending in `.hex.json` inside **90 - Edit in Studio**.
- **CSV** stores a table such as a cut list. On a computer, open a blank [Google Sheets](https://sheets.google.com/) spreadsheet. Choose **File → Import → Upload** and pick the extracted CSV. Choose **Insert new sheets**, set the separator to **Comma**, then select **Import data**. Repeat for other tables in the same spreadsheet. See [Google’s import instructions](https://support.google.com/docs/answer/40608?hl=en).
- **DXF** contains full-size 2D geometry. **STEP** contains 3D solids. A shop can import them into CAD or CAM and program its own toolpaths.

### Paper templates

Print the template PDF on US Letter at **Actual size (100%)**. Verify both calibration bars. Use the index in the PDF to find each pattern and its part IDs. Make the listed quantity once, even if the page includes spare tracing copies. For large parts, overlap matching crosses. Mark the finished edge, allow for kerf on the waste side and check the guide and any dimensioned drawings for miters and depth. Transfer IDs separately. Test a joint on scrap before repeating the cuts.

### File reference

Exported parts carry the sculpture name and revision, for example `Pearl-v003-tile-008.stl`. Enable the optional reference files to also get alternate formats, individual SVGs and reference models. The table shows suffixes across the available downloads.

| Inside the ZIP | How to use it |
| --- | --- |
| `Build guide.pdf` | Follow the illustrated assembly sequence. Print landscape, scaled to fit your paper. |
| `Drawing set.pdf` | Open the complete A4 landscape set in a PDF reader. The assembly comes first. |
| `tile-001.stl`, `tile-002.stl`, … | Optional replacement STLs for print kits. Print only missing or damaged parts. |
| `butterfly-key.stl` | Optional spare model for separate keys. The print plates already include the full quantity. |
| `front.svg` and `underside.svg` | Match tile numbers to the assembly from either side. |
| `tiles.csv` | Check heights, grid coordinates and connected neighbors. |
| `Drawing set.html` | Extract the ZIP first. Open the assembly and part sheets in a browser and print in landscape or save as PDF. |
| `parts.csv` | Find the sheet for each numbered STL. Repeated bodies share a sheet when the height, outline and pocket positions match after rotation. |
| `profiles/` | Use the 1:1 DXF layers as references in millimeters. Verify tooling and tolerances before machining. |
| `design.hex.json` | Reopen the design in Hex Studio. |

On shared sheets the ID target marks where to engrave one number per blank. Hold the part as shown in view 02 and rotate only the ID. Positive angles in the CSV are clockwise. If printing, use each tile STL once as supplied. The sheet quantity counts all copies together.

## 3D printing

### Image sections

Choose **Print in sections** in the image importer or Build. Use the **Custom** crop to type width and height, including fractions in inch mode. The importer preserves the shapes of the tiles and shows the actual footprint. After importing, type either finished dimension in Shape to scale both together. The relief height stays independent.

The design can hold up to 32,400 tiles in this mode, compared with 2,048 separate parts. The Voronoi field can run out of sites sooner on narrow crops. The planner uses the selected printer and margin, keeps tiles whole and checks that all sections can connect. Turn off bevels and set curved faces to 100% for a continuous surface. The visible tile colors are a preview. They do not create a multicolor STL.

The light backing uses thinner ribs with up to 8 mm between the sloped shoulders. The thicker option limits that span to 6 mm. Both leave the underside open and keep material around the sockets. Expand **PLA** in Export for a comparison based on two walls and 15% infill. The result is a planning estimate. Slice a section using your own profile before buying filament. Lowering the height range can save more material than changing the tile count.

Print each section once, open rim down, and print the separate key plate if supplied. Keep the section number with each part. Use the PDF front view to orient the image and its underside view to locate the joints. Test two adjacent sections before committing to the rest. The keys are for alignment. Provide independent support for each section.

### Individual tiles

**3D print** uses an open shell and reinforced key seats. The printer bed limits apply here.

![Underside of Arcade showing numbered octagons and squares with matching butterfly pockets along the seams](underside.jpg)

*Arcade from below. Each pair of opposing pockets takes one butterfly key.*

### Curved image faces

Choose **3D print** in Build, import an image and turn on **Curved faces** in Shape. Use **100%** detail with bevels off for matching edge heights. Slopes can still change slightly at seams. Lower detail blends the surface toward each tile’s ordinary height, including any steps. Tiles with a custom height keep a flat top.

Print the supplied plates with the open rims down. A thin ledge carries the ID near the rim wherever it fits. Interior ribs and inward slopes support a flat ceiling under the relief. The design targets bridge spans up to 6 mm across the narrow direction. In the slicer, inspect the first layer, the socket roofs and the bridge direction. Print the joint test and one complete tile before committing to a full set. This geometry is experimental.

### Miniatures

Use the normal **Shape** controls for small prints. Set the tile size and height range, then check **Build** for joint fit before exporting. Both Voronoi layouts use **Seed spacing** for the overall cell scale. **Mean edge length** averages the sides of the tiles in your drawing. Individual edges vary.

Compact prints use smaller flanges and recessed IDs. The 2.4 mm face and wall thickness stay unchanged. Crowded Voronoi seams may have no joint. Increase spacing or reduce irregularity if a group disconnects. These dimensions have been checked digitally only.

### Built-in butterfly tabs

Under **Build → Butterfly joints**, **Auto** chooses built-in tabs for compact joints and separate keys for standard joints. **Built-in tabs only** uses a 4 mm reach. Each tab matches its socket, with a depth of 6 to 11.6 mm depending on the two neighboring heights. **Separate keys only** keeps loose keys at every size. Each kit uses one connection style. Older miniature files keep their original choice.

On flat tiles the tab ramps out from the wall. On curved tiles the tab stands on the bed, so the full projection can engage the socket. The plate planner includes projecting tabs. The tab and its socket use a different fit from the loose keys.

Print the two-wall test first and check the ramp in your slicer. Turn both pieces finished face up. Set the tabbed piece on a flat surface and lower the socket straight over the tab until both rims sit flat. The tab resists sideways separation but allows vertical removal. Keep the assembly supported.

Follow the **Build guide** in order. Each tile drops over all its installed neighbors. Remove tiles in reverse order. Editing the layout can change which tile owns a tab, so use the saved design from the same kit for reprints.

### Test one connection

For separate keys, Studio sizes one interchangeable butterfly key for the entire print. **Build** shows the dimensions. The shallowest connected tile limits the depth. Miniature keys are 8.1 mm long and 6 to 11.6 mm deep. Standard lengths are 16.1, 20.1, 24.1, 28.1 or 32.1 mm with a depth of 11.6 to 16 mm. Loose keys have 0.05 mm nominal side clearance. Check the actual depth against previous prints before replacing parts. The new profiles have only been checked digitally.

In **3D print → Export review**, choose **Download test fit** for two cropped walls with either a matching loose key or an integrated tab and socket. The test pieces are separate from the full build.

> **Test the fit first.** Slice the compact test plate before committing to a full set. Bring the walls flush together and press the key into the underside pockets. Check for cracks, sideways play and retention when turned over. The original hex joint was tested in PLA. The newer layouts have digital checks only. Export review does not certify strength or wall mounting.

### Print the kit

Expand **PLA** under the printer to see estimated grams and meters per plate. The quick estimate uses tile outlines, heights, hollow walls, bevels, joints and the actual plate contents. On very small tiles, the wall and joint volumes can overlap. Choose **Refine from 3D models** to sample the finished geometry. You can stop and resume while the design and printer stay the same.

The PDF and ZIP use the latest completed estimate. Wait for **Detailed estimate** before downloading if you want the refined figures. The test plate and duplicate spare files are excluded.

Both estimates assume 1.75 mm generic PLA at 1.24 g/cm³, 0.20 mm layers and 15% tile infill. **Standard** uses two walls, five top and three bottom layers and 15% key infill. **Reinforced** uses four walls, six top and bottom layers and solid keys. These estimates do not configure the slicer. Check sliced usage for your profile, supports, brims and purge.

Open **Export to real life → Find printer** and search by brand or model. The [printer library](https://github.com/Appleseye/Hex-Printer-Profiles) downloads a compact search index and the profile you choose. The browser caches the index for a day and keeps the eight most recent profiles when storage is available. Saved designs include a copy of the selected dimensions and restrictions. Select the model again to use a newer profile.

**Usable** shows the centered rectangle that fits inside the listed bed shape, reach limits and keep-outs, after the extra edge margin. Expand **Volume & margin** to adjust this margin (6 mm per edge by default). A circular or asymmetric bed can leave unused space. **Custom bed** replaces the printer restrictions with a rectangle you specify. Generic presets and manual entry work offline. Older files retain their dimensions without assuming a model.

The planner prioritizes fewer plates and then lower combined stack heights. It allows 4 mm between separate parts. Import each **01 - Print plates** STL once as one centered object at 100% scale in millimeters. Slice by layer. Check the actual slicer profile, clips, calibration paths, brims and purge lines. **02 - Replacement parts** is optional. Disconnected groups and oversized parts block the kit download. Voronoi skips seams without room for both key supports.

## Solid stock

**Solid stock** offers Manual and CNC cutting. Both keep the body solid. The pockets and optional marks are cut from the underside. The mass estimate uses uncut polygon prisms, excluding keys. The optional STL is a face-down reference mesh. DXFs use the assembled top view. Use the build guide for setup notes. Verify workholding, cutter access, clearances and stock before cutting.

For manual cutting, use the Letter templates and pattern index to transfer the outlines and underside pockets. For CNC, start with the STEP solids and use the optional layered DXFs for the operations in the [CNC handoff](#cnc-handoff).

Solid stock uses one project-wide key. Auto targets 38% of the smallest connected tile's flat dimension, stepping down to fit the available depth, other walls, neighboring pockets and ID area. This is a geometric heuristic. The two nominal size series are Hex Studio presets. New CNC projects default to the current unit family. Unit display changes preserve the selected geometry. Clearance stays 0.10 mm per side.

Material controls gross mass only (wood 600, aluminum 2700, steel 7850 kg/m³). Keys are alignment features with no load rating.

## Panel construction

**Panel construction** uses the wall stock for caps by default. The optional bottom plate uses 9 mm stock. Set actual side thickness before exporting. Studio and the assembly drawing show vertical miter joints and horizontal plate seams. The panel sheet shows the side ring with the cap removed and a side elevation. The cuts CSV gives finished sizes without kerf or glue allowance. Short edges may require thinner stock or a revised layout.

### Stock and height increments

For wood, select a Wall stock preset or enter the measured thickness directly below it (1–24 mm). In inches, enter fractions like `3/4` or `23/32`. New panel designs start at 12 mm in metric or ½ inch in imperial.

Under **Build → Cap stock**, leave **Match wall stock** selected to cut both from the same sheet when space allows. For a full or inset cap, choose a different preset or enter a custom thickness. A 45° miter always matches the wall. Older designs keep their original 6 mm full or inset cap until you choose **Match wall stock**.

Changing cap thickness preserves the finished tile height. A thicker full cap shortens the wall blanks. Inset walls stay full height. Both change the space available for keys. Use the cut lists, keys and templates from the same export.

Panel and CNC width and height controls reach 600 mm. The full cap sits on the walls. The flush inset fits inside full-height walls. The 45° miter uses matching cap and wall stock with the outside edges long. Inset and miter use square exterior edges. Cap DXFs show the finished profiles.

For panels, choose **Shape → Height distribution → Increment** to lock the spacing between heights. A 2–4 inch range at 1/4 inch yields nine available heights. The last full step stays within the maximum. Individual height overrides remain fixed. Choose **Stepped** to set a level count instead and distribute levels evenly across the whole range.

### Cut, label and assemble

For open-back saw kits using U-keys or flat keys, start with the **Stock list** and board layouts in the build guide. Cut rectangles from shortest to tallest. Each row splits the total into plain and slotted walls. Label them before routing. Measure slot centers from the left with the outside face toward you and the cap up. The wall cards and Letter templates follow the same height order.

For regular saw-cut panels, cut caps and bases face up with **S01 along the bottom**. Mark that edge with tape. The schedule groups walls by height and joint pattern. Match the highlighted edge under each tile ID to place it on the assembly map. Voronoi keeps its numbered corners.

With extra reference files enabled, the tile STL in **99 - Reference** represents the bonded tile. For separate pieces, import the STLs in one tile's **components** folder together, keeping their shared origin. T01-S03 is tile 1, side 3. All pieces share the face-down orientation of the root STL. Seam lines represent contact surfaces and add no clearance.

### Sheet layouts and grain

In **Build → Stock format**, select **Lumber** and enter the actual width across the grain and the usable length along it. The starting size is 7 1/4 × 72 in (184.15 × 1828.8 mm). Allow for defects, end trimming and workholding before entering the measurements. All boards use these dimensions, with separate layouts for each thickness. **Sheet goods** instead uses up to a 4 × 8 ft sheet and shows the required portion.

Grain runs left to right on the map. If one blank exceeds the available stock, export review lists the affected parts and minimum dimensions for the selected grain direction. A second board can accommodate more parts, but it cannot make a single cap wider. Review the counts, estimated mass and stock requirements before cutting.

Saw layouts use strip cuts with the selected kerf between rough blanks. For inch stock each blank dimension rounds up to the next sixteenth with another 1/8 inch to trim. Metric blanks round up to whole millimeters plus 3 mm. The optional layout drawings show the trim in white. When the stock and display units differ, rough marks with **~** round down within the trim allowance so the last cut still fits. The CSV retains the exact layout. The **Blank layout** page uses the board axes, with width along the grain. Vertical-grain walls are rotated on the board. The R labels match the strip diagrams on **Crosscut marks**. Orient the original zero end on the left. The orange figures above the wood are tape readings. The numbers inside are the pattern and rough width × length. Each row applies to every R number shown at its left. Use the figures for size, as narrow blanks and kerfs are widened in the picture. Measure every mark from the indicated zero edge, with kerf beyond the mark. Use the marks directly. They already include previous kerfs. Marks rounded down to 1/32 inch or 0.1 mm spend some of the rough trim. The profile pages show the final outside sizes in part orientation. On the build guide, ~ marks approximate dimensions. Metric bench marks round to 0.1 mm and hexagon quarter points use the nearest 1/32 inch in the inch guide. Use the template or exact coordinates for fit. The optional layout CSV includes both rough and trimmed sizes in board orientation.

**Cap layout** uses the trimmed rectangle. For a regular hexagon, mark the quarter points on both long edges and the midpoints of the two short edges. Refer to the outside outline before adding any bevel. On other regular shapes, the profile page shows the corresponding marks. Voronoi caps have individual coordinates in the dimensioned drawings.

**Wall alignment on saw-cut patterns** uses S01 at the bottom in the regular polygon top view. On regular open-back tiles with through-slots the heavy edges on the tile schedule identify the slotted walls. The four small views beside each Letter pattern are for orientation only. The upper pair shows the tracing face and an isometric view. The lower pair looks from the top and bottom edges respectively. Keep the large outline at actual size. For irregular cells use their numbered drawings. On CNC sheet maps mark S01 as shown on the release face. Check the face before rotating a part.

### Workholding and assembly supports

The **Workholding** pages use parts from your design. Fixture sketches are setup examples. Use the full-size patterns or model geometry for dimensions. Confirm contact, clearance and retention on scrap first.

- **Saw-cut panels.** The guide sizes two pieces of scrap around a sample blank for stationary handwork. A stiff upper board (caul) spreads pressure. Two slightly thinner packing strips stop the sides from tipping. Transfer the marks before clamping. Keep the backer under the cut. This fixture stays on the bench. [CCOHS clamp guidance](https://www.ccohs.ca/oshanswers/safety_haz/hand_tools/clamps.html)
- **CNC panels.** The example shows two locating stops along X and one end stop. The stops locate the stock. The operator must supply hold-downs and plan how each part stays secure as the waste is cut away. The STEP and DXF files contain finished shapes. Add retention in CAM, simulate the last cut with the fixture in place and confirm the real stock matches the setup. [ShopBot workholding guide, page 8](https://shopbottools.com/wp-content/uploads/2024/01/holdingdown.pdf#page=8)
- **Solid stock.** Check the thinnest blank before ordering material. Leave room for a secure grip and a second setup. A fitted jaw must bear on sound material clear of the finished corners and bevels. Check the vise manufacturer's limits.
- **Panel dry fit.** Lay the ring top down. Trace around the actual taped walls with the cap removed. For the two sides shown, tape small square scrap stops to the base or use the printable pair. Center each stop along its side. Lift and replace the ring to check registration. Remove the stops before applying glue or clamp pressure. If a slot or short edge prevents full contact, use the trace alone. See **Read first.txt** in the printable aids folder for the sides on each eligible tile.
- **Final assembly.** Work face down on a flat base. The tallest tile sets the reference. A 3-inch tile beside a 4-inch tile needs 1 inch of support under its face. **Base** means no added packing. Measure the finished work, use rigid, stable supports, and check the backs with a straightedge before fitting the keys.

### Printable shop aids

Select **Panel construction → Export to real life → Inspect jigs in 3D**. Drag to rotate the STL. **On wood** shows its registration faces and **Exploded** separates it from the sample. For hole markers choose **Marks** to see the dots and layout lines left after lifting the jig. The build guide shows how each type registers against the wood. The cap marker starts with a rough blank. The corner gauge is an alternative for a trimmed rectangle. Enable **Include printable jigs** to save the offline Jig bench and matching STLs in folder 05. The printer preset limits the available tools. All are prototypes. Verify an actual print against the full-size pattern before repeating a setup.

**Corner shoes** check regular polygon angles. The recessed polygon and count identify one row of shoes around a tile. H marks the printed shoe height, E the shortest outside edge for that set. Both follow the selected units. Use the wall-height selector in Ring view to check band positions. Reuse each set for the next tile with the same angle, sufficient height and edge length. On slotted walls, check the pad clearance shown in Jig bench. Use the bench version on a protected flat surface, or use raised shoes at every corner. Leave the entire miter over the open gap. Use separate clamping, protect the bench from drips and check for stray glue before it sets. Support the assembly while withdrawing each shoe straight out.

**Belt and fold-up**. In Jig bench choose **Ring** to inspect the full belt path. For a dry run, align the walls, tape the outside joints, turn the row and fold it closed. Keep the cap separate while checking the miters. The [WOOD box glue-up example](https://www.woodmagazine.com/glues/small-box-glue-up-made-easy) shows this hinge method. Reopen flat to reach the end miters for glue. For an optional external band, use matching shoes with lips. Center a slim adjuster over a flat. The listed length allows for the curved backs and a spare tail. Confirm actual web width, tail, buckle footprint and slip by hand. The viewer shows a nominal web path and omits buckle hardware. Use light tension only. Check the upper rim separately.

**Tall walls.** Each outside corner takes one upright shoe. In **Ring**, select an outside wall height and step through **Walls**, **Shoes**, **Lower band** and **Both**. Dry-fit the cap on the taped ring first. Remove the cap and place the shoes with the seams over the open channels. Temporarily tape one wing of each shoe to a flat. Take up the slack in groove 1, then fit the second band at the numbered groove for this wall. Numbers are recessed into both wing ends. Leave unused positions empty. Alternate light tension and check both rims for twist. Release both bands and slide the shoes out. Bands hold the walls only. Remove the shoes before fitting the cap.

The same set serves the listed walls of that footprint. A taller shoe may extend above the wood on a shorter ring. The selected belt position keeps the web below the cap joint. If the upper position exceeds printer height, the export flags the need for independent upper support. Raised shoes are a separate option with one band. Test the setup on scrap before glue-up.

**What takes the load.** The web bears against the curved back. The lips guide it vertically. The two flats transfer pressure to the faces of the wood, leaving the seam over the round through-opening. With equal tension in the two spans of a band, each corner of a regular n-sided ring sees an inward resultant of 2 × tension × sin(180°/n) for that band. On a hexagon this equals the tension in one span. Friction, buckle position and imperfect fits change the real forces.

The PLA+ shoe is an unrated alignment prototype. Print upright in the supplied orientation so the curved perimeters follow the band. Start with five loops and inspect the sliced section at each groove. Dry-test on scrap through the full glue interval. Use light hand tension only, with the web centered between the lips. Avoid ratchets. Release if the web climbs a lip, the ring twists, the plastic cracks or the fit drifts. Correct open miters at the bench before applying glue.

**Wall rocker**. This is a separate dry experiment. Print one on end as supplied. Seat the measured wall on the flat, keep the outer toe free and support the wall by hand while tipping it between stops. The Ring slider moves all the cradles together for inspection. Real cradles move independently. The balance estimate assumes a uniform jig and an unslotted trapezoidal wall, with wall to jig bulk density ratios from 0.5 to 2. Infill, slots, tape, glue, the actual fit and the belt all change stability. Reject any setup that rocks unintentionally or binds. Use the fold-up for glue.

**Key strips.** On saw layouts the grouped outline is one rough blank. Keep it intact. True the long reference edge, size the entire strip to the finished width and square the reference end. The optional marker registers on the two reference edges. The center ticks mark the ends of retained blanks and the extra pair on a U marks its inside corners. Remove the marker before cutting. Marks assume the specified kerf. With a thinner saw, use a fixed stop instead of the cumulative marks. Replan for a wider kerf.

Use a backed hand miter box with a carrier that secures the strip. Gauge the distance from the stop to the near side of the cut with a finished-size block. Check the first key against a pair of slotted scraps. If it measures long, bring the stop closer by the error. If short, move the stop away and cut a new sample. Allow stock for test cuts and clamping. Keep the blank secured through the last cut or start a longer strip. A small waste tail is no handhold. Never use a rip fence as a crosscut stop.

The [Woodsmith guide to small parts](https://www.woodsmith.com/article/working-with-small-parts/) covers supports and stops. [Kagen Sound's classes](https://www.andersonranch.org/people/kagen-sound/) give context for precision hand work. The dimensions and sequence here are specific to the generated plan.

**Stop setup** references a finished-size rectangular blank. The gauge covers the waste corner. Its sloped edge marks the finished boundary, with kerf on the waste side. Use a marked sample to check the crosscut sled and stop with power disconnected. Remove the printed gauge before cutting. Keep the rip fence out of a crosscut. See [CCOHS table saw guidance](https://www.ccohs.ca/oshanswers/safety_haz/woodwork/tbl_saw.html).

**Top bevel check** is the printed 45° gauge included with matching mitered caps and wall stock at least 3 mm thick. Verify against an independent 45° reference. Rest the long leg against the outside of the wall, then slide the gauge to the bevel. Check both flats for light. The round relief clears the fragile point. Flip the same tool onto the cap's outside face to check its bevels. Verify the pair dry before repeating. Keep it off the machine.

**Wall end check** spans the wall at the open rim. Register the tabs on the outside face, match one long point and compare the two slopes and opposite tip with the first wall. Check a complete dry assembly before repeating the batch.

**Markers** register against two square edges. Print with lips up and flip onto the work. Use the rough blank for cap markers and trimmed blanks for wall slots and key notches. Punch through the tapered holes. Verify a test piece, then reuse the same marker for the listed pattern IDs. Keep these tools away from the saw and router.

CNC profiles stay at finished dimensions. The automatic part gap reserves at least the straight cutter diameter plus 2 mm. For regular layouts it also allows twice the largest bevel run plus 2 mm. Use **Minimum part gap** to increase spacing for actual tooling. Variable-angle layouts assume surface milling. Check the complete tool and holder envelope in CAM.

Keep walls in order to preserve face grain across consecutive sides. Vertical walls have their cap edge on the left. Mixed alternates direction by tile. Split runs are listed in the workshop summary.

Under **Finish**, choose a wood, adjust stain strength and compare matte, satin or gloss under Studio, Warm or Raking light. Lights stay fixed as you orbit, so shadows remain on the same faces while reflections shift with your viewing angle. Preview species and stains are illustrative and do not change the reference density.

For CNC, use the release-face map in the build guide and the matching files in **01 - CNC**. The optional drawing set and sheet-layout CSV show face A for planning. Check supplier sizes, trim and defects separately.

### Open backs and glue-in keys

Turn off **Bottom plate** and choose **Tile connection**. **Auto** uses U-keys where the prongs fit. Crowded tiles get flat keys. Auto gives a seam that connects two otherwise separate sections priority for a U-key if the prongs fit. **Flat keys only** uses rectangular strips that span the two walls without projecting inside. **U-keys only** flags tight spots for you to adjust. Both profiles need glue and share one router setup.

Choose **Key stock** once for the whole job. Use wall offcuts, separate ⅛-inch, 6 mm or ¼-inch stock, or enter the measured thickness. The stock sets the slot width and limits how far each leg projects into the tile.

**Key sizing** defaults to inch tooling for fractional inch wall stock and metric tooling for other thicknesses. Choose **Inch bits & fractions** or **Metric bits & stops** to override it for measured boards. Switching the display units leaves the cut sizes unchanged. Bridge heights and prong lengths use fractional inch or millimeter stops, with finer steps where space is tight.

With ½-inch offcuts the nominal slot is ½ inch wide. With 12 mm offcuts it is 12 mm wide. A bit up to 0.4 mm wider can accommodate slightly undersized stock. Otherwise the slot follows the measured thickness. The U opening spans both walls. Check the slot, opening and flush fit on scrap before cutting the batch. CNC sheet cutters too wide for a slot require a separate tool.

Switch to Underside and toggle **Show installed keys**. Gold U-keys point toward the caps. Teal flat keys sit centered across the two walls. Dry fit, then glue flush with the rim. Neither profile needs backing blocks. Match wall IDs in the key schedule in **Cut lists** for saw kits or **Setup data** for CNC kits. The optional drawing set for mixed CNC kits also includes a placement sheet. **ONLY LINK** marks a seam whose removal splits the layout. Support both sides independently. Auto checks geometry only. It cannot predict holding strength.

All connections use one slot width and depth. The shortest connected tile limits the shared base height. Only walls receiving U-keys limit the prongs, with 1 mm left clear below the caps. Taller designs can use prongs up to three times their width. In shallow designs the bridge gets shorter too. This changes the routing depth on **every** slotted wall. Use the wall and key patterns from the same ZIP. Keep the original ZIP for replacement parts.

The sizing limits are design estimates. Test one pair in the actual material before routing the batch, particularly with a reduced bridge. Check that the bridge stays intact, both legs clear the cap and the rim sits flush. These are glued alignment pieces with no load rating. If a corner is crowded, try thinner key stock or a longer edge. If there is too little height, raise the low tiles or use a thinner cap.

If the nominal fit binds, **Extra clearance** uses the original bridge sizing with 0.2 mm added to the slot width and U opening and 0.1 mm to the slot depth. Regenerate the entire kit together. For parts already cut to an earlier design, use the original ZIP.

### Straight and butterfly keys

**Underside** shows the empty pockets by default. Use the button in the viewer to install or hide the gold keys. Any backing blocks stay visible because they form part of the walls. The same button works for open slots. Switching the preview leaves the exported parts unchanged.

Straight keys are 16 × 8 × 6 mm glued strips with 0.1 mm clearance per side in square-ended seats. They align tiles during glue-up and rely on the bond for retention. Rounded butterflies remain available. For straight and butterfly keys, open walls 11 mm or thicker take pockets directly. Thinner walls get backing blocks at least 4 mm deep. Test the actual stock and adhesive on a joint first.

## CNC handoff

**Suggested tooling** appears in Export review and in the build guide for CNC panels and CNC solid stock. Each row lists one cutter and the cuts it covers. Open **Cutting sizes & setup** for reach, angle and clearance checks.

**Underside IDs** share a pointed V cutter with the edge work when possible. If the edges need no suitable V cutter, the guide lists a separate 60° engraving tool. The depth is measured from the marked face. The line width assumes a sharp tip. Check the tip geometry in the tool library and verify the mark on scrap. To leave the underside blank, switch off **Build → Underside numbers → V-engrave tile IDs**.

In CAM, [trace the open centerlines](https://help.autodesk.com/cloudhelp/ENU/Fusion-CAM/files/2D-TRACE-STEPS.htm) once with zero sideways offset. Each stroke ends separately. The short bar goes below the number. Choose either the valley edges of the STEP at model depth or the **ID_CENTER** lines of the DXF at the stated depth from the surface. Applying the depth a second time would cut too deep. DXF layer names include the angle and depth in millimeters. Panel sheet B coordinates already include the flip. For individual solid-stock DXFs, apply the same flip as the part in CAM.

The planner combines profiling and key work when the cutter fits and the stock is shallow. Three cutter diameters is a planning threshold. Check the actual flute length, stick-out, holder, workholding and machine travel in CAM. A smaller profile cutter leaves the original layout spacing intact. V angles are included angles. The minimum cutting diameter assumes a sharp point. For irregular slopes or several different angles, the guide suggests a single [3D finishing tool](https://help.autodesk.com/cloudhelp/ENU/Fusion-CAM/files/3D-SCALLOP-STEPS.htm). Simulate each face and check a scrap joint before committing the sheet.

Machine profiles describe travel. Confirm the spindle, collet and material separately. For Shark routers, check [Next Wave's material guidance](https://nextwaveautomation.zendesk.com/hc/en-us/articles/15306781969947-What-materials-can-I-carve-with-a-Shark-CNC).

### Panel kits

Open **01 - CNC → Setup data**. Use **setups.csv** to find the stock, working face, flip and STEP file count per board. In the corresponding **Sheet 001**, **Sheet 002** or later folder, load all STEP groups for that board together at their saved origin. These are finished solids in cutting position, including the sloped faces. **part-positions.csv** locates every ID on each face and lists its STEP group. File coordinates are millimeters even for inch drawings.

1. **Register the board.** XY zero is the lower left of the working face, Z zero is the stock bottom. Face A follows the outside placement map. Face B puts the inside of the walls up. On a two-face board, machine the decorative bevels on A first and keep the board intact. Roll about the long X axis with repeatable registration. X stays fixed and B Y equals the actual setup width minus A Y. The B files already include this change.
2. **Check the nest.** Verify cutter sweep, clamps, reach, tip geometry and stock thickness. Plan independent retention through the final pass for every piece, including narrow keys. Tabs need cleanup. Leave material while roughing. Clear slots, pockets and engraving before any pass that can release a part.
3. **Finish angles.** Read **edge-operations.csv** for long-point endpoints, depth, run, angle off square and the corresponding full included V angle. A hexagon wall end is 30° off square and its matching V is 60° included. A 45° cap joint takes 90° included. Use the STEP surface to program unmatched angles or varying Voronoi faces. A through miter can also be the release pass. **REF** lines are references only.
4. **Test a joint.** Open-back Auto, U and flat joints can be machined in the nest. Where there is room, paired T-bone arcs clear the closed corners of the slots and U-key openings. Depth is to the flat land. Check the detail cutter in the guide. A warning identifies joints without room for relief. Straight pocket keys have rounded corners in CNC kits. Open-back pocket joints require a separate rim setup after bonding. Choose Auto to avoid that setup. Check bit access for fine lettering and butterfly seats. Dry-fit before repeating.

Mark the IDs and the edge highlighted on the map before moving the pieces. T01-S02 means tile 1, side 2. C1 and B1 are its cap and optional base. For slotted walls, **Setup data → key-schedule.csv** pairs the wall IDs for each key. If **After bonding** is present, use the rim DXFs there for the additional pocket setup.

Use the setup DXFs alongside the nested solids. The sheet-layout and individual DXFs below are alternate references for flat work. Avoid duplicating cuts. See [Autodesk's chamfer setup](https://help.autodesk.com/view/fusion360/ENU/?contextId=2D-CHAMFER-STEPS) and [Vectric's corner relief guide](https://docs.vectric.com/docs/Spark/V1.0/ENU/Help/page/create-fillets/index.html).

### Individual parts

The first CNC export fetches the CAD engine (about 23 MB before compression). STEP generation runs locally. Individual tile files use a local origin, top up. For CNC panels these are optional references. The sheet models already contain all required pieces, including the keys. STEP uses planar faces and analytic circular arcs. The studio preview and optional STL approximate curves with chords.

Use **CUT_OUTSIDE** for profiles, **CUT_OUTSIDE_BLANK** for rectangular blanks, **SLOT_THROUGH** for wall slots and **POCKET_BOTTOM** for pockets. **ID_CENTER** contains open lines for the point of the engraving tool.

Plan views use assembled XY. When flipping around X, mirror Y for the underside setup. Wall faces are viewed from outside with the cap up. Ignore **REF** layers. For open-backed pocket joints, machine the rim after bonding supports. Rim slot corners and number recesses may require smaller tools or secondary finishing. Verify tooling, actual stock, setup and fit in CAM before fabrication.

The machining and panel exports are reference designs. They do not include machine code or certified tolerances.

STEP generation uses [Replicad](https://github.com/sgenoud/replicad) and [replicad-opencascadejs](https://www.npmjs.com/package/replicad-opencascadejs) under the licenses in the app credits. The separately loaded WASM can be replaced and the app rebuilt with the pinned dependencies.
