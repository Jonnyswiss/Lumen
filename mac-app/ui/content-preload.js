var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// ../chrome-erweiterung/src/content.css
var require_content = __commonJS({
  "../chrome-erweiterung/src/content.css"(exports, module2) {
    module2.exports = 'html:not([data-kf-off]) img:not([data-kf="ok"]),\nhtml:not([data-kf-novideo]) video:not([data-kf="ok"]) {\n  filter: blur(28px) !important;\n  clip-path: inset(0) !important;\n}\nhtml:not([data-kf-off]) img[data-kf="bad"],\nhtml:not([data-kf-novideo]) video[data-kf="bad"] {\n  filter: blur(48px) grayscale(1) brightness(0.55) !important;\n  clip-path: inset(0) !important;\n}\nhtml:not([data-kf-off]) [data-kf-text="bad"] {\n  filter: blur(7px) grayscale(1) !important;\n  opacity: 0.35 !important;\n  pointer-events: none !important;\n  user-select: none !important;\n}\n';
  }
});

// build/pw-src.js
var require_pw_src = __commonJS({
  "build/pw-src.js"() {
    var { ipcRenderer: ipcRenderer2 } = require("electron");
    var call = (cmd, arg) => ipcRenderer2.invoke("pw", cmd, arg).catch(() => null);
    var CSS = `
:host{all:initial}
.chip{position:absolute;z-index:2147483646;display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:14px;background:#26304f;color:#fff;font:600 12px -apple-system,BlinkMacSystemFont,Helvetica,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;border:0;white-space:nowrap}
.chip:hover{background:#34416b}
.menu{position:absolute;z-index:2147483647;background:#fffdf9;border:1px solid #eadfcd;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:6px;font:13px -apple-system,BlinkMacSystemFont,Helvetica,sans-serif;color:#26304f;min-width:200px}
.menu button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 10px;border-radius:8px;font:inherit;color:inherit;cursor:pointer}
.menu button:hover{background:#f6ead2}
.toast{position:fixed;right:18px;bottom:18px;z-index:2147483647;width:370px;box-sizing:border-box;background:#fffdf9;border:1px solid #eadfcd;border-radius:16px;box-shadow:0 14px 40px rgba(0,0,0,.2);padding:16px;font:14px/1.45 -apple-system,BlinkMacSystemFont,Helvetica,sans-serif;color:#26304f}
.toast b{display:block;font-size:15px;margin-bottom:4px}
.toast small{color:#8a7a5f}
.row{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.row button{border:1px solid #e2cfa6;background:#fff;color:#a8781f;border-radius:10px;padding:7px 10px;font:600 13px -apple-system,BlinkMacSystemFont,Helvetica,sans-serif;cursor:pointer}
.row button.p{background:#a8781f;border-color:#a8781f;color:#fff}`;
    var host = null;
    var root = null;
    function ui() {
      if (root) return root;
      host = document.createElement("lumen-pw");
      host.style.cssText = "position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647";
      root = host.attachShadow({ mode: "closed" });
      const st = document.createElement("style");
      st.textContent = CSS;
      root.append(st);
      document.documentElement.append(host);
      return root;
    }
    var visible = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 20 && r.height > 8 && getComputedStyle(el).visibility !== "hidden";
    };
    function userFieldFor(pw) {
      const scope = pw.form || document;
      const inputs = [...scope.querySelectorAll("input")].filter((i) => /^(text|email|tel|)$/.test(i.type) && visible(i));
      const before = inputs.filter((i) => pw.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_PRECEDING);
      return before.pop() || inputs.find((i) => /user|mail|login|name|konto/i.test(i.name + i.id + i.autocomplete)) || null;
    }
    function setVal(el, v) {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      proto.set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    var chip = null;
    var menu = null;
    var chipFor = null;
    var accounts = null;
    function closeMenu() {
      if (menu) {
        menu.remove();
        menu = null;
      }
    }
    function place(el, target) {
      const r = target.getBoundingClientRect(), w = el.offsetWidth || 200, h = el.offsetHeight || 26;
      if (r.right + 8 + w < innerWidth - 4) {
        el.style.left = r.right + scrollX + 8 + "px";
        el.style.top = r.top + scrollY + (r.height - h) / 2 + "px";
      } else {
        el.style.left = Math.max(4, r.right + scrollX - w) + "px";
        el.style.top = r.bottom + scrollY + 6 + "px";
      }
    }
    async function fill(pw, a) {
      const v = await call("fill", { id: a.id });
      if (!v) return;
      const u = userFieldFor(pw);
      if (u && a.user) setVal(u, a.user);
      setVal(pw, v);
      closeMenu();
      if (chip) {
        chip.remove();
        chip = null;
      }
    }
    function newPwFields() {
      return [...document.querySelectorAll("input[type=password]")].filter(visible);
    }
    async function scan() {
      const pws = newPwFields();
      if (!pws.length) {
        if (chip) {
          chip.remove();
          chip = null;
        }
        return;
      }
      const isNew = pws.length >= 2 || pws.some((p) => /new-password/.test(p.autocomplete));
      const pw = pws[0];
      if (chip && chipFor === pw && chip.isConnected) {
        place(chip, pw);
        return;
      }
      if (accounts === null) accounts = await call("for") || [];
      const r = ui();
      if (chip) chip.remove();
      chip = document.createElement("button");
      chip.className = "chip";
      chipFor = pw;
      if (accounts.length && !isNew) {
        chip.textContent = "\u{1F511} " + (accounts.length === 1 ? "Anmelden als " + (accounts[0].user || "gespeichert") : "Gespeicherte Anmeldung w\xE4hlen");
        chip.onclick = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (accounts.length === 1) return fill(pw, accounts[0]);
          closeMenu();
          menu = document.createElement("div");
          menu.className = "menu";
          for (const a of accounts) {
            const b = document.createElement("button");
            b.textContent = a.user || "(ohne Benutzername)";
            b.onclick = () => fill(pw, a);
            menu.append(b);
          }
          r.append(menu);
          const cr = chip.getBoundingClientRect();
          menu.style.top = cr.bottom + scrollY + 4 + "px";
          menu.style.left = cr.left + scrollX + "px";
        };
      } else if (isNew) {
        chip.textContent = "\u{1F511} Starkes Passwort vorschlagen";
        chip.onclick = async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const g = await call("gen");
          if (!g) return;
          for (const p of pws) setVal(p, g);
          chip.textContent = "\u{1F511} Vorgeschlagen. Lumen bietet das Speichern an.";
        };
      } else {
        chip.remove();
        chip = null;
        return;
      }
      r.append(chip);
      place(chip, pw);
    }
    function toast(o) {
      const r = ui();
      const t = document.createElement("div");
      t.className = "toast";
      const b = document.createElement("b");
      b.textContent = o.state === "changed" ? "Passwort in Lumen aktualisieren?" : "Passwort in Lumen speichern?";
      const sm = document.createElement("small");
      sm.textContent = o.host + (o.user ? " \xB7 " + o.user : "") + " \xB7 verschl\xFCsselt im Schl\xFCsselbund";
      const row = document.createElement("div");
      row.className = "row";
      const mk = (txt, action, p) => {
        const x = document.createElement("button");
        x.textContent = txt;
        if (p) x.className = "p";
        x.onclick = async () => {
          await call("decide", { token: o.token, action });
          t.remove();
        };
        return x;
      };
      row.append(mk(o.state === "changed" ? "Aktualisieren" : "Speichern", "save", true), mk("Nicht jetzt", "later"));
      if (o.state === "new") row.append(mk("Nie f\xFCr diese Seite", "never"));
      t.append(b, sm, row);
      r.append(t);
      setTimeout(() => t.isConnected && t.remove(), 6e4);
    }
    var lastOffer = "";
    async function capture(form) {
      const pws = [...(form || document).querySelectorAll("input[type=password]")].filter((p) => p.value);
      if (!pws.length) return;
      const pw = pws[pws.length - 1].value, u = userFieldFor(pws[0]), user = u ? u.value.trim() : "";
      const key = user + "\0" + pw;
      if (key === lastOffer) return;
      lastOffer = key;
      const o = await call("offer", { user, pw });
      if (o && o.token) toast(o);
    }
    function init() {
      document.addEventListener("submit", (e) => capture(e.target), true);
      document.addEventListener("click", (e) => {
        const b = e.target.closest && e.target.closest("button,input[type=submit],[role=button]");
        if (b && newPwFields().some((p) => p.value)) capture(b.form || null);
        if (menu && !e.composedPath().includes(host)) closeMenu();
      }, true);
      document.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target && e.target.type === "password") capture(e.target.form || null);
      }, true);
      let t = null;
      const deb = () => {
        clearTimeout(t);
        t = setTimeout(scan, 400);
      };
      new MutationObserver(deb).observe(document.documentElement, { childList: true, subtree: true });
      window.addEventListener("resize", deb);
      scan();
      call("pending").then((o) => {
        if (o && o.token) toast(o);
      });
    }
    if (/^https?:$/.test(location.protocol)) {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
      else init();
    }
  }
});

