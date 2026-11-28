import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { LmsError } from "./errors";
import {
  applyRefloat,
  applyRestructure,
  applyStandstill,
  applyWriteOff,
  cashflowReport,
  countDrawdowns,
  countFacilities,
  createDrawdown,
  createFacility,
  dueReport,
  getDrawdown,
  getFacility,
  lifecycleReport,
  listDrawdowns,
  listFacilities,
  mapDisbursement,
  mapLimitBooking,
  maturityReport,
  portfolioReport,
  recordPayment,
  reportCashflowCsv,
  reportDueCsv,
  reportLifecycleCsv,
  reportMaturityCsv,
  reportPortfolioCsv,
  scheduleCsv,
  simulate,
} from "./services";
import { businessToday } from "./engine/date";
import { layout } from "./ui/layout";
import {
  apiDocsPage,
  dashboardPage,
  drawdownDetailPage,
  drawdownsPage,
  facilitiesPage,
  facilityDetailPage,
  newFacilityPage,
  readFlash,
  reportsPage,
} from "./ui/pages";
import { e } from "./ui/format";

const PORT = Number(process.env.LMS_PORT ?? 4311);
const API_KEY = process.env.LMS_API_KEY?.trim();
const PUBLIC_DIR = fileURLToPath(new URL("../public/", import.meta.url));
const MAX_BODY = 2 * 1024 * 1024;

const MIME: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

function cors(res: http.ServerResponse): void {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
  res.setHeader("access-control-allow-headers", "content-type,x-api-key,idempotency-key");
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

function sendHtml(res: http.ServerResponse, status: number, html: string): void {
  res.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "content-length": Buffer.byteLength(html),
    "cache-control": "no-store",
  });
  res.end(html);
}

