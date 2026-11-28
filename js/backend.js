/* Storage layer.  Two interchangeable back-ends with the same API:
     - Firebase (Firestore + Storage via plain REST calls, no SDK): used when config.js has a Firebase project.
     - Mock (localStorage): demo / TA test mode.
   Student writes are create-only (no read, no overwrite); everything readable is admin-only (see firebase/*.rules). */
(function (root) {
  const SSQ = root.SSQ;
  const CFG = root.SSQ_CONFIG || {};
  const FBC = CFG.FIREBASE || {};
  SSQ.liveConfigured = !!(FBC.apiKey && FBC.projectId);

  /* ---------- Firestore value (de)serialisation ---------- */
  function enc(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === "string") return { stringValue: v };
    if (typeof v === "boolean") return { booleanValue: v };
    if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
    if (typeof v === "object" && "__ts" in v) return { timestampValue: new Date(v.__ts).toISOString() };
    const f = {}; for (const k in v) f[k] = enc(v[k]); return { mapValue: { fields: f } };
  }
  function dec(v) {
    if ("stringValue" in v) return v.stringValue;
    if ("integerValue" in v) return Number(v.integerValue);
    if ("doubleValue" in v) return v.doubleValue;
    if ("booleanValue" in v) return v.booleanValue;
    if ("timestampValue" in v) return Date.parse(v.timestampValue);
    if ("mapValue" in v) { const o = {}, f = v.mapValue.fields || {}; for (const k in f) o[k] = dec(f[k]); return o; }
    if ("arrayValue" in v) return (v.arrayValue.values || []).map(dec);
    return null;
  }
  const encFields = (o) => { const f = {}; for (const k in o) f[k] = enc(o[k]); return f; };
  const decDoc = (d) => { const o = { id: d.name.split("/").pop() }; const f = d.fields || {}; for (const k in f) o[k] = dec(f[k]); return o; };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  SSQ.sleep = sleep;
  /* retry with exponential back-off + jitter (protects Firestore from a thundering herd at the deadline) */
  SSQ.retry = async function (fn, { tries = 8, base = 800, max = 15000, onFail } = {}) {
    let last;
    for (let i = 0; i < tries; i++) {
      try { return await fn(i); } catch (e) {
        last = e; if (e && e.fatal) throw e;
        if (onFail) onFail(e, i);
        await sleep(Math.min(max, base * 2 ** i) * (0.5 + Math.random()));
      }
    }
    throw last;
  };

  /* ---------- server clock (from the Date header of our own site) ---------- */
  let clockOffset = 0, clockKnown = false;
  SSQ.syncClock = async function () {
    try {
      const t0 = Date.now();
      const r = await fetch(location.href.split("#")[0].split("?")[0], { method: "HEAD", cache: "no-store" });
      const d = r.headers.get("date"); const t1 = Date.now();
      if (d) { clockOffset = Date.parse(d) - (t0 + t1) / 2; clockKnown = true; }
    } catch (e) { /* offline file:// etc. -> fall back to device clock */ }
    return clockOffset;
  };
  SSQ.now = () => Date.now() + clockOffset;
  SSQ.randHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x.toString(16).padStart(2, "0")).join("");
  const tsOf = (v) => (v && typeof v === "object" && "__ts" in v ? v.__ts : typeof v === "string" ? Date.parse(v) : v);
  /* the quiz window: from the database when Firebase is set up, otherwise from config.js (demo / test mode) */
  SSQ.loadSchedule = async function (B, useLive) {
    if (!useLive) return { opens: CFG.OPENS_AT ? Date.parse(CFG.OPENS_AT) : null, closes: CFG.CLOSES_AT ? Date.parse(CFG.CLOSES_AT) : null, source: "config" };
    const r = await B.getDoc("config", "schedule");
    if (!r.ok) return { missing: true };
    const d = r.doc; if (d.opensAt == null || d.closesAt == null) return { missing: true, minutes: d.minutes, marks: d.marks };
    return { opens: tsOf(d.opensAt), closes: tsOf(d.closesAt), source: "database", updatedBy: d.updatedBy, minutes: d.minutes, marks: d.marks };
  };
  /* the questions + the secret that makes each student's numbers: released by the database only once the quiz opens.
     mode "test": the copy a TA put in this browser from the admin page (Questions → Try in test mode). */
  SSQ.TEST_KEY = "ssq_test_quiz";
  SSQ.loadQuiz = async function (B, mode) {
    const fail = (m) => { const e = new Error(m); e.notOpen = true; throw e; };
    if (mode === "test") {
      let h = null; try { h = JSON.parse(localStorage.getItem(SSQ.TEST_KEY) || "null"); } catch (e) {}
      if (!h || !h.questions || !h.questions.length) fail("No test questions in this browser. On the admin page open Questions → Try in test mode.");
      return { salt: h.salt, questions: h.questions };
    }
    const r = await B.getDoc("config", "secret");
    if (r.ok && r.doc.salt && r.doc.questions && r.doc.questions.length) return { salt: r.doc.salt, questions: r.doc.questions };
    fail(r.denied ? "The quiz has not opened yet." : "The quiz has not been set up yet.");
  };
  SSQ.clockInfo = () => ({ offset: clockOffset, known: clockKnown });

  /* ================= FIREBASE (REST) ================= */
  function makeFirebase() {
    const pid = FBC.projectId, key = FBC.apiKey;
    const root_ = `projects/${pid}/databases/(default)/documents`;
    const base = `https://firestore.googleapis.com/v1/${root_}`;
    const B = { mode: "firebase", label: "Live (Firebase)", token: null, refresh: null, exp: 0, reads: 0, projectId: pid };

    async function authHeaders() {
      if (!B.token) return {};
      if (Date.now() > B.exp && B.refresh) {
        const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${key}`, {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(B.refresh)}` });
        const j = await r.json(); if (r.ok) { B.token = j.id_token; B.refresh = j.refresh_token; B.exp = Date.now() + (+j.expires_in) * 1000 - 60000; }
      }
      return { Authorization: "Bearer " + B.token };
    }
    async function errOf(r) { let j = {}; try { j = await r.json(); } catch (e) {} return { status: r.status, code: j.error && j.error.status, message: j.error && j.error.message }; }

    B.adminLogin = async (email, password) => {
      const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && j.error.message) || "Login failed");
      B.token = j.idToken; B.refresh = j.refreshToken; B.exp = Date.now() + (+j.expiresIn) * 1000 - 60000; B.adminEmail = email;
      return true;
    };

    /* create-only write with server timestamp in field serverTime */
    B.createDoc = async (col, id, data) => {
      const body = { writes: [{ update: { name: `${root_}/${col}/${id}`, fields: encFields(data) },
        currentDocument: { exists: false }, updateTransforms: [{ fieldPath: "serverTime", setToServerValue: "REQUEST_TIME" }] }] };
      let r;
      try { r = await fetch(`${base}:commit`, { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(body) }); }
      catch (e) { const er = new Error("network"); er.network = true; throw er; }
      if (r.ok) return { ok: true };
      const e = await errOf(r);
      if (e.status === 409 || e.code === "ALREADY_EXISTS" || e.code === "FAILED_PRECONDITION") return { ok: false, exists: true };
      // Firestore evaluates a write to an existing doc as "update" -> rules say no -> 403. So 403 = already there OR rules refuse (window closed / bad data).
      if (e.status === 403 || e.code === "PERMISSION_DENIED") return { ok: false, denied: true, detail: e.message };
      const er = new Error(`HTTP ${e.status} ${e.code || ""} ${e.message || ""}`); if (e.status === 400) er.fatal = true; throw er;
    };
    /* one document; works without signing in where the rules allow it (the quiz schedule, the secret once open) */
    B.getDoc = async (col, id) => {
      let r;
      try { r = await fetch(`${base}/${col}/${id}?key=${key}`, { headers: await authHeaders(), cache: "no-store" }); }
      catch (e) { const er = new Error("network"); er.network = true; throw er; }
      if (r.ok) return { ok: true, doc: decDoc(await r.json()) };
      if (r.status === 404) return { ok: false, missing: true };
      if (r.status === 403) return { ok: false, denied: true };
      const e = await errOf(r); throw new Error(`HTTP ${e.status} ${e.message || ""}`);
    };
    /* admin: create or overwrite a whole document */
    B.setDoc = async (col, id, data, opts) => {
      const w = { update: { name: `${root_}/${col}/${id}`, fields: encFields(data) } };
      if (opts && opts.merge) w.updateMask = { fieldPaths: Object.keys(data) };     // change only these fields
      const body = { writes: [w] };
      const r = await fetch(`${base}:commit`, { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(body) });
      if (!r.ok) { const e = await errOf(r); throw new Error(`HTTP ${e.status} ${e.code || ""} ${e.message || ""}`); }
      return { ok: true };
    };
    B.listDocs = async (col) => {
      const out = []; let tok = "";
      do {
        const r = await fetch(`${base}/${col}?pageSize=300${tok ? "&pageToken=" + encodeURIComponent(tok) : ""}`, { headers: await authHeaders() });
        if (!r.ok) { const e = await errOf(r); throw new Error(`${col}: HTTP ${e.status} ${e.message || ""}`); }
        const j = await r.json(); (j.documents || []).forEach((d) => out.push(decDoc(d))); B.reads += Math.max(1, (j.documents || []).length); tok = j.nextPageToken || "";
      } while (tok);
      return out;
    };
    /* only documents written since `sinceMs` (TAs' refreshes then cost almost nothing on the free plan) */
    B.queryNewer = async (col, sinceMs) => {
      const out = [], seen = new Set(); let since = sinceMs || 0;
      for (let page = 0; page < 200; page++) {
        const q = { structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: "serverTime" }, op: "GREATER_THAN_OR_EQUAL", value: { timestampValue: new Date(since).toISOString() } } },
          orderBy: [{ field: { fieldPath: "serverTime" }, direction: "ASCENDING" }], limit: 500 } };
        const r = await fetch(`${base}:runQuery`, { method: "POST", headers: { "Content-Type": "application/json", ...(await authHeaders()) }, body: JSON.stringify(q) });
        if (!r.ok) { const e = await errOf(r); throw new Error(`${col}: HTTP ${e.status} ${e.message || ""}`); }
        const docs = (await r.json()).filter((x) => x.document).map((x) => decDoc(x.document));
        B.reads += Math.max(1, docs.length);
        let fresh = 0; docs.forEach((d) => { if (!seen.has(d.id)) { seen.add(d.id); out.push(d); fresh++; } });
        if (docs.length < 500 || !fresh) break;
        since = docs[docs.length - 1].serverTime;
      }
      return out;
    };
    B.deleteDoc = async (col, id) => {
      const r = await fetch(`${base}/${col}/${id}`, { method: "DELETE", headers: await authHeaders() });
      if (!r.ok && r.status !== 404) { const e = await errOf(r); throw new Error(`delete: HTTP ${e.status} ${e.message || ""}`); }
    };
    return B;
  }

  /* ================= MOCK (localStorage) ================= */
  function makeMock(ns) {
    const KEY = "ssq_mock_" + ns;
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } };
    const save = (d) => localStorage.setItem(KEY, JSON.stringify(d));
    const B = { mode: "mock", label: ns === "test" ? "Local test (this browser)" : "Local demo (this browser)" };
    B.adminLogin = async () => true;
    B.createDoc = async (col, id, data) => {
      const d = load(); d[col] = d[col] || {};
      if (d[col][id]) return { ok: false, exists: true };
      d[col][id] = { ...JSON.parse(JSON.stringify(data)), serverTime: Date.now() }; save(d); return { ok: true };
    };
    B.listDocs = async (col) => Object.entries(load()[col] || {}).map(([id, v]) => ({ id, ...v }));
    B.queryNewer = async (col, since) => (await B.listDocs(col)).filter((d) => (d.serverTime || 0) >= (since || 0));
    B.getDoc = async (col, id) => { const d = (load()[col] || {})[id]; return d ? { ok: true, doc: { id, ...d } } : { ok: false, missing: true }; };
    B.setDoc = async (col, id, data, opts) => { const d = load(); d[col] = d[col] || {}; const v = JSON.parse(JSON.stringify(data)); d[col][id] = opts && opts.merge ? Object.assign({}, d[col][id] || {}, v) : v; save(d); return { ok: true }; };
    B.reads = 0;
    B.deleteDoc = async (col, id) => { const d = load(); if (d[col]) delete d[col][id]; save(d); };
    B.wipe = () => localStorage.removeItem(KEY);
    B.bulkInsert = (col, rows) => { const d = load(); d[col] = d[col] || {}; rows.forEach((r) => (d[col][r.id] = r)); save(d); };
    return B;
  }

  /* ================= PDF -> Google Drive (Apps Script web app, see apps-script/Code.gs) =================
     Plain fetch POST with a text body = "simple" CORS request (no preflight), which Apps Script supports.
     Several endpoints (one per TA account) share the load; each student starts at a fixed one and rotates on failure. */
  SSQ.uploadEndpoints = () => (CFG.UPLOAD_ENDPOINTS || []).filter((u) => /^https?:\/\//.test(u));
  SSQ.uploadPdf = async function (meta, file) {
    const eps = SSQ.uploadEndpoints();
    const want = `${meta.name} - ${meta.section}.pdf`;
    if (!eps.length) { await sleep(900); return { ok: true, id: "demo-" + Date.now().toString(36), url: "", name: want, demo: true }; }
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(new Error("could not read the file")); r.readAsDataURL(file); });
    const body = JSON.stringify(Object.assign({}, meta, { pdf: b64 }));
    const start = parseInt(String(meta.sid).slice(0, 6), 16) % eps.length || 0;
    return SSQ.retry(async (i) => {
      const url = eps[(start + i) % eps.length];
      let r; try { r = await fetch(url, { method: "POST", body, redirect: "follow" }); } catch (e) { throw new Error("network"); }
      let j; try { j = await r.json(); } catch (e) { throw new Error("server busy (" + r.status + ")"); }
      if (!j.ok) { const er = new Error(j.error || "refused"); if (j.fatal) er.fatal = true; throw er; }
      return j;
    }, { tries: 7, base: 2000, max: 20000 });
  };

  /* ns: "live" (default; Firebase if configured else local demo) | "test" (always local, separate store) */
  SSQ.getBackend = function (ns) {
    if (ns === "test") return makeMock("test");
    return SSQ.liveConfigured ? makeFirebase() : makeMock("demo");
  };

  if (typeof module !== "undefined") module.exports = SSQ;
})(typeof self !== "undefined" ? self : globalThis);
