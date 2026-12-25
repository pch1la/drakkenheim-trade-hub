/**
 * Drakkenheim Trade & Caravan Hub — Константы и предзаполненный пресет Эмбервуда (22 NPC).
 * Совместимость: Foundry VTT v14.371 + dnd5e 6.1.2
 */

export const MODULE_ID = "drakkenheim-trade-hub";
export const SOCKET_NAME = `module.${MODULE_ID}`;
export const HIDEOUT_MODULE_ID = "drakkenheim-hideout";

export const DEFAULT_DAY_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export const DEFAULT_DAY_FULL = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье"
];

export const REPUTATION_LEVELS = {
  hostile: {
    id: "hostile",
    label: "Враждебен",
    short: "Враждебен",
    icon: "fa-solid fa-skull",
    color: "#e05a5a",
    defaultModifier: 25
  },
  stranger: {
    id: "stranger",
    label: "Незнакомец",
    short: "Незнакомец",
    icon: "fa-solid fa-user",
    color: "#9aa5b5",
    defaultModifier: 0
  },
  acquaintance: {
    id: "acquaintance",
    label: "Знакомый",
    short: "Знакомый",
    icon: "fa-solid fa-handshake",
    color: "#d4a24c",
    defaultModifier: -10
  },
  friend: {
    id: "friend",
    label: "Свой человек",
    short: "Свой",
    icon: "fa-solid fa-crown",
    color: "#b374ff",
    defaultModifier: -20
  }
};

export const BUY_CATEGORIES = {
  basic: {
    id: "basic",
    label: "Всё базовое и сокровища",
    short: "Базовое и лут"
  },
  delerium: {
    id: "delerium",
    label: "Делериум (пыль, осколки, кристаллы)",
    short: "Делериум"
  },
  weapons_armor: {
    id: "weapons_armor",
    label: "Оружие и броня",
    short: "Оружие и броня"
  },
  art_books: {
    id: "art_books",
    label: "Искусство, картины и книги",
    short: "Искусство и книги"
  },
  trophies_materials: {
    id: "trophies_materials",
    label: "Трофеи и крафтовые материалы",
    short: "Трофеи и материалы"
  },
  magic: {
    id: "magic",
    label: "Магические предметы и свитки",
    short: "Магические предметы"
  },
  relics_gems: {
    id: "relics_gems",
    label: "Самоцветы и реликвии",
    short: "Самоцветы и реликвии"
  },
  hot_loot: {
    id: "hot_loot",
    label: "«Горячий» лут и контрабанда",
    short: "«Горячий» лут"
  },
  notes: {
    id: "notes",
    label: "Заметки, карты и записи о монстрах",
    short: "Карты и заметки"
  },
  none: {
    id: "none",
    label: "Запрещено / ничего не скупает",
    short: "Не скупает"
  }
};

function makeWare(overrides = {}) {
  return {
    id: overrides.id || `w_${Math.random().toString(36).slice(2, 10)}`,
    name: overrides.name || "Новый товар",
    img: overrides.img || "icons/svg/item-bag.svg",
    description: overrides.description || "",
    priceGp: Number.isFinite(Number(overrides.priceGp)) ? Number(overrides.priceGp) : 10,
    stock: overrides.unlimited ? null : (overrides.stock ?? null),
    baseStock: overrides.unlimited ? null : (overrides.baseStock ?? overrides.stock ?? null),
    unlimited: Boolean(overrides.unlimited ?? (overrides.stock === null || overrides.stock === undefined)),
    restockFormula: overrides.restockFormula || "",
    isService: Boolean(overrides.isService),
    friendsOnly: Boolean(overrides.friendsOnly),
    hidden: Boolean(overrides.hidden),
    itemUuid: overrides.itemUuid || "",
    itemType: overrides.itemType || (overrides.isService ? "service" : "loot"),
    hideoutMaterialId: overrides.hideoutMaterialId || ""
  };
}

export function createEmptyTrader() {
  return {
    id: `tr_${foundry?.utils?.randomID ? foundry.utils.randomID(8) : Math.random().toString(36).slice(2, 10)}`,
    name: "Новый торговец",
    subtitle: "Лавка в Эмбервуде",
    location: "Караванный двор",
    portrait: "",
    quote: "«Золото не пахнет Дымкой, путник.»",
    description: "Описание торговца и ассортимента его лавки.",
    gmNotes: "",
    scheduleType: "permanent",       // "permanent" | "weekly" | "special"
    scheduleDays: [0, 3],            // 0=Пн .. 6=Вс
    weekParity: "all",               // "all" | "even" | "odd"
    presentNow: true,                // используется для scheduleType === "special"
    hidden: false,
    priceMultiplier: 1,
    reputation: "stranger",          // "hostile" | "stranger" | "acquaintance" | "friend"
    hostileRefuses: true,
    acquaintanceDiscount: 10,
    friendDiscount: 20,
    allowHaggle: true,
    haggleDC: 15,
    buyCategories: ["basic"],
    buyRate: 50,
    categoryRates: {},
    buySummary: "Наценка ×1 • Скупает базовый лут за 50%",
    cashLimitEnabled: false,
    cashGp: 1000,
    baseCashGp: 1000,
    wares: []
  };
}

