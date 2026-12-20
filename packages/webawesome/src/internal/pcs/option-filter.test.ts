import { expect } from '@open-wc/testing';
import { filterOptions, type FilterRequest } from './option-filter.js';

interface Item {
  label: string;
  hidden?: boolean;
  disabled?: boolean;
}

const items: Item[] = [
  { label: 'New York' },
  { label: 'New Orleans', disabled: true },
  { label: 'Newark', hidden: true },
  { label: 'Boston' },
];
const run = (query: string, extra: Partial<FilterRequest<Item>> = {}) =>
  filterOptions(items, {
    query,
    label: item => item.label,
    hidden: item => Boolean(item.hidden),
    disabled: item => Boolean(item.disabled),
    ...extra,
  });
const labels = (list: Item[]) => list.map(item => item.label);

describe('filterOptions()', () => {
  it('separates visible from navigable options', () => {
    expect(labels(run('').visible)).to.deep.equal(['New York', 'New Orleans', 'Boston']);
    expect(labels(run('new').visible)).to.deep.equal(['New York', 'New Orleans']);
    expect(labels(run('new').navigable)).to.deep.equal(['New York']);
  });

  it('offers creation unless a visible option matches exactly', () => {
    expect(run('new', { allowCreate: true })).to.include({ exactMatch: false, canCreate: true });
    expect(run('new york', { allowCreate: true })).to.include({ exactMatch: true, canCreate: false });
    expect(run('newark', { allowCreate: true }).canCreate).to.equal(true);
    expect(run('', { allowCreate: true }).canCreate).to.equal(false);
    expect(run('new').canCreate).to.equal(false);
  });

  it('uses a custom matcher for a non-empty query only', () => {
    const matches = (item: Item) => item.label === 'Boston';
    expect(labels(run('x', { matches }).visible)).to.deep.equal(['Boston']);
    expect(run('', { matches }).visible).to.have.lengthOf(3);
  });
});
