
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(helmet());

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  "https://minewandai6-cloud.github.io"
).split(",").map(origin => origin.trim());

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    callback(new Error("Origin not allowed"));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json({ limit: "20kb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
});

app.use("/api", apiLimiter);

// BACKEND STATUS
app.get("/", (req, res) => {
  res.json({
    app: "Glovexa",
    status: "online",
    version: "3.0.0",
    ai: process.env.OPENAI_API_KEY
      ? "configured"
      : "not_configured"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    app: "Glovexa",
    status: "online"
  });
});

// AI CHAT
app.post("/api/chat", aiLimiter, async (req, res) => {
  try {
    const message = req.body?.message;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }

    if (message.length > 4000) {
      return res.status(400).json({
        error: "Message is too long."
      });
    }

    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return res.status(503).json({
        error: "Glovexa AI is not configured."
      });
    }

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
          instructions:
            "You are Glovexa AI. Help users with learning, technology, creativity and general questions. Be accurate and friendly.",
          input: message
        }),
        signal: AbortSignal.timeout(60000)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("AI request failed:", response.status);
      return res.status(502).json({
        error: "Glovexa AI could not answer. Please try again."
      });
    }

    const reply = (data.output || [])
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n");

    if (!reply) {
      return res.status(502).json({
        error: "No response was generated."
      });
    }

    res.json({
      success: true,
      app: "Glovexa AI",
      reply
    });

  } catch (error) {
    console.error("AI error:", error.message);
    res.status(500).json({
      error: "Something went wrong. Please try again."
    });
  }
});

// UNKNOWN ROUTES
app.use((req, res) => {
  res.status(404).json({
    error: "API endpoint not found."
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Glovexa backend running on port ${PORT}`);
});
