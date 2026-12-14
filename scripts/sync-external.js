#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const EXTERNAL_DIR = path.join(ROOT_DIR, "knowledge", "external");
const GITBOOK_LLMS_URL = "https://gitbook.testingwaters.in/llms.txt";
const BLOGSPOT_FEED_URL = "https://tstngwtrs.blogspot.com/feeds/posts/default?alt=json&max-results=50";
const GITHUB_USER = "vykrum";

function cleanGitBookUrl(url) {
  return String(url || "").replace(/\/llms\.txt$/i, "").replace(/\.md$/i, "");
}

function parseGitBookLlms(text) {
  const sections = [];
  let current = null;

  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const topMatch = rawLine.match(/^-\s+\[([^\]]+)\]\(([^)]+)\)(?::\s*(.*))?$/);
    if (topMatch) {
      current = {
        title: topMatch[1].trim(),
        url: cleanGitBookUrl(topMatch[2].trim()),
        summary: (topMatch[3] || "").trim(),
        items: []
      };
      sections.push(current);
      continue;
    }

    const subMatch = rawLine.match(/^\s+-\s+\[([^\]]+)\]\(([^)]+)\)(?::\s*(.*))?$/);
    if (subMatch && current) {
      current.items.push({
        title: subMatch[1].trim(),
        url: cleanGitBookUrl(subMatch[2].trim()),
        summary: (subMatch[3] || "").trim()
      });
    }
  }

  return sections;
}

function buildGitBookMarkdown(sections) {
  const blocks = [];

  for (const sec of sections) {
    if (sec.title === "Scrapbook" && sec.items.length === 0) continue;

    if (sec.title === "Projects" || sec.title === "Articles") {
      const disc = sec.title === "Projects" ? "Architecture, Ideas, Digital" : "Digital, Ideas";
      for (const item of sec.items) {
        const desc = item.summary ? `${item.summary}.` : `${sec.title.slice(0, -1)} documented in Testing Waters Scrapbook.`;
        blocks.push([
          `# ${item.title} (Scrapbook)`,
          `Discipline: ${disc}`,
          `Tags: scrapbook, gitbook, ${sec.title.toLowerCase()}, ${item.title.toLowerCase()}`,
          "",
          desc,
          "",
          `- **Source:** ${item.url}`
        ].join("\n"));
      }
    } else if (sec.items.length > 0) {
      const list = sec.items
        .map((it) => `- **${it.title}**${it.summary ? ` — ${it.summary}` : ""}: ${it.url}`)
        .join("\n");
      const names = sec.items.map((it) => it.title.toLowerCase()).slice(0, 25).join(", ");
      blocks.push([
        `# Computational ${sec.title} — Testing Waters Scrapbook`,
        `Discipline: Digital, Ideas`,
        `Tags: scrapbook, gitbook, designscript, dynamo, computational design, ${sec.title.toLowerCase()}, ${names}`,
        "",
        `Studies and scripts from the Testing Waters Scrapbook (${sec.title} section): ${sec.url}`,
        "",
        list
      ].join("\n"));
    }
  }

  return blocks.join("\n\n---\n\n") + "\n";
}

function buildGitHubMarkdown(repos, hyweReadme) {
  const own = repos.filter((r) => !r.fork && !r.archived);
  const blocks = [];

  const hywe = own.find((r) => r.name.toLowerCase() === "hywe");
  if (hywe) {
    const desc = hywe.description || "Computational spatial design environment for architectural configurations from relational graphs, rules, and constraints.";
    const extra = hyweReadme ? `\n\n${hyweReadme}` : "";
    blocks.push([
      `# Hywe — Computational Spatial Design`,
      `Discipline: Digital, Ideas, Architecture`,
      `Tags: hywe, github, spatial design, relational graphs, constraints, rules, computational design, architecture, digital`,
      "",
      `${desc}${extra}`,
      "",
      `- **Repository:** ${hywe.html_url}`,
      hywe.homepage ? `- **Website:** ${hywe.homepage}` : ""
    ].filter(Boolean).join("\n"));
  }

  const others = own.filter((r) => r.name.toLowerCase() !== "hywe");
  if (others.length > 0) {
    const lines = others.slice(0, 20).map((r) => {
      const lang = r.language ? ` [${r.language}]` : "";
      const desc = r.description ? ` — ${r.description}` : "";
      return `- **${r.name}**${lang}${desc}: ${r.html_url}`;
    }).join("\n");
    const repoTags = others.slice(0, 15).map((r) => r.name.toLowerCase()).join(", ");
    blocks.push([
      `# GitHub Open-Source & BIM Tools (vykrum)`,
      `Discipline: Digital, Ideas`,
      `Tags: github, vykrum, open source, bim, dynamo, revit, computation, ${repoTags}`,
      "",
      `Public repositories and computational design tools by Vikram Subbaiah (https://github.com/${GITHUB_USER}):`,
      "",
      lines
    ].join("\n"));
  }

  return blocks.join("\n\n---\n\n") + "\n";
}

