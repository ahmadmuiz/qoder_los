#!/usr/bin/env node
/**
 * Builds the developer knowledge graph for docs/knowledge.
 * Output: knowledge-graph.json (machine) + knowledge-graph.md (Mermaid).
 * No dependencies; run with: node scripts/build_knowledge_graph.mjs
 */
import fs from "node:fs";
import path from "node:path";

const outDir = path.join(process.cwd(), "docs", "knowledge");
const generatedAt = new Date().toISOString().slice(0, 10);

const docs = [
  ["d01", "01 · Arsitektur", "01-arsitektur.md", "Runtime Next.js, Server Actions, store JSON, konvensi kode."],
  ["d02", "02 · Model data", "02-model-data.md", "Entitas, relasi, status, dan invarian yang dijaga kode."],
  ["d03", "03 · Alur proses", "03-alur-proses.md", "Pipeline hingga pencairan beserta fungsi dan prasyaratnya."],
  ["d04", "04 · Mesin persetujuan", "04-mesin-persetujuan.md", "Matriks DoA, kuorum, siklus, delegasi, SLA."],
  ["d05", "05 · Integrasi LMS", "05-integrasi-lms.md", "Outbox, idempotensi, acknowledgment, retry, kontrak API."],
  ["d06", "06 · Keamanan & audit", "06-keamanan-audit.md", "Sesi, peran, cakupan data, jejak audit, pengerasan produksi."],
  ["d07", "07 · Log pengembangan", "07-devlog.md", "Kronologi, keputusan desain, bug dan perbaikannya."],
  ["d08", "08 · Rencana uji", "08-test-plan.md", "34 skenario UAT, uji negatif, prosedur regresi."],
  ["d09", "09 · Checklist review", "09-review-checklist.md", "Hal wajib diperiksa sebelum merge dan celah yang diketahui."],
  ["d10", "10 · Glosarium", "10-glosarium.md", "Istilah bisnis dan teknis yang dipakai konsisten."],
];

const roles = [
  ["r_admin", "ADMIN", "Administrator"],
  ["r_rm", "RM", "Relationship Manager"],
  ["r_analyst", "ANALYST", "Analis kredit"],
  ["r_head", "CREDIT_HEAD", "Kepala kredit"],
  ["r_comm", "COMMITTEE", "Komite kredit"],
  ["r_legal", "LEGAL", "Legal"],
  ["r_ops", "OPS", "Operasional kredit"],
  ["r_comp", "COMPLIANCE", "Kepatuhan"],
  ["r_audit", "AUDITOR", "Auditor internal"],
];

const stages = [
  ["s_pipe", "Pipeline", "Prospek dan kualifikasi"],
  ["s_draft", "Draft & submit", "Penyusunan pengajuan dan prasyarat"],
  ["s_review", "Review kredit", "Dokumen, rating, memo"],
  ["s_appr", "Persetujuan", "Matriks DoA dan kuorum"],
  ["s_legal", "Legal & CP", "Pengikatan dan pemenuhan syarat"],
  ["s_limit", "Limit", "Pembukuan limit dan outbox"],
  ["s_disb", "Pencairan", "Maker–checker pencairan"],
  ["s_int", "Integrasi LMS", "Pengiriman, ACK, retry"],
];