export function createEmberwoodPresetTraders() {
  return [
    // =========================================================================
    // А. ПОСТОЯННЫЕ ТОРГОВЦЫ ЭМБЕРВУДА (9 NPC)
    // =========================================================================
    {
      id: "aldor_immense",
      name: "Альдор Великан",
      subtitle: "Альдор Необъятный — Редкости и магия",
      location: "Караванный двор",
      portrait: "",
      quote: "«Если этого нет в моём фургоне, значит, это ещё не вынесли из Кратера!»",
      description: "Колоссальный торговец в роскошных шёлковых одеждах с караваном, набитым зельями, свитками и диковинками из далёких земель. Единственный в Эмбервуде, кто регулярно торгует магическими предметами без безумной наценки.",
      gmNotes: "СЕКРЕТ: Джинн в смертном обличье. Охрана: 3 убийцы-телохранителя в толпе и 2 замаскированных быка-горгоны в упряжке. Не потерпит воровства — вор исчезнет бесследно.",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 16,
      buyCategories: ["delerium", "magic", "relics_gems"],
      buyRate: 50,
      categoryRates: { delerium: 50, delerium_high: 100, magic: 50, relics_gems: 60 },
      buySummary: "Наценка ×1 • Скупает делериум (50–100%) и маг. предметы (50%)",
      cashLimitEnabled: false,
      cashGp: 10000,
      baseCashGp: 10000,
      wares: [
        makeWare({
          id: "aldor_heal",
          name: "Зелье лечения",
          img: "icons/consumables/potions/potion-tube-corked-red.webp",
          description: "Восстанавливает 2d4 + 2 хитов. Перетащите сюда системный Item, чтобы привязать карточку.",
          priceGp: 100,
          stock: 6,
          baseStock: 6,
          unlimited: false,
          restockFormula: "2d6",
          itemType: "consumable"
        }),
        makeWare({
          id: "aldor_gheal",
          name: "Большое зелье лечения",
          img: "icons/consumables/potions/potion-flask-corked-red.webp",
          description: "Восстанавливает 4d4 + 4 хитов.",
          priceGp: 300,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d6",
          itemType: "consumable"
        }),
        makeWare({
          id: "aldor_scroll1",
          name: "Свиток заклинания (1-й круг)",
          img: "icons/sundries/scrolls/scroll-bound-ruby-red.webp",
          description: "Случайный или выбранный Мастером свиток заклинания 1-го круга.",
          priceGp: 75,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d6",
          itemType: "consumable"
        }),
        makeWare({
          id: "aldor_scroll2",
          name: "Свиток заклинания (2-й круг)",
          img: "icons/sundries/scrolls/scroll-bound-blue.webp",
          description: "Случайный или выбранный Мастером свиток заклинания 2-го круга.",
          priceGp: 150,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "consumable"
        }),
        makeWare({
          id: "aldor_scroll3",
          name: "Свиток заклинания (3-й круг)",
          img: "icons/sundries/scrolls/scroll-bound-purple.webp",
          description: "Редкий свиток заклинания 3-го круга из тайных запасов Альдора.",
          priceGp: 450,
          stock: 1,
          baseStock: 1,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "consumable"
        }),
        makeWare({
          id: "aldor_uncommon",
          name: "Необычный магический предмет (заготовка)",
          img: "icons/equipment/neck/amulet-carved-stone-purple.webp",
          description: "Слот ротации Альдора (1d4 в неделю). Перетащите конкретный Item из компендиума или замените название и цену.",
          priceGp: 500,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "equipment"
        })
      ]
    },

    {
      id: "orson_fairweather",
      name: "Орсон Фэйруэзер",
      subtitle: "Скупщик делериума и защищённый обоз",
      location: "Караванный двор",
      portrait: "",
      quote: "«Кладёшь кристалл на весы — забираешь золото. Лишних вопросов не задаём.»",
      description: "Сухой, педантичный делец в безупречном тёмном камзоле. Не торгуется ни на медяк, зато всегда располагает тугими мешками золота и скупает делериум в любых объёмах — за целые кристаллы и жеоды платит полную цену.",
      gmNotes: "Охрана: 12 закалённых ветеранов, фургоны защищены рунами Аметистовой Академии. Категорически ненавидит вопросы о своих заказчиках; при назойливости может понизить репутацию.",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 5,
      friendDiscount: 10,
      allowHaggle: false,
      haggleDC: 20,
      buyCategories: ["delerium"],
      buyRate: 50,
      categoryRates: { delerium: 50, delerium_high: 100 },
      buySummary: "Без торга • Скупает ТОЛЬКО делериум (50%, кристаллы/жеоды — 100%)",
      cashLimitEnabled: false,
      cashGp: 15000,
      baseCashGp: 15000,
      wares: [
        makeWare({
          id: "orson_lead_case",
          name: "Свинцовый контейнер для осколков",
          img: "icons/containers/chest/chest-reinforced-steel-grey.webp",
          description: "Экранированный ящичек, вмещающий до 3 осколков делериума без фонового облучения.",
          priceGp: 75,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "container"
        }),
        makeWare({
          id: "orson_tongs",
          name: "Щипцы для сбора делериума",
          img: "icons/tools/smithing/tongs-steel-grey.webp",
          description: "Позволяют безопасно подбирать осколки и пыль без прямого контакта с кожей.",
          priceGp: 25,
          unlimited: true,
          itemType: "tool"
        })
      ]
    },

    {
      id: "armin_gainsbury",
      name: "Армин Гейнсбери",
      subtitle: "Книги, сокровища и снаряжение искателей",
      location: "Караванный двор",
      portrait: "",
      quote: "«Каждый шрам в руинах стоит монеты — особенно если вы принесли с собой что-то блестящее!»",
      description: "Бойкий делец и бывший антиквар, обосновавшийся в крытой палатке у въезда на Караванный двор. Продаёт снаряжение по двойной пограничной цене и скупает обычные сокровища и трофеи.",
      gmNotes: "Хороший источник слухов о пропавших отрядах и свежих находках. За небольшую плату может подсказать, кто из приезжих купцов прибудет в ближайшие дни.",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 2,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 14,
      buyCategories: ["basic", "weapons_armor", "art_books", "relics_gems"],
      buyRate: 50,
      categoryRates: {},
      buySummary: "Наценка ×2 • Скупает обычные сокровища и снаряжение за 50%",
      cashLimitEnabled: false,
      cashGp: 2000,
      baseCashGp: 2000,
      wares: [
        makeWare({
          id: "armin_pamphlet",
          name: "Брошюра по сбору делериума",
          img: "icons/sundries/documents/document-sealed-brown-red.webp",
          description: "Краткое практическое руководство: как отличать пыль от осколков, не сгореть от Дымки и не продешевить скупщикам.",
          priceGp: 1,
          unlimited: true,
          itemType: "loot"
        }),
        makeWare({
          id: "armin_rope",
          name: "Пеньковая верёвка (50 фт) [×2]",
          img: "icons/sundries/survival/rope-coiled-tan.webp",
          description: "Базовое снаряжение искателя приключений по ценам Эмбервуда (×2).",
          priceGp: 2,
          unlimited: true,
          itemType: "loot"
        }),
        makeWare({
          id: "armin_lantern",
          name: "Фонарь с капюшоном [×2]",
          img: "icons/sundries/lights/lantern-iron-yellow.webp",
          description: "Освещает путь в тумане Драккенхейма без лишнего демаскирующего блеска.",
          priceGp: 10,
          unlimited: true,
          itemType: "loot"
        })
      ]
    },

    {
      id: "eren_marlowe",
      name: "Эрен Марлоу",
      subtitle: "Лавка «Припасы Марлоу»",
      location: "Караванный двор",
      portrait: "",
      quote: "«Пятикратная цена? Так поди сам притащи чистую воду через разбойничий тракт! Но для вас — сделаю по-дружески.»",
      description: "Разговорчивый торговец припасами, старый знакомый отряда ещё с дороги в Эмбервуд. Держит суровую наценку ×5 на продовольствие и походные мелочи, но друзьям с пролога охотно уступает 15%.",
      gmNotes: "Стартовый статус — «Знакомый» (−15% для отряда с пролога). Лоялен к партии, знает сплетни всей деревни.",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 5,
      reputation: "acquaintance",
      hostileRefuses: false,
      acquaintanceDiscount: 15,
      friendDiscount: 25,
      allowHaggle: true,
      haggleDC: 13,
      buyCategories: ["basic", "art_books"],
      buyRate: 50,
      categoryRates: {},
      buySummary: "Наценка ×5 (припасы) • Друзьям −15% • Скупает мелочи и антиквариат (50%)",
      cashLimitEnabled: false,
      cashGp: 800,
      baseCashGp: 800,
      wares: [
        makeWare({
          id: "eren_rations",
          name: "Походные рационы (1 день) [×5]",
          img: "icons/consumables/food/bread-loaf-brown.webp",
          description: "Чистая, незаражённая еда на один день вылазки в руины.",
          priceGp: 2.5,
          unlimited: true,
          itemType: "consumable"
        }),
        makeWare({
          id: "eren_torches",
          name: "Связка факелов (10 шт.) [×5]",
          img: "icons/sundries/lights/torch-brown-lit.webp",
          description: "Просмолённые факелы, горящие даже в сырой Дымке.",
          priceGp: 0.5,
          unlimited: true,
          itemType: "loot"
        }),
        makeWare({
          id: "eren_healer_kit",
          name: "Набор целителя [×5]",
          img: "icons/containers/bags/pouch-leather-red-cross.webp",
          description: "10 применений для стабилизации павших товарищей.",
          priceGp: 25,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d4+2",
          itemType: "tool"
        })
      ]
    },

    {
      id: "tobias_crowe",
      name: "Тобиас Кроу",
      subtitle: "Кузница «Кроу и сыновья»",
      location: "Кузница «Кроу и сыновья»",
      portrait: "",
      quote: "«Дай мне хорошую сталь — выкую клинок, что переживёт сам Кратер.»",
      description: "Угрюмый, но честный мастер-кузнец, перебравшийся в Эмбервуд вместе с сыновьями. Просит двойную цену за оружие и доспехи, зато отвечает головой за каждый шов и берётся даже за полный латный доспех под заказ.",
      gmNotes: "СЕКРЕТ / КВЕСТ: Мечтает поработать с настоящим метеоритным железом из руин. Если отряд принесёт ему слиток — сразу станет «Своим человеком» и сможет ковать мастерское/посеребрённое оружие.",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 2,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 15,
      buyCategories: ["weapons_armor", "trophies_materials"],
      buyRate: 50,
      categoryRates: { weapons_armor: 50, trophies_materials: 50 },
      buySummary: "Наценка ×2 (оружие/броня) • Скупает трофейное оружие и броню (50%)",
      cashLimitEnabled: false,
      cashGp: 2500,
      baseCashGp: 2500,
      wares: [
        makeWare({
          id: "crowe_plate_order",
          name: "Заказ латного доспеха (срок: 4 недели)",
          img: "icons/equipment/chest/breastplate-cuirass-steel-grey.webp",
          description: "Индивидуальная подгонка и ковка полного латного доспеха (КД 18). Услуга — отметка заказа в чат.",
          priceGp: 3000,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "crowe_silvering",
          name: "Посеребрение оружия (или 10 боеприпасов)",
          img: "icons/weapons/swords/sword-broad-silver.webp",
          description: "Услуга кузнеца: наносит серебряное покрытие для борьбы с нечистью и оборотнями.",
          priceGp: 150,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "crowe_repair",
          name: "Ремонт и заточка снаряжения отряда",
          img: "icons/tools/smithing/hammer-sledge-steel-grey.webp",
          description: "Устранение сколов, ржавчины и повреждений после вылазки в руины.",
          priceGp: 15,
          unlimited: true,
          isService: true
        })
      ]
    },

    {
      id: "kosta_stavros",
      name: "Коста Ставрос",
      subtitle: "Гостиница «Красный лев»",
      location: "Гостиница «Красный лев»",
      portrait: "",
      quote: "«У нас дорогие простыни, но зато без клопов, без шпионов и без Дымки.»",
      description: "Владелец самого приличного постоялого двора в Эмбервуде — любимого пристанища богатых наёмников и агентов фракций. Ценитель искусства: охотно выкупает уцелевшие картины, статуэтки и редкие фолианты из особняков Драккенхейма.",
      gmNotes: "Ценит хорошие манеры и редкие книги из особняков Знати. Через Косту легко организовать приватную встречу с представителями любой фракции.",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 15,
      buyCategories: ["art_books", "relics_gems"],
      buyRate: 60,
      categoryRates: { art_books: 75, relics_gems: 50 },
      buySummary: "Услуги таверны • Скупает искусство, картины и книги (50–75%)",
      cashLimitEnabled: false,
      cashGp: 3000,
      baseCashGp: 3000,
      wares: [
        makeWare({
          id: "kosta_stay",
          name: "Ночёвка с горячей едой и ванной",
          img: "icons/environment/settlement/inn.webp",
          description: "Безопасный длинный отдых в отдельной комнате «Красного льва» с сытным ужином.",
          priceGp: 25,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "kosta_wine",
          name: "Элитное вино из погребов Вестмара",
          img: "icons/consumables/drinks/wine-amphora-cup-red.webp",
          description: "Бутылка довоенного винтажа — отличный подарок для переговоров с знатью или агентами фракций.",
          priceGp: 100,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d4+1",
          isService: false,
          itemType: "consumable"
        })
      ]
    },

    {
      id: "flamekeeper_hanna",
      name: "Хранительница Пламени Ханна",
      subtitle: "Часовня Святой Арденны (Серебряный Орден)",
      location: "Часовня Св. Арденны",
      portrait: "",
      quote: "«Пламя очищает плоть и душу. Пожертвуйте на дело Света — и мы поможем изгнать скверну.»",
      description: "Милосердная, но строгая жрица Священного Пламени. Оказывает целительские услуги и снимает Контаминацию за пожертвования храму. Принимает монеты, самоцветы и древние реликвии.",
      gmNotes: "Тесно связана с Серебряным Орденом. Если партия открыто торгует делериумом на её глазах или оскорбляет веру — отказывает в услугах (Враждебна).",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: false,
      haggleDC: 18,
      buyCategories: ["relics_gems"],
      buyRate: 75,
      categoryRates: { relics_gems: 75 },
      buySummary: "Услуги заклинаний и очистки • Принимает самоцветы и реликвии (75%)",
      cashLimitEnabled: false,
      cashGp: 2000,
      baseCashGp: 2000,
      wares: [
        makeWare({
          id: "hanna_spell1",
          name: "Услуга: Заклинание жреца (1-й круг)",
          img: "icons/magic/light/beam-rays-yellow.webp",
          description: "Лечение ран, Благословение, Защита от зла и добра или Очищение пищи и питья.",
          priceGp: 25,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "hanna_spell2",
          name: "Услуга: Заклинание жреца (2-й круг)",
          img: "icons/magic/holy/prayer-hands-glowing-yellow.webp",
          description: "Малое восстановление (снятие болезней, яда, слепоты, глухоты или паралича).",
          priceGp: 50,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "hanna_purge",
          name: "Услуга: Очистка Контаминации / Заклинание 3-го круга",
          img: "icons/magic/holy/chalice-glowing-gold-water.webp",
          description: "Проведение ритуала Purge Contamination (снятие всех уровней Контаминации) либо Снятие проклятия.",
          priceGp: 150,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "hanna_revivify",
          name: "Свиток Возрождения (Revivify)",
          img: "icons/sundries/scrolls/scroll-bound-gold-white.webp",
          description: "Редчайшая святыня часовни, продаётся в ограниченном количестве.",
          priceGp: 1000,
          stock: 1,
          baseStock: 1,
          unlimited: false,
          restockFormula: "1",
          isService: false,
          itemType: "consumable"
        })
      ]
    },

    {
      id: "old_zoya",
      name: "Старая Зоя",
      subtitle: "Святилище Старых Богов",
      location: "Святилище Старых Богов",
      portrait: "",
      quote: "«Камень помнит кровь, а корни помнят небо. Принеси плату — и я вытяну яд из твоих жил.»",
      description: "Седовласая друидка, хранящая рощу Старых Богов на окраине Эмбервуда. Предлагает природное исцеление и ритуалы очистки от Контаминации без фанатизма Серебряного Ордена.",
      gmNotes: "Не любит делериум и индустриальную алхимию, но терпимее Ханны относится к магам и наёмникам. Ценит целебные травы и древние природные реликвии.",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 15,
      buyCategories: ["trophies_materials", "relics_gems"],
      buyRate: 50,
      categoryRates: { trophies_materials: 50, relics_gems: 60 },
      buySummary: "Услуги друида и очистки • Скупает травы и природные реликвии (50%)",
      cashLimitEnabled: false,
      cashGp: 1000,
      baseCashGp: 1000,
      wares: [
        makeWare({
          id: "zoya_spell1",
          name: "Услуга: Заклинание друида (1-й круг)",
          img: "icons/magic/nature/leaf-glow-green.webp",
          description: "Чудо-ягоды, Лечение ран, Очищение пищи и питья или Разговор с животными.",
          priceGp: 25,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "zoya_spell2",
          name: "Услуга: Заклинание друида (2-й круг)",
          img: "icons/magic/nature/root-vine-glow-green.webp",
          description: "Малое восстановление или Защита от яда.",
          priceGp: 50,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "zoya_purge",
          name: "Услуга: Очистка Контаминации / Заклинание 3-го круга",
          img: "icons/magic/nature/tree-glowing-green.webp",
          description: "Ритуал очищения от Контаминации силами Старых Богов (Purge Contamination).",
          priceGp: 150,
          unlimited: true,
          isService: true
        })
      ]
    },

    {
      id: "river_academy",
      name: "Ривер (Река)",
      subtitle: "Эмиссар Аметистовой Академии",
      location: "«Красный лев» (Аметистовая Академия)",
      portrait: "",
      quote: "«Академия щедро вознаграждает тех, кто понимает истинную ценность знаний и кристаллов.»",
      description: "Тифлинг-маг в элегантных фиолетовых одеждах, ведущая дела Аметистовой Академии в Эмбервуде. Скупает делериум и магические рукописи; союзникам Академии («Свой человек») открывает доступ к закрытому каталогу чар и фокусировок.",
      gmNotes: "СЕКРЕТ: Эксклюзивные товары (friendsOnly) открываются ТОЛЬКО союзникам Аметистовой Академии. Может заказывать магические предметы из Башни Несравненного за 1–2 недели.",
      scheduleType: "permanent",
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 16,
      buyCategories: ["delerium", "art_books", "magic"],
      buyRate: 55,
      categoryRates: { delerium: 55, delerium_high: 100, art_books: 75, magic: 60 },
      buySummary: "Аметистовая Академия • Скупает делериум (55–100%) и магические рукописи",
      cashLimitEnabled: false,
      cashGp: 8000,
      baseCashGp: 8000,
      wares: [
        makeWare({
          id: "river_identify",
          name: "Услуга: Опознание магического предмета (Identify)",
          img: "icons/magic/perception/eye-ringed-glow-angry-purple.webp",
          description: "Точное установление всех свойств, проклятий и командных слов найденного артефакта.",
          priceGp: 25,
          unlimited: true,
          isService: true
        }),
        makeWare({
          id: "river_scroll_detect",
          name: "Свиток «Обнаружение магии»",
          img: "icons/sundries/scrolls/scroll-runed-purple.webp",
          description: "Стандартный армейский свиток Академии.",
          priceGp: 50,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "consumable"
        }),
        makeWare({
          id: "river_aqua_expurgo",
          name: "Эликсир «Вода Очищения» (Aqua Expurgo)",
          img: "icons/consumables/potions/potion-bottle-corked-purple.webp",
          description: "Эксклюзив Аметистовой Академии: защищает от накопления Контаминации в руинах.",
          priceGp: 250,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d3",
          friendsOnly: true,
          itemType: "consumable"
        }),
        makeWare({
          id: "river_sending_service",
          name: "Услуга: Магическая курьерская связь (Sending)",
          img: "icons/magic/symbols/runes-star-magenta.webp",
          description: "Мгновенное сообщение в Башню Несравненного или любой город континента (только союзникам).",
          priceGp: 50,
          unlimited: true,
          isService: true,
          friendsOnly: true
        })
      ]
    },

    // =========================================================================
    // Б. ПРИЕЗЖИЕ КУПЦЫ РОТАЦИИ (10 NPC) — Дни: 0=Пн, 1=Вт, 2=Ср, 3=Чт, 4=Пт, 5=Сб, 6=Вс
    // =========================================================================
    {
      id: "brunno_leadfinger",
      name: "Брунно «Свинцовый палец»",
      subtitle: "Караван металлов и экранирования",
      location: "Караванный двор (Пн, Чт)",
      portrait: "",
      quote: "«Без доброго свинца ты сам скоро начнёшь светиться в темноте, парень!»",
      description: "Кряжистый торговец тяжёлыми металлами, возящий свинцовые листы и качественную сталь с южных литеен. Его повозки скрипят под грузом, зато без него невозможно построить надёжный Схрон.",
      gmNotes: "Если партия станет ему «Своим», продаст чертёж усиленного свинцового тубуса для переноски кристаллов делериума.",
      scheduleType: "weekly",
      scheduleDays: [0, 3],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 14,
      buyCategories: ["weapons_armor", "trophies_materials"],
      buyRate: 50,
      categoryRates: {},
      buySummary: "Приезжий (Пн, Чт) • Металл и свинец • Скупает лом и оружие (50%)",
      cashLimitEnabled: false,
      cashGp: 1500,
      baseCashGp: 1500,
      wares: [
        makeWare({
          id: "brunno_lead",
          name: "Свинцовые листы",
          img: "icons/svg/tower.svg",
          description: "Крафтовый материал Убежища: экранирование от излучения делериума.",
          priceGp: 35,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d4+2",
          itemType: "loot",
          hideoutMaterialId: "lead_sheets"
        }),
        makeWare({
          id: "brunno_iron",
          name: "Железо и сталь",
          img: "icons/svg/shield.svg",
          description: "Крафтовый материал Убежища: слитки и полосы металла для ковки и укреплений.",
          priceGp: 25,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "iron_steel"
        }),
        makeWare({
          id: "brunno_blueprint",
          name: "Чертёж «Усиленный тубус Брунно»",
          img: "icons/sundries/documents/blueprint-magical-brown.webp",
          description: "Эксклюзив («Свой»): открывает сборку переносного свинцового тубуса повышенной защиты.",
          priceGp: 150,
          stock: 1,
          baseStock: 1,
          unlimited: false,
          restockFormula: "1",
          friendsOnly: true,
          itemType: "loot"
        })
      ]
    },

    {
      id: "mother_veila",
      name: "Матушка Вейла",
      subtitle: "Травница и обоз чистой провизии",
      location: "Караванный двор (Вт, Пт)",
      portrait: "",
      quote: "«Отвар из чистого корня спас больше жизней, чем самый острый меч.»",
      description: "Добродушная травница с телегой, пахнущей сушёным шалфеем, специями и свежей выпечкой. Привозит незаражённую провизию и лекарственные травы с дальних ферм.",
      gmNotes: "Обожает рассказы о спасённых путниках. Друзьям открывает рецепт «Очищающего бульона» для полевой кухни Убежища.",
      scheduleType: "weekly",
      scheduleDays: [1, 4],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 13,
      buyCategories: ["trophies_materials", "basic"],
      buyRate: 50,
      categoryRates: {},
      buySummary: "Приезжая (Вт, Пт) • Травы и чистая еда • Скупает травы и базовый лут (50%)",
      cashLimitEnabled: false,
      cashGp: 900,
      baseCashGp: 900,
      wares: [
        makeWare({
          id: "veila_herbs",
          name: "Целебные травы и коренья",
          img: "icons/svg/heal.svg",
          description: "Крафтовый материал Убежища: база для медицины, антидотов и припарок.",
          priceGp: 25,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "herbs"
        }),
        makeWare({
          id: "veila_provisions",
          name: "Чистая провизия и специи",
          img: "icons/svg/barrel.svg",
          description: "Крафтовый материал Убежища: незаражённое мясо, крупы и соль для полевой кухни.",
          priceGp: 35,
          stock: 6,
          baseStock: 6,
          unlimited: false,
          restockFormula: "2d6",
          itemType: "loot",
          hideoutMaterialId: "provisions"
        }),
        makeWare({
          id: "veila_recipe",
          name: "Рецепт «Очищающий бульон»",
          img: "icons/sundries/scrolls/scroll-bound-tan.webp",
          description: "Эксклюзив («Свой»): рецепт для Полевой кухни Убежища, дающий преимущество против тошноты и болезней Дымки.",
          priceGp: 120,
          stock: 1,
          baseStock: 1,
          unlimited: false,
          restockFormula: "1",
          friendsOnly: true,
          itemType: "loot"
        })
      ]
    },

    {
      id: "viktor_vass",
      name: "Виктор «Склянка» Васс",
      subtitle: "Алхимическая посуда, реагенты и скупка трофеев",
      location: "Караванный двор (Ср, Сб)",
      portrait: "",
      quote: "«Притащили железы мутанта? Прекрасно! Только не разлейте на мои реторты!»",
      description: "Нервный, но гениальный стеклодув и бродячий алхимик в прожжённом фартуке. Возит колбы, перегонные кубы, чистый спирт и охотно выкупает органы и трофеи чудовищ из руин.",
      gmNotes: "Если партия заслужит его доверие, поделится алхимической формулой «Чистая Вена» (уменьшает побочные эффекты стимуляторов и токсинов).",
      scheduleType: "weekly",
      scheduleDays: [2, 5],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 15,
      buyCategories: ["trophies_materials", "delerium"],
      buyRate: 55,
      categoryRates: { trophies_materials: 60, delerium: 50 },
      buySummary: "Приезжий (Ср, Сб) • Стекло и спирт • Скупает трофеи монстров (60%)",
      cashLimitEnabled: false,
      cashGp: 1600,
      baseCashGp: 1600,
      wares: [
        makeWare({
          id: "vass_glass",
          name: "Стекло и механизмы",
          img: "icons/svg/clockwork.svg",
          description: "Крафтовый материал Убежища: колбы, реторты, линзы, пружины.",
          priceGp: 35,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d6+1",
          itemType: "loot",
          hideoutMaterialId: "glass_mech"
        }),
        makeWare({
          id: "vass_spirits",
          name: "Спирт и масла",
          img: "icons/svg/fire.svg",
          description: "Крафтовый материал Убежища: антисептик, горючее, алхимическая база.",
          priceGp: 20,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "spirits_oil"
        }),
        makeWare({
          id: "vass_formula",
          name: "Формула «Чистая Вена»",
          img: "icons/sundries/documents/document-official-brown.webp",
          description: "Эксклюзив («Свой»): редкая формула для Алхимической лаборатории / Медблока Убежища.",
          priceGp: 180,
          stock: 1,
          baseStock: 1,
          unlimited: false,
          restockFormula: "1",
          friendsOnly: true,
          itemType: "loot"
        })
      ]
    },

    {
      id: "captain_sonya_crane",
      name: "Капитан Соня Крэйн",
      subtitle: "Военный интендант и тактическое снаряжение",
      location: "Караванный двор (Пн, Пт)",
      portrait: "",
      quote: "«Тупой клинок и пустой колчан в Кратере — билет в один конец.»",
      description: "Отставная офицерша пограничной стражи, торгующая боеприпасами, капканами и дымовыми шашками. Даёт лучшую цену на Караванном дворе за трофейное оружие — целых 60%.",
      gmNotes: "Поддерживает хорошие отношения с Капюшонами-Фонарями. Эксклюзив для «Своих» — чертёж зубчатого капкана со свистком-сигнализацией.",
      scheduleType: "weekly",
      scheduleDays: [0, 4],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 15,
      buyCategories: ["weapons_armor"],
      buyRate: 60,
      categoryRates: { weapons_armor: 60 },
      buySummary: "Приезжая (Пн, Пт) • Тактика и боеприпасы • Скупает оружие и броню за 60%!",
      cashLimitEnabled: false,
      cashGp: 2000,
      baseCashGp: 2000,
      wares: [
        makeWare({
          id: "sonya_ammo",
          name: "Боеприпасы (20 стрел или болтов)",
          img: "icons/weapons/ammunition/arrows-fletched-white.webp",
          description: "Качественные пристрелянные стрелы или арбалетные болты.",
          priceGp: 5,
          unlimited: true,
          itemType: "consumable"
        }),
        makeWare({
          id: "sonya_trap",
          name: "Охотничий капкан",
          img: "icons/environment/traps/trap-jaw-steel.webp",
          description: "Прочный стальной капкан для прикрытия тыла во время отдыха.",
          priceGp: 15,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "1d6+2",
          itemType: "loot"
        }),
        makeWare({
          id: "sonya_smoke",
          name: "Дымовая шашка",
          img: "icons/weapons/thrown/bomb-round-black.webp",
          description: "Создаёт плотное облако дыма радиусом 15 футов на 1 минуту для прикрытия отхода.",
          priceGp: 30,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d4+2",
          itemType: "consumable"
        }),
        makeWare({
          id: "sonya_blueprint",
          name: "Чертёж «Зубчатый капкан со свистком»",
          img: "icons/sundries/documents/blueprint-magical-brown.webp",
          description: "Эксклюзив («Свой»): открывает крафт сигнально-поражающего капкана на станции Периметр.",
          priceGp: 140,
          stock: 1,
          baseStock: 1,
          unlimited: false,
          restockFormula: "1",
          friendsOnly: true,
          itemType: "loot"
        })
      ]
    },

    {
      id: "scar_and_shadow",
      name: "Шрам и Тень",
      subtitle: "Охотники на чудовищ и кожевенники",
      location: "Караванный двор (Вт, Сб)",
      portrait: "",
      quote: "«Резать надо по сухожилию, иначе желчь зальёт всю шкуру. Смотри сюда.»",
      description: "Неразлучная пара следопытов-охотников, привозящая выделанные шкуры, плотную кожу и свежие трофеи монстров. Постоянные гости по вторникам и субботам.",
      gmNotes: "Шрам — молчаливый ветеран со шрамом через глаз; Тень — ловкая полуэльфийка с вороном. Могут преподать урок полевой разделки для бонуса +1 к добыче трофеев на следующий рейд.",
      scheduleType: "weekly",
      scheduleDays: [1, 5],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 14,
      buyCategories: ["trophies_materials", "weapons_armor"],
      buyRate: 55,
      categoryRates: { trophies_materials: 60, weapons_armor: 50 },
      buySummary: "Приезжие (Вт, Сб) • Кожа и трофеи • Скупают трофеи монстров (60%)",
      cashLimitEnabled: false,
      cashGp: 1400,
      baseCashGp: 1400,
      wares: [
        makeWare({
          id: "ss_leather",
          name: "Плотная кожа и ткань",
          img: "icons/svg/item-bag.svg",
          description: "Крафтовый материал Убежища: ремни, фильтры, подкладка брони и подсумки.",
          priceGp: 25,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "leather_cloth"
        }),
        makeWare({
          id: "ss_trophy",
          name: "Органы и железы тварей (Обычный трофей)",
          img: "icons/svg/acid.svg",
          description: "Крафтовый материал Убежища: обработанные железы, сухожилия и кровь мутантов.",
          priceGp: 40,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d4+1",
          itemType: "loot",
          hideoutMaterialId: "trophy_common"
        }),
        makeWare({
          id: "ss_lesson",
          name: "Услуга: Урок разделки (+1 трофей на следующий рейд)",
          img: "icons/weapons/daggers/dagger-curved-bone.webp",
          description: "Эксклюзив («Свой»): практический инструктаж перед вылазкой — партия получает +1 дополнительный трофей при успешном препарировании в следующем рейде.",
          priceGp: 75,
          unlimited: true,
          isService: true,
          friendsOnly: true
        })
      ]
    },

    {
      id: "father_gabriel",
      name: "Отец Габриэль «Тихий»",
      subtitle: "Странствующий миссионер-целитель",
      location: "Караванный двор (Ср, Вс)",
      portrait: "",
      quote: "«Свет светит не только в золочёных соборах, но и на пыльных дорогах.»",
      description: "Кроткий странствующий священник, не принадлежащий к верхушке Серебряного Ордена. Привозит аптечки, травы и святую воду; близким друзьям проводит Очистку Контаминации всего за 100 зм.",
      gmNotes: "Втайне сочувствует простым искателям, а не фанатикам. Если партия спасала мирных или жертвовала беднякам, быстро переходит в статус «Свой человек».",
      scheduleType: "weekly",
      scheduleDays: [2, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: false,
      haggleDC: 16,
      buyCategories: ["relics_gems"],
      buyRate: 60,
      categoryRates: {},
      buySummary: "Приезжий (Ср, Вс) • Аптечки и святая вода • Своим: Очистка за 100 зм",
      cashLimitEnabled: false,
      cashGp: 600,
      baseCashGp: 600,
      wares: [
        makeWare({
          id: "gab_kit",
          name: "Аптечка целителя",
          img: "icons/containers/bags/pouch-leather-red-cross.webp",
          description: "Свежие бинты, мази и жгуты (10 использований).",
          priceGp: 15,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d4+2",
          itemType: "tool"
        }),
        makeWare({
          id: "gab_herbs",
          name: "Целебные травы и коренья",
          img: "icons/svg/heal.svg",
          description: "Крафтовый материал Убежища: собранные в чистых предгорьях травы.",
          priceGp: 25,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d4+2",
          itemType: "loot",
          hideoutMaterialId: "herbs"
        }),
        makeWare({
          id: "gab_holy_water",
          name: "Фляга святой воды",
          img: "icons/consumables/potions/bottle-bulb-corked-blue.webp",
          description: "2d6 урона излучением по нежити и исчадиям при броске.",
          priceGp: 45,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d4+1",
          itemType: "consumable"
        }),
        makeWare({
          id: "gab_purge_discount",
          name: "Услуга: Очистка Контаминации по-братски (100 зм)",
          img: "icons/magic/holy/chalice-glowing-gold-water.webp",
          description: "Эксклюзив («Свой»): полноценное снятие Контаминации со скидкой по себестоимости благовоний.",
          priceGp: 100,
          unlimited: true,
          isService: true,
          friendsOnly: true
        })
      ]
    },

    {
      id: "gizmo_pim",
      name: "Гизмо «Шестерёнка» Пим",
      subtitle: "Гном-механик, оптика и замки",
      location: "Караванный двор (Чт, Вс)",
      portrait: "",
      quote: "«Нет такого замка, который нельзя открыть... или улучшить так, чтоб никто не открыл!»",
      description: "Эксцентричный гном с кучей линз на лбу и звенящим рюкзаком пружин. Продаёт стекло и механизмы, отмычки и надёжные замки.",
      gmNotes: "Помешан на часовых механизмах из Часовой Башни Драккенхейма. Друзьям продаст чертёж «Линз дозорного».",
      scheduleType: "weekly",
      scheduleDays: [3, 6],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 14,
      buyCategories: ["basic", "trophies_materials", "magic"],
      buyRate: 50,
      categoryRates: { trophies_materials: 55 },
      buySummary: "Приезжий (Чт, Вс) • Механизмы и замки • Скупает детали и механизмы (50%)",
      cashLimitEnabled: false,
      cashGp: 1200,
      baseCashGp: 1200,
      wares: [
        makeWare({
          id: "pim_glass",
          name: "Стекло и механизмы",
          img: "icons/svg/clockwork.svg",
          description: "Крафтовый материал Убежища: точные пружины, шестерни и оптические линзы.",
          priceGp: 30,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d6+1",
          itemType: "loot",
          hideoutMaterialId: "glass_mech"
        }),
        makeWare({
          id: "pim_thieves",
          name: "Воровские инструменты",
          img: "icons/tools/hand/lockpicks-steel-grey.webp",
          description: "Отмычки, щупы и тонкие щипцы гномьей работы.",
          priceGp: 50,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d3",
          itemType: "tool"
        }),
        makeWare({
          id: "pim_lock",
          name: "Усиленный замок Пима (СЛ 18)",
          img: "icons/sundries/misc/lock-steel-grey.webp",
          description: "Надёжный замок с секретом для сундуков или дверей Убежища.",
          priceGp: 35,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "loot"
        }),
        makeWare({
          id: "pim_blueprint",
          name: "Чертёж «Линзы дозорного»",
          img: "icons/sundries/documents/blueprint-magical-brown.webp",
          description: "Эксклюзив («Свой»): чертёж оптического прибора, дающего бонус к Внимательности в Дымке.",
          priceGp: 160,
          stock: 1,
          baseStock: 1,
          unlimited: false,
          restockFormula: "1",
          friendsOnly: true,
          itemType: "loot"
        })
      ]
    },

    {
      id: "lady_isolda",
      name: "Леди Изольда",
      subtitle: "«Чёрный фургон» (Редкий ночной караван)",
      location: "Караванный двор (Сб, чётные недели)",
      portrait: "",
      quote: "«У меня нет глупых предрассудков. Если товар горячий — он просто стоит дороже.»",
      description: "Загадочная аристократка в чёрной вуали, чей лакированный фургон появляется в Эмбервуде лишь раз в две недели — по чётным субботам. Торгует ядами, стимуляторами и делериумом, а также скупает «горячий» лут за 60%.",
      gmNotes: "Связана с теневыми кругами Вестмара и контрабандистами. Появляется ТОЛЬКО по субботам чётных недель. Отличный канал сбыта краденого и опасных реагентов.",
      scheduleType: "weekly",
      scheduleDays: [5],
      weekParity: "even",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 15,
      allowHaggle: true,
      haggleDC: 17,
      buyCategories: ["hot_loot", "delerium", "art_books", "relics_gems"],
      buyRate: 60,
      categoryRates: { hot_loot: 60, delerium: 60, delerium_high: 90 },
      buySummary: "Раз в 2 нед. (Сб, чётные) • Яды, делериум • Скупает «горячий» лут за 60%",
      cashLimitEnabled: false,
      cashGp: 4000,
      baseCashGp: 4000,
      wares: [
        makeWare({
          id: "isolda_poison",
          name: "Базовый яд (флакон)",
          img: "icons/consumables/potions/potion-vial-corked-green.webp",
          description: "Наносится на оружие или 3 боеприпаса (+1d4 урона ядом, СЛ 10 Тел.).",
          priceGp: 120,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "consumable"
        }),
        makeWare({
          id: "isolda_stim",
          name: "Боевой стимулятор (Кустарный)",
          img: "icons/consumables/potions/potion-tube-corked-purple.webp",
          description: "Сильнодействующий алхимический стимулятор для экстремальных боёв в руинах.",
          priceGp: 150,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d3",
          itemType: "consumable"
        }),
        makeWare({
          id: "isolda_dust",
          name: "Пыль / кусочки делериума",
          img: "icons/svg/daze.svg",
          description: "Крафтовый материал Убежища: магический реагент и напыление.",
          priceGp: 25,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "delerium_dust"
        }),
        makeWare({
          id: "isolda_shard",
          name: "Осколок делериума",
          img: "icons/svg/lightning.svg",
          description: "Крафтовый материал Убежища: концентрированный осколок (осторожно, фонит!).",
          priceGp: 160,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d3",
          itemType: "loot",
          hideoutMaterialId: "delerium_shard"
        })
      ]
    },

    {
      id: "torgrim_stonebeard",
      name: "Торгрим Каменнобородый",
      subtitle: "Стройматериалы и артель каменщиков",
      location: "Караванный двор (Вт, Пт)",
      portrait: "",
      quote: "«Крепкие стены — половина победы. А уж если мои парни возьмутся — простоит века!»",
      description: "Громогласный дварф-подрядчик, возящий камень, раствор, крепкий лес и железо. Незаменим для отстройки станций Убежища; своим друзьям сдаёт в наём целую бригаду мастеров со скидкой на апгрейд.",
      gmNotes: "Услуга «Бригада на день» даёт партии −20% к стоимости золота/времени на следующий апгрейд станции в Убежище.",
      scheduleType: "weekly",
      scheduleDays: [1, 4],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 14,
      buyCategories: ["basic", "trophies_materials"],
      buyRate: 50,
      categoryRates: {},
      buySummary: "Приезжий (Вт, Пт) • Стройматериалы • Скупает материалы и инструменты (50%)",
      cashLimitEnabled: false,
      cashGp: 1500,
      baseCashGp: 1500,
      wares: [
        makeWare({
          id: "torgrim_stone",
          name: "Камень и раствор",
          img: "icons/svg/ruins.svg",
          description: "Крафтовый материал Убежища: кирпич, известь, каменная кладка.",
          priceGp: 25,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "stone_mortar"
        }),
        makeWare({
          id: "torgrim_timber",
          name: "Крепкая древесина",
          img: "icons/svg/oak.svg",
          description: "Крафтовый материал Убежища: балки, доски, древки.",
          priceGp: 20,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "timber"
        }),
        makeWare({
          id: "torgrim_iron",
          name: "Железо и сталь",
          img: "icons/svg/shield.svg",
          description: "Крафтовый материал Убежища: строительные скобы, слитки, стальные полосы.",
          priceGp: 25,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "iron_steel"
        }),
        makeWare({
          id: "torgrim_crew",
          name: "Услуга: Бригада на день (−20% на апгрейд станции)",
          img: "icons/tools/smithing/hammer-double-steel.webp",
          description: "Эксклюзив («Свой»): артель дварфов ускоряет и удешевляет следующий апгрейд станции Убежища на 20%.",
          priceGp: 120,
          unlimited: true,
          isService: true,
          friendsOnly: true
        })
      ]
    },

    {
      id: "xandra_sharpeye",
      name: "Ксандра Остроглазая",
      subtitle: "Картограф, навигатор и собирательница сведений",
      location: "Караванный двор (Пн, Чт)",
      portrait: "",
      quote: "«Карта вчерашнего Драккенхейма сегодня может стоить тебе головы. Бери свежую!»",
      description: "Быстрая на слово картограф-разведчица, торгующая компасами, инструментами картографа и свежими зарисовками улиц. Щедро платит за заметки о монстрах и новых маршрутах.",
      gmNotes: "Если партия открыла Картографический стол, Ксандра — идеальный контакт для обмена записями бестиария и покупки наводок на скрытые выходы из Внутреннего города.",
      scheduleType: "weekly",
      scheduleDays: [0, 3],
      weekParity: "all",
      presentNow: true,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 14,
      buyCategories: ["notes", "art_books"],
      buyRate: 65,
      categoryRates: { notes: 75, art_books: 60 },
      buySummary: "Приезжая (Пн, Чт) • Карты и компасы • Скупает заметки о монстрах (65–75%)",
      cashLimitEnabled: false,
      cashGp: 1000,
      baseCashGp: 1000,
      wares: [
        makeWare({
          id: "xandra_tools",
          name: "Инструменты картографа",
          img: "icons/tools/navigation/map-marked-brown.webp",
          description: "Перья, тушь, циркуль, линейка и водостойкий пергамент.",
          priceGp: 40,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d3",
          itemType: "tool"
        }),
        makeWare({
          id: "xandra_compass",
          name: "Компас (устойчивый к слабой Дымке)",
          img: "icons/tools/navigation/compass-brass-blue-red.webp",
          description: "Помогает держать направление во Внешнем городе.",
          priceGp: 30,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "tool"
        }),
        makeWare({
          id: "xandra_chalk",
          name: "Набор цветных мелков и сигнальных лент",
          img: "icons/sundries/misc/chalk-white.webp",
          description: "Для разметки безопасных коридоров и ловушек в подземельях.",
          priceGp: 10,
          unlimited: true,
          itemType: "loot"
        }),
        makeWare({
          id: "xandra_secret_exit",
          name: "Услуга: Наводка на скрытый выход из руин",
          img: "icons/environment/wilderness/cave-entrance-rocky.webp",
          description: "Эксклюзив («Свой»): Ксандра отмечает на карте тайный проход/люк канализации для безопасной эвакуации.",
          priceGp: 90,
          unlimited: true,
          isService: true,
          friendsOnly: true
        })
      ]
    },

    // =========================================================================
    // В. СКРЫТЫЕ ТОРГОВЦЫ В РУИНАХ (3 NPC — по умолчанию «Вне хаба»)
    // =========================================================================
    {
      id: "oscar_yoren",
      name: "Оскар Йорен",
      subtitle: "Заросшее поместье — Опальный алхимик",
      location: "Заросшее поместье (Руины)",
      portrait: "",
      quote: "«Четверть цены! И не слушайте ханжей из Академии — мои эликсиры работают безупречно... почти всегда.»",
      description: "Безумный гений алхимии, укрывшийся в Заросшем поместье посреди руин. Продаёт зелья за 25% стандартной цены, используя реагенты, собранные прямо в Дымке.",
      gmNotes: "ВАЖНО ДЛЯ ГМ: Все дешёвые зелья Оскара сварены на реагентах из Дымки! При употреблении такого зелья игрок бросает 1d20: при выпадении 1 персонаж получает 1 уровень Контаминации!",
      scheduleType: "special",
      scheduleDays: [],
      weekParity: "all",
      presentNow: false,
      hidden: false,
      priceMultiplier: 0.25,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 16,
      buyCategories: ["delerium", "trophies_materials"],
      buyRate: 60,
      categoryRates: { delerium: 60, trophies_materials: 65 },
      buySummary: "Руины (скрыт) • Зелья за 25% цены • Скупает делериум и трофеи (60%)",
      cashLimitEnabled: false,
      cashGp: 1500,
      baseCashGp: 1500,
      wares: [
        makeWare({
          id: "yoren_heal",
          name: "Зелье лечения Йорена (25% цены)",
          img: "icons/consumables/potions/potion-flask-corked-green.webp",
          description: "Восстанавливает 2d4 + 2 хитов. Сварено в Заросшем поместье с лёгким октариновым оттенком.",
          priceGp: 25,
          stock: 6,
          baseStock: 6,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "consumable"
        }),
        makeWare({
          id: "yoren_gheal",
          name: "Большое зелье лечения Йорена (25% цены)",
          img: "icons/consumables/potions/potion-bottle-corked-purple.webp",
          description: "Восстанавливает 4d4 + 4 хитов. Подозрительно густое и искристое.",
          priceGp: 75,
          stock: 3,
          baseStock: 3,
          unlimited: false,
          restockFormula: "1d4",
          itemType: "consumable"
        }),
        makeWare({
          id: "yoren_resist",
          name: "Зелье сопротивления (экспериментальное)",
          img: "icons/consumables/potions/potion-vial-corked-purple.webp",
          description: "Сопротивление выбранному типу урона на 1 час (эффект уточняется ГМом).",
          priceGp: 100,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d3",
          itemType: "consumable"
        })
      ]
    },

    {
      id: "buckledown_black_market",
      name: "Чёрный рынок Прогнутого Ряда",
      subtitle: "Подпольные лавки Людей Королевы",
      location: "Прогнутый Ряд (Люди Королевы)",
      portrait: "",
      quote: "«Плати золотом или услугой — и не смотри по сторонам, если хочешь выйти с целым горлом.»",
      description: "Шумный подпольный базар в полуразрушенных кварталах, подконтрольных Королеве Воров. Здесь можно сбыть любой «горячий» лут без лишних вопросов и раздобыть яды, отмычки и контрабанду.",
      gmNotes: "Подконтрольно Людям Королевы. На рынке легко нарваться на карманников или получить заказ от банды. При враждебных отношениях с Королевой вход закрыт.",
      scheduleType: "special",
      scheduleDays: [],
      weekParity: "all",
      presentNow: false,
      hidden: false,
      priceMultiplier: 1.25,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 16,
      buyCategories: ["hot_loot", "basic", "weapons_armor", "delerium", "art_books"],
      buyRate: 60,
      categoryRates: { hot_loot: 70, basic: 50, weapons_armor: 55, delerium: 60 },
      buySummary: "Руины (Люди Королевы) • Контрабанда и яды • Скупает «горячий» лут (60–70%)",
      cashLimitEnabled: false,
      cashGp: 5000,
      baseCashGp: 5000,
      wares: [
        makeWare({
          id: "bm_poison",
          name: "Контрабандный яд «Крысиный укус»",
          img: "icons/consumables/potions/potion-vial-corked-green.webp",
          description: "Дешёвый, но злобный яд воровских гильдий для клинков и стрел.",
          priceGp: 100,
          stock: 4,
          baseStock: 4,
          unlimited: false,
          restockFormula: "1d6",
          itemType: "consumable"
        }),
        makeWare({
          id: "bm_lockpicks",
          name: "Отмычки мастера-взломщика",
          img: "icons/tools/hand/lockpicks-steel-grey.webp",
          description: "Тонкая работа для самых сложных замков Внутреннего города.",
          priceGp: 120,
          stock: 2,
          baseStock: 2,
          unlimited: false,
          restockFormula: "1d2",
          itemType: "tool"
        }),
        makeWare({
          id: "bm_smoke",
          name: "Дымовая бомба с перцовой примесью",
          img: "icons/weapons/thrown/bomb-round-black.webp",
          description: "Ослепляет и сбивает погоню в узких переулках.",
          priceGp: 40,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "1d6+1",
          itemType: "consumable"
        })
      ]
    },

    {
      id: "ironhelm_dwarves",
      name: "Дварфы Железношлемы",
      subtitle: "Горная артель Кузницы на Шраме",
      location: "Кузница на Шраме / «Красный лев»",
      portrait: "",
      quote: "«Кристаллы мы рубим в самом пекле. Есть чем расплатиться или обменяться оптом?»",
      description: "Суровые дварфы-рудокопы из клана Железношлемов, добывающие делериум и редчайшее метеоритное железо прямо на Шраме Кузницы. Скупают делериум оптом и продают небесный металл.",
      gmNotes: "Если партия помогла Железношлемам на Шраме Кузницы — откройте их в ротации (тумблер «Присутствует сейчас»). Единственный стабильный источник Метеоритного железа!",
      scheduleType: "special",
      scheduleDays: [],
      weekParity: "all",
      presentNow: false,
      hidden: false,
      priceMultiplier: 1,
      reputation: "stranger",
      hostileRefuses: true,
      acquaintanceDiscount: 10,
      friendDiscount: 20,
      allowHaggle: true,
      haggleDC: 15,
      buyCategories: ["delerium", "trophies_materials", "weapons_armor"],
      buyRate: 60,
      categoryRates: { delerium: 65, delerium_high: 100 },
      buySummary: "Руины / «Красный лев» • Метеоритное железо • Опт делериума (65–100%)",
      cashLimitEnabled: false,
      cashGp: 6000,
      baseCashGp: 6000,
      wares: [
        makeWare({
          id: "ironhelm_meteoric",
          name: "Метеоритное железо",
          img: "icons/svg/sword.svg",
          description: "Крафтовый материал Убежища (Тир 3): редчайший металл из Шрама Кузницы для эндгейм-оружия и брони.",
          priceGp: 450,
          stock: 1,
          baseStock: 1,
          unlimited: false,
          restockFormula: "1d2",
          itemType: "loot",
          hideoutMaterialId: "meteoric_iron"
        }),
        makeWare({
          id: "ironhelm_lead",
          name: "Свинцовые листы (артельные)",
          img: "icons/svg/tower.svg",
          description: "Крафтовый материал Убежища: тяжёлый прокат для экранирования делериума.",
          priceGp: 30,
          stock: 5,
          baseStock: 5,
          unlimited: false,
          restockFormula: "2d4",
          itemType: "loot",
          hideoutMaterialId: "lead_sheets"
        }),
        makeWare({
          id: "ironhelm_forging",
          name: "Услуга: Закалка оружия небесным металлом",
          img: "icons/tools/smithing/anvil.webp",
          description: "Эксклюзив («Свой»): дварфы-мастера усиливают клинок или доспех в полевой кузне (уточняется ГМом).",
          priceGp: 500,
          unlimited: true,
          isService: true,
          friendsOnly: true
        })
      ]
    }
  ];
}

export function createDefaultTradeState() {
  return {
    schemaVersion: 1,
    currentDay: 0,      // 0 = Пн .. 6 = Вс
    weekNumber: 1,      // 1 = нечётная, 2 = чётная ...
    traders: createEmberwoodPresetTraders(),
    haggleLedger: {},   // { "w1d0": { [traderId]: { result, modifier, actorName, rollTotal, dc } } }
    activityLog: []
  };
}