async function syncGitBook() {
  const res = await fetch(GITBOOK_LLMS_URL, { headers: { "User-Agent": "TestingWaters-KB-Sync" } });
  if (!res.ok) throw new Error(`GitBook fetch failed (${res.status})`);
  const text = await res.text();
  const sections = parseGitBookLlms(text);
  const md = buildGitBookMarkdown(sections);
  fs.writeFileSync(path.join(EXTERNAL_DIR, "gitbook-scrapbook.md"), md, "utf8");
  console.log(`Synced GitBook Scrapbook (${sections.length} sections)`);
}

async function syncGitHub() {
  const headers = {
    "Accept": "application/vnd.github+json",
    "User-Agent": "TestingWaters-KB-Sync"
  };
  const res = await fetch(
    `https://api.github.com/users/${GITHUB_USER}/repos?per_page=100&sort=updated`,
    { headers }
  );
  if (!res.ok) throw new Error(`GitHub API failed (${res.status})`);
  const repos = await res.json();

  let hyweReadme = "";
  try {
    const rm = await fetch(`https://raw.githubusercontent.com/${GITHUB_USER}/Hywe/main/README.md`, { headers });
    if (rm.ok) {
      const raw = await rm.text();
      hyweReadme = raw
        .replace(/^#.*$/gm, "")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\r\n/g, "\n")
        .trim()
        .slice(0, 500);
    }
  } catch (_) {}

  const md = buildGitHubMarkdown(Array.isArray(repos) ? repos : [], hyweReadme);
  if (md.trim()) {
    fs.writeFileSync(path.join(EXTERNAL_DIR, "github-vykrum.md"), md, "utf8");
    console.log(`Synced GitHub repos for ${GITHUB_USER} (${repos.length} total)`);
  }
}

function stripHtml(html) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&rsquo;/gi, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function buildBlogspotMarkdown(entries) {
  const blocks = [];

  for (const e of entries) {
    const title = (e.title && e.title.$t || "").trim();
    if (!title) continue;
    const alt = Array.isArray(e.link) ? e.link.find((l) => l.rel === "alternate") : null;
    const url = alt ? alt.href : "https://tstngwtrs.blogspot.com/";
    const published = (e.published && e.published.$t || "").slice(0, 10);
    const cats = Array.isArray(e.category) ? e.category.map((c) => c.term).filter(Boolean) : [];
    const rawBody = (e.content && e.content.$t) || (e.summary && e.summary.$t) || "";
    const excerpt = stripHtml(rawBody).slice(0, 260);
    const isCompetition = /competition|memorial|museum|urban|architecture/i.test(`${title} ${cats.join(" ")}`);
    const disc = isCompetition ? "Architecture, Ideas" : "Digital, Ideas";
    const tags = Array.from(new Set(["blog", "blogspot", "testing waters", ...cats.map((c) => c.toLowerCase())]));

    blocks.push([
      `# ${title} (Blog)`,
      `Discipline: ${disc}`,
      `Tags: ${tags.join(", ")}`,
      "",
      excerpt ? `${excerpt}${excerpt.length >= 260 ? "…" : ""}` : `Blog post from Testing Waters (${published}).`,
      "",
      published ? `- **Published:** ${published}` : "",
      `- **Post:** ${url}`
    ].filter(Boolean).join("\n"));
  }

  return blocks.join("\n\n---\n\n") + "\n";
}

async function syncBlogspot() {
  const res = await fetch(BLOGSPOT_FEED_URL, { headers: { "User-Agent": "TestingWaters-KB-Sync" } });
  if (!res.ok) throw new Error(`Blogspot fetch failed (${res.status})`);
  const data = await res.json();
  const entries = (data && data.feed && Array.isArray(data.feed.entry)) ? data.feed.entry : [];
  const md = buildBlogspotMarkdown(entries);
  if (md.trim()) {
    fs.writeFileSync(path.join(EXTERNAL_DIR, "blogspot-tstngwtrs.md"), md, "utf8");
    console.log(`Synced Blogspot (${entries.length} posts)`);
  }
}

async function main() {
  fs.mkdirSync(EXTERNAL_DIR, { recursive: true });
  for (const [label, fn] of [["GitBook", syncGitBook], ["GitHub", syncGitHub], ["Blogspot", syncBlogspot]]) {
    try {
      await fn();
    } catch (err) {
      console.warn(`Warning: ${label} sync skipped (${err.message})`);
    }
  }
}

main();
