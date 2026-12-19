import type { BundleDataset, ContentBundle } from '@dashboard/shared'

/** Every dataset something is made of, each once. */
export function bundleDatasetsOf(bundle: ContentBundle): BundleDataset[] {
  const parts =
    bundle.kind === 'STORY'
      ? [...Object.values(bundle.dashboards), ...Object.values(bundle.worksheets)]
      : [bundle]
  const found = new Map<string, BundleDataset>()
  for (const part of parts) {
    for (const dataset of Object.values(part.datasets)) found.set(dataset.id, dataset)
  }
  return [...found.values()]
}
