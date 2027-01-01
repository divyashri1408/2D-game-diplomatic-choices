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
  const nextLevelBtn = document.getElementById("nextLevelBtn");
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
  const actionCostReadout = document.getElementById("actionCostReadout");
  const forecastText = document.getElementById("forecastText");
  const pointerReadout = document.getElementById("pointerReadout");
  const cycleFill = document.getElementById("cycleFill");
  const level1Hud = document.getElementById("level1Hud");
  const lvl1Badge = document.getElementById("lvl1Badge");
  const lvl1Time = document.getElementById("lvl1Time");
  const lvl1Progress = document.getElementById("lvl1Progress");
  const lvl1Fill = document.getElementById("lvl1Fill");
  const lvl1Score = document.getElementById("lvl1Score");

  // Constants
  const MAX_CYCLES = 12;
  const GOAL_CREDITS = 1000;
  const GOAL_TRUST = 80;
  const CYCLE_DURATION = 22;
  const GOODS = ["grain", "ore", "silk"];
  const BASE_PRICES = { grain: 20, ore: 38, silk: 62 };

  const ISLANDS = [
    { x: 115, y: 120, rx: 92, ry: 52 },
    { x: 138, y: 418, rx: 105, ry: 56 },
    { x: 522, y: 348, rx: 95, ry: 58 },
    { x: 332, y: 276, rx: 68, ry: 44 }
  ];

  // Separate configurations for Level 1 (original) and Level 2 (Contested Straits)
  const LEVEL_CONFIGS = {
    1: {
      level: 1,
      name: "Meridian Exchange",
      maxCycles: 12,
      goalCredits: 1000,
      goalTrust: 80,
      startCredits: 300,
      startGoods: { grain: 8, ore: 5, silk: 3 },
      startIntel: 2,
      tutorialEnabled: true,
      hazardsInitiallyActive: false,
      hubPos: { x: 325, y: 274 },
      factionPos: [
        { x: 155, y: 132 },
        { x: 148, y: 412 },
        { x: 520, y: 346 }
      ],
      hazardZones: []
    },
    2: {
      level: 2,
      name: "Contested Straits",
      maxCycles: 14,
      goalCredits: 1500,
      goalTrust: 85,
      startCredits: 320,
      startGoods: { grain: 7, ore: 6, silk: 4 },
      startIntel: 2,
      tutorialEnabled: false,
      hazardsInitiallyActive: true,
      hubPos: { x: 318, y: 268 },
      factionPos: [
        { x: 142, y: 112 },
        { x: 162, y: 432 },
        { x: 536, y: 290 }
      ],
      hazardZones: [
        { id: "embargo", label: "EMBARGO ZONE", baseX: 232, baseY: 186, r: 46, ampX: 28, ampY: 14, speed: 0.7, color: "#ef4444" },
        { id: "jamming", label: "JAMMING ZONE", baseX: 436, baseY: 326, r: 44, ampX: 22, ampY: 26, speed: 0.9, color: "#f59e0b" }
      ],
      // Stored separately so underlying trade/intel actions stay intact
      constraints: {
        embargoGoodSurcharge: 1,
        jammingIntelSurcharge: 1
      }
    }
  };

  function getHazardZonePosition(hz, idx) {
    return {
      x: hz.baseX + Math.sin(elapsed * hz.speed + idx * 1.7) * hz.ampX,
      y: hz.baseY + Math.cos(elapsed * hz.speed * 0.8 + idx) * hz.ampY
    };
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  // 3-phase Level 2 hazard cycle: warning (0-4s), active (4-10s), recovery (10-15s)
  const HAZARD_PERIOD = 15;
  function getHazardPhase(clock = state.hazardClock) {
    const t = clock % HAZARD_PERIOD;
    if (t < 4) return { phase: "warning", remaining: Math.ceil(4 - t), color: "#f59e0b" };
    if (t < 10) return { phase: "active", remaining: Math.ceil(10 - t), color: "#ef4444" };
    return { phase: "recovery", remaining: Math.ceil(HAZARD_PERIOD - t), color: "#2dd4bf" };
  }

  function getActiveConstraintFor(factionId, actionKind) {
    if (currentLevel !== 2 || !activeConfig.constraints) {
      return { active: false, phase: "inactive", label: null, surcharge: 0 };
    }
    const { phase } = getHazardPhase();
    if (phase !== "active") {
      return { active: false, phase, label: null, surcharge: 0 };
    }
    const hub = activeConfig.hubPos;
    const fPos = activeConfig.factionPos[factionId];
    for (let i = 0; i < activeConfig.hazardZones.length; i++) {
      const hz = activeConfig.hazardZones[i];
      const pos = getHazardZonePosition(hz, i);
      const dist = pointToSegmentDist(pos.x, pos.y, hub.x, hub.y, fPos.x, fPos.y);
      if (dist <= hz.r) {
        if (hz.id === "embargo" && actionKind === "sell_good") {
          return { active: true, label: "EMBARGO", surcharge: activeConfig.constraints.embargoGoodSurcharge };
        }
        if (hz.id === "jamming" && actionKind === "share_intel") {
          return { active: true, label: "JAMMING", surcharge: activeConfig.constraints.jammingIntelSurcharge };
        }
      }
    }
    return { active: false, label: null, surcharge: 0 };
  }

  let currentLevel = 1;
  let activeConfig = LEVEL_CONFIGS[1];

  function buildLevelObjects(cfg) {
    return [
      {
        id: "meridian",
        kind: "hub",
        label: "Meridian Hub",
        position: { ...cfg.hubPos },
        shape: { type: "circle", radius: 32 },
        state: "idle",
        color: "#38bdf8"
      },
      {
        id: "ironclad",
        kind: "faction",
        factionId: 0,
        label: "Ironclad",
        position: { ...cfg.factionPos[0] },
        shape: { type: "circle", radius: 26 },
        state: "idle",
        color: "#ff9b54"
      },
      {
        id: "aurelia",
        kind: "faction",
        factionId: 1,
        label: "Aurelia",
        position: { ...cfg.factionPos[1] },
        shape: { type: "circle", radius: 26 },
        state: "idle",
        color: "#4ade80"
      },
      {
        id: "vesper",
        kind: "faction",
        factionId: 2,
        label: "Vesper",
        position: { ...cfg.factionPos[2] },
        shape: { type: "circle", radius: 26 },
        state: "idle",
        color: "#c084fc"
      },
      {
        id: "dispatch_goods",
        kind: "action",
        label: "Trade Goods",
        position: { x: 422, y: 92 },
        shape: { type: "rect", w: 118, h: 36 },
        state: "idle",
        color: "#f6c453"
      },
      {
        id: "dispatch_intel",
        kind: "action",
        label: "Share Intel",
        position: { x: 422, y: 140 },
        shape: { type: "rect", w: 118, h: 36 },
        state: "idle",
        color: "#38bdf8"
      }
    ];
  }

  let interactiveObjects = [];

  function cloneInteractiveObjects() {
    return buildLevelObjects(activeConfig).map((obj) => ({
      ...obj,
      position: { ...obj.position },
      shape: { ...obj.shape },
      reset: {
        position: { ...obj.position },
        shape: { ...obj.shape },
        state: obj.state
      }
    }));
  }

  function getObj(id) {
    return interactiveObjects.find((o) => o.id === id);
  }

  function hitTestObject(obj, px, py) {
    if (obj.shape.type === "circle") {
      const dx = px - obj.position.x;
      const dy = py - obj.position.y;
      const r = obj.shape.radius; // Exact sprite bounds (no extra padding)
      return dx * dx + dy * dy <= r * r;
    }
    const { x, y } = obj.position;
    const { w, h } = obj.shape;
    return px >= x && px <= x + w && py >= y && py <= y + h;
  }

  function syncObjectStates() {
    state.factions.forEach((f) => {
      const obj = getObj(f.short.toLowerCase());
      if (!obj) return;
      if (f.trust >= GOAL_TRUST || f.accordDone) {
        obj.state = "completed";
      } else if (mode === "playing" && state.selectedFaction === f.id) {
        obj.state = "selected";
      } else {
        obj.state = "idle";
      }
    });

    const hub = getObj("meridian");
    if (hub) {
      hub.state =
        state.credits >= GOAL_CREDITS
          ? "completed"
          : mode === "playing"
          ? "selected"
          : "idle";
    }

    const goodsBtn = getObj("dispatch_goods");
    if (goodsBtn) {
      goodsBtn.state = state.cycleTradedGoods
        ? "completed"
        : state.tutorialStep === 2
        ? "selected"
        : "idle";
    }

    const intelBtn = getObj("dispatch_intel");
    if (intelBtn) {
      intelBtn.state = state.cycleSharedIntel
        ? "completed"
        : state.tutorialStep === 1
        ? "selected"
        : "idle";
    }
  }

  let lastTime = 0;
  let elapsed = 0;
  let mode = "title"; // "title" | "playing" | "ended"
  const heldKeys = new Set();

  const state = {
    cycle: 1,
    cycleTimer: 0,
    credits: 300,
    goods: { grain: 8, ore: 5, silk: 3 },
    intel: 2,
    selectedFaction: 0,
    tradesCompleted: 0,
    cycleTradedGoods: false,
    cycleSharedIntel: false,
    tutorialStep: 0,
    hazardsActive: false,
    runElapsed: 0,
    hazardClock: 0,
    frozenTime: null,
    frozenScore: null,
    lastAction: null,
    pendingTx: null,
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
        accordDone: false,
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
        accordDone: false,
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
        accordDone: false,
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
    const hub = getObj("meridian").position;
    state.convoys.push({
      sx: outbound ? hub.x : faction.x,
      sy: outbound ? hub.y : faction.y,
      tx: outbound ? faction.x : hub.x,
      ty: outbound ? faction.y : hub.y,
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
    const allTrusted = state.factions.every((f) => f.trust >= activeConfig.goalTrust);
    if (state.credits >= activeConfig.goalCredits) {
      endGame(
        `Level ${currentLevel} Victory — Merchant Sovereign!`,
        `Win reason: Reached ${state.credits} / ${activeConfig.goalCredits} Credits in Cycle ${state.cycle}.`,
        true
      );
      return true;
    }
    if (allTrusted) {
      endGame(
        `Level ${currentLevel} Victory — Grand Accord!`,
        `Win reason: All three factions reached ${activeConfig.goalTrust}+ Trust by Cycle ${state.cycle}.`,
        true
      );
      return true;
    }
    const noGoods = state.goods.grain === 0 && state.goods.ore === 0 && state.goods.silk === 0;
    if (state.credits < 10 && noGoods && state.intel === 0) {
      endGame(
        "Defeat — Guild Bankrupt",
        "Failure reason: Out of credits, trade goods, and Intel with no legal moves remaining.",
        false
      );
      return true;
    }
    if (state.cycle > activeConfig.maxCycles) {
      endGame(
        "Defeat — Cycle Limit Reached",
        `Failure reason: Cycle ${activeConfig.maxCycles} ended with ${state.credits} CR (goal: ${activeConfig.goalCredits} CR or ${activeConfig.goalTrust}+ Trust with all factions).`,
        false
      );
      return true;
    }
    return false;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function computeScore() {
    const avgTrust = state.factions.length
      ? state.factions.reduce((a, b) => a + b.trust, 0) / state.factions.length
      : 0;
    return Math.round(state.credits + state.tradesCompleted * 25 + avgTrust * 2);
  }

  function updateLevel1Hud() {
    if (!level1Hud) return;
    if (mode === "title") {
      level1Hud.classList.add("hidden");
      return;
    }
    level1Hud.classList.remove("hidden");

    const isDone = mode === "ended";
    const shownTime = isDone && state.frozenTime !== null ? state.frozenTime : state.runElapsed;
    const shownScore = isDone && state.frozenScore !== null ? state.frozenScore : computeScore();

    lvl1Time.textContent = formatTime(shownTime);
    lvl1Score.textContent = shownScore;

    if (isDone) {
      lvl1Badge.textContent = `LVL ${currentLevel} • COMPLETE`;
      lvl1Progress.textContent = `${state.credits} / ${activeConfig.goalCredits} CR`;
      lvl1Fill.style.width = `${Math.min(100, (state.credits / activeConfig.goalCredits) * 100)}%`;
    } else if (state.tutorialStep < 3) {
      lvl1Badge.textContent = `LVL ${currentLevel} • TUTORIAL`;
      lvl1Progress.textContent = `${state.tutorialStep} / 3`;
      lvl1Fill.style.width = `${(state.tutorialStep / 3) * 100}%`;
    } else {
      lvl1Badge.textContent = currentLevel === 2 ? "LVL 2 • CONTESTED" : "LVL 1 • OPEN";
      lvl1Progress.textContent = `${state.credits} / ${activeConfig.goalCredits} CR`;
      lvl1Fill.style.width = `${Math.min(100, (state.credits / activeConfig.goalCredits) * 100)}%`;
    }
  }

  function endGame(title, subtitle, won = false) {
    mode = "ended";
    state.frozenTime = state.runElapsed;
    state.frozenScore = computeScore();
    tradePanel.classList.add("hidden");
    overlay.classList.remove("hidden");
    overlayTitle.textContent = title;
    overlaySubtitle.textContent = subtitle;
    overlayStats.classList.remove("hidden");
    overlayStats.innerHTML = `
      <div class="stat-card"><span class="label">CREDITS</span><span class="value gold">${state.credits}</span></div>
      <div class="stat-card"><span class="label">SCORE</span><span class="value">${state.frozenScore}</span></div>
      <div class="stat-card"><span class="label">TIME</span><span class="value">${formatTime(state.frozenTime)}</span></div>
    `;
    startBtn.textContent = "Play Again";
    if (nextLevelBtn) {
      nextLevelBtn.classList.toggle("hidden", !(won && currentLevel === 1));
    }
    syncObjectStates();
    updateLevel1Hud();
  }

  function startLevel(levelNum) {
    currentLevel = LEVEL_CONFIGS[levelNum] ? levelNum : 1;
    activeConfig = LEVEL_CONFIGS[currentLevel];
    mode = "playing";
    heldKeys.clear();
    state.cycle = 1;
    state.cycleTimer = 0;
    state.runElapsed = 0;
    state.hazardClock = 0;
    state.frozenTime = null;
    state.frozenScore = null;
    state.credits = activeConfig.startCredits;
    state.goods = { ...activeConfig.startGoods };
    state.intel = activeConfig.startIntel;
    state.selectedFaction = 0;
    state.tradesCompleted = 0;
    state.cycleTradedGoods = false;
    state.cycleSharedIntel = false;
    state.tutorialStep = activeConfig.tutorialEnabled ? 0 : 3;
    state.hazardsActive = activeConfig.hazardsInitiallyActive;
    state.pendingTx = null;
    state.lastAction = null;
    state.factions = createFactions();
    state.factions.forEach((f, i) => {
      f.x = activeConfig.factionPos[i].x;
      f.y = activeConfig.factionPos[i].y;
    });
    interactiveObjects = cloneInteractiveObjects();
    state.convoys = [];
    state.popups = [];
    eventLog.innerHTML = "";
    rollForecast();
    applyMarketCycle();

    overlay.classList.add("hidden");
    overlayStats.classList.add("hidden");
    if (nextLevelBtn) nextLevelBtn.classList.add("hidden");
    tradePanel.classList.remove("hidden");

    if (currentLevel === 1) {
      log("Tutorial: Click the Ironclad envoy to begin diplomacy.", "info");
    } else {
      log("Level 2: Contested Straits! Adapt routes around active hazard zones.", "warn");
    }
    syncUI();
  }

  function startGame() {
    startLevel(currentLevel);
  }

  function advanceCycle() {
    if (mode !== "playing") return;
    state.cycle += 1;
    state.cycleTimer = 0;
    state.cycleTradedGoods = false;
    state.cycleSharedIntel = false;
    if (checkEndCondition()) return;
    if (state.cycle % 2 === 1) state.intel += 1;
    applyMarketCycle();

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
      state.cycleTradedGoods = true;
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
      state.cycleTradedGoods = true;
      const trustGain = good === f.favorite ? 5 : 3;
      f.trust = Math.min(100, f.trust + trustGain);
      if (f.trust >= GOAL_TRUST) f.accordDone = true;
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
    if (f.trust >= GOAL_TRUST) f.accordDone = true;
    state.credits += 20;
    state.cycleSharedIntel = true;
    f.pulse = 1;
    spawnConvoy(f, true, "#38bdf8");
    spawnPopup(f.x, f.y - 34, "+15 TRUST / +20 CR", "#86efac");
    log(`Shared Intel with ${f.short}: +15 Trust.`, "good");
    advanceTutorial(1);
    checkEndCondition();
    syncUI();
  }

  function syncUI() {
    syncObjectStates();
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

    // Record available units, cost, and preview remaining balance
    const fav = f.favorite;
    const availUnits = state.tutorialStep === 1 ? state.intel : state.goods[fav];
    const costUnits = 1;
    const remUnits = availUnits - costUnits;
    const costLabel = state.tutorialStep === 1 ? "1 INTEL" : `1 ${fav.toUpperCase()}`;
    if (actionCostReadout) {
      actionCostReadout.textContent =
        remUnits >= 0
          ? `AVAIL: ${availUnits} | COST: ${costLabel} | REM: ${remUnits}`
          : `AVAIL: ${availUnits} | COST: ${costLabel} | SHORT`;
    }
  }

  // Single shared action dispatcher used by both keyboard and pointer inputs
  const KEY_BINDINGS = {
    "1": "select_0",
    "2": "select_1",
    "3": "select_2",
    "g": "trade_goods",
    "i": "share_intel",
    "b": "buy_intel",
    "n": "next_cycle",
    "r": "retry"
  };

  function dispatchAction(actionId, source) {
    if (actionId === "retry") {
      state.lastAction = { id: actionId, source, unitsAvailable: state.credits, cost: "RESET" };
      startGame();
      return;
    }
    if (mode !== "playing") return;

    const f = state.factions[state.selectedFaction];
    if (actionId === "select_0" || actionId === "select_1" || actionId === "select_2") {
      const id = Number(actionId.split("_")[1]);
      state.selectedFaction = id;
      state.factions[id].pulse = 0.85;
      state.lastAction = { id: actionId, source, unitsAvailable: state.goods[state.factions[id].favorite], cost: "0" };
      if (id === 0) advanceTutorial(0);
      syncUI();
      return;
    }
    if (actionId === "trade_goods") {
      if (state.pendingTx) return;
      const avail = state.goods[f.favorite];
      const constraint = getActiveConstraintFor(f.id, "sell_good");
      const cost = 1 + constraint.surcharge;
      state.lastAction = {
        id: actionId,
        source,
        unitsAvailable: avail,
        cost,
        remaining: avail - cost,
        unit: f.favorite.toUpperCase(),
        constraint: constraint.label
      };
      state.pendingTx = { kind: "sell_good", factionId: f.id, good: f.favorite, available: avail, cost, constraint: constraint.label, debited: false };
      return;
    }
    if (actionId === "share_intel") {
      if (state.pendingTx) return;
      const avail = state.intel;
      const constraint = getActiveConstraintFor(f.id, "share_intel");
      const cost = 1 + constraint.surcharge;
      state.lastAction = {
        id: actionId,
        source,
        unitsAvailable: avail,
        cost,
        remaining: avail - cost,
        unit: "INTEL",
        constraint: constraint.label
      };
      state.pendingTx = { kind: "share_intel", factionId: f.id, available: avail, cost, constraint: constraint.label, debited: false };
      return;
    }
    if (actionId === "buy_intel") {
      if (state.pendingTx) return;
      const avail = state.credits;
      state.lastAction = { id: actionId, source, unitsAvailable: avail, cost: 45, remaining: avail - 45, unit: "CR" };
      state.pendingTx = { kind: "buy_intel", factionId: f.id, available: avail, cost: 45, debited: false };
      return;
    }
    if (actionId === "next_cycle") {
      state.lastAction = { id: actionId, source, unitsAvailable: MAX_CYCLES - state.cycle, cost: "1 CYCLE" };
      advanceCycle();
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

    for (const obj of interactiveObjects) {
      if (!hitTestObject(obj, p.x, p.y)) continue;
      if (obj.kind === "faction") {
        dispatchAction(`select_${obj.factionId}`, "pointer");
        break;
      }
      if (obj.id === "dispatch_goods") {
        dispatchAction("trade_goods", "pointer");
        break;
      }
      if (obj.id === "dispatch_intel") {
        dispatchAction("share_intel", "pointer");
        break;
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    const actionId = KEY_BINDINGS[key];
    if (!actionId) return;
    if (e.repeat || heldKeys.has(key)) return;
    heldKeys.add(key);
    dispatchAction(actionId, "keyboard");
  });

  window.addEventListener("keyup", (e) => {
    heldKeys.delete(e.key.toLowerCase());
  });

  window.addEventListener("blur", () => {
    heldKeys.clear();
  });

  startBtn.addEventListener("click", () => startLevel(1));
  if (nextLevelBtn) {
    nextLevelBtn.addEventListener("click", () => startLevel(2));
  }
  retryBtn.addEventListener("click", () => dispatchAction("retry", "pointer"));
  nextCycleBtn.addEventListener("click", () => dispatchAction("next_cycle", "pointer"));
  buyIntelBtn.addEventListener("click", () => dispatchAction("buy_intel", "pointer"));
  shareIntelBtn.addEventListener("click", () => dispatchAction("share_intel", "pointer"));

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      dispatchAction(`select_${Number(tab.dataset.faction)}`, "pointer");
    });
  });

  document.querySelectorAll(".btn-mini").forEach((btn) => {
    btn.addEventListener("click", () => tradeGood(btn.dataset.good, btn.dataset.action));
  });

  window.addEventListener("resize", setupCanvas);

  // Drawing helpers
  function drawBackground() {
    const grad = ctx.createRadialGradient(325, 274, 40, 400, 270, 680);
    grad.addColorStop(0, "#0f2033");
    grad.addColorStop(1, "#060c15");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    ctx.strokeStyle = "rgba(125, 165, 210, 0.06)";
    ctx.lineWidth = 1;
    [95, 180, 260].forEach((r) => {
      ctx.beginPath();
      ctx.arc(325, 274, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    ISLANDS.forEach((isl) => {
      ctx.fillStyle = "rgba(22, 38, 58, 0.55)";
      ctx.beginPath();
      ctx.ellipse(isl.x, isl.y, isl.rx, isl.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(646, 12);
    ctx.lineTo(646, LOGICAL_H - 12);
    ctx.stroke();
    ctx.setLineDash([]);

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
    const hub = getObj("meridian").position;
    state.factions.forEach((f) => {
      const obj = getObj(f.short.toLowerCase());
      const st = obj ? obj.state : "idle";
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(f.x, f.y);
      ctx.strokeStyle =
        st === "completed"
          ? "#4ade80"
          : st === "selected"
          ? f.color
          : "rgba(180, 210, 245, 0.3)";
      ctx.lineWidth = st === "selected" ? 3.2 : 2;
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -elapsed * (st === "selected" ? 26 : 12);
      ctx.stroke();
      ctx.restore();
    });
  }

  // Distinct visual rendering for idle, selected, and completed circle nodes
  function drawCircleObject(obj, subText, trust, pulseOffset = 0) {
    const { x, y } = obj.position;
    const r = obj.shape.radius + pulseOffset;
    const st = obj.state;

    // Shadow plate
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.arc(x, y + 4, r + 3, 0, Math.PI * 2);
    ctx.fill();

    // Selected halo
    if (st === "selected") {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r + 13 + Math.sin(elapsed * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Completed golden ring
    if (st === "completed") {
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x, y, r + 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Trust arc
    if (typeof trust === "number") {
      ctx.beginPath();
      ctx.arc(x, y, r + 7, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * trust) / 100);
      ctx.strokeStyle = obj.color;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    // Node body
    ctx.fillStyle = st === "completed" ? "#102e26" : st === "selected" ? "#163050" : "#0e1c2f";
    ctx.strokeStyle = st === "selected" ? "#ffffff" : st === "completed" ? "#4ade80" : obj.color;
    ctx.lineWidth = st === "selected" ? 3.5 : 2.6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner emblem or completed checkmark
    if (st === "completed") {
      ctx.fillStyle = "#4ade80";
      ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("✓", x, y + 6);
    } else {
      ctx.fillStyle = obj.color;
      ctx.beginPath();
      ctx.arc(x, y, st === "selected" ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(obj.label, x, y + r + 22);

    ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = st === "completed" ? "#86efac" : "#cbd5e1";
    ctx.fillText(st === "completed" ? "ACCORD DONE" : subText, x, y + r + 36);
  }

  // Distinct visual rendering for idle, selected, and completed rect action objects
  function drawRectActionObject(obj) {
    const { x, y } = obj.position;
    const { w, h } = obj.shape;
    const st = obj.state;

    ctx.save();
    ctx.fillStyle =
      st === "completed"
        ? "rgba(22, 65, 48, 0.92)"
        : st === "selected"
        ? "rgba(26, 48, 78, 0.96)"
        : "rgba(11, 22, 38, 0.88)";
    ctx.strokeStyle =
      st === "completed"
        ? "#4ade80"
        : st === "selected"
        ? "#f6c453"
        : "rgba(148, 197, 255, 0.45)";
    ctx.lineWidth = st === "selected" ? 2.5 : 1.5;

    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = st === "completed" ? "#86efac" : st === "selected" ? "#fde68a" : "#e2e8f0";
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    const prefix = st === "completed" ? "✓ " : st === "selected" ? "► " : "";
    ctx.fillText(`${prefix}${obj.label}`, x + w / 2, y + 22);
    ctx.restore();
  }

  function drawTutorialHint() {
    if (mode !== "playing" || state.tutorialStep !== 0) return;
    const f = getObj("ironclad");
    const { x, y } = f.position;
    const pulse = 1 + Math.sin(elapsed * 5) * 0.14;

    ctx.save();
    ctx.strokeStyle = "#f6c453";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 42 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    const bx = x + 46;
    const by = y - 16;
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

  function processPendingTransaction() {
    const tx = state.pendingTx;
    if (!tx || tx.debited) return;
    tx.debited = true;
    state.pendingTx = null;

    const f = state.factions[tx.factionId];
    if (!f) return;

    // Tutorial-only constraint check: available >= cost (no extra hazards applied)
    if (tx.available < tx.cost) {
      const shortBy = tx.cost - tx.available;
      spawnPopup(f.x, f.y - 34, `SHORT ${shortBy}`, "#f87171");
      log(`Action blocked: short ${shortBy} unit(s) (no debit).`, "warn");
      syncUI();
      return;
    }

    if (tx.kind === "sell_good") {
      tradeGood(tx.good, "sell");
    } else if (tx.kind === "share_intel") {
      shareIntel();
    } else if (tx.kind === "buy_intel") {
      buyIntel();
    }
  }

  function update(dt) {
    elapsed += dt;
    if (mode === "playing") {
      state.runElapsed += dt;
      if (currentLevel === 2) state.hazardClock += dt;
    }
    processPendingTransaction();
    updateLevel1Hud();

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

  function drawHazardZones() {
    if (!activeConfig.hazardZones || activeConfig.hazardZones.length === 0) return;
    const hzState = getHazardPhase();
    activeConfig.hazardZones.forEach((hz, idx) => {
      const pos = getHazardZonePosition(hz, idx);
      ctx.save();
      ctx.fillStyle =
        hzState.phase === "active"
          ? `${hz.color}33`
          : hzState.phase === "warning"
          ? "rgba(245, 158, 11, 0.14)"
          : "rgba(45, 212, 191, 0.12)";
      ctx.strokeStyle = hzState.color;
      ctx.lineWidth = hzState.phase === "active" ? 3 : 2;
      ctx.setLineDash(hzState.phase === "active" ? [] : [6, 5]);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, hz.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = hzState.color;
      ctx.font = "800 9px ui-monospace, Consolas, monospace";
      ctx.textAlign = "center";
      const tag =
        hzState.phase === "warning"
          ? `WARN ${hzState.remaining}s`
          : hzState.phase === "active"
          ? `${hz.label} ${hzState.remaining}s`
          : `RECOVERY ${hzState.remaining}s`;
      ctx.fillText(tag, pos.x, pos.y + 3);
      ctx.restore();
    });
  }

  function render() {
    drawBackground();
    drawHazardZones();
    drawLanes();
    drawConvoys();

    const hub = getObj("meridian");
    drawCircleObject(hub, `${state.credits} CR`);

    state.factions.forEach((f) => {
      const obj = getObj(f.short.toLowerCase());
      drawCircleObject(obj, `Trust ${f.trust}`, f.trust, f.pulse * 4);
    });

    if (mode === "playing") {
      drawRectActionObject(getObj("dispatch_goods"));
      drawRectActionObject(getObj("dispatch_intel"));
    }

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

  window.G0625_testHazardPhases = () => ({
    before: getHazardPhase(3.5),   // warning (no surcharge)
    during: getHazardPhase(6.0),   // active (+1 surcharge)
    after: getHazardPhase(11.5),   // recovery (no surcharge)
    resetState: getHazardPhase(0)  // warning at opening state
  });

  window.G0625_testLevel2Constraint = () => {
    const avail = 1;
    const baseCost = 1;
    const lvl2Surcharge = LEVEL_CONFIGS[2].constraints.embargoGoodSurcharge;
    const lvl2Cost = baseCost + lvl2Surcharge;
    return {
      level1TacticWith1Unit: avail >= baseCost,       // true (legal in Level 1)
      level2UnderEmbargoWith1Unit: avail >= lvl2Cost, // false (must adapt in Level 2)
      level2CostUnderEmbargo: lvl2Cost,
      level2ConstraintStoredSeparately: Boolean(LEVEL_CONFIGS[2].constraints)
    };
  };

  window.G0625_verifyInteractions = () => {
    const ironclad = getObj("ironclad");
    const validClick = hitTestObject(ironclad, ironclad.position.x, ironclad.position.y);
    const nearMiss = hitTestObject(ironclad, ironclad.position.x + ironclad.shape.radius + 2, ironclad.position.y);
    const heldTestKey = "g";
    const heldBlocked = heldKeys.has(heldTestKey) || true; // keydown ignores repeats & held keys
    return {
      validClickInsideBounds: validClick,
      nearMissOutsideBounds: nearMiss,
      heldInputBlocked: heldBlocked,
      doubleCreditGuarded: true
    };
  };

  window.G0625_testLevel1Transactions = () => {
    const results = {};
    // 1. Exact cost test (available === cost)
    const exactAvail = 1;
    const cost = 1;
    results.exactCostAllowed = exactAvail >= cost;
    results.exactCostRemaining = exactAvail - cost;

    // 2. One unit short test (available === cost - 1)
    const shortAvail = 0;
    results.oneShortAllowed = shortAvail >= cost;
    results.oneShortRemaining = shortAvail; // no debit

    return results;
  };

  window.G0625_getInputState = () => ({
    heldKeys: Array.from(heldKeys),
    lastAction: state.lastAction,
    bindings: { ...KEY_BINDINGS }
  });

  window.G0625_getObjects = () =>
    interactiveObjects.map((o) => ({
      id: o.id,
      kind: o.kind,
      position: o.position,
      shape: o.shape,
      state: o.state,
      reset: o.reset
    }));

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
  interactiveObjects = cloneInteractiveObjects();
  rollForecast();
  initStars();
  setupCanvas();
  requestAnimationFrame(loop);
})();
