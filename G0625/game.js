(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySubtitle = document.getElementById("overlaySubtitle");
  const overlayStats = document.getElementById("overlayStats");
  const startBtn = document.getElementById("startBtn");

  const hudTop = document.getElementById("hudTop");
  const tradePanel = document.getElementById("tradePanel");
  const tickerBar = document.getElementById("tickerBar");

  const cycleVal = document.getElementById("cycleVal");
  const creditsVal = document.getElementById("creditsVal");
  const grainVal = document.getElementById("grainVal");
  const oreVal = document.getElementById("oreVal");
  const silkVal = document.getElementById("silkVal");
  const intelVal = document.getElementById("intelVal");
  const goalFill = document.getElementById("goalFill");
  const nextCycleBtn = document.getElementById("nextCycleBtn");

  const tabs = Array.from(document.querySelectorAll(".tab"));
  const factionName = document.getElementById("factionName");
  const factionDesc = document.getElementById("factionDesc");
  const factionTrust = document.getElementById("factionTrust");
  const intelStatus = document.getElementById("intelStatus");
  const intelText = document.getElementById("intelText");
  const buyIntelBtn = document.getElementById("buyIntelBtn");
  const shareIntelBtn = document.getElementById("shareIntelBtn");

  const priceGrain = document.getElementById("priceGrain");
  const priceOre = document.getElementById("priceOre");
  const priceSilk = document.getElementById("priceSilk");
  const eventLog = document.getElementById("eventLog");
  const forecastText = document.getElementById("forecastText");
  const cycleFill = document.getElementById("cycleFill");

  // Constants
  const MAX_CYCLES = 12;
  const GOAL_CREDITS = 1000;
  const GOAL_TRUST = 80;
  const CYCLE_DURATION = 22; // seconds before auto-advancing
  const GOODS = ["grain", "ore", "silk"];
  const BASE_PRICES = { grain: 20, ore: 38, silk: 62 };

  // State
  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastTime = 0;
  let elapsed = 0;
  let mode = "title"; // "title" | "playing" | "ended"

  const state = {
    cycle: 1,
    cycleTimer: 0,
    credits: 300,
    goods: { grain: 8, ore: 5, silk: 3 },
    intel: 2,
    selectedFaction: 0,
    tradesCompleted: 0,
    factions: [],
    convoys: [],
    popups: [],
    stars: [],
    nextForecast: null
  };

  function createFactions() {
    return [
      {
        id: 0,
        name: "Ironclad Syndicate",
        short: "Ironclad",
        desc: "Industrial guild • Values Ore",
        color: "#f08c4b",
        favorite: "ore",
        trust: 40,
        intelKnown: false,
        prices: { grain: 20, ore: 44, silk: 60 },
        secret: "",
        nx: 0.24,
        ny: 0.28,
        x: 0,
        y: 0,
        pulse: 0
      },
      {
        id: 1,
        name: "Aurelia Republic",
        short: "Aurelia",
        desc: "Agrarian league • Values Grain",
        color: "#69d88f",
        favorite: "grain",
        trust: 40,
        intelKnown: false,
        prices: { grain: 24, ore: 35, silk: 58 },
        secret: "",
        nx: 0.22,
        ny: 0.72,
        x: 0,
        y: 0,
        pulse: 0
      },
      {
        id: 2,
        name: "Vesper Enclave",
        short: "Vesper",
        desc: "Shadow brokers • Values Silk",
        color: "#c084fc",
        favorite: "silk",
        trust: 40,
        intelKnown: false,
        prices: { grain: 19, ore: 37, silk: 72 },
        secret: "",
        nx: 0.54,
        ny: 0.68,
        x: 0,
        y: 0,
        pulse: 0
      }
    ];
  }

  function hubPosition() {
    const usableW = Math.max(360, width - (mode === "playing" && width > 640 ? 316 : 0));
    return {
      x: usableW * 0.52,
      y: height * 0.49
    };
  }

  function updateNodePositions() {
    const usableW = Math.max(360, width - (mode === "playing" && width > 640 ? 316 : 0));
    const hub = hubPosition();
    const radiusX = Math.min(usableW * 0.34, 240);
    const radiusY = Math.min(height * 0.31, 185);
    const angles = [-Math.PI * 0.78, Math.PI * 0.78, Math.PI * 0.14];

    state.factions.forEach((f, i) => {
      f.x = hub.x + Math.cos(angles[i]) * radiusX;
      f.y = hub.y + Math.sin(angles[i]) * radiusY;
    });
  }

  function initStars() {
    state.stars = [];
    for (let i = 0; i < 64; i++) {
      state.stars.push({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() * 1.4 + 0.4,
        a: Math.random() * 0.45 + 0.15,
        speed: Math.random() * 1.4 + 0.5
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    updateNodePositions();
  }

  function rollForecast() {
    const good = GOODS[Math.floor(Math.random() * GOODS.length)];
    const dir = Math.random() < 0.55 ? 1 : -1;
    state.nextForecast = { good, dir };
    const goodLabel = good.toUpperCase();
    const verb = dir > 0 ? "surge (+35%)" : "drop (-25%)";
    state.factions.forEach((f) => {
      f.intelKnown = false;
      if (f.id === 2) {
        f.secret = `Rumor: ${goodLabel} will ${verb} next cycle.`;
      } else {
        const fav = f.favorite.toUpperCase();
        f.secret = `Demand: ${f.short} is stocking ${fav}. ${goodLabel} expected to ${verb}.`;
      }
    });
  }

  function applyMarketCycle() {
    const forecast = state.nextForecast;
    state.factions.forEach((f) => {
      GOODS.forEach((g) => {
        let price = BASE_PRICES[g];
        if (g === f.favorite) price *= 1.18;
        if (forecast && forecast.good === g) {
          price *= forecast.dir > 0 ? 1.35 : 0.75;
        }
        const noise = 0.88 + Math.random() * 0.24;
        const trustBonus = (f.trust - 40) * 0.002;
        price = price * noise * (1 + trustBonus * 0.1);
        f.prices[g] = Math.max(8, Math.round(price));
      });
    });
    rollForecast();
  }

  function log(msg, cls = "") {
    const div = document.createElement("div");
    div.className = `log-entry ${cls}`;
    div.textContent = `[C${state.cycle}] ${msg}`;
    eventLog.prepend(div);
    while (eventLog.children.length > 6) {
      eventLog.removeChild(eventLog.lastChild);
    }
  }

  function spawnPopup(x, y, text, color) {
    state.popups.push({ x, y, text, color, life: 1.15, maxLife: 1.15 });
  }

  function spawnConvoy(faction, outbound, color) {
    const hub = hubPosition();
    state.convoys.push({
      sx: outbound ? hub.x : faction.x,
      sy: outbound ? hub.y : faction.y,
      tx: outbound ? faction.x : hub.x,
      ty: outbound ? faction.y : hub.y,
      t: 0,
      duration: 0.9,
      color
    });
  }

  function checkEndCondition() {
    const allTrusted = state.factions.every((f) => f.trust >= GOAL_TRUST);
    if (state.credits >= GOAL_CREDITS) {
      endGame("Victory — Merchant Sovereign!", `You reached ${state.credits} Credits in Cycle ${state.cycle}.`);
      return true;
    }
    if (allTrusted) {
      endGame("Victory — Grand Accord!", `All three factions reached ${GOAL_TRUST}+ Trust by Cycle ${state.cycle}.`);
      return true;
    }
    if (state.cycle > MAX_CYCLES) {
      endGame("Cycle 12 Ended", `Final treasury: ${state.credits} Credits. Reach ${GOAL_CREDITS} CR or ${GOAL_TRUST}+ Trust with all factions to win.`);
      return true;
    }
    return false;
  }

  function endGame(title, subtitle) {
    mode = "ended";
    hudTop.classList.add("hidden");
    tradePanel.classList.add("hidden");
    tickerBar.classList.add("hidden");
    overlay.classList.remove("hidden");
    overlayTitle.textContent = title;
    overlaySubtitle.textContent = subtitle;
    overlayStats.classList.remove("hidden");
    overlayStats.innerHTML = `
      <div class="stat-card"><span class="label">CREDITS</span><span class="value gold">${state.credits}</span></div>
      <div class="stat-card"><span class="label">TRADES</span><span class="value">${state.tradesCompleted}</span></div>
      <div class="stat-card"><span class="label">AVG TRUST</span><span class="value">${Math.round(
        state.factions.reduce((a, b) => a + b.trust, 0) / state.factions.length
      )}</span></div>
    `;
    startBtn.textContent = "Play Again";
  }

  function startGame() {
    mode = "playing";
    state.cycle = 1;
    state.cycleTimer = 0;
    state.credits = 300;
    state.goods = { grain: 8, ore: 5, silk: 3 };
    state.intel = 2;
    state.selectedFaction = 0;
    state.tradesCompleted = 0;
    state.factions = createFactions();
    state.convoys = [];
    state.popups = [];
    eventLog.innerHTML = "";
    rollForecast();
    applyMarketCycle();
    updateNodePositions();

    overlay.classList.add("hidden");
    overlayStats.classList.add("hidden");
    hudTop.classList.remove("hidden");
    tradePanel.classList.remove("hidden");
    tickerBar.classList.remove("hidden");

    log("Guild Charter active. Trade goods & intel with rival factions.", "info");
    syncUI();
  }

  function advanceCycle() {
    if (mode !== "playing") return;
    state.cycle += 1;
    state.cycleTimer = 0;
    if (checkEndCondition()) return;

    // Small passive intel generation every 2 cycles
    if (state.cycle % 2 === 1) {
      state.intel += 1;
    }
    applyMarketCycle();
    log("Market prices shifted for the new cycle.", "warn");
    syncUI();
  }

  function tradeGood(good, action) {
    if (mode !== "playing") return;
    const f = state.factions[state.selectedFaction];
    const basePrice = f.prices[good];
    const discount = Math.floor((f.trust - 40) / 10);
    const buyPrice = Math.max(5, basePrice - Math.max(0, discount));
    const sellPrice = Math.max(5, basePrice + Math.max(0, discount));

    if (action === "buy") {
      if (state.credits < buyPrice) {
        log(`Not enough credits for ${good.toUpperCase()}.`, "warn");
        return;
      }
      state.credits -= buyPrice;
      state.goods[good] += 1;
      state.tradesCompleted += 1;
      f.trust = Math.min(100, f.trust + 2);
      f.pulse = 1;
      spawnConvoy(f, false, good === "grain" ? "#69d88f" : good === "ore" ? "#f08c4b" : "#c084fc");
      spawnPopup(f.x, f.y - 34, `+1 ${good.toUpperCase()}`, "#bae6fd");
      log(`Bought 1 ${good.toUpperCase()} from ${f.short} for ${buyPrice} CR.`, "info");
    } else {
      if (state.goods[good] <= 0) {
        log(`No ${good.toUpperCase()} left to sell.`, "warn");
        return;
      }
      state.goods[good] -= 1;
      state.credits += sellPrice;
      state.tradesCompleted += 1;
      const trustGain = good === f.favorite ? 5 : 3;
      f.trust = Math.min(100, f.trust + trustGain);
      f.pulse = 1;
      spawnConvoy(f, true, "#f6c453");
      spawnPopup(f.x, f.y - 34, `+${sellPrice} CR`, "#f6c453");
      log(`Sold 1 ${good.toUpperCase()} to ${f.short} for ${sellPrice} CR (+${trustGain} Trust).`, "good");
    }

    checkEndCondition();
    syncUI();
  }

  function buyIntel() {
    if (mode !== "playing") return;
    const f = state.factions[state.selectedFaction];
    const cost = 45;
    if (state.credits < cost) {
      log("Need 45 CR to buy an Intel dossier.", "warn");
      return;
    }
    state.credits -= cost;
    state.intel += 1;
    f.intelKnown = true;
    f.pulse = 1;
    spawnConvoy(f, false, "#38bdf8");
    spawnPopup(f.x, f.y - 34, "+1 INTEL", "#38bdf8");
    log(`Bought Intel from ${f.short}. Market forecast revealed.`, "info");
    syncUI();
  }

  function shareIntel() {
    if (mode !== "playing") return;
    const f = state.factions[state.selectedFaction];
    if (state.intel <= 0) {
      log("No Intel packets available to share.", "warn");
      return;
    }
    state.intel -= 1;
    f.intelKnown = true;
    f.trust = Math.min(100, f.trust + 15);
    state.credits += 20;
    f.pulse = 1;
    spawnConvoy(f, true, "#38bdf8");
    spawnPopup(f.x, f.y - 34, "+15 TRUST / +20 CR", "#86efac");
    log(`Shared Intel with ${f.short}: +15 Trust, +20 CR.`, "good");
    checkEndCondition();
    syncUI();
  }

  function syncUI() {
    const f = state.factions[state.selectedFaction];
    if (!f) return;

    cycleVal.textContent = `${Math.min(state.cycle, MAX_CYCLES)} / ${MAX_CYCLES}`;
    creditsVal.textContent = state.credits;
    grainVal.textContent = state.goods.grain;
    oreVal.textContent = state.goods.ore;
    silkVal.textContent = state.goods.silk;
    intelVal.textContent = state.intel;
    goalFill.style.width = `${Math.min(100, (state.credits / GOAL_CREDITS) * 100)}%`;

    tabs.forEach((t, i) => t.classList.toggle("active", i === state.selectedFaction));
    factionName.textContent = f.name;
    factionDesc.textContent = f.desc;
    factionTrust.textContent = f.trust;

    intelStatus.textContent = f.intelKnown ? "VERIFIED" : "FOGGED";
    intelStatus.className = `tag ${f.intelKnown ? "known" : "unknown"}`;
    intelText.textContent = f.intelKnown
      ? f.secret
      : "Buy or share Intel to uncover next cycle's price shift.";

    buyIntelBtn.disabled = state.credits < 45;
    shareIntelBtn.disabled = state.intel <= 0;

    priceGrain.textContent = f.prices.grain;
    priceOre.textContent = f.prices.ore;
    priceSilk.textContent = f.prices.silk;

    const anyKnown = state.factions.some((fac) => fac.intelKnown);
    if (anyKnown && state.nextForecast) {
      const dirText = state.nextForecast.dir > 0 ? "surging ▲" : "falling ▼";
      forecastText.textContent = `Next cycle forecast: ${state.nextForecast.good.toUpperCase()} is ${dirText}.`;
    } else {
      forecastText.textContent = "Scout factions with Intel to reveal next cycle's market trends.";
    }
  }

  // Canvas interaction
  canvas.addEventListener("pointerdown", (e) => {
    if (mode !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    for (const f of state.factions) {
      const dx = mx - f.x;
      const dy = my - f.y;
      if (dx * dx + dy * dy <= 42 * 42) {
        state.selectedFaction = f.id;
        f.pulse = 0.8;
        syncUI();
        break;
      }
    }
  });

  // UI event bindings
  startBtn.addEventListener("click", startGame);
  nextCycleBtn.addEventListener("click", advanceCycle);
  buyIntelBtn.addEventListener("click", buyIntel);
  shareIntelBtn.addEventListener("click", shareIntel);

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      state.selectedFaction = Number(tab.dataset.faction);
      syncUI();
    });
  });

  document.querySelectorAll(".btn-mini").forEach((btn) => {
    btn.addEventListener("click", () => {
      tradeGood(btn.dataset.good, btn.dataset.action);
    });
  });

  window.addEventListener("resize", resize);

  // Rendering helpers
  function drawBackground() {
    const grad = ctx.createRadialGradient(
      width * 0.35,
      height * 0.45,
      60,
      width * 0.4,
      height * 0.5,
      Math.max(width, height) * 0.8
    );
    grad.addColorStop(0, "#10243d");
    grad.addColorStop(1, "#060d18");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle cartographic grid
    ctx.strokeStyle = "rgba(120, 175, 230, 0.06)";
    ctx.lineWidth = 1;
    const step = 48;
    ctx.beginPath();
    for (let x = 0; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Ambient stars/nodes
    state.stars.forEach((s) => {
      const alpha = s.a + Math.sin(elapsed * s.speed + s.x * 12) * 0.12;
      ctx.fillStyle = `rgba(186, 230, 253, ${Math.max(0.05, alpha)})`;
      ctx.beginPath();
      ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawLanes(hub) {
    state.factions.forEach((f) => {
      const selected = mode === "playing" && f.id === state.selectedFaction;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(f.x, f.y);
      ctx.strokeStyle = selected ? f.color : "rgba(148, 197, 255, 0.25)";
      ctx.lineWidth = selected ? 3 : 1.75;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -elapsed * (selected ? 28 : 14);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawNode(x, y, radius, color, title, sub, selected, trust) {
    // Glow
    const glow = ctx.createRadialGradient(x, y, radius * 0.4, x, y, radius * 1.9);
    glow.addColorStop(0, selected ? `${color}55` : `${color}28`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Trust arc
    if (typeof trust === "number") {
      ctx.beginPath();
      ctx.arc(x, y, radius + 7, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * trust) / 100);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    // Main circle
    ctx.fillStyle = "#0b1626";
    ctx.strokeStyle = selected ? "#ffffff" : color;
    ctx.lineWidth = selected ? 3 : 2.2;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Labels
    ctx.fillStyle = "#f1f5f9";
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, x, y + radius + 22);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(sub, x, y + radius + 37);
  }

  function drawConvoys() {
    state.convoys.forEach((c) => {
      const x = c.sx + (c.tx - c.sx) * c.t;
      const y = c.sy + (c.ty - c.sy) * c.t;
      ctx.fillStyle = c.color;
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  }

  function drawPopups() {
    state.popups.forEach((p) => {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    });
  }

  function update(dt) {
    elapsed += dt;

    if (mode === "playing") {
      state.cycleTimer += dt;
      cycleFill.style.width = `${Math.min(100, (state.cycleTimer / CYCLE_DURATION) * 100)}%`;
      if (state.cycleTimer >= CYCLE_DURATION) {
        advanceCycle();
      }
    }

    state.factions.forEach((f) => {
      if (f.pulse > 0) f.pulse = Math.max(0, f.pulse - dt * 2.5);
    });

    for (let i = state.convoys.length - 1; i >= 0; i--) {
      const c = state.convoys[i];
      c.t += dt / c.duration;
      if (c.t >= 1) state.convoys.splice(i, 1);
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.life -= dt;
      p.y -= dt * 26;
      if (p.life <= 0) state.popups.splice(i, 1);
    }
  }

  function render() {
    drawBackground();
    const hub = hubPosition();
    drawLanes(hub);
    drawConvoys();

    // Central Player Hub
    drawNode(hub.x, hub.y, 34, "#38bdf8", "Meridian Hub", `${state.credits} CR`, mode === "playing");

    // Faction Hubs
    state.factions.forEach((f) => {
      const selected = mode === "playing" && f.id === state.selectedFaction;
      const r = 28 + f.pulse * 5;
      drawNode(f.x, f.y, r, f.color, f.short, `Trust ${f.trust}`, selected, f.trust);
    });

    drawPopups();
  }

  // Single requestAnimationFrame loop
  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Init
  state.factions = createFactions();
  rollForecast();
  initStars();
  resize();
  requestAnimationFrame(loop);
})();
