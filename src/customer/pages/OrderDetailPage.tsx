import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { orderToCartItems } from '../lib/reorder'
import { OrderTracker, ProofBox, OrderMessages } from '../components/OrderExtras'
import { cancelCustomerOrder, downloadCustomerAttachment, downloadCustomerFile, errorText, fetchCustomerOrder, fetchMyReviews, type CustomerOrder, type MyReviews } from '../../lib/api'
import { OrderPay } from '../components/OrderPay'
import { ReviewForm } from '../components/Reviews'

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { session } = useAuth()
  const { addItem } = useCart()
  const navigate = useNavigate()
  const [order, setOrder] = useState<CustomerOrder | null>(null)
  const [error, setError] = useState('')
  const [reviews, setReviews] = useState<MyReviews['waiting']>([])
  const token = session?.access_token
  const load = useCallback(() => {
    if (!id || !token) return
    fetchCustomerOrder(id, token).then(setOrder).catch(err => setError(err instanceof Error ? err.message : 'Order not found'))
  }, [id, token])
  useEffect(load, [load])
  const delivered = order?.status === 'delivered'
  useEffect(() => { if (delivered && token) fetchMyReviews(token).then(r => setReviews(r.waiting)).catch(() => {}) }, [delivered, token])
  if (!session) return <div className="storefront-order-flow" style={{ padding: 60, textAlign: 'center' }}><Link to="/login" state={{ from: `/orders/${id}` }}>Sign in to view this order</Link></div>
  if (error) return <div className="storefront-order-flow" style={{ padding: 60, textAlign: 'center', color: '#B91C1C' }}>{error}</div>
  if (!order) return <div className="storefront-order-flow" style={{ padding: 60, textAlign: 'center' }}>Loading order…</div>
  const cancellable = order.canCancel ?? false
  const toReview = order.items.filter((item, i, all) => reviews.some(w => w.productId === item.productId) && all.findIndex(x => x.productId === item.productId) === i)
  const cancel = async () => {
    if (!session.access_token || !window.confirm('Cancel this order?')) return
    try { await cancelCustomerOrder(order.id, session.access_token, 'Cancelled by customer') } catch (e) { alert(errorText(e)) }
    load()
  }
  const reorder = () => {
    const { items } = orderToCartItems(order)
    if (!items.length) { alert('These products are no longer available.'); return }
    items.forEach(addItem)
    navigate('/cart')
  }
  return <div className="storefront-order-flow" style={{ minHeight: '100vh', background: '#F8FAFC', padding: '34px 20px', fontFamily: 'system-ui' }}><div style={{ maxWidth: 820, margin: '0 auto' }}><Link to="/account?tab=orders">← My Orders</Link><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', margin: '18px 0', gap: 14, flexWrap: 'wrap' }}><div><h1 style={{ margin: 0, fontSize: 24 }}>{order.orderNumber}</h1><div style={{ color: '#64748B', marginTop: 5 }}>{new Date(order.createdAt).toLocaleString()}</div></div><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><div style={{ textAlign: 'right', textTransform: 'capitalize' }}><strong>{order.status.replaceAll('_', ' ')}</strong><div style={{ color: order.paymentStatus === 'paid' ? '#047857' : '#D97706', fontSize: 12 }}>Payment: {order.paymentStatus.replaceAll('_', ' ')}</div></div><button onClick={reorder} style={{ background: '#1D4ED8', color: '#fff', border: 'none', borderRadius: 9, padding: '10px 18px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Reorder</button></div></div>
    {order.placedByName && <div style={{ fontSize: 13, color: '#7C3AED', marginBottom: 10 }}>Placed by {order.placedByName}</div>}
    <OrderPay order={order} token={session.access_token} onChange={load} />
    <OrderTracker order={order} />
    <ProofBox order={order} token={session.access_token} onChange={load} />
    <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: 20, marginBottom: 13 }}><h2 style={{ fontSize: 16, marginTop: 0 }}>Delivery</h2><div>{order.contactName} · {order.contactPhone}<br />{order.deliveryLine1}{order.deliveryLine2 && `, ${order.deliveryLine2}`}<br />{order.deliveryCity}, {order.deliveryEmirate}, {order.deliveryCountry}</div>{order.deliveryNotes && <p style={{ color: '#64748B' }}>Notes: {order.deliveryNotes}</p>}</section>
    <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: 20, marginBottom: 13 }}><h2 style={{ fontSize: 16, marginTop: 0 }}>Items</h2>{order.items.map(item => <div key={item.id} style={{ padding: '12px 0', borderBottom: '1px solid #F1F5F9' }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{item.productName} × {item.quantity}</strong><strong>AED {Number(item.total).toFixed(2)}</strong></div>{item.fieldValues.map(field => <div key={field.id} style={{ fontSize: 13, color: '#64748B', marginTop: 4 }}>{field.fieldLabel}: {field.displayValue}</div>)}{item.attachments.map(file => <button key={file.id} onClick={() => downloadCustomerAttachment(order.id, file.id, session.access_token, file.originalName)} style={{ display: 'block', marginTop: 6, border: 0, background: 'none', padding: 0, color: '#1D4ED8', cursor: 'pointer' }}>📎 Download {file.originalName}</button>)}</div>)}<div style={{ marginTop: 14, display: 'grid', gap: 5 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Net</span><span>AED {Number(order.subtotal).toFixed(2)}</span></div><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>VAT included</span><span>AED {Number(order.vatAmount).toFixed(2)}</span></div><div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 18 }}><span>Total</span><span>AED {Number(order.total).toFixed(2)}</span></div></div>
      {order.invoices?.map(i => <button key={i.id} onClick={() => downloadCustomerFile(`/portal/invoices/${i.id}/pdf`, session.access_token, `${i.invoiceNumber}.pdf`).catch(e => alert(errorText(e)))} style={{ marginTop: 14, marginRight: 9, border: '1px solid #CBD5E1', background: '#fff', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{i.type === 'invoice' ? 'Invoice' : 'Credit note'} {i.invoiceNumber} (PDF)</button>)}
    </section>
    {toReview.length > 0 && <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: 20, marginBottom: 13 }}><h2 style={{ fontSize: 16, margin: 0 }}>How did we do?</h2>{toReview.map(item => <ReviewForm key={item.productId} productId={item.productId} productName={item.productName} token={session.access_token} onSent={() => {}} />)}</section>}
    <section style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, padding: 20 }}><h2 style={{ fontSize: 16, marginTop: 0 }}>Order timeline</h2>{order.timeline.map(event => <div key={event.id} style={{ padding: '8px 0', borderBottom: '1px solid #F1F5F9' }}><strong style={{ textTransform: 'capitalize' }}>{event.status.replaceAll('_', ' ')}</strong><span style={{ color: '#64748B', fontSize: 12, marginLeft: 9 }}>{new Date(event.createdAt).toLocaleString()}</span>{event.note && <div style={{ color: '#64748B', fontSize: 13 }}>{event.note}</div>}</div>)}</section>
    <div style={{ marginTop: 13 }}><OrderMessages key={order.proofStatus ?? "none"} orderId={order.id} token={session.access_token} /></div>
    {cancellable && <button onClick={cancel} style={{ marginTop: 15, border: '1px solid #FCA5A5', color: '#DC2626', background: '#fff', borderRadius: 8, padding: '9px 14px', cursor: 'pointer' }}>Cancel order</button>}
  </div></div>
}
