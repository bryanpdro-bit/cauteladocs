"""CautelaDocs 0.1: local manual redaction, destructive only in a fresh exported copy."""
from __future__ import annotations
import math, os, re, tempfile
from pathlib import Path
import pymupdf as fitz
from PIL import Image, ImageDraw, ImageOps
MAX_FILE=100*1024**2
MAX_PAGES=100
MAX_PIXELS=25_000_000
Image.MAX_IMAGE_PIXELS=MAX_PIXELS

def normalize(rect):
    if len(rect)!=4 or not all(math.isfinite(float(x)) for x in rect): raise ValueError("Invalid rectangle")
    a,b,c,d=map(float,rect)
    if not (0<=a<c<=1 and 0<=b<d<=1): raise ValueError("Rectangle outside page")
    return a,b,c,d

def redact_pixels(image,rectangles):
    # Fresh RGB buffer, no source metadata. Solid masks include edge pixels.
    result=Image.new("RGB",image.size,"white")
    if "A" in image.getbands(): result.paste(image.convert("RGBA"),mask=image.convert("RGBA").getchannel("A"))
    else: result.paste(image.convert("RGB"))
    w,h=result.size
    draw=ImageDraw.Draw(result)
    for r in rectangles:
        x1,y1,x2,y2=normalize(r)
        draw.rectangle((math.floor(x1*w),math.floor(y1*h),min(w-1,math.ceil(x2*w)),min(h-1,math.ceil(y2*h))),fill=(0,0,0))
    return result

class Source:
    def __init__(self,path):
        self.path=Path(path).resolve(); self.doc=None; self.image=None
        if not self.path.is_file() or self.path.stat().st_size>MAX_FILE: raise ValueError("File must be at most 100 MiB")
        if self.path.suffix.lower()==".pdf":
            self.doc=fitz.open(self.path)
            if self.doc.needs_pass or not 1<=len(self.doc)<=MAX_PAGES: self.doc.close(); raise ValueError("Encrypted, empty or more than 100 pages")
            self.count=len(self.doc)
        else:
            with Image.open(self.path) as im:
                if im.format not in {"PNG","JPEG","WEBP"} or getattr(im,"n_frames",1)!=1: raise ValueError("Select a single-frame PNG, JPG or WebP")
                if im.width*im.height>MAX_PIXELS: raise ValueError("Image too large")
                self.image=ImageOps.exif_transpose(im).convert("RGBA")
            self.count=1
    def close(self):
        if self.doc is not None: self.doc.close()
        if self.image is not None: self.image.close()
    def render(self,i,dpi=144):
        if not 0<=i<self.count: raise ValueError("Page outside document")
        if self.doc is None: return self.image.copy()
        page=self.doc[i]; w,h=page.rect.width,page.rect.height
        if not math.isfinite(w*h) or w<=0 or h<=0: raise ValueError("Invalid page dimensions")
        scale=min(dpi/72,math.sqrt(MAX_PIXELS/(w*h))*.98)
        pix=page.get_pixmap(matrix=fitz.Matrix(scale,scale),colorspace=fitz.csRGB,alpha=False,annots=True)
        if pix.width*pix.height>MAX_PIXELS: raise ValueError("Page too large")
        return Image.frombytes("RGB",(pix.width,pix.height),pix.samples)
    def suggest(self,i,terms):
        """Exact terms in selectable PDF text only. Never treats no hits as safe."""
        if self.doc is None: return []
        page=self.doc[i]; results=[]
        for term in terms:
            if not term.strip(): continue
            if len(term)>200: raise ValueError("Search term too long")
            for r in page.search_for(term):
                r=(r*page.rotation_matrix)&page.rect
                if r.is_empty: continue
                results.append((max(0,(r.x0-page.rect.x0)/page.rect.width),max(0,(r.y0-page.rect.y0)/page.rect.height),min(1,(r.x1-page.rect.x0)/page.rect.width),min(1,(r.y1-page.rect.y0)/page.rect.height)))
                if len(results)>1000: raise ValueError("Too many matches — narrow the search")
        return results

def verify_pdf(path,expected):
    with fitz.open(path) as d:
        if len(d)!=expected or d.embfile_count() or d.get_toc() or d.is_form_pdf or d.get_xml_metadata(): raise ValueError("Unexpected exported PDF structure")
        for p in d:
            if p.get_text().strip() or p.get_links() or p.first_annot or len(p.get_images(full=True))!=1: raise ValueError("Unexpected non-image page content")