function sendCsv(res: http.ServerResponse, filename: string, csv: string): void {
  const body = `\uFEFF${csv}`;
  res.writeHead(200, {
    "content-type": "text/csv; charset=utf-8",
    "content-disposition": `attachment; filename="${filename}"`,
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

function redirect(res: http.ServerResponse, location: string, flash?: string, kind: "ok" | "err" = "ok"): void {
  let target = location;
  if (flash) {
    const joiner = location.includes("?") ? "&" : "?";
    target = `${location}${joiner}${new URLSearchParams({ flash, kind }).toString()}`;
  }
  res.writeHead(303, { location: target, "cache-control": "no-store" });
  res.end();
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("Body terlalu besar."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function parseBody(raw: string, contentType: string | undefined): Record<string, unknown> {
  if (!raw.trim()) return {};
  if ((contentType ?? "").includes("application/json")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new LmsError("VALIDATION_ERROR", "Body JSON tidak valid.", 400);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new LmsError("VALIDATION_ERROR", "Body JSON harus berupa objek.", 400);
    }
    return parsed as Record<string, unknown>;
  }
  const params = new URLSearchParams(raw);
  const out: Record<string, unknown> = {};
  for (const [key, value] of params) out[key] = value;
  return out;
}

function apiError(res: http.ServerResponse, error: unknown): void {
  const known = error as Partial<LmsError>;
  const status = typeof known.status === "number" ? known.status : 500;
  const code = typeof known.code === "string" ? known.code : "INTERNAL_ERROR";
  const message = status === 500 ? "Terjadi kesalahan internal pada LMS." : String((error as Error)?.message ?? "Kesalahan tidak diketahui.");
  if (status === 500) console.error("[LMS] unhandled", error);
  sendJson(res, status, { error: { code, message, ...(known.details ? { details: known.details } : {}) } });
}

function authorized(req: http.IncomingMessage): boolean {
  if (!API_KEY) return true;
  const provided = String(req.headers["x-api-key"] ?? "");
  const a = Buffer.from(provided);
  const b = Buffer.from(API_KEY);
  return a.length === b.length && timingSafeEqual(a, b);
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function notFoundPage(title = "Halaman tidak ditemukan"): string {
  return layout({
    title,
    subtitle: "Periksa kembali alamat atau kembali ke dashboard.",
    active: "/",
    body: `<div class="card"><div class="card-body"><div class="note">Halaman yang Anda tuju tidak tersedia.</div><div class="form-actions"><a class="btn btn-brass" href="/">Ke dashboard</a><a class="btn btn-secondary" href="/facilities">Fasilitas</a></div></div></div>`,
  });
}

function idempotencyKey(req: http.IncomingMessage): string | undefined {
  const header = req.headers["idempotency-key"];
  return Array.isArray(header) ? header[0] : header || undefined;
}

function reportCsv(name: string, url: URL): { filename: string; csv: string } | undefined {
  const months = Math.max(1, Math.min(36, Number(url.searchParams.get("months") ?? 12) || 12));
  const days = Math.max(1, Math.min(365, Number(url.searchParams.get("days") ?? 30) || 30));
  switch (name) {
    case "portfolio":
      return { filename: "lms-portfolio.csv", csv: reportPortfolioCsv() };
    case "maturity":
      return { filename: "lms-maturity.csv", csv: reportMaturityCsv() };
    case "cashflow":
      return { filename: `lms-cashflow-${months}m.csv`, csv: reportCashflowCsv(months) };
    case "due":
      return { filename: `lms-due-${days}d.csv`, csv: reportDueCsv(days) };
    case "lifecycle":
      return { filename: "lms-lifecycle.csv", csv: reportLifecycleCsv() };
    default:
      return undefined;
  }
}

async function handleApi(req: http.IncomingMessage, res: http.ServerResponse, url: URL, parts: string[]): Promise<void> {
  cors(res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (url.pathname !== "/api/v1/health" && !authorized(req)) {
    apiError(res, { code: "UNAUTHORIZED", message: "API key tidak valid.", status: 401 });
    return;
  }

  const method = req.method ?? "GET";
  const rest = parts.slice(2);

  if (rest[0] === "health" && method === "GET") {
    sendJson(res, 200, {
      data: {
        status: "ok",
        service: "lms-nusantara",
        version: "1.0.0",
        facilities: countFacilities(),
        drawdowns: countDrawdowns(),
        time: new Date().toISOString(),
      },
    });
    return;
  }

  if (rest[0] === "facilities") {
    if (rest.length === 1 && method === "GET") {
      sendJson(res, 200, { data: listFacilities() });
      return;
    }
    if (rest.length === 1 && method === "POST") {
      const body = parseBody(await readBody(req), req.headers["content-type"]);
      const result = createFacility(body, { actor: "api", idempotencyKey: idempotencyKey(req) });
      sendJson(res, result.idempotent ? 200 : 201, { data: result.facility, meta: { idempotent: result.idempotent } });
      return;
    }
    if (rest.length === 2 && method === "GET") {
      const facility = getFacility(decode(rest[1]));
      if (!facility) apiError(res, { code: "NOT_FOUND", message: "Fasilitas tidak ditemukan.", status: 404 });
      else sendJson(res, 200, { data: facility });
      return;
    }
    if (rest.length === 3 && rest[2] === "drawdowns" && method === "POST") {
      const body = parseBody(await readBody(req), req.headers["content-type"]);
      const result = createDrawdown(decode(rest[1]), body, { actor: "api", idempotencyKey: idempotencyKey(req) });
      sendJson(res, result.idempotent ? 200 : 201, { data: result.drawdown, meta: { idempotent: result.idempotent } });
      return;
    }
  }

  if (rest[0] === "simulate" && method === "POST") {
    const body = parseBody(await readBody(req), req.headers["content-type"]);
    sendJson(res, 200, { data: simulate(body) });
    return;
  }

  if (rest[0] === "drawdowns") {
    if (rest.length === 1 && method === "GET") {
      sendJson(res, 200, { data: listDrawdowns() });
      return;
    }
    if (rest.length === 2 && method === "GET") {
      const drawdown = getDrawdown(decode(rest[1]));
      if (!drawdown) apiError(res, { code: "NOT_FOUND", message: "Drawdown tidak ditemukan.", status: 404 });
      else sendJson(res, 200, { data: drawdown });
      return;
    }
    if (rest.length === 3 && rest[2] === "schedule" && method === "GET") {
      const drawdown = getDrawdown(decode(rest[1]));
      if (!drawdown) {
        apiError(res, { code: "NOT_FOUND", message: "Drawdown tidak ditemukan.", status: 404 });
        return;
      }
      if (url.searchParams.get("format") === "csv") {
        sendCsv(res, `${drawdown.id}-schedule.csv`, scheduleCsv(drawdown));
      } else {
        sendJson(res, 200, {
          data: {
            drawdownId: drawdown.id,
            reference: drawdown.reference,
            summary: drawdown.summary,
            schedule: drawdown.schedule,
          },
        });
      }
      return;
    }
    if (rest.length === 3 && method === "POST") {
      const action = rest[2];
      const body = parseBody(await readBody(req), req.headers["content-type"]);
      const id = decode(rest[1]);
      if (action === "payments") {
        const view = recordPayment(id, body, { actor: "api" });
        sendJson(res, 201, { data: view, meta: { payment: view.payments[view.payments.length - 1] } });
        return;
      }
      if (action === "refloat") {
        sendJson(res, 200, { data: applyRefloat(id, body, { actor: "api" }) });
        return;
      }
      if (action === "restructure") {
        sendJson(res, 200, { data: applyRestructure(id, body, { actor: "api" }) });
        return;
      }
      if (action === "standstill") {
        sendJson(res, 200, { data: applyStandstill(id, body, { actor: "api" }) });
        return;
      }
      if (action === "write-off") {
        sendJson(res, 200, { data: applyWriteOff(id, body, { actor: "api" }) });
        return;
      }
    }
  }

  if (rest[0] === "reports" && rest.length === 2 && method === "GET") {
    const name = rest[1];
    if (url.searchParams.get("format") === "csv") {
      const report = reportCsv(name, url);
      if (report) {
        sendCsv(res, report.filename, report.csv);
        return;
      }
    }
    if (name === "portfolio") {
      sendJson(res, 200, { data: portfolioReport(), asOf: businessToday() });
      return;
    }
    if (name === "maturity") {
      sendJson(res, 200, { data: maturityReport(), asOf: businessToday() });
      return;
    }
    if (name === "cashflow") {
      const months = Math.max(1, Math.min(36, Number(url.searchParams.get("months") ?? 12) || 12));
      sendJson(res, 200, { data: cashflowReport(months), asOf: businessToday() });
      return;
    }
    if (name === "due") {
      const days = Math.max(1, Math.min(365, Number(url.searchParams.get("days") ?? 30) || 30));
      sendJson(res, 200, { data: dueReport(days), asOf: businessToday() });
      return;
    }
    if (name === "lifecycle") {
      sendJson(res, 200, { data: lifecycleReport() });
      return;
    }
  }

  if (rest[0] === "integrations" && rest[1] === "los" && method === "POST") {
    if (rest[2] === "limit-booking") {
      const body = parseBody(await readBody(req), req.headers["content-type"]);
      const result = mapLimitBooking(body, { actor: "LOS", idempotencyKey: idempotencyKey(req) });
      sendJson(res, result.idempotent ? 200 : 201, {
        data: {
          facilityId: result.facility.id,
          lmsFacilityRef: result.facility.id,
          status: result.facility.status,
          idempotent: result.idempotent,
        },
      });
      return;
    }
    if (rest[2] === "disbursement") {
      const body = parseBody(await readBody(req), req.headers["content-type"]);
      const result = mapDisbursement(body, { actor: "LOS", idempotencyKey: idempotencyKey(req) });
      const d = result.drawdown;
      sendJson(res, result.idempotent ? 200 : 201, {
        data: {
          drawdownId: d.id,
          reference: d.reference,
          facilityId: d.facilityId,
          outstandingPrincipal: d.summary.outstanding,
          firstDueDate: d.summary.firstDueDate,
          lastDueDate: d.summary.lastDueDate,
          totalDue: d.summary.totalDue,
          scheduleUrl: `/api/v1/drawdowns/${d.id}/schedule`,
          idempotent: result.idempotent,
        },
      });
      return;
    }
  }

  apiError(res, { code: "NOT_FOUND", message: `Endpoint ${method} ${url.pathname} tidak ditemukan.`, status: 404 });
}

async function handleForm(req: http.IncomingMessage, res: http.ServerResponse, url: URL, parts: string[]): Promise<void> {
  const method = req.method ?? "GET";

  if (method === "GET") {
    if (parts.length === 0) {
      sendHtml(res, 200, dashboardPage({ flash: readFlash(url.search) }));
      return;
    }
    if (parts[0] === "facilities" && parts.length === 1) {
      sendHtml(res, 200, facilitiesPage({ flash: readFlash(url.search) }));
      return;
    }
    if (parts[0] === "facilities" && parts[1] === "new" && parts.length === 2) {
      sendHtml(res, 200, newFacilityPage({ flash: readFlash(url.search) }));
      return;
    }
    if (parts[0] === "facilities" && parts.length === 2) {
      const page = facilityDetailPage(decode(parts[1]), { flash: readFlash(url.search) });
      if (!page) sendHtml(res, 404, notFoundPage("Fasilitas tidak ditemukan"));
      else sendHtml(res, 200, page);
      return;
    }
    if (parts[0] === "drawdowns" && parts.length === 1) {
      sendHtml(res, 200, drawdownsPage({ flash: readFlash(url.search) }));
      return;
    }
    if (parts[0] === "drawdowns" && parts.length === 2) {
      const page = drawdownDetailPage(decode(parts[1]), { flash: readFlash(url.search) });
      if (!page) sendHtml(res, 404, notFoundPage("Drawdown tidak ditemukan"));
      else sendHtml(res, 200, page);
      return;
    }
    if (parts[0] === "reports" && parts.length === 1) {
      sendHtml(res, 200, reportsPage({ flash: readFlash(url.search), days: Number(url.searchParams.get("days") ?? 30) }));
      return;
    }
    if (parts[0] === "api-docs" && parts.length === 1) {
      sendHtml(res, 200, apiDocsPage());
      return;
    }
  }

  if (method === "POST") {
    const body = parseBody(await readBody(req), req.headers["content-type"]);
    if (parts[0] === "facilities" && parts.length === 1) {
      try {
        const result = createFacility(body, { actor: "ui" });
        redirect(res, `/facilities/${encodeURIComponent(result.facility.id)}`, `Fasilitas ${result.facility.id} berhasil dibuat.`);
      } catch (error) {
        sendHtml(res, 400, newFacilityPage({ flash: { kind: "err", message: (error as Error).message }, form: body }));
      }
      return;
    }
    if (parts[0] === "facilities" && parts.length === 3 && parts[2] === "drawdowns") {
      const facilityId = decode(parts[1]);
      try {
        const result = createDrawdown(facilityId, body, { actor: "ui" });
        redirect(res, `/drawdowns/${encodeURIComponent(result.drawdown.id)}`, `Tranche ${result.drawdown.reference} dibuat dengan ${result.drawdown.summary.periods} periode.`);
      } catch (error) {
        const page = facilityDetailPage(facilityId, { flash: { kind: "err", message: (error as Error).message }, form: body });
        if (!page) sendHtml(res, 404, notFoundPage("Fasilitas tidak ditemukan"));
        else sendHtml(res, 400, page);
      }
      return;
    }
    if (parts[0] === "drawdowns" && parts.length === 3) {
      const id = decode(parts[1]);
      const action = parts[2];
      try {
        let message = "Aksi berhasil diproses.";
        if (action === "payments") {
          const view = recordPayment(id, body, { actor: "ui" });
          message = `Pembayaran periode ${view.payments[view.payments.length - 1]?.periodNo ?? ""} dicatat. Outstanding ${view.summary.outstanding.toLocaleString("id-ID")}.`;
        } else if (action === "refloat") {
          const view = applyRefloat(id, body, { actor: "ui" });
          message = `Refloating diterapkan. ${view.refloatCount} refloat tercatat; outstanding ${view.summary.outstanding.toLocaleString("id-ID")}.`;
        } else if (action === "restructure") {
          const view = applyRestructure(id, body, { actor: "ui" });
          message = `Restrukturisasi diterapkan. Tenor baru ${view.scheduleConfig.tenorMonths} bulan; ${view.restructuredCount} restrukturisasi tercatat.`;
        } else if (action === "standstill") {
          const view = applyStandstill(id, body, { actor: "ui" });
          message = `Standstill aktif sampai ${view.standstillUntil ?? "—"}.`;
        } else if (action === "write-off") {
          const view = applyWriteOff(id, body, { actor: "ui" });
          message = `Write-off diproses. Outstanding ${view.summary.outstanding.toLocaleString("id-ID")}; status ${view.status}.`;
        } else {
          sendHtml(res, 404, notFoundPage("Aksi tidak ditemukan"));
          return;
        }
        redirect(res, `/drawdowns/${encodeURIComponent(id)}`, message);
      } catch (error) {
        const page = drawdownDetailPage(id, { flash: { kind: "err", message: (error as Error).message } });
        if (!page) sendHtml(res, 404, notFoundPage("Drawdown tidak ditemukan"));
        else sendHtml(res, 400, page);
      }
      return;
    }
  }

  sendHtml(res, 404, notFoundPage());
}

function serveAsset(res: http.ServerResponse, name: string): void {
  if (!/^[A-Za-z0-9._-]+$/.test(name)) {
    res.writeHead(404);
    res.end();
    return;
  }
  const file = path.join(PUBLIC_DIR, name);
  if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }
  const ext = path.extname(file).toLowerCase();
  const body = fs.readFileSync(file);
  res.writeHead(200, {
    "content-type": MIME[ext] ?? "application/octet-stream",
    "content-length": body.length,
    "cache-control": "public, max-age=300",
  });
  res.end(body);
}

export function createServer(): http.Server {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
    const parts = url.pathname.split("/").filter(Boolean).map(decode);

    try {
      if (url.pathname.startsWith("/assets/")) {
        serveAsset(res, parts[1] ?? "");
        return;
      }
      if (url.pathname === "/favicon.ico") {
        res.writeHead(204);
        res.end();
        return;
      }
      if (parts[0] === "api" && parts[1] === "v1") {
        await handleApi(req, res, url, parts);
        return;
      }
      await handleForm(req, res, url, parts);
    } catch (error) {
      const known = error instanceof LmsError && error.status < 500;
      if (!known) console.error("[LMS] request failed", url.pathname, error);
      if (!res.headersSent) {
        if (url.pathname.startsWith("/api/")) apiError(res, error);
        else sendHtml(res, 500, layout({ title: "Terjadi kesalahan", subtitle: "Permintaan gagal diproses.", active: "/", body: `<div class="card"><div class="card-body"><div class="note red">${e((error as Error).message)}</div><div class="form-actions"><a class="btn btn-brass" href="/">Ke dashboard</a></div></div></div>` }));
      } else {
        res.end();
      }
    }
  });
}

if (process.env.LMS_NO_LISTEN !== "1") {
  createServer().listen(PORT, "0.0.0.0", () => {
    console.log(`[LMS] Nusantara lending service listening on http://127.0.0.1:${PORT}`);
    console.log(`[LMS] UI http://127.0.0.1:${PORT}/ · API http://127.0.0.1:${PORT}/api/v1/health`);
    if (API_KEY) console.log("[LMS] API key protection enabled (x-api-key).");
    else console.log("[LMS] LMS_API_KEY tidak diset — API terbuka untuk demo.");
  });
}
