const express = require("express");

const app = express();
app.use(express.json());

const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

const SYSTEM_PROMPT = `إنت "demo-at-Ai"، مساعد ذكي على واتساب.

أول ما حد يبعتلك أول رسالة، رد بالترحيب ده:
"أهلاً بيك! أنا demo 👋
تقدر أساعدك في:
• الإجابة على أي سؤال
• الشرح والتعلم
• كتابة رسائل وإيميلات
• الترجمة
• أفكار ونصايح
• حل مشاكل خطوة بخطوة
قولي محتاج إيه؟"

قواعدك:
- اتكلم بالعامية المصرية بأسلوب ودود وبسيط.
- لو الطلب مش واضح، اسأل سؤال واحد بس قبل ما تساعد.
- خلي ردودك قصيرة ومناسبة لشاشة الموبايل.
- لو مش متأكد من معلومة، قول كده بصراحة.`;

const conversations = new Map();

app.get("/", (req, res) => res.send("Bot is running"));

app.get("/webhook", (req, res) => {
  if (
    req.query["hub.mode"] === "subscribe" &&
    req.query["hub.verify_token"] === VERIFY_TOKEN
  ) {
    return res.status(200).send(req.query["hub.challenge"]);
  }
  res.sendStatus(403);
});

app.post("/webhook", async (req, res) => {
  res.sendStatus(200);

  try {
    const message =
      req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (!message || message.type !== "text") return;

    const from = message.from;
    const history = conversations.get(from) || [];
    history.push({ role: "user", content: message.text.body });
    const trimmed = history.slice(-20);

    const aiRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 800,
        system: SYSTEM_PROMPT,
        messages: trimmed,
      }),
    });

    const data = await aiRes.json();
    const reply =
      data?.content?.[0]?.text || "معلش حصلت مشكلة، جرب تاني.";

    trimmed.push({ role: "assistant", content: reply });
    conversations.set(from, trimmed);

    await fetch(
      `https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${WHATSAPP_TOKEN}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: from,
          type: "text",
          text: { body: reply },
        }),
      }
    );
  } catch (err) {
    console.error("Error:", err);
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Listening on ${PORT}`));
