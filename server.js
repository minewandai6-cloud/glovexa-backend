
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(helmet());

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  "https://minewandai6-cloud.github.io"
)
  .split(",")
  .map(origin => origin.trim());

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
  limit: 100
});

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  message: {
    success: false,
    error: "Too many messages. Please wait."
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
    status: "online",
    ai: process.env.GEMINI_API_KEY ? "ready" : "not_configured"
  });
});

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
        error: "Message is too long."
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error("GEMINI_API_KEY is missing.");

      return res.status(503).json({
        success: false,
        error: "Gemini API key is not configured."
      });
    }

    const geminiResponse = await fetch(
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
              text: "You are Glovexa AI, the helpful AI assistant of Glovexa, a worldwide social networking app. Give friendly, accurate, clear and useful answers."
            }]
          },
          contents: [{
            role: "user",
            parts: [{
              text: prompt
            }]
          }],
          generationConfig: {
            maxOutputTokens: 2048
          }
        }),
        signal: AbortSignal.timeout(55000)
      }
    );

    const data = await geminiResponse.json();

    if (!geminiResponse.ok) {
      console.error(
        "Gemini API error:",
        geminiResponse.status,
        JSON.stringify(data)
      );

      return res.status(502).json({
        success: false,
        error: "Gemini could not answer. Please check the backend logs."
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      console.error("Gemini returned no answer:", JSON.stringify(data));

      return res.status(502).json({
        success: false,
        error: "Gemini returned an empty answer."
      });
    }

    return res.json({
      success: true,
      app: "Glovexa AI",
      reply: answer,
      answer: answer
    });

  } catch (error) {
    console.error("Glovexa AI error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Glovexa AI could not answer. Please try again."
    });
  }
}

app.post("/api/chat", chatLimiter, handleAI);
app.post("/api/assistant", chatLimiter, handleAI);

app.use((err, req, res, next) => {
  console.error("Server error:", err.message);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    success: false,
    error: "A server error occurred."
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("Glovexa AI backend running on port", PORT);
  console.log("Gemini model:", MODEL);
});