// build/pf-src.js
var require_pf_src = __commonJS({
  "build/pf-src.js"() {
    var { ipcRenderer: ipcRenderer2 } = require("electron");
    var call = (cmd, arg) => ipcRenderer2.invoke("pf", cmd, arg).catch(() => null);
    var CSS = `:host{all:initial}
.chip{position:absolute;z-index:2147483646;display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:14px;background:#26304f;color:#fff;font:600 12px -apple-system,BlinkMacSystemFont,Helvetica,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;border:0;white-space:nowrap}
.chip:hover{background:#34416b}`;
    var ARTEN = [
      ["cc-csc", /cvc|cvv|csc|pr(ü|ue)fnummer|security.?code|sicherheitscode/i],
      ["cc-number", /card.?num|kartennummer|cc.?num|credit.?card|kreditkarte(n)?nummer|^cardnumber$/i],
      ["cc-name", /card.?holder|karteninhaber|name.?on.?card|name auf der karte|cc.?name/i],
      ["cc-exp-month", /exp.*(month|monat|mm\b)|ablauf.*monat|cc.?month/i],
      ["cc-exp-year", /exp.*(year|jahr|yy)|ablauf.*jahr|cc.?year/i],
      ["cc-exp", /expir|ablauf|g(ü|ue)ltig bis|valid.?thru|mm\s*\/\s*(yy|jj)/i],
      ["iban", /iban/i],
      ["kontoinhaber", /kontoinhaber|account.?holder/i],
      ["email", /e-?mail/i],
      ["tel", /tel|phone|mobil|handy|natel/i],
      ["given-name", /vorname|first.?name|fname|given/i],
      ["family-name", /nachname|last.?name|lname|surname|family.?name|familienname/i],
      ["postal-code", /plz|zip|postal|postleitzahl/i],
      ["address-line2", /zusatz|address.?2|line.?2|adresszusatz|c\/o/i],
      ["street-address", /stra(ss|ß)e|street|address.?1|line.?1|adresse|address/i],
      ["address-level2", /\bort\b|city|stadt|town|wohnort|locality|^ort/i],
      ["country", /\bland\b|country/i],
      ["name", /^(name|full.?name|vollst(ä|ae)ndiger name|ihr name)$/i]
    ];
    var AC = { "given-name": "given-name", "family-name": "family-name", name: "name", email: "email", tel: "tel", "tel-national": "tel", "street-address": "street-address", "address-line1": "street-address", "address-line2": "address-line2", "postal-code": "postal-code", "address-level2": "address-level2", country: "country", "country-name": "country", "cc-name": "cc-name", "cc-number": "cc-number", "cc-exp": "cc-exp", "cc-exp-month": "cc-exp-month", "cc-exp-year": "cc-exp-year", "cc-csc": "cc-csc" };
    var ZAHLUNG = ["cc-number", "cc-name", "cc-exp", "cc-exp-month", "cc-exp-year", "iban", "kontoinhaber"];
    function label(el) {
      let t = "";
      if (el.id) {
        try {
          const l = document.querySelector('label[for="' + CSS_escape(el.id) + '"]');
          if (l) t += " " + l.textContent;
        } catch {
        }
      }
      const p = el.closest("label");
      if (p) t += " " + p.textContent;
      return t.slice(0, 120);
    }
    var CSS_escape = (s) => window.CSS && CSS.escape ? CSS.escape(s) : s.replace(/"/g, '\\"');
    function art(el) {
      if (!el || !/^(INPUT|SELECT)$/.test(el.tagName)) return null;
      if (el.tagName === "INPUT" && !/^(text|email|tel|number|search|)$/.test(el.type)) return null;
      const ac = String(el.autocomplete || "").toLowerCase().split(/\s+/).pop();
      if (AC[ac]) return AC[ac];
      if (el.type === "email") return "email";
      if (el.type === "tel") return "tel";
      const t = [el.name, el.id, el.placeholder, el.getAttribute("aria-label"), label(el)].filter(Boolean).join(" ");
      if (/such|search|suche|captcha|code|gutschein|coupon|passw/i.test(t) && !/postal|plz|zip/i.test(t)) return null;
      for (const [a, re] of ARTEN) if (re.test(t)) return a;
      return null;
    }
    var visible = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 20 && r.height > 8 && getComputedStyle(el).visibility !== "hidden";
    };
    function setVal(el, v) {
      if (v == null || v === "") return;
      if (el.tagName === "SELECT") {
        const s = String(v).toLowerCase();
        const o = [...el.options].find((o2) => o2.value.toLowerCase() === s || o2.textContent.trim().toLowerCase() === s) || [...el.options].find((o2) => o2.textContent.trim().toLowerCase().startsWith(s) || o2.value.toLowerCase() === s.replace(/^0/, ""));
        if (!o) return;
        el.value = o.value;
      } else {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, String(v));
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    var root = null;
    var chip = null;
    var hat = null;
    function ui() {
      if (root) return root;
      const h = document.createElement("lumen-pf");
      h.style.cssText = "position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647";
      root = h.attachShadow({ mode: "closed" });
      const st = document.createElement("style");
      st.textContent = CSS;
      root.append(st);
      document.documentElement.append(h);
      return root;
    }
    function felder(scope) {
      return [...(scope || document).querySelectorAll("input,select")].filter(visible).map((el) => [el, art(el)]).filter(([, a]) => a && a !== "cc-csc");
    }
    async function ausfuellen(el, zahlung) {
      const scope = el.form || document;
      const f = felder(scope).filter(([x, a]) => zahlung ? ZAHLUNG.includes(a) : !ZAHLUNG.includes(a));
      const d = await call(zahlung ? "zahlung" : "adresse");
      if (!d) return;
      for (const [x, a] of f) {
        if (x.value && x !== el) continue;
        let v = d[a];
        if (a === "name") v = [d["given-name"], d["family-name"]].filter(Boolean).join(" ");
        if (a === "cc-exp" && d["cc-exp-month"]) v = d["cc-exp-month"] + "/" + String(d["cc-exp-year"] || "").slice(-2);
        if (a === "cc-exp-year" && x.tagName === "SELECT" && v && String(v).length === 2) v = "20" + v;
        setVal(x, v);
      }
      if (chip) {
        chip.remove();
        chip = null;
      }
    }
    async function zeigen(el) {
      const a = art(el);
      if (!a || a === "cc-csc") return;
      if (hat === null) hat = await call("hat") || {};
      const zahlung = ZAHLUNG.includes(a);
      if (zahlung ? !hat.zahlung : !hat.adresse) return;
      const r = ui();
      if (chip) chip.remove();
      chip = document.createElement("button");
      chip.className = "chip";
      chip.textContent = zahlung ? "\u{1F4B3} Zahlungsangaben einf\xFCllen" : "\u{1F464} Mit meinem Profil ausf\xFCllen";
      chip.onmousedown = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        ausfuellen(el, zahlung);
      };
      r.append(chip);
      const rc = el.getBoundingClientRect();
      chip.style.left = Math.max(4, rc.left + scrollX) + "px";
      chip.style.top = rc.bottom + scrollY + 4 + "px";
    }
    if (/^https:$/.test(location.protocol)) {
      document.addEventListener("focusin", (e) => {
        zeigen(e.target);
      }, true);
      document.addEventListener("focusout", () => setTimeout(() => {
        if (chip && !(document.activeElement && art(document.activeElement))) {
          chip.remove();
          chip = null;
        }
      }, 200), true);
    }
  }
});

