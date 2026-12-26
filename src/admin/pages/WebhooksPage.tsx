import { useState } from 'react'
import { AdminLayout, Badge, Btn, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Select, SmallBtn, TextInput, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { dayTime, inputStyle } from '../lib/styles'

interface Delivery { id: string; event: string; status: string; statusCode: number | null; error: string | null; attempts: number; createdAt: string }
interface Webhook { id: string; url: string; event: string; isActive: boolean; createdAt: string; last: Pick<Delivery, 'status' | 'statusCode' | 'error' | 'createdAt'> | null }

const EVENT_LABEL: Record<string, string> = {
  '*': 'Everything', 'order.placed': 'Order placed', 'order.confirmed': 'Order confirmed', 'order.payment_received': 'Payment received', 'order.ready': 'Order ready',
  'order.out_for_delivery': 'Out for delivery', 'order.delivered': 'Order delivered', 'order.cancelled': 'Order cancelled', 'order.refunded': 'Order refunded', 'proof.sent': 'Proof sent', 'enquiry.received': 'Enquiry received', test: 'Test',
}
const result = (d: Webhook['last']) => !d ? <span style={{ color: '#64748B' }}>Nothing sent yet</span>
  : <span title={d.error ?? ''}><Badge label={d.status === 'sent' ? 'Delivered' : d.status === 'failed' ? 'Failed' : 'Trying again'} color={d.status === 'sent' ? '#10B981' : d.status === 'failed' ? '#EF4444' : '#F59E0B'} /> <span style={{ fontSize: 12, color: '#64748B' }}>{dayTime(d.createdAt)}</span></span>

export function WebhooksPage() {
  const { data, error, loading, reload } = useLoad(() => Promise.all([api.get<{ data: Webhook[] }>('/webhooks').then(r => r.data), api.get<string[]>('/webhooks/events')]), 'webhooks')
  const [edit, setEdit] = useState<{ id?: string; url: string; event: string; isActive: boolean } | null>(null)
  const [secret, setSecret] = useState('')
  const [history, setHistory] = useState<Webhook | null>(null)
  const [remove, setRemove] = useState<Webhook | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [hooks, events] = data ?? [[], []]

  const save = async () => {
    const { id, ...body } = edit!
    const row = id ? await api.patch<{ secret?: string }>(`/webhooks/${id}`, body) : await api.post<{ secret?: string }>('/webhooks', body)
    setEdit(null); setSecret(row.secret ?? ''); reload()
  }
  const test = async (w: Webhook) => {
    setMessage(null)
    try {
      const d = await api.post<Delivery>(`/webhooks/${w.id}/test`, {})
      setMessage(d.status === 'sent' ? { ok: true, text: `The receiver answered ${d.statusCode}. It works.` } : { ok: false, text: `Not delivered: ${d.error ?? 'no answer'}` })
    } catch (e) { setMessage({ ok: false, text: (e as Error).message }) }
    reload()
  }
  const newSecret = async () => { const row = await api.patch<{ secret: string }>(`/webhooks/${edit!.id}`, { newSecret: true }); setEdit(null); setSecret(row.secret) }

  return (
    <AdminLayout title="Webhooks" actions={<Btn label="+ Add Webhook" onClick={() => setEdit({ url: '', event: '*', isActive: true })} />}>
      <Notice tone="info">A webhook tells another system (accounting, a courier, Zapier…) the moment something happens here. Each call is signed, so the receiver can check it really came from you.</Notice>
      {message && <Notice tone={message.ok ? 'ok' : 'error'}>{message.text}</Notice>}
      <ListState loading={loading} error={error} reload={reload} empty={!hooks.length && 'No webhooks yet.'}>
        <Table columns={[{ key: 'url', label: 'Address' }, { key: 'event', label: 'When', width: 160 }, { key: 'status', label: 'Status', width: 90 }, { key: 'last', label: 'Last call', width: 230 }, { key: 'actions', label: '', width: 260 }]}
          rows={hooks.map(w => ({
            url: <code style={{ fontSize: 12, wordBreak: 'break-all' }}>{w.url}</code>, event: EVENT_LABEL[w.event] ?? w.event, status: <Badge label={w.isActive ? 'On' : 'Off'} color={w.isActive ? '#10B981' : '#64748B'} />, last: result(w.last),
            actions: <Actions><SmallBtn label="Send test" onClick={() => test(w)} /><SmallBtn label="History" onClick={() => setHistory(w)} /><SmallBtn label="Edit" onClick={() => setEdit({ id: w.id, url: w.url, event: w.event, isActive: w.isActive })} /><SmallBtn label="Delete" danger onClick={() => setRemove(w)} /></Actions>,
          }))} />
      </ListState>

      {edit && <FormModal title={edit.id ? 'Edit webhook' : 'Add webhook'} onClose={() => setEdit(null)} onSave={save}>
        <Field label="Address to call" hint="Must start with https://"><TextInput type="url" required autoFocus value={edit.url} onChange={e => setEdit({ ...edit, url: e.target.value })} placeholder="https://example.com/hooks/orders" /></Field>
        <Field label="When"><Select value={edit.event} onChange={e => setEdit({ ...edit, event: e.target.value })} options={['*', ...events].map(v => ({ value: v, label: EVENT_LABEL[v] ?? v }))} /></Field>
        <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={edit.isActive} onChange={e => setEdit({ ...edit, isActive: e.target.checked })} /> Switched on</label>
        {edit.id && <div><SmallBtn label="Make a new signing secret" onClick={() => { if (window.confirm('The old secret stops working at once. Continue?')) newSecret() }} /></div>}
      </FormModal>}
      {secret && <FormModal title="Signing secret" onClose={() => setSecret('')}>
        <Notice tone="warn">Copy this now. It is shown only once.</Notice>
        <input readOnly aria-label="Signing secret" value={secret} onFocus={e => e.target.select()} style={{ ...inputStyle, fontFamily: 'monospace' }} />
        <p style={{ fontSize: 12.5, color: '#64748B', margin: 0, lineHeight: 1.6 }}>The receiver checks the header <code>X-Webhook-Signature</code>: <code>sha256=</code> followed by the HMAC-SHA256 of <code>X-Webhook-Timestamp</code> + "." + the raw body, made with this secret.</p>
      </FormModal>}
      {history && <History hook={history} onClose={() => setHistory(null)} />}
      {remove && <FormModal title="Delete this webhook?" danger saveLabel="Delete" onClose={() => setRemove(null)} onSave={async () => { await api.delete(`/webhooks/${remove.id}`); setRemove(null); reload() }}>
        <p style={{ margin: 0, fontSize: 13.5 }}>{remove.url} will no longer be called.</p>
      </FormModal>}
    </AdminLayout>
  )
}

function History({ hook, onClose }: { hook: Webhook; onClose: () => void }) {
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Delivery[] }>(`/webhooks/${hook.id}/deliveries`).then(r => r.data), hook.id)
  return (
    <FormModal title="Last 50 calls" width={760} onClose={onClose}>
      <ListState loading={loading} error={error} reload={reload} empty={!data?.length && 'Nothing sent yet.'}>
        <Table columns={[{ key: 'at', label: 'Time', width: 160 }, { key: 'event', label: 'Event' }, { key: 'result', label: 'Result' }, { key: 'attempts', label: 'Tries', width: 70 }]}
          rows={(data ?? []).map(d => ({ at: dayTime(d.createdAt), event: EVENT_LABEL[d.event] ?? d.event, result: d.status === 'sent' ? `Delivered (${d.statusCode})` : `${d.status === 'failed' ? 'Failed' : 'Trying again'}: ${d.error ?? ''}`, attempts: d.attempts }))} />
      </ListState>
    </FormModal>
  )
}
