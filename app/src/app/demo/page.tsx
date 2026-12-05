import Link from "next/link"

import { DemoStatus } from "@/components/seller-centre/demo-status"

// Demo tools: engine status and Reset demo (formerly on the index page).
export default function DemoPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-5 py-10">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Shopee Play demo tools</h1>
        <p className="text-sm text-muted-foreground">
          <Link href="/" className="underline underline-offset-4">Back to Shopee Play</Link>
        </p>
      </div>
      <DemoStatus />
    </main>
  )
}
