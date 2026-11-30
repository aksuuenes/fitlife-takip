// Paketli ürünleri barkoddan bulma: Open Food Facts (ücretsiz, anahtar gerektirmez).
import { PackagedProduct } from './nutrition';

const FIELDS = 'code,product_name,product_name_tr,generic_name_tr,brands,nutriments,serving_quantity,product_quantity';

const num = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

export const isValidBarcode = (code: string) => /^\d{8,14}$/.test(code);

/** Ürünü getirir. Ürün yoksa null; ürün var ama kalori yoksa `incomplete: true` ile adı döner. */
export async function lookupBarcode(code: string): Promise<{ product: PackagedProduct; incomplete: boolean } | null> {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, {
    headers: { Accept: 'application/json' },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Ürün veritabanına ulaşılamadı (${r.status})`);
  const data = await r.json();
  if (data.status !== 1 || !data.product) return null;
  const p = data.product;
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === undefined && num(n['energy_100g']) !== undefined) kcal = Math.round((num(n['energy_100g'])! / 4.184) * 10) / 10;
  const name = String(p.product_name_tr || p.product_name || p.generic_name_tr || '').trim() || 'Adsız ürün';
  const product: PackagedProduct = {
    code,
    name,
    brand: String(p.brands || '').split(',')[0].trim() || undefined,
    kcal: kcal ?? 0,
    protein: num(n['proteins_100g']) ?? 0,
    carbs: num(n['carbohydrates_100g']) ?? 0,
    fat: num(n['fat_100g']) ?? 0,
    sugar: num(n['sugars_100g']),
    serving: num(p.serving_quantity) || undefined,
    pack: num(p.product_quantity) || undefined,
    source: 'off',
  };
  return { product, incomplete: kcal === undefined };
}

/** Gram miktarı için toplam değerler. */
export function productTotals(p: PackagedProduct, grams: number) {
  const k = grams / 100;
  const r = (v: number) => Math.round(v * k * 10) / 10;
  return { kcal: r(p.kcal), protein: r(p.protein), carbs: r(p.carbs), fat: r(p.fat), ...(p.sugar != null ? { sugar: r(p.sugar) } : {}) };
}
