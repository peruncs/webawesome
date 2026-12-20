// Tests assert localized labels and sample names.
// cspell:disable

import { expect } from '@open-wc/testing';
import {
  computeTargetSize,
  cropSourceRect,
  fitCrop,
  largestCrop,
  moveCrop,
  normalizeImageCrop,
  replaceImageExtension,
  resizeCrop,
} from './image-geometry.js';

describe('image geometry', () => {
  describe('shared crop geometry', () => {
    it('normalizes missing, partial and out-of-range crops', () => {
      expect(normalizeImageCrop(undefined)).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
      expect(normalizeImageCrop(null)).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
      expect(normalizeImageCrop({ x: 0.25, y: 0.5, width: 0.5, height: 0.75 })).to.deep.equal({
        x: 0.25,
        y: 0.5,
        width: 0.5,
        height: 0.5,
      });
      expect(normalizeImageCrop({ x: -0.5, y: 0.25, width: 2, height: 0.25 })).to.deep.equal({
        x: 0,
        y: 0.25,
        width: 1,
        height: 0.25,
      });
      expect(normalizeImageCrop({ x: 2, y: 2, width: 0, height: 0 })).to.deep.equal({
        x: 0.999,
        y: 0.999,
        width: 0.0001,
        height: 0.0001,
      });
    });

    it('resolves fractional crops to integer source pixels inside the bitmap', () => {
      expect(cropSourceRect(200, 100, { x: 0.25, y: 0.5, width: 0.5, height: 0.5 })).to.deep.equal({
        sx: 50,
        sy: 50,
        sw: 100,
        sh: 50,
      });
      expect(cropSourceRect(200, 100, undefined)).to.deep.equal({ sx: 0, sy: 0, sw: 200, sh: 100 });
      expect(cropSourceRect(10, 10, { x: 2, y: 2, width: 0, height: 0 })).to.deep.equal({
        sx: 9,
        sy: 9,
        sw: 1,
        sh: 1,
      });
    });
  });

  describe('interactive crop geometry', () => {
    const crop = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };

    it('centers the largest crop for landscape, portrait and free ratios', () => {
      expect(largestCrop(1, 2)).to.deep.equal({ x: 0.25, y: 0, width: 0.5, height: 1 });
      expect(largestCrop(1, 0.5)).to.deep.equal({ x: 0, y: 0.25, width: 1, height: 0.5 });
      expect(largestCrop(null, 3)).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
    });

    it('fits a crop to a ratio around its center and keeps it inside the image', () => {
      expect(fitCrop(crop, 4, 2)).to.deep.equal({ x: 0.25, y: 0.375, width: 0.5, height: 0.25 });
      const atEdge = fitCrop({ x: 0.9, y: 0.9, width: 0.1, height: 0.02 }, 1, 2);
      expect(atEdge.width).to.be.closeTo(atEdge.height / 2, 1e-9);
      expect(atEdge.y + atEdge.height).to.be.at.most(1);
    });

    it('stops a move at every edge', () => {
      expect(moveCrop(crop, 1, 1)).to.deep.equal({ ...crop, x: 0.5, y: 0.5 });
      expect(moveCrop(crop, -1, -1)).to.deep.equal({ ...crop, x: 0, y: 0 });
    });

    it('resizes from the top left corner within the image and above the minimum', () => {
      expect(resizeCrop(crop, 0.1, -0.1, null, 1)).to.deep.equal({ ...crop, width: 0.6, height: 0.4 });
      expect(resizeCrop(crop, 1, 1, null, 1)).to.deep.equal({ ...crop, width: 0.75, height: 0.75 });
      expect(resizeCrop(crop, -1, -1, null, 1)).to.deep.equal({ ...crop, width: 0.02, height: 0.02 });
      // A 1:1 crop of a 1:2 image is wider than tall in fractions; the height limits the width.
      expect(resizeCrop({ ...crop, y: 0.5 }, 1, 0, 1, 2)).to.deep.equal({ x: 0.25, y: 0.5, width: 0.25, height: 0.5 });
    });
  });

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
