(() => {
  const items = document.querySelectorAll("details.item");
  items.forEach((el) => {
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
})();
