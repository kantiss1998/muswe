import { DEFAULT_WEIGHT_GRAM } from '@/lib/constants'
import { shippingService } from './shipping.service'
import type { CreateOrderParams } from '@/modules/orders/types'

export type CartItemWithWeight = {
  quantity: number
  product_variants?: {
    weight_gram?: number
    products?: { weight_gram?: number } | { weight_gram?: number }[]
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function validateAndGetShippingRate(
  postalCode: string,
  totalWeight: number,
  params: CreateOrderParams,
  countryCode?: string
) {
  const shippingRes = await shippingService.calculateShippingRates(
    postalCode,
    totalWeight,
    undefined,
    countryCode
  )
  if (!shippingRes.success || !shippingRes.data) return undefined
  const validRates = shippingRes.data

  // Try matching by shippingRateId first (exact match, most reliable)
  if (params.shippingRateId) {
    const byId = validRates.find((r) => r.id === params.shippingRateId)
    if (byId) return byId
  }

  // Fallback: match by courierName. The stored courierName may be in various formats
  // (e.g. "jne_reg", "JNE", "JNE (Regular)"). Try multiple strategies.
  if (params.courierName) {
    const lowerParam = params.courierName.toLowerCase()

    // 1. Exact match on id (composite key like "jne_reg")
    const byServiceCode = validRates.find((r) => r.id.toLowerCase() === lowerParam)
    if (byServiceCode) return byServiceCode

    // 2. Exact courier_service_code match
    const byCode = validRates.find(
      (r) => r.courier_service_code.toLowerCase() === lowerParam
    )
    if (byCode) return byCode

    // 3. courier_name contains the stored param or vice versa
    const byPartial = validRates.find(
      (r) =>
        r.courier_name.toLowerCase().includes(lowerParam) ||
        lowerParam.includes(r.courier_code.toLowerCase())
    )
    if (byPartial) return byPartial
  }

  return undefined
}

export function calculateCartWeight(cartItems: CartItemWithWeight[]): number {
  return cartItems.reduce((acc, item) => {
    const variant = item.product_variants
    const product = Array.isArray(variant?.products) ? variant.products[0] : variant?.products

    const weight = variant?.weight_gram ?? product?.weight_gram ?? DEFAULT_WEIGHT_GRAM
    const parsedWeight = Number(weight) || DEFAULT_WEIGHT_GRAM

    return acc + parsedWeight * (item.quantity || 1)
  }, 0)
}

const VALID_BITESHIP_SERVICES: Record<string, Set<string>> = {
  jne: new Set(['reg', 'yes', 'oke', 'jtr']),
  sicepat: new Set(['reg', 'halu', 'best', 'gokil', 'siunt', 'sds']),
  jnt: new Set(['ez', 'jnd']),
  tiki: new Set(['reg', 'ons', 'eko', 'sds', 't15', 't25', 't60', 'trc']),
  pos: new Set(['reg', 'nextday', 'sameday', 'cargo', 'ems_intl']),
  anteraja: new Set(['reg', 'same_day', 'next_day', 'cargo']),
  dhl: new Set(['express', 'express_intl']),
}

function inferCourierCompany(courierCode?: string | null, courierName?: string | null): string {
  const cleanCode = (courierCode || '').trim().toLowerCase()
  if (cleanCode && /^[a-z0-9_]+$/.test(cleanCode)) {
    return cleanCode
  }

  const lower = (courierName || '').toLowerCase()
  if (lower.includes('sicepat')) return 'sicepat'
  if (lower.includes('j&t') || /\bjnt\b/.test(lower)) return 'jnt'
  if (lower.includes('anteraja')) return 'anteraja'
  if (lower.includes('tiki')) return 'tiki'
  if (lower.includes('pos ') || lower.startsWith('pos')) return 'pos'
  if (lower.includes('dhl')) return 'dhl'
  if (lower.includes('fedex')) return 'fedex'
  if (lower.includes('aramex')) return 'aramex'
  if (lower.includes('paxel')) return 'paxel'
  if (lower.includes('ninja')) return 'ninja'
  if (lower.includes('lion')) return 'lion'
  if (lower.includes('wahana')) return 'wahana'
  return 'jne'
}

/**
 * Resolves exact Biteship `courier_company` and `courier_type` service code from stored order_shipping fields.
 * Prioritizes explicit `courier_code` & `courier_service_name` saved at checkout, falling back to
 * courier-specific parsing of display `courier_name` (e.g. "JNE (Yakin Esok Sampai (YES)) (1-1 hari)" -> jne / yes).
 */
export function resolveBiteshipCourier(shipping: {
  courier_code?: string | null
  courier_service_name?: string | null
  courier_name?: string | null
}): { courierCompany: string; courierType: string } {
  const courierCompany = inferCourierCompany(shipping.courier_code, shipping.courier_name)
  const validServices = VALID_BITESHIP_SERVICES[courierCompany]

  const storedService = (shipping.courier_service_name || '').trim().toLowerCase()
  if (storedService) {
    if (validServices?.has(storedService)) {
      return { courierCompany, courierType: storedService }
    }
    if (!validServices && /^[a-z0-9_]+$/.test(storedService)) {
      return { courierCompany, courierType: storedService }
    }
  }

  // Strip trailing ETD like "(1-2 hari)" so numbers/text inside ETD don't confuse service matching
  const rawName = (shipping.courier_name || '').replace(/\(\s*\d+\s*(?:-\s*\d+\s*)?hari\s*\)\s*$/i, '')
  const searchText = `${storedService} ${rawName}`.toLowerCase()

  switch (courierCompany) {
    case 'jne': {
      if (/\byes\b/.test(searchText) || searchText.includes('yakin esok sampai')) {
        return { courierCompany, courierType: 'yes' }
      }
      if (/\bjtr\b/.test(searchText) || searchText.includes('trucking')) {
        return { courierCompany, courierType: 'jtr' }
      }
      if (/\boke\b/.test(searchText) || searchText.includes('ekonomis')) {
        return { courierCompany, courierType: 'oke' }
      }
      return { courierCompany, courierType: 'reg' }
    }

    case 'sicepat': {
      if (/\bbest\b/.test(searchText) || searchText.includes('besok sampai')) {
        return { courierCompany, courierType: 'best' }
      }
      if (/\bhalu\b/.test(searchText)) {
        return { courierCompany, courierType: 'halu' }
      }
      if (/\bgokil\b/.test(searchText) || searchText.includes('cargo') || searchText.includes('kargo')) {
        return { courierCompany, courierType: 'gokil' }
      }
      if (/\bsiunt\b/.test(searchText)) {
        return { courierCompany, courierType: 'siunt' }
      }
      if (/\bsds\b/.test(searchText) || searchText.includes('same day') || searchText.includes('sameday')) {
        return { courierCompany, courierType: 'sds' }
      }
      return { courierCompany, courierType: 'reg' }
    }

    case 'jnt': {
      if (/\bjnd\b/.test(searchText) || searchText.includes('next day')) {
        return { courierCompany, courierType: 'jnd' }
      }
      return { courierCompany, courierType: 'ez' }
    }

    case 'tiki': {
      if (/\bons\b/.test(searchText) || searchText.includes('over night') || searchText.includes('overnight')) {
        return { courierCompany, courierType: 'ons' }
      }
      if (/\beko\b/.test(searchText) || /\beco\b/.test(searchText) || searchText.includes('ekonomi')) {
        return { courierCompany, courierType: 'eko' }
      }
      if (/\bsds\b/.test(searchText) || searchText.includes('same day') || searchText.includes('sameday')) {
        return { courierCompany, courierType: 'sds' }
      }
      if (/\bt15\b/.test(searchText)) return { courierCompany, courierType: 't15' }
      if (/\bt25\b/.test(searchText)) return { courierCompany, courierType: 't25' }
      if (/\bt60\b/.test(searchText)) return { courierCompany, courierType: 't60' }
      if (/\btrc\b/.test(searchText) || searchText.includes('trucking')) {
        return { courierCompany, courierType: 'trc' }
      }
      return { courierCompany, courierType: 'reg' }
    }

    case 'pos': {
      if (/\bems\b/.test(searchText)) {
        return { courierCompany, courierType: 'ems_intl' }
      }
      if (searchText.includes('sameday') || searchText.includes('same day')) {
        return { courierCompany, courierType: 'sameday' }
      }
      if (searchText.includes('nextday') || searchText.includes('next day')) {
        return { courierCompany, courierType: 'nextday' }
      }
      if (searchText.includes('cargo') || searchText.includes('kargo')) {
        return { courierCompany, courierType: 'cargo' }
      }
      return { courierCompany, courierType: 'reg' }
    }

    case 'anteraja': {
      if (searchText.includes('same_day') || searchText.includes('same day') || searchText.includes('sameday')) {
        return { courierCompany, courierType: 'same_day' }
      }
      if (searchText.includes('next_day') || searchText.includes('next day') || searchText.includes('nextday')) {
        return { courierCompany, courierType: 'next_day' }
      }
      if (searchText.includes('cargo') || searchText.includes('kargo')) {
        return { courierCompany, courierType: 'cargo' }
      }
      return { courierCompany, courierType: 'reg' }
    }

    case 'dhl': {
      if (searchText.includes('express_intl') || searchText.includes('international')) {
        return { courierCompany, courierType: 'express_intl' }
      }
      return { courierCompany, courierType: 'express' }
    }

    default:
      return { courierCompany, courierType: 'reg' }
  }
}
