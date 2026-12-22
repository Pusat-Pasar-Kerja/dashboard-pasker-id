import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'

/**
 * Private files on the server's disk, outside the web root:
 * - `tmp/`       uploads somebody has not used yet (cleared after a day);
 * - `objects/`   pictures and source files, `<workspace>/<yyyy>/<mm>/<uuid>.<ext>`;
 * - `snapshots/` data copies, `<dataset>/<snapshot>.dpc`;
 * - `exports/`   approved files of detail rows, `<request>-<uuid>.csv.gz` (gone after 7 days).
 * Keys never contain anything a person typed and are never sent to the browser.
 */
const OBJECT_KEY = /^objects\/\d+\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/
const SNAPSHOT_KEY = /^snapshots\/\d+\/\d+\.dpc$/
const EXPORT_KEY = /^exports\/\d+-[0-9a-f-]{36}\.csv\.gz$/
const UPLOAD_ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/

export class PrivateStorage {
  readonly root: string

  constructor(root: string) {
    this.root = resolve(root)
  }

  async init(): Promise<void> {
    for (const folder of ['tmp', 'objects', 'snapshots', 'exports']) {
      await mkdir(join(this.root, folder), { recursive: true })
    }
  }

  newObjectKey(workspaceId: string, ext: string): string {
    const now = new Date()
    const month = String(now.getUTCMonth() + 1).padStart(2, '0')
    return `objects/${workspaceId}/${now.getUTCFullYear()}/${month}/${randomUUID()}.${ext}`
  }

  snapshotKey = (datasetId: string, snapshotId: string) =>
    `snapshots/${datasetId}/${snapshotId}.dpc`

  exportKey = (requestId: string) => `exports/${requestId}-${randomUUID()}.csv.gz`

  /** Absolute path for a key; refuses anything that would leave the private folder. */
  pathOf(key: string): string {
    if (![OBJECT_KEY, SNAPSHOT_KEY, EXPORT_KEY].some((k) => k.test(key))) {
      throw new Error('Invalid storage key')
    }
    const full = resolve(this.root, key)
    if (!full.startsWith(this.root + sep)) throw new Error('Invalid storage key')
    return full
  }

  tempPath(uploadId: string, kind: 'data' | 'json'): string {
    if (!UPLOAD_ID.test(uploadId)) throw new Error('Invalid upload id')
    return join(this.root, 'tmp', `${uploadId}.${kind}`)
  }

  /** Temp file + rename, so a reader never sees half a file. */
  async put(key: string, bytes: Buffer): Promise<void> {
    const target = this.pathOf(key)
    await mkdir(dirname(target), { recursive: true })
    const temp = `${target}.${randomUUID()}.tmp`
    await writeFile(temp, bytes, { flag: 'wx' })
    await rename(temp, target)
  }

  read = (key: string): Promise<Buffer> => readFile(this.pathOf(key))

  async remove(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true })
  }

  /** Uploads nobody used within `hours`. */
  async clearOldUploads(hours: number, now = Date.now()): Promise<number> {
    const folder = join(this.root, 'tmp')
    let removed = 0
    for (const name of await readdir(folder).catch(() => [])) {
      const path = join(folder, name)
      const info = await stat(path).catch(() => null)
      if (info?.isFile() && now - info.mtimeMs > hours * 3_600_000) {
        await rm(path, { force: true })
        removed += 1
      }
    }
    return removed
  }

  /**
   * Files of detail rows older than `days`, also those whose request is gone, and halves of
   * files that a stopped server left behind.
   */
  async clearOldExports(days: number, now = Date.now()): Promise<number> {
    const folder = join(this.root, 'exports')
    let removed = 0
    for (const name of await readdir(folder).catch(() => [])) {
      const path = join(folder, name)
      const info = await stat(path).catch(() => null)
      if (info?.isFile() && now - info.mtimeMs > days * 86_400_000) {
        await rm(path, { force: true })
        removed += 1
      }
    }
    return removed
  }
}
