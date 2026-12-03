(() => {
  const URL = window.BEITOLABBAS_SUPABASE_URL || "";
  const KEY = window.BEITOLABBAS_SUPABASE_ANON_KEY || "";
  const BUCKET = "beitolabbas-media";
  const $ = id => document.getElementById(id);
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let db = null, currentUser = null;

  function message(id, text, error=false) {
    const el=$(id); el.textContent=text; el.classList.toggle("error", error);
  }
  function setup() {
    if (!URL || !KEY || URL.includes("YOUR_PROJECT_ID") || KEY.includes("YOUR_SUPABASE")) {
      message("loginMsg","ابتدا فایل config.js را با Project URL و کلید anon یا publishable پروژه خودتان تکمیل کنید.",true);
      $("loginBtn").disabled=true; return;
    }
    if (!window.supabase) { message("loginMsg","کتابخانه اتصال بارگذاری نشد. اینترنت و دسترسی به CDN را بررسی کنید.",true); return; }
    db=window.supabase.createClient(URL,KEY);
    $("loginBtn").addEventListener("click",login);
    $("logoutBtn").addEventListener("click",logout);
    $("contentForm").addEventListener("submit",saveContent);
    $("refreshBtn").addEventListener("click",loadContent);
    $("cancelEdit").addEventListener("click",resetForm);
    db.auth.getSession().then(({data}) => { if(data.session) verifyAdmin(); });
  }
  async function login() {
    const email=$("email").value.trim(), password=$("password").value;
    if(!email || !password) return message("loginMsg","ایمیل و رمز عبور را وارد کنید.",true);
    $("loginBtn").disabled=true; message("loginMsg","در حال ورود...");
    const {error}=await db.auth.signInWithPassword({email,password});
    $("loginBtn").disabled=false;
    if(error) return message("loginMsg","ورود ناموفق بود: "+error.message,true);
    await verifyAdmin();
  }
  async function verifyAdmin() {
    const {data:{user},error:authError}=await db.auth.getUser();
    if(authError || !user) { message("loginMsg","نشست معتبر نیست؛ دوباره وارد شوید.",true); return; }
    const {data,error}=await db.from("admins").select("user_id").eq("user_id",user.id).maybeSingle();
    if(error || !data) {
      await db.auth.signOut();
      $("dashboard").classList.add("hidden"); $("loginCard").classList.remove("hidden");
      message("loginMsg","این حساب در فهرست مدیران مجاز نیست یا Policy جدول admins مشکل دارد.",true); return;
    }
    currentUser=user; $("loginCard").classList.add("hidden"); $("dashboard").classList.remove("hidden");
    $("whoami").textContent="واردشده با: "+user.email;
    await loadContent();
  }
  async function logout() {
    await db.auth.signOut(); currentUser=null; $("dashboard").classList.add("hidden"); $("loginCard").classList.remove("hidden");
    $("password").value=""; message("loginMsg","با موفقیت خارج شدید.");
  }
  async function saveContent(ev) {
    ev.preventDefault();
    if(!currentUser) return;
    const id=$("editId").value, file=$("mediaFile").files[0];
    $("saveBtn").disabled=true; message("formMsg","در حال ذخیره...");
    let file_path=$("oldPath").value || null;
    try {
      if(file) {
        const safeName=file.name.replace(/[^\w.\-]+/g,"_").slice(-100);
        const path=`${Date.now()}-${crypto.randomUUID()}-${safeName}`;
        const {error:uploadError}=await db.storage.from(BUCKET).upload(path,file,{upsert:false,contentType:file.type || undefined});
        if(uploadError) throw uploadError;
        file_path=path;
      }
      const record={
        kind:$("kind").value, title:$("title").value.trim(),
        category:$("category").value.trim() || null, body:$("body").value.trim() || null,
        file_path, published:$("published").checked
      };
      if(!record.title) throw new Error("عنوان را وارد کنید.");
      let result;
      if(id) result=await db.from("content").update(record).eq("id",id);
      else result=await db.from("content").insert(record);
      if(result.error) throw result.error;
      const old=$("oldPath").value;
      if(file && old && old!==file_path) await db.storage.from(BUCKET).remove([old]);
      message("formMsg",id?"محتوا ویرایش شد.":"محتوا با موفقیت ثبت شد.");
      resetForm(); await loadContent();
    } catch(err) {
      console.error(err); message("formMsg","ذخیره انجام نشد: "+(err.message || String(err)),true);
    } finally { $("saveBtn").disabled=false; }
  }
  function resetForm() {
    $("contentForm").reset(); $("editId").value=""; $("oldPath").value="";
    $("published").checked=true; $("formTitle").textContent="افزودن محتوای جدید";
    $("saveBtn").textContent="ذخیره محتوا"; $("cancelEdit").classList.add("hidden"); $("mediaFile").value="";
  }
  async function loadContent() {
    $("contentList").innerHTML='<p class="hint">در حال دریافت...</p>';
    const {data,error}=await db.from("content").select("*").order("created_at",{ascending:false});
    if(error) { $("contentList").textContent="خطا در دریافت فهرست: "+error.message; return; }
    if(!data.length) { $("contentList").innerHTML='<p class="hint">هنوز محتوایی ثبت نشده است.</p>'; return; }
    $("contentList").innerHTML=data.map(item=>`
      <div class="item-row">
        <div><b>${escapeHTML(item.title)}</b><small>${kindName(item.kind)} · ${new Date(item.created_at).toLocaleDateString("fa-IR")} · ${item.published?'<span class="tag">منتشرشده</span>':'<span class="tag">پیش‌نویس</span>'}</small></div>
        <div class="actions" style="margin:0"><button class="btn secondary" data-edit="${item.id}">ویرایش</button><button class="btn danger" data-delete="${item.id}">حذف</button></div>
      </div>`).join("");
    $("contentList").querySelectorAll("[data-edit]").forEach(btn=>btn.addEventListener("click",()=>editItem(data.find(x=>String(x.id)===btn.dataset.edit))));
    $("contentList").querySelectorAll("[data-delete]").forEach(btn=>btn.addEventListener("click",()=>deleteItem(data.find(x=>String(x.id)===btn.dataset.delete))));
  }
  function kindName(kind){return ({announcement:"اطلاعیه",audio:"صوت",image:"تصویر",video:"ویدئو"})[kind] || kind;}
  function editItem(item) {
    if(!item) return;
    $("editId").value=item.id; $("oldPath").value=item.file_path || "";
    $("kind").value=item.kind; $("title").value=item.title || ""; $("category").value=item.category || "";
    $("body").value=item.body || ""; $("published").checked=!!item.published;
    $("formTitle").textContent="ویرایش محتوا"; $("saveBtn").textContent="ثبت تغییرات";
    $("cancelEdit").classList.remove("hidden"); $("mediaFile").value="";
    window.scrollTo({top:0,behavior:"smooth"});
    message("formMsg","در صورت انتخاب فایل جدید، فایل قبلی پس از ذخیره جایگزین می‌شود. اگر فایلی انتخاب نکنید، فایل فعلی حفظ می‌شود.");
  }
  async function deleteItem(item) {
    if(!item || !confirm("این محتوا برای همیشه حذف شود؟")) return;
    const {error}=await db.from("content").delete().eq("id",item.id);
    if(error) return message("formMsg","حذف ناموفق بود: "+error.message,true);
    if(item.file_path) {
      const {error:storageError}=await db.storage.from(BUCKET).remove([item.file_path]);
      if(storageError) message("formMsg","محتوا حذف شد، اما فایل ذخیره‌سازی حذف نشد: "+storageError.message,true);
      else message("formMsg","محتوا و فایل پیوست حذف شدند.");
    } else message("formMsg","محتوا حذف شد.");
    await loadContent();
  }
  setup();
})();