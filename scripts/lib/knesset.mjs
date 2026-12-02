/** Official Knesset OData ingest (no npm deps). */

const ODATA = "https://knesset.gov.il/Odata/ParliamentInfo.svc";

async function odata(path, params = {}) {
  const url = new URL(`${ODATA}/${path}`);
  url.searchParams.set("$format", "json");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "israeli-politics-briefing-bot/1.0 (+github pages daily refresh)",
    },
  });
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  return res.json();
}

async function odataAll(path, params = {}, pageSize = 100) {
  const out = [];
  let skip = 0;
  for (;;) {
    const data = await odata(path, { ...params, $top: String(pageSize), $skip: String(skip) });
    const batch = data.value || [];
    out.push(...batch);
    if (batch.length < pageSize) break;
    skip += pageSize;
    if (skip > 2000) break;
  }
  return out;
}

function timeFromStart(startDate) {
  if (!startDate) return "";
  const m = String(startDate).match(/T(\d{2}:\d{2})/);
  return m ? m[1] : "";
}

function shortBillName(name) {
  let s = String(name || "").trim();
  s = s.replace(/^הצעת\s+חוק\s+/u, "");
  s = s.replace(/,?\s*התשפ["״][א-ת]-?\d{0,4}\s*$/u, "");
  s = s.replace(/\s+/g, " ").trim();
  // Prefer clause before first parenthesis for display name
  const paren = s.indexOf("(");
  if (paren > 8 && paren < 60) {
    return s.slice(0, paren).trim();
  }
  if (s.length > 70) return `${s.slice(0, 67)}…`;
  return s;
}

function gistFromBillName(name) {
  const s = String(name || "").trim();
  // Prefer consequence-framed clause from parentheses when present.
  const m = s.match(/\(([^)]{8,200})\)/u);
  if (m) {
    const clause = m[1].replace(/^תיקון\s*[-–—]?\s*/u, "").trim();
    if (/ביטול\s+החוק/u.test(clause)) return `ביטול החוק — ${shortBillName(s)}`;
    return clause;
  }
  const short = shortBillName(s);
  return `מהות ההצעה: ${short}`;
}

function isBackgroundDoc(doc) {
  const g = String(doc.GroupTypeDesc || "");
  return /רקע|מסמך|חומר/u.test(g) && !/פרוטוקול|סיכום ישיבה|הודעה לעיתונות/u.test(g);
}

/** Official post-sitting materials (press note / protocol) — may carry outcome tone. */
function isOutcomeDoc(doc) {
  const g = String(doc.GroupTypeDesc || "");
  return /הודעה לעיתונות|סיכום ישיבה|פרוטוקול ועדה/u.test(g);
}

function isTorDoc(doc) {
  const g = String(doc.GroupTypeDesc || "");
  const path = String(doc.FilePath || "");
  return /תור מליאה/u.test(g) || /_tor_/i.test(path);
}

/** FinishDate is local Knesset wall time without Z — compare as Asia/Jerusalem civil clock via Date.parse risk; treat missing TZ as Israel (+02/+03 approx via offset from ISO without Z = UTC wrongly). Prefer: parse as Jerusalem. */
function parseKnessetLocal(iso) {
  const raw = String(iso || "").trim();
  if (!raw) return NaN;
  // If already has offset/Z, trust it.
  if (/Z$|[+-]\d{2}:\d{2}$/.test(raw)) return Date.parse(raw);
  // Knesset OData returns e.g. 2026-12-01T12:00:00 meaning Israel local.
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return Date.parse(raw);
  const [_, y, mo, d, h, mi, s] = m;
  // Format as ISO with explicit +02:00 winter; DST +03 roughly Mar–Oct — good enough for "ended?" checks.
  const month = Number(mo);
  const offset = month >= 4 && month <= 10 ? "+03:00" : "+02:00";
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s || "00"}${offset}`);
}

function sessionState(session, { hasOutcomeDocs = false, now = new Date() } = {}) {
  const cancelled = session.StatusID === 193 || session.StatusDesc === "מבוטלת";
  const finishMs = parseKnessetLocal(session.FinishDate);
  const finishedByClock = Number.isFinite(finishMs) && finishMs <= now.getTime();
  const sessionEnded = Boolean(cancelled || finishedByClock || hasOutcomeDocs);
  return {
    statusDesc: session.StatusDesc || "",
    finishDate: session.FinishDate || null,
    cancelled,
    sessionEnded,
  };
}

function allowlistedUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    return host === "fs.knesset.gov.il" || host.endsWith(".knesset.gov.il") || host === "knesset.gov.il";
  } catch {
    return false;
  }
}

export async function fetchKnessetDay({ ymd } = {}) {
  if (!ymd) throw new Error("ymd required");

  const sessionFilter = `StartDate ge datetime'${ymd}T00:00:00' and StartDate lt datetime'${ymd}T23:59:59'`;

  const [committeeSessions, plenumSessions] = await Promise.all([
    odataAll("KNS_CommitteeSession", {
      $filter: sessionFilter,
      $orderby: "StartDate asc",
    }),
    odataAll("KNS_PlenumSession", {
      $filter: sessionFilter,
      $orderby: "StartDate asc",
    }),
  ]);

  // Public committees only (פתוחה)
  const publicSessions = committeeSessions.filter((s) => s.TypeDesc === "פתוחה");

  const committeeIds = [...new Set(publicSessions.map((s) => s.CommitteeID).filter(Boolean))];
  const committeesById = new Map();
  await Promise.all(
    committeeIds.map(async (id) => {
      const rows = await odataAll("KNS_Committee", { $filter: `CommitteeID eq ${id}` });
      if (rows[0]) committeesById.set(id, rows[0]);
    })
  );

  const committees = [];
  for (const session of publicSessions) {
    const meta = committeesById.get(session.CommitteeID);
    let docs = [];
    try {
      docs = await odataAll("KNS_DocumentCommitteeSession", {
        $filter: `CommitteeSessionID eq ${session.CommitteeSessionID}`,
        $orderby: "LastUpdatedDate desc",
      });
    } catch {
      docs = [];
    }
    const background = docs
      .filter(isBackgroundDoc)
      .filter((d) => allowlistedUrl(d.FilePath))
      .filter((d) => /PDF|DOCX|WORD|OOXML/i.test(String(d.ApplicationDesc || "")) || /\.pdf($|\?)/i.test(d.FilePath))
      .slice(0, 6)
      .map((d) => ({
        label: String(d.GroupTypeDesc || "מסמך רקע").replace(/\s*-\s*.*$/u, "").trim() || "מסמך רקע",
        url: d.FilePath.replace(/^http:/, "https:"),
        application: d.ApplicationDesc,
        groupTypeDesc: d.GroupTypeDesc,
      }));
    const outcomeDocs = docs
      .filter(isOutcomeDoc)
      .filter((d) => allowlistedUrl(d.FilePath))
      .filter(
        (d) =>
          /PDF|DOCX|WORD|OOXML|DOC/i.test(String(d.ApplicationDesc || "")) ||
          /\.(pdf|docx?)($|\?)/i.test(d.FilePath)
      )
      .slice(0, 3)
      .map((d) => ({
        label: String(d.GroupTypeDesc || "הודעה").replace(/\s*-\s*.*$/u, "").trim() || "הודעה",
        url: d.FilePath.replace(/^http:/, "https:"),
        application: d.ApplicationDesc,
        groupTypeDesc: d.GroupTypeDesc,
      }));
    const state = sessionState(session, { hasOutcomeDocs: outcomeDocs.length > 0 });

    committees.push({
      committeeSessionId: session.CommitteeSessionID,
      committeeId: session.CommitteeID,
      time: timeFromStart(session.StartDate),
      title: meta?.Name || `ועדה ${session.CommitteeID}`,
      note: session.Note || "",
      agendaUrl: (session.SessionUrl || "").replace(/^http:/, "https:") ||
        `https://main.knesset.gov.il/Activity/committees/Pages/AllCommitteesAgenda.aspx?Tab=3&ItemID=${session.CommitteeSessionID}`,
      background,
      outcomeDocs,
      ...state,
      items: [],
    });
  }

  const sessionIds = committees.map((c) => c.committeeSessionId).filter(Boolean);
  const sessionItems = [];
  for (let i = 0; i < sessionIds.length; i += 12) {
    const chunk = sessionIds.slice(i, i + 12);
    const filter = chunk.map((id) => `CommitteeSessionID eq ${Number(id)}`).join(" or ");
    try {
      sessionItems.push(...(await odataAll("KNS_CmtSessionItem", { $filter: filter })));
    } catch {
      // The agenda subject is optional; a failed item query still leaves the session list.
    }
  }
  const itemsBySession = new Map();
  for (const item of sessionItems) {
    const list = itemsBySession.get(item.CommitteeSessionID) || [];
    list.push({ name: item.Name || "" });
    itemsBySession.set(item.CommitteeSessionID, list);
  }
  for (const committee of committees) {
    committee.items = itemsBySession.get(committee.committeeSessionId) || [];
  }

  let plenary = null;
  const plenum = plenumSessions[0] || null;
  if (plenum) {
    let items = [];
    try {
      items = await odataAll("KNS_PlmSessionItem", {
        $filter: `PlenumSessionID eq ${plenum.PlenumSessionID}`,
        $orderby: "Ordinal asc",
      });
    } catch {
      items = [];
    }

    // Unique by ItemID / Name
    const seen = new Set();
    const bills = [];
    for (const item of items) {
      if (item.ItemTypeDesc && !/הצעת חוק|הצעה/u.test(item.ItemTypeDesc) && item.ItemTypeID !== 2) {
        continue;
      }
      const key = item.ItemID || item.Name;
      if (seen.has(key)) continue;
      seen.add(key);
      bills.push({
        itemId: item.ItemID,
        name: shortBillName(item.Name),
        fullName: item.Name,
        gist: gistFromBillName(item.Name),
      });
    }

    let docs = [];
    try {
      docs = await odataAll("KNS_DocumentPlenumSession", {
        $filter: `PlenumSessionID eq ${plenum.PlenumSessionID}`,
        $orderby: "LastUpdatedDate desc",
      });
    } catch {
      docs = [];
    }
    const tor = docs.find(isTorDoc);

    const priorityBills = bills.slice(0, 12);
    const otherBills = bills.slice(12).map((b) => `${b.name} — ${b.gist}`);

    plenary = {
      plenumSessionId: plenum.PlenumSessionID,
      time: timeFromStart(plenum.StartDate),
      title: "מליאה",
      name: plenum.Name,
      priorityBills: priorityBills.map((b) => ({ name: b.name, gist: b.gist, itemId: b.itemId })),
      otherBills,
      torNote: "מסמך תור מליאה (סדר דיון מתוכנן בכנסת — לא פרוטוקול או סיכום ישיבה)",
      torUrl: tor?.FilePath ? tor.FilePath.replace(/^http:/, "https:") : null,
      billCount: bills.length,
    };
  }

  return {
    date: ymd,
    plenary,
    committees,
    privateSessionCount: committeeSessions.length - publicSessions.length,
  };
}
