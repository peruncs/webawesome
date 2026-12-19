// Tests assert localized labels and sample names.
// cspell:disable

import { expect } from '@open-wc/testing';
import {
  fileMatchesAccept,
  isPcsAbortError,
  pcsAbortError,
  throwIfPcsAborted,
  validatePcsFiles,
} from './pcs-upload.js';

const file = (name: string, type: string, size = 4) => new File([new Uint8Array(size)], name, { type });

describe('pcs-upload helpers', () => {
  describe('fileMatchesAccept()', () => {
    it('accepts every file when the list is empty', () => {
      expect(fileMatchesAccept(file('a.bin', 'application/octet-stream'), '')).to.equal(true);
      expect(fileMatchesAccept(file('a.bin', 'application/octet-stream'), undefined)).to.equal(true);
      expect(fileMatchesAccept(file('a.bin', 'application/octet-stream'), null)).to.equal(true);
    });

    it('matches extensions, MIME types and wildcards', () => {
      const png = file('Photo.PNG', 'image/png');

      expect(fileMatchesAccept(png, '.png')).to.equal(true);
      expect(fileMatchesAccept(png, '.jpg, .png')).to.equal(true);
      expect(fileMatchesAccept(png, 'image/*')).to.equal(true);
      expect(fileMatchesAccept(png, 'image/png')).to.equal(true);
      expect(fileMatchesAccept(png, 'png')).to.equal(true);
      expect(fileMatchesAccept(png, 'image/jpeg')).to.equal(false);
      expect(fileMatchesAccept(png, '.jpg, application/pdf')).to.equal(false);
    });

    it('matches an extension when the browser leaves the MIME type empty', () => {
      const csv = new File(['a,b'], 'data.csv', { type: '' });

      expect(fileMatchesAccept(csv, 'text/csv,.csv')).to.equal(true);
      expect(fileMatchesAccept(csv, 'text/plain')).to.equal(false);
    });
  });

  describe('validatePcsFiles()', () => {
    it('accepts valid files in input order', () => {
      const a = file('a.txt', 'text/plain');
      const b = file('b.txt', 'text/plain');
      const result = validatePcsFiles([a, b], { multiple: true });

      expect(result.accepted).to.deep.equal([a, b]);
      expect(result.rejected).to.deep.equal([]);
    });

    it('limits single selection to one file and reports extra files as count', () => {
      const a = file('a.txt', 'text/plain');
      const b = file('b.txt', 'text/plain');
      const result = validatePcsFiles([a, b], { multiple: false });

      expect(result.accepted).to.deep.equal([a]);
      expect(result.rejected).to.have.lengthOf(1);
      expect(result.rejected[0]).to.deep.equal({ file: b, reason: 'count' });
    });

    it('reports type and size failures before consuming capacity', () => {
      const big = file('big.png', 'image/png', 20);
      const text = file('note.txt', 'text/plain', 2);
      const ok = file('ok.png', 'image/png', 5);
      const over = file('over.png', 'image/png', 5);
      const result = validatePcsFiles([big, text, ok, over], {
        multiple: true,
        accept: 'image/*',
        maxFileSize: 10,
        maxFiles: 1,
      });

      expect(result.accepted).to.deep.equal([ok]);
      expect(result.rejected.map(entry => [entry.file.name, entry.reason])).to.deep.equal([
        ['big.png', 'size'],
        ['note.txt', 'type'],
        ['over.png', 'count'],
      ]);
    });

    it('treats non-positive or non-finite limits as unbounded', () => {
      const files = [file('a.txt', 'text/plain'), file('b.txt', 'text/plain')];

      for (const maxFiles of [0, -1, Number.NaN]) {
        expect(validatePcsFiles(files, { multiple: true, maxFiles }).accepted).to.have.lengthOf(2);
      }

      for (const maxFileSize of [0, -5, Number.NaN]) {
        expect(validatePcsFiles(files, { multiple: true, maxFileSize }).accepted).to.have.lengthOf(2);
      }
    });

    it('uses capacity overrides for queues', () => {
      const files = [file('a.txt', 'text/plain'), file('b.txt', 'text/plain')];
      const none = validatePcsFiles(files, { multiple: true, capacity: 0 });
      const one = validatePcsFiles(files, { multiple: true, capacity: 1 });

      expect(none.accepted).to.have.lengthOf(0);
      expect(none.rejected.map(entry => entry.reason)).to.deep.equal(['count', 'count']);
      expect(one.accepted.map(entry => entry.name)).to.deep.equal(['a.txt']);
      expect(one.rejected.map(entry => entry.reason)).to.deep.equal(['count']);
    });

    it('handles empty input without rejecting', () => {
      expect(validatePcsFiles([], {})).to.deep.equal({ accepted: [], rejected: [] });
    });
  });

  describe('abort helpers', () => {
    it('creates errors named AbortError and recognises them', () => {
      const error = pcsAbortError();

      expect(error.name).to.equal('AbortError');
      expect(isPcsAbortError(error)).to.equal(true);
      expect(isPcsAbortError(new Error('other'))).to.equal(false);
      expect(isPcsAbortError(undefined)).to.equal(false);
    });

    it('throws only when the signal is aborted', () => {
      const controller = new AbortController();

      expect(() => throwIfPcsAborted(controller.signal)).not.to.throw();
      expect(() => throwIfPcsAborted(undefined)).not.to.throw();

      controller.abort();

      expect(() => throwIfPcsAborted(controller.signal)).to.throw();
    });
  });
});
