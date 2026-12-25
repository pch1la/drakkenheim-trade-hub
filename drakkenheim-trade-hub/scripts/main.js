/**
 * Drakkenheim Trade & Caravan Hub — Точка входа модуля (Foundry VTT v14.371 / dnd5e 6.1.2).
 * Регистрация настроек, шаблонов Handlebars, сокета socketlib, хуков календаря и живой синхронизации актёров.
 */

import {
  MODULE_ID,
  DEFAULT_DAY_SHORT,
  DEFAULT_DAY_FULL,
  createDefaultTradeState
} from "./presets-emberwood.js";

import {
  getTradeState,
  onTradeStateChanged,
  notifyTradeListeners,
  initSocketlibBridge,
  registerFallbackSocket,
  dispatchTradeAction
} from "./trade-engine.js";

import { DrakkenheimTradeApp } from "./trade-app.js";
import { TradeBackupApp } from "./trader-editor.js";

let tradeApp = null;
let renderTimer = null;

function getOrCreateApp() {
  if (!tradeApp) tradeApp = new DrakkenheimTradeApp();
  return tradeApp;
}

export function openTradeHub({ traderId = null, view = null } = {}) {
  const app = getOrCreateApp();
  if (traderId) app._selectedTraderId = traderId;
  if (view) app._view = view;
  app.render({ force: true });
  return app;
}

function scheduleLiveRefresh() {
  if (!tradeApp?.rendered) return;
  if (renderTimer) clearTimeout(renderTimer);
  renderTimer = setTimeout(() => {
    renderTimer = null;
    if (tradeApp?.rendered) tradeApp.render({ force: false });
  }, 60);
}

// =============================================================================
// SOCKETLIB HOOK (СРАБАТЫВАЕТ ДО READY)
// =============================================================================

Hooks.once("socketlib.ready", () => {
  initSocketlibBridge();
});

// =============================================================================
// INIT: НАСТРОЙКИ И ПРЕДЗАГРУЗКА PARTIALS HANDLEBARS (v14 API)
// =============================================================================

Hooks.once("init", async () => {
  const onUpdate = () => notifyTradeListeners();

  // Скрытое хранилище всех торговцев, расписания и журнала
  game.settings.register(MODULE_ID, "tradeState", {
    scope: "world",
    config: false,
    type: String,
    default: JSON.stringify(createDefaultTradeState()),
    onChange: onUpdate
  });

  // Глобальный тумблер «Рынок открыт / закрыт»
  game.settings.register(MODULE_ID, "marketOpen", {
    name: "DTH.Settings.MarketOpenName",
    hint: "DTH.Settings.MarketOpenHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: onUpdate
  });

  // Видимость расписания караванов на 7 дней для игроков (связка с Картографическим столом)
  game.settings.register(MODULE_ID, "showScheduleToPlayers", {
    name: "DTH.Settings.ShowScheduleName",
    hint: "DTH.Settings.ShowScheduleHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: onUpdate
  });

  // Синхронизация с Simple Timekeeping & Calendar / календарём мира
  game.settings.register(MODULE_ID, "useCalendarSync", {
    name: "DTH.Settings.CalendarSyncName",
    hint: "DTH.Settings.CalendarSyncHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: onUpdate
  });

  // Настраиваемые названия дней недели
  game.settings.register(MODULE_ID, "dayShortNames", {
    name: "DTH.Settings.DayNamesName",
    hint: "DTH.Settings.DayNamesHint",
    scope: "world",
    config: true,
    type: String,
    default: DEFAULT_DAY_SHORT.join(", "),
    onChange: onUpdate
  });

  game.settings.register(MODULE_ID, "dayFullNames", {
    name: "DTH.Settings.DayFullNamesName",
    hint: "DTH.Settings.DayFullNamesHint",
    scope: "world",
    config: true,
    type: String,
    default: DEFAULT_DAY_FULL.join(", "),
    onChange: onUpdate
  });

  // Меню бэкапа и пресетов Эмбервуда
  game.settings.registerMenu(MODULE_ID, "backupMenu", {
    name: "DTH.Settings.BackupMenuName",
    label: "DTH.Settings.BackupMenuLabel",
    hint: "DTH.Settings.BackupMenuHint",
    icon: "fa-solid fa-file-code",
    type: TradeBackupApp,
    restricted: true
  });

  // Предзагрузка шаблонов и партиалов (v14 API)
  const loader = foundry.applications?.handlebars?.loadTemplates ?? globalThis.loadTemplates;
  if (typeof loader === "function") {
    await loader([
      `modules/${MODULE_ID}/templates/trade-hub.hbs`,
      `modules/${MODULE_ID}/templates/schedule-view.hbs`,
      `modules/${MODULE_ID}/templates/trader-editor.hbs`,
      `modules/${MODULE_ID}/templates/ware-editor.hbs`,
      `modules/${MODULE_ID}/templates/backup-modal.hbs`
    ]);
  }
});

