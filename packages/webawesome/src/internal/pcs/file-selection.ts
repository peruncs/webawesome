// File validation shared by `wa-pcs-file-input` and `wa-pcs-file-upload`. Pure and side-effect free.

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
export function fileMatchesAccept(file: File, accept: string | null | undefined): boolean {
  const tokens = (accept ?? '')
    .split(',')
    .map(token => token.trim().toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0) {
    return true;
  }

  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();

  return tokens.some(token => {
    if (token.endsWith('/*')) {
      return type.startsWith(token.slice(0, -1));
    }

    return token.includes('/') ? type === token : name.endsWith(token.startsWith('.') ? token : `.${token}`);
  });
}

/** A limit counts only when it is a finite number above zero. */
const limitOf = (value: number | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : Number.POSITIVE_INFINITY;

/**
 * Applies the same validation to picker, drop and programmatic input. Valid files are accepted in input order up to
 * capacity; rejected files carry a `type`, `size` or `count` reason.
 */
export function validatePcsFiles(files: FileList | readonly File[], limits: PcsFileLimits = {}): PcsFileSelection {
  const maxFileSize = limitOf(limits.maxFileSize);
  const batchCapacity = limits.multiple ? Math.floor(limitOf(limits.maxFiles)) : 1;
  const capacity = Math.min(batchCapacity, Math.max(0, Math.floor(limits.capacity ?? batchCapacity)));
  const accepted: File[] = [];
  const rejected: PcsFileRejection[] = [];

  for (const file of Array.from(files)) {
    if (!fileMatchesAccept(file, limits.accept)) {
      rejected.push({ file, reason: 'type' });
    } else if (file.size > maxFileSize) {
      rejected.push({ file, reason: 'size' });
    } else if (accepted.length >= capacity) {
      rejected.push({ file, reason: 'count' });
    } else {
      accepted.push(file);
    }
  }

  return { accepted, rejected };
}

const REJECTION_TERMS = { type: 'fileTypeNotAllowed', size: 'fileTooLarge', count: 'tooManyFiles' } as const;

/** The label keys that explain a list of rejections, each reason once and always in the same order. */
export function rejectionTerms(rejected: readonly PcsFileRejection[]) {
  const reasons = Object.keys(REJECTION_TERMS) as PcsFileRejectReason[];

  return reasons
    .filter(reason => rejected.some(entry => entry.reason === reason))
    .map(reason => REJECTION_TERMS[reason]);
}
