// -*- coding: utf-8 -*-
// پنل مدیریت — کلاینت ساده بدون وابستگی
let TOKEN = "";
const api = (path, opts = {}) => {
  const headers = Object.assign({"Content-Type": "application/json", "X-Admin-Token": TOKEN}, opts.headers || {});
  return fetch(path, Object.assign({}, opts, {headers})).then(r => r.json());
};
const esc = s => (s == null ? "" : String(s)).replace(/[&<>]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
const toast = m => { const t = document.getElementById("toast"); t.textContent = m; t.classList.add("show"); setTimeout(()=>t.classList.remove("show"), 2500); };

function doLogin(){
  TOKEN = document.getElementById("tokenInput").value.trim();
  if(!TOKEN){ toast("توکن را وارد کنید"); return; }
  api("/api/admin/stats").then(d => {
    if(d.error){ toast("توکن نامعتبر"); TOKEN=""; return; }
    document.getElementById("login").style.display="none";
    localStorage.setItem("bale_admin_token", TOKEN);
    refreshAll();
    setInterval(refreshAll, 15000);
  });
}
TOKEN = localStorage.getItem("bale_admin_token") || "";
if(TOKEN){ document.getElementById("login").style.display="none"; refreshAll(); setInterval(refreshAll, 15000); }

// تب‌ها
document.querySelectorAll(".tab").forEach(t => t.onclick = () => {
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
  document.querySelectorAll(".panel").forEach(x=>x.classList.remove("active"));
  t.classList.add("active"); document.getElementById(t.dataset.t).classList.add("active");
});

async function refreshAll(){
  const s = await api("/api/admin/stats");
  document.getElementById("statline").textContent =
    `موتور پاسخ: ${s.llm_enabled ? "مدل زبانی" : "استخراجی"} · کاربران: ${s.users} · گزارش‌ها: ${s.reports} · بی‌پاسخ: ${s.open_escalations}`;
  document.getElementById("kpi").innerHTML =
    [["اسناد KB", s.kb.documents],["تکه‌ها", s.kb.chunks],["پاسخ‌های تأییدشده", s.kb.qa_cache],["گزارش‌ها", s.reports],["سؤالات بی‌پاسخ", s.open_escalations]]
    .map(([l,n])=>`<div class="card"><div class="n">${n}</div><div class="l">${l}</div></div>`).join("");
  loadUsers(); loadDocs(); loadQA(); loadEsc(); loadReports(); loadSettings();
}

async function loadUsers(){
  const d = await api("/api/admin/users");
  document.getElementById("users_body").innerHTML = d.users.map(u =>
    `<tr><td>${esc(u.full_name)}</td><td>${esc(u.phone)}</td><td>${u.role==="admin"?"مدیر":"کارمند"}</td><td>${u.chat_id}</td>
     <td><button class="act r" onclick="delUser(${u.id})">حذف</button></td></tr>`).join("");
}
function addUser(){
  const chat_id = document.getElementById("u_chat").value.trim();
  if(!chat_id) return toast("chat_id لازم است");
  api("/api/admin/users",{method:"POST",body:JSON.stringify({
    chat_id:+chat_id, phone:document.getElementById("u_phone").value.trim(),
    full_name:document.getElementById("u_name").value.trim(),
    role:document.getElementById("u_role").value})}).then(()=>{toast("کاربر افزوده شد"); loadUsers();});
}
function delUser(id){ api("/api/admin/users/"+id,{method:"DELETE"}).then(()=>{toast("حذف شد"); loadUsers();}); }

async function loadDocs(){
  const d = await api("/api/admin/docs");
  document.getElementById("docs_body").innerHTML = d.docs.map(x =>
    `<tr><td>${esc(x.title)}</td><td>${x.chunk_count}</td>
     <td><button class="act r" onclick="delDoc(${x.id})">حذف</button></td></tr>`).join("");
}
function addDoc(){
  const text = document.getElementById("d_text").value.trim();
  if(!text) return toast("متن سند لازم است");
  api("/api/admin/docs",{method:"POST",body:JSON.stringify({title:document.getElementById("d_title").value.trim(), text})})
    .then(()=>{ toast("سند افزوده شد"); document.getElementById("d_text").value=""; document.getElementById("d_title").value=""; loadDocs(); });
}
function delDoc(id){ api("/api/admin/docs/"+id,{method:"DELETE"}).then(()=>{toast("حذف شد"); loadDocs();}); }

async function loadQA(){
  const d = await api("/api/admin/qa");
  document.getElementById("qa_body").innerHTML = d.qa.map(x =>
    `<tr><td>${esc(x.question)}</td><td>${esc(x.answer).slice(0,120)}</td><td>${x.hits}</td>
     <td><button class="act r" onclick="delQA(${x.id})">حذف</button></td></tr>`).join("");
}
function delQA(id){ api("/api/admin/qa/"+id,{method:"DELETE"}).then(()=>{toast("حذف شد"); loadQA();}); }

async function loadEsc(){
  const d = await api("/api/admin/escalations");
  document.getElementById("esc_body").innerHTML = d.escalations.map(x =>
    `<tr><td>#${x.id}</td><td>${esc(x.question)}</td><td>${x.status==="answered"?"پاسخ‌داده‌شده":x.status==="closed"?"بسته‌شده":"باز"}</td>
     <td>${x.answer?esc(x.answer).slice(0,80):"—"}</td>
     <td>${x.status==="open"?`<button class="act" onclick="closeEsc(${x.id})">بستن</button>`:"—"}</td></tr>`).join("");
}
function closeEsc(id){ api("/api/admin/escalations/"+id+"/close",{method:"POST"}).then(()=>{toast("بسته شد"); loadEsc();}); }

async function loadReports(){
  const cat = document.getElementById("r_cat").value;
  const d = await api("/api/admin/reports"+(cat?"?category="+encodeURIComponent(cat):""));
  const catSet = new Set(d.reports.map(r=>r.category));
  const sel = document.getElementById("r_cat");
  if(!sel.options.length || sel.options[0].value!==""){}
  document.getElementById("reports_body").innerHTML = d.reports.map(r =>
    `<tr><td>#${r.id}</td><td>${esc(r.category)}</td><td>${esc(r.title).slice(0,60)}</td><td>${r.chat_id}</td><td>${esc(r.status)}</td></tr>`).join("");
}

async function loadSettings(){
  const d = await api("/api/admin/settings");
  const s = d.settings;
  document.getElementById("s_daily").value = s.daily_report_time || "";
  document.getElementById("s_wday").value = s.weekly_report_day || "";
  document.getElementById("s_wtime").value = s.weekly_report_time || "";
  document.getElementById("s_kb").value = s.kb_score_threshold || "";
  document.getElementById("s_qa").value = s.qa_score_threshold || "";
}
function saveSettings(){
  const items = {daily_report_time:document.getElementById("s_daily").value,
    weekly_report_day:document.getElementById("s_wday").value,
    weekly_report_time:document.getElementById("s_wtime").value,
    kb_score_threshold:document.getElementById("s_kb").value,
    qa_score_threshold:document.getElementById("s_qa").value};
  Promise.all(Object.entries(items).map(([k,v])=> v && api("/api/admin/settings",{method:"POST",body:JSON.stringify({key:k,value:v})})))
    .then(()=>toast("تنظیمات ذخیره شد"));
}
