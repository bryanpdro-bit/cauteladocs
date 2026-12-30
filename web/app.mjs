import {buildPDF,maskPixels,validateRect} from "./pdf-export.mjs";
const $=id=>document.getElementById(id),status=s=>$("status").textContent=s;
import {PackedBinaryDataFactory} from "./pdf-assets.mjs";
const MAX_BYTES=40*1024*1024,MAX_PIXELS=16_000_000,MAX_TOTAL_PIXELS=160_000_000;
let pdfjsPromise=null,source=null,pageIndex=0,masks=[],reviewed=new Set(),busy=false,base=null,drag=null;
async function pdfjs(){if(!pdfjsPromise)pdfjsPromise=import("./vendor/pdf.min.mjs").then(m=>{m.GlobalWorkerOptions.workerSrc=new URL("./vendor/pdf.worker.min.mjs",import.meta.url).href;return m;});return pdfjsPromise;}
function makeCanvas(w,h){if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>MAX_PIXELS)throw new Error("Página demasiado grande");const c=document.createElement("canvas");c.width=w;c.height=h;const ctx=c.getContext("2d",{alpha:false});if(!ctx)throw new Error("Canvas no disponible");ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);return c;}
function dispose(){source?.doc?.destroy().catch(()=>{});source?.bitmap?.close();source=null;base=null;masks=[];reviewed.clear();drag=null;pageIndex=0;$("canvas").width=1;$("canvas").height=1;$("editor").hidden=true;$("file").value="";$("outline").hidden=true;update();}
function current(){return masks[pageIndex]??[];}
function update(){
 const active=!!source,total=source?.count??0,marked=reviewed.size,maskCount=masks.reduce((n,r)=>n+r.length,0);
 for(const id of ["file","demo","close","prev","next","undo","review","add","pdf","png"])$(id).disabled=busy;
 if(active){$("page").textContent=(pageIndex+1)+" / "+total;$("reviewCount").textContent=marked+" / "+total+" páginas revisadas · "+maskCount+" máscaras";$("review").textContent=reviewed.has(pageIndex)?"Página revisada ✓":"Marcar página revisada";}
 $("prev").disabled=busy||!active||pageIndex===0;$("next").disabled=busy||!active||pageIndex===total-1;
 $("undo").disabled=busy||!active||!current().length;$("review").disabled=busy||!active||reviewed.has(pageIndex);
 $("pdf").disabled=busy||!active||marked!==total||maskCount===0;$("png").disabled=$("pdf").disabled||total!==1;
}
function setBusy(v){busy=v;update();}
async function render(i){
 if(source.kind==="pdf"){
   const p=await source.doc.getPage(i+1),v=p.getViewport({scale:1});
   if(!Number.isFinite(v.width*v.height)||v.width<1||v.height<1||v.width>14400||v.height>14400)throw new Error("Dimensiones PDF no admitidas");
   const factor=Math.min(2,Math.sqrt(MAX_PIXELS/(v.width*v.height))*.98),viewport=p.getViewport({scale:factor});
   const c=makeCanvas(Math.max(1,Math.ceil(viewport.width)),Math.max(1,Math.ceil(viewport.height)));
   await p.render({canvasContext:c.getContext("2d",{alpha:false}),canvas:c,viewport,background:"#ffffff"}).promise;
   return {canvas:c,width:v.width,height:v.height};
 }
 if(source.kind==="demo"){const c=makeCanvas(1000,700),ctx=c.getContext("2d");ctx.fillStyle="#193a30";ctx.font="bold 38px sans-serif";ctx.fillText("DOCUMENTO FICTICIO",60,85);ctx.font="25px sans-serif";ctx.fillText("Nombre: Elena Ejemplo",60,160);ctx.fillText("DNI: 12345678",60,215);ctx.fillText("Correo: ejemplo@example.invalid",60,270);ctx.fillStyle="#516b5c";ctx.font="22px sans-serif";ctx.fillText("Este documento solo sirve para practicar.",60,380);return {canvas:c,width:750,height:525};}
 const b=source.bitmap,f=Math.min(1,Math.sqrt(MAX_PIXELS/(b.width*b.height))*.98);
 const c=makeCanvas(Math.max(1,Math.floor(b.width*f)),Math.max(1,Math.floor(b.height*f)));c.getContext("2d").drawImage(b,0,0,c.width,c.height);return {canvas:c,width:Math.min(14400,c.width*0.75),height:Math.min(14400,c.height*0.75)};
}
function draw(){if(!base)return;const c=$("canvas");c.width=base.canvas.width;c.height=base.canvas.height;const ctx=c.getContext("2d",{alpha:false});ctx.drawImage(base.canvas,0,0);maskPixels(ctx,c.width,c.height,current());update();}
async function loadPage(i){if(busy||!source)return;setBusy(true);try{const r=await render(i);pageIndex=i;base=r;draw();status("Página "+(i+1)+" lista. Dibuja máscaras y revisa el resultado.");}catch(e){status("No se pudo mostrar la página: "+e.message);}finally{setBusy(false);}}
async function open(file){
 if(busy)return;dispose();setBusy(true);status("Abriendo archivo localmente…");
 try{
   if(file.size>MAX_BYTES||file.size<1)throw new Error("El archivo supera el límite o está vacío");
   const b=new Uint8Array(await file.slice(0,16).arrayBuffer());
   if(new TextDecoder().decode(b).startsWith("%PDF-")){
     const lib=await pdfjs();
     const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,enableXfa:false,useWorkerFetch:false,BinaryDataFactory:PackedBinaryDataFactory,
       cMapUrl:new URL("./vendor/cmaps/",import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL("./vendor/standard_fonts/",import.meta.url).href,wasmUrl:new URL("./vendor/wasm/",import.meta.url).href,iccUrl:new URL("./vendor/iccs/",import.meta.url).href,maxImageSize:MAX_PIXELS});
     let doc;try{doc=await task.promise;}catch(e){await task.destroy().catch(()=>{});throw e;}
     if(doc.numPages<1||doc.numPages>60){await doc.destroy();throw new Error("PDF de más de 60 páginas");}
     source={kind:"pdf",doc,count:doc.numPages,name:file.name};
   }else{
     const png=b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71,jpeg=b[0]===255&&b[1]===216,webp=new TextDecoder().decode(b.subarray(0,4))==="RIFF"&&new TextDecoder().decode(b.subarray(8,12))==="WEBP";
     if(!png&&!jpeg&&!webp)throw new Error("Formato no admitido; usa PDF, PNG, JPG o WebP");
     // Only static image output; browser bitmap decoding uses the first frame.
     const bitmap=await createImageBitmap(file);if(bitmap.width*bitmap.height>MAX_PIXELS){bitmap.close();throw new Error("Imagen supera 16 millones de píxeles");}
     source={kind:"image",bitmap,count:1,name:file.name};
   }
   masks=Array.from({length:source.count},()=>[]);base=await render(0);$("fileName").textContent=source.name;$("editor").hidden=false;draw();status("Abierto. Revisa y oculta los datos visibles.");
 }catch(e){dispose();status("No se pudo abrir: "+e.message);}finally{setBusy(false);}
}
function addRect(r){if(busy||!source||!base)return;try{validateRect(r);current().push(r);reviewed.delete(pageIndex);draw();status("Máscara añadida. Revisa la página.");}catch(e){status(e.message);}}
function point(e){const r=$("canvas").getBoundingClientRect(),clamp=x=>Math.max(0,Math.min(1,x));return [clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)];}
function rect(a,b){return [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];}
$("canvas").addEventListener("pointerdown",e=>{if(busy||!base||e.button!==0)return;e.preventDefault();drag=point(e);$("canvas").setPointerCapture(e.pointerId);});
$("canvas").addEventListener("pointermove",e=>{if(!drag)return;const [a,b,c,d]=rect(drag,point(e)),o=$("outline");o.hidden=false;o.style.left=(a*100)+"%";o.style.top=(b*100)+"%";o.style.width=((c-a)*100)+"%";o.style.height=((d-b)*100)+"%";});
$("canvas").addEventListener("pointerup",e=>{if(!drag)return;const r=rect(drag,point(e));drag=null;$("outline").hidden=true;if((r[2]-r[0])>0.002&&(r[3]-r[1])>0.002)addRect(r);});
$("canvas").addEventListener("pointercancel",()=>{drag=null;$("outline").hidden=true;});
$("file").addEventListener("change",()=>{const f=$("file").files[0];if(f)open(f);});
$("demo").addEventListener("click",async()=>{if(busy)return;dispose();source={kind:"demo",count:1,name:"Ejemplo ficticio"};masks=[[]];base=await render(0);$("fileName").textContent=source.name;$("editor").hidden=false;draw();status("Ejemplo ficticio. Cubre los datos antes de descargar.");});
$("close").addEventListener("click",()=>{dispose();status("Documento cerrado; no se conservan datos en la aplicación.");});
$("prev").addEventListener("click",()=>loadPage(pageIndex-1));$("next").addEventListener("click",()=>loadPage(pageIndex+1));
$("undo").addEventListener("click",()=>{if(current().length){current().pop();reviewed.delete(pageIndex);draw();status("Máscara eliminada.");}});
$("review").addEventListener("click",()=>{reviewed.add(pageIndex);update();status("Página marcada como revisada.");});
$("add").addEventListener("click",()=>addRect(["x1","y1","x2","y2"].map(id=>Number($(id).value)/100)));
function blobFrom(canvas,type,quality){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("No se pudo codificar la página")),type,quality));}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
async function exportFile(png){
 if(busy||!source||reviewed.size!==source.count||!masks.some(r=>r.length)||png&&source.count!==1)return;
 setBusy(true);status("Generando copia nueva…");try{
   if(png){const r=await render(0),c=r.canvas;maskPixels(c.getContext("2d"),c.width,c.height,masks[0]);const blob=await blobFrom(c,"image/png");download(blob,"CautelaDocs-redacted.png");}
   else{const pages=[];let pixels=0;for(let i=0;i<source.count;i++){status("Reconstruyendo página "+(i+1)+" / "+source.count+"…");const r=await render(i),c=r.canvas;pixels+=c.width*c.height;if(pixels>MAX_TOTAL_PIXELS)throw new Error("Documento demasiado grande para reconstruir en una sola operación; divide el PDF");maskPixels(c.getContext("2d"),c.width,c.height,masks[i]);const jpeg=new Uint8Array(await (await blobFrom(c,"image/jpeg",0.92)).arrayBuffer());pages.push({jpeg,pixelWidth:c.width,pixelHeight:c.height,width:r.width,height:r.height});c.width=c.height=1;}download(buildPDF(pages),"CautelaDocs-redacted.pdf");}
   status("Copia generada. Abre el archivo descargado y comprueba todas las páginas antes de compartirlo.");
 }catch(e){status("No se pudo exportar: "+e.message);}finally{setBusy(false);}
}
$("pdf").addEventListener("click",()=>exportFile(false));$("png").addEventListener("click",()=>exportFile(true));
window.addEventListener("pagehide",()=>{if(!busy)dispose();});
