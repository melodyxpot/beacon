export {}

import type { BeaconApi } from '../../electron/preload/index'

declare global {
  interface Window {
    beacon: BeaconApi
  }
}
