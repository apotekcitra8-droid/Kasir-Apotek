import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, "source-payloads", "manifest.json"), "utf8"));
let html = gunzipSync(Buffer.from(readFileSync(join(root, "source-payloads", "base-v1.html.gz.b64"), "utf8").trim(), "base64")).toString("utf8");
let applied = 0;
for (const item of manifest.versions.filter(v => v.kind === "patch").sort((a,b) => a.id-b.id)) {
  const patch = JSON.parse(readFileSync(join(root, item.payload_file), "utf8"));
  for (let i = 0; i < patch.length; i++) {
    const { o, n } = patch[i];
    const occurrences = html.split(o).length - 1;
    if (occurrences !== 1) {
      throw new Error(`${item.version} (row ${item.id}) patch #${i+1}: expected one match, found ${occurrences}; stopped without writing output.`);
    }
    html = html.replace(o, n);
    applied++;
  }
}

const autoBackupScript = `<script id="kasir-apotek-auto-daily-backup">
(() => {
  const projectUrl = "https://nsssjvlgqkhppuwvksda.supabase.co";
  const publishableKey = "sb_publishable_3tMpItBWliBc0CPQSw9m4A_J51r7q8d";
  const marker = "kasir-apotek-auto-backup-day";
  const tz = "Asia/Jakarta";
  const dateKey = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
    return p.year + "-" + p.month + "-" + p.day;
  };
  async function runBackup() {
    const today = dateKey();
    if (localStorage.getItem(marker) === today) return;
    let accessToken = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.endsWith("-auth-token")) continue;
      try {
        const value = JSON.parse(localStorage.getItem(key) || "{}");
        accessToken = value.access_token || value.currentSession?.access_token || null;
        if (accessToken) break;
      } catch (_) {}
    }
    if (!accessToken) return;
    const response = await fetch(projectUrl + "/functions/v1/backup-all-excel", {
      method: "POST",
      headers: {
        apikey: publishableKey,
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json"
      },
      body: "{}"
    });
    if (!response.ok) throw new Error("Backup harian gagal (HTTP " + response.status + ")");
    const blob = await response.blob();
    if (!blob.size || !blob.type.includes("spreadsheetml")) throw new Error("File backup tidak valid");
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "Backup-Kasir-Apotek-" + today + ".xlsx";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    localStorage.setItem(marker, today);
  }
  function scheduleMidnight() {
    const now = new Date();
    const next = new Date(now);
    next.setHours(24, 0, 5, 0);
    setTimeout(() => {
      runBackup().catch(error => console.warn("[Backup otomatis]", error));
      scheduleMidnight();
    }, Math.max(1000, next.getTime() - now.getTime()));
  }
  window.addEventListener("load", () => {
    setTimeout(() => runBackup().catch(error => console.warn("[Backup otomatis]", error)), 5000);
    scheduleMidnight();
  });
})();
</script>`;
if (!html.includes('id="kasir-apotek-auto-daily-backup"')) {
  if (!html.includes("</body>")) throw new Error("Penutup body tidak ditemukan; backup otomatis tidak disisipkan.");
  html = html.replace("</body>", autoBackupScript + "</body>");
}

