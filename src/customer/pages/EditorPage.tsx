import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ProductEditor from '../../shared/components/product-editor/ProductEditor'
import { buildTemplate, TEMPLATES } from '../../shared/components/product-editor/templates'
import { finishDesign, getDesign, startDesign, type Design } from '../lib/designs'

// ?design=<id> is a design started on a product page; ?product=<template> opens a blank one
export function EditorPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const id = params.get('design'), key = params.get('product') ?? ''
  const [design, setDesign] = useState<Design | null>(null)
  useEffect(() => {
    let live = true
    getDesign(id ?? '').then(async found => {
      if (!live) return
      if (found) return setDesign(found)
      const fresh = await startDesign({ editorTemplate: key in TEMPLATES ? key : 'business_card' }, null)
      if (live) navigate(`/editor?design=${fresh}`, { replace: true })
    })
    return () => { live = false }
  }, [id, key, navigate])
  const template = useMemo(() => design && buildTemplate(design.templateKey, design.line?.options), [design])
  if (!design || !template || design.id !== id) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#64748B' }}>Opening the design tool…</div>
  return <ProductEditor key={design.id} template={template} initial={design.state} price={design.line ? design.line.unitPrice * (design.line.qty || 1) : undefined}
    onNext={async state => { await finishDesign(design, state); navigate(`/review?design=${design.id}`) }} />
}
