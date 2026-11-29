import { ArrowUp } from 'lucide-react'
import { PaintLogo } from '../components/PaintLogo'
import { BrandIcon, type Brand } from '../components/BrandIcon'
import { useI18n } from '../lib/i18n'
import { SITE } from '../data/site'
import { scrollToId, whatsappUrl } from '../lib/utils'
import { Reveal } from '../components/ui'

const YEAR = new Date().getFullYear()

export function Footer() {
  const { t, toggle } = useI18n()
  const links = [
    { id: 'seasons', label: t.nav.seasons },
    { id: 'events', label: t.nav.events },
    { id: 'kids', label: t.nav.kids },
    { id: 'tents', label: t.nav.tents },
    { id: 'faq', label: t.nav.faq },
    { id: 'contact', label: t.nav.contact },
  ]
  const socials: Array<{ id: Brand; url: string; label: string }> = [
    { id: 'instagram', url: SITE.socials.instagram.url, label: 'Instagram' },
    { id: 'tiktok', url: SITE.socials.tiktok.url, label: 'TikTok' },
    { id: 'facebook', url: SITE.socials.facebook.url, label: 'Facebook' },
    { id: 'youtube', url: SITE.socials.youtube.url, label: 'YouTube' },
    { id: 'whatsapp', url: whatsappUrl(t.contact.hello), label: 'WhatsApp' },
  ]
  return (
    <footer className="relative overflow-hidden bg-cream px-4 pt-10 pb-32 lg:pb-12">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <PaintLogo className="mx-auto w-full max-w-[1000px]" seed={7.7} resolution={0.5} interactive />
        </Reveal>
        <p className="mt-6 text-center font-display text-[clamp(1.4rem,5vw,2.4rem)] font-extrabold tracking-tight rtl:tracking-normal">{t.footer.tagline}</p>

        <div className="mt-8 flex flex-wrap justify-center gap-2.5">
          {socials.map((s) => (
            <a key={s.id} href={s.url} target="_blank" rel="noreferrer" aria-label={s.label} className="btn-pop shadow-pop-sm size-12 bg-paper">
              <BrandIcon name={s.id} className="size-5" />
            </a>
          ))}
        </div>

        <nav className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2" aria-label={t.footer.explore}>
          {links.map((l) => (
            <button key={l.id} onClick={() => scrollToId(l.id)} className="text-[15px] font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline">
              {l.label}
            </button>
          ))}
          <button onClick={toggle} className="text-[15px] font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline">
            {t.nav.lang}
          </button>
        </nav>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t-[2.5px] border-ink/15 pt-6 text-[13px] font-medium text-ink-soft sm:flex-row">
          <span>
            © {YEAR} ARYS · {t.footer.rights}
          </span>
          <span>
            {t.footer.made} <span aria-hidden>🇱🇧</span>
          </span>
          <button onClick={() => scrollToId('top')} className="btn-pop shadow-pop-sm h-10 bg-sun px-4 text-[13px] text-ink">
            <ArrowUp className="size-4" /> {t.footer.top}
          </button>
        </div>
      </div>
    </footer>
  )
}
