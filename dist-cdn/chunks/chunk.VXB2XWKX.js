/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  WaPcsUploadErrorEvent
} from "./chunk.OGMZAUMT.js";
import {
  WaPcsUploadProgressEvent
} from "./chunk.ECEPQZHW.js";
import {
  WaPcsUploadQueueChangeEvent
} from "./chunk.XD7NGRWU.js";
import {
  WaPcsUploadRetryEvent
} from "./chunk.GX2633CS.js";
import {
  WaPcsUploadStartEvent
} from "./chunk.646C2LF2.js";
import {
  WaPcsUploadCancelEvent
} from "./chunk.UUHL26GO.js";
import {
  WaPcsUploadCompleteEvent
} from "./chunk.KGSG3CPE.js";
import {
  PcsUploadError,
  isPcsAbortError,
  isPcsHttpStatus,
  isPcsUploadSuccessStatus,
  pcsAbortError,
  throwIfPcsAborted
} from "./chunk.LQTTZCWL.js";
import {
  pcs_file_upload_styles_default
} from "./chunk.3QY2RCOI.js";
import {
  WaPcsFileRejectEvent
} from "./chunk.GUCZV5SO.js";
import {
  isPreparedPart
} from "./chunk.W5RF573T.js";
import {
  rejectionTerms,
  validatePcsFiles
} from "./chunk.Y32FJWPO.js";
import {
  PcsLocalized
} from "./chunk.YOVAZ6FZ.js";
import {
  announce
} from "./chunk.YQNBAO2Z.js";
import {
  visually_hidden_styles_default
} from "./chunk.UK2M7WPO.js";
import {
  HasSlotController
} from "./chunk.RWNXKUCF.js";
import {
  o
} from "./chunk.3MSWQ3RG.js";
import {
  e,
  i,
  t
} from "./chunk.H23DVATU.js";
import {
  M,
  m,
  p,
  r,
  v
} from "./chunk.Y42TKHJ6.js";
import {
  WebAwesomeElement,
  e as e2,
  n,
  r as r2,
  t as t2
} from "./chunk.ETMMT5QJ.js";
import {
  E,
  T,
  x
} from "./chunk.BKE5EYM3.js";
import {
  __decorateClass
} from "./chunk.BDMHJI3Z.js";

// ../../node_modules/lit-html/directives/repeat.js
var u = (e3, s, t3) => {
  const r3 = /* @__PURE__ */ new Map();
  for (let l = s; l <= t3; l++) r3.set(e3[l], l);
  return r3;
};
var c = e(class extends i {
  constructor(e3) {
    if (super(e3), e3.type !== t.CHILD) throw Error("repeat() can only be used in text expressions");
  }
  dt(e3, s, t3) {
    let r3;
    void 0 === t3 ? t3 = s : void 0 !== s && (r3 = s);
    const l = [], o2 = [];
    let i2 = 0;
    for (const s2 of e3) l[i2] = r3 ? r3(s2, i2) : i2, o2[i2] = t3(s2, i2), i2++;
    return { values: o2, keys: l };
  }
  render(e3, s, t3) {
    return this.dt(e3, s, t3).values;
  }
  update(s, [t3, r3, c2]) {
    const d = p(s), { values: p2, keys: a } = this.dt(t3, r3, c2);
    if (!Array.isArray(d)) return this.ut = a, p2;
    const h = this.ut ?? (this.ut = []), v2 = [];
    let m2, y, x2 = 0, j = d.length - 1, k = 0, w = p2.length - 1;
    for (; x2 <= j && k <= w; ) if (null === d[x2]) x2++;
    else if (null === d[j]) j--;
    else if (h[x2] === a[k]) v2[k] = v(d[x2], p2[k]), x2++, k++;
    else if (h[j] === a[w]) v2[w] = v(d[j], p2[w]), j--, w--;
    else if (h[x2] === a[w]) v2[w] = v(d[x2], p2[w]), r(s, v2[w + 1], d[x2]), x2++, w--;
    else if (h[j] === a[k]) v2[k] = v(d[j], p2[k]), r(s, d[x2], d[j]), j--, k++;
    else if (void 0 === m2 && (m2 = u(a, k, w), y = u(h, x2, j)), m2.has(h[x2])) if (m2.has(h[j])) {
      const e3 = y.get(a[k]), t4 = void 0 !== e3 ? d[e3] : null;
      if (null === t4) {
        const e4 = r(s, d[x2]);
        v(e4, p2[k]), v2[k] = e4;
      } else v2[k] = v(t4, p2[k]), r(s, d[x2], t4), d[e3] = null;
      k++;
    } else M(d[j]), j--;
    else M(d[x2]), x2++;
    for (; k <= w; ) {
      const e3 = r(s, v2[w + 1]);
      v(e3, p2[k]), v2[k++] = e3;
    }
    for (; x2 <= j; ) {
      const e3 = d[x2++];
      null !== e3 && M(e3);
    }
    return this.ut = a, m(s, v2), T;
  }
});

