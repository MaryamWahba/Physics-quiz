/* Emergency marking: grades students from the Drive "Uploads log" (typed-answer backup column) and/or
   students' backup files, using the encrypted backup key downloaded from the admin page. No network needed. */
(function () {
  const SSQ = window.SSQ, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let KEY = null, ROWS = [];

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    const rows = []; let row = [], f = "", q = false;
    text = String(text).replace(/^﻿/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f !== "" || row.length) { row.push(f); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim() !== ""));
  }
  const csvCell = (v) => { const s = String(v == null ? "" : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function download(name, rows) {
    const blob = new Blob(["﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  const readText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("could not read " + file.name)); r.readAsText(file); });
  const sig = (v) => (v == null || !isFinite(v) ? "—" : Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(2) : String(+v.toPrecision(3)));

  /* ---------- 1. backup key ---------- */
  $("k-go").onclick = async () => {
    const st = $("k-st"), f = $("k-file").files[0];
    if (!f) { st.innerHTML = `<span class="bad">Choose the backup key file first.</span>`; return; }
    $("k-go").disabled = true; st.textContent = "Unlocking…";
    try {
      let j; try { j = JSON.parse(await readText(f)); } catch (e) { throw new Error("this is not a backup key file"); }
      try { KEY = await SSQ.unlockJSON(j, $("k-pass").value); } catch (e) { throw new Error("wrong passphrase, or not a backup key file"); }
      if (KEY.kind !== "physics-quiz-backup" || !KEY.salt || !KEY.questions) throw new Error("this file is not a quiz backup key");
      const when = (t) => (t ? new Date(t).toLocaleString("en-GB", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "?");
      st.innerHTML = `<span class="ok">✔ Unlocked.</span> ${KEY.questions.length} questions, ${KEY.marks} marks · quiz time ${when(KEY.opens)} → ${when(KEY.closes)} (Cairo) · key made ${when(KEY.made)}`;
      $("d-go").disabled = false; $("l-go").disabled = false;
    } catch (e) { KEY = null; st.innerHTML = `<span class="bad">${esc(e.message)}</span>`; }
    $("k-go").disabled = false;
  };

  /* ---------- 2. marking ---------- */
  const col = (head, ...names) => { for (const n of names) { const i = head.findIndex((h) => h.trim().toLowerCase() === n.toLowerCase()); if (i >= 0) return i; } return -1; };
  function parseAnswers(s) { try { const o = JSON.parse(s); return o && typeof o === "object" ? o : null; } catch (e) { return null; } }

  async function collect() {
    const people = new Map();   // email -> record
    const get = (email) => { const k = SSQ.normEmail(email); if (!people.has(k)) people.set(k, { email: k, name: "", section: "", ta: "", code: "", answers: null, source: "", links: [], uploaded: "", saved: "", notes: [] }); return people.get(k); };
    const csv = $("d-csv").files[0];
    if (csv) {
      const rows = parseCSV(await readText(csv)); if (!rows.length) throw new Error("the CSV is empty");
      const h = rows[0];
      const I = { when: col(h, "Uploaded (Cairo)"), name: col(h, "Name"), email: col(h, "Email"), section: col(h, "Section"), ta: col(h, "TA"), code: col(h, "Paper code"),
        link: col(h, "Link"), note: col(h, "Note"), ans: col(h, "Typed answers (backup)"), saved: col(h, "Saved in main database") };
      if (I.email < 0 || I.name < 0) throw new Error("this CSV is not the Uploads log (no Name / Email columns)");
      for (const r of rows.slice(1)) {
        const g = (i) => (i >= 0 ? String(r[i] || "").trim() : "");
        if (!g(I.email)) continue;
        if (/TEST/i.test(g(I.note)) && !$("d-test").checked) continue;
        const p = get(g(I.email));
        p.name = g(I.name) || p.name; p.section = g(I.section) || p.section; p.ta = g(I.ta) || p.ta; p.code = g(I.code) || p.code;
        if (g(I.link)) p.links.push(g(I.link)); p.uploaded = g(I.when) || p.uploaded;
        const a = parseAnswers(g(I.ans)); if (a && Object.keys(a).length) { p.answers = a; p.source = "Uploads log"; p.saved = g(I.saved); }
      }
    }
    for (const f of $("d-json").files) {
      let j; try { j = JSON.parse(await readText(f)); } catch (e) { continue; }
      if (!j || !j.email || !j.answers) continue;
      const p = get(j.email);
      p.name = p.name || j.name || ""; p.section = p.section || j.section || ""; p.ta = p.ta || j.ta || ""; p.code = p.code || j.paperCode || j.code || "";
      if (!p.answers || !Object.keys(p.answers).length) { p.answers = j.answers; p.source = "backup file"; }
    }
    return [...people.values()];
  }

  $("d-go").onclick = async () => {
    const st = $("d-st");
    if (!KEY) { st.innerHTML = `<span class="bad">Unlock the backup key first.</span>`; return; }
    if (!$("d-csv").files[0] && !$("d-json").files.length) { st.innerHTML = `<span class="bad">Choose the Uploads log CSV (or student backup files).</span>`; return; }
    $("d-go").disabled = true; st.textContent = "Marking…";
    try {
      const people = await collect(), out = [];
      for (const p of people) {
        const params = SSQ.makeParams(p.email, KEY.salt, KEY.questions);
        const want = await SSQ.codeFor(p.email, KEY.salt);
        const g = p.answers ? SSQ.grade(params, p.answers, KEY.questions, KEY.answers) : null;
        const notes = [];
        if (!p.answers) notes.push(["y", "no typed answers"]);
        if (p.code && p.code.toUpperCase() !== want) notes.push(["r", "paper code does not match the email"]);
        if (!p.links.length) notes.push(["r", "no PDF"]);
        if (p.links.length > 1) notes.push(["y", p.links.length + " PDFs"]);
        if (p.saved === "NO") notes.push(["y", "missed the main database"]);
        out.push(Object.assign(p, { want, g, notes }));
      }
      out.sort((a, b) => (a.section + a.name).localeCompare(b.section + b.name, undefined, { numeric: true }));
      ROWS = out; render();
      st.innerHTML = `<span class="ok">✔ ${out.length} students.</span>`;
      $("d-csvout").disabled = false; $("d-keys").disabled = false;
    } catch (e) { st.innerHTML = `<span class="bad">${esc(e.message)}</span>`; }
    $("d-go").disabled = false;
  };

  function render() {
    const Q = KEY.questions, n = ROWS.length, marked = ROWS.filter((r) => r.g), avg = marked.length ? marked.reduce((a, r) => a + r.g.total, 0) / marked.length : 0;
    $("stats").innerHTML = [[n, "students in the files"], [marked.length, "with typed answers"], [n - marked.length, "mark from PDF only"], [avg.toFixed(2) + " / " + KEY.marks, "average auto mark"]]
      .map(([b, s]) => `<div class="stat"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("");
    const head = ["Name", "Email", "Section", "TA", "Code"].concat(Q.map((q, i) => `Q${i + 1} (${q.marks})`), ["Auto", "From", "PDF", "Notes"]);
    const body = ROWS.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${esc(r.section)}</td><td>${esc(r.ta)}</td><td>${esc(r.code || r.want)}</td>` +
      Q.map((q) => `<td>${r.g ? +r.g.perQ[q.id].toFixed(2) : "—"}</td>`).join("") +
      `<td><b>${r.g ? r.g.total : "—"}</b></td><td>${esc(r.source || "—")}</td><td>${r.links.map((l, i) => `<a href="${esc(l)}" target="_blank" rel="noopener">PDF${r.links.length > 1 ? " " + (i + 1) : ""}</a>`).join(" ") || "—"}</td>` +
      `<td>${r.notes.map(([c, t]) => `<span class="tag ${c}">${esc(t)}</span>`).join("")}</td></tr>`).join("");
    $("tbl").innerHTML = `<thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${body}</tbody>`;
    $("tblwrap").classList.remove("hidden");
  }

  $("d-csvout").onclick = () => {
    const Q = KEY.questions;
    const rows = [["Name", "Email", "Section", "TA", "Paper code"].concat(Q.map((q, i) => `Q${i + 1}`), ["Auto total", "Out of", "Answers from", "PDF links", "Notes"])];
    for (const r of ROWS) rows.push([r.name, r.email, r.section, r.ta, r.code || r.want].concat(Q.map((q) => (r.g ? +r.g.perQ[q.id].toFixed(2) : "")),
      [r.g ? r.g.total : "", KEY.marks, r.source, r.links.join(" "), r.notes.map((x) => x[1]).join("; ")]));
    download(`quiz-marks-fallback-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  /* ---------- answer keys ---------- */
  function keyFor(email) {
    const params = SSQ.makeParams(email, KEY.salt, KEY.questions), key = SSQ.solve(params, KEY.questions, KEY.answers), built = SSQ.buildQuestions(params, KEY.questions);
    return { params, key, built };
  }
  $("d-keys").onclick = () => {
    const Q = KEY.questions, head = ["Name", "Email", "Section", "TA", "Paper code"];
    Q.forEach((q, i) => { head.push(`Q${i + 1} given values`); q.steps.forEach((s, k) => head.push(`Q${i + 1} step ${k + 1}${s.unit ? " (" + s.unit + ")" : ""}`)); });
    const rows = [head];
    for (const r of ROWS) {
      const { params, key } = keyFor(r.email), line = [r.name, r.email, r.section, r.ta, r.want];
      Q.forEach((q) => { line.push(Object.entries(params[q.id]).map(([k, v]) => `${k}=${sig(v)}`).join("; ")); q.steps.forEach((s, k) => line.push(sig(key[`${q.id}s${k + 1}`]))); });
      rows.push(line);
    }
    download(`quiz-answer-keys-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  $("l-go").onclick = async () => {
    const email = SSQ.normEmail($("l-email").value), out = $("l-out");
    if (!KEY) { out.innerHTML = `<p class="bad">Unlock the backup key first.</p>`; return; }
    if (!/^\S+@\S+\.\S+$/.test(email)) { out.innerHTML = `<p class="bad">Type a full email.</p>`; return; }
    const { params, key, built } = keyFor(email), code = await SSQ.codeFor(email, KEY.salt);
    const typed = (ROWS.find((r) => r.email === email) || {}).answers || null;
    out.innerHTML = `<p>Paper code <b>${esc(code)}</b></p>` + built.map((bq, i) => {
      const q = KEY.questions[i];
      return `<h3 style="margin:14px 0 4px">Q${i + 1} · ${esc(q.title)} (${q.marks} marks)</h3>
        <div class="hint">Given: ${Object.entries(params[q.id]).map(([k, v]) => `${esc(k)} = ${esc(sig(v))}`).join(", ")}</div>
        <table class="k"><tr><th>Step</th><th>Correct</th>${typed ? "<th>Typed</th><th></th>" : ""}</tr>` +
        bq.steps.map((s, k) => { const v = key[s.id], t = typed ? typed[s.id] || "" : null, ok = typed && SSQ.within(SSQ.parseAnswer(t), v);
          return `<tr><td>${k + 1}. ${esc(String(q.steps[k].label).replace(/\$/g, ""))}${s.unit ? " (" + esc(s.unit) + ")" : ""}</td><td><b>${esc(sig(v))}</b></td>${typed ? `<td>${esc(t || "—")}</td><td>${ok ? '<span class="ok">✔</span>' : '<span class="bad">✘</span>'}</td>` : ""}</tr>`; }).join("") + `</table>`;
    }).join("");
  };
})();
