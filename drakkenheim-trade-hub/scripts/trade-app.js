/**
 * Drakkenheim Trade & Caravan Hub — Основное окно торговли (ApplicationV2 + HandlebarsApplicationMixin).
 * 3-колоночный готический интерфейс с живой синхронизацией актёра, бартерной корзиной,
 * графиком караванов на 7 дней, карточкой «О торговце» и инлайн-конструктором ГМа.
 */

import {
  MODULE_ID,
  REPUTATION_LEVELS,
  BUY_CATEGORIES
} from "./presets-emberwood.js";

import {
  normStr,
  getTradeState,
  getCurrentCalendarState,
  isMarketOpen,
  isScheduleVisibleToPlayers,
  isTraderAvailableToday,
  formatTraderScheduleBadge,
  gpToCp,
  formatCp,
  formatGpShort,
  getActorCurrencySummary,
  getHaggleEntry,
  getEffectivePriceModifierInfo,
  computeWareEffectivePriceCp,
  appraiseItemForTrader,
  rollHagglePersuasion,
  dispatchTradeAction
} from "./trade-engine.js";

import {
  TraderEditorApp,
  WareEditorApp,
  TradeBackupApp
} from "./trader-editor.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

function getSelectableActors() {
  if (!game.actors) return [];
  const chars = game.actors
    .filter((a) => a.type === "character")
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  if (game.user.isGM) return chars;
  return chars.filter((a) => a.isOwner);
}

function getDragData(event) {
  try {
    const fn = foundry.applications?.ux?.TextEditor?.implementation?.getDragEventData
      ?? TextEditor?.getDragEventData;
    return fn ? fn(event) : JSON.parse(event.dataTransfer?.getData("text/plain") || "{}");
  } catch {
    return {};
  }
}

