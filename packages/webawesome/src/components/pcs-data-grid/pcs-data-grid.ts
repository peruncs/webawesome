import { html, isServer, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { WaPcsGridSelectionChangeEvent } from '../../events/pcs-grid-selection-change.js';
import { WaSortChangeEvent } from '../../events/sort-change.js';
import { announce } from '../../internal/live-announcer.js';
import { AdoptedStyles } from '../../internal/pcs/adopted-styles.js';
import { GridBusyLock } from '../../internal/pcs/grid-busy.js';
import { nearestHeading, readGrid, type GridSnapshot } from '../../internal/pcs/grid-dom.js';
import { CARDS_BELOW, chooseLayout, nextSortIntent, type LayoutMode } from '../../internal/pcs/grid-logic.js';
import {
  applyControls,
  applyRowState,
  ensureControls,
  readSelection,
  removeControls,
  toggleCell,
  writeSelection,
  type SelectionControls,
} from '../../internal/pcs/grid-selection.js';
import { applySemantics } from '../../internal/pcs/grid-semantics.js';
import { PcsLocalized } from '../../internal/pcs/localized.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import '../checkbox/checkbox.js';
import styles from './pcs-data-grid.styles.js';

const gridStyles = new AdoptedStyles(styles.cssText);

/** Attributes that the grid repairs or reads. Changes to them cause a refresh. */
const OBSERVED_ATTRIBUTES = [
  'role',
  'scope',
  'data-label',
  'data-row-id',
  'data-selected',
  'data-grid-actions',
  'aria-label',
  'aria-labelledby',
  'checked',
  'disabled',
];

/**
 * @summary Data grids progressively enhance a light-DOM table with accessible semantics, responsive card and table
 *  layouts, row selection, sort intent and a busy lock. The table stays in the light DOM, so server-rendered markup and
 *  patched fragments keep working.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-data-grid/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-checkbox
 *
 * @slot - One `<table>` child. Optional `[data-grid-actions]` and `[data-grid-sort]` children show while rows are
 *  selected and in the card layout.
 *
 * @event {{ selectedIds: string[] }} wa-pcs-grid-selection-change - Emitted when the user changes the row selection.
 * @event {{ sort: { id: string; desc: boolean }[] }} wa-sort-change - Emitted when the user asks to sort by a column. The
 *  grid does not sort the rows itself.
 *
 * @cssstate cards - Applied while the rows show as cards.
 * @cssstate has-selection - Applied while at least one row is selected.
 */
@customElement('wa-pcs-data-grid')
export default class WaPcsDataGrid extends PcsLocalized(WebAwesomeElement) {
  /** The grid's text size, following the Web Awesome font-size tokens. */
  @property({ reflect: true }) size: 'xs' | 's' | 'm' | 'l' | 'xl' = 'm';

  /** Tighter (`compact`) or looser (`comfortable`) cell padding. Omit for the default spacing. */
  @property({ reflect: true }) density: 'compact' | 'comfortable' | '' = '';

  /**
   * Turns on row selection. The first cell of the header and of each `<tr data-row-id>` then holds a `<wa-checkbox>`.
   */
  @property({ type: Boolean, reflect: true }) selectable = false;

  /** Applies alternating row backgrounds. */
  @property({ type: Boolean, reflect: true }) zebra = false;

  /** Marks the table busy and makes row-affecting controls inert until released. */
  @property({ type: Boolean, reflect: true }) busy = false;

  private _layout: LayoutMode = 'table';

  /** The measured layout: `table` or `cards`. */
  get layout(): LayoutMode {
    return this._layout;
  }

  /**
   * IDs of the selected rows in DOM order. Assign an array to change the selection without emitting events; unknown IDs
   * and disabled rows are ignored. Prefer this over writing to the checkboxes.
   */
  get selectedIds(): string[] {
    const grid = this.currentGrid();

    return grid ? readSelection(grid).ids : [];
  }

  set selectedIds(ids: string[]) {
    const grid = this.currentGrid();

    if (grid) {
      const wanted = new Set(Array.from(ids ?? [], String));
      writeSelection(grid, id => wanted.has(id));
      this.applySelection(grid);
    }
  }

  /** Clears every row selection without emitting events. */
  clearSelection(): void {
    this.selectedIds = [];
  }

  private readonly busyLock = new GridBusyLock();
  private grid: GridSnapshot | null = null;
  private controls: SelectionControls | null = null;
  private listeners: AbortController | null = null;
  private mutationObserver: MutationObserver | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private releaseStyles: (() => void) | null = null;
  private layoutFrame = 0;
  private labelSnapshot = '';

  connectedCallback(): void {
    super.connectedCallback();

    if (isServer) {
      return;
    }

    this.releaseStyles = gridStyles.acquire(this);
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    this.addEventListener('change', this.handleChange, { signal });
    this.addEventListener('click', this.handleClick, { signal });
    // `reset` does not leave a shadow tree, and the form may be anywhere in this one.
    this.getRootNode().addEventListener('reset', this.handleFormReset, { signal });

    this.mutationObserver = new MutationObserver(() => this.refresh());
    this.resizeObserver = new ResizeObserver(() => this.scheduleLayout());
    this.resizeObserver.observe(this);
    this.refresh();
  }

  disconnectedCallback(): void {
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

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);

    const labels = `${this.localize.lang()}|${JSON.stringify(this.localize.labels())}`;

    if (labels !== this.labelSnapshot || changedProperties.has('selectable')) {
      this.labelSnapshot = labels;
      this.refresh();
    } else if (changedProperties.has('busy') && this.grid) {
      this.write(() => this.applyBusy(this.grid!));
    }
  }

  /**
   * Reads the table again and reconciles roles, labels, selection and layout. The grid does this by itself when markup
   * changes. Call it after writing a checkbox's `checked` or `disabled` property, which changes no markup.
   */
  refresh(): void {
    if (isServer || !this.isConnected) {
      return;
    }

    // The observer restarts after the writes below, so the grid never reacts to its own changes.
    this.mutationObserver?.disconnect();
    const grid = readGrid(this, this.selectable);
    this.grid = grid;

    if (grid) {
      applySemantics(grid, { selectLabel: this.localize.term('select'), heading: () => nearestHeading(this) });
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
      this.customStates.set('has-selection', false);
      this.setLayout('table');
    }

    this.mutationObserver?.observe(this, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: OBSERVED_ATTRIBUTES,
    });
  }

  /** Writes to the light DOM without reacting to it, but never loses a change that someone else made before. */
  private write(change: () => void): void {
    const pending = this.mutationObserver?.takeRecords().length;
    change();
    this.mutationObserver?.takeRecords();

    if (pending) {
      this.refresh();
    }
  }

  /** The grid as it is now, also when the markup changed in this task and the observer has not run yet. */
  private currentGrid(): GridSnapshot | null {
    if (isServer) {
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
  private applySelection(grid: GridSnapshot, byUser = false): void {
    const selection = readSelection(grid);
    const countText = selection.none ? '' : this.localize.term('selectedCount', selection.count);

    this.write(() => {
      applyRowState(grid, selection);
      this.customStates.set('has-selection', !selection.none);

      if (this.controls) {
        applyControls(grid, selection, this.controls, {
          selectAll: this.localize.term('selectAll'),
          count: countText,
        });
      }
    });

    if (byUser) {
      announce(countText || this.localize.term('noneSelected'));
      this.dispatchEvent(new WaPcsGridSelectionChangeEvent({ selectedIds: selection.ids }));
    }
  }

  private applyBusy(grid: GridSnapshot): void {
    const actions = this.querySelectorAll<HTMLElement>(':scope > [data-grid-actions]');
    const parts = [...Array.from(grid.table.tBodies), grid.selectAll, this.controls?.bar, ...Array.from(actions)];
    this.busyLock.update(
      this,
      grid.table,
      parts.filter(part => part instanceof HTMLElement),
      this.busy,
    );
  }

  private applyLayout({ table }: GridSnapshot): void {
    const containerWidth = this.clientWidth;
    let layout: LayoutMode = 'cards';

    if (containerWidth >= CARDS_BELOW) {
      // Only the table layout has a natural width to compare with the container.
      this.customStates.set('cards', false);
      layout = chooseLayout({ containerWidth, tableWidth: table.getBoundingClientRect().width });
    }

    this.setLayout(layout);
  }

  private setLayout(layout: LayoutMode): void {
    this.customStates.set('cards', layout === 'cards');
    this._layout = layout;
  }

  private scheduleLayout(): void {
    this.layoutFrame ||= requestAnimationFrame(() => {
      this.layoutFrame = 0;

      if (this.grid) {
        this.applyLayout(this.grid);
      }
    });
  }

  private handleChange = (event: Event): void => {
    const target = event.target as HTMLElement;
    const grid = this.currentGrid();

    if (!grid) {
      return;
    }

    if (target === grid.selectAll || target === this.controls?.barCheckbox) {
      // Decide from the rows: a refresh between the click and its late `change` event may have reset this checkbox.
      const all = readSelection(grid).all;
      writeSelection(grid, () => !all);
      this.applySelection(grid, true);
    } else if (grid.records.some(record => record.checkbox === target)) {
      this.applySelection(grid, true);
    }
  };

  private handleClick = (event: MouseEvent): void => {
    const grid = this.currentGrid();
    const target = event.target as Element;

    if (!grid) {
      return;
    }

    const header = target.closest('button, wa-button')?.closest('th');

    if (header && grid.headerCells.includes(header) && header.hasAttribute('aria-sort') && header.dataset.col) {
      const id = header.dataset.col;
      const direction = header.getAttribute('aria-sort');
      const active =
        direction === 'ascending' || direction === 'descending' ? { id, desc: direction === 'descending' } : null;
      this.dispatchEvent(new WaSortChangeEvent({ sort: [nextSortIntent(id, active)] }));
    } else if (toggleCell(grid, target)) {
      // A click on the padding around a row checkbox counts as a click on the checkbox.
      this.applySelection(grid, true);
    }
  };

  private handleFormReset = (): void => {
    // The event comes before the controls reset, and the form may still cancel it, so look again in the next task.
    setTimeout(() => {
      const grid = this.isConnected ? this.currentGrid() : null;

      if (grid) {
        this.applySelection(grid);
      }
    });
  };

  render() {
    return html`<slot></slot>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-data-grid': WaPcsDataGrid;
  }
}
