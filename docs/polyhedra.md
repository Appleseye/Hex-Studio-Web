# Design a polyhedron

[Open Quills](https://appleseye.github.io/Hex-Studio-Web/?polyhedra=quills). Each point, base and socket prints as a single piece. Thirty copies click onto a hidden frame using separate spring clips. The numbers on the assembly map identify the seats. Any quill fits any seat.

## Shape one piece

1. In **Shape**, show **1** copy. Drag **Quill height** or **Tip width**, then turn the piece over to see its socket.
2. Show **3** copies to see the wide corners meet. Show **5** to see the sharp corners meet. Switch to **All 30** to see both arrangements on one sculpture. The preview count leaves the print quantity unchanged.
3. Set **Shell diameter** across the underlying shell. The points extend beyond this diameter. **Base thickness** controls the diamond beneath each point.
4. Set color and lighting in **Finish**. Use **Explode** to reveal the frame and **Assemble** to step through the insertion order.

## Test the final opening

Choose your printer and check the bed margin in **Build**. **Export to real life** opens **Full frame**. Start with the smaller kits to check the fit before using a full frame's worth of filament.

| Kit | What to check |
| --- | --- |
| **One joint** | Print one seat, the socket sample, the pusher and clip A. Try the pins without the clip first. The short fork engages the seat, the long fork catches inside the socket. Both catches should relax and the base should sit flush. A fitted clip can be hard to remove. |
| **Five seats** | The test frame holds the final quill and its four neighbors. Before fitting any clips, tape F26–F29 in place. Lower F30 into the opening and lift it straight back out. Stop if it binds. |
| **Full frame** | Check access for removing supports from the ribs and slots. Fit every clip before seating the first quill. Follow the seat map to F30. Use the sleeve to press on the slopes while keeping the tip clear. A second sleeve can support F01 on the opposite side. |

Read **00 - Start here.txt** in each ZIP. Slice the supplied STLs at 100% in millimeters and check the support paths. The full model checks all 435 pairs of quills for clearance along straight insertion paths. Printed tolerances, clip strength, durability and support removal still need bench tests.

## Make a flat panel shell

[Start with one piece](https://appleseye.github.io/Hex-Studio-Web/?polyhedra=piece) to find shells that fit an outline. Try **Diamond** and drag the dot to change the angle. **Golden** restores the exact angle. Drag a result to turn it or use the arrow keys. Press Home to reset the view.

A golden diamond makes a 30-panel **Rhombic triacontahedron** with one bevel pattern. The **Golden dodecahedron** uses the same outline on 12 faces with four bevel patterns. Check the result labels for mirrored pieces, additional faces or changes to the outline.

The search compares outside outlines at zero seam clearance. If the miters meet inside a panel, try a longer edge or a thinner panel.

- For **3D print**, check the bed size and margin. Print the panels exterior down at 100% in millimeters.
- For **Wood panels**, enter the measured stock thickness and keep the gap at zero for direct contact. Check both scale bars on the full-size templates. Bevels are measured from square. Shapes with extra corner cuts require printing.

Choose **Export to real life → Joint test** to try a bevel pair in your material. Brace the panels and dry-fit the whole shell before gluing.

## Keep your design

**Reliefs** and **Solids** keep separate drafts in this browser. Choose **Save → Save version** to keep a design and find its numbered versions in **Open**. To switch devices, use **Save → Download design** and reopen the `.hex.json` file with **Open → Browse files**.
