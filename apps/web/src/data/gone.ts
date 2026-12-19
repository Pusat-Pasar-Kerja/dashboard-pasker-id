import { ApiClientError } from '../services/api-client'

/** Refused and missing look the same to the reader: there is nothing here for them. */
export const isGone = (error: unknown) =>
  error instanceof ApiClientError && (error.status === 404 || error.status === 403)
