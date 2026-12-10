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

  UPLOAD_MIN: 30,          // minutes allowed after submitting to upload the PDF
  MAX_UPLOAD_MB: 100,       // the single PDF

  /* ---- Form drop-downs: edit to your real sections / TAs (nothing else needs changing) ---- */
  SECTIONS: ["Section 1","Section 2","Section 3","Section 4","Section 5","Section 6","Section 7","Section 8","Section 9","Section 10","Section 11","Section 12","Section 13","Section 14","Section 15","Section 16","Section 17","Section 18","Section 19","Section 20","Section 21","Section 22","Section 23","Section 24","Section 25","Section 26","Section 27","Section 28","Section 29","Section 30","Section 31","Section 32","Section 33","Section 34","Section 35","Section 36","Section 37","Section 38","Section 39","Section 40","Section 41","Section 42","Section 43","Section 44","Section 45","Section 46","Section 47","Section 48","Section 49","Section 50","Section 51","Section 52"],
  TAS: ["Marim Mahmoud","Mennatuallah Nabil","Mariam Moaz","Abdallah Adel","Aliaa Hesham","Yasmeen Mohamed"],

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
    "https://script.google.com/macros/s/AKfycbzK6dFAVYGB5lASzmiSeaabIWgCJoJX2evrv1K3ARFjOVjIuXHZsgzC9v4YsolWBqha/exec",   // Marim
    // "paste TA 2's /exec link here",
    // "paste TA 3's /exec link here",
  ],
  DRIVE_FOLDER_URL: "https://drive.google.com/drive/folders/1w4mIqrNPol8qLSmyYryyWh9FNlWVE7tH"     // link to the shared solutions folder, shown on the admin page
};
