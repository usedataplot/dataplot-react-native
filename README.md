<p align="center">
  <a href="https://github.com/usedataplot/dataplot-react-native">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/usedataplot/dataplot-react-native/main/.github/assets/logo-on-dark.png">
      <img alt="DataPlot" src="https://raw.githubusercontent.com/usedataplot/dataplot-react-native/main/.github/assets/logo-on-light.png" width="260">
    </picture>
  </a>
</p>

<h1 align="center">DataPlot for React Native</h1>

<p align="center">Know what people do in your React Native or Expo app, with privacy rules built in.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@usedataplot/react-native"><img alt="npm version" src="https://img.shields.io/npm/v/@usedataplot/react-native?style=flat-square&color=5e6ad2&labelColor=1f2937"></a>
  <a href="https://github.com/usedataplot/dataplot-react-native/actions/workflows/ci.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/usedataplot/dataplot-react-native/ci.yml?branch=main&style=flat-square&label=tests&labelColor=1f2937"></a>
  <a href="https://www.npmjs.com/package/@usedataplot/react-native?activeTab=dependencies"><img alt="No dependencies" src="https://img.shields.io/badge/dependencies-0-5e6ad2?style=flat-square&labelColor=1f2937"></a>
  <a href="https://github.com/usedataplot/dataplot-react-native/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-5e6ad2?style=flat-square&labelColor=1f2937"></a>
</p>

