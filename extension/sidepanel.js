// Promptrain — side panel (UI + queue runner).
// Typing and clicking use Chrome's debugger "Input" commands, which produce
// real, trusted keyboard/mouse events — Flow treats them like a real person.
// If that isn't available, it falls back to simulated DOM events.

const $ = (id) => document.getElementById(id);
const FLOW_URL = /^https:\/\/(flow\.google\.com\/(?!about)|labs\.google\/fx\/([a-z-]+\/)?tools\/flow)/;
const FIELDS = ["prompts", "folder", "timeout", "minDelay", "maxDelay", "serial", "autoDownload", "agentCheck", "retry", "charConsistency", "realAlways", "styleText", "sendTitles"];
const IS_MAC = /Mac/i.test(navigator.userAgentData?.platform || navigator.platform || "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let state = { running: false, paused: false, stopped: false, items: [], tabId: null, finished: false, useReal: false, editing: true };
let selectors = { input: null, button: null };
let mode = "image";

// ================= settings =================
async function loadSettings() {
  const s = await chrome.storage.local.get([...FIELDS, "mode", "lang", "selectors"]);
  for (const k of FIELDS) {
    if (s[k] === undefined) continue;
    const el = $(k);
    el.type === "checkbox" ? (el.checked = !!s[k]) : (el.value = s[k]);
  }
  mode = s.mode === "video" ? "video" : "image";
  currentLang = s.lang || (navigator.language || "en").slice(0, 2);
  if (!I18N[currentLang]) currentLang = "en";
  selectors = s.selectors || selectors;
}
function saveSettings() {
  const data = { mode, lang: currentLang };
  for (const k of FIELDS) { const el = $(k); data[k] = el.type === "checkbox" ? el.checked : el.value; }
  chrome.storage.local.set(data);
}
FIELDS.forEach((k) => $(k).addEventListener("change", saveSettings));
$("folder").addEventListener("input", updateFolderHint);

function setMode(m) {
  mode = m;
  document.querySelectorAll(".pick").forEach((b) => b.classList.toggle("selected", b.dataset.mode === m));
  const tmo = $("timeout");
  if (m === "video" && +tmo.value < 400) tmo.value = 600;
  if (m === "image" && +tmo.value === 600) tmo.value = 180;
  saveSettings();
}
document.querySelectorAll(".pick").forEach((b) => b.addEventListener("click", () => !state.running && setMode(b.dataset.mode)));

// ================= settings sheet =================
$("gear").addEventListener("click", () => $("sheet").classList.remove("hidden"));
$("closeSheet").addEventListener("click", () => $("sheet").classList.add("hidden"));
$("sheet").addEventListener("click", (e) => { if (e.target === $("sheet")) $("sheet").classList.add("hidden"); });
$("editBtn").addEventListener("click", () => { state.editing = true; render(); $("prompts").focus(); });

// ================= language =================
function initLang() {
  const sel = $("lang");
  for (const [code, name] of Object.entries(LANGS)) sel.add(new Option(name, code));
  sel.value = currentLang;
  sel.addEventListener("change", () => { currentLang = sel.value; saveSettings(); refreshAll(); });
}
function refreshAll() { applyI18n(); render(); renderTaught(); updateCount(); renderLocation(); checkPage(); }

// ================= banner / page check =================
const FLOW_HOME = "https://flow.google.com/";
function setBanner(text, cls, showGo = false) {
  $("banner").className = `banner ${cls || ""}`;
  $("banner").querySelector("span").textContent = text;
  $("goFlow").classList.toggle("hidden", !showGo || state.running);
}

// "Go to Google Flow →": switch to an open Flow tab, or open Flow.
$("goFlow").addEventListener("click", async () => {
  setBanner(t("bConnecting"), "info");
  try {
    const win = await chrome.windows.getLastFocused({ windowTypes: ["normal"] });
    const flowTabs = (await chrome.tabs.query({ url: ["https://flow.google.com/*", "https://labs.google/*"] })).filter((x) => FLOW_URL.test(x.url || ""));
    const tab = flowTabs.find((x) => x.windowId === win.id) || flowTabs[0];
    if (tab) {
      await chrome.tabs.update(tab.id, { active: true });
      if (tab.windowId !== win.id) await chrome.windows.update(tab.windowId, { focused: true });
    } else {
      const [cur] = await chrome.tabs.query({ active: true, windowId: win.id });
      const empty = cur && /^(chrome:\/\/(newtab|new-tab-page)|about:blank|edge:\/\/newtab)/.test(cur.url || cur.pendingUrl || "");
      if (empty) await chrome.tabs.update(cur.id, { url: FLOW_HOME });
      else await chrome.tabs.create({ url: FLOW_HOME, windowId: win.id, active: true });
    }
  } catch { await chrome.tabs.create({ url: FLOW_HOME }); }
  setTimeout(checkPage, 1200);
  setTimeout(checkPage, 3500);
});

async function activeFlowTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab && FLOW_URL.test(tab.url || "") ? tab : null;
}
async function send(tabId, msg) {
  try {
    const r = await chrome.tabs.sendMessage(tabId, msg);
    if (r !== undefined) return r;
  } catch { /* not injected yet */ }
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
  return chrome.tabs.sendMessage(tabId, msg);
}
async function checkPage() {
  if (state.running) return null;
  const tab = await activeFlowTab();
  if (!tab) {
    if (!state.finished) {
      const [cur] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (/^https:\/\/flow\.google\.com\/about/.test(cur?.url || "")) setBanner(t("bSignIn"), "info");
      else setBanner(t("bNotFlow"), "bad", true);
    }
    return null;
  }
  try {
    const r = await send(tab.id, { type: "PING" });
    if (r?.agent === "on" && $("agentCheck").checked) setBanner(t("bAgent"), "bad");
    else if (state.finished) { /* keep the "done" banner */ }
    else if (r?.hasInput) setBanner(t("bReady"), "ok");
    else setBanner(t("bProject"), "info");
  } catch { setBanner(t("bReload"), "info"); }
  return tab;
}
chrome.tabs.onActivated.addListener(() => { state.finished = false; checkPage(); });
chrome.tabs.onUpdated.addListener((_id, info) => info.status === "complete" && checkPage());
setInterval(() => !state.running && checkPage(), 4000);

