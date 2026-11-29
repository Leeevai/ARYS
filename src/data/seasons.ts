import type { Season } from './events'

export interface SeasonTheme {
  id: Season
  bg: string
  fg: string
  accent: string
  soft: string
  chip: string
}

export const SEASON_THEME: Record<Season, SeasonTheme> = {
  christmas: { id: 'christmas', bg: '#e8344e', fg: '#ffffff', accent: '#ffc83d', soft: '#ffe3e7', chip: '#127a55' },
  ramadan: { id: 'ramadan', bg: '#211a5c', fg: '#fff6dc', accent: '#f7b733', soft: '#e9e5ff', chip: '#18a999' },
  spring: { id: 'spring', bg: '#ff8fc2', fg: '#1e1030', accent: '#a8e94f', soft: '#ffe6f2', chip: '#7c4dff' },
  summer: { id: 'summer', bg: '#ffb21a', fg: '#1e1030', accent: '#22a7ff', soft: '#fff1cc', chip: '#ff3c8e' },
}

export const SEASON_ORDER: Season[] = ['christmas', 'ramadan', 'spring', 'summer']
