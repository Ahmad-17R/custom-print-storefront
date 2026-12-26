import { useState } from 'react'
import { AdminLayout, Badge, SearchInput, Table } from '../components/AdminLayout'
import { ListState, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { aed } from '../lib/styles'

interface Item { id: string; name: string; price: string; billingCycle: string; isActive: boolean; _count?: { subscriptions: number } }

export function PlansPage() {
  const [q, setQ] = useState('')
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Item[] }>('/plans?pageSize=200').then(r => r.data), 'plans')
  const rows = (data ?? []).filter(r => r.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <AdminLayout title="Subscription Plans" actions={<SearchInput value={q} onChange={setQ} placeholder="Search plans…" />}>
      <ListState loading={loading} error={error} reload={reload} empty={!rows.length && 'Nothing here yet.'}>
        <Table columns={[{ key: 'name', label: 'Name' }, { key: 'price', label: 'Price' }, { key: 'cycle', label: 'Billed' }, { key: 'subs', label: 'Subscribers' }, { key: 'status', label: 'Status' }]}
          rows={rows.map(r => ({
            name: r.name, price: aed(r.price), cycle: r.billingCycle, subs: r._count?.subscriptions ?? 0,
            status: <Badge label={r.isActive ? 'Active' : 'Inactive'} color={r.isActive ? '#10B981' : '#64748B'} />,
          }))} />
      </ListState>
    </AdminLayout>
  )
}
