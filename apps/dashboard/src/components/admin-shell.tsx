import type {ComponentProps} from 'react';
import {AdminShell as ClientShell} from './admin-shell-client';
export function AdminShell(props:Omit<ComponentProps<typeof ClientShell>,'features'>){
 const features={specialists:process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true',returns:process.env.OVERBACK_RETURNS_ENABLED==='true',reports:process.env.OVERBACK_REPORTS_ENABLED==='true',support:process.env.OVERBACK_SUPPORT_ENABLED==='true',reviews:process.env.OVERBACK_REVIEWS_ENABLED==='true',promotions:process.env.OVERBACK_PROMOTIONS_DRAFTS_ENABLED==='true',alerts:process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true',plans:process.env.OVERBACK_PURCHASE_PLANS_ENABLED==='true',reconciliation:process.env.OVERBACK_INVENTORY_RECONCILIATION_ENABLED==='true',supplierSettlements:process.env.OVERBACK_SUPPLIER_SETTLEMENTS_ENABLED==='true',manualOrders:process.env.OVERBACK_MANUAL_ORDERS_ENABLED==='true',failedRefunds:process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED==='true',bulkPrices:process.env.OVERBACK_BULK_PRICES_ENABLED==='true',catalogTransfer:process.env.OVERBACK_CATALOG_TRANSFER_ENABLED==='true'};
 return <ClientShell {...props} features={features}/>;
}
