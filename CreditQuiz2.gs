/**
 * Physics Quiz 2 (Credit) — server
 * ------------------------------------------------------------------------------------------------
 * PRIVATE. This file holds the questions and the ANSWER KEY. It lives only inside your Google account
 * (Apps Script source is never visible to students). Do NOT put it on GitHub.
 *
 * What it does
 *   • tells the quiz page when the quiz opens/closes (your settings below, checked on Google's clock)
 *   • gives the questions to a student only after the quiz opens, and only once per email
 *   • records every answer the moment a question closes, and the final submission
 *   • builds the "Results" sheet with the MCQ score from the key below (menu: Credit quiz → Build results)
 *
 * Install (one time, ~5 minutes)
 *   1. Google Drive → New → Google Sheets → name it "Physics Credit Quiz 2 – Results".
 *   2. In that sheet: Extensions → Apps Script → delete what is there → paste this whole file → Save.
 *   3. Choose  setup  in the function list → Run → allow the permissions.
 *   4. Deploy → New deployment → type: Web app → Execute as: Me · Who has access: Anyone → Deploy → copy the /exec URL.
 *   5. Paste that URL into credit-config.js on GitHub (CREDIT_ENDPOINT).
 *   After changing anything below: Deploy → Manage deployments → ✎ → Version: New version → Deploy (the URL stays the same).
 */

/* =================== SETTINGS (edit) =================== */
const SET = {
  TITLE: 'Physics Quiz 2 — Credit',
  // Cairo time. Leave '' until you know the time: the page then says "time not set yet".
  OPENS_AT:  '',            // e.g. '2026-12-28T20:00:00+02:00'
  CLOSES_AT: '',            // hard stop for everybody, e.g. '2026-12-28T20:40:00+02:00'
  ITEM_MIN: [4, 3, 3, 5, 4, 3, 4, 4],   // minutes for each of the 8 question parts (total 30)
  LATE_START_MIN: 10,       // students may start up to this many minutes after OPENS_AT
  TEST_PASS: 'credit-test-2026',   // TAs type this on  credit.html?test=1  (change it)
  SALT: 'credit-q2-7f3a9c'         // seeds each student's option order; do not change once students start
};

