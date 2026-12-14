# Testing Waters — Architecture & Multidisciplinary Design

**Website:** [www.testingwaters.net](https://www.testingwaters.net/)  
**Core Concept:** *For Everything A Reason* — *Just getting started. Always.*

Static portfolio and interactive Studio Guide for **Testing Waters** (est. 2004, Kalyan Nagar, Bangalore), led by Vikram Subbaiah.

---

## Architecture & Key Files

- **[index.html](index.html)** & **[styles.css](styles.css)** — Semantic HTML5 + inline SVG interface, responsive layout, and Client Guide / Glossary panels.
- **[data/disciplines.js](data/disciplines.js)** & **[data/disciplines-content.json](data/disciplines-content.json)** — Discipline structure and human-editable copy (`title`, `steps`, `rollover`, `guide`, `glossary`).
- **[scripts/events.js](scripts/events.js)** — Discipline navigation, touch/hover interactions, and Client Guide / Glossary tabs.
- **[assets/chat.js](assets/chat.js)** & **[assets/chat.css](assets/chat.css)** — **Ask Testing Waters** modal (Tier 1 semantic router + Tier 2 LLM fallback) and full-bleed media viewer (images, MP4 videos, inline multi-page PDFs, `.glb` 3D models, `-360` panoramas).
- **[knowledge/](knowledge/)** — Markdown knowledge base:
  - `knowledge/studio.md` — General studio, process, fee, and contact Q&As.
  - `knowledge/questions/*.md` — Discipline-specific Q&As.
  - `knowledge/projects/<slug>/` — One self-contained folder per project.
- **[scripts/build-kb.js](scripts/build-kb.js)** → **[generated/studio-kb.json](generated/studio-kb.json)** — Auto-generated search index built on push.
- **[workers/tier2-proxy.js](workers/tier2-proxy.js)** — Cloudflare Worker proxy for Tier 2 LLM cross-referencing via the Gemini API.

---

## Adding or Updating a Project

1. Create a folder under `knowledge/projects/<project-slug>/`.
2. Add a `details.md` file:
   ```markdown
   # Project Title (Code)
   Discipline: Architecture, Alternate
   HeroImage: knowledge/projects/<project-slug>/01-exterior-front.webp
   Tags: location, material, typology, architecture

   Short, clear 1-2 sentence overview near the top (used by Tier 1 and Tier 2).

   - **Client / Location:** ...
   - **Materials / Notes:** ...
   ```
3. Drop media files directly into the same folder:
   - **Photos / Renders:** `.webp` (prefix `01-`, `02-`, … for architectural tour order; numeric prefixes are stripped from captions automatically)
   - **Videos:** `.mp4` (H.264 `+faststart`)
   - **Drawings / Panels:** `.pdf` (rendered inline in the modal under **Drawings & PDFs**)
   - **3D Models:** `.glb` / `.gltf` (opened in `<model-viewer>`)
   - **360° Panoramas:** `*-360.webp` or files inside a `360/` subfolder (opened in Pannellum with room presets)
4. Commit and push to `master`.

---

## Automated Build & Deployment

Pushing to `master` triggers **[.github/workflows/build-kb.yml](.github/workflows/build-kb.yml)**:
1. Runs `node scripts/build-kb.js` to rebuild `generated/studio-kb.json` (committed with `[skip ci]` if changed).
2. Deploys the site to **GitHub Pages** (`actions/upload-pages-artifact` + `actions/deploy-pages`).

Both Tier 1 search and the Tier 2 Cloudflare Worker automatically pick up new projects and Q&As from the rebuilt `generated/studio-kb.json`.