const floatingGroupScript = `<script id="kasir-apotek-floating-feature-group">
(() => {
  if (window.__kasirFloatingFeatureGroup) return;
  window.__kasirFloatingFeatureGroup = true;
  const labels = [
    ["Mutasi Stok", /Mutasi\\s+Stok/i],
    ["Rencana Order per Kategori", /Rencana\\s+Order\\s+per\\s+Kategori/i],
    ["Rencana Order", /Rencana\\s+Order/i],
    ["Tanya Apoteker", /Tanya\\s+Apoteker/i]
  ];
  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.textContent = "☰ Fitur";
  launcher.setAttribute("aria-label", "Buka kelompok fitur");
  launcher.style.cssText = "position:fixed!important;right:16px!important;bottom:104px!important;z-index:2147483646!important;border:0!important;border-radius:24px!important;padding:13px 19px!important;background:#075f50!important;color:#fff!important;font-weight:700!important;font-size:15px!important;box-shadow:0 4px 14px #0005!important;cursor:pointer!important";
  const panel = document.createElement("div");
  panel.id = "kasir-apotek-floating-feature-panel";
  panel.style.cssText = "display:none;position:fixed!important;right:16px!important;bottom:160px!important;z-index:2147483646!important;max-width:min(90vw,320px)!important;max-height:65vh!important;overflow:auto!important;padding:12px!important;gap:9px!important;flex-direction:column!important;background:#fff!important;border:1px solid #dbe4e2!important;border-radius:16px!important;box-shadow:0 8px 28px #0004!important";
  const header = document.createElement("div");
  header.style.cssText = "display:flex!important;align-items:center!important;justify-content:space-between!important;gap:14px!important;font:700 15px Arial,sans-serif!important;color:#153b35!important";
  header.innerHTML = "<span>Menu Fitur</span>";
  const close = document.createElement("button");
  close.type = "button"; close.textContent = "×"; close.setAttribute("aria-label","Tutup kelompok fitur");
  close.style.cssText = "border:0!important;background:#eef2f1!important;border-radius:50%!important;width:32px!important;height:32px!important;font-size:22px!important;color:#243b36!important;cursor:pointer!important";
  close.addEventListener("click", () => { panel.style.setProperty("display","none","important"); });
  header.appendChild(close);
  panel.appendChild(header);
  const entries = new Map();
  function styleFeatureButton(button) {
    button.style.setProperty("position","static","important");
    button.style.setProperty("inset","auto","important");
    button.style.setProperty("display","block","important");
    button.style.setProperty("visibility","visible","important");
    button.style.setProperty("opacity","1","important");
    button.style.setProperty("pointer-events","auto","important");
    button.style.setProperty("width","100%","important");
    button.style.setProperty("max-width","100%","important");
    button.style.setProperty("margin","0","important");
    button.style.setProperty("box-sizing","border-box","important");
    button.style.setProperty("text-align","left","important");
    button.style.setProperty("white-space","normal","important");
    button.style.setProperty("box-shadow","none","important");
  }
  function collect() {
    const candidates = document.querySelectorAll("button,a,[role='button']");
    for (const node of candidates) {
      if (node === launcher || panel.contains(node) || node.dataset.kasirGrouped === "1") continue;
      const label = (node.innerText || node.textContent || "").replace(/\\s+/g," ").trim();
      if (!label) continue;
      const match = labels.find(([name, re]) => re.test(label));
      if (!match || entries.has(match[0])) continue;
      node.dataset.kasirGrouped = "1";
      styleFeatureButton(node);
      panel.appendChild(node);
      entries.set(match[0], node);
    }
  }
  launcher.addEventListener("click", () => {
    collect();
    panel.style.setProperty("display", panel.style.display === "flex" ? "none" : "flex", "important");
  });
  document.body.appendChild(launcher);
  document.body.appendChild(panel);
  collect();
  const observer = new MutationObserver(() => collect());
  observer.observe(document.body, {childList:true,subtree:true});
  setInterval(collect, 1200);
})();
</script>`;
if (!html.includes('id="kasir-apotek-floating-feature-group"')) {
  if (!html.includes("</body>")) throw new Error("Penutup body tidak ditemukan; kelompok tombol tidak disisipkan.");
  html = html.replace("</body>", floatingGroupScript + "</body>");
}

