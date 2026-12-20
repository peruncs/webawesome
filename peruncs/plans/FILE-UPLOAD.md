# File upload improvements for @peruncs/webawesome

Engineering plan · 19 December 2026 · [Package goals and compatibility](../README.md) · [Uploader guide](../docs/components/pcs-file-upload.md)

**Goal.** A developer can add an accessible uploader to any page, send ordinary files with HTML alone,
and customize preparation or transfer through typed properties. A native form can use the smaller
`wa-pcs-file-input` independently. Keep `wa-pcs-image-cropper` optional. Each element must work with
direct imports, the existing loader, server rendering and the standard themes.

**Ownership.** The library owns local selection, validation, queue state, user actions, progress and the
default HTTP request. Consumers own endpoint discovery, authorization, business rules, persistence and all
actions after transport success. No consumer repository, account, private fixture or backend is required
to develop, test or release the library.

This is a proposal for the existing components. Links pin the reviewed source. Use the four MIT projects
as design and test references. Implement the selected behavior with TypeScript, Lit, Web Awesome tokens
and existing tooling. Avoid vendor source copies and runtime dependencies. Preserve the upstream build,
manifests, lockfile, loader, themes and event registry. Keep additions isolated so they can retire individually.

Use this markup as the minimum end-to-end example on a page with the standard loader and theme. Point
`/upload` at the local fixture during tests. In the public demo use a simulated transport.

```html
<wa-pcs-file-upload label="Attachments" action="/upload" multiple></wa-pcs-file-upload>
```

Verify manual start, visible progress, cancellation and a successful retry using only the rendered controls.
Keep the picker usable on its own in an ordinary multipart form with no queue, network calls or image code.

## Delivery order

