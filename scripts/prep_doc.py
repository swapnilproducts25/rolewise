"""Render a job's living interview-prep pack (applications/<id>/prep.md) for reading anywhere.

Writes, next to prep.md:
  prep.html                                   the formatted page (source of the PDF)
  prep.gdoc.md                                for Google Drive: uploaded as Markdown text (create_file textContent,
                                              contentMimeType text/markdown), which Drive converts to a Google Doc
  "<prefix> - Interview prep - <Company>.pdf"  emailed to the user after every update
and prints the absolute paths with their sha256 (the Gmail tool takes `sha256:<hash>:<path>` references, so
the PDF never passes through the conversation). The prep skill does the upload and the email; see its "Deliver".

Usage: python scripts/prep_doc.py <job id>
"""
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import markdown

sys.path.insert(0, str(Path(__file__).resolve().parent))
from userconf import file_name  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CSS = """<style>
body{font-family:Arial,sans-serif;font-size:11pt;line-height:1.4;color:#222}
table{border-collapse:collapse;margin:6px 0;width:100%}
td,th{border:1px solid #bbb;padding:4px;vertical-align:top;font-size:10pt}
th{background:#eee}
blockquote{border-left:3px solid #888;margin:6px 0;padding:2px 10px;background:#f6f6f6}
h1{color:#1d3461}
h2{border-bottom:1px solid #ccc;margin-top:20px;color:#1d3461}
h3{margin-top:14px;color:#1d3461}
</style>"""
LIST = re.compile(r"\s*([-*]|\d+\.)\s")


def normalise(md):
    """Markdown as written by hand -> strict Markdown: a blank line before a list, 4-space nested lists."""
    out, prev = [], ""
    for line in md.split("\n"):
        line = re.sub(r"^  (?=([-*]|\d+\.)\s)", "    ", line)
        if LIST.match(line) and prev.strip() and not LIST.match(prev) and not prev.startswith("|"):
            out.append("")
        out.append(line)
        prev = line
    return "\n".join(out)


def to_html(md):
    body = markdown.markdown(normalise(md), extensions=["tables", "sane_lists"])
    return f"<html><head><meta charset=utf-8>{CSS}</head><body>{body}</body></html>"


def soffice():
    for c in ("soffice", r"C:\Program Files\LibreOffice\program\soffice.exe", "/usr/bin/soffice",
              "/Applications/LibreOffice.app/Contents/MacOS/soffice"):
        if shutil.which(c) or Path(c).exists():
            return c
    sys.exit("LibreOffice not found: install it to make the PDF (the Google Doc still works from prep.html).")


def ref(p):
    return f"sha256:{hashlib.sha256(p.read_bytes()).hexdigest()}:{p.resolve().as_posix()}"


def main(job_id):
    folder = ROOT / "applications" / job_id
    md = folder / "prep.md"
    if not md.exists():
        sys.exit(f"no {md}")
    jobs = json.loads((ROOT / "tracker" / "applications.json").read_text(encoding="utf-8"))
    job = next((j for j in jobs if j["id"] == job_id), {})
    html = folder / "prep.html"
    html.write_text(to_html(md.read_text(encoding="utf-8")), encoding="utf-8")
    (folder / "prep.gdoc.md").write_text(normalise(md.read_text(encoding="utf-8")), encoding="utf-8")
    pdf = folder / file_name("Interview prep", job.get("company") or job_id, "pdf")
    tmp = folder / "_prep_pdf"
    tmp.mkdir(exist_ok=True)
    src = tmp / (pdf.stem + ".html")
    shutil.copy(html, src)
    subprocess.run([soffice(), "--headless", "--convert-to", "pdf:writer_web_pdf_Export", str(src), "--outdir", str(tmp)],
                   check=True, capture_output=True, timeout=300)
    shutil.move(str(tmp / (pdf.stem + ".pdf")), pdf)
    shutil.rmtree(tmp, ignore_errors=True)
    try:
        import pymupdf
        pages = len(pymupdf.open(str(pdf)))
    except ImportError:
        pages = "?"
    print(f"gdoc {(folder / 'prep.gdoc.md').resolve().as_posix()}")
    print(f"html {ref(html)}")
    print(f"pdf  {ref(pdf)}")
    print(f"pdf pages: {pages}; doc title: Interview prep - {job.get('company', job_id)} - {job.get('title', '')}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
