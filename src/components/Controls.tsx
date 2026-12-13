import type { ReactElement, ReactNode } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'
import { Slider } from './ui/slider'

export function Hint({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent sideOffset={5}>{label}</TooltipContent>
    </Tooltip>
  )
}

type Option = string | number

export function Choice<T extends Option>({ label, items, value, onChange, render = String }: {
  label: string; items: readonly T[]; value: T; onChange: (value: T) => void; render?: (item: T) => ReactNode
}) {
  return (
    <Select value={String(value)} onValueChange={v => {
      const item = items.find(i => String(i) === v)
      if (item !== undefined) onChange(item)
    }}>
      <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent position="popper" align="start">
        {items.map(item => <SelectItem key={item} value={String(item)}>{render(item)}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

export function Parameter({ label, value, onChange, min = 0, max = 100, step, disabled, display = value + '%' }: {
  label: string; value: number; min?: number; max?: number; step?: number; disabled?: boolean
  display?: string; onChange: (n: number) => void
}) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span><span className="font-mono text-muted-foreground">{display}</span>
      </div>
      <Slider aria-label={label} aria-valuetext={display} min={min} max={max} step={step} disabled={disabled}
        value={[value]} onValueChange={([v]) => onChange(v)} />
    </div>
  )
}
