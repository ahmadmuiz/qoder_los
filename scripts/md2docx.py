#!/usr/bin/env python3
"""Convert the NusaLOS markdown specifications into styled Word documents.

Usage: python3 scripts/md2docx.py docs/brd.md deliverables/BRD-NusaLOS.docx
Adds a cover page, a front table of contents (Word TOC field, refreshed on open),
styled tables, code blocks, and running footer.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

NAVY = RGBColor(0x0F, 0x2A, 0x4A)
NAVY_HEX = "0F2A4A"
BRASS = RGBColor(0x8A, 0x63, 0x1E)
GREY = RGBColor(0x55, 0x5F, 0x6D)
LIGHT = "EDF1F6"
CODE_BG = "F3F4F6"

INLINE_RE = re.compile(r"(\*\*.+?\*\*|`[^`]+`)")


def set_cell_shading(cell, hex_fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill)
    tc_pr.append(shd)


def add_field(paragraph, instr: str) -> None:
    run = paragraph.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr_el = OxmlElement("w:instrText")
    instr_el.set(qn("xml:space"), "preserve")
    instr_el.text = instr
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    placeholder = OxmlElement("w:t")
    placeholder.text = "Perbarui field (F9)"
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._r.append(fld_begin)
    run._r.append(instr_el)
    run._r.append(fld_sep)
    run._r.append(placeholder)
    run._r.append(fld_end)


def update_fields_on_open(doc: Document) -> None:
    settings = doc.settings.element
    el = OxmlElement("w:updateFields")
    el.set(qn("w:val"), "true")
    settings.append(el)


def add_inline(paragraph, text: str, size: float | None = None, color: RGBColor | None = None) -> None:
    for part in INLINE_RE.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            run = paragraph.add_run(part[2:-2])
            run.bold = True
        elif part.startswith("`") and part.endswith("`"):
            run = paragraph.add_run(part[1:-1])
            run.font.name = "Consolas"
            run.font.size = Pt((size or 10.5) - 1)
            run.font.color.rgb = RGBColor(0x1F, 0x3A, 0x5F)
        else:
            run = paragraph.add_run(part)
        if size:
            run.font.size = Pt(size)
        if color:
            run.font.color.rgb = color


def parse_front_matter(text: str) -> tuple[dict[str, str], str]:
    meta: dict[str, str] = {}
    if text.startswith("---"):
        end = text.find("\n---", 4)
        if end != -1:
            block = text[3:end].strip().splitlines()
            for line in block:
                if ":" in line:
                    k, v = line.split(":", 1)
                    meta[k.strip()] = v.strip()
            return meta, text[end + 4 :].lstrip("\n")
    return meta, text


def build_cover(doc: Document, meta: dict[str, str]) -> None:
    for _ in range(3):
        doc.add_paragraph()

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = p.add_run("NUSALOS")
    run.bold = True
    run.font.size = Pt(11)
    run.font.color.rgb = BRASS
    run.font.name = "Calibri"

    rule = doc.add_paragraph()
    p_pr = rule._p.get_or_add_pPr()
    borders = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "12")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), "8A631E")
    borders.append(bottom)
    p_pr.append(borders)
    rule.paragraph_format.space_after = Pt(24)

    title = doc.add_paragraph()
    tr = title.add_run(meta.get("title", "Dokumen"))
    tr.bold = True
    tr.font.size = Pt(30)
    tr.font.color.rgb = NAVY
    title.paragraph_format.space_after = Pt(6)

    sub = doc.add_paragraph()
    sr = sub.add_run(meta.get("subtitle", ""))
    sr.font.size = Pt(14)
    sr.font.color.rgb = GREY
    sub.paragraph_format.space_after = Pt(60)

    rows = [
        ("Nomor Dokumen", meta.get("doc_id", "—")),
        ("Versi", meta.get("version", "1.0")),
        ("Tanggal", meta.get("date", "")),
        ("Klasifikasi", meta.get("classification", "Internal")),
        ("Penyusun", "Tim Transformasi Kredit — Corporate Banking"),
    ]
    table = doc.add_table(rows=len(rows), cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    table.autofit = False
    for i, (k, v) in enumerate(rows):
        c0, c1 = table.rows[i].cells
        c0.width = Cm(4.4)
        c1.width = Cm(11.6)
        r0 = c0.paragraphs[0].add_run(k)
        r0.bold = True
        r0.font.size = Pt(9.5)
        r0.font.color.rgb = GREY
        r1 = c1.paragraphs[0].add_run(v)
        r1.font.size = Pt(9.5)
        r1.font.color.rgb = NAVY
    doc.add_paragraph()
    note = doc.add_paragraph()
    nr = note.add_run(
        "Dokumen ini disusun untuk lingkungan demonstrasi NusaLOS. Data, nama nasabah, "
        "dan angka pada contoh bersifat fiktif."
    )
    nr.italic = True
    nr.font.size = Pt(8.5)
    nr.font.color.rgb = GREY


def build_toc(doc: Document) -> None:
    h = doc.add_paragraph()
    h.paragraph_format.page_break_before = True
    hr = h.add_run("Daftar Isi")
    hr.bold = True
    hr.font.size = Pt(18)
    hr.font.color.rgb = NAVY
    h.paragraph_format.space_after = Pt(10)

    p = doc.add_paragraph()
    add_field(p, r'TOC \o "1-3" \h \z \u')
    p.paragraph_format.space_after = Pt(6)

    hint = doc.add_paragraph()
    hint_run = hint.add_run(
        "Daftar isi diperbarui otomatis saat dokumen dibuka di Microsoft Word. "
        "Bila belum tampil, klik kanan pada daftar lalu pilih Update Field (F9)."
    )
    hint_run.font.size = Pt(8)
    hint_run.italic = True
    hint_run.font.color.rgb = GREY


def add_code_block(doc: Document, lines: list[str]) -> None:
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = table.rows[0].cells[0]
    set_cell_shading(cell, CODE_BG)
    cell.width = Cm(16.4)
    first = True
    for line in lines:
        p = cell.paragraphs[0] if first else cell.add_paragraph()
        first = False
        run = p.add_run(line if line else " ")
        run.font.name = "Consolas"
        run.font.size = Pt(8)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.0
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


def add_table(doc: Document, header: list[str], rows: list[list[str]]) -> None:
    table = doc.add_table(rows=1, cols=len(header))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True

    hdr = table.rows[0].cells
    for i, h in enumerate(header):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        run = p.add_run(h.strip())
        run.bold = True
        run.font.size = Pt(8.5)
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        set_cell_shading(hdr[i], NAVY_HEX)

    for row in rows:
        cells = table.add_row().cells
        for i, value in enumerate(row[: len(header)]):
            p = cells[i].paragraphs[0]
            add_inline(p, value.strip(), size=8.5)
            p.paragraph_format.space_after = Pt(0)

    # repeat header row on page breaks
    tr_pr = table.rows[0]._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)

    doc.add_paragraph().paragraph_format.space_after = Pt(2)


def build_body(doc: Document, body: str) -> None:
    lines = body.splitlines()
    i = 0
    n = len(lines)
    while i < n:
        line = lines[i]
        stripped = line.strip()

        if stripped.startswith("```"):
            i += 1
            code: list[str] = []
            while i < n and not lines[i].strip().startswith("```"):
                code.append(lines[i].rstrip())
                i += 1
            i += 1
            add_code_block(doc, code)
            continue

        if stripped.startswith("|"):
            block = []
            while i < n and lines[i].strip().startswith("|"):
                block.append(lines[i].strip())
                i += 1
            header = [c.strip() for c in block[0].strip("|").split("|")]
            rows = []
            for raw in block[1:]:
                if re.match(r"^\|[\s:\-|]+\|$", raw):
                    continue
                rows.append([c.strip() for c in raw.strip("|").split("|")])
            if header:
                add_table(doc, header, rows)
            continue

        if not stripped:
            i += 1
            continue

        heading = re.match(r"^(#{1,4})\s+(.*)$", stripped)
        if heading:
            level = len(heading.group(1))
            text = heading.group(2).strip()
            if level == 1:
                p = doc.add_paragraph(style="Heading 1")
                p.paragraph_format.page_break_before = True
                run = p.add_run(text)
                run.font.size = Pt(17)
                run.font.color.rgb = NAVY
                run.bold = True
                p.paragraph_format.space_before = Pt(6)
                p.paragraph_format.space_after = Pt(8)
            elif level == 2:
                p = doc.add_paragraph(style="Heading 2")
                run = p.add_run(text)
                run.font.size = Pt(13)
                run.font.color.rgb = RGBColor(0x1F, 0x3A, 0x5F)
                run.bold = True
                p.paragraph_format.space_before = Pt(12)
                p.paragraph_format.space_after = Pt(4)
            else:
                p = doc.add_paragraph(style="Heading 3")
                run = p.add_run(text)
                run.font.size = Pt(11)
                run.font.color.rgb = RGBColor(0x33, 0x4E, 0x68)
                run.bold = True
                p.paragraph_format.space_before = Pt(8)
                p.paragraph_format.space_after = Pt(3)
            i += 1
            continue

        if re.match(r"^[-*]\s+", stripped):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.6)
            p.paragraph_format.first_line_indent = Cm(-0.35)
            add_inline(p, "•  " + re.sub(r"^[-*]\s+", "", stripped))
            i += 1
            continue

        num = re.match(r"^(\d+)\.\s+(.*)$", stripped)
        if num:
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.7)
            p.paragraph_format.first_line_indent = Cm(-0.45)
            add_inline(p, f"{num.group(1)}.  " + num.group(2))
            i += 1
            continue

        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.line_spacing = 1.15
        add_inline(p, stripped)
        i += 1


def add_footer(section, label: str) -> None:
    footer = section.footer
    p = footer.paragraphs[0]
    p.text = ""
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(f"NusaLOS · {label}  |  Internal — Lingkungan Demonstrasi  |  Halaman ")
    run.font.size = Pt(7.5)
    run.font.color.rgb = GREY
    add_field(p, "PAGE")


def main(src: str, dst: str) -> None:
    text = Path(src).read_text(encoding="utf-8")
    meta, body = parse_front_matter(text)

    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.2)
    section.bottom_margin = Cm(2.2)
    section.left_margin = Cm(2.3)
    section.right_margin = Cm(2.3)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(10.5)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")

    build_cover(doc, meta)
    build_toc(doc)
    build_body(doc, body)
    add_footer(section, meta.get("doc_id", "Dokumen"))
    update_fields_on_open(doc)

    doc.core_properties.title = meta.get("title", "NusaLOS")
    doc.core_properties.subject = meta.get("subtitle", "")
    doc.core_properties.author = "Tim Transformasi Kredit"
    doc.core_properties.category = meta.get("doc_id", "")

    Path(dst).parent.mkdir(parents=True, exist_ok=True)
    doc.save(dst)
    print(f"OK  {dst}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("usage: md2docx.py <source.md> <output.docx>")
        raise SystemExit(2)
    main(sys.argv[1], sys.argv[2])
