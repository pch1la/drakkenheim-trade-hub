/**
 * Drakkenheim Trade & Caravan Hub — Торговый движок:
 * - Валютная математика в целых медных монетах (cp) с автоконвертацией и автосдачей
 * - Умная классификация предметов инвентаря и оценка скупки
 * - Интеграция с Simple Timekeeping & Calendar / встроенным календарём v14 / ручными днями
 * - Стакинг Item (в т.ч. flags["drakkenheim-hideout"].materialId и world.homebrew-2024)
 * - Сокет-транспорт через socketlib (с резервным каналом game.socket)
 * - Квитанции сделок, услуги и броски торга в чат Foundry
 */

import {
  MODULE_ID,
  SOCKET_NAME,
  HIDEOUT_MODULE_ID,
  DEFAULT_DAY_SHORT,
  DEFAULT_DAY_FULL,
  REPUTATION_LEVELS,
  BUY_CATEGORIES,
  createDefaultTradeState,
  createEmberwoodPresetTraders
} from "./presets-emberwood.js";

export const COIN_VALUE_CP = {
  pp: 1000,
  gp: 100,
  ep: 50,
  sp: 10,
  cp: 1
};

const stateListeners = new Set();
const pendingFallbackRequests = new Map();
let socketlibSocket = null;

// =============================================================================
// УТИЛИТЫ И ПОДПИСЧИКИ СОСТОЯНИЯ
// =============================================================================

export function escapeHtml(val) {
  return foundry.utils.escapeHTML(String(val ?? ""));
}

export function normStr(val) {
  return String(val ?? "").trim().toLowerCase().replace(/ё/g, "е");
}

