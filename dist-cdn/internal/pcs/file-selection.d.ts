/** Why a selected file was rejected. */
export type PcsFileRejectReason = 'type' | 'size' | 'count';
/** One rejected file and the reason. */
export interface PcsFileRejection {
    file: File;
    reason: PcsFileRejectReason;
}
/** Selection limits shared by `wa-pcs-file-input`, `wa-pcs-file-upload` and `add()`. */
export interface PcsFileLimits {
    /** The `accept` attribute value: comma-separated extensions, MIME types or `type/*` wildcards. */
    accept?: string;
    /** Maximum accepted files per selection; omitted or non-positive means unbounded. */
    maxFiles?: number;
    /** Maximum size of one file in bytes; omitted or non-positive means unbounded. */
    maxFileSize?: number;
    /** Single selection accepts at most one file when true is not set. */
    multiple?: boolean;
    /** Overrides the computed capacity (e.g. remaining room in a queue). */
    capacity?: number;
}
/** The outcome of validating one batch of files. Both lists keep the input order. */
export interface PcsFileSelection {
    readonly accepted: readonly File[];
    readonly rejected: readonly PcsFileRejection[];
}
/** Returns true when the file matches the accept list. An empty list accepts every file. */
export declare function fileMatchesAccept(file: File, accept: string | null | undefined): boolean;
/**
 * Applies the same validation to picker, drop and programmatic input. Valid files are accepted in input order up to
 * capacity; rejected files carry a `type`, `size` or `count` reason.
 */
export declare function validatePcsFiles(files: FileList | readonly File[], limits?: PcsFileLimits): PcsFileSelection;
/** The label keys that explain a list of rejections, each reason once and always in the same order. */
export declare function rejectionTerms(rejected: readonly PcsFileRejection[]): ("fileTooLarge" | "fileTypeNotAllowed" | "tooManyFiles")[];
