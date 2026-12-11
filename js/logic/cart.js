// Сагс — өөрчлөгдөхгүй (immutable) объект; функц бүр шинэ сагс буцаана.
export function emptyCart() {
  return { lines: [] };
}

export function addProduct(cart, product) {
  const exists = cart.lines.some((l) => l.productId === product.id);
  const lines = exists
    ? cart.lines.map((l) => (l.productId === product.id ? { ...l, qty: l.qty + 1 } : l))
    : [...cart.lines, { productId: product.id, name: product.name, price: product.price, qty: 1 }];
  return { ...cart, lines };
}

export function changeQty(cart, productId, delta) {
  const lines = cart.lines
    .map((l) => (l.productId === productId ? { ...l, qty: l.qty + delta } : l))
    .filter((l) => l.qty > 0);
  return { ...cart, lines };
}

export function removeLine(cart, productId) {
  return { ...cart, lines: cart.lines.filter((l) => l.productId !== productId) };
}

export function cartTotal(cart) {
  return cart.lines.reduce((s, l) => s + l.price * l.qty, 0);
}
