#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const KNOWLEDGE_DIR = path.join(ROOT_DIR, "knowledge");
const GENERATED_EXTERNAL_DIR = path.join(ROOT_DIR, "generated", "external");
const OUTPUT_PATH = path.join(ROOT_DIR, "generated", "studio-kb.json");
const LLMS_FULL_PATH = path.join(ROOT_DIR, "llms-full.txt");

const MEDIA_TYPES = new Map([
  [".jpg", "image"],
  [".jpeg", "image"],
  [".png", "image"],
  [".webp", "image"],
  [".gif", "image"],
  [".svg", "image"],
  [".mp4", "video"],
  [".webm", "video"],
  [".mov", "video"],
  [".pdf", "document"],
  [".glb", "model"],
  [".gltf", "model"]
]);

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "he",
  "in", "is", "it", "its", "of", "on", "or", "that", "the", "to", "was", "were",
  "will", "with", "into", "through", "when", "how", "what", "who", "where", "why"
]);

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatCaption(filename) {
  const base = path.basename(filename, path.extname(filename));
  return base
    .replace(/^\d+[-_]+/, "")
    .replace(/[-_]360$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

function collectMediaFiles(folderRelPath) {
  if (!folderRelPath) return [];
  const absDir = path.resolve(ROOT_DIR, folderRelPath);
  if (!absDir.startsWith(ROOT_DIR) || !fs.existsSync(absDir)) {
    return [];
  }

  const results = [];

  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        let type = MEDIA_TYPES.get(ext);
        if (!type) continue;
        const relPath = path.relative(ROOT_DIR, fullPath).split(path.sep).join("/");
        if (type === "image" && (/\/360\//i.test(relPath) || /[-_]360\.[^.]+$/i.test(entry.name))) {
          type = "panorama";
        }
        results.push({
          path: relPath,
          name: entry.name,
          type,
          caption: formatCaption(entry.name)
        });
      }
    }
  }

  walk(absDir);
  return results;
}

function tokenize(text) {
  const tokens = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  return Array.from(new Set(tokens));
}

