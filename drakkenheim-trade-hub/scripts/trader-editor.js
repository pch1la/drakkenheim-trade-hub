/**
 * Drakkenheim Trade & Caravan Hub — Модальные окна ГМа (ApplicationV2 + HandlebarsApplicationMixin):
 * 1. TraderEditorApp — создание и редактирование торговца (FilePicker портрета, расписание, скупка, заметки ГМа)
 * 2. WareEditorApp — добавление/редактирование услуги или кастомного товара (FilePicker иконки, Drag&Drop Item)
 * 3. TradeBackupApp — Экспорт / Импорт конфигурации в JSON и загрузка пресета Эмбервуда
 */

import {
  MODULE_ID,
  REPUTATION_LEVELS,
  BUY_CATEGORIES,
  createEmptyTrader
} from "./presets-emberwood.js";

import {
  getTradeState,
  getDayNames,
  dispatchTradeAction
} from "./trade-engine.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

function openImageFilePicker(current, callback) {
  const PickerClass = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  if (!PickerClass) {
    ui.notifications.error("FilePicker недоступен в текущей среде Foundry.");
    return;
  }
  const picker = new PickerClass({
    type: "image",
    current: current || "",
    callback: (path) => callback(path)
  });
  picker.render({ force: true });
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

// =============================================================================
// 1. РЕДАКТОР ТОРГОВЦА
// =============================================================================

export class TraderEditorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "dth-trader-editor",
    classes: ["dth-modal", "dth-theme"],
    tag: "form",
    window: {
      title: "Редактор торговца — Эмбервуд",
      icon: "fa-solid fa-user-pen",
      resizable: true
    },
    position: {
      width: 680,
      height: 740
    },
    form: {
      handler: TraderEditorApp._onFormSubmit,
      submitOnChange: false,
      closeOnSubmit: false
    }
  };

  static PARTS = {
    form: {
      template: `modules/${MODULE_ID}/templates/trader-editor.hbs`,
      scrollable: [".dth-modal-scroll"]
    }
  };

  constructor(trader = null, options = {}) {
    super(options);
    this._isNew = !trader;
    this._trader = trader ? foundry.utils.deepClone(trader) : createEmptyTrader();
    this._onSaved = typeof options.onSaved === "function" ? options.onSaved : null;
  }

  get title() {
    return this._isNew ? "Новый торговец" : `Редактировать: ${this._trader.name}`;
  }

  async _prepareContext() {
    const t = this._trader;
    const { short, full } = getDayNames();
    const selectedDays = new Set(Array.isArray(t.scheduleDays) ? t.scheduleDays : []);
    const selectedCats = new Set(Array.isArray(t.buyCategories) ? t.buyCategories : []);

    const days = short.map((label, idx) => ({
      index: idx,
      short: label,
      full: full[idx],
      checked: selectedDays.has(idx)
    }));

    const buyCategories = Object.values(BUY_CATEGORIES).map((c) => ({
      ...c,
      isNone: c.id === "none",
      checked: selectedCats.has(c.id),
      customRate: t.categoryRates?.[c.id] ?? ""
    }));

    const reputations = Object.values(REPUTATION_LEVELS).map((r) => ({
      ...r,
      selected: t.reputation === r.id
    }));

    return {
      isNew: this._isNew,
      trader: t,
      days,
      buyCategories,
      reputations,
      deleriumHighRate: t.categoryRates?.delerium_high ?? "",
      isPermanent: t.scheduleType === "permanent",
      isWeekly: t.scheduleType === "weekly",
      isSpecial: t.scheduleType === "special",
      parityAll: t.weekParity === "all",
      parityEven: t.weekParity === "even",
      parityOdd: t.weekParity === "odd"
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const el = this.element;
    if (!el) return;

    // FilePicker для портрета
    el.querySelector("[data-action='pick-portrait']")?.addEventListener("click", () => {
      const input = el.querySelector("[name='portrait']");
      openImageFilePicker(input?.value || "", (path) => {
        if (input) input.value = path;
        const preview = el.querySelector(".dth-portrait-preview");
        if (preview) {
          preview.innerHTML = path
            ? `<img src="${foundry.utils.escapeHTML(path)}" alt="portrait">`
            : `<i class="fa-solid fa-user-tie"></i>`;
        }
      });
    });

    // Сброс портрета
    el.querySelector("[data-action='clear-portrait']")?.addEventListener("click", () => {
      const input = el.querySelector("[name='portrait']");
      if (input) input.value = "";
      const preview = el.querySelector(".dth-portrait-preview");
      if (preview) preview.innerHTML = `<i class="fa-solid fa-user-tie"></i>`;
    });

    // Переключение видимости секций расписания
    const schedSelect = el.querySelector("[name='scheduleType']");
    const updateSchedBlocks = () => {
      const val = schedSelect?.value || "permanent";
      const weeklyBlock = el.querySelector("[data-role='weekly-options']");
      const specialBlock = el.querySelector("[data-role='special-options']");
      if (weeklyBlock) weeklyBlock.style.display = val === "weekly" ? "block" : "none";
      if (specialBlock) specialBlock.style.display = val === "special" ? "flex" : "none";
    };
    schedSelect?.addEventListener("change", updateSchedBlocks);
    updateSchedBlocks();

    // Кнопка Отмена
    el.querySelector("[data-action='cancel']")?.addEventListener("click", () => this.close());
  }

  static async _onFormSubmit(event, form) {
    event.preventDefault();
    const getVal = (name) => form.querySelector(`[name='${name}']`)?.value ?? "";
    const getChk = (name) => Boolean(form.querySelector(`[name='${name}']`)?.checked);

    const name = getVal("name").trim();
    if (!name) {
      ui.notifications.warn("Укажите имя торговца.");
      return;
    }

    const scheduleDays = [...form.querySelectorAll("input[name='scheduleDays']:checked")]
      .map((cb) => Number(cb.value))
      .filter((n) => Number.isInteger(n));

    let buyCategories = [...form.querySelectorAll("input[name='buyCategories']:checked")]
      .map((cb) => cb.value);
    if (!buyCategories.length || (buyCategories.includes("none") && buyCategories.length === 1)) {
      buyCategories = ["none"];
    } else if (buyCategories.length > 1) {
      buyCategories = buyCategories.filter((c) => c !== "none");
    }

    const categoryRates = {};
    form.querySelectorAll("input[data-cat-rate]").forEach((inp) => {
      const raw = inp.value.trim();
      if (raw !== "" && Number.isFinite(Number(raw))) {
        categoryRates[inp.dataset.catRate] = Math.max(0, Math.min(200, Math.round(Number(raw))));
      }
    });
    const delHighRaw = getVal("deleriumHighRate").trim();
    if (delHighRaw !== "" && Number.isFinite(Number(delHighRaw))) {
      categoryRates.delerium_high = Math.max(0, Math.min(200, Math.round(Number(delHighRaw))));
    }

    const updated = {
      ...this._trader,
      name,
      subtitle: getVal("subtitle").trim(),
      location: getVal("location").trim() || "Караванный двор",
      portrait: getVal("portrait").trim(),
      quote: getVal("quote").trim(),
      description: getVal("description").trim(),
      gmNotes: getVal("gmNotes").trim(),
      scheduleType: getVal("scheduleType") || "permanent",
      scheduleDays,
      weekParity: getVal("weekParity") || "all",
      presentNow: getChk("presentNow"),
      hidden: getChk("hidden"),
      priceMultiplier: Math.max(0.05, Number(getVal("priceMultiplier")) || 1),
      reputation: getVal("reputation") || "stranger",
      hostileRefuses: getChk("hostileRefuses"),
      acquaintanceDiscount: Math.max(0, Math.min(80, Math.round(Number(getVal("acquaintanceDiscount")) || 0))),
      friendDiscount: Math.max(0, Math.min(80, Math.round(Number(getVal("friendDiscount")) || 0))),
      allowHaggle: getChk("allowHaggle"),
      haggleDC: Math.max(5, Math.min(35, Math.round(Number(getVal("haggleDC")) || 15))),
      buyCategories,
      buyRate: Math.max(0, Math.min(200, Math.round(Number(getVal("buyRate")) || 50))),
      categoryRates,
      buySummary: getVal("buySummary").trim(),
      cashLimitEnabled: getChk("cashLimitEnabled"),
      cashGp: Math.max(0, Number(getVal("cashGp")) || 0),
      baseCashGp: Math.max(0, Number(getVal("baseCashGp")) || 0)
    };

    const res = await dispatchTradeAction("saveTrader", { trader: updated });
    if (res?.ok) {
      if (this._onSaved) this._onSaved(res.traderId || updated.id);
      await this.close();
    }
  }
}

