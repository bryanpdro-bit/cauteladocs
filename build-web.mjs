import fs from "node:fs/promises";
import path from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const packagePath=require.resolve("pdfjs-dist/package.json"),src=path.dirname(packagePath),dist=path.resolve("dist"),target=path.join(dist,"vendor");
const pkg=JSON.parse(await fs.readFile(packagePath,"utf8"));
const expected=JSON.parse(await fs.readFile(new URL("./package.json",import.meta.url),"utf8")).dependencies["pdfjs-dist"];
if(pkg.version!==expected)throw new Error("Unexpected PDF.js version");
await fs.rm(dist,{recursive:true,force:true});await fs.mkdir(target,{recursive:true});
for(const f of ["index.html","app.mjs","pdf-export.mjs","pdf-assets.mjs","style.css"])await fs.copyFile(path.join("web",f),path.join(dist,f));
for(const f of ["pdf.min.mjs","pdf.worker.min.mjs"])await fs.copyFile(path.join(src,"build",f),path.join(target,f));
for(const d of ["wasm","iccs"])await fs.cp(path.join(src,d),path.join(target,d),{recursive:true});
for(const [dir,name] of [["cmaps","cmaps-pack.mjs"],["standard_fonts","fonts-pack.mjs"]]){
 const entries={};for(const f of (await fs.readdir(path.join(src,dir))).sort())if(!/^LICENSE|NOTICE|README/i.test(f))entries[f]=(await fs.readFile(path.join(src,dir,f))).toString("base64");
 await fs.writeFile(path.join(target,name),"// Generated from PDF.js "+pkg.version+"; see NOTICES.txt.\nexport default "+JSON.stringify(entries)+";\n");
}
const notices=[];
for(const dir of ["cmaps","standard_fonts","wasm","iccs"])for(const f of (await fs.readdir(path.join(src,dir))).sort())if(/^LICENSE|NOTICE|README/i.test(f))notices.push(dir+"/"+f+"\n"+await fs.readFile(path.join(src,dir,f),"utf8"));
await fs.writeFile(path.join(target,"NOTICES.txt"),notices.join("\n\n"));
await fs.copyFile(path.join(src,"LICENSE"),path.join(target,"LICENSE-PDFJS"));
await fs.copyFile("LICENSE",path.join(dist,"LICENSE"));
await fs.mkdir(path.join(dist,"web"),{recursive:true});
const alias=(await fs.readFile(path.join(dist,"index.html"),"utf8")).replace('href="style.css"','href="../style.css"').replace('src="app.mjs"','src="../app.mjs"');
await fs.writeFile(path.join(dist,"web","index.html"),alias);
console.log("Built CautelaDocs web with PDF.js "+pkg.version);
