import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPDF,validateRect,maskPixels} from './pdf-export.mjs';
const jpeg=Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAIBAQEBAQIBAQECAgICAgQDAgICAgUEBAMEBgUGBgYFBgYGBwkIBgcJBwYGCAsICQoKCgoKBggLDAsKDAkKCgr/2wBDAQICAgICAgUDAwUKBwYHCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgr/wAARCAAKABQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD9Df8Ag4W/4KgfH3/gkz+xf4Y/aM/Zz8IeD9a1vWvihZeG7q18a6fdXNqlrNp2pXTOi2tzbuJQ9nEAS5XazjaSQR+YH7EX/B3X/wAFJP2lP20PhD+zn46+CXwPtNE8f/FDQPDes3Wk+G9YjuobW+1GC1leFpNVdFlCSsVLI6hgCVYcH+i6igAooooA/9k=','base64'));
test("opaque, rounded masks on fresh canvas",()=>{
 const calls=[],ctx={save(){},restore(){},fillRect(...r){calls.push(r)}};
 maskPixels(ctx,20,10,[[.24,.25,.72,.75]]);assert.equal(ctx.fillStyle,"#000");assert.deepEqual(calls,[[4,2,11,6]]);
 assert.throws(()=>validateRect([0,0,1,NaN]));assert.throws(()=>validateRect([-.1,0,1,1]));
});
test("image-only PDF has a valid xref and no source objects",async()=>{
 const page={jpeg,pixelWidth:20,pixelHeight:10,width:15,height:7.5};
 const b=Buffer.from(await buildPDF([page,page]).arrayBuffer());const ascii=b.toString("latin1");
 assert.ok(ascii.startsWith("%PDF-1.4"));assert.equal((ascii.match(/\/Subtype \/Image/g)||[]).length,2);
 assert.equal((ascii.match(/\/Type \/Page\b/g)||[]).length,2);
 assert.ok(!ascii.includes("/EmbeddedFiles"));assert.ok(!ascii.includes("/AcroForm"));
 const start=Number(ascii.match(/startxref\n(\d+)/)[1]);assert.equal(ascii.slice(start,start+4),"xref");
 const rows=ascii.slice(start).split("\n").slice(3,11);
 rows.forEach((line,i)=>{const offset=Number(line.slice(0,10));assert.ok(ascii.slice(offset).startsWith((i+1)+" 0 obj"));});
});
test("reject invalid page & bounds",()=>{
 assert.throws(()=>buildPDF([]));assert.throws(()=>buildPDF([{jpeg,pixelWidth:0,pixelHeight:10,width:10,height:10}]));
});
