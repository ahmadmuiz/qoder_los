#!/usr/bin/env python3
"""Build the NusaLOS presentation deck (16:9) with python-pptx."""

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Emu, Inches, Pt

NAVY = RGBColor(0x0F, 0x2A, 0x4A)
NAVY_MID = RGBColor(0x1B, 0x3D, 0x66)
NAVY_SOFT = RGBColor(0xE8, 0xED, 0xF4)
BRASS = RGBColor(0xB0, 0x8A, 0x3E)
BRASS_DARK = RGBColor(0x8A, 0x63, 0x1E)
PAPER = RGBColor(0xF7, 0xF8, 0xFA)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
SLATE = RGBColor(0x5B, 0x66, 0x75)
SLATE_DARK = RGBColor(0x33, 0x3D, 0x4A)
GREEN = RGBColor(0x1F, 0x7A, 0x5C)
AMBER = RGBColor(0xB7, 0x79, 0x1F)
RED = RGBColor(0xB4, 0x23, 0x18)
LINE = RGBColor(0xD5, 0xDC, 0xE5)

FONT = "Calibri"
W, H = 13.333, 7.5


def new_deck() -> Presentation:
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)
    return prs


def blank(prs: Presentation):
    return prs.slides.add_slide(prs.slide_layouts[6])


def rect(slide, x, y, w, h, fill=None, line=None, shape=MSO_SHAPE.RECTANGLE, radius=None):
    shp = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill is None:
        shp.fill.background()
    else:
        shp.fill.solid()
        shp.fill.fore_color.rgb = fill
    if line is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = line
        shp.line.width = Pt(1)
    shp.shadow.inherit = False
    if radius is not None and shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        shp.adjustments[0] = radius
    return shp


def text(slide, x, y, w, h, value, size=14, color=SLATE_DARK, bold=False,
         align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, italic=False, spacing=1.0,
         font=FONT):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    lines = value.split("\n")
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        run = p.add_run()
        run.text = line
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.italic = italic
        run.font.color.rgb = color
        run.font.name = font
    return box


def bullets(slide, x, y, w, h, items, size=14, color=SLATE_DARK, spacing=9, bullet_color=BRASS):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(spacing)
        p.line_spacing = 1.05
        b = p.add_run()
        b.text = "■  "
        b.font.size = Pt(size - 5)
        b.font.color.rgb = bullet_color
        b.font.name = FONT
        if isinstance(item, tuple):
            head, rest = item
            r1 = p.add_run()
            r1.text = head
            r1.font.size = Pt(size)
            r1.font.bold = True
            r1.font.color.rgb = NAVY
            r1.font.name = FONT
            r2 = p.add_run()
            r2.text = rest
            r2.font.size = Pt(size)
            r2.font.color.rgb = color
            r2.font.name = FONT
        else:
            r = p.add_run()
            r.text = item
            r.font.size = Pt(size)
            r.font.color.rgb = color
            r.font.name = FONT
    return box


def header(slide, kicker, title, subtitle=None):
    rect(slide, 0, 0, W, H, PAPER)
    rect(slide, 0, 0, 0.18, H, NAVY)
    text(slide, 0.75, 0.42, 10.5, 0.3, kicker.upper(), size=10.5, color=BRASS_DARK, bold=True)
    text(slide, 0.75, 0.72, 11.8, 0.75, title, size=27, color=NAVY, bold=True)
    if subtitle:
        text(slide, 0.75, 1.46, 11.6, 0.5, subtitle, size=13.5, color=SLATE)
    rect(slide, 0.75, 2.02, 0.9, 0.035, BRASS)


def footer(slide, num, label="NusaLOS — Corporate Credit Origination"):
    text(slide, 0.75, 7.06, 8.5, 0.25, label, size=8.5, color=SLATE)
    text(slide, 11.9, 7.06, 0.7, 0.25, f"{num:02d}", size=8.5, color=SLATE, align=PP_ALIGN.RIGHT)


def card(slide, x, y, w, h, title, body, tone=NAVY, fill=WHITE, body_size=11.5, title_size=13.5):
    rect(slide, x, y, w, h, fill=fill, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06)
    rect(slide, x, y, 0.055, h, tone)
    text(slide, x + 0.24, y + 0.16, w - 0.4, 0.3, title, size=title_size, color=NAVY, bold=True)
    text(slide, x + 0.24, y + 0.52, w - 0.4, h - 0.62, body, size=body_size, color=SLATE, spacing=1.05)


def stat(slide, x, y, w, h, value, label, sub="", tone=NAVY):
    rect(slide, x, y, w, h, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.07)
    text(slide, x + 0.22, y + 0.14, w - 0.4, 0.55, value, size=25, color=tone, bold=True)
    text(slide, x + 0.22, y + 0.72, w - 0.4, 0.3, label.upper(), size=8.5, color=SLATE, bold=True)
    if sub:
        text(slide, x + 0.22, y + 0.98, w - 0.4, 0.35, sub, size=9.5, color=SLATE)


def pill(slide, x, y, w, h, label, tone=NAVY, text_color=WHITE, size=10):
    rect(slide, x, y, w, h, fill=tone, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.4)
    text(slide, x, y + (h - 0.22) / 2, w, 0.22, label, size=size, color=text_color,
         bold=True, align=PP_ALIGN.CENTER)


def table(slide, x, y, w, h, data, col_widths=None, header_fill=NAVY, font_size=10.5,
          row_height=0.34):
    rows, cols = len(data), len(data[0])
    shp = slide.shapes.add_table(rows, cols, Inches(x), Inches(y), Inches(w), Inches(h))
    tbl = shp.table
    tbl.first_row = True
    tbl.horz_banding = False
    if col_widths:
        total = sum(col_widths)
        for i, cw in enumerate(col_widths):
            tbl.columns[i].width = Emu(int(Inches(w) * cw / total))
    for r in range(rows):
        tbl.rows[r].height = Inches(row_height)
        for c in range(cols):
            cell = tbl.cell(r, c)
            cell.margin_left = Inches(0.07)
            cell.margin_right = Inches(0.05)
            cell.margin_top = Inches(0.02)
            cell.margin_bottom = Inches(0.02)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.fill.solid()
            if r == 0:
                cell.fill.fore_color.rgb = header_fill
            else:
                cell.fill.fore_color.rgb = WHITE if r % 2 else NAVY_SOFT
            tf = cell.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            run = p.add_run()
            run.text = str(data[r][c])
            run.font.size = Pt(font_size if r else font_size - 0.5)
            run.font.name = FONT
            run.font.bold = r == 0
            run.font.color.rgb = WHITE if r == 0 else SLATE_DARK
    return tbl


def notes(slide, value):
    slide.notes_slide.notes_text_frame.text = value


