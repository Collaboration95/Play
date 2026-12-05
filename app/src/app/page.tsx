import Link from "next/link"
import { ArrowRight, ShoppingBag, Sparkles } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const screens = [
  {
    href: "/seller-centre",
    title: "Seller Game Studio",
    description:
      "Pick a product, describe the goal, let AI pick and configure a mini-game, then preview and publish.",
    icon: Sparkles,
  },
  {
    href: "/buyer",
    title: "Buyer Playable Feed",
    description:
      "Swipe through product mini-games, play, see your score, reveal the product and claim a sample voucher.",
    icon: ShoppingBag,
  },
]

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-8 px-6 py-16">
      <div className="space-y-3">
        <Badge variant="secondary">UI mock · sample data</Badge>
        <h1 className="text-4xl font-semibold tracking-tight">Playable Commerce</h1>
        <p className="text-lg text-muted-foreground">
          Turn every product into a playable experience.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {screens.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} href={href} className="group">
            <Card className="h-full transition-colors group-hover:border-primary">
              <CardHeader>
                <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-5" />
                </div>
                <CardTitle className="flex items-center gap-2">
                  {title}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
              <CardContent>
                <code className="text-xs text-muted-foreground">{href}</code>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  )
}
