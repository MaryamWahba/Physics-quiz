/* TA admin page */
(function () {
  const C = window.SSQ_CONFIG, SSQ = window.SSQ;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // live: the quiz time comes only from the database (Quiz settings); config.js times are for the local demo
  let closes = !SSQ.liveConfigured && C.CLOSES_AT ? Date.parse(C.CLOSES_AT) : null, opens = !SSQ.liveConfigured && C.OPENS_AT ? Date.parse(C.OPENS_AT) : null, LIVE_SALT = null;
  const UPM = C.UPLOAD_MIN * 60000;
  const cairo = (ms) => ms ? new Date(ms).toLocaleString("en-GB", { timeZone: "Africa/Cairo", hour12: false, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";
  const LIVE = SSQ.getBackend("live"), LOCAL = SSQ.getBackend("test");
  let B = LIVE, ROWS = [], sortKey = "name", sortDir = 1, log = (m) => { const l = $("t-log"); l.textContent += "\n" + m; l.scrollTop = 1e9; };

  $("ad-sub").textContent = C.CHAPTERS;
  $("ad-banner").innerHTML = SSQ.liveConfigured ? "" : `<div class="banner demo"><b>Demo mode</b> — Firebase is not configured, so “Live” here means this browser's local demo store.</div>`;
  $("lg-live").classList.toggle("hidden", !SSQ.liveConfigured);

  /* ---------- default questions (encrypted; the passphrase unlocks them) ---------- */
  let BANK = null, QSET = [], ANSWERS = {}, QSOURCE = "", PASS = "";
  async function unlockKey(pass) {
    const j = await (await fetch("js/bank.enc.json", { cache: "no-store" })).json();
    const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const mat = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(j.salt), iterations: j.iter, hash: "SHA-256" }, mat, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(j.iv) }, key, b64(j.ct));
    BANK = JSON.parse(new TextDecoder().decode(pt));
    if (!BANK.questions) throw new Error("bad key file");
  }
  /* The passphrase is asked only when it is really needed: to load the default questions (nothing saved yet, or
     "Load default questions") and to lock the emergency backup key. Signing in needs only the TA email + password. */
  async function ensureBank() {
    if (BANK) return true;
    for (let tries = 0; tries < 5; tries++) {
      const p = window.prompt(tries ? "Wrong passphrase. Try again — answer-key passphrase:" : "Answer-key passphrase (needed for the default questions and the backup key):");
      if (p === null) return false;
      try { await unlockKey(p.trim()); PASS = p.trim(); return true; } catch (e) {}
    }
    return false;
  }
  SSQ.adminEnsureBank = ensureBank;
  /* the question set in use: the saved one (database / local demo store), else the defaults (not saved yet) */
  async function loadQuestions() {
    let qs = null, ans = null;
    try { const r = await LIVE.getDoc("config", "secret"); if (r.ok && r.doc.questions && r.doc.questions.length) qs = r.doc.questions; } catch (e) {}
    try { const r = await LIVE.getDoc("config", "answers"); if (r.ok && r.doc.answers) ans = r.doc.answers; } catch (e) {}
    if (qs && ans) { QSET = qs; ANSWERS = ans; QSOURCE = "saved"; }
    else if (await ensureBank()) { QSET = JSON.parse(JSON.stringify(BANK.questions)); ANSWERS = JSON.parse(JSON.stringify(BANK.answers)); QSOURCE = "defaults"; }
    else { QSET = []; ANSWERS = {}; QSOURCE = "none"; }
  }
  SSQ.adminState = () => ({ QSET, ANSWERS, QSOURCE, BANK, LIVE, opens, closes, rows: ROWS, salt: saltFor() });
  SSQ.adminSetQuestions = (qs, ans, src) => { QSET = qs; ANSWERS = ans; QSOURCE = src || QSOURCE; paintSettings(); };
  SSQ.adminReload = () => loadData().catch((e) => ($("load-info").textContent = "Load failed: " + e.message));
  $("lg-go").onclick = async () => {
    const err = $("lg-err"); err.classList.add("hidden"); $("lg-go").disabled = true;
    try {
      if (SSQ.liveConfigured) await LIVE.adminLogin($("lg-email").value.trim(), $("lg-pass").value);
      $("login").classList.add("hidden"); $("app").classList.remove("hidden"); init();
    } catch (e) { err.textContent = String(e.message || e).replace("INVALID_LOGIN_CREDENTIALS", "Wrong email or password").replace("INVALID_PASSWORD", "Wrong password"); err.classList.remove("hidden"); }
    $("lg-go").disabled = false;
  };
  ["lg-email", "lg-pass"].forEach((id) => $(id).addEventListener("keydown", (e) => e.key === "Enter" && $("lg-go").click()));

  /* ---------- rendering helpers ---------- */
  function renderMixed(el, str) {
    const re = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g; let last = 0, m;
    while ((m = re.exec(str))) {
      if (m.index > last) el.appendChild(document.createTextNode(str.slice(last, m.index)));
      const sp = document.createElement(m[1] ? "div" : "span");
      try { katex.render(m[1] || m[2], sp, { displayMode: !!m[1], throwOnError: false }); } catch (e) { sp.textContent = m[0]; }
      el.appendChild(sp); last = re.lastIndex;
    }
    if (last < str.length) el.appendChild(document.createTextNode(str.slice(last)));
  }
  const fmtNum = (v) => (v == null || !isFinite(v) ? "—" : Math.abs(v) >= 1000 || (Math.abs(v) < 0.001 && v !== 0) ? v.toExponential(3) : String(+v.toFixed(4)));

  const saltFor = () => (B === LOCAL || !SSQ.liveConfigured ? C.SALT : LIVE_SALT);
  const pad = (n) => String(n).padStart(2, "0");
  /* "YYYY-MM-DDTHH:mm" typed as Cairo time -> ms (handles Egypt's summer time) */
  const cairoParts = (t) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  function cairoToMs(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v || ""); if (!m) return NaN;
    const guess = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
    const off = (t) => { const p = cairoParts(t); return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour % 24, +p.minute) - Math.floor(t / 60000) * 60000; };
    let t = guess - off(guess); t = guess - off(t); return t;
  }
  function msToCairoInput(ms) { const p = cairoParts(ms); return `${p.year}-${p.month}-${p.day}T${pad(+p.hour % 24)}:${p.minute}`; }
  async function loadLiveSettings() {
    if (!SSQ.liveConfigured) { paintSettings(); return; }
    try { const s = await SSQ.loadSchedule(LIVE, true); if (!s.missing) { opens = s.opens; closes = s.closes; } } catch (e) {}
    try { const r = await LIVE.getDoc("config", "secret"); LIVE_SALT = r.ok ? r.doc.salt : null; } catch (e) {}
    paintSettings();
  }
  const TOTAL_MIN_F = () => QSET.reduce((x, q) => x + (+q.minutes || 0), 0);
  let TOTAL_MIN = C.QUESTION_SEC.reduce((x, y) => x + y, 0) / 60;
  function paintSettings() {
    if (QSET.length) TOTAL_MIN = TOTAL_MIN_F();
    const st = $("s-status");
    if (!SSQ.liveConfigured) { st.innerHTML = `Firebase is not set up in config.js, so the times come from config.js (demo).`; $("s-save").disabled = $("s-now").disabled = $("s-closenow").disabled = true; return; }
    if (opens && closes) {
      if (!$("s-open").value) { $("s-open").value = msToCairoInput(opens); $("s-close").value = msToCairoInput(closes); }
      const span = (ms) => { const m = Math.round(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d} day${d > 1 ? "s" : ""} ${h} h` : h ? `${h} h ${m % 60} min` : `${m} min`; };
      const now = Date.now(), stt = now < opens ? `opens in ${span(opens - now)}` : now < closes ? `<b class="ok">open now</b>, closes in ${Math.ceil((closes - now) / 60000)} min` : "closed";
      st.innerHTML = `Saved: ${new Date(opens).toLocaleString("en-GB", { timeZone: "Africa/Cairo", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} → ${new Date(closes).toLocaleTimeString("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" })} Cairo · ${stt}${LIVE_SALT ? "" : " · <span class='bad'>secret missing: press Save</span>"}`;
    } else st.innerHTML = `<span class="bad">No quiz time saved yet.</span> Students see “The quiz time has not been set yet”.`;
    helpText();
  }
  function helpText() {
    const o = cairoToMs($("s-open").value), c = cairoToMs($("s-close").value);
    $("s-help").textContent = isFinite(o) && isFinite(c) ? (c <= o ? "The closing time must be after the opening time." : `The quiz lasts ${TOTAL_MIN} minutes per student. With these times, students who start after ${msToCairoInput(c - TOTAL_MIN * 60000).slice(11)} get less than the full ${TOTAL_MIN} minutes.`) : `The quiz lasts ${TOTAL_MIN} minutes per student. Leave about 5 minutes extra for late starters (for example 21:00 → 21:${pad(TOTAL_MIN + 5)}).`;
  }
  async function saveTimes(o, c) {
    const st = $("s-status");
    if (!(isFinite(o) && isFinite(c) && c > o)) { st.innerHTML = `<span class="bad">Enter an opening time and a later closing time.</span>`; return; }
    try {
      let salt = LIVE_SALT;
      if (!salt) { const r = await LIVE.getDoc("config", "secret"); salt = r.ok && r.doc.salt ? r.doc.salt : SSQ.randHex(16); }   // created once, never changed
      await LIVE.setDoc("config", "secret", { salt, opensAt: { __ts: o } }, { merge: true });          // keeps the questions
      await LIVE.setDoc("config", "schedule", { opensAt: { __ts: o }, closesAt: { __ts: c }, updatedBy: LIVE.adminEmail || "", updatedAt: { __ts: Date.now() },
        minutes: QSET.map((q) => +q.minutes), marks: SSQ.totalMarks(QSET) }, { merge: true });
      LIVE_SALT = salt; opens = o; closes = c; $("s-open").value = msToCairoInput(o); $("s-close").value = msToCairoInput(c);
      paintSettings(); st.innerHTML += ` · <span class="ok">✔ saved</span>`;
    } catch (e) { st.innerHTML = `<span class="bad">Not saved: ${esc(e.message)}</span> Check that your email is in the Firebase rules.`; }
  }

  /* ---------- free-plan friendly loading ----------
     Firebase's free plan allows 50,000 document reads per day for ALL TAs together.
     Each browser keeps its own copy (IndexedDB) and a refresh downloads only what is new since the last one. */
  const IDB = "ssq_admin_cache";
  function idb() { return new Promise((res, rej) => { try { const o = indexedDB.open(IDB, 1); o.onupgradeneeded = () => o.result.createObjectStore("kv"); o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error); } catch (e) { rej(e); } }); }
  async function cacheGet(k) { try { const db = await idb(); return await new Promise((res) => { const r = db.transaction("kv").objectStore("kv").get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } }
  async function cachePut(k, v) { try { const db = await idb(); await new Promise((res) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = res; t.onerror = res; }); } catch (e) {} }
  const cacheKey = () => "c_" + (B.projectId || B.mode);
  async function fetchAll(cols) {
    const out = {};
    if (B.mode !== "firebase") { for (const c of cols) out[c] = await B.listDocs(c); return out; }
    const cache = (await cacheGet(cacheKey())) || { cols: {}, last: {} };
    for (const c of cols) {
      const fresh = await B.queryNewer(c, cache.last[c] || 0);
      const m = cache.cols[c] || (cache.cols[c] = {});
      fresh.forEach((d) => { m[d.id] = d; if ((d.serverTime || 0) > (cache.last[c] || 0)) cache.last[c] = d.serverTime; });
      out[c] = Object.values(m);
    }
    await cachePut(cacheKey(), cache);
    return out;
  }
  async function forgetCached(col, id) { const cache = await cacheGet(cacheKey()); if (cache && cache.cols[col]) { delete cache.cols[col][id]; await cachePut(cacheKey(), cache); } }
  const quotaDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  function countReads(n) {
    const k = "ssq_reads_" + quotaDay(); let t = 0;
    try { t = (+localStorage.getItem(k) || 0) + n; localStorage.setItem(k, t); } catch (e) {}
    if (B.mode === "firebase") $("reads-info").textContent = `This refresh read ${n} documents. This browser today: ${t.toLocaleString()} of the 50,000 free reads shared by all TAs (the count restarts at 10:00 Cairo time).`;
    else $("reads-info").textContent = "";
  }

  /* ---------- load + join + grade ---------- */
  async function loadData() {
    $("load-info").textContent = "Loading…"; const t0 = performance.now();
    const withQ = $("chk-q").checked, r0 = B.reads || 0;
    const data = await fetchAll(["attempts", "submissions", "uploads"].concat(withQ ? ["qans"] : []));
    const att = data.attempts, sub = data.submissions, upl = data.uploads, qa = data.qans || [];
    countReads((B.reads || 0) - r0);
    const t1 = performance.now();
    const subs = new Map(sub.map((d) => [d.id, d])), ups = new Map(), qmap = new Map();
    upl.forEach((u) => { const k = u.sid || u.id.split("_")[0]; (ups.get(k) || ups.set(k, []).get(k)).push(u); });
    qa.forEach((x) => { const k = x.sid || x.id.split("_")[0]; (qmap.get(k) || qmap.set(k, []).get(k)).push(x); });
    const ids = new Set(att.map((a) => a.id)); sub.forEach((s) => ids.add(s.id));
    const attMap = new Map(att.map((a) => [a.id, a]));
    ROWS = [];
    ids.forEach((id) => {
      const a = attMap.get(id) || {}, s = subs.get(id), u = (ups.get(id) || []).sort((x, y) => (x.idx || 0) - (y.idx || 0));
      const qs = (qmap.get(id) || []).sort((x, y) => x.q - y.q);
      const src = s || a; const email = src.email || "";
      const r = { id, name: src.name || "?", email, section: src.section || "", ta: src.ta || "", code: src.code || "", test: src.test,
        startedAt: a.serverTime || a.startedClient, submittedAt: s && s.serverTime, hasSub: !!s, files: u, flags: [], sub: s, qans: qs };
      r.leaves = r.awaySec = r.pastes = r.copies = 0;
      if (s || qs.length) {
        let params; try { params = SSQ.makeParams(email, saltFor(), QSET); } catch (e) { params = null; }
        r.params = params;
        // answers locked on the server when each question closed are authoritative
        const merged = Object.assign({}, (s && s.answers) || {});
        let changed = false;
        qs.forEach((x) => Object.entries(x.answers || {}).forEach(([k, v]) => { if (s && String((s.answers || {})[k] || "") !== String(v || "")) changed = true; merged[k] = v; }));
        r.g = params ? SSQ.grade(params, merged, QSET, ANSWERS) : { total: 0, rows: [], perQ: {} }; r.auto = r.g.total;
        if (changed) r.flags.push(["answers edited after a question closed (locked answers used)", true]);
        // server-side time per question
        let prev = a.serverTime;
        r.qtimes = qs.map((x) => { const t = prev ? Math.round((x.serverTime - prev) / 1000) : null; prev = x.serverTime; return t; });
        qs.forEach((x, i) => { const lim = Math.round(((QSET[x.q - 1] || {}).minutes || 99) * 60); if (r.qtimes[i] != null && x.q === i + 1 && r.qtimes[i] > lim + 25) r.flags.push([`Q${x.q} took ${r.qtimes[i]}s (limit ${lim}s)`, true]); });
      }
      if (s) {
        const ev = s.ev || {}; r.leaves = ev.aways || 0; r.awaySec = Math.round((ev.awayMs || 0) / 1000); r.pastes = ev.paste || 0; r.copies = ev.copy || 0;
        const fe = Object.values(s.firstEdit || {}); r.spread = fe.length ? Math.max(...fe) - Math.min(...fe) : null;
        if (ev.locks) r.flags.push(["question closed for leaving ×" + ev.locks, true]);
        if (r.leaves >= 3 || r.awaySec >= 30) r.flags.push(["left page ×" + r.leaves + " (" + r.awaySec + "s)", r.leaves >= 5]);
        else if (r.leaves > 0) r.flags.push(["left page ×" + r.leaves + " (" + r.awaySec + "s)", false]);
        if (ev.reloads) r.flags.push(["reloaded ×" + ev.reloads, ev.reloads >= 2]);
        if (ev.fsExit >= 2) r.flags.push(["left full screen ×" + ev.fsExit, false]);
        if (r.pastes) r.flags.push(["pasted ×" + r.pastes, true]);
        if (r.copies >= 3) r.flags.push(["copy attempts ×" + r.copies, false]);
        if (r.spread != null && fe.length >= 12 && r.spread < 90) r.flags.push(["steps typed within " + r.spread + "s", true]);
        if (closes && !s.test && s.serverTime > closes + 90000) r.flags.push(["late submit", true]);
        if (!s.test && a.serverTime && ((closes && a.serverTime > closes + 60000) || (opens && a.serverTime < opens - 60000))) r.flags.push(["started outside the quiz time", true]);
        if (!u.length) r.flags.push(["no upload", true]);
        else if (u.some((x) => x.serverTime > s.serverTime + UPM + 90000)) r.flags.push(["late upload", true]);
        r.final = u.length ? r.auto : 0;
      } else { if (r.auto == null) r.auto = null; r.final = 0; r.flags.push([qs.length ? `not submitted (${qs.length} question(s) locked)` : "not submitted", true]); }
      ROWS.push(r);
    });
    // the same student (name + section) under two or more emails = a second attempt with fresh numbers
    const norm = (x) => String(x || "").toLowerCase().normalize("NFKD").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^a-z\u0621-\u064A]+/g, " ").trim();
    const groups = new Map();
    ROWS.forEach((r) => { if (r.test) return; const k = norm(r.name) + "|" + r.section; (groups.get(k) || groups.set(k, []).get(k)).push(r); });
    groups.forEach((g) => { const emails = [...new Set(g.map((r) => r.email))]; if (emails.length > 1) g.forEach((r) => r.flags.push([`same name + section started with ${emails.length} emails: ${emails.filter((e) => e !== r.email).join(", ")}`, true])); });
    const t2 = performance.now();
    $("load-info").textContent = `Loaded ${att.length} attempts, ${qa.length} closed questions, ${sub.length} submissions, ${upl.length} PDFs from ${B.label} in ${(t1 - t0).toFixed(0)} ms; graded in ${(t2 - t1).toFixed(0)} ms. Last refresh ${new Date().toLocaleTimeString()}.`;
    fillFilters(); render();
  }

  function fillFilters() {
    const keep = [$("fs").value, $("ft").value];
    const secs = [...new Set(ROWS.map((r) => r.section))].sort(), tas = [...new Set(ROWS.map((r) => r.ta))].sort();
    $("fs").innerHTML = `<option value="">all</option>` + secs.map((s) => `<option>${esc(s)}</option>`).join("");
    $("ft").innerHTML = `<option value="">all</option>` + tas.map((s) => `<option>${esc(s)}</option>`).join("");
    $("fs").value = keep[0]; $("ft").value = keep[1];
  }
  function filtered() {
    const q = $("q").value.trim().toLowerCase(), fs = $("fs").value, ft = $("ft").value, fk = $("fk").value;
    return ROWS.filter((r) => {
      if (fs && r.section !== fs) return false; if (ft && r.ta !== ft) return false;
      if (q && !(r.name + " " + r.email + " " + r.code).toLowerCase().includes(q)) return false;
      if (fk === "nosub" && r.hasSub) return false; if (fk === "noup" && (!r.hasSub || r.files.length)) return false;
      if (fk === "flag" && !r.flags.some((f) => f[1])) return false; if (fk === "ok" && !(r.hasSub && r.files.length && !r.flags.some((f) => f[1]))) return false;
      return true;
    });
  }
  const COLS = [["name", "Name"], ["email", "Email"], ["section", "Section"], ["ta", "TA"], ["code", "Code"], ["status", "Status"], ["auto", "Auto"], ["final", "Final"], ["files", "PDF"], ["submittedAt", "Submitted (Cairo)"], ["flags", "Flags"]];
  const val = (r, k) => k === "status" ? (r.hasSub ? (r.files.length ? 2 : 1) : 0) : k === "files" ? r.files.length : k === "flags" ? r.flags.length : r[k];
  function render() {
    const rows = filtered().sort((a, b) => { const x = val(a, sortKey), y = val(b, sortKey); return (x == null) - (y == null) || (x > y ? 1 : x < y ? -1 : 0) * sortDir; });
    const sub = ROWS.filter((r) => r.hasSub), up = sub.filter((r) => r.files.length), flagged = ROWS.filter((r) => r.flags.some((f) => f[1]));
    const avg = sub.length ? sub.reduce((s, r) => s + r.auto, 0) / sub.length : 0;
    $("stats").innerHTML = [[ROWS.length, "started"], [sub.length, "submitted"], [up.length, "uploaded scan"], [ROWS.length - sub.length, "not submitted"], [avg.toFixed(2), `avg auto mark /${SSQ.totalMarks(QSET)}`], [flagged.length, "flagged"]]
      .map((s) => `<div class="stat"><b>${s[0]}</b><span>${s[1]}</span></div>`).join("");
    $("tbl").innerHTML = `<thead><tr>${COLS.map((c) => `<th data-k="${c[0]}">${c[1]}${c[0] === "auto" || c[0] === "final" ? " /" + SSQ.totalMarks(QSET) : ""}${sortKey === c[0] ? (sortDir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>` +
      rows.slice(0, 2000).map((r) => {
        const st = !r.hasSub ? `<span class="pill r">not submitted</span>` : r.files.length ? `<span class="pill g">done</span>` : `<span class="pill y">no upload</span>`;
        return `<tr class="row" data-id="${r.id}"><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${esc(r.section)}</td><td>${esc(r.ta)}</td><td><code>${esc(r.code)}</code></td><td>${st}</td>
        <td>${r.auto == null ? "—" : r.auto.toFixed(2)}</td><td><b>${r.hasSub ? r.final.toFixed(2) : "—"}</b></td><td>${r.files.length ? (r.files[r.files.length - 1].url ? `<a href="${esc(r.files[r.files.length - 1].url)}" target="_blank" rel="noopener">PDF ↗</a>` : "PDF") : "—"}</td><td>${cairo(r.submittedAt)}</td>
        <td>${r.flags.filter((f) => f[0] !== "no upload" && f[0] !== "not submitted").map((f) => `<span class="fl ${f[1] ? "red" : ""}">${esc(f[0])}</span>`).join("")}</td></tr>`;
      }).join("") + `</tbody>`;
    $("tbl").querySelectorAll("th").forEach((th) => (th.onclick = () => { const k = th.dataset.k; if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; } render(); }));
    $("tbl").querySelectorAll("tr.row").forEach((tr) => (tr.onclick = (e) => { if (!e.target.closest("a")) openDetail(tr.dataset.id); }));
    // by TA
    const by = {}; ROWS.forEach((r) => { const k = r.ta || "?"; const o = (by[k] = by[k] || { n: 0, s: 0, u: 0, m: 0 }); o.n++; if (r.hasSub) { o.s++; o.m += r.auto; } if (r.files.length) o.u++; });
    $("byta").innerHTML = `<table class="s"><tr><th>TA</th><th>started</th><th>submitted</th><th>uploaded</th><th>avg auto mark</th></tr>` +
      Object.entries(by).sort().map(([k, o]) => `<tr><td>${esc(k)}</td><td>${o.n}</td><td>${o.s}</td><td>${o.u}</td><td>${o.s ? (o.m / o.s).toFixed(2) : "—"}</td></tr>`).join("") + `</table>`;
  }

  /* ---------- detail ---------- */
  function openDetail(id) {
    const r = ROWS.find((x) => x.id === id); const d = $("detail");
    const qs = r.params ? SSQ.buildQuestions(r.params, QSET) : null;
    let h = `<div class="box"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><h2 style="margin:0">${esc(r.name)}</h2><div class="hint">${esc(r.email)} · ${esc(r.section)} · ${esc(r.ta)} · paper code <b>${esc(r.code)}</b></div></div>
      <div><button class="btn alt small" id="d-close">Close ✕</button></div></div>`;
    h += `<p>${r.hasSub ? `Auto mark <b>${r.auto.toFixed(2)} / ${SSQ.totalMarks(QSET)}</b> · final (0 if no scan) <b>${r.final.toFixed(2)}</b> · submitted ${cairo(r.submittedAt)} (${esc(r.sub.reason || "")})` : `<span class="bad">Started ${cairo(r.startedAt)} but never submitted.</span>`}</p>`;
    if (r.flags.length) h += `<p>${r.flags.map((f) => `<span class="fl ${f[1] ? "red" : ""}">${esc(f[0])}</span>`).join("")}</p>`;
    h += `<p><b>Handwritten PDF:</b> ${r.files.length ? r.files.map((f) => f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a> <span class="hint">(${cairo(f.serverTime)})</span>` : `${esc(f.name)} <span class="hint">(demo, not stored)</span>`).join(" · ") : `<span class="bad">none</span>`}</p>`;
    if (r.qans.length || (r.sub && r.sub.qlog)) {
      const ql = (r.sub && r.sub.qlog) || [];
      h += `<table class="s" style="margin-bottom:10px"><tr><th>Question</th><th>Limit</th><th>Time used (device)</th><th>Time (server)</th><th>Closed because</th></tr>` +
        QSET.map((_, k) => k + 1).map((n) => { const x = r.qans.find((y) => y.q === n), l = ql.find((y) => y.q === n), si = r.qans.indexOf(x);
          return `<tr><td>Q${n}</td><td>${Math.round(QSET[n - 1].minutes * 60)}s</td><td>${l ? l.spent + "s" : x ? x.spent + "s" : "—"}</td><td>${x && r.qtimes && r.qtimes[si] != null ? r.qtimes[si] + "s" : "—"}</td><td>${esc((x && x.reason) || (l && l.reason) || "—")}</td></tr>`; }).join("") + `</table>`;
    }
    if (qs) {
      h += `<table class="s"><tr><th>Step</th><th>Typed</th><th>Read as</th><th>Correct</th><th></th><th>1st edit</th><th>edits</th></tr>`;
      qs.forEach((q, qi) => q.steps.forEach((st, si) => {
        const row = r.g.rows.find((x) => x.step === st.id);
        h += `<tr><td>Q${qi + 1}${String.fromCharCode(97 + si)} <span class="lbl" data-l="${esc(st.label)}"></span> <span class="hint">(${esc(st.unit)})</span></td><td><code>${esc(row.raw)}</code></td><td>${fmtNum(row.value)}</td><td><b>${fmtNum(row.ans)}</b></td><td class="${row.ok ? "okc" : "nc"}">${row.ok ? "✔" : "✘"}</td><td>${r.sub.firstEdit && r.sub.firstEdit[st.id] != null ? r.sub.firstEdit[st.id] + "s" : "—"}</td><td>${(r.sub.edits || {})[st.id] || 0}</td></tr>`;
      }));
      h += `</table>`;
      const ev = r.sub.ev || {};
      h += `<p class="hint">Left the page ${ev.aways || 0}× for ${r.awaySec}s total (question@second:duration → <code>${esc(ev.log || "none")}</code>) · questions closed for leaving ${ev.locks || 0} · reloads ${ev.reloads || 0} · full-screen exits ${ev.fsExit || 0} · pastes ${ev.paste || 0} · copy attempts ${ev.copy || 0} · started ${cairo(r.startedAt)} · client clock offset ${r.sub.clock || 0} ms${r.test ? " · TEST" : ""}</p>`;
    }
    h += `<hr style="border:0;border-top:1px solid var(--line);margin:14px 0"><button class="btn danger small" id="d-reset">Reset this student (delete attempt, answers and upload records)</button> <span class="hint">Lets them start again with the same numbers; their PDF stays in Drive.</span></div>`;
    d.innerHTML = h; d.classList.remove("hidden");
    d.querySelectorAll(".lbl").forEach((el) => renderMixed(el, el.dataset.l));
    $("d-close").onclick = () => d.classList.add("hidden");
    d.onclick = (e) => { if (e.target === d) d.classList.add("hidden"); };
    $("d-reset").onclick = async () => {
      if (!confirm(`Reset ${r.name}? They will be able to start the quiz again.`)) return;
      const qids = Array.from({ length: Math.max(QSET.length, 5) }, (_, k) => `${r.id}_${k + 1}`);
      await B.deleteDoc("attempts", r.id); await B.deleteDoc("submissions", r.id); for (const q of qids) await B.deleteDoc("qans", q); for (const f of r.files) await B.deleteDoc("uploads", f.id);
      await forgetCached("attempts", r.id); await forgetCached("submissions", r.id); for (const q of qids) await forgetCached("qans", q); for (const f of r.files) await forgetCached("uploads", f.id);
      d.classList.add("hidden"); loadData();
    };
  }

  /* ---------- preview / answer key ---------- */
  $("pv-go").onclick = () => {
    const email = SSQ.normEmail($("pv-email").value), out = $("pv-out"); out.innerHTML = "";
    if (!email) return;
    if (!saltFor()) { out.innerHTML = `<p class="err">Save the quiz times in <b>Quiz settings</b> first: that creates the secret the numbers are made from.</p>`; return; }
    const { params, questions } = SSQ.makeQuiz(email, saltFor(), QSET), key = SSQ.solve(params, QSET, ANSWERS);
    SSQ.codeFor(email, saltFor()).then((code) => {
      const head = document.createElement("p"); head.innerHTML = `Paper code for this email: <span class="keybox">${code}</span>`; out.prepend(head);
    });
    questions.forEach((q, qi) => {
      const card = document.createElement("div"); card.className = "card";
      card.innerHTML = `<b>Question ${qi + 1}</b> <span class="hint">${esc(q.chapter)} · ${esc(q.topic)}</span><div class="stmt"></div>${SSQ.aiNoteHTML()}${q.figure ? `<div class="fig">${q.figure}</div>` : ""}<table class="s"><tr><th>Step</th><th>Correct value</th><th>Unit</th></tr></table>`;
      renderMixed(card.querySelector(".stmt"), q.statement);
      const tb = card.querySelector("table");
      q.steps.forEach((st, si) => {
        const tr = document.createElement("tr"); tr.innerHTML = `<td>${String.fromCharCode(97 + si)}) <span class="l"></span></td><td><span class="keybox">${fmtNum(key[st.id])}</span></td><td class="hint">${esc(st.unit)}</td>`;
        renderMixed(tr.querySelector(".l"), st.label); tb.appendChild(tr);
      });
      out.appendChild(card);
    });
  };

  /* ---------- tools ---------- */
  /* ---------- emergency backup key (for fallback.html) ---------- */
  $("s-backup").onclick = async () => {
    const st = $("s-backup-st"); st.textContent = "";
    try {
      if (SSQ.liveConfigured && B !== LOCAL) {
        await loadQuestions();
        const r = await LIVE.getDoc("config", "secret"); if (r.ok && r.doc.salt) LIVE_SALT = r.doc.salt;
        if (QSOURCE !== "saved") throw new Error("save the questions first (Questions tab → Save questions)");
        if (!LIVE_SALT) throw new Error("save the quiz time first");
      }
      const data = { kind: "physics-quiz-backup", v: 1, made: new Date().toISOString(), project: (C.FIREBASE || {}).projectId || "", salt: saltFor(),
        questions: QSET, answers: ANSWERS, opens, closes, marks: SSQ.totalMarks(QSET) };
      if (!(await ensureBank())) throw new Error("the answer-key passphrase is needed to lock the backup file");
      const enc = await SSQ.lockJSON(data, PASS);
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(enc)], { type: "application/json" }));
      a.download = `quiz-backup-key-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); a.remove();
      st.innerHTML = `<span class="ok">✔ downloaded (${QSET.length} questions, ${SSQ.totalMarks(QSET)} marks)</span>`;
    } catch (e) { st.innerHTML = `<span class="bad">Not made: ${esc(e.message)}</span>`; }
  };

  $("t-self").onclick = async () => {
    if (!SSQ.liveConfigured) log("Firebase is not configured (config.js) — skipping the database test.");
    else {
      const id = "selftest_" + Math.random().toString(36).slice(2, 10);
      try {
        log("Database 1/3 student-style write…"); const w = await LIVE.createDoc("selftest", id, { note: "admin self-test", t: Date.now() }); log("    → " + JSON.stringify(w));
        log("Database 2/3 admin read…"); const l = await LIVE.listDocs("selftest"); log("    → found " + l.filter((x) => x.id === id).length + " test record(s)");
        log("Database 3/3 cleanup…"); await LIVE.deleteDoc("selftest", id); log("✔ Database OK.");
        const sc = await SSQ.loadSchedule(LIVE, true);
        log(sc.missing ? "✘ No quiz time saved — open the Quiz settings tab and press Save." : `✔ Quiz time: ${msToCairoInput(sc.opens).replace("T", " ")} → ${msToCairoInput(sc.closes).slice(11)} Cairo.`);
        const sk = await LIVE.getDoc("config", "secret"); log(sk.ok && sk.doc.salt ? "✔ Secret for the students' numbers is in place." : "✘ Secret missing — press Save in Quiz settings.");
        const nq = sk.ok && sk.doc.questions ? sk.doc.questions.length : 0, an = await LIVE.getDoc("config", "answers");
        log(nq && an.ok ? `✔ ${nq} questions and their answers are saved.` : "✘ No questions saved — open Questions and press Save questions.");
      } catch (e) { log("✘ Database FAILED: " + e.message + "\n   Check firebase/firestore.rules is published, the TA account exists and config.js is right."); }
    }
    const eps = SSQ.uploadEndpoints();
    if (!eps.length) return log("No UPLOAD_ENDPOINTS in config.js — PDFs will NOT be saved to Drive.");
    const pdf = btoa("%PDF-1.4\n% self-test\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
    for (let i = 0; i < eps.length; i++) {
      log(`Drive receiver ${i + 1}/${eps.length}: ${eps[i].slice(0, 60)}…`);
      try {
        const g = await (await fetch(eps[i])).json(); if (!g.ok) throw new Error(g.error || "not ok");
        const j = await (await fetch(eps[i], { method: "POST", body: JSON.stringify({ selftest: 1, sid: "0".repeat(32), code: "000000", name: "Self Test " + (i + 1), email: "selftest@example.com", section: "Section 1", ta: "admin", idx: 1, fileName: "selftest.pdf", pdf }) })).json();
        if (!j.ok) throw new Error(j.error || "upload refused");
        log(`    ✔ saved test PDF "${j.name}" in _TEST → ${j.url}`);
      } catch (e) { log("    ✘ FAILED: " + e.message + " — re-deploy the web app with access “Anyone” and run setup() in that account."); }
    }
  };
  if (C.DRIVE_FOLDER_URL) { const a = $("btn-drive"); a.href = C.DRIVE_FOLDER_URL; a.classList.remove("hidden"); }
  $("t-fake").onclick = () => {
    if (B.mode !== "mock") return log("Fake data goes only into a local store. Switch the data source to “Local test”.");
    const n = Math.max(1, Math.min(5000, +$("t-n").value || 1500)); const rows = { attempts: [], submissions: [], uploads: [], qans: [] };
    const rnd = (a) => a[Math.floor(Math.random() * a.length)];
    const t0 = Date.now() - 3600e3;
    for (let i = 0; i < n; i++) {
      const email = `fake${i}@example.com`; const id = "f" + String(i).padStart(5, "0") + "0".repeat(26);
      const P = SSQ.makeParams(email, C.SALT, QSET), K = SSQ.solve(P, QSET, ANSWERS), q = SSQ.buildQuestions(P, QSET), ans = {};
      const skill = Math.random(); let first = {}, edits = {}, tcur = 60 + Math.random() * 120;
      q.forEach((qq) => qq.steps.forEach((st) => { const r = Math.random(); ans[st.id] = r < skill ? String(+K[st.id].toPrecision(3)) : r < skill + .1 ? "" : String(+(K[st.id] * (1 + Math.random())).toFixed(2)); tcur += 15 + Math.random() * 80; first[st.id] = Math.round(tcur); edits[st.id] = 2 + Math.floor(Math.random() * 8); }));
      const base = { name: "Fake Student " + i, email, section: rnd(C.SECTIONS), ta: rnd(C.TAS), code: "F" + String(i).padStart(5, "0") };
      const ts = t0 + Math.random() * 300e3;
      rows.attempts.push({ id, ...base, startedClient: ts, serverTime: ts });
      if (Math.random() < 0.97) {
        const away = Math.random() < .1 ? 1 + Math.floor(Math.random() * 5) : 0, locks = away && Math.random() < .3 ? 1 : 0;
        let tq = ts; const qlog = [];
        q.forEach((qq, qi) => { const lim = Math.round(QSET[qi].minutes * 60), spent = Math.round(lim * (0.5 + Math.random() * 0.5)); tq += spent * 1000; qlog.push({ q: qi + 1, spent, reason: spent >= lim - 1 ? "time" : "next" });
          const a2 = {}; qq.steps.forEach((x) => (a2[x.id] = ans[x.id])); rows.qans.push({ id: `${id}_${qi + 1}`, sid: id, q: qi + 1, answers: a2, spent, reason: qlog[qi].reason, serverTime: tq }); });
        const st2 = tq + 2000;
        rows.submissions.push({ id, ...base, answers: ans, firstEdit: first, edits, qlog, ev: { hidden: away, blur: away, aways: away, awayMs: away * (3000 + Math.random() * 9000), locks, reloads: Math.random() < .03 ? 1 : 0, paste: Math.random() < .02 ? 1 : 0, copy: 0, fsExit: 0, log: "" }, reason: "manual", serverTime: st2, startedClient: ts, test: 1 });
        if (Math.random() < 0.93) rows.uploads.push({ id: id + "_1", sid: id, idx: 1, name: `${base.name} - ${base.section}.pdf`, path: "demo", size: 2e6, type: "application/pdf", url: "", serverTime: st2 + 60e3 + Math.random() * (Math.random() < .03 ? 900e3 : 400e3) });
      }
    }
    Object.entries(rows).forEach(([c, r]) => B.bulkInsert(c, r)); log(`inserted ${n} fake students into ${B.label}.`); loadData();
  };
  $("t-wipe").onclick = () => { if (B.mode !== "mock") return log("Only the local store can be cleared here."); if (confirm("Clear the local store?")) { B.wipe(); log("cleared."); loadData(); } };

  /* ---------- CSV ---------- */
  $("btn-csv").onclick = () => {
    const head = ["name", "email", "section", "ta", "paper_code", "status", "auto_mark", "final_mark", "files", "submitted_cairo", "left_page", "away_sec", "pastes", "flags"].concat(QSET.map((q, k) => `Q${k + 1}_mark`));
    const lines = [head.join(",")];
    filtered().forEach((r) => {
      const qm = QSET.map((q) => (r.g ? Math.round((r.g.perQ[q.id] || 0) * 100) / 100 : ""));
      const v = [r.name, r.email, r.section, r.ta, r.code, r.hasSub ? (r.files.length ? "done" : "no upload") : "not submitted", r.auto == null ? "" : r.auto, r.hasSub ? r.final : 0, r.files.length, r.submittedAt ? cairo(r.submittedAt) : "", r.leaves, r.awaySec, r.pastes, r.flags.map((f) => f[0]).join("; ")].concat(qm);
      lines.push(v.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(","));
    });
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "physics-quiz-ch45-results.csv"; document.body.appendChild(a); a.click(); a.remove();
  };

  /* ---------- init ---------- */
  function init() {
    $("s-open").oninput = $("s-close").oninput = helpText;
    $("s-save").onclick = () => saveTimes(cairoToMs($("s-open").value), cairoToMs($("s-close").value));
    $("s-now").onclick = () => { const now = Math.floor(Date.now() / 60000) * 60000; if (confirm(`Open the quiz now, until ${msToCairoInput(now + (TOTAL_MIN + 5) * 60000).slice(11)} Cairo time?`)) saveTimes(now, now + (TOTAL_MIN + 5) * 60000); };
    $("s-closenow").onclick = () => { if (opens && confirm("Close the quiz now? Anyone still inside is flagged late.")) saveTimes(Math.min(opens, Date.now() - 60000), Date.now()); };
    setInterval(() => { if (!$("tab-settings").classList.contains("hidden")) paintSettings(); }, 30000);
    loadQuestions().then(() => { loadLiveSettings(); SSQ.Editor && SSQ.Editor.init(); loadData().catch((e) => ($("load-info").textContent = "Load failed: " + e.message)); });
    $("src").innerHTML = `<option value="live">${SSQ.liveConfigured ? "Live (Firebase)" : "Local demo store"}</option><option value="test">Local test store (test-mode quizzes)</option>`;
    $("src").onchange = () => { B = $("src").value === "test" ? LOCAL : LIVE; loadData(); };
    document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => {
      document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x === t));
      ["results", "settings", "questions", "preview", "tools"].forEach((n) => $("tab-" + n).classList.toggle("hidden", n !== t.dataset.tab));
    }));
    ["q", "fs", "ft", "fk"].forEach((id) => { $(id).addEventListener("input", render); $(id).addEventListener("change", render); });
    $("btn-load").onclick = () => loadData().catch((e) => ($("load-info").textContent = "Load failed: " + e.message));
    $("btn-full").onclick = async () => { if (!confirm("Download everything again? This costs one read per document.")) return; await cachePut(cacheKey(), null); loadData().catch((e) => ($("load-info").textContent = "Load failed: " + e.message)); };
    $("chk-q").onchange = () => loadData().catch((e) => ($("load-info").textContent = "Load failed: " + e.message));
  }
  window.__ssqAdmin = { loadData, get rows() { return ROWS; } };
})();
