
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const admin = require("firebase-admin");

const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(helmet());

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 ||
        allowedOrigins.includes(origin)) {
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
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again later." }
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Please wait before sending another AI message." }
});

app.use("/api", apiLimiter);

let firebaseReady = false;

// Firebase Admin initialization
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const serviceAccount = JSON.parse(
      process.env.FIREBASE_SERVICE_ACCOUNT
    );

    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });

    firebaseReady = true;
    console.log("Firebase Admin connected.");
  } else if (process.env.FIREBASE_PROJECT_ID) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: process.env.FIREBASE_PROJECT_ID
    });

    firebaseReady = true;
    console.log("Firebase Admin initialized.");
  } else {
    console.log("Firebase Admin not configured yet.");
  }
} catch (error) {
  console.error("Firebase initialization failed:", error.message);
}

// Health check
app.get("/", (req, res) => {
  res.json({
    app: "Glovexa Backend",
    status: "online",
    ai: process.env.OPENAI_API_KEY ? "configured" : "not_configured",
    firebase: firebaseReady ? "configured" : "not_configured"
  });
});

// Detailed health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    app: "Glovexa",
    status: "online",
    services: {
      ai: Boolean(process.env.OPENAI_API_KEY),
      firebase: firebaseReady,
      cloudinary: Boolean(process.env.CLOUDINARY_CLOUD_NAME)
    }
  });
});

// Firebase authentication middleware
async function requireAuth(req, res, next) {
  try {
    if (!firebaseReady) {
      return res.status(503).json({
        error: "Authentication service is not configured."
      });
    }

    const header = req.headers.authorization || "";

    if (!header.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Authentication required."
      });
    }

    const token = header.substring(7);

    const decoded = await admin.auth().verifyIdToken(token);

    req.user = decoded;
    next();

  } catch (error) {
    return res.status(401).json({
      error: "Invalid or expired authentication token."
    });
  }
}

// Admin-only middleware
function requireAdmin(req, res, next) {
  if (!req.user || req.user.admin !== true) {
    return res.status(403).json({
      error: "Administrator access required."
    });
  }

  next();
}

// AI chat
app.post("/api/chat", aiLimiter, async (req, res) => {
  try {
    const message = req.body?.message;

    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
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

    const model =
      process.env.OPENAI_MODEL || "gpt-6.3-astra";

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          instructions:
            "You are Glovexa AI, the intelligent assistant inside Glovexa. Be friendly, helpful, accurate and clear. Help with learning, technology, creativity and general questions. Never claim to perform actions you have not performed.",
          input: message
        }),
        signal: AbortSignal.timeout(60000)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error(
        "OpenAI error:",
        response.status,
        data.error?.code || "unknown"
      );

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
        error: "No AI response was generated."
      });
    }

    return res.json({
      app: "Glovexa AI",
      success: true,
      reply
    });

  } catch (error) {
    console.error("AI error:", error.message);

    return res.status(500).json({
      error: "Something went wrong. Please try again."
    });
  }
});

// Protected account test
app.get("/api/me", requireAuth, (req, res) => {
  res.json({
    success: true,
    user: {
      uid: req.user.uid,
      email: req.user.email || null,
      emailVerified: req.user.email_verified || false
    }
  });
});

// Admin test
app.get(
  "/api/admin/check",
  requireAuth,
  requireAdmin,
  (req, res) => {
    res.json({
      success: true,
      message: "Glovexa administrator access verified."
    });
  }
);

// Unknown route
app.use((req, res) => {
  res.status(404).json({
    error: "API endpoint not found."
  });
});

// Error handler
app.use((error, req, res, next) => {
  console.error("Server error:", error.message);

  if (res.headersSent) {
    return next(error);
  }

  res.status(500).json({
    error: "Internal server error."
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Glovexa backend running on port ${PORT}`);
});
