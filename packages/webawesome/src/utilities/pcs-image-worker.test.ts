// Tests assert localized labels and sample names.
// cspell:disable

import { expect } from '@open-wc/testing';
import { computeTargetSize, replaceImageExtension } from './pcs-image-worker.js';

describe('pcs-image-worker helpers', () => {
  describe('computeTargetSize()', () => {
    it('uses exact width and height when both are given', () => {
      expect(computeTargetSize(800, 600, { width: 100, height: 50 })).to.deep.equal({ width: 100, height: 50 });
    });

    it('keeps the aspect ratio when only one dimension is given', () => {
      expect(computeTargetSize(800, 600, { width: 400 })).to.deep.equal({ width: 400, height: 300 });
      expect(computeTargetSize(800, 600, { height: 300 })).to.deep.equal({ width: 400, height: 300 });
    });

    it('fits inside max bounds without upscaling', () => {
      expect(computeTargetSize(800, 600, { maxWidth: 3000, maxHeight: 2400 })).to.deep.equal({
        width: 800,
        height: 600,
      });
      expect(computeTargetSize(3000, 2000, { maxWidth: 600, maxHeight: 600 })).to.deep.equal({
        width: 600,
        height: 400,
      });
      expect(computeTargetSize(1000, 3000, { maxWidth: 600, maxHeight: 600 })).to.deep.equal({
        width: 200,
        height: 600,
      });
    });

    it('never returns zero dimensions and ignores invalid options', () => {
      expect(computeTargetSize(10, 20, { width: 0, height: -4 })).to.deep.equal({ width: 10, height: 20 });
      expect(computeTargetSize(1, 1000, { maxWidth: 1, maxHeight: 1 })).to.deep.equal({ width: 1, height: 1 });
      expect(computeTargetSize(0, 0, {})).to.deep.equal({ width: 1, height: 1 });
    });
  });

  describe('replaceImageExtension()', () => {
    it('replaces existing extensions with ones matching the MIME type', () => {
      expect(replaceImageExtension('photo.PNG', 'image/webp')).to.equal('photo.webp');
      expect(replaceImageExtension('photo.jpeg', 'image/jpeg')).to.equal('photo.jpg');
      expect(replaceImageExtension('photo', 'image/png')).to.equal('photo.png');
      expect(replaceImageExtension('', 'image/avif')).to.equal('image.avif');
      expect(replaceImageExtension('archive.tar.gz', 'image/webp')).to.equal('archive.tar.webp');
    });

    it('keeps the base name and defaults to webp for unknown types', () => {
      expect(replaceImageExtension('scan.tiff', 'image/tiff')).to.equal('scan.webp');
    });
  });
});