def export(source,masks,destination,dpi=144):
    """Return only after structural checks; no source PDF objects are copied."""
    dest=Path(destination).resolve()
    if dest==source.path or (dest.exists() and os.path.samefile(dest,source.path)): raise ValueError("Choose a separate output from the source")
    if set(masks)-set(range(source.count)): raise ValueError("Invalid page number")
    count=sum(len(v) for v in masks.values())
    if not count: raise ValueError("Draw or find at least one redaction before export")
    for v in masks.values():
        for r in v: normalize(r)
    if dpi not in (144,200): raise ValueError("Unsupported export resolution")
    suffix=dest.suffix.lower()
    if suffix not in {".pdf",".png"} or (suffix==".png" and source.count!=1): raise ValueError("Select PDF, or PNG for a single page")
    fd,temp=tempfile.mkstemp(suffix=suffix,dir=dest.parent); os.close(fd)
    try:
        if suffix==".png":
            im=redact_pixels(source.render(0,dpi),masks.get(0,[])); im.save(temp,format="PNG")
            with Image.open(temp) as check:
                if check.info.get("exif") or check.info.get("icc_profile") or check.info.get("XML:com.adobe.xmp"): raise ValueError("Unexpected image metadata")
        else:
            with fitz.open() as out:
                for i in range(source.count):
                    im=redact_pixels(source.render(i,dpi),masks.get(i,[]))
                    # Insert only brand-new image bytes. No hidden layers, text, forms or attachments.
                    import io
                    buf=io.BytesIO(); im.save(buf,format="PNG")
                    w,h=im.size
                    if source.doc is not None:
                        w,h=source.doc[i].rect.width,source.doc[i].rect.height
                    p=out.new_page(width=w,height=h)
                    p.insert_image(p.rect,stream=buf.getvalue())
                out.set_metadata({}); out.save(temp,garbage=4,deflate=True)
            verify_pdf(temp,source.count)
        os.replace(temp,dest)
    finally:
        if os.path.exists(temp): os.unlink(temp)
    return count