export function onTradeStateChanged(fn) {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

export function notifyTradeListeners() {
  for (const fn of stateListeners) {
    try {
      fn();
    } catch (err) {
      console.error(`${MODULE_ID}: listener error`, err);
    }
  }
}

export function getDayNames() {
  let shortRaw = "";
  let fullRaw = "";
  try {
    shortRaw = game.settings.get(MODULE_ID, "dayShortNames") || "";
    fullRaw = game.settings.get(MODULE_ID, "dayFullNames") || "";
  } catch {}

  const parseList = (str, fallback) => {
    const parts = String(str).split(",").map((s) => s.trim()).filter(Boolean);
    return parts.length === 7 ? parts : [...fallback];
  };

  return {
    short: parseList(shortRaw, DEFAULT_DAY_SHORT),
    full: parseList(fullRaw, DEFAULT_DAY_FULL)
  };
}

export function isMarketOpen() {
  try {
    return Boolean(game.settings.get(MODULE_ID, "marketOpen"));
  } catch {
    return true;
  }
}

export function isScheduleVisibleToPlayers() {
  try {
    return Boolean(game.settings.get(MODULE_ID, "showScheduleToPlayers"));
  } catch {
    return false;
  }
}

export function isCalendarSyncEnabled() {
  try {
    return Boolean(game.settings.get(MODULE_ID, "useCalendarSync"));
  } catch {
    return false;
  }
}

// =============================================================================
// ЧТЕНИЕ И НОРМАЛИЗАЦИЯ МИРОВОГО СОСТОЯНИЯ
// =============================================================================

function normalizeWare(w = {}) {
  const unlimited = Boolean(w.unlimited ?? (w.stock === null || w.stock === undefined || w.stock === ""));
  const stockNum = unlimited ? null : Math.max(0, Math.round(Number(w.stock) || 0));
  const baseStockNum = unlimited
    ? null
    : Math.max(0, Math.round(Number(w.baseStock ?? stockNum) || 0));
  return {
    id: String(w.id || `w_${foundry.utils.randomID(8)}`),
    name: String(w.name || "Без названия").trim(),
    img: String(w.img || "icons/svg/item-bag.svg").trim() || "icons/svg/item-bag.svg",
    description: String(w.description || "").trim(),
    priceGp: Math.max(0, Math.round((Number(w.priceGp) || 0) * 100) / 100),
    stock: stockNum,
    baseStock: baseStockNum,
    unlimited,
    restockFormula: String(w.restockFormula || "").trim(),
    isService: Boolean(w.isService),
    friendsOnly: Boolean(w.friendsOnly),
    hidden: Boolean(w.hidden),
    itemUuid: String(w.itemUuid || "").trim(),
    itemType: String(w.itemType || (w.isService ? "service" : "loot")),
    hideoutMaterialId: String(w.hideoutMaterialId || "").trim()
  };
}

export function normalizeTrader(t = {}) {
  const days = Array.isArray(t.scheduleDays)
    ? [...new Set(t.scheduleDays.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
    : [];
  const cats = Array.isArray(t.buyCategories) && t.buyCategories.length
    ? [...new Set(t.buyCategories.filter((c) => c in BUY_CATEGORIES))]
    : ["none"];

  const rep = t.reputation in REPUTATION_LEVELS ? t.reputation : "stranger";
  const scheduleType = ["permanent", "weekly", "special"].includes(t.scheduleType)
    ? t.scheduleType
    : "permanent";
  const weekParity = ["all", "even", "odd"].includes(t.weekParity)
    ? t.weekParity
    : "all";

  return {
    id: String(t.id || `tr_${foundry.utils.randomID(8)}`),
    name: String(t.name || "Безымянный торговец").trim(),
    subtitle: String(t.subtitle || "").trim(),
    location: String(t.location || "Караванный двор").trim(),
    portrait: String(t.portrait || "").trim(),
    quote: String(t.quote || "").trim(),
    description: String(t.description || "").trim(),
    gmNotes: String(t.gmNotes || "").trim(),
    scheduleType,
    scheduleDays: days,
    weekParity,
    presentNow: Boolean(t.presentNow ?? (scheduleType !== "special")),
    hidden: Boolean(t.hidden),
    priceMultiplier: Math.max(0.05, Number(t.priceMultiplier) || 1),
    reputation: rep,
    hostileRefuses: Boolean(t.hostileRefuses ?? true),
    acquaintanceDiscount: Math.max(0, Math.min(80, Math.round(Number(t.acquaintanceDiscount ?? 10)))),
    friendDiscount: Math.max(0, Math.min(80, Math.round(Number(t.friendDiscount ?? 20)))),
    allowHaggle: Boolean(t.allowHaggle ?? true),
    haggleDC: Math.max(5, Math.min(35, Math.round(Number(t.haggleDC ?? 15)))),
    buyCategories: cats,
    buyRate: Math.max(0, Math.min(200, Math.round(Number(t.buyRate ?? 50)))),
    categoryRates: (t.categoryRates && typeof t.categoryRates === "object") ? { ...t.categoryRates } : {},
    buySummary: String(t.buySummary || "").trim(),
    cashLimitEnabled: Boolean(t.cashLimitEnabled),
    cashGp: Math.max(0, Math.round((Number(t.cashGp ?? 1000) || 0) * 100) / 100),
    baseCashGp: Math.max(0, Math.round((Number(t.baseCashGp ?? t.cashGp ?? 1000) || 0) * 100) / 100),
    wares: Array.isArray(t.wares) ? t.wares.map(normalizeWare) : []
  };
}

export function getTradeState() {
  const def = createDefaultTradeState();
  let parsed = null;
  try {
    const raw = game.settings.get(MODULE_ID, "tradeState");
    if (raw && typeof raw === "string") parsed = JSON.parse(raw);
    else if (raw && typeof raw === "object") parsed = raw;
  } catch (err) {
    console.warn(`${MODULE_ID}: повреждён JSON состояния торговли, используется пресет.`, err);
  }
  if (!parsed || typeof parsed !== "object") return def;

  const day = Number.isInteger(Number(parsed.currentDay))
    ? ((Math.round(Number(parsed.currentDay)) % 7) + 7) % 7
    : 0;
  const week = Math.max(1, Math.round(Number(parsed.weekNumber) || 1));

  return {
    schemaVersion: 1,
    currentDay: day,
    weekNumber: week,
    traders: Array.isArray(parsed.traders) ? parsed.traders.map(normalizeTrader) : def.traders,
    haggleLedger: (parsed.haggleLedger && typeof parsed.haggleLedger === "object") ? parsed.haggleLedger : {},
    activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : []
  };
}

export async function saveTradeStateAsGM(state) {
  if (!game.user.isGM) throw new Error("Только ГМ может сохранять состояние торговли.");
  await game.settings.set(MODULE_ID, "tradeState", JSON.stringify(state));
  return state;
}

function pushLog(state, text) {
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const arr = Array.isArray(state.activityLog) ? [...state.activityLog] : [];
  arr.unshift(`[${time}] ${text}`);
  state.activityLog = arr.slice(0, 40);
}

// =============================================================================
// КАЛЕНДАРЬ И РОТАЦИЯ ДНЕЙ (SIMPLE TIMEKEEPING & CALENDAR / V14 CALENDAR / MANUAL)
// =============================================================================

export function detectExternalCalendarModule() {
  const candidates = [
    { id: "simple-timekeeping", label: "Simple Timekeeping & Calendar" },
    { id: "simple-timekeeping-and-calendar", label: "Simple Timekeeping & Calendar" },
    { id: "foundryvtt-simple-calendar", label: "Simple Calendar" }
  ];
  for (const c of candidates) {
    if (game.modules?.get(c.id)?.active) return c;
  }
  if (game.time?.calendar) {
    return { id: "core-calendar", label: "Календарь мира Foundry" };
  }
  return null;
}

function readExternalCalendarDayAndWeek() {
  const worldTime = Number(game.time?.worldTime ?? 0) || 0;

  // 1. SimpleCalendar API (если установлен)
  try {
    const sc = globalThis.SimpleCalendar?.api;
    if (sc?.timestampToDate) {
      const dt = sc.timestampToDate(worldTime);
      if (dt && Number.isFinite(dt.dayOfTheWeek)) {
        const dayIdx = ((dt.dayOfTheWeek % 7) + 7) % 7;
        const totalDays = Math.floor(worldTime / 86400);
        const weekNum = Math.max(1, Math.floor(Math.abs(totalDays) / 7) + 1);
        return { dayIndex: dayIdx, weekNumber: weekNum };
      }
    }
  } catch {}

  // 2. Foundry v13/v14 встроенный CalendarData (используется Simple Timekeeping & Calendar)
  try {
    const cal = game.time?.calendar;
    if (cal && typeof cal.timeToComponents === "function") {
      const comp = cal.timeToComponents(worldTime);
      const daysPerWeek = cal.days?.values?.length || 7;
      const secsPerDay = (cal.days?.hoursPerDay || 24)
        * (cal.days?.minutesPerHour || 60)
        * (cal.days?.secondsPerMinute || 60);
      const totalDays = Math.floor(worldTime / (secsPerDay || 86400));
      let dayIdx;
      if (Number.isFinite(comp?.dayOfWeek)) {
        dayIdx = ((comp.dayOfWeek % 7) + 7) % 7;
      } else {
        dayIdx = ((totalDays % daysPerWeek) + daysPerWeek) % daysPerWeek;
        dayIdx = dayIdx % 7;
      }
      const weekNum = Math.max(1, Math.floor(Math.max(0, totalDays) / daysPerWeek) + 1);
      return { dayIndex: dayIdx, weekNumber: weekNum };
    }
  } catch {}

  // 3. Базовый расчёт по worldTime
  const totalDays = Math.floor(worldTime / 86400);
  const dayIdx = ((totalDays % 7) + 7) % 7;
  const weekNum = Math.max(1, Math.floor(Math.max(0, totalDays) / 7) + 1);
  return { dayIndex: dayIdx, weekNumber: weekNum };
}

export function getCurrentCalendarState(state) {
  const { short, full } = getDayNames();
  const extMod = detectExternalCalendarModule();
  const useSync = isCalendarSyncEnabled() && Boolean(extMod);

  let dayIndex = state.currentDay ?? 0;
  let weekNumber = state.weekNumber ?? 1;

  if (useSync) {
    const ext = readExternalCalendarDayAndWeek();
    dayIndex = ext.dayIndex;
    weekNumber = ext.weekNumber;
  }

  const weekParity = weekNumber % 2 === 0 ? "even" : "odd";

  return {
    mode: useSync ? "calendar" : "manual",
    isManual: !useSync,
    isCalendar: useSync,
    isEven: weekParity === "even",
    calendarAvailable: Boolean(extMod),
    calendarSourceLabel: extMod?.label || "Ручное управление",
    dayIndex,
    weekNumber,
    weekParity,
    weekParityLabel: weekParity === "even" ? "Чётная нед." : "Нечётная нед.",
    dayShort: short[dayIndex] || DEFAULT_DAY_SHORT[dayIndex],
    dayFull: full[dayIndex] || DEFAULT_DAY_FULL[dayIndex],
    dayKey: `w${weekNumber}d${dayIndex}`,
    dayShortNames: short,
    dayFullNames: full
  };
}

export function isTraderAvailableToday(trader, calState) {
  if (!trader) return false;
  if (trader.hidden) return false;

  if (trader.scheduleType === "permanent") return true;
  if (trader.scheduleType === "special") return Boolean(trader.presentNow);

  if (trader.scheduleType === "weekly") {
    const dayMatch = Array.isArray(trader.scheduleDays) && trader.scheduleDays.includes(calState.dayIndex);
    if (!dayMatch) return false;
    if (trader.weekParity === "even" && calState.weekParity !== "even") return false;
    if (trader.weekParity === "odd" && calState.weekParity !== "odd") return false;
    return true;
  }

  return false;
}

export function formatTraderScheduleBadge(trader, dayShortNames = DEFAULT_DAY_SHORT) {
  if (trader.scheduleType === "permanent") return "Постоянный";
  if (trader.scheduleType === "special") {
    return trader.presentNow ? "Особый (в хабе)" : "Вне хаба (скрыт)";
  }
  const daysStr = (trader.scheduleDays || []).map((d) => dayShortNames[d] || "?").join(", ") || "Нет дней";
  if (trader.weekParity === "even") return `${daysStr} (чётн.)`;
  if (trader.weekParity === "odd") return `${daysStr} (нечётн.)`;
  return daysStr;
}

// =============================================================================
// ВАЛЮТА (ТОЧНЫЕ ВЫЧИСЛЕНИЯ В МЕДНЫХ МОНЕТАХ CP + АВТОКОНВЕРТАЦИЯ И СДАЧА)
// =============================================================================

export function gpToCp(gp) {
  const num = Number(gp);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

export function cpToGp(cp) {
  return Math.round(Number(cp) || 0) / 100;
}

export function formatCp(cpRaw, { signed = false } = {}) {
  const cpInt = Math.round(Number(cpRaw) || 0);
  const abs = Math.abs(cpInt);
  const sign = signed ? (cpInt > 0 ? "+" : (cpInt < 0 ? "−" : "")) : (cpInt < 0 ? "−" : "");

  if (abs === 0) return "0 зм";

  const gp = Math.floor(abs / 100);
  const remAfterGp = abs % 100;
  const sp = Math.floor(remAfterGp / 10);
  const cp = remAfterGp % 10;

  const parts = [];
  if (gp > 0) parts.push(`${gp} зм`);
  if (sp > 0) parts.push(`${sp} см`);
  if (cp > 0) parts.push(`${cp} мм`);
  return `${sign}${parts.join(" ")}`;
}

export function formatGpShort(cpRaw) {
  const gp = (Math.round(Number(cpRaw) || 0)) / 100;
  if (Number.isInteger(gp)) return `${gp} зм`;
  return `${Number(gp.toFixed(2))} зм`;
}

export function getActorCurrencySummary(actor) {
  const cur = actor?.system?.currency || {};
  const pp = Math.max(0, Math.floor(Number(cur.pp) || 0));
  const gp = Math.max(0, Math.floor(Number(cur.gp) || 0));
  const ep = Math.max(0, Math.floor(Number(cur.ep) || 0));
  const sp = Math.max(0, Math.floor(Number(cur.sp) || 0));
  const cp = Math.max(0, Math.floor(Number(cur.cp) || 0));

  const totalCp = pp * 1000 + gp * 100 + ep * 50 + sp * 10 + cp;
  return {
    pp,
    gp,
    ep,
    sp,
    cp,
    totalCp,
    totalGpDisplay: formatGpShort(totalCp),
    totalFormatted: formatCp(totalCp)
  };
}

/**
 * Рассчитывает итоговый кошелёк актёра после изменения на deltaCp:
 * - deltaCp < 0: игрок платит |deltaCp| (автоконвертация pp/gp/ep/sp/cp + аккуратная сдача)
 * - deltaCp > 0: игрок получает deltaCp в gp/sp/cp
 */
export function computeCurrencyAfterDelta(currencyObj, deltaCp) {
  const wallet = {
    pp: Math.max(0, Math.floor(Number(currencyObj?.pp) || 0)),
    gp: Math.max(0, Math.floor(Number(currencyObj?.gp) || 0)),
    ep: Math.max(0, Math.floor(Number(currencyObj?.ep) || 0)),
    sp: Math.max(0, Math.floor(Number(currencyObj?.sp) || 0)),
    cp: Math.max(0, Math.floor(Number(currencyObj?.cp) || 0))
  };

  const delta = Math.round(Number(deltaCp) || 0);
  if (delta === 0) return { ok: true, nextCurrency: wallet, deficitCp: 0 };

  if (delta > 0) {
    const addGp = Math.floor(delta / 100);
    const rem = delta % 100;
    const addSp = Math.floor(rem / 10);
    const addCp = rem % 10;
    wallet.gp += addGp;
    wallet.sp += addSp;
    wallet.cp += addCp;
    return { ok: true, nextCurrency: wallet, deficitCp: 0 };
  }

  const totalCp = wallet.pp * 1000 + wallet.gp * 100 + wallet.ep * 50 + wallet.sp * 10 + wallet.cp;
  const costCp = Math.abs(delta);
  if (totalCp < costCp) {
    return { ok: false, nextCurrency: wallet, deficitCp: costCp - totalCp };
  }

  let need = costCp;

  // Шаг 1: Тратим точные целые монеты, не переплачивая (приоритет: gp -> sp -> ep -> cp -> pp)
  const spendOrder = [
    ["gp", 100],
    ["sp", 10],
    ["ep", 50],
    ["cp", 1],
    ["pp", 1000]
  ];
  for (const [k, val] of spendOrder) {
    if (need < val || wallet[k] <= 0) continue;
    const take = Math.min(wallet[k], Math.floor(need / val));
    wallet[k] -= take;
    need -= take * val;
  }

  // Шаг 2: Если остался хвост need > 0 — размениваем наименьшую монету крупнее need
  if (need > 0) {
    const breakOrder = [
      ["sp", 10],
      ["ep", 50],
      ["gp", 100],
      ["pp", 1000]
    ];
    for (const [k, val] of breakOrder) {
      if (wallet[k] > 0 && val >= need) {
        wallet[k] -= 1;
        const change = val - need;
        need = 0;
        wallet.gp += Math.floor(change / 100);
        wallet.sp += Math.floor((change % 100) / 10);
        wallet.cp += change % 10;
        break;
      }
    }
  }

  // Шаг 3: На случай экзотической комбинации (например, нужно 150 cp, а остались только ep/sp/cp)
  if (need > 0) {
    const sweepOrder = [
      ["cp", 1],
      ["sp", 10],
      ["ep", 50],
      ["gp", 100],
      ["pp", 1000]
    ];
    for (const [k, val] of sweepOrder) {
      while (need > 0 && wallet[k] > 0) {
        wallet[k] -= 1;
        need -= val;
      }
    }
    if (need < 0) {
      const change = Math.abs(need);
      wallet.gp += Math.floor(change / 100);
      wallet.sp += Math.floor((change % 100) / 10);
      wallet.cp += change % 10;
    }
  }

  return { ok: true, nextCurrency: wallet, deficitCp: 0 };
}

// =============================================================================
// ЦЕНЫ, РЕПУТАЦИЯ И ТОРГ (HAGGLE)
// =============================================================================

export function getHaggleEntry(state, calState, traderId) {
  return state?.haggleLedger?.[calState.dayKey]?.[traderId] || null;
}

export function getEffectivePriceModifierInfo(trader, haggleEntry = null) {
  const rep = trader?.reputation || "stranger";
  let repPercent = 0;
  let blockedByHostility = false;

  if (rep === "hostile") {
    if (trader.hostileRefuses) {
      blockedByHostility = true;
      repPercent = 25;
    } else {
      repPercent = 25;
    }
  } else if (rep === "acquaintance") {
    repPercent = -(Number(trader.acquaintanceDiscount ?? 10) || 0);
  } else if (rep === "friend") {
    repPercent = -(Number(trader.friendDiscount ?? 20) || 0);
  }

  const hagglePercent = Number(haggleEntry?.modifierPercent || 0);
  const totalPercent = Math.max(-75, Math.min(100, repPercent + hagglePercent));
  const multiplier = Math.max(0.1, (100 + totalPercent) / 100);

  return {
    rep,
    repPercent,
    hagglePercent,
    totalPercent,
    multiplier,
    blockedByHostility
  };
}

export function computeWareEffectivePriceCp(ware, trader, haggleEntry = null) {
  const baseCp = gpToCp(ware.priceGp);
  if (baseCp <= 0) return 0;
  const mod = getEffectivePriceModifierInfo(trader, haggleEntry);
  const raw = baseCp * mod.multiplier;
  // Если базовая цена >= 1 зм и результат кратен 10 см, округляем красиво до серебра/золота
  if (baseCp >= 100) {
    return Math.max(10, Math.round(raw / 10) * 10);
  }
  return Math.max(1, Math.round(raw));
}

// =============================================================================
// УМНАЯ КЛАССИФИКАЦИЯ ИНВЕНТАРЯ И СКУПКА
// =============================================================================

export function getItemBaseUnitPriceCp(item) {
  const priceObj = item?.system?.price;
  if (priceObj && typeof priceObj === "object") {
    const val = Number(priceObj.value) || 0;
    const denom = String(priceObj.denomination || "gp").toLowerCase();
    const mult = COIN_VALUE_CP[denom] ?? 100;
    return Math.max(0, Math.round(val * mult));
  }
  const num = Number(priceObj) || 0;
  return Math.max(0, Math.round(num * 100));
}

export function classifyActorItem(item) {
  const name = normStr(item?.name || "");
  const desc = normStr(item?.system?.description?.value || "");
  const text = `${name} ${desc}`;
  const type = String(item?.type || "loot");
  const subType = normStr(item?.system?.type?.value || "");
  const rarity = normStr(item?.system?.rarity || "");
  const materialId = item?.flags?.[HIDEOUT_MODULE_ID]?.materialId || "";

  const props = item?.system?.properties;
  const hasMagicProp = props instanceof Set
    ? props.has("mgc")
    : (Array.isArray(props) ? props.includes("mgc") : Boolean(props?.mgc));
  const isMagic = Boolean(
    hasMagicProp
    || (rarity && rarity !== "common" && rarity !== "none")
    || type === "spell"
    || subType === "scroll"
    || /свиток|магич|чаров|артефакт|эликсир|амулет|кольцо \+|клинок \+|\+\d/.test(name)
  );

  const isDelerium = Boolean(
    materialId.startsWith("delerium_")
    || /делериум|delerium|жеод|октарин/.test(name)
  );
  const isDeleriumHigh = Boolean(
    materialId === "delerium_crystal"
    || materialId === "delerium_geode"
    || (isDelerium && /кристалл|жеод|crystal|geode/.test(name))
  );

  const isMaterial = Boolean(
    materialId
    || subType === "material"
    || subType === "resource"
    || /трофей|желез|кост|сердце чуд|свинц|метеорит|жуткая лилия|целебн.*трав|раствор|древесин|спирт и масл|стекло и мех|плотная кож/.test(name)
  );

  const isArtOrBook = Boolean(
    subType === "art"
    || /картин|статуэт|гобелен|книг|фолиант|манускрипт|рукопис|дневник|гримуар|антиквариат|кубок|ваза|портрет|фарфор|вино/.test(name)
  );

  const isRelicOrGem = Boolean(
    subType === "gem"
    || /самоцвет|рубин|сапфир|изумруд|алмаз|бриллиант|аметист|жемчуг|реликв|святын|икона|мощи|опал|топаз/.test(name)
  );

  const isNote = Boolean(
    /заметк|карт|схем|маршрут|бестиар|досье|письм|набросок|развед|чертеж|чертёж|формул|рецепт/.test(name)
  );

  const isHotLoot = Boolean(
    /контрабанд|краден|горяч|воров|яд|отмыч|стимулятор|запрещ|фракц.*печат|поддел/.test(text)
  );

  const isWeaponOrArmor = type === "weapon" || (type === "equipment" && !isArtOrBook && !isRelicOrGem);

  const categories = new Set();
  if (isDelerium) categories.add("delerium");
  if (isWeaponOrArmor) categories.add("weapons_armor");
  if (isArtOrBook) categories.add("art_books");
  if (isMaterial) categories.add("trophies_materials");
  if (isMagic) categories.add("magic");
  if (isRelicOrGem) categories.add("relics_gems");
  if (isNote) categories.add("notes");
  if (isHotLoot) categories.add("hot_loot");

  // Базовая категория для обычного лута/снаряжения/сокровищ (не делериум и не строго горячий лут, хотя базовые скупщики берут обычные сокровища)
  if (!isDelerium || subType === "treasure") {
    categories.add("basic");
  }
  if (type === "loot" && !isDelerium) {
    categories.add("basic");
  }

  let filterGroup = "loot";
  if (isMaterial || isDelerium) filterGroup = "materials";
  else if (type === "weapon" || type === "equipment" || type === "tool" || type === "container") filterGroup = "gear";
  else if (type === "consumable") filterGroup = "consumables";

  return {
    categories,
    isDelerium,
    isDeleriumHigh,
    isMaterial,
    materialId,
    isMagic,
    filterGroup,
    baseUnitCp: getItemBaseUnitPriceCp(item)
  };
}

export function appraiseItemForTrader(item, trader) {
  const cls = classifyActorItem(item);
  const buyCats = Array.isArray(trader?.buyCategories) ? trader.buyCategories : [];

  if (!trader || buyCats.length === 0 || buyCats.includes("none")) {
    return {
      ...cls,
      accepted: false,
      ratePercent: 0,
      unitSellCp: 0,
      matchedCategory: null,
      reason: "Этот торговец ничего не скупает"
    };
  }

  let bestRate = -1;
  let matchedCategory = null;
  const catRates = trader.categoryRates || {};
  const defaultRate = Number(trader.buyRate ?? 50) || 50;

  for (const cat of buyCats) {
    if (cat === "none") continue;
    let matches = cls.categories.has(cat);

    // Если торговец скупает hot_loot — он готов брать и обычные ценные вещи/драгоценности/оружие
    if (!matches && cat === "hot_loot" && (cls.categories.has("art_books") || cls.categories.has("relics_gems") || cls.categories.has("basic"))) {
      matches = true;
    }

    if (matches) {
      let rate = Number(catRates[cat] ?? defaultRate);
      if (cat === "delerium" && cls.isDeleriumHigh && Number.isFinite(Number(catRates.delerium_high))) {
        rate = Number(catRates.delerium_high);
      }
      if (rate > bestRate) {
        bestRate = rate;
        matchedCategory = cat;
      }
    }
  }

  if (bestRate < 0) {
    return {
      ...cls,
      accepted: false,
      ratePercent: 0,
      unitSellCp: 0,
      matchedCategory: null,
      reason: "Этот торговец такое не берёт"
    };
  }

  const unitSellCp = cls.baseUnitCp > 0
    ? Math.max(1, Math.round((cls.baseUnitCp * bestRate) / 100))
    : 0;

  return {
    ...cls,
    accepted: true,
    ratePercent: bestRate,
    unitSellCp,
    matchedCategory,
    reason: `Скупка: ${BUY_CATEGORIES[matchedCategory]?.short || matchedCategory} (${bestRate}%)`
  };
}

// =============================================================================
// РАЗРЕШЕНИЕ ITEM И СТАКИНГ (ИНТЕГРАЦИЯ С HOMEBREW 2024 / DRAKKENHEIM HIDEOUT)
// =============================================================================

async function findHideoutMaterialItemDoc(materialId) {
  if (!materialId) return null;

  // 1. Сначала ищем в компендиуме world.homebrew-2024 (или настроенном в drakkenheim-hideout)
  const packIds = [];
  try {
    const hideoutPackSetting = game.settings?.get(HIDEOUT_MODULE_ID, "materialLibraryTarget");
    if (hideoutPackSetting && hideoutPackSetting !== "world") packIds.push(hideoutPackSetting);
  } catch {}
  if (!packIds.includes("world.homebrew-2024")) packIds.push("world.homebrew-2024");

  for (const pid of packIds) {
    const pack = game.packs?.get(pid);
    if (!pack) continue;
    try {
      const idx = await pack.getIndex({ fields: [`flags.${HIDEOUT_MODULE_ID}.materialId`] });
      const entry = idx.find((e) => e.flags?.[HIDEOUT_MODULE_ID]?.materialId === materialId);
      if (entry) return await pack.getDocument(entry._id);
    } catch {}
  }

  // 2. Затем среди мировых Item
  const worldDoc = game.items?.find((i) => i.flags?.[HIDEOUT_MODULE_ID]?.materialId === materialId);
  return worldDoc || null;
}

export async function buildPurchasedItemObject(ware, qty = 1) {
  const safeQty = Math.max(1, Math.round(Number(qty) || 1));
  let sourceDoc = null;

  if (ware.itemUuid) {
    try {
      const doc = await fromUuid(ware.itemUuid);
      if (doc && doc.documentName === "Item") sourceDoc = doc;
    } catch (err) {
      console.warn(`${MODULE_ID}: не удалось загрузить Item по UUID ${ware.itemUuid}`, err);
    }
  }

  if (!sourceDoc && ware.hideoutMaterialId) {
    sourceDoc = await findHideoutMaterialItemDoc(ware.hideoutMaterialId);
  }

  if (sourceDoc) {
    const obj = sourceDoc.toObject();
    delete obj._id;
    delete obj.folder;
    delete obj.sort;
    obj.system = obj.system || {};
    obj.system.quantity = safeQty;
    obj.flags = foundry.utils.mergeObject(obj.flags || {}, {
      [MODULE_ID]: { sourceUuid: sourceDoc.uuid, wareId: ware.id },
      ...(ware.hideoutMaterialId ? { [HIDEOUT_MODULE_ID]: { materialId: ware.hideoutMaterialId } } : {})
    });
    return obj;
  }

  const validTypes = new Set(["loot", "consumable", "equipment", "weapon", "tool", "container"]);
  const itemType = validTypes.has(ware.itemType) ? ware.itemType : "loot";
  const sys = {
    quantity: safeQty,
    price: { value: Math.max(0, Number(ware.priceGp) || 0), denomination: "gp" },
    weight: { value: 0.5, units: "lb" },
    description: {
      value: ware.description ? `<p>${escapeHtml(ware.description)}</p>` : "<p>Приобретено в Эмбервуде.</p>"
    },
    source: { book: "Drakkenheim Trade Hub" }
  };

  if (itemType === "loot" && ware.hideoutMaterialId) {
    const matSubtype = CONFIG?.DND5E?.lootTypes?.material ? "material" : (CONFIG?.DND5E?.lootTypes?.loot ? "loot" : "");
    sys.type = { value: matSubtype, subtype: "" };
  }

  return {
    name: ware.name,
    type: itemType,
    img: ware.img || "icons/svg/item-bag.svg",
    system: sys,
    flags: {
      [MODULE_ID]: { wareId: ware.id },
      ...(ware.hideoutMaterialId ? { [HIDEOUT_MODULE_ID]: { materialId: ware.hideoutMaterialId } } : {})
    }
  };
}

export async function giveItemWithStacking(actor, itemObj) {
  const addQty = Math.max(1, Math.round(Number(itemObj.system?.quantity ?? 1) || 1));
  const matId = itemObj.flags?.[HIDEOUT_MODULE_ID]?.materialId || "";
  const sourceUuid = itemObj.flags?.[MODULE_ID]?.sourceUuid || itemObj._stats?.compendiumSource || "";
  const stackable = Boolean(
    matId
    || ["loot", "consumable", "ammo"].includes(itemObj.type)
    || itemObj.system?.type?.value === "ammo"
  );

  if (stackable) {
    let existing = null;
    if (matId) {
      existing = actor.items.find((i) => i.flags?.[HIDEOUT_MODULE_ID]?.materialId === matId);
    }
    if (!existing && sourceUuid) {
      existing = actor.items.find(
        (i) => (i.flags?.[MODULE_ID]?.sourceUuid === sourceUuid || i._stats?.compendiumSource === sourceUuid)
          && i.type === itemObj.type
      );
    }
    if (!existing) {
      existing = actor.items.find(
        (i) => i.type === itemObj.type && normStr(i.name) === normStr(itemObj.name)
      );
    }
    if (existing) {
      const curQty = Math.max(0, Number(existing.system?.quantity ?? 1) || 1);
      await existing.update({ "system.quantity": curQty + addQty });
      return existing;
    }
  }

  const created = await actor.createEmbeddedDocuments("Item", [itemObj]);
  return created?.[0] ?? null;
}

// =============================================================================
// ОФОРМЛЕННЫЕ КВИТАНЦИИ И КАРТОЧКИ УСЛУГ В ЧАТ FOUNDRY
// =============================================================================

async function postTradeChat({ title, subtitle = "", bodyHtml, accent = "#d4a24c", speakerActor = null }) {
  const speaker = speakerActor
    ? ChatMessage.getSpeaker({ actor: speakerActor })
    : { alias: "Торговый хаб Эмбервуда" };

  await ChatMessage.create({
    speaker,
    content: `
      <div style="
        border: 1px solid ${accent}66;
        border-left: 4px solid ${accent};
        background: linear-gradient(160deg, #141824 0%, #0b0d14 100%);
        color: #e7dcc8;
        border-radius: 6px;
        padding: 10px 12px;
        font-size: 12.5px;
        box-shadow: inset 0 0 18px rgba(0,0,0,0.65);
      ">
        <div style="font-family: Georgia, serif; font-weight: 700; font-size: 14px; color: ${accent}; letter-spacing: 0.3px;">
          ${title}
        </div>
        ${subtitle ? `<div style="font-size: 11px; color: #a79e8e; margin-top: 2px; margin-bottom: 7px;">${subtitle}</div>` : `<div style="height:6px;"></div>`}
        <div style="line-height: 1.45;">${bodyHtml}</div>
      </div>`
  });
}

// =============================================================================
// БРОСОК «ПОТОРГОВАТЬСЯ» (Харизма / Убеждение — совместимо с dnd5e 6.1.2)
// =============================================================================

export async function rollHagglePersuasion(actor, trader) {
  const dc = Number(trader?.haggleDC ?? 15) || 15;
  let rollTotal = null;

  try {
    if (typeof actor.rollSkill === "function") {
      // dnd5e v4–v6 сигнатура: rollSkill({ skill: "per" }, dialogConfig, messageConfig)
      const res = await actor.rollSkill(
        { skill: "per" },
        { configure: true },
        { data: { flavor: `Торг с ${trader.name} (Убеждение против СЛ ${dc})` } }
      );
      if (Array.isArray(res) && res.length > 0 && Number.isFinite(res[0]?.total)) {
        rollTotal = res[0].total;
      } else if (res && Number.isFinite(res.total)) {
        rollTotal = res.total;
      } else {
        // Пользователь закрыл диалог броска
        return { cancelled: true };
      }
    }
  } catch (err) {
    console.warn(`${MODULE_ID}: fallback на ручной бросок Убеждения`, err);
  }

  if (rollTotal === null) {
    const mod = Number(actor.system?.skills?.per?.total ?? actor.system?.abilities?.cha?.mod ?? 0) || 0;
    const sign = mod >= 0 ? "+" : "-";
    const roll = new Roll(`1d20 ${sign} ${Math.abs(mod)}`);
    await roll.evaluate();
    rollTotal = roll.total;
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: `Торг с ${trader.name} (Убеждение против СЛ ${dc})`
    });
  }

  let outcome = "fail";
  let modifierPercent = 0;
  if (rollTotal >= dc) {
    outcome = "success";
    modifierPercent = -10;
  } else if (rollTotal <= dc - 5) {
    outcome = "critFail";
    modifierPercent = 10;
  }

  return { cancelled: false, rollTotal, dc, outcome, modifierPercent };
}

// =============================================================================
// ФОРМУЛЫ ПОПОЛНЕНИЯ ЗАПАСОВ (RESTOCK)
// =============================================================================

async function evaluateRestockCount(formula, fallbackStock) {
  const clean = String(formula || "").trim();
  if (!clean) return Math.max(0, Math.round(Number(fallbackStock) || 0));
  if (/^\d+$/.test(clean)) return Math.max(0, parseInt(clean, 10));

  try {
    const roll = new Roll(clean);
    await roll.evaluate();
    return Math.max(0, Math.round(Number(roll.total) || 0));
  } catch (err) {
    console.warn(`${MODULE_ID}: некорректная формула restockFormula "${clean}"`, err);
    return Math.max(0, Math.round(Number(fallbackStock) || 0));
  }
}

// =============================================================================
// ИСПОЛНЕНИЕ ВСЕХ ДЕЙСТВИЙ НА СТОРОНЕ ГМ (АТОМАРНО)
// =============================================================================

export async function executeTradeActionAsGM(type, payload = {}, senderUserId = null) {
  const senderUser = (senderUserId ? game.users.get(senderUserId) : null) || game.user;
  const isSenderGM = Boolean(senderUser?.isGM);
  const senderName = senderUser?.name || "Игрок";
  const state = getTradeState();
  const calState = getCurrentCalendarState(state);

  switch (type) {
    // -------------------------------------------------------------------------
    // ЗАВЕРШЕНИЕ СДЕЛКИ (ПОКУПКА + ПРОДАЖА + УСЛУГИ + БАРТЕР)
    // -------------------------------------------------------------------------
    case "completeTransaction": {
      if (!isSenderGM && !isMarketOpen()) {
        return { ok: false, reason: "Рынок сейчас закрыт Мастером (отряд вне Эмбервуда)." };
      }

      const actor = payload.actorId ? game.actors.get(payload.actorId) : null;
      if (!actor) return { ok: false, reason: "Персонаж не найден." };
      if (!isSenderGM && !actor.testUserPermission(senderUser, "OWNER")) {
        return { ok: false, reason: "Нет прав на управление этим персонажем." };
      }

      const trader = state.traders.find((t) => t.id === payload.traderId);
      if (!trader) return { ok: false, reason: "Торговец не найден." };
      if (!isSenderGM && !isTraderAvailableToday(trader, calState)) {
        return { ok: false, reason: `${trader.name} сегодня отсутствует на рынке.` };
      }

      const haggleEntry = getHaggleEntry(state, calState, trader.id);
      const priceMod = getEffectivePriceModifierInfo(trader, haggleEntry);
      if (!isSenderGM && priceMod.blockedByHostility) {
        return { ok: false, reason: `${trader.name} настроен враждебно и отказывается торговать.` };
      }

      const buyReqs = Array.isArray(payload.buyItems) ? payload.buyItems : [];
      const sellReqs = Array.isArray(payload.sellItems) ? payload.sellItems : [];
      if (!buyReqs.length && !sellReqs.length) {
        return { ok: false, reason: "Корзина пуста." };
      }

      // 1. Валидация покупок
      const resolvedBuys = [];
      let totalBuyCp = 0;

      for (const req of buyReqs) {
        const ware = trader.wares.find((w) => w.id === req.wareId);
        if (!ware) return { ok: false, reason: "Один из товаров в корзине больше не существует." };
        if (!isSenderGM && ware.hidden) {
          return { ok: false, reason: `Товар «${ware.name}» скрыт Мастером.` };
        }
        if (!isSenderGM && ware.friendsOnly && trader.reputation !== "friend") {
          return { ok: false, reason: `Товар «${ware.name}» доступен только со статусом «Свой человек».` };
        }
        const qty = Math.max(1, Math.round(Number(req.qty) || 1));
        if (!ware.unlimited && (ware.stock ?? 0) < qty) {
          return { ok: false, reason: `Недостаточно запасов «${ware.name}» (доступно ${ware.stock ?? 0}, нужно ${qty}).` };
        }

        const unitCp = computeWareEffectivePriceCp(ware, trader, haggleEntry);
        const lineCp = unitCp * qty;
        totalBuyCp += lineCp;
        resolvedBuys.push({ ware, qty, unitCp, lineCp });
      }

      // 2. Валидация продаж
      const resolvedSells = [];
      let totalSellCp = 0;

      for (const req of sellReqs) {
        const item = actor.items.get(req.itemId);
        if (!item) return { ok: false, reason: "Один из продаваемых предметов уже отсутствует в инвентаре." };
        const ownedQty = Math.max(1, Math.round(Number(item.system?.quantity ?? 1) || 1));
        const qty = Math.max(1, Math.round(Number(req.qty) || 1));
        if (qty > ownedQty) {
          return { ok: false, reason: `У ${actor.name} недостаточно «${item.name}» (${ownedQty}/${qty}).` };
        }

        const appraisal = appraiseItemForTrader(item, trader);
        const allowOverride = isSenderGM && (Boolean(req.gmForced) || Number.isFinite(Number(req.customUnitCp)));
        if (!appraisal.accepted && !allowOverride) {
          return { ok: false, reason: `${trader.name} не скупает предмет «${item.name}».` };
        }

        const unitCp = (isSenderGM && Number.isFinite(Number(req.customUnitCp)) && Number(req.customUnitCp) >= 0)
          ? Math.round(Number(req.customUnitCp))
          : appraisal.unitSellCp;
        const lineCp = unitCp * qty;
        totalSellCp += lineCp;
        resolvedSells.push({ item, itemName: item.name, ownedQty, qty, unitCp, lineCp });
      }

      // 3. Итоговый баланс сделки
      // netDeltaActorCp: отрицательное = игрок доплачивает; положительное = игрок получает выручку
      const netDeltaActorCp = totalSellCp - totalBuyCp;

      // Проверка кассы торговца (если лимит включён и торговец должен доплатить игроку)
      if (trader.cashLimitEnabled && netDeltaActorCp > 0) {
        const traderCashCp = gpToCp(trader.cashGp);
        if (traderCashCp < netDeltaActorCp) {
          return {
            ok: false,
            reason: `В кассе ${trader.name} недостаточно золота для выкупа (доступно ${formatCp(traderCashCp)}, требуется ${formatCp(netDeltaActorCp)}).`
          };
        }
      }

      // Проверка кошелька игрока и расчёт автоконвертации
      const walletRes = computeCurrencyAfterDelta(actor.system?.currency, netDeltaActorCp);
      if (!walletRes.ok) {
        return {
          ok: false,
          reason: `У ${actor.name} недостаточно монет (не хватает ${formatCp(walletRes.deficitCp)}).`
        };
      }

      // 4. Применяем изменения: валюта игрока
      await actor.update({ "system.currency": walletRes.nextCurrency });

      // 5. Выдача купленных товаров и списание стока
      const purchasedServices = [];
      for (const b of resolvedBuys) {
        if (!b.ware.unlimited) {
          b.ware.stock = Math.max(0, (b.ware.stock ?? 0) - b.qty);
        }
        if (b.ware.isService) {
          purchasedServices.push(b);
        } else {
          const itemObj = await buildPurchasedItemObject(b.ware, b.qty);
          await giveItemWithStacking(actor, itemObj);
        }
      }

      // 6. Удаление / уменьшение проданных предметов с листа актёра
      for (const s of resolvedSells) {
        if (s.qty >= s.ownedQty) {
          await s.item.delete();
        } else {
          await s.item.update({ "system.quantity": s.ownedQty - s.qty });
        }
      }

      // 7. Обновление кассы торговца (если включён лимит)
      if (trader.cashLimitEnabled) {
        const curCashCp = gpToCp(trader.cashGp);
        // Игрок заплатил => в кассу прибавилось (-netDeltaActorCp)
        const nextCashCp = Math.max(0, curCashCp - netDeltaActorCp);
        trader.cashGp = cpToGp(nextCashCp);
      }

      const balanceText = netDeltaActorCp < 0
        ? `Оплачено: ${formatCp(Math.abs(netDeltaActorCp))}`
        : (netDeltaActorCp > 0 ? `Выручка: +${formatCp(netDeltaActorCp)}` : "Ровный бартер (0 зм)");

      pushLog(state, `${actor.name} ↔ ${trader.name}: ${balanceText}`);
      await saveTradeStateAsGM(state);

      // 8. Квитанция сделки в чат Foundry
      const boughtListHtml = resolvedBuys.length
        ? `<div style="margin-bottom:6px;"><strong style="color:#d4a24c;">Куплено:</strong><ul style="margin:3px 0 0 16px; padding:0;">
            ${resolvedBuys.map((b) => `<li>${escapeHtml(b.ware.name)}${b.ware.isService ? " <em>(Услуга)</em>" : ""} ×${b.qty} — <b>${formatCp(b.lineCp)}</b></li>`).join("")}
          </ul></div>`
        : "";

      const soldListHtml = resolvedSells.length
        ? `<div style="margin-bottom:6px;"><strong style="color:#62c388;">Продано:</strong><ul style="margin:3px 0 0 16px; padding:0;">
            ${resolvedSells.map((s) => `<li>${escapeHtml(s.itemName)} ×${s.qty} — <b>+${formatCp(s.lineCp)}</b></li>`).join("")}
          </ul></div>`
        : "";

      const modNote = priceMod.totalPercent !== 0
        ? `<div style="font-size:11px; color:#b8a7d9; margin-bottom:5px;">Модификатор цены: ${priceMod.totalPercent > 0 ? `+${priceMod.totalPercent}%` : `${priceMod.totalPercent}%`} (${REPUTATION_LEVELS[trader.reputation]?.label || ""}${priceMod.hagglePercent ? `, торг ${priceMod.hagglePercent > 0 ? `+${priceMod.hagglePercent}%` : `${priceMod.hagglePercent}%`}` : ""})</div>`
        : "";

      await postTradeChat({
        title: `Квитанция сделки: ${escapeHtml(trader.name)}`,
        subtitle: `${escapeHtml(actor.name)} • ${escapeHtml(trader.location)} • ${calState.dayFull} (${calState.weekParityLabel})`,
        accent: "#d4a24c",
        speakerActor: actor,
        bodyHtml: `
          ${modNote}
          ${boughtListHtml}
          ${soldListHtml}
          <div style="border-top:1px solid rgba(255,255,255,0.12); padding-top:6px; margin-top:4px; font-weight:700; color:${netDeltaActorCp > 0 ? "#62c388" : "#f0cb78"};">
            Итого: ${balanceText}
          </div>`
      });

      // Отдельная акцентная карточка для оказанных услуг
      if (purchasedServices.length) {
        const srvHtml = purchasedServices.map((b) => `
          <div style="margin-bottom:5px;">
            <strong>${escapeHtml(b.ware.name)}${b.qty > 1 ? ` ×${b.qty}` : ""}</strong>
            ${b.ware.description ? `<div style="color:#cfc6b8; font-size:12px;">${escapeHtml(b.ware.description)}</div>` : ""}
          </div>`).join("");
        await postTradeChat({
          title: `Оказана услуга: ${escapeHtml(trader.name)}`,
          subtitle: `Заказчик: ${escapeHtml(actor.name)}`,
          accent: "#b374ff",
          speakerActor: actor,
          bodyHtml: srvHtml
        });
      }

      return { ok: true, message: `Сделка с ${trader.name} завершена! ${balanceText}` };
    }

    // -------------------------------------------------------------------------
    // ЗАПИСЬ РЕЗУЛЬТАТА ТОРГА (HAGGLE)
    // -------------------------------------------------------------------------
    case "recordHaggle": {
      const trader = state.traders.find((t) => t.id === payload.traderId);
      if (!trader) return { ok: false, reason: "Торговец не найден." };
      if (!trader.allowHaggle) return { ok: false, reason: `${trader.name} не торгуется.` };
      if (!isSenderGM && !isMarketOpen()) return { ok: false, reason: "Рынок закрыт." };

      const dayLedger = state.haggleLedger[calState.dayKey] || {};
      if (dayLedger[trader.id]) {
        return { ok: false, reason: `Сегодня с ${trader.name} уже пытались торговаться.` };
      }

      const outcome = ["success", "fail", "critFail"].includes(payload.outcome) ? payload.outcome : "fail";
      const modifierPercent = outcome === "success" ? -10 : (outcome === "critFail" ? 10 : 0);

      dayLedger[trader.id] = {
        outcome,
        modifierPercent,
        rollTotal: Number(payload.rollTotal) || 0,
        dc: Number(payload.dc) || trader.haggleDC,
        actorName: String(payload.actorName || senderName)
      };
      state.haggleLedger[calState.dayKey] = dayLedger;

      // Чистим старые записи старше 14 ключей, чтобы не раздувать настройки
      const keys = Object.keys(state.haggleLedger);
      if (keys.length > 14) {
        for (const k of keys.slice(0, keys.length - 14)) {
          delete state.haggleLedger[k];
        }
      }

      await saveTradeStateAsGM(state);

      const accent = outcome === "success" ? "#5bb974" : (outcome === "critFail" ? "#e05a5a" : "#9aa5b5");
      const verdict = outcome === "success"
        ? "Успех! Торговец впечатлён и делает временную скидку <strong>−10%</strong> на сегодня."
        : (outcome === "critFail"
          ? "Провал на 5+! Торговец оскорблён и поднимает цены на <strong>+10%</strong> до следующего дня."
          : "Неудача. Торговец остался при своих ценах (повторный торг возможен завтра).");

      const actor = payload.actorId ? game.actors.get(payload.actorId) : null;
      await postTradeChat({
        title: `Торг: ${escapeHtml(trader.name)}`,
        subtitle: `${escapeHtml(payload.actorName || senderName)} • Бросок ${payload.rollTotal} против СЛ ${payload.dc}`,
        accent,
        speakerActor: actor,
        bodyHtml: verdict
      });

      return { ok: true, message: outcome === "success" ? "Успешный торг (−10%)!" : (outcome === "critFail" ? "Торговец обижен (+10% к ценам)!" : "Торг не удался — цены прежние.") };
    }

    // -------------------------------------------------------------------------
    // УПРАВЛЕНИЕ ВРЕМЕНЕМ, РЫНКОМ И RESTOCK (ТОЛЬКО ГМ)
    // -------------------------------------------------------------------------
    case "advanceDay": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может переключать дни." };
      const delta = Number(payload.delta) >= 0 ? 1 : -1;
      let nextDay = state.currentDay + delta;
      let nextWeek = state.weekNumber;
      if (nextDay > 6) {
        nextDay = 0;
        nextWeek += 1;
      } else if (nextDay < 0) {
        nextDay = 6;
        nextWeek = Math.max(1, nextWeek - 1);
      }
      state.currentDay = nextDay;
      state.weekNumber = nextWeek;
      await saveTradeStateAsGM(state);
      const nextCal = getCurrentCalendarState(state);
      return { ok: true, message: `Текущий день: ${nextCal.dayFull}, Неделя ${nextCal.weekNumber} (${nextCal.weekParityLabel})` };
    }

    case "setDay": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может задавать день." };
      state.currentDay = ((Math.round(Number(payload.dayIndex) || 0) % 7) + 7) % 7;
      if (Number.isFinite(Number(payload.weekNumber))) {
        state.weekNumber = Math.max(1, Math.round(Number(payload.weekNumber)));
      }
      await saveTradeStateAsGM(state);
      return { ok: true, message: "День недели обновлён." };
    }

    case "toggleWeekParity": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может переключать неделю." };
      state.weekNumber = state.weekNumber % 2 === 0 ? state.weekNumber + 1 : state.weekNumber + 1;
      await saveTradeStateAsGM(state);
      const nextCal = getCurrentCalendarState(state);
      return { ok: true, message: `Переключено: Неделя ${nextCal.weekNumber} (${nextCal.weekParityLabel})` };
    }

    case "toggleMarketOpen": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может открывать/закрывать рынок." };
      const next = !isMarketOpen();
      await game.settings.set(MODULE_ID, "marketOpen", next);
      return { ok: true, message: next ? "Рынок Эмбервуда ОТКРЫТ для игроков." : "Рынок ЗАКРЫТ (режим вылазки в руины)." };
    }

    case "toggleScheduleVisibility": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может менять видимость расписания." };
      const next = !isScheduleVisibleToPlayers();
      await game.settings.set(MODULE_ID, "showScheduleToPlayers", next);
      return { ok: true, message: next ? "Расписание караванов на 7 дней открыто для игроков!" : "Расписание караванов скрыто от игроков." };
    }

    case "toggleCalendarSync": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может менять режим календаря." };
      const next = !isCalendarSyncEnabled();
      await game.settings.set(MODULE_ID, "useCalendarSync", next);
      return { ok: true, message: next ? "Включена синхронизация с календарём мира." : "Включено ручное управление днями." };
    }

    case "restockTraders": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может обновлять запасы." };
      const targets = payload.traderId
        ? state.traders.filter((t) => t.id === payload.traderId)
        : state.traders;

      let updatedCount = 0;
      for (const tr of targets) {
        if (tr.cashLimitEnabled) tr.cashGp = tr.baseCashGp;
        for (const w of tr.wares) {
          if (w.unlimited) continue;
          const rolled = await evaluateRestockCount(w.restockFormula, w.baseStock);
          w.stock = rolled;
          updatedCount += 1;
        }
      }
      // Сбрасываем дневной торг при полном обновлении
      if (!payload.traderId) {
        state.haggleLedger = {};
      }
      pushLog(state, payload.traderId
        ? `ГМ обновил запасы торговца: ${targets[0]?.name || ""}`
        : `ГМ обновил недельные запасы всех торговцев (${updatedCount} поз.)`);
      await saveTradeStateAsGM(state);
      return {
        ok: true,
        message: payload.traderId
          ? `Запасы «${targets[0]?.name}» обновлены (${updatedCount} поз.)!`
          : `Недельные запасы всех торговцев обновлены (${updatedCount} поз.)!`
      };
    }

    // -------------------------------------------------------------------------
    // GM-КОНСТРУКТОР ТОРГОВЦЕВ И ТОВАРОВ
    // -------------------------------------------------------------------------
    case "saveTrader": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может редактировать торговцев." };
      const clean = normalizeTrader(payload.trader);
      const idx = state.traders.findIndex((t) => t.id === clean.id);
      if (idx >= 0) {
        // Сохраняем существующие товары, если редактор их не перезаписал
        if (!Array.isArray(payload.trader?.wares)) {
          clean.wares = state.traders[idx].wares;
        }
        state.traders[idx] = clean;
      } else {
        state.traders.push(clean);
      }
      await saveTradeStateAsGM(state);
      return { ok: true, traderId: clean.id, message: `Торговец «${clean.name}» сохранён.` };
    }

    case "duplicateTrader": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может дублировать торговцев." };
      const src = state.traders.find((t) => t.id === payload.traderId);
      if (!src) return { ok: false, reason: "Торговец не найден." };
      const copy = foundry.utils.deepClone(src);
      copy.id = `tr_${foundry.utils.randomID(8)}`;
      copy.name = `${src.name} (копия)`;
      copy.wares = copy.wares.map((w) => ({ ...w, id: `w_${foundry.utils.randomID(8)}` }));
      state.traders.push(copy);
      await saveTradeStateAsGM(state);
      return { ok: true, traderId: copy.id, message: `Создана копия: «${copy.name}».` };
    }

    case "deleteTrader": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может удалять торговцев." };
      const target = state.traders.find((t) => t.id === payload.traderId);
      state.traders = state.traders.filter((t) => t.id !== payload.traderId);
      await saveTradeStateAsGM(state);
      return { ok: true, message: target ? `Торговец «${target.name}» удалён.` : "Торговец удалён." };
    }

    case "toggleTraderHidden": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может скрывать торговцев." };
      const tr = state.traders.find((t) => t.id === payload.traderId);
      if (!tr) return { ok: false, reason: "Торговец не найден." };
      tr.hidden = !tr.hidden;
      await saveTradeStateAsGM(state);
      return { ok: true, message: tr.hidden ? `«${tr.name}» скрыт от игроков.` : `«${tr.name}» снова виден.` };
    }

    case "toggleTraderPresent": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может менять присутствие." };
      const tr = state.traders.find((t) => t.id === payload.traderId);
      if (!tr) return { ok: false, reason: "Торговец не найден." };
      tr.presentNow = !tr.presentNow;
      await saveTradeStateAsGM(state);
      return { ok: true, message: tr.presentNow ? `«${tr.name}» теперь присутствует на рынке!` : `«${tr.name}» отправлен вне хаба.` };
    }

    case "setTraderReputation": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может менять репутацию." };
      const tr = state.traders.find((t) => t.id === payload.traderId);
      if (!tr) return { ok: false, reason: "Торговец не найден." };
      if (!(payload.reputation in REPUTATION_LEVELS)) return { ok: false, reason: "Неверный уровень репутации." };
      tr.reputation = payload.reputation;
      await saveTradeStateAsGM(state);
      return { ok: true, message: `Отношения с «${tr.name}»: ${REPUTATION_LEVELS[tr.reputation].label}.` };
    }

    case "saveWare": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может редактировать прилавок." };
      const tr = state.traders.find((t) => t.id === payload.traderId);
      if (!tr) return { ok: false, reason: "Торговец не найден." };
      const clean = normalizeWare(payload.ware);
      const idx = tr.wares.findIndex((w) => w.id === clean.id);
      if (idx >= 0) tr.wares[idx] = clean;
      else tr.wares.push(clean);
      await saveTradeStateAsGM(state);
      return { ok: true, message: `Позиция «${clean.name}» сохранена.` };
    }

    case "patchWare": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может менять товары." };
      const tr = state.traders.find((t) => t.id === payload.traderId);
      const ware = tr?.wares.find((w) => w.id === payload.wareId);
      if (!ware) return { ok: false, reason: "Товар не найден." };

      const patch = payload.patch || {};
      if ("priceGp" in patch) ware.priceGp = Math.max(0, Math.round((Number(patch.priceGp) || 0) * 100) / 100);
      if ("restockFormula" in patch) ware.restockFormula = String(patch.restockFormula || "").trim();
      if ("hidden" in patch) ware.hidden = Boolean(patch.hidden);
      if ("friendsOnly" in patch) ware.friendsOnly = Boolean(patch.friendsOnly);
      if ("unlimited" in patch) {
        ware.unlimited = Boolean(patch.unlimited);
        if (ware.unlimited) {
          ware.stock = null;
        } else {
          ware.stock = Math.max(0, Math.round(Number(ware.baseStock ?? 1) || 1));
          if (ware.baseStock === null) ware.baseStock = ware.stock;
        }
      }
      if ("stockDelta" in patch) {
        if (ware.unlimited) {
          ware.unlimited = false;
          ware.stock = Math.max(0, 1 + Math.round(Number(patch.stockDelta) || 0));
          ware.baseStock = ware.stock;
        } else {
          ware.stock = Math.max(0, (ware.stock ?? 0) + Math.round(Number(patch.stockDelta) || 0));
        }
      }
      if ("stock" in patch && !ware.unlimited) {
        ware.stock = Math.max(0, Math.round(Number(patch.stock) || 0));
      }

      await saveTradeStateAsGM(state);
      return { ok: true };
    }

    case "deleteWare": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может удалять товары." };
      const tr = state.traders.find((t) => t.id === payload.traderId);
      if (!tr) return { ok: false, reason: "Торговец не найден." };
      tr.wares = tr.wares.filter((w) => w.id !== payload.wareId);
      await saveTradeStateAsGM(state);
      return { ok: true, message: "Товар удалён с прилавка." };
    }

    case "dropItemAsWare": {
      if (!isSenderGM) return { ok: false, reason: "Только ГМ может добавлять товары перетаскиванием." };
      const tr = state.traders.find((t) => t.id === payload.traderId);
      if (!tr) return { ok: false, reason: "Торговец не найден." };

      const uuid = String(payload.uuid || "").trim();
      let doc = null;
      if (uuid) {
        try {
          doc = await fromUuid(uuid);
        } catch {}
      }
      if (!doc || doc.documentName !== "Item") {
        return { ok: false, reason: "Можно перетаскивать только документы Item (предметы из компендиумов или мира)." };
      }

      const baseUnitCp = getItemBaseUnitPriceCp(doc);
      const multipliedCp = Math.round(baseUnitCp * (tr.priceMultiplier || 1));
      const priceGp = multipliedCp > 0 ? cpToGp(multipliedCp) : 10;
      const matId = doc.flags?.[HIDEOUT_MODULE_ID]?.materialId || "";
      const rawDesc = String(doc.system?.description?.value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const shortDesc = rawDesc.length > 180 ? `${rawDesc.slice(0, 177)}...` : rawDesc;

      const ware = normalizeWare({
        id: `w_${foundry.utils.randomID(8)}`,
        name: doc.name,
        img: doc.img || "icons/svg/item-bag.svg",
        description: shortDesc,
        priceGp,
        stock: 3,
        baseStock: 3,
        unlimited: false,
        restockFormula: "",
        isService: false,
        friendsOnly: false,
        hidden: false,
        itemUuid: doc.uuid,
        itemType: doc.type || "loot",
        hideoutMaterialId: matId
      });

      tr.wares.push(ware);
      await saveTradeStateAsGM(state);
      return {
        ok: true,
        message: `Добавлено «${ware.name}» (${formatCp(gpToCp(ware.priceGp))}, множитель лавки ×${tr.priceMultiplier}).`
      };
    }

    // -------------------------------------------------------------------------
    // БЭКАП / ИМПОРТ / ЗАГРУЗКА ПРЕСЕТА ЭМБЕРВУДА
    // -------------------------------------------------------------------------
    case "importState": {
      if (!isSenderGM) return { ok: false, reason: "Импорт доступен только ГМу." };
      let obj;
      try {
        obj = typeof payload.jsonText === "string" ? JSON.parse(payload.jsonText) : payload.jsonText;
      } catch (err) {
        return { ok: false, reason: `Невалидный JSON: ${err.message}` };
      }
      if (!obj || typeof obj !== "object" || !Array.isArray(obj.traders)) {
        return { ok: false, reason: "JSON не содержит массив traders (неверный формат)." };
      }
      const next = {
        schemaVersion: 1,
        currentDay: Number.isInteger(Number(obj.currentDay)) ? ((Number(obj.currentDay) % 7) + 7) % 7 : state.currentDay,
        weekNumber: Math.max(1, Math.round(Number(obj.weekNumber) || state.weekNumber)),
        traders: obj.traders.map(normalizeTrader),
        haggleLedger: {},
        activityLog: Array.isArray(obj.activityLog) ? obj.activityLog.slice(0, 40) : []
      };
      await saveTradeStateAsGM(next);
      return { ok: true, message: `Импортировано торговцев: ${next.traders.length}.` };
    }

    case "loadEmberwoodPreset": {
      if (!isSenderGM) return { ok: false, reason: "Загрузка пресета доступна только ГМу." };
      const mode = payload.mode === "merge" ? "merge" : "replace";
      const preset = createEmberwoodPresetTraders().map(normalizeTrader);
      if (mode === "merge") {
        const existingIds = new Set(state.traders.map((t) => t.id));
        let added = 0;
        for (const p of preset) {
          if (!existingIds.has(p.id)) {
            state.traders.push(p);
            added += 1;
          }
        }
        await saveTradeStateAsGM(state);
        return { ok: true, message: `Добавлено недостающих торговцев из пресета Эмбервуда: ${added}.` };
      } else {
        state.traders = preset;
        state.haggleLedger = {};
        await saveTradeStateAsGM(state);
        return { ok: true, message: `Загружен полный пресет Эмбервуда (${preset.length} NPC).` };
      }
    }

    default:
      return { ok: false, reason: `Неизвестное действие: ${type}` };
  }
}