// ================= prompts =================
// ================= understanding the pasted prompts =================
// Supports three ways of writing:
//  1) one prompt per line
//  2) blocks separated by an empty line  → each block is ONE prompt
//  3) scene titles ("SCENE 1 – 3 AM (00:00–00:03)") followed by description
//     lines → title + description are ONE prompt
// Titles are used for the list and the filename; by default only the
// description is sent to Flow (⚙ → "Send scene titles to Flow" to include them).
const HEADER_RE = /^\s*(?:#+\s*|\*\*)?(?:scene|shot|clip|part|frame|segment|sequence|सीन|दृश्य|escena|cena|scène|adegan)\s*[#]?\d+\b.*$|^\s*[\[(]?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[-–—~to]+\s*\d{1,2}:\d{2}(?::\d{2})?)?[\])]?\s*[:.\-–—]?\s*$/i;
const TIME_RE = /(\d{1,2}):(\d{2})(?::(\d{2}))?/;

function parsePrompts(text) {
  const raw = text.replace(/\r/g, "");
  let blocks = [];
  if (/\n[ \t]*\n/.test(raw.trim())) {
    blocks = raw.split(/\n[ \t]*\n/).map((b) => b.split("\n").map((s) => s.trim()).filter(Boolean)).filter((b) => b.length);
  } else {
    let cur = null;
    for (const l of raw.split("\n").map((s) => s.trim()).filter(Boolean)) {
      if (HEADER_RE.test(l)) { if (cur) blocks.push(cur); cur = [l]; }
      else if (cur && HEADER_RE.test(cur[0])) cur.push(l);
      else { if (cur) blocks.push(cur); cur = null; blocks.push([l]); }
    }
    if (cur) blocks.push(cur);
  }
  const style = ($("styleText").value || "").trim();
  const withTitles = $("sendTitles").checked;
  return blocks.map((b) => {
    const title = b.length > 1 && HEADER_RE.test(b[0]) ? b[0] : "";
    const body = (title ? b.slice(1) : b).join(" ").replace(/\s+/g, " ").trim();
    const LEAD_TIME = /^\s*[\[(]?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[-–—~to]+\s*\d{1,2}:\d{2}(?::\d{2})?)?[\])]?\s*[-–—:.]?\s*/i;
    const cleanBody = body.replace(LEAD_TIME, "");          // "[00:00] a cat" → "a cat" (time stays in the filename)
    const core = title && withTitles ? `${title}. ${cleanBody}` : cleanBody || title;
    const tm = (title || b[0]).match(TIME_RE);
    const TIMES = /[\[(]?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[-–—~to]+\s*\d{1,2}:\d{2}(?::\d{2})?)?[\])]?/g;
    const titleName = title.replace(TIMES, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    return {
      prompt: style ? `${style.replace(/[,.\s]+$/, "")}. ${core}` : core,   // what is typed into Flow
      label: title ? `${title} — ${cleanBody}` : body,                            // what you see in the list
      title,
      time: tm ? `[${tm[1].padStart(2, "0")}-${tm[2]}${tm[3] ? "-" + tm[3] : ""}]` : "",
      name: titleName || cleanBody.replace(TIMES, " "),
    };
  });
}
const getPrompts = () => parsePrompts($("prompts").value);
function updateCount() { $("count").textContent = t("count", { n: getPrompts().length }); }
$("prompts").addEventListener("input", () => { updateCount(); saveSettings(); });

