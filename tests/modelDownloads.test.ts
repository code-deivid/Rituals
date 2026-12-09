import { describe, expect, it } from 'vitest'
import { ModelDownloads } from '@/three/models/modelDownloads'

/** A fetch whose responses are released by hand. */
function controlledFetch() {
  const calls: { url: string; priority: RequestPriority | undefined; finish: () => void }[] = []
  const fetcher = ((url: string, init?: RequestInit) =>
    new Promise<Response>((resolve) => {
      calls.push({
        url,
        priority: init?.priority,
        finish: () => {
          resolve(new Response(new Uint8Array([url.length])))
        },
      })
    })) as unknown as typeof fetch
  return { calls, fetcher }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('ModelDownloads', () => {
  it('downloads urgent files one by one, in order, and background ones only after them', async () => {
    const { calls, fetcher } = controlledFetch()
    const downloads = new ModelDownloads(fetcher)
    downloads.request('/a.glb', true)
    downloads.request('/b.glb', true)
    downloads.request('/c.glb', false)
    downloads.request('/d.glb', false)
    downloads.request('/e.glb', false)
    // The active product gets the whole bandwidth.
    expect(calls.map((call) => call.url)).toEqual(['/a.glb'])

    calls[0]?.finish()
    await settle()
    // The next urgent one, still before any background file.
    expect(calls.map((call) => call.url)).toEqual(['/a.glb', '/b.glb'])
    expect(calls.every((call) => call.priority === 'high')).toBe(true)
    calls[1]?.finish()
    await settle()
    // Then two at a time, at low priority.
    expect(calls.map((call) => call.url)).toEqual(['/a.glb', '/b.glb', '/c.glb', '/d.glb'])
    expect(calls.slice(2).every((call) => call.priority === 'low')).toBe(true)
    calls[2]?.finish()
    await settle()
    expect(calls.at(-1)?.url).toBe('/e.glb')
  })

  it('never downloads a file twice, and raises a queued file to urgent', async () => {
    const { calls, fetcher } = controlledFetch()
    const downloads = new ModelDownloads(fetcher)
    downloads.request('/a.glb', true)
    downloads.request('/b.glb', false)
    downloads.request('/a.glb', true)
    downloads.request('/a.glb', false)
    expect(calls.map((call) => call.url)).toEqual(['/a.glb'])
    downloads.request('/b.glb', true)
    calls[0]?.finish()
    await settle()
    expect(calls.map((call) => [call.url, call.priority])).toEqual([
      ['/a.glb', 'high'],
      ['/b.glb', 'high'],
    ])
  })

  it('gives the file the decoder is waiting for precedence over other urgent ones', async () => {
    const { calls, fetcher } = controlledFetch()
    const downloads = new ModelDownloads(fetcher)
    downloads.request('/a.glb', true)
    downloads.request('/b.glb', true)
    downloads.request('/c.glb', true)
    void downloads.take('/c.glb')
    calls[0]?.finish()
    await settle()
    expect(calls.map((call) => call.url)).toEqual(['/a.glb', '/c.glb'])
  })

  it('hands the bytes over once and then forgets them', async () => {
    const { calls, fetcher } = controlledFetch()
    const downloads = new ModelDownloads(fetcher)
    downloads.request('/a.glb', false)
    expect(downloads.isStarted('/a.glb')).toBe(true)
    const taken = downloads.take('/a.glb')
    expect(downloads.has('/a.glb')).toBe(false)
    calls[0]?.finish()
    expect(new Uint8Array(await taken)).toEqual(new Uint8Array([6]))
    await settle()
    expect(downloads.isStarted('/a.glb')).toBe(false)
  })

  it('reports HTTP errors to whoever takes the file, and nothing to anyone else', async () => {
    const fetcher = (() => Promise.resolve(new Response('', { status: 404 }))) as typeof fetch
    const downloads = new ModelDownloads(fetcher)
    downloads.request('/missing.glb', false)
    await settle()
    await expect(downloads.take('/missing.glb')).rejects.toThrow('404')
    // A failed file that is never taken raises no unhandled rejection.
    downloads.request('/other.glb', false)
    await settle()
  })

  it('stops everything on dispose', async () => {
    const { calls, fetcher } = controlledFetch()
    const downloads = new ModelDownloads(fetcher)
    downloads.request('/a.glb', true)
    downloads.request('/b.glb', false)
    downloads.dispose()
    downloads.request('/c.glb', true)
    expect(calls).toHaveLength(1)
    await expect(downloads.take('/a.glb')).rejects.toThrow()
  })
})
