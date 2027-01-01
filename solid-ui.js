// Light DOM, shared studio header, independent relief and polyhedron drafts.
export const field=(id,title,range=true)=>`<div class="field" id="poly-${id}-field">
 <label class="row" for="poly-${id}"><span id="poly-${id}-title">${title}</span><span class="num"><input type="text" id="poly-${id}" autocomplete="off" spellcheck="false"><span id="poly-${id}-unit"></span></span></label>
 ${range?'<input type="range" id="poly-'+id+'-range" aria-label="'+title+'">':''}</div>`
const close=(id,label)=>'<button class="polyClose" id="'+id+'" aria-label="'+label+'"><i data-lucide="x"></i></button>'
const icon=(id,name,label)=>'<button id="'+id+'" title="'+label+'" aria-label="'+label+'"><i data-lucide="'+name+'"></i></button>'
export function mountSolidControls(){
 const first=document.getElementById('reliefStudio')
 first.insertAdjacentHTML('afterend',`
<main id="polyStudio" aria-label="Polyhedra" hidden>
 <section id="polyWork">
  <div id="polyStage">
   <div id="polyCanvas" aria-label="Polyhedron model"></div>
   <div class="glass" id="polyCamera">
    ${icon('polyFit','scan','Fit to view')}${icon('polyReset','rotate-ccw','Reset view')}
    <button id="polyLabels" aria-pressed="false">Face IDs</button>
   </div>
   <div class="glass" id="polyModes" role="group" aria-label="Polyhedron view">
    <button data-viewer="form">Solid</button><button data-viewer="explode">Explode</button><button data-viewer="assemble">Assemble</button>
   </div>
   <div id="polyCue" aria-live="polite"><span id="polyHint"></span><button id="polyPullHere" hidden></button></div>
   <div class="glass" id="polySpread" hidden><label for="polySeparation">Separation</label><input type="range" min="0" max="100" value="24" id="polySeparation"></div>
   <div class="glass" id="polyTime" hidden>
    ${icon('polyPlay','play','Play assembly')}${icon('polyPrev','skip-back','Previous step')}
    <input type="range" min="0" value="0" step=".01" id="polyStep" aria-label="Assembly progress">
    ${icon('polyNext','skip-forward','Next step')}
    <output id="polyPosition" for="polyStep"></output>
    <button id="polyFollow" title="Turn to show incoming pieces">Follow</button><button id="polyClosure">Last face</button>
   </div>
  </div>
  <div id="polyStrip"><button id="polyCatalog" aria-haspopup="dialog" aria-controls="polyLibrary"><span>Browse solids</span><strong id="polyKind"></strong><i data-lucide="chevron-down"></i></button>
   <div id="polyFavorites" role="group" aria-label="Featured solids"></div></div>
 </section>
 <aside id="polyOptions" aria-label="Polyhedron settings">
  <div class="project">
   <div class="name"><input id="polyName" aria-label="Sculpture name" maxlength="80"><label for="polyName" title="Rename sculpture"><i data-lucide="pencil"></i></label></div>
   <div id="polyInfo"><div><div id="polyCounts"></div><b id="polyBounds" title="Overall width × depth × height"></b></div>
    <div id="polyUnits" role="group" aria-label="Units"><button id="polyMM">mm</button><button id="polyIn">in</button></div>
   </div>
  </div>
  <div class="tabs" id="polyTabs"><button data-poly-tab="Shape">Shape</button><button data-poly-tab="Sculpt">Sculpt</button><button data-poly-tab="Finish">Finish</button><button data-poly-tab="Build">Build</button></div>
  <div id="polyScroll">
   <div id="polyNotice" role="alert" hidden></div>
   <section id="polyShape">
    <button id="polyPiece" aria-haspopup="dialog" aria-controls="polyLab"><svg viewBox="0 0 38 36" fill="none" stroke="currentColor" aria-hidden="true"><path d="m17 2 11 15-11 16L6 17z"/><path d="m21 2 11 15-11 16M13 2 2 17l11 16" opacity=".45"/></svg><span>Start with one piece<small>See what your panel can make</small></span><b>↗</b></button>
    <button id="polyChoose" aria-haspopup="dialog" aria-controls="polyLibrary"></button>
    <div id="polyFamily" hidden>${field('sides','Sides')}${field('aspect','Height / width')}</div>
    ${field('apex','Tip position')}${field('altitude','Triangle height / base')}
    ${field('angle','Diamond angle')}
    <div id="polyTruncate" hidden>${field('trim','Corner cut')}<button id="polyUniform">Equalize edges</button></div>
    <div id="polySizeType" class="polySwitch"><button data-size-by="size">Diameter</button><button data-size-by="edge">Edge</button></div>
    ${field('size','Diameter')}
    <small id="polySizeHint"></small>
    <button id="polyGrow">Sculpt the faces <b>→</b></button>
    <button id="polyQuills" aria-haspopup="dialog" aria-controls="polySnap" hidden>Repeat a 3D piece <b>→</b></button>
    ${field('thickness','Panel thickness')}
    <details id="polyClear"><summary>Seam clearance</summary>${field('gap','Gap across miter')}<small>Leave at zero for direct contact. A gap separates every pair of panels.</small></details>
   </section>
   <section id="polySculpt" hidden>
    <button id="polyQuillStudy" aria-haspopup="dialog" aria-controls="polySnap" hidden>One quill × 30 <b>→</b></button>
    <div class="row"><h3>Crowns</h3><button id="polyFlatten">Clear crowns</button></div>
    <small>Grow a shape from each face. Drag a slider or select a face on the model.</small>
    <div id="polyProfile" class="polySwitch"><button data-profile="Spire">Point</button><button data-profile="Tier">Steps</button><button data-profile="Whorl">Twist</button></div>
    ${field('rise','Crown height')}
    <div id="polyLocal">
     <div class="row"><label for="polyRepeat" id="polyTarget">F01</label><select id="polyRepeat">
      <option value="one">This face</option><option value="opposite">Opposite pair</option><option value="neighbors">Plus neighbors</option>
      <option value="ring">Same ring</option><option value="group">Same pattern</option><option value="all">All faces</option>
     </select></div>
     ${field('local','Pull out')}
     <div class="row"><button id="polyRelease">Follow pattern</button><button id="polyExitLocal">Done</button></div>
    </div>
    <div id="polyOverrides"><small></small><button id="polyUnlock">Reset edits</button></div>
    <label class="row" for="polyPattern"><span>Height pattern</span><select id="polyPattern"></select></label>
    ${field('strength','Variation')}
    ${field('foot','Base width')}${field('tip','Tip width')}${field('steps','Steps')}${field('twist','Twist')}
    <small id="polyFitNote"></small>
   </section>
   <section id="polyFinish" hidden>
    <h3>Surface</h3><div id="polyPalettes"></div>
    <label class="row" for="polyCrownColor"><span>Crown color</span><input type="color" id="polyCrownColor"></label>
    ${field('light','Light level')}
    <div id="polyPaint">
     <h3>Face paint</h3>
     <small id="polyPaintNote"></small>
     <label class="row" for="polyColor"><span>Paint color</span><input type="color" id="polyColor" value="#e8af6c"></label>
     <div class="polyActions"><button id="polyApply">Paint face</button><button id="polyGroup">All of pattern A</button></div>
     <label class="toggle">Paint on click<input id="polyBrush" type="checkbox"></label>
     <div class="polyActions"><button id="polyErase">Reset face</button><button id="polyEraseAll">Reset paint</button></div>
    </div>
   </section>
   <section id="polyBuild" hidden>
    <div class="polySwitch" id="polyMethods"><button data-method="print">3D print</button><button data-method="wood">Wood panels</button></div>
    <div id="polyPrint">
     <button id="polySnapOpen" aria-haspopup="dialog" aria-controls="polySnap">Snap-fit prototype <span>→</span></button>
     <button id="polyPrinter" aria-haspopup="dialog" aria-controls="printerDialog"><span></span><i data-lucide="chevron-down"></i></button>
     <details id="polyBed"><summary id="polyBedSummary">Custom bed &amp; margin</summary>
      <div class="polyActions"><button id="polyCustom">Custom size</button><button id="polyUseBed">Use relief printer</button></div>
      ${field('bed_x','Bed width',false)}${field('bed_y','Bed depth',false)}${field('bed_z','Build height',false)}${field('bedMargin','Margin per edge',false)}
     </details>
     <small id="polyUsable"></small>
     <label class="toggle">Separate plates by color<input type="checkbox" id="polyByColor"></label>
     <small>Print panels outside down. Print crowns separately with the flat base down.</small>
    </div>
    <div id="polyWood"><small>Use measured stock thickness. Trace the outside face from full-size templates. All bevels are measured from square.</small></div>
    <div id="polyBuildStats"></div>
    <div id="polyCheck" role="status"></div>
    <button class="primary" id="polyReviewButton">Export to real life</button>
    <button id="polyLast">Check the final face</button>
   </section>
   <div id="polyInspector">
    <div class="row"><h3 id="polyInspectorTitle">Panel detail</h3><button id="polyDeselect">Clear</button></div>
    <div class="row"><select id="polyPick" aria-label="Inspect a face"></select><button id="polyFocus" title="View selected face head on">Face on</button></div>
    <div id="polyUnit" hidden></div>
    <div id="polyDetail"></div>
   </div>
  </div>
  <div id="polySaved" role="status"></div>
 </aside>
</main>
<dialog id="polyLab" aria-labelledby="polyLabTitle">
 <div class="polyDialogHead"><div><small>Polyhedra</small><h2 id="polyLabTitle">Start with one piece</h2></div>${close('polyLabClose','Close face designer')}</div>
 <div id="polyLabBody">
  <div id="polyLabEditor">
   <button id="polyLabQuills" aria-haspopup="dialog" aria-controls="polySnap">Repeat one 3D piece · Quills <b>→</b></button>
   <div id="polyLabFace" role="group" aria-label="Starting face" class="polySwitch">
    <button data-profile-face="diamond">Diamond</button><button data-profile-face="triangle">Triangle</button><button data-profile-face="free">Free triangle</button>
    <button data-profile-face="kite">Kite</button><button data-profile-face="rectangle">Rectangle</button><button data-profile-face="regular">Polygon</button>
   </div>
   <div id="polyLabSplit">
    <div><div id="polyLabDrawing"></div><small id="polyLabGesture">Drag the dot</small></div>
    <div id="polyLabInspect"><div id="polyLabUnit"></div><small id="polyLabTurn">Drag to turn</small></div>
   </div>
   ${field('labEdge','Edge length')}${field('labAngle','Angle')}${field('labRatio','Height / width')}${field('labSides','Sides')}
   ${field('labApex','Tip position')}${field('labAltitude','Triangle height / base')}
   <div id="polyLabSnaps" class="polyActions"></div>
   <h3>Repeat on matching faces</h3>
   <div id="polyLabStyle" class="polySwitch"><button data-lab-style="flat">Flat</button><button data-lab-style="spire">Point</button><button data-lab-style="step">Steps</button><button data-lab-style="twist">Twist</button></div>
   ${field('labRise','Crown height')}
   <details id="polyLabFine" hidden><summary>Refine the crown</summary>
    ${field('labFoot','Base width')}${field('labTip','Tip width')}${field('labSteps','Steps')}${field('labTwist','Twist')}
   </details>
   ${field('labThickness','Panel thickness',false)}
   <small id="polyLabNote"></small>
  </div>
  <div id="polyLabResults"><div id="polyLabStatus" role="status"></div><small id="polyLabTurnHint">Drag a solid to turn it · Select to open</small><div id="polyLabCards"></div></div>
 </div>
</dialog>
<dialog id="polyLibrary" aria-labelledby="polyLibraryTitle">
 <div class="polyDialogHead"><h2 id="polyLibraryTitle">Choose a solid</h2>${close('polyCatalogClose','Close solids')}</div>
 <div id="polyChoices"></div>
</dialog>
<dialog id="polyReview" aria-labelledby="polyReviewTitle">
 <div class="polyDialogHead"><div><small id="polyMethodTitle"></small><h2 id="polyReviewTitle">Export review</h2></div>${close('polyReviewClose','Close export review')}</div>
 <div id="polyReviewBody">
  <div id="polySummary"></div><div id="polyReviewIssue"></div>
  <div id="polyMap">
   <div class="polyMapHead"><select id="polyPlate" aria-label="Choose a plate"></select><span id="polyPlateInfo"></span></div>
   <div id="polyPlateDrawing"></div>
  </div>
  <div id="polyReviewText"></div>
  <button id="polySnapReview" aria-haspopup="dialog" aria-controls="polySnap">Try the snap-fit prototype →</button>
  <div class="polyReviewActions"><button id="polyGuide">Build guide PDF</button><button id="polyTest">Joint test</button></div>
  <div id="polyFeedback" role="status"></div>
 </div>
 <div class="polyReviewFoot"><button id="polyEdit">Edit build</button><button id="polyKit" class="primary">Download kit</button></div>
</dialog>
<dialog id="polySnap" aria-labelledby="polySnapTitle">
 <div class="polyDialogHead"><div><small>Quills · 3D print prototype</small><h2 id="polySnapTitle">One piece, repeated</h2></div>${close('polySnapClose','Close prototype')}</div>
 <div class="snapBody">
  <div class="snapGroup" role="group" aria-label="Prototype size">
   <button data-snap="form">Shape</button><button data-snap="joint">One joint</button><button data-snap="pilot">Five seats</button><button data-snap="frame">Full frame</button>
  </div>
  <div class="snapStage">
   <div id="polySnapCanvas"></div>
   <button id="polySnapPress" aria-pressed="false">Show sleeve</button>
   <button id="polySnapSeparate" aria-pressed="false">Explode</button>
   <button id="polySnapReset">Reset view</button>
   <div id="polySnapLoading" role="status"></div>
  </div>
  <div id="polySnapShape" hidden>
   <div class="snapGroup" role="group" aria-label="Copies of the same quill">
    <button data-copies="1">One</button><button data-copies="3">× 3</button><button data-copies="5">× 5</button><button data-copies="30">× 30</button>
   </div>
   <div class="snapProfile">
    <label for="polySnapRise">Rise <output id="polySnapHeight"></output><input type="range" id="polySnapRise" step=".5"></label>
    <label for="polySnapTip">Tip width <output id="polySnapWidth"></output><input type="range" id="polySnapTip" step="1"></label>
   </div>
  </div>
  <div id="polySnapControls" class="snapControls">
   <button id="polySnapPlay">Play</button>
   <input id="polySnapStep" aria-label="Snap assembly progress" type="range" min="0" max="5" step=".005">
   <button id="polySnapSpread" aria-pressed="false">Explode</button>
   <button id="polySnapLast">Last seat</button>
  </div>
  <div id="polySnapHint"></div>
  <div class="snapNote"><div><b id="polySnapLabel"></b><p id="polySnapNote"></p></div>
   <label for="polySnapFit">Clip fit<select id="polySnapFit"><option value="0">A · Light</option><option value="1">B · Medium</option><option value="2">C · Firm</option></select></label>
  </div>
  <div id="polySnapInfo" role="status"></div>
 </div>
 <div class="polyReviewFoot"><span id="polySnapSize"></span><button id="polySnapDownload" class="primary">Download test</button></div>
</dialog>`)
 // The printer picker is used from both workspaces. Its original parent
 // is hidden while a solid is open.
 document.body.append(document.getElementById('printerDialog'))
}
