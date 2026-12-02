/** Turn official committee agenda items into a short Hebrew subject line. */

import { looksLikeGibberish, pdfMatchesTopic } from "./pdf-extract.mjs";

function balanceParens(text) {
  const open = (text.match(/\(/g) || []).length;
  const close = (text.match(/\)/g) || []).length;
  return open > close ? `${text}${")".repeat(open - close)}` : text;
}

function cleanItemName(name) {
  const stripped = String(name || "")
    .replace(/\s+/g, " ")
    .replace(/,?\s*התשפ["״'][א-ת]\s*-?\s*\d{0,4}\s*$/u, "")
    .replace(/[,\s]+$/u, "")
    .trim();
  return balanceParens(stripped);
}

function norm(text) {
  return String(text || "")
    .replace(/[״"׳']/g, "")
    .replace(/\s+/g, " ")
    .replace(/תיקון\s*-\s*/g, "תיקון ")
    .trim();
}

function coveredByTitle(title, name) {
  const titled = norm(title);
  const item = norm(name);
  if (!item) return true;
  if (/ביטול החוק/.test(item) && !/ביטול/.test(titled)) return false;
  const core = item.split("(")[0].replace(/^הצעת\s+/u, "").trim();
  if (core.length >= 10 && titled.includes(core)) return true;
  return titled.includes(item.slice(0, Math.min(36, item.length)));
}

function splitNote(note) {
  const parts = String(note || "")
    .replace(/\s+/g, " ")
    .split(/(?<=\.)\s+/u)
    .map((part) => part.replace(/^[-–—:\s]+/u, "").replace(/\.+$/u, "").trim())
    .filter(Boolean);
  const logistics = [];
  const substance = [];
  for (const part of parts) {
    if (/תמשך|תימשך|עד שעה|משותפת עם/u.test(part)) logistics.push(part);
    else substance.push(part);
  }
  return { substance, logistics };
}

function andJoin(parts) {
  if (parts.length <= 1) return parts[0] || "";
  const last = parts[parts.length - 1];
  return `${parts.slice(0, -1).join(", ")} ו${last}`;
}

function clipNote(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  if (clean.length <= 140) return clean;
  const cut = clean.slice(0, 140);
  const last = cut.lastIndexOf(" ");
  return last > 40 ? cut.slice(0, last) : cut;
}

function sentence(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim().replace(/\.+$/u, "");
  return clean ? `${clean}.` : "";
}

/**
 * @returns {{ summary: string | null, agendaNote: string | undefined }}
 * summary is null when the title already states the subject and the note adds no substance.
 */
export function agendaText({ title, items, note }) {
  const names = [];
  for (const item of items || []) {
    const name = cleanItemName(typeof item === "string" ? item : item?.name || item?.Name);
    if (!name || names.includes(name)) continue;
    names.push(name);
  }
  const { substance, logistics } = splitNote(note);
  const agendaNote = clipNote(logistics.join(". "));
  const missing = names.filter((name) => !coveredByTitle(title, name));
  const stage = substance.find((part) => /קריאה/u.test(part)) || "";
  const rest = substance.filter((part) => part !== stage);
  const lines = [];

  if (missing.length) {
    const subject = andJoin(missing);
    lines.push(stage ? sentence(`${stage} של ${subject}`) : sentence(subject));
  } else if (stage && !/קריאה/u.test(title || "")) {
    lines.push(sentence(stage));
  }
  for (const part of rest) {
    if (lines.length >= 2) break;
    lines.push(sentence(part));
  }

  const summary = lines.join(" ").replace(/\s+/g, " ").trim();
  return { summary: summary || null, agendaNote };
}

export function mergeCommitteeText({ title, items, note, pdfSummary }) {
  const agenda = agendaText({ title, items, note });
  const usablePdf =
    pdfSummary && !looksLikeGibberish(pdfSummary) && pdfMatchesTopic(pdfSummary, title)
      ? pdfSummary
      : null;
  let summary = usablePdf || agenda.summary || "אין חומרי רקע";
  if (
    usablePdf &&
    agenda.summary &&
    /ביטול החוק/u.test(agenda.summary) &&
    !/ביטול/u.test(usablePdf) &&
    !/ביטול/u.test(title || "")
  ) {
    summary = `${agenda.summary} ${usablePdf}`.replace(/\s+/g, " ").trim();
  }
  // Prefer agenda substance over off-topic / scrambled PDF scrapes.
  if (!usablePdf && agenda.summary) summary = agenda.summary;
  return { summary, agendaNote: agenda.agendaNote };
}
