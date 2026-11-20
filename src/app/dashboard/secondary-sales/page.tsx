import { redirect } from 'next/navigation'

// The Sales screen has been removed from the product. Old links and bookmarks go to the dashboard.
export default function SecondarySalesPage() {
  redirect('/dashboard')
}
