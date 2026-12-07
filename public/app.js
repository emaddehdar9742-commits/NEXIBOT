const $ = s => document.querySelector(s);
const pages = { overview:"نمای کلی", businesses:"کسب‌وکارها", assistant:"تنظیم دستیار", connections:"اتصال‌ها", conversations:"مکالمات" };
let businesses = [], selectedBusiness = "default";
async function api(url, options={}) {
  const r = await fetch(url, { ...options, headers: { ...(options.body ? {"Content-Type":"application/json"} : {}), ...(options.headers||{}) } });
  const data = await r.json().catch(()=>({}));
  if (r.status === 401) { showLogin(); throw new Error("نیاز به ورود مجدد"); }
  if (!r.ok) throw new Error(data.error || `خطای سرور (${r.status})`);
  return data;
}
function showLogin(){ $("#login-screen").classList.remove("hidden"); $("#app-shell").classList.add("hidden"); }
function showApp(){ $("#login-screen").classList.add("hidden"); $("#app-shell").classList.remove("hidden"); }
async function boot(){
  const a = await api("/api/auth/status");
  if (!a.passwordConfigured) { showLogin(); $("#login-error").textContent="مدیر سیستم باید ابتدا ADMIN_PASSWORD را در Render تنظیم کند."; $("#login-password").disabled=true; $("#login-form button").disabled=true; return; }
  try { await loadAll(); showApp(); } catch { showLogin(); }
}
$("#login-form").addEventListener("submit", async e=>{ e.preventDefault(); $("#login-error").textContent=""; try { await api("/api/auth/login",{method:"POST",body:JSON.stringify({password:$("#login-password").value})}); $("#login-password").value=""; await loadAll(); showApp(); } catch(err){ $("#login-error").textContent=err.message; } });
$("#logout").addEventListener("click",async()=>{ await api("/api/auth/logout",{method:"POST"}); showLogin(); });
document.querySelectorAll(".nav").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll(".nav").forEach(x=>x.classList.remove("active"));document.querySelectorAll(".page").forEach(x=>x.classList.remove("show"));btn.classList.add("active");$("#"+btn.dataset.page).classList.add("show");$("#page-title").textContent=pages[btn.dataset.page];if(btn.dataset.page==="assistant")loadConfig();if(btn.dataset.page==="conversations")loadConversations();if(btn.dataset.page==="businesses")renderBusinesses();}));
function fillBusinessSelects(){ ["#chat-business","#settings-business"].forEach(sel=>{const el=$(sel);el.innerHTML="";businesses.forEach(b=>{const o=document.createElement("option");o.value=b.id;o.textContent=b.name;el.append(o);});el.value=selectedBusiness;}); }
async function loadAll(){ businesses=await api("/api/businesses"); if(!businesses.some(b=>b.id===selectedBusiness))selectedBusiness=businesses[0]?.id||"default";fillBusinessSelects();renderBusinesses();await refreshStatus();await loadConfig(); }
async function refreshStatus(){const s=await api("/api/status");$("#ai-state").textContent=s.aiConfigured?"تنظیم شده":"نیازمند تنظیم";$("#business-count").textContent=s.businessCount;$("#db-state").textContent=s.database;$("#tg-detail").textContent="وضعیت: "+s.telegram;}
function renderBusinesses(){const box=$("#business-list");box.innerHTML="";businesses.forEach(b=>{const row=document.createElement("div");row.className="business-row";const name=document.createElement("b");name.textContent=b.name;const meta=document.createElement("small");meta.textContent="دستیار: "+b.assistantName;const edit=document.createElement("button");edit.className="secondary";edit.textContent="مدیریت";edit.onclick=()=>{selectedBusiness=b.id;fillBusinessSelects();loadConfig();document.querySelector('[data-page="assistant"]').click();};row.append(name,meta,edit);box.append(row);});}
$("#business-form").addEventListener("submit",async e=>{e.preventDefault();const name=$("#new-business-name").value.trim();if(!name)return;try{const b=await api("/api/businesses",{method:"POST",body:JSON.stringify({name})});businesses.push(b);selectedBusiness=b.id;fillBusinessSelects();renderBusinesses();$("#new-business-name").value="";}catch(err){alert(err.message);}});
$("#settings-business").addEventListener("change",e=>{selectedBusiness=e.target.value;$("#chat-business").value=selectedBusiness;loadConfig();});
$("#chat-business").addEventListener("change",e=>{selectedBusiness=e.target.value;$("#settings-business").value=selectedBusiness;});
async function loadConfig(){if(!businesses.length)return;const c=await api(`/api/businesses/${encodeURIComponent(selectedBusiness)}`);const f=$("#settings-form");Object.keys(c).forEach(k=>{if(f.elements[k])f.elements[k].value=c[k];});}
$("#settings-form").addEventListener("submit",async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target).entries());try{await api(`/api/businesses/${encodeURIComponent(selectedBusiness)}`,{method:"PUT",body:JSON.stringify(data)});businesses=await api("/api/businesses");fillBusinessSelects();renderBusinesses();$("#save-msg").textContent="تنظیمات ذخیره شد.";}catch(err){$("#save-msg").textContent=err.message;}});
function addBubble(text,who){const el=document.createElement("div");el.className="bubble "+who;el.textContent=text;$("#chat-log").append(el);$("#chat-log").scrollTop=$("#chat-log").scrollHeight;}
$("#chat-form").addEventListener("submit",async e=>{e.preventDefault();const input=$("#chat-input"),message=input.value.trim();if(!message)return;addBubble(message,"user");input.value="";const pending=document.createElement("div");pending.className="bubble bot";pending.textContent="در حال دریافت پاسخ…";$("#chat-log").append(pending);try{const d=await api("/api/chat",{method:"POST",body:JSON.stringify({message,businessId:$("#chat-business").value})});pending.textContent=d.answer||"پاسخی دریافت نشد.";}catch(err){pending.textContent="خطا: "+err.message;}});
async function loadConversations(){const rows=await api("/api/conversations");const box=$("#convo-list");box.innerHTML="";if(!rows.length){box.textContent="هنوز مکالمه‌ای ثبت نشده است.";return;}rows.forEach(c=>{const row=document.createElement("div");row.className="convo-row";const id=document.createElement("span");id.textContent=c.id;const meta=document.createElement("small");meta.textContent=c.platform||"مکالمه";row.append(id,meta);box.append(row);});}
$("#refresh-convos").addEventListener("click",loadConversations);
boot().catch(e=>{showLogin();$("#login-error").textContent=e.message;});
