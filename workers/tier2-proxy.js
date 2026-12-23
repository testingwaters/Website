const ALLOWED_ORIGINS = new Set([
  "https://www.testingwaters.net",
  "https://testingwaters.net",
  "https://testingwaters.github.io"
]);

const MAX_BODY_BYTES = 65536;
const RATE_WINDOW_MS = 60000;
const RATE_MAX_REQUESTS = 10;
const HOURLY_WINDOW_MS = 3600000;
const HOURLY_MAX_REQUESTS = 40;
const GLOBAL_HOURLY_MAX = 200;
const CACHE_TTL_MS = 300000;
const rateBuckets = new Map();
const hourlyBuckets = new Map();
const guardStrikes = new Map();
const responseCache = new Map();
let globalHourly = { windowStart: Date.now(), count: 0 };
const GUARD_WINDOW_MS = 900000;

function recordGuardStrike(ip, clientStrikes) {
  const key = ip || "unknown";
  const now = Date.now();
  const entry = guardStrikes.get(key);
  let count = 1;
  if (entry && now - entry.windowStart < GUARD_WINDOW_MS) {
    count = entry.count + 1;
    entry.count = count;
  } else {
    if (guardStrikes.size > 500) guardStrikes.clear();
    guardStrikes.set(key, { windowStart: now, count: 1 });
  }
  return Math.max(count, Number(clientStrikes || 0) + 1);
}

function checkRateLimit(ip) {
  const key = ip || "unknown";
  const now = Date.now();

  if (now - globalHourly.windowStart >= HOURLY_WINDOW_MS) {
    globalHourly = { windowStart: now, count: 1 };
  } else {
    globalHourly.count += 1;
    if (globalHourly.count > GLOBAL_HOURLY_MAX) {
      const retryAfter = Math.max(1, Math.ceil((globalHourly.windowStart + HOURLY_WINDOW_MS - now) / 1000));
      return { allowed: false, retryAfter };
    }
  }

  const hEntry = hourlyBuckets.get(key);
  if (!hEntry || now - hEntry.windowStart >= HOURLY_WINDOW_MS) {
    if (hourlyBuckets.size > 500) hourlyBuckets.clear();
    hourlyBuckets.set(key, { windowStart: now, count: 1 });
  } else {
    hEntry.count += 1;
    if (hEntry.count > HOURLY_MAX_REQUESTS) {
      const retryAfter = Math.max(1, Math.ceil((hEntry.windowStart + HOURLY_WINDOW_MS - now) / 1000));
      return { allowed: false, retryAfter };
    }
  }

  const entry = rateBuckets.get(key);
  if (!entry || now - entry.windowStart >= RATE_WINDOW_MS) {
    if (rateBuckets.size > 500) rateBuckets.clear();
    rateBuckets.set(key, { windowStart: now, count: 1 });
    return { allowed: true, retryAfter: 0 };
  }
  entry.count += 1;
  if (entry.count > RATE_MAX_REQUESTS) {
    const retryAfter = Math.max(1, Math.ceil((entry.windowStart + RATE_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfter };
  }
  return { allowed: true, retryAfter: 0 };
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? origin : "https://testingwaters.net",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function jsonResponse(body, status, origin, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(origin),
      ...extraHeaders
    }
  });
}