function parseCsvFirstColumn(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let cell = "";
    if (line.startsWith('"')) {
      for (let i = 1; i < line.length; i++) {
        if (line[i] === '"' && line[i + 1] === '"') { cell += '"'; i++; }
        else if (line[i] === '"') break;
        else cell += line[i];
      }
    } else cell = line.split(",")[0];
    if (cell.trim()) out.push(cell.trim());
  }
  if (out.length && /^prompts?$/i.test(out[0])) out.shift();
  return out;
}
$("importBtn").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const text = await f.text();
  const lines = /\.csv$/i.test(f.name) ? parseCsvFirstColumn(text) : text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const existing = $("prompts").value.trim();
  $("prompts").value = (existing ? existing + "\n" : "") + lines.join("\n");
  e.target.value = "";
  updateCount(); saveSettings();
});
$("clearBtn").addEventListener("click", () => { $("prompts").value = ""; updateCount(); saveSettings(); });

const safeFolder = (s) => s.split(/[\\/]+/).map((p) => p.replace(/[<>:"|?*\x00-\x1f]/g, "").replace(/^\.+$/, "").trim()).filter(Boolean).join("/") || "FlowImages";
// ================= save location (Downloads or any folder you choose) =================
// Chrome's downloads API can only write inside Downloads. For any other folder
// (Desktop, Documents, a USB drive…) we use the File System Access folder picker:
// you pick the folder once, and files are written straight into it.
const IDB = { db: null,
  open() { return this.db || (this.db = new Promise((res, rej) => { const r = indexedDB.open("fpq", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); },
  async get(k) { const db = await this.open(); return new Promise((res) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); },
  async set(k, v) { const db = await this.open(); return new Promise((res) => { const tx = db.transaction("kv", "readwrite"); v === undefined ? tx.objectStore("kv").delete(k) : tx.objectStore("kv").put(v, k); tx.oncomplete = () => res(); tx.onerror = () => res(); }); },
};
let dirHandle = null;          // the chosen folder (null = Downloads)

function renderLocation() {
  const sel = $("location");
  sel.innerHTML = "";
  sel.add(new Option(t("locDownloads"), "downloads"));
  if (dirHandle) sel.add(new Option("📁 " + dirHandle.name, "custom"));
  sel.add(new Option(t("locPick"), "pick"));
  sel.value = dirHandle ? "custom" : "downloads";
  updateFolderHint();
}
function whereText() {
  const sub = safeFolder($("folder").value);
  return (dirHandle ? dirHandle.name : t("locDownloads").replace(/^\S+\s/, "")) + " → " + sub;
}
function updateFolderHint() { const h = t("locHint", { where: whereText() }); $("folder").title = h; $("location").title = h; }

$("location").addEventListener("change", async (e) => {
  const v = e.target.value;
  if (v === "downloads") { dirHandle = null; await IDB.set("dir", undefined); }
  else if (v === "pick") {
    try {
      const h = await window.showDirectoryPicker({ id: "fpq-save", mode: "readwrite", startIn: "desktop" });
      if ((await h.requestPermission({ mode: "readwrite" })) === "granted") { dirHandle = h; await IDB.set("dir", h); }
    } catch (err) { if (err?.name !== "AbortError") setBanner(t("pickFailed"), "bad"); }
  }
  renderLocation();
});

async function ensureDirAccess() {
  if (!dirHandle) return true;
  try {
    if ((await dirHandle.queryPermission({ mode: "readwrite" })) === "granted") return true;
    return (await dirHandle.requestPermission({ mode: "readwrite" })) === "granted";
  } catch { return false; }
}

// Writes one file into chosen-folder/sub/name, never overwriting ("name (1).png").
async function writeToFolder(url, sub, name) {
  let dir = dirHandle;
  for (const part of sub.split("/").filter(Boolean)) dir = await dir.getDirectoryHandle(part, { create: true });
  const resp = await fetch(url, { credentials: "include" });
  if (!resp.ok) throw new Error("fetch " + resp.status);
  const blob = await resp.blob();
  const dot = name.lastIndexOf("."), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
  let final = name;
  for (let n = 1; n < 1000; n++) {
    try { await dir.getFileHandle(final); final = `${base} (${n})${ext}`; } catch { break; }
  }
  const fh = await dir.getFileHandle(final, { create: true });
  const w = await fh.createWritable();
  await w.write(blob); await w.close();
  return final;
}

// Saves a result: chosen folder if set, otherwise (or if that fails) Downloads.
async function saveFile(url, sub, name) {
  if (dirHandle) { try { return await writeToFolder(url, sub, name); } catch (e) { console.warn("folder save failed, using Downloads", e); } }
  return (await download(url, `${sub}/${name}`)) ? name : null;
}

// ================= fix-detection tools =================
function renderTaught() {
  $("taughtInput").textContent = selectors.input ? `✅ ${selectors.inputLabel || ""}` : t("auto");
  $("taughtButton").textContent = selectors.button ? `✅ ${selectors.buttonLabel || ""}` : t("auto");
}
async function teach(target) {
  const tab = await activeFlowTab();
  if (!tab) return ($("testResult").textContent = t("needFlow"));
  $(target === "input" ? "taughtInput" : "taughtButton").textContent = t("pickHint");
  const r = await send(tab.id, { type: "PICK", target });
  if (r?.ok) {
    selectors[target] = r.selector;
    selectors[target + "Label"] = r.label;
    await chrome.storage.local.set({ selectors });
    $("testResult").textContent = "";
  } else if (r?.error === "notEditable") $("testResult").textContent = t("notEditable");
  renderTaught();
}
$("teachInput").addEventListener("click", () => teach("input"));
$("teachButton").addEventListener("click", () => teach("button"));
$("resetBtn").addEventListener("click", async () => {
  selectors = { input: null, button: null };
  await chrome.storage.local.set({ selectors });
  renderTaught(); $("testResult").textContent = "";
});
$("testBtn").addEventListener("click", async () => {
  const tab = await activeFlowTab();
  if (!tab) return ($("testResult").textContent = t("needFlow"));
  const r = await send(tab.id, { type: "TEST" });
  $("testResult").textContent = t("testResult", { i: t(r?.input ? "yes" : "no"), b: t(r?.button ? "yes" : "no") });
});
$("diagBtn").addEventListener("click", async () => {
  const tab = await activeFlowTab();
  if (!tab) return ($("testResult").textContent = t("needFlow"));
  const text = JSON.stringify(await send(tab.id, { type: "DIAGNOSE" }), null, 1);
  try { await navigator.clipboard.writeText(text); $("testResult").textContent = t("copied"); }
  catch { $("testResult").textContent = text; }
});

// ================= rendering =================
function statusText(it) {
  switch (it.status) {
    case "running": return t(it.attempt > 1 ? "st_retry" : "st_running");
    case "waiting": return t("st_waiting", { s: it.wait });
    case "done": return t("st_done", { n: it.files.length }) + (it.chars?.length ? "  " + t("st_chars", { list: it.chars.join(", ") }) : "");
    case "error": return `${t("st_error")}: ${t(it.error)}`;
    default: return t("st_pending");
  }
}
function render() {
  const q = $("queue");
  q.innerHTML = "";
  for (const it of state.items) {
    const li = document.createElement("li");
    li.className = it.status;
    const tx = document.createElement("span"); tx.className = "text"; tx.textContent = it.label || it.prompt; tx.title = "→ Flow: " + it.prompt;
    const st = document.createElement("span"); st.className = "st"; st.textContent = statusText(it);
    li.append(tx, st); q.append(li); it.__li = li;
  }
  const n = state.items.length;
  const done = state.items.filter((i) => i.status === "done").length;
  const finished = state.items.filter((i) => i.status === "done" || i.status === "error").length;
  const showList = n > 0 && (state.running || !state.editing);
  $("prompts").classList.toggle("hidden", showList);
  $("queue").classList.toggle("hidden", !showList);
  $("editBtn").classList.toggle("hidden", !showList || state.running);
  $("clearBtn").classList.toggle("hidden", showList);
  $("importBtn").classList.toggle("hidden", showList);
  $("progressBox").classList.toggle("hidden", !n || state.editing && !state.running);
  $("bigCount").textContent = t("bigCount", { d: done, n });
  $("bar").style.width = n ? `${(finished / n) * 100}%` : "0";
  $("bar").classList.toggle("running", state.running && !state.paused);
  $("start").classList.toggle("hidden", state.running);
  $("pause").classList.toggle("hidden", !state.running);
  $("pause").textContent = state.paused ? `▶ ${t("resume")}` : `⏸ ${t("pause")}`;
  $("stop").disabled = !state.running;
  $("prompts").disabled = $("importBtn").disabled = $("clearBtn").disabled = state.running;
  $("exportBtn").disabled = state.running || !finished;
  $("charConsistency").disabled = state.running;
  const running = state.items.find((i) => i.status === "running");
  if (running && showList) running.__li?.scrollIntoView({ block: "nearest" });
}
const setSummary = (s) => ($("summary").textContent = s);

// ================= trusted input via chrome.debugger =================
const dbg = {
  tabId: null, attached: false,
  async attach(tabId) {
    if (this.attached && this.tabId === tabId) return true;
    try { await chrome.debugger.attach({ tabId }, "1.3"); }
    catch (e) { if (!/already attached/i.test(e.message || "")) return false; }
    this.tabId = tabId; this.attached = true;
    this.cmd("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
    this.cmd("Page.setWebLifecycleState", { state: "active" }).catch(() => {});
    return true;
  },
  async detach() {
    if (!this.attached) return;
    this.attached = false;
    try { await chrome.debugger.detach({ tabId: this.tabId }); } catch {}
  },
  cmd(method, params) { return chrome.debugger.sendCommand({ tabId: this.tabId }, method, params); },
  async click({ x, y }) {
    await this.cmd("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await this.cmd("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
    await sleep(40);
    await this.cmd("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
  },
  insertText(text) { return this.cmd("Input.insertText", { text }); },
  async escape() {
    const base = { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 };
    await this.cmd("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
    await this.cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  },
  async enter(modifiers = 0) {
    const base = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, modifiers };
    await this.cmd("Input.dispatchKeyEvent", modifiers ? { type: "rawKeyDown", ...base } : { type: "keyDown", text: "\r", unmodifiedText: "\r", ...base });
    await this.cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  },
};
chrome.debugger.onDetach.addListener((src) => { if (src.tabId === dbg.tabId) dbg.attached = false; });

// ================= helpers =================
const pad = (n, w) => String(n).padStart(w, "0");
// "[00:03] A cat…" → { time: "[00-03]", rest: "A cat…" }
function splitTime(prompt) {
  const m = prompt.match(/^\s*\[(\d{1,2}(?::\d{2}){1,2}(?:\.\d+)?)\]\s*/);
  return m ? { time: `[${m[1].replace(/[:.]/g, "-")}]`, rest: prompt.slice(m[0].length) } : { time: "", rest: prompt };
}
function fileName(it, index, width, j, total, ext, serial) {
  const parts = [serial ? pad(index + 1, width) : "", it.time, slug(it.name)].filter(Boolean);
  return parts.join("_") + (total > 1 ? `_${j + 1}` : "") + "." + ext;
}
const slug = (s) => s.normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "").slice(0, 50) || "file";
function extFor(url, m) {
  const x = url.match(/^data:(?:image|video)\/([\w+.-]+)/) || url.match(/\.(png|jpe?g|webp|gif|mp4|webm|mov)(?:[?#]|$)/i);
  return x ? x[1].toLowerCase().replace("jpeg", "jpg").replace("quicktime", "mov") : m === "video" ? "mp4" : "png";
}
function download(url, filename) {
  return new Promise((res) => chrome.downloads.download({ url, filename, conflictAction: "uniquify", saveAs: false }, (id) => res(chrome.runtime.lastError ? null : id)));
}
async function waitWhilePaused() { while (state.paused && !state.stopped) await sleep(300); }
function checkStop() { if (state.stopped) throw new Error("ERR_CANCELLED"); }

// ================= one prompt =================
// Input strategy: first try normal page events (no Chrome bar). If Flow ignores
// them, switch to real (trusted) input for the rest of the run.
async function realOn(tabId) {
  if (dbg.attached) return true;
  if (await dbg.attach(tabId)) { state.useReal = true; return true; }
  return false;
}
async function clickPoint(ask, point) {
  if (state.useReal && dbg.attached) { try { await dbg.click(point); return; } catch {} }
  await ask({ type: "CLICK_AT", point });
}
async function typeReal(ask, prep, prompt) {
  await dbg.click(prep.point); await sleep(250);
  await ask({ type: "SELECT_ALL" });
  await dbg.insertText(prompt); await sleep(600);
  return (await ask({ type: "CHECK_TYPED", prompt }))?.ok;
}

const nameRe = (name) => new RegExp(`(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu");
const UI_WORDS = /^(close|cancel|done|upload|add|search|back|next|all|images?|videos?|recent|library|characters?|scenes?|media|ok|apply|select|insert|confirm|more|filter|sort|new|create)$/i;
const cleanName = (n) => n.replace(/\.(png|jpe?g|webp|gif|mp4|mov)$/i, "").replace(/\s+(image|character|asset)$/i, "").trim();

// Opens Flow's "+" menu and clicks every asset whose name appears in the prompt.
// Returns { names: [...seen], added: [...], error? }. Never throws for normal misses.
async function waitOverlay(ask, ms = 1500) {
  for (let t = 0; t < ms; t += 150) { if ((await ask({ type: "OVERLAY_OPEN" }))?.ok) return true; await sleep(150); }
  return false;
}
async function closeOverlay(ask) {
  for (let i = 0; i < 2 && (await ask({ type: "OVERLAY_OPEN" }))?.ok; i++) {
    if (state.useReal && dbg.attached) await dbg.escape().catch(() => ask({ type: "ESC_DOM" }));
    else await ask({ type: "ESC_DOM" });
    await sleep(400);
  }
}
async function attachCharacters(ask, prompt, listOnly = false) {
  await closeOverlay(ask);   // start clean, so we can tell if our click opened the menu
  const open = await ask({ type: "ASSET_OPEN" });
  if (!open?.ok) return { names: [], added: [], error: "charsNoAdd" };
  await clickPoint(ask, open.point);
  // Flow ignored a normal click → use a real click instead.
  if (!(await waitOverlay(ask)) && !state.useReal && (await realOn(state.tabId))) {
    await clickPoint(ask, open.point); await waitOverlay(ask);
  }
  await sleep(350);
  let scan = await ask({ type: "ASSET_SCAN" });
  const usable = (items) => (items || []).filter((x) => { const n = cleanName(x.name); return n.length >= 2 && !UI_WORDS.test(n); });
  const matching = (items) => usable(items).filter((x) => prompt && nameRe(cleanName(x.name)).test(prompt));

  // If the first menu only shows sections (e.g. "Characters", "Library"), open the best section.
  if (!matching(scan.items).length && !usable(scan.items).some((x) => x.image)) {
    const section = (scan.items || []).find((x) => /character/i.test(x.name)) || (scan.items || []).find((x) => /librar|asset|ingredient|media|project/i.test(x.name));
    if (section) { await clickPoint(ask, section.point); await sleep(800); scan = await ask({ type: "ASSET_SCAN" }); }
  }
  const names = [...new Set(usable(scan.items).filter((x) => x.image).map((x) => cleanName(x.name)))];
  const added = [];
  if (!listOnly) {
    const done = new Set();
    for (const m of matching(scan.items)) {
      const n = cleanName(m.name).toLowerCase();
      if (done.has(n)) continue;
      done.add(n);
      await clickPoint(ask, m.point); await sleep(300);
      added.push(cleanName(m.name));
    }
  }
  // Close the menu: a confirm button if there is one, otherwise Escape.
  const conf = added.length ? await ask({ type: "ASSET_CONFIRM" }) : null;
  if (conf?.ok) await clickPoint(ask, conf.point);
  await sleep(400);
  await closeOverlay(ask);
  return { names, added };
}

async function runOne(it, cfg) {
  const tabId = state.tabId;
  const ask = (msg) => send(tabId, msg).catch(() => ({ ok: false, error: "ERR_TAB" }));

  // 0) character consistency (before typing, so the prompt box stays as typed)
  // Only opens Flow's "+" menu when the prompt names a known character.
  if (cfg.chars) {
    const known = state.charNames;
    const mentions = !known || known.some((n) => nameRe(n).test(it.label || it.prompt));
    if (mentions) {
      const r = await attachCharacters(ask, it.prompt);
      it.chars = r.added;
      if (r.names.length) state.charNames = r.names;
      else if (++state.charMisses >= 2) state.charNames = [];
    }
    checkStop();
  }

  // 1) remember what's on the page and find the prompt box
  const prep = await ask({ type: "PREPARE", prompt: it.prompt, mode: cfg.mode, checkAgent: cfg.agentCheck });
  if (!prep?.ok) throw new Error(prep?.error || "ERR_TAB");
  checkStop();

  // 2) type
  let typed = false;
  if (state.useReal && (await realOn(tabId))) typed = await typeReal(ask, prep, it.prompt).catch(() => false);
  if (!typed) {
    await ask({ type: "TYPE_DOM", prompt: it.prompt }); await sleep(600);
    typed = (await ask({ type: "CHECK_TYPED", prompt: it.prompt }))?.ok;
  }
  if (!typed && !state.useReal && (await realOn(tabId))) typed = await typeReal(ask, prep, it.prompt).catch(() => false);
  if (!typed) throw new Error("ERR_TYPE");
  checkStop();

  // 3) send
  const startedWithin = async (secs) => {
    for (let i = 0; i < secs * 2; i++) {
      checkStop();
      await sleep(500);
      if ((await ask({ type: "STARTED" }))?.started) return true;
    }
    return false;
  };
  const getButton = async () => {
    let b = null;
    for (let i = 0; i < 15; i++) { b = await ask({ type: "BUTTON" }); if (b?.ok && b.enabled) break; await sleep(200); }
    return b;
  };
  const sendReal = async () => {
    const b = await getButton();
    if (b?.ok && b.enabled) { await dbg.click(b.point).catch(() => {}); if (await startedWithin(6)) return true; }
    await ask({ type: "FOCUS" }); await dbg.enter().catch(() => {});
    if (await startedWithin(6)) return true;
    await ask({ type: "FOCUS" }); await dbg.enter(IS_MAC ? 4 : 2).catch(() => {});
    return startedWithin(6);
  };

  let started = false;
  if (state.useReal && dbg.attached) started = await sendReal();
  else {
    const b = await getButton();
    if (b?.ok && b.enabled) { await ask({ type: "CLICK_DOM" }); started = await startedWithin(5); }
    if (!started) { await ask({ type: "ENTER_DOM" }); started = await startedWithin(4); }
    // Flow ignored normal events → switch to real input, retype and send.
    if (!started && (await realOn(tabId))) {
      const prep2 = await ask({ type: "PREPARE", prompt: it.prompt, mode: cfg.mode, checkAgent: false });
      if (prep2?.ok && (await typeReal(ask, prep2, it.prompt).catch(() => false))) started = await sendReal();
    }
  }
  if (!started) throw new Error("ERR_NOT_SUBMITTED");
  setBanner(t("bRunning"), "info");

  // 4) wait for the finished images/videos
  // Ready = the new image/video is there and hasn't changed for a moment.
  // Normally that's 1.2 s after the progress indicator disappears; if some other
  // indicator stays on screen, we still take it after 8 s of no change.
  const t0 = Date.now();
  let lastKey = "", changed = Date.now(), lastFresh = [];
  const collect = async (urls) => {
    const c = await ask({ type: "COLLECT", urls });
    if (!c?.ok) throw new Error(c?.error || "ERR_TAB");
    return c.media;
  };
  while (Date.now() - t0 < cfg.timeoutMs) {
    checkStop();
    const r = await ask({ type: "RESULT_CHECK" });
    if (!r?.ok) throw new Error(r?.error || "ERR_TAB");
    const key = r.fresh.join("|");
    if (key !== lastKey) { lastKey = key; changed = Date.now(); }
    lastFresh = r.fresh;
    const still = Date.now() - changed;
    if (r.fresh.length && ((!r.busy && still >= 1200) || still >= 8000)) return collect(r.fresh);
    await sleep(500);
  }
  // Time's up — but if something new did appear, save it instead of failing.
  if (lastFresh.length) return collect(lastFresh);
  throw new Error("ERR_TIMEOUT");
}

// Keep the Flow tab working in the background: tell Flow it's visible,
// and stop Chrome from unloading ("discarding") the tab during a run.
async function keepAwake(tabId, on) {
  try { await chrome.tabs.update(tabId, { autoDiscardable: !on }); } catch {}
  if (on) { try { await chrome.scripting.executeScript({ target: { tabId }, files: ["keepawake.js"], world: "MAIN" }); } catch {} }
  try { await send(tabId, { type: "AWAKE", on }); } catch {}
}

// ================= queue runner =================
async function start() {
  if (!(await ensureDirAccess())) { setBanner(t("needAccess"), "info"); return; }
  const prompts = getPrompts();
  if (!prompts.length) { setBanner(t("needPrompt"), "info"); return; }
  const tab = await activeFlowTab();
  if (!tab) { setBanner(t("bNotFlow"), "bad", true); return; }

  saveSettings();
  const cfg = {
    mode,
    folder: safeFolder($("folder").value),
    timeoutMs: Math.max(30, +$("timeout").value || (mode === "video" ? 600 : 180)) * 1000,
    minDelay: Math.max(0, +$("minDelay").value || 0),
    maxDelay: Math.max(0, +$("maxDelay").value || 0),
    serial: $("serial").checked,
    autoDownload: $("autoDownload").checked,
    agentCheck: $("agentCheck").checked,
    retry: $("retry").checked,
    chars: $("charConsistency").checked,
  };
  if (cfg.maxDelay < cfg.minDelay) cfg.maxDelay = cfg.minDelay;
  const width = Math.max(3, String(prompts.length).length);

  state = { running: true, paused: false, stopped: false, finished: false, editing: false, tabId: tab.id, useReal: $("realAlways").checked,
    items: prompts.map((p) => ({ ...p, status: "pending", files: [], error: "", chars: [] })) };
  state.charNames = null; state.charMisses = 0;
  setBanner(t("bRunning"), "info");
  render();
  await keepAwake(tab.id, true);
  if (state.useReal) await realOn(tab.id);

  let ok = 0, fail = 0;
  for (let i = 0; i < state.items.length && !state.stopped; i++) {
    await waitWhilePaused();
    if (state.stopped) break;
    const it = state.items[i];
    it.started = new Date().toISOString();
    const attempts = cfg.retry ? 2 : 1;

    for (let a = 1; a <= attempts && !state.stopped; a++) {
      it.status = "running"; it.attempt = a; render();
      setSummary(t("making", { i: i + 1 }));
      try {
        const media = await runOne(it, cfg);
        it.files = [];
        if (cfg.autoDownload) {
          for (let k = 0; k < media.length; k++) {
            const name = fileName(it, i, width, k, media.length, extFor(media[k], cfg.mode), cfg.serial);
            const saved = await saveFile(media[k], cfg.folder, name);
            if (saved) it.files.push(saved);
          }
        } else it.files = media.map((_, k) => `#${k + 1}`);
        it.status = "done"; it.error = ""; ok++;
        break;
      } catch (e) {
        it.status = "error"; it.error = e.message;
        if (e.message === "ERR_AGENT") { state.stopped = true; setBanner(t("bAgent"), "bad"); }
        const retryable = e.message === "ERR_TYPE" || e.message === "ERR_NOT_SUBMITTED";
        if (!retryable || a === attempts || state.stopped) { if (e.message !== "ERR_CANCELLED") fail++; break; }
        await sleep(2000);
      }
    }
    render();

    const next = state.items[i + 1];
    if (next && !state.stopped) {
      const wait = Math.round(cfg.minDelay + Math.random() * (cfg.maxDelay - cfg.minDelay));
      next.status = "waiting";
      for (let s = wait; s > 0 && !state.stopped; s--) {
        await waitWhilePaused();
        next.wait = s; render();
        setSummary(t("nextIn", { s }));
        await sleep(1000);
      }
      if (next.status === "waiting") next.status = "pending";
    }
  }

  await dbg.detach();
  await keepAwake(state.tabId, false);
  const wasStopped = state.stopped;
  state.running = false; state.finished = true;
  state.items.forEach((it) => { if (it.status === "running" || it.status === "waiting") it.status = "pending"; });
  render();
  if (wasStopped) { if (!state.items.some((x) => x.error === "ERR_AGENT")) setBanner(t("bStopped"), "info"); setSummary(t("stoppedLine", { ok, fail })); }
  else if (ok === 0 && fail > 0) { setBanner(t("bFailed"), "bad"); setSummary(t("finished", { ok, fail, where: whereText() })); }
  else { setBanner(fail ? t("bPartly") : t("bDone"), fail ? "info" : "ok"); setSummary(t("finished", { ok, fail, where: whereText() })); }
}

$("testChars").addEventListener("click", async () => {
  const tab = await activeFlowTab();
  if (!tab) return ($("charResult").textContent = t("needFlow"));
  state.tabId = tab.id;
  const ask = (msg) => send(tab.id, msg).catch(() => ({ ok: false }));
  $("charResult").textContent = "…";
  const r = await attachCharacters(ask, "", true);
  if (!state.running) { await dbg.detach(); state.useReal = false; }
  $("charResult").textContent = r.error ? t(r.error) : r.names.length ? t("charsFound", { list: r.names.join(", ") }) : t("charsNone");
});

function exportLog() {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["#", "prompt", "status", "files", "problem", "started"]]
    .concat(state.items.map((it, i) => [i + 1, it.label || it.prompt, it.status, it.files.join(" | "), it.error ? t(it.error) : "", it.started || ""]));
  const csv = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  saveFile(url, safeFolder($("folder").value), `report_${stamp}.csv`).then(() => setTimeout(() => URL.revokeObjectURL(url), 10000));
}

$("start").addEventListener("click", () => { if (!state.running) start(); });
$("pause").addEventListener("click", () => { state.paused = !state.paused; render(); });
$("stop").addEventListener("click", async () => {
  state.stopped = true; state.paused = false;
  setSummary(t("stopping"));
  if (state.tabId) send(state.tabId, { type: "CANCEL" }).catch(() => {});
});
$("exportBtn").addEventListener("click", exportLog);

// ================= boot =================
loadSettings().then(async () => {
  try { dirHandle = (await IDB.get("dir")) || null; } catch { dirHandle = null; }
  $("ver").textContent = "v" + chrome.runtime.getManifest().version;
  initLang();
  setMode(mode);
  refreshAll();
});
