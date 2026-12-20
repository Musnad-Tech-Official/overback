import {codOrderStatusSchema} from '@overback/validation';

// Retain the list filters after a mutation without accepting a client-provided redirect URL.
export function orderReturnPath(form: FormData, id: string, result: string) {
  const params = new URLSearchParams({order: id, result});
  const status = form.get('list_status');
  const page = form.get('list_page');
  const term = form.get('list_q');
  if (typeof status === 'string' && (status === 'confirmable' || codOrderStatusSchema.safeParse(status).success))
    params.set('status', status);
  if (typeof page === 'string' && /^[1-9][0-9]{0,4}$/.test(page) && Number(page) <= 10000)
    params.set('page', page);
  if (typeof term === 'string' && term.trim()) params.set('q', term.trim().slice(0, 80));
  return '/orders?' + params.toString();
}
