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

    if (!env.GROQ_API_KEY && !env.GEMINI_API_KEY) {
      return jsonResponse({ error: "Missing GROQ_API_KEY or GEMINI_API_KEY secret" }, 500, origin);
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
    const forceProvider = String(payload?.provider || "").trim().toLowerCase();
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
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return { ok: false, status: res.status, model, detail: errText.slice(0, 180) };
      }
      const data = await res.json();
      return { ok: true, content: data?.choices?.[0]?.message?.content || "" };
    }

    function parseModelJson(rawText, provider) {
      try {
        const parsed = JSON.parse(rawText);
        return {
          provider,
          title: String(parsed.title || "Testing Waters — Studio Guide"),
          answer: String(parsed.answer || ""),
          projectIds: Array.isArray(parsed.projectIds) ? parsed.projectIds.map(String) : []
        };
      } catch {
        return {
          provider,
          title: "Testing Waters — Studio Guide",
          answer: String(rawText || "").trim(),
          projectIds: []
        };
      }
    }

    const errors = [];

    if (env.GEMINI_API_KEY && forceProvider !== "groq") {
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
        return jsonResponse(parseModelJson(rawText, `gemini:${lastGeminiModel}`), 200, origin);
      }

      const gErr = geminiRes ? await geminiRes.text().catch(() => "") : "timeout";
      errors.push({ provider: "gemini", status: geminiRes ? geminiRes.status : 504, model: lastGeminiModel, detail: gErr.slice(0, 180) });
    }

    if (env.GROQ_API_KEY) {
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
        if (r.ok && r.content) return jsonResponse(parseModelJson(r.content, `groq:${groqModel}`), 200, origin);
        errors.push({ provider: "groq", status: r.status, model: r.model, detail: r.detail });
      } catch (e) {
        errors.push({ provider: "groq", detail: e.message });
      }
    }

    return jsonResponse({ error: "Upstream model error", status: 502, errors }, 502, origin);
  }
};
