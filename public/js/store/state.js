export const state = {
  store: { settings: {}, banners: [], categories: [], products: [] },
  user: null,
  cart: [],
  deliveryType: 'delivery',
  payment: '',
  useCashback: false,
  cashbackAmount: null, // null = mümkün olan maksimum
  category: 'all',
  subcategory: 'all',
  query: ''
};

export const findProduct = id => state.store.products.find(p => p.id === Number(id));

export const findCategory = id => state.store.categories.find(c => String(c.id) === String(id));
