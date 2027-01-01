
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

require("dotenv").config();

const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(helmet());

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  "https://minewandai6-cloud.github.io"
).split(",").map(origin => origin.trim());

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: "20kb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many messages. Please wait a minute."
  }
});

app.use("/api", apiLimiter);

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

app.get("/", (req, res) => {
  res.json({
    app: "Glovexa AI Backend",
    status: "online",
    ai: process.env.GEMINI_API_KEY ? "ready" : "not_configured"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    app: "Glovexa AI",
    status: "online",
    ai: process.env.GEMINI_API_KEY ? "ready" : "not_configured"
  });
});

// Glovexa AI
async function handleAI(req, res) {
  try {
    const prompt = String(
      req.body.message || req.body.prompt || ""
    ).trim();

    if (!prompt) {
      return res.status(400).json({
        success: false,
        error: "Please enter a message."
      });
    }

    if (prompt.length > 4000) {
      return res.status(400).json({
        success: false,
        error: "Your message is too long."
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error("GEMINI_API_KEY is missing.");
      return res.status(503).json({
        success: false,
        error: "Glovexa AI is not configured."
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "You are Glovexa AI, a helpful, friendly assistant inside the Glovexa worldwide social app. Give clear, accurate and useful answers."
            }]
          },
          contents: [{
            role: "user",
            parts: [{ text: prompt }]
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        }),
        signal: AbortSignal.timeout(55000)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error(
        "Gemini API error:",
        response.status,
        JSON.stringify(data)
      );

      return res.status(502).json({
        success: false,
        error: "Gemini could not answer. Check the backend logs."
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      console.error("Gemini returned no text:", JSON.stringify(data));

      return res.status(502).json({
        success: false,
        error: "Gemini returned an empty answer. Please try again."
      });
    }

    console.log("Gemini answered successfully.");

    return res.json({
      success: true,
      app: "Glovexa AI",
      reply: answer,
      answer: answer
    });

  } catch (error) {
    console.error("Glovexa AI server error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Glovexa AI could not answer. Please try again."
    });
  }
}

// Current website endpoint
app.post("/api/chat", chatLimiter, handleAI);

// Backwards-compatible endpoint
app.post("/api/assistant", chatLimiter, handleAI);

app.listen(process.env.PORT || 3000, () => {
  console.log("Glovexa AI backend is running.");
});