// src/internal/pcs/upload-queue.ts
var nextItemId = 0;
var prepareUnchanged = async (file) => [{ name: "original", blob: file, filename: file.name }];
var release = (entry) => {
  entry.controller = void 0;
  entry.requested = false;
};
var isActive = (item) => item.status === "preparing" || item.status === "transferring";
var resetItem = ({ id, file, attempt }, status, next = attempt) => Object.freeze({ id, file, attempt: next, status, loaded: 0 });
function checkParts(parts) {
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new PcsUploadError("preparation", "Preparation returned no parts");
  }
  if (!parts.every(isPreparedPart)) {
    throw new PcsUploadError("preparation", "Preparation returned an invalid part");
  }
  return parts.slice();
}
function checkResult(result) {
  if (!isPcsHttpStatus(result?.status)) {
    throw new PcsUploadError("invalid-result", "Transport returned an invalid result");
  }
  if (!isPcsUploadSuccessStatus(result.status)) {
    throw new PcsUploadError("http", { status: result.status });
  }
  return { status: result.status, ...result.body !== void 0 ? { body: result.body } : {} };
}
var percentOf = (loaded, total) => total > 0 ? Math.min(99, Math.floor(loaded / total * 100)) : 0;
function itemProgress(item) {
  if (item.status === "completed") {
    return { percent: 100, indeterminate: false };
  }
  if (!isActive(item)) {
    return { percent: 0, indeterminate: false };
  }
  if (item.status === "preparing" || item.total === void 0) {
    return { percent: 0, indeterminate: true };
  }
  return { percent: percentOf(item.loaded, item.total), indeterminate: false };
}
function aggregateProgress(items) {
  const counted = items.filter((item) => item.status !== "failed" && item.status !== "canceled");
  const isDone = (item) => item.status === "completed";
  if (!counted.some((item) => isActive(item) || isDone(item))) {
    return null;
  }
  if (counted.every(isDone)) {
    return 100;
  }
  const loaded = counted.reduce((sum, item) => sum + item.loaded, 0);
  const total = counted.reduce((sum, item) => sum + (item.total ?? Math.max(item.file.size, item.loaded)), 0);
  return percentOf(loaded, total);
}
var UploadQueue = class {
  constructor(host) {
    this.host = host;
    this.entries = [];
  }
  /** Frozen snapshots of the items, in input order. */
  get items() {
    return this.snapshot ?? (this.snapshot = Object.freeze(this.entries.map((entry) => entry.item)));
  }
  /** Appends files and returns their IDs. Requested files start with the next `pump()`. */
  add(files, requested = false) {
    if (files.length === 0) {
      return [];
    }
    const added = files.map((file) => ({
      item: Object.freeze({ id: `pcs-upload-${++nextItemId}`, file, attempt: 1, status: "queued", loaded: 0 }),
      requested
    }));
    const items = added.map((entry) => entry.item);
    const ids = items.map((item) => item.id);
    this.entries = [...this.entries, ...added];
    this.commit();
    this.host.listed(items, []);
    return ids;
  }
  /** Starts the given queued item, or every queued item. */
  start(id) {
    for (const entry of this.select(id, (item) => item.status === "queued")) {
      entry.requested = true;
    }
    this.pump();
  }
  /** Cancels the given queued or active item, or every one. */
  cancel(id) {
    this.cancelEntries(this.select(id, (item) => item.status === "queued" || isActive(item)));
    this.pump();
  }
  /** Starts a new attempt for the given failed or canceled item, or for every one. */
  retry(id) {
    const targets = this.select(id, (item) => item.status === "failed" || item.status === "canceled");
    for (const entry of targets) {
      entry.item = resetItem(entry.item, "queued", entry.item.attempt + 1);
      entry.requested = true;
    }
    this.commitAndEmit("retry", targets);
    this.pump();
  }
  /** Drops the given item, or every item, and aborts its work without an event. */
  remove(id) {
    const targets = this.select(id);
    if (targets.length === 0) {
      return;
    }
    const removed = targets.map((entry) => entry.item);
    this.entries = id === void 0 ? [] : this.entries.filter((entry) => entry.item.id !== id);
    this.commit();
    this.abort(targets);
    this.host.listed([], removed);
    this.pump();
  }
  /**
   * Stops all work because the owner went away. Active items become canceled, because the server may already have
   * their bytes; only an explicit retry sends them again. Items that never started stay queued.
   */
  interrupt() {
    for (const entry of this.entries) {
      entry.requested = false;
    }
    this.cancelEntries(this.select(void 0, isActive));
  }
  /** Starts requested items while slots are free. */
  pump() {
    while (this.host.ready() && this.entries.filter((entry) => isActive(entry.item)).length < this.host.concurrency()) {
      const next = this.entries.find((entry) => entry.requested && entry.item.status === "queued");
      if (!next) {
        return;
      }
      void this.run(next);
    }
  }
  select(id, matches = () => true) {
    return this.entries.filter((entry) => (id === void 0 || entry.item.id === id) && matches(entry.item));
  }
  commit(onlyProgress = false) {
    this.snapshot = void 0;
    this.host.changed(onlyProgress);
  }
  commitAndEmit(type, targets, abort = false) {
    if (targets.length === 0) {
      return;
    }
    const events = targets.map((entry) => ({ type, item: entry.item }));
    this.commit(type === "progress");
    if (abort) {
      this.abort(targets);
    }
    events.forEach((event) => this.host.emit(event));
  }
  abort(targets) {
    const controllers = targets.map((entry) => entry.controller);
    targets.forEach(release);
    controllers.forEach((controller) => controller?.abort());
  }
  cancelEntries(targets) {
    for (const entry of targets) {
      entry.item = resetItem(entry.item, "canceled");
    }
    this.commitAndEmit("cancel", targets, true);
  }
  async run(entry) {
    const controller = new AbortController();
    const { signal } = controller;
    const { id, file, attempt } = entry.item;
    const isCurrent = () => entry.controller === controller;
    const update = (type, change) => {
      const { total, ...rest } = { ...entry.item, ...change };
      entry.item = Object.freeze({ ...rest, ...total !== void 0 ? { total } : {} });
      if (type) {
        this.commitAndEmit(type, [entry]);
      } else {
        this.commit();
      }
    };
    entry.controller = controller;
    entry.item = resetItem(entry.item, "preparing");
    try {
      const { prepare = prepareUnchanged, transport } = this.host.hooks();
      this.commitAndEmit("start", [entry]);
      if (!isCurrent()) {
        return;
      }
      const prepared = await prepare(file, { id, attempt, signal });
      if (!isCurrent()) {
        return;
      }
      const parts = checkParts(prepared);
      update(null, { status: "transferring", total: parts.reduce((sum, part) => sum + part.blob.size, 0) });
      const response = await transport(file, parts, {
        id,
        attempt,
        signal,
        progress: (loaded, total2) => {
          if (!isCurrent()) {
            return;
          }
          const known = typeof total2 === "number" && Number.isFinite(total2) && total2 >= 0;
          const bytes = Number.isFinite(loaded) ? Math.max(0, loaded) : 0;
          update("progress", known ? { loaded: Math.min(bytes, total2), total: total2 } : { loaded: bytes, total: void 0 });
        }
      });
      if (!isCurrent()) {
        return;
      }
      const result = checkResult(response);
      const total = entry.item.total ?? (entry.item.loaded || file.size);
      release(entry);
      update("complete", { status: "completed", result, loaded: total, total });
    } catch (error) {
      if (!isCurrent()) {
        return;
      }
      if (isPcsAbortError(error)) {
        this.cancelEntries([entry]);
      } else {
        release(entry);
        update("error", { status: "failed", error: error instanceof Error ? error : new Error(String(error)) });
      }
    }
    this.pump();
  }
};

