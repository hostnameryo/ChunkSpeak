import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALLOWED_VOICES = new Set(["Kore", "Puck", "Zephyr"]);
const MAX_CACHE_ITEMS = 500;

const ttsCache = new Map<string, Buffer>();

const geminiApiKey = process.env.GEMINI_API_KEY;
const ttsAi = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  : null;

function setCacheEntry(key: string, value: Buffer) {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  } else if (ttsCache.size >= MAX_CACHE_ITEMS) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) {
      ttsCache.delete(oldestKey);
    }
  }
  ttsCache.set(key, value);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "64kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      ttsConfigured: Boolean(ttsAi),
    });
  });

  app.post("/api/tts", async (req, res) => {
    if (!ttsAi) {
      res.status(503).json({
        error: "TTS service is not configured on the server.",
        fallback: true,
      });
      return;
    }

    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const voice =
      typeof req.body?.voice === "string" && ALLOWED_VOICES.has(req.body.voice)
        ? req.body.voice
        : "Kore";
    const mode = req.body?.mode === "example" ? "example" : "chunk";

    if (!rawText || rawText.length > 260) {
      res.status(400).json({ error: "Invalid text length for TTS." });
      return;
    }

    const cacheKey = `${voice}:${mode}:${rawText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      setCacheEntry(cacheKey, cached);
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(cached);
      return;
    }

    try {
      const style =
        mode === "chunk"
          ? "Native General American English speaker. Pronounce this short spoken English chunk naturally with authentic American connected speech, linking, and rhythm, at a clear learner-friendly pace."
          : "Native General American English speaker. Speak this everyday conversational English sentence naturally with authentic American intonation and clear articulation.";

      const response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: rawText,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: voice,
              },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({
          error: "No audio data returned by TTS model.",
          fallback: true,
        });
        return;
      }

      const wavBuffer = Buffer.from(base64Audio, "base64");
      setCacheEntry(cacheKey, wavBuffer);

      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(wavBuffer);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to synthesize speech.";
      console.error("TTS generation error:", message);
      res.status(502).json({
        error: message,
        fallback: true,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
