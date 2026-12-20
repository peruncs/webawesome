// Checks for files and prepared parts that come from outside: a hook, a worker or a form.

import type { PcsPreparedPart } from '../../utilities/pcs-upload.js';

/** A check that also knows objects of other windows, such as an iframe. `instanceof` knows only this window's class. */
const hasBrand =
  <T>(type: () => { prototype: T }, key: keyof T) =>
  (value: unknown): value is T => {
    try {
      // A native getter throws for every object that the browser did not create as this type.
      Object.getOwnPropertyDescriptor(type().prototype, key)!.get!.call(value);

      return true;
    } catch {
      return false;
    }
  };

export const isBlob = hasBrand<Blob>(() => Blob, 'size');
export const isFile = hasBrand<File>(() => File, 'lastModified');

/** True for a part that a transport can send. */
export function isPreparedPart(value: unknown): value is PcsPreparedPart {
  const part = value as PcsPreparedPart | null | undefined;

  return Boolean(
    part && typeof part.name === 'string' && part.name && typeof part.filename === 'string' && isBlob(part.blob),
  );
}
