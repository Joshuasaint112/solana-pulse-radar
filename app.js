/* Solana Pulse & Pool Survival Radar. Data powered by CoinGecko API. */
(() => {
  const PUBLIC_BASE = "https://api.coingecko.com/api/v3";
  const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
  const KEY_STORE = "cg_pro_api_key";
  const TTL = 60 * 1000;
  const PRESETS = {
    SOL: "So11111111111111111111111111111111111111112",
    JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });
  const usd = (v) => (v == null ? "n/a" : "$" + compact.format(v));
  const pct = (v) => (v == null ? "n/a" : (v >= 0 ? "+" : "") + v.toFixed(1) + "%");
  const money = (v, cur) => new Intl.NumberFormat("en", { style: "currency", currency: cur, maximumFractionDigits: v < 10 ? 2 : 0 }).format(v);

  /* ---------- localStorage key (safe wrappers) ---------- */
  const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ""; } catch { return ""; } };
  const setKey = (k) => { try { k ? localStorage.setItem(KEY_STORE, k) : localStorage.removeItem(KEY_STORE); return true; } catch { return false; } };

  /* ---------- API with 60s cache ---------- */
  const cache = new Map();
  async function api(path) {
    const key = getKey();
    const base = key ? PRO_BASE : PUBLIC_BASE;
    const ck = base + path;
    const hit = cache.get(ck);
    if (hit && Date.now() - hit.t < TTL) return hit.d;
    try {
      const res = await fetch(base + path, { headers: key ? { "x-cg-pro-api-key": key } : {} });
      if (res.status === 429) throw new Error("CoinGecko rate limit reached. Wait a minute or add a Pro key below.");
      if (res.status === 404) throw new Error("Not found. Check the mint address.");
      if (!res.ok) throw new Error("CoinGecko returned " + res.status + ".");
      const d = await res.json();
      cache.set(ck, { t: Date.now(), d });
      return d;
    } catch (e) {
      if (hit) return hit.d; // serve stale data rather than nothing
      throw e;
    }
  }

  /* ---------- Survival score ---------- */
  function survival({ liq, fdv, vol, ageDays, buys, sells }) {
    const reasons = [];
    let total = 0;

    // Liquidity depth (0-40): $10k = 0, $10M = full
    let depth = 0;
    if (liq > 0) depth = clamp((Math.log10(liq) - 4) / 3) * 40;
    total += depth;
    reasons.push(
      liq == null || liq <= 0 ? "No measurable liquidity, so selling could be impossible."
      : liq < 50e3 ? "Very thin pool: even a small sale could move the price a lot."
      : liq < 500e3 ? "Modest liquidity: mid-size trades will cause noticeable slippage."
      : liq < 5e6 ? "Healthy liquidity: everyday trades should clear smoothly."
      : "Deep liquidity: large trades can be absorbed with little slippage."
    );

    // Liquidity / FDV (0-25): 5%+ is full marks
    let ratio = null;
    if (fdv > 0 && liq != null) {
      ratio = liq / fdv;
      total += clamp(ratio / 0.05) * 25;
      reasons.push(
        ratio < 0.005 ? "Liquidity is a tiny slice of the fully diluted value (" + (ratio * 100).toFixed(2) + "%). The valuation is fragile."
        : ratio < 0.03 ? "Liquidity backs only " + (ratio * 100).toFixed(1) + "% of FDV. Price is easy to push around."
        : "Liquidity covers " + (ratio * 100).toFixed(1) + "% of FDV, a reasonably well-supported valuation."
      );
    } else { total += 10; reasons.push("FDV is not reported, so the liquidity ratio was scored neutrally."); }

    // Turnover = 24h volume / liquidity (0-15)
    if (vol != null && liq > 0) {
      const t = vol / liq;
      const pts = t < 0.02 ? (t / 0.02) * 5 : t < 0.1 ? 5 + ((t - 0.02) / 0.08) * 10 : t <= 3 ? 15 : t <= 10 ? 15 - ((t - 3) / 7) * 10 : 5;
      total += pts;
      reasons.push(
        t < 0.02 ? "Trading is nearly dormant compared with pool size."
        : t <= 3 ? "Volume is about " + t.toFixed(2) + "x the pool each day, a healthy level of activity."
        : "Volume is " + t.toFixed(1) + "x the pool in a day. That is hype-level churn and can reverse fast."
      );
    } else { total += 5; }

    // Age (0-10)
    if (ageDays != null) {
      total += clamp(ageDays / 30) * 10;
      reasons.push(ageDays < 1 ? "Pool is under a day old. Most new pools fade quickly." : ageDays < 14 ? "Pool is " + Math.floor(ageDays) + " days old, still early." : "Pool has been live for " + Math.floor(ageDays) + " days, a survival track record.");
    } else total += 5;

    // Buy/sell balance (0-10)
    const n = (buys || 0) + (sells || 0);
    if (n > 0) {
      const share = buys / n;
      total += 10 * (1 - Math.min(1, Math.abs(share - 0.5) / 0.3));
      if (share < 0.4) reasons.push("Sellers outnumber buyers (" + Math.round(share * 100) + "% buys).");
      else if (share > 0.6) reasons.push("Buyers dominate (" + Math.round(share * 100) + "% buys), which can flip quickly.");
    } else total += 5;

    const score = Math.round(clamp(total / 100, 0, 1) * 100);
    const band = score >= 75 ? { label: "Sturdy", color: "#5eead4", text: "Likely to hold up under normal trading." }
      : score >= 50 ? { label: "Holding up", color: "#a3e635", text: "Okay for now, but watch liquidity." }
      : score >= 30 ? { label: "Fragile", color: "#f5b85a", text: "Could drain or swing hard on modest selling." }
      : { label: "High risk of drying up", color: "#f87171", text: "Liquidity looks too thin to trust." };
    return { score, band, reasons, ratio };
  }

  /* ---------- Pool parsing ---------- */
  function parsePool(p) {
    const a = p.attributes || {};
    const created = a.pool_created_at ? new Date(a.pool_created_at) : null;
    const ageDays = created && !isNaN(created) ? (Date.now() - created) / 864e5 : null;
    const tx = (a.transactions && a.transactions.h24) || {};
    const o = {
      name: a.name || "Unknown pool",
      liq: num(a.reserve_in_usd),
      vol: num(a.volume_usd && a.volume_usd.h24),
      fdv: num(a.fdv_usd),
      chg: num(a.price_change_percentage && a.price_change_percentage.h24),
      ageDays, buys: tx.buys, sells: tx.sells,
      mint: ((p.relationships && p.relationships.base_token && p.relationships.base_token.data && p.relationships.base_token.data.id) || "").replace(/^solana_/, ""),
    };
    o.s = survival(o);
    return o;
  }
  const ageText = (d) => (d == null ? "n/a" : d < 1 / 24 ? "<1h" : d < 1 ? Math.floor(d * 24) + "h" : Math.floor(d) + "d");

  /* ---------- State ---------- */
  const state = { tab: "trending", trending: [], fresh: [], price: null, chart: null };

  /* ---------- Price ---------- */
  async function loadPrice() {
    try {
      const d = await api("/simple/price?ids=solana&vs_currencies=usd,ghs,ngn&include_24hr_change=true");
      const s = d.solana;
      state.price = s;
      $("p-usd").textContent = money(s.usd, "USD");
      $("p-ghs").textContent = money(s.ghs, "GHS");
      $("p-ngn").textContent = money(s.ngn, "NGN");
      const c = s.usd_24h_change;
      $("p-chg").textContent = pct(c) + " 24h";
      $("p-chg").style.color = c >= 0 ? "#5eead4" : "#f87171";
    } catch (e) {
      $("p-usd").textContent = "Unavailable";
      $("status").textContent = "Price error: " + e.message;
    }
  }

  /* ---------- Pools ---------- */
  async function loadPools() {
    $("status").textContent = "Loading pools…";
    const results = await Promise.allSettled([
      api("/onchain/networks/solana/trending_pools?page=1"),
      api("/onchain/networks/solana/new_pools?page=1"),
    ]);
    const [t, n] = results;
    if (t.status === "fulfilled") state.trending = (t.value.data || []).map(parsePool);
    if (n.status === "fulfilled") state.fresh = (n.value.data || []).map(parsePool);
    const err = results.find((r) => r.status === "rejected");
    $("status").textContent = err
      ? "Some data could not load: " + err.reason.message
      : "Updated " + new Date().toLocaleTimeString() + ". Results are cached for 60 seconds" + (getKey() ? " (using your Pro key)." : " (public endpoints).");
    renderPools();
    renderBrief();
  }

  function renderPools() {
    const list = state.tab === "trending" ? state.trending : state.fresh;
    $("pool-body").innerHTML = list.length
      ? list.map((p, i) => `<tr>
          <td class="font-medium">${esc(p.name)}</td>
          <td class="num">${usd(p.liq)}</td><td class="num">${usd(p.vol)}</td><td class="num">${usd(p.fdv)}</td>
          <td class="num">${p.s.ratio == null ? "n/a" : (p.s.ratio * 100).toFixed(2) + "%"}</td>
          <td class="num" style="color:${p.chg == null ? "inherit" : p.chg >= 0 ? "#5eead4" : "#f87171"}">${pct(p.chg)}</td>
          <td class="num">${ageText(p.ageDays)}</td>
          <td><span class="num font-semibold" style="color:${p.s.band.color}">${p.s.score}</span> <span class="muted text-xs">${esc(p.s.band.label)}</span></td>
          <td>${p.mint ? `<button class="btn" data-mint="${esc(p.mint)}">Inspect</button>` : ""}</td></tr>`).join("")
      : `<tr><td colspan="9" class="muted">No pools loaded yet. Try Refresh.</td></tr>`;
    renderChart(list.slice(0, 8));
  }

  /* ---------- Chart ---------- */
  function renderChart(list) {
    if (!window.Chart) return;
    const labels = list.map((p) => p.name.split(" / ")[0]);
    const data = {
      labels,
      datasets: [
        { label: "Liquidity (USD)", data: list.map((p) => p.liq), backgroundColor: "#5eead4", borderRadius: 4 },
        { label: "24h volume (USD)", data: list.map((p) => p.vol), backgroundColor: "#f5b85a", borderRadius: 4 },
      ],
    };
    if (state.chart) { state.chart.data = data; state.chart.update(); return; }
    state.chart = new Chart($("chart"), {
      type: "bar", data,
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: "#c5ccd8" } },
          tooltip: { callbacks: { label: (c) => c.dataset.label + ": " + usd(c.parsed.y) } },
        },
        scales: {
          x: { ticks: { color: "#8b95a5" }, grid: { display: false } },
          y: { type: "logarithmic", ticks: { color: "#8b95a5", callback: (v) => usd(v) }, grid: { color: "#1e2631" } },
        },
      },
    });
  }

  /* ---------- Briefing ---------- */
  function renderBrief() {
    const s = state.price;
    const date = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const L = [`Solana Pulse | ${date}`, ""];
    if (s) L.push(`SOL: ${money(s.usd, "USD")} (${pct(s.usd_24h_change)} 24h) | ${money(s.ghs, "GHS")} | ${money(s.ngn, "NGN")}`, "");
    if (state.trending.length) {
      L.push("Trending on Solana DEXs:");
      state.trending.slice(0, 3).forEach((p, i) => L.push(`${i + 1}. ${p.name}: liq ${usd(p.liq)}, vol ${usd(p.vol)}, survival ${p.s.score}/100 (${p.s.band.label})`));
      L.push("");
    }
    if (state.fresh.length) {
      const best = [...state.fresh].sort((a, b) => (b.liq || 0) - (a.liq || 0))[0];
      const worst = [...state.fresh].sort((a, b) => a.s.score - b.s.score)[0];
      L.push(`New pool with the deepest liquidity: ${best.name} (${usd(best.liq)}, score ${best.s.score}).`);
      if (worst !== best) L.push(`Most fragile new pool: ${worst.name} (score ${worst.s.score}, ${worst.s.band.label.toLowerCase()}).`);
      L.push("");
    }
    L.push("Not financial advice. Data: CoinGecko API #Solana #CoinGecko");
    $("brief").value = L.join("\n");
  }

  async function copyBrief() {
    const txt = $("brief").value, msg = $("copy-msg");
    try { await navigator.clipboard.writeText(txt); }
    catch { $("brief").select(); document.execCommand("copy"); }
    msg.textContent = "Copied to clipboard.";
    setTimeout(() => (msg.textContent = ""), 2500);
  }

  /* ---------- Inspector ---------- */
  async function inspect(mint) {
    mint = (mint || "").trim();
    const out = $("insp-out");
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) {
      out.innerHTML = `<p class="text-[#f87171] text-sm">That doesn't look like a Solana mint address. Paste the full 32 to 44 character address.</p>`;
      return;
    }
    $("mint").value = mint;
    out.innerHTML = `<p class="muted text-sm">Checking on-chain data…</p>`;
    try {
      const [tok, pools] = await Promise.allSettled([
        api(`/onchain/networks/solana/tokens/${mint}`),
        api(`/onchain/networks/solana/tokens/${mint}/pools?page=1`),
      ]);
      if (tok.status === "rejected") throw tok.reason;
      const a = tok.value.data.attributes;
      let ageDays = null, buys = 0, sells = 0;
      if (pools.status === "fulfilled") {
        (pools.value.data || []).forEach((p) => {
          const pa = p.attributes || {};
          const d = pa.pool_created_at ? (Date.now() - new Date(pa.pool_created_at)) / 864e5 : null;
          if (d != null && (ageDays == null || d > ageDays)) ageDays = d;
          const tx = (pa.transactions && pa.transactions.h24) || {};
          buys += tx.buys || 0; sells += tx.sells || 0;
        });
      }
      const liq = num(a.total_reserve_in_usd), vol = num(a.volume_usd && a.volume_usd.h24);
      const fdv = num(a.fdv_usd) ?? num(a.market_cap_usd);
      const r = survival({ liq, fdv, vol, ageDays, buys, sells });
      out.innerHTML = `
        <div class="grid md:grid-cols-3 gap-4">
          <div class="md:col-span-1 rounded-xl p-4" style="background:#0e1116;border:1px solid #232b36">
            <div class="muted text-xs">${esc(a.name)} (${esc(a.symbol)})</div>
            <div class="flex items-baseline gap-2 mt-2"><span class="text-5xl font-semibold num" style="color:${r.band.color}">${r.score}</span><span class="muted">/ 100</span></div>
            <div class="font-medium mt-1" style="color:${r.band.color}">${esc(r.band.label)}</div>
            <div class="meter mt-3"><div style="width:${r.score}%;background:${r.band.color}"></div></div>
            <p class="text-sm mt-3">${esc(r.band.text)}</p>
          </div>
          <div class="md:col-span-2">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              ${[["Price", a.price_usd ? "$" + Number(a.price_usd).toPrecision(4) : "n/a"], ["Liquidity depth", usd(liq)], ["24h volume", usd(vol)], ["FDV", usd(fdv)],
                 ["Liq / FDV", r.ratio == null ? "n/a" : (r.ratio * 100).toFixed(2) + "%"], ["Turnover", liq > 0 && vol != null ? (vol / liq).toFixed(2) + "x" : "n/a"], ["Oldest pool", ageText(ageDays)], ["24h buys / sells", buys + sells ? buys + " / " + sells : "n/a"]]
                .map(([k, v]) => `<div class="rounded-lg p-3" style="background:#0e1116;border:1px solid #232b36"><div class="muted text-xs">${k}</div><div class="num font-medium mt-1">${esc(v)}</div></div>`).join("")}
            </div>
            <ul class="mt-4 space-y-1.5 text-sm list-disc pl-5">${r.reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </div>
        </div>`;
    } catch (e) {
      out.innerHTML = `<p class="text-[#f87171] text-sm">${esc(e.message)}</p>`;
    }
  }

  /* ---------- Wire up ---------- */
  function init() {
    $("presets").innerHTML = Object.keys(PRESETS).map((k) => `<button class="btn" data-preset="${k}">${k}</button>`).join("");
    $("presets").addEventListener("click", (e) => { const k = e.target.dataset.preset; if (k) inspect(PRESETS[k]); });
    $("inspect").addEventListener("click", () => inspect($("mint").value));
    $("mint").addEventListener("keydown", (e) => { if (e.key === "Enter") inspect($("mint").value); });
    $("copy").addEventListener("click", copyBrief);
    $("refresh").addEventListener("click", () => { cache.clear(); loadPrice().then(loadPools); });
    $("pool-body").addEventListener("click", (e) => {
      const m = e.target.dataset.mint;
      if (m) { inspect(m); $("insp-h").scrollIntoView({ behavior: "smooth" }); }
    });
    document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
      state.tab = b.dataset.tab;
      document.querySelectorAll(".tab").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
      renderPools();
    }));

    // API key (localStorage only)
    if (getKey()) { $("key").value = getKey(); $("key-msg").textContent = "Pro key active."; }
    $("key-save").addEventListener("click", () => {
      const k = $("key").value.trim();
      if (!k) { $("key-msg").textContent = "Paste a key first."; return; }
      $("key-msg").textContent = setKey(k) ? "Saved in this browser. Refreshing…" : "Could not save (storage blocked).";
      cache.clear(); loadPrice().then(loadPools);
    });
    $("key-clear").addEventListener("click", () => {
      setKey(""); $("key").value = ""; $("key-msg").textContent = "Key removed. Using public endpoints.";
      cache.clear(); loadPrice().then(loadPools);
    });

    loadPrice().then(loadPools);
    setInterval(() => loadPrice().then(loadPools), TTL);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
