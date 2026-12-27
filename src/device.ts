import {
  type KeyValueStorage,
  memoryStorage,
  type Platform,
  type Properties,
} from '@dataplot/sdk-core'
import { Appearance, AppState, Dimensions, Platform as Native, PixelRatio } from 'react-native'

export const LIBRARY = 'dataplot-react-native'
/** Kept equal to `version` in package.json by a test. */
export const VERSION = '0.1.1'

/** AsyncStorage, MMKV or anything like them: it may answer right away or later. */
export interface DeviceStorage {
  getItem(key: string): string | null | Promise<string | null>
  setItem(key: string, value: string): unknown
  removeItem(key: string): unknown
}

const KEYS = ['identity', 'opt_out', 'consent', 'session', 'queue'].map(
  (name) => `dataplot:${name}`,
)

/**
 * The core reads storage without waiting, and a phone's can only be read by waiting. So everything
 * is read once, kept in memory, and written through.
 */
export function mirror(device: DeviceStorage): {
  storage: KeyValueStorage
  opening: Promise<void>
} {
  const memory = memoryStorage()
  /** Changed before the device answered: newer than what it will say. */
  const changed = new Set<string>()
  /** One after another, so an older value never lands on top of a newer one. */
  let writing: Promise<unknown> = Promise.resolve()
  const write = (key: string, action: () => unknown) => {
    changed.add(key)
    writing = writing.then(action).catch(() => {})
  }
  const read = async (key: string) => {
    const value = await device.getItem(key)
    if (typeof value === 'string' && !changed.has(key)) memory.setItem(key, value)
  }
  return {
    storage: {
      getItem: memory.getItem,
      setItem(key, value) {
        memory.setItem(key, value)
        write(key, () => device.setItem(key, value))
      },
      removeItem(key) {
        memory.removeItem(key)
        write(key, () => device.removeItem(key))
      },
    },
    opening: Promise.all(KEYS.map((key) => read(key).catch(() => {}))).then(() => {}),
  }
}

/**
 * Everything React Native can tell without another package. The core throws away what the policy
 * does not allow, before anything is stored or sent.
 */
function facts(): Properties {
  const screen = Dimensions.get('screen')
  const window = Dimensions.get('window')
  const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions()
  const system: Properties =
    Native.OS === 'ios'
      ? {
          device_type: Native.isPad ? 'tablet' : 'phone',
          device_brand: 'Apple',
          os_name: Native.isPad ? 'iPadOS' : 'iOS',
        }
      : Native.OS === 'android'
        ? {
            // The usual line between the two: 600 points on the short side.
            device_type: Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone',
            device_brand: Native.constants.Brand,
            device_model: Native.constants.Model,
            os_name: 'Android',
          }
        : {}
  const version = Native.OS === 'android' ? Native.constants.Release : Native.Version
  const known: Properties = {
    ...system,
    os_version: version === undefined ? undefined : String(version),
    screen_width: Math.round(screen.width),
    screen_height: Math.round(screen.height),
    viewport_width: Math.round(window.width),
    viewport_height: Math.round(window.height),
    pixel_ratio: PixelRatio.get(),
    language: locale,
    timezone: timeZone,
    color_scheme: Appearance.getColorScheme() ?? undefined,
    touch: true,
  }
  return Object.fromEntries(Object.entries(known).filter(([, value]) => value !== undefined))
}

export function phone(device: DeviceStorage | undefined): Platform {
  return {
    library: LIBRARY,
    version: VERSION,
    name: Native.OS === 'android' ? 'android' : 'ios',
    ...(device ? mirror(device) : { storage: memoryStorage() }),
    facts,
    attach({ flush }) {
      // The system may stop an app in the background at any moment.
      const subscription = AppState.addEventListener('change', () => void flush())
      return () => subscription.remove()
    },
  }
}
