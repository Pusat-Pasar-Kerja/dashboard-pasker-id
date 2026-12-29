import type { ContentFileProblem, DatasetListItem, ImportPreview, Locale } from '@dashboard/shared'
import type { TFunction } from 'i18next'
import { inLocale } from '../i18n/use-locale'

/**
 * Messages of "Impor dari Berkas" as one text to copy: whoever repairs the file, by hand or with
 * an assistant, gets every place and reason at once, numbered, with the rule to follow.
 */

const numbered = (lines: string[]) => lines.map((line, index) => `${index + 1}. ${line}`)

/** A file this browser could not read: where each problem is and what the check said. */
export function problemsText(t: TFunction, problems: readonly ContentFileProblem[]): string {
  const lines = problems.map((problem) =>
    problem.code === 'IMPORT_BROKEN'
      ? `${problem.where}: ${problem.message}`
      : t(`board.transfer.fix.${problem.code}`),
  )
  return [
    t('board.transfer.fix.intro'),
    t('board.transfer.fix.repair'),
    '',
    ...numbered(lines),
    '',
    t('board.transfer.fix.rule'),
  ].join('\n')
}

/** A file that reads well but does not fit the datasets of this workspace yet. */
export function fitText(
  t: TFunction,
  preview: ImportPreview,
  datasets: readonly DatasetListItem[],
  locale: Locale,
): string {
  const named = (name: string, nameEn: string | null) => `“${inLocale(locale, name, nameEn)}”`
  const here = datasets.map((dataset) => named(dataset.name, dataset.name_en)).join(', ')
  const nameOf = (ref: string) => {
    const match = preview.datasets.find((dataset) => dataset.ref === ref)
    return match ? named(match.name, match.name_en) : `“${ref}”`
  }
  const lines = preview.datasets.flatMap((match) => {
    const name = named(match.name, match.name_en)
    if (!match.chosen) {
      return [
        here
          ? t('board.transfer.fix.noDataset', { name, names: here })
          : t('board.transfer.fix.noDatasetAtAll', { name }),
      ]
    }
    const missing = match.fields
      .filter((field) => !field.found)
      .map((field) => `${inLocale(locale, field.label, field.label_en)} (${field.key})`)
    return [
      ...(missing.length > 0
        ? [t('board.transfer.fix.missing', { name, fields: missing.join(', ') })]
        : []),
      ...match.unlinked.map((ref) =>
        t('board.transfer.fix.unlinked', { name, other: nameOf(ref) }),
      ),
    ]
  })
  return [
    t('board.transfer.fix.fitIntro'),
    t('board.transfer.fix.repair'),
    '',
    ...numbered(lines),
    '',
    t('board.transfer.fix.rule'),
  ].join('\n')
}
