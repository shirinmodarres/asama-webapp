function exitSlipStatusLabel(slip) {
  if (slip.status === 'cancelled') return 'ابطال‌شده';
  if (slip.status === 'cancelling') return 'در حال ابطال';
  return slip.deliveryConfirmed ? 'تحویل تأییدشده' : 'صادرشده';
}

// Mirrors the backend rule: normal orders only, before delivery is confirmed.
// The backend also refuses once the sale invoice is entered in Sepidar.
function canCancelExitSlip(order, slip) {
  return (order.orderType || 'normal') === 'normal'
    && ['issued', 'cancelling'].includes(slip.status)
    && !slip.deliveryConfirmed;
}

// The unshipped rest can be closed once part of a non-NAJA order has shipped.
function canCloseOrderRemaining(order) {
  return order.orderType !== 'naja' && order.warehouseStatus === 'partialDispatch';
}

module.exports = { exitSlipStatusLabel, canCancelExitSlip, canCloseOrderRemaining };
