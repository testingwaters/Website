# Tier 2 LLM Proxy (Cloudflare Worker)

This Worker lets the static GitHub Pages site (`www.testingwaters.net`) answer cross-referenced and open-ended questions using the Gemini API without exposing your API key in client-side code.

## Setup (Dashboard — no CLI needed)

1. **Get a Gemini API key:** Create one at [Google AI Studio](https://aistudio.google.com/apikey).
2. **Create a Worker in Cloudflare:**
   - Open the Cloudflare Dashboard → **Workers & Pages** → **Create** → **Start with Hello World!**
   - Name it `testingwaters-tier2` and click **Deploy**.
   - Click **Edit code**, replace the contents with `workers/tier2-proxy.js`, and click **Deploy**.
3. **Add your API key secret:**
   - In the Worker's **Settings → Variables and Secrets**, click **Add** → **Secret**.
   - Name: `GEMINI_API_KEY`, Value: your Google AI Studio key → **Save**.
4. **Connect to the website:**
   - Copy your Worker URL (e.g. `https://testingwaters-tier2.<your-subdomain>.workers.dev`).
   - Paste it into `<meta name="tw-tier2-endpoint" content="https://testingwaters-tier2.<your-subdomain>.workers.dev">` in `index.html`, then commit and sync.
