import { AnimatePresence, motion } from 'motion/react'
import { lazy, Suspense, useEffect, useState, type ComponentType, type FormEvent } from 'react'
import { Activity, CalendarRange, ExternalLink, LayoutDashboard, Loader2, LogOut, Menu, ShieldCheck, Store, Tags, Users, X } from 'lucide-react'
import { useAuth, type User } from '../lib/auth'
import { ApiError } from '../lib/api'
import { Link, navigate, usePath } from '../lib/router'
import { cn } from '../lib/utils'
import { Button, ConfirmProvider, Field, Input } from './ui'

const Overview = lazy(() => import('./pages/Overview'))
const Festivals = lazy(() => import('./pages/Festivals'))
const FestivalEditor = lazy(() => import('./pages/FestivalEditor'))
const Tents = lazy(() => import('./pages/Tents'))
const Pricing = lazy(() => import('./pages/Pricing'))
const Members = lazy(() => import('./pages/Members'))
const Admins = lazy(() => import('./pages/Admins'))
const ActivityLog = lazy(() => import('./pages/ActivityLog'))

type NavItem = { to: string; label: string; icon: ComponentType<{ className?: string }>; allowed: (u: User) => boolean }

const NAV: NavItem[] = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, allowed: () => true },
  { to: '/admin/festivals', label: 'Festivals', icon: CalendarRange, allowed: (u) => u.perms.events },
  { to: '/admin/pricing', label: 'Tents & pricing', icon: Tags, allowed: (u) => u.perms.events },
  { to: '/admin/tents', label: 'Tent requests', icon: Store, allowed: (u) => u.perms.tents },
  { to: '/admin/members', label: 'Members', icon: Users, allowed: (u) => u.perms.members },
  { to: '/admin/admins', label: 'Admins & access', icon: ShieldCheck, allowed: (u) => u.perms.admins },
  { to: '/admin/activity', label: 'Activity log', icon: Activity, allowed: (u) => u.perms.admins },
]

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <span className="bg-gradient-to-r from-pink-500 via-orange-400 to-violet-500 bg-clip-text font-display text-[22px] font-extrabold tracking-tight text-transparent">ARYS</span>
      <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase">Admin</span>
    </div>
  )
}

