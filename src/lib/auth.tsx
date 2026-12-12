import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from './api'

export interface Perms {
  events: boolean
  tents: boolean
  members: boolean
  admins: boolean
}

export interface User {
  id: number
  email: string | null
  phone: string | null
  name: string
  isAdmin: boolean
  isSuper: boolean
  perms: Perms
  disabled: boolean
  interests: string[]
  lang: 'en' | 'ar'
  source: string
  hasPassword: boolean
  emailVerified: boolean
  createdAt: string
  lastLoginAt: string | null
}

interface AuthState {
  user: User | null
  loading: boolean
  emailCodes: boolean
  minPassword: number
  /** signed in with an email code in the last 15 min: may set a password without the old one */
  freshCodeLogin: boolean
  /** dialog for signing in / creating an account */
  dialog: null | 'signin' | 'register'
  openDialog: (d: 'signin' | 'register') => void
  closeDialog: () => void
  login: (email: string, password: string) => Promise<User>
  register: (input: { name: string; email: string; password: string; interests: string[]; lang: string }) => Promise<User>
  requestCode: (email: string, lang?: string) => Promise<void>
  verifyCode: (email: string, code: string, extra?: { name?: string; interests?: string[]; lang?: string }) => Promise<User>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  setUser: (u: User | null) => void
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [cfg, setCfg] = useState({ emailCodes: false, minPassword: 10 })
  const [dialog, setDialog] = useState<null | 'signin' | 'register'>(null)
  const [freshCodeLogin, setFresh] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const d = await api<{ user: User | null; freshCodeLogin?: boolean }>('/api/me')
      setUser(d.user)
      setFresh(!!d.freshCodeLogin)
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    api<{ emailCodes: boolean; minPassword: number }>('/api/auth/config').then(setCfg).catch(() => {})
  }, [refresh])

  const login = useCallback(async (email: string, password: string) => {
    const d = await api<{ user: User }>('/api/auth/login', { method: 'POST', body: { email, password } })
    setUser(d.user)
    return d.user
  }, [])

  const register = useCallback(async (input: { name: string; email: string; password: string; interests: string[]; lang: string }) => {
    const d = await api<{ user: User }>('/api/auth/register', { method: 'POST', body: input })
    setUser(d.user)
    return d.user
  }, [])

  const requestCode = useCallback(async (email: string, lang?: string) => {
    await api('/api/auth/code', { method: 'POST', body: { email, lang } })
  }, [])

  const verifyCode = useCallback(async (email: string, code: string, extra?: { name?: string; interests?: string[]; lang?: string }) => {
    const d = await api<{ user: User }>('/api/auth/code/verify', { method: 'POST', body: { email, code, ...extra } })
    setUser(d.user)
    setFresh(true)
    return d.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' })
    } finally {
      setUser(null)
      setFresh(false)
    }
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      emailCodes: cfg.emailCodes,
      minPassword: cfg.minPassword,
      freshCodeLogin,
      dialog,
      openDialog: setDialog,
      closeDialog: () => setDialog(null),
      login,
      register,
      requestCode,
      verifyCode,
      logout,
      refresh,
      setUser,
    }),
    [user, loading, cfg, freshCodeLogin, dialog, login, register, requestCode, verifyCode, logout, refresh],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth must be used inside AuthProvider')
  return c
}
