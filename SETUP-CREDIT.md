# Physics Quiz 2 (Credit): خطوات التشغيل

## 1) السيرفر (مرة واحدة، ومش بيترفع على GitHub)
1. اعملي Google Sheet جديد باسم: Physics Credit Quiz 2 – Results
2. من الشيت: Extensions ← Apps Script. امسحي الموجود، والصقي ملف CreditQuiz2.gs كله، واعملي Save.
3. في أول الملف:
   - اكتبي ميعاد الكويز في OPENS_AT و CLOSES_AT بتوقيت القاهرة، مثلًا '2026-12-28T20:00:00+02:00'.
   - غيّري TEST_PASS.
4. اختاري الدالة setup واضغطي Run، ووافقي على الصلاحيات.
5. اعملي Deploy ← New deployment ← Web app:
   - Execute as: Me
   - Who has access: Anyone
   - انسخي لينك ‎/exec.
6. لو غيّرتي أي حاجة بعد كده: Deploy ← Manage deployments ← ✎ ← Version: New version ← Deploy. اللينك مش بيتغير.

## 2) الموقع (GitHub)
1. ارفعي الملفات اللي في فولدر site على الريبو physics-quiz بنفس الأماكن:
   - credit.html
   - credit-config.js
   - js/credit.js
2. حطي لينك ‎/exec في CREDIT_ENDPOINT جوه credit-config.js.
3. لينك الطلاب: ‎https://maryamwahba.github.io/physics-quiz/credit.html

## 3) قبل الكويز
افتحي credit.html?test=1 واكتبي TEST_PASS، وجربي محاولة كاملة. محاولات الاختبار بتتسجل TEST.

## 4) بعد الكويز
- من الشيت: Credit quiz ← Build results. شيت Results فيه لكل طالب:
  - أقرب اسم ليه في كشف الـ Credit، وكوده
  - اختياره في كل فراغ ✔ أو ✘
  - الدرجة من 16
  - الخروج من الصفحة
- لو جهاز طالب وقع: Credit quiz ← Let a student start again.
- عشان تشوفي مفتاح الإجابة: Credit quiz ← Show answer key.
