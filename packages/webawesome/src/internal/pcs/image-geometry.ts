// Pure image geometry shared by the cropper, `pcs-image-prepare` and the image worker. No DOM, canvas or worker code.

/** Limits a number to a range. Core's `math.js` also loads an ID generator, which the image worker does not need. */
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Requested output size. Exact dimensions win over maximum bounds. */
export interface PcsImageSizeOptions {
  width?: number;
  height?: number;
  maxWidth?: number;
  maxHeight?: number;
}

const EXTENSIONS: Record<string, string> = {
  'image/webp': '.webp',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/avif': '.avif',
  'image/gif': '.gif',
};

/** Replaces the extension of a filename with the one that matches the MIME type. */
export function replaceImageExtension(filename: string, mimeType: string): string {
  const base = (filename || 'image').replace(/\.[a-zA-Z0-9]{1,8}$/, '') || 'image';
  const extension = EXTENSIONS[(mimeType || '').toLowerCase()] ?? '.webp';

  return `${base}${extension}`;
}

/** Normalized crop rectangle: x, y, width and height are fractions (0-1) of the oriented image. */
export interface PcsImageCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Integer pixel rectangle cut from a decoded source image. */
export interface PcsCropSourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** Clamps a fractional crop rectangle to the 0-1 bounds of the source image. */
export function normalizeImageCrop(crop: Partial<PcsImageCrop> | null | undefined): PcsImageCrop {
  if (!crop || typeof crop !== 'object') {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const finite = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const x = clamp(finite(crop.x, 0), 0, 0.999);
  const y = clamp(finite(crop.y, 0), 0, 0.999);
  const width = clamp(finite(crop.width, 1 - x), 0.0001, 1 - x);
  const height = clamp(finite(crop.height, 1 - y), 0.0001, 1 - y);

  return { x, y, width, height };
}

/** Resolves a fractional crop to integer source pixels for `drawImage()`. */
export function cropSourceRect(
  sourceWidth: number,
  sourceHeight: number,
  crop: Partial<PcsImageCrop> | null | undefined,
): PcsCropSourceRect {
  const normalized = normalizeImageCrop(crop);
  const width = Math.max(1, Math.round(sourceWidth));
  const height = Math.max(1, Math.round(sourceHeight));
  const sx = clamp(Math.round(normalized.x * width), 0, Math.max(0, width - 1));
  const sy = clamp(Math.round(normalized.y * height), 0, Math.max(0, height - 1));

  return {
    sx,
    sy,
    sw: Math.max(1, Math.min(width - sx, Math.round(normalized.width * width))),
    sh: Math.max(1, Math.min(height - sy, Math.round(normalized.height * height))),
  };
}

/** The value when it is a finite number above zero, otherwise the fallback. */
const positive = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;

/** Computes the output size from crop dimensions and the requested width/height or max bounds. */
export function computeTargetSize(
  sourceWidth: number,
  sourceHeight: number,
  options: PcsImageSizeOptions = {},
): { width: number; height: number } {
  const sw = Math.max(1, Math.round(sourceWidth));
  const sh = Math.max(1, Math.round(sourceHeight));
  const requestedWidth = Math.round(positive(options.width, 0));
  const requestedHeight = Math.round(positive(options.height, 0));

  if (requestedWidth && requestedHeight) {
    return { width: requestedWidth, height: requestedHeight };
  }

  if (requestedWidth) {
    return { width: requestedWidth, height: Math.max(1, Math.round((sh * requestedWidth) / sw)) };
  }

  if (requestedHeight) {
    return { width: Math.max(1, Math.round((sw * requestedHeight) / sh)), height: requestedHeight };
  }

  const maxWidth = positive(options.maxWidth, Number.POSITIVE_INFINITY);
  const maxHeight = positive(options.maxHeight, Number.POSITIVE_INFINITY);
  const scale = Math.min(maxWidth / sw, maxHeight / sh, 1);

  return {
    width: Math.max(1, Math.round(sw * scale)),
    height: Math.max(1, Math.round(sh * scale)),
  };
}

/** The smallest side of a crop that the user can make, as a fraction of the image. */
const MIN_CROP_SIDE = 0.02;

const FULL_CROP: Readonly<PcsImageCrop> = { x: 0, y: 0, width: 1, height: 1 };

/**
 * Fits a crop to an aspect ratio around its center. `ratio` is width / height of the crop and `imageRatio` is width /
 * height of the image, both in pixels. A `null` ratio only clamps the crop to the image.
 */
export function fitCrop(crop: Partial<PcsImageCrop>, ratio: number | null, imageRatio: number): PcsImageCrop {
  const { x, y, width: wanted, height: free } = normalizeImageCrop(crop);

  if (ratio === null) {
    return { x, y, width: wanted, height: free };
  }

  // The ratio of the fractions, because a crop stores fractions of a side and not pixels.
  const fractionRatio = ratio / imageRatio;
  const width = Math.min(wanted, 1, fractionRatio);
  const height = width / fractionRatio;

  return {
    x: clamp(x + (wanted - width) / 2, 0, 1 - width),
    y: clamp(y + (free - height) / 2, 0, 1 - height),
    width,
    height,
  };
}

/** The largest centered crop with an aspect ratio. */
export const largestCrop = (ratio: number | null, imageRatio: number): PcsImageCrop =>
  fitCrop(FULL_CROP, ratio, imageRatio);

/** Moves a crop by fractions of the image and stops at the edges. */
export function moveCrop(crop: PcsImageCrop, dx: number, dy: number): PcsImageCrop {
  return {
    ...crop,
    x: clamp(crop.x + dx, 0, 1 - crop.width),
    y: clamp(crop.y + dy, 0, 1 - crop.height),
  };
}

/** Resizes a crop from its top left corner by fractions of the image. With a ratio, the width decides. */
export function resizeCrop(
  crop: PcsImageCrop,
  dx: number,
  dy: number,
  ratio: number | null,
  imageRatio: number,
): PcsImageCrop {
  const maxWidth = 1 - crop.x;
  const maxHeight = 1 - crop.y;
  const width = clamp(crop.width + dx, Math.min(MIN_CROP_SIDE, maxWidth), maxWidth);

  if (ratio === null) {
    return { ...crop, width, height: clamp(crop.height + dy, Math.min(MIN_CROP_SIDE, maxHeight), maxHeight) };
  }

  const fractionRatio = ratio / imageRatio;
  const height = Math.min(width / fractionRatio, maxHeight);

  return { ...crop, width: height * fractionRatio, height };
}