// src/internal/pcs/xhr-upload.ts
function responseBody(xhr) {
  const text = xhr.responseText;
  if (xhr.getResponseHeader("content-type")?.toLowerCase().includes("json")) {
    try {
      return JSON.parse(text);
    } catch {
    }
  }
  return text || void 0;
}
function retryAfter(xhr) {
  const value = xhr.getResponseHeader("retry-after")?.trim() ?? "";
  if (/^\d+$/.test(value)) {
    return Number(value) * 1e3;
  }
  const date = Date.parse(value);
  return Number.isNaN(date) ? void 0 : Math.max(0, date - Date.now());
}
var failure = (code, cause) => new PcsUploadError(code, { message: cause instanceof Error ? cause.message : String(cause), cause });
function createPcsXhrTransport(options) {
  const { method = "POST", fieldName, idleTimeoutMs = 0 } = options;
  const action = options.action.trim();
  const fields = Object.entries(options.fields ?? {});
  const headers = Object.entries(options.headers ?? {});
  return async (file, parts, { signal, progress }) => {
    throwIfPcsAborted(signal);
    if (!action) {
      throw new PcsUploadError("configuration", "Missing upload action");
    }
    if (parts.length !== 1) {
      throw new PcsUploadError(
        "configuration",
        "The built-in upload transport requires exactly one prepared part; use a custom transport for multiple parts"
      );
    }
    const [{ blob, filename }] = parts;
    const xhr = new XMLHttpRequest();
    let body = blob;
    try {
      xhr.open(method, action);
      headers.forEach(([name, value]) => xhr.setRequestHeader(name, value));
      if (method === "PUT" && !headers.some(([name]) => name.toLowerCase() === "content-type")) {
        xhr.setRequestHeader("Content-Type", blob.type || "application/octet-stream");
      }
    } catch (error) {
      throw failure("configuration", error);
    }
    if (method === "POST") {
      body = new FormData();
      for (const [name, value] of fields) {
        body.append(name, value);
      }
      body.append(fieldName || "file", blob, filename || file.name);
    }
    return new Promise((resolve, reject) => {
      let idleTimer;
      let lastLoaded = -1;
      const stopIdleTimer = () => clearTimeout(idleTimer);
      const cleanUp = () => {
        stopIdleTimer();
        signal.removeEventListener("abort", abort);
        xhr.onload = xhr.onerror = xhr.onabort = xhr.ontimeout = null;
        xhr.upload.onload = xhr.upload.onprogress = null;
      };
      const fail = (error) => {
        cleanUp();
        reject(error);
      };
      const abort = () => {
        fail(pcsAbortError());
        xhr.abort();
      };
      const restartIdleTimer = () => {
        stopIdleTimer();
        if (idleTimeoutMs > 0 && Number.isFinite(idleTimeoutMs)) {
          idleTimer = setTimeout(() => {
            fail(new PcsUploadError("timeout"));
            xhr.abort();
          }, idleTimeoutMs);
        }
      };
      xhr.upload.onprogress = ({ loaded, total, lengthComputable }) => {
        if (loaded > lastLoaded) {
          lastLoaded = loaded;
          restartIdleTimer();
        }
        progress(loaded, lengthComputable ? total : void 0);
      };
      xhr.upload.onload = stopIdleTimer;
      xhr.onerror = () => fail(new PcsUploadError("network"));
      xhr.ontimeout = () => fail(new PcsUploadError("timeout"));
      xhr.onabort = () => fail(pcsAbortError());
      xhr.onload = () => {
        const { status } = xhr;
        if (isPcsUploadSuccessStatus(status)) {
          const response = responseBody(xhr);
          cleanUp();
          resolve({ status, ...response !== void 0 ? { body: response } : {} });
        } else {
          fail(new PcsUploadError("http", { status, retryAfterMs: retryAfter(xhr) }));
        }
      };
      signal.addEventListener("abort", abort);
      restartIdleTimer();
      try {
        xhr.send(body);
      } catch (error) {
        fail(failure("network", error));
      }
    });
  };
}