// =============================================================================
// 2. РЕДАКТОР ТОВАРА / УСЛУГИ
// =============================================================================

export class WareEditorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "dth-ware-editor",
    classes: ["dth-modal", "dth-theme"],
    tag: "form",
    window: {
      title: "Товар или услуга лавки",
      icon: "fa-solid fa-box-open",
      resizable: true
    },
    position: {
      width: 540,
      height: 610
    },
    form: {
      handler: WareEditorApp._onFormSubmit,
      submitOnChange: false,
      closeOnSubmit: false
    }
  };

  static PARTS = {
    form: {
      template: `modules/${MODULE_ID}/templates/ware-editor.hbs`,
      scrollable: [".dth-modal-scroll"]
    }
  };

  constructor(traderId, ware = null, options = {}) {
    super(options);
    this._traderId = traderId;
    this._isNew = !ware;
    this._ware = ware
      ? foundry.utils.deepClone(ware)
      : {
          id: `w_${foundry.utils.randomID(8)}`,
          name: "",
          img: "icons/svg/item-bag.svg",
          description: "",
          priceGp: 25,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "",
          isService: false,
          friendsOnly: false,
          hidden: false,
          itemUuid: "",
          itemType: "loot",
          hideoutMaterialId: ""
        };
  }

  get title() {
    return this._isNew ? "Добавить услугу / товар" : `Редактировать: ${this._ware.name}`;
  }

  async _prepareContext() {
    const w = this._ware;
    const itemTypes = [
      { value: "loot", label: "Лут / Материал (loot)", selected: w.itemType === "loot" },
      { value: "consumable", label: "Расходник / Зелье / Свиток (consumable)", selected: w.itemType === "consumable" },
      { value: "equipment", label: "Снаряжение / Броня (equipment)", selected: w.itemType === "equipment" },
      { value: "weapon", label: "Оружие (weapon)", selected: w.itemType === "weapon" },
      { value: "tool", label: "Инструмент (tool)", selected: w.itemType === "tool" },
      { value: "container", label: "Контейнер (container)", selected: w.itemType === "container" }
    ];

    return {
      isNew: this._isNew,
      ware: w,
      itemTypes
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const el = this.element;
    if (!el) return;

    // FilePicker иконки
    el.querySelector("[data-action='pick-ware-img']")?.addEventListener("click", () => {
      const input = el.querySelector("[name='img']");
      openImageFilePicker(input?.value || "", (path) => {
        if (input) input.value = path;
        const img = el.querySelector(".dth-ware-img-preview");
        if (img) img.src = path;
      });
    });

    // Скрытие полей стока при unlimited
    const unlimCb = el.querySelector("[name='unlimited']");
    const stockFields = el.querySelector("[data-role='stock-fields']");
    const toggleStock = () => {
      if (stockFields) stockFields.style.opacity = unlimCb?.checked ? "0.4" : "1";
    };
    unlimCb?.addEventListener("change", toggleStock);
    toggleStock();

    // Drag & Drop Item на поле UUID
    const uuidZone = el.querySelector("[data-role='uuid-drop']");
    if (uuidZone) {
      uuidZone.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        uuidZone.classList.add("is-dragover");
      });
      uuidZone.addEventListener("dragleave", () => uuidZone.classList.remove("is-dragover"));
      uuidZone.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        uuidZone.classList.remove("is-dragover");
        const data = getDragData(ev);
        if (data?.type !== "Item" || !data?.uuid) return;
        const doc = await fromUuid(data.uuid);
        if (!doc) return;
        const setInput = (name, value) => {
          const inp = el.querySelector(`[name='${name}']`);
          if (inp) inp.value = value;
        };
        setInput("itemUuid", doc.uuid);
        if (!el.querySelector("[name='name']")?.value?.trim()) setInput("name", doc.name);
        if (doc.img) {
          setInput("img", doc.img);
          const preview = el.querySelector(".dth-ware-img-preview");
          if (preview) preview.src = doc.img;
        }
        const matId = doc.flags?.["drakkenheim-hideout"]?.materialId || "";
        if (matId) setInput("hideoutMaterialId", matId);
        ui.notifications.info(`Привязан Item: ${doc.name}`);
      });
    }

    el.querySelector("[data-action='cancel']")?.addEventListener("click", () => this.close());
  }

  static async _onFormSubmit(event, form) {
    event.preventDefault();
    const getVal = (name) => form.querySelector(`[name='${name}']`)?.value ?? "";
    const getChk = (name) => Boolean(form.querySelector(`[name='${name}']`)?.checked);

    const name = getVal("name").trim();
    if (!name) {
      ui.notifications.warn("Укажите название товара или услуги.");
      return;
    }

    const unlimited = getChk("unlimited");
    const stock = unlimited ? null : Math.max(0, Math.round(Number(getVal("stock")) || 0));
    const baseStock = unlimited ? null : Math.max(0, Math.round(Number(getVal("baseStock") || stock) || 0));
    const isService = getChk("isService");

    const ware = {
      ...this._ware,
      name,
      img: getVal("img").trim() || "icons/svg/item-bag.svg",
      description: getVal("description").trim(),
      priceGp: Math.max(0, Number(getVal("priceGp")) || 0),
      unlimited,
      stock,
      baseStock,
      restockFormula: getVal("restockFormula").trim(),
      isService,
      friendsOnly: getChk("friendsOnly"),
      hidden: getChk("hidden"),
      itemUuid: isService ? "" : getVal("itemUuid").trim(),
      itemType: isService ? "service" : (getVal("itemType") || "loot"),
      hideoutMaterialId: isService ? "" : getVal("hideoutMaterialId").trim()
    };

    const res = await dispatchTradeAction("saveWare", {
      traderId: this._traderId,
      ware
    });
    if (res?.ok) await this.close();
  }
}

