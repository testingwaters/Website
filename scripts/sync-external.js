#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const EXTERNAL_DIR = path.join(ROOT_DIR, "generated", "external");
const SOURCES_PATH = path.join(ROOT_DIR, "knowledge", "external-sources.json");

function loadSources() {
  if (!fs.existsSync(SOURCES_PATH)) {
    return {
      gitbook: ["https://gitbook.testingwaters.in/llms.txt"],
      blogspot: ["https://tstngwtrs.blogspot.com/"],
      githubUsers: ["vykrum"],
      githubWikis: ["vykrum/Hywe"],
      discourseUsers: ["https://forum.dynamobim.com/u/vikram_subbaiah/summary"],
      links: []
    };
  }
  return JSON.parse(fs.readFileSync(SOURCES_PATH, "utf8"));
}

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

function buildGitHubMarkdown(repos, hyweReadme, username) {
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
      `# GitHub Open-Source & BIM Tools (${username})`,
      `Discipline: Digital, Ideas`,
      `Tags: github, ${username.toLowerCase()}, open source, bim, dynamo, revit, computation, ${repoTags}`,
      "",
      `Public repositories and computational design tools by Vikram Subbaiah (https://github.com/${username}):`,
      "",
      lines
    ].join("\n"));
  }

  return blocks.join("\n\n---\n\n") + "\n";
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

