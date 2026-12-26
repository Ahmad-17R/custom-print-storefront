import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AdminLayout, Badge, Btn, Table } from '../components/AdminLayout'
import { Actions, Field, FormModal, ListState, Notice, Select, SmallBtn, Tabs, TextArea, TextInput, useLoad } from '../components/ui'
import { useAuth } from '../lib/AuthContext'
import { api, errorText } from '../../lib/api'
import { dayTime } from '../lib/styles'

type Tab = 'messages' | 'templates' | 'connections'
interface Message { id: string; channel: string; to: string; subject: string | null; body: string; status: string; error: string | null; attempts: number; createdAt: string; sentAt: string | null }
interface Template { key: string; name: string; variables: string[]; subject: string; body: string; isActive: boolean; customised: boolean }
interface Connection { key: string; name: string; connected: boolean; needs: string[]; off: string; note?: string }

export function EmailTemplatesPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const messages = can('email-templates')
  const tab = (messages ? params.get('tab') as Tab : null) ?? (messages ? 'messages' : 'connections')
  return (
    <AdminLayout title="Messages & Emails">
      {messages && <Tabs<Tab> value={tab} onChange={t => setParams({ tab: t }, { replace: true })} options={[{ value: 'messages', label: 'Sent messages' }, { value: 'templates', label: 'Email texts' }, { value: 'connections', label: 'Connections' }]} />}
      {tab === 'messages' ? <Outbox /> : tab === 'templates' ? <Templates /> : <Connections />}
    </AdminLayout>
  )
}

const STATUS: Record<string, [string, string]> = {
  sent: ['Sent', '#10B981'], queued: ['Waiting', '#1D4ED8'], sending: ['Sending', '#1D4ED8'], failed: ['Failed', '#EF4444'], not_configured: ['Not sent: no connection', '#F59E0B'],
}
function Outbox() {
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState<Message | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Message[]; meta: { total: number } }>(`/outbox?pageSize=100${status ? `&status=${status}` : ''}`), status)
  const resend = async (m: Message) => {
    setNote(null)
    try { await api.post(`/outbox/${m.id}/resend`, {}); setNote({ ok: true, text: `Sent to ${m.to}` }) } catch (e) { setNote({ ok: false, text: errorText(e) }) }
    reload()
  }
  return <>
    <div style={{ maxWidth: 260, marginBottom: 14 }}><Select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)} options={[{ value: '', label: 'All messages' }, ...['sent', 'queued', 'failed', 'not_configured'].map(s => ({ value: s, label: STATUS[s][0] }))]} /></div>
    {note && <Notice tone={note.ok ? 'ok' : 'error'}>{note.text}</Notice>}
    <ListState loading={loading} error={error} reload={reload} empty={!data?.data.length && 'No messages here yet. Order confirmations, invoices and reminders will appear as they are sent.'}>
      <Table columns={[{ key: 'at', label: 'Time', width: 150 }, { key: 'to', label: 'To' }, { key: 'subject', label: 'Message' }, { key: 'status', label: 'Status', width: 190 }, { key: 'actions', label: '', width: 90 }]}
        onRowClick={r => setOpen(data!.data.find(m => m.id === r.id) ?? null)}
        rows={(data?.data ?? []).map(m => ({
          id: m.id, at: dayTime(m.createdAt), to: `${m.channel === 'email' ? '' : `${m.channel === 'sms' ? 'SMS' : 'WhatsApp'} · +`}${m.to}`, subject: m.subject ?? m.body.slice(0, 80),
          status: <span title={m.error ?? ''}><Badge label={(STATUS[m.status] ?? [m.status])[0]} color={(STATUS[m.status] ?? ['', '#64748B'])[1]} /></span>,
          actions: ['failed', 'not_configured', 'sent'].includes(m.status) ? <SmallBtn label="Send again" onClick={() => resend(m)} /> : '',
        }))} />
    </ListState>
    {open && <FormModal title={open.subject ?? 'Message'} width={620} onClose={() => setOpen(null)}>
      <div style={{ fontSize: 12.5, color: '#64748B' }}>To {open.to} · {open.sentAt ? `sent ${dayTime(open.sentAt)}` : (STATUS[open.status] ?? [open.status])[0]}{open.attempts > 1 ? ` · ${open.attempts} tries` : ''}</div>
      {open.error && <Notice>{open.error}</Notice>}
      <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13.5, margin: 0, lineHeight: 1.6, wordBreak: 'break-word' }}>{open.body}</pre>
    </FormModal>}
  </>
}

