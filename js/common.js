/* Shared helpers: hashing, seeded RNG, answer parser. Works in browser and Node. */
(function (root) {
  const SSQ = (root.SSQ = root.SSQ || {});

  SSQ.normEmail = (e) => String(e || "").trim().toLowerCase();

  /* ---- string hash -> seeded PRNG ---- */
  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  SSQ.rngFor = (email, salt) => mulberry32(xmur3(SSQ.normEmail(email) + "|" + salt)());
  SSQ.pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  SSQ.sign = (rng) => (rng() < 0.5 ? -1 : 1);

  /* ---- SHA-256 (async) -> document id and paper code ---- */
  SSQ.sha256hex = async function (s) {
    const buf = await (root.crypto || require("crypto").webcrypto).subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  };
  SSQ.idFor = async (email) => (await SSQ.sha256hex("id|" + SSQ.normEmail(email))).slice(0, 32);
  SSQ.codeFor = async (email, salt) =>
    (await SSQ.sha256hex("code|" + SSQ.normEmail(email) + "|" + salt)).slice(0, 6).toUpperCase();

  /* ---- safe arithmetic parser: numbers, pi, + - * / ^, brackets, sqrt() ---- */
  SSQ.parseAnswer = function (raw) {
    if (raw == null) return NaN;
    let s = String(raw).trim();
    if (!s) return NaN;
    s = s
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
      .replace(/٫/g, ".")
      .replace(/[−–—]/g, "-")
      .replace(/[×·]/g, "*").replace(/÷/g, "/")
      .replace(/\s+/g, "")
      .replace(/,/g, ".")
      .replace(/(\d)[xX]10\^/g, "$1*10^")
      .replace(/π/gi, "pi").replace(/√/g, "sqrt")
      .toLowerCase();
    if (!/^[0-9.+\-*/^()a-z]*$/.test(s)) return NaN;
    let i = 0;
    const peek = () => s[i];
    function num() {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw 0;
      i += m[0].length; return parseFloat(m[0]);
    }
    function atom() {
      if (s.startsWith("pi", i)) { i += 2; return Math.PI; }
      if (s.startsWith("sqrt", i)) {
        i += 4;
        if (peek() === "(") { i++; const v = expr(); if (peek() !== ")") throw 0; i++; return Math.sqrt(v); }
        return Math.sqrt(atom());
      }
      if (peek() === "(") { i++; const v = expr(); if (peek() !== ")") throw 0; i++; return v; }
      return num();
    }
    function power() {
      const b = atom();
      if (peek() === "^") { i++; return Math.pow(b, unary()); }
      return b;
    }
    function unary() {
      if (peek() === "-") { i++; return -unary(); }
      if (peek() === "+") { i++; return unary(); }
      return power();
    }
    function startsAtom() { const c = peek(); return c !== undefined && (/[0-9.(]/.test(c) || s.startsWith("pi", i) || s.startsWith("sqrt", i)); }
    function term() {
      let v = unary();
      for (;;) {
        const c = peek();
        if (c === "*") { i++; v *= unary(); }
        else if (c === "/") { i++; v /= unary(); }
        else if (startsAtom()) { v *= unary(); }   // implicit multiplication: 2pi, 3(1+2)
        else return v;
      }
    }
    function expr() {
      let v = term();
      for (;;) {
        const c = peek();
        if (c === "+") { i++; v += term(); }
        else if (c === "-") { i++; v -= term(); }
        else return v;
      }
    }
    try {
      const v = expr();
      if (i !== s.length || !isFinite(v)) return NaN;
      return v;
    } catch (e) { return NaN; }
  };

  /* tolerance: 2 % (covers 3-significant-figure rounding of intermediate steps), or 0.0005 absolute near zero */
  SSQ.within = (v, ans) => isFinite(v) && Math.abs(v - ans) <= Math.max(0.0005, 0.02 * Math.abs(ans));

    /* AES-256-GCM with a PBKDF2 key from a passphrase (same scheme as the default question bank) */
  const _b64e = (u) => { let s = ""; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
  const _b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function _key(pass, salt, iter, use) {
    const mat = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, mat, { name: "AES-GCM", length: 256 }, false, [use]);
  }
  SSQ.lockJSON = async function (obj, pass) {
    const iter = 250000, salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await _key(pass, salt, iter, "encrypt"), new TextEncoder().encode(JSON.stringify(obj))));
    return { v: 2, iter, salt: _b64e(salt), iv: _b64e(iv), ct: _b64e(ct) };
  };
  SSQ.unlockJSON = async function (j, pass) {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: _b64d(j.iv) }, await _key(pass, _b64d(j.salt), j.iter, "decrypt"), _b64d(j.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  };

if (typeof module !== "undefined") module.exports = SSQ;
})(typeof self !== "undefined" ? self : globalThis);
