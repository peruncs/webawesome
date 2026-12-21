import { type PcsImageCrop } from '../internal/pcs/image-geometry.js';
import { type PcsImageLimits } from '../internal/pcs/image-processing.js';
import type { PcsUploadContext, PcsUploadPrepare } from './pcs-upload.js';
/** One prepared output variant. */
export interface PcsImageVariant {
    name: string;
    maxWidth?: number;
    maxHeight?: number;
    width?: number;
    height?: number;
    mimeType?: string;
    quality?: number;
}
/** Host-supplied AVIF encoder adapter. Keeps WASM loading under the host's control. */
export interface PcsAvifEncoder {
    (blob: Blob, options: {
        quality: number;
        signal?: AbortSignal;
    }): Promise<Blob>;
}
/** Options for `createImagePrepare()`. */
export interface PcsImagePrepareOptions {
    /** Explicit worker script URL (or cross-origin URL, bootstrapped through a short module Blob). */
    workerUrl?: string;
    /** Host worker factory; takes priority over `workerUrl`. */
    createWorker?: () => Worker;
    maxWidth?: number;
    maxHeight?: number;
    width?: number;
    height?: number;
    quality?: number;
    mimeType?: string;
    crop?: PcsImageCrop;
    /** Crops keyed by queue item ID (from `PcsUploadContext.id`). */
    crops?: Record<string, PcsImageCrop>;
    /** Resolves a crop from the queue context when `crops` has no entry. */
    getCrop?: (ctx: PcsUploadContext & {
        file: File;
    }) => PcsImageCrop | undefined;
    variants?: readonly PcsImageVariant[];
    /** Milliseconds to wait for the worker before it is terminated and the fallback runs. Default 30000; 0 waits forever. */
    workerTimeout?: number;
    /** Bounds for the main-thread fallback. Work above a bound fails with `PcsImagePrepareError`. */
    mainThreadLimits?: Partial<PcsImageLimits>;
    /** Optional AVIF support. Without an encoder, requests fall back to WebP unless disabled. */
    avif?: {
        encoder?: PcsAvifEncoder;
        fallbackToWebP?: boolean;
    };
}
export type { PcsImageCrop } from '../internal/pcs/image-geometry.js';
export type { PcsImageLimits } from '../internal/pcs/image-processing.js';
/** Recoverable preparation failure. */
export declare class PcsImagePrepareError extends Error {
    constructor(message: string);
}
/**
 * Creates a `PcsUploadPrepare` that crops, resizes and encodes images through the fork's module worker,
 * with a bounded main-thread fallback. Without any transform option the original file is returned
 * unchanged and no worker is created.
 */
export declare function createImagePrepare(options?: PcsImagePrepareOptions): PcsUploadPrepare;