// =============================================================================
// СОКЕТ-МОСТ: SOCKETLIB (ПРИОРИТЕТ) + РЕЗЕРВНЫЙ GAME.SOCKET
// =============================================================================

export function initSocketlibBridge() {
  if (socketlibSocket) return socketlibSocket;
  if (globalThis.socketlib?.registerModule) {
    try {
      socketlibSocket = globalThis.socketlib.registerModule(MODULE_ID);
      socketlibSocket.register("executeTradeAction", async (type, payload, senderUserId) => {
        return await executeTradeActionAsGM(type, payload, senderUserId);
      });
      console.log(`${MODULE_ID} | Подключён сокет socketlib.`);
    } catch (err) {
      console.warn(`${MODULE_ID} | Не удалось зарегистрировать socketlib, используется fallback game.socket.`, err);
      socketlibSocket = null;
    }
  }
  return socketlibSocket;
}

export function registerFallbackSocket() {
  game.socket.on(SOCKET_NAME, async (msg) => {
    if (!msg) return;
    if (msg.action === "rpc") {
      if (game.users.activeGM?.id !== game.user.id) return;
      let result;
      try {
        result = await executeTradeActionAsGM(msg.type, msg.payload, msg.senderId);
      } catch (err) {
        console.error(`${MODULE_ID}: RPC error`, err);
        result = { ok: false, reason: `Ошибка сервера: ${err.message}` };
      }
      game.socket.emit(SOCKET_NAME, {
        action: "rpcResult",
        requestId: msg.requestId,
        targetUserId: msg.senderId,
        result
      });
    } else if (msg.action === "rpcResult" && msg.targetUserId === game.user.id) {
      const resolver = pendingFallbackRequests.get(msg.requestId);
      if (resolver) {
        pendingFallbackRequests.delete(msg.requestId);
        resolver(msg.result);
      }
    }
  });
}

