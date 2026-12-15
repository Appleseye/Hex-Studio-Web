// Embed bytes, never local paths. No fetch, CDNs or access to a parent window.
export function inspector({items,files,skips,inch},script){
 const bytes={}
 for(const {file} of items){
  let raw=''
  for(let i=0;i<files[file].length;i+=8192)raw+=String.fromCharCode(...files[file].subarray(i,i+8192))
  bytes[file]=btoa(raw)
 }
 const data=JSON.stringify({items,files:bytes,skips,inch}).replaceAll('<','\\u003c')
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hex Studio · Jig bench</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#352e29;background:#ece5d8;font:15px/1.45 system-ui,sans-serif}
main{display:grid;grid-template-columns:minmax(0,1fr) clamp(312px,30vw,392px);height:100dvh}
#stage{position:relative;min-height:280px;overflow:hidden;background:radial-gradient(ellipse at 50% 44%,#39454c,#162127 87%);color:#f7f3ec}
canvas{display:block;touch-action:none;cursor:grab}canvas:active{cursor:grabbing}
header,footer{position:absolute;left:4%;right:4%;display:flex;align-items:center;justify-content:space-between;gap:10px}
header{top:20px}footer{bottom:20px;font-size:12px;color:#e5dfd4;pointer-events:none}
header b{color:#f4c6a1;font-size:16px;letter-spacing:-.5px}
#motion{position:absolute;bottom:43px;left:50%;transform:translateX(-50%);background:#132228ee;padding:10px 18px;border-radius:12px;max-width:96%;white-space:nowrap}#motion input{vertical-align:middle;width:min(37vw,300px);accent-color:#f4b37e}#motion output{display:inline-block;width:42px;text-align:right}
nav{display:flex;gap:2px;padding:4px;background:#10191eab;border:1px solid #ffffff29;border-radius:9px}
button,select,label{font:inherit;cursor:pointer;color:inherit;border:0;border-radius:6px;padding:9px 12px;background:none;font-size:13px;font-weight:600}
button:disabled{opacity:.4}button:hover,label:hover{background:#ffffff28}button[aria-pressed=true]{background:#f4e6ce;color:#2b3438}
aside{padding:22px 24px;overflow:auto}small,#caption{font:600 11px/1.4 monospace;letter-spacing:1px;text-transform:uppercase}
#sequence{margin:14px 0}#sequence nav{margin-top:5px;background:#d7cebd}#sequence button{font-size:12px;flex:1;padding:7px 4px}
#sequence button[aria-pressed=true]{background:#295956;color:white}#sequence button:hover{background:#efeadc;color:#25423c}
select{display:block;width:100%;padding:13px;background:#fff9ed;border:1px solid #cfc2b2;margin:9px 0 26px}
h1{font-size:29px;letter-spacing:-1.2px;line-height:1.12;margin:6px 0 12px;overflow-wrap:anywhere}
#number,#notice{color:#8a391e}#dims{font:15px monospace}#count{font-weight:650;margin-top:20px}
#refs,#tip,#skips{font-size:13px;color:#64584b;overflow-wrap:anywhere}#refs{max-height:80px;overflow:auto}
#legend{font-size:14px;color:#804120}#note{border-top:1px solid #cabdaa;padding-top:18px}#tip{border-left:3px solid #ba7042;padding-left:12px}
#save,label{display:block;text-align:center;width:100%;padding:13px;border:1px solid #bfafa1;margin-top:9px}
#save{background:#833d26;color:white}#save:hover{background:#99472c}
@media(max-width:760px){main{display:block;height:auto}#stage{height:51dvh;position:sticky;top:0}aside{padding:18px}header{top:10px}header b{display:none}footer{bottom:10px}footer span:last-child{display:none}select{margin-bottom:14px}button{padding:8px 5px;font-size:12px}header{gap:2px;left:2%;right:2%}h1{font-size:24px}}
</style>
<main><section id="stage"><header><b>Hex Studio</b><nav><button data-mode="part">STL</button><button data-mode="use">On wood</button><button data-mode="apart">Exploded</button><button data-mode="marks" hidden>Marks</button><button data-mode="ring" hidden>Ring</button></nav><button id="home">Fit view</button></header>
<div id="motion" hidden>Closed <input id="tilt" aria-label="Wall tilt" type="range" min="0" max="8" step=".25" value="8"> Open <output id="degrees">8°</output></div><footer><span id="caption"></span><span>Drag to orbit · Scroll or pinch to zoom</span></footer></section>
<aside><small>Workshop / Jig bench</small><select id="part" aria-label="Select jig"></select><small id="number"></small><h1 id="title"></h1><div id="dims"></div>
<div id="count"></div><div id="heights" hidden><small>Outside wall height</small><select aria-label="Outside wall height" id="wallChoice"></select><small id="rowInfo"></small></div><div id="sequence" hidden><small>Fit the ring</small><nav><button data-step="0">Walls</button><button data-step="1">Shoes</button><button data-step="2">Lower band</button><button data-step="3">Both</button></nav></div><div id="refs"></div><p id="legend"></p><p id="note"></p><p id="tip"></p>
<button id="save">Download this STL</button><label for="file">Open a binary STL</label><input hidden type="file" accept=".stl" id="file"><p id="notice" role="status"></p><p id="skips"></p></aside></main>
<script id="data" type="application/json">${data}</script><script type="module">${script.replace(/<\/script/gi,'<\\/script')}</script></html>`
}