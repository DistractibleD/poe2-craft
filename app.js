"use strict";
// PoE2 Craft Helper. Data: data/mods.json (made by make_craft_data.py from Path of Building).
// A base can roll a mod when the FIRST of the mod's weight keys that the base has as a tag
// has a weight above 0 (the game's and PoB's rule).

const $ = (id) => document.getElementById(id);
const RANGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;
const LORDS = { ulaman_mod: "Ulaman", amanamu_mod: "Amanamu", kurgal_mod: "Kurgal",
  kulemak_abyss_special_prefix: "Kulemak", watcher_abyss_suffix: "Watcher" };
let DATA, KINDS = new Map(), BASE_BY_NAME = new Map();

const store = {
  get(k, d) { try { return localStorage.getItem("pc." + k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("pc." + k, v); } catch { /* file:// or private mode */ } },
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const template = (t) => t.replace(RANGE, "#").replace(/\d+(\.\d+)?/g, "#");
const kindName = (b) => b.subType ? `${b.type} (${b.subType})` : b.type;

function canRoll(mod, tags) {
  for (let i = 0; i < mod.wk.length; i++) if (tags.has(mod.wk[i])) return mod.wv[i] > 0;
  return false;
}

function ranges(line) {
  const out = []; let m; RANGE.lastIndex = 0;
  while ((m = RANGE.exec(line))) { const a = +m[1], b = +m[2]; out.push([Math.min(a, b), Math.max(a, b)]); }
  return out;
}

// Regex that matches the mod line as the game prints it (ranges become a number).
function lineRegex(line) {
  if (line._re) return line._re;
  const parts = line.split(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/);
  const body = parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(-?\\d+(?:\\.\\d+)?)");
  return new RegExp("^" + body + "$", "i");
}
const RE_CACHE = new Map();
const reFor = (line) => RE_CACHE.get(line) || (RE_CACHE.set(line, lineRegex(line)), RE_CACHE.get(line));

async function init() {
  DATA = await (await fetch("data/mods.json")).json();
  $("ver").textContent = "PoB " + DATA.pobVersion;
  $("gen").textContent = DATA.generated;
  for (const b of DATA.bases) {
    b.tagSet = new Set(b.tags);
    BASE_BY_NAME.set(b.name.toLowerCase(), b);
    const k = kindName(b);
    if (!KINDS.has(k)) KINDS.set(k, []);
    KINDS.get(k).push(b);
  }
  for (const list of KINDS.values()) list.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
  const kinds = [...KINDS.keys()].sort();
  $("kind").innerHTML = kinds.map((k) => `<option>${esc(k)}</option>`).join("");
  $("kind").value = store.get("kind", kinds.includes("Sceptre") ? "Sceptre" : kinds[0]);
  if (!$("kind").value) $("kind").value = kinds[0];
  fillBases(store.get("base", ""));
  $("ilvl").value = store.get("ilvl", "");
  $("tierOrder").value = store.get("tierOrder", "best");
  document.querySelectorAll("[data-src]").forEach((c) => { c.checked = store.get("src." + c.dataset.src, String(c.checked)) === "true"; });

  $("kind").onchange = () => { store.set("kind", $("kind").value); fillBases(); render(); };
  $("base").onchange = () => { store.set("base", $("base").value); render(); };
  $("ilvl").oninput = () => { store.set("ilvl", $("ilvl").value); render(); };
  $("tierOrder").onchange = () => { store.set("tierOrder", $("tierOrder").value); render(); readPaste(); };
  $("q").oninput = render;
  document.querySelectorAll("[data-src]").forEach((c) => (c.onchange = () => { store.set("src." + c.dataset.src, c.checked); render(); }));
  $("paste").oninput = readPaste;
  render();
}

function fillBases(want) {
  const list = KINDS.get($("kind").value) || [];
  $("base").innerHTML = list.map((b) => `<option value="${esc(b.name)}">${esc(b.name)} (lvl ${b.level})</option>`).join("");
  if (want && list.some((b) => b.name === want)) $("base").value = want;
}

const currentBase = () => BASE_BY_NAME.get(($("base").value || "").toLowerCase());

// All mod families (src + prefix/suffix + group) this base can roll, tiers sorted best first.
function familiesFor(base) {
  const fam = new Map();
  for (const m of DATA.mods) {
    if (!canRoll(m, base.tagSet)) continue;
    const key = `${m.src}|${m.type}|${m.group}`;
    if (!fam.has(key)) fam.set(key, { key, src: m.src, type: m.type, group: m.group, tiers: [] });
    fam.get(key).tiers.push(m);
  }
  for (const f of fam.values()) {
    f.tiers.sort((a, b) => b.level - a.level || b.id.localeCompare(a.id, undefined, { numeric: true }));
    f.name = f.tiers[0].text.map(template).join(" / ");
    f.lord = [...new Set(f.tiers.flatMap((t) => t.tags.map((x) => LORDS[x]).filter(Boolean)))].join(", ");
  }
  return [...fam.values()];
}

function tierNo(f, i) { return $("tierOrder").value === "best" ? i + 1 : f.tiers.length - i; }

function parseQuery() {
  const raw = $("q").value.toLowerCase().trim();
  const nums = (raw.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const words = raw.replace(/-?\d+(\.\d+)?/g, " ").split(/\s+/).filter(Boolean);
  return { words, nums, active: !!raw };
}

function tierHits(mod, nums) {
  if (!nums.length) return false;
  const rs = mod.text.flatMap(ranges);
  const fixed = mod.text.flatMap((l) => (l.replace(RANGE, "").match(/\d+(\.\d+)?/g) || []).map(Number));
  return nums.every((n) => rs.some(([a, b]) => n >= a && n <= b) || fixed.includes(n));
}

function render() {
  const base = currentBase();
  if (!base) return;
  const show = new Set([...document.querySelectorAll("[data-src]:checked")].map((c) => c.dataset.src));
  if (show.has("normal")) show.add("jewel");
  const ilvl = parseInt($("ilvl").value) || 0;
  const q = parseQuery();
  const fams = familiesFor(base).filter((f) => show.has(f.src));
  const html = { Prefix: [], Suffix: [], other: [] };
  let shown = 0;
  fams.sort((a, b) => a.name.localeCompare(b.name));
  for (const f of fams) {
    const name = f.name.toLowerCase();
    if (q.words.length && !q.words.every((w) => name.includes(w) || f.group.toLowerCase().includes(w))) continue;
    const hits = f.tiers.map((t) => tierHits(t, q.nums));
    if (q.nums.length && !hits.some(Boolean)) continue;
    shown++;
    const avail = ilvl ? f.tiers.filter((t) => t.level <= ilvl).length : f.tiers.length;
    const badge = f.src === "normal" ? "" : `<span class="badge b-${f.src}">${f.src}${f.lord ? ": " + esc(f.lord) : ""}</span>`;
    const rows = f.tiers.map((t, i) => `<tr class="${ilvl && t.level > ilvl ? "locked" : ""} ${hits[i] ? "hit" : ""}">
      <td class="t">T${tierNo(f, i)}</td><td class="lv">ilvl ${t.level}</td><td class="af">${esc(t.affix || "")}</td>
      <td>${t.text.map(esc).join("<br>")}</td></tr>`).join("");
    const open = q.active ? " open" : "";
    const card = `<div class="mod${open}${hits.some(Boolean) ? " hit" : ""}">
      <div class="head"><span class="name">${esc(f.name)}</span>${badge}
      <span class="count">${ilvl ? `${avail}/` : ""}${f.tiers.length} tier${f.tiers.length > 1 ? "s" : ""}</span></div>
      <table><tr><th>Tier</th><th>Needs</th><th>Name</th><th>Values</th></tr>${rows}</table></div>`;
    (html[f.type] || html.other).push(card);
  }
  $("prefix").innerHTML = html.Prefix.join("") || `<p class="empty">none</p>`;
  $("suffix").innerHTML = html.Suffix.join("") || `<p class="empty">none</p>`;
  $("other").innerHTML = html.other.join("");
  $("otherWrap").hidden = !html.other.length;
  $("summary").textContent = `${base.name}: ${shown} mod families shown` +
    ` (tags: ${base.tags.filter((t) => t !== "default").join(", ")}). Click a mod to see its tiers.`;
  document.querySelectorAll(".mod > .head").forEach((h) => (h.onclick = () => h.parentElement.classList.toggle("open")));
}

// ---- Pasted item (Ctrl+C in game) ----
const SKIP_LINE = /^(item class|rarity|requires|requirements|item level|quality|level|sockets|stack size|corrupted|unidentified|mirrored|note)\b|^[a-z][a-z ]+: /i;

function readPaste() {
  const text = $("paste").value.replace(/\r/g, "");
  const out = $("pasteResult");
  if (!text.trim()) { out.innerHTML = ""; return; }
  const blocks = text.split(/\n-{4,}\n/).map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean));
  // Base: the longest base name found in the first block.
  let base = null;
  for (const line of blocks[0] || []) {
    const low = line.toLowerCase();
    for (const [name, b] of BASE_BY_NAME) if (low.includes(name) && (!base || name.length > base.name.length)) base = b;
  }
  if (base) {
    $("kind").value = kindName(base); fillBases(base.name); $("base").value = base.name;
    store.set("kind", $("kind").value); store.set("base", base.name); render();
  }
  const fams = base ? familiesFor(base) : null;
  const pool = fams ? fams.flatMap((f) => f.tiers.map((t, i) => ({ t, f, i }))) : DATA.mods.map((t) => ({ t, f: null, i: 0 }));
  const rows = [];
  let advHeader = null;
  for (const blk of blocks.slice(1)) {
    for (let line of blk) {
      // Advanced copy (Ctrl+Alt+C): { Prefix Modifier "Hale" (Tier: 3) — Life }
      const adv = line.match(/^\{\s*(?:(Prefix|Suffix|Desecrated \w+)[^"]*"([^"]+)")?.*?(?:Tier:\s*(\d+))?.*\}$/);
      if (line.startsWith("{")) { advHeader = adv ? { affix: adv[2], gameTier: adv[3] } : null; continue; }
      if (/\((implicit|rune|enchant|augmented)\)\s*$/i.test(line)) continue;
      line = line.replace(/\s*\((desecrated|crafted|fractured)\)\s*$/i, "").replace(/\s*—\s*Unscalable Value$/i, "");
      if (SKIP_LINE.test(line)) continue;
      const found = [];
      for (const p of pool) {
        p.t.text.forEach((tl) => {
          const m = line.match(reFor(tl));
          if (!m) return;
          const vals = m.slice(1).map(Number), rs = ranges(tl);
          const fits = vals.every((v, k) => rs[k] && v >= rs[k][0] && v <= rs[k][1]);
          if (fits) found.push(p);
        });
      }
      if (advHeader && advHeader.affix) {
        const byAffix = found.filter((p) => p.t.affix === advHeader.affix);
        if (byAffix.length) found.splice(0, found.length, ...byAffix);
      }
      rows.push({ line, found, gameTier: advHeader && advHeader.gameTier });
    }
  }
  const head = base ? `<p>Base: <b>${esc(base.name)}</b> (${esc(kindName(base))}) — the lists below now show this base.</p>`
    : `<p class="nomatch">Base not recognised: matching against all mods.</p>`;
  const body = rows.map((r) => {
    if (!r.found.length) return `<tr><td>${esc(r.line)}</td><td colspan="4" class="nomatch">no rollable mod matches (implicit, unique or a summed value?)</td></tr>`;
    return r.found.map((p, k) => `<tr>${k ? "<td></td>" : `<td rowspan="1">${esc(r.line)}</td>`}
      <td class="t">${p.f ? "T" + tierNo(p.f, p.i) + " of " + p.f.tiers.length : ""}${r.gameTier ? ` <small>(game T${r.gameTier})</small>` : ""}</td>
      <td class="lv">ilvl ${p.t.level}</td><td class="af">${esc(p.t.affix || "")} ${esc(p.t.type || "")}</td>
      <td>${p.t.src === "normal" ? "" : `<span class="badge b-${p.t.src}">${p.t.src}</span> `}${p.t.text.map(esc).join("<br>")}</td></tr>`).join("");
  }).join("");
  out.innerHTML = head + (rows.length ? `<table><tr><th>Your item</th><th>Tier</th><th>Needs</th><th>Name</th><th>Tier values</th></tr>${body}</table>` : "");
}

init().catch((e) => { document.body.insertAdjacentHTML("afterbegin", `<p style="color:#e0785f">Could not load data: ${esc(e.message)}. Open the page through a web server (GitHub Pages or <code>python -m http.server</code>), not as a file.</p>`); });
