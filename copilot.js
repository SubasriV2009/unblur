// Vercel serverless function. The Groq key lives in the GROQ_API_KEY environment variable, never in the page.
const MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

module.exports = async (req, res) => {
  const key = process.env.GROQ_API_KEY;
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(key ? 200 : 404).json({ ok: !!key });
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!key) return res.status(500).json({ error: "Server key not set" });

  // Only accept calls from this site
  const origin = req.headers.origin;
  if (origin && req.headers.host && new URL(origin).host !== req.headers.host)
    return res.status(403).json({ error: "Forbidden" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const msgs = body && Array.isArray(body.messages) ? body.messages : null;
  if (!msgs || !msgs.length || msgs.length > 16) return res.status(400).json({ error: "Bad request" });
  const clean = msgs.map(m => ({
    role: ["system", "user", "assistant"].includes(m.role) ? m.role : "user",
    content: String(m.content || "").slice(0, 8000)
  }));

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({
        model: MODEL, messages: clean, temperature: 0.2, max_tokens: 1000,
        ...(body.json ? { response_format: { type: "json_object" } } : {})
      })
    });
    if (!r.ok) return res.status(r.status === 429 ? 429 : 502).json({ error: "Upstream error" });
    const j = await r.json();
    return res.status(200).json({ content: j.choices[0].message.content });
  } catch (e) {
    return res.status(502).json({ error: "Upstream error" });
  }
};
