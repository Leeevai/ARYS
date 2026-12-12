import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DICTIONARIES, type Dict } from './dictionary'
import type { Lang } from './utils'
import type { L, LList } from '../data/events'
import { usePath } from './router'

interface I18n {
  lang: Lang
  dir: 'ltr' | 'rtl'
  t: Dict
  setLang: (l: Lang) => void
  toggle: () => void
  /** pick the current language from a bilingual field */
  p: (v: L) => string
  pl: (v: LList) => string[]
}

const Ctx = createContext<I18n | null>(null)
const KEY = 'arys-lang'

function initialLang(): Lang {
  try {
    const q = new URLSearchParams(window.location.search).get('lang')
    if (q === 'ar' || q === 'en') return q
    const saved = localStorage.getItem(KEY)
    if (saved === 'ar' || saved === 'en') return saved
  } catch {
    /* storage may be blocked */
  }
  return navigator.language?.toLowerCase().startsWith('ar') ? 'ar' : 'en'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  // the admin dashboard is always English, left-to-right
  const admin = usePath().startsWith('/admin')

  useEffect(() => {
    const html = document.documentElement
    html.lang = admin ? 'en' : lang
    html.dir = !admin && lang === 'ar' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem(KEY, lang)
    } catch {
      /* ignore */
    }
  }, [lang, admin])

  const setLang = useCallback((l: Lang) => setLangState(l), [])
  const toggle = useCallback(() => setLangState((l) => (l === 'en' ? 'ar' : 'en')), [])

  const value = useMemo<I18n>(
    () => ({
      lang,
      dir: lang === 'ar' ? 'rtl' : 'ltr',
      t: DICTIONARIES[lang],
      setLang,
      toggle,
      p: (v) => v[lang],
      pl: (v) => v[lang],
    }),
    [lang, setLang, toggle],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useI18n must be used inside I18nProvider')
  return c
}
