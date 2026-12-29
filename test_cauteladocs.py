import tempfile, unittest
from pathlib import Path
import pymupdf as fitz
from PIL import Image
from cauteladocs import Source,export,normalize
class Test(unittest.TestCase):
    def test_pdf(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/"in.pdf"; out=Path(t)/"out.pdf"
            with fitz.open() as d:
                page=d.new_page(width=300,height=200); page.insert_text((50,50),"PRIVATE-EXAMPLE")
                d.set_metadata({"author":"synthetic private author"}); d.embfile_add("demo",b"secret-fixture"); d.save(p)
            s=Source(p); rects=s.suggest(0,["PRIVATE-EXAMPLE"]);self.assertTrue(rects)
            export(s,{0:rects},out)
            with fitz.open(out) as d:
                self.assertEqual(d[0].get_text().strip(),"");self.assertFalse(d.embfile_count());self.assertFalse(d.metadata.get("author"))
                pix=d[0].get_pixmap(); a,b,c,e=rects[0];self.assertEqual(pix.pixel(int((a+c)/2*pix.width),int((b+e)/2*pix.height)),(0,0,0))
            self.assertFalse(p.read_bytes()==out.read_bytes());s.close()
    def test_png_and_source_protection(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/"in.png";out=Path(t)/"out.png";Image.new("RGBA",(30,20),(255,0,0,255)).save(p)
            s=Source(p); export(s,{0:[(.2,.2,.5,.5)]},out)
            with Image.open(out) as im:self.assertEqual(im.getpixel((10,6)),(0,0,0));self.assertEqual(im.getpixel((0,0)),(255,0,0))
            with self.assertRaises(ValueError):export(s,{0:[(.2,.2,.5,.5)]},p)
            with self.assertRaises(ValueError):export(s,{},out)
            s.close()
    def test_bounds(self):
        for rect in [(-1,0,1,1),(0,0,0,1),(0,0,1,float("nan"))]:
            with self.assertRaises(ValueError):normalize(rect)
if __name__=="__main__":unittest.main()
