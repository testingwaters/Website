(function () {
  "use strict";

  const KB_URL = "data/studio-kb.json";
  const STOP_WORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "for", "from",
    "how", "i", "in", "is", "it", "me", "my", "of", "on", "or", "tell", "that",
    "the", "to", "us", "we", "what", "when", "where", "which", "who", "why", "with", "you"
  ]);
  const MEDIA_INTENT_WORDS = new Set([
    "photo", "photos", "image", "images", "picture", "pictures", "media",
    "gallery", "portfolio", "example", "examples", "render", "renders", "drawing", "drawings", "video"
  ]);

  const QUICK_PROMPTS = [
    "Build a home or building",
    "Renovate an existing space",
    "Interiors & custom work",
    "How to start & contact"
  ];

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
    meet: ["consultation", "contact", "office"]
  };

  const state = {
    kb: null,
    kbPromise: null,
    isOpen: false,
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
      if (qLower.includes(tLower)) {
        score += 8;
      } else {
        for (const tok of tokens) {
          if (tLower === tok) score += 5;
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

    return score;
  }

  function routeQuery(rawQuery, kb) {
    const tokens = tokenize(rawQuery);
    const wantsMedia = tokens.some((t) => MEDIA_INTENT_WORDS.has(t));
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
        entry: null,
        topContext: ranked.slice(0, 3).map((r) => r.entry),
        alternatives: entries.slice(0, 4)
      };
    }

    return {
      tier: 1,
      matched: true,
      wantsMedia,
      score: best.score,
      entry: best.entry
    };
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

    return items;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderSectionContent(content) {
    const blocks = String(content || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    return blocks.map((block) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const isList = lines.length > 0 && lines.every((l) => /^[-*]\s+/.test(l) || /^\d+\.\s+/.test(l));
      if (isList) {
        const itemsHtml = lines
          .map((l) => l.replace(/^([-*]|\d+\.)\s+/, ""))
          .map((l) => `<li>${escapeHtml(l).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")}</li>`)
          .join("");
        return `<ul class="tw-msg-list">${itemsHtml}</ul>`;
      }
      return `<p class="tw-msg-summary">${escapeHtml(block).replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")}</p>`;
    }).join("");
  }

  function createUI() {
    const root = document.createElement("div");
    root.className = "tw-chat-root";
    root.id = "tw-chat-root";

    root.innerHTML = `
      <button type="button" class="tw-chat-launcher" id="tw-chat-launcher" aria-expanded="false" aria-controls="tw-chat-panel">
        <span class="tw-chat-dot" aria-hidden="true"></span>
        <span>Ask Testing Waters</span>
      </button>
      <section class="tw-chat-panel" id="tw-chat-panel" aria-label="Testing Waters Studio Guide" hidden>
        <header class="tw-chat-header">
          <div class="tw-chat-title-wrap">
            <span class="tw-chat-dot" aria-hidden="true"></span>
            <span class="tw-chat-title">Testing Waters Guide</span>
          </div>
          <button type="button" class="tw-chat-close" id="tw-chat-close" aria-label="Close Studio Guide">&times;</button>
        </header>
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
      </section>
      <div class="tw-lightbox" id="tw-lightbox" hidden role="dialog" aria-modal="true" aria-label="Media preview">
        <button type="button" class="tw-lightbox-close" id="tw-lightbox-close" aria-label="Close preview">&times;</button>
        <img class="tw-lightbox-img" id="tw-lightbox-img" alt="" />
        <div class="tw-lightbox-caption" id="tw-lightbox-caption"></div>
      </div>
    `;

    const studioBar = document.getElementById("studio-bar");
    document.body.appendChild(root);
    if (studioBar) {
      root.appendChild(studioBar);
    }
    return {
      root,
      launcher: root.querySelector("#tw-chat-launcher"),
      panel: root.querySelector("#tw-chat-panel"),
      closeBtn: root.querySelector("#tw-chat-close"),
      messages: root.querySelector("#tw-chat-messages"),
      chips: root.querySelector("#tw-chat-chips"),
      form: root.querySelector("#tw-chat-form"),
      input: root.querySelector("#tw-chat-input"),
      micBtn: root.querySelector("#tw-chat-mic"),
      lightbox: root.querySelector("#tw-lightbox"),
      lightboxImg: root.querySelector("#tw-lightbox-img"),
      lightboxCaption: root.querySelector("#tw-lightbox-caption"),
      lightboxClose: root.querySelector("#tw-lightbox-close")
    };
  }

  function initChat() {
    const ui = createUI();

    function scrollToBottom() {
      ui.messages.scrollTop = ui.messages.scrollHeight;
    }

    function openLightbox(src, caption) {
      ui.lightboxImg.src = src;
      ui.lightboxImg.alt = caption || "";
      ui.lightboxCaption.textContent = caption || "";
      ui.lightbox.hidden = false;
    }

    function closeLightbox() {
      ui.lightbox.hidden = true;
      ui.lightboxImg.removeAttribute("src");
    }

    function appendUserMessage(text) {
      const el = document.createElement("div");
      el.className = "tw-msg tw-msg--user";
      el.textContent = text;
      ui.messages.appendChild(el);
      scrollToBottom();
    }

    function renderMediaStrip(container, entry) {
      const items = getMediaItems(entry);
      if (!items.length) return;
      const strip = document.createElement("div");
      strip.className = "tw-media-strip";

      items.forEach((item) => {
        if (item.type === "document") {
          const link = document.createElement("a");
          link.className = "tw-media-card tw-media-doc";
          link.href = item.path;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = item.caption || item.name;
          strip.appendChild(link);
          return;
        }

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tw-media-card";
        if (item.type === "video") {
          btn.innerHTML = `
            <video src="${escapeHtml(item.path)}" preload="metadata" muted></video>
            <span class="tw-media-caption">${escapeHtml(item.caption || item.name)}</span>
          `;
        } else {
          btn.innerHTML = `
            <img src="${escapeHtml(item.path)}" loading="lazy" alt="${escapeHtml(item.caption || entry.title)}" />
            <span class="tw-media-caption">${escapeHtml(item.caption || entry.title)}</span>
          `;
          btn.addEventListener("click", () => openLightbox(item.path, item.caption || entry.title));
        }
        strip.appendChild(btn);
      });

      container.appendChild(strip);
      scrollToBottom();
    }

    function appendBotResult(result) {
      const el = document.createElement("div");
      el.className = "tw-msg tw-msg--bot";

      if (!result.matched) {
        el.innerHTML = `
          <div class="tw-msg-title">How Can We Help?</div>
          <p class="tw-msg-summary">Tell me a bit about your project—for example whether you're building on a plot, renovating an existing space, or looking for interiors or BIM support—or pick a topic below:</p>
          <div class="tw-msg-actions">
            ${result.alternatives.map((a) => `<button type="button" class="tw-action-btn" data-query="${escapeHtml(a.title)}">${escapeHtml(a.title)}</button>`).join("")}
          </div>
        `;
        el.querySelectorAll("[data-query]").forEach((btn) => {
          btn.addEventListener("click", () => handleQuery(btn.dataset.query));
        });
        ui.messages.appendChild(el);
        scrollToBottom();
        return;
      }

      const { entry, wantsMedia } = result;
      const sections = Array.isArray(entry.sections) ? entry.sections : [];
      const mediaItems = getMediaItems(entry);
      const bodyHtml = entry.body
        ? renderSectionContent(entry.body)
        : (entry.summary ? `<p class="tw-msg-summary">${escapeHtml(entry.summary)}</p>` : "") +
          sections.slice(0, 2).map((sec) => `<div class="tw-msg-section"><div class="tw-msg-section-h">${escapeHtml(sec.heading)}</div>${renderSectionContent(sec.content)}</div>`).join("");

      el.innerHTML = `
        <div class="tw-msg-title">${escapeHtml(entry.title)}</div>
        ${bodyHtml}
        <div class="tw-msg-actions"></div>
      `;

      const actions = el.querySelector(".tw-msg-actions");
      if (mediaItems.length > 0) {
        if (wantsMedia) {
          renderMediaStrip(el, entry);
        } else {
          const mediaBtn = document.createElement("button");
          mediaBtn.type = "button";
          mediaBtn.className = "tw-action-btn";
          mediaBtn.textContent = `View Media (${mediaItems.length})`;
          mediaBtn.addEventListener("click", () => {
            mediaBtn.remove();
            renderMediaStrip(el, entry);
          });
          actions.appendChild(mediaBtn);
        }
      }

      ui.messages.appendChild(el);
      scrollToBottom();
    }

    async function tryTier2Fallback(query, kb, topContext) {
      if (!state.tier2Endpoint) return null;
      const res = await fetch(state.tier2Endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          studio: kb.studio || {},
          context: (topContext || []).map((e) => ({ title: e.title, body: e.body || e.summary }))
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !data.answer) return null;
      return {
        tier: 2,
        matched: true,
        wantsMedia: false,
        entry: {
          title: data.title || "Testing Waters — Studio Guide",
          body: data.answer,
          media: []
        }
      };
    }

    async function handleQuery(rawText) {
      const query = String(rawText || "").trim();
      if (!query) return;
      appendUserMessage(query);

      try {
        const kb = await loadKB();
        let result = routeQuery(query, kb);
        if (!result.matched && state.tier2Endpoint) {
          const tier2 = await tryTier2Fallback(query, kb, result.topContext);
          if (tier2) result = tier2;
        }
        appendBotResult(result);
      } catch (err) {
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
          recognition.start();
          setListening(true);
        } catch (_) {
          setListening(false);
        }
      });
    }

    initVoiceInput();

    function setOpen(open) {
      state.isOpen = open;
      ui.panel.hidden = !open;
      ui.launcher.hidden = open;
      ui.launcher.setAttribute("aria-expanded", String(open));

      if (!open) {
        stopVoice();
        return;
      }

      if (open) {
        loadKB().catch(() => {});
        if (ui.messages.children.length === 0) {
          const welcome = document.createElement("div");
          welcome.className = "tw-msg tw-msg--bot";
          welcome.innerHTML = `
            <div class="tw-msg-title">Testing Waters — Studio Guide</div>
            <p class="tw-msg-summary">Ask about our services, process, or how to start a project—or pick a question below.</p>
          `;
          ui.messages.appendChild(welcome);
        }
        ui.input.focus();
      }
    }

    ui.launcher.addEventListener("click", () => setOpen(true));
    ui.closeBtn.addEventListener("click", () => setOpen(false));
    ui.lightboxClose.addEventListener("click", closeLightbox);
    ui.lightbox.addEventListener("click", (e) => {
      if (e.target === ui.lightbox) closeLightbox();
    });

    ui.chips.addEventListener("click", (e) => {
      const chip = e.target.closest(".tw-chip");
      if (chip) handleQuery(chip.textContent);
    });

    ui.form.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = ui.input.value;
      ui.input.value = "";
      handleQuery(val);
    });

    ui.panel.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (!ui.lightbox.hidden) {
          closeLightbox();
        } else {
          setOpen(false);
        }
      }
    });

    window.TestingWatersChat = {
      open: () => setOpen(true),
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
