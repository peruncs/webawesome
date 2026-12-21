/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  WaSortChangeEvent
} from "./chunk.5UEL6M4K.js";
import {
  WaPcsGridSelectionChangeEvent
} from "./chunk.SF67ZWKZ.js";
import {
  pcs_data_grid_styles_default
} from "./chunk.JGRPBPHW.js";
import {
  PcsLocalized
} from "./chunk.YOVAZ6FZ.js";
import {
  announce
} from "./chunk.YQNBAO2Z.js";
import {
  WebAwesomeElement,
  n,
  t
} from "./chunk.ETMMT5QJ.js";
import {
  o
} from "./chunk.TLFIX76K.js";
import {
  x
} from "./chunk.BKE5EYM3.js";
import {
  __decorateClass
} from "./chunk.BDMHJI3Z.js";

// src/internal/pcs/adopted-styles.ts
var AdoptedStyles = class {
  constructor(cssText) {
    this.cssText = cssText;
    this.roots = /* @__PURE__ */ new Map();
  }
  /** Adds the sheet to the root that owns `element` and returns a function that releases it. */
  acquire(element) {
    const root = element.getRootNode();
    if (!("adoptedStyleSheets" in root)) {
      return () => {
      };
    }
    let entry = this.roots.get(root);
    if (!entry) {
      const Sheet = element.ownerDocument.defaultView?.CSSStyleSheet ?? CSSStyleSheet;
      entry = { sheet: new Sheet(), count: 0 };
      entry.sheet.replaceSync(this.cssText);
      this.roots.set(root, entry);
    }
    const { sheet } = entry;
    entry.count += 1;
    if (!root.adoptedStyleSheets.includes(sheet)) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    }
    let released = false;
    return () => {
      if (released) {
        return;
      }
      released = true;
      entry.count -= 1;
      if (entry.count === 0) {
        this.roots.delete(root);
        root.adoptedStyleSheets = root.adoptedStyleSheets.filter((candidate) => candidate !== sheet);
      }
    };
  }
};

// src/internal/pcs/grid-dom.ts
var GENERATED = "data-grid-generated";
var childMatching = (parent, name) => Array.from(parent?.children ?? []).find((child) => child.localName === name) ?? null;
function readGrid(host, selectable) {
  const table = childMatching(host, "table");
  if (!table) {
    return null;
  }
  const selector = (row) => selectable ? childMatching(row?.cells[0], "wa-checkbox") : null;
  const headerRow = Array.from(table.tHead?.rows ?? []).pop();
  const bodyRows = Array.from(table.tBodies).flatMap((body) => Array.from(body.rows));
  return {
    table,
    headerCells: Array.from(headerRow?.cells ?? []),
    bodyRows,
    records: bodyRows.filter((row) => row.dataset.rowId).map((row) => ({ id: row.dataset.rowId, row, checkbox: selector(row) })),
    selectAll: selector(headerRow)
  };
}
function nearestHeading(host) {
  for (let node = host; node && node !== document.body; node = node.parentElement) {
    for (let previous = node.previousElementSibling; previous; previous = previous.previousElementSibling) {
      const heading = /^H[1-6]$/.test(previous.tagName) ? previous : previous.querySelector("h1, h2, h3, h4, h5, h6");
      if (heading?.textContent?.trim()) {
        return heading.textContent;
      }
    }
  }
  return "";
}

