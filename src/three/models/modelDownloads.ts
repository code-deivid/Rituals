/**
 * Downloads of the GLB files, separate from their decoding and GPU preparation.
 *
 * Downloading costs the main thread almost nothing, so files can arrive in the
 * background while the page animates; what blocks is decoding them and
 * preparing them for the GPU, which the carousel does later, one model at a
 * time and only in idle moments.
 *
 * - `urgent` files (the products on screen) download one after another, at
 *   high priority, in the order asked (the active product first), and a file
 *   the decoder is already waiting for goes before the rest. One at a time
 *   because the bandwidth is shared: in parallel, the active product would
 *   finish later on a slow network. The decoding of one overlaps the download
 *   of the next;
 * - the others (the ones that may come next) start only when no urgent file is
 *   left, at low priority and two at a time, so they never slow the products
 *   being waited for;
 * - asking again for a file already queued can only raise its priority;
 * - `take` hands the bytes over and forgets them, so a file is kept in memory
 *   only between its download and its decoding.
 */
export class ModelDownloads {
  private readonly entries = new Map<string, Entry>()
  private readonly controller = new AbortController()
  private readonly fetcher: typeof fetch
  private disposed = false

  constructor(fetcher: typeof fetch = (...args) => fetch(...args)) {
    this.fetcher = fetcher
  }

  /** Queues `url` (or raises it to urgent). Safe to call repeatedly. */
  request(url: string, urgent: boolean): void {
    if (this.disposed) return
    const entry = this.entries.get(url)
    if (entry) {
      if (urgent && !entry.urgent) {
        entry.urgent = true
        this.flush()
      }
      return
    }
    this.entries.set(url, createEntry(url, urgent))
    this.flush()
  }

  /**
   * The bytes of `url` (downloading it now if it was never requested). The
   * entry is forgotten: a later `take` downloads again (from the HTTP cache).
   */
  take(url: string): Promise<ArrayBuffer> {
    this.request(url, true)
    const entry = this.entries.get(url)
    if (!entry) return Promise.reject(new Error('Downloads disposed.'))
    // Kept until it finishes, so background files still wait for it.
    entry.taken = true
    if (entry.done) this.entries.delete(url)
    else this.flush()
    return entry.promise
  }

  /** Whether `url` is queued, downloading or downloaded and not yet taken. */
  has(url: string): boolean {
    const entry = this.entries.get(url)
    return Boolean(entry && !entry.taken)
  }

  /** Whether `url` has started downloading (for tests and diagnostics). */
  isStarted(url: string): boolean {
    return this.entries.get(url)?.started ?? false
  }

  dispose(): void {
    this.disposed = true
    this.controller.abort()
    for (const entry of this.entries.values()) {
      if (!entry.started) entry.reject(new Error('Downloads disposed.'))
    }
    this.entries.clear()
  }

  private start(entry: Entry): void {
    entry.started = true
    this.fetcher(entry.url, {
      signal: this.controller.signal,
      priority: entry.urgent ? 'high' : 'low',
    })
      .then((response) => {
        if (!response.ok) throw new Error(`${entry.url}: HTTP ${String(response.status)}`)
        return response.arrayBuffer()
      })
      .then(entry.resolve, entry.reject)
      .finally(() => {
        entry.done = true
        if (entry.taken) this.entries.delete(entry.url)
        this.flush()
      })
  }

  /**
   * Starts what may start: the next urgent file when none is downloading (one
   * the decoder waits for first), or background files when no urgent one is
   * left.
   */
  private flush(): void {
    if (this.disposed) return
    const pending = [...this.entries.values()].filter((entry) => !entry.done)
    const urgent = pending.filter((entry) => entry.urgent)
    if (urgent.length > 0) {
      if (urgent.some((entry) => entry.started)) return
      const next = urgent.find((entry) => entry.taken) ?? urgent[0]
      if (next) this.start(next)
      return
    }
    let running = pending.filter((entry) => entry.started).length
    for (const entry of pending) {
      if (running >= BACKGROUND_CONCURRENCY) return
      if (entry.started) continue
      this.start(entry)
      running++
    }
  }
}

const BACKGROUND_CONCURRENCY = 2

interface Entry {
  url: string
  urgent: boolean
  started: boolean
  done: boolean
  /** Handed over to its user: forgotten as soon as it finishes. */
  taken: boolean
  promise: Promise<ArrayBuffer>
  resolve: (buffer: ArrayBuffer) => void
  reject: (error: unknown) => void
}

function createEntry(url: string, urgent: boolean): Entry {
  let resolve!: (buffer: ArrayBuffer) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<ArrayBuffer>((res, rej) => {
    resolve = res
    reject = rej
  })
  // A failure nobody waits for (a file no longer needed) is not an error.
  promise.catch(() => undefined)
  return { url, urgent, started: false, done: false, taken: false, promise, resolve, reject }
}
