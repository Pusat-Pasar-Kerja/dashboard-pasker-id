import { describe, expect, it } from 'vitest'
import { resources } from '../i18n'
import { SAME_AS, pictureOf } from './pictures'

const FILES = Object.keys(import.meta.glob('./pictures/*/*.webp'))
const namesIn = (lng: string) =>
  FILES.filter((file) => file.startsWith(`./pictures/${lng}/`))
    .map((file) => file.slice(`./pictures/${lng}/`.length, -'.webp'.length))
    .sort()

describe('guide pictures', () => {
  it('has the same pictures in both languages', () => {
    expect(namesIn('id').length).toBeGreaterThan(50)
    expect(namesIn('en')).toEqual(namesIn('id'))
  })

  it('belongs to a step or to a topic without steps', () => {
    const { guide, admin } = resources.id.common
    const topics: Record<string, { title: string; steps?: readonly string[] }> = guide.topic
    const stray = namesIn('id').filter((name) => {
      const [topic = '', step] = name.split('-')
      if (!(topic in topics)) return true
      const steps = topic === 'connection' ? admin.connections.steps : (topics[topic]?.steps ?? [])
      if (step === undefined) return steps.length > 0
      return !/^\d+$/.test(step) || Number(step) < 1 || Number(step) > steps.length
    })
    expect(stray).toEqual([])
  })

  it('shares a picture only where the other step has one', () => {
    for (const [step, other] of Object.entries(SAME_AS)) {
      expect(namesIn('id')).not.toContain(step)
      expect(pictureOf('id', step)).toBeTruthy()
      expect(pictureOf('id', step)).toBe(pictureOf('id', other))
    }
  })

  it('follows the language of the screen', () => {
    expect(pictureOf('en-GB', 'open-1')).toContain('/en/open-1.webp')
    expect(pictureOf('id', 'open-1')).toContain('/id/open-1.webp')
    expect(pictureOf('id', 'open-9')).toBeUndefined()
  })
})