/* =================== QUESTIONS (no answers here) =================== */
const CONSTANTS = 'ε<sub>0</sub> = 8.85×10<sup>−12</sup> F/m · e = 1.6×10<sup>−19</sup> C · m<sub>e</sub> = 9.1×10<sup>−31</sup> kg · m<sub>p</sub> = 1.67×10<sup>−27</sup> kg · μ<sub>0</sub> = 4π×10<sup>−7</sup> T·m/A · g = 9.8 m/s<sup>2</sup>';
const MATERIALS_TABLE = '<table class="mat"><tr><th>Material</th><td>Bakelite</td><td>Fused quartz</td><td>Mylar</td><td>Nylon</td><td>Paper</td><td>Polystyrene</td><td>Pyrex glass</td></tr><tr><th>κ</th><td>4.9</td><td>3.78</td><td>3.2</td><td>3.4</td><td>3.7</td><td>2.56</td><td>5.6</td></tr></table>';
const QUESTIONS = [
  { id: 'q1', group: 'Question 1 · Capacitance & dielectrics', label: '1-a', marks: 2,
    html: 'An air-filled spherical capacitor is constructed with inner- and outer-shell radii of 7 cm and 14 cm, respectively.',
    blanks: [
      { id: 'q1a', marks: 1, text: 'The capacitance of the device is … pF.', options: ['12.2', '13.7', '14.5', '15.6'] },
      { id: 'q1b', marks: 1, text: 'The potential difference ΔV between the spheres that results in a 4 μC charge on the capacitor is … kV.', options: ['257', '275', '157', '175'] } ] },
  { id: 'q2', group: 'Question 1 · Capacitance & dielectrics', label: '1-b', marks: 2,
    html: 'The voltage across an air-filled parallel-plate capacitor is measured to be 85 V. When a dielectric is inserted and completely fills the space between the plates, the voltage drops to 25 V.' + MATERIALS_TABLE,
    blanks: [
      { id: 'q2a', marks: 1, text: 'The dielectric constant of the inserted material is …', options: ['2.56', '3.4', '4.9', '5.6'] },
      { id: 'q2b', marks: 1, text: 'Can you identify the dielectric? If so, what is it?', options: ['Bakelite', 'Fused quartz', 'Mylar', 'Nylon', 'Paper', 'Polystyrene', 'Pyrex glass'] } ] },
  { id: 'q3', group: 'Question 2 · Current, circuits & magnetism', label: '2-a', marks: 2,
    html: 'The quantity of charge <i>q</i> (in coulombs) that has passed through a surface of area 2 cm<sup>2</sup> varies with time according to <i>q</i> = 4<i>t</i><sup>3</sup> + 5<i>t</i> + 6, where <i>t</i> is in seconds.',
    blanks: [
      { id: 'q3a', marks: 1, text: 'The instantaneous current through the surface at <i>t</i> = 1 s is … A.', options: ['20', '17', '14', '11'] },
      { id: 'q3b', marks: 1, text: 'The current density at <i>t</i> = 1 s is … kA/m<sup>2</sup>.', options: ['85', '75', '65', '50'] } ] },
  { id: 'q4', group: 'Question 2 · Current, circuits & magnetism', label: '2-b', marks: 2, figure: true,
    html: 'A battery with ε = 6.00 V and no internal resistance supplies current to the circuit shown in the figure. When the double-throw switch S is open as shown, the current in the battery is 1 mA. When the switch is closed in position <i>a</i>, the current in the battery is 1.2 mA. When the switch is closed in position <i>b</i>, the current in the battery is 2 mA.',
    blanks: [
      { id: 'q4a', marks: 2, text: 'The three resistances <i>R</i><sub>1</sub>, <i>R</i><sub>2</sub> and <i>R</i><sub>3</sub>, respectively, are … kΩ.', options: ['2, 6, and 10', '1, 3, and 5', '2, 4, and 6', '1, 2, and 3'] } ] },
  { id: 'q5', group: 'Question 2 · Current, circuits & magnetism', label: '2-c', marks: 2,
    html: 'An electron moves in a circular path perpendicular to a uniform magnetic field with a magnitude of 2 mT. The speed of the electron is 1.5×10<sup>7</sup> m/s.',
    blanks: [
      { id: 'q5a', marks: 1, text: 'The radius of the circular path is … m.', options: ['0.057', '0.043', '0.035', '0.028'] },
      { id: 'q5b', marks: 1, text: 'The time interval required to complete one revolution is … s.', options: ['1.08×10⁻⁸', '1.35×10⁻⁸', '1.79×10⁻⁸', '2.05×10⁻⁸'] } ] },
  { id: 'q6', group: 'Question 2 · Current, circuits & magnetism', label: '2-d', marks: 2,
    html: 'A 50-turn circular coil of radius 5 cm can be oriented in any direction in a uniform magnetic field having a magnitude of 0.5 T. The coil carries a current of 25 mA.',
    blanks: [
      { id: 'q6a', marks: 2, text: 'The magnitude of the maximum possible torque exerted on the coil is … N·m.', options: ['4.91×10⁻³', '3.58×10⁻³', '2.37×10⁻³', '1.36×10⁻³'] } ] },
  { id: 'q7', group: 'Question 3 · Inductance', label: '3-a', marks: 2,
    html: 'A solenoid of radius 2.5 cm has 400 turns and a length of 20 cm.',
    blanks: [
      { id: 'q7a', marks: 1, text: 'Its inductance is … mH.', options: ['1.23', '1.97', '2.31', '2.89'] },
      { id: 'q7b', marks: 1, text: 'The rate at which the current must change through it to produce an emf of 75 mV is … A/s.', options: ['38', '40', '42', '44'] } ] },
  { id: 'q8', group: 'Question 3 · Inductance', label: '3-b', marks: 2,
    html: 'A 12 V battery is connected into a series circuit containing a 10 Ω resistor and a 2 H inductor.',
    blanks: [
      { id: 'q8a', marks: 1, text: 'The time interval for the current to reach 50% of its final value is … s.', options: ['0.26', '0.22', '0.18', '0.14'] },
      { id: 'q8b', marks: 1, text: 'The time interval for the current to reach 63% of its final value is … s.', options: ['0.24', '0.22', '0.20', '0.18'] } ] }
];