function buildBlogspotMarkdown(entries, fallbackUrl) {
  const blocks = [];

  for (const e of entries) {
    const title = (e.title && e.title.$t || "").trim();
    if (!title) continue;
    const alt = Array.isArray(e.link) ? e.link.find((l) => l.rel === "alternate") : null;
    const url = alt ? alt.href : fallbackUrl;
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

async function syncGitBook(llmsUrl) {
  const res = await fetch(llmsUrl, { headers: { "User-Agent": "TestingWaters-KB-Sync" } });
  if (!res.ok) throw new Error(`GitBook fetch failed (${res.status})`);
  const text = await res.text();
  const sections = parseGitBookLlms(text);
  const md = buildGitBookMarkdown(sections);
  const slug = new URL(llmsUrl).hostname.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  fs.writeFileSync(path.join(EXTERNAL_DIR, `gitbook-${slug}.md`), md, "utf8");
  console.log(`Synced GitBook ${llmsUrl} (${sections.length} sections)`);
}

async function syncGitHub(username) {
  const headers = {
    "Accept": "application/vnd.github+json",
    "User-Agent": "TestingWaters-KB-Sync"
  };
  const res = await fetch(
    `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`,
    { headers }
  );
  if (!res.ok) throw new Error(`GitHub API failed (${res.status})`);
  const repos = await res.json();

  let hyweReadme = "";
  try {
    const rm = await fetch(`https://raw.githubusercontent.com/${encodeURIComponent(username)}/Hywe/main/README.md`, { headers });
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

  const md = buildGitHubMarkdown(Array.isArray(repos) ? repos : [], hyweReadme, username);
  if (md.trim()) {
    fs.writeFileSync(path.join(EXTERNAL_DIR, `github-${username.toLowerCase()}.md`), md, "utf8");
    console.log(`Synced GitHub repos for ${username} (${repos.length} total)`);
  }
}

async function syncGitHubWiki(repoSlug) {
  const cleanRepo = String(repoSlug || "").replace(/^https?:\/\/github\.com\//i, "").replace(/\/wiki\/?$/i, "").trim();
  if (!cleanRepo) return;
  const headers = { "User-Agent": "TestingWaters-KB-Sync" };
  const rawBase = `https://raw.githubusercontent.com/wiki/${cleanRepo}`;
  const pages = ["Home"];
  const seen = new Set(pages);

  try {
    const sb = await fetch(`${rawBase}/_Sidebar.md`, { headers });
    if (sb.ok) {
      const sbText = await sb.text();
      const matches = sbText.matchAll(/\[\[([^\]]+)\]\]/g);
      for (const m of matches) {
        const rawTarget = m[1].split("|")[0].trim().replace(/\s+/g, "-");
        if (rawTarget && !seen.has(rawTarget) && pages.length < 30) {
          seen.add(rawTarget);
          pages.push(rawTarget);
        }
      }
    }
  } catch (_) {}

  const blocks = [];
  for (const page of pages) {
    try {
      const res = await fetch(`${rawBase}/${encodeURIComponent(page)}.md`, { headers });
      if (!res.ok) continue;
      const raw = await res.text();
      const cleaned = raw
        .replace(/\r\n/g, "\n")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/<[^>]+>/g, "")
        .replace(/^#+\s*/gm, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, 1200);
      if (!cleaned) continue;
      const title = page.replace(/-/g, " ");
      const wikiUrl = `https://github.com/${cleanRepo}/wiki/${encodeURIComponent(page)}`;
      blocks.push([
        `# Hywe Wiki — ${title}`,
        "Discipline: Digital, Ideas",
        `Tags: hywe, wiki, ${title.toLowerCase()}, computational spatial design, architecture, digital`,
        "EpistemicStatus: exploratory",
        "",
        cleaned,
        "",
        `- **Wiki Page:** ${wikiUrl}`
      ].join("\n"));
    } catch (_) {}
  }

  if (blocks.length > 0) {
    const fileSlug = cleanRepo.split("/").pop().toLowerCase().replace(/[^a-z0-9]+/g, "-");
    fs.writeFileSync(path.join(EXTERNAL_DIR, `${fileSlug}-wiki.md`), blocks.join("\n\n---\n\n") + "\n", "utf8");
    console.log(`Synced GitHub Wiki ${cleanRepo} (${blocks.length} pages)`);
  }
}

async function syncBlogspot(blogUrl) {
  const base = String(blogUrl || "").replace(/\/+$/, "");
  const feedUrl = `${base}/feeds/posts/default?alt=json&max-results=50`;
  const res = await fetch(feedUrl, { headers: { "User-Agent": "TestingWaters-KB-Sync" } });
  if (!res.ok) throw new Error(`Blogspot fetch failed (${res.status})`);
  const data = await res.json();
  const entries = (data && data.feed && Array.isArray(data.feed.entry)) ? data.feed.entry : [];
  const md = buildBlogspotMarkdown(entries, base);
  if (md.trim()) {
    const slug = new URL(base).hostname.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    fs.writeFileSync(path.join(EXTERNAL_DIR, `blogspot-${slug}.md`), md, "utf8");
    console.log(`Synced Blogspot ${base} (${entries.length} posts)`);
  }
}

async function syncDiscourse(summaryUrl) {
  const cleanUrl = String(summaryUrl || "").replace(/\.json$/i, "").replace(/\/+$/, "");
  const jsonUrl = `${cleanUrl}.json`;
  const res = await fetch(jsonUrl, { headers: { "User-Agent": "TestingWaters-KB-Sync" } });
  if (!res.ok) throw new Error(`Discourse fetch failed (${res.status})`);
  const data = await res.json();
  const summary = data && data.user_summary ? data.user_summary : {};
  const topics = Array.isArray(data && data.topics) ? data.topics : [];
  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const origin = new URL(cleanUrl).origin;

  const topReplies = Array.isArray(summary.replies) ? summary.replies.slice(0, 12) : [];
  const topTopics = Array.isArray(summary.topics) ? summary.topics.slice(0, 8) : [];
  const featured = [];
  const seenIds = new Set();

  for (const item of [...topTopics, ...topReplies]) {
    const t = topicMap.get(item.topic_id) || item;
    if (!t || !t.id || seenIds.has(t.id) || !t.title) continue;
    seenIds.add(t.id);
    const url = t.slug ? `${origin}/t/${t.slug}/${t.id}` : `${origin}/t/${t.id}`;
    featured.push(`- **${t.title}**: ${url}`);
  }

  const md = [
    "# Dynamo BIM & DesignScript Contributions (Vikram Subbaiah)",
    "Discipline: Digital, Ideas",
    "Tags: dynamo, revit, designscript, design script, bim, automation, forum, community, solutions, vikram subbaiah, digital",
    "",
    `Vikram Subbaiah is a longtime contributor on ${origin} (${cleanUrl}), with **${summary.post_count || 0} posts**, **${summary.solved_count || 0} accepted solutions**, and **${summary.likes_received || 0} likes received**.`,
    "",
    featured.length ? "### Notable Topics & Solutions\n" + featured.join("\n") : ""
  ].filter(Boolean).join("\n") + "\n";

  const slug = new URL(cleanUrl).hostname.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  fs.writeFileSync(path.join(EXTERNAL_DIR, `discourse-${slug}.md`), md, "utf8");
  console.log(`Synced Discourse ${cleanUrl} (${summary.post_count || 0} posts, ${summary.solved_count || 0} solutions)`);
}

function syncCuratedLinks(links) {
  if (!Array.isArray(links) || links.length === 0) return;
  const blocks = links.filter((l) => l && l.title && l.url).map((l) => [
    `# ${l.title}`,
    l.discipline ? `Discipline: ${l.discipline}` : "",
    `Tags: ${l.tags || `external, link, ${l.title.toLowerCase()}`}`,
    l.epistemicStatus ? `EpistemicStatus: ${l.epistemicStatus}` : "",
    "",
    l.notes || l.title,
    "",
    `- **Link:** ${l.url}`
  ].filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== "")).join("\n"));

  if (blocks.length > 0) {
    fs.writeFileSync(path.join(EXTERNAL_DIR, "curated-links.md"), blocks.join("\n\n---\n\n") + "\n", "utf8");
    console.log(`Synced ${blocks.length} curated external links`);
  }
}

async function main() {
  fs.mkdirSync(EXTERNAL_DIR, { recursive: true });
  const sources = loadSources();
  const tasks = [];

  for (const url of sources.gitbook || []) tasks.push([`GitBook (${url})`, () => syncGitBook(url)]);
  for (const user of sources.githubUsers || []) tasks.push([`GitHub (${user})`, () => syncGitHub(user)]);
  for (const repo of sources.githubWikis || []) tasks.push([`GitHub Wiki (${repo})`, () => syncGitHubWiki(repo)]);
  for (const url of sources.blogspot || []) tasks.push([`Blogspot (${url})`, () => syncBlogspot(url)]);
  for (const url of sources.discourseUsers || []) tasks.push([`Discourse (${url})`, () => syncDiscourse(url)]);

  for (const [label, fn] of tasks) {
    try {
      await fn();
    } catch (err) {
      console.warn(`Warning: ${label} sync skipped (${err.message})`);
    }
  }

  syncCuratedLinks(sources.links);
}

main();
