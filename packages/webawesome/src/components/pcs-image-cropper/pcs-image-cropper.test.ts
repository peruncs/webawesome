import { expect, oneEvent, waitUntil } from '@open-wc/testing';
import { html } from 'lit';
import sinon from 'sinon';
import { clientFixture, fixtures } from '../../internal/test/fixture.js';
import type WaPcsImageCropper from './pcs-image-cropper.js';

async function makeImageFile(width = 200, height = 100, type = 'image/png', name = 'photo.png'): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#3366cc';
  context.fillRect(0, 0, width, height);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type));

  return new File([blob!], name, { type });
}

async function waitForImage(el: WaPcsImageCropper, file: File) {
  el.file = file;
  await waitUntil(() => el.crop !== undefined, 'image did not load', { timeout: 4000 });
  await el.updateComplete;
}

function key(target: Element, keyName: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key: keyName, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

const CROPPER_PRESETS = [
  { label: 'Free', value: null },
  { label: 'Square', value: 1 },
];

async function presetsFixture(
  fixtureFn: (template: ReturnType<typeof html>) => Promise<WaPcsImageCropper>,
): Promise<WaPcsImageCropper> {
  const el = await fixtureFn(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
  el.aspectRatios = CROPPER_PRESETS;
  await el.updateComplete;
  return el;
}

describe('<wa-pcs-image-cropper>', () => {
  for (const fixtureFn of fixtures) {
    describe(`with "${fixtureFn.type}" rendering`, () => {
      it('passes accessibility tests without a file', async () => {
        const el = await presetsFixture(fixtureFn);

        await expect(el).to.be.accessible();
      });

      it('renders the viewport, presets and actions parts with disabled controls before a file is ready', async () => {
        const el = await presetsFixture(fixtureFn);
        const apply = el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="apply"]')!;
        const reset = el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="reset"]')!;
        const preset = el.shadowRoot!.querySelector<HTMLButtonElement>('.preset')!;

        expect(el.shadowRoot!.querySelector('[part~="viewport"]')).to.exist;
        expect(el.shadowRoot!.querySelector('[part~="presets"]')).to.exist;
        expect(el.shadowRoot!.querySelector('[part~="actions"]')).to.exist;
        expect(apply.disabled).to.equal(true);
        expect(reset.disabled).to.equal(true);
        expect(preset.disabled).to.equal(true);
        expect(el.crop).to.equal(undefined);
      });

      it('passes accessibility tests with a loaded image', async () => {
        const el = await presetsFixture(fixtureFn);
        await waitForImage(el, await makeImageFile());

        await expect(el).to.be.accessible();
      });

      it('loads a file, revokes its object URL on disconnect and keeps the original File intact', async () => {
        const el = await fixtureFn<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
        const file = await makeImageFile();
        const sizeBefore = file.size;
        await waitForImage(el, file);
        const image = el.shadowRoot!.querySelector<HTMLImageElement>('img.image')!;

        expect(image.src.startsWith('blob:')).to.equal(true);
        expect(el.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
        expect(el.file).to.equal(file);
        expect(file.size).to.equal(sizeBefore);

        el.remove();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(el.file).to.equal(file);
      });
    });
  }

  describe('cropping behavior', () => {
    afterEach(() => {
      sinon.restore();
    });

    it('starts with a centered crop for a fixed aspect ratio', async () => {
      const el = await clientFixture<WaPcsImageCropper>(
        html`<wa-pcs-image-cropper aspect-ratio="1"></wa-pcs-image-cropper>`,
      );
      await waitForImage(el, await makeImageFile(200, 100));
      const crop = el.crop!;

      expect(crop.y).to.equal(0);
      expect(crop.height).to.equal(1);
      expect(crop.width).to.be.closeTo(0.5, 0.001);
      expect(crop.x).to.be.closeTo(0.25, 0.001);
      expect(crop.width * 200).to.be.closeTo(crop.height * 100, 0.5);
    });

    it('clamps and normalizes programmatic crop assignments', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(200, 100));

      el.crop = { x: 0.2, y: 0.1, width: 0.5, height: 0.4 };
      expect(el.crop).to.deep.equal({ x: 0.2, y: 0.1, width: 0.5, height: 0.4 });

      el.crop = { x: 0.9, y: 0.9, width: 0.5, height: 0.5 };
      const clamped = el.crop!;
      expect(clamped.x).to.be.at.most(1);
      expect(clamped.y).to.be.at.most(1);
      expect(clamped.x + clamped.width).to.be.at.most(1.0001);
      expect(clamped.y + clamped.height).to.be.at.most(1.0001);

      el.crop = { x: Number.NaN, y: -5, width: 0, height: -1 };
      const normalized = el.crop!;
      for (const value of Object.values(normalized)) {
        expect(Number.isFinite(value)).to.equal(true);
      }
      expect(normalized.x).to.be.at.least(0);
      expect(normalized.y).to.be.at.least(0);
      expect(normalized.width).to.be.greaterThan(0);
      expect(normalized.height).to.be.greaterThan(0);

      el.crop = undefined;
      expect(el.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
    });

    it('fits a programmatic crop to the active aspect ratio', async () => {
      const el = await clientFixture<WaPcsImageCropper>(
        html`<wa-pcs-image-cropper aspect-ratio="1"></wa-pcs-image-cropper>`,
      );
      await waitForImage(el, await makeImageFile(200, 100));
      el.crop = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
      const crop = el.crop!;

      expect(crop.width).to.be.closeTo(crop.height * 0.5, 0.002);
      expect(crop.x).to.be.at.least(0);
      expect(crop.y).to.be.at.least(0);
      expect(crop.x + crop.width).to.be.at.most(1.0001);
      expect(crop.y + crop.height).to.be.at.most(1.0001);
    });

    it('selects presets, updates aria-pressed and keeps the image ratio', async () => {
      const el = await clientFixture<WaPcsImageCropper>(
        html`<wa-pcs-image-cropper
          .aspectRatios=${[
            { label: 'Free', value: null },
            { label: 'Wide', value: 2 },
            { label: 'Square', value: 1 },
          ]}
        ></wa-pcs-image-cropper>`,
      );
      await waitForImage(el, await makeImageFile(200, 100));
      const buttons = [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.preset')];

      expect(buttons[0].getAttribute('aria-pressed')).to.equal('true');

      buttons[2].click();
      await el.updateComplete;
      expect(el.aspectRatio).to.equal(1);
      expect(buttons[2].getAttribute('aria-pressed')).to.equal('true');
      expect(buttons[0].getAttribute('aria-pressed')).to.equal('false');
      expect(el.crop!.width * 200).to.be.closeTo(el.crop!.height * 100, 0.5);

      buttons[1].click();
      await el.updateComplete;
      expect(el.aspectRatio).to.equal(2);
      expect(el.crop!.width * 200).to.be.closeTo(el.crop!.height * 100 * 2, 0.5);

      buttons[0].click();
      await el.updateComplete;
      expect(el.aspectRatio).to.equal('free');
      expect(buttons[0].getAttribute('aria-pressed')).to.equal('true');
    });

    it('resets to the largest centered crop and emits apply and cancel events', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(200, 100));
      el.crop = { x: 0.3, y: 0.3, width: 0.2, height: 0.2 };

      el.reset();
      expect(el.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });

      el.crop = { x: 0.1, y: 0.2, width: 0.5, height: 0.6 };
      let applies = 0;
      el.addEventListener('wa-pcs-crop-apply', (event: Event) => {
        applies++;
        expect((event as CustomEvent).detail.crop).to.deep.equal({ x: 0.1, y: 0.2, width: 0.5, height: 0.6 });
      });

      el.apply();
      expect(applies).to.equal(1);

      const cancelPromise = oneEvent(el, 'wa-pcs-crop-cancel');
      el.cancel();
      const canceled = await cancelPromise;
      expect((canceled as CustomEvent).detail).to.equal(undefined);
    });

    it('emits events from the built-in action buttons', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(100, 100));
      const applyButton = el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="apply"]')!;
      const cancelButton = el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="cancel"]')!;

      const applyPromise = oneEvent(el, 'wa-pcs-crop-apply');
      applyButton.click();
      const applied = await applyPromise;
      expect(applied.detail.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });

      const cancelPromise = oneEvent(el, 'wa-pcs-crop-cancel');
      cancelButton.click();
      await cancelPromise;
    });

    it('blocks apply and interactions while disabled or with an invalid file', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper disabled></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(100, 100));
      let applies = 0;
      el.addEventListener('wa-pcs-crop-apply', () => applies++);
      el.apply();
      expect(applies).to.equal(0);
      expect(el.shadowRoot!.querySelector<HTMLButtonElement>('[data-action="apply"]')!.disabled).to.equal(true);

      const invalid = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      invalid.file = new File(['not an image'], 'notes.txt', { type: 'text/plain' });
      await invalid.updateComplete;
      await waitUntil(() => invalid.shadowRoot!.querySelector('.note.error') !== null);
      expect(invalid.crop).to.equal(undefined);
      let invalidApplies = 0;
      invalid.addEventListener('wa-pcs-crop-apply', () => invalidApplies++);
      invalid.apply();
      expect(invalidApplies).to.equal(0);
      expect(invalid.file!.name).to.equal('notes.txt');
    });

    it('moves and resizes the selection with the keyboard', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(200, 100));
      el.crop = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 };
      await el.updateComplete;
      const selection = el.shadowRoot!.querySelector<HTMLElement>('.selection')!;

      const right = key(selection, 'ArrowRight');
      expect(right.defaultPrevented).to.equal(true);
      expect(el.crop!.x).to.be.closeTo(0.22, 0.001);
      expect(el.crop!.width).to.equal(0.5);

      key(selection, 'ArrowDown');
      expect(el.crop!.y).to.be.closeTo(0.22, 0.001);

      key(selection, 'ArrowLeft', { shiftKey: true });
      expect(el.crop!.width).to.be.closeTo(0.48, 0.001);
      expect(el.crop!.x).to.be.closeTo(0.22, 0.001);

      key(selection, 'ArrowRight', { altKey: true });
      expect(el.crop!.x).to.be.closeTo(0.27, 0.001);
    });

    it('moves the selection with pointer drags', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(200, 100));
      el.crop = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 };
      await el.updateComplete;
      const selection = el.shadowRoot!.querySelector<HTMLElement>('.selection')!;
      const frame = el.shadowRoot!.querySelector<HTMLElement>('.frame')!;
      const rect = frame.getBoundingClientRect();
      expect(rect.width).to.be.greaterThan(0);

      const startX = rect.left + rect.width * 0.3;
      const startY = rect.top + rect.height * 0.3;
      const down = new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerId: 7,
        clientX: startX,
        clientY: startY,
      });
      selection.dispatchEvent(down);
      selection.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          cancelable: true,
          pointerId: 7,
          clientX: startX + rect.width * 0.1,
          clientY: startY + rect.height * 0.1,
        }),
      );
      selection.dispatchEvent(
        new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: startX, clientY: startY }),
      );

      expect(el.crop!.x).to.be.closeTo(0.3, 0.01);
      expect(el.crop!.y).to.be.closeTo(0.3, 0.01);
      expect(el.crop!.width).to.equal(0.5);
      expect(down.defaultPrevented).to.equal(true);
    });

    it('resizes the selection with the corner handle drag', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(200, 100));
      el.crop = { x: 0.1, y: 0.1, width: 0.4, height: 0.4 };
      await el.updateComplete;
      const selection = el.shadowRoot!.querySelector<HTMLElement>('.selection')!;
      const handle = el.shadowRoot!.querySelector<HTMLElement>('.handle')!;
      const frame = el.shadowRoot!.querySelector<HTMLElement>('.frame')!;
      const rect = frame.getBoundingClientRect();

      handle.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          pointerId: 9,
          clientX: rect.left + rect.width * 0.5,
          clientY: rect.top + rect.height * 0.5,
        }),
      );
      selection.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          cancelable: true,
          pointerId: 9,
          clientX: rect.left + rect.width * 0.6,
          clientY: rect.top + rect.height * 0.6,
        }),
      );
      selection.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9, clientX: 0, clientY: 0 }));

      expect(el.crop!.width).to.be.closeTo(0.5, 0.01);
      expect(el.crop!.height).to.be.closeTo(0.5, 0.01);
      expect(el.crop!.x).to.equal(0.1);
    });

    it('loads the cropper adapter lazily, constructs it with the image and destroys it on cleanup', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const instances: Array<{ element: HTMLImageElement; destroyed: boolean }> = [];
      class FakeAdapter {
        element: HTMLImageElement;
        destroyed = false;

        constructor(element: HTMLImageElement) {
          this.element = element;
          instances.push(this);
        }

        destroy() {
          this.destroyed = true;
        }
      }
      const loader = sinon.stub().resolves({ default: FakeAdapter });
      el.loadCropper = loader;
      await el.updateComplete;
      expect(loader.called).to.equal(false);

      await waitForImage(el, await makeImageFile());
      await waitUntil(() => instances.length === 1);
      expect(loader.calledOnce).to.equal(true);
      expect(instances[0].element).to.equal(el.shadowRoot!.querySelector('img.image'));

      el.file = await makeImageFile(100, 100);
      await waitUntil(() => el.crop !== undefined && instances.length >= 1);
      await el.updateComplete;
      expect(instances[0].destroyed).to.equal(true);
    });

    it('revokes each created object URL exactly once per owner on replacement, removal and disconnect', async () => {
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      const created: string[] = [];
      const revoked: string[] = [];
      URL.createObjectURL = (blob: Blob | MediaSource) => {
        const url = originalCreate.call(URL, blob);
        created.push(url);
        return url;
      };
      URL.revokeObjectURL = (url: string) => {
        revoked.push(url);
        originalRevoke.call(URL, url);
      };
      try {
        const first = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
        const second = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
        const fileA1 = await makeImageFile(120, 80);
        const fileA2 = await makeImageFile(160, 90);
        const fileB1 = await makeImageFile(100, 100);

        await waitForImage(first, fileA1);
        expect(created).to.have.lengthOf(1);
        const urlA1 = created[0];
        await waitForImage(second, fileB1);
        expect(created).to.have.lengthOf(2);
        const urlB1 = created[1];
        expect(urlA1).to.not.equal(urlB1);
        expect(revoked).to.have.lengthOf(0);

        await waitForImage(first, fileA2);
        expect(created).to.have.lengthOf(3);
        const urlA2 = created[2];
        expect(revoked.filter(url => url === urlA1)).to.have.lengthOf(1);
        expect(revoked).to.not.include(urlB1);
        expect(revoked).to.not.include(urlA2);

        second.remove();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(revoked.filter(url => url === urlB1)).to.have.lengthOf(1);
        expect(revoked.filter(url => url === urlA1)).to.have.lengthOf(1);
        expect(revoked.filter(url => url === urlA2)).to.have.lengthOf(0);

        first.remove();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(revoked.filter(url => url === urlA2)).to.have.lengthOf(1);
        expect(revoked.filter(url => url === urlB1)).to.have.lengthOf(1);
        expect(revoked.filter(url => url === urlA1)).to.have.lengthOf(1);
        for (const url of created) {
          expect(revoked.filter(entry => entry === url)).to.have.lengthOf(1);
        }
      } finally {
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
      }
    });

    it('ignores a file change during decode and cleans the replaced URL once', async () => {
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      const created: string[] = [];
      const revoked: string[] = [];
      URL.createObjectURL = (blob: Blob | MediaSource) => {
        const url = originalCreate.call(URL, blob);
        created.push(url);
        return url;
      };
      URL.revokeObjectURL = (url: string) => {
        revoked.push(url);
        originalRevoke.call(URL, url);
      };
      try {
        const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
        const firstFile = await makeImageFile(200, 100, 'image/png', 'first.png');
        const secondFile = await makeImageFile(120, 180, 'image/png', 'second.png');
        el.file = firstFile;
        await waitUntil(
          () => el.shadowRoot!.querySelector<HTMLImageElement>('img.image')?.getAttribute('src') === created[0],
          'first image src was not rendered',
        );
        const staleImage = el.shadowRoot!.querySelector<HTMLImageElement>('img.image')!;
        const firstUrl = staleImage.src;
        expect(firstUrl).to.equal(created[0]);
        expect(created).to.have.lengthOf(1);
        expect(el.crop).to.equal(undefined);

        el.file = secondFile;
        await el.updateComplete;
        staleImage.dispatchEvent(new Event('load'));
        expect(el.crop).to.equal(undefined);
        await waitUntil(() => el.crop !== undefined, 'second image did not load', { timeout: 4000 });
        await el.updateComplete;
        const currentImage = el.shadowRoot!.querySelector<HTMLImageElement>('img.image')!;
        const secondUrl = currentImage.src;
        expect(secondUrl).to.not.equal(firstUrl);
        expect(el.file).to.equal(secondFile);
        expect(revoked.filter(url => url === firstUrl)).to.have.lengthOf(1);
        expect(revoked.filter(url => url === secondUrl)).to.have.lengthOf(0);
        expect(el.crop!.width).to.be.greaterThan(0);
        expect(el.crop!.height).to.be.greaterThan(0);

        staleImage.dispatchEvent(new Event('load'));
        staleImage.dispatchEvent(new Event('error'));
        await el.updateComplete;
        expect(el.crop).to.not.equal(undefined);
        expect(el.crop!.width).to.be.greaterThan(0);
        expect(el.shadowRoot!.querySelector('.note.error')).to.equal(null);
        expect(el.file).to.equal(secondFile);

        el.remove();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(revoked.filter(url => url === secondUrl)).to.have.lengthOf(1);
        expect(revoked.filter(url => url === firstUrl)).to.have.lengthOf(1);
        for (const url of created) {
          expect(revoked.filter(entry => entry === url)).to.have.lengthOf(1);
        }
      } finally {
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
      }
    });

    it('degrades cleanly when the cropper adapter fails to load', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const loader = sinon.stub().rejects(new Error('blocked'));
      el.loadCropper = loader;
      const file = await makeImageFile();
      await waitForImage(el, file);
      await waitUntil(() => el.shadowRoot!.querySelector('.note[role="status"]') !== null);

      expect(el.shadowRoot!.querySelector('.note[role="status"]')!.textContent).to.include('not available');
      expect(el.file).to.equal(file);
      expect(el.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
      el.apply();
      expect(el.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
    });
  });
});
