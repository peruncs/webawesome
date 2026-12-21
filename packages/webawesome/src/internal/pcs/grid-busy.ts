// The busy lock of a grid: makes its row controls inert and gives focus back to the same control afterwards.

import { readGrid } from './grid-dom.js';

/** Marks a part that a grid made inert, also in a copy of the part. Other inert parts belong to the page. */
const INERT = 'data-grid-inert';

/** The lock that wrote `aria-busy` or `inert` last. A table can move to another grid before its old one notices. */
const owners = new WeakMap<HTMLElement, GridBusyLock>();

interface HeldFocus {
  control: HTMLElement;
  rowId?: string;
  /** In a body row: such a control is known only with its row's `data-row-id`. */
  inRow: boolean;
  key: string;
}

const rowIdOf = (control: Element) => control.closest<HTMLElement>('[data-row-id]')?.dataset.rowId;

/** Whether `control` is the grid's own, not a control of a grid nested in one of its cells. */
const belongsTo = (host: HTMLElement, control: Element) => control.closest(host.localName) === host;

/** The attributes that name an action without words, so they hold across languages and re-renders. */
const STABLE_ATTRIBUTES = ['id', 'name', 'data-action', 'data-value'];

/**
 * How a user would know the control again, so a re-rendered copy matches and a different action does not. The label
 * tells apart only controls that have none of the stable attributes.
 */
function keyOf(control: HTMLElement): string {
  const stable = STABLE_ATTRIBUTES.map(name => control.getAttribute(name) ?? '');
  const label = stable.some(Boolean) ? '' : (control.getAttribute('aria-label') ?? control.textContent?.trim() ?? '');

  return [control.localName, ...stable, label].join('\n');
}

/** Follows focus into shadow trees, because a host does not always pass `blur()` on. */
function deepest(control: HTMLElement): HTMLElement {
  const inner = control.shadowRoot?.activeElement as HTMLElement | null | undefined;

  return inner ? deepest(inner) : control;
}

export class GridBusyLock {
  private held: HeldFocus | null = null;
  private table: HTMLTableElement | null = null;
  /** The parts that this lock made inert. They may have left the grid since, so a query could not find them. */
  private readonly locked = new Set<HTMLElement>();

  /**
   * Shows on the table whether the grid is busy, and locks exactly these parts while it is. Everything else in the grid
   * that has the mark of a lock is released, such as parts that came with a table, or a copy of one, from another grid.
   */
  update(host: HTMLElement, table: HTMLTableElement, parts: readonly HTMLElement[], busy: boolean): void {
    if (table !== this.table) {
      this.leaveTable();
    }

    this.table = table;
    owners.set(table, this);
    table.setAttribute('aria-busy', String(busy));

    for (const part of host.querySelectorAll<HTMLElement>(`[${INERT}]`)) {
      // The parts of a nested grid are its own.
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
  leave(): void {
    this.leaveTable();
    this.unlock();
    this.held = null;
  }

  private leaveTable(): void {
    if (this.table && owners.get(this.table) === this) {
      this.table.removeAttribute('aria-busy');
      owners.delete(this.table);
    }

    this.table = null;
  }

  private own(part: HTMLElement): void {
    owners.set(part, this);
    this.locked.add(part);
  }

  private lock(host: HTMLElement, parts: readonly HTMLElement[]): void {
    this.unlock(part => !parts.includes(part));

    for (const part of parts) {
      if (part.inert) {
        continue;
      }

      const root = part.getRootNode() as Document | ShadowRoot;
      const active = root.activeElement as HTMLElement | null;

      if (active && part.contains(active)) {
        // A nested grid gives focus back to its own controls: this one cannot tell their records apart.
        this.held = belongsTo(host, active)
          ? { control: active, rowId: rowIdOf(active), inRow: active.closest('tbody') !== null, key: keyOf(active) }
          : null;
        deepest(active).blur();
      }

      part.inert = true;
      part.setAttribute(INERT, '');
      this.own(part);
    }
  }

  private unlock(applies: (part: HTMLElement) => boolean = () => true): void {
    for (const part of [...this.locked].filter(applies)) {
      this.locked.delete(part);

      if (owners.get(part) === this) {
        part.inert = false;
        part.removeAttribute(INERT);
        owners.delete(part);
      }
    }
  }

  private restoreFocus(host: HTMLElement): void {
    const held = this.held;
    this.held = null;
    const active = host.ownerDocument.activeElement;
    const parked = !active || active === host.ownerDocument.body || active === host.ownerDocument.documentElement;

    // Only focus that nobody claimed meanwhile is given back.
    if (held && parked) {
      this.findControl(host, held)?.focus({ preventScroll: true });
    }
  }

  private findControl(host: HTMLElement, { control, rowId, inRow, key }: HeldFocus): HTMLElement | null {
    // Without a row id, a row may stand for another record after a re-render, even in the same element.
    if (inRow && rowId === undefined) {
      return null;
    }

    // A re-render may keep the element and change what it acts on.
    if (host.contains(control)) {
      return belongsTo(host, control) && rowIdOf(control) === rowId && keyOf(control) === key ? control : null;
    }

    if (rowId === undefined) {
      return null;
    }

    // The record's row among the grid's own body rows: a nested grid may have a row with the same id.
    const row = readGrid(host, false)?.records.find(record => record.id === rowId)?.row;
    const matches = Array.from(row?.querySelectorAll<HTMLElement>(control.localName) ?? []).filter(
      candidate => belongsTo(host, candidate) && keyOf(candidate) === key,
    );

    return matches.length === 1 ? matches[0] : null;
  }
}