const actions = [
  ["a_profile", "updateProfile/addShareholder", "Lengkapi profil SLIK dan pemegang saham (master nasabah)."],
  ["a_convert", "convertOpportunity", "Konversi prospek WON (profil lengkap) menjadi pengajuan DRAFT."],
  ["a_submit", "submitApplication", "Ajukan DRAFT setelah KYC dan dokumen intake lengkap."],
  ["a_docs", "attach/reviewDocument", "Unggah dan verifikasi dokumen."],
  ["a_ready", "markReadyForApproval", "Tandai siap persetujuan setelah rating dan memo."],
  ["a_send", "sendToApproval", "Bentuk langkah dari matriks DoA dan mulai siklus."],
  ["a_decide", "decideStep", "Tanda tangan, tolak, atau kembalikan tahap."],
  ["a_bind", "start/updateLegalBinding", "Mulai dan perbarui pengikatan legal."],
  ["a_cond", "setCondition", "Penuhi atau waive CP/covenant dengan bukti."],
  ["a_book", "bookLimit", "Bukukan limit setelah perjanjian ditandatangani."],
  ["a_reqdis", "requestDisbursement", "Ajukan pencairan dalam plafon tersedia."],
  ["a_checkdis", "checkDisbursement", "Verifikasi pencairan oleh OPS."],
  ["a_apprdis", "approveDisbursement", "Setujui pencairan dan buat pesan outbox."],
  ["a_ack", "processOutbox", "Kirim pesan dan catat acknowledgment LMS."],
  ["a_retry", "retryOutbox", "Kembalikan pesan FAILED ke antrian."],
  ["a_deleg", "create/revokeDelegation", "Kelola delegasi kewenangan."],
];

const entities = [
  ["e_app", "Application", "Pengajuan kredit dan statusnya."],
  ["e_opp", "Opportunity", "Prospek pipeline."],
  ["e_borrower", "Borrower", "Nasabah/debitur, profil SLIK, dan segmennya."],
  ["e_shareholder", "Shareholder", "Pemegang saham dan UBO pada master nasabah."],
  ["e_facility", "Facility", "Fasilitas per transaksi, termasuk sub-limit."],
  ["e_doc", "DocumentItem", "Checklist dokumen dan status verifikasi."],
  ["e_step", "ApprovalStep", "Langkah persetujuan per siklus."],
  ["e_decision", "ApprovalDecision", "Tanda tangan, penolakan, pengembalian."],
  ["e_cond", "ConditionItem", "CP dan covenant."],
  ["e_legal", "LegalBinding", "Perjanjian kredit dan akta."],
  ["e_limit", "LimitRecord", "Plafon aktif dan utilisasi."],
  ["e_disb", "Disbursement", "Permintaan pencairan maker–checker."],
  ["e_outbox", "OutboxMessage", "Pesan integrasi idempotent."],
  ["e_deleg", "Delegation", "Pelimpahan kewenangan."],
  ["e_doa", "DoaRule", "Matriks kewenangan berbasis data."],
  ["e_user", "User", "Akun, peran, dan unit."],
  ["e_notif", "Notification", "Pesan tugas, SLA, dan sistem."],
  ["e_audit", "AuditEntry", "Jejak peristiwa append-only."],
];

const systems = [["sys_lms", "LMS", "Loan Management System (simulasi gateway)."]];

const nodeMeta = new Map();
const add = (id, label, type, description) => {
  if (nodeMeta.has(id)) throw new Error(`Duplicate node id: ${id}`);
  nodeMeta.set(id, { id, label, type, description });
};
docs.forEach(([id, label, file, description]) => add(id, label, "doc", `${description} Berkas: ${file}`));
roles.forEach(([id, label, description]) => add(id, label, "role", description));
stages.forEach(([id, label, description]) => add(id, label, "stage", description));
actions.forEach(([id, label, description]) => add(id, label, "action", description));
entities.forEach(([id, label, description]) => add(id, label, "entity", description));
systems.forEach(([id, label, description]) => add(id, label, "system", description));

const edges = [];
const link = (from, to, label = "", kind = "rel") => {
  if (!nodeMeta.has(from) || !nodeMeta.has(to)) throw new Error(`Unknown edge ${from} -> ${to}`);
  edges.push({ from, to, label, kind });
};