// =============================================================================
// КНОПКА В SCENE CONTROLS (v14 OBJECT + LEGACY ARRAY)
// =============================================================================

Hooks.on("getSceneControlButtons", (controls) => {
  const isV14Object = !Array.isArray(controls) && controls && typeof controls === "object";
  const toolDef = {
    name: "drakkenheim-trade-hub",
    title: game.i18n?.localize("DTH.SceneControlTitle") || "Торговля / Эмбервуд",
    icon: "fa-solid fa-coins",
    button: true,
    visible: true,
    ...(isV14Object ? { onChange: () => openTradeHub() } : { onClick: () => openTradeHub() })
  };

  if (Array.isArray(controls)) {
    const tokenCtrl = controls.find((c) => c.name === "token" || c.name === "tokens");
    if (tokenCtrl?.tools) {
      if (Array.isArray(tokenCtrl.tools)) tokenCtrl.tools.push(toolDef);
      else tokenCtrl.tools["drakkenheim-trade-hub"] = toolDef;
    }
  } else if (isV14Object) {
    const tokenGroup = controls.tokens ?? controls.token ?? Object.values(controls)[0];
    if (tokenGroup?.tools) {
      if (Array.isArray(tokenGroup.tools)) tokenGroup.tools.push(toolDef);
      else tokenGroup.tools["drakkenheim-trade-hub"] = toolDef;
    }
  }
});

// =============================================================================
// READY: СОКЕТЫ, ПУБЛИЧНОЕ API И ПОДПИСКИ
// =============================================================================

Hooks.once("ready", () => {
  initSocketlibBridge();
  registerFallbackSocket();

  onTradeStateChanged(() => scheduleLiveRefresh());

  // Публичный API для макросов и интеграций
  const mod = game.modules.get(MODULE_ID);
  if (mod) {
    mod.api = {
      open: (opts = {}) => openTradeHub(opts),
      openTrader: (traderId) => openTradeHub({ traderId, view: "market" }),
      openSchedule: () => openTradeHub({ view: "schedule" }),
      openBackup: () => new TradeBackupApp().render({ force: true }),
      getState: () => getTradeState(),
      restockAll: () => dispatchTradeAction("restockTraders", {}),
      setMarketOpen: async (open) => {
        if (!game.user.isGM) return ui.notifications.warn("Только ГМ может управлять статусом рынка.");
        await game.settings.set(MODULE_ID, "marketOpen", Boolean(open));
      }
    };
  }
});

// =============================================================================
// ЖИВАЯ СИНХРОНИЗАЦИЯ С ИНВЕНТАРЁМ, МОНЕТАМИ И КАЛЕНДАРЁМ
// =============================================================================

function isWatchedActor(actor) {
  if (!actor || actor.type !== "character") return false;
  if (!tradeApp?.rendered) return false;
  return !tradeApp.selectedActorId || tradeApp.selectedActorId === actor.id;
}

Hooks.on("updateActor", (actor) => {
  if (isWatchedActor(actor)) scheduleLiveRefresh();
});

Hooks.on("createItem", (item) => {
  if (isWatchedActor(item?.parent)) scheduleLiveRefresh();
});

Hooks.on("updateItem", (item) => {
  if (isWatchedActor(item?.parent)) scheduleLiveRefresh();
});

Hooks.on("deleteItem", (item) => {
  if (isWatchedActor(item?.parent)) scheduleLiveRefresh();
});

// Реакция на смену времени/даты в Simple Timekeeping & Calendar и календаре Foundry
Hooks.on("updateWorldTime", () => {
  scheduleLiveRefresh();
});

Hooks.on("simple-calendar-date-time-change", () => {
  scheduleLiveRefresh();
});