// build/yt-src.js
var require_yt_src = __commonJS({
  "build/yt-src.js"() {
    var { ipcRenderer: ipcRenderer2, webFrame: webFrame2 } = require("electron");
    var CSS = `
ytd-browse[page-subtype="home"] #primary, ytd-browse[page-subtype="home"] ytd-rich-grid-renderer,
#secondary #related, ytd-watch-next-secondary-results-renderer, #related.ytd-watch-flexy,
.ytp-endscreen-content, .ytp-ce-element, .ytp-autonav-endscreen, .ytp-pause-overlay, .ytp-suggestion-set,
ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, grid-shelf-view-model:has(ytm-shorts-lockup-view-model),
ytd-guide-entry-renderer:has(a[title="Shorts"]), ytd-mini-guide-entry-renderer[aria-label="Shorts"],
yt-tab-shape[tab-title="Shorts"], ytd-video-renderer:has(a[href^="/shorts/"]),
ytd-guide-section-renderer:has(a[href^="/feed/explore"]), ytd-guide-entry-renderer:has(a[href^="/feed/trending"]),
ytd-comments#comments, #comments, ytd-merch-shelf-renderer, ytd-ad-slot-renderer, #masthead-ad,
.ytp-autonav-toggle-button-container { display: none !important; }
ytd-watch-flexy[flexy] #secondary { min-width: 0 !important; width: 0 !important; padding: 0 !important; }
`;
    function homeNote() {
      if (location.pathname !== "/" || document.getElementById("lumen-yt-home")) return;
      const host = document.querySelector('ytd-browse[page-subtype="home"]') || document.querySelector("ytd-page-manager");
      if (!host) return;
      const d = document.createElement("div");
      d.id = "lumen-yt-home";
      d.style.cssText = "max-width:560px;margin:80px auto;padding:28px 30px;border-radius:20px;background:#fffdf9;border:1px solid #eadfcd;color:#26304f;font:15px/1.55 -apple-system,Helvetica,sans-serif;text-align:center";
      const h = document.createElement("div");
      h.textContent = "YouTube in Ruhe";
      h.style.cssText = "font:600 22px Georgia,serif;margin-bottom:8px";
      const p = document.createElement("p");
      p.textContent = "Lumen zeigt hier keine Empfehlungen. Such oben gezielt nach einem Video oder \xF6ffne deine Abos.";
      const a = document.createElement("a");
      a.href = "/feed/subscriptions";
      a.textContent = "Meine Abos \xF6ffnen";
      a.style.cssText = "display:inline-block;margin-top:10px;padding:9px 16px;border-radius:12px;background:#a8781f;color:#fff;text-decoration:none;font-weight:600";
      d.append(h, p, a);
      host.prepend(d);
    }
    function noAutoplay() {
      const b = document.querySelector('.ytp-autonav-toggle-button[aria-checked="true"]');
      if (b) b.click();
    }
    function shorts() {
      const m = /^\/shorts\/([\w-]{6,})/.exec(location.pathname);
      if (m) location.replace("/watch?v=" + m[1]);
    }
    if (/(^|\.)youtube\.com$/.test(location.hostname)) {
      ipcRenderer2.invoke("kf", { type: "getPageConfig", host: location.hostname }).then((c) => {
        if (!c || !c.yt) return;
        webFrame2.insertCSS(CSS);
        const tick = () => {
          shorts();
          homeNote();
          noAutoplay();
          const n = document.getElementById("lumen-yt-home");
          if (n && location.pathname !== "/") n.remove();
        };
        document.addEventListener("yt-navigate-finish", tick);
        setInterval(tick, 1500);
        tick();
      }).catch(() => {
      });
    }
    if (/(^|\.)youtube\.com$/.test(location.hostname)) {
      let zuletzt = "";
      const txt = (sel) => {
        const el = document.querySelector(sel);
        return el ? (el.textContent || "").trim() : "";
      };
      const pruefen = () => {
        globalThis.__lumenYtStreng = false;
        const v = /^\/watch/.test(location.pathname) && new URLSearchParams(location.search).get("v");
        document.querySelectorAll("ytd-video-renderer,ytd-rich-item-renderer,ytd-compact-video-renderer,yt-lockup-view-model").forEach((r) => {
          if (r.__lumenGeprueft) return;
          const t = (r.querySelector("#video-title,h3,a[title]") || {}).textContent || "";
          if (!t.trim()) return;
          r.__lumenGeprueft = true;
          const k = (r.querySelector("ytd-channel-name,#channel-name") || {}).textContent || "";
          if (ipcRenderer2.sendSync("videopruefung", { titel: t, kanal: k, text: "" }) === "bad") r.style.display = "none";
        });
        if (!v) {
          zuletzt = "";
          return;
        }
        const titel = txt("ytd-watch-metadata h1") || document.title.replace(/ - YouTube$/, "");
        if (!titel || /^\(?\d*\)?\s*YouTube$/.test(titel)) return;
        const kanal = txt("ytd-watch-metadata ytd-channel-name a") || txt("#owner #channel-name");
        const text = txt("ytd-watch-metadata #description-inline-expander") || txt("#description");
        const u = ipcRenderer2.sendSync("videopruefung", { titel, kanal, text });
        if (u === "bad") {
          const vid = document.querySelector("video");
          if (vid) vid.pause();
          ipcRenderer2.send("videosperre");
          return;
        }
        globalThis.__lumenYtStreng = u === "streng";
        zuletzt = v;
      };
      globalThis.__lumenVideoBad = () => {
        if (globalThis.__lumenYtStreng) {
          const vid = document.querySelector("video");
          if (vid) vid.pause();
          ipcRenderer2.send("videosperre");
        }
      };
      document.addEventListener("yt-navigate-finish", () => setTimeout(pruefen, 400));
      setInterval(pruefen, 1200);
    }
  }
});