def cover(prs):
    s = blank(prs)
    rect(s, 0, 0, W, H, NAVY)
    rect(s, 0, 0, 0.22, H, BRASS)
    rect(s, 9.35, 0, 4.0, H, NAVY_MID)
    rect(s, 12.62, 0.0, 0.72, 0.72, fill=None, line=RGBColor(0x33, 0x4E, 0x72), shape=MSO_SHAPE.OVAL)
    rect(s, 12.35, 6.55, 0.9, 0.9, fill=None, line=RGBColor(0x33, 0x4E, 0x72), shape=MSO_SHAPE.OVAL)

    text(s, 0.95, 0.85, 5.0, 0.3, "NUSALOS", size=12, color=BRASS, bold=True)
    text(s, 0.95, 1.9, 8.1, 1.6, "Loan Origination\nSystem", size=46, color=WHITE, bold=True, spacing=0.95)
    text(s, 0.95, 3.62, 7.8, 0.9,
         "Administrasi kredit korporasi, BUMN, dan pemerintah daerah —\ndari pipeline hingga pencairan yang dijembatani ke LMS.",
         size=15.5, color=RGBColor(0xCF, 0xDA, 0xE8), spacing=1.15)
    rect(s, 0.95, 4.78, 1.15, 0.04, BRASS)
    text(s, 0.95, 5.05, 7.6, 0.9,
         "Dokumen pendamping: BRD · TRD · FSD\nVersi 1.1  |  28 November 2026  |  Lingkungan demonstrasi",
         size=11.5, color=RGBColor(0xA9, 0xBA, 0xD0), spacing=1.2)

    text(s, 9.95, 1.75, 2.9, 0.3, "SEMBILAN TAHAP", size=9.5, color=BRASS, bold=True)
    stages = ["Pipeline", "Draf", "Review Kredit", "Siap Persetujuan", "Persetujuan",
              "Legal & CP", "Limit", "Pencairan", "LMS"]
    for i, stage in enumerate(stages):
        y = 2.12 + i * 0.48
        text(s, 9.95, y, 0.4, 0.28, f"{i+1:02d}", size=10, color=BRASS, bold=True)
        text(s, 10.42, y - 0.01, 2.4, 0.28, stage, size=11, color=WHITE)
    text(s, 9.95, 6.6, 2.9, 0.3, "Fokus: proses administratif & pengendalian", size=8.5, color=RGBColor(0x9F, 0xB2, 0xCA), italic=True)

    notes(s, "Deck ini menjelaskan NusaLOS: tujuan, proses bisnis, matriks kewenangan, arsitektur, integrasi LMS, dan status implementasi demo.")
    return s


def agenda(prs, n):
    s = blank(prs)
    header(s, "Agenda", "Yang akan dibahas", "Dari masalah bisnis hingga bukti implementasi.")
    items = [
        ("01", "Konteks & tujuan", "Masalah origination, ruang lingkup, dan manfaat"),
        ("02", "Proses & tata kelola", "Sembilan tahap, profil SLIK, fasilitas multi-transaksi, DoA"),
        ("03", "Arsitektur & integrasi", "Next.js, microservice LMS, outbox, kontrak API"),
        ("04", "Demonstrasi & bukti", "Dataset demo, pengujian alur, hasil verifikasi"),
        ("05", "Jalan ke produksi", "Migrasi data, SSO, object storage, broker, observabilitas"),
    ]
    y = 2.42
    for num, title, body in items:
        text(s, 0.8, y, 0.7, 0.45, num, size=20, color=BRASS, bold=True)
        text(s, 1.55, y + 0.02, 3.4, 0.35, title, size=15.5, color=NAVY, bold=True)
        text(s, 5.1, y + 0.06, 7.3, 0.35, body, size=12.5, color=SLATE)
        rect(s, 0.8, y + 0.6, 11.7, 0.012, LINE)
        y += 0.86
    footer(s, n)
    notes(s, "Alur presentasi mengikuti lima bagian utama; setiap bagian berdiri sendiri sehingga dapat dipotong sesuai audiens.")


