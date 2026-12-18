// After a tap fills a section further down the page (a "View" card, a tab, a period or a filter), bring that section into view.
// Nothing happens when the section already sits near the top of the window, so a big screen does not jump around.

export function scrollToResult(el: Element | null | undefined) {
  if (!el || typeof window === "undefined") return;
  // wait for the new content to be drawn, then look at where the section is
  requestAnimationFrame(() => {
    const top = el.getBoundingClientRect().top;
    const nearTop = top >= 0 && top <= window.innerHeight * 0.25;
    if (nearTop) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