// ../chrome-erweiterung/src/content.js
var require_content2 = __commonJS({
  "../chrome-erweiterung/src/content.js"() {
    (() => {
      if (window.__lumen) return;
      window.__lumen = true;
      const root = document.documentElement;
      const MIN_SIZE = 72;
      const VIDEO_INTERVAL = 2500;
      let cfg = { active: true, video: true, text: true, strictness: "strict" };
      let ready = false;
      const queue = [];
      function verdict(s) {
        if (!s) return "ok";
        const explicit = s.porn + s.hentai;
        if (cfg.shop && shopPage && cfg.strictness === "strict") return explicit >= 0.3 || s.sexy >= 0.85 || explicit + s.sexy >= 0.9 ? "bad" : "ok";
        if (cfg.strictness === "strict") return explicit >= 0.3 || s.sexy >= 0.45 || explicit + s.sexy >= 0.6 ? "bad" : "ok";
        return explicit >= 0.55 || s.sexy >= 0.85 ? "bad" : "ok";
      }
      function videoVerdict(s) {
        if (!s) return "ok";
        const explicit = s.porn + s.hentai;
        if (globalThis.__lumenYtStreng) return explicit >= 0.25 || s.sexy >= 0.35 || explicit + s.sexy >= 0.5 ? "bad" : "ok";
        if (cfg.strictness === "strict") return explicit >= 0.35 || s.sexy >= 0.6 || explicit + s.sexy >= 0.75 ? "bad" : "ok";
        return explicit >= 0.55 || s.sexy >= 0.85 ? "bad" : "ok";
      }
      let shopPage = false;
      function detectShop() {
        if (shopPage || !cfg.shop || !document.body) return shopPage;
        let n = 0;
        const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join(" ").slice(0, 2e5);
        if (/"@type"\s*:\s*\[?\s*"(Product|ProductGroup|Offer|AggregateOffer|ClothingStore|OnlineStore)"/.test(ld)) n += 2;
        if (document.querySelector('meta[property="og:type"][content*="product"],meta[property="product:price:amount"],[itemprop="price"],[itemtype*="schema.org/Product"],[itemtype*="schema.org/Offer"]')) n += 2;
        const txt = (document.body.innerText || "").slice(0, 8e4);
        if (/(in den warenkorb|zum warenkorb|warenkorb|add to (cart|bag|basket)|shopping bag|ajouter au panier|aggiungi al carrello|jetzt kaufen|gr(ö|oe|ö)(ss|ß)e w(ä|ae)hlen|select (a )?size|zur kasse|checkout)/i.test(txt)) n += 1;
        if ((txt.match(/(CHF|EUR|€|\$|£|Fr\.)\s?\d+(?:[.,]\d{2}|\.–|\.-)|\d+[.,]\d{2}\s?(CHF|€|EUR|Fr\.)/g) || []).length >= 3) n += 1;
        if (n >= 2) {
          shopPage = true;
          document.querySelectorAll('[data-kf="bad"]').forEach((el) => {
            if (el.__kfScores) setState(el, verdict(el.__kfScores));
          });
        }
        return shopPage;
      }
      const unknownVerdict = () => cfg.strictness === "strict" ? "bad" : "ok";
      function send(msg) {
        return new Promise((resolve) => {
          try {
            chrome.runtime.sendMessage(msg, (r) => {
              void chrome.runtime.lastError;
              resolve(r);
            });
          } catch {
            resolve(null);
          }
        });
      }
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 224;
      const ctx = canvas.getContext("2d");
      function snapshot(el) {
        ctx.clearRect(0, 0, 224, 224);
        ctx.drawImage(el, 0, 0, 224, 224);
        return canvas.toDataURL("image/jpeg", 0.8);
      }
      function setState(el, state) {
        if (state === "bad" && el.getAttribute("data-kf") !== "bad") send({ type: "imageHidden" });
        el.setAttribute("data-kf", state);
      }
      async function checkImage(img) {
        if (!cfg.active) return;
        const src = img.currentSrc || img.src;
        if (!src) return;
        if (!img.complete || !img.naturalWidth) {
          if (!img.__kfWait) {
            img.__kfWait = true;
            img.addEventListener("load", () => {
              img.__kfWait = false;
              checkImage(img);
            }, { once: true });
            img.addEventListener("error", () => {
              img.__kfWait = false;
              setState(img, "ok");
            }, { once: true });
          }
          return;
        }
        if (img.__kfSrc === src && img.hasAttribute("data-kf")) return;
        img.__kfSrc = src;
        if (img.naturalWidth < MIN_SIZE || img.naturalHeight < MIN_SIZE) {
          setState(img, "ok");
          return;
        }
        const msg = { type: "classify", src };
        if (src.startsWith("data:")) msg.dataUrl = src;
        else if (src.startsWith("blob:")) {
          try {
            msg.dataUrl = snapshot(img);
          } catch {
          }
        }
        let r = msg.src.startsWith("blob:") && !msg.dataUrl ? null : await send(msg);
        if (!r || !r.ok) {
          try {
            r = await send({ type: "classify", src, dataUrl: snapshot(img) });
          } catch {
            r = null;
          }
        }
        if (img.__kfSrc !== src) return;
        img.__kfScores = r && r.ok ? r.scores : null;
        setState(img, r && r.ok ? verdict(r.scores) : unknownVerdict());
      }
      const videos = /* @__PURE__ */ new Set();
      async function sampleVideo(v, force) {
        if (!cfg.video || v.__kfBusy && !force) return;
        v.__kfBusy = true;
        try {
          let r = null;
          if (v.readyState >= 2 && v.videoWidth) {
            try {
              r = await send({ type: "classify", src: "video-frame", dataUrl: snapshot(v) });
            } catch {
              r = v.poster ? await send({ type: "classify", src: v.poster }) : null;
              v.__kfTainted = true;
            }
          } else if (v.poster) {
            r = await send({ type: "classify", src: v.poster });
          } else return;
          if (!r || !r.ok) {
            v.__kfFail = (v.__kfFail || 0) + 1;
            if (v.__kfFail >= 4 && !v.hasAttribute("data-kf")) setState(v, unknownVerdict());
            return;
          }
          v.__kfFail = 0;
          const vd = videoVerdict(r.scores);
          if (vd === "bad" && globalThis.__lumenYtStreng && globalThis.__lumenVideoBad) {
            setState(v, "bad");
            globalThis.__lumenVideoBad();
            return;
          }
          if (vd === "bad" && v.getAttribute("data-kf") === "ok" && !v.__kfBad) {
            v.__kfBad = 1;
            return;
          }
          v.__kfBad = vd === "bad" ? (v.__kfBad || 0) + 1 : 0;
          if (vd === "bad") {
            v.__kfOk = 0;
            setState(v, "bad");
          } else {
            v.__kfOk = (v.__kfOk || 0) + 1;
            if (v.getAttribute("data-kf") !== "bad" || v.__kfOk >= 2) setState(v, "ok");
          }
        } finally {
          v.__kfBusy = false;
        }
      }
      function trackVideo(v) {
        if (videos.has(v)) return;
        videos.add(v);
        for (const ev of ["loadeddata", "seeked"]) v.addEventListener(ev, () => sampleVideo(v));
        v.addEventListener("play", async () => {
          if (!cfg.video || v.getAttribute("data-kf") === "ok" || v.__kfHold) return;
          v.__kfHold = true;
          const wasMuted = v.muted;
          v.pause();
          for (let i = 0; i < 40 && v.readyState < 2; i++) await new Promise((r) => setTimeout(r, 150));
          for (let k = 0; k < 4 && !v.hasAttribute("data-kf"); k++) {
            await sampleVideo(v, true);
            if (!v.hasAttribute("data-kf")) await new Promise((r) => setTimeout(r, 600));
          }
          if (v.getAttribute("data-kf") !== "ok" && v.getAttribute("data-kf") !== "bad") await sampleVideo(v, true);
          v.__kfHold = false;
          if (v.getAttribute("data-kf") === "ok") {
            v.muted = wasMuted;
            v.play().catch(() => {
            });
          }
        });
        sampleVideo(v);
      }
      setInterval(() => {
        if (!cfg.video || document.hidden) return;
        for (const v of videos) {
          if (!v.isConnected) {
            videos.delete(v);
            continue;
          }
          if (!v.paused && !v.ended) sampleVideo(v);
        }
      }, VIDEO_INTERVAL);
      const B = "(?:^|[^\\p{L}])";
      const E = "(?=$|[^\\p{L}])";
      const rx = (words) => new RegExp(B + "(" + words.join("|") + ")" + E, "giu");
      const EXPLICIT = rx([
        "porn\\p{L}*",
        "porno\\p{L}*",
        "pornogra\\p{L}*",
        "xxx",
        "hentai",
        "nsfw",
        "sex(?:video|film|cam|chat|kontakt|date|treff|shop|spielzeug|toy|tape)\\p{L}*",
        "camgirl\\p{L}*",
        "onlyfans",
        "fansly",
        "blowjob\\p{L}*",
        "handjob\\p{L}*",
        "gangbang\\p{L}*",
        "masturb\\p{L}*",
        "selbstbefriedig\\p{L}*",
        "onanie\\p{L}*",
        "orgasm\\p{L}*",
        "orgasmus",
        "dildo\\p{L}*",
        "vibrator\\p{L}*",
        "sextoy\\p{L}*",
        "erotikfilm\\p{L}*",
        "nacktbild\\p{L}*",
        "nacktfoto\\p{L}*",
        "nacktvideo\\p{L}*",
        "nudes",
        "sexting",
        "cumshot\\p{L}*",
        "creampie",
        "fick\\p{L}*",
        "bumsen",
        "pussy",
        "titten",
        "threesome",
        "gruppensex",
        "analsex",
        "oralsex",
        "sexstellung\\p{L}*",
        "stellungen im bett",
        "kamasutra",
        "swinger\\p{L}*",
        "bdsm",
        "fetisch\\p{L}*",
        "fetish\\p{L}*",
        "callgirl\\p{L}*",
        "bordell\\p{L}*",
        "strip-?club\\p{L}*",
        "sexarbeit\\p{L}*",
        "prostituierte\\p{L}*",
        "seitensprung\\p{L}*",
        "sexdate\\p{L}*",
        "one-night-stand\\p{L}*",
        "hookup\\p{L}*",
        "baise\\p{L}*",
        "salope\\p{L}*",
        "scopa(?:re|ta)",
        "sesso orale",
        "pompino",
        "nackt(?:e|en|er)? frauen",
        "nackt(?:e|en|er)? m\xE4nner",
        "oben-?ohne",
        "topless",
        "striptease",
        "lapdance"
      ]);
      const SEXUAL = rx([
        "sex",
        "sexy",
        "sexuell\\p{L}*",
        "sexual\\p{L}*",
        "sexleben",
        "liebesleben",
        "geschlechtsverkehr",
        "erotik\\p{L}*",
        "erotisch\\p{L}*",
        "erotic\\p{L}*",
        "\xE9rotique",
        "erotico",
        "nackt\\p{L}*",
        "naked",
        "nude",
        "nudity",
        "nu(?:e|es)",
        "nudo",
        "nuda",
        "escort\\p{L}*",
        "prostitu\\p{L}*",
        "rotlicht\\p{L}*",
        "stripper\\p{L}*",
        "aff\xE4re\\p{L}*",
        "liebhaber\\p{L}*",
        "geliebte\\p{L}*",
        "dessous",
        "lingerie",
        "reizw\xE4sche",
        "unterw\xE4sche",
        "bikini\\p{L}*",
        "freiz\xFCgig\\p{L}*",
        "verf\xFChr\\p{L}*",
        "seduc\\p{L}*",
        "s\xE9duction",
        "lust",
        "l\xFCstern\\p{L}*",
        "leidenschaftlich\\p{L}*",
        "liebesnacht\\p{L}*",
        "intim\\p{L}*",
        "sinnlich\\p{L}*",
        "playboy",
        "sexsymbol\\p{L}*",
        "busen",
        "br\xFCste",
        "boobs",
        "tits",
        "heiss\\p{L}*",
        "hot",
        "horny",
        "geil\\p{L}*",
        "flirt\\p{L}*",
        "dating",
        "nacht mit",
        "im bett",
        "zieht blank",
        "blank zieht",
        "h\xFCllen fallen",
        "l\xE4sst die h\xFCllen fallen"
      ]);
      const CONTEXT = rx([
        "kirche\\p{L}*",
        "glaube\\p{L}*",
        "theolog\\p{L}*",
        "keusch\\p{L}*",
        "katechismus",
        "enthaltsam\\p{L}*",
        "papst",
        "seelsorge\\p{L}*",
        "beichte",
        "s\xFCnde\\p{L}*",
        "bibel\\p{L}*",
        "gebet\\p{L}*",
        "aufkl\xE4rung\\p{L}*",
        "sexualkunde",
        "sexualerziehung",
        "pr\xE4vention\\p{L}*",
        "sucht\\p{L}*",
        "abh\xE4ngigkeit\\p{L}*",
        "therapie\\p{L}*",
        "missbrauch\\p{L}*",
        "kinderschutz\\p{L}*",
        "jugendschutz\\p{L}*",
        "opfer\\p{L}*",
        "beratung\\p{L}*",
        "hilfe",
        "medizin\\p{L}*",
        "gesundheit\\p{L}*",
        "studie\\p{L}*",
        "forschung\\p{L}*",
        "gericht\\p{L}*",
        "urteil\\p{L}*",
        "strafe",
        "verurteil\\p{L}*",
        "menschenhandel\\p{L}*",
        "addiction",
        "recovery",
        "prevention",
        "chastity",
        "catholic",
        "katholisch\\p{L}*",
        "\xE9glise",
        "chiesa"
      ]);
      const count = (re, t) => (t.match(re) || []).length;
      const HELP = /(hilf\p{L}*|helfen|gegen|loskommen|los\s?werden|aufhören|aufhoeren|überwind\p{L}*|befrei\p{L}*|sucht\p{L}*|süchtig\p{L}*|abhängig\p{L}*|entzug\p{L}*|rückfall\p{L}*|ausstieg|ausweg|selbsthilfe|anonyme|therapie\p{L}*|beratung\p{L}*|keusch\p{L}*|reinheit|beichte|nofap|quit\p{L}*|stop(?:p(?:en)?)?|overcom\p{L}*|recover\p{L}*|addict\p{L}*|how to stop|break free|freedom from)/iu;
      const WEAK = /^(heiss\p{L}*|hot|lust|flirt\p{L}*|dating|im bett|nacht mit|intim\p{L}*|sinnlich\p{L}*|leidenschaftlich\p{L}*|bikini\p{L}*|unterwäsche|geil\p{L}*)$/iu;
      const SHOP_OK = /^(unterwäsche|dessous|lingerie|bikini\p{L}*)$/iu;
      function scoreText(t) {
        const ex = count(EXPLICIT, t);
        const all = [...t.matchAll(SEXUAL)].map((m) => m[1].toLowerCase()).filter((w) => !(shopPage && SHOP_OK.test(w)));
        const strong = all.filter((w) => !WEAK.test(w)).length;
        const weak = all.length - strong;
        const ctx2 = count(CONTEXT, t);
        return { ex, sex: strong + (strong || ex ? weak : 0), ctx: ctx2 };
      }
      function topicVerdict(sc, strict) {
        if (sc.ctx >= 3 && sc.ex <= 2) return false;
        if (sc.ex >= 1) return true;
        return sc.sex >= (strict ? 2 : 4);
      }
      let textChecks = 0;
      function checkPage() {
        if (!cfg.text || window.top !== window || !document.body) return false;
        detectShop();
        const meta = (document.querySelector('meta[name="description"],meta[property="og:description"]') || {}).content || "";
        const h1 = [...document.querySelectorAll("h1")].map((h2) => h2.innerText).join(" ");
        let path = location.pathname;
        try {
          path = decodeURIComponent(path);
        } catch {
        }
        const head = [document.title, meta, h1, path.replace(/[-_/.]+/g, " ")].join(" \n ");
        const body = (document.body.innerText || "").slice(0, 2e5);
        const words = Math.max(1, body.split(/\s+/).length);
        const h = scoreText(head), b = scoreText(body);
        const strict = cfg.strictness === "strict";
        const ctx2 = h.ctx * 2 + b.ctx;
        const headHit = h.ex >= 1 || h.sex >= (strict ? 1 : 2);
        const density = (b.ex * 5 + b.sex * 2) / Math.max(1, words / 400);
        const serious = ctx2 >= 4 && h.ex === 0 && b.ex <= 2;
        if (serious) return false;
        let q = "";
        try {
          q = new URLSearchParams(location.search).get("q") || new URLSearchParams(location.search).get("p") || "";
        } catch {
        }
        if (HELP.test(head + " " + q) && b.ex <= Math.max(8, words / 120)) return false;
        if (headHit && (h.ex >= 1 || b.ex + b.sex >= 2)) return true;
        if (density < (strict ? 6 : 10)) return false;
        checkSections(document);
        const badLen = [...document.querySelectorAll('[data-kf-text="bad"]')].reduce((n, e) => n + (e.innerText || "").length, 0);
        return badLen / Math.max(1, body.length) > 0.3;
      }
      const BLOCK_SEL = 'article,li,p,h1,h2,h3,h4,h5,figure,figcaption,blockquote,td,a,[class*="teaser"],[class*="card"],[class*="story"]';
      function checkSections(root2) {
        if (!cfg.text || !root2 || !root2.ownerDocument && root2 !== document) return;
        const strict = cfg.strictness === "strict";
        const walker = document.createTreeWalker(root2.body || root2, NodeFilter.SHOW_TEXT);
        const hits = /* @__PURE__ */ new Set();
        let n, budget = 2e4;
        while ((n = walker.nextNode()) && budget-- > 0) {
          const t = n.nodeValue;
          if (!t || t.length < 3) continue;
          EXPLICIT.lastIndex = 0;
          SEXUAL.lastIndex = 0;
          if (!EXPLICIT.test(t) && !SEXUAL.test(t)) continue;
          const el = n.parentElement && n.parentElement.closest(BLOCK_SEL);
          if (el && !el.hasAttribute("data-kf-text")) hits.add(el);
        }
        for (const el of hits) {
          const box = el.closest('article,li,[class*="teaser"],[class*="card"],[class*="story"]') || el;
          const txt = (box.innerText || "").slice(0, 2e3);
          const sc = scoreText(txt);
          const helpful = (sc.ctx >= 2 || HELP.test(txt)) && sc.ex <= 2;
          const bad = helpful || sc.ctx >= 2 && sc.ex === 0 ? false : sc.ex >= 1 || sc.sex >= (strict ? 1 : 2);
          if (bad) {
            box.setAttribute("data-kf-text", "bad");
            box.querySelectorAll("a").forEach((a) => a.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
            }, true));
            if (box.tagName === "A") box.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
            }, true);
          } else el.setAttribute("data-kf-text", "ok");
        }
      }
      function checkText() {
        if (!cfg.text || window.top !== window || !document.body) return;
        if (++textChecks <= 30 && checkPage()) {
          if (window.__kfBlockPage) window.__kfBlockPage();
          else location.replace(chrome.runtime.getURL("blocked.html") + "#text");
          return;
        }
        checkSections(document);
      }
      let textTimer = null;
      const scheduleText = () => {
        clearTimeout(textTimer);
        textTimer = setTimeout(checkText, 700);
      };
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) {
          io.unobserve(e.target);
          checkImage(e.target);
        }
      }, { rootMargin: "800px" });
      function watch(el) {
        if (!ready) {
          queue.push(el);
          return;
        }
        if (el.tagName === "IMG") {
          if (cfg.active) io.observe(el);
        } else if (el.tagName === "VIDEO") {
          if (cfg.video) trackVideo(el);
        }
      }
      function scan(node) {
        if (node.nodeType !== 1) return;
        if (node.tagName === "IMG" || node.tagName === "VIDEO") watch(node);
        if (node.querySelectorAll) node.querySelectorAll("img,video").forEach(watch);
      }
      new MutationObserver((muts) => {
        for (const m of muts) {
          if (m.type === "attributes") {
            const el = m.target;
            if (el.tagName === "IMG") {
              el.removeAttribute("data-kf");
              el.__kfSrc = null;
              watch(el);
            } else if (el.tagName === "VIDEO") {
              el.removeAttribute("data-kf");
              el.__kfOk = 0;
              sampleVideo(el);
            }
          } else {
            m.addedNodes.forEach(scan);
            if (ready && m.addedNodes.length) scheduleText();
          }
        }
      }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "srcset"] });
      scan(root);
      send({ type: "getPageConfig", host: location.hostname }).then((c) => {
        if (c && !c.error) cfg = c;
        if (!cfg.active) root.setAttribute("data-kf-off", "");
        if (!cfg.video) root.setAttribute("data-kf-novideo", "");
        ready = true;
        queue.splice(0).forEach(watch);
        scan(root);
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => {
          detectShop();
          scheduleText();
        });
        else {
          detectShop();
          scheduleText();
        }
        window.addEventListener("load", () => detectShop());
      });
    })();
  }
});

