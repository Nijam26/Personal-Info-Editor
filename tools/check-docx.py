import zipfile
import sys
from docx import Document
from docx.shared import Emu

for name in ("biodata.docx", "cv.docx", "sheet-bn.docx"):
    path = f"tools/out/{name}"
    print(f"\n=== {name} ===")
    z = zipfile.ZipFile(path)
    bad = z.testzip()
    print("zip ok:", bad is None, "| entries:", len(z.namelist()))
    for n in z.namelist():
        print("  ", n, z.getinfo(n).file_size, "stored" if z.getinfo(n).compress_type == 0 else "compressed")
    doc = Document(path)
    texts = [p.text for p in doc.paragraphs if p.text.strip()]
    print("paragraphs:", len(doc.paragraphs), "| non-empty:", len(texts))
    print("first:", texts[:4])
    print("tables:", len(doc.tables))
    for i, t in enumerate(doc.tables):
        print(f"  table {i}: {len(t.rows)}x{len(t.columns)} first={[c.text[:24] for c in t.rows[0].cells]}")
    for shape in doc.inline_shapes:
        print("  inline image:", shape.width, "x", shape.height, "EMU ->", round(shape.width / 914400, 2), "in")
    print("last texts:", texts[-3:])