const tanyaAiScript = "<script id=\"kasir-apotek-tanya-ai\">\n(() => {\n  if (window.__kasirApotekTanyaAI) return;\n  window.__kasirApotekTanyaAI = true;\n  const projectUrl = \"https://nsssjvlgqkhppuwvksda.supabase.co\";\n  const publishableKey = \"sb_publishable_3tMpItBWliBc0CPQSw9m4A_J51r7q8d\";\n  const endpoint = projectUrl + \"/functions/v1/tanya-ai-openai-preview\";\n  const esc = v => String(v ?? \"\").replace(/[&<>\"']/g, c => ({\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\",\"'\":\"&#39;\"}[c]));\n  const fmt = v => Number(v ?? 0).toLocaleString(\"id-ID\");\n  const btn = document.createElement(\"button\");\n  btn.type = \"button\";\n  btn.textContent = \"💬 Tanya Apoteker\";\n  btn.style.cssText = \"position:fixed!important;top:146px!important;right:12px!important;z-index:2147483647!important;background:#126b58!important;color:#fff!important;border:0!important;border-radius:24px!important;padding:13px 17px!important;font-weight:700!important;font-size:14px!important;box-shadow:0 3px 12px #0006!important;cursor:pointer!important\";\n  const modal = document.createElement(\"div\");\n  modal.id = \"kasirTanyaAIModal\";\n  modal.style.cssText = \"display:none;position:fixed;inset:0;z-index:2147483646;background:#0009;padding:12px;box-sizing:border-box;overflow:auto\";\n  modal.innerHTML = '<section style=\"max-width:760px;max-height:94vh;overflow:auto;margin:2vh auto;background:#fff;color:#17202a;border-radius:14px;padding:16px;font:14px Arial,sans-serif\"><header style=\"display:flex;justify-content:space-between;align-items:center;gap:10px\"><b style=\"font-size:20px\">Tanya Apoteker – Kasir Apotek</b><button type=\"button\" id=\"ktClose\" style=\"padding:8px 12px\">Tutup ✕</button></header><p style=\"color:#475569;margin:8px 0 12px\">Tanyakan informasi obat atau cari produk dari katalog Kasir Apotek. Jawaban AI bukan diagnosis dan aturan pakai harus disesuaikan dengan label serta kondisi pasien.</p><label style=\"display:block;font-weight:700;margin:10px 0 5px\">Cari obat di katalog</label><input id=\"ktSearch\" type=\"search\" placeholder=\"Contoh: Paracetamol 500 mg\" style=\"width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px\"><div id=\"ktProducts\" style=\"margin:8px 0;max-height:180px;overflow:auto\"></div><div id=\"ktSelected\" style=\"padding:8px;background:#eff6ff;border-radius:8px;color:#1e3a8a\">Belum memilih produk. Anda tetap bisa bertanya secara umum.</div><label style=\"display:block;font-weight:700;margin:12px 0 5px\">Pertanyaan</label><textarea id=\"ktQuestion\" rows=\"3\" placeholder=\"Contoh: Apa kegunaan obat ini? Bagaimana membaca aturan 3×1?\" style=\"width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;resize:vertical\"></textarea><div style=\"display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px\"><button id=\"ktAsk\" type=\"button\" style=\"background:#126b58;color:white;border:0;border-radius:8px;padding:11px 16px;font-weight:700\">Kirim pertanyaan</button><button id=\"ktClear\" type=\"button\" style=\"padding:10px 14px\">Bersihkan</button></div><div id=\"ktStatus\" role=\"status\" style=\"margin:12px 0;padding:10px;background:#f1f5f9;border-radius:8px\">Memuat katalog produk...</div><div id=\"ktAnswer\" style=\"white-space:pre-wrap;line-height:1.55;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;min-height:48px\"></div><div id=\"ktSources\" style=\"margin-top:10px\"></div><p style=\"font-size:12px;color:#64748b;margin-top:10px\">Jika terjadi sesak napas, kejang, penurunan kesadaran, alergi berat, atau dugaan overdosis, segera cari pertolongan medis.</p></section>';\n  document.body.append(btn, modal);\n  const el = id => modal.querySelector(\"#\" + id);\n  const authToken = () => {\n    for (let i=0;i<localStorage.length;i++) {\n      const k=localStorage.key(i);\n      if (!k || !k.endsWith(\"-auth-token\")) continue;\n      try { const s=JSON.parse(localStorage.getItem(k)||\"{}\"); const t=s.access_token||s.currentSession?.access_token; if(t)return t; } catch(e) {}\n    }\n    return null;\n  };\n  let catalog = [], visible = [], selected = null, loaded = false;\n  async function readProducts(token) {\n    const all=[]; let offset=0;\n    while(true) {\n      const url=projectUrl+\"/rest/v1/docs?select=data&col=eq.products&limit=1000&offset=\"+offset;\n      const res=await fetch(url,{headers:{apikey:publishableKey,Authorization:\"Bearer \"+token,Accept:\"application/json\"}});\n      if(!res.ok) throw new Error(\"Gagal membaca katalog produk (\"+res.status+\").\");\n      const batch=await res.json();\n      if(!Array.isArray(batch)) throw new Error(\"Format katalog produk tidak sesuai.\");\n      all.push(...batch.map(x=>x.data||{}));\n      if(batch.length<1000) break;\n      offset+=batch.length;\n    }\n    return all.map(p=>({\n      id:String(p.id??\"\"),\n      name:String(p.name||p.nama||p.product_name||\"Tanpa nama\"),\n      stock:Number(p.stock??p.stok??0)||0,\n      unit:String(p.unit||p.satuan||\"-\"),\n      strength:String(p.strength||p.kekuatan||p.dosis||\"\"),\n      form:String(p.form||p.bentuk||\"\"),\n      category:String(p.category||p.kategori||\"\"),\n      code:String(p.code||p.kode||p.barcode||\"\")\n    }));\n  }\n  function renderProducts(query=\"\") {\n    const q=query.trim().toLocaleLowerCase(\"id-ID\");\n    visible=(q?catalog.filter(p=>(p.name+\" \"+p.code+\" \"+p.category+\" \"+p.strength+\" \"+p.form).toLocaleLowerCase(\"id-ID\").includes(q)):catalog).slice(0,30);\n    el(\"ktProducts\").innerHTML=visible.length?visible.map((p,i)=>'<button type=\"button\" data-kt-index=\"'+i+'\" style=\"display:block;width:100%;text-align:left;padding:9px;margin:4px 0;border:1px solid #dbe3eb;border-radius:8px;background:#fff;color:#17202a\"><b>'+esc(p.name)+'</b><br><span style=\"font-size:12px;color:#475569\">Stok: '+fmt(p.stock)+' '+esc(p.unit)+' · '+esc(p.category||\"Kategori tidak dicantumkan\")+'</span></button>').join(\"\"):'<div style=\"padding:8px;color:#64748b\">Tidak ditemukan di katalog. Coba kata kunci lain.</div>';\n  }\n  async function loadCatalog() {\n    const token=authToken();\n    if(!token) { el(\"ktStatus\").textContent=\"Silakan masuk ke aplikasi terlebih dahulu agar katalog Supabase dapat dibaca.\"; return; }\n    el(\"ktStatus\").textContent=\"Mengambil katalog produk dari Supabase...\";\n    try {\n      catalog=await readProducts(token); loaded=true; renderProducts(el(\"ktSearch\").value);\n      el(\"ktStatus\").textContent=\"Katalog terbaca: \"+catalog.length.toLocaleString(\"id-ID\")+\" produk. Stok ditampilkan sesuai data katalog saat ini.\";\n    } catch(e) { el(\"ktStatus\").textContent=e.message||\"Katalog belum dapat dimuat.\"; }\n  }\n  btn.addEventListener(\"click\",()=>{modal.style.display=\"block\";if(!loaded)loadCatalog();});\n  el(\"ktClose\").addEventListener(\"click\",()=>modal.style.display=\"none\");\n  el(\"ktSearch\").addEventListener(\"input\",e=>renderProducts(e.target.value));\n  el(\"ktProducts\").addEventListener(\"click\",e=>{\n    const b=e.target.closest(\"[data-kt-index]\"); if(!b)return;\n    selected=visible[Number(b.dataset.ktIndex)];\n    el(\"ktSelected\").textContent=\"Produk dipilih: \"+selected.name+\" | Stok: \"+fmt(selected.stock)+\" \"+selected.unit+(selected.strength?\" | \"+selected.strength:\"\");\n  });\n  el(\"ktClear\").addEventListener(\"click\",()=>{selected=null;el(\"ktQuestion\").value=\"\";el(\"ktAnswer\").textContent=\"\";el(\"ktSelected\").textContent=\"Belum memilih produk. Anda tetap bisa bertanya secara umum.\";el(\"ktStatus\").textContent=\"Pertanyaan dibersihkan.\";});\n  el(\"ktAsk\").addEventListener(\"click\",async()=>{\n    const message=el(\"ktQuestion\").value.trim(),token=authToken(),ask=el(\"ktAsk\");\n    if(!message){el(\"ktStatus\").textContent=\"Tulis pertanyaan terlebih dahulu.\";return;}\n    if(!token){el(\"ktStatus\").textContent=\"Silakan masuk ke aplikasi terlebih dahulu.\";return;}\n    ask.disabled=true;ask.textContent=\"Menyiapkan jawaban...\";\n    el(\"ktStatus\").textContent=\"Tanya Apoteker sedang memeriksa konteks katalog dan menyusun jawaban...\";\n    el(\"ktAnswer\").textContent=\"\";\n    try {\n      const context={\n        selectedProduct:selected,\n        catalog:catalog.slice(0,120),\n        productMatches:(()=>{const terms=message.toLocaleLowerCase(\"id-ID\").split(/[^a-z0-9]+/).filter(x=>x.length>2);return catalog.filter(p=>terms.some(t=>(p.name+\" \"+p.code+\" \"+p.category+\" \"+p.strength).toLocaleLowerCase(\"id-ID\").includes(t))).slice(0,40);})()\n      };\n      const res=await fetch(endpoint,{method:\"POST\",headers:{apikey:publishableKey,Authorization:\"Bearer \"+token,\"Content-Type\":\"application/json\"},body:JSON.stringify({message,context})});\n      const data=await res.json();\n      if(!res.ok)throw new Error(data.error||(data.details||\"Layanan AI tidak dapat menjawab (\"+res.status+\").\"));\n      el(\"ktAnswer\").textContent=data.answer||\"AI belum memberikan jawaban.\";\n      import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, "source-payloads", "manifest.json"), "utf8"));
let html = gunzipSync(Buffer.from(readFileSync(join(root, "source-payloads", "base-v1.html.gz.b64"), "utf8").trim(), "base64")).toString("utf8");
let applied = 0;
for (const item of manifest.versions.filter(v => v.kind === "patch").sort((a,b) => a.id-b.id)) {
  const patch = JSON.parse(readFileSync(join(root, item.payload_file), "utf8"));
  for (let i = 0; i < patch.length; i++) {
    const { o, n } = patch[i];
    const occurrences = html.split(o).length - 1;
    if (occurrences !== 1) {
      throw new Error(`${item.version} (row ${item.id}) patch #${i+1}: expected one match, found ${occurrences}; stopped without writing output.`);
    }
    html = html.replace(o, n);
    applied++;
  }
}

