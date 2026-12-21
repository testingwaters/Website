(function () {
  "use strict";

  const CONTENT_URL = "data/disciplines-content.json";

  const DISCIPLINES = Array.isArray(window.TESTING_WATERS_DISCIPLINES)
    ? window.TESTING_WATERS_DISCIPLINES
    : [];

  function triggerHaptic(ms = 8) {
    try {
      if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(ms);
      }
    } catch (_) {}
  }
  window.twHaptic = triggerHaptic;

  function stripTags(html) {
    return String(html || "")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function mergeContent(contentMap) {
    if (!contentMap || typeof contentMap !== "object") return;
    DISCIPLINES.forEach((d) => {
      const c = contentMap[d.panelId];
      if (!c) return;
      if (typeof c.title === "string" && c.title.trim()) {
        d.title = c.title.trim();
        const btn = document.getElementById(d.buttonId);
        const lbl = btn && btn.querySelector("span:first-child");
        if (lbl) lbl.textContent = d.title;
      }
      if (c.guide) d.guide = c.guide;
      if (Array.isArray(c.steps) && Array.isArray(d.slides)) {
        d.slides.forEach((slide, idx) => {
          const nextText = c.steps[idx];
          if (typeof nextText !== "string") return;
          if (stripTags(slide.labelHtml) !== nextText.trim()) {
            const m = String(slide.labelHtml || "").match(/^(<span[^>]*>).*(<\/span>)$/i);
            slide.labelHtml = m ? `${m[1]}${nextText}${m[2]}` : `<span>${nextText}</span>`;
          }
        });
      }
      if (typeof c.rollover === "string" && d.rollover) {
        if (stripTags(d.rollover.phraseHtml) !== c.rollover.trim()) {
          d.rollover.phraseHtml = d.panelId === "Ideas"
            ? `&nbsp;<span class="rollover-phrase-text--ideas">${c.rollover}</span>`
            : `&nbsp; &nbsp;${c.rollover}`;
        }
      }
    });
  }

  function loadDisciplineContent() {
    return fetch(CONTENT_URL)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) mergeContent(data);
      })
      .catch(() => {});
  }

  function renderDisciplines() {
    const panelsMount = document.getElementById("discipline-panels");
    const rolloversMount = document.getElementById("discipline-rollovers");
    if (!panelsMount || !rolloversMount || !DISCIPLINES.length) return;

    panelsMount.innerHTML = DISCIPLINES.map((d) => {
      const watersAttr = d.watersClass ? ` class="${d.watersClass}"` : "";
      const slidesHtml = Array.isArray(d.slides) && d.slides.length
        ? (() => {
            const first = d.slides[0];
            const wordsHtml = d.slides.map((slide, idx) =>
              `<div class="panel-stage-word" style="animation-delay:${idx * 450}ms">${slide.labelHtml}</div>`
            ).join("");
            return `<div class="${first.className} panel-stages-block" data-grp-id="${first.id}">${wordsHtml}</div>`;
          })()
        : "";

      return `
        <div class="${d.panelClass}" data-group="${d.dataGroup}" id="${d.panelId}">
          <div class="${d.boxClass}"></div>
          <div class="panel-brand ${d.grpClass}">T E S T I N G
            <div${watersAttr}>W A T E R S</div>
          </div>
          <div class="${d.titleClass}">${d.title}</div>
          ${slidesHtml}
          <div class="${d.taglineClass}">${d.taglineHtml}</div>
        </div>
      `;
    }).join("");

    rolloversMount.innerHTML = DISCIPLINES.map((d) => {
      const r = d.rollover;
      if (!r) return "";
      return `
        <div class="${r.className}" data-group="${r.id}" id="${r.id}">
          <div class="${r.phraseClass}">${r.phraseHtml}</div>
          <div class="${r.boxClass}">${r.boxHtml}</div>
        </div>
      `;
    }).join("");
  }

  const preloadedImages = new Set();

  function preloadImage(src) {
    if (!src || preloadedImages.has(src)) return;
    preloadedImages.add(src);
    const img = new Image();
    img.src = src;
  }

  function scheduleIdlePreloads() {
    const queue = () => DISCIPLINES.forEach((d) => preloadImage(d.image));
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(queue, { timeout: 2500 });
    } else {
      window.setTimeout(queue, 1200);
    }
  }

  function setStyles(el, styles) {
    if (!el) return;
    Object.assign(el.style, styles);
  }

  function replayStartAnimation(el) {
    if (!el) return;
    el.classList.remove("start");
    void el.offsetWidth;
    el.classList.add("start");
  }

  function makeAccessibleButton(el, label) {
    if (!el) return;
    if (label) {
      el.setAttribute("aria-label", label);
    }
    if (el.tagName === "BUTTON") return;
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        el.click();
      }
    });
  }

  function initClientGuides() {
    DISCIPLINES.forEach((item) => {
      const panelId = item.panelId;
      const guide = item.guide;
      if (!guide) return;
      const panel = document.getElementById(panelId);
      if (!panel) return;
      const box = panel.querySelector(".panel-guide-box");
      if (!box) return;

      const sectionName = item.title || (panelId === "Revitalize" ? "Revitalization" : panelId);
      const article = /^[AEIOU]/i.test(sectionName) ? "an" : "a";
      const ctaText = guide.cta || `Discuss ${article} ${sectionName} project`;

      const scopeHtml = Array.isArray(guide.scope) && guide.scope.length
        ? `<ul class="client-guide-scope">${guide.scope.map((s) => `<li>${s}</li>`).join("")}</ul>`
        : "";

      box.innerHTML = `
        <h4 class="sites-embed-title">Client Guide</h4>
        <div class="client-guide">
          <p class="client-guide-summary">${guide.summary}</p>
          ${scopeHtml}
          <div class="client-guide-contact">
            <button type="button" class="client-guide-discuss-btn">${ctaText} &rarr;</button>
          </div>
        </div>
      `;

      const discussBtn = box.querySelector(".client-guide-discuss-btn");
      if (discussBtn) {
        discussBtn.addEventListener("click", () => {
          triggerHaptic(10);
          if (window.TestingWatersChat && typeof window.TestingWatersChat.open === "function") {
            window.TestingWatersChat.open({ discipline: sectionName });
          }
        });
      }
    });

    let guideI18nCache = null;
    async function applyGuideLocale(code) {
      if (!code || code === "en") return;
      try {
        if (!guideI18nCache) {
          const res = await fetch("data/guide-i18n.json");
          if (!res.ok) return;
          guideI18nCache = await res.json();
        }
        const pack = guideI18nCache && guideI18nCache[code];
        if (!pack || !pack.guides) return;
        const dir = code === "ar" ? "rtl" : "ltr";
        DISCIPLINES.forEach((item) => {
          const t = pack.guides[item.panelId];
          if (!t) return;
          const panel = document.getElementById(item.panelId);
          const box = panel && panel.querySelector(".panel-guide-box");
          if (!box) return;
          box.setAttribute("dir", dir);
          const titleEl = box.querySelector(".sites-embed-title");
          const sumEl = box.querySelector(".client-guide-summary");
          const btnEl = box.querySelector(".client-guide-discuss-btn");
          if (titleEl && pack.heading) titleEl.textContent = pack.heading;
          if (sumEl && t.summary) sumEl.textContent = t.summary;
          if (btnEl && t.cta) btnEl.innerHTML = `${t.cta} &rarr;`;
        });
      } catch (_) {}
    }

    const browserLangs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]).filter(Boolean);
    for (const l of browserLangs) {
      const code = String(l).toLowerCase().split("-")[0];
      if (code === "en") break;
      if (/^(hi|kn|ta|fr|de|es|it|pt|ja|ar)$/.test(code)) {
        applyGuideLocale(code);
        break;
      }
    }

    document.addEventListener("tw:localechange", (e) => {
      const code = e && e.detail && e.detail.code;
      if (code) applyGuideLocale(code);
    });
  }

  function updateViewportScale() {
    const DESIGN_WIDTH = 696;
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    if (viewportWidth < 960) {
      const scale = Math.min(1, viewportWidth / DESIGN_WIDTH).toFixed(4);
      document.body.style.zoom = scale;
      document.documentElement.style.setProperty("--tw-stage-scale", scale);
    } else {
      document.body.style.zoom = "";
      document.documentElement.style.setProperty("--tw-stage-scale", "1");
    }
  }

  async function initEvents() {
    await loadDisciplineContent();
    renderDisciplines();
    updateViewportScale();
    window.addEventListener("resize", updateViewportScale);
    initClientGuides();
    const startScreen = document.getElementById("TestingWaters");
    const twaLogo = document.getElementById("twaLogo");
    const rolloverTwa = document.getElementById("rolloverTWAlogo");
    const photoCredit = document.getElementById("studio-photo-credit");
    const fearCaption = startScreen
      ? startScreen.querySelector('[data-grp-id="ForEverythingAReason"]')
      : null;

    const bgStage = document.createElement("div");
    bgStage.className = "tw-bg-stage";
    bgStage.setAttribute("aria-hidden", "true");
    const bgLayers = [document.createElement("div"), document.createElement("div")];
    bgLayers[0].className = "tw-bg-layer is-visible";
    bgLayers[0].style.backgroundImage = "url(Images/cover.webp)";
    bgLayers[1].className = "tw-bg-layer";
    const bgScrim = document.createElement("div");
    bgScrim.className = "tw-bg-scrim";
    bgStage.appendChild(bgLayers[0]);
    bgStage.appendChild(bgLayers[1]);
    bgStage.appendChild(bgScrim);
    document.documentElement.insertBefore(bgStage, document.body);

    let bgIndex = 0;
    let currentBgUrl = "Images/cover.webp";
    function setBackground(imageUrl) {
      if (!imageUrl || imageUrl === currentBgUrl) return;
      currentBgUrl = imageUrl;
      const nextIdx = 1 - bgIndex;
      const nextLayer = bgLayers[nextIdx];
      const currLayer = bgLayers[bgIndex];
      nextLayer.style.backgroundImage = `url(${imageUrl})`;
      void nextLayer.offsetWidth;
      nextLayer.classList.add("is-visible");
      currLayer.classList.remove("is-visible");
      bgIndex = nextIdx;
    }

    // Cache DOM references once
    DISCIPLINES.forEach((item) => {
      item._btn = document.getElementById(item.buttonId);
      item._panel = document.getElementById(item.panelId);
      item._rollover = document.getElementById(item.rolloverId);
      setStyles(item._panel, { pointerEvents: "none", zIndex: "1" });
    });

    // Initial start animation on load; disable pointer-events on hidden panels
    setStyles(startScreen, { pointerEvents: "auto", zIndex: "10" });
    replayStartAnimation(startScreen);

    const supportsHover = !(window.matchMedia && window.matchMedia("(hover: none), (pointer: coarse)").matches);
    let activePanelId = "TestingWaters";

    function setButtonHoverState(item, active) {
      const btn = item._btn;
      const rollover = item._rollover;
      if (active) {
        if (item.axis === "top") {
          setStyles(btn, { transition: "all 0.5s ease-in", top: "535px" });
          setStyles(rollover, { transition: "all 0.5s ease-in", opacity: "1", top: "515px", zIndex: "20", pointerEvents: "none" });
        } else {
          setStyles(btn, { transition: "all 0.5s ease-in", left: "35px" });
          setStyles(rollover, { transition: "all 0.5s ease-in", opacity: "1", left: "22px", zIndex: "20", pointerEvents: "none" });
        }
      } else {
        if (item.axis === "top") {
          setStyles(btn, { transition: "all 0.5s ease-out", top: "525px" });
          setStyles(rollover, { transition: "all 0.5s ease-out", opacity: "0", top: "505px" });
        } else {
          setStyles(btn, { transition: "all 0.5s ease-out", left: "25px" });
          setStyles(rollover, { transition: "all 0.5s ease-out", opacity: "0", left: "12px" });
        }
      }
    }

    function openDiscipline(item, options) {
      if (!item) return;
      activePanelId = item.panelId;
      if (!(options && options.skipHashUpdate)) {
        const targetHash = "#" + item.panelId.toLowerCase();
        if (window.location.hash.toLowerCase() !== targetHash) {
          history.pushState(null, "", targetHash);
        }
      }
      setBackground(item.image);
      setStyles(startScreen, { transition: "all 0.5s ease-out", opacity: "0", pointerEvents: "none", zIndex: "1" });
      DISCIPLINES.forEach((other) => {
        const isTarget = other.panelId === item.panelId;
        setStyles(other._panel, {
          transition: "opacity 260ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
          opacity: isTarget ? "1" : "0",
          transform: isTarget ? "translateY(0)" : "translateY(6px)",
          pointerEvents: isTarget ? "auto" : "none",
          zIndex: isTarget ? "10" : "1"
        });
        if (other._btn) {
          other._btn.classList.toggle("is-active", isTarget);
          other._btn.setAttribute("aria-pressed", String(isTarget));
        }
        setButtonHoverState(other, isTarget);
      });
      setStyles(twaLogo, { transition: "all 0.5s linear", top: "275px" });
      if (twaLogo) twaLogo.setAttribute("title", "Back to Cover");
      setStyles(rolloverTwa, { transition: "all 0.5s linear", top: "275px" });
      if (photoCredit) photoCredit.hidden = true;
      document.title = `${item.title || item.panelId} — Testing Waters`;
      replayStartAnimation(item._panel);
      document.dispatchEvent(new CustomEvent("tw:sectionchange", {
        detail: { panelId: item.panelId, title: item.title || item.panelId }
      }));
    }

    const baseDocumentTitle = document.title || "Testing Waters — Architecture & Design Computation";

    function openStartScreen(options) {
      activePanelId = "TestingWaters";
      document.title = baseDocumentTitle;
      if (!(options && options.skipHashUpdate) && window.location.hash) {
        history.pushState(null, "", window.location.pathname + window.location.search);
      }
      setBackground("Images/cover.webp");
      DISCIPLINES.forEach((item) => {
        setStyles(item._panel, {
          transition: "opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
          opacity: "0",
          transform: "translateY(6px)",
          pointerEvents: "none",
          zIndex: "1"
        });
        if (item._btn) {
          item._btn.classList.remove("is-active");
          item._btn.setAttribute("aria-pressed", "false");
        }
        setButtonHoverState(item, false);
      });
      setStyles(startScreen, { transition: "all 0.5s ease-in", opacity: "1", pointerEvents: "auto", zIndex: "10" });
      setStyles(twaLogo, { transition: "all 0.5s linear", top: "300px" });
      if (twaLogo) twaLogo.removeAttribute("title");
      setStyles(rolloverTwa, { transition: "all 0.5s linear", top: "300px" });
      if (photoCredit) photoCredit.hidden = false;
      replayStartAnimation(startScreen);
      document.dispatchEvent(new CustomEvent("tw:sectionchange", {
        detail: { panelId: "TestingWaters", title: "Testing Waters" }
      }));
    }

    function openByHash(rawHash) {
      const slug = (rawHash || "").replace(/^#/, "").trim().toLowerCase();
      if (!slug || slug === "testingwaters") {
        if (activePanelId !== "TestingWaters") {
          openStartScreen({ skipHashUpdate: true });
        }
        return;
      }
      const match = DISCIPLINES.find((d) => d.panelId.toLowerCase() === slug);
      if (match) {
        openDiscipline(match, { skipHashUpdate: true });
      }
    }

    // Bind all 9 discipline buttons
    DISCIPLINES.forEach((item) => {
      const btn = item._btn;
      if (!btn) return;

      makeAccessibleButton(btn, btn.textContent.trim());

      if (supportsHover) {
        btn.addEventListener("mouseover", () => {
          preloadImage(item.image);
          setButtonHoverState(item, true);
        });
        btn.addEventListener("mouseout", () => {
          if (activePanelId === item.panelId) return;
          setButtonHoverState(item, false);
        });
      }
      btn.addEventListener("focus", () => preloadImage(item.image));

      btn.addEventListener("click", () => {
        triggerHaptic(8);
        openDiscipline(item);
      });
    });

    // Bind TWA logo (return to Start Screen)
    if (twaLogo) {
      makeAccessibleButton(twaLogo, "Click for Start Screen");
      if (supportsHover) {
        twaLogo.addEventListener("mouseover", () => {
          setStyles(twaLogo, { transition: "all 0.5s linear", left: "41px" });
          setStyles(rolloverTwa, { transition: "all 0.5s ease-in", opacity: "1", left: "22px" });
        });

        twaLogo.addEventListener("mouseout", () => {
          setStyles(twaLogo, { transition: "all 0.5s linear", left: "27px" });
          setStyles(rolloverTwa, { transition: "all 0.5s ease-out", opacity: "0", left: "8px" });
        });
      }

      twaLogo.addEventListener("click", () => {
        triggerHaptic(8);
        openStartScreen();
      });
      twaLogo.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openStartScreen();
        }
      });
    }

    // Bind Start Screen FEAR caption (hover on desktop, visible by default on touchscreens)
    if (startScreen && fearCaption) {
      if (supportsHover) {
        startScreen.addEventListener("mouseover", () => {
          setStyles(fearCaption, { transition: "all 0.5s ease-in", opacity: "1" });
        });
        startScreen.addEventListener("mouseout", () => {
          setStyles(fearCaption, { transition: "all 0.5s ease-out", opacity: "0" });
        });
      } else {
        setStyles(fearCaption, { opacity: "1" });
      }
    }

    // Preload discipline backgrounds during browser idle time
    if (document.readyState === "complete") {
      scheduleIdlePreloads();
    } else {
      window.addEventListener("load", scheduleIdlePreloads, { once: true });
    }

    // Support direct discipline URLs (#architecture, #digital, etc.) & browser Back/Forward
    if (window.location.hash) {
      openByHash(window.location.hash);
    }
    window.addEventListener("hashchange", () => openByHash(window.location.hash));
    window.addEventListener("popstate", () => openByHash(window.location.hash));

    // Keyboard navigation: Escape returns to Cover; ArrowUp/ArrowDown cycles disciplines
    window.addEventListener("keydown", (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName)) return;
      if (e.target && e.target.isContentEditable) return;
      const chatBackdrop = document.getElementById("tw-chat-backdrop");
      if (chatBackdrop && !chatBackdrop.hidden) return;

      if (e.key === "Escape" && activePanelId !== "TestingWaters") {
        openStartScreen();
        return;
      }

      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && DISCIPLINES.length) {
        e.preventDefault();
        const currentIdx = DISCIPLINES.findIndex((d) => d.panelId === activePanelId);
        let nextIdx;
        if (currentIdx === -1) {
          nextIdx = e.key === "ArrowDown" ? 0 : DISCIPLINES.length - 1;
        } else {
          nextIdx = e.key === "ArrowDown"
            ? (currentIdx + 1) % DISCIPLINES.length
            : (currentIdx - 1 + DISCIPLINES.length) % DISCIPLINES.length;
        }
        triggerHaptic(6);
        openDiscipline(DISCIPLINES[nextIdx]);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEvents);
  } else {
    initEvents();
  }
})();
