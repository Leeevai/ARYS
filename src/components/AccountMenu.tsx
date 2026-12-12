import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { LayoutDashboard, LogOut, UserRound } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { Link } from '../lib/router'
import { cn } from '../lib/utils'

export function AccountMenu({ className }: { className?: string }) {
  const { user, loading, openDialog, logout } = useAuth()
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (loading) return <span className={cn('pop-border size-10 rounded-full bg-paper/60', className)} aria-hidden />

  if (!user) {
    return (
      <button onClick={() => openDialog('signin')} className={cn('btn-pop shadow-pop-sm h-10 min-w-10 bg-paper px-2.5 text-sm sm:px-3.5', className)} aria-label={t.auth.signIn}>
        <UserRound className="size-[18px]" strokeWidth={2.4} />
        <span className="hidden sm:inline">{t.auth.signIn}</span>
      </button>
    )
  }

  const initial = user.name.trim().charAt(0).toUpperCase() || '?'
  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.auth.account}
        className={cn('btn-pop shadow-pop-sm size-10 font-display text-base font-extrabold', user.isAdmin ? 'bg-violet text-white' : 'bg-sun')}
      >
        {initial}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className="card-pop absolute top-12 z-50 w-60 origin-top bg-paper p-2 ltr:right-0 rtl:left-0"
          >
            <div className="px-3 pt-2 pb-2.5">
              <div className="truncate font-bold">{user.name}</div>
              <div className="truncate text-[13px] text-ink-soft" dir="ltr">
                {user.email ?? user.phone}
              </div>
            </div>
            <div className="my-1 h-px bg-ink/10" />
            <Link to="/account" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold hover:bg-sun/40">
              <UserRound className="size-4" /> {t.auth.account}
            </Link>
            {user.isAdmin && (
              <Link to="/admin" role="menuitem" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold hover:bg-sun/40">
                <LayoutDashboard className="size-4" /> {t.auth.admin}
              </Link>
            )}
            <button
              role="menuitem"
              onClick={async () => {
                setOpen(false)
                await logout()
                toast(t.auth.signedOut)
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-start font-semibold text-cherry hover:bg-cherry/10"
            >
              <LogOut className="size-4 rtl:-scale-x-100" /> {t.auth.signOut}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
