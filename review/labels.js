// The preview's review labels, from review/registry.json (injected by build_preview.py):
// "Draft · not published yet" on drafts, "Proposal · up for review" on proposed wording,
// and [Q] links from "to confirm" notes to their question. Never ships to vipok.com
// (scripts/draft-guard.mjs).
//
// The To do tab, comments, pins and approvals are all Nodding's (signed in by email):
// its To do tab lists the pages to approve and the unanswered questions. This file
// stores nothing and calls no server.
(function () {
  const cfg = window.VIPOK_REVIEW || {};
  const reg = cfg.registry;
  if (!reg) return;
  const el = (tag, props = {}, kids = []) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };

  const STYLES = `
.rv-meta{color:var(--muted,#4e5b86);font-size:13px}
.rv-label{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 8px;padding:8px 10px;border-radius:8px;
  background:#fef3c7;color:#1d1600;border:1px solid #d97706;font:600 14px/1.4 var(--body,system-ui,sans-serif)}
.rv-q{background:#fde047;color:#1d1600!important;font-weight:700;padding:0 4px;border-radius:4px}
[data-proposal]{border-bottom:3px solid #5b21b6}
@media print{[data-nodding]{display:none!important}}`;

  /** What's left to do on an item: waiting on VIPOK, or where to approve it. */
  function status(item) {
    if (item.waiting) return [el("span", { className: "rv-meta", textContent: item.waiting })];
    if (item.approve) return [el("span", { className: "rv-meta", textContent: "Approve it in the Feedback tab, under Review, on its page" })];
    return [];
  }

  function mount() {
    document.head.append(el("style", { textContent: STYLES }));
    const items = [...reg.items, ...reg.proposals.map(p => ({ ...p, kind: "proposal", approve: true }))];
    for (const i of items) {
      const at = document.querySelector(`[data-draft="${i.id}"], [data-proposal="${i.id}"]`);
      if (!at) continue;
      const text = i.kind === "proposal" ? "Proposal · not published yet · up for review"
        : `Draft · not published yet${i.waiting ? "" : " · up for review"}${i.planned ? ` · planned ${i.planned}` : ""}`;
      const label = el("div", { className: "rv-label" }, [el("span", { textContent: text }), ...status(i)]);
      // Inside a draft, so it doesn't take a grid cell of its own; role="img" would hide it from screen readers.
      // A proposal's label goes before the heading or paragraph that holds it.
      if (i.kind === "proposal") (at.closest("h1,h2,h3,h4,p,li,figure") || at).before(label);
      else { at.removeAttribute("role"); at.removeAttribute("aria-label"); at.prepend(label); }
    }

    // "to confirm" notes link to their numbered question.
    for (const c of reg.confirm) {
      const note = [...document.querySelectorAll(`[data-route="${c.route}"] .tbd`)].find(n => n.textContent.includes(c.text));
      if (note) note.append(" ", el("a", { className: "rv-q", href: `/followup.html#q-${c.q}`, textContent: `[Q${c.n}]` }));
    }
  }

  const start = () => {
    if (document.documentElement.classList.contains("vr-locked")) document.addEventListener("vr-unlocked", mount, { once: true });
    else mount();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
