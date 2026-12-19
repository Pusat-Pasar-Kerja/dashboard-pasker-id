import type { Pool } from 'mysql2/promise'
import type { AppConfig } from './config/env.js'
import { Refresher } from './data/refresh.js'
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
  return { config, pool, settings, storage, data, refresher, logError }
}
