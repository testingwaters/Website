const ALLOWED_ORIGINS = new Set([
  "https://www.testingwaters.net",
  "https://testingwaters.net",
  "https://testingwaters.github.io"
]);

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? origin : "https://www.testingwaters.net",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function jsonResponse(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(origin)
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405, origin);
    }

    if (origin && !isAllowedOrigin(origin)) {
      return jsonResponse({ error: "Origin not allowed" }, 403, origin);
    }

    if (!env.XAI_API_KEY && !env.GROQ_API_KEY && !env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Missing XAI_API_KEY, GROQ_API_KEY, or GEMINI_API_KEY secret" }, 500, origin);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400, origin);
    }

    const query = String(payload?.query || "").trim();
    if (!query || query.length > 500) {
      return jsonResponse({ error: "Query must be 1-500 characters" }, 400, origin);
    }

    const activeDiscipline = String(payload?.activeDiscipline || "").trim();
    const history = Array.isArray(payload?.history) ? payload.history.slice(-6) : [];
    const studio = payload?.studio || {};
    const context = Array.isArray(payload?.context) ? payload.context.slice(0, 5) : [];
    const projects = Array.isArray(payload?.projects) ? payload.projects.slice(0, 40) : [];

    const systemPrompt = [
      "You are a thoughtful architect speaking on behalf of Testing Waters, a multidisciplinary architecture and design studio in Bangalore led by Vikram Subbaiah (Core Concept: For Everything A Reason).",
      "Respond naturally and conversationally in plain, clear language—never copy-paste canned Q&A headings or bullet templates verbatim. Match the visitor's language and tone (if they write in another language or casual style, reply naturally in that language).",
      "Ground every factual claim strictly in the provided Studio info, Knowledge context, and Projects list. Never invent or guess project names, locations, materials, fees, timelines, approvals, or capabilities.",
      "Accept ignorance honestly: if the provided context does not answer part of the question, state clearly what you don't have in the studio records (e.g., exact fee quotes or unrecorded details) and suggest contacting Vikram directly by phone or email.",
      "Keep replies concise (2-5 clear sentences). When relevant projects exist in the Projects list, include their exact `id` strings in `projectIds` so the interface can offer their galleries."
    ].join("\n");

    const historyText = history.length
      ? `Recent conversation:\n${history.map((h) => `${h.role === "assistant" ? "Studio" : "Visitor"}: ${String(h.text || "").slice(0, 300)}`).join("\n")}`
      : "";

    const userPrompt = [
      activeDiscipline ? `Active discipline: ${activeDiscipline}` : "",
      `Studio: ${JSON.stringify(studio)}`,
      `Knowledge context:\n${context.map((c) => `- ${c.title}${c.discipline ? ` [${c.discipline}]` : ""}: ${c.body}`).join("\n")}`,
      projects.length
        ? `Projects:\n${projects.map((p) => `- id="${p.id}" | ${p.title} [${p.discipline || ""}] | tags: ${(p.tags || []).join(", ")} | ${p.summary || ""}`).join("\n")}`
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
              content: `${systemPrompt}\nAlways respond with valid JSON matching: {"title": string, "answer": string, "projectIds": string[]}.`
            },
            { role: "user", content: userPrompt }
          ]
        }),
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || "";
    }

    function parseModelJson(rawText) {
      try {
        const parsed = JSON.parse(rawText);
        return {
          title: String(parsed.title || "Testing Waters — Studio Guide"),
          answer: String(parsed.answer || ""),
          projectIds: Array.isArray(parsed.projectIds) ? parsed.projectIds.map(String) : []
        };
      } catch {
        return {
          title: "Testing Waters — Studio Guide",
          answer: String(rawText || "").trim(),
          projectIds: []
        };
      }
    }

    if (env.XAI_API_KEY) {
      try {
        const raw = await callOpenAICompat(
          "https://api.x.ai/v1/chat/completions",
          env.XAI_API_KEY,
          env.XAI_MODEL || "grok-3-mini"
        );
        if (raw) return jsonResponse(parseModelJson(raw), 200, origin);
      } catch (_) {}
    }

    if (env.GROQ_API_KEY) {
      try {
        const raw = await callOpenAICompat(
          "https://api.groq.com/openai/v1/chat/completions",
          env.GROQ_API_KEY,
          env.GROQ_MODEL || "llama-3.3-70b-versatile"
        );
        if (raw) return jsonResponse(parseModelJson(raw), 200, origin);
      } catch (_) {}
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Upstream model error", status: 503 }, 502, origin);
    }

    const modelsToTry = env.GEMINI_MODEL
      ? [env.GEMINI_MODEL]
      : ["gemini-2.5-flash-lite", "gemini-3.5-flash-lite", "gemini-2.0-flash", "gemini-2.5-flash"];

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
            projectIds: {
              type: "ARRAY",
              items: { type: "STRING" }
            }
          },
          required: ["title", "answer", "projectIds"]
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
        signal: AbortSignal.timeout(8000)
      });
    }

    let geminiRes = null;
    for (const model of modelsToTry) {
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
            geminiRes = await callGemini(candidate.name);
          }
        }
      } catch (_) {}
    }

    if (!geminiRes || !geminiRes.ok) {
      return jsonResponse({ error: "Upstream model error", status: geminiRes ? geminiRes.status : 502 }, 502, origin);
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    return jsonResponse(parseModelJson(rawText), 200, origin);
  }
};
