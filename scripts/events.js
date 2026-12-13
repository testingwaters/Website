(function () {
  "use strict";

  const CONTENT_URL = "data/disciplines-content.json";

  const DISCIPLINES = Array.isArray(window.TESTING_WATERS_DISCIPLINES)
    ? window.TESTING_WATERS_DISCIPLINES
    : [];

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
      if (Array.isArray(c.glossary)) d.glossary = c.glossary;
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

  function buildStepDotsHtml(stepIndex, totalSteps) {
    const dots = Array.from({ length: totalSteps }, (_, i) =>
      `<span class="step-dot${i <= stepIndex ? " is-active" : ""}"></span>`
    ).join("");
    return `<span class="step-dots" aria-label="Step ${stepIndex + 1} of ${totalSteps}">${dots}</span>`;
  }

  function renderDisciplines() {
    const panelsMount = document.getElementById("discipline-panels");
    const rolloversMount = document.getElementById("discipline-rollovers");
    if (!panelsMount || !rolloversMount || !DISCIPLINES.length) return;

    const dotSpanClasses = [
      (grp) => `slide-dots--1 ${grp}`,
      (grp) => `slide-dots--2 ${grp}`,
      (grp) => `slide-dots--3 ${grp}`
    ];

    panelsMount.innerHTML = DISCIPLINES.map((d) => {
      const watersAttr = d.watersClass ? ` class="${d.watersClass}"` : "";
      const slidesHtml = (d.slides || []).map((slide, idx) => {
        const divs = slide.innerDivClasses || ["", "", ""];
        const dotsHtml = buildStepDotsHtml(idx, d.slides.length);
        const dotSpanCls = d.panelId === "Landscape" && idx === 0
          ? "slide-dots--landscape-1"
          : dotSpanClasses[idx](d.grpClass);
        const brCls1 = idx === 0 ? `br-zlxe ${d.grpClass}` : idx === 1 ? `br-reza ${d.grpClass}` : `br-u97a ${d.grpClass}`;
        const brCls2 = idx === 0 ? `br-ddua ${d.grpClass}` : idx === 1 ? `br-olyn ${d.grpClass}` : `br-t4qu ${d.grpClass}`;
        const spCls1 = idx === 0 ? `slide-sp-1a ${d.grpClass}` : idx === 1 ? `slide-sp-2a ${d.grpClass}` : `slide-sp-3a ${d.grpClass}`;
        const spCls2 = idx === 0 ? `slide-sp-1b ${d.grpClass}` : idx === 1 ? `slide-sp-2b ${d.grpClass}` : `slide-sp-3b ${d.grpClass}`;

        return `
          <div class="${slide.className}" data-grp-id="${slide.id}">
            <div${divs[0] ? ` class="${divs[0]}"` : ""}><span class="${dotSpanCls}">${dotsHtml}</span></div>
            <div${divs[1] ? ` class="${divs[1]}"` : ""}><span class="${spCls1}"><br class="${brCls1}"></span></div>
            <div${divs[2] ? ` class="${divs[2]}"` : ""}><span class="${spCls2}"><br class="${brCls2}"></span></div>
            ${slide.labelHtml}
          </div>
        `;
      }).join("");

      const glossaryHtml = Array.isArray(d.glossary)
        ? d.glossary.map((entry) => {
            const termHtml = entry.url
              ? `<strong><a href="${entry.url}" target="_blank" rel="noopener noreferrer">${entry.term}</a></strong>`
              : `<strong>${entry.term}</strong>`;
            return `<div class="glossary-item">${termHtml}: ${entry.definition}</div>`;
          }).join("")
        : (d.glossaryHtml || "");

      return `
        <div class="${d.panelClass}" data-group="${d.dataGroup}" id="${d.panelId}">
          <div class="${d.boxClass}">${glossaryHtml}</div>
          <div class="panel-brand ${d.grpClass}">T E S T I N G
            <div${watersAttr}>W A T E R S</div>
          </div>
          <div class="${d.titleClass}">${d.title}</div>
          ${slidesHtml}
          <div class="${d.taglineClass}">${d.taglineHtml}</div>
          <div class="${d.barClass}"></div>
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
      const box = panel.querySelector(".panel-guide-box--arch, .panel-guide-box");
      if (!box) return;
      const glossaryBody = document.createElement("div");
      glossaryBody.className = "glossary-body";
      glossaryBody.hidden = true;

      while (box.firstChild) {
        const child = box.firstChild;
        if (
          child.nodeType === 1 &&
          child.textContent.trim().toLowerCase() === "glossary" &&
          (child.tagName === "SPAN" || child.tagName === "H4")
        ) {
          box.removeChild(child);
        } else {
          glossaryBody.appendChild(child);
        }
      }

      const tabs = document.createElement("div");
      tabs.className = "panel-tabs";
      tabs.setAttribute("role", "tablist");
      tabs.innerHTML = `
        <button type="button" class="panel-tab-btn is-active" role="tab" aria-selected="true" data-tab="guide">Client Guide</button>
        <button type="button" class="panel-tab-btn" role="tab" aria-selected="false" data-tab="glossary">Glossary</button>
      `;

      const sectionName = item.title || (panelId === "Revitalize" ? "Revitalization" : panelId);
      const article = /^[AEIOU]/i.test(sectionName) ? "an" : "a";
      const mailSubject = encodeURIComponent("Testing Waters — " + sectionName + " Inquiry");

      const guideBody = document.createElement("div");
      guideBody.className = "client-guide";
      guideBody.innerHTML = `
        <p class="client-guide-summary">${guide.summary}</p>
        <ul class="client-guide-scope">
          ${guide.scope.map((s) => `<li>${s}</li>`).join("")}
        </ul>
        <div class="client-guide-contact">
          <span class="client-guide-cta-label">Discuss ${article} ${sectionName} project:</span>
          <span class="client-guide-icons">
            <a href="tel:+919886402289" title="Call +91 98864 02289" aria-label="Call +91 98864 02289">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.3 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1l-2.2 1.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
            </a>
            <a href="mailto:vikram@testingwaters.net?subject=${mailSubject}" title="Email vikram@testingwaters.net" aria-label="Email">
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
      `;

      tabs.addEventListener("click", (e) => {
        const btn = e.target.closest(".panel-tab-btn");
        if (!btn) return;
        const showGuide = btn.dataset.tab === "guide";
        guideBody.hidden = !showGuide;
        glossaryBody.hidden = showGuide;
        tabs.querySelectorAll(".panel-tab-btn").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
      });

      box.appendChild(tabs);
      box.appendChild(guideBody);
      box.appendChild(glossaryBody);
    });
  }

  function updateViewportScale() {
    const DESIGN_WIDTH = 696;
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    if (viewportWidth < 960) {
      document.body.style.zoom = Math.min(1, viewportWidth / DESIGN_WIDTH).toFixed(4);
    } else {
      document.body.style.zoom = "";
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

    const BG_SCRIM = "linear-gradient(rgba(16, 16, 16, 0.35), rgba(16, 16, 16, 0.35))";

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

    function openDiscipline(item) {
      if (!item) return;
      activePanelId = item.panelId;
      setStyles(document.body, {
        transition: "all 0.5s ease-in-out",
        backgroundImage: `${BG_SCRIM}, url(${item.image})`,
        backgroundSize: "100% 100%"
      });
      setStyles(startScreen, { transition: "all 0.5s ease-out", opacity: "0", pointerEvents: "none", zIndex: "1" });
      DISCIPLINES.forEach((other) => {
        const isTarget = other.panelId === item.panelId;
        setStyles(other._panel, {
          transition: isTarget ? "all 0.5s ease-in" : "all 0.5s ease-out",
          opacity: isTarget ? "1" : "0",
          pointerEvents: isTarget ? "auto" : "none",
          zIndex: isTarget ? "10" : "1"
        });
        setButtonHoverState(other, isTarget);
      });
      setStyles(twaLogo, { transition: "all 0.5s linear", top: "275px" });
      setStyles(rolloverTwa, { transition: "all 0.5s linear", top: "275px" });
      if (photoCredit) photoCredit.hidden = true;
      replayStartAnimation(item._panel);
    }

    function openStartScreen() {
      activePanelId = "TestingWaters";
      setStyles(document.body, {
        transition: "all 0.5s ease-in-out",
        backgroundImage: `${BG_SCRIM}, url(Images/cover.webp)`,
        backgroundSize: "100% 100%"
      });
      DISCIPLINES.forEach((item) => {
        setStyles(item._panel, { transition: "all 0.5s ease-out", opacity: "0", pointerEvents: "none", zIndex: "1" });
        setButtonHoverState(item, false);
      });
      setStyles(startScreen, { transition: "all 0.5s ease-in", opacity: "1", pointerEvents: "auto", zIndex: "10" });
      setStyles(twaLogo, { transition: "all 0.5s linear", top: "300px" });
      setStyles(rolloverTwa, { transition: "all 0.5s linear", top: "300px" });
      if (photoCredit) photoCredit.hidden = false;
      replayStartAnimation(startScreen);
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

      btn.addEventListener("click", () => openDiscipline(item));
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

      twaLogo.addEventListener("click", openStartScreen);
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

    // Allow Escape key to return to Start Screen when viewing a discipline
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && activePanelId !== "TestingWaters") {
        openStartScreen();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEvents);
  } else {
    initEvents();
  }
})();
