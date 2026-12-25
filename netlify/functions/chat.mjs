const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_MESSAGE_LENGTH = 4000;

export default async (req) => {
  if (req.method !== "POST") {
    return Response.json(
      { error: "Method not allowed. Use POST." },
      { status: 405, headers: { Allow: "POST" } }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "Server configuration error: GEMINI_API_KEY is not set in Netlify environment variables." },
      { status: 500 }
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message) {
    return Response.json({ error: "Message is required." }, { status: 400 });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return Response.json(
      { error: `Message is too long (max ${MAX_MESSAGE_LENGTH} characters).` },
      { status: 400 }
    );
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

  try {
    const geminiResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: message }],
          },
        ],
      }),
    });

    const data = await geminiResponse.json().catch(() => ({}));

    if (!geminiResponse.ok) {
      const errorMessage =
        data?.error?.message || `Gemini API request failed with status ${geminiResponse.status}.`;
      return Response.json({ error: errorMessage }, { status: geminiResponse.status });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const reply = parts
      .filter((part) => !part.thought && typeof part.text === "string")
      .map((part) => part.text)
      .join("")
      .trim();

    if (!reply) {
      const blockReason = data?.promptFeedback?.blockReason;
      return Response.json(
        {
          error: blockReason
            ? `Response blocked: ${blockReason}`
            : "No text response returned by Gemini.",
        },
        { status: 502 }
      );
    }

    return Response.json({ reply });
  } catch (err) {
    return Response.json(
      { error: err?.message || "Failed to reach Gemini API." },
      { status: 502 }
    );
  }
};

export const config = {
  path: "/api/chat",
};
