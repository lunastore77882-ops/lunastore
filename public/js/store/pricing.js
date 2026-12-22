import { state } from './state.js';

export const roundMoney = value => Math.round((value + Number.EPSILON) * 100) / 100;

export function cashbackFor(amount) {
  const { cashbackEnabled, cashbackPercent = 0 } = state.store.settings;
  return cashbackEnabled ? roundMoney(amount * cashbackPercent / 100) : 0;
}

// Server (routes/store.js) eyni qaydalarla hesablayır.
export function cartTotals() {
  const { deliveryFee = 0, freeDeliveryThreshold = 0, cashbackEnabled } = state.store.settings;
  const subtotal = roundMoney(state.cart.reduce((sum, item) => sum + item.price * item.qty, 0));
  const delivering = state.deliveryType === 'delivery' && state.cart.length > 0;
  const free = freeDeliveryThreshold > 0 && subtotal >= freeDeliveryThreshold;
  const fee = delivering && !free ? deliveryFee : 0;
  const payable = roundMoney(subtotal + fee);
  const balance = cashbackEnabled && state.user ? state.user.cashbackBalance || 0 : 0;
  const maxCashback = Math.min(balance, payable);
  const cashbackUsed = state.useCashback ? Math.min(state.cashbackAmount ?? maxCashback, maxCashback) : 0;
  return {
    subtotal, delivering, free, fee, balance, maxCashback, cashbackUsed,
    total: roundMoney(payable - cashbackUsed),
    earned: cashbackFor(subtotal - Math.min(cashbackUsed, subtotal))
  };
}
