import type { Product } from '@/types';

import { getDb } from './database';

export async function getCachedProduct(code: string): Promise<Product | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ data: string }>(
    'SELECT data FROM products_cache WHERE product_code = ?',
    [code],
  );
  if (!row) return null;
  try {
    return JSON.parse(row.data) as Product;
  } catch {
    return null;
  }
}

export async function cacheProduct(product: Product): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO products_cache (product_code, data, updated_at) VALUES (?, ?, ?)',
    [product.product_code, JSON.stringify(product), Date.now()],
  );
}

export async function listCachedProducts(limit = 3000): Promise<Product[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ data: string }>(
    'SELECT data FROM products_cache ORDER BY updated_at DESC LIMIT ?',
    [limit],
  );
  const products: Product[] = [];
  for (const row of rows) {
    try {
      products.push(JSON.parse(row.data) as Product);
    } catch {
      // bỏ qua dòng hỏng
    }
  }
  return products;
}
