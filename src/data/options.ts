/**
 * Language-neutral ids shared by the website and the API (worker/index.ts).
 * The order matches the translated labels in src/lib/dictionary.ts.
 */
export const INTEREST_IDS = ['christmas', 'ramadan', 'kids', 'food', 'music', 'selling'] as const
export const CATEGORY_IDS = ['food', 'sweets', 'crafts', 'fashion', 'kids', 'other'] as const
export const TENT_TYPE_IDS = ['mini', 'classic', 'corner', 'food'] as const
export const TENT_STATUSES = ['new', 'contacted', 'confirmed', 'declined'] as const

export type InterestId = (typeof INTEREST_IDS)[number]
export type CategoryId = (typeof CATEGORY_IDS)[number]
export type TentTypeId = (typeof TENT_TYPE_IDS)[number]
export type TentStatus = (typeof TENT_STATUSES)[number]
