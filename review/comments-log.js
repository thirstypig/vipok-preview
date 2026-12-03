// The preview's feedback log (/_review/comments.html), from the Worker's
// GET /comments/all. Comments are untrusted input: rendered with textContent only.
(function () {
  const day = iso => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("en-US", { dateStyle: "medium" });
  };
  // "index:en:lenses" → "/#lenses"
  const href = thread => {
    const [page, , route] = String(thread).split(":");
    if (page === "approvals") return "/";
    return (page === "index" ? "/" : `/${page}.html`) + `#${route}`;
  };
  /** Open comments first, each group newest first. */
  const order = list => [...list].sort((a, b) =>
    Number(!!a.resolvedAt) - Number(!!b.resolvedAt) || String(b.createdAt).localeCompare(String(a.createdAt)));

  if (typeof document === "undefined") { module.exports = { href, order }; return; }

  const el = (tag, props = {}, kids = []) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const cell = (label, kids, className = "") => {
    const td = el("td", { className }, kids);
    td.dataset.label = label;
    return td;
  };

  const status = c => c.thread.startsWith("approvals:")
    ? (c.resolvedAt ? `Withdrawn ${day(c.resolvedAt)}` : `Approved ${day(c.createdAt)}`)
    : (c.resolvedAt ? `Addressed ${day(c.resolvedAt)}` : "Open");

  async function load() {
    const state = document.getElementById("log-state");
    try {
      const res = await fetch(window.VIPOK_REVIEW.api.replace(/\/$/, "") + "/comments/all");
      if (!res.ok) throw new Error(String(res.status));
      const list = order((await res.json()).comments.filter(c => !c.thread.startsWith("answered:")));
      if (!list.length) { state.textContent = "No comments yet."; return; }
      const n = re => list.filter(c => re.test(status(c))).length;
      state.textContent = `${n(/^Open/)} open, ${n(/^Addressed/)} addressed, ${n(/^Approved/)} approved`;
      document.getElementById("log-body").replaceChildren(...list.map(c => el("tr", { className: c.resolvedAt ? "addressed" : "" }, [
        cell("Page", [el("a", { href: href(c.thread), textContent: href(c.thread) }),
          ...(typeof c.xPercent === "number" ? [el("span", { className: "small", textContent: "Pinned" })] : [])]),
        cell("Comment", [c.text], "text"),
        cell("Made", [day(c.createdAt)]),
        cell("Status", [el("span", { className: "badge", textContent: status(c) }),
          ...(c.resolvedNote ? [el("span", { className: "small", textContent: c.resolvedNote })] : [])]),
      ])));
      document.getElementById("log-table").hidden = false;
    } catch {
      state.textContent = "The comments could not be loaded. Please try again in a minute.";
    }
  }
  const start = () => {
    if (document.documentElement.classList.contains("vr-locked")) document.addEventListener("vr-unlocked", load, { once: true });
    else load();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