// src/internal/pcs/grid-busy.ts
var INERT = "data-grid-inert";
var owners = /* @__PURE__ */ new WeakMap();
var rowIdOf = (control) => control.closest("[data-row-id]")?.dataset.rowId;
var belongsTo = (host, control) => control.closest(host.localName) === host;
var STABLE_ATTRIBUTES = ["id", "name", "data-action", "data-value"];
function keyOf(control) {
  const stable = STABLE_ATTRIBUTES.map((name) => control.getAttribute(name) ?? "");
  const label = stable.some(Boolean) ? "" : control.getAttribute("aria-label") ?? control.textContent?.trim() ?? "";
  return [control.localName, ...stable, label].join("\n");
}
function deepest(control) {
  const inner = control.shadowRoot?.activeElement;
  return inner ? deepest(inner) : control;
}
var GridBusyLock = class {
  constructor() {
    this.held = null;
    this.table = null;
    /** The parts that this lock made inert. They may have left the grid since, so a query could not find them. */
    this.locked = /* @__PURE__ */ new Set();
  }
  /**
   * Shows on the table whether the grid is busy, and locks exactly these parts while it is. Everything else in the grid
   * that has the mark of a lock is released, such as parts that came with a table, or a copy of one, from another grid.
   */
  update(host, table, parts, busy) {
    if (table !== this.table) {
      this.leaveTable();
    }
    this.table = table;
    owners.set(table, this);
    table.setAttribute("aria-busy", String(busy));
    for (const part of host.querySelectorAll(`[${INERT}]`)) {
      if (part.closest(host.localName) === host) {
        this.own(part);
      }
    }
    if (busy) {
      this.lock(host, parts);
      return;
    }
    this.unlock();
    this.restoreFocus(host);
  }
  /** Releases everything, because the grid or its table went away. Focus is not given back. */
  leave() {
    this.leaveTable();
    this.unlock();
    this.held = null;
  }
  leaveTable() {
    if (this.table && owners.get(this.table) === this) {
      this.table.removeAttribute("aria-busy");
      owners.delete(this.table);
    }
    this.table = null;
  }
  own(part) {
    owners.set(part, this);
    this.locked.add(part);
  }
  lock(host, parts) {
    this.unlock((part) => !parts.includes(part));
    for (const part of parts) {
      if (part.inert) {
        continue;
      }
      const root = part.getRootNode();
      const active = root.activeElement;
      if (active && part.contains(active)) {
        this.held = belongsTo(host, active) ? { control: active, rowId: rowIdOf(active), inRow: active.closest("tbody") !== null, key: keyOf(active) } : null;
        deepest(active).blur();
      }
      part.inert = true;
      part.setAttribute(INERT, "");
      this.own(part);
    }
  }
  unlock(applies = () => true) {
    for (const part of [...this.locked].filter(applies)) {
      this.locked.delete(part);
      if (owners.get(part) === this) {
        part.inert = false;
        part.removeAttribute(INERT);
        owners.delete(part);
      }
    }
  }
  restoreFocus(host) {
    const held = this.held;
    this.held = null;
    const active = host.ownerDocument.activeElement;
    const parked = !active || active === host.ownerDocument.body || active === host.ownerDocument.documentElement;
    if (held && parked) {
      this.findControl(host, held)?.focus({ preventScroll: true });
    }
  }
  findControl(host, { control, rowId, inRow, key }) {
    if (inRow && rowId === void 0) {
      return null;
    }
    if (host.contains(control)) {
      return belongsTo(host, control) && rowIdOf(control) === rowId && keyOf(control) === key ? control : null;
    }
    if (rowId === void 0) {
      return null;
    }
    const row = readGrid(host, false)?.records.find((record) => record.id === rowId)?.row;
    const matches = Array.from(row?.querySelectorAll(control.localName) ?? []).filter(
      (candidate) => belongsTo(host, candidate) && keyOf(candidate) === key
    );
    return matches.length === 1 ? matches[0] : null;
  }
};

// src/internal/pcs/grid-logic.ts
var CARDS_BELOW = 480;
function chooseLayout({ containerWidth, tableWidth, cardsBelow = CARDS_BELOW }) {
  return containerWidth < cardsBelow || tableWidth > containerWidth + 1 ? "cards" : "table";
}
function columnLabels(headerTexts, fallback) {
  return headerTexts.map((text) => (text ?? "").trim() || fallback);
}
function accessibleName({ explicit = "", caption = "", heading = "" }) {
  const candidates = [explicit, caption, heading].map((text) => text.trim());
  for (const candidate of candidates) {
    if (candidate) {
      return candidate;
    }
  }
  return "";
}
function selectionState(checked, total) {
  return {
    all: total > 0 && checked === total,
    none: checked === 0,
    indeterminate: checked > 0 && checked < total,
    count: checked
  };
}
function nextSortIntent(id, active) {
  return { id, desc: active !== null && active.id === id && active.desc === false };
}

