import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Check, Loader2, Mail, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { ApiError } from '../lib/api'
import { INTEREST_IDS } from '../data/options'
import { navigate } from '../lib/router'
import { cn } from '../lib/utils'
import { burst } from '../lib/hooks'

const inputCls =
  'h-12 w-full rounded-2xl border-[2.5px] border-ink bg-paper px-4 text-[16px] font-medium text-ink outline-none transition-shadow placeholder:text-ink/40 focus:shadow-[4px_4px_0_#7c4dff]'

function Field({ label, hint, children, id }: { label: string; hint?: string; children: ReactNode; id: string }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-2 text-[13px] font-bold text-ink-soft">
        {label}
        {hint && <span className="font-medium text-ink/50">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

export function AuthDialog() {
  const { t, lang, dir } = useI18n()
  const auth = useAuth()
  const ids = useId()
  const open = auth.dialog !== null
  const mode = auth.dialog ?? 'signin'
  const [useCode, setUseCode] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', email: '', password: '', code: '' })
  const [picked, setPicked] = useState<number[]>([])

  useEffect(() => {
    if (!open) {
      setError('')
      setBusy(false)
      setCodeSent(false)
      setForm((f) => ({ ...f, password: '', code: '' }))
    }
  }, [open])

  const done = (name: string, isAdmin: boolean) => {
    auth.closeDialog()
    burst(0.5, 0.35, { particleCount: 70 })
    toast.success(t.auth.welcome(name.split(' ')[0]))
    if (isAdmin) navigate('/admin')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      if (mode === 'register') {
        const u = await auth.register({ name: form.name, email: form.email, password: form.password, interests: picked.map((i) => INTEREST_IDS[i]), lang })
        done(u.name, u.isAdmin)
      } else if (useCode && !codeSent) {
        await auth.requestCode(form.email)
        setCodeSent(true)
        toast(t.auth.codeSent)
      } else if (useCode) {
        const u = await auth.verifyCode(form.email, form.code)
        done(u.name, u.isAdmin)
      } else {
        const u = await auth.login(form.email, form.password)
        done(u.name, u.isAdmin)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  const title = mode === 'register' ? t.auth.createAccount : t.auth.title
  const cta = mode === 'register' ? t.auth.registerCta : useCode ? (codeSent ? t.auth.verify : t.auth.sendCode) : t.auth.signInCta

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && auth.closeDialog()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-ink/50 backdrop-blur-[3px] data-[state=open]:animate-[fade-in_.2s_ease]" />
        <Dialog.Content
          dir={dir}
          data-lenis-prevent
          className="card-pop fixed inset-0 z-[90] m-auto h-fit max-h-[92svh] w-[min(440px,calc(100vw-24px))] overflow-y-auto bg-paper p-5 outline-none data-[state=open]:animate-[pop-in_.28s_var(--ease-bounce)] sm:p-7"
        >
          <Dialog.Close className="btn-pop shadow-pop-sm absolute top-4 size-10 bg-paper ltr:right-4 rtl:left-4" aria-label={t.drawer.close}>
            <X className="size-5" />
          </Dialog.Close>
          <div className="mb-1 inline-flex rounded-full border-[2.5px] border-ink bg-cream p-1 text-[13px] font-bold">
            {(['signin', 'register'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  auth.openDialog(m)
                  setError('')
                }}
                className={cn('rounded-full px-3.5 py-1.5 transition-colors', mode === m ? 'bg-ink text-paper' : 'text-ink-soft hover:text-ink')}
              >
                {m === 'signin' ? t.auth.signIn : t.auth.createAccount}
              </button>
            ))}
          </div>
          <Dialog.Title className="mt-4 font-display text-[1.9rem] leading-tight font-extrabold tracking-tight rtl:tracking-normal">{title}</Dialog.Title>
          <Dialog.Description className="mt-1 text-[15px] text-ink-soft">{mode === 'register' ? t.auth.registerSub : t.auth.sub}</Dialog.Description>

          <form onSubmit={submit} className="mt-5 flex flex-col gap-3.5" noValidate>
            <AnimatePresence initial={false}>
              {mode === 'register' && (
                <motion.div key="name" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  <Field label={t.auth.name} id={`${ids}-name`}>
                    <input id={`${ids}-name`} className={inputCls} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                  </Field>
                </motion.div>
              )}
            </AnimatePresence>
            <Field label={t.auth.email} id={`${ids}-email`}>
              <input
                id={`${ids}-email`}
                className={inputCls}
                type="email"
                inputMode="email"
                autoComplete="email"
                dir="ltr"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </Field>
            {(mode === 'register' || !useCode) && (
              <Field label={t.auth.password} hint={mode === 'register' ? t.auth.passwordHint(auth.minPassword) : undefined} id={`${ids}-pw`}>
                <input
                  id={`${ids}-pw`}
                  className={inputCls}
                  type="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  dir="ltr"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                />
              </Field>
            )}
            {mode === 'signin' && useCode && codeSent && (
              <Field label={t.auth.code} id={`${ids}-code`}>
                <input
                  id={`${ids}-code`}
                  className={cn(inputCls, 'text-center font-display text-2xl tracking-[0.5em]')}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  dir="ltr"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, '') })}
                  required
                />
              </Field>
            )}
            {mode === 'register' && (
              <div>
                <div className="mb-2 text-[13px] font-bold text-ink-soft">{t.auth.interests}</div>
                <div className="flex flex-wrap gap-2">
                  {t.connect.join.options.map((o, i) => {
                    const on = picked.includes(i)
                    return (
                      <button
                        type="button"
                        key={o}
                        aria-pressed={on}
                        onClick={() => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))}
                        className={cn('flex h-9 items-center gap-1 rounded-full border-2 border-ink px-3 text-[13px] font-bold', on ? 'bg-ink text-sun' : 'bg-paper')}
                      >
                        {on && <Check className="size-3.5" strokeWidth={3} />}
                        {o}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-2xl border-2 border-cherry/60 bg-cherry/10 px-3.5 py-2.5 text-[14px] font-semibold text-cherry">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="btn-pop mt-1 h-13 bg-pink py-3 text-[1.05rem] text-white disabled:opacity-80">
              {busy && <Loader2 className="size-5 animate-spin" />}
              {cta}
            </button>

            {mode === 'signin' && (
              <div className="flex flex-col items-center gap-2 text-center text-[13.5px] text-ink-soft">
                {auth.emailCodes && (
                  <button
                    type="button"
                    onClick={() => {
                      setUseCode((v) => !v)
                      setCodeSent(false)
                      setError('')
                    }}
                    className="inline-flex items-center gap-1.5 font-bold text-violet underline-offset-4 hover:underline"
                  >
                    <Mail className="size-4" /> {useCode ? t.auth.orPassword : t.auth.orCode}
                  </button>
                )}
                {!useCode && <span>{t.auth.forgot}</span>}
                <span>
                  {t.auth.noAccount}{' '}
                  <button type="button" onClick={() => auth.openDialog('register')} className="font-bold text-pink underline-offset-4 hover:underline">
                    {t.auth.createAccount}
                  </button>
                </span>
              </div>
            )}
            {mode === 'register' && (
              <p className="text-center text-[13.5px] text-ink-soft">
                {t.auth.haveAccount}{' '}
                <button type="button" onClick={() => auth.openDialog('signin')} className="font-bold text-pink underline-offset-4 hover:underline">
                  {t.auth.signIn}
                </button>
              </p>
            )}
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
