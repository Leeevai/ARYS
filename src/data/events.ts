/**
 * ⚠️ SAMPLE EVENTS — names, dates, venues and highlights are placeholders
 * so the site can be previewed. Replace with the real ARYS calendar.
 * Times are local Beirut time (UTC+2 in winter, UTC+3 in summer).
 */
export type Season = 'christmas' | 'ramadan' | 'spring' | 'summer'
export type L = { en: string; ar: string }
export type LList = { en: string[]; ar: string[] }

export interface FestivalEvent {
  slug: string
  season: Season
  title: L
  tagline: L
  start: string
  end: string
  hours: L
  venue: L
  city: L
  mapsQuery: string
  highlights: LList
  tags: Array<'free' | 'kids' | 'food' | 'music' | 'night' | 'family'>
  vendors: 'open' | 'soon' | 'closed'
}

export const EVENTS: FestivalEvent[] = [
  {
    slug: 'christmas-village-2026',
    season: 'christmas',
    title: { en: 'ARYS Christmas Village', ar: 'قرية آريس الميلادية' },
    tagline: {
      en: 'Twinkle lights, hot chocolate and 80+ market tents in the heart of the city.',
      ar: 'أضواء متلألئة، شوكولا ساخنة وأكثر من 80 خيمة في قلب المدينة.',
    },
    start: '2026-12-11T16:00:00+02:00',
    end: '2026-12-20T23:00:00+02:00',
    hours: { en: 'Daily 4pm – 11pm · weekends from noon', ar: 'يوميًا 4 – 11 مساءً · عطلة الأسبوع من الظهر' },
    venue: { en: 'Beirut Souks', ar: 'أسواق بيروت' },
    city: { en: 'Downtown Beirut', ar: 'وسط بيروت' },
    mapsQuery: 'Beirut Souks, Beirut, Lebanon',
    highlights: {
      en: ['80+ makers & food tents', "Santa's grotto & photo corner", 'Ornament-painting workshop for kids', 'Carol nights on the main stage', 'Roasted chestnuts & mulled juice'],
      ar: ['أكثر من 80 خيمة طعام وحِرف', 'مغارة بابا نويل وركن الصور', 'ورشة تلوين زينة الميلاد للأطفال', 'ليالي الترانيم على المسرح', 'كستناء مشوية وعصير ساخن'],
    },
    tags: ['free', 'kids', 'food', 'music'],
    vendors: 'open',
  },
  {
    slug: 'winter-wonderland-kids-2026',
    season: 'christmas',
    title: { en: 'Winter Wonderland Kids Day', ar: 'يوم عجائب الشتاء للأطفال' },
    tagline: {
      en: 'Snow machines, clowns, magic shows and a giant bouncy castle.',
      ar: 'آلات ثلج، مهرجون، عروض سحرية وقلعة نطّاطة عملاقة.',
    },
    start: '2026-12-27T11:00:00+02:00',
    end: '2026-12-27T19:00:00+02:00',
    hours: { en: '11am – 7pm', ar: '11 صباحًا – 7 مساءً' },
    venue: { en: 'Jounieh Old Souk', ar: 'سوق جونية القديم' },
    city: { en: 'Jounieh', ar: 'جونية' },
    mapsQuery: 'Jounieh Old Souk, Lebanon',
    highlights: {
      en: ['Meet the snow characters', 'Clowns & a magician show', 'Face painting & balloon art', 'Bouncy castles', 'Cookie decorating table'],
      ar: ['لقاء شخصيات الثلج', 'مهرجون وعرض ساحر', 'رسم على الوجوه وفن البالونات', 'قلاع نطّاطة', 'طاولة تزيين الكوكيز'],
    },
    tags: ['kids', 'family', 'food'],
    vendors: 'open',
  },
  {
    slug: 'ramadan-lantern-nights-2027',
    season: 'ramadan',
    title: { en: 'Ramadan Lantern Nights', ar: 'ليالي الفوانيس الرمضانية' },
    tagline: {
      en: 'A glowing night market after iftar — sweets, stories and suhoor under the lanterns.',
      ar: 'سوق ليلي مضاء بعد الإفطار — حلويات، حكايات وسحور تحت الفوانيس.',
    },
    start: '2027-02-12T19:00:00+02:00',
    end: '2027-03-06T01:00:00+02:00',
    hours: { en: 'Thu – Sun · 7pm till suhoor', ar: 'الخميس – الأحد · من 7 مساءً حتى السحور' },
    venue: { en: 'Beirut Waterfront', ar: 'واجهة بيروت البحرية' },
    city: { en: 'Beirut', ar: 'بيروت' },
    mapsQuery: 'Beirut Waterfront, Lebanon',
    highlights: {
      en: ['Sweets alley: knefeh, atayef & kellaj', 'Hakawati storytelling circle', 'Lantern-making for kids', 'Oud & tarab nights', 'Suhoor tents till late'],
      ar: ['زاروب الحلويات: كنافة، قطايف وكلاج', 'حلقة الحكواتي', 'صناعة الفوانيس للأطفال', 'سهرات عود وطرب', 'خيم سحور حتى ساعة متأخرة'],
    },
    tags: ['free', 'night', 'food', 'family'],
    vendors: 'open',
  },
  {
    slug: 'eid-fun-fair-2027',
    season: 'ramadan',
    title: { en: 'Eid Fun Fair', ar: 'عيد الفرح' },
    tagline: {
      en: 'Three days of rides, games, mascots and eidiyeh surprises.',
      ar: 'ثلاثة أيام من الألعاب والشخصيات ومفاجآت العيدية.',
    },
    start: '2027-03-10T12:00:00+02:00',
    end: '2027-03-12T22:00:00+02:00',
    hours: { en: 'Noon – 10pm', ar: 'الظهر – 10 مساءً' },
    venue: { en: 'Saida Seafront', ar: 'كورنيش صيدا' },
    city: { en: 'Saida', ar: 'صيدا' },
    mapsQuery: 'Saida Corniche, Lebanon',
    highlights: {
      en: ['Mini rides & carousel', 'Mascot parade every evening', 'Eidiyeh treasure hunt', 'Maamoul & sweets tents', 'Henna & face painting'],
      ar: ['ألعاب صغيرة ودوّامة خيل', 'استعراض الشخصيات كل مساء', 'لعبة البحث عن العيدية', 'خيم المعمول والحلويات', 'حنّة ورسم على الوجوه'],
    },
    tags: ['kids', 'family', 'food'],
    vendors: 'soon',
  },
  {
    slug: 'spring-bloom-fair-2027',
    season: 'spring',
    title: { en: 'Spring Bloom Fair', ar: 'معرض تفتّح الربيع' },
    tagline: {
      en: 'Flower stalls, an Easter egg hunt and makers in the old stone souk.',
      ar: 'أكشاك زهور، بحث عن بيض الفصح وحِرفيون في السوق الحجري القديم.',
    },
    start: '2027-04-23T10:00:00+03:00',
    end: '2027-04-25T21:00:00+03:00',
    hours: { en: '10am – 9pm', ar: '10 صباحًا – 9 مساءً' },
    venue: { en: 'Byblos Old Souk', ar: 'سوق جبيل القديم' },
    city: { en: 'Byblos', ar: 'جبيل' },
    mapsQuery: 'Byblos Old Souk, Lebanon',
    highlights: {
      en: ['Flower & plant market', 'Easter egg hunt (Sat & Sun)', 'Handmade crafts & ceramics', 'Picnic lawn with live acoustic sets', 'Kite-making workshop'],
      ar: ['سوق الزهور والنباتات', 'البحث عن بيض الفصح (السبت والأحد)', 'حِرف يدوية وفخاريات', 'مرج للنزهات مع موسيقى حيّة', 'ورشة صناعة الطائرات الورقية'],
    },
    tags: ['free', 'kids', 'family', 'music'],
    vendors: 'soon',
  },
  {
    slug: 'summer-fest-2027',
    season: 'summer',
    title: { en: 'ARYS Summer Fest', ar: 'مهرجان آريس الصيفي' },
    tagline: {
      en: 'Sunset DJ sets, street food, water games and a night market by the sea.',
      ar: 'موسيقى عند الغروب، أكل شارع، ألعاب مائية وسوق ليلي على البحر.',
    },
    start: '2027-07-16T16:00:00+03:00',
    end: '2027-07-18T23:59:00+03:00',
    hours: { en: '4pm – midnight', ar: '4 عصرًا – منتصف الليل' },
    venue: { en: 'Batroun Seafront', ar: 'شاطئ البترون' },
    city: { en: 'Batroun', ar: 'البترون' },
    mapsQuery: 'Batroun, Lebanon',
    highlights: {
      en: ['Sunset DJ sets', 'Food trucks & ice-cream lane', 'Water games for kids', 'Night market with 100+ tents', 'Fireworks finale'],
      ar: ['موسيقى DJ عند الغروب', 'شاحنات طعام وزاروب البوظة', 'ألعاب مائية للأطفال', 'سوق ليلي بأكثر من 100 خيمة', 'ختام بالألعاب النارية'],
    },
    tags: ['music', 'food', 'night', 'kids'],
    vendors: 'soon',
  },
]

export function upcomingEvents(now = Date.now()) {
  return EVENTS.filter((e) => new Date(e.end).getTime() >= now).sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
  )
}

export function eventStatus(e: FestivalEvent, now = Date.now()): 'live' | 'upcoming' | 'past' {
  const s = new Date(e.start).getTime()
  const en = new Date(e.end).getTime()
  if (now > en) return 'past'
  if (now >= s) return 'live'
  return 'upcoming'
}