// src/internal/pcs/grid-selection.ts
function flag(element, name) {
  const value = element[name];
  return typeof value === "boolean" ? value : element.hasAttribute(name);
}
function setFlag(element, name, value) {
  if (flag(element, name) === value) {
    return;
  }
  if (name in element) {
    element[name] = value;
  } else {
    element.toggleAttribute(name, value);
  }
}
var isChecked = (checkbox) => flag(checkbox, "checked");
var selectableRecords = ({ records }) => records.filter(({ checkbox }) => checkbox !== null && !flag(checkbox, "disabled"));
function readSelection(grid) {
  const available = selectableRecords(grid);
  const checked = available.filter(({ checkbox }) => isChecked(checkbox));
  return {
    ...selectionState(checked.length, available.length),
    ids: checked.map((record) => record.id),
    rows: new Set(checked.map((record) => record.row)),
    available: available.length > 0
  };
}
function writeSelection(grid, selected) {
  for (const { id, checkbox } of selectableRecords(grid)) {
    setFlag(checkbox, "checked", selected(id));
    setFlag(checkbox, "indeterminate", false);
  }
}
function toggleCell(grid, cell) {
  const record = selectableRecords(grid).find(({ checkbox }) => checkbox.parentElement === cell);
  if (!record) {
    return false;
  }
  setFlag(record.checkbox, "checked", !isChecked(record.checkbox));
  return true;
}
function ensureControls(host, { table }) {
  const { ownerDocument: page } = host;
  let bar = host.querySelector(`:scope > [${GENERATED}="select-bar"]`);
  if (!bar) {
    bar = page.createElement("div");
    bar.setAttribute(GENERATED, "select-bar");
  }
  if (bar.childElementCount !== 2) {
    bar.replaceChildren(page.createElement("wa-checkbox"), page.createElement("span"));
  }
  if (table.previousElementSibling !== bar) {
    table.before(bar);
  }
  return { bar, barCheckbox: bar.children[0], count: bar.children[1] };
}
function removeControls(host) {
  host.querySelectorAll(`:scope > [${GENERATED}]`).forEach((element) => element.remove());
}
function setText(element, text) {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}
function applyRowState({ bodyRows }, selection) {
  for (const row of bodyRows) {
    row.toggleAttribute("data-selected", selection.rows.has(row));
  }
}
function applyControls({ selectAll, records }, selection, { bar, barCheckbox, count }, labels) {
  bar.hidden = !selection.available;
  setText(barCheckbox, labels.selectAll);
  setText(count, labels.count);
  for (const checkbox of selectAll ? [selectAll, barCheckbox] : [barCheckbox]) {
    setFlag(checkbox, "checked", selection.all);
    setFlag(checkbox, "indeterminate", selection.indeterminate);
  }
  if (selectAll) {
    selectAll.hidden = !selection.available;
    selectAll.parentElement.hidden = records.length === 0;
  }
}

// src/internal/pcs/grid-semantics.ts
function setGenerated(element, name, marker, value) {
  const current = element.getAttribute(name);
  if (current !== null && current !== element.getAttribute(marker)) {
    element.removeAttribute(marker);
  } else if (value === null) {
    element.removeAttribute(name);
    element.removeAttribute(marker);
  } else if (current !== value) {
    element.setAttribute(name, value);
    element.setAttribute(marker, value);
  }
}
function setDefault(element, name, value) {
  if (!element.hasAttribute(name)) {
    element.setAttribute(name, value);
  }
}
function applyRoles({ table }) {
  setDefault(table, "role", "table");
  for (const section of [table.tHead, ...Array.from(table.tBodies), table.tFoot]) {
    if (section) {
      setDefault(section, "role", "rowgroup");
    }
  }
  for (const row of Array.from(table.rows)) {
    setDefault(row, "role", "row");
    const inHead = row.parentElement === table.tHead;
    for (const cell of Array.from(row.cells)) {
      if (cell.localName === "th") {
        setDefault(cell, "role", inHead ? "columnheader" : "rowheader");
        setDefault(cell, "scope", inHead ? "col" : "row");
      } else {
        setDefault(cell, "role", "cell");
      }
    }
  }
}
function applyName({ table }, heading) {
  if (table.getAttribute("aria-label")?.trim() === "") {
    table.removeAttribute("aria-label");
  }
  const name = table.getAttribute("aria-labelledby")?.trim() ? "" : accessibleName({ caption: table.caption?.textContent ?? "", heading: heading() });
  setGenerated(table, "aria-label", "data-name-auto", name || null);
}
function applyCardLabels({ headerCells, bodyRows, selectAll }, selectLabel) {
  const texts = columnLabels(
    headerCells.map(
      (cell) => selectAll?.parentElement === cell ? "" : cell.getAttribute("aria-label") ?? cell.textContent
    ),
    selectLabel
  );
  for (const row of bodyRows) {
    const cells = Array.from(row.cells);
    const isLabeled = cells.length === texts.length;
    cells.forEach(
      (cell, index) => setGenerated(cell, "data-label", "data-label-auto", isLabeled ? texts[index] : null)
    );
  }
}
function applySemantics(grid, options) {
  applyRoles(grid);
  applyName(grid, options.heading);
  applyCardLabels(grid, options.selectLabel);
}