// build/content-preload-src.js
var { ipcRenderer, webFrame } = require("electron");
var css = require_content();
webFrame.insertCSS(css);
globalThis.chrome = { runtime: {
  sendMessage: (m, cb) => {
    ipcRenderer.invoke("kf", m).then((r) => {
      if (m.type === "classify" && r && r.ok) {
      }
      cb && cb(r);
    }, () => cb && cb(null));
  },
  lastError: void 0,
  getURL: (p) => "lumen://app/" + p
} };
if (location.href.startsWith("lumen://app/start")) {
  require("electron").contextBridge.exposeInMainWorld("lumenStart", {
    today: () => ipcRenderer.invoke("startInfo"),
    openDiary: () => ipcRenderer.invoke("startInfo", "openDiary"),
    sos: () => ipcRenderer.invoke("startInfo", "sos"),
    calendar: () => ipcRenderer.invoke("startInfo", "calendar"),
    look: () => ipcRenderer.invoke("startInfo", "look"),
    heute: () => ipcRenderer.invoke("startInfo", "heute"),
    fokus: () => ipcRenderer.invoke("startInfo", "fokus"),
    wetter: () => ipcRenderer.invoke("wetter", "kurz"),
    wetterOpen: () => ipcRenderer.invoke("wetter", "open"),
    mail: () => ipcRenderer.invoke("startInfo", "mail"),
    statistik: () => ipcRenderer.invoke("startInfo", "statistik"),
    programm: () => ipcRenderer.invoke("startInfo", "programm"),
    karte: () => ipcRenderer.invoke("startInfo", "karte"),
    werkzeug: (n) => ipcRenderer.invoke("startInfo", "werkzeug", n),
    seite: (n) => ipcRenderer.invoke("startInfo", "seite", n),
    symbole: () => ipcRenderer.invoke("startInfo", "symbole"),
    ermutigung: () => ipcRenderer.invoke("startInfo", "ermutigung"),
    ermutigungWeg: () => ipcRenderer.invoke("startInfo", "ermutigungWeg")
  });
}
if (location.href.startsWith("lumen://app/blocked")) {
  require("electron").contextBridge.exposeInMainWorld("lumenBlocked", {
    info: () => ipcRenderer.invoke("blockedPage"),
    sos: () => ipcRenderer.invoke("blockedPage", "sos"),
    diary: () => ipcRenderer.invoke("blockedPage", "diary"),
    fokusEnde: () => ipcRenderer.invoke("fokus", "beenden"),
    schlafPlus: () => ipcRenderer.invoke("fokus", "schlafPlus"),
    release: (pin, mode) => ipcRenderer.invoke("blockedPage", { release: { pin: String(pin), mode: mode === "always" ? "always" : "hour" } }),
    anfrage: (art, grund, weg) => ipcRenderer.invoke("blockedPage", { anfrage: { art: String(art || ""), grund: String(grund || "").slice(0, 200), weg: weg === "mail" ? "mail" : "kopie" } })
  });
}
if (location.href.startsWith("lumen://app/")) {
  require("electron").contextBridge.exposeInMainWorld("lumenLook", {
    look: () => ipcRenderer.invoke("look", "get"),
    onChange: (fn) => ipcRenderer.on("look-changed", (e, l) => fn(l))
  });
}
require_pw_src();
require_pf_src();
if (/^https:$/.test(location.protocol) && window.top === window) window.addEventListener("DOMContentLoaded", () => {
  const l = document.documentElement.lang;
  if (l) require("electron").ipcRenderer.send("seitensprache", l);
});
require_yt_src();
if (/^https?:/.test(location.href)) {
  const suchfeld = (el) => el && el.tagName && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" && /^(search|text|)$/i.test(el.type || "")) && (el.type === "search" || /such|search|query|^q$|keyword|term|find/i.test((el.name || "") + " " + (el.id || "") + " " + (el.getAttribute("aria-label") || "") + " " + (el.placeholder || "") + " " + (el.getAttribute("role") || "")) || el.form && /search|such/i.test((el.form.action || "") + " " + (el.form.getAttribute("role") || "")));
  const sperren = (e, el) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    try {
      el.value = "";
    } catch {
    }
    ipcRenderer.send("suchsperre");
  };
  const pruefen = (el) => {
    const v = el && el.value;
    return !!v && ipcRenderer.sendSync("suchpruefung", String(v).slice(0, 300));
  };
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const el = e.target;
    if (suchfeld(el) && pruefen(el)) sperren(e, el);
  }, true);
  window.addEventListener("submit", (e) => {
    const f = e.target;
    if (!f || !f.elements) return;
    for (const el of f.elements) if (suchfeld(el) && pruefen(el)) return sperren(e, el);
  }, true);
  let tt = null;
  window.addEventListener("input", (e) => {
    const el = e.target;
    if (!suchfeld(el)) return;
    clearTimeout(tt);
    tt = setTimeout(() => {
      if (pruefen(el)) {
        el.value = "";
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.placeholder = "Dieser Suchbegriff ist gesperrt";
      }
    }, 900);
  }, true);
}
window.__kfBlockPage = () => ipcRenderer.invoke("kf", { type: "blockPage" });
function start() {
  require_content2();
}
if (document.documentElement) start();
else new MutationObserver((m, o) => {
  if (document.documentElement) {
    o.disconnect();
    start();
  }
}).observe(document, { childList: true });
