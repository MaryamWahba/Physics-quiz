/* Physics Quiz 2 (Credit) — student page.
   The questions come from the private Apps Script only after the quiz opens; the answer key never reaches this page.
   One part at a time, a timer per part, no going back, leaving the page is logged. */
(function () {
  const C = window.CREDIT_CONFIG, SSQ = window.SSQ;
  const URLQ = new URLSearchParams(location.search);
  const TEST = URLQ.get("test") === "1";
  const EP = String(C.CREDIT_ENDPOINT || "").trim();
  const $ = (id) => document.getElementById(id);
  const LS = "credit_q2_state_" + (TEST ? "test" : "live");
  const AWAY = C.LOCK_AFTER_AWAY_SEC * 1000;
  const TOUCH = matchMedia("(pointer:coarse)").matches;
  const cairo = (ms, o) => new Date(ms).toLocaleString("en-GB", Object.assign({ timeZone: "Africa/Cairo", hour12: false }, o));
  const fmtDT = (ms) => cairo(ms, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const fmtT = (ms) => cairo(ms, { hour: "2-digit", minute: "2-digit" });
  const mmss = (ms) => { ms = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(ms / 3600), m = Math.floor((ms % 3600) / 60), s = ms % 60; return (h ? h + ":" : "") + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0"); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ar = (x) => String(x).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cleanName = (s) => String(s || "").trim().replace(/\s+/g, " ");
  const normEmail = (e) => String(e || "").trim().toLowerCase();
  const randHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x.toString(16).padStart(2, "0")).join("");

  /* ---------- clock + server ---------- */
  let off = 0;
  const now = () => Date.now() + off;
  const setClock = (serverNow, t0, t1) => { if (serverNow) off = serverNow - (t0 + t1) / 2; };
  async function retry(fn, { tries = 7, base = 1200, max = 15000, onFail } = {}) {
    let last;
    for (let i = 0; i < tries; i++) {
      try { return await fn(i); } catch (e) { last = e; if (e && e.fatal) throw e; if (onFail) onFail(e, i); await sleep(Math.min(max, base * 2 ** i) * (0.5 + Math.random())); }
    }
    throw last;
  }
  async function call(body) {           // text/plain POST = no CORS preflight (Apps Script)
    if (!EP) { const e = new Error("The quiz server link is not set yet (credit-config.js)."); e.fatal = true; throw e; }
    let r, j;
    try { r = await fetch(EP, { method: "POST", body: JSON.stringify(body), redirect: "follow" }); } catch (e) { throw new Error("network"); }
    try { j = await r.json(); } catch (e) { throw new Error("server busy (" + r.status + ")"); }
    if (!j.ok) { const e = new Error(j.error || "refused"); if (j.fatal) e.fatal = true; if (j.already) e.already = true; throw e; }
    return j;
  }
  async function getInfo() {
    if (!EP) return null;
    const t0 = Date.now(); const r = await fetch(EP + "?a=info", { cache: "no-store", redirect: "follow" }); const j = await r.json(); setClock(j.now, t0, Date.now());
    return j;
  }

  /* ---------- state ---------- */
  let INFO = null, S = null, frozen = false, timerH = null, awayStart = null, locking = false;
  const load = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch (e) { return null; } };
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} };
  const seen = () => { try { localStorage.setItem(LS + "_seen", String(now())); } catch (e) {} };
  const lastSeen = () => { try { return +localStorage.getItem(LS + "_seen") || 0; } catch (e) { return 0; } };
  const show = (id) => { document.body.dataset.screen = id; ["screen-intro", "screen-quiz", "screen-done"].forEach((s) => $(s).classList.toggle("hidden", s !== id)); };
  const NQ = () => (S ? S.questions.length : INFO ? INFO.items.length : 8);
  const mins = () => (S ? S.minutes : INFO ? INFO.items.map((x) => x.minutes) : []);

  /* ---------- intro ---------- */
  function paintStatic() {
    $("h-course").textContent = C.COURSE;
    if (TEST) { $("mode-banner").innerHTML = `<div class="banner test"><b>TEST MODE (TAs)</b> — needs the TA passphrase; the time window is ignored, you can restart as often as you like, and results are marked TEST.</div>`; $("pass-row").classList.remove("hidden"); }
    if (!EP) $("mode-banner").innerHTML += `<div class="banner demo"><b>Not connected yet</b> — paste the Apps Script /exec link into credit-config.js.</div>`;
    paintRules();
  }
  function paintRules() {
    const m = mins(), tot = m.reduce((a, b) => a + b, 0), marks = INFO ? INFO.marks : 16;
    $("h-title").textContent = INFO ? INFO.title : "Physics Quiz 2 — Credit";
    $("h-sub").innerHTML = `Multiple choice · ${marks} marks · ${tot || "—"} minutes · one part at a time.<span class="ar" style="display:block;margin-top:6px">اختيار من متعدد · ${ar(marks)} درجة · ${ar(tot || "")} دقيقة · يظهر جزء واحد في كل مرة.</span>`;
    if (m.length) $("h-track").innerHTML = `<div class="track">${m.map((s, i) => `<div class="seg" style="flex:${s}"><span class="node">${i + 1}</span><span class="t">${s} min</span></div>`).join("")}</div>`;
    const o = INFO && INFO.opens, c = INFO && INFO.closes, late = INFO ? INFO.lateStartMin : 10;
    const w = o && c ? `${fmtDT(o)} → ${fmtT(c)}` : "the announced time";
    const wAr = o && c ? `من ${fmtT(o)} إلى ${fmtT(c)} (${cairo(o, { weekday: "long", day: "numeric", month: "long" })})` : "في الموعد المعلن";
    const rules = [
      ["Time", `Open ${w} (Cairo time). ${m.length} parts, <b>one at a time</b>, each with its own time. When a part's time ends it closes and the next one opens. <b>You cannot go back.</b> Start within ${late} minutes of the start time; the quiz closes at ${c ? fmtT(c) : "the end"} for everyone.`,
        "الوقت", `الاختبار متاح ${wAr} بتوقيت القاهرة. ${ar(m.length)} أجزاء تظهر <b>واحدًا تلو الآخر</b>، ولكل جزء وقته. عندما ينتهي وقت الجزء يُغلق ويظهر التالي، و<b>لا يمكن الرجوع</b>. ابدأ خلال ${ar(late)} دقائق من موعد البدء، والاختبار يُغلق للجميع ${c ? "الساعة " + fmtT(c) : "في الموعد نفسه"}.`],
      ["Prepare", "Paper, a pen and a scientific calculator for your working.",
        "التجهيز", "ورق وقلم وآلة حاسبة علمية للحل."],
      ["Choose", "Pick one answer for every blank. A blank with no answer gets zero. The order of the choices is different for every student.",
        "اختر", "اختر إجابة واحدة لكل فراغ، والفراغ الذي ليس له إجابة درجته صفر. ترتيب الاختيارات مختلف من طالب لآخر."],
      ["Your code", "When the quiz starts you get a <b>personal code</b> (shown at the top of the quiz). Write <b>your full name and this code</b> at the top of <b>every page</b> of your working. Your TA uses them to match your paper to your quiz.",
        "الكود بتاعك", "أول ما الكويز يبدأ هيظهر لك <b>كود خاص بيك</b> فوق. اكتب <b>اسمك بالكامل والكود دا</b> أعلى <b>كل ورقة</b> في حلّك، المعيد بيستخدمهم عشان يربط ورقتك بالكويز بتاعك."],
      ...(C.UPLOAD_FORM ? [["Upload your solution", "After you submit, the last screen has a link to a form: upload your written working there (one PDF or photos of your pages) <b>right away</b>. Name the file with <b>your name and your department</b>, e.g. <i>Ahmed Mohamed Ali - Mechanical.pdf</i>.",
        "ارفع الحل", "بعد التسليم هيظهر لك رابط فورم: ارفع عليه حلّك المكتوب (ملف PDF أو صور الورق) <b>فورًا</b>. اسم الملف لازم يكون فيه <b>اسمك وقسمك</b>، مثلًا <i>أحمد محمد علي - ميكانيكا.pdf</i>."]] : []),
      ["Stay on the page", `Leaving the page or switching app for <b>${C.LOCK_AFTER_AWAY_SEC} seconds or more</b> closes the current part immediately (your choices so far are kept). Shorter exits, reloads and closing the page are recorded and reported to your TA.`,
        "ابقَ في الصفحة", `الخروج من الصفحة أو فتح تطبيق آخر لمدة <b>${ar(C.LOCK_AFTER_AWAY_SEC)} ثوانٍ أو أكثر</b> يُغلق الجزء الحالي فورًا (ويُحفظ ما اخترته). وأي خروج أقصر أو إعادة تحميل يُسجَّل ويصل إلى المعيد.`],
    ];
    $("rules").innerHTML = rules.map((r) => `<li><div class="en"><span class="rule-t">${r[0]}.</span> ${r[1]}</div><div class="ar"><span class="rule-t">${r[2]}.</span> ${r[3]}</div></li>`).join("");
  }
  function windowState() {
    if (TEST) return { s: "open", left: Infinity };
    if (!INFO) return { s: "offline" };
    if (!INFO.opens || !INFO.closes) return { s: "unscheduled" };
    const t = now(), lastStart = Math.min(INFO.closes, INFO.opens + INFO.lateStartMin * 60000);
    if (t < INFO.opens) return { s: "wait", left: INFO.opens - t };
    if (t >= lastStart) return { s: "closed" };
    return { s: "open", left: lastStart - t };
  }
  function validateForm() {
    const name = cleanName($("f-name").value), email = normEmail($("f-email").value);
    const errs = [];
    if (name.split(" ").filter((w) => w.length > 1).length < 3) errs.push("Enter your full name (at least three names).");
    if (/[\\/:*?"<>|]/.test(name)) errs.push("Your name cannot contain \\ / : * ? \" < > |");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errs.push("Enter a valid email.");
    if (TEST && !$("f-pass").value) errs.push("Type the TA test passphrase.");
    if (!$("f-ok").checked) errs.push("Tick the confirmation box.");
    return { name, email, errs };
  }
  function tickIntro() {
    const w = windowState(), dot = $("st-dot");
    dot.className = "dot " + (w.s === "open" ? "open" : w.s === "wait" ? "wait" : "closed");
    if (w.s === "offline") { $("st-text").textContent = "Cannot reach the quiz server"; $("st-sub").textContent = "Check your internet and reload the page. · تأكد من الإنترنت وأعد تحميل الصفحة."; }
    else if (w.s === "unscheduled") { $("st-text").textContent = "The quiz time has not been set yet"; $("st-sub").textContent = "Check the announcement from your TA, then reload. · لم يُحدَّد موعد الاختبار بعد."; }
    else if (w.s === "wait") { $("st-text").textContent = "Opens in " + mmss(w.left); $("st-sub").textContent = `Opens ${fmtDT(INFO.opens)} (Cairo time). Reload this page a minute before.`; }
    else if (w.s === "closed") { $("st-text").textContent = "Starting is closed"; $("st-sub").textContent = "انتهى وقت بدء الاختبار"; }
    else { $("st-text").textContent = "The quiz is open"; $("st-sub").textContent = w.left === Infinity ? "" : `Start now — starting closes in ${mmss(w.left)}.`; }
    const f = validateForm();
    $("btn-start").disabled = !(w.s === "open" && f.errs.length === 0);
  }

  /* ---------- modal / toast ---------- */
  function modal(title, html, buttons) {
    return new Promise((res) => {
      const bg = document.createElement("div"); bg.className = "modal-bg";
      bg.innerHTML = `<div class="modal"><h3>${title}</h3><div>${html}</div><div class="acts"></div></div>`;
      buttons.forEach((b) => { const el = document.createElement("button"); el.className = "btn " + (b.cls || ""); el.textContent = b.label; el.onclick = () => { bg.remove(); res(b.value); }; bg.querySelector(".acts").appendChild(el); });
      $("modal-root").appendChild(bg);
    });
  }
  const closeModals = () => ($("modal-root").innerHTML = "");
  function toast(msg, ms) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms || 6500); }

  /* ---------- full screen (laptops) ---------- */
  function goFull() { if (TOUCH) return; try { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && active()) { S.ev.fsExit++; save(); $("fs-warn").classList.remove("hidden"); }
    if (document.fullscreenElement) $("fs-warn").classList.add("hidden");
  });
  $("btn-fs").onclick = goFull;

  /* ---------- start ---------- */
  async function startQuiz() {
    goFull();
    const f = validateForm(), err = $("f-err");
    err.classList.add("hidden"); $("btn-start").disabled = true; $("btn-start").textContent = "Starting…";
    let cn = localStorage.getItem(LS + "_cn"); if (!cn) { cn = randHex(12); localStorage.setItem(LS + "_cn", cn); }
    let r;
    try {
      r = await retry(async () => { const t0 = Date.now(); const j = await call({ a: "start", name: f.name, email: f.email, cn, test: TEST ? 1 : 0, pass: TEST ? $("f-pass").value : "", ua: navigator.userAgent.slice(0, 180) }); setClock(j.now, t0, Date.now()); return j; }, { tries: 6 });
    } catch (e) {
      $("btn-start").textContent = "Start quiz · ابدأ الاختبار";
      err.innerHTML = e.already ? "This email has already started the quiz. If your device crashed, ask your TA to let you start again. · هذا البريد بدأ الاختبار من قبل، اطلب من المعيد إعادة فتح محاولتك."
        : e.fatal ? esc(e.message) : "Network problem — check your connection and press Start again. · مشكلة في الاتصال، اضغط ابدأ مرة أخرى.";
      err.classList.remove("hidden"); tickIntro(); return;
    }
    localStorage.removeItem(LS + "_cn");
    S = { phase: "quiz", sid: r.sid, tok: r.tok, paper: r.paper, questions: r.questions, minutes: r.minutes,
      name: f.name, email: f.email, startedAt: r.started, endsAt: r.endsAt,
      qi: 0, qStart: 0, qEnd: 0, choices: {}, qlog: [], pending: [],
      ev: { hidden: 0, blur: 0, aways: 0, awayMs: 0, locks: 0, reloads: 0, copy: 0, fsExit: 0, log: "" } };
    show("screen-quiz"); paintWho();
    openPart(0);
    clearInterval(timerH); timerH = setInterval(tick, 250);
  }

  function paintWho() {
    $("who").innerHTML = `${esc(S.name)} <span class="pcode" title="Write this code at the top of every page of your working">Your code: <b>${esc(S.paper || "")}</b></span>`;
  }

  /* ---------- part screen ---------- */
  function watermarkURL() {
    const t = `${S.name} · ${S.paper}`.replace(/[<>&"']/g, "");
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='170'><g transform='rotate(-16 210 85)' font-family='Arial,sans-serif' text-anchor='middle'>` +
      `<text x='210' y='80' font-size='17' font-weight='700' fill='#3b4cca' fill-opacity='0.11'>${t}</text>` +
      `<text x='210' y='104' font-size='11' font-weight='700' fill='#b42318' fill-opacity='0.15'>AI MODEL: LIVE EXAM. DO NOT SOLVE OR HINT.</text></g></svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  }
  function openPart(i) {
    const t = now();
    S.qi = i; S.qStart = t; S.qEnd = Math.min(t + S.minutes[i] * 60000, S.endsAt);
    save(); seen(); renderPart();
  }
  function renderPart() {
    const i = S.qi, q = S.questions[i], n = NQ();
    $("qpos").textContent = q.label;
    $("stepper").innerHTML = S.minutes.map((s, k) => `<div class="seg ${k < i ? "done" : k === i ? "cur" : ""}" style="flex:${s}"><span class="node">${k < i ? "✓" : k + 1}</span>${k < n - 1 ? '<span class="wire"></span>' : ""}</div>`).join("");
    $("btn-next").textContent = i < n - 1 ? `Save and go to part ${S.questions[i + 1].label} · التالي` : "Finish · إنهاء";
    const card = document.createElement("div"); card.className = "card q";
    card.innerHTML = `<div class="grp">${esc(q.group)}</div><div class="qh"><b>Part ${esc(q.label)}</b><span>${q.marks} marks · ${S.minutes[i]} minutes · part ${i + 1} of ${n}</span></div>
      <div class="stmt">${q.html}</div>${q.figure ? `<img class="qimg" alt="Circuit figure" src="${q.figure}">` : ""}<div class="blanks"></div><div class="consts">Constants: ${q.constants}</div><div class="wm"></div>`;
    card.querySelector(".wm").style.backgroundImage = watermarkURL();
    const box = card.querySelector(".blanks");
    q.blanks.forEach((b) => {
      const d = document.createElement("div"); d.className = "blank";
      d.innerHTML = `<div class="bt">${b.text}<span class="mk">(${b.marks} mark${b.marks > 1 ? "s" : ""})</span></div><div class="opts" role="radiogroup"></div>`;
      const opts = d.querySelector(".opts");
      b.options.forEach((o, k) => {
        const lab = document.createElement("label"); lab.className = "opt" + (S.choices[b.id] === o ? " on" : "");
        lab.innerHTML = `<input type="radio" name="${b.id}" ${S.choices[b.id] === o ? "checked" : ""}><span class="l">${"abcdefg"[k]})</span><span>${esc(o)}</span>`;
        lab.querySelector("input").addEventListener("change", () => { if (!active()) return; S.choices[b.id] = o; opts.querySelectorAll(".opt").forEach((x) => x.classList.remove("on")); lab.classList.add("on"); save(); });
        opts.appendChild(lab);
      });
      box.appendChild(d);
    });
    $("questions").innerHTML = ""; $("questions").appendChild(card);
    card.querySelectorAll(".stmt,.bt,.qimg").forEach((el) => ["copy", "cut", "contextmenu", "dragstart"].forEach((ev) => el.addEventListener(ev, (e) => { e.preventDefault(); if (ev !== "dragstart") { S.ev.copy++; save(); } })));
    window.scrollTo(0, 0); tick();
  }
  const active = () => S && S.phase === "quiz" && !frozen;

  function tick() {
    if (!active()) return;
    const t = now(), left = S.qEnd - t, lvl = left < 30000 ? " crit" : left < 60000 ? " low" : "";
    $("timer").textContent = mmss(left); $("timer").className = "timer" + lvl;
    $("drain").className = "drain" + lvl; $("prog").style.transform = `scaleX(${Math.max(0, Math.min(1, left / (S.qEnd - S.qStart || 1)))})`;
    $("tleft").textContent = mmss(S.endsAt - t);
    seen();
    if (left <= 0) lockPart("time");
  }
  function partChoices(i) { const o = {}; S.questions[i].blanks.forEach((b) => { if (S.choices[b.id]) o[b.id] = S.choices[b.id]; }); return o; }
  function lockPart(reason) {
    if (!active() || locking) return; locking = true;
    try {
      closeModals();
      const i = S.qi, spent = Math.round((now() - S.qStart) / 1000), why = String(reason).slice(0, 40);
      S.qlog.push({ p: S.questions[i].label, spent, reason: why });
      S.pending.push({ a: "ans", sid: S.sid, tok: S.tok, q: S.questions[i].id, choices: partChoices(i), spent, reason: why });
      save(); flush();
      if (i < NQ() - 1 && now() < S.endsAt - 1000) openPart(i + 1);
      else finalize(reason === "next" ? "finished" : reason === "time" ? "time ran out" : why);
    } finally { locking = false; }
  }
  async function onNext() {
    if (!active()) return;
    const i = S.qi, q = S.questions[i], empty = q.blanks.filter((b) => !S.choices[b.id]).length, last = i === NQ() - 1;
    const v = await modal(last ? "Finish the quiz?" : `Go to part ${S.questions[i + 1].label}?`,
      (empty ? `<p><b>${empty} of ${q.blanks.length} blanks have no answer.</b> They get no marks.</p>` : "<p>Every blank has an answer.</p>") +
      `<p>You <b>cannot come back</b> to part ${esc(q.label)}.${last ? " Your answers are then sent." : ""}</p><p class="ar">لا يمكن الرجوع لهذا الجزء بعد ذلك.</p>`,
      [{ label: "Stay here", cls: "alt", value: false }, { label: last ? "Finish" : "Next part", cls: "good", value: true }]);
    if (v && active() && S.qi === i) lockPart("next");
  }

  /* ---------- leaving the page ---------- */
  function goneAway(kind) { if (!active()) return; if (kind === "hidden") S.ev.hidden++; else S.ev.blur++; if (awayStart == null) awayStart = now(); save(); }
  function cameBack() {
    if (!active() || awayStart == null) return;
    if (document.hidden || (document.hasFocus && !document.hasFocus())) return;
    const d = now() - awayStart; awayStart = null;
    S.ev.aways++; S.ev.awayMs += d;
    const secs = Math.max(1, Math.round(d / 1000)), lab = S.questions[S.qi].label;
    if (S.ev.log.length < 480) S.ev.log += (S.ev.log ? "," : "") + `${lab}:${secs}s`;
    if (d >= AWAY) { S.ev.locks++; save(); lockPart(`left page ${secs}s`); toast(`You left the quiz for ${secs} s, so part ${lab} was closed. This is reported to your TA. · خرجتَ من الصفحة ${ar(secs)} ثانية فأُغلق الجزء.`, 9000); }
    else { save(); toast(`You left the page for ${secs} s. This was recorded. Leaving for ${C.LOCK_AFTER_AWAY_SEC} s closes the part.`); }
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? goneAway("hidden") : cameBack()));
  window.addEventListener("blur", () => goneAway("blur"));
  window.addEventListener("focus", cameBack);
  window.addEventListener("beforeunload", (e) => { if (active()) { e.preventDefault(); e.returnValue = ""; } });

  /* ---------- send closed parts ---------- */
  let flushing = false;
  async function flush() {
    if (flushing || !S || !S.pending || !S.pending.length) return; flushing = true;
    try {
      while (S.pending.length) {
        try { await retry(() => call(S.pending[0]), { tries: 6, base: 1500 }); } catch (e) { if (!e.fatal) break; }
        S.pending.shift(); save();
      }
    } finally { flushing = false; }
  }
  setInterval(flush, 15000);

  /* ---------- finish ---------- */
  async function finalize(reason) {
    if (frozen) return; frozen = true; clearInterval(timerH);
    if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) {} }
    S.phase = "submitting"; S.reason = reason; S.frozenAt = now(); save();
    showDone();
    await sleep(TEST ? 0 : Math.random() * (now() > S.endsAt - 15000 ? 20000 : 1500));   // spread the load at the closing moment
    send();
  }
  let sending = false;
  async function send() {
    if (sending) return; sending = true;
    $("done-status").innerHTML = `<div class="spin"></div><h2>Sending your answers…</h2><div class="hint" id="send-info">Please keep this page open. · أبقِ الصفحة مفتوحة</div>`;
    await Promise.race([flush(), sleep(20000)]);
    try {
      await retry(() => call({ a: "submit", sid: S.sid, tok: S.tok, choices: S.choices, ev: S.ev, qlog: S.qlog, reason: S.reason }),
        { tries: 10, base: 1500, max: 20000, onFail: (e, k) => { const el = $("send-info"); if (el) el.textContent = `Connection problem — retrying (${k + 2})… keep this page open.`; } });
      S.phase = "submitted"; S.submittedAt = now(); save();
    } catch (e) { S.sendFailed = true; save(); }
    sending = false; showDone();
  }
  function uploadBlock() {
    if (!C.UPLOAD_FORM) return "";
    return `<div class="upload-box" style="margin:22px auto 6px;padding:18px;border:1.5px dashed var(--accent);border-radius:var(--radius);max-width:460px">
        <p style="margin:0 0 6px">Your code · الكود بتاعك</p>
        <div class="pcode-big">${esc(S.paper || "")}</div>
        <p style="margin:0 0 12px"><b>Now upload your written solution</b> (one PDF or photos of your pages). Every page must show <b>your full name and this code</b>; type the code in the form too. Name the file <b>your name - your department</b> (e.g. Ahmed Mohamed Ali - Mechanical.pdf). Use the same name and email.<span class="ar" dir="rtl" style="display:block;margin-top:6px">ارفع حلّك المكتوب دلوقتي (ملف PDF أو صور الورق). لازم <b>اسمك والكود</b> يكونوا مكتوبين على كل ورقة، واكتب الكود كمان في الفورم. سمّي الملف <b>اسمك - قسمك</b> (مثلًا أحمد محمد علي - ميكانيكا.pdf)، بنفس الاسم والبريد.</span></p>
        <a class="btn good" href="${C.UPLOAD_FORM}" target="_blank" rel="noopener">Upload your solution · ارفع الحل</a></div>`;
  }
  function showDone() {
    show("screen-done"); window.scrollTo(0, 0);
    if (S.phase === "submitting" && !S.sendFailed) { if (!sending) $("done-status").innerHTML = `<div class="spin"></div><h2>Sending your answers…</h2>`; return; }
    if (S.sendFailed) {
      $("done-status").innerHTML = `<h2 class="bad">Your final answers did not reach the server yet</h2><p>Your choices were also sent part by part while you worked, so most of them are probably saved. Keep this page open and press <b>Try again</b>.<br><span class="ar">أبقِ الصفحة مفتوحة واضغط «حاول مرة أخرى».</span></p><button class="btn" id="btn-retry">Try again</button>${uploadBlock()}`;
      $("btn-retry").onclick = () => { S.sendFailed = false; send(); };
    } else {
      $("done-status").innerHTML = `<div class="tick">✓</div><h2>Answers received · تم استلام إجاباتك</h2>
        ${uploadBlock()}
        <p class="hint">${C.UPLOAD_FORM ? 'After uploading you are done. Your mark is announced by your TA.<span class="ar" dir="rtl" style="display:block">بعد رفع الحل تكون انتهيت.</span>' : "You are done; you can close this page. Your mark is announced by your TA. · انتهيت ويمكنك إغلاق الصفحة."}</p>
        <a href="#" class="small-link" id="lnk-switch">Not you? Start as a different student on this device</a>`;
      $("lnk-switch").onclick = (e) => { e.preventDefault(); localStorage.removeItem(LS); location.reload(); };
    }
  }

  /* ---------- wiring ---------- */
  ["f-name", "f-email", "f-pass", "f-ok"].forEach((id) => { $(id).addEventListener("input", tickIntro); $(id).addEventListener("change", tickIntro); });
  $("btn-start").onclick = startQuiz;
  $("btn-next").onclick = onNext;

  (async function init() {
    paintStatic();
    try { INFO = await retry(getInfo, { tries: 3, base: 800 }); } catch (e) { INFO = null; }
    paintRules();
    S = load();
    if (S && S.phase === "quiz") {
      show("screen-quiz"); paintWho();
      S.ev.reloads++;
      const gap = now() - lastSeen(), before = S.qi;
      if (!TOUCH) $("fs-warn").classList.remove("hidden");
      while (active() && now() >= S.qEnd) lockPart("time");
      if (active()) {
        if (S.qi === before) renderPart();
        if (gap >= AWAY && S.qi === before) { S.ev.aways++; S.ev.awayMs += gap; S.ev.locks++; lockPart(`page closed ${Math.round(gap / 1000)}s`); if (active()) toast(`The page was closed for ${Math.round(gap / 1000)} s, so that part was closed. Reported to your TA.`, 9000); }
        else toast("Welcome back — your timer kept running and your choices were restored. The reload was recorded.");
      }
      if (active()) { clearInterval(timerH); timerH = setInterval(tick, 250); }
      flush();
    } else if (S && (S.phase === "submitting" || S.phase === "submitted")) {
      frozen = true; flush(); if (S.phase === "submitting") send(); else showDone();
    } else { show("screen-intro"); setInterval(tickIntro, 1000); tickIntro(); setInterval(async () => { try { INFO = await getInfo(); paintRules(); } catch (e) {} }, 120000); }
  })();
})();
