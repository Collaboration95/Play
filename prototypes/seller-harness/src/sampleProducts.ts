import type { ShopProduct } from './types.js'

function sample(productId: string, productName: string, price: number, features: string[], photo: string): ShopProduct {
  return { productId, productName, price, priceFormatted: 'RM' + price.toFixed(2), shopBadge: 'In my shop', currency: 'MYR', productFeatures: features,
    imageUrl: 'https://images.unsplash.com/' + photo + '?w=600',
    storefrontUrl: 'https://example.com/products/' + productId }
}

export const sampleProducts = [
  sample('bottle-001', '750ml Water Bottle', 30, ['750ml capacity', 'Reusable bottle'], 'photo-1602143407151-7111542de6e8'),
  sample('cap-001', 'Classic Baseball Cap', 45, ['Adjustable strap', 'Curved brim'], 'photo-1588850561407-ed78c282e89b'),
  sample('case-001', 'Shockproof Phone Case', 35, ['Shockproof corners', 'Fitted phone case'], 'photo-1601593346740-925612772716'),
]
