import { type PcsUploadTransport } from '../../utilities/pcs-upload.js';
/** The settings for the built-in XHR transport. */
export interface PcsXhrOptions {
    action: string;
    method?: 'POST' | 'PUT';
    fieldName?: string;
    fields?: Readonly<Record<string, string>>;
    headers?: Readonly<Record<string, string>>;
    /** Inactivity timeout for the upload body phase in milliseconds. Zero or invalid values disable it. */
    idleTimeoutMs?: number;
}
/**
 * Creates a `PcsUploadTransport` that sends exactly one prepared part with XMLHttpRequest. Headers and fields are copied
 * once, so a request in flight never reads mutable element properties.
 */
export declare function createPcsXhrTransport(options: PcsXhrOptions): PcsUploadTransport;
