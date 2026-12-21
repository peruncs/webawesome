/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  isPlainObject
} from "./chunk.2VWYVYRH.js";
import {
  LocalizeController
} from "./chunk.WY75TZF6.js";
import {
  o
} from "./chunk.TLFIX76K.js";

// src/internal/pcs/catalog.ts
var PCS_LABEL_DEFAULTS = {
  after: "Date is too late.",
  before: "Date is too early.",
  chooseFiles: "Choose files",
  cropApply: "Apply crop",
  cropCancel: "Cancel",
  cropPreset: "Crop aspect ratio",
  cropReset: "Reset",
  cropSelection: "Crop selection",
  decreaseHour: "Decrease hour",
  decreaseMinute: "Decrease minute",
  done: "Done",
  fileTooLarge: "The file is too large.",
  fileTypeNotAllowed: "This file type is not allowed.",
  filesRejected: "Some files were rejected.",
  imageInvalid: "The image could not be read.",
  increaseHour: "Increase hour",
  increaseMinute: "Increase minute",
  invalid: "Enter a valid date.",
  missing: "Please choose a date.",
  noResultsAnnouncement: "No results",
  noneSelected: "None selected",
  oneResult: "1 result available",
  patternDay: "dd",
  patternHour: "hh",
  patternMinute: "mm",
  patternMonth: "mm",
  patternYear: "yyyy",
  period: "AM or PM",
  presets: {
    today: "Today",
    yesterday: "Yesterday",
    last7: "Last 7 days",
    last30: "Last 30 days",
    thisMonth: "This month",
    lastMonth: "Last month",
    next7: "Next 7 days",
    next30: "Next 30 days"
  },
  quickRanges: "Quick ranges",
  rangeStart: "Start date selected, choose the end date.",
  required: "Please select an option.",
  results: "{value} results available",
  searchOptions: "Search options",
  select: "Select",
  selectAll: "Select all",
  selectedCount: "{value} selected",
  tooManyFiles: "Too many files selected.",
  unavailable: "This date is not available.",
  uploadCancelAction: "Cancel upload",
  uploadCanceled: "Upload canceled.",
  uploadConfigurationError: "The upload request is not configured correctly.",
  uploadHttpError: "The server refused the upload (status {value}).",
  uploadInvalidResultError: "The upload transport returned an invalid result.",
  uploadNetworkError: "The network connection failed.",
  uploadPreparationError: "The file could not be prepared for upload.",
  uploadStartAction: "Start upload",
  uploadTimeoutError: "The upload timed out.",
  uploadCompleted: "Upload complete.",
  uploadEmpty: "No files to upload.",
  uploadFailed: "Upload failed.",
  uploadPreparing: "Preparing\u2026",
  uploadProgress: "Uploading\u2026",
  uploadQueued: "Queued",
  uploadRemove: "Remove",
  uploadRetry: "Retry",
  uploadStart: "Upload started.",
  viewTitle: "Change view: {value}"
};
var PCS_OVERRIDABLE_CORE_KEYS = [
  "chooseDate",
  "clearEntry",
  "createOption",
  "dropFileHere",
  "dropFilesHere",
  "hour",
  "minute",
  "nextDecade",
  "nextMonth",
  "nextYear",
  "noResults",
  "previousDecade",
  "previousMonth",
  "previousYear",
  "time",
  "today"
];
var PCS_BUILTIN_TRANSLATIONS = Object.freeze({
  bg: Object.freeze({
    after: "\u0414\u0430\u0442\u0430\u0442\u0430 \u0435 \u0442\u0432\u044A\u0440\u0434\u0435 \u043A\u044A\u0441\u043D\u0430.",
    before: "\u0414\u0430\u0442\u0430\u0442\u0430 \u0435 \u0442\u0432\u044A\u0440\u0434\u0435 \u0440\u0430\u043D\u043D\u0430.",
    chooseDate: "\u0418\u0437\u0431\u0435\u0440\u0435\u0442\u0435 \u0434\u0430\u0442\u0430",
    chooseFiles: "\u0418\u0437\u0431\u0435\u0440\u0435\u0442\u0435 \u0444\u0430\u0439\u043B\u043E\u0432\u0435",
    clearEntry: "\u0418\u0437\u0447\u0438\u0441\u0442\u0438",
    createOption: "\u0421\u044A\u0437\u0434\u0430\u0439 \u201E{value}\u201C",
    cropApply: "\u041F\u0440\u0438\u043B\u043E\u0436\u0438 \u0438\u0437\u0440\u044F\u0437\u0432\u0430\u043D\u0435\u0442\u043E",
    cropCancel: "\u041E\u0442\u043A\u0430\u0437",
    cropPreset: "\u0421\u044A\u043E\u0442\u043D\u043E\u0448\u0435\u043D\u0438\u0435 \u043D\u0430 \u0438\u0437\u0440\u044F\u0437\u0432\u0430\u043D\u0435",
    cropReset: "\u041D\u0443\u043B\u0438\u0440\u0430\u0439",
    cropSelection: "\u041E\u0431\u043B\u0430\u0441\u0442 \u0437\u0430 \u0438\u0437\u0440\u044F\u0437\u0432\u0430\u043D\u0435",
    decreaseHour: "\u041D\u0430\u043C\u0430\u043B\u0438 \u0447\u0430\u0441\u0430",
    decreaseMinute: "\u041D\u0430\u043C\u0430\u043B\u0438 \u043C\u0438\u043D\u0443\u0442\u0438\u0442\u0435",
    done: "\u0413\u043E\u0442\u043E\u0432\u043E",
    fileTooLarge: "\u0424\u0430\u0439\u043B\u044A\u0442 \u0435 \u0442\u0432\u044A\u0440\u0434\u0435 \u0433\u043E\u043B\u044F\u043C.",
    fileTypeNotAllowed: "\u0422\u043E\u0437\u0438 \u0442\u0438\u043F \u0444\u0430\u0439\u043B \u043D\u0435 \u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D.",
    filesRejected: "\u041D\u044F\u043A\u043E\u0438 \u0444\u0430\u0439\u043B\u043E\u0432\u0435 \u0431\u044F\u0445\u0430 \u043E\u0442\u0445\u0432\u044A\u0440\u043B\u0435\u043D\u0438.",
    hour: "\u0427\u0430\u0441",
    imageInvalid: "\u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435\u0442\u043E \u043D\u0435 \u043C\u043E\u0436\u0435 \u0434\u0430 \u0431\u044A\u0434\u0435 \u043F\u0440\u043E\u0447\u0435\u0442\u0435\u043D\u043E.",
    increaseHour: "\u0423\u0432\u0435\u043B\u0438\u0447\u0438 \u0447\u0430\u0441\u0430",
    increaseMinute: "\u0423\u0432\u0435\u043B\u0438\u0447\u0438 \u043C\u0438\u043D\u0443\u0442\u0438\u0442\u0435",
    invalid: "\u0412\u044A\u0432\u0435\u0434\u0435\u0442\u0435 \u0432\u0430\u043B\u0438\u0434\u043D\u0430 \u0434\u0430\u0442\u0430.",
    minute: "\u041C\u0438\u043D\u0443\u0442\u0430",
    missing: "\u041C\u043E\u043B\u044F, \u0438\u0437\u0431\u0435\u0440\u0435\u0442\u0435 \u0434\u0430\u0442\u0430.",
    nextDecade: "\u0421\u043B\u0435\u0434\u0432\u0430\u0449\u043E \u0434\u0435\u0441\u0435\u0442\u0438\u043B\u0435\u0442\u0438\u0435",
    nextMonth: "\u0421\u043B\u0435\u0434\u0432\u0430\u0449 \u043C\u0435\u0441\u0435\u0446",
    nextYear: "\u0421\u043B\u0435\u0434\u0432\u0430\u0449\u0430 \u0433\u043E\u0434\u0438\u043D\u0430",
    noResults: "\u041D\u044F\u043C\u0430 \u043D\u0430\u043C\u0435\u0440\u0435\u043D\u0438 \u0440\u0435\u0437\u0443\u043B\u0442\u0430\u0442\u0438",
    noResultsAnnouncement: "\u041D\u044F\u043C\u0430 \u043D\u0430\u043C\u0435\u0440\u0435\u043D\u0438 \u0440\u0435\u0437\u0443\u043B\u0442\u0430\u0442\u0438",
    noneSelected: "\u041D\u0438\u0449\u043E \u043D\u0435 \u0435 \u0438\u0437\u0431\u0440\u0430\u043D\u043E",
    oneResult: "1 \u043D\u0430\u043B\u0438\u0447\u0435\u043D \u0440\u0435\u0437\u0443\u043B\u0442\u0430\u0442",
    patternDay: "\u0434\u0434",
    patternHour: "\u0447\u0447",
    patternMinute: "\u043C\u043C",
    patternMonth: "\u043C\u043C",
    patternYear: "\u0433\u0433\u0433\u0433",
    period: "AM \u0438\u043B\u0438 PM",
    presets: Object.freeze({
      today: "\u0414\u043D\u0435\u0441",
      yesterday: "\u0412\u0447\u0435\u0440\u0430",
      last7: "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0442\u0435 7 \u0434\u043D\u0438",
      last30: "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0442\u0435 30 \u0434\u043D\u0438",
      thisMonth: "\u0422\u043E\u0437\u0438 \u043C\u0435\u0441\u0435\u0446",
      lastMonth: "\u041C\u0438\u043D\u0430\u043B\u0438\u044F \u043C\u0435\u0441\u0435\u0446",
      next7: "\u0421\u043B\u0435\u0434\u0432\u0430\u0449\u0438\u0442\u0435 7 \u0434\u043D\u0438",
      next30: "\u0421\u043B\u0435\u0434\u0432\u0430\u0449\u0438\u0442\u0435 30 \u0434\u043D\u0438"
    }),
    previousDecade: "\u041F\u0440\u0435\u0434\u0438\u0448\u043D\u043E \u0434\u0435\u0441\u0435\u0442\u0438\u043B\u0435\u0442\u0438\u0435",
    previousMonth: "\u041F\u0440\u0435\u0434\u0438\u0448\u0435\u043D \u043C\u0435\u0441\u0435\u0446",
    previousYear: "\u041F\u0440\u0435\u0434\u0438\u0448\u043D\u0430 \u0433\u043E\u0434\u0438\u043D\u0430",
    quickRanges: "\u0411\u044A\u0440\u0437\u0438 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D\u0438",
    rangeStart: "\u041D\u0430\u0447\u0430\u043B\u043D\u0430\u0442\u0430 \u0434\u0430\u0442\u0430 \u0435 \u0438\u0437\u0431\u0440\u0430\u043D\u0430. \u0418\u0437\u0431\u0435\u0440\u0435\u0442\u0435 \u043A\u0440\u0430\u0439\u043D\u0430\u0442\u0430 \u0434\u0430\u0442\u0430.",
    required: "\u041C\u043E\u043B\u044F, \u0438\u0437\u0431\u0435\u0440\u0435\u0442\u0435 \u043E\u043F\u0446\u0438\u044F.",
    results: "\u041D\u0430\u043B\u0438\u0447\u043D\u0438 {value} \u0440\u0435\u0437\u0443\u043B\u0442\u0430\u0442\u0430",
    searchOptions: "\u0422\u044A\u0440\u0441\u0435\u043D\u0435 \u043D\u0430 \u043E\u043F\u0446\u0438\u0438",
    select: "\u0418\u0437\u0431\u0435\u0440\u0438",
    selectAll: "\u0418\u0437\u0431\u0435\u0440\u0438 \u0432\u0441\u0438\u0447\u043A\u0438",
    selectedCount: "\u0418\u0437\u0431\u0440\u0430\u043D\u0438 {value}",
    time: "\u0427\u0430\u0441",
    today: "\u0414\u043D\u0435\u0441",
    tooManyFiles: "\u0418\u0437\u0431\u0440\u0430\u043D\u0438 \u0441\u0430 \u0442\u0432\u044A\u0440\u0434\u0435 \u043C\u043D\u043E\u0433\u043E \u0444\u0430\u0439\u043B\u043E\u0432\u0435.",
    unavailable: "\u0422\u0430\u0437\u0438 \u0434\u0430\u0442\u0430 \u043D\u0435 \u0435 \u043D\u0430\u043B\u0438\u0447\u043D\u0430.",
    uploadCancelAction: "\u041E\u0442\u043A\u0430\u0436\u0438 \u043A\u0430\u0447\u0432\u0430\u043D\u0435\u0442\u043E",
    uploadCanceled: "\u041A\u0430\u0447\u0432\u0430\u043D\u0435\u0442\u043E \u0435 \u043E\u0442\u043A\u0430\u0437\u0430\u043D\u043E.",
    uploadConfigurationError: "\u0417\u0430\u044F\u0432\u043A\u0430\u0442\u0430 \u0437\u0430 \u043A\u0430\u0447\u0432\u0430\u043D\u0435 \u043D\u0435 \u0435 \u043A\u043E\u043D\u0444\u0438\u0433\u0443\u0440\u0438\u0440\u0430\u043D\u0430 \u043F\u0440\u0430\u0432\u0438\u043B\u043D\u043E.",
    uploadHttpError: "\u0421\u044A\u0440\u0432\u044A\u0440\u044A\u0442 \u043E\u0442\u043A\u0430\u0437\u0430 \u043A\u0430\u0447\u0432\u0430\u043D\u0435\u0442\u043E (\u0441\u0442\u0430\u0442\u0443\u0441 {value}).",
    uploadInvalidResultError: "\u0422\u0440\u0430\u043D\u0441\u043F\u043E\u0440\u0442\u044A\u0442 \u0437\u0430 \u043A\u0430\u0447\u0432\u0430\u043D\u0435 \u0432\u044A\u0440\u043D\u0430 \u043D\u0435\u0432\u0430\u043B\u0438\u0434\u0435\u043D \u0440\u0435\u0437\u0443\u043B\u0442\u0430\u0442.",
    uploadNetworkError: "\u041C\u0440\u0435\u0436\u043E\u0432\u0430\u0442\u0430 \u0432\u0440\u044A\u0437\u043A\u0430 \u0441\u0435 \u043F\u0440\u043E\u0432\u0430\u043B\u0438.",
    uploadPreparationError: "\u0424\u0430\u0439\u043B\u044A\u0442 \u043D\u0435 \u043C\u043E\u0436\u0430 \u0434\u0430 \u0431\u044A\u0434\u0435 \u043F\u043E\u0434\u0433\u043E\u0442\u0432\u0435\u043D \u0437\u0430 \u043A\u0430\u0447\u0432\u0430\u043D\u0435.",
    uploadStartAction: "\u0417\u0430\u043F\u043E\u0447\u043D\u0438 \u043A\u0430\u0447\u0432\u0430\u043D\u0435",
    uploadTimeoutError: "\u041A\u0430\u0447\u0432\u0430\u043D\u0435\u0442\u043E \u0438\u0437\u0442\u0435\u0447\u0435.",
    uploadCompleted: "\u041A\u0430\u0447\u0432\u0430\u043D\u0435\u0442\u043E \u0435 \u0437\u0430\u0432\u044A\u0440\u0448\u0435\u043D\u043E.",
    uploadEmpty: "\u041D\u044F\u043C\u0430 \u0444\u0430\u0439\u043B\u043E\u0432\u0435 \u0437\u0430 \u043A\u0430\u0447\u0432\u0430\u043D\u0435.",
    uploadFailed: "\u041A\u0430\u0447\u0432\u0430\u043D\u0435\u0442\u043E \u043D\u0435 \u0431\u0435 \u0443\u0441\u043F\u0435\u0448\u043D\u043E.",
    uploadPreparing: "\u041F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043A\u0430\u2026",
    uploadProgress: "\u041A\u0430\u0447\u0432\u0430\u043D\u0435\u2026",
    uploadQueued: "\u0412 \u043E\u043F\u0430\u0448\u043A\u0430",
    uploadRemove: "\u041F\u0440\u0435\u043C\u0430\u0445\u043D\u0438",
    uploadRetry: "\u041E\u043F\u0438\u0442\u0430\u0439 \u043E\u0442\u043D\u043E\u0432\u043E",
    uploadStart: "\u041A\u0430\u0447\u0432\u0430\u043D\u0435\u0442\u043E \u0437\u0430\u043F\u043E\u0447\u043D\u0430.",
    viewTitle: "\u041F\u0440\u043E\u043C\u0435\u043D\u0438 \u0438\u0437\u0433\u043B\u0435\u0434\u0430: {value}"
  })
});

