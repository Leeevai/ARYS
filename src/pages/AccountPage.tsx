import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Check, KeyRound, LayoutDashboard, Loader2, LogOut, ShieldCheck, Trash2 } from 'lucide-react'
import { PaintLogo } from '../components/PaintLogo'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { api, ApiError } from '../lib/api'
import { Link, navigate } from '../lib/router'
import { INTEREST_IDS } from '../data/options'
import { cn } from '../lib/utils'
import { PhoneInput } from '../components/PhoneInput'
import { checkPhone, formatPhone } from '../lib/phone'

const inputCls =
  'h-12 w-full rounded-2xl border-[2.5px] border-ink bg-paper px-4 text-[16px] font-medium text-ink outline-none transition-shadow placeholder:text-ink/40 focus:shadow-[4px_4px_0_#7c4dff]'

function Card({ title, icon, children, className }: { title: string; icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('card-pop bg-paper p-5 sm:p-6', className)}>
      <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-extrabold">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  )
}

export default function AccountPage() {
  const { t, dir, toggle } = useI18n()
  const { user, loading, openDialog, logout, setUser, freshCodeLogin } = useAuth()
  const ids = useId()
  const Back = dir === 'rtl' ? ArrowRight : ArrowLeft
  const [profile, setProfile] = useState({ name: '', phone: '', lang: 'en' as 'en' | 'ar', interests: [] as string[] })
  const [pw, setPw] = useState({ current: '', next: '' })
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (user) setProfile({ name: user.name, phone: formatPhone(user.phone), lang: user.lang, interests: user.interests })
  }, [user])

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    const phone = checkPhone(profile.phone)
    if (!phone.ok && !phone.empty) {
      toast.error(t.phone.invalid)
      return
    }
    setBusy('profile')
    try {
      const d = await api<{ user: typeof user }>('/api/me', { method: 'PATCH', body: { ...profile, phone: phone.ok ? phone.e164 : null } })
      setUser(d.user)
      toast.success(t.account.saved)
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setBusy(null)
    }
  }

  const savePassword = async (e: FormEvent) => {
    e.preventDefault()
    setBusy('password')
    try {
      await api('/api/me/password', { method: 'POST', body: { current: pw.current, password: pw.next } })
      setPw({ current: '', next: '' })
      toast.success(t.account.passwordChanged)
      if (user && !user.hasPassword) setUser({ ...user, hasPassword: true })
    } catch (err) {
      toast.error((err as ApiError).message)
    } finally {
      setBusy(null)
    }
  }

  const deleteAccount = async () => {
    if (!window.confirm(t.account.confirmDelete)) return
    setBusy('delete')
    try {
      await api('/api/me', { method: 'DELETE' })
      setUser(null)
      toast(t.account.deleted)
      navigate('/')
    } catch (err) {
      toast.error((err as ApiError).message)
      setBusy(null)
    }
  }

  return (
    <div className="min-h-svh bg-cream">
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 pt-5">
        <Link to="/" aria-label="ARYS" className="rounded-full">
          <PaintLogo variant="outline" className="h-9" resolution={0.9} seed={3.1} />
        </Link>
        <div className="flex items-center gap-2">
          <button onClick={toggle} className="btn-pop shadow-pop-sm h-10 min-w-12 bg-paper px-3 text-sm">
            {t.nav.lang}
          </button>
          <Link to="/" className="btn-pop shadow-pop-sm h-10 bg-sun px-4 text-sm">
            <Back className="size-4" /> {t.account.back}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-8 pb-16">
        {loading ? (
          <div className="card-pop h-48 animate-pulse bg-paper/70" />
        ) : !user ? (
          <div className="card-pop flex flex-col items-center gap-4 bg-paper p-10 text-center">
            <p className="text-lg font-semibold">{t.account.signInNeeded}</p>
            <button onClick={() => openDialog('signin')} className="btn-pop h-12 bg-pink px-6 text-white">
              {t.auth.signIn}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="card-pop relative overflow-hidden bg-violet p-6 text-white sm:p-8">
              <div className="dot-grid pointer-events-none absolute inset-0 opacity-25" style={{ ['--dot' as string]: '#fff' }} />
              <div className="relative flex items-center gap-4">
                <span className="grid size-16 shrink-0 place-items-center rounded-full border-[2.5px] border-ink bg-sun font-display text-3xl font-extrabold text-ink">
                  {user.name.trim().charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h1 className="font-display text-3xl leading-tight font-extrabold">{t.account.hello(user.name.split(' ')[0])}</h1>
                  <p className="truncate text-white/80" dir="ltr">
                    {user.email ?? formatPhone(user.phone)}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[12px] font-bold">
                    {user.isSuper ? <ShieldCheck className="size-3.5" /> : null}
                    {user.isSuper ? t.account.superRole : user.isAdmin ? t.account.adminRole : t.account.member}
                  </span>
                  {user.email && user.emailVerified && (
                    <span className="ms-1.5 mt-1 inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-0.5 text-[12px] font-bold text-ink">
                      <Check className="size-3.5" strokeWidth={3} /> {t.account.verified}
                    </span>
                  )}
                </div>
              </div>
              {user.isAdmin && (
                <Link to="/admin" className="btn-pop relative mt-5 h-12 bg-sun px-5 text-ink">
                  <LayoutDashboard className="size-5" /> {t.account.adminLink}
                </Link>
              )}
            </div>

            <Card title={t.account.profile} icon={<Check className="size-5 text-pink" />}>
              <form onSubmit={saveProfile} className="grid gap-3.5 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5" htmlFor={`${ids}-n`}>
                  <span className="text-[13px] font-bold text-ink-soft">{t.auth.name}</span>
                  <input id={`${ids}-n`} className={inputCls} value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1.5" htmlFor={`${ids}-p`}>
                  <span className="text-[13px] font-bold text-ink-soft">{t.account.phone}</span>
                  <PhoneInput id={`${ids}-p`} className={inputCls} placeholder="03 123 456" value={profile.phone} onChange={(phone) => setProfile({ ...profile, phone })} />
                </label>
                <div className="sm:col-span-2">
                  <div className="mb-2 text-[13px] font-bold text-ink-soft">{t.auth.interests}</div>
                  <div className="flex flex-wrap gap-2">
                    {t.connect.join.options.map((o, i) => {
                      const id = INTEREST_IDS[i]
                      const on = profile.interests.includes(id)
                      return (
                        <button
                          type="button"
                          key={id}
                          aria-pressed={on}
                          onClick={() => setProfile({ ...profile, interests: on ? profile.interests.filter((x) => x !== id) : [...profile.interests, id] })}
                          className={cn('flex h-10 items-center gap-1.5 rounded-full border-[2.5px] border-ink px-3.5 text-[14px] font-bold', on ? 'bg-ink text-sun' : 'bg-paper')}
                        >
                          {on && <Check className="size-4" strokeWidth={3} />}
                          {o}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <span className="text-[13px] font-bold text-ink-soft">{t.account.lang}</span>
                  {(['en', 'ar'] as const).map((l) => (
                    <button
                      type="button"
                      key={l}
                      onClick={() => setProfile({ ...profile, lang: l })}
                      className={cn('h-10 rounded-full border-[2.5px] border-ink px-4 font-bold', profile.lang === l ? 'bg-ink text-paper' : 'bg-paper')}
                    >
                      {l === 'en' ? 'English' : 'العربية'}
                    </button>
                  ))}
                  <button type="submit" disabled={busy === 'profile'} className="btn-pop h-12 bg-pink px-6 text-white ltr:ml-auto rtl:mr-auto">
                    {busy === 'profile' && <Loader2 className="size-4 animate-spin" />}
                    {t.account.save}
                  </button>
                </div>
              </form>
            </Card>

            <Card title={t.account.security} icon={<KeyRound className="size-5 text-violet" />}>
              <form onSubmit={savePassword} className="grid gap-3.5 sm:grid-cols-2">
                {user.hasPassword && freshCodeLogin && <p className="text-[13.5px] text-ink-soft sm:col-span-2">{t.account.resetHint}</p>}
                {user.hasPassword && !freshCodeLogin && (
                  <label className="flex flex-col gap-1.5" htmlFor={`${ids}-c`}>
                    <span className="text-[13px] font-bold text-ink-soft">{t.account.current}</span>
                    <input id={`${ids}-c`} className={inputCls} type="password" autoComplete="current-password" dir="ltr" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
                  </label>
                )}
                <label className="flex flex-col gap-1.5" htmlFor={`${ids}-x`}>
                  <span className="text-[13px] font-bold text-ink-soft">{t.account.newPassword}</span>
                  <input id={`${ids}-x`} className={inputCls} type="password" autoComplete="new-password" dir="ltr" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                </label>
                <div className="sm:col-span-2">
                  <button type="submit" disabled={busy === 'password' || !pw.next} className="btn-pop h-12 bg-sun px-6 disabled:opacity-60">
                    {busy === 'password' && <Loader2 className="size-4 animate-spin" />}
                    {user.hasPassword ? t.account.changePassword : t.account.setPassword}
                  </button>
                </div>
              </form>
            </Card>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={async () => {
                  await logout()
                  toast(t.auth.signedOut)
                  navigate('/')
                }}
                className="btn-pop shadow-pop-sm h-12 bg-paper px-5"
              >
                <LogOut className="size-4 rtl:-scale-x-100" /> {t.auth.signOut}
              </button>
            </div>

            {!user.isSuper && (
              <Card title={t.account.danger} icon={<Trash2 className="size-5 text-cherry" />} className="shadow-[6px_6px_0_#e8344e]">
                <p className="mb-4 text-[15px] text-ink-soft">{t.account.dangerText}</p>
                <button onClick={deleteAccount} disabled={busy === 'delete'} className="btn-pop shadow-pop-sm h-11 bg-cherry px-5 text-white">
                  {busy === 'delete' && <Loader2 className="size-4 animate-spin" />}
                  {t.account.delete}
                </button>
              </Card>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
