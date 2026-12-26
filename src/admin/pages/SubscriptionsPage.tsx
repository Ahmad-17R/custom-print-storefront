import { useState } from 'react'
import { AdminLayout, Badge, SearchInput, Table } from '../components/AdminLayout'
import { ListState, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { aed, day } from '../lib/styles'

interface Item { id: string; customerId: string; status: string; startDate: string; renewsAt: string | null; plan?: { name: string; price: string; billingCycle: string } }
const COLOR: Record<string, string> = { active: '#10B981', paused: '#F59E0B', cancelled: '#EF4444', expired: '#64748B' }

export function SubscriptionsPage() {
  const [q, setQ] = useState('')
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Item[] }>('/subscriptions?pageSize=200').then(r => r.data), 'subscriptions')
  const rows = (data ?? []).filter(r => `${r.plan?.name} ${r.status} ${r.customerId}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <AdminLayout title="Subscriptions" actions={<SearchInput value={q} onChange={setQ} placeholder="Plan, status or customer ID…" />}>
      <ListState loading={loading} error={error} reload={reload} empty={!rows.length && 'Nothing here yet.'}>
        <Table columns={[{ key: 'plan', label: 'Plan' }, { key: 'customer', label: 'Customer ID' }, { key: 'price', label: 'Price' }, { key: 'status', label: 'Status' }, { key: 'start', label: 'Started' }, { key: 'renews', label: 'Renews' }]}
          rows={rows.map(r => ({
            plan: r.plan?.name ?? '—', customer: r.customerId, price: r.plan ? `${aed(r.plan.price)} / ${r.plan.billingCycle}` : '—',
            status: <Badge label={r.status} color={COLOR[r.status] ?? '#64748B'} />, start: day(r.startDate), renews: day(r.renewsAt),
          }))} />
      </ListState>
    </AdminLayout>
  )
}