/* =================== ANSWER KEY (model answer, Dr's red marks) =================== */
const KEY = {
  q1a: '15.6', q1b: '257',
  q2a: '3.4', q2b: 'Nylon',
  q3a: '17', q3b: '85',
  q4a: '1, 2, and 3',
  q5a: '0.043', q5b: '1.79×10⁻⁸',
  q6a: '4.91×10⁻³',
  q7a: '1.97', q7b: '38',
  q8a: '0.14', q8b: '0.20'
};

/* Credit students (from كشوف الرصد → Credit): code → official name. Used only to show the closest official name in Results. */
const ROSTER = {"25101443": "ابراهيم سامي يحي سيد احمد هدي", "26101480": "احمد حسن حمزه محمد عامر", "25101440": "احمد ممدوح عاشور مصطفى محمد شرباش", "26101757": "ادهم احمد سيداحمد محمد", "26101758": "اسلام محروس ابو المجد محمد", "22100138": "ايمان احمد محمد ابراهيم السيد سعيد", "25101874": "سعيد احمد السعيد لطف الله", "23100002": "سهيله محمد محمود عبدالواحد", "25101877": "عبدالرحمن جهاد لطفي محمد البنا", "26102121": "عبدالرحمن خالد السيد بيومي السيد", "26102061": "عبدالرحمن محمد عبادي توفيق", "26101530": "عبدالفتاح عبدالهادى عبدالفتاح عبدالحسيب", "24102118": "علاء ناصر جابر احمد الجمال", "24102229": "عمار خالد السيد محمد", "24102188": "مازن عمرو ربيع عبد الفتاح النجار", "26101503": "محمد احمد عبدالدايم عامر", "26102084": "محمد رضا محمد موسي", "24100576": "محمد رمضان رفاعي محمود عمرو", "22100096": "محمد محمود عبد المولى العباسى", "26101581": "محمود مصطفى محمود هواري", "23100057": "مريم مسعد عبدالله حسن محمد", "25102534": "يوسف محمد شحاته محمد الصعيدي", "26101541": "يوسف مدحت سامى محمد اسماعيل", "26101478": "ابراهيم محمد ابراهيم محمد القصراوي", "26102117": "احمد السيد محمد سيد رجب", "26101517": "احمد امجد احمد مصطفي شعيب", "26101571": "احمد حازم عاطف مصطفى جعفر", "26102075": "احمد حسام محمود محمد مشالي", "26101481": "احمد عاطف السيد سليمان السيد", "26101482": "احمد عبدالفتاح محمد عبدالفتاح غانم", "26101596": "احمد عبدالوهاب عبده عبدالباقى محمود", "26101519": "احمد عمرو سيد ابوزيد", "26101756": "أحمد محمد أحمد محمد عبدالدايم", "26101544": "أحمد محمد السيد محمد", "25100095": "احمد محمد عبد الفتاح عبد اللطيف عبد البارى", "26101484": "احمد هاني السيد عبدالعال الصبروط", "26101570": "أحمد وليد شوقي عبدالفتاح تركي", "26102051": "أحمد يحى زكريا محمد", "26101485": "احمد يسن لطفي يسن ابراهيم", "26101486": "ادم سامح محمد المرسي ابو العلا", "26101488": "اسامه عبدالوهاب عبدالعظيم ابوالفتوح احمد", "26100175": "الحسين اسامه محمود حسين عبدالرازق", "26101546": "امنيه ابراهيم محمد عطية السيد", "26101584": "أمير أحمد سمير صابر", "26100194": "اياد عصام عبداللطيف حسنين على", "26101520": "اياد وليد احمد سليمان عبدالكريم", "26102125": "بسنت ايهاب محمد السيد احمد", "26101522": "بيجاد كريم عيد محمد", "26101547": "جنى محمد سيد أحمد ابراهيم", "26100225": "جنى مصطفى محمد حسن ابراهيم", "26100227": "جوده ايمن جوده السيد فاضل", "26102052": "جودى احمد حامد محمد", "26102108": "حامد حسام الدين عبد السلام حامد محمد", "26101549": "حسام محمد فتحي محمد", "26101550": "حسن تامر حسن محمود جوده", "26102126": "حسين محمد حسين عثمان", "26101759": "حسين وليد حسين محمد", "26101491": "خالد اشرف عبدالوهاب مصطفى العدل", "26101761": "دينا رأفت أحمد فوزي زكي", "26101762": "رغده ابراهيم محمود احمد", "26101525": "رقيه بشير عبدالرؤف على عبدالكريم", "26101493": "روان اسامة يوسف ابوالسعود حسين", "26100298": "ريم رضا فؤاد كامل بيومى", "26101494": "زياد أشرف محمد سلامة محمد", "26102120": "زياد عصام علي حسين", "26101495": "زياد مصطفى السعيد هلال على", "26100327": "سعيد علاء الدين عبدالمنعم موسى محمد", "26101954": "سلمى محمد احمد حسين", "26102053": "سلمي محمود اسماعيل محمد", "26101551": "سلمي محمود راضي محمد طلحه", "26101763": "سما ايمن محمد عبد النبى", "26101765": "سيف محمد عبد العظيم محمود فرج", "26100369": "شريف احمد الشحات ابراهيم الشحات", "26101528": "صابر سلمان صابر بخيت", "26101573": "عادل محمد مصطفى مصطفى شعبان", "26101496": "عبد الرحمن محمد فتحي عبدالمجيد علي", "26101767": "عبد العزيز مصطفى العزب عبد العزيز خضره", "26101574": "عبد الله السيد رمضان احمد", "26102054": "عبد الله محمد مسعد فرج", "26101497": "عبدالرحمن ابراهيم زكريا محمد", "26101498": "عبدالرحمن السيد احمد السيد جاب الله", "26101768": "عبدالرحمن محمد حسن علي عبدالرحمن", "26101499": "عبدالرحمن محمد عبدالرحمن عبداللطيف", "26102127": "عبدالرحمن محمد فتحي علي جابر", "26101556": "عبدالرحمن محمود صلاح الدين محمد ابراهيم البغدادي", "26101576": "عبدالرحمن محمود عبدالله سعد محمد السويفي", "26101769": "عبدالرحمن هاني شاكر عبدالعاطي بركه", "26102131": "عبدالله حمدي محمد السعيد", "26101753": "عبدالله شربي حسني عبدالوهاب محمد", "26101770": "عبدالله فتاح محمد حفنى", "26101557": "عبدالله منصور عبدالله منصور عوض محمد شحات", "26101500": "عبدالله وليد عبدالله احمد", "26102071": "عبدالله ياسر ساعي مصطفي", "26102056": "عزت محمد عزت محمد", "26100525": "عمر على البكرى عبدالفتاح عباس", "26102062": "عمر عماد عيسى عطوه عوض الله", "26101559": "عمر وليد فراج عبدالقادر", "26101771": "فيلوباتير ايليا لوندي جوده", "26102057": "كريم ايمن سامي عامر عبدالهادي", "26101501": "كريم عماد سمير عبدالغني", "26101561": "مازن خالد سعيد عبدالقادر", "26102072": "محمد احمد احمد حسانين احمد دبور", "26101772": "محمد أنور لطفى علي رجب", "26101504": "محمد رضا ابراهيم ابراهيم", "26102122": "محمد ريحان محمد احمد", "26102137": "محمد طارق عبد الحميد الطوخى سلام", "26101564": "محمد عبدالعظيم الهادي عبدالجليل", "26101774": "محمد عز محمد عبد الحكم", "26101505": "محمد عصام كمال ابراهيم السيد دياب", "26101775": "محمد عماد توفيق يوسف شرف", "26101506": "محمد محمود سيد أحمد عبدالمعطي عبيد", "26101776": "محمد منير احمد منصور", "26102064": "محمد وليد ابراهيم كامل", "26101508": "محمود أحمد محمود العطار", "26102123": "محمود اسامه محمد عبدالعزيز", "26102128": "محمود سلامه حامد سليمان الاخرس", "26100765": "محمود صبرى محمود احمد المهدى", "26102078": "مروان ابراهيم سيد ابراهيم صيام", "26101755": "مريم ايمن عبد العظيم بدوي", "26100819": "مصطفى محمد السيد عفيفى بحبح", "26101566": "معاذ محمد احمد حسن زهره", "26101396": "ملك محمد فراج عبدالفتاح بدر البيشى", "26101567": "منصور محمد رفعت محمود محمد ابو سقيره", "26102067": "منير عز منير عزيز", "26102073": "مورا ابراهيم عيد حنا زكى", "26101510": "نور اسلام ابراهيم قاسم", "26101511": "نوران احمد محمد احمد بركات", "26101512": "نورسين السيد خيري علي", "26101513": "وعد اسلام محمد مصطفي", "26101514": "ياسين محمد احمد عبدالله", "26102068": "يوسف اشرف سعد عبدالغنى", "26101777": "يوسف شعبان ابراهيم مصلحى", "25101894": "احمد علاء محمد السطوحي", "25102531": "محمد حسام علي محمد حسانين", "25101490": "محمد عصام لطفي حافظ عبدالحميذ", "26101539": "مروان دكتور عبدالحميد محمد", "24102237": "أروى أسامة فاروق أبو راضى", "25102426": "اسراء حسن سعد رمضان السيد يسن", "25101898": "جميلة سمير عبد الحميد عبد السلام ابو حلابة", "25101380": "جنا احمد محمد رفعت احمد", "25102525": "جوزيف جون طلعت لطفى", "25102430": "زياد سمير عبد الحميد ابو حلابة", "25101392": "زينب احمد امين مهدى", "24102199": "محمد جميل عبدالله محمد ابراهيم", "25102248": "مصطفى نورالدين عبدالعزيز عراقى محمد", "25101425": "يوسف أحمد سعيد ابراهيم عبدالعال"};

