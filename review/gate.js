// The preview's sign-in gate (vipok.pasadenaworks.com), since 2026-12-23. Injected first in <head>
// of every preview page by scripts/build_preview.py. It replaces the shared passphrase: reviewers
// sign in with Nodding's emailed link (Nodding's "Sign-in gate" setting for vipok-preview), which
// unlocks the page and the Feedback tab together for 30 days.
//
// This file only keeps the page hidden until Nodding has confirmed the reviewer's session and set
// <html data-nodding-unlocked>. Nodding draws the "Sign in to view this review copy" screen. If
// Nodding can't be reached, the page stays hidden: the preview fails shut.
//
// NOT SECURITY, like the passphrase before it: the page source is public (thirstypig/vipok-preview).
// It keeps casual visitors and crawlers out of an unfinished site, per person instead of with one
// shared code. Anything truly private needs server-side auth.
(() => {
  const style = document.createElement("style");
  style.textContent = "html:not([data-nodding-unlocked]) body{visibility:hidden!important}";
  document.head.appendChild(style);
})();
