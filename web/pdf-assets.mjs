// PDF.js resource factory. Packed CMaps/fonts keep a static branch deployment
// independent of external CDNs; WASM is loaded from same-origin pinned assets.
const imports={
 cMapUrl:()=>import("./vendor/cmaps-pack.mjs"),
 standardFontDataUrl:()=>import("./vendor/fonts-pack.mjs")
};
export class PackedBinaryDataFactory {
 constructor({wasmUrl}){this.wasmUrl=wasmUrl;}
 async fetch({kind,filename}){
   if(typeof filename!=="string"||!/^[A-Za-z0-9_.-]+$/.test(filename)||filename.includes(".."))throw new Error("Invalid PDF resource name");
   if(Object.hasOwn(imports,kind)){
     const entries=(await imports[kind]()).default;
     if(!Object.hasOwn(entries,filename))throw new Error("Unknown bundled PDF resource: "+filename);
     return Uint8Array.from(atob(entries[filename]),x=>x.charCodeAt(0));
   }
   if(kind==="wasmUrl"&&["jbig2.wasm","openjpeg.wasm","qcms_bg.wasm"].includes(filename)){
     const r=await fetch(new URL(filename,this.wasmUrl));
     if(!r.ok)throw new Error("Missing PDF decoder");
     return new Uint8Array(await r.arrayBuffer());
   }
   throw new Error("Unsupported PDF resource");
 }
}
