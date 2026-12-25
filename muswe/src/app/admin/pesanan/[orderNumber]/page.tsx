'use client'

import React, { use, useState } from 'react'

import {
  useAdminUpdateOrderStatus,
  useAdminUpdateTrackingNumber,
  useAdminOrderDetail,
  useAdminCheckPaymentStatus,
} from '@/modules/orders/hooks/useAdminOrders'

import { Button, AdminPageHeader, AdminPanel } from '@/shared/components'
import { createBrowserClient } from '@/lib/supabase/client'
import { fetchInvoiceHtml } from '@/app/invoice-actions'
import { ArrowLeft, Download, Printer } from 'lucide-react'
import { SmartLink as Link } from '@/shared/components'
import toast from 'react-hot-toast'
import { AdminOrderShippingPanel } from './components/AdminOrderShippingPanel'
import { AdminOrderStatusPanel } from './components/AdminOrderStatusPanel'
import { openShippingLabelPrintWindow } from './utils/printShippingLabel'

const supabase = createBrowserClient()

interface AdminOrderDetailPageProps {
  params: Promise<{
    orderNumber: string
  }>
}

function AdminOrderDetailContent({ params }: AdminOrderDetailPageProps): React.JSX.Element {
  const { orderNumber } = use(params)

  const { data: orderResponse, isLoading, isError, refetch } = useAdminOrderDetail(orderNumber as string)
  const order = orderResponse?.data
  const updateStatusMutation = useAdminUpdateOrderStatus()
  const updateTrackingMutation = useAdminUpdateTrackingNumber()
  const checkPaymentMutation = useAdminCheckPaymentStatus()

  const [trackingNumber, setTrackingNumber] = useState('')
  const [isEditingResi, setIsEditingResi] = useState(false)
  const [editResiNumber, setEditResiNumber] = useState('')
  const [isInvoiceLoading, setIsInvoiceLoading] = useState(false)
  const formattedDate = order?.created_at
    ? new Date(order.created_at).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-'

  const handleCheckPaymentStatus = async () => {
    if (!orderNumber) return
    toast.loading('Memeriksa status ke DOKU Gateway...', { id: 'check-doku' })
    try {
      const res = await checkPaymentMutation.mutateAsync(orderNumber as string)
      toast.dismiss('check-doku')
      if (res.order_status && res.order_status !== 'pending_payment') {
        toast.success(`Status pesanan berhasil diperbarui: ${res.order_status.toUpperCase()}`)
        refetch()
      } else {
        toast('Status di DOKU: Masih menunggu pembayaran / belum dibayar.', { icon: 'ℹ️' })
      }
    } catch (err: any) {
      toast.error(err?.message || 'Gagal memeriksa status pembayaran di DOKU', { id: 'check-doku' })
    }
  }

  const handleUpdateStatus = async (
    status: 'pending_payment' | 'processing' | 'shipped' | 'completed' | 'cancelled' | 'refunded'
  ) => {
    if (!order) return

    const confirmMsg =
      status === 'shipped' && !trackingNumber.trim()
        ? 'Apakah Anda yakin ingin melakukan pengiriman dan merequest Resi Otomatis via Biteship?'
        : `Apakah Anda yakin ingin mengubah status pesanan ke ${status}?`

    if (confirm(confirmMsg)) {
      toast.loading(
        status === 'shipped' && !trackingNumber.trim()
          ? 'Meminta nomor resi otomatis dari Biteship...'
          : 'Mengubah status pesanan...',
        { id: 'status-update' }
      )
      try {
        await updateStatusMutation.mutateAsync({
          orderId: order.id,
          status,
          trackingNumber: status === 'shipped' && trackingNumber.trim() ? trackingNumber.trim() : undefined,
        })
        toast.success('Status pesanan berhasil diubah', { id: 'status-update' })
        refetch()
      } catch (err: any) {
        toast.error(err?.message || 'Gagal mengubah status', { id: 'status-update' })
      }
    }
  }

  const handleUpdateResi = async () => {
    if (!order) return
    if (!editResiNumber.trim()) {
      toast.error('Nomor resi tidak boleh kosong')
      return
    }

    toast.loading('Menyimpan resi...', { id: 'resi-update' })
    try {
      await updateTrackingMutation.mutateAsync({
        orderId: order.id,
        trackingNumber: editResiNumber.trim(),
      })
      toast.success('Resi berhasil diperbarui', { id: 'resi-update' })
      setIsEditingResi(false)
      refetch()
    } catch {
      toast.error('Gagal memperbarui resi', { id: 'resi-update' })
    }
  }

  const handlePrintResi = () => {
    if (!order?.order_shipping?.tracking_number) {
      toast.error('Nomor resi belum tersedia untuk dicetak')
      return
    }
    const opened = openShippingLabelPrintWindow(order)
    if (!opened) {
      toast.error('Popup diblokir browser. Izinkan popup untuk mencetak resi.')
    }
  }

  const handleDownloadInvoice = async () => {
    if (!order) return
    setIsInvoiceLoading(true)
    try {
      const { data: invoiceRes, error } = await supabase.functions.invoke('generate-invoice', {
        body: { order_number: order.order_number },
      })

      if (error || !invoiceRes?.success) {
        toast.error('Gagal menghasilkan invoice')
        return
      }

      if (order.order_number) {
        const htmlString =
          invoiceRes?.data?.invoice_html || (await fetchInvoiceHtml(order.order_number))
        const blob = new Blob([htmlString], { type: 'text/html' })
        const blobUrl = URL.createObjectURL(blob)
        window.open(blobUrl, '_blank')
      } else {
        toast.error('Gagal menemukan tautan unduh invoice')
      }
    } catch (err) {
      console.error(err)
      toast.error('Gagal mengunduh invoice')
    } finally {
      setIsInvoiceLoading(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <p className="text-neutral-400 text-xs tracking-wider uppercase animate-pulse">
          Memuat detail pesanan...
        </p>
      </div>
    )
  }

  if (isError || !order) {
    return (
      <div className="text-center py-12 space-y-4">
        <p className="text-red-500 text-sm">Gagal memuat detail pesanan.</p>
        <Link href="/admin/pesanan">
          <Button variant="outline" className="text-xs uppercase border-neutral-200">
            <ArrowLeft size={13} className="mr-1 inline" /> Kembali ke Daftar
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto font-sans text-xs">
      <AdminPageHeader
        title={`Pesanan ${order.order_number}`}
        subtitle={formattedDate ? `Dibuat pada: ${formattedDate}` : 'Dibuat pada: ...'}
      >
        <div className="flex items-center gap-2">
          <Link href="/admin/pesanan">
            <Button
              variant="outline"
              className="p-2 border-neutral-200 text-neutral-500 hover:text-neutral-900"
            >
              <ArrowLeft size={14} />
            </Button>
          </Link>
          {order.order_shipping?.tracking_number && (
            <Button
              onClick={handlePrintResi}
              variant="outline"
              className="text-xs font-bold uppercase py-2.5 px-4 border-neutral-800 text-neutral-800 hover:bg-neutral-50"
            >
              <Printer size={13} className="mr-1.5" /> Cetak Resi
            </Button>
          )}
          <Button
            onClick={handleDownloadInvoice}
            variant="outline"
            isLoading={isInvoiceLoading}
            className="text-xs font-bold uppercase py-2.5 px-4 border-neutral-800 text-neutral-800 hover:bg-neutral-50"
          >
            <Download size={13} className="mr-1.5" /> Unduh Invoice
          </Button>
        </div>
      </AdminPageHeader>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-2 space-y-8">
          <AdminPanel title="Item Belanja">
            <div className="divide-y divide-neutral-100">
              {order.order_items.map((item) => (
                <div key={item.id} className="py-3.5 flex justify-between items-center text-sm">
                  <div>
                    <p className="font-semibold text-neutral-800">{item.product_name}</p>
                    <p className="text-xs text-neutral-400 mt-1">
                      Varian: {item.variant_name} | SKU: {item.sku}
                    </p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {item.quantity} x Rp {item.price.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <span className="font-bold text-neutral-900 whitespace-nowrap">
                    Rp {item.subtotal.toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
            </div>
          </AdminPanel>

          <AdminOrderShippingPanel
            orderShipping={order.order_shipping}
            isEditingResi={isEditingResi}
            editResiNumber={editResiNumber}
            setEditResiNumber={setEditResiNumber}
            setIsEditingResi={setIsEditingResi}
            handleUpdateResi={handleUpdateResi}
            handlePrintResi={handlePrintResi}
            isUpdatingTracking={updateTrackingMutation.isPending}
          />

          {order.notes && (
            <AdminPanel title="Catatan Pelanggan" className="bg-brand-cream/20">
              <p className="text-xs text-neutral-700 whitespace-pre-wrap leading-relaxed">
                {order.notes}
              </p>
            </AdminPanel>
          )}
        </div>

        <div className="space-y-8">
          <AdminOrderStatusPanel
            status={order.status}
            trackingNumber={trackingNumber}
            setTrackingNumber={setTrackingNumber}
            handleUpdateStatus={handleUpdateStatus}
            handleCheckPaymentStatus={handleCheckPaymentStatus}
            isCheckingPayment={checkPaymentMutation.isPending}
          />

          <AdminPanel title="Rincian Biaya">
            <div className="space-y-3 text-neutral-600 font-medium">
              <div className="flex justify-between">
                <span>Subtotal Produk</span>
                <span className="font-semibold text-neutral-900">
                  Rp {order.subtotal.toLocaleString('id-ID')}
                </span>
              </div>
              {Number(order.discount_amount) > 0 && (
                <div className="flex justify-between font-semibold">
                  <span>Voucher Diskon</span>
                  <span className="text-red-600">
                    - Rp {order.discount_amount.toLocaleString('id-ID')}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Ongkos Kirim</span>
                <span className="font-semibold text-neutral-900">
                  Rp {order.shipping_cost.toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex justify-between items-center text-neutral-900 border-t border-neutral-100 pt-3 mt-1.5 font-heading font-bold text-sm">
                <span>Total Bayar</span>
                <span className="text-base">Rp {order.total_amount.toLocaleString('id-ID')}</span>
              </div>
            </div>
          </AdminPanel>
        </div>
      </div>
    </div>
  )
}

export default function AdminOrderDetailPage({
  params,
}: AdminOrderDetailPageProps): React.JSX.Element {
  return (
    <React.Suspense fallback={<div className="p-8 text-center">Memuat data pesanan...</div>}>
      <AdminOrderDetailContent params={params} />
    </React.Suspense>
  )
}
