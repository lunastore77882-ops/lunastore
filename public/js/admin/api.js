const channel = 'BroadcastChannel' in window ? new BroadcastChannel('luna-store') : null;
let unauthorizedHandler = () => {};

export const setUnauthorizedHandler = handler => { unauthorizedHandler = handler; };

export async function api(url, { method = 'GET', body } = {}) {
  const options = { method, headers: {} };
  if (body instanceof FormData) options.body = body;
  else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, options);
  } catch {
    throw new Error('Server ilə əlaqə qurulmadı.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.endsWith('/login')) unauthorizedHandler();
  if (!res.ok) throw new Error(data.error || 'Əməliyyat alınmadı.');
  // Açıq mağaza səhifələri dəyişiklikdən xəbər tutub yenilənir.
  if (method !== 'GET' && !/\/(login|logout|upload)$/.test(url)) channel?.postMessage('updated');
  return data;
}

// Vercel sorğu həcmini ~4.5 MB ilə məhdudlaşdırır, ona görə böyük şəkillər göndərilməzdən əvvəl kiçildilir.
async function shrinkImage(file) {
  if (file.size < 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.85));
  return blob && blob.size < file.size ? blob : file;
}

export async function uploadImage(file) {
  if (!file) return null;
  const body = new FormData();
  body.append('image', await shrinkImage(file));
  const data = await api('/api/admin/upload', { method: 'POST', body });
  if (!data.url) throw new Error('Yüklənmiş şəklin ünvanı alınmadı.');
  return data.url;
}
