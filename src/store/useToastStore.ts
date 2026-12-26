import { create } from 'zustand'
import { uid } from '../lib/utils'

export interface ToastItem {
  id: string
  title: string
  message?: string
  type: 'success' | 'error' | 'info' | 'warning'
}

interface ToastStore {
  toasts: ToastItem[]
  push: (toast: Omit<ToastItem, 'id'>) => void
  dismiss: (id: string) => void
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = uid('tst')
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }))
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
    }, 4200)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const toast = {
  success: (title: string, message?: string) => useToastStore.getState().push({ title, message, type: 'success' }),
  error: (title: string, message?: string) => useToastStore.getState().push({ title, message, type: 'error' }),
  info: (title: string, message?: string) => useToastStore.getState().push({ title, message, type: 'info' }),
  warning: (title: string, message?: string) => useToastStore.getState().push({ title, message, type: 'warning' }),
}
