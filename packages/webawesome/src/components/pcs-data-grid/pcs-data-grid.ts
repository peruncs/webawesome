// cspell:ignore selectbar

import { html, isServer, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { WaPcsGridSelectionChangeEvent } from '../../events/pcs-grid-selection-change.js';
import { WaSortChangeEvent } from '../../events/sort-change.js';
import {
  accessibleName,
  chooseLayout,
  columnLabels,
  nextSortIntent,
  rowLabels,
  selectionState,
  type LayoutMode,
} from '../../internal/pcs/grid-logic.js';
import { pcsLabelsConverter, sanitizePcsLabels, type PcsLabels } from '../../internal/pcs/labels.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import { PcsLocalizeController, getPcsDefaultLabels, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import '../checkbox/checkbox.js';
import styles from './pcs-data-grid.styles.js';

type StyleRoot = Document | ShadowRoot;

interface StyleRootEntry {
  sheet: CSSStyleSheet;
  count: number;
}

// One constructed stylesheet per owning Document or ShadowRoot, reference-counted by connected instances.
const styleRoots = new Map<StyleRoot, StyleRootEntry>();

const DOCUMENT_NODE = 9;
const DOCUMENT_FRAGMENT_NODE = 11;

function setRole(element: Element, role: string): void {
  if (!element.hasAttribute('role')) {
    element.setAttribute('role', role);
  }
}

function isDisabled(element: Element): boolean {
  const box = element as HTMLElement & { disabled?: unknown };

  return box.disabled === true || element.hasAttribute('disabled');
}

function readBoolean(element: Element, name: 'checked' | 'indeterminate'): boolean {
  const box = element as HTMLElement & { checked?: unknown; indeterminate?: unknown };
  const value = box[name];

  if (typeof value === 'boolean') {
    return value;
  }

  return element.hasAttribute(name);
}

function writeCheckboxState(element: HTMLElement, checked: boolean, indeterminate: boolean): void {
  const box = element as HTMLElement & { checked?: unknown; indeterminate?: unknown };

  if (box.checked !== checked) {
    if (typeof box.checked === 'boolean' || 'checked' in box) {
      try {
        box.checked = checked;
      } catch {
        element.toggleAttribute('checked', checked);
      }
    } else {
      element.toggleAttribute('checked', checked);
    }
  }

  if (box.indeterminate !== indeterminate) {
    if (typeof box.indeterminate === 'boolean' || 'indeterminate' in box) {
      try {
        box.indeterminate = indeterminate;
      } catch {
        element.toggleAttribute('indeterminate', indeterminate);
      }
    } else {
      element.toggleAttribute('indeterminate', indeterminate);
    }
  }
}

/**
 * @summary Data grids progressively enhance a light-DOM table with accessible semantics, responsive card and table
 *  layouts, selection, sort intent and a busy lock. The table, batch actions, sort control and toolbar stay in the
 *  light DOM, so server-rendered markup, `:has()` styling and patched fragments keep working.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-data-grid/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-checkbox
 *
 * @slot - The light-DOM content: optional `.data-grid-batch-actions` and `.data-grid-sort-select` elements and one
 *  `table.data-grid[data-grid]`.
 *
 * @event wa-pcs-grid-selection-change - Emitted when the user changes the row selection. The event `detail`
 *  contains `{ selectedIds: string[] }`.
 * @event wa-sort-change - Emitted when the user asks to sort by a column. The event `detail` contains
 *  `{ sort: { id: string; desc: boolean }[] }`.
 */
@customElement('wa-pcs-data-grid')
export default class WaPcsDataGrid extends WebAwesomeElement {
  static get defaultLabels(): PcsLabels {
    return getPcsDefaultLabels(WaPcsDataGrid);
  }

  static set defaultLabels(value: PcsLabels) {
    setPcsDefaultLabels(WaPcsDataGrid, value);
  }

  private readonly localize = new PcsLocalizeController(this);

  private _labelsOverride: PcsLabels = {};

  /**
   * Label overrides as a JSON object attribute or a property. Unknown keys and invalid entries are ignored; removing
   * the override falls back to class defaults, the locale catalog and English.
   */
  @property({ attribute: 'labels', converter: pcsLabelsConverter })
  set labels(value: PcsLabels | string | null | undefined) {
    this._labelsOverride = sanitizePcsLabels(value);
  }

  get labels(): PcsLabels {
    return this._labelsOverride;
  }

  /** The grid's text size, following the Web Awesome font-size tokens. */
  @property({ reflect: true }) size: 'xs' | 's' | 'm' | 'l' | 'xl' = 'm';

  /** Tighter (`compact`) or looser (`comfortable`) cell padding. Omit for the default spacing. */
  @property({ reflect: true }) density: 'compact' | 'comfortable' | '' = '';

  /** Applies alternating row backgrounds. */
  @property({ type: Boolean, reflect: true }) zebra = false;

  /** Marks the table busy and makes row-affecting controls inert until released. */
  @property({ type: Boolean, reflect: true }) busy = false;

  private _layout: LayoutMode = 'table';

  /** The measured layout of the first grid table: `table` or `cards`. */
  get layout(): LayoutMode {
    return this._layout;
  }

  /**
   * IDs of the checked, enabled row checkboxes in DOM order. Assign an array to restore a selection without
   * emitting events; unknown IDs and disabled rows are ignored.
   */
  get selectedIds(): string[] {
    if (isServer) {
      return [];
    }

    const ids: string[] = [];

    for (const table of this.ownedTables()) {
      for (const checkbox of this.rowCheckboxes(table)) {
        if (!isDisabled(checkbox) && readBoolean(checkbox, 'checked')) {
          ids.push(this.rowId(checkbox));
        }
      }
    }

    return ids;
  }

  set selectedIds(ids: string[]) {
    if (isServer) {
      return;
    }

    const wanted = new Set((Array.isArray(ids) ? ids : []).map(String));

    for (const table of this.ownedTables()) {
      for (const checkbox of this.rowCheckboxes(table)) {
        const shouldCheck = wanted.has(this.rowId(checkbox)) && !isDisabled(checkbox);

        if (shouldCheck !== readBoolean(checkbox, 'checked')) {
          writeCheckboxState(checkbox, shouldCheck, false);
        }
      }

      this.syncSelection(table, false, false);
    }
  }

  /** Clears every row selection without emitting events. */
  clearSelection(): void {
    if (isServer) {
      return;
    }

    for (const table of this.ownedTables()) {
      for (const checkbox of this.rowCheckboxes(table)) {
        if (readBoolean(checkbox, 'checked') || readBoolean(checkbox, 'indeterminate')) {
          writeCheckboxState(checkbox, false, false);
        }
      }

      this.syncSelection(table, false, false);
    }
  }

  private listenersAbort: AbortController | null = null;
  private mutationObserver: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private layoutFrame = 0;
  private refreshQueued = false;
  private styleRoot: StyleRoot | null = null;
  private styleSheet: CSSStyleSheet | null = null;
  private labelSnapshot = '';
  private readonly createdElements = new Set<Element>();

  connectedCallback(): void {
    super.connectedCallback();

    if (isServer) {
      return;
    }

    this.acquireStyles();

    if (this.didSSR && !this.hasUpdated) {
      this.updateComplete.then(() => {
        if (this.isConnected) {
          this.acquireStyles();
          this.refresh();
        }
      });
    }

    this.attachObservers();
    this.refresh();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.detachObservers();
    this.releaseStyles();
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);

    if (isServer || !this.isConnected) {
      return;
    }

    if (this.didSSR) {
      this.acquireStyles();
    }

    if (changedProperties.has('busy')) {
      this.applyBusyState();
    }

    const snapshot = `${this.localize.lang()}|${JSON.stringify(this.localize.labels())}`;
    const labelsChanged =
      changedProperties.has('labels') ||
      changedProperties.has('lang') ||
      changedProperties.has('dir') ||
      snapshot !== this.labelSnapshot;

    if (snapshot !== this.labelSnapshot) {
      this.labelSnapshot = snapshot;
    }

    if (labelsChanged) {
      this.refresh();
    }
  }

  /** Re-scans light-DOM headers, rows and checkboxes, repairs ARIA roles and card labels, and reconciles state. */
  refresh(): void {
    if (isServer || !this.isConnected) {
      return;
    }

    const tables = this.ownedTables();

    for (const table of tables) {
      this.semantics(table);
      this.nameTable(table);
      this.cardLabels(table);
      this.syncSelection(table, false, false);
    }

    this.cleanupGenerated(tables);
    this.applyBusyState();

    for (const table of tables) {
      this.applyLayout(table);
    }

    if (tables.length === 0) {
      this._layout = 'table';
    }
  }

  private attachObservers(): void {
    this.listenersAbort?.abort();
    this.listenersAbort = new AbortController();
    const { signal } = this.listenersAbort;

    this.addEventListener('change', this.handleChange, { signal });
    this.addEventListener('click', this.handleClick, { signal });

    this.mutationObserver?.disconnect();
    this.mutationObserver = new MutationObserver(() => this.queueRefresh());
    this.mutationObserver.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'data-label', 'scope', 'data-col', 'aria-label', 'aria-labelledby'],
    });

    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver(() => this.scheduleLayout());
    this.resizeObserver.observe(this);
  }

  private detachObservers(): void {
    this.listenersAbort?.abort();
    this.listenersAbort = null;
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.layoutFrame) {
      cancelAnimationFrame(this.layoutFrame);
      this.layoutFrame = 0;
    }

    this.refreshQueued = false;
  }

  private queueRefresh(): void {
    if (this.refreshQueued || !this.isConnected) {
      return;
    }

    this.refreshQueued = true;
    queueMicrotask(() => {
      this.refreshQueued = false;

      if (this.isConnected) {
        this.refresh();
      }
    });
  }

  private scheduleLayout(): void {
    if (this.layoutFrame || !this.isConnected) {
      return;
    }

    this.layoutFrame = requestAnimationFrame(() => {
      this.layoutFrame = 0;

      if (!this.isConnected) {
        return;
      }

      const tables = this.ownedTables();

      for (const table of tables) {
        this.applyLayout(table);
      }
    });
  }

  private ownedTables(): HTMLTableElement[] {
    return Array.from(this.querySelectorAll<HTMLTableElement>('table.data-grid')).filter(
      table => table.closest('wa-pcs-data-grid') === this && !table.parentElement?.closest('table'),
    );
  }

  private owned<T extends Element = HTMLElement>(table: HTMLTableElement, selector: string): T[] {
    return Array.from(table.querySelectorAll<T>(selector)).filter(element => element.closest('table') === table);
  }

  private headerCheckbox(table: HTMLTableElement): HTMLElement | null {
    return this.owned<HTMLElement>(table, 'thead .select-all-checkbox')[0] ?? null;
  }

  private rowCheckboxes(table: HTMLTableElement): HTMLElement[] {
    return this.owned<HTMLElement>(table, 'tbody .row-select-checkbox');
  }

  private rowId(checkbox: Element): string {
    const value = checkbox.getAttribute('value');

    if (value !== null && value !== '' && value !== 'on') {
      return value;
    }

    const row = checkbox.closest('tr');
    const dataId = row?.getAttribute('data-id');

    if (dataId) {
      return dataId;
    }

    const property = (checkbox as HTMLElement & { value?: unknown }).value;

    if (typeof property === 'string' && property !== '') {
      return property;
    }

    return value ?? '';
  }

  private semantics(table: HTMLTableElement): void {
    setRole(table, 'table');

    for (const child of Array.from(table.children)) {
      if (child.matches('thead, tbody, tfoot')) {
        setRole(child, 'rowgroup');
      }
    }

    for (const row of this.owned(table, 'tr')) {
      setRole(row, 'row');
    }

    for (const header of this.owned(table, 'th')) {
      const inHead = header.closest('thead') !== null;
      setRole(header, inHead ? 'columnheader' : 'rowheader');

      if (!header.hasAttribute('scope')) {
        header.setAttribute('scope', inHead ? 'col' : 'row');
      }
    }

    for (const cell of this.owned(table, 'td')) {
      setRole(cell, 'cell');
    }
  }

  private nameTable(table: HTMLTableElement): void {
    const explicitLabel = (table.getAttribute('aria-label') ?? '').trim();
    const labelledBy = (table.getAttribute('aria-labelledby') ?? '').trim();

    if (explicitLabel || labelledBy) {
      return;
    }

    const caption = table.querySelector(':scope > caption')?.textContent ?? '';
    const heading = this.nearestHeading();
    const text = accessibleName({ caption, heading });

    if (text) {
      table.setAttribute('aria-label', text);
    }
  }

  private nearestHeading(): string {
    if (typeof document === 'undefined') {
      return '';
    }

    for (let node: Element | null = this; node && node !== document.body; node = node.parentElement) {
      for (let previous = node.previousElementSibling; previous; previous = previous.previousElementSibling) {
        const heading = /^H[1-6]$/.test(previous.tagName) ? previous : previous.querySelector('h1, h2, h3, h4, h5, h6');

        if (heading?.textContent?.trim()) {
          return heading.textContent;
        }
      }
    }

    return '';
  }

  private cardLabels(table: HTMLTableElement): void {
    const headerRow = this.owned<HTMLTableRowElement>(table, 'thead tr:last-child')[0];

    if (!headerRow) {
      return;
    }

    const headerCells = Array.from(headerRow.children);
    const fallback = this.localize.term('select');
    const texts = columnLabels(
      headerCells.map(cell => cell.getAttribute('aria-label') ?? cell.textContent),
      fallback,
    );

    for (const row of this.owned<HTMLTableRowElement>(table, 'tbody tr')) {
      const cells = Array.from(row.children);
      const resolved = rowLabels(
        texts,
        cells.map(cell => ({
          label: cell.hasAttribute('data-label-auto') ? null : cell.getAttribute('data-label'),
        })),
      );

      if (!resolved) {
        continue;
      }

      cells.forEach((cell, index) => {
        if (cell.hasAttribute('data-label') && !cell.hasAttribute('data-label-auto')) {
          return;
        }

        if (cell.getAttribute('data-label') !== resolved[index]) {
          cell.setAttribute('data-label', resolved[index]);
        }

        if (!cell.hasAttribute('data-label-auto')) {
          cell.setAttribute('data-label-auto', '');
        }
      });
    }
  }

  private ensureSelectBar(table: HTMLTableElement): HTMLElement {
    const previous = table.previousElementSibling;

    if (previous && previous.classList.contains('data-grid-selectbar')) {
      return previous as HTMLElement;
    }

    const doc = table.ownerDocument;
    const bar = doc.createElement('div');
    bar.className = 'data-grid-selectbar wa-cluster';

    const checkbox = doc.createElement('wa-checkbox');
    checkbox.className = 'selectbar-checkbox';

    const count = doc.createElement('span');
    count.className = 'selection-count';

    bar.append(checkbox, count);
    table.before(bar);
    this.createdElements.add(bar);

    return bar;
  }

  private ensureStatus(table: HTMLTableElement): HTMLElement {
    const next = table.nextElementSibling;

    if (next && next.classList.contains('data-grid-status')) {
      return next as HTMLElement;
    }

    const status = table.ownerDocument.createElement('div');
    status.className = 'data-grid-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    table.after(status);
    this.createdElements.add(status);

    return status;
  }

  private cleanupGenerated(tables: HTMLTableElement[]): void {
    for (const element of Array.from(this.createdElements)) {
      if (!element.isConnected) {
        this.createdElements.delete(element);
        continue;
      }

      if (element.classList.contains('data-grid-selectbar')) {
        if (!tables.some(table => table.previousElementSibling === element)) {
          element.remove();
          this.createdElements.delete(element);
        }
      } else if (element.classList.contains('data-grid-status')) {
        if (!tables.some(table => table.nextElementSibling === element)) {
          element.remove();
          this.createdElements.delete(element);
        }
      }
    }
  }

  private syncSelection(table: HTMLTableElement, announce: boolean, emit: boolean): void {
    const header = this.headerCheckbox(table);
    const rows = this.rowCheckboxes(table);

    if (header || rows.length > 0) {
      table.classList.add('has-bulk-selection');
    }

    const enabled = rows.filter(checkbox => !isDisabled(checkbox));
    const checked = enabled.filter(checkbox => readBoolean(checkbox, 'checked'));
    const state = selectionState(checked.length, enabled.length);
    const selectable = enabled.length > 0;
    const bar = this.ensureSelectBar(table);

    bar.hidden = !selectable;

    const barCheckbox = bar.querySelector<HTMLElement>('wa-checkbox');

    if (barCheckbox) {
      writeCheckboxState(barCheckbox, state.all, state.indeterminate);
      const label = this.localize.term('selectAll');

      if (barCheckbox.textContent !== label) {
        barCheckbox.textContent = label;
      }
    }

    const countElement = bar.querySelector<HTMLElement>('.selection-count');

    if (countElement) {
      const summary = state.none ? '' : this.localize.term('selectedCount', state.count);

      if (countElement.textContent !== summary) {
        countElement.textContent = summary;
      }
    }

    if (header) {
      writeCheckboxState(header, state.all, state.indeterminate);

      if (header.hidden !== !selectable) {
        header.hidden = !selectable;
      }

      const headerCell = header.closest('th');

      if (headerCell) {
        const hasRecords = this.owned<HTMLTableRowElement>(table, 'tbody tr').some(
          row => !row.querySelector('.empty-state-cell'),
        );
        const shouldHideCell = !hasRecords;

        if (headerCell.hasAttribute('hidden') !== shouldHideCell) {
          headerCell.toggleAttribute('hidden', shouldHideCell);
        }
      }
    }

    const status = this.ensureStatus(table);

    if (announce) {
      const text = state.none ? this.localize.term('noneSelected') : this.localize.term('selectedCount', state.count);

      if (status.textContent !== text) {
        status.textContent = text;
      }
    }

    if (emit) {
      this.dispatchEvent(
        new WaPcsGridSelectionChangeEvent({ selectedIds: checked.map(checkbox => this.rowId(checkbox)) }),
      );
    }
  }

  private applyBusyState(): void {
    if (isServer || !this.isConnected) {
      return;
    }

    for (const table of this.ownedTables()) {
      this.applyBusyToTable(table, this.busy);
    }
  }

  private applyBusyToTable(table: HTMLTableElement, busy: boolean): void {
    const ariaBusy = String(busy);

    if (table.getAttribute('aria-busy') !== ariaBusy) {
      table.setAttribute('aria-busy', ariaBusy);
    }

    const parts: HTMLElement[] = [];

    for (const child of Array.from(table.children)) {
      if (child.localName === 'tbody') {
        parts.push(child as HTMLElement);
      }
    }

    const header = this.headerCheckbox(table);

    if (header) {
      parts.push(header);
    }

    const previous = table.previousElementSibling;

    if (previous && previous.classList.contains('data-grid-selectbar')) {
      parts.push(previous as HTMLElement);
    }

    for (const batch of Array.from(this.querySelectorAll<HTMLElement>('.data-grid-batch-actions'))) {
      if (batch.closest('wa-pcs-data-grid') === this) {
        parts.push(batch);
      }
    }

    const seen = new Set<HTMLElement>();

    for (const part of parts) {
      if (seen.has(part)) {
        continue;
      }

      seen.add(part);

      if (busy) {
        if (!part.inert) {
          part.inert = true;
          part.dataset.gridInert = '';

          const active = part.ownerDocument.activeElement as HTMLElement | null;

          if (active && (part === active || part.contains(active))) {
            active.blur?.();
          }
        }
      } else if ('gridInert' in part.dataset) {
        part.inert = false;
        delete part.dataset.gridInert;
      }
    }
  }

  private applyLayout(table: HTMLTableElement): void {
    if (!table.isConnected) {
      return;
    }

    table.dataset.layout = 'table';

    const containerWidth = this.clientWidth;
    const tableWidth = table.getBoundingClientRect().width;
    const layout = chooseLayout({ containerWidth, tableWidth });
    table.dataset.layout = layout;

    const primary = this.ownedTables()[0];

    if (primary === table) {
      this._layout = layout;
    }
  }

  private handleChange = (event: Event): void => {
    const target = event.target;

    if (!(target instanceof Element)) {
      return;
    }

    const tables = this.ownedTables();

    for (const table of tables) {
      if (target.matches('.select-all-checkbox') && target.closest('table') === table) {
        const checked = readBoolean(target, 'checked');
        writeCheckboxState(target as HTMLElement, checked, false);

        for (const row of this.rowCheckboxes(table)) {
          if (!isDisabled(row)) {
            writeCheckboxState(row, checked, false);
          }
        }

        this.syncSelection(table, true, true);
        return;
      }

      if (target.matches('.row-select-checkbox') && target.closest('table') === table) {
        this.syncSelection(table, true, true);
        return;
      }

      if (target.matches('wa-checkbox') && target.closest('.data-grid-selectbar')) {
        const bar = target.closest('.data-grid-selectbar');
        const forTable = tables.find(candidate => candidate.previousElementSibling === bar);

        if (!forTable) {
          continue;
        }

        const checked = readBoolean(target, 'checked');

        for (const row of this.rowCheckboxes(forTable)) {
          if (!isDisabled(row)) {
            writeCheckboxState(row, checked, false);
          }
        }

        this.syncSelection(forTable, true, true);
        return;
      }
    }
  };

  private handleClick = (event: MouseEvent): void => {
    const target = event.target;

    if (!(target instanceof Element)) {
      return;
    }

    const tables = this.ownedTables();
    const sortButton = target.closest('.sort-button');

    if (sortButton) {
      const table = tables.find(candidate => sortButton.closest('table') === candidate);

      if (table) {
        const headerCell = sortButton.closest('th');
        const id =
          headerCell?.getAttribute('data-col') ||
          sortButton.getAttribute('data-value') ||
          sortButton.getAttribute('data-col') ||
          '';

        if (id) {
          const ascending =
            headerCell?.classList.contains('asc') === true || headerCell?.getAttribute('aria-sort') === 'ascending';
          const descending =
            headerCell?.classList.contains('desc') === true || headerCell?.getAttribute('aria-sort') === 'descending';
          const active = ascending || descending ? { id, desc: descending } : null;

          this.dispatchEvent(new WaSortChangeEvent({ sort: [nextSortIntent(id, active)] }));
        }
      }
    }

    if (target.localName === 'td') {
      const table = tables.find(candidate => target.closest('table') === candidate);

      if (!table) {
        return;
      }

      const checkbox = target.querySelector<HTMLElement>(':scope > .row-select-checkbox');

      if (checkbox && !isDisabled(checkbox)) {
        writeCheckboxState(checkbox, !readBoolean(checkbox, 'checked'), false);
        this.syncSelection(table, true, true);
      }
    }
  };

  private getOwningRoot(): StyleRoot | null {
    const root = this.getRootNode();

    if (!root) {
      return null;
    }

    if (root.nodeType === DOCUMENT_NODE) {
      return root as Document;
    }

    if (root.nodeType === DOCUMENT_FRAGMENT_NODE && 'host' in root) {
      return root as ShadowRoot;
    }

    return null;
  }

  private createSheetForRoot(root: StyleRoot): CSSStyleSheet | null {
    try {
      const doc = root.nodeType === DOCUMENT_NODE ? (root as Document) : (root as ShadowRoot).host.ownerDocument;
      const view = doc.defaultView as (Window & typeof globalThis) | null;
      const Sheet = view?.CSSStyleSheet ?? (typeof CSSStyleSheet !== 'undefined' ? CSSStyleSheet : undefined);

      if (!Sheet) {
        return null;
      }

      const sheet = new Sheet();
      sheet.replaceSync(styles.cssText);

      return sheet;
    } catch {
      return null;
    }
  }

  private adoptSheet(root: StyleRoot, sheet: CSSStyleSheet): void {
    try {
      const current = root.adoptedStyleSheets ?? [];

      if (!current.includes(sheet)) {
        root.adoptedStyleSheets = [...current, sheet];
      }
    } catch {
      // Roots without constructable stylesheet support keep the pre-upgrade table styles.
    }
  }

  private acquireStyles(): void {
    if (isServer) {
      return;
    }

    const root = this.getOwningRoot();

    if (!root) {
      return;
    }

    if (this.styleRoot === root && this.styleSheet) {
      this.adoptSheet(root, this.styleSheet);
      return;
    }

    if (this.styleRoot) {
      this.releaseStyles();
    }

    let entry = styleRoots.get(root);

    if (!entry) {
      const sheet = this.createSheetForRoot(root);

      if (!sheet) {
        return;
      }

      entry = { sheet, count: 0 };
      styleRoots.set(root, entry);
    }

    entry.count += 1;
    this.styleRoot = root;
    this.styleSheet = entry.sheet;
    this.adoptSheet(root, entry.sheet);
  }

  private releaseStyles(): void {
    const root = this.styleRoot;
    const sheet = this.styleSheet;
    this.styleRoot = null;
    this.styleSheet = null;

    if (!root || !sheet) {
      return;
    }

    const entry = styleRoots.get(root);

    if (!entry) {
      return;
    }

    entry.count = Math.max(0, entry.count - 1);

    if (entry.count === 0) {
      styleRoots.delete(root);

      try {
        const current = root.adoptedStyleSheets ?? [];

        if (current.includes(sheet)) {
          root.adoptedStyleSheets = current.filter(candidate => candidate !== sheet);
        }
      } catch {
        // Nothing to release when the root never accepted the sheet.
      }
    }
  }

  render() {
    return html`<slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-data-grid': WaPcsDataGrid;
  }
}
