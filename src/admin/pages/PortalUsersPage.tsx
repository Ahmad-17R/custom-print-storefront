import { useState } from 'react'
import { AdminLayout, Badge, SearchInput, Table } from '../components/AdminLayout'
import { ListState, useLoad } from '../components/ui'
import { api } from '../../lib/api'
import { day } from '../lib/styles'

interface Item { id: string; customerId: string; email: string; isActive: boolean; lastLoginAt: string | null; createdAt: string }

export function PortalUsersPage() {
  const [q, setQ] = useState('')
  const { data, error, loading, reload } = useLoad(() => api.get<{ data: Item[] }>('/portal-users?pageSize=200').then(r => r.data), 'portal-users')
  const rows = (data ?? []).filter(r => `${r.email} ${r.customerId}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <AdminLayout title="Portal Users" actions={<SearchInput value={q} onChange={setQ} placeholder="Email or customer ID…" />}>
      <ListState loading={loading} error={error} reload={reload} empty={!rows.length && 'Nothing here yet.'}>
        <Table columns={[{ key: 'email', label: 'Email' }, { key: 'customer', label: 'Customer ID' }, { key: 'status', label: 'Status' }, { key: 'last', label: 'Last login' }, { key: 'created', label: 'Created' }]}
          rows={rows.map(r => ({
            email: r.email, customer: r.customerId, status: <Badge label={r.isActive ? 'Active' : 'Inactive'} color={r.isActive ? '#10B981' : '#64748B'} />,
            last: r.lastLoginAt ? day(r.lastLoginAt) : 'Never', created: day(r.createdAt),
          }))} />
      </ListState>
    </AdminLayout>
  )
}
