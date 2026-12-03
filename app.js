// Public website starter. Configure Supabase in this file after creating your project.
const SUPABASE_URL = ""; // Example: https://YOUR_PROJECT.supabase.co
const SUPABASE_ANON_KEY = ""; // Public anon key only. Never put a service_role key here.
const BUCKET = "beitolabbas-media";

const menuBtn = document.getElementById("menuBtn");
const navLinks = document.getElementById("navLinks");
menuBtn?.addEventListener("click", () => navLinks.classList.toggle("open"));
navLinks?.querySelectorAll("a").forEach(a => a.addEventListener("click", () => navLinks.classList.remove("open")));

const statusEl = document.getElementById("connectionStatus");
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let db = null;

async function start() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !window.supabase) return;
  db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  statusEl.textContent = "در حال بررسی اتصال...";
  try {
    await Promise.all([loadAnnouncements(), loadAudio(), loadGallery()]);
    statusEl.textContent = "اتصال به پایگاه داده برقرار است؛ ورود مدیر از نسخه بعدی فعال می‌شود.";
  } catch (e) {
    console.error(e);
    statusEl.textContent = "اتصال برقرار نشد؛ تنظیمات Supabase را بررسی کنید.";
  }
}
async function publicItems(kind) {
  const {data,error} = await db.from("content").select("*").eq("kind",kind).eq("published",true).order("created_at",{ascending:false});
  if(error) throw error;
  return data || [];
}
async function loadAnnouncements() {
  const items = await publicItems("announcement");
  if(!items.length) return;
  document.getElementById("announcementList").innerHTML = items.map(item => `
    <article class="announcement">
      <div class="announce-label">${escapeHTML(item.category || "اطلاعیه")}</div>
      <div class="announce-date">${new Date(item.created_at).toLocaleDateString("fa-IR")}</div>
      <h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.body || "")}</p>
      ${item.file_path ? `<a class="text-link" href="${fileUrl(item.file_path)}" target="_blank" rel="noopener">مشاهده فایل پیوست ←</a>` : ""}
    </article>`).join("");
}
async function loadAudio() {
  const items = await publicItems("audio");
  if(!items.length) return;
  document.getElementById("audioList").innerHTML = items.map(item => `
    <article class="audio-empty"><div class="audio-symbol">♫</div><div style="flex:1;min-width:180px"><b>${escapeHTML(item.title)}</b><p>${escapeHTML(item.body || "")}</p><audio controls preload="none" style="width:100%;margin-top:10px" src="${fileUrl(item.file_path)}"></audio></div><a class="demo-tag" href="${fileUrl(item.file_path)}" download>دانلود صوت</a></article>`).join("");
}
async function loadGallery() {
  const items = await publicItems("image");
  if(!items.length) return;
  document.getElementById("galleryList").innerHTML = items.map(item => `
    <a class="gallery-placeholder" href="${fileUrl(item.file_path)}" target="_blank" rel="noopener" style="overflow:hidden;padding:0">
      <img src="${fileUrl(item.file_path)}" alt="${escapeHTML(item.title)}" style="width:100%;height:100%;object-fit:cover">
    </a>`).join("");
}
function fileUrl(path) {
  return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
start();
