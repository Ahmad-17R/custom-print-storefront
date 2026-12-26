import { useState } from 'react'
import { AdminLayout, Badge, SearchInput, Table } from '../components/AdminLayout'
import { ListState, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { day } from '../lib/styles'

interface Item { id: string; name: string; date: string; isRecurring: boolean; country?: { name: string } }

export function HolidaysPage() {
  const [q, setQ] = useState('')
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Item[] }>('/holidays?pageSize=200').then(r => r.data), 'holidays')
  const rows = (data ?? []).filter(r => `${r.name} ${r.country?.name ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <AdminLayout title="Public Holidays" actions={<SearchInput value={q} onChange={setQ} placeholder="Holiday or country…" />}>
      <ListState loading={loading} error={error} reload={reload} empty={!rows.length && 'Nothing here yet.'}>
        <Table columns={[{ key: 'name', label: 'Name' }, { key: 'date', label: 'Date' }, { key: 'country', label: 'Country' }, { key: 'yearly', label: 'Every year' }]}
          rows={rows.map(r => ({
            name: r.name, date: day(r.date), country: r.country?.name ?? '—', yearly: <Badge label={r.isRecurring ? 'Yes' : 'No'} color={r.isRecurring ? '#1D4ED8' : '#64748B'} />,
          }))} />
      </ListState>
    </AdminLayout>
  )
}
