// The preview's green Review tab: everything Paul is asked to review, from
// review/registry.json (injected by build_preview.py). Also draws the draft
// labels, Approve buttons and links from "to confirm" notes to their question.
// Never ships to vipok.com (scripts/draft-guard.mjs).
//
// Approvals are comments in "approvals:en:<id>"; a question answered by email is
// a comment in "answered:en:<question id>" (scripts/review-comments.mjs answer).
// Answer text is never stored here: it goes from the questionnaire to Formspree.
// Anyone with the passphrase can click Approve, so treat an approval as a note
// to check with Paul, not a signature.
(function () {
  const ANSWERS_KEY = "vipok-followup-v1";   // the questionnaire's own saved answers, in this browser

  /** Question ids that count as answered: changed by the reviewer here, or marked answered by us. */
  function answeredIds(saved, comments) {
    const ids = new Set();
    for (const [id, a] of Object.entries((saved && saved.a) || {})) if (a && a.touched && a.c != null) ids.add(id);
    for (const c of comments) if (!c.resolvedAt && c.thread.startsWith("answered:en:")) ids.add(c.thread.slice(12));
    return ids;
  }
  /** The date an item was approved, or "". Resolving the approval comment withdraws it. */
  function approvedAt(id, comments) {
    const hit = comments.filter(c => c.thread === `approvals:en:${id}` && !c.resolvedAt)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return hit ? hit.createdAt : "";
  }
  const questionsLeft = (item, answered) => (item.questions || []).filter(q => !answered.has(q)).length;

  if (typeof document === "undefined") { module.exports = { answeredIds, approvedAt, questionsLeft }; return; }

  const cfg = window.VIPOK_REVIEW || {};
  const reg = cfg.registry;
  if (!reg) return;
  const OPEN_KEY = "vipok-review-tab-open";
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };
  const el = (tag, props = {}, kids = []) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const day = iso => new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" });

  const STYLES = `
#rv-tab{position:fixed;right:0;top:calc(50% + 6px);z-index:2147483000;writing-mode:vertical-rl;padding:26px 15px;
  border:1px solid #0b3d1f;border-right:0;border-radius:12px 0 0 12px;cursor:pointer;background:#166534;color:#fff;
  font:700 19px/1.5 var(--body,system-ui,sans-serif);letter-spacing:.03em;box-shadow:0 2px 4px rgba(0,0,0,.25),0 8px 20px rgba(0,0,0,.3)}
#rv-tab:hover{background:#15803d}
html.rv-on #vr-tab{top:calc(50% - 6px);transform:translateY(-100%)}
#rv-panel{position:fixed;top:0;right:0;bottom:0;z-index:2147483001;width:min(360px,100vw);box-sizing:border-box;overflow:auto;
  display:flex;flex-direction:column;gap:12px;padding:14px;background:var(--surface,#fff);color:var(--ink,#0f1a44);
  border-left:1px solid var(--line,#d6dcec);font:14px/1.5 var(--body,system-ui,sans-serif);box-shadow:0 8px 24px rgba(0,0,0,.15)}
#rv-panel p{margin:0}
#rv-panel .rv-head{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:16px}
#rv-panel ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
#rv-panel li{display:grid;gap:4px;padding:10px;border:1px solid var(--line,#d6dcec);border-radius:8px}
#rv-panel a{color:var(--brand,#1b39ad);font-weight:600}
#rv-panel .rv-meta{color:var(--muted,#4e5b86);font-size:13px}
.rv-btn{font:600 14px/1.4 var(--body,system-ui,sans-serif);min-height:44px;padding:8px 12px;border-radius:8px;cursor:pointer;
  border:1px solid #0b3d1f;background:#166534;color:#fff;justify-self:start}
.rv-btn.rv-plain{border-color:var(--line,#d6dcec);background:var(--sunk,#eaeef8);color:var(--ink,#0f1a44)}
.rv-btn:disabled{background:#e5e7eb;border-color:#9ca3af;color:#374151;cursor:not-allowed}
#rv-tab:focus-visible,.rv-btn:focus-visible{outline:3px solid #1b39ad;outline-offset:2px}
.rv-label{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 8px;padding:8px 10px;border-radius:8px;
  background:#fef3c7;color:#1d1600;border:1px solid #d97706;font:600 14px/1.4 var(--body,system-ui,sans-serif)}
.rv-q{background:#fde047;color:#1d1600!important;font-weight:700;padding:0 4px;border-radius:4px}
[data-proposal]{border-bottom:3px solid #5b21b6}
@media (max-width:640px){#rv-panel{width:100vw;border-left:0}#rv-tab{padding:16px 9px;font-size:15px;border-radius:10px 0 0 10px}}
@media print{#rv-tab,#rv-panel,#vr-tab,#vr-panel{display:none!important}}
#rv-panel[hidden],#rv-tab[hidden]{display:none!important}`;

  function mount() {
    document.head.append(el("style", { textContent: STYLES }));
    document.documentElement.classList.add("rv-on");
    const items = [...reg.items, ...reg.proposals.map(p => ({ ...p, kind: "proposal", approve: true }))];
    let comments = [], loaded = false;

    const tab = el("button", { id: "rv-tab", type: "button" });
    tab.setAttribute("aria-controls", "rv-panel");
    const close = el("button", { type: "button", className: "rv-btn rv-plain", textContent: "Close" });
    close.setAttribute("aria-label", "Close the review list");
    const summary = el("p", { id: "rv-summary" });
    summary.setAttribute("role", "status");
    const list = el("ul");
    const panel = el("aside", { id: "rv-panel", hidden: true }, [
      el("div", { className: "rv-head" }, [el("span", { textContent: `For ${reg.reviewer} to review` }), close]),
      el("p", { textContent: "Each item links to its page. Leave comments with the purple Feedback tab." }),
      summary, list,
      el("p", {}, [el("a", { href: "/_review/comments.html", textContent: "Feedback log" })])]);
    panel.setAttribute("aria-label", "Review list");
    document.body.append(tab, panel);

    function setOpen(open, focus = true) {
      panel.hidden = !open;
      tab.hidden = open;
      tab.setAttribute("aria-expanded", String(open));
      store.set(OPEN_KEY, open ? "1" : "0");
      if (focus) (open ? close : tab).focus();
    }
    tab.addEventListener("click", () => setOpen(true));
    close.addEventListener("click", () => setOpen(false));
    panel.addEventListener("keydown", e => { if (e.key === "Escape") setOpen(false); });

    const saved = () => { try { return JSON.parse(store.get(ANSWERS_KEY) || "{}"); } catch { return {}; } };
    const api = async (path, init) => {
      const res = await fetch(cfg.api.replace(/\/$/, "") + path, init);
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    };

    /** Status text and, when the item can still be approved, its button. */
    function status(item, answered) {
      const at = approvedAt(item.id, comments);
      if (at) return [el("span", { className: "rv-meta rv-approved", textContent: `✓ Approved · ready to publish · ${day(at)}` })];
      if (item.waiting) return [el("span", { className: "rv-meta", textContent: item.waiting })];
      if (!item.approve) return [];
      const left = questionsLeft(item, answered);
      const btn = el("button", { type: "button", className: "rv-btn",
        textContent: left ? `Approve for publishing (${left} question${left > 1 ? "s" : ""} left)` : "Approve for publishing",
        disabled: !loaded || left > 0 });
      btn.dataset.approve = item.id;
      btn.setAttribute("aria-label", `${btn.textContent}: ${item.title}`);
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        const thread = `approvals:en:${item.id}`;
        try {
          const { comment } = await api("/comments", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ thread, text: `[approved] ${item.title} (${reg.reviewer})` }) });
          comments.push({ ...comment, thread });
          render();
        } catch { btn.disabled = false; btn.textContent = "That didn't save. Try again"; }
      });
      return [btn];
    }

    function render() {
      const answered = answeredIds(saved(), comments);
      const can = items.filter(i => i.approve);
      tab.textContent = `Review (${items.length})`;
      summary.textContent = loaded ? `${can.filter(i => approvedAt(i.id, comments)).length} of ${can.length} approved` : "Approvals could not be loaded.";
      list.replaceChildren(...items.map(i => el("li", {}, [
        el("a", { href: i.href, textContent: i.title }),
        ...(i.note ? [el("span", { className: "rv-meta", textContent: i.note })] : []),
        ...(i.kind === "questions" ? [el("span", { className: "rv-meta",
          textContent: `${i.questions.length - questionsLeft(i, answered)} of ${i.questions.length} answered in this browser` })] : []),
        ...status(i, answered)])));
      document.querySelectorAll(".rv-label").forEach(n => n.remove());
      for (const i of items) {
        const at = document.querySelector(`[data-draft="${i.id}"], [data-proposal="${i.id}"]`);
        if (!at) continue;
        const text = i.kind === "proposal" ? "Proposal · not published yet · up for review"
          : `Draft · not published yet${i.waiting ? "" : " · up for review"}${i.planned ? ` · planned ${i.planned}` : ""}`;
        const label = el("div", { className: "rv-label" }, [el("span", { textContent: text }), ...status(i, answered)]);
        // Inside a draft, so it doesn't take a grid cell of its own; role="img" would hide it from screen readers.
        // A proposal's label goes before the heading or paragraph that holds it.
        if (i.kind === "proposal") (at.closest("h1,h2,h3,h4,p,li,figure") || at).before(label);
        else { at.removeAttribute("role"); at.removeAttribute("aria-label"); at.prepend(label); }
      }
    }

    // "to confirm" notes link to their numbered question.
    for (const c of reg.confirm) {
      const note = [...document.querySelectorAll(`[data-route="${c.route}"] .tbd`)].find(n => n.textContent.includes(c.text));
      if (note) note.append(" ", el("a", { className: "rv-q", href: `/followup.html#q-${c.q}`, textContent: `[Q${c.n}]` }));
    }

    async function load() {
      try { comments = (await api("/comments/all")).comments; loaded = true; } catch { loaded = false; }
      render();
    }
    setOpen(store.get(OPEN_KEY) === "1", false);
    render();
    load();
    addEventListener("pageshow", render);   // back from the questionnaire: recount
  }

  const start = () => {
    if (document.documentElement.classList.contains("vr-locked")) document.addEventListener("vr-unlocked", mount, { once: true });
    else mount();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
