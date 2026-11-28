/* ============================================================
   Physics – Quiz (Chapters 4 & 5)  ·  CONFIGURATION
   The only file you normally need to edit (see SETUP.md).
   ============================================================ */
window.SSQ_CONFIG = {
  QUIZ_TITLE: "Physics Quiz — Capacitance, Current & DC Circuits",
  COURSE: "Physics",
  CHAPTERS: "Chapters 4 & 5",

  /* ---- Quiz time: set it on the admin page → Quiz settings. These two lines are used ONLY when Firebase is not
     set up (local demo). ---- */
  OPENS_AT:  "2026-11-30T21:00:00+02:00",
  CLOSES_AT: "2026-11-30T21:25:00+02:00",   // hard stop for everybody

  /* One question at a time, no going back. Seconds per question (Q1..Q5). Total = 20 min. */
  QUESTION_SEC: [210, 210, 240, 240, 300],

  /* Leaving the page / switching app for at least this many seconds closes the current question. */
  LOCK_AFTER_AWAY_SEC: 10,

  UPLOAD_MIN: 10,          // minutes allowed after submitting to upload the PDF
  MAX_UPLOAD_MB: 10,       // the single PDF

  /* ---- Form drop-downs: edit to your real sections / TAs (keep the same SECTIONS in apps-script/Code.gs) ---- */
  SECTIONS: ["Section 1","Section 2","Section 3","Section 4","Section 5","Section 6","Section 7","Section 8","Section 9","Section 10"],
  TAS: ["TA 1 (edit me)","TA 2 (edit me)","TA 3 (edit me)","TA 4 (edit me)"],

  /* ---- Optional: only accept these e-mail domains, e.g. ["fci.bu.edu.eg"]. Empty = accept any. ---- */
  ALLOWED_EMAIL_DOMAINS: [],

  /* ---- Used only by test mode (index.html?test=1) and the local demo. The real quiz uses a secret kept in the
         database, released only when the quiz opens (created automatically the first time you save a quiz time). ---- */
  SALT: "phys-ch45-quiz-2026",

  /* ---- Firebase (answers database). Leave apiKey empty to run in local DEMO mode. ---- */
  FIREBASE: {
    apiKey: "AIzaSyD3-XDHOeU8IyzoMK3QJFnhQ4avM0nUbhY",
    projectId: "physics-quiz-ch4-5"
  },

  /* ---- Google Drive upload receivers: the Web-app URLs of apps-script/Code.gs, one per TA account
         (2–4 URLs spread the load of 1500 uploads). Empty = PDFs are not stored (demo). ---- */
  UPLOAD_ENDPOINTS: [
    "https://script.google.com/macros/s/AKfycbz3nOotNwxTfbJCU5hzNli6jxKeBNaGt-7rNxFdCapvOiW4PQb2Saabs_hnr45xI4da/exec",   // Marim
    // "paste TA 2's /exec link here",
    // "paste TA 3's /exec link here",
  ],
  DRIVE_FOLDER_URL: "https://drive.google.com/drive/folders/1w4mIqrNPol8qLSmyYryyWh9FNlWVE7tH"     // link to the shared solutions folder, shown on the admin page
};