// src/components/pcs-file-upload/pcs-file-upload.ts
var STATUS_TERMS = {
  queued: "uploadQueued",
  preparing: "uploadPreparing",
  transferring: "uploadProgress",
  completed: "uploadCompleted",
  failed: "uploadFailed",
  canceled: "uploadCanceled"
};
var ERROR_TERMS = {
  configuration: "uploadConfigurationError",
  preparation: "uploadPreparationError",
  "invalid-result": "uploadInvalidResultError",
  http: "uploadHttpError",
  network: "uploadNetworkError",
  timeout: "uploadTimeoutError"
};
var ACTION_TERMS = {
  start: "uploadStartAction",
  retry: "uploadRetry",
  cancel: "uploadCancelAction",
  remove: "uploadRemove"
};
var WaPcsFileUpload = class extends PcsLocalized(WebAwesomeElement) {
  constructor() {
    super(...arguments);
    this.hasSlotController = new HasSlotController(this, "label", "hint", "dropzone");
    this.action = "";
    this.method = "POST";
    this.fieldName = "file";
    this.auto = false;
    this.concurrency = 2;
    this.idleTimeout = 0;
    this.label = "";
    this.hint = "";
    this.size = "m";
    this.accept = "";
    this.multiple = false;
    this.disabled = false;
    this.withLabel = false;
    this.withHint = false;
    this.withDropzone = false;
    this.fields = {};
    this.headers = {};
    this.rejected = [];
    this.progressFrame = 0;
    this.queue = new UploadQueue({
      ready: () => this.isConnected,
      concurrency: () => Number.isInteger(this.concurrency) && this.concurrency > 0 ? this.concurrency : 2,
      hooks: () => ({
        prepare: this.prepare,
        transport: this.transport ?? createPcsXhrTransport({
          action: this.action,
          method: this.method,
          fieldName: this.fieldName,
          fields: this.fields,
          headers: this.headers,
          idleTimeoutMs: this.idleTimeout
        })
      }),
      changed: (onlyProgress) => onlyProgress ? this.renderInNextFrame() : this.requestUpdate(),
      listed: (added, removed) => this.dispatchEvent(new WaPcsUploadQueueChangeEvent({ added, removed })),
      emit: (event) => this.handleQueueEvent(event)
    });
    this.handleFocusIn = (event) => {
      const button = event.target;
      const row = button.closest(".item");
      if (row) {
        this.focusedAction = {
          button,
          itemId: row.dataset.id,
          row: [...this.shadowRoot.querySelectorAll(".item")].indexOf(row),
          index: [...row.querySelectorAll("wa-button")].indexOf(button)
        };
      }
    };
  }
  /** Immutable snapshots of the queued items, in input order. */
  get items() {
    return this.queue.items;
  }
  connectedCallback() {
    super.connectedCallback();
    if (this.auto) {
      this.queue.start();
    } else {
      this.queue.pump();
    }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    queueMicrotask(() => {
      if (!this.isConnected) {
        this.queue.interrupt();
      }
    });
  }
  updated(changedProperties) {
    super.updated(changedProperties);
    this.keepActionFocus();
    if (changedProperties.has("concurrency")) {
      queueMicrotask(() => this.queue.pump());
    }
  }
  /**
   * Validates and queues files, returning the IDs of accepted items. Rejected files emit one
   * `wa-pcs-file-reject` event. With `auto`, accepted items start immediately.
   */
  add(files) {
    if (!files.length) {
      return [];
    }
    const { accepted, rejected } = validatePcsFiles(files, {
      accept: this.accept,
      maxFiles: this.maxFiles,
      maxFileSize: this.maxFileSize,
      multiple: this.multiple,
      capacity: this.maxFiles && this.maxFiles > 0 ? this.maxFiles - this.items.length : void 0
    });
    this.rejected = rejected;
    const message = this.rejectionMessage();
    const ids = this.queue.add(accepted, this.auto);
    if (rejected.length) {
      announce(message);
      this.dispatchEvent(new WaPcsFileRejectEvent({ rejected: [...rejected] }));
    }
    this.queue.pump();
    return ids;
  }
  /** Starts one queued item, or every queued item when `id` is omitted. */
  start(id) {
    this.queue.start(id);
  }
  /** Cancels one queued or active item, or every eligible item when `id` is omitted. */
  cancel(id) {
    this.queue.cancel(id);
  }
  /** Starts a new attempt for one failed or canceled item, or for every one when `id` is omitted. */
  retry(id) {
    this.queue.retry(id);
  }
  /** Removes one queue item by ID, aborting active work. Unknown IDs are a no-op. */
  removeItem(id) {
    this.queue.remove(String(id));
  }
  /** Removes every queue item, aborting active work and clearing selection feedback. */
  clearQueue() {
    this.rejected = [];
    this.queue.remove();
  }
  /** A transport can report progress far more often than the screen can show it. */
  renderInNextFrame() {
    this.progressFrame || (this.progressFrame = requestAnimationFrame(() => {
      this.progressFrame = 0;
      this.requestUpdate();
    }));
  }
  handleQueueEvent({ type, item }) {
    const { id, attempt, file, loaded, total } = item;
    const detail = { id, attempt, file };
    const say = (term) => announce(`${file.name}: ${this.localize.term(term)}`);
    switch (type) {
      case "start":
        say("uploadStart");
        this.dispatchEvent(new WaPcsUploadStartEvent({ ...detail }));
        break;
      case "progress":
        this.dispatchEvent(
          new WaPcsUploadProgressEvent({ ...detail, loaded, ...total === void 0 ? {} : { total } })
        );
        break;
      case "complete":
        say("uploadCompleted");
        this.dispatchEvent(new WaPcsUploadCompleteEvent({ ...detail, result: item.result }));
        break;
      case "error":
        say("uploadFailed");
        this.dispatchEvent(new WaPcsUploadErrorEvent({ ...detail, error: item.error }));
        break;
      case "cancel":
        say("uploadCanceled");
        this.dispatchEvent(new WaPcsUploadCancelEvent({ ...detail }));
        break;
      case "retry":
        this.dispatchEvent(new WaPcsUploadRetryEvent({ ...detail }));
        break;
    }
  }
  rejectionMessage() {
    if (!this.rejected.length) {
      return "";
    }
    const details = this.rejected.map(
      (rejection) => `${rejection.file.name}: ${this.localize.term(rejectionTerms([rejection])[0])}`
    );
    return [this.localize.term("filesRejected"), ...details].join(" ");
  }
  /** Moves focus to the closest remaining action, or to the file input, when the focused action disappeared. */
  async keepActionFocus() {
    const { focusedAction: last } = this;
    if (!last || last.button.isConnected) {
      if (this.shadowRoot.activeElement !== last?.button) {
        this.focusedAction = void 0;
      }
      return;
    }
    this.focusedAction = void 0;
    const rows = [...this.shadowRoot.querySelectorAll(".item")];
    const sameRow = rows.find((row) => row.dataset.id === last.itemId);
    const buttons = (sameRow ?? rows[Math.min(last.row, rows.length - 1)])?.querySelectorAll("wa-button") ?? [];
    const target = buttons[sameRow ? Math.min(last.index, buttons.length - 1) : 0] ?? this.picker;
    await target.updateComplete;
    if (!this.shadowRoot.activeElement && [document.body, this, null].includes(document.activeElement)) {
      target.focus({ preventScroll: true });
    }
  }
  errorText({ error }) {
    if (error instanceof PcsUploadError) {
      return this.localize.term(ERROR_TERMS[error.code], error.status ?? "");
    }
    return error?.message || this.localize.term("uploadFailed");
  }
  renderAction({ id, file }, action) {
    const run = { start: this.start, retry: this.retry, cancel: this.cancel, remove: this.removeItem }[action];
    return x`
      <wa-button
        appearance="outlined"
        size=${this.size}
        data-action=${action}
        ?disabled=${this.disabled}
        @click=${() => run.call(this, id)}
      >
        ${this.localize.term(ACTION_TERMS[action])}
        <span class="wa-visually-hidden">${file.name}</span>
      </wa-button>
    `;
  }
  renderItem(item) {
    const { id, status, file } = item;
    const { percent, indeterminate } = itemProgress(item);
    const statusText = this.localize.term(STATUS_TERMS[status]);
    const errorId = status === "failed" ? `error-${id}` : void 0;
    return x`
      <div
        part="item"
        class="item"
        data-id=${id}
        data-status=${status}
        role="group"
        aria-label=${file.name}
        aria-describedby=${o(errorId)}
      >
        <div class="item-header">
          <span class="filename">${file.name}</span>
          <span class="status"
            >${status === "transferring" && !indeterminate ? `${statusText} ${percent}%` : statusText}</span
          >
        </div>

        <wa-progress-bar
          part="progress"
          label=${`${this.localize.term("uploadProgress")} ${file.name}`}
          value=${percent}
          ?indeterminate=${indeterminate}
        ></wa-progress-bar>

        ${errorId ? x`<div part="error" class="error" id=${errorId}>${this.errorText(item)}</div>` : E}

        <div part="actions" class="actions">
          ${status === "queued" ? this.renderAction(item, "start") : E}
          ${status === "failed" || status === "canceled" ? this.renderAction(item, "retry") : E}
          ${status === "preparing" || status === "transferring" ? this.renderAction(item, "cancel") : E}
          ${this.renderAction(item, "remove")}
        </div>
      </div>
    `;
  }
  renderTotal() {
    const total = aggregateProgress(this.items);
    return total !== null ? x`
          <div class="total">
            <wa-progress-bar
              part="total"
              label=${this.localize.term("uploadProgress")}
              value=${total}
            ></wa-progress-bar>
            <span>${total}%</span>
          </div>
        ` : E;
  }
  render() {
    const { items } = this;
    const rejectionMessage = this.rejectionMessage();
    const hasLabel = this.hasSlotController.test("label", "withLabel");
    const hasHint = this.hasSlotController.test("hint", "withHint");
    const hasDropzone = this.hasSlotController.test("dropzone", "withDropzone");
    return x`
      <wa-pcs-file-input
        part="picker"
        lang=${o(this.lang || void 0)}
        dir=${o(this.dir || void 0)}
        size=${this.size}
        label=${this.label}
        hint=${this.hint}
        accept=${this.accept}
        ?with-label=${hasLabel}
        ?with-hint=${hasHint}
        ?multiple=${this.multiple}
        ?disabled=${this.disabled}
        .labels=${this.labels}
        .selectionHandler=${(files) => this.add(files)}
      >
        ${hasLabel ? x`<slot name="label" slot="label"></slot>` : E}
        ${hasHint ? x`<slot name="hint" slot="hint"></slot>` : E}
        ${hasDropzone ? x`<slot name="dropzone" slot="dropzone"></slot>` : E}
      </wa-pcs-file-input>

      ${rejectionMessage ? x`<div part="selection-error" class="error">${rejectionMessage}</div>` : E}

      <div part="queue" class="queue" @focusin=${this.handleFocusIn}>
        ${items.length ? x`
              ${this.renderTotal()}
              ${c(
      items,
      (item) => item.id,
      (item) => this.renderItem(item)
    )}
            ` : x`<slot name="empty"><p class="empty">${this.localize.term("uploadEmpty")}</p></slot>`}
      </div>
    `;
  }
};
WaPcsFileUpload.css = [visually_hidden_styles_default, pcs_file_upload_styles_default];
__decorateClass([
  e2("wa-pcs-file-input")
], WaPcsFileUpload.prototype, "picker", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsFileUpload.prototype, "action", 2);
__decorateClass([
  n({
    reflect: true,
    converter: {
      fromAttribute: (value) => value && value.toUpperCase() === "PUT" ? "PUT" : "POST",
      toAttribute: (value) => value
    }
  })
], WaPcsFileUpload.prototype, "method", 2);
__decorateClass([
  n({ attribute: "field-name", reflect: true })
], WaPcsFileUpload.prototype, "fieldName", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsFileUpload.prototype, "auto", 2);
__decorateClass([
  n({ type: Number })
], WaPcsFileUpload.prototype, "concurrency", 2);
__decorateClass([
  n({ attribute: "idle-timeout", type: Number })
], WaPcsFileUpload.prototype, "idleTimeout", 2);
__decorateClass([
  n()
], WaPcsFileUpload.prototype, "label", 2);
__decorateClass([
  n()
], WaPcsFileUpload.prototype, "hint", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsFileUpload.prototype, "size", 2);
__decorateClass([
  n()
], WaPcsFileUpload.prototype, "accept", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsFileUpload.prototype, "multiple", 2);
__decorateClass([
  n({ attribute: "max-files", type: Number })
], WaPcsFileUpload.prototype, "maxFiles", 2);
__decorateClass([
  n({ attribute: "max-file-size", type: Number })
], WaPcsFileUpload.prototype, "maxFileSize", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsFileUpload.prototype, "disabled", 2);
__decorateClass([
  n({ attribute: "with-label", type: Boolean })
], WaPcsFileUpload.prototype, "withLabel", 2);
__decorateClass([
  n({ attribute: "with-hint", type: Boolean })
], WaPcsFileUpload.prototype, "withHint", 2);
__decorateClass([
  n({ attribute: "with-dropzone", type: Boolean })
], WaPcsFileUpload.prototype, "withDropzone", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsFileUpload.prototype, "fields", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsFileUpload.prototype, "headers", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsFileUpload.prototype, "prepare", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsFileUpload.prototype, "transport", 2);
__decorateClass([
  r2()
], WaPcsFileUpload.prototype, "rejected", 2);
WaPcsFileUpload = __decorateClass([
  t2("wa-pcs-file-upload")
], WaPcsFileUpload);

export {
  WaPcsFileUpload
};
/*! Bundled license information:

lit-html/directives/repeat.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)
*/
