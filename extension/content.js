// Promptrain — content script (runs inside Google Flow).
// Job: find the prompt box and the send button, report where they are,
// tell whether a generation has started, and collect the finished results.
// The actual typing/clicking is done by the side panel with real (trusted)
// browser input, so Flow sees it exactly like a person using it.

(() => {
  if (window.__flowPromptQueue35) return;
  window.__flowPromptQueue35 = true;

  const CFG = {
    editableSel: "textarea, input[type='text'], input:not([type]), [contenteditable]:not([contenteditable='false']), [role='textbox']",
    inputHint: /(what do you want|prompt|describe|imagine|create|type|ask)/i,
    sendPattern: /(send|submit|generate|arrow_forward|arrow_upward|north|arrow_right_alt|→)/i,
    exclude: /(clear|close|cancel|add|attach|upload|agent|model|setting|aspect|ratio|more|menu|help|delete|remove|nano|veo|imagen|banana|omni|mic|voice|tune|filter)/i,
    busySel: ["[role='progressbar']", "[aria-busy='true']", "mat-progress-spinner", "mat-spinner"],
    busyText: /^(generating|rendering|creating|in progress|queued|processing)\b|^\d{1,2}\s?%$/i,
    agentPattern: /\bagent\b/i,
    minImage: 200,
  };

  let taught = { input: null, button: null };
  chrome.storage.local.get("selectors").then((r) => { if (r.selectors) taught = r.selectors; });
  chrome.storage.onChanged.addListener((c) => { if (c.selectors) taught = c.selectors.newValue || { input: null, button: null }; });

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- DOM helpers (also look inside open shadow roots) ----------
  function deepAll(selector, root = document) {
    const out = [];
    const visit = (r) => {
      try { out.push(...r.querySelectorAll(selector)); } catch { return; }
      for (const el of r.querySelectorAll("*")) if (el.shadowRoot) visit(el.shadowRoot);
    };
    visit(root);
    return out;
  }
  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) !== 0;
  }
  const enabled = (b) => !b.disabled && b.getAttribute("aria-disabled") !== "true";
  const labelOf = (el) => ["aria-label", "placeholder", "aria-placeholder", "data-placeholder", "title", "data-tooltip", "mattooltip", "aria-description"]
    .map((a) => el.getAttribute(a) || "").join(" ") + " " + (el.innerText || "").slice(0, 80);
  const isEditable = (el) => !!el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && /^(text|search|)$/i.test(el.type || "")) || el.isContentEditable) && !el.disabled && !el.readOnly;
  const centerOf = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(r.height / 2, 20)) }; };
  const btnCenter = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; };

  function editableInside(root) {
    if (isEditable(root)) return root;
    return [...root.querySelectorAll(CFG.editableSel)].find((e) => isEditable(e) && isVisible(e)) || null;
  }

  // ---------- prompt box ----------
  function findInput() {
    if (taught.input) {
      const el = deepAll(taught.input).find(isVisible);
      const real = el && (editableInside(el) || editableInside(el.parentElement || el));
      if (real) return real;
    }
    const cands = deepAll(CFG.editableSel).filter((e) => isEditable(e) && isVisible(e));
    const score = (el) => {
      const r = el.getBoundingClientRect();
      const ctx = labelOf(el) + " " + (el.parentElement ? labelOf(el.parentElement) : "");
      return (CFG.inputHint.test(ctx) ? 1e8 : 0) + (r.top > innerHeight * 0.4 ? 1e7 : 0) + r.width * r.height;
    };
    return cands.sort((a, b) => score(b) - score(a))[0] || null;
  }
  const readInput = (el) => (el.tagName === "TEXTAREA" || el.tagName === "INPUT" ? el.value : el.innerText || "");
  const norm = (s) => s.replace(/\s+/g, " ").trim();

  // The prompt "bar": biggest ancestor of the box that is still bar-sized.
  function promptBar(input) {
    let el = input, best = input.parentElement || input;
    for (let i = 0; i < 12 && el.parentElement; i++) {
      el = el.parentElement;
      const r = el.getBoundingClientRect();
      if (r.height > 480 || r.width > innerWidth * 0.95) break;
      best = el;
    }
    return best;
  }

  // ---------- send button ----------
  function findButton(input, includeDisabled = true) {
    if (taught.button) {
      const el = deepAll(taught.button).find(isVisible);
      if (el) return el.closest("button, [role='button']") || el;
    }
    if (!input) return null;
    const ok = (b) => isVisible(b) && (includeDisabled || enabled(b)) && !b.contains(input);
    const inBar = [...promptBar(input).querySelectorAll("button, [role='button']")].filter(ok);
    const strip = (b) => labelOf(b).replace(CFG.sendPattern, "");
    const named = inBar.filter((b) => CFG.sendPattern.test(labelOf(b)) && !CFG.exclude.test(strip(b)));
    if (named.length) return named[named.length - 1];
    const rest = inBar.filter((b) => !CFG.exclude.test(labelOf(b)));
    if (rest.length) {
      const sc = (b) => { const r = b.getBoundingClientRect(); return r.right + r.bottom; };
      return rest.sort((a, b) => sc(b) - sc(a))[0];
    }
    return null;
  }

  // ---------- results ----------
  function collectMedia(mode) {
    const urls = new Set();
    if (mode !== "video") {
      for (const img of deepAll("img")) {
        const w = img.naturalWidth || 0, h = img.naturalHeight || 0;
        const src = img.currentSrc || img.src;
        if (src && img.complete && w >= CFG.minImage && h >= CFG.minImage && !src.startsWith("data:image/svg")) urls.add(src);
      }
    }
    if (mode !== "image") {
      for (const v of deepAll("video")) {
        const src = v.currentSrc || v.src || v.getAttribute("data-src") || v.querySelector("source")?.src || v.querySelector("source")?.getAttribute("data-src");
        if (src) urls.add(src);
      }
    }
    return urls;
  }
  // "Still generating?" — looks for progress spinners / "42%" labels, but ignores
  // video players (their play/seek bars are not generation progress).
  function inPlayer(el) {
    return !!el.closest("video, audio, [role='slider'], [class*='player' i], [class*='scrub' i], [class*='seek' i], [class*='timeline' i]");
  }
  function isBusy() {
    for (const sel of CFG.busySel) {
      for (const el of deepAll(sel)) {
        if (!isVisible(el) || inPlayer(el)) continue;
        const now = el.getAttribute("aria-valuenow"), max = el.getAttribute("aria-valuemax") || "100";
        if (now !== null && Number(now) >= Number(max)) continue;   // a finished bar
        return true;
      }
    }
    for (const el of deepAll("span, div, p")) {
      if (el.childElementCount !== 0) continue;
      const tx = el.textContent.trim();
      if (tx.length < 30 && CFG.busyText.test(tx) && isVisible(el) && !inPlayer(el)) return true;
    }
    return false;
  }

  // ---------- Agent mode: "on", "off" or "unknown" (never guesses) ----------
  function agentState() {
    for (const el of deepAll("button, [role='button'], [role='switch'], [role='checkbox'], [role='tab'], input[type='checkbox']")) {
      if (!isVisible(el) || !CFG.agentPattern.test(labelOf(el))) continue;
      const a = (n) => el.getAttribute(n);
      if (el.checked === true || a("aria-checked") === "true" || a("aria-pressed") === "true" || a("aria-selected") === "true" || a("data-state") === "on" || a("data-state") === "checked") return "on";
      if (el.checked === false || a("aria-checked") === "false" || a("aria-pressed") === "false" || a("data-state") === "off" || a("data-state") === "unchecked") return "off";
      if (/_off\b/i.test(el.innerText || "")) return "off";
      return "unknown";
    }
    return "unknown";
  }

  // ---------- current job ----------
  let job = null;
  function hasStarted() {
    if (!job) return false;
    const input = findInput();
    const cleared = input && norm(readInput(input)) !== norm(job.prompt);
    return cleared || isBusy() || [...collectMedia(job.mode)].some((u) => !job.before.has(u));
  }
  async function blobToDataUrl(url) {
    const blob = await (await fetch(url)).blob();
    if (blob.size > 45 * 1024 * 1024) throw new Error("ERR_TOO_BIG");
    return new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  }
  async function waitResult(timeoutMs, settleMs) {
    const t0 = Date.now();
    let lastKey = "", stable = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      if (job.cancel) throw new Error("ERR_CANCELLED");
      const fresh = [...collectMedia(job.mode)].filter((u) => !job.before.has(u));
      const key = fresh.join("|");
      if (key !== lastKey || isBusy()) { lastKey = key; stable = Date.now(); }
      else if (fresh.length && Date.now() - stable >= settleMs) {
        return Promise.all(fresh.map((u) => (u.startsWith("blob:") ? blobToDataUrl(u) : u)));
      }
      await sleep(1000);
    }
    throw new Error("ERR_TIMEOUT");
  }

  // ---------- fallbacks (used only if trusted input is unavailable) ----------
  function domType(el, text) {
    el.focus();
    selectAllIn(el);
    if (!document.execCommand("insertText", false, text)) {
      if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
        const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value").set.call(el, text);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        el.textContent = text;
        el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      }
    }
  }
  function selectAllIn(el) {
    el.focus();
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") el.select();
    else { const sel = getSelection(); sel.removeAllRanges(); const r = document.createRange(); r.selectNodeContents(el); sel.addRange(r); }
  }
  function domClick(el) {
    const { x, y } = btnCenter(el);
    const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0 };
    el.dispatchEvent(new PointerEvent("pointerdown", { ...o, pointerId: 1, isPrimary: true, pointerType: "mouse", buttons: 1 }));
    el.dispatchEvent(new MouseEvent("mousedown", { ...o, buttons: 1 }));
    el.dispatchEvent(new PointerEvent("pointerup", { ...o, pointerId: 1, isPrimary: true, pointerType: "mouse" }));
    el.dispatchEvent(new MouseEvent("mouseup", o));
    el.dispatchEvent(new MouseEvent("click", o));
  }
  function domEnter(el) {
    el.focus();
    const o = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true };
    for (const t of ["keydown", "keypress", "keyup"]) el.dispatchEvent(new KeyboardEvent(t, o));
  }

  // ---------- "Teach" picker (works on disabled buttons too) ----------
  function buildSelector(el) {
    if (el.id && !/\d{3,}|:/.test(el.id) && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) return `#${CSS.escape(el.id)}`;
    for (const attr of ["aria-label", "placeholder", "aria-placeholder", "data-placeholder", "data-testid", "name"]) {
      const v = el.getAttribute(attr);
      if (v) {
        const sel = `${el.tagName.toLowerCase()}[${attr}="${v.replace(/"/g, '\\"')}"]`;
        if (deepAll(sel).length === 1) return sel;
      }
    }
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && parts.length < 7) {
      let part = cur.tagName.toLowerCase();
      const p = cur.parentElement;
      if (p) { const same = [...p.children].filter((c) => c.tagName === cur.tagName); if (same.length > 1) part += `:nth-of-type(${same.indexOf(cur) + 1})`; }
      parts.unshift(part);
      const sel = parts.join(" > ");
      if (deepAll(sel).length === 1) return sel;
      cur = p;
    }
    return parts.join(" > ");
  }
  function deepElementFromPoint(x, y, skip) {
    let el = document.elementsFromPoint(x, y).find((e) => !skip.includes(e));
    while (el && el.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
    return el;
  }
  function pick(target) {
    return new Promise((resolve) => {
      const layer = document.createElement("div");
      Object.assign(layer.style, { position: "fixed", inset: "0", zIndex: 2147483646, cursor: "crosshair", background: "rgba(0,0,0,.05)" });
      const box = document.createElement("div");
      Object.assign(box.style, { position: "fixed", zIndex: 2147483647, pointerEvents: "none", border: "3px solid #22c55e", background: "rgba(34,197,94,.15)", borderRadius: "8px" });
      const tip = document.createElement("div");
      Object.assign(tip.style, { position: "fixed", top: "12px", left: "50%", transform: "translateX(-50%)", zIndex: 2147483647, background: "#111827", color: "#fff", padding: "10px 16px", borderRadius: "10px", font: "15px system-ui", pointerEvents: "none" });
      tip.textContent = target === "input" ? "👆 Click the box where you type prompts   (Esc = cancel)" : "👆 Click the SEND ➜ button   (Esc = cancel)";
      document.documentElement.append(layer, box, tip);
      const skip = [layer, box, tip];
      const normalize = (el) => {
        if (!el) return null;
        if (target === "input") return editableInside(el) || el.closest(CFG.editableSel) || editableInside(el.parentElement || el) || el;
        return el.closest("button, [role='button']") || el;
      };
      const under = (e) => normalize(deepElementFromPoint(e.clientX, e.clientY, skip));
      layer.addEventListener("mousemove", (e) => {
        const el = under(e); if (!el) return;
        const r = el.getBoundingClientRect();
        Object.assign(box.style, { left: r.left - 3 + "px", top: r.top - 3 + "px", width: r.width + 6 + "px", height: r.height + 6 + "px" });
      });
      layer.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        const el = under(e);
        if (!el) return done({ ok: false });
        if (target === "input" && !isEditable(el)) return done({ ok: false, error: "notEditable" });
        done({ ok: true, selector: buildSelector(el), label: norm(labelOf(el)).slice(0, 40) || el.tagName.toLowerCase() });
      });
      const key = (e) => { if (e.key === "Escape") { e.preventDefault(); done({ ok: false }); } };
      addEventListener("keydown", key, true);
      function done(result) { removeEventListener("keydown", key, true); skip.forEach((n) => n.remove()); resolve(result); }
    });
  }
  function flash(el, color) {
    if (!el) return;
    const prev = el.style.outline;
    el.style.outline = `4px solid ${color}`;
    setTimeout(() => (el.style.outline = prev), 2500);
  }

  // ---------- diagnostics ----------
  function describe(el) {
    if (!el) return null;
    const g = (n) => el.getAttribute(n);
    return { tag: el.tagName.toLowerCase(), role: g("role"), aria: g("aria-label"), title: g("title"), tip: g("data-tooltip") || g("mattooltip"),
      text: norm(el.innerText || "").slice(0, 40), disabled: el.disabled || g("aria-disabled"), pressed: g("aria-pressed"), checked: g("aria-checked"),
      state: g("data-state"), ce: g("contenteditable"), placeholder: g("placeholder") || g("aria-placeholder") || g("data-placeholder"), cls: String(el.className || "").slice(0, 100) };
  }
  function diagnose() {
    const input = findInput();
    const bar = input ? promptBar(input) : null;
    return { v: chrome.runtime.getManifest().version, url: location.href, taught, input: describe(input), button: describe(findButton(input)),
      barButtons: bar ? [...bar.querySelectorAll("button, [role='button'], [role='switch'], [role='checkbox']")].map(describe) : [],
      editables: deepAll(CFG.editableSel).filter(isVisible).map(describe).slice(0, 6), agent: agentState(), busy: isBusy(),
      media: { images: collectMedia("image").size, videos: collectMedia("video").size }, job: job && { prompt: job.prompt.slice(0, 40), started: hasStarted() } };
  }

  // ---------- Character consistency: Flow's "+" menu and its assets ----------
  const ADD_PAT = /(^|\s)(add|add_2|add_circle|add_photo_alternate|attach|attach_file|upload|\+|ingredients?|references?|assets?)(\s|$)/i;
  const UI_WORDS = /^(close|cancel|done|upload|add|search|back|next|all|images?|videos?|recent|library|characters?|scenes?|media|ok|apply|select|insert|confirm|more|filter|sort)$/i;
  function findAddButton() {
    const input = findInput();
    if (!input) return null;
    const send = findButton(input);
    return [...promptBar(input).querySelectorAll("button, [role='button']")]
      .find((b) => isVisible(b) && b !== send && !b.contains(input) && ADD_PAT.test(norm(labelOf(b)))) || null;
  }
  function overlayRoots() {
    return deepAll("[role='dialog'], [role='menu'], [role='listbox'], [aria-modal='true'], .cdk-overlay-pane, [data-radix-popper-content-wrapper], [popover]").filter(isVisible);
  }
  function assetName(el) {
    const img = el.querySelector("img");
    return norm(el.getAttribute("aria-label") || img?.getAttribute("alt") || el.getAttribute("title") || el.innerText || "").slice(0, 60);
  }
  function scanAssets() {
    const seen = new Set(), items = [];
    for (const root of overlayRoots()) {
      for (const el of root.querySelectorAll("button, [role='option'], [role='menuitem'], [role='menuitemcheckbox'], [role='gridcell'], [role='listitem'], [role='checkbox'], li, figure, a, [tabindex='0']")) {
        if (!isVisible(el) || seen.has(el)) continue;
        seen.add(el);
        const name = assetName(el);
        if (!name || name.length > 60) continue;
        items.push({ name, point: btnCenter(el), image: !!el.querySelector("img, video, canvas") });
      }
    }
    return items;
  }
  function confirmButton() {
    for (const root of overlayRoots())
      for (const b of root.querySelectorAll("button, [role='button']"))
        if (isVisible(b) && enabled(b) && /^(done|add|insert|confirm|select|use|apply|ok|attach)\b/i.test(norm(labelOf(b)))) return b;
    return null;
  }
  function clickAt({ x, y }) {
    const el = deepElementFromPoint(x, y, []);
    if (el) domClick(el.closest("button, [role='button'], [role='option'], [role='menuitem'], li, a, figure") || el);
    return !!el;
  }

  // ---------- messages from the side panel ----------
  const handlers = {
    PING: () => ({ ok: true, hasInput: !!findInput(), agent: agentState() }),
    TEST: () => {
      const input = findInput(), button = findButton(input);
      flash(input, "#22c55e"); flash(button, "#3b82f6");
      return { ok: true, input: !!input, button: !!button, agent: agentState() };
    },
    DIAGNOSE: () => diagnose(),
    PICK: (m) => pick(m.target),
    // Step 1: remember what's on the page, return where the prompt box is.
    PREPARE: (m) => {
      if (m.checkAgent && agentState() === "on") return { ok: false, error: "ERR_AGENT" };
      const input = findInput();
      if (!input) return { ok: false, error: "ERR_NO_INPUT" };
      input.scrollIntoView({ block: "nearest" });
      job = { prompt: m.prompt, mode: m.mode, before: collectMedia(m.mode), cancel: false };
      return { ok: true, point: centerOf(input) };
    },
    SELECT_ALL: () => { const i = findInput(); if (!i) return { ok: false }; selectAllIn(i); return { ok: true }; },
    TYPE_DOM: (m) => { const i = findInput(); if (!i) return { ok: false }; domType(i, m.prompt); return { ok: true }; },
    CHECK_TYPED: (m) => { const i = findInput(); return { ok: !!i && norm(readInput(i)).includes(norm(m.prompt).slice(0, 40)) }; },
    BUTTON: () => { const b = findButton(findInput()); return b ? { ok: true, enabled: enabled(b), point: btnCenter(b) } : { ok: false }; },
    CLICK_DOM: () => { const b = findButton(findInput()); if (b) domClick(b); return { ok: !!b }; },
    ENTER_DOM: () => { const i = findInput(); if (i) domEnter(i); return { ok: !!i }; },
    FOCUS: () => { const i = findInput(); if (i) { i.focus(); } return { ok: !!i }; },
    STARTED: () => ({ ok: true, started: hasStarted() }),
    WAIT_RESULT: (m) => waitResult(m.timeoutMs, m.settleMs).then((media) => ({ ok: true, media })),
    CANCEL: () => { if (job) job.cancel = true; return { ok: true }; },
    // Results are polled from the side panel (its timers are never slowed down
    // when this tab is in the background).
    RESULT_CHECK: () => {
      if (!job) return { ok: false, error: "ERR_TAB" };
      return { ok: true, fresh: [...collectMedia(job.mode)].filter((u) => !job.before.has(u)), busy: isBusy() };
    },
    COLLECT: (m) => Promise.all(m.urls.map((u) => (u.startsWith("blob:") ? blobToDataUrl(u) : u))).then((media) => ({ ok: true, media })),
    AWAKE: (m) => { document.documentElement.dataset.fpqAwake = m.on ? "1" : "0"; return { ok: true }; },
    ASSET_OPEN: () => { const b = findAddButton(); return b ? { ok: true, point: btnCenter(b) } : { ok: false }; },
    ASSET_SCAN: () => ({ ok: true, items: scanAssets(), open: overlayRoots().length > 0 }),
    ASSET_CONFIRM: () => { const b = confirmButton(); return b ? { ok: true, point: btnCenter(b) } : { ok: false }; },
    CLICK_AT: (m) => ({ ok: clickAt(m.point) }),
    ESC_DOM: () => { const o = { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true, composed: true };
      (document.activeElement || document.body).dispatchEvent(new KeyboardEvent("keydown", o)); document.dispatchEvent(new KeyboardEvent("keydown", o)); return { ok: true }; },
    OVERLAY_OPEN: () => ({ ok: overlayRoots().length > 0 }),
  };
  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    const h = handlers[msg.type];
    if (!h) return;
    Promise.resolve().then(() => h(msg)).then(sendResponse, (e) => sendResponse({ ok: false, error: e.message }));
    return true;
  });
})();
