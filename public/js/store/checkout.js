import { $, $$, postJSON } from './utils.js';
import { state } from './state.js';
import { closeLayer, openLayer } from './layers.js';
import { showToast } from './toast.js';
import { fadeIn } from './animations.js';
import { clearSavedCart, renderCart, renderSummary, restoreCart } from './cart.js';
import { cartTotals } from './pricing.js';
import { renderAuthArea } from './header.js';
import { renderProducts } from './catalog.js';

let map = null;
let marker = null;
let coords = null;
let selectionVersion = 0;
let submitting = false;

function initMap() {
  if (map) {
    map.invalidateSize();
    return;
  }
  if (!window.L) return;
  map = window.L.map('deliveryMap').setView([40.6828, 46.3606], 12);
  window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
  map.on('click', event => setLocation(event.latlng.lat, event.latlng.lng));
}

export function refreshMap() {
  if (state.deliveryType === 'delivery') initMap();
}

function showLocationError(message) {
  const label = $('#locationError');
  label.textContent = message;
  label.hidden = !message;
}

function setLocation(lat, lng) {
  selectionVersion++;
  coords = { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
  if (marker) marker.setLatLng([lat, lng]);
  else marker = window.L.marker([lat, lng]).addTo(map);
  const label = $('#mapCoordLabel');
  label.textContent = `Xəritədən seçildi: ${coords.lat}, ${coords.lng}`;
  label.hidden = false;
  showLocationError('');
}

export function selectCurrentLocation() {
  showLocationError('');
  if (!navigator.geolocation) {
    showLocationError('Brauzeriniz məkan müəyyənləşdirməsini dəstəkləmir.');
    return;
  }
  initMap();
  const version = selectionVersion;
  const button = $('#locateButton');
  button.disabled = true;
  navigator.geolocation.getCurrentPosition(position => {
    button.disabled = false;
    if (version !== selectionVersion) return;
    const { latitude, longitude } = position.coords;
    setLocation(latitude, longitude);
    map.setView([latitude, longitude], 16);
  }, error => {
    button.disabled = false;
    if (version !== selectionVersion) return;
    showLocationError(error.code === 1
      ? 'Məkan icazəsi verilmədi. Brauzer ayarlarından icazə verin və ya xəritədə nöqtə seçin.'
      : 'Məkan müəyyən edilə bilmədi. Yenidən cəhd edin və ya xəritədə nöqtə seçin.');
  }, { enableHighAccuracy: true, timeout: 10000 });
}

export function setDeliveryType(type) {
  state.deliveryType = type;
  renderSummary();
  const delivery = type === 'delivery';
  $('#deliverySwitch').dataset.index = delivery ? 0 : 1;
  $$('#deliverySwitch button').forEach(b => b.setAttribute('aria-pressed', b.dataset.type === type));
  $('#deliveryFields').hidden = !delivery;
  if (delivery) {
    fadeIn('#deliveryFields');
    setTimeout(initMap, 80);
  }
}

// Server sifarişi rədd edəndə (stok/balans/parametr dəyişib) səhifədəki məlumatlar təzələnir.
async function syncStore() {
  const [store, me] = await Promise.all(['/api/store', '/api/me'].map(url => fetch(url).then(res => res.json())));
  state.store = store;
  state.user = me.user;
  state.cashbackAmount = null;
  restoreCart();
  renderCart();
  renderAuthArea();
  renderProducts();
}

export async function submitOrder() {
  if (submitting) return;
  if (!state.cart.length) return showToast('Səbət boşdur!');
  if (!state.user) {
    closeLayer('cartLayer');
    openLayer('authLayer');
    return showToast('Sifariş üçün mütləq şəxsi kabinetə daxil olun!');
  }
  submitting = true;
  $('#submitOrder').disabled = true;
  try {
    const { ok, status, data } = await postJSON('/api/orders', {
      items: state.cart,
      deliveryType: state.deliveryType,
      paymentMethod: state.payment,
      address: $('#orderAddress').value,
      mapCoords: coords,
      note: $('#orderNote').value,
      cashbackAmount: cartTotals().cashbackUsed
    });
    if (ok) {
      state.cart = [];
      clearSavedCart();
      window.location.href = '/cabinet';
      return;
    }
    showToast(data.error || 'Xəta baş verdi');
    if (status === 409) await syncStore();
  } catch {
    showToast('Server ilə əlaqə qurulmadı');
  }
  submitting = false;
  $('#submitOrder').disabled = false;
}