function Sidebar({ user, path, onNavigate }: { user: User; path: string; onNavigate?: () => void }) {
  const { logout } = useAuth()
  const isActive = (to: string) => (to === '/admin' ? path === '/admin' || path === '/admin/' : path.startsWith(to))
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4">
        <Logo />
      </div>
      <nav className="flex-1 space-y-0.5 px-2 py-2" aria-label="Admin">
        {NAV.filter((n) => n.allowed(user)).map((n) => (
          <Link
            key={n.to}
            to={n.to}
            onClick={onNavigate}
            className={cn(
              'group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive(n.to) ? 'bg-violet-50 text-violet-700' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
            )}
          >
            {isActive(n.to) && <span className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-violet-600" />}
            <n.icon className={cn('size-[18px]', isActive(n.to) ? 'text-violet-600' : 'text-zinc-400 group-hover:text-zinc-600')} />
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="space-y-1 border-t border-zinc-200 p-2">
        <a href="/" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">
          <ExternalLink className="size-[18px] text-zinc-400" /> View website
        </a>
        <div className="flex items-center gap-2.5 rounded-lg px-3 py-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-600 text-sm font-semibold text-white">{user.name.charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-zinc-900">{user.name}</div>
            <div className="truncate text-xs text-zinc-500">{user.isSuper ? 'Super admin' : 'Admin'}</div>
          </div>
          <button
            onClick={async () => {
              await logout()
              navigate('/')
            }}
            className="grid size-8 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

function AdminLogin() {
  const { login } = useAuth()
  const [form, setForm] = useState({ email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const u = await login(form.email, form.password)
      if (!u.isAdmin) setError('This account doesn’t have admin access.')
    } catch (err) {
      setError((err as ApiError).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid min-h-svh place-items-center bg-[#f6f6f8] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div>
            <h1 className="text-lg font-semibold text-zinc-900">Sign in to the dashboard</h1>
            <p className="text-sm text-zinc-500">Use the email and password of an ARYS admin account.</p>
          </div>
          <Field label="Email">
            <Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Password">
            <Input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </Field>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <Button type="submit" variant="primary" loading={busy} className="w-full">
            Sign in
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-zinc-500">
          <a href="/" className="hover:text-zinc-800">
            ← Back to the website
          </a>
        </p>
      </div>
    </div>
  )
}

function NoAccess() {
  const { logout } = useAuth()
  return (
    <div className="grid min-h-svh place-items-center bg-[#f6f6f8] px-4 text-center">
      <div className="max-w-sm space-y-3">
        <Logo />
        <h1 className="text-lg font-semibold">You don’t have admin access</h1>
        <p className="text-sm text-zinc-500">Ask an ARYS admin to give your account admin rights.</p>
        <div className="flex justify-center gap-2">
          <Button onClick={() => navigate('/')}>Go to the website</Button>
          <Button variant="ghost" onClick={() => logout()}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  )
}

function Forbidden() {
  return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">You don’t have permission to open this page. Ask a super admin for access.</p>
}

function Page({ user, path }: { user: User; path: string }) {
  const seg = path.replace(/^\/admin\/?/, '').split('/').filter(Boolean)
  const [section, arg] = seg
  switch (section) {
    case undefined:
      return <Overview user={user} />
    case 'festivals':
      if (!user.perms.events) return <Forbidden />
      return arg ? <FestivalEditor id={arg === 'new' ? null : Number(arg)} key={arg} /> : <Festivals />
    case 'pricing':
      return user.perms.events ? <Pricing /> : <Forbidden />
    case 'tents':
      return user.perms.tents ? <Tents /> : <Forbidden />
    case 'members':
      return user.perms.members ? <Members user={user} /> : <Forbidden />
    case 'admins':
      return user.perms.admins ? <Admins user={user} /> : <Forbidden />
    case 'activity':
      return user.perms.admins ? <ActivityLog /> : <Forbidden />
    default:
      return <p className="text-sm text-zinc-500">Page not found.</p>
  }
}

export default function AdminApp() {
  const { user, loading } = useAuth()
  const path = usePath()
  const [menu, setMenu] = useState(false)

  // The dashboard is English and left-to-right whatever the site language
  // (I18nProvider and Shell switch <html> and React Aria for /admin paths).
  useEffect(() => {
    const prev = document.title
    document.title = 'ARYS Admin'
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex, nofollow'
    document.head.appendChild(robots)
    return () => {
      document.title = prev
      robots.remove()
    }
  }, [])

  useEffect(() => setMenu(false), [path])

  if (loading) {
    return (
      <div className="grid min-h-svh place-items-center bg-[#f6f6f8]">
        <Loader2 className="size-6 animate-spin text-zinc-400" />
      </div>
    )
  }
  if (!user) return <AdminLogin />
  if (!user.isAdmin) return <NoAccess />

  const current = NAV.find((n) => (n.to === '/admin' ? path === '/admin' || path === '/admin/' : path.startsWith(n.to)))

  return (
    <ConfirmProvider>
      <div className="min-h-svh bg-[#f6f6f8] font-sans text-zinc-900 antialiased">
        {/* desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-zinc-200 bg-white lg:block">
          <Sidebar user={user} path={path} />
        </aside>

        {/* mobile top bar */}
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200 bg-white/90 px-3 backdrop-blur lg:hidden">
          <button onClick={() => setMenu(true)} className="grid size-9 place-items-center rounded-lg hover:bg-zinc-100" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <span className="text-sm font-semibold">{current?.label ?? 'Admin'}</span>
          <Logo />
        </div>
        <AnimatePresence>
          {menu && (
            <>
              <motion.div className="fixed inset-0 z-40 bg-zinc-950/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)} />
              <motion.aside
                className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white shadow-xl lg:hidden"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              >
                <button onClick={() => setMenu(false)} className="absolute top-3 right-3 grid size-8 place-items-center rounded-lg hover:bg-zinc-100" aria-label="Close menu">
                  <X className="size-4" />
                </button>
                <Sidebar user={user} path={path} onNavigate={() => setMenu(false)} />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <main className="lg:pl-60">
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
            <Suspense
              fallback={
                <div className="grid h-64 place-items-center">
                  <Loader2 className="size-5 animate-spin text-zinc-400" />
                </div>
              }
            >
              <Page user={user} path={path} />
            </Suspense>
          </div>
        </main>
      </div>
    </ConfirmProvider>
  )
}
