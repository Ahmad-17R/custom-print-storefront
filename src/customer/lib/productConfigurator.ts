import type { CatalogProduct } from '../../lib/api'

export type ConfigFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'dropdown'
  | 'radio'
  | 'checkbox'
  | 'file_upload'

export interface ConfigOption {
  id: string
  label: string
  value: string
  priceModifier: number
  isDefault: boolean
}

export interface ConfigField {
  id: string
  label: string
  type: ConfigFieldType
  placeholder: string
  helpText: string
  isRequired: boolean
  askAtCheckout: boolean
  options: ConfigOption[]
}

export type ConfigSelection = string | string[]
export type ConfigSelections = Record<string, ConfigSelection>

const FIELD_TYPES = new Set<ConfigFieldType>([
  'text', 'textarea', 'number', 'dropdown', 'radio', 'checkbox', 'file_upload',
])

function supportedType(type: string): ConfigFieldType | null {
  return FIELD_TYPES.has(type as ConfigFieldType) ? type as ConfigFieldType : null
}

export function mapCatalogFields(product: CatalogProduct): ConfigField[] {
  const productFields = (product.fields ?? []).flatMap(field => {
    const type = supportedType(field.type)
    if (!type) return []
    return [{
      id: field.id,
      label: field.label,
      type,
      placeholder: field.placeholder ?? '',
      helpText: field.helpText ?? '',
      isRequired: field.isRequired || (!!product.pricePerPiece && isQuantityField(field)),
      askAtCheckout: field.askAtCheckout,
      options: field.options.map(option => ({
        id: option.id,
        label: option.label,
        value: option.value,
        priceModifier: Number(option.priceModifier) || 0,
        isDefault: option.isDefault,
      })),
    }]
  })

  return productFields
}

// Files can only be sent once the customer is signed in, so those are always asked at checkout
export const askedAtCheckout = (field: ConfigField) => field.askAtCheckout || field.type === 'file_upload'

export function productPageFields(fields: ConfigField[]): ConfigField[] {
  return fields.filter(field => !askedAtCheckout(field))
}

export function selectedFieldValues(fields: ConfigField[], selections: ConfigSelections) {
  return fields.flatMap(field => {
    const value = selections[field.id]
    if (Array.isArray(value) ? value.length === 0 : !value?.trim()) return []
    return [{ fieldId: field.id, value }]
  })
}

export function initialSelections(fields: ConfigField[]): ConfigSelections {
  return Object.fromEntries(fields.map(field => {
    const defaults = field.options.filter(option => option.isDefault).map(option => option.value)
    if (field.type === 'checkbox') return [field.id, defaults]
    return [field.id, defaults[0] ?? '']
  }))
}

export function selectedPriceModifier(fields: ConfigField[], selections: ConfigSelections): number {
  return fields.reduce((total, field) => {
    const selected = selections[field.id]
    const values = Array.isArray(selected) ? selected : selected ? [selected] : []
    return total + field.options
      .filter(option => values.includes(option.value))
      .reduce((sum, option) => sum + option.priceModifier, 0)
  }, 0)
}

export const isQuantityField = (field: { label: string }) => field.label.trim().toLowerCase() === 'quantity'
const MAX_PIECES = 100_000
// "250 cards" → 250; null when it is not a whole number the shop can take (same rule as the server)
function piecesIn(answer: string): number | null {
  const n = Number(/^\s*(\d[\d,]*)(?![\d.])/.exec(answer)?.[1]?.replace(/,/g, ''))
  return Number.isInteger(n) && n >= 1 && n <= MAX_PIECES ? n : null
}

// Price of one order line. Products priced per piece are multiplied by the Quantity the customer chose.
export function configuredPrice(basePrice: number, fields: ConfigField[], selections: ConfigSelections, perPiece = false): number {
  const each = Math.max(0, basePrice + selectedPriceModifier(fields, selections))
  const quantity = perPiece ? fields.find(isQuantityField) : undefined
  if (!quantity) return each
  const answer = [selections[quantity.id] ?? ''].flat()[0] ?? ''
  return each * (piecesIn(quantity.options.find(o => o.value === answer)?.label ?? answer) ?? 1)
}

function hasValue(value: ConfigSelection | undefined): boolean {
  return Array.isArray(value) ? value.length > 0 : Boolean(value?.trim())
}

export function missingRequiredFields(fields: ConfigField[], selections: ConfigSelections): ConfigField[] {
  return fields.filter(field => {
    const value = selections[field.id]
    if (!hasValue(value)) return field.isRequired
    return isQuantityField(field) && field.type === 'number' && (!/^\d+$/.test(String(value).trim()) || !piecesIn(String(value)))
  })
}

export function selectedConfigurationLabels(fields: ConfigField[], selections: ConfigSelections): string[] {
  return fields.flatMap(field => {
    const selected = selections[field.id]
    const values = Array.isArray(selected) ? selected : selected ? [selected] : []
    if (values.length === 0) return []
    const display = values.map(value => field.options.find(option => option.value === value)?.label ?? value)
    return [`${field.label}: ${display.join(', ')}`]
  })
}

export function optionDisplayLabel(option: ConfigOption): string {
  if (option.priceModifier === 0) return option.label
  const sign = option.priceModifier > 0 ? '+' : '−'
  return `${option.label} (${sign}AED ${Math.abs(option.priceModifier)})`
}

export function hasQuantityField(fields: ConfigField[]): boolean {
  return fields.some(isQuantityField)
}