> **Early days.** DataPlot is in development and not open to everybody yet. Until 1.0, a new minor version
> may change the API. The [changelog](https://github.com/usedataplot/dataplot-react-native/blob/main/CHANGELOG.md) says what to do then.

- **No native code.** It works in Expo Go, and there is nothing to link or rebuild.
- **Private by default.** It asks your project what it may collect, before it reads or stores anything.
- **Reliable.** Events survive restarts and lost connections, and are never counted twice.
- **No dependencies.** Written in TypeScript, and no method throws.

## Install

```sh
npm install @usedataplot/react-native @react-native-async-storage/async-storage
```

## Quick start

Do this once, outside your components. The key and the host are on the setup page of your project.

```ts
import AsyncStorage from '@react-native-async-storage/async-storage'
import { identify, initialize, screen, track } from '@usedataplot/react-native'

initialize({ apiKey: 'dp_…', host: 'https://…', storage: AsyncStorage })

screen('Pricing')
track('upgrade_clicked', { plan: 'pro' })
identify('user_123', { plan: 'pro' })
```

On a real phone, `host` must be an address the phone can reach, not `localhost`.

## Events with a name

```ts
track({
  id: 'checkout_completed', // what reports use: never change it
  name: 'Checkout completed', // what your team reads
  description: 'The payment went through',
  properties: { total: 49 },
})
```

`track('checkout_completed', { total: 49 })` does the same without the words. Leave out `id` and it
is made from the name.

## What it collects

Each project has a data policy, chosen in DataPlot under **Data and privacy**: made for the EU,
balanced (the default) or everything, with every setting to change one by one. The SDK asks for it
when it starts. Code can make it stricter, never looser:

```ts
initialize({ apiKey, host, policy: 'eu' })
initialize({ apiKey, host, policy: { location: 'country', technical: false, blocked: ['email'] } })
```

Until it knows the policy, the SDK reads nothing from the device, stores nothing and sends nothing.
What you track in the meantime waits in memory. DataPlot applies the policy again when an event
arrives, and works out the country there.

### Asking for consent

Where the policy asks people first (visitors from Europe, unless you turn that off), nothing is stored or
sent until they agree:

```ts
import { denyConsent, grantConsent, initialize } from '@usedataplot/react-native'

initialize({ apiKey, host, onConsentNeeded: () => showBanner() })

const accept = () => grantConsent() // also sends what waited
const decline = () => denyConsent() // stops, and forgets who they are
```

The answer is remembered. `consent()` says `granted`, `denied`, `needed`, `not_needed` or `unknown`.

A policy helps you follow the law. It does not do it for you: what you must ask and tell people
depends on where they are and what you use the data for.

## Methods

| Method | Does |
|---|---|
| `screen(name)` | Sends `screen_viewed`. Call it from any navigation library |
| `track(event, properties?)` | Records an event. Properties are copied when you call it |
| `identify(userId, traits?)` | Sends `$identify`; later events carry `user_id` |
| `group(groupId, traits?)` | Sends `$group`; later events carry `context.group_id` |
| `reset()` | Forgets the user and group and starts a new anonymous ID. Call it on sign-out |
| `grantConsent()`, `denyConsent()`, `consent()` | The person's answer, and whether to ask |
| `optOut()`, `optIn()`, `hasOptedOut()` | Stops and restarts collection on this device. Remembered |
| `flush()` | Sends everything waiting now |
| `shutdown()` | Sends what is left and stops |
| `configure(options)` | Changes options after `initialize` |
| `debug(on?)` | Logs what the SDK does to the console |

No method throws or rejects, even when the API cannot be reached.

## Options

| Option | Default | |
|---|---|---|
| `apiKey` | required | A project's write key. It is public: it can only send events |
| `host` | required | The address events are sent to. The setup page in DataPlot shows yours |
| `storage` | memory | `AsyncStorage`, or your own with the same three methods. Without it, everybody is new each time the app starts |
| `policy` | the project's | A preset or single settings. Only makes it stricter |
| `remotePolicy` | `true` | Ask DataPlot for the project's policy. When off, only `policy` decides here |
| `onConsentNeeded` | | Called once when this person has to be asked |
| `context` | | Sent with every event, such as `{ app_version: '1.2.0' }` |
| `flushAt` | `20` | Send once this many events are waiting (at most 500) |
| `flushInterval` | `5000` | Send waiting events after this many milliseconds |
| `maxQueueSize` | `1000` | Most events kept while offline; the oldest are dropped first |
| `timeout` | `10000` | Milliseconds before a request is abandoned and retried |
| `debug` | `false` | Log to the console |
| `fetch` | global `fetch` | The function to send with |

## How it sends

- Sends batches of up to 500 events to `POST {host}/v1/events`.
- Retries `5xx`, `408`, `429` (after `Retry-After`) and network errors with exponential
  backoff and jitter, keeping each event's `event_id` so the server can deduplicate.
  `413` splits the batch, `401` stops sending until `configure` gives a new key, `402`
  drops the batch and pauses for five minutes, and other `4xx` drop it.
- Sends what is waiting when the app goes to the background, and keeps what could not be sent.

## Other platforms

There are SDKs for [browsers](https://github.com/usedataplot/dataplot-web),
[Node.js](https://github.com/usedataplot/dataplot-server),
[Swift](https://github.com/usedataplot/dataplot-swift),
[Kotlin](https://github.com/usedataplot/dataplot-kotlin),
[Flutter](https://github.com/usedataplot/dataplot-flutter),
[Python](https://github.com/usedataplot/dataplot-python),
[Go](https://github.com/usedataplot/dataplot-go), [PHP](https://github.com/usedataplot/dataplot-php),
[Ruby](https://github.com/usedataplot/dataplot-ruby),
[Java](https://github.com/usedataplot/dataplot-java),
[.NET](https://github.com/usedataplot/dataplot-dotnet),
[Unity](https://github.com/usedataplot/dataplot-unity) and [Unreal
Engine](https://github.com/usedataplot/dataplot-unreal) too.

## Help and contributing

Found a bug, or missing something? [Open an issue](https://github.com/usedataplot/dataplot-react-native/issues).
Pull requests are welcome: [how to contribute](https://github.com/usedataplot/dataplot-react-native/blob/main/CONTRIBUTING.md).
What changed in each version is in the
[changelog](https://github.com/usedataplot/dataplot-react-native/blob/main/CHANGELOG.md).

## License

[MIT](https://github.com/usedataplot/dataplot-react-native/blob/main/LICENSE)
