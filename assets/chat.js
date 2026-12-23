(function () {
  "use strict";

  const KB_URL = "generated/studio-kb.json";
  const STOP_WORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "for", "from",
    "how", "i", "in", "is", "it", "me", "my", "of", "on", "or", "tell", "that",
    "the", "to", "us", "we", "what", "when", "where", "which", "who", "why", "with", "you"
  ]);
  const DOC_INTENT_WORDS = new Set([
    "drawing", "drawings", "pdf", "pdfs", "plan", "plans", "sheet", "sheets", "document", "documents"
  ]);
  const MODEL_INTENT_WORDS = new Set([
    "3d", "model", "models", "glb", "gltf", "orbit", "ar"
  ]);
  const PANO_INTENT_WORDS = new Set([
    "360", "panorama", "panoramas", "pano", "vr", "tour"
  ]);
  const MEDIA_INTENT_WORDS = new Set([
    "photo", "photos", "image", "images", "picture", "pictures", "media",
    "gallery", "portfolio", "example", "examples", "render", "renders", "video",
    ...DOC_INTENT_WORDS,
    ...MODEL_INTENT_WORDS,
    ...PANO_INTENT_WORDS
  ]);

  const QUICK_PROMPTS = [
    "Build or renovate",
    "Projects & photos",
    "How to start & contact"
  ];

  const DISCIPLINE_PROMPTS = {
    Architecture: ["Build a home or building", "Process & timelines", "How to start & contact"],
    Interiors: ["Interiors & custom work", "Fee structure", "How to start & contact"],
    Design: ["Interiors & custom work", "Deliverables & 3D views", "How to start & contact"],
    Planning: ["Master planning & landscape", "Pre-purchase check", "How to start & contact"],
    Revitalization: ["Renovate an existing space", "Site visits & supervision", "How to start & contact"],
    Ideas: ["Process & timelines", "Podcasts & talks", "How to start & contact"],
    Alternate: ["Sustainable & off-grid homes", "Process & timelines", "How to start & contact"],
    Digital: ["Revit & BIM automation", "Podcasts & talks", "How to start & contact"],
    Landscape: ["Master planning & landscape", "Sustainable & off-grid homes", "How to start & contact"]
  };

  const SYNONYMS = {
    price: ["fee", "cost", "pricing"],
    prices: ["fee", "cost", "pricing"],
    charges: ["fee", "cost"],
    charge: ["fee", "cost"],
    expensive: ["fee", "budget", "cost"],
    money: ["fee", "budget", "cost"],
    duration: ["timeline", "schedule"],
    time: ["timeline", "schedule"],
    months: ["timeline"],
    bungalow: ["house", "villa", "home"],
    flat: ["apartment", "interiors"],
    condo: ["apartment", "interiors"],
    remodel: ["renovate", "renovation"],
    refurbish: ["renovate", "renovation"],
    repair: ["renovate", "retrofit"],
    yard: ["garden", "landscape"],
    outdoor: ["landscape", "courtyard", "terrace"],
    eco: ["sustainable", "passive", "off-grid"],
    green: ["sustainable", "passive"],
    reach: ["contact", "phone", "email"],
    call: ["phone", "contact"],
    meet: ["consultation", "contact", "office"],
    pic: ["photos", "images"],
    pics: ["photos", "images"],
    photo: ["photos", "images"],
    image: ["images", "photos"],
    work: ["projects", "portfolio"],
    portfolio: ["projects", "photos", "gallery"]
  };

  const state = {
    kb: null,
    kbPromise: null,
    isOpen: false,
    activeDiscipline: "",
    tier2Endpoint: ""
  };

  function stem(word) {
    return word
      .replace(/(ing|ies|ied|ed|es|s)$/, (m) => (m === "ies" ? "y" : m === "ied" ? "y" : ""))
      .trim();
  }

  function tokenize(text) {
    const base = String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 1 && !STOP_WORDS.has(t));

    const expanded = new Set();
    for (const tok of base) {
      expanded.add(tok);
      const st = stem(tok);
      if (st.length > 2) expanded.add(st);
      if (SYNONYMS[tok]) {
        SYNONYMS[tok].forEach((s) => expanded.add(s));
      }
    }
    return Array.from(expanded);
  }

  function loadKB() {
    if (state.kb) return Promise.resolve(state.kb);
    if (!state.kbPromise) {
      state.kbPromise = fetch(KB_URL)
        .then((res) => {
          if (!res.ok) throw new Error(`Failed to load ${KB_URL} (${res.status})`);
          return res.json();
        })
        .then((data) => {
          state.kb = data;
          return data;
        })
        .catch((err) => {
          state.kbPromise = null;
          throw err;
        });
    }
    return state.kbPromise;
  }

  function scoreEntry(entry, rawQuery, tokens) {
    let score = 0;
    const qLower = rawQuery.toLowerCase();
    const titleLower = (entry.title || "").toLowerCase();
    const idLower = (entry.id || "").toLowerCase();

    if (qLower.includes(titleLower) || qLower.includes(idLower)) {
      score += 12;
    }

    const titleWords = titleLower.replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
    for (const tok of tokens) {
      if (titleWords.some((w) => w === tok || stem(w) === tok)) {
        score += 3.5;
      }
    }

    const tags = Array.isArray(entry.tags) ? entry.tags : [];
    for (const tag of tags) {
      const tLower = tag.toLowerCase();
      const tStem = stem(tLower);
      if (qLower.includes(tLower)) {
        score += 8;
      } else {
        for (const tok of tokens) {
          if (tLower === tok || tStem === tok) score += 5;
          else if (tLower.includes(tok) || tok.includes(tLower)) score += 2.5;
        }
      }
    }

    const summaryLower = (entry.summary || "").toLowerCase();
    const headingsText = (entry.sections || []).map((s) => s.heading.toLowerCase()).join(" ");
    const keywordSet = new Set(entry.keywords || []);

    for (const tok of tokens) {
      if (summaryLower.includes(tok)) score += 3;
      if (headingsText.includes(tok)) score += 3;
      if (keywordSet.has(tok) || (entry.keywords || []).some((k) => stem(k) === tok)) {
        score += 1.5;
      }
    }

    if (state.activeDiscipline && entry.discipline) {
      const target = state.activeDiscipline.toLowerCase();
      const entryDisciplines = String(entry.discipline).toLowerCase().split(",").map((d) => d.trim());
      if (entryDisciplines.includes(target)) {
        score += 1.5;
      }
    }

    return score;
  }

  function detectDisciplineFilter(rawQuery) {
    const qLower = String(rawQuery || "").toLowerCase();
    for (const name of Object.keys(DISCIPLINE_PROMPTS)) {
      if (new RegExp(`\\b${name.toLowerCase()}\\b`).test(qLower)) {
        return name;
      }
    }
    if (/\balternative\b/.test(qLower)) return "Alternate";
    return "";
  }

  function getProjectEntries(kb, filterDiscipline) {
    const entries = (kb && Array.isArray(kb.entries)) ? kb.entries : [];
    const projects = entries.filter(
      (e) => (e.source || "").startsWith("knowledge/projects/") && getMediaItems(e).length > 0
    );
    if (!filterDiscipline) return projects;
    const target = filterDiscipline.toLowerCase();
    return projects.filter((e) =>
      String(e.discipline || "")
        .toLowerCase()
        .split(",")
        .map((d) => d.trim())
        .includes(target)
    );
  }

  function routeQuery(rawQuery, kb) {
    const tokens = tokenize(rawQuery);
    const wantsDocs = tokens.some((t) => DOC_INTENT_WORDS.has(t));
    const wantsModel = tokens.some((t) => MODEL_INTENT_WORDS.has(t));
    const wantsPano = tokens.some((t) => PANO_INTENT_WORDS.has(t));
    const wantsMedia = wantsDocs || wantsModel || wantsPano || tokens.some((t) => MEDIA_INTENT_WORDS.has(t));
    const requestedDiscipline = detectDisciplineFilter(rawQuery);
    const entries = (kb && Array.isArray(kb.entries)) ? kb.entries : [];

    const ranked = entries
      .map((entry) => ({
        entry,
        score: scoreEntry(entry, rawQuery, tokens)
      }))
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    if (!best || best.score < 2.5) {
      return {
        tier: 1,
        matched: false,
        wantsMedia,
        wantsDocs,
        wantsModel,
        wantsPano,
        requestedDiscipline,
        entry: null,
        topContext: ranked.slice(0, 3).map((r) => r.entry),
        alternatives: entries.slice(0, 4)
      };
    }

    return {
      tier: 1,
      matched: true,
      wantsMedia,
      wantsDocs,
      wantsModel,
      wantsPano,
      requestedDiscipline,
      score: best.score,
      entry: best.entry,
      topContext: ranked.slice(0, 5).map((r) => r.entry),
      related: ranked.slice(1, 3).filter((r) => r.score >= 2.5).map((r) => r.entry)
    };
  }

  function isDrawingOrDoc(item) {
    return Boolean(item && (item.type === "document" || /\/drawings\//i.test(item.path || "")));
  }

  function isModelItem(item) {
    return Boolean(item && (item.type === "model" || /\.(glb|gltf)$/i.test(item.path || "")));
  }

  function isPanoItem(item) {
    return Boolean(item && (item.type === "panorama" || /[-_]360\.[^.]+$/i.test(item.path || "") || /\/360\//i.test(item.path || "")));
  }

  let modelViewerPromise = null;
  function loadModelViewer() {
    if (window.customElements && window.customElements.get("model-viewer")) {
      return Promise.resolve();
    }
    if (!modelViewerPromise) {
      modelViewerPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.type = "module";
        script.src = "https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js";
        script.onload = () => resolve();
        script.onerror = () => {
          modelViewerPromise = null;
          reject(new Error("Failed to load 3D viewer"));
        };
        document.head.appendChild(script);
      });
    }
    return modelViewerPromise;
  }

  let pannellumPromise = null;
  function loadPannellum() {
    if (window.pannellum) return Promise.resolve();
    if (!pannellumPromise) {
      pannellumPromise = new Promise((resolve, reject) => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "https://cdn.jsdelivr.net/npm/pannellum@2.5.6/build/pannellum.css";
        document.head.appendChild(link);

        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/pannellum@2.5.6/build/pannellum.js";
        script.onload = () => resolve();
        script.onerror = () => {
          pannellumPromise = null;
          reject(new Error("Failed to load 360 viewer"));
        };
        document.head.appendChild(script);
      });
    }
    return pannellumPromise;
  }

  function getMediaItems(entry) {
    if (!entry) return [];
    const items = [];
    const seen = new Set();

    if (entry.heroImage && !seen.has(entry.heroImage)) {
      seen.add(entry.heroImage);
      items.push({
        path: entry.heroImage,
        type: "image",
        caption: `${entry.title} — Overview`
      });
    }

    if (Array.isArray(entry.media)) {
      for (const m of entry.media) {
        if (m && m.path && !seen.has(m.path)) {
          seen.add(m.path);
          items.push(m);
        }
      }
    }

    const bodyText = String(entry.body || "");
    const ytMatches = bodyText.matchAll(/https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,15})/gi);
    for (const m of ytMatches) {
      const videoId = m[1];
      const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
      if (!seen.has(embedUrl)) {
        seen.add(embedUrl);
        items.push({
          path: embedUrl,
          thumb: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          type: "youtube",
          videoId,
          caption: entry.title
        });
      }
    }

    return items;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatInlineHtml(text) {
    const placeholders = [];
    const withMdLinks = escapeHtml(text)
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)<]+)\)/g, (_, label, url) => {
        const idx = placeholders.length;
        placeholders.push(`<a class="tw-msg-link" href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
        return `\u0000LINK${idx}\u0000`;
      })
      .replace(/(https?:\/\/[^\s<]+)/g, (url) => {
        const clean = url.replace(/[.,);]+$/, "");
        const trail = url.slice(clean.length);
        return `<a class="tw-msg-link" href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>${trail}`;
      })
      .replace(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '<a class="tw-msg-link" href="mailto:$1">$1</a>')
      .replace(/(\+\d[\d\s-]{8,}\d)/g, (num) => {
        const tel = num.replace(/[\s-]+/g, "");
        return `<a class="tw-msg-link" href="tel:${tel}">${num}</a>`;
      });
    return withMdLinks.replace(/\u0000LINK(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] || "");
  }

  function renderSectionContent(content) {
    const blocks = String(content || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    return blocks.map((block) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const isList = lines.length > 0 && lines.every((l) => /^[-*]\s+/.test(l) || /^\d+\.\s+/.test(l));
      if (isList) {
        const itemsHtml = lines
          .map((l) => l.replace(/^([-*]|\d+\.)\s+/, ""))
          .map((l) => `<li>${formatInlineHtml(l)}</li>`)
          .join("");
        return `<ul class="tw-msg-list">${itemsHtml}</ul>`;
      }
      return `<p class="tw-msg-summary">${formatInlineHtml(block)}</p>`;
    }).join("");
  }

  function createUI() {
    const langOptionsHtml = [
      ["en", "EN", "English"], ["kn", "KN", "Kannada"], ["hi", "HI", "Hindi"],
      ["ta", "TA", "Tamil"], ["te", "TE", "Telugu"], ["ml", "ML", "Malayalam"],
      ["fr", "FR", "French"], ["de", "DE", "German"], ["es", "ES", "Spanish"],
      ["ja", "JA", "Japanese"], ["other", "+", "Other language"]
    ].map(([v, l, name]) => `<option value="${v}" title="${name}">${l}</option>`).join("");

    const root = document.createElement("div");
    root.className = "tw-chat-root";
    root.id = "tw-chat-root";

    root.innerHTML = `
      <div class="tw-chat-launcher" id="tw-chat-launcher">
        <div class="tw-chat-launcher-head">
          <span class="tw-chat-dot" aria-hidden="true"></span>
          <span class="tw-chat-launcher-title">Dive right in</span>
        </div>
        <div class="tw-chat-launcher-copy">Prefer to test the waters without wading through the dense conceptual islands above?</div>
        <div class="tw-chat-launcher-cta">Every path flows here anyway. Ask us directly.</div>
        <form class="tw-chat-launcher-form" id="tw-chat-launcher-form">
          <svg class="tw-chat-launcher-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
          <input type="text" class="tw-chat-launcher-input" id="tw-chat-launcher-input" placeholder="Ask us about our work, process, fees, etc." autocomplete="off" aria-label="Ask Testing Waters" />
          <select class="tw-chat-lang-select tw-chat-launcher-lang" id="tw-chat-launcher-lang" aria-label="Chat language" title="Language">${langOptionsHtml}</select>
          <button type="button" class="tw-chat-launcher-mic" id="tw-chat-launcher-mic" aria-label="Voice input" title="Speak your question" hidden>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 1 0-7 0v5A3.5 3.5 0 0 0 12 15z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M9 21.5h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
          <button type="submit" class="tw-chat-launcher-badge">Ask &rarr;</button>
        </form>
        <div class="tw-chat-launcher-prompts" id="tw-chat-launcher-prompts" aria-label="Suggested prompts"></div>
      </div>
      <div class="tw-chat-backdrop" id="tw-chat-backdrop" hidden>
        <section class="tw-chat-panel" id="tw-chat-panel" role="dialog" aria-modal="true" aria-label="Testing Waters Studio Guide">
        <header class="tw-chat-header">
          <div class="tw-chat-title-wrap">
            <span class="tw-chat-dot" aria-hidden="true"></span>
            <span class="tw-chat-title">Testing Waters Guide</span>
          </div>
          <div class="tw-chat-header-actions">
            <select class="tw-chat-lang-select" id="tw-chat-lang-select" aria-label="Chat language" title="Language">${langOptionsHtml}</select>
            <button type="button" class="tw-chat-close" id="tw-chat-close" aria-label="Close Studio Guide">&times;</button>
          </div>
        </header>
        <div class="tw-chat-contact-bar">
          <span class="tw-chat-contact-note">Ask below or contact directly</span>
          <span class="tw-chat-contact-icons">
            <a href="tel:+919886402289" title="Call +91 98864 02289" aria-label="Call +91 98864 02289">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.3 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1l-2.2 1.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
            </a>
            <a id="tw-chat-mailto" href="mailto:vikram@testingwaters.net?subject=Testing%20Waters%20%E2%80%94%20Project%20Inquiry" title="Email vikram@testingwaters.net" aria-label="Email">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
            </a>
            <a href="https://api.whatsapp.com/send/?phone=919886402289" target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a8.5 8.5 0 0 0-7.3 12.8L3.8 20.5l4.3-.9A8.5 8.5 0 1 0 12 3.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.3 9.2c.2-.4.4-.4.6-.4h.5c.2 0 .4.1.5.4l.6 1.4c.1.2 0 .5-.1.6l-.4.5c-.1.1-.1.3 0 .5.4.7 1.1 1.4 1.8 1.8.2.1.4.1.5 0l.5-.4c.2-.2.4-.2.6-.1l1.4.6c.3.1.4.3.4.5v.5c0 .3-.2.6-.5.8-.5.3-1.4.4-2.5 0-1.6-.6-3.3-2.3-3.9-3.9-.4-1.1-.3-2 0-2.5z" fill="currentColor"/></svg>
            </a>
            <a href="https://www.google.com/maps/search/?api=1&query=821%2C+4th+A+Cross%2C+9th+Main%2C+1st+Block%2C+Kalyan+Nagar%2C+Bangalore%2C+560043" target="_blank" rel="noopener noreferrer" title="Testing Waters — Kalyan Nagar, Bangalore" aria-label="Google Maps Location">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5c0 4.6 6.5 12.5 6.5 12.5S18.5 13.6 18.5 9A6.5 6.5 0 0 0 12 2.5z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="9" r="2.3" fill="currentColor"/></svg>
            </a>
          </span>
        </div>
        <div class="tw-chat-messages" id="tw-chat-messages" role="log" aria-live="polite"></div>
        <div class="tw-chat-chips" id="tw-chat-chips">
          ${QUICK_PROMPTS.map((q) => `<button type="button" class="tw-chip">${escapeHtml(q)}</button>`).join("")}
        </div>
        <form class="tw-chat-form" id="tw-chat-form">
          <input type="text" class="tw-chat-input" id="tw-chat-input" placeholder="Describe your project or question..." autocomplete="off" />
          <button type="button" class="tw-chat-mic" id="tw-chat-mic" aria-label="Voice input" title="Speak your question" hidden>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 1 0-7 0v5A3.5 3.5 0 0 0 12 15z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M9 21.5h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
          <button type="submit" class="tw-chat-send">Ask</button>
        </form>
        <p class="tw-chat-privacy">Unanswered questions may be noted anonymously to improve this guide.</p>
        </section>
      </div>
      <div class="tw-gallery-modal" id="tw-gallery-modal" hidden role="dialog" aria-modal="true" aria-label="Project media gallery">
        <div class="tw-gallery-dialog">
          <header class="tw-gallery-header">
            <span class="tw-gallery-title" id="tw-gallery-title"></span>
            <div class="tw-gallery-meta">
              <span class="tw-gallery-counter" id="tw-gallery-counter"></span>
              <button type="button" class="tw-gallery-close" id="tw-gallery-close" aria-label="Close gallery">&times;</button>
            </div>
          </header>
          <div class="tw-gallery-stage" id="tw-gallery-stage">
            <button type="button" class="tw-gallery-nav tw-gallery-prev" id="tw-gallery-prev" aria-label="Previous media">&#8249;</button>
            <button type="button" class="tw-gallery-nav tw-gallery-next" id="tw-gallery-next" aria-label="Next media">&#8250;</button>
          </div>
          <div class="tw-gallery-caption" id="tw-gallery-caption"></div>
          <div class="tw-gallery-thumbs" id="tw-gallery-thumbs"></div>
        </div>
      </div>
      <div class="tw-lang-modal" id="tw-lang-modal" hidden role="dialog" aria-modal="true" aria-label="Choose language">
        <form class="tw-lang-dialog" id="tw-lang-form">
          <div class="tw-lang-header">
            <span class="tw-lang-title">Language</span>
            <button type="button" class="tw-lang-close" id="tw-lang-close" aria-label="Close">&times;</button>
          </div>
          <p class="tw-lang-hint">Enter any language name or code (e.g. Marathi, Bengali, Korean, Dutch, mr, bn, ko)</p>
          <input type="text" class="tw-lang-input" id="tw-lang-input" placeholder="e.g. Marathi, Korean, Dutch…" autocomplete="off" />
          <div class="tw-lang-actions">
            <button type="button" class="tw-lang-cancel" id="tw-lang-cancel">Cancel</button>
            <button type="submit" class="tw-lang-apply">Apply</button>
          </div>
        </form>
      </div>
    `;

    const studioFooterRow = document.getElementById("studio-footer-row");
    const backdrop = root.querySelector("#tw-chat-backdrop");
    const galleryModal = root.querySelector("#tw-gallery-modal");
    const langModal = root.querySelector("#tw-lang-modal");
    const uiRefs = {
      root,
      launcher: root.querySelector("#tw-chat-launcher"),
      launcherForm: root.querySelector("#tw-chat-launcher-form"),
      launcherInput: root.querySelector("#tw-chat-launcher-input"),
      launcherBadge: root.querySelector(".tw-chat-launcher-badge"),
      launcherLang: root.querySelector("#tw-chat-launcher-lang"),
      launcherMic: root.querySelector("#tw-chat-launcher-mic"),
      launcherPrompts: root.querySelector("#tw-chat-launcher-prompts"),
      backdrop,
      panel: root.querySelector("#tw-chat-panel"),
      modalTitle: root.querySelector(".tw-chat-title"),
      langSelect: root.querySelector("#tw-chat-lang-select"),
      closeBtn: root.querySelector("#tw-chat-close"),
      contactNote: root.querySelector(".tw-chat-contact-note"),
      privacyNote: root.querySelector(".tw-chat-privacy"),
      mailtoLink: root.querySelector("#tw-chat-mailto"),
      messages: root.querySelector("#tw-chat-messages"),
      chips: root.querySelector("#tw-chat-chips"),
      form: root.querySelector("#tw-chat-form"),
      input: root.querySelector("#tw-chat-input"),
      sendBtn: root.querySelector(".tw-chat-send"),
      micBtn: root.querySelector("#tw-chat-mic"),
      galleryModal,
      galleryTitle: root.querySelector("#tw-gallery-title"),
      galleryCounter: root.querySelector("#tw-gallery-counter"),
      galleryClose: root.querySelector("#tw-gallery-close"),
      galleryStage: root.querySelector("#tw-gallery-stage"),
      galleryPrev: root.querySelector("#tw-gallery-prev"),
      galleryNext: root.querySelector("#tw-gallery-next"),
      galleryCaption: root.querySelector("#tw-gallery-caption"),
      galleryThumbs: root.querySelector("#tw-gallery-thumbs"),
      langModal,
      langForm: root.querySelector("#tw-lang-form"),
      langInput: root.querySelector("#tw-lang-input"),
      langCancel: root.querySelector("#tw-lang-cancel"),
      langClose: root.querySelector("#tw-lang-close")
    };

    document.documentElement.appendChild(root);
    if (backdrop) {
      document.documentElement.appendChild(backdrop);
    }
    if (galleryModal) {
      document.documentElement.appendChild(galleryModal);
    }
    if (langModal) {
      document.documentElement.appendChild(langModal);
    }
    if (studioFooterRow) {
      root.appendChild(studioFooterRow);
    }
    return uiRefs;
  }

  function initChat() {
    const ui = createUI();

    function scrollToBottom() {
      ui.messages.scrollTop = ui.messages.scrollHeight;
    }

    const galleryState = {
      title: "",
      items: [],
      index: 0,
      panoViewer: null
    };

    function destroyPanoViewer() {
      if (galleryState.panoViewer && typeof galleryState.panoViewer.destroy === "function") {
        try { galleryState.panoViewer.destroy(); } catch (_) {}
      }
      galleryState.panoViewer = null;
    }

    function renderGalleryItem() {
      const { items, index, title } = galleryState;
      const item = items[index];
      if (!item) return;

      destroyPanoViewer();
      ui.galleryStage.querySelectorAll(".tw-gallery-media, .tw-gallery-doc-card, .tw-gallery-model, .tw-gallery-pano, .tw-gallery-youtube").forEach((el) => el.remove());

      if (isModelItem(item)) {
        const wrap = document.createElement("div");
        wrap.className = "tw-gallery-model";
        wrap.textContent = "Loading 3D model…";
        ui.galleryStage.insertBefore(wrap, ui.galleryNext);
        loadModelViewer()
          .then(() => {
            if (galleryState.items[galleryState.index] !== item) return;
            wrap.innerHTML = "";
            const mv = document.createElement("model-viewer");
            mv.className = "tw-gallery-model-viewer";
            mv.setAttribute("src", item.path);
            mv.setAttribute("alt", item.caption || title);
            mv.setAttribute("camera-controls", "");
            mv.setAttribute("touch-action", "pan-y");
            mv.setAttribute("auto-rotate", "");
            mv.setAttribute("shadow-intensity", "1");
            mv.setAttribute("ar", "");
            wrap.appendChild(mv);
          })
          .catch(() => {
            wrap.textContent = "Unable to load 3D viewer.";
          });
      } else if (isPanoItem(item)) {
        const pano = document.createElement("div");
        pano.className = "tw-gallery-pano";
        pano.textContent = "Loading 360° view…";
        ui.galleryStage.insertBefore(pano, ui.galleryNext);
        loadPannellum()
          .then(() => {
            if (galleryState.items[galleryState.index] !== item) return;
            pano.textContent = "";
            galleryState.panoViewer = window.pannellum.viewer(pano, {
              type: "equirectangular",
              panorama: item.path,
              autoLoad: true,
              showZoomCtrl: true,
              compass: false
            });
          })
          .catch(() => {
            pano.textContent = "Unable to load 360° viewer.";
          });
      } else if (item.type === "youtube") {
        const frame = document.createElement("iframe");
        frame.className = "tw-gallery-youtube";
        frame.src = item.path;
        frame.title = item.caption || title;
        frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
        frame.allowFullscreen = true;
        ui.galleryStage.insertBefore(frame, ui.galleryNext);
      } else if (item.type === "video") {
        const video = document.createElement("video");
        video.className = "tw-gallery-media";
        video.src = item.path;
        video.controls = true;
        video.preload = "metadata";
        ui.galleryStage.insertBefore(video, ui.galleryNext);
      } else if (item.type === "document") {
        const card = document.createElement("div");
        card.className = "tw-gallery-doc-card tw-gallery-doc-card--pdf";
        const label = item.caption || item.name || "Document";
        card.innerHTML = `
          <iframe class="tw-gallery-pdf" src="${escapeHtml(item.path)}#view=FitH" title="${escapeHtml(label)}"></iframe>
          <div class="tw-gallery-doc-bar">
            <span class="tw-gallery-doc-name">${escapeHtml(label)}</span>
            <a class="tw-gallery-doc-link" href="${escapeHtml(item.path)}" target="_blank" rel="noopener noreferrer">Open PDF &#8599;</a>
          </div>
        `;
        ui.galleryStage.insertBefore(card, ui.galleryNext);
      } else {
        const img = document.createElement("img");
        img.className = "tw-gallery-media";
        img.src = item.path;
        img.alt = item.caption || title;
        ui.galleryStage.insertBefore(img, ui.galleryNext);
      }

      ui.galleryTitle.textContent = title;
      ui.galleryCounter.textContent = `${index + 1} / ${items.length}`;
      ui.galleryCaption.textContent = item.caption || item.name || title;

      const multi = items.length > 1;
      ui.galleryPrev.hidden = !multi;
      ui.galleryNext.hidden = !multi;
      ui.galleryThumbs.hidden = !multi;

      ui.galleryThumbs.querySelectorAll(".tw-gallery-thumb").forEach((btn, i) => {
        btn.classList.toggle("is-active", i === index);
      });
    }

    function cleanDisplayTitle(title) {
      return String(title || "").replace(/\s*\(\d{4}-\d{3}-[A-Z0-9]+\)\s*/g, " ").trim();
    }

    function openGallery(entry, startIndex = 0, customItems = null, customTitle = "") {
      const allItems = getMediaItems(entry);
      const visualItems = allItems.filter((m) => !isDrawingOrDoc(m) && !isModelItem(m) && !isPanoItem(m));
      const items = Array.isArray(customItems)
        ? customItems
        : (visualItems.length ? visualItems : allItems);
      if (!items.length) return;
      galleryState.title = cleanDisplayTitle(customTitle || entry.title) || "Testing Waters Media";
      galleryState.items = items;
      galleryState.index = Math.max(0, Math.min(startIndex, items.length - 1));

      ui.galleryThumbs.innerHTML = "";
      items.forEach((item, i) => {
        const thumb = document.createElement("button");
        thumb.type = "button";
        thumb.className = "tw-gallery-thumb";
        thumb.setAttribute("aria-label", item.caption || `Item ${i + 1}`);
        if (isModelItem(item)) {
          thumb.classList.add("tw-gallery-thumb--doc");
          thumb.title = item.caption || item.name || "3D Model";
          thumb.textContent = "3D";
        } else if (isPanoItem(item)) {
          thumb.classList.add("tw-gallery-thumb--doc");
          thumb.title = item.caption || item.name || "360° View";
          const label = item.caption || "360°";
          thumb.textContent = label.length > 14 ? label.slice(0, 13) + "…" : label;
        } else if (item.type === "youtube") {
          thumb.innerHTML = `<img src="${escapeHtml(item.thumb || "")}" loading="lazy" alt="" />`;
        } else if (item.type === "video") {
          thumb.innerHTML = `<video src="${escapeHtml(item.path)}" preload="metadata" muted></video>`;
        } else if (item.type === "document") {
          const shortName = (item.name || "PDF").replace(/\.pdf$/i, "");
          thumb.classList.add("tw-gallery-thumb--doc");
          thumb.title = item.caption || item.name || "PDF";
          thumb.textContent = shortName.length > 10 ? shortName.slice(0, 9) + "…" : shortName;
        } else {
          thumb.innerHTML = `<img src="${escapeHtml(item.path)}" loading="lazy" alt="" />`;
        }
        thumb.addEventListener("click", () => {
          galleryState.index = i;
          renderGalleryItem();
        });
        ui.galleryThumbs.appendChild(thumb);
      });

      renderGalleryItem();
      lastGalleryTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      ui.galleryModal.hidden = false;
      ui.galleryClose.focus();
    }

    let lastGalleryTrigger = null;
    let lastChatTrigger = null;

    function trapFocus(container, e) {
      if (e.key !== "Tab" || !container) return;
      const focusables = Array.from(
        container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => el.offsetParent !== null && !el.hidden);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !container.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }

    function closeGallery() {
      ui.galleryModal.hidden = true;
      destroyPanoViewer();
      ui.galleryStage.querySelectorAll(".tw-gallery-media, .tw-gallery-doc-card, .tw-gallery-model, .tw-gallery-pano, .tw-gallery-youtube").forEach((el) => el.remove());
      galleryState.items = [];
      if (lastGalleryTrigger && typeof lastGalleryTrigger.focus === "function") {
        lastGalleryTrigger.focus();
        lastGalleryTrigger = null;
      }
    }

    function stepGallery(delta) {
      if (!galleryState.items.length) return;
      galleryState.index = (galleryState.index + delta + galleryState.items.length) % galleryState.items.length;
      renderGalleryItem();
    }

    function appendUserMessage(text) {
      const el = document.createElement("div");
      el.className = "tw-msg tw-msg--user";
      el.textContent = text;
      ui.messages.appendChild(el);
      scrollToBottom();
      return el;
    }

    function createProjectThumbButton(proj) {
      const items = getMediaItems(proj);
      if (!items.length) return null;
      const thumbItem = items.find((m) => m && (m.thumb || m.path) && (m.type === "image" || m.type === "youtube" || !m.type));
      if (!thumbItem) {
        const fallbackBtn = document.createElement("button");
        fallbackBtn.type = "button";
        fallbackBtn.className = "tw-action-btn";
        fallbackBtn.textContent = "Open gallery";
        fallbackBtn.addEventListener("click", () => openGallery(proj, 0));
        return fallbackBtn;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tw-project-thumb-btn";
      btn.setAttribute("aria-label", thumbItem.type === "youtube" ? "Play video" : "Open project photos");
      const img = document.createElement("img");
      img.src = thumbItem.thumb || thumbItem.path;
      img.alt = "";
      img.loading = "lazy";
      btn.appendChild(img);
      btn.addEventListener("click", () => openGallery(proj, 0));
      return btn;
    }

    function appendBotResult(result, userQuery = "") {
      const el = document.createElement("div");
      el.className = "tw-msg tw-msg--bot";

      if (!result.matched) {
        const heading = result.rateLimited ? "Please Wait a Moment" : "How Can We Help?";
        const summary = result.rateLimited
          ? "Too many questions were sent in a short span. Please wait a minute to ask the live guide again, pick a topic below, or email Vikram directly."
          : "Tell me a bit about your project—for example whether you're building on a plot, renovating an existing space, or looking for interiors or BIM support—or pick a topic below:";
        el.innerHTML = `
          <div class="tw-msg-title">${heading}</div>
          <p class="tw-msg-summary">${summary}</p>
          <div class="tw-msg-actions"></div>
        `;
        const altActions = el.querySelector(".tw-msg-actions");
        (result.alternatives || []).forEach((a) => {
          if ((a.source || "").startsWith("knowledge/projects/")) {
            const thumbBtn = createProjectThumbButton(a);
            if (thumbBtn) altActions.appendChild(thumbBtn);
            return;
          }
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "tw-action-btn";
          btn.textContent = a.title;
          btn.addEventListener("click", () => handleQuery(a.title));
          altActions.appendChild(btn);
        });
        ui.messages.appendChild(el);
        scrollToBottom();
        return;
      }

      const { entry, wantsMedia, wantsDocs, wantsModel, wantsPano, related } = result;
      const sections = Array.isArray(entry.sections) ? entry.sections : [];
      const mediaItems = getMediaItems(entry);
      const visualItems = mediaItems.filter((m) => !isDrawingOrDoc(m) && !isModelItem(m) && !isPanoItem(m));
      const modelItems = mediaItems.filter((m) => isModelItem(m));
      const panoItems = mediaItems.filter((m) => isPanoItem(m));
      const drawingItems = mediaItems.filter((m) => isDrawingOrDoc(m));
      const bodyHtml = entry.body
        ? renderSectionContent(entry.body)
        : (entry.summary ? `<p class="tw-msg-summary">${escapeHtml(entry.summary)}</p>` : "") +
          sections.slice(0, 2).map((sec) => `<div class="tw-msg-section"><div class="tw-msg-section-h">${escapeHtml(sec.heading)}</div>${renderSectionContent(sec.content)}</div>`).join("");

      el.innerHTML = `
        <div class="tw-msg-title">${escapeHtml(cleanDisplayTitle(entry.title))}</div>
        ${bodyHtml}
        <div class="tw-msg-actions"></div>
      `;

      const actions = el.querySelector(".tw-msg-actions");
      const shownProjectIds = new Set();
      function appendProjectThumb(proj) {
        if (!proj || !proj.id || shownProjectIds.has(proj.id)) return;
        const btn = createProjectThumbButton(proj);
        if (btn) {
          shownProjectIds.add(proj.id);
          actions.appendChild(btn);
        }
      }

      if (entry.id === "show-me-testing-waters-projects-and-photos") {
        const activeFilter = result.requestedDiscipline || state.activeDiscipline;
        const allProjects = getProjectEntries(state.kb, "");
        if (activeFilter) {
          let projects = getProjectEntries(state.kb, activeFilter);
          if (!projects.length) projects = allProjects;
          projects.slice(0, 3).forEach(appendProjectThumb);
        } else {
          const interestGroups = [
            { label: "Residences", match: (p) => /residence|home|house/i.test(`${p.title} ${p.summary} ${(p.tags || []).join(" ")}`) },
            { label: "Cultural & Public", match: (p) => /museum|school|campus|public|airport/i.test(`${p.title} ${p.summary} ${(p.tags || []).join(" ")}`) },
            { label: "Computational & Urban", match: (p) => /digital|parametric|noise|street|furniture|urban|computational/i.test(`${p.title} ${p.summary} ${(p.tags || []).join(" ")}`) }
          ];
          const summaryEl = el.querySelector(".tw-msg-summary");
          if (summaryEl) {
            summaryEl.textContent = "We share project photos on request. Pick an interest below—or describe what you have in mind—to reveal matching work:";
          }
          interestGroups.forEach((grp) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tw-action-btn";
            btn.textContent = grp.label;
            btn.addEventListener("click", () => {
              actions.innerHTML = "";
              shownProjectIds.clear();
              const matched = allProjects.filter(grp.match);
              (matched.length ? matched : allProjects).slice(0, 3).forEach(appendProjectThumb);
            });
            actions.appendChild(btn);
          });
        }
      }

      if (visualItems.length > 0) {
        const mediaBtn = document.createElement("button");
        mediaBtn.type = "button";
        mediaBtn.className = "tw-action-btn";
        mediaBtn.textContent = `Open Media Gallery (${visualItems.length})`;
        mediaBtn.addEventListener("click", () => openGallery(entry, 0, visualItems));
        actions.appendChild(mediaBtn);
      }

      if (modelItems.length > 0) {
        const modelBtn = document.createElement("button");
        modelBtn.type = "button";
        modelBtn.className = "tw-action-btn";
        modelBtn.textContent = modelItems.length > 1 ? `3D Models (${modelItems.length})` : "3D Model";
        modelBtn.addEventListener("click", () =>
          openGallery(entry, 0, modelItems, `${entry.title} — 3D Model`)
        );
        actions.appendChild(modelBtn);
      }

      if (panoItems.length > 0) {
        const panoBtn = document.createElement("button");
        panoBtn.type = "button";
        panoBtn.className = "tw-action-btn";
        panoBtn.textContent = `360° Views (${panoItems.length})`;
        panoBtn.addEventListener("click", () =>
          openGallery(entry, 0, panoItems, `${entry.title} — 360° Views`)
        );
        actions.appendChild(panoBtn);
      }

      if (drawingItems.length > 0) {
        const docsBtn = document.createElement("button");
        docsBtn.type = "button";
        docsBtn.className = "tw-action-btn";
        docsBtn.textContent = `Drawings & PDFs (${drawingItems.length})`;
        docsBtn.addEventListener("click", () =>
          openGallery(entry, 0, drawingItems, `${entry.title} — Drawings & PDFs`)
        );
        actions.appendChild(docsBtn);
      }

      if (wantsMedia) {
        if (wantsModel && modelItems.length > 0) {
          openGallery(entry, 0, modelItems, `${entry.title} — 3D Model`);
        } else if (wantsPano && panoItems.length > 0) {
          openGallery(entry, 0, panoItems, `${entry.title} — 360° Views`);
        } else if (wantsDocs && drawingItems.length > 0) {
          openGallery(entry, 0, drawingItems, `${entry.title} — Drawings & PDFs`);
        } else if (visualItems.length > 0) {
          openGallery(entry, 0, visualItems);
        } else if (panoItems.length > 0) {
          openGallery(entry, 0, panoItems, `${entry.title} — 360° Views`);
        } else if (modelItems.length > 0) {
          openGallery(entry, 0, modelItems, `${entry.title} — 3D Model`);
        } else if (drawingItems.length > 0) {
          openGallery(entry, 0, drawingItems, `${entry.title} — Drawings & PDFs`);
        }
      }

      if (Array.isArray(result.recommendedProjects) && result.recommendedProjects.length > 0) {
        result.recommendedProjects.slice(0, 3).forEach(appendProjectThumb);
      }

      if (Array.isArray(result.sourceMediaEntries) && result.sourceMediaEntries.length > 0) {
        result.sourceMediaEntries.slice(0, 4).forEach(appendProjectThumb);
      }

      if (Array.isArray(result.sourceExternalPodcasts) && result.sourceExternalPodcasts.length > 0) {
        result.sourceExternalPodcasts.slice(0, 3).forEach((item) => {
          const linkBtn = document.createElement("a");
          linkBtn.className = "tw-action-btn";
          linkBtn.href = item.url;
          linkBtn.target = "_blank";
          linkBtn.rel = "noopener noreferrer";
          linkBtn.textContent = `${item.title} ↗`;
          actions.appendChild(linkBtn);
        });
      }

      if (Array.isArray(related) && related.length > 0) {
        related.slice(0, 2).forEach((rel) => {
          if ((rel.source || "").startsWith("knowledge/projects/")) {
            if (entry.id !== "show-me-testing-waters-projects-and-photos") {
              appendProjectThumb(rel);
            }
            return;
          }
          const relBtn = document.createElement("button");
          relBtn.type = "button";
          relBtn.className = "tw-action-btn";
          relBtn.textContent = rel.title;
          relBtn.addEventListener("click", () => handleQuery(rel.title));
          actions.appendChild(relBtn);
        });
      }

      if (result.rateLimited) {
        const note = document.createElement("p");
        note.className = "tw-msg-summary";
        note.textContent = "Too many questions in a short span—showing quick studio notes instead. Wait a minute to ask the live guide again, or contact Vikram directly above.";
        el.insertBefore(note, actions);
      }

      const needsInquiryHandoff = result.grounded === false || result.rateLimited ||
        /\b(fee|fees|cost|pricing|budget|timeline|schedule|start|commission|hire|available|availability|consult|contact|quote|estimate)\b/i.test(userQuery || "");
      if (needsInquiryHandoff && userQuery) {
        const mailLink = document.createElement("a");
        mailLink.className = "tw-action-btn";
        const subj = encodeURIComponent(
          state.activeDiscipline
            ? `Testing Waters — ${state.activeDiscipline} Inquiry`
            : "Testing Waters — Project Inquiry"
        );
        const bodyText = encodeURIComponent(`Hi Vikram,\n\nI was asking on the Testing Waters website:\n"${userQuery}"\n\n`);
        mailLink.href = `mailto:vikram@testingwaters.net?subject=${subj}&body=${bodyText}`;
        mailLink.textContent = "Email Vikram about this →";
        actions.appendChild(mailLink);
      }

      if (entry && entry.body && typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "tw-msg-copy-btn";
        copyBtn.textContent = "Copy";
        copyBtn.setAttribute("aria-label", "Copy response");
        copyBtn.addEventListener("click", () => {
          const textToCopy = [entry.title, entry.body].filter(Boolean).join("\n\n");
          navigator.clipboard.writeText(textToCopy).then(() => {
            if (typeof window.twHaptic === "function") window.twHaptic(6);
            copyBtn.textContent = "Copied";
            copyBtn.classList.add("is-copied");
            window.setTimeout(() => {
              copyBtn.textContent = "Copy";
              copyBtn.classList.remove("is-copied");
            }, 1600);
          }).catch(() => {});
        });
        actions.appendChild(copyBtn);
      }

      ui.messages.appendChild(el);
      scrollToBottom();
    }

    const conversationHistory = [];

    async function tryTier2Fallback(query, kb, tier1Result) {
      if (!state.tier2Endpoint) return null;
      const entries = (kb && Array.isArray(kb.entries)) ? kb.entries : [];
      const topContext = (tier1Result && Array.isArray(tier1Result.topContext)) ? tier1Result.topContext : [];
      const primaryMatchId = (tier1Result && tier1Result.matched && tier1Result.entry) ? tier1Result.entry.id : "";
      const projects = entries
        .filter((e) => (e.source || "").startsWith("knowledge/projects/"))
        .map((e) => ({
          id: e.id,
          title: e.title,
          discipline: e.discipline || "",
          projectStatus: e.projectStatus || "",
          year: e.year || "",
          location: e.location || "",
          tags: Array.isArray(e.tags) ? e.tags.slice(0, 12) : [],
          summary: (e.body || e.summary || "").slice(0, 280)
        }));

      const contextPayload = topContext.slice(0, 6).map((e) => ({
        id: e.id,
        title: e.title,
        discipline: e.discipline || "",
        epistemicStatus: e.epistemicStatus || ((e.source || "").startsWith("generated/external/") || (e.source || "").startsWith("knowledge/external/") ? "exploratory" : "documented"),
        body: String(e.body || e.summary || "").slice(0, 1500)
      }));

      const res = await fetch(state.tier2Endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(18000) : undefined,
        body: JSON.stringify({
          query,
          activeDiscipline: state.activeDiscipline,
          preferredLanguage: currentCustomLanguage ? currentCustomLanguage.label : (currentLangKey !== "en" && currentAskLocale ? currentAskLocale.name : ""),
          primaryMatchId,
          guardStrikes: state.guardStrikes || 0,
          history: conversationHistory.slice(-6),
          studio: kb.studio || {},
          context: contextPayload,
          projects
        })
      });
      if (res.status === 429) {
        if (tier1Result) tier1Result.rateLimited = true;
        return null;
      }
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !data.answer) return null;

      const projectIds = Array.isArray(data.projectIds) ? data.projectIds : [];
      const recommendedProjects = projectIds
        .map((id) => entries.find((e) => e.id === id))
        .filter(Boolean);

      if (data.provider === "guard") {
        state.guardStrikes = (state.guardStrikes || 0) + 1;
      }

      function toExternalPodcast(e) {
        if (!e || getMediaItems(e).some((m) => m.type === "youtube")) return null;
        if (!Array.isArray(e.tags) || !e.tags.some((t) => /^(podcast|talk)$/i.test(t))) return null;
        const m = String(e.body || "").match(/https?:\/\/[^\s)]+/);
        return m ? { title: cleanDisplayTitle(e.title), url: m[0] } : null;
      }

      const sourceIds = Array.isArray(data.sourceIds) ? data.sourceIds : [];
      const sourceEntries = sourceIds.map((id) => entries.find((e) => e.id === id)).filter(Boolean);
      const sourceMediaEntries = sourceEntries.filter((e) => getMediaItems(e).some((m) => m.type === "youtube"));
      const sourceExternalPodcasts = sourceEntries.map(toExternalPodcast).filter(Boolean);

      return {
        tier: 2,
        matched: true,
        wantsMedia: false,
        grounded: data.grounded !== false,
        terminate: Boolean(data.terminate),
        translatedQuery: String(data.translatedQuery || "").trim(),
        sourceIds,
        sourceMediaEntries,
        sourceExternalPodcasts,
        recommendedProjects,
        entry: {
          title: data.title || "Testing Waters — Studio Guide",
          body: data.answer,
          media: []
        }
      };
    }

    async function tryBrowserLlmFallback(query, kb, tier1Result) {
      const lm = typeof window !== "undefined" ? (window.LanguageModel || (window.ai && window.ai.languageModel)) : null;
      if (!lm || typeof lm.create !== "function") return null;
      try {
        if (typeof lm.availability === "function") {
          const status = await lm.availability();
          if (status !== "available") return null;
        } else if (typeof lm.capabilities === "function") {
          const caps = await lm.capabilities();
          if (!caps || caps.available !== "readily") return null;
        }
        const topContext = (tier1Result && Array.isArray(tier1Result.topContext)) ? tier1Result.topContext : [];
        const ctxText = topContext
          .slice(0, 4)
          .map((e) => `- ${e.title}: ${String(e.body || e.summary || "").slice(0, 700)}`)
          .join("\n");
        const session = await lm.create({
          systemPrompt: "You speak for Testing Waters, an architecture and design studio in Bangalore led by Vikram Subbaiah. Answer in 2-4 clear sentences using only the provided studio context. If the context lacks the answer, say so and suggest contacting vikram@testingwaters.net or +91 98864 02289."
        });
        try {
          const prompt = `Studio: ${JSON.stringify((kb && kb.studio) || {})}\n\nContext:\n${ctxText}\n\nQuestion: ${query}`;
          const answer = String(await session.prompt(prompt) || "").trim();
          if (!answer) return null;
          return {
            tier: 2,
            matched: true,
            wantsMedia: false,
            grounded: topContext.length > 0 && Boolean(tier1Result && tier1Result.matched),
            sourceIds: [],
            sourceMediaEntries: [],
            sourceExternalPodcasts: [],
            recommendedProjects: [],
            entry: {
              title: (tier1Result && tier1Result.entry && tier1Result.entry.title) || "Testing Waters — Studio Guide",
              body: answer,
              media: []
            }
          };
        } finally {
          if (session && typeof session.destroy === "function") session.destroy();
        }
      } catch (_) {
        return null;
      }
    }

    function terminateChatSession() {
      state.terminated = true;
      stopVoice();
      if (ui.panel) ui.panel.classList.add("is-terminated");
      if (ui.input) ui.input.disabled = true;
      const sendBtn = ui.form && ui.form.querySelector(".tw-chat-send");
      if (sendBtn) sendBtn.disabled = true;
      if (ui.micBtn) ui.micBtn.disabled = true;
      if (ui.chips) ui.chips.hidden = true;
      if (ui.form) ui.form.hidden = true;
    }

    async function handleQuery(rawText, displayText) {
      if (state.terminated) return;
      const query = String(rawText || "").trim();
      if (!query) return;
      const shownText = String(displayText || query).trim();
      const userMsgEl = appendUserMessage(shownText);

      const detectedLang = detectLocaleFromText(query);
      if (detectedLang) applyAskLocale(detectedLang);

      let thinkingEl = null;
      try {
        const kb = await loadKB();
        const isPodcastDirectory = /^podcasts?\s*&\s*talks?$/i.test(query);
        let result;
        if (isPodcastDirectory) {
          const allTalks = (kb.entries || []).filter((e) =>
            Array.isArray(e.tags) && e.tags.some((t) => /^(podcast|talk)$/i.test(t))
          );
          const ytTalks = allTalks.filter((e) => getMediaItems(e).some((m) => m.type === "youtube"));
          const extTalks = allTalks
            .filter((e) => !getMediaItems(e).some((m) => m.type === "youtube"))
            .map((e) => {
              const m = String(e.body || "").match(/https?:\/\/[^\s)]+/);
              return m ? { title: cleanDisplayTitle(e.title), url: m[0] } : null;
            })
            .filter(Boolean);
          result = {
            tier: 1,
            matched: true,
            wantsMedia: false,
            grounded: true,
            sourceMediaEntries: ytTalks,
            sourceExternalPodcasts: extTalks,
            entry: {
              title: "Testing Waters — Podcasts & Talks",
              body: "Conversations on architectural pedagogy, DesignScript, computational design, and retail space automation. Select a thumbnail to watch in the viewer, or open external episodes below.",
              media: []
            }
          };
        } else {
          result = routeQuery(query, kb);
        }
        const isProjectDirectory = result.matched && result.entry && result.entry.id === "show-me-testing-waters-projects-and-photos";
        const isDirectMediaRequest = result.matched && result.wantsMedia && result.entry && getMediaItems(result.entry).length > 0;
        const shouldUseTier2 = state.tier2Endpoint && !isPodcastDirectory && !isProjectDirectory && !isDirectMediaRequest;
        if (shouldUseTier2) {
          thinkingEl = document.createElement("div");
          thinkingEl.className = "tw-msg tw-msg--bot";
          thinkingEl.textContent = currentAskLocale ? currentAskLocale.thinking : "Thinking…";
          ui.messages.appendChild(thinkingEl);
          scrollToBottom();
          try {
            let tier2 = await tryTier2Fallback(query, kb, result);
            if (!tier2 && !result.rateLimited) {
              tier2 = await tryBrowserLlmFallback(query, kb, result);
            }
            if (tier2) {
              result = tier2;
              if (userMsgEl && tier2.translatedQuery && !displayText) {
                userMsgEl.textContent = tier2.translatedQuery;
              }
            }
          } catch (_) {
            if (!result.rateLimited) {
              const localAi = await tryBrowserLlmFallback(query, kb, result);
              if (localAi) result = localAi;
            }
          }
          if (thinkingEl && thinkingEl.parentNode) thinkingEl.remove();
          thinkingEl = null;
        }
        appendBotResult(result, query);
        if (result && result.terminate) {
          terminateChatSession();
        }
        conversationHistory.push({ role: "user", text: query });
        if (result && result.entry) {
          conversationHistory.push({
            role: "assistant",
            text: String(result.entry.body || result.entry.summary || result.entry.title || "").slice(0, 400)
          });
        }
        if (conversationHistory.length > 10) {
          conversationHistory.splice(0, conversationHistory.length - 10);
        }
      } catch (err) {
        if (thinkingEl && thinkingEl.parentNode) thinkingEl.remove();
        const errEl = document.createElement("div");
        errEl.className = "tw-msg tw-msg--bot";
        errEl.textContent = "Unable to load studio knowledge base right now. Please try again.";
        ui.messages.appendChild(errEl);
        scrollToBottom();
      }
    }

    let stopVoice = () => {};

    function initVoiceInput() {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec || !ui.micBtn) return;

      ui.micBtn.hidden = false;
      if (ui.launcherMic) {
        ui.launcherMic.hidden = false;
        ui.launcherMic.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (typeof window.twHaptic === "function") window.twHaptic(10);
          setOpen(true, activeContextDiscipline ? { discipline: activeContextDiscipline } : undefined);
          ui.micBtn.click();
        });
      }
      const recognition = new SpeechRec();
      recognition.lang = "en-IN";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let listening = false;
      let finalTranscript = "";

      function setListening(active) {
        listening = active;
        ui.micBtn.classList.toggle("is-listening", active);
        ui.micBtn.setAttribute("aria-pressed", String(active));
        ui.micBtn.title = active ? "Listening… click to stop" : "Speak your question";
      }

      stopVoice = () => {
        if (!listening) return;
        try {
          recognition.stop();
        } catch (_) {}
        setListening(false);
      };

      recognition.addEventListener("result", (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const chunk = e.results[i][0].transcript;
          if (e.results[i].isFinal) {
            finalTranscript += chunk;
          } else {
            interim += chunk;
          }
        }
        ui.input.value = (finalTranscript + interim).trim();
      });

      recognition.addEventListener("end", () => {
        const spoken = finalTranscript.trim();
        finalTranscript = "";
        setListening(false);
        if (spoken) {
          ui.input.value = "";
          handleQuery(spoken);
        }
      });

      recognition.addEventListener("error", () => {
        finalTranscript = "";
        setListening(false);
      });

      ui.micBtn.addEventListener("click", () => {
        if (listening) {
          stopVoice();
          return;
        }
        finalTranscript = "";
        try {
          recognition.lang = (currentCustomLanguage && currentCustomLanguage.speechLang) || (currentAskLocale && currentAskLocale.speechLang) || navigator.language || "en-IN";
          recognition.start();
          setListening(true);
        } catch (_) {
          setListening(false);
        }
      });
    }

    initVoiceInput();

    function renderChips(prompts) {
      const chipMap = currentAskLocale && currentAskLocale.chips;
      ui.chips.innerHTML = prompts
        .map((q) => {
          const label = (chipMap && chipMap[q]) || q;
          return `<button type="button" class="tw-chip" data-query="${escapeHtml(q)}">${escapeHtml(label)}</button>`;
        })
        .join("");
    }

    function applyContext(discipline) {
      const clean = discipline ? String(discipline).trim() : "";
      state.activeDiscipline = clean;
      if (ui.mailtoLink) {
        const subject = clean
          ? `Testing Waters — ${clean} Inquiry`
          : "Testing Waters — Project Inquiry";
        ui.mailtoLink.href = `mailto:vikram@testingwaters.net?subject=${encodeURIComponent(subject)}`;
      }

      const prompts = (clean && DISCIPLINE_PROMPTS[clean]) || QUICK_PROMPTS;
      renderChips(prompts);

      const hasUserMessages = Boolean(ui.messages.querySelector(".tw-msg--user"));
      if (!hasUserMessages) {
        ui.messages.innerHTML = "";
        const welcome = document.createElement("div");
        welcome.className = "tw-msg tw-msg--bot";
        if (clean) {
          const article = /^[AEIOU]/i.test(clean) ? "an" : "a";
          const discIntro = currentAskLocale && currentAskLocale.welcomeDiscipline
            ? currentAskLocale.welcomeDiscipline.replace(/\{discipline\}/g, escapeHtml(clean))
            : `Looking to discuss ${article} <strong>${escapeHtml(clean)}</strong> project? Reach us directly above, or ask about our process, timelines, or fees below.`;
          welcome.innerHTML = `
            <div class="tw-msg-title">Testing Waters — ${escapeHtml(clean)}</div>
            <p class="tw-msg-summary">${discIntro}</p>
            <div class="tw-msg-actions"></div>
          `;
          const welcomeActions = welcome.querySelector(".tw-msg-actions");
          loadKB()
            .then((kb) => {
              if (state.activeDiscipline !== clean || !welcome.isConnected) return;
              const matches = getProjectEntries(kb, clean).slice(0, 3);
              matches.forEach((proj) => {
                const btn = createProjectThumbButton(proj);
                if (btn) welcomeActions.appendChild(btn);
              });
            })
            .catch(() => {});
        } else {
          const wTitle = (currentAskLocale && currentAskLocale.welcomeTitle) || "Testing Waters — Studio Guide";
          const wBody = (currentAskLocale && currentAskLocale.welcomeBody) ||
            `<p class="tw-msg-summary"><strong>Testing Waters</strong> (est. 2004, Bangalore) is an architecture and design practice led by Vikram Subbaiah—working across architecture, interiors, planning, alternate construction, and computational design, guided by the philosophy <em>For Everything A Reason</em>.</p><p class="tw-msg-summary">Pick a topic below, or ask anything about our work, process, or starting a project.</p>`;
          welcome.innerHTML = `
            <div class="tw-msg-title">${wTitle}</div>
            ${wBody}
          `;
        }
        ui.messages.appendChild(welcome);
      }
    }

    function setOpen(open, opts) {
      if (open && !state.isOpen) {
        lastChatTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : ui.launcher;
      }
      state.isOpen = open;
      ui.backdrop.hidden = !open;
      ui.launcher.setAttribute("aria-expanded", String(open));

      if (!open) {
        stopVoice();
        if (lastChatTrigger && typeof lastChatTrigger.focus === "function") {
          lastChatTrigger.focus();
          lastChatTrigger = null;
        }
        return;
      }

      loadKB().catch(() => {});
      applyContext(opts && opts.discipline);
      if (state.terminated) {
        ui.closeBtn.focus();
      } else {
        ui.input.focus();
      }
    }

    let activeContextDiscipline = "";

    let currentAskLocale = null;
    let currentLangKey = "en";
    let currentCustomLanguage = null;

    const CUSTOM_SPEECH_MAP = {
      telugu: ["te", "te-IN", "Telugu"], te: ["te", "te-IN", "Telugu"],
      malayalam: ["ml", "ml-IN", "Malayalam"], ml: ["ml", "ml-IN", "Malayalam"],
      marathi: ["mr", "mr-IN", "Marathi"], mr: ["mr", "mr-IN", "Marathi"],
      bengali: ["bn", "bn-IN", "Bengali"], bn: ["bn", "bn-IN", "Bengali"],
      gujarati: ["gu", "gu-IN", "Gujarati"], gu: ["gu", "gu-IN", "Gujarati"],
      punjabi: ["pa", "pa-IN", "Punjabi"], pa: ["pa", "pa-IN", "Punjabi"],
      urdu: ["ur", "ur-IN", "Urdu"], ur: ["ur", "ur-IN", "Urdu"],
      oriya: ["or", "or-IN", "Odia"], odia: ["or", "or-IN", "Odia"],
      korean: ["ko", "ko-KR", "Korean"], ko: ["ko", "ko-KR", "Korean"],
      chinese: ["zh", "zh-CN", "Chinese"], mandarin: ["zh", "zh-CN", "Mandarin"], zh: ["zh", "zh-CN", "Chinese"],
      dutch: ["nl", "nl-NL", "Dutch"], nl: ["nl", "nl-NL", "Dutch"],
      swedish: ["sv", "sv-SE", "Swedish"], sv: ["sv", "sv-SE", "Swedish"],
      russian: ["ru", "ru-RU", "Russian"], ru: ["ru", "ru-RU", "Russian"],
      turkish: ["tr", "tr-TR", "Turkish"], tr: ["tr", "tr-TR", "Turkish"],
      thai: ["th", "th-TH", "Thai"], th: ["th", "th-TH", "Thai"],
      vietnamese: ["vi", "vi-VN", "Vietnamese"], vi: ["vi", "vi-VN", "Vietnamese"],
      indonesian: ["id", "id-ID", "Indonesian"], id: ["id", "id-ID", "Indonesian"],
      polish: ["pl", "pl-PL", "Polish"], pl: ["pl", "pl-PL", "Polish"],
      italian: ["it", "it-IT", "Italian"], it: ["it", "it-IT", "Italian"],
      portuguese: ["pt", "pt-BR", "Portuguese"], pt: ["pt", "pt-BR", "Portuguese"],
      arabic: ["ar", "ar-SA", "Arabic"], ar: ["ar", "ar-SA", "Arabic"]
    };

    const ASK_I18N = {
      en: {
        name: "English", speechLang: "en-IN", modalTitle: "Testing Waters Guide", send: "Ask",
        launcherPlaceholder: "Ask us about our work, process, fees, etc.",
        modalPlaceholder: "Describe your project or question...", contactNote: "Ask below or contact directly",
        privacy: "Unanswered questions may be noted anonymously to improve this guide.", thinking: "Thinking…",
        welcomeTitle: "Testing Waters — Studio Guide",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (est. 2004, Bangalore) is an architecture and design practice led by Vikram Subbaiah—working across architecture, interiors, planning, alternate construction, and computational design, guided by the philosophy <em>For Everything A Reason</em>.</p><p class=\"tw-msg-summary\">Pick a topic below, or ask anything about our work, process, or starting a project.</p>"
      },
      hi: {
        name: "Hindi", speechLang: "hi-IN", modalTitle: "Testing Waters गाइड", send: "पूछें",
        modalPlaceholder: "अपना प्रोजेक्ट या प्रश्न लिखें...", contactNote: "नीचे पूछें या सीधे संपर्क करें",
        privacy: "अनुत्तरित प्रश्न इस गाइड को बेहतर बनाने के लिए गुमनाम रूप से नोट किए जा सकते हैं।", thinking: "सोच रहे हैं…",
        welcomeTitle: "Testing Waters — स्टूडियो गाइड",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (स्था. 2004, बैंगलोर) विक्रम सुब्बैया के नेतृत्व में एक आर्किटेक्चर और कम्प्यूटेशनल डिज़ाइन प्रैक्टिस है।</p><p class=\"tw-msg-summary\">हमारे काम, प्रक्रिया, शुल्क या नया प्रोजेक्ट शुरू करने के बारे में नीचे कुछ भी पूछें।</p>",
        welcomeDiscipline: "क्या आप <strong>{discipline}</strong> प्रोजेक्ट पर चर्चा करना चाहते हैं? ऊपर सीधे संपर्क करें या नीचे प्रक्रिया, समयसीमा या शुल्क के बारे में पूछें।",
        chips: { "Build or renovate": "निर्माण या नवीनीकरण", "Projects & photos": "प्रोजेक्ट्स और फ़ोटो", "How to start & contact": "शुरुआत और संपर्क", "Build a home or building": "भवन या आवास निर्माण", "Process & timelines": "प्रक्रिया और समयसीमा", "Interiors & custom work": "इंटीरियर्स और कस्टम कार्य", "Fee structure": "शुल्क संरचना", "Deliverables & 3D views": "डिलिवरेबल्स और 3D व्यू", "Master planning & landscape": "मास्टर प्लानिंग और लैंडस्केप", "Pre-purchase check": "खरीद-पूर्व जांच", "Renovate an existing space": "मौजूदा स्थान का नवीनीकरण", "Site visits & supervision": "साइट विज़िट और निगरानी", "Podcasts & talks": "पॉडकास्ट और वार्ता", "Sustainable & off-grid homes": "सस्टेनेबल और ऑफ-ग्रिड", "Revit & BIM automation": "Revit और BIM ऑटोमेशन" }
      },
      kn: {
        name: "Kannada", speechLang: "kn-IN", modalTitle: "Testing Waters ಮಾರ್ಗದರ್ಶಿ", send: "ಕೇಳಿ",
        modalPlaceholder: "ನಿಮ್ಮ ಪ್ರಾಜೆಕ್ಟ್ ಅಥವಾ ಪ್ರಶ್ನೆಯನ್ನು ವಿವರಿಸಿ...", contactNote: "ಕೆಳಗೆ ಕೇಳಿ ಅಥವಾ ನೇರವಾಗಿ ಸಂಪರ್ಕಿಸಿ",
        privacy: "ಉತ್ತರಿಸಲಾಗದ ಪ್ರಶ್ನೆಗಳನ್ನು ಈ ಮಾರ್ಗದರ್ಶಿಯನ್ನು ಸುಧಾರಿಸಲು ಅನಾಮಧೇಯವಾಗಿ ದಾಖಲಿಸಬಹುದು.", thinking: "ಆಲೋಚಿಸುತ್ತಿದೆ…",
        welcomeTitle: "Testing Waters — ಸ್ಟುಡಿಯೋ ಮಾರ್ಗದರ್ಶಿ",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (ಸ್ಥಾಪನೆ 2004, ಬೆಂಗಳೂರು) ವಿಕ್ರಮ್ ಸುಬ್ಬಯ್ಯ ಅವರ ನೇತೃತ್ವದ ಆರ್ಕಿಟೆಕ್ಚರ್ ಮತ್ತು ಕಂಪ್ಯೂಟೇಶನಲ್ ಡಿಸೈನ್ ಸ್ಟುಡಿಯೋ ಆಗಿದೆ.</p><p class=\"tw-msg-summary\">ನಮ್ಮ ಕೆಲಸ, ಪ್ರಕ್ರಿಯೆ, ಶುಲ್ಕ ಅಥವಾ ಹೊಸ ಪ್ರಾಜೆಕ್ಟ್ ಕುರಿತು ಕೆಳಗೆ ಕೇಳಿ.</p>",
        welcomeDiscipline: "<strong>{discipline}</strong> ಪ್ರಾಜೆಕ್ಟ್ ಕುರಿತು ಚರ್ಚಿಸಲು ಬಯಸುತ್ತೀರಾ? ಮೇಲೆ ನೇರವಾಗಿ ಸಂಪರ್ಕಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಪ್ರಕ್ರಿಯೆ, ಸಮಯ ಅಥವಾ ಶುಲ್ಕದ ಬಗ್ಗೆ ಕೇಳಿ.",
        chips: { "Build or renovate": "ನಿರ್ಮಾಣ ಅಥವಾ ನವೀಕರಣ", "Projects & photos": "ಪ್ರಾಜೆಕ್ಟ್‌ಗಳು ಮತ್ತು ಫೋಟೋಗಳು", "How to start & contact": "ಆರಂಭ ಮತ್ತು ಸಂಪರ್ಕ", "Build a home or building": "ಮನೆ ಅಥವಾ ಕಟ್ಟಡ ನಿರ್ಮಾಣ", "Process & timelines": "ಪ್ರಕ್ರಿಯೆ ಮತ್ತು ಸಮಯ", "Interiors & custom work": "ಇಂಟೀರಿಯರ್ಸ್ ಮತ್ತು ಕಸ್ಟಮ್ ಕೆಲಸ", "Fee structure": "ಶುಲ್ಕ ವಿವರ", "Deliverables & 3D views": "ಡ್ರಾಯಿಂಗ್‌ಗಳು ಮತ್ತು 3D ವೀಕ್ಷಣೆ", "Master planning & landscape": "ಮಾಸ್ಟರ್ ಪ್ಲಾನಿಂಗ್ ಮತ್ತು ಲ್ಯಾಂಡ್‌ಸ್ಕೇಪ್", "Pre-purchase check": "ಖರೀದಿ ಪೂರ್ವ ಪರಿಶೀಲನೆ", "Renovate an existing space": "ಹಳೆಯ ಸ್ಥಳ ನವೀಕರಣ", "Site visits & supervision": "ಸೈಟ್ ಭೇಟಿ ಮತ್ತು ಮೇಲ್ವಿಚಾರಣೆ", "Podcasts & talks": "ಪಾಡ್‌ಕಾಸ್ಟ್ ಮತ್ತು ಮಾತುಕತೆ", "Sustainable & off-grid homes": "ಸುಸ್ಥಿರ ಮತ್ತು ಆಫ್-ಗ್ರಿಡ್", "Revit & BIM automation": "Revit ಮತ್ತು BIM ಆಟೋಮೇಷನ್" }
      },
      ta: {
        name: "Tamil", speechLang: "ta-IN", modalTitle: "Testing Waters வழிகாட்டி", send: "கேளுங்கள்",
        modalPlaceholder: "உங்கள் திட்டம் அல்லது கேள்வியை எழுதுங்கள்...", contactNote: "கீழே கேளுங்கள் அல்லது நேரடியாகத் தொடர்பு கொள்ளுங்கள்",
        privacy: "பதிலளிக்கப்படாத கேள்விகள் இந்த வழிகாட்டியை மேம்படுத்த அநாமதேயமாகக் குறிக்கப்படலாம்.", thinking: "சிந்திக்கிறது…",
        welcomeTitle: "Testing Waters — ஸ்டுடியோ வழிகாட்டி",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (நிறுவப்பட்டது 2004, பெங்களூரு) விக்ரம் சுப்பையா தலைமையிலான கட்டிடக்கலை மற்றும் கணினி வடிவமைப்பு நிறுவனமாகும்.</p><p class=\"tw-msg-summary\">எங்கள் பணி, செயல்முறை, கட்டணம் அல்லது புதிய திட்டம் குறித்து கீழே கேளுங்கள்.</p>",
        welcomeDiscipline: "<strong>{discipline}</strong> திட்டம் குறித்து பேச விரும்புகிறீர்களா? மேலே தொடர்பு கொள்ளவும் அல்லது கீழே செயல்முறை, கால அளவு, கட்டணம் குறித்து கேளுங்கள்.",
        chips: { "Build or renovate": "கட்டுமானம் அல்லது புதுப்பித்தல்", "Projects & photos": "திட்டங்கள் & படங்கள்", "How to start & contact": "தொடக்கம் & தொடர்பு", "Build a home or building": "கட்டிடம் அல்லது இல்லம்", "Process & timelines": "செயல்முறை & கால அளவு", "Interiors & custom work": "உள்துறை & தனிப்பயன்", "Fee structure": "கட்டண விவரம்", "Deliverables & 3D views": "வரைபடங்கள் & 3D", "Master planning & landscape": "திட்டமிடல் & நிலத்தோற்றம்", "Pre-purchase check": "வாங்கும் முன் ஆய்வு", "Renovate an existing space": "பழைய இடத்தை புதுப்பித்தல்", "Site visits & supervision": "களப் பார்வை & மேற்பார்வை", "Podcasts & talks": "பாட்காஸ்ட் & உரைகள்", "Sustainable & off-grid homes": "நிலையான வடிவமைப்பு", "Revit & BIM automation": "Revit & BIM ஆட்டோமேஷன்" }
      },
      te: {
        name: "Telugu", speechLang: "te-IN", modalTitle: "Testing Waters గైడ్", send: "అడగండి",
        modalPlaceholder: "మీ ప్రాజెక్ట్ లేదా ప్రశ్నను వివరించండి...", contactNote: "క్రింద అడగండి లేదా నేరుగా సంప్రదించండి",
        privacy: "సమాధానం లేని ప్రశ్నలు ఈ గైడ్‌ను మెరుగుపరచడానికి అజ్ఞాతంగా నమోదు చేయబడవచ్చు.", thinking: "ఆలోచిస్తోంది…",
        welcomeTitle: "Testing Waters — స్టూడియో గైడ్",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (స్థాపన 2004, బెంగళూరు) విక్రమ్ సుబ్బయ్య నేతృత్వంలోని ఆర్కిటెక్చర్ మరియు కంప్యూటేషనల్ డిజైన్ సంస్థ.</p><p class=\"tw-msg-summary\">మా పని, ప్రక్రియ, ఫీజులు లేదా కొత్త ప్రాజెక్ట్ గురించి క్రింద అడగండి.</p>",
        welcomeDiscipline: "<strong>{discipline}</strong> ప్రాజెక్ట్ గురించి చర్చించాలనుకుంటున్నారా? పైన నేరుగా సంప్రదించండి లేదా క్రింద ప్రక్రియ, సమయం, ఫీజుల గురించి అడగండి.",
        chips: { "Build or renovate": "నిర్మాణం లేదా పునరుద్ధరణ", "Projects & photos": "ప్రాజెక్ట్‌లు & ఫోటోలు", "How to start & contact": "ప్రారంభం & సంప్రదింపు", "Build a home or building": "భవనం లేదా గృహ నిర్మాణం", "Process & timelines": "ప్రక్రియ & సమయం", "Interiors & custom work": "ఇంటీరియర్స్ & కస్టమ్", "Fee structure": "ఫీజు వివరాలు", "Deliverables & 3D views": "డ్రాయింగ్‌లు & 3D", "Master planning & landscape": "మాస్టర్ ప్లానింగ్ & ల్యాండ్‌స్కేప్", "Pre-purchase check": "కొనుగోలు ముందు తనిఖీ", "Renovate an existing space": "పాత స్థల పునరుద్ధరణ", "Site visits & supervision": "సైట్ సందర్శన & పర్యవేక్షణ", "Podcasts & talks": "పాడ్‌కాస్ట్‌లు & ప్రసంగాలు", "Sustainable & off-grid homes": "సస్టైనబుల్ డిజైన్", "Revit & BIM automation": "Revit & BIM ఆటోమేషన్" }
      },
      ml: {
        name: "Malayalam", speechLang: "ml-IN", modalTitle: "Testing Waters ഗൈഡ്", send: "ചോദിക്കുക",
        modalPlaceholder: "നിങ്ങളുടെ പ്രോജക്റ്റ് അല്ലെങ്കിൽ ചോദ്യം വിവരിക്കുക...", contactNote: "താഴെ ചോദിക്കുക അല്ലെങ്കിൽ നേരിട്ട് ബന്ധപ്പെടുക",
        privacy: "ഉത്തരമില്ലാത്ത ചോദ്യങ്ങൾ ഈ ഗൈഡ് മെച്ചപ്പെടുത്താൻ അജ്ഞാതമായി രേഖപ്പെടുത്തിയേക്കാം.", thinking: "ചിന്തിക്കുന്നു…",
        welcomeTitle: "Testing Waters — സ്റ്റുഡിയോ ഗൈഡ്",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (സ്ഥാപിതം 2004, ബെംഗളൂരു) വിക്രം സുബ്ബയ്യ നയിക്കുന്ന ആർക്കിടെക്ചർ, കമ്പ്യൂട്ടേഷണൽ ഡിസൈൻ സ്ഥാപനമാണ്.</p><p class=\"tw-msg-summary\">ഞങ്ങളുടെ പ്രവർത്തനം, പ്രക്രിയ, ഫീസ് അല്ലെങ്കിൽ പുതിയ പ്രോജക്റ്റിനെക്കുറിച്ച് താഴെ ചോദിക്കുക.</p>",
        welcomeDiscipline: "<strong>{discipline}</strong> പ്രോജക്റ്റിനെക്കുറിച്ച് സംസാരിക്കണോ? മുകളിൽ നേരിട്ട് ബന്ധപ്പെടുക അല്ലെങ്കിൽ താഴെ പ്രക്രിയ, സമയം, ഫീസ് എന്നിവയെക്കുറിച്ച് ചോദിക്കുക.",
        chips: { "Build or renovate": "നിർമ്മാണം അല്ലെങ്കിൽ നവീകരണം", "Projects & photos": "പ്രോജക്റ്റുകളും ചിത്രങ്ങളും", "How to start & contact": "തുടക്കവും ബന്ധപ്പെടലും", "Build a home or building": "കെട്ടിട നിർമ്മാണം", "Process & timelines": "പ്രക്രിയയും സമയവും", "Interiors & custom work": "ഇന്റീരിയറുകളും കസ്റ്റം വർക്കും", "Fee structure": "ഫീസ് ഘടന", "Deliverables & 3D views": "ഡ്രോയിംഗുകളും 3D-യും", "Master planning & landscape": "മാസ്റ്റർ പ്ലാനിംഗും ലാൻഡ്‌സ്കേപ്പും", "Pre-purchase check": "വാങ്ങുന്നതിന് മുമ്പുള്ള പരിശോധന", "Renovate an existing space": "നിലവിലുള്ള ഇടം നവീകരിക്കൽ", "Site visits & supervision": "സൈറ്റ് സന്ദർശനവും മേൽനോട്ടവും", "Podcasts & talks": "പോഡ്‌കാസ്റ്റുകളും സംഭാഷണങ്ങളും", "Sustainable & off-grid homes": "സുസ്ഥിര രൂപകൽപ്പന", "Revit & BIM automation": "Revit & BIM ഓട്ടോമേഷൻ" }
      },
      fr: {
        name: "French", speechLang: "fr-FR", modalTitle: "Guide Testing Waters", send: "Envoyer",
        modalPlaceholder: "Décrivez votre projet ou question...", contactNote: "Posez votre question ci-dessous ou contactez-nous",
        privacy: "Les questions sans réponse peuvent être notées anonymement pour améliorer ce guide.", thinking: "Réflexion…",
        welcomeTitle: "Testing Waters — Guide du Studio",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (fondé en 2004, Bangalore) est un atelier d'architecture et de design computationnel dirigé par Vikram Subbaiah.</p><p class=\"tw-msg-summary\">Posez vos questions ci-dessous sur nos réalisations, notre démarche, nos honoraires ou le démarrage d'un projet.</p>",
        welcomeDiscipline: "Vous souhaitez discuter d'un projet <strong>{discipline}</strong> ? Contactez-nous ci-dessus ou posez vos questions sur notre démarche, les délais ou les honoraires.",
        chips: { "Build or renovate": "Construire ou rénover", "Projects & photos": "Projets & photos", "How to start & contact": "Démarrer & contact", "Build a home or building": "Construire un bâtiment", "Process & timelines": "Démarche & délais", "Interiors & custom work": "Intérieurs & sur-mesure", "Fee structure": "Honoraires", "Deliverables & 3D views": "Livrables & vues 3D", "Master planning & landscape": "Planification & paysage", "Pre-purchase check": "Visite avant achat", "Renovate an existing space": "Rénover un espace existant", "Site visits & supervision": "Visites & suivi de chantier", "Podcasts & talks": "Podcasts & conférences", "Sustainable & off-grid homes": "Architecture durable", "Revit & BIM automation": "Revit & automatisation BIM" }
      },
      de: {
        name: "German", speechLang: "de-DE", modalTitle: "Testing Waters Leitfaden", send: "Fragen",
        modalPlaceholder: "Beschreiben Sie Ihr Projekt oder Ihre Frage...", contactNote: "Unten fragen oder direkt kontaktieren",
        privacy: "Unbeantwortete Fragen können anonym notiert werden, um diesen Leitfaden zu verbessern.", thinking: "Einen Moment…",
        welcomeTitle: "Testing Waters — Studio-Leitfaden",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (gegr. 2004, Bangalore) ist ein Büro für Architektur und Computational Design unter der Leitung von Vikram Subbaiah.</p><p class=\"tw-msg-summary\">Fragen Sie unten nach Projekten, Ablauf, Honorar oder einem Projektstart.</p>",
        welcomeDiscipline: "Möchten Sie ein <strong>{discipline}</strong>-Projekt besprechen? Kontaktieren Sie uns oben oder fragen Sie unten nach Ablauf, Zeitrahmen oder Honorar.",
        chips: { "Build or renovate": "Bauen oder sanieren", "Projects & photos": "Projekte & Fotos", "How to start & contact": "Start & Kontakt", "Build a home or building": "Gebäude entwerfen", "Process & timelines": "Ablauf & Zeitplan", "Interiors & custom work": "Innenraum & Maßarbeit", "Fee structure": "Honorarstruktur", "Deliverables & 3D views": "Pläne & 3D-Ansichten", "Master planning & landscape": "Masterplanung & Landschaft", "Pre-purchase check": "Prüfung vor Kauf", "Renovate an existing space": "Bestand umbauen", "Site visits & supervision": "Baustellenbesuche", "Podcasts & talks": "Podcasts & Vorträge", "Sustainable & off-grid homes": "Nachhaltiges Bauen", "Revit & BIM automation": "Revit & BIM-Automation" }
      },
      es: {
        name: "Spanish", speechLang: "es-ES", modalTitle: "Guía de Testing Waters", send: "Enviar",
        modalPlaceholder: "Describa su proyecto o pregunta...", contactNote: "Pregunte abajo o contáctenos directamente",
        privacy: "Las preguntas sin respuesta pueden anotarse de forma anónima para mejorar esta guía.", thinking: "Pensando…",
        welcomeTitle: "Testing Waters — Guía del Estudio",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong> (est. 2004, Bangalore) es un estudio de arquitectura y diseño computacional dirigido por Vikram Subbaiah.</p><p class=\"tw-msg-summary\">Pregunte abajo sobre nuestros proyectos, proceso, honorarios o cómo iniciar un proyecto.</p>",
        welcomeDiscipline: "¿Desea hablar sobre un proyecto de <strong>{discipline}</strong>? Contáctenos arriba o pregunte abajo sobre el proceso, plazos u honorarios.",
        chips: { "Build or renovate": "Construir o renovar", "Projects & photos": "Proyectos y fotos", "How to start & contact": "Cómo empezar y contacto", "Build a home or building": "Diseñar un edificio", "Process & timelines": "Proceso y plazos", "Interiors & custom work": "Interiores y diseño a medida", "Fee structure": "Honorarios", "Deliverables & 3D views": "Planos y vistas 3D", "Master planning & landscape": "Planificación y paisaje", "Pre-purchase check": "Revisión previa a compra", "Renovate an existing space": "Renovar un espacio", "Site visits & supervision": "Visitas y supervisión de obra", "Podcasts & talks": "Podcasts y charlas", "Sustainable & off-grid homes": "Diseño sostenible", "Revit & BIM automation": "Revit y automatización BIM" }
      },
      ja: {
        name: "Japanese", speechLang: "ja-JP", modalTitle: "Testing Waters ガイド", send: "送信",
        modalPlaceholder: "プロジェクトやご質問をご記入ください...", contactNote: "以下から質問、または直接お問い合わせください",
        privacy: "未回答の質問は本ガイド改善のため匿名で記録される場合があります。", thinking: "確認中…",
        welcomeTitle: "Testing Waters — スタジオガイド",
        welcomeBody: "<p class=\"tw-msg-summary\"><strong>Testing Waters</strong>（2004年設立・バンガロール）は、Vikram Subbaiah率いる建築・コンピュテーショナルデザイン事務所です。</p><p class=\"tw-msg-summary\">実績、進め方、設計料、ご相談方法などについて以下よりお尋ねください。</p>",
        welcomeDiscipline: "<strong>{discipline}</strong>のプロジェクトについてご相談ですか？上記より直接ご連絡いただくか、進め方・期間・設計料についてお尋ねください。",
        chips: { "Build or renovate": "新築・リノベーション", "Projects & photos": "実績と写真", "How to start & contact": "ご相談・お問い合わせ", "Build a home or building": "建築設計について", "Process & timelines": "進め方と期間", "Interiors & custom work": "インテリア・特注設計", "Fee structure": "設計料の目安", "Deliverables & 3D views": "図面・3Dモデル", "Master planning & landscape": "マスタープラン・造園", "Pre-purchase check": "購入前の敷地調査", "Renovate an existing space": "既存空間の再生", "Site visits & supervision": "現場監理について", "Podcasts & talks": "ポッドキャスト・講演", "Sustainable & off-grid homes": "環境・サステナブル設計", "Revit & BIM automation": "Revit・BIM自動化" }
      }
    };

    function detectLocaleFromBrowser() {
      const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]).filter(Boolean);
      for (const l of langs) {
        const code = String(l).toLowerCase().split("-")[0];
        if (code === "en") return "en";
        if (ASK_I18N[code]) return code;
      }
      return "en";
    }

    function detectLocaleFromText(text) {
      const s = String(text || "");
      if (/[\u0900-\u097F]/.test(s)) return "hi";
      if (/[\u0C80-\u0CFF]/.test(s)) return "kn";
      if (/[\u0B80-\u0BFF]/.test(s)) return "ta";
      if (/[\u0C00-\u0C7F]/.test(s)) return "te";
      if (/[\u0D00-\u0D7F]/.test(s)) return "ml";
      if (/[\u3040-\u30FF\u4E00-\u9FAF]/.test(s)) return "ja";
      return null;
    }

    function applyCustomLanguage(raw) {
      const trimmed = String(raw || "").trim();
      if (!trimmed) {
        if (ui.langSelect) ui.langSelect.value = currentLangKey;
        if (ui.launcherLang) ui.launcherLang.value = currentLangKey;
        return;
      }
      const lower = trimmed.toLowerCase();
      if (ASK_I18N[lower]) {
        currentCustomLanguage = null;
        return applyAskLocale(lower);
      }
      const mapped = CUSTOM_SPEECH_MAP[lower];
      const shortCode = mapped ? mapped[0] : (lower.length <= 5 ? lower : lower.slice(0, 2));
      const speechLang = mapped ? mapped[1] : (/^[a-z]{2}(-[a-z]{2})?$/i.test(trimmed) ? trimmed : navigator.language || "en-IN");
      const label = mapped ? mapped[2] : trimmed;
      currentCustomLanguage = { code: shortCode, speechLang, label };
      currentLangKey = "other";
      currentAskLocale = ASK_I18N.en;
      if (ui.panel) ui.panel.setAttribute("dir", "ltr");
      [ui.langSelect, ui.launcherLang].forEach((sel) => {
        if (!sel) return;
        const otherOpt = sel.querySelector('option[value="other"]');
        if (otherOpt) {
          otherOpt.textContent = shortCode.toUpperCase();
          otherOpt.title = label;
        }
        sel.value = "other";
        sel.title = `Language: ${label} (${shortCode.toUpperCase()})`;
      });
    }

    let lastLangTrigger = null;

    function openLangModal() {
      if (!ui.langModal) return;
      lastLangTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      ui.langModal.hidden = false;
      if (ui.langInput) {
        ui.langInput.value = currentCustomLanguage ? currentCustomLanguage.label : "";
        ui.langInput.focus();
      }
    }

    function closeLangModal(revert = true) {
      if (!ui.langModal) return;
      ui.langModal.hidden = true;
      if (revert) {
        if (ui.langSelect) ui.langSelect.value = currentLangKey;
        if (ui.launcherLang) ui.launcherLang.value = currentLangKey;
      }
      if (lastLangTrigger && typeof lastLangTrigger.focus === "function") {
        lastLangTrigger.focus();
        lastLangTrigger = null;
      }
    }

    if (ui.langForm) {
      ui.langForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = ui.langInput ? ui.langInput.value : "";
        closeLangModal(false);
        applyCustomLanguage(val);
      });
    }
    if (ui.langCancel) ui.langCancel.addEventListener("click", () => closeLangModal(true));
    if (ui.langClose) ui.langClose.addEventListener("click", () => closeLangModal(true));
    if (ui.langModal) {
      ui.langModal.addEventListener("click", (e) => {
        if (e.target === ui.langModal) closeLangModal(true);
      });
      ui.langModal.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          closeLangModal(true);
        } else if (e.key === "Tab") {
          trapFocus(ui.langForm || ui.langModal, e);
        }
      });
    }

    function applyAskLocale(code) {
      if (code === "other") {
        openLangModal();
        return;
      }

      currentCustomLanguage = null;
      [ui.langSelect, ui.launcherLang].forEach((sel) => {
        if (!sel) return;
        const otherOpt = sel.querySelector('option[value="other"]');
        if (otherOpt) {
          otherOpt.textContent = "+";
          otherOpt.title = "Other language";
        }
      });

      const key = code && ASK_I18N[code] ? code : "en";
      currentLangKey = key;
      const loc = ASK_I18N[key];
      currentAskLocale = loc;
      const dir = key === "ar" ? "rtl" : "ltr";
      if (ui.panel) ui.panel.setAttribute("dir", dir);
      if (ui.modalTitle) ui.modalTitle.textContent = loc.modalTitle;
      if (ui.launcherInput) ui.launcherInput.placeholder = loc.launcherPlaceholder || loc.modalPlaceholder;
      if (ui.launcherBadge) ui.launcherBadge.textContent = `${loc.send} \u2192`;
      if (ui.input) ui.input.placeholder = loc.modalPlaceholder;
      if (ui.sendBtn) ui.sendBtn.textContent = loc.send;
      if (ui.contactNote) ui.contactNote.textContent = loc.contactNote;
      if (ui.privacyNote) ui.privacyNote.textContent = loc.privacy;
      const tip = `Language: ${loc.name} (${key.toUpperCase()})`;
      if (ui.langSelect) {
        if (ui.langSelect.value !== key) ui.langSelect.value = key;
        ui.langSelect.title = tip;
      }
      if (ui.launcherLang) {
        if (ui.launcherLang.value !== key) ui.launcherLang.value = key;
        ui.launcherLang.title = tip;
      }
      if (!ui.messages.querySelector(".tw-msg--user")) {
        applyContext(state.activeDiscipline);
      } else {
        const prompts = (state.activeDiscipline && DISCIPLINE_PROMPTS[state.activeDiscipline]) || QUICK_PROMPTS;
        renderChips(prompts);
      }
    }

    applyAskLocale(detectLocaleFromBrowser());
    [ui.langSelect, ui.launcherLang].forEach((sel) => {
      if (!sel) return;
      sel.addEventListener("change", () => applyAskLocale(sel.value));
    });

    const DISCIPLINE_TERM_PROMPTS = {
      Architecture: { label: "Meaning of 'Disembodied'?", query: "What does Disembodied mean in Architecture?" },
      Interiors: { label: "Meaning of 'Embellish'?", query: "What does Embellish mean in Interiors?" },
      Design: { label: "Why 'by, of, for'?", query: "What do by, of, and for mean in Design?" },
      Planning: { label: "Meaning of 'Facilitation'?", query: "What does Facilitation mean in Planning?" },
      Revitalize: { label: "What is 'Lateral thinking'?", query: "What does Lateral thinking mean in Revitalization?" },
      Ideas: { label: "Meaning of 'Carte blanche'?", query: "What does Carte blanche mean in Ideas?" },
      Alternate: { label: "Meaning of 'Quest'?", query: "What does Quest mean in Alternate?" },
      Digital: { label: "Meaning of 'Rationalization'?", query: "What does Rationalization mean in Digital?" },
      Landscape: { label: "Meaning of 'Prescience'?", query: "What does Prescience mean in Landscape?" }
    };

    function renderLauncherPrompts(panelId, title) {
      if (!ui.launcherPrompts) return;
      const isCover = !panelId || panelId === "TestingWaters";
      if (ui.launcher) ui.launcher.classList.toggle("is-compact", !isCover);
      activeContextDiscipline = isCover ? "" : (title || panelId);
      const termPrompt = !isCover && (DISCIPLINE_TERM_PROMPTS[panelId] || {
        label: `Terms in ${activeContextDiscipline}?`,
        query: `What do the terms in ${activeContextDiscipline} mean?`
      });
      const prompts = isCover
        ? [
            { label: "Why 'Testing Waters'?", query: "Why is the studio called Testing Waters?" },
            { label: "Why (not) Testing Waters?", query: "Why (not) Testing Waters?" }
          ]
        : [
            termPrompt,
            { label: `How do you approach ${activeContextDiscipline}?`, query: `How does Testing Waters approach ${activeContextDiscipline}?` }
          ];
      ui.launcherPrompts.innerHTML = prompts
        .map((p) => `<button type="button" class="tw-chat-launcher-chip" data-query="${escapeHtml(p.query)}">${escapeHtml(p.label)}</button>`)
        .join("");
    }

    const initialHashSlug = (window.location.hash || "").replace(/^#/, "").trim();
    if (initialHashSlug && initialHashSlug.toLowerCase() !== "testingwaters") {
      const disciplines = Array.isArray(window.TESTING_WATERS_DISCIPLINES) ? window.TESTING_WATERS_DISCIPLINES : [];
      const match = disciplines.find((d) => d.panelId.toLowerCase() === initialHashSlug.toLowerCase());
      if (match) {
        renderLauncherPrompts(match.panelId, match.title || match.panelId);
      } else {
        renderLauncherPrompts("TestingWaters", "Testing Waters");
      }
    } else {
      renderLauncherPrompts("TestingWaters", "Testing Waters");
    }

    document.addEventListener("tw:sectionchange", (e) => {
      const detail = (e && e.detail) || {};
      renderLauncherPrompts(detail.panelId, detail.title);
    });

    const haptic = (ms) => {
      if (typeof window.twHaptic === "function") window.twHaptic(ms);
    };

    ui.launcher.addEventListener("click", (e) => {
      if (e.target.closest("form, .tw-chat-launcher-prompts")) return;
      haptic(10);
      setOpen(true, activeContextDiscipline ? { discipline: activeContextDiscipline } : undefined);
    });
    if (ui.launcherPrompts) {
      ui.launcherPrompts.addEventListener("click", (e) => {
        const chip = e.target.closest(".tw-chat-launcher-chip");
        if (!chip) return;
        e.stopPropagation();
        haptic(10);
        const q = chip.getAttribute("data-query") || "";
        setOpen(true, activeContextDiscipline ? { discipline: activeContextDiscipline } : undefined);
        if (q) handleQuery(q);
      });
    }
    if (ui.launcherForm) {
      ui.launcherForm.addEventListener("submit", (e) => {
        e.preventDefault();
        haptic(10);
        const val = ui.launcherInput ? String(ui.launcherInput.value || "").trim() : "";
        if (ui.launcherInput) ui.launcherInput.value = "";
        setOpen(true, activeContextDiscipline ? { discipline: activeContextDiscipline } : undefined);
        if (val) handleQuery(val);
      });
    }
    ui.closeBtn.addEventListener("click", () => setOpen(false));
    ui.backdrop.addEventListener("click", (e) => {
      if (e.target === ui.backdrop) setOpen(false);
    });
    ui.galleryClose.addEventListener("click", closeGallery);
    ui.galleryPrev.addEventListener("click", () => {
      haptic(6);
      stepGallery(-1);
    });
    ui.galleryNext.addEventListener("click", () => {
      haptic(6);
      stepGallery(1);
    });
    ui.galleryModal.addEventListener("click", (e) => {
      if (e.target === ui.galleryModal) closeGallery();
    });

    if (ui.galleryStage) {
      let touchStartX = 0;
      let touchStartY = 0;
      let trackSwipe = false;
      ui.galleryStage.addEventListener("touchstart", (e) => {
        if (!e.touches || e.touches.length !== 1) {
          trackSwipe = false;
          return;
        }
        if (e.target && e.target.closest && e.target.closest("model-viewer, .pnlm-container")) {
          trackSwipe = false;
          return;
        }
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        trackSwipe = true;
      }, { passive: true });
      ui.galleryStage.addEventListener("touchend", (e) => {
        if (!trackSwipe || ui.galleryModal.hidden || !e.changedTouches || !e.changedTouches.length) return;
        trackSwipe = false;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          haptic(6);
          stepGallery(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }

    window.addEventListener("keydown", (e) => {
      if (ui.galleryModal.hidden) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        closeGallery();
      } else if (e.key === "Tab") {
        trapFocus(ui.galleryModal, e);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepGallery(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepGallery(1);
      }
    }, true);

    ui.chips.addEventListener("click", (e) => {
      const chip = e.target.closest(".tw-chip");
      if (chip) handleQuery(chip.getAttribute("data-query") || chip.textContent, chip.textContent);
    });

    ui.form.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = ui.input.value;
      ui.input.value = "";
      handleQuery(val);
    });

    window.addEventListener("keydown", (e) => {
      if (!state.isOpen || !ui.galleryModal.hidden) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      } else if (e.key === "Tab") {
        trapFocus(ui.panel, e);
      }
    }, true);

    const tier2Meta = document.querySelector('meta[name="tw-tier2-endpoint"]');
    if (tier2Meta && tier2Meta.content) {
      state.tier2Endpoint = tier2Meta.content.trim();
    }

    window.TestingWatersChat = {
      open: (opts) => setOpen(true, opts),
      close: () => setOpen(false),
      setTier2Endpoint: (url) => {
        state.tier2Endpoint = String(url || "").trim();
      },
      ask: (q) => {
        setOpen(true);
        return handleQuery(q);
      }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initChat);
  } else {
    initChat();
  }
})();
