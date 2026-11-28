# Graf Pengetahuan NusaLOS

Dibangun otomatis oleh `scripts/build_knowledge_graph.mjs` pada 2026-11-28. Jangan mengedit manual; ubah daftar di skrip lalu bangun ulang.

- **10 dokumen**, **9 peran**, **8 tahap**, **16 aksi**, **18 entitas**, **1 sistem**
- **150 relasi**; versi mesin: [knowledge-graph.json](knowledge-graph.json)

## Cara membaca

- Panah bertanda **menjelaskan/menguji/memeriksa** menghubungkan dokumen ke objek yang dibahas.
- Panah **berikutnya** adalah alur normal; panah **RETURNED** adalah jalur revisi.
- Peran hanya dapat menjalankan aksi yang terhubung; pengecualian dan delegasi dijelaskan di [04-mesin-persetujuan.md](04-mesin-persetujuan.md).
- Utilisasi limit berubah pada aksi **processOutbox**, bukan pada persetujuan pencairan.

```mermaid
flowchart LR
  subgraph DOCS["Dokumen knowledge base"]
    d01["01 · Arsitektur"]
    d02["02 · Model data"]
    d03["03 · Alur proses"]
    d04["04 · Mesin persetujuan"]
    d05["05 · Integrasi LMS"]
    d06["06 · Keamanan & audit"]
    d07["07 · Log pengembangan"]
    d08["08 · Rencana uji"]
    d09["09 · Checklist review"]
    d10["10 · Glosarium"]
  end
  subgraph ROLES["Peran"]
    role_r_admin["ADMIN"]
    role_r_rm["RM"]
    role_r_analyst["ANALYST"]
    role_r_head["CREDIT_HEAD"]
    role_r_comm["COMMITTEE"]
    role_r_legal["LEGAL"]
    role_r_ops["OPS"]
    role_r_comp["COMPLIANCE"]
    role_r_audit["AUDITOR"]
  end
  subgraph STAGES["Tahap proses"]
    stage_s_pipe["Pipeline"]
    stage_s_draft["Draft & submit"]
    stage_s_review["Review kredit"]
    stage_s_appr["Persetujuan"]
    stage_s_legal["Legal & CP"]
    stage_s_limit["Limit"]
    stage_s_disb["Pencairan"]
    stage_s_int["Integrasi LMS"]
  end
  subgraph ACTIONS["Aksi Server Action"]
    act_a_profile["updateProfile/addShareholder"]
    act_a_convert["convertOpportunity"]
    act_a_submit["submitApplication"]
    act_a_docs["attach/reviewDocument"]
    act_a_ready["markReadyForApproval"]
    act_a_send["sendToApproval"]
    act_a_decide["decideStep"]
    act_a_bind["start/updateLegalBinding"]
    act_a_cond["setCondition"]
    act_a_book["bookLimit"]
    act_a_reqdis["requestDisbursement"]
    act_a_checkdis["checkDisbursement"]
    act_a_apprdis["approveDisbursement"]
    act_a_ack["processOutbox"]
    act_a_retry["retryOutbox"]
    act_a_deleg["create/revokeDelegation"]
  end
  subgraph ENTITIES["Entitas domain"]
    ent_e_app[("Application")]
    ent_e_opp[("Opportunity")]
    ent_e_borrower[("Borrower")]
    ent_e_shareholder[("Shareholder")]
    ent_e_facility[("Facility")]
    ent_e_doc[("DocumentItem")]
    ent_e_step[("ApprovalStep")]
    ent_e_decision[("ApprovalDecision")]
    ent_e_cond[("ConditionItem")]
    ent_e_legal[("LegalBinding")]
    ent_e_limit[("LimitRecord")]
    ent_e_disb[("Disbursement")]
    ent_e_outbox[("OutboxMessage")]
    ent_e_deleg[("Delegation")]
    ent_e_doa[("DoaRule")]
    ent_e_user[("User")]
    ent_e_notif[("Notification")]
    ent_e_audit[("AuditEntry")]
  end
  subgraph SYSTEM["Sistem eksternal"]
    sys_sys_lms[["LMS"]]
  end

  d01 -->|menjelaskan| ent_e_app
  d01 -->|menjelaskan| ent_e_user
  d01 -->|menjelaskan| ent_e_audit
  d02 -->|menjelaskan| ent_e_opp
  d02 -->|menjelaskan| ent_e_borrower
  d02 -->|menjelaskan| ent_e_shareholder
  d02 -->|menjelaskan| ent_e_facility
  d02 -->|menjelaskan| ent_e_app
  d02 -->|menjelaskan| ent_e_doc
  d02 -->|menjelaskan| ent_e_step
  d02 -->|menjelaskan| ent_e_cond
  d02 -->|menjelaskan| ent_e_legal
  d02 -->|menjelaskan| ent_e_limit
  d02 -->|menjelaskan| ent_e_disb
  d02 -->|menjelaskan| ent_e_outbox
  d02 -->|menjelaskan| ent_e_deleg
  d03 -->|menjelaskan| stage_s_pipe
  d03 -->|menjelaskan| stage_s_draft
  d03 -->|menjelaskan| stage_s_review
  d03 -->|menjelaskan| stage_s_appr
  d03 -->|menjelaskan| stage_s_legal
  d03 -->|menjelaskan| stage_s_limit
  d03 -->|menjelaskan| stage_s_disb
  d03 -->|menjelaskan| stage_s_int
  d04 -->|menjelaskan| ent_e_doa
  d04 -->|menjelaskan| ent_e_step
  d04 -->|menjelaskan| ent_e_decision
  d04 -->|menjelaskan| ent_e_deleg
  d05 -->|menjelaskan| ent_e_outbox
  d05 -->|menjelaskan| ent_e_limit
  d05 -->|menjelaskan| ent_e_disb
  d06 -->|menjelaskan| ent_e_user
  d06 -->|menjelaskan| ent_e_audit
  d06 -->|menjelaskan| ent_e_deleg
  d07 -->|merujuk| d01
  d07 -->|merujuk| d02
  d07 -->|merujuk| d03
  d07 -->|merujuk| d04
  d07 -->|merujuk| d05
  d07 -->|merujuk| d06
  d08 -->|menguji| ent_e_app
  d08 -->|menguji| ent_e_borrower
  d08 -->|menguji| ent_e_facility
  d08 -->|menguji| ent_e_doc
  d08 -->|menguji| ent_e_step
  d08 -->|menguji| ent_e_limit
  d08 -->|menguji| ent_e_disb
  d08 -->|menguji| ent_e_outbox
  d09 -->|memeriksa| ent_e_app
  d09 -->|memeriksa| ent_e_step
  d09 -->|memeriksa| ent_e_cond
  d09 -->|memeriksa| ent_e_limit
  d09 -->|memeriksa| ent_e_disb
  d10 -->|mendefinisikan| ent_e_app
  d10 -->|mendefinisikan| ent_e_disb
  d10 -->|mendefinisikan| ent_e_outbox
  d10 -->|mendefinisikan| ent_e_doa

  stage_s_pipe -->|berikutnya| stage_s_draft
  stage_s_draft -->|berikutnya| stage_s_review
  stage_s_review -->|berikutnya| stage_s_appr
  stage_s_appr -->|berikutnya| stage_s_legal
  stage_s_legal -->|berikutnya| stage_s_limit
  stage_s_limit -->|berikutnya| stage_s_disb
  stage_s_disb -->|berikutnya| stage_s_int
  stage_s_appr -->|RETURNED| stage_s_review

  stage_s_pipe -->|berisi| act_a_profile
  stage_s_pipe -->|berisi| act_a_convert
  stage_s_draft -->|berisi| act_a_submit
  stage_s_review -->|berisi| act_a_docs
  stage_s_review -->|berisi| act_a_ready
  stage_s_appr -->|berisi| act_a_send
  stage_s_appr -->|berisi| act_a_decide
  stage_s_legal -->|berisi| act_a_bind
  stage_s_legal -->|berisi| act_a_cond
  stage_s_limit -->|berisi| act_a_book
  stage_s_disb -->|berisi| act_a_reqdis
  stage_s_disb -->|berisi| act_a_checkdis
  stage_s_disb -->|berisi| act_a_apprdis
  stage_s_int -->|berisi| act_a_ack
  stage_s_int -->|berisi| act_a_retry

  role_r_rm -->|menjalankan| act_a_profile
  role_r_admin -->|menjalankan| act_a_profile
  role_r_rm -->|menjalankan| act_a_convert
  role_r_rm -->|menjalankan| act_a_reqdis
  role_r_analyst -->|menjalankan| act_a_docs
  role_r_analyst -->|menjalankan| act_a_ready
  role_r_analyst -->|dapat mengirim| act_a_send
  role_r_head -->|menjalankan| act_a_send
  role_r_head -->|menjalankan| act_a_apprdis
  role_r_head -->|membuat| act_a_deleg
  role_r_comm -->|menandatangani| act_a_decide
  role_r_legal -->|menjalankan| act_a_bind
  role_r_legal -->|menjalankan| act_a_cond
  role_r_ops -->|menjalankan| act_a_book
  role_r_ops -->|menjalankan| act_a_checkdis
  role_r_ops -->|menjalankan| act_a_apprdis
  role_r_ops -->|menjalankan| act_a_ack
  role_r_ops -->|menjalankan| act_a_retry
  role_r_comp -->|menjalankan| act_a_cond
  role_r_admin -->|menjalankan| act_a_deleg
  role_r_admin -->|dapat menjalankan| act_a_ack
  role_r_audit -->|membaca| ent_e_audit

  act_a_profile -->|memperbarui| ent_e_borrower
  act_a_profile -->|memperbarui| ent_e_shareholder
  act_a_profile -->|mencatat| ent_e_audit
  act_a_convert -->|membuat| ent_e_app
  act_a_convert -->|membuat| ent_e_facility
  act_a_submit -->|memeriksa| ent_e_doc
  act_a_docs -->|mengubah| ent_e_doc
  act_a_ready -->|mengubah| ent_e_app
  act_a_send -->|membentuk| ent_e_step
  act_a_decide -->|mencatat| ent_e_decision
  act_a_decide -->|menutup| ent_e_step
  act_a_bind -->|mengubah| ent_e_legal
  act_a_cond -->|mengubah| ent_e_cond
  act_a_book -->|membuat| ent_e_limit
  act_a_book -->|mengantrikan| ent_e_outbox
  act_a_reqdis -->|membuat| ent_e_disb
  act_a_checkdis -->|memverifikasi| ent_e_disb
  act_a_apprdis -->|menyetujui| ent_e_disb
  act_a_apprdis -->|mengantrikan| ent_e_outbox
  act_a_ack -->|menutup| ent_e_outbox
  act_a_ack -->|menambah utilisasi| ent_e_limit
  act_a_ack -->|meng-ACK| ent_e_disb
  act_a_retry -->|mengulang| ent_e_outbox
  act_a_deleg -->|mengelola| ent_e_deleg
  act_a_decide -->|mencatat| ent_e_audit
  act_a_book -->|mencatat| ent_e_audit
  act_a_apprdis -->|mencatat| ent_e_audit
  act_a_cond -->|mencatat| ent_e_audit

  ent_e_opp -->|dikonversi menjadi| ent_e_app
  ent_e_app -->|milik| ent_e_borrower
  ent_e_borrower -->|memiliki| ent_e_shareholder
  ent_e_app -->|memiliki| ent_e_facility
  ent_e_facility -->|sub-limit dari| ent_e_facility
  ent_e_facility -->|dibukukan menjadi| ent_e_limit
  ent_e_app -->|memiliki| ent_e_doc
  ent_e_app -->|memiliki| ent_e_step
  ent_e_app -->|memiliki| ent_e_cond
  ent_e_app -->|memiliki| ent_e_legal
  ent_e_app -->|memiliki| ent_e_limit
  ent_e_app -->|memiliki| ent_e_disb
  ent_e_step -->|berisi| ent_e_decision
  ent_e_doa -->|membentuk| ent_e_step
  ent_e_deleg -->|memungkinkan tanda tangan| ent_e_step
  ent_e_limit -->|membatasi| ent_e_disb
  ent_e_disb -->|mengantrikan| ent_e_outbox
  ent_e_outbox -->|dikirim ke| sys_sys_lms
  ent_e_user -->|menghasilkan| ent_e_audit
  ent_e_step -->|memicu| ent_e_notif

  classDef doc fill:#EEF2F7,stroke:#0F2A4A,color:#0F2A4A
  classDef role fill:#F7F0DF,stroke:#8A631E,color:#5B3D0E
  classDef stage fill:#0F2A4A,stroke:#0F2A4A,color:#FFFFFF
  classDef action fill:#FFFFFF,stroke:#0F2A4A,color:#0F2A4A
  classDef entity fill:#E8F0EA,stroke:#2F6B4F,color:#1F4735
  classDef system fill:#F3E8E8,stroke:#8B3A3A,color:#5C2222
  class d01,d02,d03,d04,d05,d06,d07,d08,d09,d10 doc
  class role_r_admin,role_r_rm,role_r_analyst,role_r_head,role_r_comm,role_r_legal,role_r_ops,role_r_comp,role_r_audit role
  class stage_s_pipe,stage_s_draft,stage_s_review,stage_s_appr,stage_s_legal,stage_s_limit,stage_s_disb,stage_s_int stage
  class act_a_profile,act_a_convert,act_a_submit,act_a_docs,act_a_ready,act_a_send,act_a_decide,act_a_bind,act_a_cond,act_a_book,act_a_reqdis,act_a_checkdis,act_a_apprdis,act_a_ack,act_a_retry,act_a_deleg action
  class ent_e_app,ent_e_opp,ent_e_borrower,ent_e_shareholder,ent_e_facility,ent_e_doc,ent_e_step,ent_e_decision,ent_e_cond,ent_e_legal,ent_e_limit,ent_e_disb,ent_e_outbox,ent_e_deleg,ent_e_doa,ent_e_user,ent_e_notif,ent_e_audit entity
  class sys_sys_lms system
```

