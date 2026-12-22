/* ============================================================
   Physics Quiz 2 (Credit) · settings for credit.html
   The quiz time, the questions and the answer key are NOT here:
   they live in your private Apps Script (CreditQuiz2.gs).
   ============================================================ */
window.CREDIT_CONFIG = {
  COURSE: "Physics · Credit",

  /* Paste the /exec URL of your CreditQuiz2 web app here (Deploy → New deployment → Web app). */
  CREDIT_ENDPOINT: "https://script.google.com/macros/s/AKfycbzqImZUmQumAZNxxLvsEy4xwbt1dMjNsS58fg42mb2uh-tF4zSgx6xRz_jwvrR17N0s/exec",

  /* Google Form where students upload their written solution after the quiz (shown on the last screen). Leave "" to hide it. */
  UPLOAD_FORM: "https://docs.google.com/forms/d/e/1FAIpQLSc7R0t8z46_e1cTba0-vjSsPGQhkVk8T87uOHQw3FzJ0MG4AA/viewform",

  /* Leaving the page / switching app for at least this many seconds closes the current part. */
  LOCK_AFTER_AWAY_SEC: 10
};
