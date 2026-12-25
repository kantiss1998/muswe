import type { Order } from '@/modules/orders/types'

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Opens a clean, print-ready A6 (100mm x 150mm) shipping label window for the given order.
 */
export function openShippingLabelPrintWindow(order: Order): boolean {
  const shipping = order.order_shipping
  if (!shipping?.tracking_number) return false

  const itemsHtml = order.order_items
    .map(
      (item) => `
        <tr>
          <td class="item-name">
            <strong>${escapeHtml(item.product_name)}</strong>
            <div class="item-meta">${escapeHtml(item.variant_name)} &middot; SKU: ${escapeHtml(item.sku)}</div>
          </td>
          <td class="item-qty">${Number(item.quantity) || 1}x</td>
        </tr>
      `
    )
    .join('')

  const totalQty = order.order_items.reduce((sum, i) => sum + (Number(i.quantity) || 1), 0)
  const countrySuffix =
    shipping.country_name && shipping.country_code && shipping.country_code !== 'ID'
      ? `, ${escapeHtml(shipping.country_name)}`
      : ''

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Resi ${escapeHtml(order.order_number)} - ${escapeHtml(shipping.tracking_number)}</title>
  <style>
    @page { size: 100mm 150mm; margin: 4mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #111;
      background: #f5f5f5;
      padding: 16px;
    }
    .toolbar {
      max-width: 100mm;
      margin: 0 auto 12px;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .toolbar button {
      background: #111;
      color: #fff;
      border: none;
      padding: 8px 16px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      cursor: pointer;
    }
    .label {
      width: 96mm;
      min-height: 140mm;
      margin: 0 auto;
      background: #fff;
      border: 1.5px solid #111;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid #111;
      padding-bottom: 6px;
    }
    .brand {
      font-size: 18px;
      font-weight: 800;
      letter-spacing: 0.14em;
    }
    .order-meta {
      text-align: right;
      font-size: 10px;
      line-height: 1.35;
    }
    .courier-box {
      border: 1px solid #111;
      padding: 6px 8px;
      text-align: center;
    }
    .courier-name {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .resi-label {
      font-size: 9px;
      text-transform: uppercase;
      color: #555;
      margin-top: 4px;
    }
    .resi-number {
      font-family: "Courier New", Courier, monospace;
      font-size: 17px;
      font-weight: 800;
      letter-spacing: 0.08em;
      margin-top: 2px;
      word-break: break-all;
    }
    .section {
      border-bottom: 1px dashed #999;
      padding-bottom: 6px;
    }
    .section-title {
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #444;
      margin-bottom: 3px;
    }
    .recipient-name {
      font-size: 13px;
      font-weight: 800;
    }
    .recipient-phone {
      font-size: 11px;
      font-weight: 600;
      margin-top: 1px;
    }
    .address {
      font-size: 11px;
      line-height: 1.4;
      margin-top: 3px;
    }
    .region {
      font-size: 10px;
      font-weight: 700;
      margin-top: 3px;
    }
    .sender {
      font-size: 10px;
      line-height: 1.4;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
    }
    td {
      padding: 3px 0;
      vertical-align: top;
      border-bottom: 1px solid #eee;
    }
    .item-meta {
      font-size: 9px;
      color: #555;
    }
    .item-qty {
      text-align: right;
      font-weight: 800;
      white-space: nowrap;
      padding-left: 8px;
    }
    .notes {
      font-size: 10px;
      background: #fafafa;
      border: 1px solid #ddd;
      padding: 5px 6px;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .label { border: 1.5px solid #000; width: 100%; min-height: auto; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button onclick="window.print()">Cetak Label Resi</button>
  </div>
  <div class="label">
    <div class="header">
      <div class="brand">MUSWE</div>
      <div class="order-meta">
        <div><strong>${escapeHtml(order.order_number)}</strong></div>
        <div>Total Item: ${totalQty} pcs</div>
      </div>
    </div>

    <div class="courier-box">
      <div class="courier-name">${escapeHtml(shipping.courier_name || 'EKSPEDISI')}</div>
      <div class="resi-label">No. Resi / Airway Bill</div>
      <div class="resi-number">${escapeHtml(shipping.tracking_number)}</div>
    </div>

    <div class="section">
      <div class="section-title">Penerima</div>
      <div class="recipient-name">${escapeHtml(shipping.recipient_name)}</div>
      <div class="recipient-phone">${escapeHtml(shipping.phone)}</div>
      <div class="address">${escapeHtml(shipping.full_address)}</div>
      <div class="region">
        Kec. ${escapeHtml(shipping.district_name)}, ${escapeHtml(shipping.city_name)},
        ${escapeHtml(shipping.province_name)} ${escapeHtml(shipping.postal_code)}${countrySuffix}
      </div>
    </div>

    <div class="section">
      <div class="section-title">Pengirim</div>
      <div class="sender">
        <strong>Muswe Daily</strong> &middot; 085157220101<br />
        Bandung, Jawa Barat 40295
      </div>
    </div>

    <div>
      <div class="section-title">Isi Paket</div>
      <table>
        <tbody>${itemsHtml}</tbody>
      </table>
    </div>

    ${
      order.notes
        ? `<div class="notes"><strong>Catatan:</strong> ${escapeHtml(order.notes)}</div>`
        : ''
    }
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`

  const blob = new Blob([html], { type: 'text/html' })
  const blobUrl = URL.createObjectURL(blob)
  const popup = window.open(blobUrl, '_blank')
  if (!popup) {
    URL.revokeObjectURL(blobUrl)
    return false
  }
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000)
  return true
}