def gui():
    import tkinter as tk
    from tkinter import ttk,filedialog,messagebox
    from PIL import ImageTk
    root=tk.Tk(); root.title("CautelaDocs · censura local"); root.geometry("1060x760")
    frame=ttk.Frame(root,padding=13); frame.pack(fill="both",expand=True)
    head=ttk.Frame(frame); head.pack(fill="x")
    ttk.Label(head,text="CautelaDocs",font=("TkDefaultFont",23,"bold")).pack(side="left")
    status=tk.StringVar(value="Abre un documento. Nada se envía a Internet.")
    ttk.Label(frame,textvariable=status,wraplength=920).pack(fill="x",pady=(4,10))
    tools=ttk.Frame(frame); tools.pack(fill="x")
    state={"source":None,"page":0,"masks":{},"photo":None,"geometry":None,"drag":None,"preview":None,"reviewed":set()}
    page_label=tk.StringVar(value="—")
    dpi=tk.StringVar(value="144")
    term=tk.StringVar()
    canvas=tk.Canvas(frame,bg="#263238",highlightthickness=0,cursor="crosshair")
    def draw():
        canvas.delete("all"); s=state["source"]
        if not s: return
        i=state["page"]; im=s.render(i); im=redact_pixels(im,state["masks"].get(i,[]))
        cw,ch=max(2,canvas.winfo_width()),max(2,canvas.winfo_height())
        im.thumbnail((max(1,cw-20),max(1,ch-20)))
        x,y=(cw-im.width)//2,(ch-im.height)//2
        state["geometry"]=(x,y,im.width,im.height); state["photo"]=ImageTk.PhotoImage(im)
        canvas.create_image(x,y,anchor="nw",image=state["photo"])
        page_label.set(f"Página {i+1}/{s.count} · {len(state['reviewed'])}/{s.count} revisadas")
    def open_file():
        p=filedialog.askopenfilename(filetypes=[("PDF or images","*.pdf *.png *.jpg *.jpeg *.webp"),("All files","*")])
        if not p: return
        try:
            s=Source(p); s.render(0)
            if state["source"]: state["source"].close()
            state.update(source=s,page=0,masks={},reviewed=set(),drag=None)
            draw(); status.set("Arrastra un rectángulo para ocultar una zona. Revisa cada página antes de exportar.")
        except Exception as e: messagebox.showerror("CautelaDocs",str(e))
    def move(delta):
        if state["source"]:
            state["page"]=max(0,min(state["source"].count-1,state["page"]+delta)); state["drag"]=None; draw()
    def start(e):
        if not state["geometry"]: return
        x,y,w,h=state["geometry"]
        if x<=e.x<=x+w and y<=e.y<=y+h: state["drag"]=(e.x,e.y); state["preview"]=canvas.create_rectangle(e.x,e.y,e.x,e.y,outline="#ffca28",width=2,fill="")
    def drag(e):
        if state["drag"]: canvas.coords(state["preview"],*state["drag"],e.x,e.y)
    def end(e):
        if not state["drag"]: return
        x,y,w,h=state["geometry"]; x0,y0=state["drag"]; state["drag"]=None
        clamp=lambda q:max(0,min(1,q))
        a,c=sorted([clamp((x0-x)/w),clamp((e.x-x)/w)]); b,d=sorted([clamp((y0-y)/h),clamp((e.y-y)/h)])
        if (c-a)*w>=3 and (d-b)*h>=3:
            state["masks"].setdefault(state["page"],[]).append((a,b,c,d)); state["reviewed"].discard(state["page"])
        draw()
    def undo():
        v=state["masks"].get(state["page"],[])
        if v:v.pop();state["reviewed"].discard(state["page"]);draw()
    def find():
        if not state["source"] or not term.get().strip(): return
        try:
            found=state["source"].suggest(state["page"],[term.get()]); state["masks"].setdefault(state["page"],[]).extend(found)
            if found: state["reviewed"].discard(state["page"])
            draw(); status.set(f"{len(found)} zonas sugeridas en texto seleccionable. Verifica visualmente; no se utiliza OCR.")
        except Exception as e:messagebox.showerror("CautelaDocs",str(e))
    def review():
        if state["source"]:state["reviewed"].add(state["page"]);draw()
    def save():
        s=state["source"]
        if not s:return
        if len(state["reviewed"])!=s.count:messagebox.showwarning("CautelaDocs","Revisa todas las páginas y pulsa «Marcar revisada» en cada una.");return
        if not messagebox.askyesno("Confirmación","El PDF será solo imágenes y perderá texto buscable, enlaces, formularios y firmas. Comprueba después la copia exportada. ¿Continuar?"):return
        p=filedialog.asksaveasfilename(defaultextension=".pdf",filetypes=[("PDF rasterizado","*.pdf"),("PNG (solo una página)","*.png")])
        if p:
            try:
                n=export(s,state["masks"],p,int(dpi.get())); status.set(f"Copia exportada: {n} máscaras. Abre el archivo final y compruébalo antes de compartir.")
            except Exception as e:messagebox.showerror("CautelaDocs",str(e))
    ttk.Button(tools,text="Abrir",command=open_file).pack(side="left")
    ttk.Button(tools,text="‹",command=lambda:move(-1)).pack(side="left",padx=4)
    ttk.Label(tools,textvariable=page_label).pack(side="left")
    ttk.Button(tools,text="›",command=lambda:move(1)).pack(side="left",padx=4)
    ttk.Button(tools,text="Deshacer",command=undo).pack(side="left",padx=6)
    ttk.Button(tools,text="Marcar revisada",command=review).pack(side="left")
    ttk.Button(tools,text="Exportar copia",command=save).pack(side="right")
    ttk.Combobox(tools,textvariable=dpi,values=["144","200"],state="readonly",width=5).pack(side="right",padx=4)
    ttk.Label(tools,text="DPI").pack(side="right")
    row=ttk.Frame(frame); row.pack(fill="x",pady=7)
    ttk.Label(row,text="Buscar texto exacto (PDF):").pack(side="left")
    ttk.Entry(row,textvariable=term,show="•").pack(side="left",fill="x",expand=True,padx=6)
    ttk.Button(row,text="Ocultar coincidencias",command=find).pack(side="right")
    canvas.pack(fill="both",expand=True)
    canvas.bind("<Button-1>",start); canvas.bind("<B1-Motion>",drag); canvas.bind("<ButtonRelease-1>",end)
    canvas.bind("<Configure>",lambda e:draw())
    ttk.Label(frame,text="Sin OCR · No garantiza anonimato · Solo se exportan los píxeles de la copia").pack(anchor="w",pady=5)
    root.mainloop()
if __name__=="__main__":gui()