def problem(prs, n):
    s = blank(prs)
    header(s, "Konteks", "Origination kredit masih terfragmentasi",
           "Enam titik gesekan administratif yang ingin diselesaikan NusaLOS.")
    cards = [
        ("Pipeline tersebar", "Proyeksi tidak akurat, pengajuan berulang, riwayat berpindah antarberkas.", RED),
        ("Kewenangan tidak konsisten", "Persetujuan tanpa dasar matriks; sulit membuktikan otoritas.", AMBER),
        ("Delegasi tak tercatat", "Pejabat pengganti menandatangani tanpa jejak akuntabilitas.", AMBER),
        ("Dokumen & CP tak terkontrol", "Limit atau pencairan berjalan sebelum syarat sah terpenuhi.", RED),
        ("SLA tidak terpantau", "Keputusan terlambat; peluang bisnis hilang tanpa eskalasi.", NAVY_MID),
        ("Serah terima LMS manual", "Pencatatan ganda, rekonsiliasi mahal, jejak audit tersebar.", RED),
    ]
    xs = [0.75, 4.86, 8.97]
    ys = [2.3, 3.62]
    for i, (title, body, tone) in enumerate(cards):
        x = xs[i % 3]
        y = ys[i // 3]
        card(s, x, y, 3.75, 1.14, title, body, tone=tone, body_size=10.5, title_size=12)
    card(s, 0.75, 5.0, 11.97, 1.5,
         "Konsekuensi",
         "Siklus keputusan panjang, risiko kepatuhan meningkat, dan data portofolio tidak dapat dipercaya untuk pengambilan keputusan. "
         "NusaLOS memusatkan pencatatan, menegakkan kewenangan, dan mengunci gate kepatuhan secara sistemik.",
         tone=BRASS, body_size=12)
    footer(s, n)
    notes(s, "Tekankan bahwa masalah utama bukan kalkulasi kredit, melainkan disiplin administrasi dan ketertelusuran keputusan.")


def scope(prs, n):
    s = blank(prs)
    header(s, "Ruang lingkup", "Fokus administratif, bukan kalkulasi angsuran",
           "Kalkulasi bunga, angsuran, dan amortisasi tetap berada di Loan Management System.")
    rect(s, 0.75, 2.3, 5.9, 4.2, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    rect(s, 0.75, 2.3, 5.9, 0.55, NAVY)
    text(s, 1.0, 2.41, 5.4, 0.3, "TERMASUK", size=10.5, color=WHITE, bold=True)
    bullets(s, 1.0, 3.05, 5.35, 3.3, [
        ("Pipeline & profil SLIK — ", "prospek, data debitur, konversi, fasilitas multi-transaksi"),
        ("Evaluasi — ", "spreading rasio, rating 1–10, memo analis"),
        ("Persetujuan — ", "matriks DoA, kuorum, delegasi, SLA"),
        ("Legal — ", "pengikatan, register akta, CP & covenant"),
        ("Limit & pencairan — ", "gate CP, maker–checker, instruksi LMS"),
        ("Kontrol — ", "notifikasi, tugas, laporan, audit imutabel"),
    ], size=11.5, spacing=10)

    rect(s, 6.82, 2.3, 5.9, 4.2, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    rect(s, 6.82, 2.3, 5.9, 0.55, BRASS_DARK)
    text(s, 7.07, 2.41, 5.4, 0.3, "TIDAK TERMASUK", size=10.5, color=WHITE, bold=True)
    bullets(s, 7.07, 3.05, 5.35, 3.3, [
        ("Jadwal angsuran & bunga — ", "dihitung LMS melalui API"),
        ("Akuntansi & jurnal — ", "milik core banking"),
        ("Collection & restrukturisasi — ", "di luar origination"),
        ("Integrasi SLIK OJK — ", "profil dicatat; koneksi bureau di luar demo"),
        ("SSO produksi — ", "demo memakai mock SSO"),
    ], size=11.5, spacing=12, bullet_color=SLATE)
    footer(s, n)
    notes(s, "Batas ruang lingkup ini penting: LOS adalah sistem origination dan pengendalian, sedangkan LMS adalah sistem pembukuan dan penjadwalan kredit.")


def profile_slik(prs, n):
    s = blank(prs)
    header(s, "Profil debitur", "Data SLIK dan pemegang saham tercatat sejak pipeline",
           "Konversi hanya berjalan bila profil lengkap: data wajib, kepemilikan 100%, dan UBO teridentifikasi.")

    rect(s, 0.75, 2.25, 6.55, 4.25, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 1.0, 2.38, 5.9, 0.3, "Identitas dan klasifikasi debitur", size=12, color=NAVY, bold=True)
    data = [
        ["Field", "Nilai"],
        ["Nama debitur", "PT Nusantara Infrastruktur Tbk"],
        ["Grup usaha", "Nusantara Group · GRP-NUS-001"],
        ["NPWP / NIB", "01.234.567.8-012.000 · 8120012345678"],
        ["Bentuk & kepemilikan", "PT Terbuka · swasta nasional"],
        ["Kategori & skala", "Korporasi · usaha besar"],
        ["KBLI / sektor", "42101 — Konstruksi Jalan dan Jembatan"],
        ["Alamat", "Jl. Jend. Sudirman Kav. 52-53, Jakarta Selatan"],
        ["Segmen / rating", "Korporasi · A- (Pefindo) · KYC terverifikasi"],
    ]
    table(s, 1.0, 2.82, 6.05, 3.15, data, col_widths=[2.0, 4.05], font_size=8.8, row_height=0.35)

    rect(s, 7.55, 2.25, 5.15, 2.5, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 7.78, 2.38, 4.65, 0.3, "Pemegang saham & UBO", size=12, color=NAVY, bold=True)
    holders = [
        ["Pemegang saham", "Porsi", "Negara", "UBO"],
        ["Nusantara Holding Indonesia", "45,2%", "ID", "✓"],
        ["Victoria Infrastructure Pte Ltd", "20,0%", "SG", "–"],
        ["Masyarakat (saham publik)", "30,1%", "ID", "–"],
        ["Koperasi Karyawan Nusantara", "4,7%", "ID", "–"],
    ]
    table(s, 7.78, 2.76, 4.65, 1.6, holders, col_widths=[2.75, 0.75, 0.65, 0.5], font_size=7.9, row_height=0.32)
    text(s, 7.78, 4.42, 4.65, 0.25, "Total 100,0% — satu pemegang saham pengendali.", size=8.4, color=BRASS_DARK, bold=True)

    rect(s, 7.55, 4.9, 5.15, 1.6, fill=NAVY, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 7.78, 5.0, 4.65, 0.28, "GATE KONVERSI", size=9.5, color=BRASS, bold=True)
    text(s, 7.78, 5.3, 4.7, 1.05,
         "Profil lengkap = data wajib + total saham 100% + UBO. Jika belum, konversi ditolak dengan daftar field; "
         "profil tetap dapat diubah lewat Master Nasabah (/borrowers/[id]).",
         size=8.8, color=RGBColor(0xD6, 0xE0, 0xEC), spacing=1.05)

    text(s, 0.75, 6.62, 11.95, 0.3,
         "Alur data: prospek → master nasabah → tab Profil Debitur pada pengajuan · setiap perubahan tercatat pada audit.",
         size=9, color=SLATE, italic=True)
    footer(s, n)
    notes(s, "Tunjukkan bahwa data SLIK diisi sejak pipeline, dapat dilengkapi lewat master nasabah, dan menjadi gate konversi. "
             "Contoh memakai PT Nusantara Infrastruktur Tbk dengan empat pemegang saham dan satu UBO.")


def facilities(prs, n):
    s = blank(prs)
    header(s, "Struktur pembiayaan", "Satu fasilitas, banyak transaksi — limit per transaksi",
           "Plafon utama menaungi sub-limit BG; setiap transaksi memiliki limit, tanggal, dan sisa sendiri.")

    rect(s, 0.75, 2.25, 5.55, 4.25, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 0.98, 2.38, 5.1, 0.28, "Struktur fasilitas — LA-2026-0003", size=12, color=NAVY, bold=True)
    text(s, 0.98, 2.68, 5.1, 0.24, "PT Agro Lestari Mandiri · KMK + BG", size=8.6, color=SLATE)

    rect(s, 0.98, 3.0, 5.1, 1.18, fill=NAVY_SOFT, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
    pill(s, 1.12, 3.1, 1.55, 0.24, "TRX 1 · UTAMA", tone=NAVY, size=7.6)
    text(s, 1.12, 3.42, 4.8, 0.28, "KMK Revolving — Musim Panen", size=10.2, color=NAVY, bold=True)
    text(s, 1.12, 3.7, 4.8, 0.24, "Rp 100 miliar · 12 bulan · modal kerja · revolving", size=8.6, color=SLATE)
    text(s, 1.12, 3.94, 4.8, 0.22, "Menaungi sub-limit BG · masa tersedia 12 bulan", size=8, color=BRASS_DARK, italic=True)

    rect(s, 0.98, 4.32, 5.1, 1.18, fill=RGBColor(0xFB, 0xF3, 0xE2), shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
    pill(s, 1.12, 4.42, 1.55, 0.24, "TRX 2 · SUB-LIMIT", tone=BRASS_DARK, size=7.6)
    text(s, 1.12, 4.74, 4.8, 0.28, "Sub-limit BG — Supplier", size=10.2, color=NAVY, bold=True)
    text(s, 1.12, 5.02, 4.8, 0.24, "Rp 20 miliar · 12 bulan · trade finance", size=8.6, color=SLATE)
    text(s, 1.12, 5.26, 4.8, 0.22, "subLimitOf → TRX 1", size=8, color=BRASS_DARK, italic=True)

    text(s, 0.98, 5.62, 5.1, 0.72,
         "Satu limit ACTIVE per fasilitas. Sub-limit hanya dapat dibukukan setelah plafon utama ACTIVE.",
         size=8.8, color=SLATE, italic=True)

    rect(s, 6.5, 2.25, 6.2, 2.5, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 6.72, 2.38, 5.7, 0.28, "Buku limit per transaksi", size=12, color=NAVY, bold=True)
    data = [
        ["Transaksi", "Plafon", "Utilisasi", "Outstanding", "Sisa"],
        ["TRX 1 · KMK utama", "Rp 100 M", "Rp 40 M", "Rp 40 M", "Rp 60 M"],
        ["TRX 2 · BG sub-limit", "Rp 20 M", "Rp 0", "Rp 0", "Rp 20 M"],
    ]
    table(s, 6.72, 2.74, 5.75, 1.26, data, col_widths=[2.15, 1.05, 1.0, 1.1, 0.9], font_size=8.5, row_height=0.42)
    text(s, 6.72, 4.1, 5.75, 0.52,
         "Sisa = plafon − utilisasi. Outstanding dan tanggal penarikan pertama diisi saat ACK LMS.",
         size=8.2, color=SLATE)

    rect(s, 6.5, 4.9, 6.2, 1.6, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 6.72, 5.0, 5.7, 0.28, "Atribut yang tercatat per transaksi", size=10.5, color=NAVY, bold=True)
    bullets(s, 6.72, 5.3, 5.75, 1.1, [
        ("Kontrak / akad — ", "KMK & BG · konvensional"),
        ("Aktivasi & masa tersedia — ", "15 Okt 2026 · s.d. 15 Okt 2027"),
        ("Target pencairan — ", "TRX 1 90% · TRX 2 50%"),
        ("Grace period — ", "0 bulan"),
    ], size=8.5, spacing=2)

    text(s, 0.75, 6.62, 11.95, 0.3,
         "Pencairan memilih transaksi dan dibatasi sisa limit transaksi itu. LA-2026-0001 bahkan memiliki tiga transaksi: KI Rp 600 M + BG Rp 75 M + LC Rp 75 M.",
         size=8.8, color=SLATE, italic=True)
    footer(s, n)
    notes(s, "Jelaskan perbedaan fasilitas dan limit: fasilitas adalah struktur plafon; limit adalah record aktif per transaksi. "
             "Pencairan, outstanding, dan ACK LMS semuanya berhenti pada limit transaksi, bukan pada total fasilitas.")


def flow(prs, n):
    s = blank(prs)
    header(s, "Proses end-to-end", "Sembilan tahap dengan gate yang eksplisit",
           "Setiap perpindahan status meninggalkan audit trail dan notifikasi.")
    stages = [
        ("01", "Pipeline", "Prospek → menang", "RM"),
        ("02", "Draf", "Data & dokumen awal", "RM"),
        ("03", "Review Kredit", "Rating, memo, verifikasi", "Analis"),
        ("04", "Siap Persetujuan", "Kelengkapan terpenuhi", "Analis"),
        ("05", "Persetujuan", "DoA & kuorum", "Kepala/Komite"),
        ("06", "Disetujui", "Keputusan final", "Sistem"),
        ("07", "Legal & CP", "Akta, registrasi, syarat", "Legal"),
        ("08", "Limit", "Pembukuan & LMS", "Ops"),
        ("09", "Pencairan", "Maker–checker & ACK", "RM/Ops"),
    ]
    x0, y0 = 0.75, 2.35
    cw, gap = 1.24, 0.15
    for i, (num, title, sub, role) in enumerate(stages):
        x = x0 + i * (cw + gap)
        tone = NAVY if i < 6 else (BRASS_DARK if i < 8 else GREEN)
        rect(s, x, y0, cw, 2.35, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
        rect(s, x, y0, cw, 0.09, tone)
        text(s, x + 0.12, y0 + 0.22, cw - 0.2, 0.28, num, size=11, color=tone, bold=True)
        text(s, x + 0.12, y0 + 0.56, cw - 0.2, 0.62, title, size=11, color=NAVY, bold=True, spacing=0.95)
        text(s, x + 0.12, y0 + 1.3, cw - 0.2, 0.6, sub, size=8.8, color=SLATE, spacing=0.95)
        text(s, x + 0.12, y0 + 1.98, cw - 0.2, 0.25, role.upper(), size=7.2, color=BRASS_DARK, bold=True)

    gates = [
        ("Gate kelengkapan", "Dokumen wajib terverifikasi + rating + memo", 0.75, 2.7, NAVY_MID),
        ("Gate kewenangan", "Matriks DoA, kuorum, delegasi valid", 3.6, 3.1, NAVY_MID),
        ("Gate CP", "Akta ditandatangani + seluruh CP wajib", 6.85, 2.7, BRASS_DARK),
        ("Gate maker–checker", "Pengaju ≠ penyetuju; sisa limit cukup", 9.7, 3.0, GREEN),
    ]
    for label, desc, x, w, tone in gates:
        rect(s, x, 5.0, w, 0.95, fill=NAVY_SOFT, line=None, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
        text(s, x + 0.15, 5.1, w - 0.3, 0.25, label, size=9.2, color=tone, bold=True)
        text(s, x + 0.15, 5.38, w - 0.3, 0.5, desc, size=8.6, color=SLATE, spacing=0.95)

    text(s, 0.75, 6.2, 11.9, 0.5,
         "Jika gate gagal, aksi ditolak di server dengan daftar prasyarat yang belum terpenuhi — bukan sekadar peringatan visual.",
         size=10.5, color=SLATE, italic=True)
    footer(s, n)
    notes(s, "Gate pada slide ini adalah inti nilai LOS: keputusan tidak dapat melompati kelengkapan, kewenangan, CP, atau pemisahan fungsi.")


def roles(prs, n):
    s = blank(prs)
    header(s, "Peran", "Sembilan peran, satu alur kerja",
           "Hak akses ditegakkan di server; RM hanya melihat portofolio miliknya.")
    data = [
        ["Peran", "Tanggung jawab inti", "Aksi kunci"],
        ["Relationship Manager", "Pipeline, pengajuan, dokumen, request pencairan", "Buat/ubah draft, unggah, ajukan"],
        ["Analis Kredit", "Spreading, rating, memo, verifikasi dokumen", "Klaim review, rating, memo, verifikasi"],
        ["Kepala Kredit", "Persetujuan tahap pertama & delegasi", "Setujui/kembalikan/tolak"],
        ["Komite Kredit", "Persetujuan kolektif dengan kuorum", "Tanda tangan sesuai kuorum"],
        ["Legal & Dokumentasi", "Pengikatan, registrasi, CP/covenant", "Catat akta, penuhi CP"],
        ["Operasional Kredit", "Maker–checker, pembukuan limit, antrian LMS", "Verifikasi, book limit, kirim/retry"],
        ["Kepatuhan", "Clearance pinjaman daerah", "Verifikasi & tanda tangan"],
        ["Audit Internal", "Pembacaan menyeluruh & audit trail", "Akses baca seluruh modul"],
        ["Administrator", "Pengguna, delegasi, DoA, template", "Konfigurasi & kontrol"],
    ]
    table(s, 0.75, 2.28, 11.95, 4.4, data, col_widths=[2.6, 5.4, 3.6], font_size=9.8, row_height=0.42)
    footer(s, n)
    notes(s, "Peran mengikuti struktur organisasi credit risk dan credit operations pada bank korporasi.")


def doa(prs, n):
    s = blank(prs)
    header(s, "Tata kelola persetujuan", "Matriks DoA berbasis nilai, segmen, dan grade",
           "Aturan bersifat data-driven sehingga dapat diubah administrator tanpa mengubah kode.")
    data = [
        ["Nilai fasilitas", "Langkah persetujuan", "SLA"],
        ["≤ Rp 25 miliar", "Head of Credit (1 tanda tangan)", "24 jam"],
        ["> Rp 25 – 100 miliar", "Head of Credit (1) → Committee (2)", "24 + 48 jam"],
        ["> Rp 100 – 500 miliar", "Head of Credit (1) → Committee (3)", "24 + 48 jam"],
        ["> Rp 500 miliar", "Head (1) → Committee (3) → Board (2)", "24 + 48 + 72 jam"],
    ]
    table(s, 0.75, 2.3, 7.4, 2.55, data, col_widths=[2.2, 4.3, 1.6], font_size=10.5, row_height=0.5)

    rect(s, 8.45, 2.3, 4.25, 1.2, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
    rect(s, 8.45, 2.3, 0.06, 1.2, AMBER)
    text(s, 8.68, 2.42, 3.85, 0.28, "Eskalasi grade", size=11.5, color=NAVY, bold=True)
    text(s, 8.68, 2.74, 3.85, 0.7, "Grade 7–10 menambah langkah Komite Kredit atau menaikkan kuorum, sesuai profil risiko.", size=9.8, color=SLATE)

    rect(s, 8.45, 3.62, 4.25, 1.2, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
    rect(s, 8.45, 3.62, 0.06, 1.2, BRASS_DARK)
    text(s, 8.68, 3.74, 3.85, 0.28, "Segmen pemerintah daerah", size=11.5, color=NAVY, bold=True)
    text(s, 8.68, 4.06, 3.85, 0.7, "Selalu menambahkan langkah Kepatuhan, terlepas dari nilai fasilitas.", size=9.8, color=SLATE)

    rect(s, 8.45, 4.94, 4.25, 1.12, fill=NAVY_SOFT, line=None, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
    text(s, 8.68, 5.04, 3.85, 0.28, "Contoh nyata (demo)", size=9.2, color=BRASS_DARK, bold=True)
    text(s, 8.68, 5.32, 3.85, 0.65, "LA-2026-0001 · Rp 750 M · grade 2 → Head (1) + Committee (3) + Board (2).", size=9.3, color=SLATE)

    rect(s, 0.75, 5.12, 7.4, 1.1, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
    text(s, 0.98, 5.22, 7.0, 0.28, "Keputusan dan kuorum", size=10.5, color=NAVY, bold=True)
    text(s, 0.98, 5.5, 7.0, 0.6, "Satu orang satu suara per langkah. Langkah selesai saat kuorum terpenuhi; keputusan menyimpan signature reference (SIG-…).", size=9.3, color=SLATE)
    footer(s, n)
    notes(s, "Matriks ini dapat diuji melalui simulator di menu Administrasi → DoA pada aplikasi.")


def delegation(prs, n):
    s = blank(prs)
    header(s, "Kontrol keputusan", "Delegasi tercatat, pemisahan fungsi ditegakkan",
           "Dua mekanisme utama untuk menjaga akuntabilitas keputusan kredit.")
    rect(s, 0.75, 2.28, 5.85, 4.2, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    rect(s, 0.75, 2.28, 5.85, 0.58, NAVY)
    text(s, 1.0, 2.4, 5.3, 0.3, "DELEGASI KEWENANGAN", size=10.5, color=WHITE, bold=True)
    bullets(s, 1.0, 3.05, 5.3, 3.2, [
        ("Batas nilai — ", "delegasi hanya berlaku sampai plafon tertentu"),
        ("Masa berlaku — ", "rentang tanggal mulai dan berakhir"),
        ("Cakupan segmen — ", "ALL atau segmen tertentu"),
        ("Tanda tangan — ", "tercatat \"ATAS NAMA\" delegator"),
        ("Notifikasi — ", "delegate menerima tugas dan pemberitahuan"),
    ], size=11.2, spacing=11)
    text(s, 1.0, 5.72, 5.35, 0.55, "Contoh: Kepala Kredit mendelegasikan hingga Rp 1 T kepada Rudi Santoso s.d. 3 Des 2026.",
         size=9.6, color=BRASS_DARK, italic=True)

    rect(s, 6.78, 2.28, 5.95, 4.2, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    rect(s, 6.78, 2.28, 5.95, 0.58, GREEN)
    text(s, 7.03, 2.4, 5.4, 0.3, "MAKER–CHECKER PENCAIRAN", size=10.5, color=WHITE, bold=True)

    steps = [
        ("RM mengajukan", "Nominal ≤ sisa limit, penerima & value date"),
        ("Ops memverifikasi", "Kelengkapan instruksi dan rekening"),
        ("Ops menyetujui", "Berbeda orang dari pengaju"),
        ("LMS meng-ACK", "Utilisasi bertambah, referensi txn tersimpan"),
    ]
    y = 3.1
    for i, (head, body) in enumerate(steps):
        rect(s, 7.05, y + 0.06, 0.32, 0.32, fill=GREEN, shape=MSO_SHAPE.OVAL)
        text(s, 7.05, y + 0.09, 0.32, 0.25, str(i + 1), size=9.5, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
        text(s, 7.52, y, 4.9, 0.28, head, size=11, color=NAVY, bold=True)
        text(s, 7.52, y + 0.28, 4.9, 0.3, body, size=9.6, color=SLATE)
        y += 0.72
    text(s, 7.05, 6.02, 5.4, 0.35, "Kegagalan LMS tidak membatalkan transaksi; status FAILED dapat di-retry.",
         size=9.2, color=SLATE, italic=True)
    footer(s, n)
    notes(s, "Delegasi dan maker-checker diuji pada demo: Rudi menandatangani atas nama Hendra; Fitri menyetujui pencairan yang diajukan Budi.")


def gates(prs, n):
    s = blank(prs)
    header(s, "Gate kepatuhan", "Limit dan dana hanya bergerak bila syarat sah terpenuhi",
           "Tiga pemeriksaan berlapis mencegah pencairan tanpa dasar yang lengkap.")
    layers = [
        ("01", "Dokumen", "Checklist per tahap; dokumen wajib harus VERIFIED. Pinjaman daerah memerlukan dokumen publik (persetujuan DPRD, perda, SK KPA).", NAVY),
        ("02", "Pengikatan legal", "Akta perjanjian, nomor, notaris, tanggal tanda tangan, materai, dan status registrasi wajib tercatat.", BRASS_DARK),
        ("03", "Conditions Precedent", "CP wajib harus terpenuhi dengan bukti; waiver hanya dengan alasan tercatat. Limit terkunci selama CP terbuka.", GREEN),
    ]
    y = 2.32
    for num, title, body, tone in layers:
        rect(s, 0.75, y, 8.0, 1.18, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.07)
        rect(s, 0.75, y, 0.95, 1.18, tone)
        text(s, 0.75, y + 0.38, 0.95, 0.35, num, size=16, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
        text(s, 1.95, y + 0.14, 6.6, 0.3, title, size=13.5, color=NAVY, bold=True)
        text(s, 1.95, y + 0.48, 6.55, 0.64, body, size=9.8, color=SLATE, spacing=1.0)
        y += 1.33

    rect(s, 9.05, 2.32, 3.65, 3.86, fill=NAVY, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 9.3, 2.5, 3.15, 0.3, "ALUR GATE", size=9.5, color=BRASS, bold=True)
    chain = ["Dokumen terverifikasi", "Akta ditandatangani", "CP wajib terpenuhi", "Limit terbentuk", "Pencairan diizinkan"]
    y2 = 2.86
    for i, step in enumerate(chain):
        text(s, 9.3, y2, 3.15, 0.28, step, size=10.5, color=WHITE, bold=(i in (3, 4)))
        if i < 4:
            text(s, 9.3, y2 + 0.3, 0.3, 0.22, "↓", size=11, color=BRASS)
        y2 += 0.62
    text(s, 9.3, 5.65, 3.15, 0.4, "Gagal gate = aksi ditolak dengan daftar prasyarat.", size=8.8, color=RGBColor(0xC9, 0xD5, 0xE4), italic=True)

    text(s, 0.75, 6.32, 11.95, 0.4, "Contoh demo: LA-2026-0004 belum dapat membentuk limit karena akta belum ditandatangani dan 2 dari 3 CP wajib masih terbuka.",
         size=10, color=SLATE, italic=True)
    footer(s, n)
    notes(s, "Gate ini diuji pada data demo: percobaan book limit sebelum akta/CP akan ditolak oleh fungsi bookLimit.")


def architecture(prs, n):
    s = blank(prs)
    header(s, "Arsitektur", "LOS Next.js dengan LMS microservice terpisah",
           "Server-authoritative; LOS mengirim fakta lewat outbox, LMS menghitung jadwal.")
    layers = [
        ("UI", "React 19 · Server & Client Components · Tailwind · Kanban, stepper, timeline", NAVY),
        ("Aksi", "Server Actions — validasi, otorisasi, mutasi, audit, notifikasi", NAVY_MID),
        ("Domain", "workflow.ts (rasio, rating, matriks DoA) · auth.ts (peran & delegasi)", BRASS_DARK),
        ("Data", "JSON store atomik · sequences · audit append-only · outbox", GREEN),
    ]
    y = 2.3
    for label, body, tone in layers:
        rect(s, 0.75, y, 6.7, 0.86, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
        rect(s, 0.75, y, 1.15, 0.86, tone)
        text(s, 0.75, y + 0.27, 1.15, 0.3, label.upper(), size=9.5, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
        text(s, 2.08, y + 0.2, 5.2, 0.55, body, size=9.8, color=SLATE)
        y += 1.02

    rect(s, 7.82, 2.3, 4.88, 2.35, fill=NAVY, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 8.05, 2.44, 4.4, 0.3, "ALUR INTEGRASI", size=9.5, color=BRASS, bold=True)
    flow_items = ["Aksi pengguna", "mutate() + outbox", "Queue lokal", "LMS API :4311", "ACK + scheduleUrl"]
    fx = 8.05
    for i, item in enumerate(flow_items):
        yy = 2.8 + i * 0.32
        text(s, fx, yy, 4.4, 0.26, ("→ " if i else "") + item, size=10, color=WHITE)

    rect(s, 7.82, 4.85, 4.88, 1.55, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06)
    text(s, 8.05, 4.97, 4.4, 0.28, "Stack", size=9.5, color=BRASS_DARK, bold=True)
    text(s, 8.05, 5.28, 4.45, 1.0,
         "LOS: Next.js 15.5 · React 19.1 · TS 5.7\nLMS: Node http · TS · UI server-rendered",
         size=9.8, color=SLATE, spacing=1.15)

    text(s, 0.75, 6.42, 6.7, 0.5, "Produksi: ganti store dengan PostgreSQL, SSO OIDC, object storage, dan broker pesan.",
         size=9.5, color=SLATE, italic=True)
    footer(s, n)
    notes(s, "Arsitektur sengaja sederhana agar demo dapat dijalankan tanpa infrastruktur, namun batas domainnya siap dimigrasikan.")


def integration(prs, n):
    s = blank(prs)
    header(s, "Integrasi LMS", "Transactional outbox dan API idempotent",
           "LOS tidak memanggil LMS secara langsung dari aksi pengguna.")
    code = (
        'POST {LMS_API_URL}/api/v1/integrations/los/disbursement\n'
        'Idempotency-Key: dis-dis_c0cd7dc3\n'
        'x-api-key: <LMS_API_KEY, opsional>\n\n'
        '{\n'
        '  "txnRef": "DIS-2026-0193",\n'
        '  "limitRef": "FAC-2026-0006",\n'
        '  "amount": 5000000000,\n'
        '  "valueDate": "2026-11-30",\n'
        '  "beneficiary": "Kementerian PUPR",\n'
        '  "account": "998-01-0004455-2",\n'
        '  "bank": "Bank Nusa Cab. Bandung",\n'
        '  "method": "TRANSFER",\n'
        '  "tenorMonths": 24\n'
        '}'
    )
    rect(s, 0.75, 2.3, 6.55, 3.7, fill=RGBColor(0x14, 0x22, 0x33), shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
    text(s, 1.0, 2.48, 6.1, 3.4, code, size=9.2, color=RGBColor(0xD6, 0xE4, 0xF0), font="Consolas", spacing=1.05)
    text(s, 0.75, 6.15, 6.55, 0.4, "Schedule angsuran dibentuk LMS dari parameter fasilitas; LOS hanya mengirim fakta pencairan.", size=9.2, color=SLATE, italic=True)

    cards = [
        ("Idempotensi", "Kunci deterministik lim-<id>-v<n> dan dis-<id> mencegah pencatatan ganda.", NAVY_MID),
        ("LIVE atau simulasi", "LMS_API_URL aktif → HTTP nyata; tanpa itu ACK simulasi lokal tetap berjalan.", AMBER),
        ("Satu transaksi logis", "Perubahan status dan pesan ditulis dalam mutate() yang sama.", NAVY),
        ("Acknowledgment", "ACK menyimpan lmsRef, lmsTxnId, scheduleUrl, dan menaikkan utilisasi.", GREEN),
    ]
    y = 2.3
    for title, body, tone in cards:
        rect(s, 7.62, y, 5.08, 0.94, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
        rect(s, 7.62, y, 0.06, 0.94, tone)
        text(s, 7.86, y + 0.1, 4.6, 0.28, title, size=10.5, color=NAVY, bold=True)
        text(s, 7.86, y + 0.4, 4.65, 0.5, body, size=9.2, color=SLATE, spacing=0.98)
        y += 1.04
    footer(s, n)
    notes(s, "Alur LIVE sudah diuji: limit LA-2026-0004 menjadi FAC-2026-0006, pencairan DIS-2026-0193 menjadi DD-2026-0007 dengan schedule 24 periode.")


def lms_overview(prs, n):
    s = blank(prs)
    header(s, "LMS Nusantara", "Mesin jadwal angsuran sebagai layanan terpisah",
           "UI dan REST API sendiri; LOS hanya mengirim fakta, LMS menghitung dan menyimpan schedule.")

    rect(s, 0.75, 2.3, 6.0, 3.65, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 0.98, 2.45, 5.5, 0.3, "ENGINE SCHEDULE", size=9.5, color=BRASS_DARK, bold=True)
    bullets(s, 0.98, 2.82, 5.5, 3.0, [
        ("Day count — ", "ACT/360, ACT/365, 30/360 (NASD)"),
        ("Amortisasi — ", "annuity, effective, flat, bullet; balloon"),
        ("Frekuensi — ", "bunga dan pokok terpisah: bulanan s.d. tahunan"),
        ("Grace — ", "interest-only atau full moratorium + kapitalisasi"),
        ("Rate — ", "fixed atau floating (base + margin); syariah"),
        ("Lifecycle — ", "refloat, restrukturisasi, standstill, write-off"),
    ], size=10.2, spacing=5)

    rect(s, 6.95, 2.3, 5.75, 3.65, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    text(s, 7.18, 2.45, 5.2, 0.3, "UI & OPERASI", size=9.5, color=BRASS_DARK, bold=True)
    bullets(s, 7.18, 2.82, 5.2, 3.0, [
        ("Dashboard — ", "plafon, outstanding, maturity, cashflow"),
        ("Detail tranche — ", "schedule sticky, grace, status per baris"),
        ("Aksi — ", "bayar, refloat, restrukturisasi, standstill, write-off"),
        ("Report — ", "portfolio, jatuh tempo, maturity, lifecycle + CSV"),
        ("Kontrak API — ", "halaman /api-docs dengan contoh payload"),
    ], size=10.2, spacing=5)

    stats = [
        ("4311", "Port LMS", "UI + API v1"),
        ("48", "Automated tests", "36 engine · 12 API"),
        ("9", "Endpoint inti", "fasilitas, tranche, lifecycle, report"),
        ("LIVE", "Gateway LOS", "LMS_API_URL + idempotency"),
    ]
    x = 0.75
    for value, label, sub in stats:
        stat(s, x, 6.08, 2.9, 0.95, value, label, sub)
        x += 3.02
    footer(s, n)
    notes(s, "LMS berjalan di folder lms/ sebagai Node HTTP server mandiri. Drawdown menghasilkan schedule per tranche; outstanding dan lifecycle menjadi sumber kebenaran.")


def demo_numbers(prs, n):
    s = blank(prs)
    header(s, "Dataset demo", "Tujuh pengajuan mencakup seluruh status kunci",
           "Data disiapkan agar setiap skenario dapat didemonstrasikan tanpa mengubah basis data.")
    stats = [
        ("14", "Pengguna", "Sembilan peran"),
        ("9", "Prospek", "Rp 2,25 T terbuka"),
        ("7", "Pengajuan", "Semua status kunci"),
        ("61", "Dokumen", "Checklist per tahap"),
    ]
    x = 0.75
    for value, label, sub in stats:
        stat(s, x, 2.3, 2.9, 1.42, value, label, sub)
        x += 3.02

    data = [
        ["Status", "Pengajuan", "Situasi"],
        ["DRAFT", "LA-2026-0007", "Draft baru untuk dilengkapi RM"],
        ["CREDIT_REVIEW", "LA-2026-0002", "Pemda Surabaya; dokumen SK KPA ditolak"],
        ["READY_FOR_APPROVAL", "LA-2026-0005", "Grade 8; siap dikirim ke komite"],
        ["IN_APPROVAL", "LA-2026-0001", "Rp 750 M; 1 dari 3 tanda tangan komite"],
        ["RETURNED", "LA-2026-0006", "Dikembalikan Kepala Kredit untuk revisi"],
        ["LEGAL_BINDING", "LA-2026-0004", "Draft akta Rev.2; CP 1/3"],
        ["LIMIT_ESTABLISHED", "LA-2026-0003", "2 limit aktif: KMK Rp 100 M + BG Rp 20 M; utilised Rp 40 M"],
    ]
    table(s, 0.75, 4.0, 11.95, 2.62, data, col_widths=[2.3, 2.5, 7.1], font_size=9.6, row_height=0.32)
    footer(s, n)
    notes(s, "Angka mengikuti seed: 14 pengguna, 9 prospek, 7 pengajuan, 61 dokumen, 2 limit transaksi aktif, 4 pesan outbox.")


def screens(prs, n):
    s = blank(prs)
    header(s, "Pengalaman pengguna", "Antarmuka berbahasa Indonesia, kontekstual per peran",
           "Navigasi tunggal dengan badge tugas; aksi hanya muncul bagi pengguna berwenang.")

    # dashboard mock
    rect(s, 0.75, 2.3, 5.85, 3.6, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
    rect(s, 0.75, 2.3, 0.55, 3.6, NAVY)
    for i in range(6):
        rect(s, 0.86, 2.5 + i * 0.5, 0.32, 0.18, fill=RGBColor(0x3E, 0x5A, 0x80))
    text(s, 1.5, 2.46, 4.7, 0.3, "Dashboard", size=12, color=NAVY, bold=True)
    for i, (v, l) in enumerate([("Rp 4,08 T", "Pipeline"), ("Rp 750 M", "Persetujuan"), ("Rp 120 M", "Disetujui"), ("Rp 40 M", "Realisasi")]):
        x = 1.48 + (i % 2) * 2.42
        y = 2.86 + (i // 2) * 1.02
        rect(s, x, y, 2.24, 0.88, fill=NAVY_SOFT, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.1)
        text(s, x + 0.14, y + 0.12, 2.0, 0.3, v, size=12.5, color=NAVY, bold=True)
        text(s, x + 0.14, y + 0.5, 2.0, 0.22, l.upper(), size=7, color=SLATE, bold=True)
    text(s, 1.48, 5.05, 4.7, 0.3, "Tugas persetujuan & perhatian SLA", size=9, color=NAVY, bold=True)
    rect(s, 1.48, 5.38, 4.86, 0.32, fill=RGBColor(0xFB, 0xF3, 0xE2))
    text(s, 1.58, 5.42, 4.7, 0.24, "LA-2026-0001 · Committee · jatuh tempo besok", size=7.6, color=AMBER)

    # kanban mock
    rect(s, 6.85, 2.3, 5.85, 3.6, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
    text(s, 7.08, 2.42, 5.4, 0.3, "Pipeline", size=12, color=NAVY, bold=True)
    cols = [("Prospek", 3, NAVY_SOFT), ("Proposal", 2, NAVY_SOFT), ("Negosiasi", 1, NAVY_SOFT), ("Menang", 2, RGBColor(0xE6, 0xF2, 0xEC))]
    cx = 7.08
    for label, count, fill in cols:
        rect(s, cx, 2.8, 1.32, 2.85, fill=fill, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
        text(s, cx + 0.1, 2.88, 1.12, 0.24, label, size=8, color=NAVY, bold=True)
        text(s, cx + 1.02, 2.88, 0.22, 0.22, str(count), size=8, color=BRASS_DARK, bold=True)
        for i in range(count):
            rect(s, cx + 0.08, 3.18 + i * 0.62, 1.16, 0.52, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
            text(s, cx + 0.14, 3.24 + i * 0.62, 1.02, 0.4, "OPP\nRp …", size=6.4, color=SLATE, spacing=0.95)
        cx += 1.4

    bullets(s, 0.75, 6.1, 11.9, 0.7, [
        ("Detail pengajuan — ", "stepper sembilan tahap, tab konteks, banner aksi sesuai status"),
        ("Antrean khusus — ", "Tugas Saya, Legal & CP, Limit, Pencairan, Interface LMS, Audit"),
    ], size=9.8, spacing=3)
    footer(s, n)
    notes(s, "Mock ini menggambarkan dashboard dan pipeline; tampilan sebenarnya diuji melalui browser pada alur yang sama.")


def verification(prs, n):
    s = blank(prs)
    header(s, "Verifikasi", "Diuji pada aplikasi yang berjalan",
           "Pemeriksaan dilakukan melalui browser dan validasi data setelah setiap aksi.")
    checks = [
        ("Login & navigasi", "14 identitas demo; dashboard, pipeline, pengajuan, admin, laporan merespons 200.", GREEN),
        ("Delegasi & kuorum", "Rudi menandatangani atas nama Hendra; hitungan komite 1 → 2 dari 3; notifikasi terkirim.", GREEN),
        ("Maker–checker", "Fitri menyetujui pencairan yang diajukan Budi; outbox DISBURSEMENT terbentuk.", GREEN),
        ("Outbox & ACK", "Pesan QUEUED di-ACK; utilised limit naik; lmsTxnId dan scheduleUrl tersimpan.", GREEN),
        ("LMS engine", "36 engine test + 12 API test lulus: day count, grace, lifecycle, integrasi, report.", GREEN),
        ("Gate & validasi", "Guard idempotensi mencegah pesan ganda; CP, kelengkapan profil SLIK, dan gate limit memblokir aksi.", GREEN),
        ("Kualitas kode", "LOS dan LMS lolos tsc --noEmit; seluruh rute utama 200.", GREEN),
    ]
    y = 2.3
    for title, body, tone in checks:
        rect(s, 0.75, y, 11.95, 0.58, fill=WHITE, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
        rect(s, 0.75, y + 0.17, 0.24, 0.24, fill=tone, shape=MSO_SHAPE.OVAL)
        text(s, 1.12, y + 0.06, 3.3, 0.28, title, size=10.2, color=NAVY, bold=True)
        text(s, 4.55, y + 0.1, 8.0, 0.4, body, size=9.2, color=SLATE)
        y += 0.65
    footer(s, n)
    notes(s, "Bukti uji juga dicatat pada dokumen FSD (34 skenario UAT) dan knowledge base proyek.")


def roadmap(prs, n):
    s = blank(prs)
    header(s, "Jalan ke produksi", "Fondasi demo, langkah produksi yang terukur",
           "Setiap komponen demo memiliki pasangan produksi yang jelas.")
    data = [
        ["Area", "Demo", "Produksi"],
        ["Persistensi", "Berkas JSON atomik", "PostgreSQL + transaksi & penguncian"],
        ["Identitas", "Mock SSO (pilih pengguna)", "OIDC/SAML korporat, cookie bertanda tangan"],
        ["Dokumen", "Metadata + tautan", "Object storage, versi, antivirus"],
        ["Integrasi", "Outbox + gateway LMS idempotent", "Worker + broker, DLQ, observabilitas"],
        ["Audit", "Append-only di JSON", "Tabel audit immutable + retensi regulasi"],
        ["Operasi", "Single instance", "Multi-instance, backup, DR, APM"],
    ]
    table(s, 0.75, 2.3, 11.95, 3.15, data, col_widths=[2.2, 4.5, 5.2], font_size=10.2, row_height=0.4)
    rect(s, 0.75, 5.6, 11.95, 0.95, fill=NAVY, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
    text(s, 1.0, 5.75, 11.4, 0.65,
         "Rekomendasi: mulai dari integrasi LMS dan SSO, lalu migrasi data pengajuan aktif sebelum go-live terbatas pada satu unit korporasi.",
         size=11.5, color=WHITE)
    footer(s, n)
    notes(s, "Rekomendasi urutan: SSO → database → object storage → worker integrasi → observabilitas → uji penetrasi.")


def closing(prs, n):
    s = blank(prs)
    rect(s, 0, 0, W, H, NAVY)
    rect(s, 0, 0, 0.22, H, BRASS)
    text(s, 1.0, 1.5, 7.5, 0.3, "NUSALOS", size=11, color=BRASS, bold=True)
    text(s, 1.0, 1.95, 10.8, 1.3, "Satu alur, satu kebenaran,\nsatu jejak keputusan.", size=34, color=WHITE, bold=True, spacing=1.0)
    text(s, 1.0, 3.6, 10.0, 0.9,
         "Dari prospek hingga dana cair — dengan kewenangan yang ditegakkan, dokumen yang terkontrol,\ndan integrasi LMS yang idempotent.",
         size=13.5, color=RGBColor(0xC9, 0xD6, 0xE6), spacing=1.2)
    rect(s, 1.0, 4.75, 1.1, 0.04, BRASS)
    text(s, 1.0, 5.0, 10.5, 1.0,
         "Terima kasih.\nDokumen: BRD · TRD · FSD · Knowledge base · Aplikasi demo (localhost:4310)",
         size=11, color=RGBColor(0xA9, 0xBA, 0xD0), spacing=1.3)
    text(s, 11.6, 6.9, 1.0, 0.3, f"{n:02d}", size=9, color=RGBColor(0x8F, 0xA5, 0xBF), align=PP_ALIGN.RIGHT)
    notes(s, "Tutup dengan menawarkan demo langsung: login sebagai Budi (RM), Rudi (delegasi), lalu Fitri (Operasional).")


def main() -> None:
    prs = new_deck()
    cover(prs)
    agenda(prs, 2)
    problem(prs, 3)
    scope(prs, 4)
    profile_slik(prs, 5)
    facilities(prs, 6)
    flow(prs, 7)
    roles(prs, 8)
    doa(prs, 9)
    delegation(prs, 10)
    gates(prs, 11)
    architecture(prs, 12)
    integration(prs, 13)
    lms_overview(prs, 14)
    demo_numbers(prs, 15)
    screens(prs, 16)
    verification(prs, 17)
    roadmap(prs, 18)
    closing(prs, 19)

    out = Path("deliverables/NusaLOS-Presentation.pptx")
    out.parent.mkdir(parents=True, exist_ok=True)
    prs.save(out)
    print(f"OK  {out}  ({len(prs.slides)} slides)")


if __name__ == "__main__":
    main()