const FIGURE_PNG = 'data:image/png;base64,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';

/* =================== web app =================== */
function doGet(e) {
  const a = (e && e.parameter && e.parameter.a) || 'info';
  if (a === 'info') return json_(info_());
  return json_({ ok: false, error: 'unknown request' });
}

function doPost(e) {
  let d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return json_({ ok: false, fatal: true, error: 'bad request' }); }
  try {
    if (d.a === 'start') return json_(start_(d));
    if (d.a === 'ans') return json_(answer_(d));
    if (d.a === 'submit') return json_(submit_(d));
    if (d.a === 'check') return json_(checkPass_(d));
    return json_({ ok: false, fatal: true, error: 'unknown request' });
  } catch (err) {
    return json_({ ok: false, error: 'server: ' + String(err && err.message || err) });   // not fatal: the page retries
  }
}

function info_() {
  const o = SET.OPENS_AT ? Date.parse(SET.OPENS_AT) : null, c = SET.CLOSES_AT ? Date.parse(SET.CLOSES_AT) : null;
  return { ok: true, title: SET.TITLE, opens: o, closes: c, lateStartMin: SET.LATE_START_MIN, now: Date.now(),
    items: QUESTIONS.map(function (q, i) { return { label: q.label, minutes: SET.ITEM_MIN[i], marks: q.marks }; }),
    marks: QUESTIONS.reduce(function (s, q) { return s + q.marks; }, 0) };
}

