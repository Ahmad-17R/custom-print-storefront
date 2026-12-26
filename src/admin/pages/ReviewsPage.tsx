import { useState } from 'react'
import { AdminLayout, Badge, Btn, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Row, Select, SmallBtn, Tabs, TextArea, TextInput, useLoad } from '../components/ui'
import { api, errorText } from '../../lib/api'
import { day } from '../lib/styles'

interface Review { id: string; authorName: string; rating: number; title: string | null; body: string; status: 'pending' | 'approved' | 'rejected'; reply: string | null; createdAt: string; product: { name: string }; customer: { fullName: string | null; email: string } | null }
interface Faq { id: string; question: string; answer: string; productId: string | null; sortOrder: number; isActive: boolean; product: { name: string } | null }
type Tab = 'pending' | 'approved' | 'rejected' | 'faq'
const COLOR = { pending: '#F59E0B', approved: '#10B981', rejected: '#EF4444' }

export function ReviewsPage() {
  const [tab, setTab] = useState<Tab>('pending')
  return (
    <AdminLayout title="Reviews & Questions">
      <Tabs<Tab> value={tab} onChange={setTab} options={[{ value: 'pending', label: 'Reviews to check' }, { value: 'approved', label: 'Shown' }, { value: 'rejected', label: 'Hidden' }, { value: 'faq', label: 'Questions & answers' }]} />
      {tab === 'faq' ? <Faqs /> : <Reviews key={tab} status={tab} />}
    </AdminLayout>
  )
}

function Reviews({ status }: { status: 'pending' | 'approved' | 'rejected' }) {
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Review[] }>(`/product-reviews?pageSize=100&status=${status}`).then(r => r.data), status)
  const [reply, setReply] = useState<Review | null>(null)
  const [err, setErr] = useState('')
  const set = async (r: Review, to: Review['status']) => { setErr(''); try { await api.patch(`/product-reviews/${r.id}`, { status: to }); reload() } catch (e) { setErr(errorText(e)) } }
  return <>
    {err && <Notice>{err}</Notice>}
    <ListState loading={loading} error={error} reload={reload} empty={!data?.length && (status === 'pending' ? 'Nothing to check. Customers can review a product after it is delivered.' : 'Nothing here.')}>
      <Table columns={[{ key: 'product', label: 'Product', width: 180 }, { key: 'rating', label: 'Stars', width: 90 }, { key: 'text', label: 'Review' }, { key: 'who', label: 'From', width: 170 }, { key: 'actions', label: '', width: 230 }]}
        rows={(data ?? []).map(r => ({
          product: r.product.name, rating: <span aria-label={`${r.rating} of 5 stars`} style={{ color: '#B45309', letterSpacing: 1 }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>,
          text: <div style={{ lineHeight: 1.5 }}>{r.title && <strong>{r.title}<br /></strong>}{r.body}{r.reply && <div style={{ marginTop: 6, color: '#475569', borderLeft: '3px solid #E2E8F0', paddingLeft: 8 }}>Your reply: {r.reply}</div>}</div>,
          who: <>{r.customer?.fullName ?? r.authorName}<div style={{ fontSize: 12, color: '#64748B' }}>{day(r.createdAt)}</div><Badge label={r.status} color={COLOR[r.status]} /></>,
          actions: <Actions>{r.status !== 'approved' && <SmallBtn label="Show in shop" onClick={() => set(r, 'approved')} />}{r.status !== 'rejected' && <SmallBtn label="Hide" danger onClick={() => set(r, 'rejected')} />}<SmallBtn label={r.reply ? 'Edit reply' : 'Reply'} onClick={() => setReply(r)} /></Actions>,
        }))} />
    </ListState>
    {reply && <FormModal title={`Reply to ${reply.authorName}`} onClose={() => setReply(null)} onSave={async () => { await api.patch(`/product-reviews/${reply.id}`, { reply: reply.reply ?? '' }); setReply(null); reload() }}>
      <Field label="Your reply" hint="Shown under the review in the shop"><TextArea autoFocus value={reply.reply ?? ''} onChange={e => setReply({ ...reply, reply: e.target.value })} /></Field>
    </FormModal>}
  </>
}

function Faqs() {
  const { data, error, loading, reload } = useLoad(() => Promise.all([api.get<{ data: Faq[] }>('/product-faqs').then(r => r.data), api.get<{ data: { id: string; name: string }[] }>('/products?pageSize=500').then(r => r.data)]), 'faqs')
  const [edit, setEdit] = useState<Partial<Faq> | null>(null)
  const [faqs, products] = data ?? [[], []]
  const save = async () => {
    const { id, question, answer, productId, sortOrder, isActive } = edit!, body = { question, answer, productId: productId || null, sortOrder: Number(sortOrder) || 0, isActive }
    if (id) await api.patch(`/product-faqs/${id}`, body); else await api.post('/product-faqs', body)
    setEdit(null); reload()
  }
  return <>
    <div style={{ marginBottom: 14 }}><Btn label="+ Add Question" onClick={() => setEdit({ question: '', answer: '', productId: null, sortOrder: 0, isActive: true })} /></div>
    <ListState loading={loading} error={error} reload={reload} empty={!faqs.length && 'No questions yet. Add the ones customers ask most: delivery time, paper, artwork, returns.'}>
      <Table columns={[{ key: 'q', label: 'Question' }, { key: 'where', label: 'Shown on', width: 180 }, { key: 'on', label: '', width: 80 }, { key: 'actions', label: '', width: 140 }]}
        rows={faqs.map(f => ({
          q: <div style={{ lineHeight: 1.5 }}><strong style={{ fontWeight: 600 }}>{f.question}</strong><div style={{ color: '#475569' }}>{f.answer}</div></div>, where: f.product?.name ?? 'Every product', on: <Badge label={f.isActive ? 'On' : 'Off'} color={f.isActive ? '#10B981' : '#64748B'} />,
          actions: <Actions><SmallBtn label="Edit" onClick={() => setEdit(f)} /><SmallBtn label="Delete" danger onClick={async () => { if (window.confirm('Delete this question?')) { await api.delete(`/product-faqs/${f.id}`); reload() } }} /></Actions>,
        }))} />
    </ListState>
    {edit && <FormModal title={edit.id ? 'Edit question' : 'Add question'} onClose={() => setEdit(null)} onSave={save}>
      <Field label="Question"><TextInput required autoFocus value={edit.question ?? ''} onChange={e => setEdit({ ...edit, question: e.target.value })} /></Field>
      <Field label="Answer"><TextArea required value={edit.answer ?? ''} onChange={e => setEdit({ ...edit, answer: e.target.value })} /></Field>
      <Row>
        <Field label="Show on"><Select value={edit.productId ?? ''} onChange={e => setEdit({ ...edit, productId: e.target.value || null })} options={[{ value: '', label: 'Every product' }, ...products.map(p => ({ value: p.id, label: p.name }))]} /></Field>
        <Field label="Order" hint="Lower numbers come first"><TextInput type="number" value={edit.sortOrder ?? 0} onChange={e => setEdit({ ...edit, sortOrder: Number(e.target.value) })} /></Field>
      </Row>
      <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={edit.isActive ?? true} onChange={e => setEdit({ ...edit, isActive: e.target.checked })} /> Show in the shop</label>
    </FormModal>}
  </>
}
