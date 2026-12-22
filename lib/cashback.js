const roundMoney = value => Math.round((value + Number.EPSILON) * 100) / 100;

// Balansı dəyişən yeganə yer: hər əməliyyat tarixçəyə yazılır.
function recordCashback(user, type, amount, orderId) {
  const signed = type === 'spend' ? -amount : amount;
  user.cashbackBalance = roundMoney((user.cashbackBalance || 0) + signed);
  user.cashbackHistory ??= [];
  user.cashbackHistory.push({
    type,
    amount,
    orderId,
    balanceAfter: user.cashbackBalance,
    createdAt: new Date().toISOString()
  });
}

module.exports = { roundMoney, recordCashback };