## Legenda relasi

| Jenis | Arti |
|-------|------|
| doc | Dokumen knowledge base menjelaskan/menguji objek |
| flow | Urutan tahap dan jalur pengembalian |
| stage | Tahap berisi aksi yang dijalankan |
| role | Peran yang berwenang menjalankan aksi |
| action | Efek aksi terhadap entitas |
| entity | Relasi antar entitas dan sistem eksternal |

## Dokumen

| Kode | Dokumen | Fokus |
|------|---------|-------|
| D01 | [01 · Arsitektur](01-arsitektur.md) | Runtime Next.js, Server Actions, store JSON, konvensi kode. |
| D02 | [02 · Model data](02-model-data.md) | Entitas, relasi, status, dan invarian yang dijaga kode. |
| D03 | [03 · Alur proses](03-alur-proses.md) | Pipeline hingga pencairan beserta fungsi dan prasyaratnya. |
| D04 | [04 · Mesin persetujuan](04-mesin-persetujuan.md) | Matriks DoA, kuorum, siklus, delegasi, SLA. |
| D05 | [05 · Integrasi LMS](05-integrasi-lms.md) | Outbox, idempotensi, acknowledgment, retry, kontrak API. |
| D06 | [06 · Keamanan & audit](06-keamanan-audit.md) | Sesi, peran, cakupan data, jejak audit, pengerasan produksi. |
| D07 | [07 · Log pengembangan](07-devlog.md) | Kronologi, keputusan desain, bug dan perbaikannya. |
| D08 | [08 · Rencana uji](08-test-plan.md) | 34 skenario UAT, uji negatif, prosedur regresi. |
| D09 | [09 · Checklist review](09-review-checklist.md) | Hal wajib diperiksa sebelum merge dan celah yang diketahui. |
| D10 | [10 · Glosarium](10-glosarium.md) | Istilah bisnis dan teknis yang dipakai konsisten. |

## Titik rawan yang perlu diingat saat menelusuri graf

1. **ApprovalStep** dibentuk saat `sendToApproval`, bukan saat dokumen diverifikasi.
2. **LimitRecord.utilized** hanya berubah melalui `processOutbox`; pending disbursement tidak mengubahnya.
3. **Delegation** tidak membuat peran baru; keputusan tetap atas nama penerima delegasi.
4. **AuditEntry** ditulis di dalam `mutate()` yang sama, sehingga tidak ada perubahan tanpa jejak.
5. **OutboxMessage** adalah satu-satunya jalur ke LMS; tidak ada panggilan langsung dari UI.
6. **Konversi** mensyaratkan profil SLIK lengkap; profil dapat diubah lebih dulu lewat master nasabah.
7. **Sub-limit** hanya dibukukan setelah plafon utama fasilitas induk berstatus ACTIVE.