function Templates() {
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Template[] }>('/email-templates').then(r => r.data), 'templates')
  const [edit, setEdit] = useState<Template | null>(null)
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null)
  const show = async (t: Template) => { try { setPreview(await api.post(`/email-templates/${t.key}/preview`, { subject: t.subject, body: t.body })) } catch (e) { alert(errorText(e)) } }
  return <>
    <ListState loading={loading} error={error} reload={reload}>
      <Table columns={[{ key: 'name', label: 'Email', width: 260 }, { key: 'subject', label: 'Subject' }, { key: 'status', label: '', width: 170 }, { key: 'actions', label: '', width: 150 }]}
        rows={(data ?? []).map(t => ({
          name: <strong style={{ fontWeight: 600 }}>{t.name}</strong>, subject: t.subject,
          status: <Actions><Badge label={t.isActive ? 'On' : 'Off'} color={t.isActive ? '#10B981' : '#64748B'} />{t.customised && <Badge label="Changed" color="#8B5CF6" />}</Actions>,
          actions: <Actions><SmallBtn label="Edit" onClick={() => setEdit(t)} /><SmallBtn label="Preview" onClick={() => show(t)} /></Actions>,
        }))} />
    </ListState>
    {edit && <FormModal title={edit.name} width={680} onClose={() => setEdit(null)} onSave={async () => { await api.put(`/email-templates/${edit.key}`, { subject: edit.subject, body: edit.body, isActive: edit.isActive }); setEdit(null); reload() }}>
      <Field label="Subject"><TextInput required value={edit.subject} onChange={e => setEdit({ ...edit, subject: e.target.value })} /></Field>
      <Field label="Message" hint={<>A line like <code>[Label]({'{{orderLink}}'})</code> becomes a button. The company name and address are added below automatically.</>}><TextArea required rows={12} value={edit.body} onChange={e => setEdit({ ...edit, body: e.target.value })} /></Field>
      <div>
        <div style={{ fontSize: 12, fontWeight: 600, color: '#64748B', marginBottom: 6 }}>Values you can use (click to add)</div>
        <Actions>{edit.variables.map(v => <SmallBtn key={v} label={`{{${v}}}`} onClick={() => setEdit({ ...edit, body: `${edit.body}{{${v}}}` })} />)}</Actions>
      </div>
      {!['reset_password', 'verify_email'].includes(edit.key) && <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={edit.isActive} onChange={e => setEdit({ ...edit, isActive: e.target.checked })} /> Send this email</label>}
      <Actions><SmallBtn label="Preview" onClick={() => show(edit)} />{edit.customised && <SmallBtn label="Back to the original text" onClick={async () => { await api.delete(`/email-templates/${edit.key}`); setEdit(null); reload() }} />}</Actions>
    </FormModal>}
    {preview && <FormModal title={preview.subject} width={680} onClose={() => setPreview(null)}>
      <iframe title="Email preview" sandbox="" srcDoc={preview.html} style={{ width: '100%', height: 460, border: '1px solid #E2E8F0', borderRadius: 8 }} />
    </FormModal>}
  </>
}

function Connections() {
  const { can } = useAuth()
  const { data, error, loading, reload } = useLoad(() => api.get<Connection[]>('/integrations'), 'integrations')
  const [to, setTo] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const test = async () => {
    setNote(null)
    try { setNote({ ok: true, text: (await api.post<{ message: string }>('/integrations/test-email', { to })).message }) } catch (e) { setNote({ ok: false, text: errorText(e) }) }
  }
  return (
    <ListState loading={loading} error={error} reload={reload}>
      <Notice tone="info">The keys for these services are kept on the server (Render → Environment), not in this panel, so staff can never read them.</Notice>
      <Table columns={[{ key: 'name', label: 'Service', width: 240 }, { key: 'status', label: 'Status', width: 130 }, { key: 'info', label: '' }]}
        rows={(data ?? []).map(c => ({
          name: <strong style={{ fontWeight: 600 }}>{c.name}</strong>, status: <Badge label={c.connected ? 'Connected' : 'Not connected'} color={c.connected ? '#10B981' : '#F59E0B'} />,
          info: c.connected ? c.note ?? 'Working' : <span style={{ lineHeight: 1.6 }}>{c.off}<br /><span style={{ fontSize: 12, color: '#64748B' }}>Needs: {c.needs.join(', ')}</span></span>,
        }))} />
      {can('settings') && data?.find(c => c.key === 'email')?.connected && <form onSubmit={e => { e.preventDefault(); test() }} style={{ marginTop: 18, maxWidth: 460 }}>
        {note && <Notice tone={note.ok ? 'ok' : 'error'}>{note.text}</Notice>}
        <Field label="Send a test email to"><div style={{ display: 'flex', gap: 8 }}><TextInput type="email" required value={to} onChange={e => setTo(e.target.value)} placeholder="you@example.com" /><Btn label="Send" /></div></Field>
      </form>}
    </ListState>
  )
}