function parseSubSections(lines) {
  const sections = [];
  let current = { heading: "Details", lines: [] };

  for (const line of lines) {
    if (line.trim() === "---") continue;
    const subMatch = line.match(/^#{2,3}\s+(.*)$/);
    if (subMatch) {
      if (current.lines.join("\n").trim()) {
        sections.push({
          heading: current.heading,
          content: current.lines.join("\n").trim()
        });
      }
      current = { heading: subMatch[1].trim(), lines: [] };
    } else {
      current.lines.push(line);
    }
  }

  if (current.lines.join("\n").trim()) {
    sections.push({
      heading: current.heading,
      content: current.lines.join("\n").trim()
    });
  }

  return sections;
}

function parseTopicsFromMarkdown(filePath) {
  const raw = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const lines = raw.split("\n");
  const source = path.relative(ROOT_DIR, filePath).split(path.sep).join("/");

  const blocks = [];
  let current = null;

  for (const line of lines) {
    const h1Match = line.match(/^#\s+(.*)$/);
    if (h1Match) {
      if (current) blocks.push(current);
      current = { title: h1Match[1].trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) blocks.push(current);

  if (blocks.length === 0) {
    const fallbackTitle = formatCaption(path.basename(filePath, ".md"));
    blocks.push({ title: fallbackTitle, lines });
  }

  return blocks.map((block) => {
    const meta = {};
    const bodyLines = [];
    let inMetaHeader = true;

    for (const line of block.lines) {
      if (inMetaHeader) {
        if (!line.trim()) continue;
        const kv = line.match(/^(Summary|Tags|MediaFolder|HeroImage|Id|Discipline|EpistemicStatus|Epistemic_Status|ProjectStatus|Status|Year|Location)\s*:\s*(.*)$/i);
        if (kv) {
          meta[kv[1].toLowerCase()] = kv[2].trim();
          continue;
        }
        inMetaHeader = false;
      }
      bodyLines.push(line);
    }

    const tags = meta.tags
      ? meta.tags.split(",").map((t) => t.trim()).filter(Boolean)
      : [];
    const defaultMediaFolder = source.startsWith("knowledge/projects/")
      ? path.posix.dirname(source)
      : "";
    const mediaFolder = meta.mediafolder || defaultMediaFolder;
    const sections = parseSubSections(bodyLines);
    const body = bodyLines.filter((l) => l.trim() !== "---").join("\n").trim();

    const rawStatus = (meta.epistemicstatus || meta.epistemic_status || "").toLowerCase();
    const epistemicStatus = rawStatus === "exploratory" || rawStatus === "documented"
      ? rawStatus
      : ((source.startsWith("generated/external/") || source.startsWith("knowledge/external/")) ? "exploratory" : "documented");

    const isProject = source.startsWith("knowledge/projects/");
    const combinedMetaText = `${block.title} ${tags.join(" ")} ${body.slice(0, 600)}`;
    let projectStatus = meta.projectstatus || meta.status || "";
    if (!projectStatus && isProject) {
      if (/\bcompetition\b/i.test(combinedMetaText)) projectStatus = "Competition";
      else if (/\b(proposal|proposed)\b/i.test(combinedMetaText)) projectStatus = "Proposal";
      else if (/\bresearch\b/i.test(combinedMetaText)) projectStatus = "Research";
    }
    const yearMatch = (meta.year || "").match(/\b(19\d{2}|20\d{2})\b/) || `${block.title} ${body.slice(0, 400)}`.match(/\b(19\d{2}|20\d{2})\b/);
    const year = yearMatch ? yearMatch[1] : "";
    const locMatch = body.match(/-\s*\*\*Location\*\*\s*:\s*([^\n]+)/i);
    const location = meta.location || (locMatch ? locMatch[1].trim() : "");

    const keywords = tokenize([
      block.title,
      meta.summary || "",
      projectStatus,
      year,
      location,
      tags.join(" "),
      sections.map((s) => `${s.heading} ${s.content}`).join(" ")
    ].join(" "));

    return {
      id: meta.id || slugify(block.title),
      title: block.title,
      discipline: meta.discipline || "",
      epistemicStatus,
      projectStatus,
      year,
      location,
      heroImage: meta.heroimage || "",
      mediaFolder,
      media: collectMediaFiles(mediaFolder),
      tags,
      summary: meta.summary || "",
      sections,
      body,
      keywords,
      source
    };
  });
}

function collectMarkdownFiles(dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(fullPath);
    }
  }
  return results;
}

function main() {
  if (!fs.existsSync(KNOWLEDGE_DIR)) {
    throw new Error(`Knowledge directory not found: ${KNOWLEDGE_DIR}`);
  }

  const files = [
    ...collectMarkdownFiles(KNOWLEDGE_DIR),
    ...(fs.existsSync(GENERATED_EXTERNAL_DIR) ? collectMarkdownFiles(GENERATED_EXTERNAL_DIR) : [])
  ];

  const entries = files.flatMap((file) => parseTopicsFromMarkdown(file));

  const kb = {
    version: 1,
    generatedAt: new Date().toISOString(),
    studio: {
      name: "Testing Waters",
      tagline: "For Everything A Reason",
      location: "821, 4th A Cross, 9th Main, 1st Block, Kalyan Nagar, Bangalore 560043",
      phone: "+91 98864 02289",
      email: "vikram@testingwaters.net"
    },
    entries
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(kb, null, 2) + "\n", "utf8");
  console.log(`Generated ${OUTPUT_PATH} with ${entries.length} entries.`);

  const projectEntries = entries.filter((e) => e.source.startsWith("knowledge/projects/"));
  const allowedStatuses = new Set(["Built", "Competition", "Proposal", "Research"]);
  const validationErrors = [];
  for (const proj of projectEntries) {
    if (!proj.discipline) validationErrors.push(`${proj.source}: missing Discipline`);
    if (!allowedStatuses.has(proj.projectStatus)) {
      validationErrors.push(`${proj.source}: ProjectStatus must be Built | Competition | Proposal | Research (got "${proj.projectStatus || ""}")`);
    }
    if (!proj.heroImage) {
      validationErrors.push(`${proj.source}: missing HeroImage`);
    } else if (!fs.existsSync(path.resolve(ROOT_DIR, proj.heroImage))) {
      validationErrors.push(`${proj.source}: HeroImage not found at ${proj.heroImage}`);
    }
    if (!proj.tags || !proj.tags.length) validationErrors.push(`${proj.source}: missing Tags`);
  }
  if (validationErrors.length) {
    throw new Error(`Project template compliance failed:\n- ${validationErrors.join("\n- ")}`);
  }
  const questionEntries = entries.filter((e) => e.source.startsWith("knowledge/questions/"));
  const externalEntries = entries.filter((e) => e.source.startsWith("generated/external/") || e.source.startsWith("knowledge/external/"));

  function formatDigestSection(heading, list) {
    if (!list.length) return "";
    const items = list.map((e) => {
      const meta = e.discipline ? ` _(${e.discipline})_` : "";
      const body = (e.body || e.summary || "").trim();
      return `### ${e.title}${meta}\nSource: https://www.testingwaters.net/${e.source}\n\n${body}`;
    });
    return `## ${heading}\n\n${items.join("\n\n---\n\n")}`;
  }

  const llmsFull = [
    "# Testing Waters — Complete Knowledge & Project Digest",
    "",
    `> ${kb.studio.name} (est. 2004) — ${kb.studio.tagline}. Led by Vikram Subbaiah. ${kb.studio.location}. Phone: ${kb.studio.phone}. Email: ${kb.studio.email}. Website: https://www.testingwaters.net/`,
    "",
    formatDigestSection("Projects", projectEntries),
    formatDigestSection("Studio & Discipline Q&A", questionEntries),
    formatDigestSection("Research, Computation & External Publications", externalEntries)
  ].filter(Boolean).join("\n\n") + "\n";

  fs.writeFileSync(LLMS_FULL_PATH, llmsFull, "utf8");
  console.log(`Generated ${LLMS_FULL_PATH} (${entries.length} entries).`);
}

main();
