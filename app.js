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

  function escapeHtml(value) {
    return String(value)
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
      <section class="section">
        <h2>הכנסת היום</h2>
        ${renderPlenary(data.plenary)}
        ${renderCommittees(data.committees)}
      </section>`;
  }

  async function loadDate(ymd) {
    const token = ++loadToken;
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
      app.innerHTML = renderBriefing(data);
      app.querySelectorAll("details.item").forEach((el) => {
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
    } catch (err) {
      if (token !== loadToken) return;
      app.innerHTML = `<p class="error">לא ניתן לטעון את התדריך.</p>`;
      console.error(err);
    }
  }

  select.addEventListener("change", () => {
    loadDate(select.value);
  });

  const today = jerusalemNow();
  fillDateSelect(today);
  loadDate(today);
})();