// src/internal/pcs/labels.ts
var TEXT_KEYS = /* @__PURE__ */ new Set([...Object.keys(PCS_LABEL_DEFAULTS), ...PCS_OVERRIDABLE_CORE_KEYS]);
var PRESET_KEYS = new Set(Object.keys(PCS_LABEL_DEFAULTS.presets));
var textsOf = (source, allowed) => Object.fromEntries(
  Object.entries(source).filter(
    (entry) => allowed.has(entry[0]) && typeof entry[1] === "string" && entry[1].trim() !== ""
  )
);
function parse(input) {
  if (typeof input !== "string") {
    return input;
  }
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}
function sanitizePcsLabels(input) {
  const source = parse(input);
  if (!isPlainObject(source)) {
    return {};
  }
  const presets = isPlainObject(source.presets) ? textsOf(source.presets, PRESET_KEYS) : {};
  return { ...textsOf(source, TEXT_KEYS), ...Object.keys(presets).length > 0 ? { presets } : {} };
}
function mergePcsLabels(...layers) {
  const presets = Object.assign({}, ...layers.map((layer) => layer?.presets));
  return { ...Object.assign({}, ...layers), ...Object.keys(presets).length > 0 ? { presets } : {} };
}
var samePcsLabels = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var pcsLabelsConverter = {
  fromAttribute(value) {
    return sanitizePcsLabels(value);
  },
  toAttribute(value) {
    const clean = sanitizePcsLabels(value);
    return Object.keys(clean).length > 0 ? JSON.stringify(clean) : null;
  }
};

