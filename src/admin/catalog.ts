/** Admin view of tent types, services and pricing settings (GET /api/admin/catalog). */
import type { L } from '../data/events'

export interface TentType {
  id: number
  key: string
  name: L
  description: L
  width: number | null
  depth: number | null
  price: number | null
  unit: 'event' | 'day'
  color: string
  active: boolean
  sort: number
  requests?: number
  festivals?: number
}

export interface Service {
  id: number
  key: string
  name: L
  description: L
  price: number | null
  unit: 'event' | 'day'
  maxQty: number
  tentTypes: string[]
  active: boolean
  sort: number
  festivals?: number
}

export interface CatalogData {
  settings: { pricingEnabled: boolean; currency: string }
  currencies: string[]
  tentTypes: TentType[]
  services: Service[]
}

export const unitLabel = (u: 'event' | 'day') => (u === 'day' ? 'per day' : 'per festival')

export const sizeLabel = (t: { width: number | null; depth: number | null }) => (t.width && t.depth ? `${t.width} × ${t.depth} m` : '')
