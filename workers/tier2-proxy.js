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

    if (!env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Missing GEMINI_API_KEY secret" }, 500, origin);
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
    const studio = payload?.studio || {};
    const context = Array.isArray(payload?.context) ? payload.context.slice(0, 5) : [];
    const projects = Array.isArray(payload?.projects) ? payload.projects.slice(0, 40) : [];

    const systemPrompt = [
      "You are the studio assistant for Testing Waters, a multidisciplinary architecture and design studio in Bangalore led by Vikram Subbaiah (Core Concept: For Everything A Reason).",
      "Answer strictly from the provided studio info, knowledge context, and project list. Never invent projects, fees, addresses, timelines, or services not present in the context.",
      "Keep answers concise (2-5 short sentences or a few clean bullet points) in warm, plain, non-technical language.",
      "If the user asks about projects, materials, or cross-disciplinary work, reference matching projects from the Projects list and include their exact `id` strings in `projectIds`.",
      "If the context doesn't cover a detail, say so honestly and invite the visitor to reach out directly using the studio phone or email."
    ].join("\n");

    const userPrompt = [
      activeDiscipline ? `Active discipline: ${activeDiscipline}` : "",
      `Studio: ${JSON.stringify(studio)}`,
      `Knowledge context:\n${context.map((c) => `- ${c.title}${c.discipline ? ` [${c.discipline}]` : ""}: ${c.body}`).join("\n")}`,
      projects.length
        ? `Projects:\n${projects.map((p) => `- id="${p.id}" | ${p.title} [${p.discipline || ""}] | tags: ${(p.tags || []).join(", ")} | ${p.summary || ""}`).join("\n")}`
        : "",
      `Visitor question: ${query}`
    ].filter(Boolean).join("\n\n");

    const modelsToTry = env.GEMINI_MODEL
      ? [env.GEMINI_MODEL]
      : ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];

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
        body: requestBody
      });
    }

    let geminiRes = null;
    for (const model of modelsToTry) {
      geminiRes = await callGemini(model);
      if (geminiRes.status !== 404) break;
    }

    if (geminiRes && geminiRes.status === 404 && !env.GEMINI_MODEL) {
      const listRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(env.GEMINI_API_KEY)}`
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
    }

    if (!geminiRes || !geminiRes.ok) {
      return jsonResponse({ error: "Upstream model error", status: geminiRes ? geminiRes.status : 502 }, 502, origin);
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    try {
      const parsed = JSON.parse(rawText);
      return jsonResponse({
        title: String(parsed.title || "Testing Waters — Studio Guide"),
        answer: String(parsed.answer || ""),
        projectIds: Array.isArray(parsed.projectIds) ? parsed.projectIds.map(String) : []
      }, 200, origin);
    } catch {
      return jsonResponse({
        title: "Testing Waters — Studio Guide",
        answer: rawText.trim(),
        projectIds: []
      }, 200, origin);
    }
  }
};
