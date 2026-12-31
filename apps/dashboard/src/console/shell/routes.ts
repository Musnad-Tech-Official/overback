import {
  BarChart3,
  Boxes,
  FileSpreadsheet,
  FolderKanban,
  House,
  Image,
  Landmark,
  Megaphone,
  MessageSquare,
  Package,
  ReceiptText,
  RotateCcw,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  User,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { NavigationFeatures } from '@/lib/admin-navigation'
import type { StaffRole } from '@/lib/staff-access'

export type ConsoleRoute = {
  href: string
  title: string
  label: string
  icon: LucideIcon
  group: string
}

// Primary clean-shell destinations.
export const routes = [
  { href: '/admin', title: 'نظرة عامة', label: 'الرئيسية', icon: House, group: '' },
  { href: '/admin/orders', title: 'الطلبات', label: 'الطلبات', icon: ShoppingBag, group: 'المبيعات' },
  { href: '/admin/products', title: 'المنتجات', label: 'المنتجات', icon: Package, group: 'المتجر' },
  { href: '/admin/inventory', title: 'المخزون', label: 'المخزون', icon: Boxes, group: 'المتجر' },
  { href: '/admin/payments', title: 'وسائل الدفع', label: 'وسائل الدفع', icon: Wallet, group: 'الإدارة' },
] as const

export const groups = [...new Set(routes.map(route => route.group))]

export function currentRoute(path: string) {
  return routes.find(route => path === route.href || (route.href !== '/admin' && path.startsWith(route.href + '/')))
}

export type OperationalSection = {
  label: string
  items: readonly ConsoleRoute[]
}

// Connected operational workspaces so owner/admin can access all enabled store modules from /admin.
export function operationalSections(role: StaffRole, f: NavigationFeatures = {}): OperationalSection[] {
  const isOwner = role === 'owner'
  const sales: ConsoleRoute[] = [
    { href: '/orders/pos', title: 'نقطة البيع', label: 'نقطة البيع (POS)', icon: Store, group: 'العمليات والمبيعات' },
    ...(f.manualOrders
      ? [{ href: '/orders/manual/new', title: 'طلب يدوي جديد', label: 'طلب يدوي جديد', icon: ReceiptText, group: 'العمليات والمبيعات' }]
      : []),
    ...(f.returns
      ? [{ href: '/returns', title: 'المرتجعات والاستبدال', label: 'المرتجعات والاستبدال', icon: RotateCcw, group: 'العمليات والمبيعات' }]
      : []),
    ...(f.promotions
      ? [{ href: '/promotions', title: 'العروض والكوبونات', label: 'العروض والكوبونات', icon: Tag, group: 'العمليات والمبيعات' }]
      : []),
  ]

  const stock: ConsoleRoute[] = [
    { href: '/inventory', title: 'إدارة المخزون الكاملة', label: 'الأرصدة والدفعات والموردون', icon: Boxes, group: 'المخزون والمشتريات' },
    { href: '/inventory/dispatch', title: 'الشحن والتسليم', label: 'الشحن وتسليم المندوبين', icon: Truck, group: 'المخزون والمشتريات' },
    { href: '/inventory/movement-report', title: 'تقرير حركات المخزون', label: 'تقرير حركات المخزون', icon: FileSpreadsheet, group: 'المخزون والمشتريات' },
    ...(f.alerts
      ? [{ href: '/inventory/alerts', title: 'تنبيهات المخزون', label: 'تنبيهات المخزون', icon: FolderKanban, group: 'المخزون والمشتريات' }]
      : []),
    ...(f.plans
      ? [{ href: '/inventory/purchase-plans', title: 'خطط الشراء', label: 'خطط الشراء', icon: ReceiptText, group: 'المخزون والمشتريات' }]
      : []),
    ...(f.reconciliation
      ? [{ href: '/inventory/reconciliation', title: 'مطابقة المخزون', label: 'مطابقة المخزون', icon: FolderKanban, group: 'المخزون والمشتريات' }]
      : []),
  ]

  const finance: ConsoleRoute[] = [
    { href: '/payments?tab=review', title: 'مراجعة التحويلات', label: 'مراجعة التحويلات', icon: ReceiptText, group: 'المحاسبة والتقارير' },
    { href: '/payments/collections', title: 'تحصيل المندوبين', label: 'تحصيل المندوبين', icon: Wallet, group: 'المحاسبة والتقارير' },
    { href: '/payments/accounts', title: 'الحسابات المالية', label: 'الحسابات المالية', icon: Landmark, group: 'المحاسبة والتقارير' },
    { href: '/payments/trial-balance', title: 'ميزان المراجعة', label: 'ميزان المراجعة', icon: FileSpreadsheet, group: 'المحاسبة والتقارير' },
    { href: '/payments/opening', title: 'التسويات الافتتاحية', label: 'التسويات الافتتاحية', icon: Landmark, group: 'المحاسبة والتقارير' },
    ...(f.supplierSettlements
      ? [{ href: '/payments/suppliers', title: 'تسويات الموردين', label: 'حسابات الموردين', icon: Wallet, group: 'المحاسبة والتقارير' }]
      : []),
    ...(f.failedRefunds
      ? [{ href: '/payments/failed-refunds', title: 'استرداد الحوالات', label: 'استرداد الحوالات', icon: RotateCcw, group: 'المحاسبة والتقارير' }]
      : []),
    ...(f.reports
      ? [
          { href: '/reports', title: 'التقارير', label: 'التقارير التشغيلية والمالية', icon: BarChart3, group: 'المحاسبة والتقارير' },
          ...(isOwner
            ? [{ href: '/reports/expenses', title: 'مصروفات التشغيل', label: 'مصروفات التشغيل', icon: ReceiptText, group: 'المحاسبة والتقارير' }]
            : []),
        ]
      : []),
  ]

  const storefront: ConsoleRoute[] = [
    { href: '/catalog', title: 'الكتالوج والتصنيفات', label: 'التصنيفات والمناطق والعملات', icon: Settings, group: 'المتجر والمحتوى' },
    ...(f.bulkPrices
      ? [{ href: '/catalog/bulk-prices', title: 'الأسعار بالجملة', label: 'تعديل الأسعار بالجملة', icon: Tag, group: 'المتجر والمحتوى' }]
      : []),
    ...(f.catalogTransfer
      ? [{ href: '/catalog/transfer', title: 'استيراد وتصدير الكتالوج', label: 'استيراد وتصدير المنتجات', icon: FileSpreadsheet, group: 'المتجر والمحتوى' }]
      : []),
    { href: '/content', title: 'بنرات الرئيسية', label: 'بنرات الرئيسية', icon: Image, group: 'المتجر والمحتوى' },
    ...(f.homeSections
      ? [{ href: '/content/sections', title: 'أقسام الرئيسية', label: 'أقسام الرئيسية', icon: Megaphone, group: 'المتجر والمحتوى' }]
      : []),
    ...(f.storeInformation
      ? [{ href: '/content/information', title: 'صفحات المتجر والسياسات', label: 'صفحات المتجر والسياسات', icon: FileSpreadsheet, group: 'المتجر والمحتوى' }]
      : []),
  ]

  const teamAndSupport: ConsoleRoute[] = [
    ...(f.reviews
      ? [{ href: '/reviews', title: 'تقييمات المنتجات', label: 'تقييمات المنتجات', icon: MessageSquare, group: 'العملاء والإدارة' }]
      : []),
    ...(f.support
      ? [{ href: '/support', title: 'خدمة العملاء', label: 'خدمة العملاء', icon: MessageSquare, group: 'العملاء والإدارة' }]
      : []),
    ...(isOwner
      ? [
          { href: '/staff', title: 'إدارة الموظفين', label: 'إدارة الموظفين', icon: Users, group: 'العملاء والإدارة' },
          ...(f.staffApplications
            ? [{ href: '/staff/applications', title: 'طلبات الانضمام', label: 'طلبات الانضمام', icon: Users, group: 'العملاء والإدارة' }]
            : []),
          ...(f.accountRequests
            ? [{ href: '/account-requests', title: 'طلبات حذف الحسابات', label: 'طلبات حذف الحسابات', icon: User, group: 'العملاء والإدارة' }]
            : []),
        ]
      : []),
    { href: '/account', title: 'حسابي', label: 'حسابي', icon: User, group: 'العملاء والإدارة' },
  ]

  return [
    { label: 'العمليات والمبيعات', items: sales },
    { label: 'المخزون والمشتريات', items: stock },
    { label: 'المحاسبة والتقارير', items: finance },
    { label: 'المتجر والمحتوى', items: storefront },
    { label: 'العملاء والإدارة', items: teamAndSupport },
  ].filter(section => section.items.length > 0)
}