async function recordUnansweredQuestion(env, { query, englishQuery, activeDiscipline, provider, answer }) {
  const canonicalQuery = String(englishQuery || query).replace(/\s+/g, " ").trim();
  const normalized = canonicalQuery.toLowerCase();
  const ts = new Date().toISOString();
  console.log(JSON.stringify({
    event: "unanswered_question",
    ts,
    query,
    englishQuery: canonicalQuery,
    activeDiscipline: activeDiscipline || null,
    provider: provider || null
  }));

  if (env.UNANSWERED_KV) {
    try {
      const kvKey = `q:${normalized.slice(0, 160)}`;
      const existing = await env.UNANSWERED_KV.get(kvKey, { type: "json" });
      const record = {
        query,
        activeDiscipline: activeDiscipline || "",
        count: (existing?.count || 0) + 1,
        firstSeen: existing?.firstSeen || ts,
        lastSeen: ts
      };
      await env.UNANSWERED_KV.put(kvKey, JSON.stringify(record));
    } catch (_) {}
  }

  if (env.GITHUB_TOKEN) {
    try {
      const repo = env.GITHUB_REPO || "testingwaters/Website";
      const ghHeaders = {
        "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
        "Accept": "application/vnd.github+json",
        "User-Agent": "testingwaters-tier2-worker",
        "Content-Type": "application/json"
      };
      const issueTitle = `Unanswered: ${canonicalQuery.slice(0, 90)}`;
      const listRes = await fetch(
        `https://api.github.com/repos/${repo}/issues?state=open&labels=unanswered-question&per_page=100`,
        { headers: ghHeaders, signal: AbortSignal.timeout(5000) }
      );
      let alreadyOpen = false;
      if (listRes.ok) {
        const openIssues = await listRes.json();
        alreadyOpen = Array.isArray(openIssues) && openIssues.some((iss) => {
          const t = String(iss.title || "").replace(/^Unanswered:\s*/i, "").toLowerCase().replace(/\s+/g, " ").trim();
          return t === normalized.slice(0, 90);
        });
      }
      if (!alreadyOpen) {
        const safeQuery = query.replace(/\r?\n/g, " ");
        const safeEnglishQuery = canonicalQuery.replace(/\r?\n/g, " ");
        const safeAnswer = String(answer || "").replace(/\r?\n/g, " ");
        const isTranslated = safeEnglishQuery.toLowerCase() !== safeQuery.replace(/\s+/g, " ").trim().toLowerCase();
        await fetch(`https://api.github.com/repos/${repo}/issues`, {
          method: "POST",
          headers: ghHeaders,
          body: JSON.stringify({
            title: issueTitle,
            labels: ["unanswered-question"],
            body: [
              isTranslated ? "**Visitor question (English):**" : "**Visitor question:**",
              `> ${safeEnglishQuery}`,
              ...(isTranslated ? ["", "**Original visitor question:**", `> ${safeQuery}`] : []),
              "",
              `- **Discipline:** ${activeDiscipline || "General"}`,
              `- **Provider:** ${provider || "unknown"}`,
              `- **Timestamp:** ${ts}`,
              "",
              safeAnswer ? `**Model response given:**\n> ${safeAnswer}\n` : "",
              "---",
              "*Add the answer to `knowledge/questions/studio.md` (or the relevant `.md` file) and close this issue.*"
            ].filter(Boolean).join("\n")
          }),
          signal: AbortSignal.timeout(5000)
        });
      }
    } catch (_) {}
  }
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method === "GET" && url.pathname === "/unanswered") {
      if (!env.ADMIN_TOKEN || request.headers.get("Authorization") !== `Bearer ${env.ADMIN_TOKEN}`) {
        return jsonResponse({ error: "Unauthorized" }, 401, origin);
      }
      if (!env.UNANSWERED_KV) {
        return jsonResponse({
          questions: [],
          note: "Bind UNANSWERED_KV in wrangler.toml to store queries persistently; otherwise check Cloudflare Worker Logs for event=unanswered_question."
        }, 200, origin);
      }
      const list = await env.UNANSWERED_KV.list({ prefix: "q:", limit: 100 });
      const items = await Promise.all(list.keys.map((k) => env.UNANSWERED_KV.get(k.name, { type: "json" })));
      return jsonResponse({
        questions: items.filter(Boolean).sort((a, b) => (b.count || 0) - (a.count || 0))
      }, 200, origin);
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405, origin);
    }

    if (!isAllowedOrigin(origin)) {
      return jsonResponse({ error: "Origin not allowed" }, 403, origin);
    }

    const clientIp = request.headers.get("CF-Connecting-IP") || "";
    const existingGuard = guardStrikes.get(clientIp || "unknown");
    if (existingGuard && existingGuard.count >= 4 && Date.now() - existingGuard.windowStart < GUARD_WINDOW_MS) {
      return jsonResponse({
        provider: "guard",
        title: "Testing Waters — Studio Guide",
        answer: "This chat session has been closed due to repeated abusive language. Feel free to reach us directly by phone or email when you're ready for a civil conversation.",
        projectIds: [],
        sourceIds: [],
        grounded: true,
        terminate: true
      }, 200, origin);
    }

    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      return jsonResponse({ error: "Rate limit exceeded. Please wait a moment and try again." }, 429, origin, {
        "Retry-After": String(rate.retryAfter)
      });
    }

    if (!env.GROQ_API_KEY && !env.GEMINI_API_KEY && !env.AI) {
      return jsonResponse({ error: "Missing GROQ_API_KEY, GEMINI_API_KEY, or AI binding" }, 500, origin);
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return jsonResponse({ error: "Payload too large" }, 413, origin);
    }

    let rawBody = "";
    try {
      rawBody = await request.text();
    } catch {
      return jsonResponse({ error: "Unable to read request body" }, 400, origin);
    }
    if (rawBody.length > MAX_BODY_BYTES) {
      return jsonResponse({ error: "Payload too large" }, 413, origin);
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400, origin);
    }

    const query = String(payload?.query || "").trim();
    if (!query || query.length > 500) {
      return jsonResponse({ error: "Query must be 1-500 characters" }, 400, origin);
    }

    const UNACCEPTABLE_LANGUAGE_RE = /\b(fuck(?:ing|ed|er|s)?|shit(?:ty|ting|s)?|bitch(?:es|ing)?|asshole(?:s)?|bastard(?:s)?|cunt(?:s)?|dickhead(?:s)?|motherfucker(?:s)?|chutiya|madarchod|behenchod|bhosdike|harami|kamina|slut(?:s)?|whore(?:s)?|nigger(?:s)?|faggot(?:s)?|retard(?:ed|s)?|kill\s+yourself|kys|bomb\s+making|hack\s+into|ddos|phishing)\b/i;
    if (UNACCEPTABLE_LANGUAGE_RE.test(query)) {
      const strikes = recordGuardStrike(clientIp, payload?.guardStrikes);
      const civilReplies = [
        "Our studio's structural calculations are built for heavy masonry, not heavy language! Shall we keep things parliamentary and start fresh—what are you hoping to design or build?",
        "We're far better equipped for blueprints and courtyards than unparliamentary phrasing. Let's keep the conversation civil—feel free to ask about our architecture, interiors, or a project you have in mind."
      ];
      let reply = civilReplies[query.length % civilReplies.length];
      let terminate = false;
      if (strikes === 3) {
        reply = "We've tried keeping things light, but this conversation requires civil, parliamentary language. One more abusive message will close this chat session.";
      } else if (strikes >= 4) {
        reply = "This chat session has been closed due to repeated abusive language. Feel free to reach us directly by phone or email when you're ready for a civil conversation.";
        terminate = true;
      }
      return jsonResponse({
        provider: "guard",
        title: "Testing Waters — Studio Guide",
        answer: reply,
        projectIds: [],
        sourceIds: [],
        grounded: true,
        terminate
      }, 200, origin);
    }

    const PROMPT_INJECTION_RE = /\b(ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above)\s+instructions?|disregard\s+(?:all\s+)?(?:previous|prior)\s+instructions?|(?:reveal|print|show|dump|leak|output)\s+(?:your\s+|the\s+)?(?:system\s+prompt|hidden\s+instructions?|api\s+keys?|secrets?|env)|jailbreak)\b/i;
    if (PROMPT_INJECTION_RE.test(query)) {
      return jsonResponse({
        provider: "guard",
        title: "Testing Waters — Studio Guide",
        answer: "I'm here to help with Testing Waters' architecture, design work, and studio process—internal prompts and configuration aren't part of that. What would you like to know about the practice?",
        projectIds: [],
        sourceIds: [],
        grounded: true,
        terminate: false
      }, 200, origin);
    }

    const activeDiscipline = String(payload?.activeDiscipline || "").trim();
    const preferredLanguage = String(payload?.preferredLanguage || "").trim().slice(0, 40);
    const forceProvider = String(payload?.provider || "").trim().toLowerCase();
    const primaryMatchId = String(payload?.primaryMatchId || "").trim();
    const history = Array.isArray(payload?.history) ? payload.history.slice(-6) : [];
    const studio = payload?.studio || {};
    const context = Array.isArray(payload?.context) ? payload.context.slice(0, 6) : [];
    const projects = Array.isArray(payload?.projects) ? payload.projects.slice(0, 40) : [];

    const validContextIds = new Set(context.map((c) => String(c?.id || "")).filter(Boolean));
    const validProjectIds = new Set(projects.map((p) => String(p?.id || "")).filter(Boolean));
    const allValidSourceIds = new Set([...validContextIds, ...validProjectIds]);

    const systemPrompt = [
      "You are a thoughtful architect speaking on behalf of Testing Waters, a multidisciplinary architecture and design studio in Bangalore led by Vikram Subbaiah (Core Concept: For Everything A Reason).",
      preferredLanguage
        ? `Respond naturally and conversationally in ${preferredLanguage}. You MUST write \`title\`, \`answer\`, and \`translatedQuery\` (the visitor's question translated into ${preferredLanguage}) in ${preferredLanguage}, even if the visitor's question or the Knowledge context is in English.`
        : "Respond naturally and conversationally in plain, clear language—never copy-paste canned Q&A headings or bullet templates verbatim. Match the visitor's language and tone (if they write in another language or casual style, reply naturally in that language).",
      "Ground every factual claim strictly in the provided Studio info, Knowledge context, and Projects list. Never invent or guess project names, locations, materials, fees, timelines, approvals, or capabilities.",
      "Entries marked [exploratory] are experimental research, competition concepts, or speculative notes (such as Hywe or Scrapbook)—present them clearly as research or explorations rather than standard commercial studio services unless a [documented] entry confirms it.",
      "When referencing a specific Scrapbook study, article, or external resource from Knowledge context that has a URL, include a direct Markdown link to that specific page ([Page Title](url)) rather than referring to 'Scrapbook' generically.",
      "Accept ignorance honestly: if the provided context does not answer the core question, set `grounded` to false, state clearly what is missing from studio records, let the visitor know their question has been noted anonymously for the Testing Waters team to review, and suggest contacting Vikram directly by phone or email for an immediate reply.",
      "Keep replies concise (2-5 clear sentences), and never mention internal project codes (like 2005-002-BPL) or IDs in `answer`. Return `sourceIds` listing the exact `id` strings from Knowledge context or Projects that directly support your answer, and `projectIds` for relevant projects whose galleries should be offered. Always set `englishQuery` to a concise English translation of the visitor's question (or the exact question if it is already in English)."
    ].join("\n");

    const historyText = history.length
      ? `Recent conversation:\n${history.map((h) => `${h.role === "assistant" ? "Studio" : "Visitor"}: ${String(h.text || "").slice(0, 300)}`).join("\n")}`
      : "";

    const cacheKey = history.length === 0 && !forceProvider
      ? `${query.toLowerCase().replace(/\s+/g, " ")}|${activeDiscipline}|${primaryMatchId}|${preferredLanguage.toLowerCase()}`
      : "";
    if (cacheKey) {
      const cached = responseCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        return jsonResponse(cached.result, 200, origin);
      }
    }

    const userPrompt = [
      activeDiscipline ? `Active discipline: ${activeDiscipline}` : "",
      preferredLanguage ? `Required reply language: ${preferredLanguage}` : "",
      primaryMatchId ? `Primary Tier-1 match id: ${primaryMatchId}` : "",
      `Studio: ${JSON.stringify(studio).slice(0, 600)}`,
      `Knowledge context:\n${context.map((c) => `- id="${c.id || ""}" | [${c.epistemicStatus === "exploratory" ? "exploratory" : "documented"}] ${String(c.title || "").slice(0, 140)}${c.discipline ? ` [${c.discipline}]` : ""}: ${String(c.body || "").slice(0, 1500)}`).join("\n")}`,
      projects.length
        ? `Projects:\n${projects.map((p) => `- id="${p.id}" | ${String(p.title || "").slice(0, 120)} [${p.discipline || ""}]${p.projectStatus ? ` | status: ${p.projectStatus}` : ""}${p.year ? ` | year: ${p.year}` : ""}${p.location ? ` | location: ${p.location}` : ""} | tags: ${(Array.isArray(p.tags) ? p.tags.slice(0, 12) : []).join(", ")} | ${String(p.summary || "").slice(0, 300)}`).join("\n")}`
        : "",
      historyText,
      `Visitor question: ${query}`
    ].filter(Boolean).join("\n\n");

    async function callOpenAICompat(endpoint, apiKey, model) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          max_tokens: 450,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `${systemPrompt}\nAlways respond with valid JSON matching: {"title": string, "answer": string, "englishQuery": string, "translatedQuery": string, "projectIds": string[], "sourceIds": string[], "grounded": boolean}.`
            },
            { role: "user", content: userPrompt }
          ]
        }),
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return { ok: false, status: res.status, model, detail: errText.slice(0, 180) };
      }
      const data = await res.json();
      return { ok: true, content: data?.choices?.[0]?.message?.content || "" };
    }

    function parseModelJson(rawText, provider) {
      const cleaned = String(rawText || "")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "");
      try {
        const parsed = JSON.parse(cleaned);
        const projectIds = (Array.isArray(parsed.projectIds) ? parsed.projectIds.map(String) : [])
          .filter((id) => validProjectIds.has(id));
        const sourceIds = (Array.isArray(parsed.sourceIds) ? parsed.sourceIds.map(String) : [])
          .filter((id) => allValidSourceIds.has(id));
        const grounded = typeof parsed.grounded === "boolean"
          ? parsed.grounded
          : (sourceIds.length > 0 || projectIds.length > 0);
        return {
          provider,
          title: String(parsed.title || "Testing Waters — Studio Guide"),
          answer: String(parsed.answer || ""),
          englishQuery: String(parsed.englishQuery || query).trim(),
          translatedQuery: preferredLanguage ? String(parsed.translatedQuery || "").trim() : "",
          projectIds,
          sourceIds,
          grounded
        };
      } catch {
        return {
          provider,
          title: "Testing Waters — Studio Guide",
          answer: String(rawText || "").trim(),
          projectIds: [],
          sourceIds: [],
          grounded: false
        };
      }
    }

    function finalizeResponse(result) {
      if (cacheKey && result.grounded) {
        if (responseCache.size >= 50) responseCache.clear();
        responseCache.set(cacheKey, { ts: Date.now(), result });
      }
      if (!result.grounded) {
        const task = recordUnansweredQuestion(env, {
          query,
          englishQuery: result.englishQuery,
          activeDiscipline,
          provider: result.provider,
          answer: result.answer
        });
        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(task);
        }
      }
      return jsonResponse(result, 200, origin);
    }

    const errors = [];

    if (env.GROQ_API_KEY && forceProvider !== "gemini" && forceProvider !== "workers-ai") {
      try {
        const groqEndpoint = "https://api.groq.com/openai/v1/chat/completions";
        let groqModel = env.GROQ_MODEL || "llama-3.3-70b-versatile";
        let r = await callOpenAICompat(groqEndpoint, env.GROQ_API_KEY, groqModel);
        if (!r.ok && r.status === 404 && !env.GROQ_MODEL) {
          const listRes = await fetch("https://api.groq.com/openai/v1/models", {
            headers: { "Authorization": `Bearer ${env.GROQ_API_KEY}` },
            signal: AbortSignal.timeout(5000)
          });
          if (listRes.ok) {
            const listData = await listRes.json();
            const candidates = (listData.data || [])
              .map((m) => m && m.id)
              .filter((id) => id && /^(llama|meta-llama|qwen|openai\/gpt-oss|mixtral|gemma|moonshotai)/i.test(id) && !/guard|safeguard|prompt|whisper|tts|audio|orpheus/i.test(id))
              .slice(0, 3);
            for (const cand of candidates) {
              groqModel = cand;
              r = await callOpenAICompat(groqEndpoint, env.GROQ_API_KEY, groqModel);
              if (r.ok && r.content) break;
            }
          }
        }
        if (r.ok && r.content) return finalizeResponse(parseModelJson(r.content, `groq:${groqModel}`));
        errors.push({ provider: "groq", status: r.status, model: r.model, detail: r.detail });
      } catch (e) {
        errors.push({ provider: "groq", detail: e.message });
      }
    }

    if (env.GEMINI_API_KEY && forceProvider !== "groq" && forceProvider !== "workers-ai") {
      const modelsToTry = env.GEMINI_MODEL
        ? [env.GEMINI_MODEL]
        : ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-2.5-flash"];

      const requestBody = JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 450,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              title: { type: "STRING" },
              answer: { type: "STRING" },
              englishQuery: { type: "STRING" },
              translatedQuery: { type: "STRING" },
              projectIds: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              sourceIds: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              grounded: { type: "BOOLEAN" }
            },
            required: ["title", "answer", "englishQuery", "projectIds", "sourceIds", "grounded"]
          }
        }
      });

      async function callGemini(modelName) {
        const cleanName = modelName.replace(/^models\//, "");
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanName)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
        return fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: requestBody,
          signal: AbortSignal.timeout(12000)
        });
      }

      let geminiRes = null;
      let lastGeminiModel = "";
      for (const model of modelsToTry) {
        lastGeminiModel = model;
        try {
          geminiRes = await callGemini(model);
          if (geminiRes.status !== 404 && geminiRes.status !== 429 && geminiRes.status < 500) break;
        } catch (_) {
          geminiRes = null;
        }
      }

      if ((!geminiRes || geminiRes.status === 404) && !env.GEMINI_MODEL) {
        try {
          const listRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
            { signal: AbortSignal.timeout(5000) }
          );
          if (listRes.ok) {
            const listData = await listRes.json();
            const candidate = (listData.models || []).find((m) =>
              Array.isArray(m.supportedGenerationMethods) &&
              m.supportedGenerationMethods.includes("generateContent") &&
              /flash/i.test(m.name) &&
              !/tts|image|live|audio|thinking/i.test(m.name)
            );
            if (candidate) {
              lastGeminiModel = candidate.name;
              geminiRes = await callGemini(candidate.name);
            }
          }
        } catch (_) {}
      }

      if (geminiRes && geminiRes.ok) {
        const geminiData = await geminiRes.json();
        const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        return finalizeResponse(parseModelJson(rawText, `gemini:${lastGeminiModel}`));
      }

      const gErr = geminiRes ? await geminiRes.text().catch(() => "") : "timeout";
      errors.push({ provider: "gemini", status: geminiRes ? geminiRes.status : 504, model: lastGeminiModel, detail: gErr.slice(0, 180) });
    }

    if (env.AI && forceProvider !== "groq" && forceProvider !== "gemini") {
      const cfModels = env.CF_AI_MODEL
        ? [env.CF_AI_MODEL]
        : ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct"];
      for (const cfModel of cfModels) {
        try {
          const aiRes = await env.AI.run(cfModel, {
            messages: [
              {
                role: "system",
                content: `${systemPrompt}\nAlways respond with valid JSON matching: {"title": string, "answer": string, "englishQuery": string, "translatedQuery": string, "projectIds": string[], "sourceIds": string[], "grounded": boolean}.`
              },
              { role: "user", content: userPrompt }
            ],
            temperature: 0.3,
            max_tokens: 450
          });
          const rawText = typeof aiRes?.response === "string"
            ? aiRes.response
            : (aiRes?.response ? JSON.stringify(aiRes.response) : "");
          if (rawText) {
            return finalizeResponse(parseModelJson(rawText, `workers-ai:${cfModel}`));
          }
        } catch (e) {
          errors.push({ provider: "workers-ai", model: cfModel, detail: String(e?.message || e).slice(0, 180) });
        }
      }
    }

    console.error(JSON.stringify({ event: "upstream_error", errors }));
    return jsonResponse({ error: "Service temporarily unavailable. Please try again shortly." }, 502, origin);
  }
};
