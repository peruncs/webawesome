// cspell:ignore peruncs

import { expect, oneEvent, waitUntil } from '@open-wc/testing';
import { resetMouse } from '@web/test-runner-commands';
import { html } from 'lit';
import { waitForComponent } from '../../../../../peruncs/test/component-loaded.js';
import { clientFixture, fixtures } from '../../internal/test/fixture.js';
import { dragElement } from '../../internal/test/pointer-utilities.js';
import type WaButton from '../button/button.js';
import type WaRadioGroup from '../radio-group/radio-group.js';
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

const actionButton = (el: WaPcsImageCropper, action: 'apply' | 'cancel' | 'reset') =>
  el.shadowRoot!.querySelector<WaButton>(`[data-action="${action}"]`)!;

const presetGroup = (el: WaPcsImageCropper) => el.shadowRoot!.querySelector<WaRadioGroup>('[part~="presets"]')!;

/** Drags from one point of the frame to another. The points are fractions of the frame, from its top left corner. */
function dragBetween(el: WaPcsImageCropper, selector: string, from: [number, number], to: [number, number]) {
  const rect = el.shadowRoot!.querySelector('.frame')!.getBoundingClientRect();
  const target = el.shadowRoot!.querySelector(selector)!;
  const fire = (type: string, [x, y]: [number, number]) => {
    const event = new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 0,
      pointerId: 7,
      clientX: rect.left + rect.width * x,
      clientY: rect.top + rect.height * y,
    });
    target.dispatchEvent(event);

    return event;
  };
  const down = fire('pointerdown', from);
  fire('pointermove', to);
  fire('pointerup', to);

  return down;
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

waitForComponent('wa-pcs-image-cropper');

