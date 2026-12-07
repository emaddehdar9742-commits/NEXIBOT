const $ = (s) => document.querySelector(s);
const pages = { overview: "نمای کلی", assistant: "تنظیم دستیار", connections: "اتصال‌ها", conversations: "مکالمات" };

document.querySelectorAll(".nav").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll(".nav").forEach(x => x.classList.remove("active"));
  document.querySelectorAll(".page").forEach(x => x.classList.remove("show"));
  btn.classList.add("active");
  $("#" + btn.dataset.page).classList.add("show");
  $("#page-title").textContent = pages[btn.dataset.page];
  if (btn.dataset.page === "assistant") loadConfig();
  if (btn.dataset.page === "conversations") loadConversations();
}));

async function refreshStatus() {
  try {
    const s = await fetch("/api/status").then(r => r.json());
    $("#ai-state").textContent = s.aiConfigured ? "فعال" : "نیازمند تنظیم کلید";
    $("#tg-state").textContent = s.telegram;
    $("#tg-detail").textContent = "وضعیت: " + s.telegram;
  } catch { $("#ai-state").textContent = "سرور در دسترس نیست"; }
}
async function loadConfig() {
  const c = await fetch("/api/config").then(r => r.json());
  const f = $("#settings-form");
  Object.keys(c).forEach(k => { if (f.elements[k]) f.elements[k].value = c[k]; });
}
$("#settings-form").addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const r = await fetch("/api/config", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data) });
  $("#save-msg").textContent = r.ok ? "تنظیمات ذخیره شد." : "ذخیره انجام نشد.";
});
function addBubble(text, who) {
  const el = document.createElement("div"); el.className = "bubble " + who; el.textContent = text;
  $("#chat-log").appendChild(el); $("#chat-log").scrollTop = $("#chat-log").scrollHeight;
}
$("#chat-form").addEventListener("submit", async e => {
  e.preventDefault();
  const input = $("#chat-input"), message = input.value.trim();
  if (!message) return;
  addBubble(message, "user"); input.value = "";
  const pending = document.createElement("div"); pending.className = "bubble bot"; pending.textContent = "در حال فکر کردن…"; $("#chat-log").appendChild(pending);
  try {
    const r = await fetch("/api/chat", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({message}) });
    const data = await r.json(); pending.textContent = data.answer || data.error || "پاسخی دریافت نشد.";
  } catch { pending.textContent = "ارتباط با سرور برقرار نشد."; }
});
async function loadConversations() {
  const rows = await fetch("/api/conversations").then(r => r.json());
  const box = $("#convo-list");
  if (!rows.length) { box.textContent = "هنوز مکالمه‌ای ثبت نشده است."; return; }
  box.innerHTML = "";
  rows.forEach(row => {
    const div = document.createElement("div"); div.className = "convo-row";
    const a = document.createElement("span"); a.textContent = row.id;
    const b = document.createElement("span"); b.textContent = row.count + " پیام";
    div.append(a,b); box.appendChild(div);
  });
}
$("#refresh-convos").addEventListener("click", loadConversations);
refreshStatus();
setInterval(refreshStatus, 10000);