import { useState, type InputHTMLAttributes } from 'react'
import { Check } from 'lucide-react'
import { checkPhone } from '../lib/phone'
import { useI18n } from '../lib/i18n'
import { cn } from '../lib/utils'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  onChange: (value: string) => void
  /** show the error message under the field (after the first blur or submit) */
  showError?: boolean
  errorClassName?: string
}

/**
 * Phone field: Lebanese numbers the local way (03 123 456, 71 123 456),
 * other countries with their code (+971…). Shows the detected country's flag,
 * a tick once the number is valid, and a friendly hint when it isn't.
 */
export function PhoneInput({ value, onChange, className, showError, errorClassName, id, ...rest }: Props) {
  const { t } = useI18n()
  const [touched, setTouched] = useState(false)
  const check = checkPhone(value)
  const bad = !check.ok && !check.empty && (touched || showError)
  const errId = id ? `${id}-err` : undefined
  return (
    <div className="flex flex-col gap-1">
      <div className="relative" dir="ltr">
        <span aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[20px] leading-none">
          {check.flag}
        </span>
        <input
          {...rest}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          value={value}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? errId : undefined}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => {
            setTouched(true)
            rest.onBlur?.(e)
          }}
          className={cn(className, 'ps-11 pe-10', bad && 'border-cherry')}
        />
        {check.ok && (
          <Check aria-hidden className="absolute top-1/2 right-3.5 size-5 -translate-y-1/2 rounded-full bg-mint p-0.5 text-ink" strokeWidth={3} />
        )}
      </div>
      {bad && (
        <span id={errId} role="alert" className={cn('text-[12.5px] font-semibold text-cherry', errorClassName)}>
          {t.phone.invalid}
        </span>
      )}
    </div>
  )
}
