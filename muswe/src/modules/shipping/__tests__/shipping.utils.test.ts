import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  calculateCartWeight,
  resolveBiteshipCourier,
  validateAndGetShippingRate,
} from '../shipping.utils'
import { shippingService } from '../shipping.service'
import { DEFAULT_WEIGHT_GRAM } from '@/lib/constants'

vi.mock('../shipping.service')

describe('shipping.utils', () => {
  describe('calculateCartWeight', () => {
    it('should calculate weight correctly with provided variant weights', () => {
      const items = [
        { quantity: 2, product_variants: { weight_gram: 500 } },
        { quantity: 1, product_variants: { weight_gram: 200 } },
      ]
      expect(calculateCartWeight(items as any)).toBe(1200)
    })

    it('should fallback to product weight if variant weight is missing', () => {
      const items = [{ quantity: 2, product_variants: { products: { weight_gram: 600 } } }]
      expect(calculateCartWeight(items as any)).toBe(1200)
    })

    it('should fallback to DEFAULT_WEIGHT_GRAM if no weight is provided', () => {
      const items = [{ quantity: 3, product_variants: {} }]
      expect(calculateCartWeight(items as any)).toBe(3 * DEFAULT_WEIGHT_GRAM)
    })

    it('should handle empty cart', () => {
      expect(calculateCartWeight([])).toBe(0)
    })
  })

  describe('validateAndGetShippingRate', () => {
    beforeEach(() => {
      vi.clearAllMocks()
    })

    it('should return undefined if API call fails', async () => {
      vi.mocked(shippingService.calculateShippingRates).mockResolvedValue({ success: false } as any)
      const res = await validateAndGetShippingRate('zone1', 1000, {} as any)
      expect(res).toBeUndefined()
    })

    it('should return rate matching shippingRateId', async () => {
      const mockRates = [
        { id: 'rate1', price: 10000 },
        { id: 'rate2', price: 20000 },
      ]
      vi.mocked(shippingService.calculateShippingRates).mockResolvedValue({
        success: true,
        data: mockRates,
      } as any)

      const res = await validateAndGetShippingRate('zone1', 1000, {
        shippingRateId: 'rate2',
      } as any)
      expect(res).toEqual(mockRates[1])
    })
  })

  describe('resolveBiteshipCourier', () => {
    it('maps JNE YES display name to courier_company="jne" and courier_type="yes" (not "express")', () => {
      expect(
        resolveBiteshipCourier({
          courier_name: 'JNE (Yakin Esok Sampai (YES)) (1-1 hari)',
        })
      ).toEqual({ courierCompany: 'jne', courierType: 'yes' })
    })

    it('maps JNE Reguler, OKE, and JTR Trucking accurately', () => {
      expect(resolveBiteshipCourier({ courier_name: 'JNE (Reguler) (1-2 hari)' })).toEqual({
        courierCompany: 'jne',
        courierType: 'reg',
      })
      expect(resolveBiteshipCourier({ courier_name: 'JNE (OKE) (3-5 hari)' })).toEqual({
        courierCompany: 'jne',
        courierType: 'oke',
      })
      expect(resolveBiteshipCourier({ courier_name: 'JNE (JNE Trucking) (3-7 hari)' })).toEqual({
        courierCompany: 'jne',
        courierType: 'jtr',
      })
    })

    it('maps SiCepat Reguler, Besok Sampai Tujuan (BEST), HALU, and GOKIL accurately', () => {
      expect(
        resolveBiteshipCourier({ courier_name: 'SiCepat (Besok Sampai Tujuan) (1-1 hari)' })
      ).toEqual({ courierCompany: 'sicepat', courierType: 'best' })
      expect(resolveBiteshipCourier({ courier_name: 'SiCepat (HALU) (3-5 hari)' })).toEqual({
        courierCompany: 'sicepat',
        courierType: 'halu',
      })
      expect(resolveBiteshipCourier({ courier_name: 'SiCepat (GOKIL) (3-5 hari)' })).toEqual({
        courierCompany: 'sicepat',
        courierType: 'gokil',
      })
      expect(resolveBiteshipCourier({ courier_name: 'SiCepat (Reguler) (2-3 hari)' })).toEqual({
        courierCompany: 'sicepat',
        courierType: 'reg',
      })
    })

    it('maps J&T Express EZ and JND without misclassifying "Express" as courier_type="express"', () => {
      expect(resolveBiteshipCourier({ courier_name: 'J&T Express (EZ) (2-3 hari)' })).toEqual({
        courierCompany: 'jnt',
        courierType: 'ez',
      })
      expect(resolveBiteshipCourier({ courier_name: 'J&T Express (JND) (1-1 hari)' })).toEqual({
        courierCompany: 'jnt',
        courierType: 'jnd',
      })
    })

    it('maps TIKI, Pos Indonesia, and Anteraja services accurately', () => {
      expect(resolveBiteshipCourier({ courier_name: 'Tiki (ONS) (1-1 hari)' })).toEqual({
        courierCompany: 'tiki',
        courierType: 'ons',
      })
      expect(resolveBiteshipCourier({ courier_name: 'Tiki (Reguler) (2-2 hari)' })).toEqual({
        courierCompany: 'tiki',
        courierType: 'reg',
      })
      expect(resolveBiteshipCourier({ courier_name: 'Pos Indonesia (Pos Reguler) (2-2 hari)' })).toEqual({
        courierCompany: 'pos',
        courierType: 'reg',
      })
      expect(resolveBiteshipCourier({ courier_name: 'Pos Indonesia (Pos Nextday) (1-1 hari)' })).toEqual({
        courierCompany: 'pos',
        courierType: 'nextday',
      })
      expect(resolveBiteshipCourier({ courier_name: 'Anteraja (Same Day) (1-1 hari)' })).toEqual({
        courierCompany: 'anteraja',
        courierType: 'same_day',
      })
    })

    it('prefers explicit courier_code and courier_service_name stored at checkout', () => {
      expect(
        resolveBiteshipCourier({
          courier_code: 'jne',
          courier_service_name: 'yes',
          courier_name: 'Custom Label',
        })
      ).toEqual({ courierCompany: 'jne', courierType: 'yes' })
    })
  })
})
