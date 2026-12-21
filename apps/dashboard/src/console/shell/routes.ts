import { Boxes, Wallet, House, Package, ShoppingBag } from 'lucide-react'

// Register a destination only when its own screen and access checks exist.
export const routes = [
  { href: '/admin', title: 'نظرة عامة', label: 'الرئيسية', icon: House, group: '' },
  { href: '/admin/orders', title: 'الطلبات', label: 'الطلبات', icon: ShoppingBag, group: 'المبيعات' },
  { href: '/admin/products', title: 'المنتجات', label: 'المنتجات', icon: Package, group: 'المتجر' },
  { href: '/admin/inventory', title: 'المخزون', label: 'المخزون', icon: Boxes, group: 'المتجر' },
  { href: "/admin/payments", title: "وسائل الدفع", label: "وسائل الدفع", icon: Wallet, group: "الإدارة" },
] as const
export const groups = [...new Set(routes.map(route => route.group))]
export function currentRoute(path: string) {
  return routes.find(route => path === route.href || (route.href !== '/admin' && path.startsWith(route.href + '/')))
}