// src/utilities/pcs-localize.ts
var STORE_KEY = Symbol.for("peruncs.webawesome.localize");
var scope = globalThis;
var store = scope[STORE_KEY] ?? (scope[STORE_KEY] = {
  catalog: new Map(
    Object.entries(PCS_BUILTIN_TRANSLATIONS).map(([locale, patch]) => [locale, sanitizePcsLabels(patch)])
  ),
  defaultLabels: /* @__PURE__ */ new Map(),
  hosts: /* @__PURE__ */ new Set(),
  revision: 0
});
function normalizeLocale(locale) {
  const normalized = String(locale).trim().replace(/_/g, "-").toLowerCase();
  return /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/.test(normalized) ? normalized : null;
}
function changed(affects = () => true) {
  store.revision++;
  for (const host of store.hosts) {
    if (affects(host)) {
      host.requestUpdate();
    }
  }
}
function registerPcsTranslation(locale, labels) {
  const normalized = normalizeLocale(locale);
  const clean = sanitizePcsLabels(labels);
  if (!normalized) {
    console.warn(`registerPcsTranslation: ignoring invalid locale "${String(locale)}"`);
    return false;
  }
  if (Object.keys(clean).length === 0) {
    return false;
  }
  store.catalog.set(normalized, mergePcsLabels(store.catalog.get(normalized), clean));
  changed();
  return true;
}
function getPcsTranslation(locale) {
  const labels = store.catalog.get(normalizeLocale(locale) ?? "");
  return labels && mergePcsLabels(labels);
}
var getPcsDefaultLabels = (elementClass) => mergePcsLabels(store.defaultLabels.get(elementClass));
function setPcsDefaultLabels(elementClass, labels) {
  store.defaultLabels.set(elementClass, sanitizePcsLabels(labels));
  changed((host) => host.constructor === elementClass);
}
var PcsLocalizeController = class {
  constructor(host) {
    this.host = host;
    this.core = new LocalizeController(host);
    host.addController(this);
  }
  hostConnected() {
    if (!o) {
      store.hosts.add(this.host);
    }
  }
  hostDisconnected() {
    store.hosts.delete(this.host);
  }
  /** The active language: the closest `lang` attribute, or English. */
  lang() {
    return this.core.lang();
  }
  /** The active text direction. */
  dir() {
    return this.core.dir();
  }
  /** The label texts that replace Core's and the English ones: the element's own, its class's, then the language's. */
  labels() {
    const lang = this.lang();
    const { revision } = store;
    const own = this.host.labels;
    const { cache } = this;
    if (cache?.lang === lang && cache.revision === revision && cache.own === own) {
      return cache.labels;
    }
    const locale = normalizeLocale(lang) ?? "en";
    const labels = mergePcsLabels(
      store.catalog.get(locale.split("-")[0]),
      store.catalog.get(locale),
      store.defaultLabels.get(this.host.constructor),
      sanitizePcsLabels(own)
    );
    this.cache = { lang, revision, own, labels };
    return labels;
  }
  /** Returns a label text. `value` fills the `{value}` placeholder of texts that have one. */
  term(key, value) {
    const labels = this.labels();
    let text;
    if (key.startsWith("presets.")) {
      const preset = key.slice("presets.".length);
      text = labels.presets?.[preset] ?? PCS_LABEL_DEFAULTS.presets[preset];
    } else {
      const name = key;
      text = labels[name] ?? PCS_LABEL_DEFAULTS[name];
    }
    if (text === void 0) {
      return this.core.term(key, value);
    }
    return value === void 0 ? text : text.split("{value}").join(String(value));
  }
};

export {
  sanitizePcsLabels,
  samePcsLabels,
  pcsLabelsConverter,
  registerPcsTranslation,
  getPcsTranslation,
  getPcsDefaultLabels,
  setPcsDefaultLabels,
  PcsLocalizeController
};