function isTest_(d) { return (d.test === 1 || d.test === '1' || d.test === true) && String(d.pass || '') === SET.TEST_PASS; }
function checkPass_(d) { return isTest_(Object.assign({}, d, { test: 1 })) ? { ok: true } : { ok: false, fatal: true, error: 'wrong passphrase' }; }

function start_(d) {
  const test = isTest_(d);
  if ((d.test === 1 || d.test === '1') && !test) return { ok: false, fatal: true, error: 'wrong test passphrase' };
  const name = clean_(d.name, 120), email = String(d.email || '').trim().toLowerCase();
  if (name.split(' ').length < 2) return { ok: false, fatal: true, error: 'full name missing' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, fatal: true, error: 'bad email' };
  const now = Date.now(), cn = String(d.cn || '').slice(0, 40);
  const sid = sidOf_(email), paper = paperOf_(email), props = PropertiesService.getScriptProperties();
  let rec = null, fresh = false;
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const prev = props.getProperty('A_' + sid);
    if (prev && !test) {
      rec = JSON.parse(prev);
      // the same browser retrying after a lost reply gets its attempt back; anyone else is refused
      if (!cn || cn !== rec.cn) return { ok: false, fatal: true, already: true, error: 'This email has already started the quiz.' };
    } else {
      if (!test) {
        if (!SET.OPENS_AT || !SET.CLOSES_AT) return { ok: false, fatal: true, error: 'The quiz time has not been set yet.' };
        const o = Date.parse(SET.OPENS_AT), c = Date.parse(SET.CLOSES_AT);
        if (now < o - 5000) return { ok: false, fatal: true, error: 'The quiz has not opened yet.' };
        if (now > c) return { ok: false, fatal: true, error: 'The quiz is closed.' };
        if (now > o + SET.LATE_START_MIN * 60000) return { ok: false, fatal: true, error: 'Starting is no longer allowed (more than ' + SET.LATE_START_MIN + ' minutes after the start time). Contact your TA.' };
      }
      rec = { tok: Utilities.getUuid().replace(/-/g, ''), cn: cn, started: now, name: name, test: test ? 1 : 0 };
      props.setProperty('A_' + sid, JSON.stringify(rec)); fresh = true;
    }
  } finally { lock.releaseLock(); }
  if (fresh) sheetAppend_('Attempts', [stamp_(now), name, email, officialName_(name), paper, sid, test ? 'TEST' : '', clean_(d.ua, 180)]);
  const total = SET.ITEM_MIN.reduce(function (s, m) { return s + m; }, 0) * 60000;
  const endsAt = test ? rec.started + total : Math.min(rec.started + total, Date.parse(SET.CLOSES_AT));
  return { ok: true, sid: sid, tok: rec.tok, paper: paper, started: rec.started, endsAt: endsAt, now: now, resumed: !fresh,
    questions: buildFor_(email), minutes: SET.ITEM_MIN };
}

