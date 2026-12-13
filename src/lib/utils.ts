import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function time(seconds: number) {
  const two = (n: number) => Math.floor(n).toString().padStart(2, '0')
  return two(seconds / 60) + ':' + two(seconds % 60)
}

export const roots = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
