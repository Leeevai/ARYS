import { lazy, Suspense, useEffect } from 'react'
import { MotionConfig, motion, useScroll, useSpring } from 'motion/react'
import Lenis from 'lenis'
import { Toaster } from 'sonner'
import { I18nProvider, useI18n } from './lib/i18n'
import { AppStateProvider } from './lib/app-state'
import { AuthProvider } from './lib/auth'
import { EventsProvider } from './lib/events-store'
import { usePath } from './lib/router'
import { registerLenis } from './lib/utils'
import { Header } from './components/Header'
import { Loader } from './components/Loader'
import { Marquee } from './components/Marquee'
import { EventDrawer } from './components/EventDrawer'
import { AuthDialog } from './components/AuthDialog'
import { Hero } from './sections/Hero'
import { Intro } from './sections/Intro'
import { Seasons } from './sections/Seasons'
import { Events } from './sections/Events'
import { Experience } from './sections/Experience'
import { Kids } from './sections/Kids'
import { Tents } from './sections/Tents'
import { Connect, Contact, Faq } from './sections/Connect'
import { Footer } from './sections/Footer'
import { DirectionProvider } from './components/boardui/direction'

// Only people who open these pages download them.
const AccountPage = lazy(() => import('./pages/AccountPage'))
const AdminApp = lazy(() => import('./admin/AdminApp'))

function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 160, damping: 30, restDelta: 0.001 })
  return (
    <motion.div
      className="fixed inset-x-0 top-0 z-[55] h-1.5 origin-left rtl:origin-right"
      style={{ scaleX, background: 'linear-gradient(90deg,#ff3c8e,#ff7a1a,#ffc83d,#1fd1a1,#47b8ff,#7c4dff)' }}
    />
  )
}

function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lenis = new Lenis({ autoRaf: true, lerp: 0.11, anchors: false })
    registerLenis(lenis)
    ;(window as Window & { __lenis?: Lenis }).__lenis = lenis
    return () => {
      registerLenis(null)
      lenis.destroy()
    }
  }, [])
}

function Site() {
  const { t } = useI18n()
  useSmoothScroll()
  return (
    <>
      <a href="#main" className="sr-only z-[100] rounded-full bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        {t.meta.skip}
      </a>
      <Loader />
      <ScrollProgress />
      <Header />
      <main id="main">
        <Hero />
        <Marquee />
        <Intro />
        <Seasons />
        <Events />
        <Experience />
        <Kids />
        <Tents />
        <Connect />
        <Faq />
        <Contact />
      </main>
      <Footer />
      <EventDrawer />
    </>
  )
}

function PageFallback() {
  return <div className="grid min-h-svh place-items-center bg-cream" aria-busy />
}

function Routes() {
  const path = usePath()
  if (path === '/admin' || path.startsWith('/admin/')) {
    return (
      <Suspense fallback={<div className="min-h-svh bg-[#f6f6f8]" aria-busy />}>
        <AdminApp />
      </Suspense>
    )
  }
  if (path === '/account') {
    return (
      <Suspense fallback={<PageFallback />}>
        <AccountPage />
      </Suspense>
    )
  }
  return <Site />
}

function Shell() {
  const { dir: siteDir, lang } = useI18n()
  const admin = usePath().startsWith('/admin')
  const dir = admin ? 'ltr' : siteDir
  return (
    // BoardUI DirectionProvider: keeps React Aria keyboard + date formatting in step with EN/AR
    <DirectionProvider locale={!admin && lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB'}>
      <Routes />
      <AuthDialog />
      <Toaster
        position="top-center"
        dir={dir}
        toastOptions={{
          className: '!rounded-2xl !border-[2.5px] !border-ink !shadow-[4px_4px_0_#1e1030] !font-sans !font-semibold !text-ink !bg-paper',
        }}
      />
    </DirectionProvider>
  )
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <AuthProvider>
          <EventsProvider>
            <AppStateProvider>
              <Shell />
            </AppStateProvider>
          </EventsProvider>
        </AuthProvider>
      </I18nProvider>
    </MotionConfig>
  )
}