/* the questions for one student: same text for everybody, options shuffled per student (seeded by the email) */
function buildFor_(email) {
  const rnd = rng_(email + '|' + SET.SALT);
  return QUESTIONS.map(function (q) {
    return { id: q.id, group: q.group, label: q.label, marks: q.marks, html: q.html, figure: q.figure ? FIGURE_PNG : '', constants: CONSTANTS,
      blanks: q.blanks.map(function (b) { return { id: b.id, marks: b.marks, text: b.text, options: shuffle_(b.options.slice(), rnd) }; }) };
  });
}

function auth_(d) {
  const sid = String(d.sid || '');
  if (!/^[0-9a-f]{32}$/.test(sid)) return null;
  const raw = PropertiesService.getScriptProperties().getProperty('A_' + sid);
  if (!raw) return null;
  const rec = JSON.parse(raw);
  return String(d.tok || '') === rec.tok ? rec : null;
}

function answer_(d) {
  const rec = auth_(d); if (!rec) return { ok: false, fatal: true, error: 'not allowed' };
  const q = String(d.q || '').slice(0, 4), ch = choices_(d.choices);
  sheetAppend_('Answers log', [stamp_(Date.now()), d.sid, rec.name, q, JSON.stringify(ch), Number(d.spent) || 0, clean_(d.reason, 60), rec.test ? 'TEST' : '']);
  return { ok: true };
}

