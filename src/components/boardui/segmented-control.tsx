/**
 * Segmented control — adapted from BoardUI (MIT),
 * https://www.boardui.com/components/segmented-control
 *
 * BoardUI's behaviour (React Aria ToggleButtonGroup: single selection that
 * can't be emptied, arrow keys move focus, Space/Enter select, a thumb that
 * glides to the selected segment and re-measures on resize, language and
 * direction changes) re-skinned in the ARYS festival style: an ink-outlined
 * pill track with a bold ink thumb.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { ToggleButton as AriaToggleButton, ToggleButtonGroup as AriaToggleButtonGroup } from 'react-aria-components'
import type {
  ToggleButtonGroupProps as AriaToggleButtonGroupProps,
  ToggleButtonProps as AriaToggleButtonProps,
} from 'react-aria-components'
import { useDirection } from './direction'
import { cn } from '../../lib/utils'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export interface SegmentedControlProps extends Omit<AriaToggleButtonGroupProps, 'selectionMode' | 'disallowEmptySelection'> {
  children?: ReactNode
  ref?: Ref<HTMLDivElement>
}

type Thumb = { left: number; top: number; width: number; height: number }

export function SegmentedControl({ className, children, ref, ...props }: SegmentedControlProps) {
  const direction = useDirection()
  const innerRef = useRef<HTMLDivElement>(null)
  const [thumb, setThumb] = useState<Thumb | null>(null)

  useIsomorphicLayoutEffect(() => {
    const el = innerRef.current
    if (!el) return
    const measure = () => {
      const selected = el.querySelector<HTMLElement>('[data-selected]')
      if (selected) {
        setThumb({ left: selected.offsetLeft, top: selected.offsetTop, width: selected.offsetWidth, height: selected.offsetHeight })
      }
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    const observeItems = () => el.querySelectorAll('button').forEach((item) => ro.observe(item))
    observeItems()
    const mo = new MutationObserver(() => {
      observeItems()
      measure()
    })
    mo.observe(el, { attributes: true, childList: true, characterData: true, subtree: true, attributeFilter: ['data-selected'] })
    return () => {
      mo.disconnect()
      ro.disconnect()
    }
  }, [direction])

  const setRefs = (node: HTMLDivElement | null) => {
    innerRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) (ref as { current: HTMLDivElement | null }).current = node
  }

  return (
    <AriaToggleButtonGroup
      ref={setRefs}
      selectionMode="single"
      disallowEmptySelection
      {...props}
      className={(state) =>
        cn(
          'pop-border shadow-pop-sm relative inline-flex items-stretch gap-1 rounded-full bg-paper p-1',
          typeof className === 'function' ? className(state) : className,
        )
      }
    >
      {thumb && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 rounded-full bg-ink transition-[transform,width,height] duration-300 ease-[var(--ease-bounce)]"
          style={{ transform: `translate(${thumb.left}px, ${thumb.top}px)`, width: thumb.width, height: thumb.height }}
        />
      )}
      {children}
    </AriaToggleButtonGroup>
  )
}

export interface SegmentedControlItemProps extends Omit<AriaToggleButtonProps, 'children'> {
  children?: ReactNode
  ref?: Ref<HTMLButtonElement>
}

export function SegmentedControlItem({ className, children, ref, ...props }: SegmentedControlItemProps) {
  return (
    <AriaToggleButton
      ref={ref}
      {...props}
      className={(state) =>
        cn(
          'relative z-10 inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-[14px] font-bold whitespace-nowrap',
          'transition-colors duration-200 outline-none',
          'focus-visible:ring-2 focus-visible:ring-violet focus-visible:ring-offset-2',
          state.isSelected ? 'text-paper' : 'text-ink-soft hover:text-ink',
          state.isDisabled && 'cursor-not-allowed opacity-50',
          typeof className === 'function' ? className(state) : className,
        )
      }
    >
      {children}
    </AriaToggleButton>
  )
}
