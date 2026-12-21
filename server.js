
const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json({ limit: "20kb" }));

// Backend health check
app.get("/", (req, res) => {
  res.json({
    app: "Glovexa AI Backend",
    status: "online",
    ai: "ready"
  });
});

// AI chat endpoint
app.post("/api/chat", async (req, res) => {
  try {
    const message = req.body?.message;

    if (!message || typeof message !== "string" || !message.trim()) {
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
      return res.status(500).json({
        error: "AI service is not configured."
      });
    }

    const model = process.env.OPENAI_MODEL || "gpt-6.3-astra";

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: model,
          instructions:
            "You are Glovexa AI, the intelligent assistant inside the Glovexa social app. Be friendly, helpful, accurate and clear. Help users with questions, creativity, learning and technology.",
          input: message
        }),
        signal: AbortSignal.timeout(60000)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenAI API error:", response.status, data.error?.code || "unknown");

      return res.status(502).json({
        error: "Glovexa AI could not answer. Please try again."
      });
    }

    // Extract text from the raw Responses API output
    const reply = (data.output || [])
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n");

    if (!reply) {
      return res.status(502).json({
        error: "No AI response was generated. Please try again."
      });
    }

    return res.json({
      app: "Glovexa AI",
      success: true,
      reply: reply
    });

  } catch (error) {
    console.error("Server error:", error.message);

    return res.status(500).json({
      error: "Something went wrong. Please try again."
    });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Glovexa AI running on port ${PORT}`);
});
