import { redirect } from "next/navigation"

// The buyer journey now lives on real routes: /shop -> /games -> /product/[productId].
export default function BuyerPage() {
  redirect("/games")
}
