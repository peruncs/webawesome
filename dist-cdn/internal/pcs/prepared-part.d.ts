import type { PcsPreparedPart } from '../../utilities/pcs-upload.js';
export declare const isBlob: (value: unknown) => value is Blob;
export declare const isFile: (value: unknown) => value is File;
/** True for a part that a transport can send. */
export declare function isPreparedPart(value: unknown): value is PcsPreparedPart;