const autoBackupScript = `<script id="kasir-apotek-auto-daily-backup">
(() => {
  const projectUrl = "https://nsssjvlgqkhppuwvksda.supabase.co";
  const publishableKey = "sb_publishable_3tMpItBWliBc0CPQSw9m4A_J51r7q8d";
  const marker = "kasir-apotek-auto-backup-day";
  const tz = "Asia/Jakarta";
  const dateKey = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
    return p.year + "-" + p.month + "-" + p.day;
  };
  async function runBackup() {
    const today = dateKey();
    if (localStorage.getItem(marker) === today) return;
    let accessToken = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.endsWith("-auth-token")) continue;
      try {
        const value = JSON.parse(localStorage.getItem(key) || "{}");
        accessToken = value.access_token || value.currentSession?.access_token || null;
        if (accessToken) break;
      } catch (_) {}
    }
    if (!accessToken) return;
    const response = await fetch(projectUrl + "/functions/v1/backup-all-excel", {
      method: "POST",
      headers: {
        apikey: publishableKey,
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json"
      },
      body: "{}"
    });
    if (!response.ok) throw new Error("Backup harian gagal (HTTP " + response.status + ")");
    const blob = await response.blob();
    if (!blob.size || !blob.type.includes("spreadsheetml")) throw new Error("File backup tidak valid");
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = "Backup-Kasir-Apotek-" + today + ".xlsx";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    localStorage.setItem(marker, today);
  }
  function scheduleMidnight() {
    const now = new Date();
    const next = new Date(now);
    next.setHours(24, 0, 5, 0);
    setTimeout(() => {
      runBackup().catch(error => console.warn("[Backup otomatis]", error));
      scheduleMidnight();
    }, Math.max(1000, next.getTime() - now.getTime()));
  }
  window.addEventListener("load", () => {
    setTimeout(() => runBackup().catch(error => console.warn("[Backup otomatis]", error)), 5000);
    scheduleMidnight();
  });
})();
</script>`;
if (!html.includes('id="kasir-apotek-auto-daily-backup"')) {
  if (!html.includes("</body>")) throw new Error("Penutup body tidak ditemukan; backup otomatis tidak disisipkan.");
  html = html.replace("</body>", autoBackupScript + "</body>");
}

