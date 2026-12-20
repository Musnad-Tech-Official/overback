import {ledgerMicros} from '@overback/validation';

type Movement = { code: string; class: string; balance_yer: string };

// Balances are debit minus credit. Reversals must retain their original sign.
// The chart of accounts defines 5100 as cost of goods sold, 4110 as delivery revenue.
export function periodResult(accounts: readonly Movement[]) {
  let revenue = BigInt(0), delivery = BigInt(0), cost = BigInt(0), otherExpenses = BigInt(0);
  for (const account of accounts) {
    const movement = ledgerMicros(account.balance_yer);
    if (account.class === 'revenue') {
      revenue -= movement;
      if (account.code === '4110') delivery -= movement;
    } else if (account.class === 'expense') {
      if (account.code === '5100') cost += movement;
      else otherExpenses += movement;
    }
  }
  return {revenue, delivery, cost, otherExpenses, net: revenue - cost - otherExpenses};
}
