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

    [/\\b(batuk kering|batuk tidak berdahak|batuk tanpa dahak)\\b/i, ["dextromethorphan","dekstrometorfan","samcodin","alpara","flutamol-p"]],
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
