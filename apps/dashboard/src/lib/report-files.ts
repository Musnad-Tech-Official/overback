import { reportCsv, textCell, numberCell } from './report-export.ts';
import { summarizeOrderOperations } from './order-operations-summary.ts';
import {
  orderStatusLabels,
  type loadOrderOperationsReport,
  type loadPeriodFinanceReport,
} from '@overback/api';
import { ledgerMicros } from '@overback/validation';
type Finance = Awaited<ReturnType<typeof loadPeriodFinanceReport>>;
export function orderFile(
  kind: 'orders' | 'order-summary',
  r: Awaited<ReturnType<typeof loadOrderOperationsReport>>,
) {
  const { from, to } = r;
  if (kind === 'orders') {
    return reportCsv(
      [
        'من',
        'إلى',
        'العملة',
        'حالة الطلب الحالية',
        'طريقة الدفع',
        'عدد الطلبات',
        'القيمة الإجمالية قبل الاسترداد',
      ],
      r.rows.map((x) => [
        textCell(from),
        textCell(to),
        textCell(x.currency_code),
        textCell(orderStatusLabels[x.status]),
        textCell(x.payment_method === 'cash_on_delivery' ? 'دفع عند الاستلام' : 'تحويل يدوي'),
        numberCell(x.order_count),
        numberCell(x.gross_order_value),
      ]),
    );
  } else {
    return reportCsv(
      [
        'من',
        'إلى',
        'العملة',
        'عدد الطلبات',
        'المسلّمة',
        'الملغاة',
        'الحالات الأخرى',
        'الدفع عند الاستلام',
        'التحويل اليدوي',
        'إجمالي القيمة قبل الاسترداد',
        'قيمة المسلّمة قبل الاسترداد',
        'قيمة الملغاة',
      ],
      summarizeOrderOperations(r.rows).map((x) => [
        textCell(from),
        textCell(to),
        textCell(x.currency),
        numberCell(x.total),
        numberCell(x.delivered),
        numberCell(x.cancelled),
        numberCell(x.other),
        numberCell(x.cod),
        numberCell(x.transfer),
        numberCell(x.gross),
        numberCell(x.deliveredGross),
        numberCell(x.cancelledGross),
      ]),
    );
  }
}
export function activeAccounts(r: Finance) {
  return r.accounts.filter(
    (x) => ledgerMicros(x.debit_yer) !== BigInt(0) || ledgerMicros(x.credit_yer) !== BigInt(0),
  );
}
export function financeFile(r: Finance) {
  if (!r.balanced) throw Error('Unbalanced period ledger');
  const { from, to } = r;
  return reportCsv(
    ['من', 'إلى', 'العملة', 'رمز الحساب', 'اسم الحساب', 'تصنيف الحساب', 'مدين', 'دائن', 'صافي الحركة'],
    activeAccounts(r).map((x) => [
      textCell(from),
      textCell(to),
      textCell(r.currency),
      textCell(x.code),
      textCell(x.name_ar),
      textCell(x.class),
      numberCell(x.debit_yer),
      numberCell(x.credit_yer),
      numberCell(x.balance_yer),
    ]),
  );
}
