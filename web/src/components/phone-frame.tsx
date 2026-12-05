import { cn } from "@/lib/utils"

// Full-screen on phones; a centred device frame on laptops so demos look right.
export function PhoneFrame({
  children,
  className,
  dark = false,
}: {
  children: React.ReactNode
  className?: string
  dark?: boolean
}) {
  return (
    <div
      className={cn(
        "flex min-h-dvh w-full items-center justify-center sm:py-8",
        dark ? "bg-neutral-950" : "bg-muted"
      )}
    >
      <div
        className={cn(
          "relative flex h-dvh w-full flex-col overflow-hidden bg-background sm:h-[844px] sm:max-h-[calc(100dvh-4rem)] sm:w-[390px] sm:rounded-[2.5rem] sm:border-8 sm:border-neutral-900 sm:shadow-2xl",
          className
        )}
      >
        {children}
      </div>
    </div>
  )
}