// src/components/pcs-data-grid/pcs-data-grid.ts
var gridStyles = new AdoptedStyles(pcs_data_grid_styles_default.cssText);
var OBSERVED_ATTRIBUTES = [
  "role",
  "scope",
  "data-label",
  "data-row-id",
  "data-selected",
  "data-grid-actions",
  "aria-label",
  "aria-labelledby",
  "checked",
  "disabled"
];
var WaPcsDataGrid = class extends PcsLocalized(WebAwesomeElement) {
  constructor() {
    super(...arguments);
    this.size = "m";
    this.density = "";
    this.selectable = false;
    this.zebra = false;
    this.busy = false;
    this._layout = "table";
    this.busyLock = new GridBusyLock();
    this.grid = null;
    this.controls = null;
    this.listeners = null;
    this.mutationObserver = null;
    this.resizeObserver = null;
    this.releaseStyles = null;
    this.layoutFrame = 0;
    this.labelSnapshot = "";
    this.handleChange = (event) => {
      const target = event.target;
      const grid = this.currentGrid();
      if (!grid) {
        return;
      }
      if (target === grid.selectAll || target === this.controls?.barCheckbox) {
        const all = readSelection(grid).all;
        writeSelection(grid, () => !all);
        this.applySelection(grid, true);
      } else if (grid.records.some((record) => record.checkbox === target)) {
        this.applySelection(grid, true);
      }
    };
    this.handleClick = (event) => {
      const grid = this.currentGrid();
      const target = event.target;
      if (!grid) {
        return;
      }
      const header = target.closest("button, wa-button")?.closest("th");
      if (header && grid.headerCells.includes(header) && header.hasAttribute("aria-sort") && header.dataset.col) {
        const id = header.dataset.col;
        const direction = header.getAttribute("aria-sort");
        const active = direction === "ascending" || direction === "descending" ? { id, desc: direction === "descending" } : null;
        this.dispatchEvent(new WaSortChangeEvent({ sort: [nextSortIntent(id, active)] }));
      } else if (toggleCell(grid, target)) {
        this.applySelection(grid, true);
      }
    };
    this.handleFormReset = () => {
      setTimeout(() => {
        const grid = this.isConnected ? this.currentGrid() : null;
        if (grid) {
          this.applySelection(grid);
        }
      });
    };
  }
  /** The measured layout: `table` or `cards`. */
  get layout() {
    return this._layout;
  }
  /**
   * IDs of the selected rows in DOM order. Assign an array to change the selection without emitting events; unknown IDs
   * and disabled rows are ignored. Prefer this over writing to the checkboxes.
   */
  get selectedIds() {
    const grid = this.currentGrid();
    return grid ? readSelection(grid).ids : [];
  }
  set selectedIds(ids) {
    const grid = this.currentGrid();
    if (grid) {
      const wanted = new Set(Array.from(ids ?? [], String));
      writeSelection(grid, (id) => wanted.has(id));
      this.applySelection(grid);
    }
  }
  /** Clears every row selection without emitting events. */
  clearSelection() {
    this.selectedIds = [];
  }
  connectedCallback() {
    super.connectedCallback();
    if (o) {
      return;
    }
    this.releaseStyles = gridStyles.acquire(this);
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    this.addEventListener("change", this.handleChange, { signal });
    this.addEventListener("click", this.handleClick, { signal });
    this.getRootNode().addEventListener("reset", this.handleFormReset, { signal });
    this.mutationObserver = new MutationObserver(() => this.refresh());
    this.resizeObserver = new ResizeObserver(() => this.scheduleLayout());
    this.resizeObserver.observe(this);
    this.refresh();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.listeners?.abort();
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
    this.resizeObserver?.disconnect();
    cancelAnimationFrame(this.layoutFrame);
    this.layoutFrame = 0;
    this.releaseStyles?.();
    this.busyLock.leave();
  }
  updated(changedProperties) {
    super.updated(changedProperties);
    const labels = `${this.localize.lang()}|${JSON.stringify(this.localize.labels())}`;
    if (labels !== this.labelSnapshot || changedProperties.has("selectable")) {
      this.labelSnapshot = labels;
      this.refresh();
    } else if (changedProperties.has("busy") && this.grid) {
      this.write(() => this.applyBusy(this.grid));
    }
  }
  /**
   * Reads the table again and reconciles roles, labels, selection and layout. The grid does this by itself when markup
   * changes. Call it after writing a checkbox's `checked` or `disabled` property, which changes no markup.
   */
  refresh() {
    if (o || !this.isConnected) {
      return;
    }
    this.mutationObserver?.disconnect();
    const grid = readGrid(this, this.selectable);
    this.grid = grid;
    if (grid) {
      applySemantics(grid, { selectLabel: this.localize.term("select"), heading: () => nearestHeading(this) });
    }
    if (grid && this.selectable) {
      this.controls = ensureControls(this, grid);
    } else {
      this.controls = null;
      removeControls(this);
    }
    if (grid) {
      this.applySelection(grid);
      this.applyBusy(grid);
      this.applyLayout(grid);
    } else {
      this.busyLock.leave();
      this.customStates.set("has-selection", false);
      this.setLayout("table");
    }
    this.mutationObserver?.observe(this, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: OBSERVED_ATTRIBUTES
    });
  }
  /** Writes to the light DOM without reacting to it, but never loses a change that someone else made before. */
  write(change) {
    const pending = this.mutationObserver?.takeRecords().length;
    change();
    this.mutationObserver?.takeRecords();
    if (pending) {
      this.refresh();
    }
  }
  /** The grid as it is now, also when the markup changed in this task and the observer has not run yet. */
  currentGrid() {
    if (o) {
      return null;
    }
    if (!this.isConnected) {
      return readGrid(this, this.selectable);
    }
    if (this.mutationObserver?.takeRecords().length) {
      this.refresh();
    }
    return this.grid;
  }
  /** Derives all selection state from one read of the checkboxes. */
  applySelection(grid, byUser = false) {
    const selection = readSelection(grid);
    const countText = selection.none ? "" : this.localize.term("selectedCount", selection.count);
    this.write(() => {
      applyRowState(grid, selection);
      this.customStates.set("has-selection", !selection.none);
      if (this.controls) {
        applyControls(grid, selection, this.controls, {
          selectAll: this.localize.term("selectAll"),
          count: countText
        });
      }
    });
    if (byUser) {
      announce(countText || this.localize.term("noneSelected"));
      this.dispatchEvent(new WaPcsGridSelectionChangeEvent({ selectedIds: selection.ids }));
    }
  }
  applyBusy(grid) {
    const actions = this.querySelectorAll(":scope > [data-grid-actions]");
    const parts = [...Array.from(grid.table.tBodies), grid.selectAll, this.controls?.bar, ...Array.from(actions)];
    this.busyLock.update(
      this,
      grid.table,
      parts.filter((part) => part instanceof HTMLElement),
      this.busy
    );
  }
  applyLayout({ table }) {
    const containerWidth = this.clientWidth;
    let layout = "cards";
    if (containerWidth >= CARDS_BELOW) {
      this.customStates.set("cards", false);
      layout = chooseLayout({ containerWidth, tableWidth: table.getBoundingClientRect().width });
    }
    this.setLayout(layout);
  }
  setLayout(layout) {
    this.customStates.set("cards", layout === "cards");
    this._layout = layout;
  }
  scheduleLayout() {
    this.layoutFrame || (this.layoutFrame = requestAnimationFrame(() => {
      this.layoutFrame = 0;
      if (this.grid) {
        this.applyLayout(this.grid);
      }
    }));
  }
  render() {
    return x`<slot></slot>`;
  }
};
__decorateClass([
  n({ reflect: true })
], WaPcsDataGrid.prototype, "size", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsDataGrid.prototype, "density", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDataGrid.prototype, "selectable", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDataGrid.prototype, "zebra", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDataGrid.prototype, "busy", 2);
WaPcsDataGrid = __decorateClass([
  t("wa-pcs-data-grid")
], WaPcsDataGrid);

export {
  WaPcsDataGrid
};
