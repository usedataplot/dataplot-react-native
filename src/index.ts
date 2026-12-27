import { type ClientOptions, DataplotClient, getShared, setShared } from '@dataplot/sdk-core'
import { type DeviceStorage, phone } from './device.ts'

export {
  type ClientOptions,
  type CollectionRules,
  type ConfigurableOptions,
  type ConsentStatus,
  configure,
  consent,
  type DataplotClient,
  debug,
  denyConsent,
  type EventInfo,
  flush,
  grantConsent,
  group,
  hasOptedOut,
  identify,
  optIn,
  optOut,
  type PolicyPreset,
  type Properties,
  reset,
  shutdown,
  track,
} from '@dataplot/sdk-core'
export { type DeviceStorage, VERSION } from './device.ts'

export interface DataplotOptions extends ClientOptions {
  /**
   * Where the anonymous ID, the person's choice and unsent events are kept: pass `AsyncStorage`, or
   * anything with the same three methods. Without it, everybody is new each time the app starts.
   */
  storage?: DeviceStorage
}

/** A client of your own, for when one per app is not enough (several projects, tests). */
export const createClient = (options: DataplotOptions): DataplotClient =>
  new DataplotClient(options, phone(options.storage))

/**
 * Starts the shared client that `track`, `identify` and the rest use. Do it once, outside your
 * components. Calling it again only changes options such as `apiKey` and `flushAt`.
 */
export function initialize(options: DataplotOptions): DataplotClient {
  const running = getShared()
  if (!running) {
    if (!options.storage) {
      console.warn('[dataplot] pass `storage: AsyncStorage` to recognize people the next time')
    }
    return setShared(createClient(options))
  }
  running.configure(options)
  return running
}

/** Record that somebody opened a screen. Works with any navigation library. */
export function screen(name: string): void {
  getShared()?.track({ id: 'screen_viewed', name: 'Screen viewed' }, { screen: name })
}
