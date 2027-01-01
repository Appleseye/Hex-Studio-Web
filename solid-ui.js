// Light DOM, shared studio header, independent relief and polyhedron drafts.
export const field=(id,title,range=true)=>`<div class="field" id="poly-${id}-field">
 <label class="row" for="poly-${id}"><span id="poly-${id}-title">${title}</span><span class="num"><input type="text" id="poly-${id}" autocomplete="off" spellcheck="false"><span id="poly-${id}-unit"></span></span></label>
 ${range?'<input type="range" id="poly-'+id+'-range" aria-label="'+title+'">':''}</div>`
const close=(id,label)=>'<button class="polyClose" id="'+id+'" aria-label="'+label+'"><i data-lucide="x"></i></button>'
const icon=(id,name,label)=>'<button id="'+id+'" title="'+label+'" aria-label="'+label+'"><i data-lucide="'+name+'"></i></button>'
export function mountSolidControls(){
 const first=document.getElementById('reliefStudio')
 first.insertAdjacentHTML('afterend',`
<main id="polyStudio" aria-label="Solids" hidden>
 <section id="polyWork">
  <div id="polyStage">
   <div id="polyCanvas" aria-label="Solid model"></div>
   <div id="polyLoading" role="status" hidden></div>
   <div id="polyModes">
    <button data-viewer="form">3D view</button><button data-viewer="explode">Explode</button><button data-viewer="assemble">Assemble</button>
   </div>
   <div id="polyCue" aria-live="polite"><span id="polyHint"></span></div>
   <div class="glass" id="polySpread" hidden><label for="polySeparation">Separation</label><input type="range" min="0" max="100" value="24" id="polySeparation"></div>
   <div class="glass" id="polyTime" hidden>
    ${icon('polyPlay','play','Play assembly')}${icon('polyPrev','skip-back','Previous step')}
    <input type="range" min="0" value="0" step=".01" id="polyStep" aria-label="Assembly progress">
    ${icon('polyNext','skip-forward','Next step')}
    <output id="polyPosition" for="polyStep"></output>
    <button id="polyFollow" title="Turn to show incoming pieces">Follow</button><button id="polyClosure">Last face</button>
   </div>
  </div>
  <div class="tray" id="polyStrip">
   <button id="polyCatalog" aria-haspopup="dialog" aria-controls="polyLibrary"><strong>Browse solids</strong><span id="polyKind"></span><i data-lucide="chevron-down"></i></button>
   <div class="trayTitle">Studies</div>
   <div id="polyFavorites" role="group" aria-label="Featured solids"></div>
   <button id="polyNew" aria-haspopup="dialog" aria-controls="polyLab"><i data-lucide="plus"></i>New</button>
  </div>
 </section>
 <aside id="polyOptions" aria-label="Solid settings">
  <div class="project">
   <div class="name"><input id="polyName" aria-label="Sculpture name" maxlength="80"><label for="polyName" title="Rename sculpture"><i data-lucide="pencil"></i></label></div>
   <div id="polyInfo"><div id="polyCounts"></div><b id="polyBounds" title="Overall width × depth × height"></b>
    <div id="polyUnits" role="group" aria-label="Units"><button id="polyMM">mm</button><button id="polyIn">in</button></div>
   </div>
  </div>
  <div class="tabs" id="polyTabs" role="group" aria-label="Design settings"><button data-poly-tab="Shape" aria-controls="polyShape">Shape</button><button data-poly-tab="Finish" aria-controls="polyFinish">Finish</button><button data-poly-tab="Build" aria-controls="polyBuild">Build</button></div>
  <div id="polyScroll">
   <div id="polyNotice" role="alert" hidden></div>
   <section id="polyShape">
    <label class="row" for="polyChoose">Solid</label>
    <button id="polyChoose" aria-haspopup="dialog" aria-controls="polyLibrary"></button>
    <div id="polyQuillFields" hidden>
     <div class="row"><label>Preview</label><small>30 identical pieces</small></div>
     <div class="polySwitch" id="polyCopies" role="group" aria-label="Preview copies of one quill">
      <button data-copies="1">1</button><button data-copies="3">3</button><button data-copies="5">5</button><button data-copies="30">All 30</button>
     </div>
     ${field('quillRise','Quill height')}${field('quillTip','Tip width')}
    </div>
    <div id="polyFamily" hidden>${field('sides','Sides')}${field('aspect','Height / width')}</div>
    ${field('apex','Tip position')}${field('altitude','Triangle height / base')}
    ${field('angle','Diamond angle')}
    <div id="polyTruncate" hidden>${field('trim','Corner cut')}<button id="polyUniform">Equalize edges</button></div>
    <div id="polySizeType" class="polySwitch"><button data-size-by="size">Diameter</button><button data-size-by="edge">Edge</button></div>
    ${field('size','Diameter')}
    <small id="polySizeHint"></small>
    ${field('thickness','Panel thickness')}
    <details id="polyClear"><summary>Seam clearance</summary>${field('gap','Gap across miter')}<small>Leave at zero for direct contact. A gap separates every pair of panels.</small></details>
    <button id="polyPiece" aria-haspopup="dialog" aria-controls="polyLab">Start with one piece <b>↗</b></button>
   </section>
   <section id="polyFinish" hidden>
    <h3>Surface</h3><div id="polyPalettes"></div>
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
    <label class="row" id="polyMethodLabel">Manufacturing method</label>
    <div id="polyQuillMethod" hidden>3D print · Snap-fit frame</div>
    <div class="polySwitch" id="polyMethods"><button data-method="print">3D print</button><button data-method="wood">Wood panels</button></div>
    <div id="polyPrint">
     <button id="polyPrinter" aria-haspopup="dialog" aria-controls="printerDialog"><span></span><i data-lucide="chevron-down"></i></button>
     <details id="polyBed"><summary id="polyBedSummary">Custom bed &amp; margin</summary>
      <div class="polyActions"><button id="polyCustom">Custom size</button><button id="polyUseBed">Use relief printer</button></div>
      ${field('bed_x','Bed width',false)}${field('bed_y','Bed depth',false)}${field('bed_z','Build height',false)}${field('bedMargin','Margin per edge',false)}
     </details>
     <small id="polyUsable"></small>
     <div id="polyPlateOptions">
      <label class="toggle">Separate plates by color<input type="checkbox" id="polyByColor"></label>
      <small>Print panels outside down.</small>
     </div>
    </div>
    <div id="polyWood"><small>Use measured stock thickness. Trace the outside face from full-size templates. All bevels are measured from square.</small></div>
    <div id="polyBuildStats"></div>
    <div id="polyCheck" role="status"></div>
    <button class="primary" id="polyReviewButton">Export to real life</button>
    <button id="polyLast">Check the final face</button>
   </section>
   <label class="toggle" id="polyLabelRow" for="polyLabels">Show face IDs<input type="checkbox" id="polyLabels"></label>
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
 <div class="polyDialogHead"><div><small>Solids</small><h2 id="polyLabTitle">Start with one piece</h2></div>${close('polyLabClose','Close face designer')}</div>
 <div id="polyLabBody">
  <div id="polyLabEditor">
   <button id="polyLabQuills">Open Quills <b>→</b></button>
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
   ${field('labThickness','Panel thickness',false)}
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
  <div class="polyReviewActions"><button id="polyGuide">Build guide PDF</button><button id="polyTest">Joint test</button></div>
  <div id="polyFeedback" role="status"></div>
 </div>
 <div class="polyReviewFoot"><button id="polyEdit">Edit build</button><button id="polyKit" class="primary">Download kit</button></div>
</dialog>
<dialog id="polySnap" aria-labelledby="polySnapTitle">
 <div class="polyDialogHead"><div><small><span id="polySnapPrinter"></span></small><h2 id="polySnapTitle">Export to real life</h2></div>${close('polySnapClose','Close export review')}</div>
 <div class="snapBody">
  <div class="snapGroup" role="group" aria-label="Print kit">
   <button data-snap="frame">Full frame</button><button data-snap="joint">One joint</button><button data-snap="pilot">Five seats</button>
  </div>
  <div class="snapStage">
   <div id="polySnapCanvas"></div>
   <button id="polySnapPress" aria-pressed="false">Show sleeve</button>
   <button id="polySnapReset">Reset view</button>
   <div id="polySnapLoading" role="status"></div>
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
 <div class="polyReviewFoot"><button id="polySnapEdit">Edit build</button><span id="polySnapSize"></span><button id="polySnapDownload" class="primary">Download test</button></div>
</dialog>`)
 // The printer picker is used from both workspaces. Its original parent
 // is hidden while a solid is open.
 document.body.append(document.getElementById('printerDialog'))
 const stage=document.getElementById('stage')
 const content=document.getElementById('polyStage')
 content.hidden=true
 stage.prepend(content)
 document.querySelector('#polyModes [data-viewer=form]').prepend(document.querySelector('#modes [data-mode="3D"] svg').cloneNode(true))
 document.getElementById('expand').before(document.getElementById('polyModes'))
}
