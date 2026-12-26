import { useState } from 'react'
import { api } from '../../lib/api'
import { aed, day } from '../lib/styles'
import { Table } from './AdminLayout'
import { DocButtons } from './DocButtons'
import { Field, FormModal, ListState, Row, TextInput, useLoad } from './ui'

interface Statement { opening: number; closing: number; charges: number; credits: number; rows: { date: string; ref: string; description: string; debit: number; credit: number; balance: number }[] }

// Account statement of an online shop customer: invoices, credit notes, payments and refunds
export function OnlineStatementModal({ id, name, email, onClose }: { id: string; name: string; email: string; onClose: () => void }) {
  const today = new Date().toLocaleDateString('en-CA')
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`)
  const [to, setTo] = useState(today)
  const query = `?from=${from}&to=${to}`
  const { data, error, loading, reload } = useLoad(() => api.get<Statement>(`/statements/online/${id}${query}`), `${id}${query}`)
  return (
    <FormModal title={`Statement: ${name}`} width={860} onClose={onClose}>
      <Row><Field label="From"><TextInput type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} /></Field><Field label="To"><TextInput type="date" value={to} min={from} onChange={e => setTo(e.target.value)} /></Field></Row>
      <DocButtons path={`/statements/online/${id}`} query={query} filename={`statement-${name}-${from}-to-${to}`} email={email} />
      <ListState loading={loading} error={error} reload={reload} empty={false}>
        {data && <>
          <p style={{ margin: '14px 0', fontSize: 13.5 }}>Opening {aed(data.opening)} · Charged {aed(data.charges)} · Credited {aed(data.credits)} · <strong>Closing balance {aed(data.closing)}</strong></p>
          <Table columns={[{ key: 'date', label: 'Date', width: 100 }, { key: 'ref', label: 'Reference', width: 140 }, { key: 'text', label: 'Details' }, { key: 'debit', label: 'Charge', width: 110 }, { key: 'credit', label: 'Credit', width: 110 }, { key: 'balance', label: 'Balance', width: 110 }]}
            rows={data.rows.map(r => ({ date: day(r.date), ref: r.ref, text: r.description, debit: r.debit ? aed(r.debit) : '', credit: r.credit ? aed(r.credit) : '', balance: aed(r.balance) }))} />
        </>}
      </ListState>
    </FormModal>
  )
}
