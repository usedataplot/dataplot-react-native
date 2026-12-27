import { describeConformance, fakeServer } from '@dataplot/sdk-core/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import pkg from '../package.json' with { type: 'json' }
import { createClient, type DeviceStorage, VERSION } from './index.ts'

const native = vi.hoisted(() => ({
  Platform: {
    OS: 'android',
    Version: 36,
    isPad: false,
    constants: { Brand: 'google', Model: 'Pixel 10', Release: '16' },
  },
  onChange: () => {},
}))
vi.mock('react-native', () => ({
  Appearance: { getColorScheme: () => 'dark' },
  AppState: {
    addEventListener: (_: string, listener: () => void) => {
      native.onChange = listener
      return { remove: () => {} }
    },
  },
  Dimensions: { get: () => ({ width: 411.4, height: 914.3 }) },
  PixelRatio: { get: () => 2.625 },
  Platform: native.Platform,
}))

/** Answers a little later, as AsyncStorage does. */
function slowStorage(kept = new Map<string, string>()) {
  const later = () => new Promise((done) => setTimeout(done, 1))
  const storage: DeviceStorage = {
    async getItem(key) {
      await later()
      return kept.get(key) ?? null
    },
    async setItem(key, value) {
      await later()
      kept.set(key, value)
    },
    async removeItem(key) {
      await later()
      kept.delete(key)
    },
  }
  return { storage, kept, settled: () => new Promise((done) => setTimeout(done, 50)) }
}

const start = (options: Partial<Parameters<typeof createClient>[0]> = {}) => {
  const server = fakeServer()
  const client = createClient({
    apiKey: 'dp_test',
    host: 'http://ingest.test',
    fetch: server.fetch,
    ...options,
  })
  return { server, client }
}

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))

describeConformance(
  { library: 'dataplot-react-native', version: VERSION, publishedVersion: pkg.version },
  (options) => createClient({ ...options, storage: slowStorage().storage }),
)

describe('on a phone', () => {
  it('knows the device', async () => {
    const { server, client } = start()
    client.track('a')
    await client.flush()
    expect(server.events()[0]?.context).toMatchObject({
      platform: 'android',
      device_type: 'phone',
      device_brand: 'google',
      device_model: 'Pixel 10',
      os_name: 'Android',
      os_version: '16',
      screen_width: 411,
      language: expect.any(String),
    })
    expect(server.events()[0]?.context).not.toHaveProperty('color_scheme')
  })

  it('recognizes somebody the next time, and sends what was left', async () => {
    const { storage, settled } = slowStorage()
    const offline = start({
      storage,
      fetch: async (url) => {
        if (String(url).endsWith('/v1/config')) return Response.json({ policy: {} })
        throw new TypeError('offline')
      },
    })
    offline.client.track('a')
    await offline.client.shutdown()
    await settled()
    const { server, client } = start({ storage })
    client.track('b')
    await client.flush()
    expect(server.events().map(({ event }) => event)).toEqual(['a', 'b'])
    expect(server.events()[0]?.anonymous_id).toBe(server.events()[1]?.anonymous_id)
  })

  it('takes a choice made before storage answered over the one kept there', async () => {
    const { storage, kept, settled } = slowStorage(new Map([['dataplot:consent', '"granted"']]))
    const { server, client } = start({ storage })
    client.track('a')
    client.denyConsent()
    await client.flush()
    await settled()
    expect(client.consent()).toBe('denied')
    expect(server.requests).toHaveLength(0)
    expect([...kept]).toEqual([['dataplot:consent', '"denied"']])
  })

  it('sends what waits when the app goes to the background', async () => {
    const { server, client } = start()
    client.track('a')
    native.onChange()
    await vi.waitFor(() => expect(server.events()).toHaveLength(1))
  })
})