export async function dispatchTradeAction(type, payload = {}, { silent = false } = {}) {
  const showToast = (res) => {
    if (silent || !res) return;
    if (res.ok && res.message) ui.notifications.info(res.message);
    else if (!res.ok && res.reason) ui.notifications.warn(res.reason);
  };

  if (game.user.isGM) {
    const res = await executeTradeActionAsGM(type, payload, game.user.id);
    showToast(res);
    return res;
  }

  if (!game.users.activeGM) {
    const res = { ok: false, reason: "Для проведения торговой операции Мастер должен быть в сети." };
    showToast(res);
    return res;
  }

  // Приоритет 1: socketlib
  if (!socketlibSocket) initSocketlibBridge();
  if (socketlibSocket) {
    try {
      const res = await socketlibSocket.executeAsGM("executeTradeAction", type, payload, game.user.id);
      showToast(res);
      return res;
    } catch (err) {
      console.error(`${MODULE_ID}: socketlib executeAsGM error`, err);
      const res = { ok: false, reason: `Ошибка связи с Мастером: ${err.message}` };
      showToast(res);
      return res;
    }
  }

  // Приоритет 2: встроенный game.socket fallback
  const requestId = foundry.utils.randomID(12);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingFallbackRequests.delete(requestId);
      const res = { ok: false, reason: "Таймаут ответа от Мастера. Попробуйте ещё раз." };
      showToast(res);
      resolve(res);
    }, 10000);

    pendingFallbackRequests.set(requestId, (res) => {
      clearTimeout(timer);
      showToast(res);
      resolve(res);
    });

    game.socket.emit(SOCKET_NAME, {
      action: "rpc",
      requestId,
      type,
      payload,
      senderId: game.user.id
    });
  });
}
