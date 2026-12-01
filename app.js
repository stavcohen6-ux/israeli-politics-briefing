(() => {
  const WEEKDAYS = ["יום ראשון", "יום שני", "יום שלישי", "יום רביעי", "יום חמישי", "יום שישי", "יום שבת"];
  const app = document.getElementById("app");
  const select = document.getElementById("date-select");
  let loadToken = 0;

  function jerusalemNow() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jerusalem",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type).value;
    return `${get("year")}-${get("month")}-${get("day")}`;
  }

  function parseYmd(ymd) {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  function formatYmd(date) {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, "0");
    const d = String(date.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatHe(ymd) {
    const dt = parseYmd(ymd);
    const weekday = WEEKDAYS[dt.getUTCDay()];
    const [y, m, d] = ymd.split("-");
    return `${weekday} · ${d}.${m}.${y}`;
  }

  function decodeText(value) {
    let text = String(value ?? "");
    const named = {
      nbsp: " ",
      amp: "&",
      lt: "<",
      gt: ">",
      quot: '"',
      apos: "'",
      hellip: "…",
      mdash: "—",
      ndash: "–",
    };
    for (let pass = 0; pass < 3; pass += 1) {
      const next = text
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
          const code = Number.parseInt(hex, 16);
          if (code === 0xa0) return " ";
          if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return "";
          return String.fromCodePoint(code);
        })
        .replace(/&#(\d+);/g, (_, num) => {
          const code = Number.parseInt(num, 10);
          if (code === 160) return " ";
          if (!Number.isFinite(code) || code < 32 || code > 0x10ffff) return "";
          return String.fromCodePoint(code);
        })
        .replace(/&([a-zA-Z]+);/g, (match, name) => named[name.toLowerCase()] ?? match);
      if (next === text) break;
      text = next;
    }
    return text.replace(/\u00a0/g, " ").replace(/[ \t]{2,}/g, " ");
  }

  function escapeHtml(value) {
    return decodeText(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function link(label, url) {
    return `<a href="${escapeHtml(url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(label)}</a>`;
  }

  function dayOptions() {
    const today = parseYmd(jerusalemNow());
    const days = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      days.push(formatYmd(d));
    }
    return days;
  }

  function fillDateSelect(selected) {
    const days = dayOptions();
    select.innerHTML = days
      .map((ymd) => {
        const label = formatHe(ymd);
        const isSelected = ymd === selected ? " selected" : "";
        return `<option value="${ymd}"${isSelected}>${label}</option>`;
      })
      .join("");
  }

  function renderSources(sources) {
    if (!sources?.length) return "";
    return `<ul class="sources">${sources
      .map((s) => `<li>${link(s.label, s.url)}</li>`)
      .join("")}</ul>`;
  }

  function renderStories(stories) {
    if (!stories?.length) return "";
    return `
      <section class="section">
        <h2>סיפורים מדורגים</h2>
        ${stories
          .map(
            (story, i) => `
          <details class="item">
            <summary>
              <span class="rank">${i + 1}</span>
              <span class="sum">${escapeHtml(story.title)}</span>
            </summary>
            <div class="body">
              <p>${escapeHtml(story.body)}</p>
              ${renderSources(story.sources)}
            </div>
          </details>`
          )
          .join("")}
      </section>`;
  }

  let generation = 0;
  let currentBriefing = null;
  let jsonpSeq = 0;

  function jerusalemClock() {
    return new Intl.DateTimeFormat("he-IL", {
      timeZone: "Asia/Jerusalem",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date());
  }

  function odataJsonp(path, params) {
    const cb = `knessetJsonp_${Date.now()}_${jsonpSeq++}`;
    const url = new URL(`https://knesset.gov.il/Odata/ParliamentInfo.svc/${path}`);
    url.searchParams.set("$format", "json");
    url.searchParams.set("$callback", cb);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("timeout"));
      }, 25000);
      function cleanup() {
        clearTimeout(timer);
        delete window[cb];
        script.remove();
      }
      window[cb] = (data) => {
        cleanup();
        resolve(data);
      };
      script.onerror = () => {
        cleanup();
        reject(new Error("network"));
      };
      script.src = url.toString();
      document.head.appendChild(script);
    });
  }

  async function odataAll(path, params, pageSize = 80) {
    const out = [];
    let skip = 0;
    for (;;) {
      const data = await odataJsonp(path, { ...params, $top: String(pageSize), $skip: String(skip) });
      const batch = data?.value || [];
      out.push(...batch);
      if (batch.length < pageSize) break;
      skip += pageSize;
      if (skip > 2000) break;
    }
    return out;
  }

  async function odataByIds(entity, field, ids) {
    const unique = [...new Set(ids.filter(Boolean))];
    const all = [];
    for (let i = 0; i < unique.length; i += 12) {
      const chunk = unique.slice(i, i + 12);
      const filter = chunk.map((id) => `${field} eq ${Number(id)}`).join(" or ");
      all.push(...(await odataAll(entity, { $filter: filter })));
    }
    return all;
  }

  function timeFromStart(startDate) {
    const match = String(startDate || "").match(/T(\d{2}:\d{2})/);
    return match ? match[1] : "";
  }

  function shortBillName(name) {
    let text = String(name || "").trim();
    text = text.replace(/^הצעת\s+חוק\s+/u, "");
    text = text.replace(/,?\s*התשפ["״][א-ת]-?\d{0,4}\s*$/u, "");
    text = text.replace(/\s+/g, " ").trim();
    const paren = text.indexOf("(");
    if (paren > 8 && paren < 60) return text.slice(0, paren).trim();
    if (text.length > 70) return `${text.slice(0, 67)}…`;
    return text;
  }

  function gistFromBillName(name) {
    const text = String(name || "").trim();
    const match = text.match(/\(([^)]{8,200})\)/u);
    if (match) return match[1].replace(/^תיקון\s*[-–—]?\s*/u, "").trim();
    return `דיון בהצעת החוק: ${shortBillName(text)}`;
  }

  function allowlistedUrl(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
      const host = parsed.hostname.toLowerCase();
      return host === "fs.knesset.gov.il" || host === "knesset.gov.il" || host.endsWith(".knesset.gov.il");
    } catch {
      return false;
    }
  }

  function httpsUrl(url) {
    return String(url || "").replace(/^http:/, "https:");
  }

  function sessionIdFromUrl(url) {
    const match = String(url || "").match(/ItemID=(\d+)/);
    return match ? match[1] : "";
  }

  function isBackgroundDoc(doc) {
    const group = String(doc.GroupTypeDesc || "");
    return /רקע|מסמך|חומר/u.test(group) && !/פרוטוקול|סיכום ישיבה/u.test(group);
  }

  function isTorDoc(doc) {
    const group = String(doc.GroupTypeDesc || "");
    const path = String(doc.FilePath || "");
    return /תור מליאה/u.test(group) || /_tor_/i.test(path);
  }

  function committeeSummary(session, background, previous) {
    const prev = previous?.summary || "";
    const kept =
      prev && !prev.startsWith("אין חומרי רקע") && !prev.startsWith("חומרי רקע מצורפים");
    if (kept) return prev;
    const hasUploads = background.length > 0;
    let summary = hasUploads ? "חומרי רקע מצורפים (ללא תקציר אוטומטי)" : "אין חומרי רקע";
    const note = String(session.Note || "");
    if (note && /הצבע/u.test(note)) summary = `${summary} · ייתכנו הצבעות`;
    else if (note && !hasUploads) {
      const short = note.replace(/\s+/g, " ").trim().slice(0, 80);
      if (short) summary = `${summary} · ${short}`;
    }
    return summary;
  }

  function agendaNoteFrom(note) {
    if (!/עד שעה|תימשך|תמשך/u.test(note || "")) return undefined;
    return String(note).replace(/\s+/g, " ").trim().slice(0, 60);
  }

  async function fetchKnessetLive(ymd, previousCommittees) {
    const dayFilter = `StartDate ge datetime'${ymd}T00:00:00' and StartDate lt datetime'${ymd}T23:59:59'`;
    const [committeeSessions, plenumSessions] = await Promise.all([
      odataAll("KNS_CommitteeSession", { $filter: dayFilter, $orderby: "StartDate asc" }),
      odataAll("KNS_PlenumSession", { $filter: dayFilter, $orderby: "StartDate asc" }),
    ]);
    const publicSessions = committeeSessions.filter((session) => session.TypeDesc === "פתוחה");
    const prevById = new Map();
    for (const committee of previousCommittees || []) {
      const id = sessionIdFromUrl(committee.agendaUrl);
      if (id) prevById.set(id, committee);
    }

    const [committeeRows, docRows] = await Promise.all([
      odataByIds("KNS_Committee", "CommitteeID", publicSessions.map((session) => session.CommitteeID)),
      odataByIds(
        "KNS_DocumentCommitteeSession",
        "CommitteeSessionID",
        publicSessions.map((session) => session.CommitteeSessionID)
      ),
    ]);
    const committeesById = new Map(committeeRows.map((row) => [row.CommitteeID, row]));
    const docsBySession = new Map();
    const docsNewestFirst = [...docRows].sort((a, b) =>
      String(b.LastUpdatedDate || "").localeCompare(String(a.LastUpdatedDate || ""))
    );
    for (const doc of docsNewestFirst) {
      const list = docsBySession.get(doc.CommitteeSessionID) || [];
      list.push(doc);
      docsBySession.set(doc.CommitteeSessionID, list);
    }

    const committees = publicSessions.map((session) => {
      const meta = committeesById.get(session.CommitteeID);
      const background = (docsBySession.get(session.CommitteeSessionID) || [])
        .filter(isBackgroundDoc)
        .filter((doc) => allowlistedUrl(doc.FilePath))
        .filter(
          (doc) =>
            /PDF|DOCX|WORD|OOXML/i.test(String(doc.ApplicationDesc || "")) ||
            /\.pdf($|\?)/i.test(doc.FilePath)
        )
        .slice(0, 3)
        .map((doc) => ({
          label: String(doc.GroupTypeDesc || "מסמך רקע").replace(/\s*-\s*.*$/u, "").trim() || "מסמך רקע",
          url: httpsUrl(doc.FilePath),
        }));
      const previous = prevById.get(String(session.CommitteeSessionID));
      const agendaUrl = httpsUrl(session.SessionUrl) ||
        `https://main.knesset.gov.il/Activity/committees/Pages/AllCommitteesAgenda.aspx?Tab=3&ItemID=${session.CommitteeSessionID}`;
      const agendaNote = agendaNoteFrom(session.Note);
      return {
        time: timeFromStart(session.StartDate),
        title: meta?.Name || `ועדה ${session.CommitteeID}`,
        summary: committeeSummary(session, background, previous),
        agendaUrl,
        ...(agendaNote ? { agendaNote } : {}),
        background,
      };
    });

    let plenary = null;
    const plenum = plenumSessions[0] || null;
    if (plenum) {
      let items = [];
      let docs = [];
      try {
        items = await odataAll("KNS_PlmSessionItem", {
          $filter: `PlenumSessionID eq ${plenum.PlenumSessionID}`,
          $orderby: "Ordinal asc",
        });
      } catch {
        items = [];
      }
      try {
        docs = await odataAll("KNS_DocumentPlenumSession", {
          $filter: `PlenumSessionID eq ${plenum.PlenumSessionID}`,
          $orderby: "LastUpdatedDate desc",
        });
      } catch {
        docs = [];
      }
      const seen = new Set();
      const bills = [];
      for (const item of items) {
        if (item.ItemTypeDesc && !/הצעת חוק|הצעה/u.test(item.ItemTypeDesc) && item.ItemTypeID !== 2) continue;
        const key = item.ItemID || item.Name;
        if (seen.has(key)) continue;
        seen.add(key);
        bills.push({ name: shortBillName(item.Name), gist: gistFromBillName(item.Name) });
      }
      const tor = docs.find(isTorDoc);
      plenary = {
        time: timeFromStart(plenum.StartDate),
        title: "מליאה",
        priorityBills: bills.slice(0, 12),
        otherBills: bills.slice(12).map((bill) => `${bill.name} — ${bill.gist}`),
        torNote: "מסמך תור מליאה (סדר דיון מתוכנן בכנסת — לא פרוטוקול או סיכום ישיבה)",
        torUrl: tor?.FilePath ? httpsUrl(tor.FilePath) : null,
      };
    }

    return { plenary, committees };
  }

  function setRefreshStatus(text, isError) {
    const status = document.getElementById("refresh-status");
    if (!status) return;
    status.textContent = text || "";
    status.classList.toggle("error", Boolean(isError));
  }

  function bindItemToggles(root) {
    root.querySelectorAll("details.item").forEach((el) => {
      if (el.dataset.bound === "1") return;
      el.dataset.bound = "1";
      el.addEventListener("toggle", () => {
        if (!el.open) return;
        const summary = el.querySelector(":scope > summary");
        if (!summary) return;
        const top = summary.getBoundingClientRect().top;
        if (top < 12 || top > window.innerHeight * 0.55) {
          summary.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      });
    });
  }

  async function refreshKnesset() {
    if (!currentBriefing) return;
    const gen = generation;
    const ymd = currentBriefing.date;
    const button = document.getElementById("refresh-knesset");
    if (button) {
      button.disabled = true;
      button.textContent = "מרענן…";
      button.setAttribute("aria-busy", "true");
    }
    setRefreshStatus("מושך את סדר היום מהכנסת…", false);
    try {
      const live = await fetchKnessetLive(ymd, currentBriefing.committees);
      if (gen !== generation) return;
      currentBriefing = { ...currentBriefing, plenary: live.plenary, committees: live.committees };
      const body = document.getElementById("knesset-body");
      if (body) {
        body.innerHTML = `${renderPlenary(live.plenary)}${renderCommittees(live.committees)}${knessetEmpty(live)}`;
        bindItemToggles(body);
      }
      setRefreshStatus(`עודכן ב־${jerusalemClock()}`, false);
    } catch (err) {
      if (gen !== generation) return;
      setRefreshStatus("לא הצלחנו למשוך סדר יום מעודכן.", true);
      console.error(err);
    } finally {
      if (gen !== generation) return;
      const currentButton = document.getElementById("refresh-knesset");
      if (currentButton) {
        currentButton.disabled = false;
        currentButton.textContent = "רענון סדר היום";
        currentButton.removeAttribute("aria-busy");
      }
    }
  }

  function renderPlenary(plenary) {
    if (!plenary) return "";
    const priority = (plenary.priorityBills || [])
      .map(
        (b) =>
          `<li><strong>${escapeHtml(b.name)}</strong> — ${escapeHtml(b.gist)}</li>`
      )
      .join("");
    const other = (plenary.otherBills || [])
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join("");
    return `
      <details class="item knesset">
        <summary>
          <span class="when">${escapeHtml(plenary.time)}</span>
          <span class="sum">${escapeHtml(plenary.title)}</span>
        </summary>
        <div class="body">
          <ul class="bills">${priority}</ul>
          ${
            other
              ? `<details class="nested">
                  <summary>שאר הצעות החוק</summary>
                  <ul class="bills compact">${other}</ul>
                </details>`
              : ""
          }
          ${
            plenary.torUrl
              ? `<p class="doc-note">${escapeHtml(plenary.torNote || "תור מליאה")}: ${link("תור מליאה", plenary.torUrl)}</p>`
              : ""
          }
        </div>
      </details>`;
  }

  function renderCommittees(committees) {
    return (committees || [])
      .map((c) => {
        const bg =
          c.background?.length > 0
            ? ` · רקע: ${c.background.map((b) => link(b.label, b.url)).join(" · ")}`
            : "";
        const note = c.agendaNote ? ` · ${escapeHtml(c.agendaNote)}` : "";
        return `
        <details class="item knesset">
          <summary>
            <span class="when">${escapeHtml(c.time)}</span>
            <span class="sum">${escapeHtml(c.title)}</span>
          </summary>
          <div class="body">
            <p class="${c.summary?.startsWith("אין חומרי רקע") ? "empty-bg" : ""}">${escapeHtml(c.summary || "")}</p>
            <p class="doc-note">${link("סדר יום", c.agendaUrl)}${note}${bg}</p>
          </div>
        </details>`;
      })
      .join("");
  }

  function knessetEmpty(data) {
    if (data.plenary || data.committees?.length) return "";
    return `<p class="empty-bg">לא נמצאו ישיבות פתוחות להיום.</p>`;
  }

  function renderBriefing(data) {
    const changed = (data.changed || [])
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join("");
    return `
      <section class="section">
        <h2>מה השתנה מאז אתמול</h2>
        <ul class="bullets">${changed}</ul>
      </section>
      ${renderStories(data.stories)}
      <div class="refresh-row">
        <button type="button" id="refresh-knesset" class="refresh">רענון סדר היום</button>
        <p id="refresh-status" class="refresh-status" aria-live="polite"></p>
      </div>
      <section class="section" id="knesset">
        <h2>הכנסת היום</h2>
        <div id="knesset-body">
          ${renderPlenary(data.plenary)}
          ${renderCommittees(data.committees)}
          ${knessetEmpty(data)}
        </div>
      </section>`;
  }

  async function loadDate(ymd) {
    const token = ++loadToken;
    generation += 1;
    currentBriefing = null;
    app.innerHTML = `<p class="loading">טוען…</p>`;
    fillDateSelect(ymd);
    try {
      const res = await fetch(`./data/${ymd}.json`, { cache: "no-store" });
      if (token !== loadToken) return;
      if (res.status === 404) {
        app.innerHTML = `<p class="empty">אין תדריך לתאריך זה עדיין.</p>`;
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (token !== loadToken) return;
      currentBriefing = data;
      app.innerHTML = renderBriefing(data);
      bindItemToggles(app);
    } catch (err) {
      if (token !== loadToken) return;
      app.innerHTML = `<p class="error">לא ניתן לטעון את התדריך.</p>`;
      console.error(err);
    }
  }

  select.addEventListener("change", () => {
    loadDate(select.value);
  });

  app.addEventListener("click", (event) => {
    const button = event.target.closest("#refresh-knesset");
    if (!button || button.disabled) return;
    refreshKnesset();
  });

  const today = jerusalemNow();
  fillDateSelect(today);
  loadDate(today);
})();
