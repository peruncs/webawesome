// Pure option filtering behind wa-pcs-combobox. It decides; the component updates the DOM, focus and announcements.

/** How to read one option, and what the user asked for. */
export interface FilterRequest<T> {
  /** Trimmed, lower-case text to look for. An empty query matches every option. */
  query: string;
  label(option: T): string;
  hidden(option: T): boolean;
  disabled(option: T): boolean;
  /** Replaces the default label search. Not called for an empty query. */
  matches?: ((option: T, query: string) => boolean) | null;
  allowCreate?: boolean;
}

export interface FilterResult<T> {
  /** Options shown in the list. */
  visible: T[];
  /** Visible options that can be made active. */
  navigable: T[];
  /** A visible option has exactly the query as its label. */
  exactMatch: boolean;
  /** The query may become a new option. */
  canCreate: boolean;
}

export function filterOptions<T>(options: readonly T[], request: FilterRequest<T>): FilterResult<T> {
  const { query, label, hidden, disabled, matches, allowCreate = false } = request;
  const normalized = (option: T) => label(option).toLocaleLowerCase();
  const visible = options.filter(
    option =>
      !hidden(option) &&
      (query === '' || (matches ? Boolean(matches(option, query)) : normalized(option).includes(query))),
  );
  const exactMatch = query !== '' && visible.some(option => normalized(option).trim() === query);

  return {
    visible,
    navigable: visible.filter(option => !disabled(option)),
    exactMatch,
    canCreate: allowCreate && query !== '' && !exactMatch,
  };
}
