/**
 * Which language the page speaks.
 *
 * `auto` reads the browser's own preference, so a reader who has asked their
 * browser for Vietnamese gets Vietnamese without touching the panel. The two
 * named choices override it.
 */

import { EN } from './en.ts'
import type { Say } from './say.ts'
import { VI } from './vi.ts'

/** What the language control offers. */
export type Lang = 'auto' | 'en' | 'vi'

/** The choices, in the order the control shows them. */
export const LANGS: readonly Lang[] = ['auto', 'en', 'vi']

export const isLang = (v: string | undefined): v is Lang => LANGS.some(lang => lang === v)

/** The catalogue each named language speaks. */
const SPOKEN: Readonly<Record<Exclude<Lang, 'auto'>, Say>> = { en: EN, vi: VI }

/** The language a tag names, with the region it may carry dropped. */
const subtag = (tag: string): string => tag.toLowerCase().split('-')[0]

/**
 * The catalogue to speak in.
 *
 * `preferred` is the list the browser reports, most wanted first. A tag
 * matches on its language subtag alone, so `vi-VN` is Vietnamese, and a list
 * naming no language the page has falls back to English.
 */
export const resolve = (lang: Lang, preferred: readonly string[] = []): Say => {
  if (lang !== 'auto') {
    return SPOKEN[lang]
  }
  for (const tag of preferred) {
    const want = subtag(tag)
    for (const say of Object.values(SPOKEN)) {
      if (subtag(say.tag) === want) {
        return say
      }
    }
  }
  return EN
}
