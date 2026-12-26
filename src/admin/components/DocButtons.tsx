import { useState } from 'react'
import { api, downloadAdminFile, errorText } from '../../lib/api'
import { Actions, Field, FormModal, Notice, SmallBtn, TextInput } from './ui'

interface EInvoice { number: string; required: boolean; ready: boolean; missing: string[]; xml: string; filename: string }

// PDF / Email (and e-invoice check) for an invoice or a statement. `path` is the document's address on the server.
export function DocButtons({ path, query = '', filename, email, einvoice, onError }: { path: string; query?: string; filename: string; email?: string | null; einvoice?: boolean; onError?: (text: string) => void }) {
  const [asking, setAsking] = useState(false)
  const [to, setTo] = useState('')
  const [sent, setSent] = useState<{ sent: boolean; message: string } | null>(null)
  const [draft, setDraft] = useState<EInvoice | null>(null)
  const run = (work: () => Promise<unknown>) => { work().catch(e => (onError ?? alert)(errorText(e))) }
  const save = (d: EInvoice) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([d.xml], { type: 'application/xml' })); a.download = d.filename; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <>
    <Actions>
      <SmallBtn label="PDF" onClick={() => run(() => downloadAdminFile(`${path}/pdf${query}`, `${filename}.pdf`))} />
      <SmallBtn label="Email" onClick={() => { setTo(email ?? ''); setSent(null); setAsking(true) }} />
      {einvoice && <SmallBtn label="E-invoice" onClick={() => run(async () => setDraft(await api.get<EInvoice>(`${path}/einvoice`)))} />}
    </Actions>
    {asking && <FormModal title={`Email ${filename}`} saveLabel={sent ? 'Send again' : 'Send'} onClose={() => setAsking(false)} onSave={async () => { setSent(await api.post<{ sent: boolean; message: string }>(`${path}/email${query}`, { to, email: to })) }}>
      {sent && <Notice tone={sent.sent ? 'ok' : 'warn'}>{sent.message}</Notice>}
      <Field label="Send to"><TextInput type="email" required autoFocus value={to} onChange={e => setTo(e.target.value)} /></Field>
    </FormModal>}
    {draft && <FormModal title={`E-invoice ${draft.number}`} saveLabel="Download draft file" onClose={() => setDraft(null)} onSave={async () => save(draft)}>
      <Notice tone={draft.ready ? 'info' : 'warn'}>{draft.ready ? 'Everything needed is filled in.' : <>Still missing:<ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{draft.missing.map(m => <li key={m}>{m}</li>)}</ul></>}</Notice>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: '#475569' }}>This is a draft for checking your details. It is not sent to the tax authority: that has to go through an accredited provider, which you still need to appoint.{!draft.required && ' This customer has no TRN on file.'}</p>
    </FormModal>}
  </>
}
