// Runs in Flow's own page context (MAIN world) from the very start.
// While a queue is running (the content script sets data-fpq-awake="1"),
// Flow is told the page is visible and focused, so it keeps generating and
// updating even when you switch to another tab, window or Chrome profile.
(() => {
  if (window.__fpqKeepAwake) return;
  window.__fpqKeepAwake = true;
  const on = () => document.documentElement && document.documentElement.dataset.fpqAwake === "1";
  const D = Document.prototype;
  const vs = Object.getOwnPropertyDescriptor(D, "visibilityState");
  const hd = Object.getOwnPropertyDescriptor(D, "hidden");
  const wvs = Object.getOwnPropertyDescriptor(D, "webkitVisibilityState");
  const whd = Object.getOwnPropertyDescriptor(D, "webkitHidden");
  const hasFocus = D.hasFocus;
  try {
    Object.defineProperty(D, "visibilityState", { configurable: true, enumerable: true, get() { return on() ? "visible" : vs.get.call(this); } });
    Object.defineProperty(D, "hidden", { configurable: true, enumerable: true, get() { return on() ? false : hd.get.call(this); } });
    if (wvs) Object.defineProperty(D, "webkitVisibilityState", { configurable: true, get() { return on() ? "visible" : wvs.get.call(this); } });
    if (whd) Object.defineProperty(D, "webkitHidden", { configurable: true, get() { return on() ? false : whd.get.call(this); } });
    D.hasFocus = function () { return on() ? true : hasFocus.call(this); };
  } catch { /* ignore */ }
  // Swallow "you are hidden / lost focus / frozen" events while the queue runs.
  const stop = (e) => { if (on()) e.stopImmediatePropagation(); };
  for (const ev of ["visibilitychange", "webkitvisibilitychange", "blur", "freeze"]) {
    window.addEventListener(ev, stop, true);
    document.addEventListener(ev, stop, true);
  }
})();
