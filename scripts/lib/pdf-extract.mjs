/** Allowlisted Knesset PDF text extract via python3+pypdf. */

import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAX_BYTES = 2.5 * 1024 * 1024;
const MAX_CHARS = 4000;
const MAX_DOCS = 24;
const MAX_PER_COMMITTEE = 3;

function hostAllowed(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    return (
      (u.protocol === "https:" || u.protocol === "http:") &&
      (host === "fs.knesset.gov.il" || host.endsWith(".knesset.gov.il") || host === "knesset.gov.il")
    );
  } catch {
    return false;
  }
}

const PY = `
import sys, json
from pathlib import Path
try:
    from pypdf import PdfReader
except Exception as e:
    print(json.dumps({"ok": False, "error": f"pypdf_missing:{e}"}))
    sys.exit(0)
path = Path(sys.argv[1])
max_chars = int(sys.argv[2])
try:
    reader = PdfReader(str(path))
    parts = []
    for page in reader.pages:
        t = page.extract_text() or ""
        parts.append(t)
        if sum(len(p) for p in parts) >= max_chars:
            break
    text = "\\n".join(parts)[:max_chars]
    print(json.dumps({"ok": True, "text": text}, ensure_ascii=False))
except Exception as e:
    print(json.dumps({"ok": False, "error": str(e)}))
`;

async function download(url) {
  const httpsUrl = url.replace(/^http:/, "https:");
  if (!hostAllowed(httpsUrl)) return { ok: false, error: "host_not_allowed" };
  const res = await fetch(httpsUrl, {
    headers: { "User-Agent": "israeli-politics-briefing-bot/1.0" },
    redirect: "follow",
  });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  // Re-check redirect host
  if (res.url && !hostAllowed(res.url)) return { ok: false, error: "redirect_host_not_allowed" };
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) return { ok: false, error: "too_large" };
  return { ok: true, buf };
}

function extractPdfBuffer(buf) {
  const dir = mkdtempSync(join(tmpdir(), "knesset-pdf-"));
  const pdfPath = join(dir, "doc.pdf");
  const pyPath = join(dir, "extract.py");
  try {
    writeFileSync(pdfPath, buf);
    writeFileSync(pyPath, PY);
    const run = spawnSync("python3", [pyPath, pdfPath, String(MAX_CHARS)], {
      encoding: "utf8",
      maxBuffer: 2 * 1024 * 1024,
    });
    if (run.status !== 0 && !run.stdout) {
      return { ok: false, error: run.stderr || "python_failed" };
    }
    return JSON.parse(run.stdout.trim().split("\n").pop());
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function extractCommitteeSnippets(committees) {
  let total = 0;
  const out = [];
  for (const c of committees) {
    const docs = (c.background || []).filter((d) => /\.pdf($|\?)/i.test(d.url)).slice(0, MAX_PER_COMMITTEE);
    const snippets = [];
    for (const doc of docs) {
      if (total >= MAX_DOCS) break;
      total += 1;
      const dl = await download(doc.url);
      if (!dl.ok) {
        snippets.push({ url: doc.url, label: doc.label, ok: false, error: dl.error });
        continue;
      }
      const extracted = extractPdfBuffer(dl.buf);
      snippets.push({
        url: doc.url,
        label: doc.label,
        ok: !!extracted.ok,
        text: extracted.ok ? extracted.text : "",
        error: extracted.ok ? undefined : extracted.error,
      });
    }
    out.push({
      committeeSessionId: c.committeeSessionId,
      title: c.title,
      snippets,
    });
  }
  return out;
}

export function summarizeSnippets(snippets) {
  const texts = (snippets || [])
    .filter((s) => s.ok && s.text)
    .map((s) => s.text.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!texts.length) return null;
  const joined = texts.join(" ").slice(0, 1200);
  // Rough sentence split for Hebrew / Latin periods
  const parts = joined.split(/(?<=[\.!?…״"])\s+/u).filter((p) => p.length > 20);
  const pick = (parts.length ? parts : [joined]).slice(0, 3).join(" ");
  return `תקציר: ${pick}`.slice(0, 900);
}
