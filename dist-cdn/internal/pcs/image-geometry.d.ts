/** Limits a number to a range. Core's `math.js` also loads an ID generator, which the image worker does not need. */
export declare const clamp: (value: number, min: number, max: number) => number;
/** Requested output size. Exact dimensions win over maximum bounds. */
export interface PcsImageSizeOptions {
    width?: number;
    height?: number;
    maxWidth?: number;
    maxHeight?: number;
}
/** Replaces the extension of a filename with the one that matches the MIME type. */
export declare function replaceImageExtension(filename: string, mimeType: string): string;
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
export declare function normalizeImageCrop(crop: Partial<PcsImageCrop> | null | undefined): PcsImageCrop;
/** Resolves a fractional crop to integer source pixels for `drawImage()`. */
export declare function cropSourceRect(sourceWidth: number, sourceHeight: number, crop: Partial<PcsImageCrop> | null | undefined): PcsCropSourceRect;
/** Computes the output size from crop dimensions and the requested width/height or max bounds. */
export declare function computeTargetSize(sourceWidth: number, sourceHeight: number, options?: PcsImageSizeOptions): {
    width: number;
    height: number;
};
/**
 * Fits a crop to an aspect ratio around its center. `ratio` is width / height of the crop and `imageRatio` is width /
 * height of the image, both in pixels. A `null` ratio only clamps the crop to the image.
 */
export declare function fitCrop(crop: Partial<PcsImageCrop>, ratio: number | null, imageRatio: number): PcsImageCrop;
/** The largest centered crop with an aspect ratio. */
export declare const largestCrop: (ratio: number | null, imageRatio: number) => PcsImageCrop;
/** Moves a crop by fractions of the image and stops at the edges. */
export declare function moveCrop(crop: PcsImageCrop, dx: number, dy: number): PcsImageCrop;
/** Resizes a crop from its top left corner by fractions of the image. With a ratio, the width decides. */
export declare function resizeCrop(crop: PcsImageCrop, dx: number, dy: number, ratio: number | null, imageRatio: number): PcsImageCrop;