// =============================================================================
// 3. ЭКСПОРТ / ИМПОРТ JSON И ЗАГРУЗКА ПРЕСЕТА ЭМБЕРВУДА
// =============================================================================

export class TradeBackupApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "dth-backup-app",
    classes: ["dth-modal", "dth-theme"],
    window: {
      title: "Бэкап и пресет Эмбервуда (JSON)",
      icon: "fa-solid fa-file-code",
      resizable: true
    },
    position: {
      width: 660,
      height: 620
    }
  };

  static PARTS = {
    main: {
      template: `modules/${MODULE_ID}/templates/backup-modal.hbs`,
      scrollable: [".dth-modal-scroll"]
    }
  };

  async _prepareContext() {
    const state = getTradeState();
    return {
      jsonText: JSON.stringify(state, null, 2),
      traderCount: state.traders.length
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const el = this.element;
    if (!el) return;

    const textarea = el.querySelector("[name='jsonText']");

    // Скачать JSON-файл
    el.querySelector("[data-action='download-json']")?.addEventListener("click", () => {
      const content = textarea?.value || JSON.stringify(getTradeState(), null, 2);
      const blob = new Blob([content], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `drakkenheim-trade-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      ui.notifications.info("Файл резервной копии сохранён.");
    });

    // Загрузить из файла
    el.querySelector("[data-action='upload-file']")?.addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      if (textarea) textarea.value = text;
      ui.notifications.info(`Файл «${file.name}» прочитан. Нажмите «Импортировать JSON», чтобы применить.`);
    });

    // Импортировать JSON
    el.querySelector("[data-action='import-json']")?.addEventListener("click", async () => {
      const jsonText = textarea?.value || "";
      const confirmed = await DialogV2.confirm({
        window: { title: "Импорт конфигурации торговцев" },
        content: "<p>Заменить текущих торговцев данными из JSON? Рекомендуется предварительно скачать бэкап.</p>",
        yes: { label: "Импортировать", icon: "fa-solid fa-file-import" },
        no: { label: "Отмена", icon: "fa-solid fa-xmark" },
        rejectClose: false
      });
      if (!confirmed) return;
      const res = await dispatchTradeAction("importState", { jsonText });
      if (res?.ok) this.render({ force: false });
    });

    // Добавить недостающих из пресета Эмбервуда
    el.querySelector("[data-action='preset-merge']")?.addEventListener("click", async () => {
      const res = await dispatchTradeAction("loadEmberwoodPreset", { mode: "merge" });
      if (res?.ok) this.render({ force: false });
    });

    // Полный сброс на пресет Эмбервуда (22 NPC)
    el.querySelector("[data-action='preset-replace']")?.addEventListener("click", async () => {
      const confirmed = await DialogV2.confirm({
        window: { title: "Загрузить пресет Эмбервуда (22 NPC)" },
        content: "<p><strong>Внимание:</strong> все текущие правки торговцев и товаров будут заменены предзаполненным пресетом Эмбервуда (9 постоянных, 10 караванов, 3 скрытых в руинах).</p>",
        yes: { label: "Сбросить на пресет", icon: "fa-solid fa-rotate-left" },
        no: { label: "Отмена", icon: "fa-solid fa-xmark" },
        rejectClose: false
      });
      if (!confirmed) return;
      const res = await dispatchTradeAction("loadEmberwoodPreset", { mode: "replace" });
      if (res?.ok) this.render({ force: false });
    });
  }
}
