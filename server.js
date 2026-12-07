require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const { Telegraf } = require("telegraf");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const DATA_DIR = path.join(__dirname, "data");
const CONFIG_FILE = path.join(DATA_DIR, "config.json");
const HISTORY_FILE = path.join(DATA_DIR, "history.json");

fs.mkdirSync(DATA_DIR, { recursive: true });

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { return fallback; }
}
function writeJson(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2), "utf8");
}

const defaultConfig = {
  businessName: process.env.BUSINESS_NAME || "کسب‌وکار من",
  assistantName: process.env.ASSISTANT_NAME || "دستیار هوشمند",
  welcome: "سلام! خوش آمدید. چطور می‌توانم راهنمایی‌تان کنم؟",
  instructions: "با ادب، دقیق و دوستانه پاسخ بده. اگر پاسخ را نمی‌دانی، حدس نزن و بگو اپراتور انسانی پیگیری می‌کند.",
  knowledge: "اطلاعات کسب‌وکار، محصولات، خدمات، قیمت‌ها و ساعات کاری را اینجا وارد کنید.",
  language: "پاسخ را به زبان پیام مخاطب بده."
};
let config = { ...defaultConfig, ...readJson(CONFIG_FILE, {}) };
let history = readJson(HISTORY_FILE, {});
let telegramStatus = "غیرفعال";
let telegramBot = null;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function systemPrompt() {
  return [
    `نام کسب‌وکار: ${config.businessName}`,
    `نام دستیار: ${config.assistantName}`,
    config.instructions,
    config.language,
    "فقط بر اساس اطلاعات معتبر زیر درباره کسب‌وکار پاسخ بده. اگر اطلاعات کافی نیست، شفاف بگو و پیشنهاد بده اپراتور انسانی پاسخ دهد.",
    `اطلاعات کسب‌وکار:\n${config.knowledge}`
  ].join("\n\n");
}

async function generateAnswer(messages) {
  const apiKey = process.env.AI_API_KEY;
  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.AI_MODEL;

  if (!apiKey || !model) {
    return "حالت آزمایشی فعال است. برای پاسخ هوشمند واقعی، AI_API_KEY و AI_MODEL را در فایل .env تنظیم و برنامه را دوباره اجرا کنید.";
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: systemPrompt() }, ...messages],
      temperature: 0.5
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || `AI provider returned HTTP ${response.status}`;
    throw new Error(message);
  }
  return data?.choices?.[0]?.message?.content?.trim() || "متأسفم، فعلاً نتوانستم پاسخ مناسبی تولید کنم.";
}

function addMessage(key, role, content) {
  const items = history[key] || [];
  items.push({ role, content, at: new Date().toISOString() });
  history[key] = items.slice(-16);
  writeJson(HISTORY_FILE, history);
}

async function handleIncoming(platform, userId, text) {
  const key = `${platform}:${userId}`;
  const previous = (history[key] || []).map(({ role, content }) => ({ role, content }));
  const messages = [...previous, { role: "user", content: text }];
  const answer = await generateAnswer(messages);
  addMessage(key, "user", text);
  addMessage(key, "assistant", answer);
  return answer;
}

app.get("/api/status", (_req, res) => {
  res.json({
    ok: true,
    businessName: config.businessName,
    assistantName: config.assistantName,
    telegram: telegramStatus,
    aiConfigured: Boolean(process.env.AI_API_KEY && process.env.AI_MODEL)
  });
});

app.get("/api/config", (_req, res) => {
  res.json({
    businessName: config.businessName,
    assistantName: config.assistantName,
    welcome: config.welcome,
    instructions: config.instructions,
    knowledge: config.knowledge
  });
});

app.post("/api/config", (req, res) => {
  const allowed = ["businessName", "assistantName", "welcome", "instructions", "knowledge"];
  for (const field of allowed) {
    if (typeof req.body[field] === "string") config[field] = req.body[field].slice(0, 12000);
  }
  writeJson(CONFIG_FILE, config);
  res.json({ ok: true });
});

app.post("/api/chat", async (req, res) => {
  const text = String(req.body?.message || "").trim();
  if (!text) return res.status(400).json({ error: "پیام خالی است." });
  try {
    const answer = await handleIncoming("web", "local-demo", text);
    res.json({ answer });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.get("/api/conversations", (_req, res) => {
  const rows = Object.entries(history).map(([id, messages]) => ({
    id, count: messages.length, last: messages[messages.length - 1]?.at || null
  })).sort((a, b) => String(b.last).localeCompare(String(a.last)));
  res.json(rows);
});

async function startTelegram() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    telegramStatus = "توکن وارد نشده";
    return;
  }
  try {
    telegramBot = new Telegraf(token);
    telegramBot.start(async (ctx) => {
      await ctx.reply(config.welcome);
    });
    telegramBot.on("text", async (ctx) => {
      const incoming = ctx.message.text;
      if (incoming.startsWith("/")) return;
      try {
        await ctx.sendChatAction("typing");
        const answer = await handleIncoming("telegram", ctx.from.id, incoming);
        await ctx.reply(answer);
      } catch (error) {
        console.error("Telegram reply error:", error.message);
        await ctx.reply("فعلاً در پاسخگویی مشکلی پیش آمده است. لطفاً کمی بعد دوباره تلاش کنید.");
      }
    });
    await telegramBot.launch();
    telegramStatus = "متصل و در حال اجرا";
    console.log("Telegram bot is running.");
  } catch (error) {
    telegramStatus = "خطا در اتصال: " + error.message;
    console.error("Telegram startup error:", error.message);
  }
}

const server = app.listen(PORT, HOST, () => {
  console.log(`NEXIBOT is ready at http://${HOST}:${PORT}`);
  startTelegram();
});

function shutdown() {
  if (telegramBot) telegramBot.stop("SIGTERM");
  server.close(() => process.exit(0));
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
