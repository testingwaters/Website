(function () {
  "use strict";

  const DISCIPLINES = [
    {
      buttonId: "buttonArchitecture",
      panelId: "Architecture",
      rolloverId: "rolloverArchitecture",
      image: "Images/architecture.jpg"
    },
    {
      buttonId: "buttonInteriors",
      panelId: "Interiors",
      rolloverId: "rolloverInteriors",
      image: "Images/interiors.jpg"
    },
    {
      buttonId: "buttonDesign",
      panelId: "Design",
      rolloverId: "rolloverDesign",
      image: "Images/design.jpg",
      axis: "top"
    },
    {
      buttonId: "buttonPlanning",
      panelId: "Planning",
      rolloverId: "rolloverPlanning",
      image: "Images/planning.jpg"
    },
    {
      buttonId: "buttonRevitalization",
      panelId: "Revitalize",
      rolloverId: "rolloverRevitalization",
      image: "Images/transform.jpg"
    },
    {
      buttonId: "buttonIdeas",
      panelId: "Ideas",
      rolloverId: "rolloverIdeas",
      image: "Images/idea.jpg",
      axis: "top"
    },
    {
      buttonId: "buttonAlternate",
      panelId: "Alternate",
      rolloverId: "rolloverAlternate",
      image: "Images/alternate.jpg"
    },
    {
      buttonId: "buttonDigital",
      panelId: "Digital",
      rolloverId: "rolloverDigital",
      image: "Images/digital.jpg",
      axis: "top"
    },
    {
      buttonId: "buttonLandscape",
      panelId: "Landscape",
      rolloverId: "rolloverLandscape",
      image: "Images/landscape.jpg"
    }
  ];

  function applyStyle(el, cssText) {
    if (!el) return;
    el.style.cssText += ";" + cssText;
  }

  function replayStartAnimation(el) {
    if (!el) return;
    el.classList.remove("start");
    void el.offsetWidth;
    el.classList.add("start");
  }

  function makeAccessibleButton(el, label) {
    if (!el) return;
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    if (label) {
      el.setAttribute("aria-label", label);
    }
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        el.click();
      }
    });
  }

  const CLIENT_GUIDES = {
    Architecture: {
      summary: "End-to-end architectural design—from site feasibility and concept through BIM coordination and construction.",
      scope: [
        "Site feasibility & zoning studies",
        "Concept massing & 3D BIM models",
        "Permit, tender & GFC drawing sets"
      ]
    },
    Interiors: {
      summary: "Cohesive interiors tailored to how you live or work, balancing spatial proportion, light, and bespoke millwork.",
      scope: [
        "Space planning & material palettes",
        "Lighting, fixture & joinery detailing",
        "Turnkey contractor coordination"
      ]
    },
    Design: {
      summary: "Cross-disciplinary design—from custom facade systems and bespoke furniture to unified spatial identity.",
      scope: [
        "Custom facade & architectural details",
        "Bespoke furniture & object prototyping",
        "Wayfinding & spatial graphics"
      ]
    },
    Planning: {
      summary: "Strategic site and master planning that maximizes land potential, circulation, and climate response.",
      scope: [
        "Site analysis & massing options",
        "Phasing & program feasibility",
        "Masterplans & development briefs"
      ]
    },
    Revitalize: {
      summary: "Adaptive reuse and structural transformation—giving existing buildings a second life without demolition.",
      scope: [
        "Building audits & as-built BIM",
        "Adaptive reuse & facade upgrades",
        "Structural & MEP retrofit coordination"
      ]
    },
    Ideas: {
      summary: "Early-stage design research, competitions, and prototypes for clients exploring unconventional briefs.",
      scope: [
        "Design charrettes & concept studies",
        "Experimental spatial typologies",
        "Competition & pitch visualization"
      ]
    },
    Alternate: {
      summary: "Non-standard material, passive-climate, and off-grid solutions when conventional approaches don’t fit.",
      scope: [
        "Alternative & low-carbon materials",
        "Passive solar, cooling & water strategies",
        "Custom structural assemblies"
      ]
    },
    Digital: {
      summary: "Design computation, parametric modeling, and Revit/BIM automation to streamline complex project delivery.",
      scope: [
        "Parametric & generative geometry",
        "Revit / Dynamo BIM automation",
        "3D coordination & fabrication data"
      ]
    },
    Landscape: {
      summary: "Context-driven outdoor spaces integrating topography, native planting, and microclimate into one whole.",
      scope: [
        "Terrain grading & stormwater strategy",
        "Native planting & hardscape detailing",
        "Courtyards, terraces & campus grounds"
      ]
    }
  };

  function initClientGuides() {
    Object.keys(CLIENT_GUIDES).forEach((panelId) => {
      const panel = document.getElementById(panelId);
      if (!panel) return;
      const box = panel.querySelector(".div-4ih3, .div-c1q6");
      if (!box) return;

      const guide = CLIENT_GUIDES[panelId];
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

      const sectionName = panelId === "Revitalize" ? "Revitalization" : panelId;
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

  function initEvents() {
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

    // Initial start animation on load; disable pointer-events on hidden panels
    applyStyle(startScreen, "pointer-events: auto; z-index: 10;");
    DISCIPLINES.forEach((item) => {
      applyStyle(document.getElementById(item.panelId), "pointer-events: none; z-index: 1;");
    });
    replayStartAnimation(startScreen);

    const supportsHover = !(window.matchMedia && window.matchMedia("(hover: none), (pointer: coarse)").matches);

    if (!supportsHover) {
      DISCIPLINES.forEach((item) => {
        const rollover = document.getElementById(item.rolloverId);
        if (!rollover) return;
        const clickLabel = rollover.querySelector(".div-k854");
        if (clickLabel) clickLabel.hidden = true;
      });
    }

    function openDiscipline(item) {
      if (!item) return;
      const panel = document.getElementById(item.panelId);
      applyStyle(
        document.body,
        `transition: all 0.5s ease-in-out; background-image: linear-gradient(rgba(16, 16, 16, 0.35), rgba(16, 16, 16, 0.35)), url(${item.image}); background-size: 100% 100%;`
      );
      applyStyle(startScreen, "transition: all 0.5s ease-out; opacity: 0; pointer-events: none; z-index: 1;");
      DISCIPLINES.forEach((other) => {
        const otherPanel = document.getElementById(other.panelId);
        const otherRollover = document.getElementById(other.rolloverId);
        if (other.panelId === item.panelId) {
          applyStyle(otherPanel, "transition: all 0.5s ease-in; opacity: 1; pointer-events: auto; z-index: 10;");
          if (!supportsHover && otherRollover) {
            applyStyle(
              otherRollover,
              other.axis === "top"
                ? "transition: all 0.5s ease-in; opacity: 1; top: 515px; z-index: 20; pointer-events: none;"
                : "transition: all 0.5s ease-in; opacity: 1; left: 22px; z-index: 20; pointer-events: none;"
            );
          }
        } else {
          applyStyle(otherPanel, "transition: all 0.5s ease-out; opacity: 0; pointer-events: none; z-index: 1;");
          if (!supportsHover && otherRollover) {
            applyStyle(otherRollover, "transition: all 0.5s ease-out; opacity: 0;");
          }
        }
      });
      applyStyle(twaLogo, "transition: all 0.5s linear; top: 275px;");
      applyStyle(rolloverTwa, "transition: all 0.5s linear; top: 275px;");
      if (photoCredit) photoCredit.hidden = true;
      replayStartAnimation(panel);
    }

    function openStartScreen() {
      applyStyle(
        document.body,
        "transition: all 0.5s ease-in-out; background-image: linear-gradient(rgba(16, 16, 16, 0.35), rgba(16, 16, 16, 0.35)), url(Images/cover.jpg); background-size: 100% 100%;"
      );
      DISCIPLINES.forEach((item) => {
        applyStyle(
          document.getElementById(item.panelId),
          "transition: all 0.5s ease-out; opacity: 0; pointer-events: none; z-index: 1;"
        );
        if (!supportsHover) {
          applyStyle(
            document.getElementById(item.rolloverId),
            "transition: all 0.5s ease-out; opacity: 0;"
          );
        }
      });
      applyStyle(startScreen, "transition: all 0.5s ease-in; opacity: 1; pointer-events: auto; z-index: 10;");
      applyStyle(twaLogo, "transition: all 0.5s linear; top: 300px;");
      applyStyle(rolloverTwa, "transition: all 0.5s linear; top: 300px;");
      if (photoCredit) photoCredit.hidden = false;
      replayStartAnimation(startScreen);
    }

    // Bind all 9 discipline buttons
    DISCIPLINES.forEach((item) => {
      const btn = document.getElementById(item.buttonId);
      const rollover = document.getElementById(item.rolloverId);
      if (!btn) return;

      makeAccessibleButton(btn, btn.textContent.trim());

      if (supportsHover) {
        btn.addEventListener("mouseover", () => {
          if (item.axis === "top") {
            applyStyle(btn, "transition: all 0.5s ease-in; top: 535px;");
            applyStyle(rollover, "transition: all 0.5s ease-in; opacity: 1; top: 515px;");
          } else {
            applyStyle(btn, "transition: all 0.5s ease-in; left: 35px;");
            applyStyle(rollover, "transition: all 0.5s ease-in; opacity: 1; left: 22px;");
          }
        });

        btn.addEventListener("mouseout", () => {
          if (item.axis === "top") {
            applyStyle(btn, "transition: all 0.5s ease-out; top: 525px;");
            applyStyle(rollover, "transition: all 0.5s ease-out; opacity: 0; top: 505px;");
          } else {
            applyStyle(btn, "transition: all 0.5s ease-out; left: 25px;");
            applyStyle(rollover, "transition: all 0.5s ease-out; opacity: 0; left: 12px;");
          }
        });
      }

      btn.addEventListener("click", () => openDiscipline(item));
    });

    // Bind TWA logo (return to Start Screen)
    if (twaLogo) {
      makeAccessibleButton(twaLogo, "Click for Start Screen");
      if (supportsHover) {
        twaLogo.addEventListener("mouseover", () => {
          applyStyle(twaLogo, "transition: all 0.5s linear; left: 41px;");
          applyStyle(rolloverTwa, "transition: all 0.5s ease-in; opacity: 1; left: 22px;");
        });

        twaLogo.addEventListener("mouseout", () => {
          applyStyle(twaLogo, "transition: all 0.5s linear; left: 27px;");
          applyStyle(rolloverTwa, "transition: all 0.5s ease-out; opacity: 0; left: 8px;");
        });
      }

      twaLogo.addEventListener("click", openStartScreen);
    }

    // Bind Start Screen FEAR caption (hover on desktop, visible by default on touchscreens)
    if (startScreen && fearCaption) {
      if (supportsHover) {
        startScreen.addEventListener("mouseover", () => {
          applyStyle(fearCaption, "transition: all 0.5s ease-in; opacity: 1;");
        });
        startScreen.addEventListener("mouseout", () => {
          applyStyle(fearCaption, "transition: all 0.5s ease-out; opacity: 0;");
        });
      } else {
        applyStyle(fearCaption, "opacity: 1;");
      }
    }

    // Allow Escape key to return to Start Screen
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && twaLogo) {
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
