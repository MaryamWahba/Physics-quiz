/* Admin → Questions: edit, add, remove, reorder questions. Saved to the database:
   the questions (what students see, released only when the quiz opens) and the answer formulas (TAs only). */
(function () {
  const SSQ = window.SSQ, C = window.SSQ_CONFIG;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clone = (x) => JSON.parse(JSON.stringify(x));
  let D = [], dirty = false;

  const toDraft = (qs, ans) => clone(qs).map((q) => ({ ...q, figure: q.figure || { type: "none" }, vars: q.vars || [], condition: q.condition || "",
    steps: (q.steps || []).map((s, k) => ({ ...s, answer: ((ans || {})[q.id] || [])[k] || "" })) }));
  const fromDraft = () => ({ questions: SSQ.publicPart(D), answers: Object.fromEntries(D.map((q) => [q.id, q.steps.map((s) => s.answer || "")])) });
  const newId = () => "q" + Math.random().toString(36).slice(2, 8);
  const blank = () => ({ id: newId(), title: "New question", chapter: "", minutes: 4, marks: 1, text: "Write the question here. Use [[x]] for a student's number.", vars: [{ name: "x", values: "1, 2, 3" }], condition: "", figure: { type: "none" }, steps: [{ label: "the result", unit: "none", hint: "", answer: "x" }] });

  function status(html, cls) { const e = $("qe-status"); e.className = cls || ""; e.innerHTML = html; }
  function setDirty(v) { dirty = v; $("qe-dirty").textContent = v ? "Unsaved changes" : ""; summary(); }
  function summary() {
    const st = SSQ.adminState(), min = D.reduce((a, q) => a + (+q.minutes || 0), 0), marks = D.reduce((a, q) => a + (+q.marks || 0), 0);
    $("qe-sum").innerHTML = `${D.length} question${D.length === 1 ? "" : "s"} · ${+min.toFixed(1)} minutes · ${+marks.toFixed(2)} marks · ${st.QSOURCE === "saved" ? "saved set" : "<b>default set, not saved yet</b>"}`;
  }

  /* ---------- render ---------- */
  const figOpts = (t) => [["none", "No figure"]].concat(Object.entries(SSQ.FIGURES).map(([k, f]) => [k, f.name])).concat([["image", "Upload an image"]])
    .map(([k, l]) => `<option value="${k}"${k === t ? " selected" : ""}>${esc(l)}</option>`).join("");
  function card(q, i) {
    const f = q.figure || { type: "none" };
    return `<div class="card qe" data-q="${i}">
      <div class="qe-head"><b>Question ${i + 1}</b>
        <span class="qe-btns"><button class="btn alt small" data-act="up" ${i === 0 ? "disabled" : ""} title="Move up">↑</button><button class="btn alt small" data-act="down" ${i === D.length - 1 ? "disabled" : ""} title="Move down">↓</button>
        <button class="btn alt small" data-act="dup">Duplicate</button><button class="btn alt small" data-act="del">Delete</button></span></div>
      <div class="qe-row4">
        <div><label>Title</label><input type="text" data-f="title" value="${esc(q.title)}"></div>
        <div><label>Chapter</label><input type="text" data-f="chapter" value="${esc(q.chapter)}"></div>
        <div><label>Minutes</label><input type="text" inputmode="decimal" data-f="minutes" value="${esc(q.minutes)}"></div>
        <div><label>Marks</label><input type="text" inputmode="decimal" data-f="marks" value="${esc(q.marks)}"></div>
      </div>
      <label>Question text <span class="hint">— <span class="kbd">[[R1]]</span> puts in the student's number, <span class="kbd">[[R1/2]]</span> a calculation, <span class="kbd">$...$</span> maths, <span class="kbd">[[sci(rho)]]</span> as ×10ⁿ</span></label>
      <textarea data-f="text" rows="4">${esc(q.text)}</textarea>
      <label>Variables <span class="hint">— each student gets one value. <span class="kbd">2, 3, 5</span> a list · <span class="kbd">1..6</span> or <span class="kbd">0.5..2 step 0.5</span> a range · <span class="kbd">= R1*2</span> calculated from earlier variables</span></label>
      <table class="qe-t"><tr><th style="width:22%">Name</th><th>Values</th><th style="width:44px"></th></tr>
        ${q.vars.map((v, k) => `<tr data-v="${k}"><td><input type="text" data-vf="name" value="${esc(v.name)}"></td><td><input type="text" data-vf="values" value="${esc(v.values)}"></td><td><button class="btn alt small" data-act="vdel" title="Remove">✕</button></td></tr>`).join("")}
      </table><button class="btn alt small" data-act="vadd">+ Variable</button>
      <label>Condition <span class="hint">(optional) — numbers are drawn again until it is true, e.g. <span class="kbd">C1 != C2</span></span></label>
      <input type="text" data-f="condition" value="${esc(q.condition)}">
      <div class="qe-row2">
        <div><label>Figure</label><select data-f="figtype">${figOpts(f.type)}</select>
          ${SSQ.FIGURES[f.type] ? `<div class="hint">Needs variables named ${SSQ.FIGURES[f.type].needs.join(", ")}.</div>` : ""}
          ${f.type === "image" ? `<input type="file" accept="image/*" data-act="img"><div class="hint">Shown the same to every student; keep your numbers in the text.</div>` : ""}</div>
        <div>${f.type === "image" && f.image ? `<img src="${f.image}" alt="" class="qe-img">` : ""}</div>
      </div>
      <label>Steps <span class="hint">— each step is typed by the student and marked. Answer = formula of the variables; <span class="kbd">s1</span>, <span class="kbd">s2</span> … are earlier steps' answers</span></label>
      <table class="qe-t"><tr><th>What the student finds</th><th style="width:10%">Unit</th><th style="width:30%">Correct answer (formula)</th><th style="width:14%">Hint</th><th style="width:44px"></th></tr>
        ${q.steps.map((s, k) => `<tr data-s="${k}"><td><input type="text" data-sf="label" value="${esc(s.label)}"></td><td><input type="text" data-sf="unit" value="${esc(s.unit)}"></td><td><input type="text" data-sf="answer" class="mono" value="${esc(s.answer)}"></td><td><input type="text" data-sf="hint" value="${esc(s.hint)}"></td><td><button class="btn alt small" data-act="sdel" title="Remove">✕</button></td></tr>`).join("")}
      </table><button class="btn alt small" data-act="sadd">+ Step</button>
      <div style="margin-top:12px"><button class="btn small" data-act="check">Check and preview this question</button></div>
      <div class="qe-prev" data-prev="${i}"></div>
    </div>`;
  }
  function render() { $("qe-list").innerHTML = D.map(card).join(""); summary(); }

  /* ---------- edits ---------- */
  function onInput(e) {
    const el = e.target, qc = el.closest("[data-q]"); if (!qc) return;
    const q = D[+qc.dataset.q];
    if (el.dataset.f === "figtype") { q.figure = { type: el.value, ...(el.value === "image" && q.figure.image ? { image: q.figure.image } : {}) }; setDirty(true); render(); return; }
    if (el.dataset.f) q[el.dataset.f] = ["minutes", "marks"].includes(el.dataset.f) ? el.value.replace(",", ".") : el.value;
    const vr = el.closest("[data-v]"); if (vr && el.dataset.vf) q.vars[+vr.dataset.v][el.dataset.vf] = el.value.trim();
    const sr = el.closest("[data-s]"); if (sr && el.dataset.sf) q.steps[+sr.dataset.s][el.dataset.sf] = el.value;
    setDirty(true);
  }
  async function onClick(e) {
    const b = e.target.closest("[data-act]"); if (!b || b.tagName === "INPUT") return;
    const qc = b.closest("[data-q]"), i = qc ? +qc.dataset.q : -1, q = D[i], act = b.dataset.act;
    if (act === "up" && i > 0) [D[i - 1], D[i]] = [D[i], D[i - 1]];
    else if (act === "down" && i < D.length - 1) [D[i + 1], D[i]] = [D[i], D[i + 1]];
    else if (act === "dup") D.splice(i + 1, 0, { ...clone(q), id: newId(), title: q.title + " (copy)" });
    else if (act === "del") { if (!confirm(`Delete question ${i + 1} “${q.title}”?`)) return; D.splice(i, 1); }
    else if (act === "vadd") q.vars.push({ name: "", values: "" });
    else if (act === "vdel") q.vars.splice(+b.closest("[data-v]").dataset.v, 1);
    else if (act === "sadd") q.steps.push({ label: "", unit: "", hint: "", answer: "" });
    else if (act === "sdel") { if (q.steps.length === 1) return status("A question needs at least one step.", "bad"); q.steps.splice(+b.closest("[data-s]").dataset.s, 1); }
    else if (act === "check") { preview(i); return; }
    else return;
    setDirty(true); render();
  }
  async function onImage(e) {
    const el = e.target; if (el.dataset.act !== "img" || !el.files[0]) return;
    const q = D[+el.closest("[data-q]").dataset.q];
    try { q.figure = { type: "image", image: await shrink(el.files[0]) }; setDirty(true); render(); }
    catch (x) { status("That image could not be read: " + esc(x.message), "bad"); }
  }
  /* images are stored inside the question set (max ~1 MB in total), so shrink them */
  function shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        let w = Math.min(900, img.width), out = "";
        for (const qual of [0.82, 0.7, 0.55]) {
          const c = document.createElement("canvas"); c.width = w; c.height = Math.round(img.height * w / img.width);
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          out = c.toDataURL("image/jpeg", qual); if (out.length < 180000) break; w = Math.round(w * 0.8);
        }
        URL.revokeObjectURL(url); out.length < 260000 ? res(out) : rej(new Error("still too large after shrinking — crop it first"));
      };
      img.onerror = () => rej(new Error("not an image")); img.src = url;
    });
  }

  /* ---------- check & preview ---------- */
  function renderMixed(el, str) {
    const re = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g; let last = 0, m;
    while ((m = re.exec(str))) {
      if (m.index > last) el.appendChild(document.createTextNode(str.slice(last, m.index)));
      const sp = document.createElement(m[1] ? "div" : "span");
      try { katex.render(m[1] || m[2], sp, { displayMode: !!m[1], throwOnError: false }); } catch (x) { sp.textContent = m[0]; }
      el.appendChild(sp); last = re.lastIndex;
    }
    if (last < str.length) el.appendChild(document.createTextNode(str.slice(last)));
  }
  function preview(i) {
    const box = document.querySelector(`[data-prev="${i}"]`), { questions, answers } = fromDraft(), one = [questions[i]], oneAns = { [questions[i].id]: answers[questions[i].id] };
    const chk = SSQ.checkQuestions(one, oneAns, 30);
    if (!chk.ok) { box.innerHTML = `<div class="err">${chk.problems.map((p) => esc(p.replace(/^Question 1/, "Question " + (i + 1)))).join("<br>")}</div>`; return; }
    const email = ($("qe-email").value || "preview@student.local").trim();
    const P = SSQ.makeParams(email, SSQ.adminState().salt || C.SALT, one), bq = SSQ.buildQuestions(P, one)[0], key = SSQ.solve(P, one, oneAns);
    box.innerHTML = `<div class="qe-pv"><div class="hint">✔ Works for 30 sample students. What <b>${esc(email)}</b> would see:</div><div class="stmt"></div>${bq.figure ? `<div class="fig">${bq.figure}</div>` : ""}<table class="qe-t"></table></div>`;
    renderMixed(box.querySelector(".stmt"), bq.statement);
    const tb = box.querySelector("table"); tb.innerHTML = `<tr><th>Step</th><th>Correct answer</th><th>Unit</th></tr>`;
    bq.steps.forEach((st, k) => { const tr = document.createElement("tr"); tr.innerHTML = `<td>${String.fromCharCode(97 + k)}) <span></span></td><td><b>${+(+key[st.id]).toPrecision(4)}</b></td><td>${esc(st.unit)}</td>`; renderMixed(tr.querySelector("span"), st.label); tb.appendChild(tr); });
  }

  /* ---------- save ---------- */
  async function save() {
    const st = SSQ.adminState(), { questions, answers } = fromDraft();
    if (!questions.length) return status("Add at least one question.", "bad");
    const chk = SSQ.checkQuestions(questions, answers, 30);
    if (!chk.ok) return status("Not saved. Fix these first:<br>" + chk.problems.map(esc).join("<br>"), "bad");
    const now = Date.now();
    if (st.opens && st.closes && now >= st.opens && now < st.closes + 15 * 60000)
      return status("The quiz is running now. Questions can be changed after it closes (and 15 minutes for uploads).", "bad");
    const taken = (st.rows || []).filter((r) => r.hasSub && !r.test).length;
    if (taken && !confirm(`${taken} students have already taken this quiz. If you change variables or text, their numbers change and their marks will be wrong. Changing only answer formulas or units re-marks them. Save anyway?`)) return;
    const size = JSON.stringify(questions).length; if (size > 900000) return status(`The questions are too large to store (${Math.round(size / 1024)} KB, the limit is about 900 KB). Use fewer or smaller images.`, "bad");
    $("qe-save").disabled = true; status("Saving…");
    try {
      const L = st.LIVE;
      let sec = null; try { const r = await L.getDoc("config", "secret"); if (r.ok) sec = r.doc; } catch (e) {}
      await L.setDoc("config", "answers", { answers, updatedBy: L.adminEmail || "", updatedAt: { __ts: now } });
      await L.setDoc("config", "secret", { questions, salt: (sec && sec.salt) || SSQ.randHex(16), opensAt: sec && sec.opensAt != null ? (typeof sec.opensAt === "number" ? { __ts: sec.opensAt } : sec.opensAt) : { __ts: Date.UTC(2100, 0, 1) } }, { merge: true });
      let sched = null; try { sched = await L.getDoc("config", "schedule"); } catch (e) {}
      if (sched && sched.ok && sched.doc.opensAt != null) await L.setDoc("config", "schedule", { minutes: questions.map((q) => +q.minutes), marks: SSQ.totalMarks(questions) }, { merge: true });
      SSQ.adminSetQuestions(questions, answers, "saved"); setDirty(false);
      status(`✔ Saved ${questions.length} questions (${SSQ.totalMarks(questions)} marks, ${questions.reduce((a, q) => a + +q.minutes, 0)} minutes).${st.opens ? "" : " Now set the quiz time in Quiz settings."}`, "ok");
      SSQ.adminReload && SSQ.adminReload();
    } catch (e) { status("Not saved: " + esc(e.message) + " — check that your email is in the Firebase rules.", "bad"); }
    $("qe-save").disabled = false;
  }
  function tryTest() {
    const { questions, answers } = fromDraft(), chk = SSQ.checkQuestions(questions, answers, 20);
    if (!chk.ok) return status("Fix these first:<br>" + chk.problems.map(esc).join("<br>"), "bad");
    try { localStorage.setItem(SSQ.TEST_KEY, JSON.stringify({ salt: C.SALT, questions })); } catch (e) { return status("This browser blocks local storage, so test mode can't start.", "bad"); }
    SSQ.adminSetQuestions(questions, answers);   // test results in this browser are marked with these questions
    window.open("index.html?test=1", "_blank", "noopener");
    status("Test mode opened in a new tab with these questions (nothing is saved to the database). Its results appear under Results → Data source: Local test store.", "ok");
  }

  SSQ.Editor = {
    init() {
      const st = SSQ.adminState(); D = toDraft(st.QSET, st.ANSWERS); render(); setDirty(false);
      if (st.QSOURCE === "none") status("No questions are saved yet. Press <b>Load default questions</b> (it asks for the answer-key passphrase), then <b>Save questions</b>.", "bad");
      else if (st.QSOURCE !== "saved") status("These are the default questions. Edit them if you like, then press <b>Save questions</b> so students get them.", "");
      const list = $("qe-list");
      list.addEventListener("input", onInput); list.addEventListener("change", (e) => { if (e.target.dataset.act === "img") onImage(e); else if (e.target.tagName === "SELECT") onInput(e); });
      list.addEventListener("click", onClick);
      $("qe-add").onclick = () => { D.push(blank()); setDirty(true); render(); document.querySelector(`[data-q="${D.length - 1}"]`).scrollIntoView({ behavior: "smooth" }); };
      $("qe-defaults").onclick = async () => {
        if (!(await SSQ.adminEnsureBank())) return;
        const bank = SSQ.adminState().BANK;
        if (!confirm(`Replace the questions in the editor with the ${bank.questions.length} default questions? (Nothing is saved until you press Save.)`)) return;
        D = toDraft(bank.questions, bank.answers); setDirty(true); render(); };
      $("qe-undo").onclick = () => { if (dirty && !confirm("Throw away your unsaved changes?")) return; const s2 = SSQ.adminState(); D = toDraft(s2.QSET, s2.ANSWERS); setDirty(false); render(); status(""); };
      $("qe-save").onclick = save; $("qe-test").onclick = tryTest;
      window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
    },
  };
})();
