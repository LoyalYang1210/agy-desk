import type { AgyDeskApi } from '../shared/types'

declare global {
  interface Window {
    agyDesk: AgyDeskApi
  }
}

export {}
