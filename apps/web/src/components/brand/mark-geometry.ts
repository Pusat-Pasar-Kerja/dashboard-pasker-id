/**
 * Dashboard symbol: three rising round-capped bars and one solid dot that finishes the last
 * one. It follows the Kemnaker hub family (Karirhub, Maganghub, Skillhub, Testboard): thick
 * rounded strokes in one blue plus one teal dot. The last bar with its dot also reads as a
 * person: the figures are about people who work.
 *
 * Mirrored in apps/web/public/favicon.svg and docs/brand/dashboard-mark.svg; brand.test.ts
 * keeps the three the same.
 */
export const MARK_VIEWBOX = '0 0 72 72'
export const MARK_PATH = 'M16 57V45M36 57V31M56 57V38'
export const MARK_STROKE_WIDTH = 12
export const MARK_DOT = { cx: 56, cy: 17, r: 8 } as const
/** Biru Pasker, 5.3:1 on white. */
export const MARK_COLOR = '#1F6CBC'
/** Pasker teal for the dot (decorative). */
export const MARK_ACCENT = '#10A493'
