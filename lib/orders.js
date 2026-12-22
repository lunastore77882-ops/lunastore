const PICKUP = 'Özüm gəlib götürəcəm';
const ORDER_STATUSES = ['Sifariş alındı', 'Hazırlanır', 'Kuryerə verildi', 'Yoldadır', 'Çatdırıldı'];
const PICKUP_STATUSES = ['Sifariş alındı', 'Hazırlanır', 'Çatdırıldı'];
const LEGACY_STATUSES = {
  'Gözləmədə': 'Sifariş alındı',
  'Təsdiqləndi': 'Hazırlanır',
  'Çatdırılır': 'Yoldadır',
  'Tamamlandı': 'Çatdırıldı'
};

const statusesFor = order => (order.deliveryType === PICKUP ? PICKUP_STATUSES : ORDER_STATUSES);

function normalizeStatus(order) {
  const status = LEGACY_STATUSES[order.status] || order.status;
  if (statusesFor(order).includes(status)) return status;
  return ORDER_STATUSES.includes(status) ? 'Hazırlanır' : ORDER_STATUSES[0];
}

// İzləmə addımları brauzerə hazır göndərilir ki, status siyahısı yalnız burada saxlanılsın.
function withTracking(order) {
  const statuses = statusesFor(order);
  const steps = statuses.map(value => ({
    value,
    label: order.deliveryType === PICKUP && value === 'Çatdırıldı' ? 'Təhvil verildi' : value
  }));
  return { ...order, tracking: { steps, index: Math.max(statuses.indexOf(order.status), 0) } };
}

module.exports = { PICKUP, ORDER_STATUSES, statusesFor, normalizeStatus, withTracking };