const floatingGroupScript = `<script id="kasir-apotek-floating-feature-group">
(() => {
  if (window.__kasirFloatingFeatureGroup) return;
  window.__kasirFloatingFeatureGroup = true;
  const labels = [
    ["Mutasi Stok", /Mutasi\\s+Stok/i],
    ["Rencana Order per Kategori", /Rencana\\s+Order\\s+per\\s+Kategori/i],
    ["Rencana Order", /Rencana\\s+Order/i],
    ["Tanya Apoteker", /Tanya\\s+Apoteker/i]
  ];
  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.textContent = "☰ Fitur";
  launcher.setAttribute("aria-label", "Buka kelompok fitur");
  launcher.style.cssText = "position:fixed!important;right:16px!important;bottom:104px!important;z-index:2147483646!important;border:0!important;border-radius:24px!important;padding:13px 19px!important;background:#075f50!important;color:#fff!important;font-weight:700!important;font-size:15px!important;box-shadow:0 4px 14px #0005!important;cursor:pointer!important";
  const panel = document.createElement("div");
  panel.id = "kasir-apotek-floating-feature-panel";
  panel.style.cssText = "display:none;position:fixed!important;right:16px!important;bottom:160px!important;z-index:2147483646!important;max-width:min(90vw,320px)!important;max-height:65vh!important;overflow:auto!important;padding:12px!important;gap:9px!important;flex-direction:column!important;background:#fff!important;border:1px solid #dbe4e2!important;border-radius:16px!important;box-shadow:0 8px 28px #0004!important";
  const header = document.createElement("div");
  header.style.cssText = "display:flex!important;align-items:center!important;justify-content:space-between!important;gap:14px!important;font:700 15px Arial,sans-serif!important;color:#153b35!important";
  header.innerHTML = "<span>Menu Fitur</span>";
  const close = document.createElement("button");
  close.type = "button"; close.textContent = "×"; close.setAttribute("aria-label","Tutup kelompok fitur");
  close.style.cssText = "border:0!important;background:#eef2f1!important;border-radius:50%!important;width:32px!important;height:32px!important;font-size:22px!important;color:#243b36!important;cursor:pointer!important";
  close.addEventListener("click", () => { panel.style.setProperty("display","none","important"); });
  header.appendChild(close);
  panel.appendChild(header);
  const entries = new Map();
  function styleFeatureButton(button) {
    button.style.setProperty("position","static","important");
    button.style.setProperty("inset","auto","important");
    button.style.setProperty("display","block","important");
    button.style.setProperty("visibility","visible","important");
    button.style.setProperty("opacity","1","important");
    button.style.setProperty("pointer-events","auto","important");
    button.style.setProperty("width","100%","important");
    button.style.setProperty("max-width","100%","important");
    button.style.setProperty("margin","0","important");
    button.style.setProperty("box-sizing","border-box","important");
    button.style.setProperty("text-align","left","important");
    button.style.setProperty("white-space","normal","important");
    button.style.setProperty("box-shadow","none","important");
  }
  function collect() {
    const candidates = document.querySelectorAll("button,a,[role='button']");
    for (const node of candidates) {
      if (node === launcher || panel.contains(node) || node.dataset.kasirGrouped === "1") continue;
      const label = (node.innerText || node.textContent || "").replace(/\\s+/g," ").trim();
      if (!label) continue;
      const match = labels.find(([name, re]) => re.test(label));
      if (!match || entries.has(match[0])) continue;
      node.dataset.kasirGrouped = "1";
      styleFeatureButton(node);
      panel.appendChild(node);
      entries.set(match[0], node);
    }
  }
  launcher.addEventListener("click", () => {
    collect();
    panel.style.setProperty("display", panel.style.display === "flex" ? "none" : "flex", "important");
  });
  document.body.appendChild(launcher);
  document.body.appendChild(panel);
  collect();
  const observer = new MutationObserver(() => collect());
  observer.observe(document.body, {childList:true,subtree:true});
  setInterval(collect, 1200);
})();
</script>`;
if (!html.includes('id="kasir-apotek-floating-feature-group"')) {
  if (!html.includes("</body>")) throw new Error("Penutup body tidak ditemukan; kelompok tombol tidak disisipkan.");
  html = html.replace("</body>", floatingGroupScript + "</body>");
}

