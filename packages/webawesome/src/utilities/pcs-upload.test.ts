// Tests assert localized labels and sample names.
// cspell:disable

import { expect } from '@open-wc/testing';
import {
  fileMatchesAccept,
  isPcsAbortError,
  isPcsHttpStatus,
  isPcsUploadSuccessStatus,
  pcsAbortError,
  PcsUploadError,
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

  describe('status and error helpers', () => {
    it('accepts only integer 2xx statuses as success and integer 100-599 statuses as HTTP statuses', () => {
      for (const status of [200, 204, 299]) {
        expect(isPcsUploadSuccessStatus(status)).to.equal(true);
        expect(isPcsHttpStatus(status)).to.equal(true);
      }
      for (const status of [199, 300, 403, 500]) {
        expect(isPcsUploadSuccessStatus(status)).to.equal(false);
        expect(isPcsHttpStatus(status)).to.equal(true);
      }
      for (const status of [0, 99, 600, 200.5, Number.NaN, Infinity, '200', null, undefined]) {
        expect(isPcsUploadSuccessStatus(status)).to.equal(false);
        expect(isPcsHttpStatus(status)).to.equal(false);
      }
    });

    it('constructs typed PcsUploadError values with optional status, retry delay and cause', () => {
      const cause = new Error('socket');
      const error = new PcsUploadError('http', { status: 429, retryAfterMs: 1500, cause });

      expect(error).to.be.instanceOf(Error);
      expect(error).to.be.instanceOf(PcsUploadError);
      expect(error.name).to.equal('PcsUploadError');
      expect(error.code).to.equal('http');
      expect(error.status).to.equal(429);
      expect(error.retryAfterMs).to.equal(1500);
      expect(error.message).to.equal('Upload failed with status 429.');
      expect(error.cause).to.equal(cause);

      const custom = new PcsUploadError('network', 'custom text');
      expect(custom.code).to.equal('network');
      expect(custom.message).to.equal('custom text');
      expect(custom.status).to.equal(undefined);
      expect(custom.retryAfterMs).to.equal(undefined);

      const invalid = new PcsUploadError('timeout', { status: Number.NaN, retryAfterMs: -1 });
      expect(invalid.status).to.equal(undefined);
      expect(invalid.retryAfterMs).to.equal(undefined);
      expect(invalid.message).to.equal('The upload timed out.');

      expect(new PcsUploadError('configuration') instanceof PcsUploadError).to.equal(true);
      expect(new Error('plain') instanceof PcsUploadError).to.equal(false);
      expect({ name: 'PcsUploadError', code: 'http', message: 'x' } instanceof PcsUploadError).to.equal(false);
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
