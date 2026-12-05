"use client"

// Tiny in-phone toast for simulated actions (add to cart, buy). No global provider: each screen owns one.
import { useCallback, useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { CheckCircle2 } from "lucide-react"

type ToastMsg = { id: number; title: string; detail?: string }

export function useToast() {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const show = useCallback((title: string, detail?: string) => {
    if (timer.current) clearTimeout(timer.current)
    setMsg({ id: Date.now(), title, detail })
    timer.current = setTimeout(() => setMsg(null), 2600)
  }, [])

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const node = (
    <div className="pointer-events-none absolute inset-x-0 top-24 z-[60] flex justify-center px-6">
      <AnimatePresence>
        {msg && (
          <motion.div
            key={msg.id}
            role="status"
            data-slot="buyer-toast"
            initial={{ y: -16, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -10, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className="flex items-center gap-2.5 rounded-2xl bg-neutral-900/90 px-4 py-3 text-white shadow-xl backdrop-blur"
          >
            <CheckCircle2 className="size-5 shrink-0 text-emerald-400" />
            <div className="text-sm">
              <p className="font-semibold">{msg.title}</p>
              {msg.detail && <p className="text-xs text-white/70">{msg.detail}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  return { show, node }
}
