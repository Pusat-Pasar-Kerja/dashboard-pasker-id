import { UPLOAD_LIMITS } from '@dashboard/shared'

/** What the server accepts; checked first, so nobody waits for an upload that will be refused. */
export const ACCEPTED = '.csv,.txt,.xlsx'

export type FileProblem = 'TYPE' | 'OLD_EXCEL' | 'EMPTY' | 'TOO_LARGE'

const limitOf = (filename: string): number =>
  /\.xlsx$/i.test(filename) ? UPLOAD_LIMITS.xlsxBytes : UPLOAD_LIMITS.csvBytes

export function fileProblem(file: {
  name: string
  size: number
}): { code: FileProblem; limit: number } | null {
  const limit = limitOf(file.name)
  if (/\.xls[bm]?$/i.test(file.name)) return { code: 'OLD_EXCEL', limit }
  if (!/\.(csv|txt|xlsx)$/i.test(file.name)) return { code: 'TYPE', limit }
  if (file.size === 0) return { code: 'EMPTY', limit }
  return file.size > limit ? { code: 'TOO_LARGE', limit } : null
}
