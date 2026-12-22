import type { Pool } from 'mysql2/promise'
import type { AppConfig } from './config/env.js'
import { LiveRowsReader } from './data/live-rows.js'
import { Refresher } from './data/refresh.js'
import { RowExports } from './data/row-requests.js'
import { DataService } from './data/service.js'
import { TableStore } from './engine/store.js'
import { PrivateStorage } from './files/storage.js'
import type { SettingsService } from './settings/service.js'

/** Everything the routes share. One process, so plain objects in memory are enough. */
export interface Services {
  config: AppConfig
  pool: Pool
  settings: SettingsService
  storage: PrivateStorage
  data: DataService
  refresher: Refresher
  /** Detail rows read straight from large source tables. */
  live: LiveRowsReader
  /** Files of detail rows, built after an administrator approves. */
  exports: RowExports
  logError: (error: unknown) => void
}

export function createServices(
  config: AppConfig,
  pool: Pool,
  settings: SettingsService,
  logError: (error: unknown) => void = (error) => console.error('[dashboard-api]', error),
): Services {
  const storage = new PrivateStorage(config.storageDir)
  const data = new DataService(pool, new TableStore(storage, config.dataCacheBytes))
  const refresher = new Refresher(pool, config, storage, data, settings, logError)
  const live = new LiveRowsReader()
  const exports = new RowExports({ pool, config, data, live }, storage, logError)
  return { config, pool, settings, storage, data, refresher, live, exports, logError }
}
