# Design a polyhedron

[Start with one piece](https://appleseye.github.io/Hex-Studio-Web/?polyhedra=piece) to find a shell that fits your panel. To try sculpting right away, open [Quills](https://appleseye.github.io/Hex-Studio-Web/?polyhedra=quills) and skip to step 3.

## Try a golden diamond

1. In **Polyhedra → Shape → Start with one piece**, choose **Diamond**. Drag the dot to change the angle. Choose **Golden** to restore the exact angle.
2. Choose **Point**. Drag any result to turn it, or use the arrow keys and press Home to reset the view. Open **Rhombic triacontahedron** under **All faces match**. Its 30 diamonds share one bevel pattern. The **Golden dodecahedron** uses the same outline on 12 faces but needs four bevel patterns.
3. In **Sculpt**, select a face and drag the gold handle to raise its crown. Choose **Plus neighbors** and drag again. These heights stay fixed when you change **Height pattern**. Choose **Follow pattern** to release them.
4. Turn on **Face IDs** and use **Explode** to see the separate panels and crowns. **Assemble → Last face** shows the opening just before the shell closes.

The search compares exterior outlines in the studio library at zero seam clearance. Some results need mirrored pieces, additional shapes or a change to the outline. If the miters meet inside a panel, try a longer edge or reduce **Shape → Panel thickness**.

## Can you fit the last quill?

[Open the Quills snap-fit prototype](https://appleseye.github.io/Hex-Studio-Web/?polyhedra=quills-snap) or choose **Quills** from the featured solids. Adjust the rise and tip of a single piece. Choose **× 3** to see three wide corners meet or **× 5** to see five sharp corners meet. Both groups occur in the same 30-piece sculpture. The five-seat closure test uses a different group, a central quill and its four neighbors.

Print the same quill STL 30 times. Each one has a socket in the base. A separate spring clip holds it to an open frame. F-numbers on the map identify seats, so you can pick up any copy. Closing the prototype returns to **Sculpt** where optional crowns and the original glue-up kit are still available.

1. **One joint** shows both catches in section. Print one seat, the socket sample, the pusher and clip A. Check the pins without a clip first. The short fork snaps into the frame. The long fork catches inside the quill. Expect the test to be hard to undo.
2. **Five seats** recreates the final opening. With no clips fitted, tape F26–F29 to the pins and try F30. It must seat and lift straight back out. Clear all support and test each clip while you can still see behind the seat. **Show sleeve** shows where to apply pressure.
3. **Full frame** checks all 435 pairs for straight insertion clearance. Use **Last seat** to see F30 surrounded by its four neighbors. The second sleeve supports F01 on the opposite side. **Explode** keeps the current scale, and **Fit** reframes the main view.

The sleeve requires a straight taper. Use the original 8-inch Quills study to start. These are geometric checks. The spring force, printed tolerances, support removal and resistance to breakage still need bench tests. Read **00 - Start here.txt** in each ZIP before printing.

## Keep your design

**Reliefs** and **Polyhedra** keep separate drafts in this browser. Opening the Quills link preserves your polyhedron draft until you edit the example. Choose **Save → Save version** on a design you want to keep. Find numbered versions in **Open**. To switch devices, use **Save → Download design** and reopen the `.hex.json` file with **Open → Browse files**.

## Check the build

In **Shape**, enter the measured panel thickness. **Diameter** measures the shell before crowns. The dimensions under the design name include them.

- **Build → 3D print** — Check the bed size and margin. Print the plate STLs at 100% in millimeters. Keep panels exterior down and crowns flat base down.
- **Build → Wood panels** — Choose **Sculpt → Clear crowns** and set the seam gap to zero. Shapes with extra corner cuts require printing. Check both scale bars on the full-size templates. Bevels are measured from square.

A closed model can still have gaps when built. Use **Export to real life → Joint test** to try a bevel pair in your material. Check the slicer preview or tool range. Choose **Download kit** for the parts, guide and editable design. Dry-fit the whole shell with supports before gluing. Once it cures, match each crown to its panel by number, such as **C01** to **F01**.