export class DrakkenheimTradeApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "drakkenheim-trade-hub-app",
    classes: ["dth-window", "dth-theme"],
    window: {
      title: "Эмбервуд: Торговля и Караваны",
      icon: "fa-solid fa-coins",
      resizable: true
    },
    position: {
      width: 1260,
      height: 790
    }
  };

  static PARTS = {
    main: {
      template: `modules/${MODULE_ID}/templates/trade-hub.hbs`,
      scrollable: [
        ".dth-trader-list",
        ".dth-wares-scroll",
        ".dth-inv-scroll",
        ".dth-cart-scroll",
        ".dth-schedule-scroll"
      ]
    }
  };

  constructor(options = {}) {
    super(options);
    this._view = "market";            // "market" | "schedule"
    this._traderFilter = "today";     // "today" | "all" | "permanent" | "caravans" | "hidden"
    this._traderSearch = "";
    this._selectedTraderId = null;
    this._selectedActorId = null;
    this._invFilter = "all";          // "all" | "loot" | "materials" | "gear" | "consumables"
    this._invSearch = "";
    this._gmInlineEdit = false;       // быстрый инлайн-режим правки прилавка для ГМа
    this._carts = new Map();          // traderId -> { buy: Map<wareId, qty>, sell: Map<itemId, { qty, gmForced, customUnitCp }> }
    this._focusRestore = null;        // { selector, start, end }
  }

  get selectedActorId() {
    return this._selectedActorId;
  }

  _getCart(traderId) {
    if (!traderId) return { buy: new Map(), sell: new Map() };
    if (!this._carts.has(traderId)) {
      this._carts.set(traderId, { buy: new Map(), sell: new Map() });
    }
    return this._carts.get(traderId);
  }

  _clearCart(traderId) {
    if (traderId) this._carts.set(traderId, { buy: new Map(), sell: new Map() });
  }

  _resolveActorId() {
    const actors = getSelectableActors();
    if (this._selectedActorId && actors.some((a) => a.id === this._selectedActorId)) {
      return this._selectedActorId;
    }
    if (!game.user.isGM && game.user.character && actors.some((a) => a.id === game.user.character.id)) {
      this._selectedActorId = game.user.character.id;
      return this._selectedActorId;
    }
    const controlled = canvas?.tokens?.controlled?.[0]?.actor;
    if (controlled && actors.some((a) => a.id === controlled.id)) {
      this._selectedActorId = controlled.id;
      return this._selectedActorId;
    }
    this._selectedActorId = actors[0]?.id ?? "";
    return this._selectedActorId;
  }

  _buildBuySummaryAuto(trader) {
    if (trader.buySummary) return trader.buySummary;
    const mult = trader.priceMultiplier && trader.priceMultiplier !== 1
      ? `Наценка ×${trader.priceMultiplier} • `
      : "";
    const cats = (trader.buyCategories || []).filter((c) => c !== "none");
    if (!cats.length) return `${mult}Ничего не скупает`;
    const names = cats.map((c) => BUY_CATEGORIES[c]?.short || c).join(", ");
    return `${mult}Скупает: ${names} (${trader.buyRate}%)`;
  }

  async _prepareContext() {
    const isGM = game.user.isGM;
    const state = getTradeState();
    const cal = getCurrentCalendarState(state);
    const marketOpen = isMarketOpen();
    const showScheduleToPlayers = isScheduleVisibleToPlayers();
    const canTradeNow = isGM || marketOpen;

    // 1. Персонажи и активный актёр
    const actors = getSelectableActors();
    const selectedActorId = this._resolveActorId();
    const selectedActor = actors.find((a) => a.id === selectedActorId) ?? null;
    const actorCurrency = getActorCurrencySummary(selectedActor);

    const actorOptions = actors.map((a) => ({
      id: a.id,
      name: a.name,
      selected: a.id === selectedActorId
    }));

    // 2. Фильтрация списка торговцев (левая панель)
    const searchQ = normStr(this._traderSearch);
    const traderViews = state.traders
      .filter((t) => {
        if (!isGM && t.hidden) return false;
        const availToday = isTraderAvailableToday(t, cal);

        if (!isGM) {
          // Игроки в режиме "Сегодня" видят доступных; в "Постоянные" — постоянных; в "Караваны" — если открыто расписание или доступных
          if (this._traderFilter === "today" && !availToday) return false;
          if (this._traderFilter === "permanent" && t.scheduleType !== "permanent") return false;
          if (this._traderFilter === "caravans" && t.scheduleType !== "weekly") return false;
          if (this._traderFilter === "all" && !availToday && !showScheduleToPlayers && t.scheduleType === "special") return false;
        } else {
          if (this._traderFilter === "today" && !availToday) return false;
          if (this._traderFilter === "permanent" && t.scheduleType !== "permanent") return false;
          if (this._traderFilter === "caravans" && t.scheduleType !== "weekly") return false;
          if (this._traderFilter === "hidden" && !t.hidden && !(t.scheduleType === "special" && !t.presentNow)) return false;
        }

        if (searchQ) {
          const hay = normStr(`${t.name} ${t.subtitle} ${t.location} ${t.buySummary}`);
          if (!hay.includes(searchQ)) return false;
        }
        return true;
      })
      .map((t) => {
        const availToday = isTraderAvailableToday(t, cal);
        const repMeta = REPUTATION_LEVELS[t.reputation] || REPUTATION_LEVELS.stranger;
        return {
          id: t.id,
          name: t.name,
          subtitle: t.subtitle,
          location: t.location,
          portrait: t.portrait,
          initials: (t.name || "?").slice(0, 2).toUpperCase(),
          availToday,
          hidden: t.hidden,
          isSpecialOff: t.scheduleType === "special" && !t.presentNow,
          scheduleType: t.scheduleType,
          scheduleBadge: formatTraderScheduleBadge(t, cal.dayShortNames),
          repId: repMeta.id,
          repLabel: repMeta.short,
          repColor: repMeta.color,
          repIcon: repMeta.icon,
          selected: t.id === this._selectedTraderId
        };
      });

    // Подбираем выбранного торговца
    let selectedTrader = state.traders.find((t) => t.id === this._selectedTraderId) ?? null;
    if (selectedTrader && !isGM && selectedTrader.hidden) selectedTrader = null;
    if (!selectedTrader && traderViews.length > 0) {
      this._selectedTraderId = traderViews[0].id;
      selectedTrader = state.traders.find((t) => t.id === this._selectedTraderId) ?? null;
      traderViews[0].selected = true;
    }

    // 3. Детальная карточка выбранного торговца + прилавок
    let traderDetail = null;
    let cartVm = {
      buyLines: [],
      sellLines: [],
      hasItems: false,
      totalBuyFormatted: "0 зм",
      totalSellFormatted: "0 зм",
      netMode: "even",
      netLabel: "Ровный бартер (0 зм)",
      canAfford: true,
      traderHasCash: true,
      canComplete: false,
      disabledReason: ""
    };
    let inventoryRows = [];

    if (selectedTrader) {
      const availToday = isTraderAvailableToday(selectedTrader, cal);
      const haggleEntry = getHaggleEntry(state, cal, selectedTrader.id);
      const priceMod = getEffectivePriceModifierInfo(selectedTrader, haggleEntry);
      const repMeta = REPUTATION_LEVELS[selectedTrader.reputation] || REPUTATION_LEVELS.stranger;
      const cart = this._getCart(selectedTrader.id);

      // Чистим корзину от удалённых товаров/предметов
      for (const wId of [...cart.buy.keys()]) {
        if (!selectedTrader.wares.some((w) => w.id === wId)) cart.buy.delete(wId);
      }
      if (selectedActor) {
        for (const itemId of [...cart.sell.keys()]) {
          if (!selectedActor.items.get(itemId)) cart.sell.delete(itemId);
        }
      } else {
        cart.sell.clear();
      }

      const reputationButtons = Object.values(REPUTATION_LEVELS).map((r) => ({
        ...r,
        active: selectedTrader.reputation === r.id
      }));

      let haggleState = "disabled";
      let haggleLabel = "Не торгуется";
      if (selectedTrader.allowHaggle) {
        if (!haggleEntry) {
          haggleState = "ready";
          haggleLabel = `Поторговаться (СЛ ${selectedTrader.haggleDC})`;
        } else if (haggleEntry.outcome === "success") {
          haggleState = "success";
          haggleLabel = `Торг успешен (−10% • ${haggleEntry.rollTotal}/${haggleEntry.dc})`;
        } else if (haggleEntry.outcome === "critFail") {
          haggleState = "critFail";
          haggleLabel = `Торговец обижен (+10% • ${haggleEntry.rollTotal}/${haggleEntry.dc})`;
        } else {
          haggleState = "spent";
          haggleLabel = `Торг исчерпан (${haggleEntry.rollTotal}/${haggleEntry.dc})`;
        }
      }

      const canBuyFromTrader = canTradeNow && (isGM || (availToday && !priceMod.blockedByHostility));

      const wares = selectedTrader.wares
        .filter((w) => isGM || !w.hidden)
        .map((w) => {
          const lockedExclusive = w.friendsOnly && selectedTrader.reputation !== "friend";
          const baseCp = gpToCp(w.priceGp);
          const effCp = computeWareEffectivePriceCp(w, selectedTrader, haggleEntry);
          const inCartQty = cart.buy.get(w.id) || 0;
          const outOfStock = !w.unlimited && (w.stock ?? 0) <= 0;
          const canAddMore = canBuyFromTrader
            && (isGM || !lockedExclusive)
            && !outOfStock
            && (w.unlimited || inCartQty < (w.stock ?? 0));

          return {
            ...w,
            lockedExclusive,
            showLockedOverlay: lockedExclusive && !isGM,
            basePriceFormatted: formatCp(baseCp),
            effPriceFormatted: formatCp(effCp),
            priceChanged: effCp !== baseCp,
            priceDiscounted: effCp < baseCp,
            priceMarkup: effCp > baseCp,
            stockDisplay: w.unlimited ? "∞" : String(w.stock ?? 0),
            outOfStock,
            inCartQty,
            canAddMore,
            hasLinkedItem: Boolean(w.itemUuid),
            isHideoutMat: Boolean(w.hideoutMaterialId)
          };
        });

      traderDetail = {
        ...selectedTrader,
        availToday,
        initials: (selectedTrader.name || "?").slice(0, 2).toUpperCase(),
        scheduleBadge: formatTraderScheduleBadge(selectedTrader, cal.dayShortNames),
        isSpecial: selectedTrader.scheduleType === "special",
        buySummaryText: this._buildBuySummaryAuto(selectedTrader),
        repMeta,
        reputationButtons,
        priceMod,
        hasPriceMod: priceMod.totalPercent !== 0,
        priceModLabel: priceMod.totalPercent > 0 ? `+${priceMod.totalPercent}%` : `${priceMod.totalPercent}%`,
        priceModIsDiscount: priceMod.totalPercent < 0,
        blockedByHostility: priceMod.blockedByHostility,
        haggleState,
        haggleLabel,
        haggleClickable: haggleState === "ready" && canTradeNow && Boolean(selectedActor) && (isGM || (availToday && !priceMod.blockedByHostility)),
        cashDisplay: formatGpShort(gpToCp(selectedTrader.cashGp)),
        wares
      };

      // 4. Инвентарь выбранного персонажа (правая панель)
      if (selectedActor) {
        const invSearchQ = normStr(this._invSearch);
        const tradableTypes = new Set(["loot", "consumable", "weapon", "equipment", "tool", "container"]);

        inventoryRows = selectedActor.items
          .filter((item) => tradableTypes.has(item.type))
          .map((item) => {
            const qty = Math.max(1, Math.round(Number(item.system?.quantity ?? 1) || 1));
            const appraisal = appraiseItemForTrader(item, selectedTrader);
            const cartEntry = cart.sell.get(item.id);
            const inCartQty = cartEntry?.qty || 0;
            return {
              id: item.id,
              name: item.name,
              img: item.img || "icons/svg/item-bag.svg",
              type: item.type,
              qty,
              hasMultiple: qty > 1,
              equipped: Boolean(item.system?.equipped),
              filterGroup: appraisal.filterGroup,
              isMaterial: appraisal.isMaterial,
              isDelerium: appraisal.isDelerium,
              isMagic: appraisal.isMagic,
              accepted: appraisal.accepted,
              ratePercent: appraisal.ratePercent,
              unitSellCp: appraisal.unitSellCp,
              unitSellFormatted: formatCp(appraisal.unitSellCp),
              baseUnitFormatted: formatCp(appraisal.baseUnitCp),
              reason: appraisal.reason,
              inCartQty,
              canSellMore: canBuyFromTrader && appraisal.accepted && inCartQty < qty,
              canGmForceSell: isGM && !appraisal.accepted && inCartQty < qty
            };
          })
          .filter((row) => {
            if (this._invFilter !== "all" && row.filterGroup !== this._invFilter) return false;
            if (invSearchQ && !normStr(row.name).includes(invSearchQ)) return false;
            return true;
          })
          .sort((a, b) => {
            if (a.accepted !== b.accepted) return a.accepted ? -1 : 1;
            return a.name.localeCompare(b.name, "ru");
          });
      }

      // 5. Корзина сделки (Покупки − Продажи = Итого)
      let totalBuyCp = 0;
      const buyLines = [];
      for (const [wareId, qty] of cart.buy.entries()) {
        const ware = selectedTrader.wares.find((w) => w.id === wareId);
        if (!ware || qty <= 0) continue;
        const unitCp = computeWareEffectivePriceCp(ware, selectedTrader, haggleEntry);
        const lineCp = unitCp * qty;
        totalBuyCp += lineCp;
        buyLines.push({
          wareId,
          name: ware.name,
          isService: ware.isService,
          qty,
          maxQty: ware.unlimited ? 999 : (ware.stock ?? 0),
          unitFormatted: formatCp(unitCp),
          lineFormatted: formatCp(lineCp)
        });
      }

      let totalSellCp = 0;
      const sellLines = [];
      if (selectedActor) {
        for (const [itemId, entry] of cart.sell.entries()) {
          const item = selectedActor.items.get(itemId);
          if (!item || entry.qty <= 0) continue;
          const appraisal = appraiseItemForTrader(item, selectedTrader);
          const unitCp = (isGM && Number.isFinite(entry.customUnitCp))
            ? entry.customUnitCp
            : appraisal.unitSellCp;
          const lineCp = unitCp * entry.qty;
          totalSellCp += lineCp;
          sellLines.push({
            itemId,
            name: item.name,
            qty: entry.qty,
            maxQty: Math.max(1, Math.round(Number(item.system?.quantity ?? 1) || 1)),
            unitGpValue: Math.round(unitCp) / 100,
            unitFormatted: formatCp(unitCp),
            lineFormatted: formatCp(lineCp),
            gmForced: Boolean(entry.gmForced)
          });
        }
      }

      // netDeltaActorCp: <0 игрок доплачивает; >0 игрок получает
      const netDeltaActorCp = totalSellCp - totalBuyCp;
      const canAfford = netDeltaActorCp >= 0 || actorCurrency.totalCp >= Math.abs(netDeltaActorCp);
      const traderCashCp = gpToCp(selectedTrader.cashGp);
      const traderHasCash = !selectedTrader.cashLimitEnabled || netDeltaActorCp <= 0 || traderCashCp >= netDeltaActorCp;
      const hasItems = buyLines.length > 0 || sellLines.length > 0;

      let netMode = "even";
      let netLabel = "Ровный бартер (0 зм)";
      if (netDeltaActorCp < 0) {
        netMode = "pay";
        netLabel = `К оплате: ${formatCp(Math.abs(netDeltaActorCp))}`;
      } else if (netDeltaActorCp > 0) {
        netMode = "receive";
        netLabel = `Ваша выручка: +${formatCp(netDeltaActorCp)}`;
      }

      let disabledReason = "";
      if (!hasItems) disabledReason = "Корзина пуста";
      else if (!selectedActor) disabledReason = "Выберите персонажа";
      else if (!canTradeNow) disabledReason = "Рынок закрыт Мастером";
      else if (!isGM && !availToday) disabledReason = "Торговец сегодня отсутствует";
      else if (!isGM && priceMod.blockedByHostility) disabledReason = "Торговец настроен враждебно";
      else if (!canAfford) disabledReason = `Не хватает ${formatCp(Math.abs(netDeltaActorCp) - actorCurrency.totalCp)}`;
      else if (!traderHasCash) disabledReason = `В кассе торговца только ${formatCp(traderCashCp)}`;

      cartVm = {
        buyLines,
        sellLines,
        hasItems,
        totalBuyFormatted: formatCp(totalBuyCp),
        totalSellFormatted: formatCp(totalSellCp),
        netMode,
        netLabel,
        canAfford,
        traderHasCash,
        canComplete: !disabledReason,
        disabledReason
      };
    }

    // 6. График караванов на 7 дней (для вкладки «График караванов»)
    const canSeeSchedule = isGM || showScheduleToPlayers;
    const scheduleDays = cal.dayShortNames.map((shortName, idx) => {
      const caravans = state.traders
        .filter((t) => {
          if (!isGM && t.hidden) return false;
          if (t.scheduleType !== "weekly") return false;
          return Array.isArray(t.scheduleDays) && t.scheduleDays.includes(idx);
        })
        .map((t) => {
          const activeThisWeek = t.weekParity === "all" || t.weekParity === cal.weekParity;
          const repMeta = REPUTATION_LEVELS[t.reputation] || REPUTATION_LEVELS.stranger;
          return {
            id: t.id,
            name: t.name,
            subtitle: t.subtitle,
            portrait: t.portrait,
            initials: (t.name || "?").slice(0, 2).toUpperCase(),
            weekParity: t.weekParity,
            parityBadge: t.weekParity === "even" ? "Чётные нед." : (t.weekParity === "odd" ? "Нечётные нед." : ""),
            activeThisWeek,
            repColor: repMeta.color,
            repLabel: repMeta.short,
            waresPreview: t.wares.filter((w) => isGM || (!w.hidden && !w.friendsOnly)).slice(0, 3).map((w) => w.name).join(", ")
          };
        });

      return {
        index: idx,
        short: shortName,
        full: cal.dayFullNames[idx],
        isToday: idx === cal.dayIndex,
        caravans
      };
    });

    const permanentCount = state.traders.filter((t) => (!t.hidden || isGM) && t.scheduleType === "permanent").length;
    const todayCount = state.traders.filter((t) => isTraderAvailableToday(t, cal)).length;

    return {
      isGM,
      view: this._view,
      isMarketView: this._view === "market",
      isScheduleView: this._view === "schedule",
      cal,
      marketOpen,
      showScheduleToPlayers,
      canSeeSchedule,
      canTradeNow,
      traderFilter: this._traderFilter,
      isFilterToday: this._traderFilter === "today",
      isFilterAll: this._traderFilter === "all",
      isFilterPermanent: this._traderFilter === "permanent",
      isFilterCaravans: this._traderFilter === "caravans",
      isFilterHidden: this._traderFilter === "hidden",
      traderSearch: this._traderSearch,
      traders: traderViews,
      todayCount,
      permanentCount,
      traderDetail,
      gmInlineEdit: this._gmInlineEdit,
      actors: actorOptions,
      hasActors: actorOptions.length > 0,
      selectedActor,
      actorCurrency,
      invFilter: this._invFilter,
      isInvAll: this._invFilter === "all",
      isInvLoot: this._invFilter === "loot",
      isInvMaterials: this._invFilter === "materials",
      isInvGear: this._invFilter === "gear",
      isInvConsumables: this._invFilter === "consumables",
      invSearch: this._invSearch,
      inventoryRows,
      cart: cartVm,
      scheduleDays
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const el = this.element;
    if (!el) return;

    // Восстанавливаем фокус поисковых полей после ререндера
    if (this._focusRestore) {
      const { selector, start, end } = this._focusRestore;
      this._focusRestore = null;
      const inp = el.querySelector(selector);
      if (inp) {
        inp.focus();
        try { inp.setSelectionRange(start, end); } catch {}
      }
    }

    // -------------------------------------------------------------------------
    // ШАПКА: ПЕРЕКЛЮЧЕНИЕ ВКЛАДОК, ВРЕМЕНИ, РЫНКА И RESTOCK
    // -------------------------------------------------------------------------
    el.querySelectorAll("[data-action='switch-view']").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._view = btn.dataset.view || "market";
        this.render({ force: false });
      });
    });

    el.querySelector("[data-action='prev-day']")?.addEventListener("click", async () => {
      await dispatchTradeAction("advanceDay", { delta: -1 });
    });

    el.querySelector("[data-action='next-day']")?.addEventListener("click", async () => {
      await dispatchTradeAction("advanceDay", { delta: 1 });
    });

    el.querySelector("[data-action='toggle-week-parity']")?.addEventListener("click", async () => {
      await dispatchTradeAction("toggleWeekParity");
    });

    el.querySelector("[data-action='toggle-calendar-sync']")?.addEventListener("click", async () => {
      await dispatchTradeAction("toggleCalendarSync");
    });

    el.querySelector("[data-action='toggle-market-open']")?.addEventListener("click", async () => {
      await dispatchTradeAction("toggleMarketOpen");
    });

    el.querySelector("[data-action='toggle-schedule-vis']")?.addEventListener("click", async () => {
      await dispatchTradeAction("toggleScheduleVisibility");
    });

    el.querySelector("[data-action='restock-all']")?.addEventListener("click", async () => {
      const ok = await DialogV2.confirm({
        window: { title: "Обновить запасы недели (Restock)" },
        content: "<p>Перебросить формулы запасов (например, <code>2d6</code>, <code>1d4</code>) и восстановить остатки товаров у <strong>всех торговцев</strong>?</p>",
        yes: { label: "Обновить запасы", icon: "fa-solid fa-dice" },
        no: { label: "Отмена", icon: "fa-solid fa-xmark" },
        rejectClose: false
      });
      if (ok) await dispatchTradeAction("restockTraders", {});
    });

    el.querySelector("[data-action='open-backup']")?.addEventListener("click", () => {
      new TradeBackupApp().render({ force: true });
    });

    // -------------------------------------------------------------------------
    // ЛЕВАЯ ПАНЕЛЬ: ФИЛЬТРЫ, ПОИСК, ВЫБОР ТОРГОВЦА, + НОВЫЙ ТОРГОВЕЦ
    // -------------------------------------------------------------------------
    el.querySelectorAll("[data-action='trader-filter']").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._traderFilter = btn.dataset.filter || "today";
        this.render({ force: false });
      });
    });

    el.querySelector("[data-action='trader-search']")?.addEventListener("input", (ev) => {
      this._traderSearch = ev.target.value;
      this._focusRestore = {
        selector: "[data-action='trader-search']",
        start: ev.target.selectionStart,
        end: ev.target.selectionEnd
      };
      this.render({ force: false });
    });

    el.querySelectorAll("[data-action='select-trader']").forEach((card) => {
      card.addEventListener("click", () => {
        this._selectedTraderId = card.dataset.traderId;
        this._view = "market";
        this.render({ force: false });
      });
    });

    el.querySelector("[data-action='new-trader']")?.addEventListener("click", () => {
      new TraderEditorApp(null, {
        onSaved: (newId) => {
          this._selectedTraderId = newId;
          this._traderFilter = "all";
          this.render({ force: false });
        }
      }).render({ force: true });
    });

    // -------------------------------------------------------------------------
    // ЦЕНТР: КАРТОЧКА «О ТОРГОВЦЕ», РЕПУТАЦИЯ, ТОРГ И GM-УПРАВЛЕНИЕ
    // -------------------------------------------------------------------------
    const activeTraderId = this._selectedTraderId;

    el.querySelector("[data-action='quick-portrait']")?.addEventListener("click", () => {
      if (!game.user.isGM || !activeTraderId) return;
      const state = getTradeState();
      const tr = state.traders.find((t) => t.id === activeTraderId);
      if (!tr) return;
      const PickerClass = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
      if (!PickerClass) return;
      new PickerClass({
        type: "image",
        current: tr.portrait || "",
        callback: async (path) => {
          await dispatchTradeAction("saveTrader", { trader: { ...tr, portrait: path } });
        }
      }).render({ force: true });
    });

    el.querySelector("[data-action='edit-trader']")?.addEventListener("click", () => {
      const tr = getTradeState().traders.find((t) => t.id === activeTraderId);
      if (tr) new TraderEditorApp(tr).render({ force: true });
    });

    el.querySelector("[data-action='duplicate-trader']")?.addEventListener("click", async () => {
      if (!activeTraderId) return;
      const res = await dispatchTradeAction("duplicateTrader", { traderId: activeTraderId });
      if (res?.ok && res.traderId) {
        this._selectedTraderId = res.traderId;
        this.render({ force: false });
      }
    });

    el.querySelector("[data-action='toggle-trader-hidden']")?.addEventListener("click", async () => {
      if (activeTraderId) await dispatchTradeAction("toggleTraderHidden", { traderId: activeTraderId });
    });

    el.querySelector("[data-action='toggle-trader-present']")?.addEventListener("click", async () => {
      if (activeTraderId) await dispatchTradeAction("toggleTraderPresent", { traderId: activeTraderId });
    });

    el.querySelector("[data-action='restock-trader']")?.addEventListener("click", async () => {
      if (activeTraderId) await dispatchTradeAction("restockTraders", { traderId: activeTraderId });
    });

    el.querySelector("[data-action='delete-trader']")?.addEventListener("click", async () => {
      const tr = getTradeState().traders.find((t) => t.id === activeTraderId);
      if (!tr) return;
      const ok = await DialogV2.confirm({
        window: { title: `Удалить торговца: ${tr.name}` },
        content: `<p>Вы уверены, что хотите безвозвратно удалить торговца <strong>${foundry.utils.escapeHTML(tr.name)}</strong> и весь его прилавок?</p>`,
        yes: { label: "Удалить", icon: "fa-solid fa-trash" },
        no: { label: "Отмена", icon: "fa-solid fa-xmark" },
        rejectClose: false
      });
      if (ok) {
        this._carts.delete(tr.id);
        this._selectedTraderId = null;
        await dispatchTradeAction("deleteTrader", { traderId: tr.id });
      }
    });

    el.querySelectorAll("[data-action='set-reputation']").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!activeTraderId) return;
        await dispatchTradeAction("setTraderReputation", {
          traderId: activeTraderId,
          reputation: btn.dataset.rep
        });
      });
    });

    el.querySelector("[data-action='haggle']")?.addEventListener("click", async () => {
      const state = getTradeState();
      const tr = state.traders.find((t) => t.id === activeTraderId);
      const actor = this._selectedActorId ? game.actors.get(this._selectedActorId) : null;
      if (!tr || !actor) return;
      const rollRes = await rollHagglePersuasion(actor, tr);
      if (rollRes.cancelled) return;
      await dispatchTradeAction("recordHaggle", {
        traderId: tr.id,
        actorId: actor.id,
        actorName: actor.name,
        rollTotal: rollRes.rollTotal,
        dc: rollRes.dc,
        outcome: rollRes.outcome
      });
    });

    // -------------------------------------------------------------------------
    // ПРИЛАВОК: DRAG & DROP, ДОБАВЛЕНИЕ УСЛУГИ/ТОВАРА, ИНЛАЙН-РЕДАКТИРОВАНИЕ И КОРЗИНА
    // -------------------------------------------------------------------------
    el.querySelector("[data-action='toggle-inline-edit']")?.addEventListener("click", () => {
      this._gmInlineEdit = !this._gmInlineEdit;
      this.render({ force: false });
    });

    el.querySelector("[data-action='add-ware']")?.addEventListener("click", () => {
      if (activeTraderId) new WareEditorApp(activeTraderId, null).render({ force: true });
    });

    // Drag & Drop Item для ГМа прямо на прилавок
    const dropZone = el.querySelector("[data-role='ware-dropzone']");
    if (dropZone && game.user.isGM && activeTraderId) {
      dropZone.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        dropZone.classList.add("is-dragover");
      });
      dropZone.addEventListener("dragleave", (ev) => {
        if (!dropZone.contains(ev.relatedTarget)) dropZone.classList.remove("is-dragover");
      });
      dropZone.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        dropZone.classList.remove("is-dragover");
        const data = getDragData(ev);
        if (data?.type !== "Item" || !data?.uuid) {
          ui.notifications.warn("Перетащите сюда документ Item из компендиума или вкладки «Предметы».");
          return;
        }
        await dispatchTradeAction("dropItemAsWare", {
          traderId: activeTraderId,
          uuid: data.uuid
        });
      });
    }

    // Открыть карточку привязанного Item по клику
    el.querySelectorAll("[data-action='inspect-ware']").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const uuid = btn.dataset.uuid;
        if (!uuid) return;
        const doc = await fromUuid(uuid);
        doc?.sheet?.render(true);
      });
    });

    // Добавить товар в корзину (покупка)
    el.querySelectorAll("[data-action='cart-add-buy']").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activeTraderId) return;
        const wareId = btn.dataset.wareId;
        const delta = Math.max(1, Number(btn.dataset.delta || 1));
        const tr = getTradeState().traders.find((t) => t.id === activeTraderId);
        const ware = tr?.wares.find((w) => w.id === wareId);
        if (!ware) return;
        const cart = this._getCart(activeTraderId);
        const cur = cart.buy.get(wareId) || 0;
        const max = ware.unlimited ? 999 : (ware.stock ?? 0);
        const next = Math.min(max, cur + delta);
        if (next > 0) cart.buy.set(wareId, next);
        this.render({ force: false });
      });
    });

    // Инлайн-правки ГМа по товарам
    el.querySelectorAll("[data-action='edit-ware']").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tr = getTradeState().traders.find((t) => t.id === activeTraderId);
        const ware = tr?.wares.find((w) => w.id === btn.dataset.wareId);
        if (ware) new WareEditorApp(activeTraderId, ware).render({ force: true });
      });
    });

    el.querySelectorAll("[data-action='delete-ware']").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!activeTraderId) return;
        await dispatchTradeAction("deleteWare", {
          traderId: activeTraderId,
          wareId: btn.dataset.wareId
        });
      });
    });

    el.querySelectorAll("[data-action='ware-stock-step']").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!activeTraderId) return;
        await dispatchTradeAction("patchWare", {
          traderId: activeTraderId,
          wareId: btn.dataset.wareId,
          patch: { stockDelta: Number(btn.dataset.delta || 0) }
        }, { silent: true });
      });
    });

    el.querySelectorAll("[data-action='ware-toggle-unlimited']").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!activeTraderId) return;
        const tr = getTradeState().traders.find((t) => t.id === activeTraderId);
        const ware = tr?.wares.find((w) => w.id === btn.dataset.wareId);
        if (!ware) return;
        await dispatchTradeAction("patchWare", {
          traderId: activeTraderId,
          wareId: ware.id,
          patch: { unlimited: !ware.unlimited }
        }, { silent: true });
      });
    });

    el.querySelectorAll("[data-action='ware-toggle-friends']").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!activeTraderId) return;
        const tr = getTradeState().traders.find((t) => t.id === activeTraderId);
        const ware = tr?.wares.find((w) => w.id === btn.dataset.wareId);
        if (!ware) return;
        await dispatchTradeAction("patchWare", {
          traderId: activeTraderId,
          wareId: ware.id,
          patch: { friendsOnly: !ware.friendsOnly }
        }, { silent: true });
      });
    });

    el.querySelectorAll("[data-action='ware-toggle-hidden']").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!activeTraderId) return;
        const tr = getTradeState().traders.find((t) => t.id === activeTraderId);
        const ware = tr?.wares.find((w) => w.id === btn.dataset.wareId);
        if (!ware) return;
        await dispatchTradeAction("patchWare", {
          traderId: activeTraderId,
          wareId: ware.id,
          patch: { hidden: !ware.hidden }
        }, { silent: true });
      });
    });

    el.querySelectorAll("[data-action='ware-inline-price']").forEach((inp) => {
      inp.addEventListener("change", async (ev) => {
        if (!activeTraderId) return;
        await dispatchTradeAction("patchWare", {
          traderId: activeTraderId,
          wareId: inp.dataset.wareId,
          patch: { priceGp: Number(ev.target.value) }
        }, { silent: true });
      });
    });

    el.querySelectorAll("[data-action='ware-inline-formula']").forEach((inp) => {
      inp.addEventListener("change", async (ev) => {
        if (!activeTraderId) return;
        await dispatchTradeAction("patchWare", {
          traderId: activeTraderId,
          wareId: inp.dataset.wareId,
          patch: { restockFormula: ev.target.value }
        }, { silent: true });
      });
    });

    // -------------------------------------------------------------------------
    // ПРАВАЯ ПАНЕЛЬ: АКТЁР, ИНВЕНТАРЬ (ПРОДАЖА) И КОРЗИНА СДЕЛКИ
    // -------------------------------------------------------------------------
    el.querySelector("[data-action='select-actor']")?.addEventListener("change", (ev) => {
      this._selectedActorId = ev.target.value;
      // Сбрасываем позиции продажи в корзинах при смене персонажа
      for (const c of this._carts.values()) c.sell.clear();
      this.render({ force: false });
    });

    el.querySelectorAll("[data-action='inv-filter']").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._invFilter = btn.dataset.filter || "all";
        this.render({ force: false });
      });
    });

    el.querySelector("[data-action='inv-search']")?.addEventListener("input", (ev) => {
      this._invSearch = ev.target.value;
      this._focusRestore = {
        selector: "[data-action='inv-search']",
        start: ev.target.selectionStart,
        end: ev.target.selectionEnd
      };
      this.render({ force: false });
    });

    el.querySelectorAll("[data-action='cart-add-sell']").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activeTraderId || !this._selectedActorId) return;
        const actor = game.actors.get(this._selectedActorId);
        const item = actor?.items.get(btn.dataset.itemId);
        if (!item) return;
        const maxQty = Math.max(1, Math.round(Number(item.system?.quantity ?? 1) || 1));
        const gmForced = btn.dataset.force === "1";
        const cart = this._getCart(activeTraderId);
        const existing = cart.sell.get(item.id) || { qty: 0, gmForced, customUnitCp: undefined };
        const nextQty = Math.min(maxQty, existing.qty + 1);
        cart.sell.set(item.id, {
          ...existing,
          qty: nextQty,
          gmForced: existing.gmForced || gmForced
        });
        this.render({ force: false });
      });
    });

    // Управление строками корзины (покупка)
    el.querySelectorAll("[data-action='cart-buy-step']").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activeTraderId) return;
        const wareId = btn.dataset.wareId;
        const delta = Number(btn.dataset.delta || 0);
        const tr = getTradeState().traders.find((t) => t.id === activeTraderId);
        const ware = tr?.wares.find((w) => w.id === wareId);
        const cart = this._getCart(activeTraderId);
        const cur = cart.buy.get(wareId) || 0;
        const max = ware?.unlimited ? 999 : (ware?.stock ?? 0);
        const next = Math.min(max, cur + delta);
        if (next <= 0) cart.buy.delete(wareId);
        else cart.buy.set(wareId, next);
        this.render({ force: false });
      });
    });

    el.querySelectorAll("[data-action='cart-buy-remove']").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activeTraderId) return;
        this._getCart(activeTraderId).buy.delete(btn.dataset.wareId);
        this.render({ force: false });
      });
    });

    // Управление строками корзины (продажа)
    el.querySelectorAll("[data-action='cart-sell-step']").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activeTraderId || !this._selectedActorId) return;
        const itemId = btn.dataset.itemId;
        const delta = Number(btn.dataset.delta || 0);
        const actor = game.actors.get(this._selectedActorId);
        const item = actor?.items.get(itemId);
        const max = Math.max(1, Math.round(Number(item?.system?.quantity ?? 1) || 1));
        const cart = this._getCart(activeTraderId);
        const cur = cart.sell.get(itemId);
        if (!cur) return;
        const next = Math.min(max, cur.qty + delta);
        if (next <= 0) cart.sell.delete(itemId);
        else cart.sell.set(itemId, { ...cur, qty: next });
        this.render({ force: false });
      });
    });

    el.querySelectorAll("[data-action='cart-sell-remove']").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!activeTraderId) return;
        this._getCart(activeTraderId).sell.delete(btn.dataset.itemId);
        this.render({ force: false });
      });
    });

    // ГМ-правка цены выкупа прямо в корзине
    el.querySelectorAll("[data-action='cart-sell-custom-price']").forEach((inp) => {
      inp.addEventListener("change", (ev) => {
        if (!game.user.isGM || !activeTraderId) return;
        const cart = this._getCart(activeTraderId);
        const entry = cart.sell.get(inp.dataset.itemId);
        if (!entry) return;
        const gp = Math.max(0, Number(ev.target.value) || 0);
        cart.sell.set(inp.dataset.itemId, { ...entry, customUnitCp: gpToCp(gp) });
        this.render({ force: false });
      });
    });

    el.querySelector("[data-action='cart-clear']")?.addEventListener("click", () => {
      this._clearCart(activeTraderId);
      this.render({ force: false });
    });

    el.querySelector("[data-action='cart-complete']")?.addEventListener("click", async () => {
      if (!activeTraderId || !this._selectedActorId) return;
      const cart = this._getCart(activeTraderId);
      const buyItems = [...cart.buy.entries()].map(([wareId, qty]) => ({ wareId, qty }));
      const sellItems = [...cart.sell.entries()].map(([itemId, e]) => ({
        itemId,
        qty: e.qty,
        gmForced: Boolean(e.gmForced),
        customUnitCp: Number.isFinite(e.customUnitCp) ? e.customUnitCp : undefined
      }));
      if (!buyItems.length && !sellItems.length) return;

      const res = await dispatchTradeAction("completeTransaction", {
        traderId: activeTraderId,
        actorId: this._selectedActorId,
        buyItems,
        sellItems
      });

      if (res?.ok) {
        this._clearCart(activeTraderId);
        this.render({ force: false });
      }
    });

    // График караванов: клик по дню недели для быстрого перехода (только ГМ в ручном режиме)
    el.querySelectorAll("[data-action='jump-day']").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!game.user.isGM) return;
        await dispatchTradeAction("setDay", { dayIndex: Number(btn.dataset.day) });
      });
    });
  }
}
