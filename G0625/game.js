(() => {
  "use strict";

  const LOGICAL_W = 960;
  const LOGICAL_H = 540;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySubtitle = document.getElementById("overlaySubtitle");
  const overlayStats = document.getElementById("overlayStats");
  const startBtn = document.getElementById("startBtn");
  const retryBtn = document.getElementById("retryBtn");
  const tradePanel = document.getElementById("tradePanel");

  const cycleVal = document.getElementById("cycleVal");
  const creditsVal = document.getElementById("creditsVal");
  const grainVal = document.getElementById("grainVal");
  const oreVal = document.getElementById("oreVal");
  const silkVal = document.getElementById("silkVal");
  const intelVal = document.getElementById("intelVal");
  const hazardStatus = document.getElementById("hazardStatus");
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
  const sellOreBtn = document.querySelector('.btn-mini.sell[data-good="ore"]');

  const priceGrain = document.getElementById("priceGrain");
  const priceOre = document.getElementById("priceOre");
  const priceSilk = document.getElementById("priceSilk");
  const eventLog = document.getElementById("eventLog");
  const forecastText = document.getElementById("forecastText");
  const pointerReadout = document.getElementById("pointerReadout");
  const cycleFill = document.getElementById("cycleFill");

  // Constants
  const MAX_CYCLES = 12;
  const GOAL_CREDITS = 1000;
  const GOAL_TRUST = 80;
  const CYCLE_DURATION = 22;
  const GOODS = ["grain", "ore", "silk"];
  const BASE_PRICES = { grain: 20, ore: 38, silk: 62 };

  // Logical map layout (left 66% of the 960x540 playfield)
  const HUB_POS = { x: 325, y: 274 };

  // Low-contrast background island silhouettes (purely scenic)
  const ISLANDS = [
    { x: 115, y: 120, rx: 92, ry: 52 },
    { x: 138, y: 418, rx: 105, ry: 56 },
    { x: 522, y: 348, rx: 95, ry: 58 },
    { x: 332, y: 276, rx: 68, ry: 44 }
  ];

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
    // Structured tutorial challenge:
    // 0: Click Ironclad node to open diplomatic channel (first hint)
    // 1: Share Intel with Ironclad
    // 2: Sell Ore to Ironclad
    // 3: Complete — hazards become active
    tutorialStep: 0,
    hazardsActive: false,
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
        color: "#ff9b54",
        favorite: "ore",
        trust: 40,
        intelKnown: false,
        prices: { grain: 20, ore: 46, silk: 60 },
        secret: "",
        x: 155,
        y: 132,
        pulse: 0
      },
      {
        id: 1,
        name: "Aurelia Republic",
        short: "Aurelia",
        desc: "Agrarian league • Values Grain",
        color: "#4ade80",
        favorite: "grain",
        trust: 40,
        intelKnown: false,
        prices: { grain: 26, ore: 35, silk: 58 },
        secret: "",
        x: 148,
        y: 412,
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
        prices: { grain: 19, ore: 37, silk: 74 },
        secret: "",
        x: 520,
        y: 346,
        pulse: 0
      }
    ];
  }

  function initStars() {
    state.stars = [];
    for (let i = 0; i < 42; i++) {
      state.stars.push({
        x: Math.random() * LOGICAL_W,
        y: Math.random() * LOGICAL_H,
        r: Math.random() * 1.2 + 0.4,
        a: Math.random() * 0.25 + 0.08,
        speed: Math.random() * 1.2 + 0.4
      });
    }
  }

  function setupCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_H
    };
  }

  function rollForecast() {
    const good = GOODS[Math.floor(Math.random() * GOODS.length)];
    const dir = Math.random() < 0.55 ? 1 : -1;
    state.nextForecast = { good, dir };
    const goodLabel = good.toUpperCase();
    const verb = dir > 0 ? "surge (+35%)" : "drop (-25%)";
    state.factions.forEach((f) => {
      f.intelKnown = false;
      f.secret =
        f.id === 2
          ? `Rumor: ${goodLabel} will ${verb} next cycle.`
          : `Demand: ${f.short} stocks ${f.favorite.toUpperCase()}. ${goodLabel} to ${verb}.`;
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
        f.prices[g] = Math.max(8, Math.round(price * noise * (1 + trustBonus * 0.1)));
      });
    });
    rollForecast();
  }

  function log(msg, cls = "") {
    const div = document.createElement("div");
    div.className = `log-entry ${cls}`;
    div.textContent = `[C${state.cycle}] ${msg}`;
    eventLog.prepend(div);
    while (eventLog.children.length > 5) {
      eventLog.removeChild(eventLog.lastChild);
    }
  }

  function spawnPopup(x, y, text, color) {
    state.popups.push({ x, y, text, color, life: 1.15, maxLife: 1.15 });
  }

  function spawnConvoy(faction, outbound, color) {
    state.convoys.push({
      sx: outbound ? HUB_POS.x : faction.x,
      sy: outbound ? HUB_POS.y : faction.y,
      tx: outbound ? faction.x : HUB_POS.x,
      ty: outbound ? faction.y : HUB_POS.y,
      t: 0,
      duration: 0.85,
      color
    });
  }

  function advanceTutorial(completedStep) {
    if (state.tutorialStep !== completedStep) return;
    state.tutorialStep += 1;
    if (state.tutorialStep === 1) {
      log("Envoy reached. Next: click Share Intel to build Trust.", "info");
    } else if (state.tutorialStep === 2) {
      log("Trust gained! Next: click Sell Ore for profit.", "good");
    } else if (state.tutorialStep === 3) {
      state.hazardsActive = true;
      log("Tutorial complete! Full diplomacy open. Hazards now active.", "warn");
    }
    syncUI();
  }

  function checkEndCondition() {
    const allTrusted = state.factions.every((f) => f.trust >= GOAL_TRUST);
    if (state.credits >= GOAL_CREDITS) {
      endGame("Victory — Merchant Sovereign!", `Reached ${state.credits} Credits in Cycle ${state.cycle}.`);
      return true;
    }
    if (allTrusted) {
      endGame("Victory — Grand Accord!", `All factions reached ${GOAL_TRUST}+ Trust by Cycle ${state.cycle}.`);
      return true;
    }
    if (state.cycle > MAX_CYCLES) {
      endGame("Cycle 12 Ended", `Treasury: ${state.credits} CR. Reach ${GOAL_CREDITS} CR or ${GOAL_TRUST}+ Trust to win.`);
      return true;
    }
    return false;
  }

  function endGame(title, subtitle) {
    mode = "ended";
    tradePanel.classList.add("hidden");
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
    state.tutorialStep = 0;
    state.hazardsActive = false;
    state.factions = createFactions();
    state.convoys = [];
    state.popups = [];
    eventLog.innerHTML = "";
    rollForecast();
    applyMarketCycle();

    overlay.classList.add("hidden");
    overlayStats.classList.add("hidden");
    tradePanel.classList.remove("hidden");

    log("Tutorial: Click the Ironclad envoy to begin diplomacy.", "info");
    syncUI();
  }

  function advanceCycle() {
    if (mode !== "playing") return;
    state.cycle += 1;
    state.cycleTimer = 0;
    if (checkEndCondition()) return;
    if (state.cycle % 2 === 1) state.intel += 1;
    applyMarketCycle();

    // Hazards remain inactive during the tutorial
    if (state.hazardsActive && Math.random() < 0.35) {
      const target = state.factions[Math.floor(Math.random() * state.factions.length)];
      target.prices[target.favorite] = Math.round(target.prices[target.favorite] * 1.2);
      log(`Hazard: Trade disruption raised ${target.favorite.toUpperCase()} at ${target.short}.`, "warn");
    } else {
      log("Market prices shifted for the new cycle.", "warn");
    }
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
      spawnConvoy(f, false, good === "grain" ? "#4ade80" : good === "ore" ? "#ff9b54" : "#c084fc");
      spawnPopup(f.x, f.y - 34, `+1 ${good.toUpperCase()}`, "#bae6fd");
      log(`Bought 1 ${good.toUpperCase()} from ${f.short} (-${buyPrice} CR).`, "info");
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
      log(`Sold 1 ${good.toUpperCase()} to ${f.short} (+${sellPrice} CR).`, "good");
      if (good === "ore" && f.id === 0) advanceTutorial(2);
    }

    checkEndCondition();
    syncUI();
  }

  function buyIntel() {
    if (mode !== "playing") return;
    const f = state.factions[state.selectedFaction];
    if (state.credits < 45) {
      log("Need 45 CR to buy Intel.", "warn");
      return;
    }
    state.credits -= 45;
    state.intel += 1;
    f.intelKnown = true;
    f.pulse = 1;
    spawnConvoy(f, false, "#38bdf8");
    spawnPopup(f.x, f.y - 34, "+1 INTEL", "#38bdf8");
    log(`Bought Intel from ${f.short}.`, "info");
    syncUI();
  }

  function shareIntel() {
    if (mode !== "playing") return;
    const f = state.factions[state.selectedFaction];
    if (state.intel <= 0) {
      log("No Intel packets to share.", "warn");
      return;
    }
    state.intel -= 1;
    f.intelKnown = true;
    f.trust = Math.min(100, f.trust + 15);
    state.credits += 20;
    f.pulse = 1;
    spawnConvoy(f, true, "#38bdf8");
    spawnPopup(f.x, f.y - 34, "+15 TRUST / +20 CR", "#86efac");
    log(`Shared Intel with ${f.short}: +15 Trust.`, "good");
    advanceTutorial(1);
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

    hazardStatus.textContent = state.hazardsActive ? "ACTIVE" : "STANDBY";
    hazardStatus.className = `value ${state.hazardsActive ? "active-hazard" : "muted-val"}`;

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

    // Highlight active tutorial button
    shareIntelBtn.classList.toggle("hint-pulse", mode === "playing" && state.tutorialStep === 1);
    if (sellOreBtn) {
      sellOreBtn.classList.toggle("hint-pulse", mode === "playing" && state.tutorialStep === 2);
    }

    priceGrain.textContent = f.prices.grain;
    priceOre.textContent = f.prices.ore;
    priceSilk.textContent = f.prices.silk;

    const anyKnown = state.factions.some((fac) => fac.intelKnown);
    if (anyKnown && state.nextForecast) {
      const dirText = state.nextForecast.dir > 0 ? "surging ▲" : "falling ▼";
      forecastText.textContent = `Next: ${state.nextForecast.good.toUpperCase()} ${dirText}`;
    } else {
      forecastText.textContent = "Scout factions to reveal trends.";
    }
  }

  // Pointer mapping through boundingClientRect -> logical 960x540 space
  canvas.addEventListener("pointermove", (e) => {
    const p = toLogicalCoords(e.clientX, e.clientY);
    pointerReadout.textContent = `PTR (${Math.round(p.x)}, ${Math.round(p.y)})`;
  });

  canvas.addEventListener("pointerleave", () => {
    pointerReadout.textContent = "PTR (—, —)";
  });

  canvas.addEventListener("pointerdown", (e) => {
    const p = toLogicalCoords(e.clientX, e.clientY);
    pointerReadout.textContent = `PTR (${Math.round(p.x)}, ${Math.round(p.y)})`;
    if (mode !== "playing") return;
    for (const f of state.factions) {
      const dx = p.x - f.x;
      const dy = p.y - f.y;
      if (dx * dx + dy * dy <= 44 * 44) {
        state.selectedFaction = f.id;
        f.pulse = 0.85;
        if (f.id === 0) advanceTutorial(0);
        syncUI();
        break;
      }
    }
  });

  startBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", startGame);
  nextCycleBtn.addEventListener("click", advanceCycle);
  buyIntelBtn.addEventListener("click", buyIntel);
  shareIntelBtn.addEventListener("click", shareIntel);

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      state.selectedFaction = Number(tab.dataset.faction);
      if (state.selectedFaction === 0) advanceTutorial(0);
      syncUI();
    });
  });

  document.querySelectorAll(".btn-mini").forEach((btn) => {
    btn.addEventListener("click", () => tradeGood(btn.dataset.good, btn.dataset.action));
  });

  window.addEventListener("resize", setupCanvas);

  // Low-contrast diplomatic sea & archipelago background
  function drawBackground() {
    const grad = ctx.createRadialGradient(325, 274, 40, 400, 270, 680);
    grad.addColorStop(0, "#0f2033");
    grad.addColorStop(1, "#060c15");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle diplomatic treaty rings centered on Meridian Hub
    ctx.strokeStyle = "rgba(125, 165, 210, 0.06)";
    ctx.lineWidth = 1;
    [95, 180, 260].forEach((r) => {
      ctx.beginPath();
      ctx.arc(HUB_POS.x, HUB_POS.y, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Low-contrast compass rose
    ctx.strokeStyle = "rgba(125, 165, 210, 0.05)";
    ctx.beginPath();
    ctx.moveTo(HUB_POS.x - 280, HUB_POS.y);
    ctx.lineTo(HUB_POS.x + 280, HUB_POS.y);
    ctx.moveTo(HUB_POS.x, HUB_POS.y - 220);
    ctx.lineTo(HUB_POS.x, HUB_POS.y + 220);
    ctx.stroke();

    // Soft island silhouettes (muted so foreground nodes pop with contrast)
    ISLANDS.forEach((isl) => {
      ctx.fillStyle = "rgba(22, 38, 58, 0.55)";
      ctx.beginPath();
      ctx.ellipse(isl.x, isl.y, isl.rx, isl.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Subtle divider for reserved trade panel area
    ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(646, 12);
    ctx.lineTo(646, LOGICAL_H - 12);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ambient background stars
    state.stars.forEach((s) => {
      const alpha = s.a + Math.sin(elapsed * s.speed + s.x * 0.02) * 0.06;
      ctx.fillStyle = `rgba(186, 230, 253, ${Math.max(0.04, alpha)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawCornerMarkers() {
    const len = 14;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, len); ctx.lineTo(2, 2); ctx.lineTo(len, 2);
    ctx.moveTo(LOGICAL_W - len, 2); ctx.lineTo(LOGICAL_W - 2, 2); ctx.lineTo(LOGICAL_W - 2, len);
    ctx.moveTo(2, LOGICAL_H - len); ctx.lineTo(2, LOGICAL_H - 2); ctx.lineTo(len, LOGICAL_H - 2);
    ctx.moveTo(LOGICAL_W - len, LOGICAL_H - 2); ctx.lineTo(LOGICAL_W - 2, LOGICAL_H - 2); ctx.lineTo(LOGICAL_W - 2, LOGICAL_H - len);
    ctx.stroke();

    ctx.fillStyle = "rgba(186, 230, 253, 0.42)";
    ctx.font = "600 10px ui-monospace, Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillText("0,0", 8, 16);
    ctx.fillText("0,540", 8, LOGICAL_H - 8);
    ctx.textAlign = "right";
    ctx.fillText("960,0", LOGICAL_W - 8, 16);
    ctx.fillText("960,540", LOGICAL_W - 8, LOGICAL_H - 8);
  }

  function drawLanes() {
    state.factions.forEach((f) => {
      const selected = mode === "playing" && f.id === state.selectedFaction;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(HUB_POS.x, HUB_POS.y);
      ctx.lineTo(f.x, f.y);
      ctx.strokeStyle = selected ? f.color : "rgba(180, 210, 245, 0.34)";
      ctx.lineWidth = selected ? 3.2 : 2;
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -elapsed * (selected ? 26 : 12);
      ctx.stroke();
      ctx.restore();
    });
  }

  // High-contrast interactive embassy / hub nodes
  function drawNode(x, y, radius, color, title, sub, selected, trust) {
    // High-contrast shadow plate
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.arc(x, y + 4, radius + 3, 0, Math.PI * 2);
    ctx.fill();

    // Trust arc
    if (typeof trust === "number") {
      ctx.beginPath();
      ctx.arc(x, y, radius + 8, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * trust) / 100);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Crisp outer rim
    ctx.fillStyle = "#102238";
    ctx.strokeStyle = selected ? "#ffffff" : color;
    ctx.lineWidth = selected ? 3.5 : 2.8;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner bright crest dot
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();

    // Labels with subtle dark backing for contrast
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(title, x, y + radius + 22);

    ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(sub, x, y + radius + 36);
  }

  // First-interaction hint directly on canvas; disappears automatically after success
  function drawTutorialHint() {
    if (mode !== "playing" || state.tutorialStep !== 0) return;
    const f = state.factions[0];
    const pulse = 1 + Math.sin(elapsed * 5) * 0.14;

    ctx.save();
    ctx.strokeStyle = "#f6c453";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 40 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Short hint pill
    const bx = f.x + 48;
    const by = f.y - 16;
    ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
    ctx.strokeStyle = "#f6c453";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, 128, 30, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fde68a";
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("1. Click Ironclad", bx + 64, by + 19);
    ctx.restore();
  }

  function drawConvoys() {
    state.convoys.forEach((c) => {
      const x = c.sx + (c.tx - c.sx) * c.t;
      const y = c.sy + (c.ty - c.sy) * c.t;
      ctx.fillStyle = c.color;
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  }

  function drawPopups() {
    state.popups.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    });
  }

  function update(dt) {
    elapsed += dt;
    // Keep auto-cycle paused during tutorial so players learn at their own pace
    if (mode === "playing" && state.tutorialStep >= 3) {
      state.cycleTimer += dt;
      cycleFill.style.width = `${Math.min(100, (state.cycleTimer / CYCLE_DURATION) * 100)}%`;
      if (state.cycleTimer >= CYCLE_DURATION) advanceCycle();
    } else {
      cycleFill.style.width = "0%";
    }

    state.factions.forEach((f) => {
      if (f.pulse > 0) f.pulse = Math.max(0, f.pulse - dt * 2.5);
    });
    for (let i = state.convoys.length - 1; i >= 0; i--) {
      state.convoys[i].t += dt / state.convoys[i].duration;
      if (state.convoys[i].t >= 1) state.convoys.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.life -= dt;
      p.y -= dt * 24;
      if (p.life <= 0) state.popups.splice(i, 1);
    }
  }

  function render() {
    drawBackground();
    drawLanes();
    drawConvoys();
    drawNode(HUB_POS.x, HUB_POS.y, 32, "#38bdf8", "Meridian Hub", `${state.credits} CR`, mode === "playing");
    state.factions.forEach((f) => {
      const selected = mode === "playing" && f.id === state.selectedFaction;
      drawNode(f.x, f.y, 26 + f.pulse * 4, f.color, f.short, `Trust ${f.trust}`, selected, f.trust);
    });
    drawTutorialHint();
    drawPopups();
    drawCornerMarkers();
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.G0625_checkCorners = () => {
    const r = canvas.getBoundingClientRect();
    return {
      rect: { width: Math.round(r.width), height: Math.round(r.height) },
      topLeft: toLogicalCoords(r.left, r.top),
      topRight: toLogicalCoords(r.right, r.top),
      bottomLeft: toLogicalCoords(r.left, r.bottom),
      bottomRight: toLogicalCoords(r.right, r.bottom)
    };
  };

  state.factions = createFactions();
  rollForecast();
  initStars();
  setupCanvas();
  requestAnimationFrame(loop);
})();
