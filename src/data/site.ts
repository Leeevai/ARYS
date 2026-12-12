/**
 * ARYS contact details. Everything that links out (WhatsApp, email, socials) reads from here.
 * WhatsApp is ARYS's real number; email and social handles are still placeholders.
 */
export const SITE = {
  name: 'ARYS',
  /** International format without "+" or spaces, e.g. "9617XXXXXXX". Empty = WhatsApp lets the user pick a chat. */
  whatsapp: '96176512763',
  phoneDisplay: '+961 76 512 763',
  email: 'hello@arys.lb',
  socials: {
    instagram: { handle: '@arys.lb', url: 'https://www.instagram.com/' },
    tiktok: { handle: '@arys.lb', url: 'https://www.tiktok.com/' },
    facebook: { handle: 'ARYS Festivals', url: 'https://www.facebook.com/' },
    youtube: { handle: 'ARYS', url: 'https://www.youtube.com/' },
  },
}