| Review | Design reference | Exit test |
| --- | --- | --- |
| [1. Correct the public contract](#1-fix-the-fork-before-adding-features) | PerunCS `918adfc31` | Failed transports cannot complete. Removing an element detaches it. |
| [2. Isolate transport](#2-upup) | Upup Core 3.4.3 | Independent request options, typed errors and single settlement. |
| [3. Protect the queue](#3-dropzone) | Dropzone 6.3.5 | Canceled work stays canceled. Concurrent instances operate independently. |
| [4. Clarify processing](#4-uppy) | Uppy Core 6.4.0 and XHR 6.0.1 | Stages have explicit responsibilities. Stalled sends can time out. |
| [5. Improve interaction](#5-filepond) | FilePond 5.0.7 | Stable rows, localized validation and predictable focus. |
| [6. Verify a standalone release](#6-release-verification) | PerunCS tooling | Packed package, browser fixtures, generated APIs and examples agree. |

## 1. Fix the fork before adding features

- [ ] **Transport success.** [`runEntry()`](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L609-L730) currently accepts any numeric status from
  a resolved custom transport. After checking that the attempt is current, validate the result before setting
  `completed`. Only integer status 200–299 succeeds. Send one `wa-pcs-upload-error` on failure and no completion.
  Test 199, 200, 204, 299, 300, 403, 500, 0, NaN, a fraction and a missing result. Keep body parsing independent
  of status. Test an abort followed by a late 200.
- [ ] **Native removal.** [`remove(id?)`](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L425-L450) shadows the DOM method. Move queue removal to
  `removeItem(id: string)` and `clearQueue()`. Reuse one private cleanup path. Make an unknown ID a no-op.
  Update [action delegation](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L759-L787), [tests](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.test.ts#L429-L495), the [API guide](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/peruncs/docs/components/pcs-file-upload.md#L56-L65)
  and downstream examples. Inherit native `remove()`. Verify `isConnected === false`, [disconnect cleanup](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L241-L272)
  and no stale completion. Queue-only removal must keep the element connected and send no server deletion.
- [ ] **Compatibility gate.** Search published versions, generated declarations, React consumers, docs and actual
  calls before changing `remove`. If already released, introduce the explicit queue methods first, deprecate the
  conflicting overload, document the breaking transition and switch semantics in a declared breaking release.
  No shim can infer the intended meaning of an old zero-argument call. If unpublished, change it directly.
- [ ] Preserve [public snapshots, hooks and IDs](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/utilities/pcs-upload.ts#L1-L39).
  Existing `add`, `start`, `cancel`, `retry`, `auto`, `concurrency` and event names remain. Keep the same file ID and
  increment the attempt on retry. A user retry starts a fresh attempt from the beginning.

## 2. Upup

**Incorporate the request boundary and failure classification.** The reusable unit is one request with explicit
options. The fork already supports multipart POST and binary PUT.

| Study | Implement in the fork |
| --- | --- |
| [Strategy interface](https://github.com/DevinoSolutions/upup/blob/187a2d04bec764007c1882d9201a011f5a70eb32/packages/core/src/contracts-strategies.ts#L33-L63) and [direct PUT](https://github.com/DevinoSolutions/upup/blob/187a2d04bec764007c1882d9201a011f5a70eb32/packages/core/src/strategies/direct-upload.ts#L9-L68) | Extract [the existing XHR implementation](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L487-L607) into `src/internal/pcs/xhr-upload.ts`. Keep `PcsUploadTransport` as the public extension point. |
| [Typed failures](https://github.com/DevinoSolutions/upup/blob/187a2d04bec764007c1882d9201a011f5a70eb32/packages/core/src/errors.ts#L43-L83) and [refusal handling](https://github.com/DevinoSolutions/upup/blob/187a2d04bec764007c1882d9201a011f5a70eb32/packages/core/src/upload-manager.ts#L214-L239) | Add `PcsUploadError extends Error` to `src/utilities/pcs-upload.ts`. Preserve the existing [event detail](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/events/pcs-upload-error.ts#L1-L15). Provide machine-readable category, optional HTTP status and optional retry delay. Map codes to localized messages. |
| [Conditional pipeline](https://github.com/DevinoSolutions/upup/blob/187a2d04bec764007c1882d9201a011f5a70eb32/packages/core/src/pipeline/engine.ts#L10-L38) | Keep [`createImagePrepare()`](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/utilities/pcs-image-prepare.ts#L468-L534) lazy. Pass ordinary files through unchanged. Run crop, resize and encoding only for requested variants. Keep the existing worker termination and object URL cleanup. |

### Private transport contract

The internal factory separates DOM state from HTTP and makes cleanup testable. Keep it out of the package’s
public API. A consumer can supply `transport` to choose another protocol or endpoint.

```ts
import type { PcsUploadTransport } from '../../utilities/pcs-upload.js'

interface PcsXhrOptions {
  action: string
  method?: 'POST' | 'PUT'
  fieldName?: string
  fields?: Readonly<Record<string, string>>
  headers?: Readonly<Record<string, string>>
  idleTimeoutMs?: number
}

export declare function createPcsXhrTransport(options: PcsXhrOptions): PcsUploadTransport
```

- [ ] Select the custom `transport` first. For the default path, snapshot primitive settings, headers and
  fields before each request. Require exactly one prepared part. Never read mutable element properties
  during an in-flight request.
- [ ] Append POST fields before the file, defaulting to `fieldName = 'file'`. Let the browser supply the multipart
  boundary. For a PUT send the prepared blob, honor supplied header casing and values, and default an absent
  Content-Type to the blob type or `application/octet-stream`. No injected authorization or provider headers.
- [ ] Reject an already-aborted signal before sending. Register the handler before `send` and settle once across
  abort, load, error, timeout and synchronous exceptions. Detach signal and XHR listeners on all paths. Keep
  user aborts distinct from failure. Expose safe, localized failure text instead of directly displaying
  [arbitrary response text](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L48-L76). Keep signed URLs and raw error bodies out of rendered notes.
- [ ] Test using [the existing FakeXHR](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.test.ts#L14-L77) plus a new `pcs-xhr-upload.test.ts`. Check simultaneous
  POST and PUT with different targets, binary body digests, field order, case-insensitive overrides, JSON, plain
  text, empty 204, abort and listener cleanup. Use [Upup’s refusal tests](https://github.com/DevinoSolutions/upup/blob/187a2d04bec764007c1882d9201a011f5a70eb32/packages/core/tests/upload-manager-refusals-are-not-retried.test.ts#L71-L139)
  as scenarios. A 403 sends exactly once.

### Failure ownership

| Observation | Result | Retry policy |
| --- | --- | --- |
| Missing action or invalid part count | Fail with `configuration` before sending. | Wait for a corrected request. |
| Preparation exception | Preserve the thrown Error. Use `preparation` for an invalid preparation result. | No transfer. A user retry runs preparation again. |
| Invalid custom result | Fail with `invalid-result` for missing or malformed HTTP status. | Never infer success from promise resolution. |
| HTTP refusal | `http` with the status. Include a valid Retry-After delay when available. | Report once, including 403 and 429. Retry is explicit. |
| Network failure or stall | `network` or `timeout`. Release the slot and report once. | Never silently replay an uncertain write. |
| Explicit cancellation | AbortError and canceled state. | Suppress the error event. Retry gets a fresh signal. |

Export the error class alongside the existing public types. Use `code` for the categories above,
`status?: number` and `retryAfterMs?: number` for optional information. Preserve errors thrown by
custom hooks. Consumers can narrow library errors to `PcsUploadError` without parsing translated text.

**Leave out** Upup’s server, token service, drive logins, vanilla UI, compression pipeline and persistent
sessions. Its [multipart resume options](https://github.com/DevinoSolutions/upup/blob/187a2d04bec764007c1882d9201a011f5a70eb32/packages/core/src/strategies/multipart-upload.ts#L25-L70) concern pieces of one
object. Defer provider-specific upload strategies until a separate extension can demonstrate a portable
API, compatible server, abort handling and meaningful demand across independent use cases.

## 3. Dropzone

**Incorporate cancellation behavior and bounded request scheduling.** Keep a single queue owner on each surface.

| Study | Target and change |
| --- | --- |
| [File queue](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/dropzone.ts#L1287-L1345) and [chunk concurrency](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/dropzone.ts#L1502-L1521) | Keep [`pump()`](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L457-L485) as the single scheduler. Count preparing and transferring items together. Define `concurrency` as the maximum number of active items. |
| [Abort every active chunk](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/dropzone.ts#L1346-L1386) and [cancellation tests](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/test/unit-tests/all.js#L695-L753) | Keep [attempt and generation guards](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L609-L660). Check again immediately after dispatching the start event. A synchronous event listener can remove or cancel the row before preparation begins. |
| [Upload errors](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/dropzone.ts#L1833-L1852) | Keep error classification separate from scheduling. A failed item must free its slot. Other queued files must continue without retrying successful siblings. |

- [ ] Test five files at concurrency two using deferred preparations and requests. Hold preparation A,
  let B transfer, then complete B. Exactly one new item should start. Keep the original row order even
  if jobs finish out of order. Check `start(id)`, explicit `start()`, automatic mode and two instances.
- [ ] In [`cancel()`](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L352-L391), mark the item canceled before signaling active work. Canceling
  all items must stop queued work before another slot can start. Ignore late progress, failure and success
  from previous attempts. Cover remove, disconnect, reconnect and retry during slow preparation.
- [ ] Adapt [the multi-request abort test](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/test/unit-tests/all.js#L2300-L2321) with a synthetic custom
  transport starting three child operations. Its implementation must forward `ctx.signal` to each, cancel all
  three and emit one terminal event for the item. Document that custom transports own any internal parallelism.
- [ ] Compare [multipart and raw-body behavior](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/dropzone.ts#L1595-L1632) against the private helper
  in step 2. Keep one implementation of the supported HTTP methods.

**Leave out** [file mutation](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/dropzone.ts#L910-L943), [global instances](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/dropzone.ts#L209-L214),
the [body-mounted picker](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/options.ts#L270-L278), preview HTML, automatic chunk retries and
[Dropzone chunk parameters](https://github.com/enyo/dropzone/blob/a0e896a705c356d4ce427d682041f0f47278237e/packages/dropzone/src/options.ts#L395-L416). Keep the existing picker in the Lit shadow tree.
Use separate objects for queue state. Do not add properties to `File`.

## 4. Uppy

**Incorporate processing stages and detection of stalled uploads.** Uppy’s
[processing loop](https://github.com/transloadit/uppy/blob/b1727e554af6e757cf6654ec077bce0a4c9059f3/packages/%40uppy/core/src/Uppy.ts#L2389-L2431) separates preparation, transport and postprocessing.
Reuse that distinction while retaining the simpler public per-item contract.

### Stage contract

| Stage | Component responsibility | Consumer extension |
| --- | --- | --- |
| Select | [`add()`](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L276-L325) accepts files in order, validates limits and returns stable IDs. | Use IDs to track external state. Duplicate names are valid. |
| Prepare | Dispatch start once. Call `prepare(file, ctx)` with the current attempt and abort signal. Validate a nonempty output list. | Optionally resize or transform. Ordinary files need no processing dependency. |
| Transfer | Pass the prepared parts, signal and progress callback to the chosen transport. The default accepts one part. | Use a custom transport for multiple outputs. Report cumulative bytes for the item. |
| Finish | Emit one completed, failed or canceled outcome for a live attempt. Release its slot. | Use the existing completion event to handle application-specific work outside the component. |

- [ ] Test three files at concurrency two with the first callback delayed and the second rejected. The
  third must run as soon as the second settles. Never require the whole selection to finish preparing
  inside a per-file callback. Document that a callback waiting for work in a later slot can deadlock.
- [ ] Keep the existing [aggregate progress](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L789-L829) over active and completed items. State this
  denominator in the docs. Ignore stale reports, clamp invalid values and never divide by zero. Verify
  unknown lengths, zero-byte files and a retry after partial transfer.

### Optional inactivity timeout

- [ ] Model the timer on [`ProgressTimeout`](https://github.com/transloadit/uppy/blob/b1727e554af6e757cf6654ec077bce0a4c9059f3/packages/%40uppy/core/src/utils/ProgressTimeout.ts#L1-L41) and
  [XHR progress handling](https://github.com/transloadit/uppy/blob/b1727e554af6e757cf6654ec077bce0a4c9059f3/packages/%40uppy/core/src/utils/fetcher.ts#L145-L182). Expose `idle-timeout` in milliseconds
  as `idleTimeout` on the uploader and `idleTimeoutMs` on the factory. Default zero disables it. Ignore
  non-positive or non-finite values. Apply it to built-in XHR only. Custom transports own their timers.
- [ ] Arm at send, reset when loaded bytes increase and stop at upload-body completion. Waiting for the
  server’s final response is a separate phase. Clean up on every terminal path. Record the timeout cause
  before aborting XHR so a synchronous abort callback cannot convert a failure into a user cancellation.
- [ ] With fake time cover no first progress, repeated identical progress, slow advancing bytes, slow server
  response after body completion, user cancel near expiry and late callbacks after a successful retry.
  Use [queue tests](https://github.com/transloadit/uppy/blob/b1727e554af6e757cf6654ec077bce0a4c9059f3/packages/%40uppy/core/test/utils/RateLimitedQueue.test.ts#L27-L112) for concurrency scenarios.

**Leave out** the Uppy plugin registry, Dashboard, shared store, remote pickers, Companion and blanket retry
defaults. Defer [tus resume](https://github.com/transloadit/uppy/blob/b1727e554af6e757cf6654ec077bce0a4c9059f3/packages/%40uppy/tus/src/index.ts#L514-L537) and [S3 multipart](https://github.com/transloadit/uppy/blob/b1727e554af6e757cf6654ec077bce0a4c9059f3/packages/%40uppy/aws-s3/src/index.ts#L110-L125)
until a real service requires them. A retry starts a fresh attempt. Resume requires a persisted server offset
or part list, identity checks and separate user controls.

## 5. FilePond

**Incorporate item feedback, keyboard recovery and resource ownership.** Use the existing Lit templates,
named parts and translation controller. Keep the standalone picker form-associated and the uploader
independent of form submission. Keep image previews opt-in through composition.

| Study | Target and change |
| --- | --- |
| [Size validation](https://github.com/pqina/filepond/blob/5cdee7c3d52288c1a668dc3f116745b5ec11b344/src/extensions/file-size-validator.ts#L14-L52) and [Uppy single vs aggregate restrictions](https://github.com/transloadit/uppy/blob/b1727e554af6e757cf6654ec077bce0a4c9059f3/packages/%40uppy/core/src/Restricter.ts#L81-L173) | Keep [`validatePcsFiles`](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/utilities/pcs-upload.ts#L103-L148) as the only validator. Check type, bytes and remaining capacity in input order. Use the same rules for selection, drop and `add()`. |
| [Entry status and locale mapping](https://github.com/pqina/filepond/blob/5cdee7c3d52288c1a668dc3f116745b5ec11b344/src/elements/FilePondEntryList/components/EntryStatus/index.svelte#L34-L78) | In [`render()`](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L910-L1005) key rows by ID using Lit `repeat`. Preserve `role="group"`, filename and attempt-specific `aria-describedby`. Keep a rejection note separate from a failed transfer. |
| [Object URL lifecycle](https://github.com/pqina/filepond/blob/5cdee7c3d52288c1a668dc3f116745b5ec11b344/src/extensions/object-url-resource.ts#L10-L49) | Test [cropper cleanup](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-image-cropper/pcs-image-cropper.ts#L310-L330). Each owner revokes its own URLs on replacement, removal or disconnect. Plain uploads never create previews. |
| [Scheduler abort tests](https://github.com/pqina/filepond/blob/5cdee7c3d52288c1a668dc3f116745b5ec11b344/test/core/taskScheduler.test.js#L132-L171) | Test that late validation, crop, worker or transport results cannot restore a removed row or advance a canceled batch. Reuse the existing attempt and generation guards. |

### Interaction work

- [ ] **One decision per selection.** The [inner picker](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-input/pcs-file-input.ts#L289-L324) can reject invalid files before
  [the outer queue](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L276-L320) rejects excess valid files. Add an internal, property-only capacity
  input to the composed picker if needed, passing zero explicitly when full. Recompute remaining capacity
  from the live queue at selection time. Share the calculation with `add()`. Never use `max-files="0"` to
  mean full, since zero means unlimited. A mixed selection produces one rejection event with each rejected
  file and reason once. An all-invalid selection leaves existing items unchanged.
- [ ] **Keep feedback visible.** The [picker change handler](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L735-L753) clears its selection, which
  also clears its rejection display. Retain a localized summary of the last selection in the uploader until
  the next selection or clear. Listen to the original composed rejection event without redispatching it.
  Use filenames for readable text and stable IDs for matching. Clear stale descriptions on retry or removal.
- [ ] **Action labels and focus.** [The start and cancel buttons](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L950-L991) reuse past-tense status
  messages. Add action-specific terms in [the PerunCS catalog](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/internal/pcs/catalog.ts#L185-L195)
  for English and Bulgarian. Keep existing status terms for announcements. When the focused action disappears,
  move focus after `updateComplete` to the next enabled action in that row, then the next row, previous row,
  or [picker](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-input/pcs-file-input.ts#L235-L243). Do not move focus when the user is elsewhere.
- [ ] **Progress.** In [the progress calculation](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L789-L829) and [markup](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.ts#L889-L945), distinguish
  unknown progress from zero. Omit `aria-valuenow` while preparing or indeterminate. Treat the prepared blob
  sum as an estimate until transport progress is available. A callback without a reliable total must be able
  to clear it. Keep known zero-byte completion at 100%. Verify byte weighting with a 1 KiB and a 9 KiB file.
  Announce transitions once, without live announcements for every progress event.
- [ ] **Optional preview.** Add a separate documentation example composing the picker and cropper with
  browser-local image data. Leave custom previews to consumers. Test two independent instances, a file
  change during decode and exactly one revoke per created URL. Importing the uploader must never load the
  cropper, worker or codec.

**Leave out** [FilePond element registration](https://github.com/pqina/filepond/blob/5cdee7c3d52288c1a668dc3f116745b5ec11b344/src/elements/FilePondDefault/index.ts#L523-L551), Svelte
views, the scheduler, a global extension registry, automatic image editing and
[store and restore endpoints](https://github.com/pqina/filepond/blob/5cdee7c3d52288c1a668dc3f116745b5ec11b344/src/extensions/form-post-store.ts#L48-L75). Local queue removal never
implies a remote delete. Defer sorting unless a consumer requires it and keyboard reordering is specified.

## 6. Release verification

| Test location | Required evidence |
| --- | --- |
| [Picker tests](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-input/pcs-file-input.test.ts#L139-L230) and [queue tests](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.test.ts#L694-L781) | One slot remaining, one invalid file and two valid files yield one addition and one event containing two rejections. Repeat via picker, drop and `add()`. Cover same-file reselection and form reset. |
| [Transport and progress tests](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/packages/webawesome/src/components/pcs-file-upload/pcs-file-upload.test.ts#L496-L693), new `pcs-xhr-upload.test.ts` and [loopback fixture](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/peruncs/fixtures/upload-server.mjs#L77-L159) | Test 2xx, 403, 429, 500, socket loss, delayed response, cancellation, retry and exact bytes. Use fake time for stalled sends. A delayed server response alone does not simulate stalled outbound bytes. |
| [Hydration fixture](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/peruncs/fixtures/hydration/pcs-file-upload.mjs#L1-L62) | Retain one start and one completion on both initial load and reload. Exercise late insertion and detachment with an in-flight upload. |
| Public consumer fixture | Load a plain HTML multipart form, an independent upload to a local endpoint and a second uploader with a synthetic custom transport. Check each can be removed without disturbing the others. |

### Merge checklist

1. Add the failing regression tests before each behavior change. Keep public utilities in `src/utilities/pcs-*.ts`,
   private helpers in `src/internal/pcs/` and component code beside the tests. Check TypeScript declarations,
   generated React handlers, manifest attributes and parts. Keep the private transport out of public examples
   and generated exports. Leave generated artifacts untracked.
2. Run [the existing verification workflow](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/.github/workflows/peruncs-verify.yml#L104-L145) in the fork.
   After a full build, run the focused commands below from `packages/webawesome`. The `pcs-xhr-upload` group
   requires the tests proposed in section 2. Require Chromium and Firefox checks plus release WebKit coverage.
3. Verify SSR import in Node and both package trees from a packed consumer. Check CSS parts, hydration,
   event types and localization. Use [the Core comparison](https://github.com/peruncs/webawesome/blob/918adfc3171d0eede5726b920b00e1abde4a0a9d/peruncs/scripts/compare-core.mjs) to check
   that a Core-only page loads no new upload code. Check the picker-only case separately. Confirm that
   plain upload loads no third-party uploader, image worker, encoder or preview module.
4. Update the additions-only Pages examples for native form submission, built-in HTTP transport and a
   simulated custom transport. Use generated files and local fakes. Never send visitors’ documents to a
   public demo endpoint. Document cleanup, cancellation, errors, the supported release and any migration.
5. Run the normal package and CDN verification jobs. Publish through the existing versioning workflow.
   Track the change and compatibility notes in the fork. Consumer adoption schedules are independent.

```sh
set -eu
npm run test:parts
for group in pcs-upload pcs-file-input pcs-file-upload pcs-xhr-upload pcs-image-prepare pcs-image-cropper
do
  CSR_ONLY=true SSR_ONLY=false npx --no-install web-test-runner --group "$group"
  CSR_ONLY=false SSR_ONLY=true npx --no-install web-test-runner --group "$group"
done
```

**Done** means a clean checkout passes standalone tests, plain HTML handles ordinary files,
typed callbacks support custom workflows and the public API stays independent of the four reference libraries.