// Dokumen -> objek yang dijelaskan
["e_app", "e_user", "e_audit"].forEach((e) => link("d01", e, "menjelaskan", "doc"));
["e_opp", "e_borrower", "e_shareholder", "e_facility", "e_app", "e_doc", "e_step", "e_cond", "e_legal", "e_limit", "e_disb", "e_outbox", "e_deleg"].forEach((e) =>
  link("d02", e, "menjelaskan", "doc"),
);
["s_pipe", "s_draft", "s_review", "s_appr", "s_legal", "s_limit", "s_disb", "s_int"].forEach((s) =>
  link("d03", s, "menjelaskan", "doc"),
);
["e_doa", "e_step", "e_decision", "e_deleg"].forEach((e) => link("d04", e, "menjelaskan", "doc"));
["e_outbox", "e_limit", "e_disb"].forEach((e) => link("d05", e, "menjelaskan", "doc"));
["e_user", "e_audit", "e_deleg"].forEach((e) => link("d06", e, "menjelaskan", "doc"));
["d01", "d02", "d03", "d04", "d05", "d06"].forEach((d) => link("d07", d, "merujuk", "doc"));
["e_app", "e_borrower", "e_facility", "e_doc", "e_step", "e_limit", "e_disb", "e_outbox"].forEach((e) => link("d08", e, "menguji", "doc"));
["e_app", "e_step", "e_cond", "e_limit", "e_disb"].forEach((e) => link("d09", e, "memeriksa", "doc"));
["e_app", "e_disb", "e_outbox", "e_doa"].forEach((e) => link("d10", e, "mendefinisikan", "doc"));

// Peran -> aksi
link("r_rm", "a_profile", "menjalankan", "role");
link("r_admin", "a_profile", "menjalankan", "role");
link("r_rm", "a_convert", "menjalankan", "role");
link("r_rm", "a_reqdis", "menjalankan", "role");
link("r_analyst", "a_docs", "menjalankan", "role");
link("r_analyst", "a_ready", "menjalankan", "role");
link("r_analyst", "a_send", "dapat mengirim", "role");
link("r_head", "a_send", "menjalankan", "role");
link("r_head", "a_apprdis", "menjalankan", "role");
link("r_head", "a_deleg", "membuat", "role");
link("r_comm", "a_decide", "menandatangani", "role");
link("r_legal", "a_bind", "menjalankan", "role");
link("r_legal", "a_cond", "menjalankan", "role");
link("r_ops", "a_book", "menjalankan", "role");
link("r_ops", "a_checkdis", "menjalankan", "role");
link("r_ops", "a_apprdis", "menjalankan", "role");
link("r_ops", "a_ack", "menjalankan", "role");
link("r_ops", "a_retry", "menjalankan", "role");
link("r_comp", "a_cond", "menjalankan", "role");
link("r_admin", "a_deleg", "menjalankan", "role");
link("r_admin", "a_ack", "dapat menjalankan", "role");
link("r_audit", "e_audit", "membaca", "role");

// Tahap -> aksi
link("s_pipe", "a_profile", "berisi", "stage");
link("s_pipe", "a_convert", "berisi", "stage");
link("s_draft", "a_submit", "berisi", "stage");
link("s_review", "a_docs", "berisi", "stage");
link("s_review", "a_ready", "berisi", "stage");
link("s_appr", "a_send", "berisi", "stage");
link("s_appr", "a_decide", "berisi", "stage");
link("s_legal", "a_bind", "berisi", "stage");
link("s_legal", "a_cond", "berisi", "stage");
link("s_limit", "a_book", "berisi", "stage");
link("s_disb", "a_reqdis", "berisi", "stage");
link("s_disb", "a_checkdis", "berisi", "stage");
link("s_disb", "a_apprdis", "berisi", "stage");
link("s_int", "a_ack", "berisi", "stage");
link("s_int", "a_retry", "berisi", "stage");

