// Minimal image-only PDF writer: new objects, no source objects or metadata.
const enc=new TextEncoder();
export function validateRect(rect){
 if(!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isFinite)||!(rect[0]>=0&&rect[0]<rect[2]&&rect[2]<=1&&rect[1]>=0&&rect[1]<rect[3]&&rect[3]<=1))throw new Error("Rectángulo inválido");
 return rect;
}
export function maskPixels(ctx,w,h,rects){
 ctx.save();ctx.fillStyle="#000";ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;
 for(const [a,b,c,d] of rects.map(validateRect)){const x=Math.floor(a*w),y=Math.floor(b*h),r=Math.min(w,Math.ceil(c*w)),bot=Math.min(h,Math.ceil(d*h));ctx.fillRect(x,y,r-x,bot-y);}
 ctx.restore();
}
export function buildPDF(pages){
 if(!Array.isArray(pages)||pages.length<1||pages.length>100)throw new Error("Número de páginas no admitido");
 let bytes=0;for(const p of pages){
   if(!(p.jpeg instanceof Uint8Array)||p.jpeg.length<4||p.jpeg[0]!==255||p.jpeg[1]!==216||!Number.isInteger(p.pixelWidth)||!Number.isInteger(p.pixelHeight)||p.pixelWidth<1||p.pixelHeight<1||p.pixelWidth*p.pixelHeight>25000000||
   !Number.isFinite(p.width)||!Number.isFinite(p.height)||p.width<1||p.height<1||p.width>14400||p.height>14400)throw new Error("Página inválida");
   bytes+=p.jpeg.length;if(bytes>150*1024*1024)throw new Error("Copia demasiado grande");
 }
 const chunks=[],offsets=[0];let pos=0;
 const add=x=>{const b=typeof x==="string"?enc.encode(x):x;chunks.push(b);pos+=b.length};
 const obj=(i,parts)=>{offsets[i]=pos;add(i+" 0 obj\n");for(const p of parts)add(p);add("\nendobj\n");};
 const num=x=>Number(x.toFixed(4)).toString();
 add("%PDF-1.4\n");add(new Uint8Array([37,226,227,207,211,10]));
 obj(1,["<< /Type /Catalog /Pages 2 0 R >>"]);
 obj(2,["<< /Type /Pages /Count "+pages.length+" /Kids ["+pages.map((_,i)=>(3+i*3)+" 0 R").join(" ")+"] >>"]);
 pages.forEach((p,i)=>{
   const n=3+i*3,w=num(p.width),h=num(p.height),cmd="q\n"+w+" 0 0 "+h+" 0 0 cm\n/Im0 Do\nQ\n";
   obj(n,["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+w+" "+h+"] /Resources << /XObject << /Im0 "+(n+1)+" 0 R >> >> /Contents "+(n+2)+" 0 R >>"]);
   obj(n+1,["<< /Type /XObject /Subtype /Image /Width "+p.pixelWidth+" /Height "+p.pixelHeight+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+p.jpeg.length+" >>\nstream\n",p.jpeg,"\nendstream"]);
   obj(n+2,["<< /Length "+enc.encode(cmd).length+" >>\nstream\n",cmd,"endstream"]);
 });
 const xref=pos,total=3+pages.length*3;
 add("xref\n0 "+total+"\n0000000000 65535 f \n");
 for(let i=1;i<total;i++)add(String(offsets[i]).padStart(10,"0")+" 00000 n \n");
 add("trailer\n<< /Size "+total+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
 return new Blob(chunks,{type:"application/pdf"});
}
