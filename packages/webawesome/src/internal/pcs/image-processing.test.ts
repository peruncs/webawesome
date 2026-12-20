import { expect } from '@open-wc/testing';
import { imageLimitViolation, type PcsImageLimits } from './image-processing.js';

const limits: PcsImageLimits = {
  fileBytes: 1000,
  sourcePixels: 1_000_000,
  outputDimension: 1000,
  outputPixels: 500_000,
  variants: 2,
  totalOutputPixels: 600_000,
};

describe('imageLimitViolation()', () => {
  it('accepts work inside every bound', () => {
    expect(imageLimitViolation(1000, 1000, [{ maxWidth: 700 }], limits)).to.equal(null);
  });

  it('names the bound that the work exceeds', () => {
    expect(imageLimitViolation(1001, 1000, [{ maxWidth: 10 }], limits)).to.include('source image is 1001x1000');
    expect(imageLimitViolation(100, 100, [{}, {}, {}], limits)).to.include('3 variants');
    expect(imageLimitViolation(100, 100, [{ width: 1001, height: 1 }], limits)).to.include('output is 1001x1');
    expect(imageLimitViolation(1000, 1000, [{ width: 800 }], limits)).to.include('output is 800x800');
    expect(imageLimitViolation(1000, 1000, [{ width: 600 }, { width: 600 }], limits)).to.include('720000 pixels');
  });

  it('measures outputs after the crop', () => {
    const crop = { x: 0, y: 0, width: 0.5, height: 0.5 };
    expect(imageLimitViolation(1000, 1000, [{ crop }], limits)).to.equal(null);
    expect(imageLimitViolation(1000, 1000, [{}], limits)).to.include('output is 1000x1000');
  });
});