const tanyaAiScript = "<script id=\"kasir-apotek-tanya-ai\">\n(() => {\n  if (window.__kasirApotekTanyaAI) return;\n  window.__kasirApotekTanyaAI = true;\n  const projectUrl = \"https://nsssjvlgqkhppuwvksda.supabase.co\";\n  const publishableKey = \"sb_publishable_3tMpItBWliBc0CPQSw9m4A_J51r7q8d\";\n  const endpoint = projectUrl + \"/functions/v1/tanya-ai-openai-preview\";\n  const esc = v => String(v ?? \"\").replace(/[&<>\"']/g, c => ({\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\",\"'\":\"&#39;\"}[c]));\n  const fmt = v => Number(v ?? 0).toLocaleString(\"id-ID\");\n  const btn = document.createElement(\"button\");\n  btn.type = \"button\";\n  btn.textContent = \"💬 Tanya Apoteker\";\n  btn.style.cssText = \"position:fixed!important;top:146px!important;right:12px!important;z-index:2147483647!important;background:#126b58!important;color:#fff!important;border:0!important;border-radius:24px!important;padding:13px 17px!important;font-weight:700!important;font-size:14px!important;box-shadow:0 3px 12px #0006!important;cursor:pointer!important\";\n  const modal = document.createElement(\"div\");\n  modal.id = \"kasirTanyaAIModal\";\n  modal.style.cssText = \"display:none;position:fixed;inset:0;z-index:2147483646;background:#0009;padding:12px;box-sizing:border-box;overflow:auto\";\n  modal.innerHTML = '<section style=\"max-width:760px;max-height:94vh;overflow:auto;margin:2vh auto;background:#fff;color:#17202a;border-radius:14px;padding:16px;font:14px Arial,sans-serif\"><header style=\"display:flex;justify-content:space-between;align-items:center;gap:10px\"><b style=\"font-size:20px\">Tanya Apoteker – Kasir Apotek</b><button type=\"button\" id=\"ktClose\" style=\"padding:8px 12px\">Tutup ✕</button></header><p style=\"color:#475569;margin:8px 0 12px\">Tanyakan informasi obat atau cari produk dari katalog Kasir Apotek. Jawaban AI bukan diagnosis dan aturan pakai harus disesuaikan dengan label serta kondisi pasien.</p><label style=\"display:block;font-weight:700;margin:10px 0 5px\">Cari obat di katalog</label><input id=\"ktSearch\" type=\"search\" placeholder=\"Contoh: Paracetamol 500 mg\" style=\"width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px\"><div id=\"ktProducts\" style=\"margin:8px 0;max-height:180px;overflow:auto\"></div><div id=\"ktSelected\" style=\"padding:8px;background:#eff6ff;border-radius:8px;color:#1e3a8a\">Belum memilih produk. Anda tetap bisa bertanya secara umum.</div><label style=\"display:block;font-weight:700;margin:12px 0 5px\">Pertanyaan</label><textarea id=\"ktQuestion\" rows=\"3\" placeholder=\"Contoh: Apa kegunaan obat ini? Bagaimana membaca aturan 3×1?\" style=\"width:100%;box-sizing:border-box;padding:11px;border:1px solid #cbd5e1;border-radius:8px;resize:vertical\"></textarea><div style=\"display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px\"><button id=\"ktAsk\" type=\"button\" style=\"background:#126b58;color:white;border:0;border-radius:8px;padding:11px 16px;font-weight:700\">Kirim pertanyaan</button><button id=\"ktClear\" type=\"button\" style=\"padding:10px 14px\">Bersihkan</button></div><div id=\"ktStatus\" role=\"status\" style=\"margin:12px 0;padding:10px;background:#f1f5f9;border-radius:8px\">Memuat katalog produk...</div><div id=\"ktAnswer\" style=\"white-space:pre-wrap;line-height:1.55;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;min-height:48px\"></div><div id=\"ktSources\" style=\"margin-top:10px\"></div><p style=\"font-size:12px;color:#64748b;margin-top:10px\">Jika terjadi sesak napas, kejang, penurunan kesadaran, alergi berat, atau dugaan overdosis, segera cari pertolongan medis.</p></section>';\n  document.body.append(btn, modal);\n  const el = id => modal.querySelector(\"#\" + id);\n  const authToken = () => {\n    for (let i=0;i<localStorage.length;i++) {\n      const k=localStorage.key(i);\n      if (!k || !k.endsWith(\"-auth-token\")) continue;\n      try { const s=JSON.parse(localStorage.getItem(k)||\"{}\"); const t=s.access_token||s.currentSession?.access_token; if(t)return t; } catch(e) {}\n    }\n    return null;\n  };\n  let catalog = [], visible = [], selected = null, loaded = false;\n  async function readProducts(token) {\n    const all=[]; let offset=0;\n    while(true) {\n      const url=projectUrl+\"/rest/v1/docs?select=data&col=eq.products&limit=1000&offset=\"+offset;\n      const res=await fetch(url,{headers:{apikey:publishableKey,Authorization:\"Bearer \"+token,Accept:\"application/json\"}});\n      if(!res.ok) throw new Error(\"Gagal membaca katalog produk (\"+res.status+\").\");\n      const batch=await res.json();\n      if(!Array.isArray(batch)) throw new Error(\"Format katalog produk tidak sesuai.\");\n      all.push(...batch.map(x=>x.data||{}));\n      if(batch.length<1000) break;\n      offset+=batch.length;\n    }\n    return all.map(p=>({\n      id:String(p.id??\"\"),\n      name:String(p.name||p.nama||p.product_name||\"Tanpa nama\"),\n      stock:Number(p.stock??p.stok??0)||0,\n      unit:String(p.unit||p.satuan||\"-\"),\n      strength:String(p.strength||p.kekuatan||p.dosis||\"\"),\n      form:String(p.form||p.bentuk||\"\"),\n      category:String(p.category||p.kategori||\"\"),\n      code:String(p.code||p.kode||p.barcode||\"\")\n    }));\n  }\n  function renderProducts(query=\"\") {\n    const q=query.trim().toLocaleLowerCase(\"id-ID\");\n    visible=(q?catalog.filter(p=>(p.name+\" \"+p.code+\" \"+p.category+\" \"+p.strength+\" \"+p.form).toLocaleLowerCase(\"id-ID\").includes(q)):catalog).slice(0,30);\n    el(\"ktProducts\").innerHTML=visible.length?visible.map((p,i)=>'<button type=\"button\" data-kt-index=\"'+i+'\" style=\"display:block;width:100%;text-align:left;padding:9px;margin:4px 0;border:1px solid #dbe3eb;border-radius:8px;background:#fff;color:#17202a\"><b>'+esc(p.name)+'</b><br><span style=\"font-size:12px;color:#475569\">Stok: '+fmt(p.stock)+' '+esc(p.unit)+' · '+esc(p.category||\"Kategori tidak dicantumkan\")+'</span></button>').join(\"\"):'<div style=\"padding:8px;color:#64748b\">Tidak ditemukan di katalog. Coba kata kunci lain.</div>';\n  }\n  async function loadCatalog() {\n    const token=authToken();\n    if(!token) { el(\"ktStatus\").textContent=\"Silakan masuk ke aplikasi terlebih dahulu agar katalog Supabase dapat dibaca.\"; return; }\n    el(\"ktStatus\").textContent=\"Mengambil katalog produk dari Supabase...\";\n    try {\n      catalog=await readProducts(token); loaded=true; renderProducts(el(\"ktSearch\").value);\n      el(\"ktStatus\").textContent=\"Katalog terbaca: \"+catalog.length.toLocaleString(\"id-ID\")+\" produk. Stok ditampilkan sesuai data katalog saat ini.\";\n    } catch(e) { el(\"ktStatus\").textContent=e.message||\"Katalog belum dapat dimuat.\"; }\n  }\n  btn.addEventListener(\"click\",()=>{modal.style.display=\"block\";if(!loaded)loadCatalog();});\n  el(\"ktClose\").addEventListener(\"click\",()=>modal.style.display=\"none\");\n  el(\"ktSearch\").addEventListener(\"input\",e=>renderProducts(e.target.value));\n  el(\"ktProducts\").addEventListener(\"click\",e=>{\n    const b=e.target.closest(\"[data-kt-index]\"); if(!b)return;\n    selected=visible[Number(b.dataset.ktIndex)];\n    el(\"ktSelected\").textContent=\"Produk dipilih: \"+selected.name+\" | Stok: \"+fmt(selected.stock)+\" \"+selected.unit+(selected.strength?\" | \"+selected.strength:\"\");\n  });\n  el(\"ktClear\").addEventListener(\"click\",()=>{selected=null;el(\"ktQuestion\").value=\"\";el(\"ktAnswer\").textContent=\"\";el(\"ktSelected\").textContent=\"Belum memilih produk. Anda tetap bisa bertanya secara umum.\";el(\"ktStatus\").textContent=\"Pertanyaan dibersihkan.\";});\n  el(\"ktAsk\").addEventListener(\"click\",async()=>{\n    const message=el(\"ktQuestion\").value.trim(),token=authToken(),ask=el(\"ktAsk\");\n    if(!message){el(\"ktStatus\").textContent=\"Tulis pertanyaan terlebih dahulu.\";return;}\n    if(!token){el(\"ktStatus\").textContent=\"Silakan masuk ke aplikasi terlebih dahulu.\";return;}\n    ask.disabled=true;ask.textContent=\"Menyiapkan jawaban...\";\n    el(\"ktStatus\").textContent=\"Tanya Apoteker sedang memeriksa konteks katalog dan menyusun jawaban...\";\n    el(\"ktAnswer\").textContent=\"\";\n    try {\n      const context={\n        selectedProduct:selected,\n        catalog:catalog.slice(0,120),\n        productMatches:(()=>{const terms=message.toLocaleLowerCase(\"id-ID\").split(/[^a-z0-9]+/).filter(x=>x.length>2);return catalog.filter(p=>terms.some(t=>(p.name+\" \"+p.code+\" \"+p.category+\" \"+p.strength).toLocaleLowerCase(\"id-ID\").includes(t))).slice(0,40);})()\n      };\n      const res=await fetch(endpoint,{method:\"POST\",headers:{apikey:publishableKey,Authorization:\"Bearer \"+token,\"Content-Type\":\"application/json\"},body:JSON.stringify({message,context})});\n      const data=await res.json();\n      if(!res.ok)throw new Error(data.error||(data.details||\"Layanan AI tidak dapat menjawab (\"+res.status+\").\"));\n      el(\"ktAnswer\").textContent=data.answer||\"AI belum memberikan jawaban.\";\n      const sourceItems=Array.isArray(data.sources)?data.sources:[]; const sourceHtml=sourceItems.map(s=>'<li style="margin:5px 0"><a href="'+esc(s.uri)+'" target="_blank" rel="noopener noreferrer" style="color:#075eaa;text-decoration:underline">'+esc(s.title||s.uri)+'</a></li>').join(""); const suggestionHtml=data.searchSuggestions?'<div style="margin-top:8px">'+data.searchSuggestions+'</div>':""; el(\"ktSources\").innerHTML=(sourceHtml?'<b>Referensi Google Search</b><ul style="padding-left:20px;margin:4px 0">'+sourceHtml+'</ul>':(data.searchAvailable?'Referensi ditemukan, tetapi tautan sumber tidak tersedia.':'Pencarian Google belum tersedia untuk pertanyaan ini.'))+suggestionHtml; el(\"ktStatus\").textContent=data.searchAvailable?\"Jawaban selesai dengan referensi Google Search. Periksa kembali aturan pakai pada kemasan atau informasi resmi obat.\":\"Jawaban selesai. Referensi Google Search tidak tersedia saat ini.\";\n    } catch(e) { el(\"ktStatus\").textContent=\"Tanya Apoteker gagal: \"+(e.message||e); }\n    finally { ask.disabled=false;ask.textContent=\"Kirim pertanyaan\"; }\n  });\n  modal.addEventListener(\"click\",e=>{if(e.target===modal)modal.style.display=\"none\";});\n})();\n</script>";
if (!html.includes('id="kasir-apotek-tanya-ai"')) {
  if (!html.includes("</body>")) throw new Error("Penutup body tidak ditemukan; Tanya Apoteker tidak disisipkan.");
  html = html.replace("</body>", tanyaAiScript + "</body>");
}

const removeTanyaGeminiScript = `<script id="kasir-apotek-remove-tanya-gemini">
(() => {
  const removeGemini = () => {
    for (const node of document.querySelectorAll("button,a,[role='button']")) {
      const label = (node.innerText || node.textContent || "").replace(/\\s+/g, " ").trim();
      if (/^([💬✨🤖🧠]?\\s*)?tanya\\s+gemini$/i.test(label)) node.remove();
    }
  };
  removeGemini();
  const observer = new MutationObserver(removeGemini);
  observer.observe(document.documentElement, {childList:true, subtree:true});
  setTimeout(() => observer.disconnect(), 15000);
})();
</script>`;
if (!html.includes('id="kasir-apotek-remove-tanya-gemini"')) {
  if (!html.includes("</body>")) throw new Error("Penutup body tidak ditemukan; tombol Tanya Gemini tidak diubah.");
  html = html.replace("</body>", removeTanyaGeminiScript + "</body>");
}

const out = join(root, "dist", "index.html");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html, "utf8");
console.log(`Wrote dist/index.html; applied ${applied} replacements from ${manifest.versions.filter(v => v.kind === "patch").length} patch records.`);
