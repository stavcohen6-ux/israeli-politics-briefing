/** Allowlisted Knesset PDF text extract via python3+pypdf. */

import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAX_BYTES = 2.5 * 1024 * 1024;
const MAX_CHARS = 14000;
const MAX_PAGES = 12;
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
max_pages = int(sys.argv[3]) if len(sys.argv) > 3 else 12
try:
    reader = PdfReader(str(path))
    parts = []
    for i, page in enumerate(reader.pages):
        if i >= max_pages:
            break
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
    const run = spawnSync("python3", [pyPath, pdfPath, String(MAX_CHARS), String(MAX_PAGES)], {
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

function extractDocxBuffer(buf) {
  // Minimal DOCX → text via zip + word/document.xml (no npm deps).
  const dir = mkdtempSync(join(tmpdir(), "knesset-docx-"));
  const docxPath = join(dir, "doc.docx");
  try {
    writeFileSync(docxPath, buf);
    // unzip -p is widely available on the Actions runner / local linux.
    const xml = execFileSync("unzip", ["-p", docxPath, "word/document.xml"], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    });
    const text = String(xml || "")
      .replace(/<w:tab\/>/g, " ")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, (_, n) => {
        const code = Number(n);
        return Number.isFinite(code) ? String.fromCodePoint(code) : "";
      })
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_CHARS);
    return { ok: Boolean(text), text };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function extractAnyBuffer(buf, url) {
  if (/\.pdf($|\?)/i.test(url)) return extractPdfBuffer(buf);
  if (/\.docx($|\?)/i.test(url)) return extractDocxBuffer(buf);
  return { ok: false, error: "unsupported_type" };
}

export async function extractCommitteeSnippets(committees) {
  let total = 0;
  const out = [];
  for (const c of committees) {
    const background = (c.background || [])
      .filter((d) => /\.pdf($|\?)/i.test(d.url))
      .slice(0, MAX_PER_COMMITTEE);
    // Prefer press releases for outcome tone; protocols are often too long/late.
    const outcomes = (c.outcomeDocs || [])
      .filter((d) => /\.(pdf|docx)($|\?)/i.test(d.url))
      .slice(0, 2);
    const docs = [...outcomes, ...background];
    const snippets = [];
    const outcomeSnippets = [];
    for (const doc of docs) {
      if (total >= MAX_DOCS) break;
      total += 1;
      const dl = await download(doc.url);
      if (!dl.ok) {
        const row = { url: doc.url, label: doc.label, ok: false, error: dl.error };
        snippets.push(row);
        if (outcomes.includes(doc)) outcomeSnippets.push(row);
        continue;
      }
      const extracted = extractAnyBuffer(dl.buf, doc.url);
      const row = {
        url: doc.url,
        label: doc.label,
        ok: !!extracted.ok,
        text: extracted.ok ? extracted.text : "",
        error: extracted.ok ? undefined : extracted.error,
        kind: outcomes.includes(doc) ? "outcome" : "background",
      };
      snippets.push(row);
      if (row.kind === "outcome") outcomeSnippets.push(row);
    }
    out.push({
      committeeSessionId: c.committeeSessionId,
      title: c.title,
      snippets,
      outcomeSnippets,
    });
  }
  return out;
}

function hebrewLetters(text) {
  return text.match(/\p{Script=Hebrew}/gu) || [];
}

function isMostlyReversed(text) {
  const sample = text.slice(0, 3000);
  const reversed = sample.match(/ןודנה|הדעוה|תסנכה|שקבנ|ידבוכמ|לולכמ|(?:^|\s)יכ(?:\s|$)|(?:^|\s)תא(?:\s|$)/g) || [];
  const tokens = sample.split(/\s+/).filter(Boolean);
  const singles = tokens.filter((token) => /^[\p{Script=Hebrew}]$/u.test(token)).length;
  return reversed.length >= 3 || (tokens.length > 30 && singles / tokens.length > 0.06);
}

/** Scraped PDF blobs that read as word-salad / wrong-topic junk (actors, scripts, lighting…). */
export function looksLikeGibberish(text) {
  const flat = String(text || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!flat) return true;
  if (isMostlyReversed(flat)) return true;
  // Classic reversed / scrambled production-definition scrapes from broadcast PDFs.
  if (/שחקנ|תסריט|תאורן|מקור הפקת|הפקה ישראלית|ליצירה שותפים/u.test(flat)) return true;
  if (/רק לא היא|שעליהם האנשים|את אליה ומביאים/u.test(flat)) return true;
  const tokens = flat.split(/\s+/).filter(Boolean);
  if (tokens.length >= 12) {
    const shorties = tokens.filter((t) => /^[\p{Script=Hebrew}]{1,2}$/u.test(t)).length;
    if (shorties / tokens.length > 0.22) return true;
  }
  // Too few sentence stops for the length → often one long scrambled blob.
  const stops = (flat.match(/[.!?…]|׃/g) || []).length;
  if (flat.length > 180 && stops === 0 && !/^עדיין אין מסמכים|^אין חומרי רקע|^הכנה לקריאה/u.test(flat)) {
    return true;
  }
  return false;
}

function topicTokens(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[״"']/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3)
    .filter(
      (t) =>
        !/^(הוועדה|ועדה|המיוחדת|הזמנית|לדיון|הצעת|תיקון|ענייני|התשפ|פ)$/u.test(t)
    );
}

/** Require PDF summary to share substance with the committee title / agenda. */
export function pdfMatchesTopic(pdfSummary, title) {
  const summary = String(pdfSummary || "");
  const titled = String(title || "");
  if (!summary || !titled) return false;
  if (looksLikeGibberish(summary)) return false;
  if (/ביטול/u.test(titled) && /ביטול/u.test(summary)) return true;
  const titleToks = new Set(topicTokens(titled));
  const sumToks = topicTokens(summary);
  let hit = 0;
  for (const t of sumToks) {
    if (titleToks.has(t)) hit += 1;
  }
  // At least one meaningful shared token beyond noise, or clear legal-stage language.
  if (hit >= 1) return true;
  if (/קריאה|הסתייג|הצבע|חוק|תקציב|תקנות/u.test(summary) && titleToks.size) return true;
  return false;
}

function stripContactNoise(text) {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, " ")
    .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
    .replace(/(?:טל(?:פון)?|פקס|נייד)\s*:?\s*[\d\-]{7,}/g, " ")
    .replace(/דוא["״']ל\s*:?/g, " ")
    .replace(/\b\d{2,3}-\d{5,8}\b/g, " ")
    .replace(/\b\d{4,6}-\d{2}-\d{2,4}\b/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function usableSentence(text) {
  const sentence = text
    .replace(/\s+/g, " ")
    .replace(/([\p{Script=Hebrew}]{2,})(מפונים|האוכלוסייה)/gu, "$1 $2")
    .replace(/(?<=\p{Script=Hebrew})[,.]?\s*\d{1,2}(?=\s|$)/gu, "")
    .replace(/^[.\s;:|]+/u, "")
    .trim();
  if (sentence.length < 40 || sentence.length > 380) return "";
  if (/[\p{Script=Hebrew}]{18,}/u.test(sentence)) return "";
  if (/[\p{Script=Hebrew}]\d|\d[\p{Script=Hebrew}]/u.test(sentence)) return "";
  if (/ןודנה|הדעוה|תסנכה|שקבנ|ידבוכמ|םוימ|לש |ונא /.test(sentence)) return "";
  const hebrew = hebrewLetters(sentence).length;
  const letters = (sentence.match(/\p{L}/gu) || []).length;
  if (hebrew < 25 || !letters || hebrew / letters < 0.72) return "";
  const digits = (sentence.match(/\d/g) || []).length;
  if (digits / sentence.length > 0.12) return "";
  if (/@|www\.|פקס|דוא["״']ל|טלפון|ע"י ב"כ|העותר|המשיב|לכבוד/.test(sentence)) return "";
  if (/^(שלום רב|בכבוד|על החתום|ראש |מנכ|\d)/.test(sentence)) return "";
  if (/(?:^|\s)[\p{Script=Hebrew}](?:\s|$)/u.test(sentence)) return "";
  if (/(?:^|\s)(?:תא|יכ|לש|לע|לולכמ|איבהל|שקבנ)(?:\s|$)/.test(sentence)) return "";
  if (/בע"מ|מרח'|ח"כ|חה"כ|ע"ר|[\p{Script=Hebrew}]{6,}מנהלת|מנהלת[\p{Script=Hebrew}]{3,}/u.test(sentence)) return "";
  if (/טל|מייל|פקס|קרית בן|\d{5}/.test(sentence)) return "";
  if (/רח'|רחוב |לפניכם|אתגרי המחר|www\.|הוא מנהל|היא מנהלת/.test(sentence)) return "";
  if (sentence.length < 60) return "";
  return sentence.replace(/[;:,|\s]+$/u, "").replace(/\.+$/u, "") + ".";
}

function sentenceScore(sentence) {
  let score = 1;
  if (/מבקש|נבקש|עניינ|השפעה|קיצוץ|תקציב|עתיר|שיקום|פשיעה|אלימות|רווחה|שידור|מחקר|ועדה|ביטחון|חוק /.test(sentence)) {
    score += 4;
  }
  if (sentence.length > 90) score += 2;
  return score;
}

function subjectSentence(text) {
  const match = text.match(/הנדון\s*:\s*(.{12,300})/u);
  if (!match) return "";
  const raw = match[1]
    .split(/\||ט״ו |תשפ["״]|לקראת הדיון|\d{1,2}\.\d{1,2}\.\d{2,4}/u)[0]
    .replace(/\s+/g, " ")
    .trim();
  const clipped = raw.length > 180 ? raw.slice(0, raw.lastIndexOf(" ", 180)) : raw;
  return usableSentence(clipped);
}

function summarizeDocument(raw) {
  const text = String(raw || "").replace(/ð/g, "").replace(/\u0000/g, "");
  if (isMostlyReversed(text)) return null;
  const flat = stripContactNoise(text)
    .replace(/\s+/g, " ")
    .replace(/היקף (הפשיעה|האלימות|החיים)/g, "היקף. $1")
    .trim();
  if (!flat || looksLikeGibberish(flat.slice(0, 500))) return null;
  const subject = subjectSentence(flat);
  const pieces = flat
    .split(/(?<=[\.!?])\s+|(?:\s{2,})/u)
    .map(usableSentence)
    .filter(Boolean)
    .filter((piece) => !looksLikeGibberish(piece));
  const unique = [];
  for (const piece of pieces) {
    if (subject && (piece.includes(subject.slice(0, 24)) || subject.includes(piece.slice(0, 24)))) continue;
    if (subject && /^(הוא|היא|הם|זה|לכך|לכן)(?:\s|$)/.test(piece)) continue;
    if (sentenceScore(piece) < 3) continue;
    if (!unique.some((have) => have.slice(0, 40) === piece.slice(0, 40))) unique.push(piece);
  }
  const chosen = [];
  if (subject && !looksLikeGibberish(subject)) {
    chosen.push(subject.endsWith(".") ? subject : `${subject}.`);
  }
  for (const piece of unique) {
    if (chosen.length >= 3) break;
    chosen.push(piece);
  }
  if (!chosen.length) return null;
  const summary = chosen
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/ +([,.;:])/g, "$1")
    .replace(/,(\p{Script=Hebrew})/gu, ", $1")
    .trim();
  if (hebrewLetters(summary).length < 40) return null;
  if (looksLikeGibberish(summary)) return null;
  if (summary.length <= 460) return summary;
  const cut = summary.slice(0, 460);
  const lastStop = cut.lastIndexOf(". ");
  if (lastStop > 120) return cut.slice(0, lastStop + 1).trim();
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 120 ? lastSpace : 460).replace(/[,\s]+$/u, "")}.`;
}

export function summarizeSnippets(snippets) {
  let best = null;
  for (const snippet of snippets || []) {
    if (!snippet?.ok || !snippet.text) continue;
    const summary = summarizeDocument(snippet.text);
    if (!summary) continue;
    const score = (/^דרישה |^הצורך |^לקראת |^עניינ/.test(summary) ? 200 : 0) + Math.min(summary.length, 320);
    if (!best || score > best.score) best = { summary, score };
  }
  return best ? best.summary : null;
}
