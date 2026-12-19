import { expect } from '@open-wc/testing';
import {
  accessibleName,
  adjustRequestGroup,
  CARDS_BELOW,
  chooseLayout,
  columnLabels,
  nextSortIntent,
  rowLabels,
  selectionState,
} from './grid-logic.js';

describe('grid logic', () => {
  it('uses cards for a narrow container or a table that does not fit', () => {
    expect(chooseLayout({ containerWidth: 1000, tableWidth: 900 })).to.equal('table');
    expect(chooseLayout({ containerWidth: 1000, tableWidth: 1000 })).to.equal('table');
    expect(chooseLayout({ containerWidth: 1000, tableWidth: 1001 })).to.equal('table');
    expect(chooseLayout({ containerWidth: 793, tableWidth: 893 })).to.equal('cards');
    expect(chooseLayout({ containerWidth: CARDS_BELOW - 1, tableWidth: 300 })).to.equal('cards');
    expect(chooseLayout({ containerWidth: CARDS_BELOW, tableWidth: 300 })).to.equal('table');
    expect(chooseLayout({ containerWidth: 0, tableWidth: 0 })).to.equal('cards');
    expect(chooseLayout({ containerWidth: 500, tableWidth: 300, cardsBelow: 400 })).to.equal('table');
  });

  it('falls back for headers without text', () => {
    expect(columnLabels(['Name', '  ', 'Email ', undefined], 'Select')).to.deep.equal([
      'Name',
      'Select',
      'Email',
      'Select',
    ]);
  });

  it('keeps existing row labels and skips rows that do not match the columns', () => {
    expect(rowLabels(['A', 'B'], [{ label: null }, { label: 'Custom' }])).to.deep.equal(['A', 'Custom']);
    expect(rowLabels(['A', 'B', 'C'], [{ label: null }])).to.equal(null);
    expect(rowLabels([], [])).to.deep.equal([]);
  });

  it('prefers explicit text, then the caption, then the heading', () => {
    expect(accessibleName({ explicit: ' Team ', caption: 'c', heading: 'h' })).to.equal('Team');
    expect(accessibleName({ caption: 'Members', heading: 'Team' })).to.equal('Members');
    expect(accessibleName({ heading: ' Products ' })).to.equal('Products');
    expect(accessibleName({ explicit: '  ', caption: '', heading: '' })).to.equal('');
    expect(accessibleName({})).to.equal('');
  });

  it('drives checked, indeterminate and the count', () => {
    expect(selectionState(0, 5)).to.deep.equal({ all: false, none: true, indeterminate: false, count: 0 });
    expect(selectionState(2, 5)).to.deep.equal({ all: false, none: false, indeterminate: true, count: 2 });
    expect(selectionState(5, 5)).to.deep.equal({ all: true, none: false, indeterminate: false, count: 5 });
    expect(selectionState(0, 0).all).to.equal(false);
    expect(selectionState(0, 0).indeterminate).to.equal(false);
  });

  it('counts request groups and drops them after an abort', () => {
    const counts = new Map<string, number>();
    expect(adjustRequestGroup(counts, 'marketplace-results', 1)).to.equal(1);
    expect(adjustRequestGroup(counts, 'marketplace-results', 1)).to.equal(2);
    expect(adjustRequestGroup(counts, 'marketplace-results', -1)).to.equal(1);
    expect(adjustRequestGroup(counts, 'marketplace-results', -1)).to.equal(0);
    expect(counts.has('marketplace-results')).to.equal(false);
    expect(adjustRequestGroup(counts, 'marketplace-results', -1)).to.equal(0);
    expect(adjustRequestGroup(counts, 'other', 1)).to.equal(1);
    expect(counts.get('marketplace-results')).to.equal(undefined);
  });

  it('computes the next sort intent', () => {
    expect(nextSortIntent('name', null)).to.deep.equal({ id: 'name', desc: false });
    expect(nextSortIntent('name', { id: 'name', desc: false })).to.deep.equal({ id: 'name', desc: true });
    expect(nextSortIntent('name', { id: 'name', desc: true })).to.deep.equal({ id: 'name', desc: false });
    expect(nextSortIntent('name', { id: 'email', desc: true })).to.deep.equal({ id: 'name', desc: false });
  });
});