// Aksi -> entitas
link("a_profile", "e_borrower", "memperbarui", "action");
link("a_profile", "e_shareholder", "memperbarui", "action");
link("a_profile", "e_audit", "mencatat", "action");
link("a_convert", "e_app", "membuat", "action");
link("a_convert", "e_facility", "membuat", "action");
link("a_submit", "e_doc", "memeriksa", "action");
link("a_docs", "e_doc", "mengubah", "action");
link("a_ready", "e_app", "mengubah", "action");
link("a_send", "e_step", "membentuk", "action");
link("a_decide", "e_decision", "mencatat", "action");
link("a_decide", "e_step", "menutup", "action");
link("a_bind", "e_legal", "mengubah", "action");
link("a_cond", "e_cond", "mengubah", "action");
link("a_book", "e_limit", "membuat", "action");
link("a_book", "e_outbox", "mengantrikan", "action");
link("a_reqdis", "e_disb", "membuat", "action");
link("a_checkdis", "e_disb", "memverifikasi", "action");
link("a_apprdis", "e_disb", "menyetujui", "action");
link("a_apprdis", "e_outbox", "mengantrikan", "action");
link("a_ack", "e_outbox", "menutup", "action");
link("a_ack", "e_limit", "menambah utilisasi", "action");
link("a_ack", "e_disb", "meng-ACK", "action");
link("a_retry", "e_outbox", "mengulang", "action");
link("a_deleg", "e_deleg", "mengelola", "action");
link("a_decide", "e_audit", "mencatat", "action");
link("a_book", "e_audit", "mencatat", "action");
link("a_apprdis", "e_audit", "mencatat", "action");
link("a_cond", "e_audit", "mencatat", "action");

// Relasi entitas dan sistem
link("s_pipe", "s_draft", "berikutnya", "flow");
link("s_draft", "s_review", "berikutnya", "flow");
link("s_review", "s_appr", "berikutnya", "flow");
link("s_appr", "s_legal", "berikutnya", "flow");
link("s_legal", "s_limit", "berikutnya", "flow");
link("s_limit", "s_disb", "berikutnya", "flow");
link("s_disb", "s_int", "berikutnya", "flow");
link("s_appr", "s_review", "RETURNED", "flow");
link("e_opp", "e_app", "dikonversi menjadi", "entity");
link("e_app", "e_borrower", "milik", "entity");
link("e_borrower", "e_shareholder", "memiliki", "entity");
link("e_app", "e_facility", "memiliki", "entity");
link("e_facility", "e_facility", "sub-limit dari", "entity");
link("e_facility", "e_limit", "dibukukan menjadi", "entity");
link("e_app", "e_doc", "memiliki", "entity");
link("e_app", "e_step", "memiliki", "entity");
link("e_app", "e_cond", "memiliki", "entity");
link("e_app", "e_legal", "memiliki", "entity");
link("e_app", "e_limit", "memiliki", "entity");
link("e_app", "e_disb", "memiliki", "entity");
link("e_step", "e_decision", "berisi", "entity");
link("e_doa", "e_step", "membentuk", "entity");
link("e_deleg", "e_step", "memungkinkan tanda tangan", "entity");
link("e_limit", "e_disb", "membatasi", "entity");
link("e_disb", "e_outbox", "mengantrikan", "entity");
link("e_outbox", "sys_lms", "dikirim ke", "entity");
link("e_user", "e_audit", "menghasilkan", "entity");
link("e_step", "e_notif", "memicu", "entity");

const order = ["doc", "role", "stage", "action", "entity", "system"];
const nodes = [...nodeMeta.values()].sort((a, b) => {
  const t = order.indexOf(a.type) - order.indexOf(b.type);
  return t !== 0 ? t : a.id.localeCompare(b.id);
});

const graph = {
  version: 1,
  generatedAt,
  source: "scripts/build_knowledge_graph.mjs",
  nodes,
  edges,
  stats: {
    nodes: nodes.length,
    edges: edges.length,
    byType: Object.fromEntries(order.map((t) => [t, nodes.filter((n) => n.type === t).length])),
  },
};

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "knowledge-graph.json"), JSON.stringify(graph, null, 2) + "\n", "utf8");

