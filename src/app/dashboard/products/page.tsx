// src/app/dashboard/products/page.tsx
import { requireSession } from '@/lib/auth-server'
import { getActiveProducts } from '@/services/productService'
import { ProductsClient } from './ProductsClient'

export const dynamic = 'force-dynamic'

export default async function ProductsPage() {
  const { profile } = await requireSession()
  const isGlobalExec = ['ceo', 'admin'].includes(profile.role)

  const products = await getActiveProducts(
    isGlobalExec ? undefined : profile.division
  )

  return <ProductsClient products={products} userRole={profile.role} userDivision={profile.division} />
}