describe('<wa-pcs-image-cropper>', () => {
  for (const fixtureFn of fixtures) {
    describe(`with "${fixtureFn.type}" rendering`, () => {
      it('passes accessibility tests without a file', async () => {
        const el = await presetsFixture(fixtureFn);

        await expect(el).to.be.accessible();
      });

      it('renders the viewport, presets and actions parts with disabled controls before a file is ready', async () => {
        const el = await presetsFixture(fixtureFn);

        for (const part of ['viewport', 'presets', 'actions']) {
          expect(el.shadowRoot!.querySelector(`[part~="${part}"]`), part).to.exist;
        }

        expect(actionButton(el, 'apply').disabled).to.equal(true);
        expect(actionButton(el, 'reset').disabled).to.equal(true);
        expect(actionButton(el, 'cancel').disabled).to.equal(false);
        expect(presetGroup(el).disabled).to.equal(true);
        expect(el.crop).to.equal(undefined);
      });

      it('passes accessibility tests with a loaded image', async () => {
        const el = await presetsFixture(fixtureFn);
        await waitForImage(el, await makeImageFile());

        await expect(el).to.be.accessible();
      });

      it('moves focus to the selection through the public focus method', async () => {
        const el = await presetsFixture(fixtureFn);
        await waitForImage(el, await makeImageFile());
        el.focus();

        expect(document.activeElement).to.equal(el);
        expect(el.shadowRoot!.activeElement).to.equal(el.shadowRoot!.querySelector('.selection'));

        const outside = document.createElement('button');
        document.body.append(outside);
        outside.focus();
        el.disabled = true;
        await el.updateComplete;
        el.focus();
        expect(document.activeElement).to.equal(outside);
        outside.remove();
      });

      it('loads a file as a full crop and keeps the original file', async () => {
        const el = await fixtureFn<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
        const file = await makeImageFile();
        await waitForImage(el, file);
        const image = el.shadowRoot!.querySelector<HTMLImageElement>('img.image')!;

        expect(image.src.startsWith('blob:')).to.equal(true);
        expect(el.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
        expect(el.file).to.equal(file);
      });
    });
  }

  describe('cropping behavior', () => {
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

      el.crop = { x: 1, y: 1, width: 1, height: 1 };
      const edge = el.crop!;
      expect(edge.x).to.be.lessThan(1);
      expect(edge.y).to.be.lessThan(1);
      expect(edge.width).to.be.greaterThan(0);
      expect(edge.height).to.be.greaterThan(0);
      expect(edge.x + edge.width).to.be.at.most(1.0001);
      expect(edge.y + edge.height).to.be.at.most(1.0001);

      el.crop = undefined;
      expect(el.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
    });

    it('keeps aspect ratio and bounds when resizing at the image edge', async () => {
      const el = await clientFixture<WaPcsImageCropper>(
        html`<wa-pcs-image-cropper aspect-ratio="1"></wa-pcs-image-cropper>`,
      );
      await waitForImage(el, await makeImageFile(200, 100));
      el.crop = { x: 0.9, y: 0.9, width: 0.1, height: 0.05 };
      const selection = el.shadowRoot!.querySelector<HTMLElement>('.selection')!;

      for (let index = 0; index < 20; index++) {
        key(selection, 'ArrowRight', { shiftKey: true });
      }

      const crop = el.crop!;
      expect(crop.x).to.be.at.least(0);
      expect(crop.y).to.be.at.least(0);
      expect(crop.x + crop.width).to.be.at.most(1.0001);
      expect(crop.y + crop.height).to.be.at.most(1.0001);
      expect(crop.width).to.be.closeTo(crop.height * 0.5, 0.002);
      expect(el.shadowRoot!.querySelector('.selection')!.getAttribute('aria-label')).to.equal('Crop selection');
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

    it('selects presets from a radio group without leaking its events', async () => {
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
      const leaked: string[] = [];
      el.addEventListener('input', event => leaked.push(event.type));
      el.addEventListener('change', event => leaked.push(event.type));
      const group = presetGroup(el);
      const radios = [...group.querySelectorAll('wa-radio')];
      const choose = async (index: number) => {
        radios[index].click();
        await group.updateComplete;
        await el.updateComplete;
      };

      expect(group.value).to.equal('free');

      await choose(2);
      expect(el.aspectRatio).to.equal(1);
      expect(el.crop!.width * 200).to.be.closeTo(el.crop!.height * 100, 0.5);

      await choose(1);
      expect(el.aspectRatio).to.equal(2);
      expect(el.crop!.width * 200).to.be.closeTo(el.crop!.height * 100 * 2, 0.5);

      await choose(0);
      expect(el.aspectRatio).to.equal('free');
      expect(leaked).to.deep.equal([]);
    });

    it('follows the aspect-ratio attribute and treats invalid ratios as free', async () => {
      const el = await clientFixture<WaPcsImageCropper>(
        html`<wa-pcs-image-cropper aspect-ratio="-3"></wa-pcs-image-cropper>`,
      );
      expect(el.aspectRatio).to.equal('free');
      await waitForImage(el, await makeImageFile(200, 100));
      el.setAttribute('aspect-ratio', '1');
      await el.updateComplete;

      expect(el.crop!.width).to.be.closeTo(0.5, 0.001);
      expect(el.crop!.height).to.equal(1);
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
      const applyPromise = oneEvent(el, 'wa-pcs-crop-apply');
      actionButton(el, 'apply').click();
      const applied = await applyPromise;
      expect(applied.detail.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });

      const cancelPromise = oneEvent(el, 'wa-pcs-crop-cancel');
      actionButton(el, 'cancel').click();
      await cancelPromise;
    });

    it('blocks apply and interactions while disabled or with an invalid file', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper disabled></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(100, 100));
      let applies = 0;
      el.addEventListener('wa-pcs-crop-apply', () => applies++);
      el.apply();
      expect(applies).to.equal(0);
      expect(actionButton(el, 'apply').disabled).to.equal(true);

      const invalid = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      invalid.file = new File(['not an image'], 'notes.txt', { type: 'text/plain' });
      await invalid.updateComplete;
      await waitUntil(() => invalid.shadowRoot!.querySelector('[part~="error"]') !== null);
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

    for (const dir of ['ltr', 'rtl']) {
      it(`moves and resizes the selection with pointer drags in ${dir}`, async () => {
        const el = await clientFixture<WaPcsImageCropper>(
          html`<wa-pcs-image-cropper dir=${dir}></wa-pcs-image-cropper>`,
        );
        await waitForImage(el, await makeImageFile(200, 100));
        el.crop = { x: 0.1, y: 0.2, width: 0.4, height: 0.4 };
        await el.updateComplete;

        // The selection covers the same image pixels in both directions, because images do not mirror.
        const frame = el.shadowRoot!.querySelector('.frame')!.getBoundingClientRect();
        const box = el.shadowRoot!.querySelector('.selection')!.getBoundingClientRect();
        expect((box.left - frame.left) / frame.width).to.be.closeTo(0.1, 0.01);

        const down = dragBetween(el, '.selection', [0.3, 0.3], [0.4, 0.5]);
        expect(down.defaultPrevented).to.equal(true);
        expect(el.crop!.x).to.be.closeTo(0.2, 0.01);
        expect(el.crop!.y).to.be.closeTo(0.4, 0.01);
        expect(el.crop!.width).to.equal(0.4);

        await el.updateComplete;
        dragBetween(el, '.handle', [0.6, 0.8], [0.7, 0.7]);
        expect(el.crop!.width).to.be.closeTo(0.5, 0.01);
        expect(el.crop!.height).to.be.closeTo(0.3, 0.01);
        expect(el.crop!.x).to.be.closeTo(0.2, 0.01);
      });
    }

    it('follows a real pointer, also when it leaves the image', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(200, 100));
      const part = (selector: string) => el.shadowRoot!.querySelector(selector)!;
      const { width, height } = part('.frame').getBoundingClientRect();
      const expectCrop = (x: number, y: number, w: number, h: number) => {
        const crop = el.crop!;
        [x, y, w, h].forEach((expected, index) =>
          expect(
            [crop.x, crop.y, crop.width, crop.height][index],
            'x, y, width, height'.split(', ')[index],
          ).to.be.closeTo(expected, 0.02),
        );
      };
      el.crop = { x: 0.1, y: 0.1, width: 0.4, height: 0.4 };
      await el.updateComplete;

      await dragElement(part('.selection'), width * 0.2, height * 0.1);
      expectCrop(0.3, 0.2, 0.4, 0.4);
      await dragElement(part('.selection'), width * 2, 0);
      expectCrop(0.6, 0.2, 0.4, 0.4);
      await dragElement(part('.handle'), width * -0.1, height * 0.1);
      expectCrop(0.6, 0.2, 0.3, 0.5);
      await resetMouse();
    });

    it('ignores drags and keys while disabled', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper disabled></wa-pcs-image-cropper>`);
      await waitForImage(el, await makeImageFile(200, 100));
      el.crop = { x: 0.1, y: 0.1, width: 0.4, height: 0.4 };
      await el.updateComplete;
      dragBetween(el, '.selection', [0.3, 0.3], [0.5, 0.5]);
      key(el.shadowRoot!.querySelector('.selection')!, 'ArrowRight');

      expect(el.crop).to.deep.equal({ x: 0.1, y: 0.1, width: 0.4, height: 0.4 });
    });

    it('revokes every object URL once and ignores events of a replaced image', async () => {
      const { createObjectURL, revokeObjectURL } = URL;
      const created: string[] = [];
      const revoked: string[] = [];
      URL.createObjectURL = blob => {
        created.push(createObjectURL.call(URL, blob));
        return created[created.length - 1];
      };
      URL.revokeObjectURL = url => {
        revoked.push(url);
        revokeObjectURL.call(URL, url);
      };

      try {
        const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
        const other = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
        await waitForImage(other, await makeImageFile(100, 100));
        el.file = await makeImageFile(200, 100, 'image/png', 'first.png');
        await el.updateComplete;
        const staleImage = el.shadowRoot!.querySelector<HTMLImageElement>('img')!;

        el.file = await makeImageFile(120, 180, 'image/png', 'second.png');
        await el.updateComplete;
        staleImage.dispatchEvent(new Event('load'));
        expect(el.crop).to.equal(undefined);
        await waitUntil(() => el.crop !== undefined, 'second image did not load', { timeout: 4000 });
        staleImage.dispatchEvent(new Event('error'));
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector('[part~="error"]')).to.equal(null);
        expect(created).to.have.lengthOf(3);
        expect(revoked).to.deep.equal([created[1]]);

        el.remove();
        await Promise.resolve();
        expect(revoked).to.deep.equal([created[1], created[2]]);
        other.remove();
        await Promise.resolve();
        expect(revoked).to.deep.equal([created[1], created[2], created[0]]);
      } finally {
        Object.assign(URL, { createObjectURL, revokeObjectURL });
      }
    });

    it('loads nothing while it is outside the page, and forgets the crop of another file', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const parent = el.parentElement!;
      const [first, second] = [await makeImageFile(200, 100), await makeImageFile(100, 100)];
      const crop = { x: 0.1, y: 0.2, width: 0.4, height: 0.4 };
      const full = { x: 0, y: 0, width: 1, height: 1 };
      const { createObjectURL } = URL;
      let created = 0;
      URL.createObjectURL = object => {
        created += 1;
        return createObjectURL.call(URL, object);
      };
      const replaceOutside = async (...files: (File | undefined)[]) => {
        await waitForImage(el, first);
        el.crop = crop;
        el.remove();
        await Promise.resolve();
        created = 0;

        for (const file of files) {
          el.file = file;
          await el.updateComplete;
        }

        expect(created, 'outside the page').to.equal(0);
        parent.append(el);
        await el.updateComplete;
      };

      try {
        await replaceOutside(second);
        await waitUntil(() => el.crop !== undefined);
        expect([created, el.crop]).to.deep.equal([1, full]);

        await replaceOutside(undefined);
        expect([created, el.crop]).to.deep.equal([0, undefined]);
        expect(el.shadowRoot!.querySelector('img')).to.equal(null);

        await replaceOutside(second, first);
        await waitUntil(() => el.crop !== undefined);
        expect(el.crop, 'the first file again').to.deep.equal(full);
      } finally {
        URL.createObjectURL = createObjectURL;
      }
    });

    it('keeps the crop when the cropper is moved, and when it is removed and added later', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const crop = { x: 0.1, y: 0.2, width: 0.4, height: 0.4 };
      await waitForImage(el, await makeImageFile(200, 100));
      el.crop = crop;
      const parent = el.parentElement!;
      const image = el.shadowRoot!.querySelector('img');
      const panel = document.createElement('div');
      parent.append(panel);

      panel.append(el);
      await el.updateComplete;
      expect(el.crop, 'moved').to.deep.equal(crop);
      expect(el.shadowRoot!.querySelector('img'), 'the same image').to.equal(image);

      el.remove();
      await Promise.resolve();
      expect(el.crop, 'removed').to.equal(undefined);
      parent.append(el);
      await waitUntil(() => el.crop !== undefined, 'image did not load again', { timeout: 4000 });
      expect(el.crop, 'added again').to.deep.equal(crop);

      el.remove();
      await Promise.resolve();
      parent.append(el);
      await waitForImage(el, await makeImageFile(100, 100));
      expect(el.crop, 'another file').to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
    });

    it('keeps an initial crop assigned for the same file before the image loads', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const file = await makeImageFile(200, 100);
      el.file = file;
      el.crop = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
      await el.updateComplete;
      const apply = actionButton(el, 'apply');
      await waitUntil(() => !apply.disabled, 'image did not load', { timeout: 4000 });
      await el.updateComplete;

      expect(el.crop).to.deep.equal({ x: 0.25, y: 0.25, width: 0.5, height: 0.5 });
    });

    it('discards a pending crop from an earlier file when the file changes', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const first = await makeImageFile(200, 100, 'image/png', 'first.png');
      const second = await makeImageFile(120, 180, 'image/png', 'second.png');
      el.file = first;
      el.crop = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
      await el.updateComplete;
      el.file = second;
      await el.updateComplete;
      const apply = actionButton(el, 'apply');
      await waitUntil(() => !apply.disabled && el.file === second, 'second image did not load', { timeout: 4000 });
      await el.updateComplete;

      expect(el.crop).to.deep.equal({ x: 0, y: 0, width: 1, height: 1 });
    });

    it('preserves a requested crop when replacing a loaded image with different dimensions', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const first = await makeImageFile(200, 100, 'image/png', 'first.png');
      const second = await makeImageFile(120, 180, 'image/png', 'second.png');
      await waitForImage(el, first);

      el.file = second;
      el.crop = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
      expect(el.crop).to.equal(undefined, 'the previous image must not count as ready for the replacement');
      await waitUntil(() => el.crop !== undefined, 'replacement image did not load', { timeout: 4000 });
      await el.updateComplete;

      expect(el.crop).to.deep.equal({ x: 0.25, y: 0.25, width: 0.5, height: 0.5 });
    });

    it('does not apply the previous image crop before a replacement finishes loading', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const first = await makeImageFile(200, 100, 'image/png', 'first.png');
      const second = await makeImageFile(120, 180, 'image/png', 'second.png');
      await waitForImage(el, first);
      el.crop = { x: 0.5, y: 0.5, width: 0.5, height: 0.5 };
      await el.updateComplete;
      const emitted: unknown[] = [];
      el.addEventListener('wa-pcs-crop-apply', event => emitted.push((event as CustomEvent).detail));

      el.file = second;
      el.apply();
      expect(emitted).to.have.lengthOf(0);
      el.crop = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
      el.apply();
      expect(emitted).to.have.lengthOf(0);

      await waitUntil(() => el.crop !== undefined, 'replacement image did not load', { timeout: 4000 });
      await el.updateComplete;
      el.apply();

      expect(emitted).to.have.lengthOf(1);
      expect((emitted[0] as { crop: unknown }).crop).to.deep.equal({ x: 0.25, y: 0.25, width: 0.5, height: 0.5 });
    });

    it('keeps the newest pending crop across rapid file replacement', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const first = await makeImageFile(200, 100, 'image/png', 'first.png');
      const second = await makeImageFile(120, 180, 'image/png', 'second.png');
      const third = await makeImageFile(80, 80, 'image/png', 'third.png');
      await waitForImage(el, first);

      el.file = second;
      el.crop = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
      el.file = third;
      el.crop = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
      await waitUntil(() => el.file === third && el.crop !== undefined, 'third image did not load', { timeout: 4000 });
      await el.updateComplete;

      expect(el.crop).to.deep.equal({ x: 0.1, y: 0.2, width: 0.3, height: 0.4 });
    });

    it('disables the presets while a replacement loads', async () => {
      const el = await clientFixture<WaPcsImageCropper>(html`<wa-pcs-image-cropper></wa-pcs-image-cropper>`);
      const first = await makeImageFile(200, 100, 'image/png', 'first.png');
      const second = await makeImageFile(120, 180, 'image/png', 'second.png');
      el.aspectRatios = CROPPER_PRESETS;
      await waitForImage(el, first);

      expect(presetGroup(el).disabled).to.equal(false);
      el.file = second;
      await el.updateComplete;
      expect(presetGroup(el).disabled).to.equal(true);

      await waitUntil(() => el.crop !== undefined, 'replacement image did not load', { timeout: 4000 });
      await el.updateComplete;
      expect(presetGroup(el).disabled).to.equal(false);
    });
  });
});
