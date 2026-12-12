import { Accessibility, Armchair, Baby, CircleParking, CreditCard, House, Moon, PawPrint, Toilet, Trees, type LucideIcon } from 'lucide-react'

/** One icon per amenity id (src/data/themes.json), on the website and in the admin. */
export const AMENITY_ICONS: Record<string, LucideIcon> = {
  parking: CircleParking,
  accessible: Accessibility,
  restrooms: Toilet,
  prayer: Moon,
  'kids-area': Baby,
  seating: Armchair,
  indoor: House,
  outdoor: Trees,
  pets: PawPrint,
  cards: CreditCard,
}

export const AMENITY_LABELS_EN: Record<string, string> = {
  parking: 'Parking',
  accessible: 'Wheelchair access',
  restrooms: 'Restrooms',
  prayer: 'Prayer area',
  'kids-area': 'Kids area',
  seating: 'Seating',
  indoor: 'Indoor',
  outdoor: 'Outdoor',
  pets: 'Pet friendly',
  cards: 'Card payments',
}