const escape = (s) => String(s).replace(/"/g, "'");
const idOf = (prefix, raw) => `${prefix}_${raw.replace(/[^a-zA-Z0-9]/g, "_")}`;
const mermaidId = (node) => {
  const base = node.id.replace(/_/g, "");
  if (node.type === "doc") return node.id;
  if (node.type === "role") return idOf("role", node.id);
  if (node.type === "stage") return idOf("stage", node.id);
  if (node.type === "action") return idOf("act", node.id);
  if (node.type === "entity") return idOf("ent", node.id);
  return idOf("sys", node.id);
};
const mNode = new Map(nodes.map((n) => [n.id, mermaidId(n)]));

const edgeLine = (e) => `${mNode.get(e.from)} -->|${escape(e.label || e.kind)}| ${mNode.get(e.to)}`;
const byKind = (k) => edges.filter((e) => e.kind === k);

const lines = [];
lines.push("# Graf Pengetahuan NusaLOS");
lines.push("");
lines.push(`Dibangun otomatis oleh \`scripts/build_knowledge_graph.mjs\` pada ${generatedAt}. Jangan mengedit manual; ubah daftar di skrip lalu bangun ulang.`);
lines.push("");
lines.push(`- **${graph.stats.byType.doc} dokumen**, **${graph.stats.byType.role} peran**, **${graph.stats.byType.stage} tahap**, **${graph.stats.byType.action} aksi**, **${graph.stats.byType.entity} entitas**, **${graph.stats.byType.system} sistem**`);
lines.push(`- **${graph.stats.edges} relasi**; versi mesin: [knowledge-graph.json](knowledge-graph.json)`);
lines.push("");
lines.push("## Cara membaca");
lines.push("");
lines.push("- Panah bertanda **menjelaskan/menguji/memeriksa** menghubungkan dokumen ke objek yang dibahas.");
lines.push("- Panah **berikutnya** adalah alur normal; panah **RETURNED** adalah jalur revisi.");
lines.push("- Peran hanya dapat menjalankan aksi yang terhubung; pengecualian dan delegasi dijelaskan di [04-mesin-persetujuan.md](04-mesin-persetujuan.md).");
lines.push("- Utilisasi limit berubah pada aksi **processOutbox**, bukan pada persetujuan pencairan.");
lines.push("");
lines.push("```mermaid");
lines.push("flowchart LR");
lines.push("  subgraph DOCS[\"Dokumen knowledge base\"]");
docs.forEach(([id, label]) => lines.push(`    ${id}["${escape(label)}"]`));
lines.push("  end");
lines.push("  subgraph ROLES[\"Peran\"]");
roles.forEach(([id, label]) => lines.push(`    ${mNode.get(id)}["${escape(label)}"]`));
lines.push("  end");
lines.push("  subgraph STAGES[\"Tahap proses\"]");
stages.forEach(([id, label]) => lines.push(`    ${mNode.get(id)}["${escape(label)}"]`));
lines.push("  end");
lines.push("  subgraph ACTIONS[\"Aksi Server Action\"]");
actions.forEach(([id, label]) => lines.push(`    ${mNode.get(id)}["${escape(label)}"]`));
lines.push("  end");
lines.push("  subgraph ENTITIES[\"Entitas domain\"]");
entities.forEach(([id, label]) => lines.push(`    ${mNode.get(id)}[("${escape(label)}")]`));
lines.push("  end");
lines.push("  subgraph SYSTEM[\"Sistem eksternal\"]");
systems.forEach(([id, label]) => lines.push(`    ${mNode.get(id)}[["${escape(label)}"]]`));
lines.push("  end");
lines.push("");
byKind("doc").forEach((e) => lines.push(`  ${edgeLine(e)}`));
lines.push("");
byKind("flow").forEach((e) => lines.push(`  ${edgeLine(e)}`));
lines.push("");
byKind("stage").forEach((e) => lines.push(`  ${edgeLine(e)}`));
lines.push("");
byKind("role").forEach((e) => lines.push(`  ${edgeLine(e)}`));
lines.push("");
byKind("action").forEach((e) => lines.push(`  ${edgeLine(e)}`));
lines.push("");
byKind("entity").forEach((e) => lines.push(`  ${edgeLine(e)}`));
lines.push("");
lines.push("  classDef doc fill:#EEF2F7,stroke:#0F2A4A,color:#0F2A4A");
lines.push("  classDef role fill:#F7F0DF,stroke:#8A631E,color:#5B3D0E");
lines.push("  classDef stage fill:#0F2A4A,stroke:#0F2A4A,color:#FFFFFF");
lines.push("  classDef action fill:#FFFFFF,stroke:#0F2A4A,color:#0F2A4A");
lines.push("  classDef entity fill:#E8F0EA,stroke:#2F6B4F,color:#1F4735");
lines.push("  classDef system fill:#F3E8E8,stroke:#8B3A3A,color:#5C2222");
lines.push(`  class ${docs.map(([id]) => id).join(",")} doc`);
lines.push(`  class ${roles.map(([id]) => mNode.get(id)).join(",")} role`);
lines.push(`  class ${stages.map(([id]) => mNode.get(id)).join(",")} stage`);
lines.push(`  class ${actions.map(([id]) => mNode.get(id)).join(",")} action`);
lines.push(`  class ${entities.map(([id]) => mNode.get(id)).join(",")} entity`);
lines.push(`  class ${systems.map(([id]) => mNode.get(id)).join(",")} system`);
lines.push("```");
lines.push("");
lines.push("## Legenda relasi");
lines.push("");
lines.push("| Jenis | Arti |");
lines.push("|-------|------|");
lines.push("| doc | Dokumen knowledge base menjelaskan/menguji objek |");
lines.push("| flow | Urutan tahap dan jalur pengembalian |");
lines.push("| stage | Tahap berisi aksi yang dijalankan |");
lines.push("| role | Peran yang berwenang menjalankan aksi |");
lines.push("| action | Efek aksi terhadap entitas |");
lines.push("| entity | Relasi antar entitas dan sistem eksternal |");
lines.push("");
lines.push("## Dokumen");
lines.push("");
lines.push("| Kode | Dokumen | Fokus |");
lines.push("|------|---------|-------|");
docs.forEach(([id, label, file, description]) => lines.push(`| ${id.toUpperCase()} | [${label}](${file}) | ${description} |`));
lines.push("");
lines.push("## Titik rawan yang perlu diingat saat menelusuri graf");
lines.push("");
lines.push("1. **ApprovalStep** dibentuk saat `sendToApproval`, bukan saat dokumen diverifikasi.");
lines.push("2. **LimitRecord.utilized** hanya berubah melalui `processOutbox`; pending disbursement tidak mengubahnya.");
lines.push("3. **Delegation** tidak membuat peran baru; keputusan tetap atas nama penerima delegasi.");
lines.push("4. **AuditEntry** ditulis di dalam `mutate()` yang sama, sehingga tidak ada perubahan tanpa jejak.");
lines.push("5. **OutboxMessage** adalah satu-satunya jalur ke LMS; tidak ada panggilan langsung dari UI.");
lines.push("6. **Konversi** mensyaratkan profil SLIK lengkap; profil dapat diubah lebih dulu lewat master nasabah.");
lines.push("7. **Sub-limit** hanya dibukukan setelah plafon utama fasilitas induk berstatus ACTIVE.");
lines.push("");

fs.writeFileSync(path.join(outDir, "knowledge-graph.md"), lines.join("\n"), "utf8");
console.log(`Knowledge graph: ${graph.stats.nodes} nodes, ${graph.stats.edges} edges -> docs/knowledge/{knowledge-graph.json,knowledge-graph.md}`);
