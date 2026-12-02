/**
 * Direction provider — adapted from BoardUI (MIT), https://www.boardui.com/rtl
 *
 * Keeps CSS direction, React Aria keyboard behaviour (arrow keys flip in RTL)
 * and calendar/number formatting in sync with the site language.
 * The `display: contents` boundary leaves the page layout untouched.
 */
import type { HTMLAttributes, ReactNode } from 'react'
import { I18nProvider, useLocale } from 'react-aria-components'
import { cn } from '../../lib/utils'

export type Direction = 'ltr' | 'rtl'

export interface DirectionProviderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'dir' | 'lang' | 'children'> {
  /** BCP 47 language tag. Arabic and Hebrew resolve to RTL. */
  locale: string
  children: ReactNode
}

export function DirectionProvider({ locale, ...props }: DirectionProviderProps) {
  return (
    <I18nProvider locale={locale}>
      <DirectionBoundary {...props} />
    </I18nProvider>
  )
}

function DirectionBoundary({ children, className, ...props }: Omit<DirectionProviderProps, 'locale'>) {
  const { locale, direction } = useLocale()
  return (
    <div {...props} lang={locale.split('-')[0]} dir={direction} className={cn('contents', className)}>
      {children}
    </div>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDirection(): Direction {
  return useLocale().direction
}