function submit_(d) {
  const rec = auth_(d); if (!rec) return { ok: false, fatal: true, error: 'not allowed' };
  const ev = d.ev || {};
  sheetAppend_('Submissions', [stamp_(Date.now()), d.sid, rec.name, JSON.stringify(choices_(d.choices)), clean_(d.reason, 60),
    Number(ev.aways) || 0, Math.round((Number(ev.awayMs) || 0) / 1000), Number(ev.locks) || 0, Number(ev.reloads) || 0, Number(ev.copy) || 0, Number(ev.fsExit) || 0,
    String(ev.log || '').slice(0, 500), JSON.stringify(d.qlog || []).slice(0, 2000), rec.test ? 'TEST' : '']);
  return { ok: true };
}

/* =================== results (menu) =================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Credit quiz')
    .addItem('Build results', 'buildResults')
    .addItem('Let a student start again…', 'resetStudent')
    .addItem('Show answer key', 'showKey')
    .addToUi();
}

function buildResults() {
  const ss = ss_();
  const rows = function (name) { const sh = ss.getSheetByName(name); return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues() : []; };
  const att = rows('Attempts'), ans = rows('Answers log'), sub = rows('Submissions');
  const blanks = []; QUESTIONS.forEach(function (q) { q.blanks.forEach(function (b) { blanks.push(b); }); });
  const per = {};
  att.forEach(function (r) { if (r[6] === 'TEST' || r[6] === 'RESET') return; per[r[5]] = { started: r[0], name: r[1], email: r[2], official: r[3], ch: {}, sub: null }; });
  ans.forEach(function (r) { const p = per[r[1]]; if (!p) return; try { Object.assign(p.ch, JSON.parse(r[4])); } catch (e) {} });
  sub.forEach(function (r) { const p = per[r[1]]; if (!p) return; p.sub = r; try { const c = JSON.parse(r[3]); Object.keys(c).forEach(function (k) { if (!(k in p.ch)) p.ch[k] = c[k]; }); } catch (e) {} });
  const head = ['Started', 'Name (typed)', 'Closest name in Credit list', 'Code (Credit list)', 'Email']
    .concat(blanks.map(function (b) { return b.id; })).concat(['Score /' + info_().marks, 'Left page (times)', 'Away (s)', 'Parts closed for leaving', 'Reloads', 'Ended', 'Flags']);
  const out = [head];
  Object.keys(per).forEach(function (sid) {
    const p = per[sid]; let score = 0; const flags = [];
    const cells = blanks.map(function (b) { const v = p.ch[b.id] || ''; if (v && v === KEY[b.id]) score += b.marks; return v ? (v === KEY[b.id] ? '✔ ' : '✘ ') + v : '—'; });
    if (!p.sub) flags.push('no final submit');
    const off = String(p.official || '').split(' | ');
    if (!off[1]) flags.push('name not found in Credit list');
    const s = p.sub || [];
    out.push([p.started, p.name, off[0] || '', off[1] || '', p.email].concat(cells)
      .concat([score, s[5] || 0, s[6] || 0, s[7] || 0, s[8] || 0, s[4] || '', flags.join(', ')]));
  });
  let sh = ss.getSheetByName('Results'); if (!sh) sh = ss.insertSheet('Results', 0); sh.clear();
  sh.getRange(1, 1, out.length, head.length).setValues(out);
  sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setFontWeight('bold');
  SpreadsheetApp.getActive().toast((out.length - 1) + ' students.', 'Results built', 8);
}

function resetStudent() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Let a student start again', 'Student email (exactly as they typed it):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const email = r.getResponseText().trim().toLowerCase(), key = 'A_' + sidOf_(email), props = PropertiesService.getScriptProperties();
  if (!props.getProperty(key)) { ui.alert('No attempt found for ' + email); return; }
  props.deleteProperty(key);
  sheetAppend_('Attempts', [stamp_(Date.now()), 'RESET by TA', email, '', '', sidOf_(email), 'RESET', '']);
  ui.alert(email + ' can start again (same option order).');
}

function showKey() {
  const lines = []; QUESTIONS.forEach(function (q) { q.blanks.forEach(function (b) { lines.push(q.label + '  ' + b.id + ':  ' + KEY[b.id] + '   (' + b.marks + ' mark' + (b.marks > 1 ? 's' : '') + ')'); }); });
  SpreadsheetApp.getUi().alert('Answer key', lines.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

/* =================== setup / helpers =================== */
function setup() {
  const ss = ss_();
  PropertiesService.getScriptProperties().setProperty('SS_ID', ss.getId());
  ensureSheet_('Attempts', ['Started (Cairo)', 'Name', 'Email', 'Closest name in Credit list | code', 'Paper code', 'Id', 'Note', 'Device']);
  ensureSheet_('Answers log', ['Time (Cairo)', 'Id', 'Name', 'Part', 'Choices', 'Seconds spent', 'How it closed', 'Note']);
  ensureSheet_('Submissions', ['Time (Cairo)', 'Id', 'Name', 'All choices', 'How it ended', 'Left page (times)', 'Away (s)', 'Parts closed for leaving', 'Reloads', 'Copy attempts', 'Full-screen exits', 'Away log', 'Time per part', 'Note']);
  // check the key matches the options
  QUESTIONS.forEach(function (q) { q.blanks.forEach(function (b) { if (b.options.indexOf(KEY[b.id]) < 0) throw new Error('Key for ' + b.id + ' is not one of its options'); }); });
  Logger.log('Ready. Answers go to: ' + ss.getUrl());
  Logger.log('Next: Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).');
}
function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SS_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  return SpreadsheetApp.getActiveSpreadsheet();
}
function ensureSheet_(name, head) {
  const ss = ss_(); let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setFontWeight('bold'); }
  return sh;
}
function sheetAppend_(name, row) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try { ss_().getSheetByName(name).appendRow(row); } finally { lock.releaseLock(); }
}
function choices_(c) {
  const out = {}; if (!c || typeof c !== 'object') return out;
  Object.keys(c).slice(0, 40).forEach(function (k) { if (/^q\d[a-z]$/.test(k)) out[k] = String(c[k]).slice(0, 40); });
  return out;
}
function hex_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8).map(function (b) { return ((b + 256) % 256).toString(16).padStart(2, '0'); }).join(''); }
function sidOf_(email) { return hex_('id|' + email).slice(0, 32); }
function paperOf_(email) { return hex_('code|' + email + '|' + SET.SALT).slice(0, 6).toUpperCase(); }
function rng_(seed) { let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return function () { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
function shuffle_(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function stamp_(ms) { return Utilities.formatDate(new Date(ms), 'Africa/Cairo', 'yyyy-MM-dd HH:mm:ss'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function clean_(s, n) { return String(s == null ? '' : s).replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
/* closest name in the Credit list (first three names compared, Arabic letters normalised) → "name | code" */
function officialName_(typed) {
  const norm = function (x) { return String(x).replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/عبد\s+/g, 'عبد').replace(/\s+/g, ' ').trim().split(' '); };
  const t = norm(typed); let best = '', bestS = 0;
  Object.keys(ROSTER).forEach(function (code) {
    const o = norm(ROSTER[code]); let s = 0;
    for (let i = 0; i < Math.min(3, t.length, o.length); i++) if (t[i] === o[i]) s++;
    if (s > bestS) { bestS = s; best = ROSTER[code] + ' | ' + code; }
  });
  return bestS >= 3 ? best : (bestS === 2 ? best.replace(' | ', ' | ? ') : '');
}
