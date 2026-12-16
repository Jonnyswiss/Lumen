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
          const vd = r && r.ok ? verdict(r.scores) : unknownVerdict();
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
          await sampleVideo(v, true);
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
    fokus: () => ipcRenderer.invoke("startInfo", "fokus")
  });
}
if (location.href.startsWith("lumen://app/blocked")) {
  require("electron").contextBridge.exposeInMainWorld("lumenBlocked", {
    info: () => ipcRenderer.invoke("blockedPage"),
    sos: () => ipcRenderer.invoke("blockedPage", "sos"),
    diary: () => ipcRenderer.invoke("blockedPage", "diary"),
    fokusEnde: () => ipcRenderer.invoke("fokus", "beenden"),
    release: (pin, mode) => ipcRenderer.invoke("blockedPage", { release: { pin: String(pin), mode: mode === "always" ? "always" : "hour" } })
  });
}
if (location.href.startsWith("lumen://app/")) {
  require("electron").contextBridge.exposeInMainWorld("lumenLook", {
    look: () => ipcRenderer.invoke("look", "get"),
    onChange: (fn) => ipcRenderer.on("look-changed", (e, l) => fn(l))
  });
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
