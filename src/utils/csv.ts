import type { Product } from '../types/pharmacy';
import { getEarliestBatchExpiry, roundUpToNext5 } from './calculations';

export const REQUIRED_CSV_COLUMNS = [
  'Name',
  'Generic Name',
  'Package',
  'Expired Date',
  'Unit',
  'Cost',
  'Price',
  'Track Stock',
  'In Stock',
] as const;

export interface ParsedCsvRow {
  rowIndex: number;
  name: string;
  genericName: string;
  packageSpec: string;
  expiredDate: string;
  unit: string;
  cost: number;
  price: number;
  trackStock: boolean;
  inStock: number;
  status: 'new' | 'duplicate' | 'error';
  matchedProductId?: string;
  errors: string[];
  warnings: string[];
}

export interface CsvImportPreview {
  missingColumns: string[];
  headers: string[];
  rows: ParsedCsvRow[];
  newCount: number;
  duplicateCount: number;
  errorCount: number;
}

/**
 * Splits a single CSV line honoring quoted fields with embedded commas or escaped quotes.
 */
export function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function normalizeBoolean(raw: string): boolean | null {
  const v = raw.trim().toLowerCase();
  if (['true', 'yes', '1', 'y', 'tracked'].includes(v)) return true;
  if (['false', 'no', '0', 'n', 'untracked'].includes(v)) return false;
  return null;
}

function normalizeNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, '').replace(/mmk/gi, '').trim();
  if (cleaned === '') return NaN;
  return Number(cleaned);
}

/**
 * Normalizes a date string like 2027-06-30 or 2027/06/30 into YYYY-MM-DD.
 */
function normalizeDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!match) return '';
  const y = match[1];
  const m = match[2].padStart(2, '0');
  const d = match[3].padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses CSV text, checks required headers, validates each row, and detects duplicates against existing products.
 */
export function parseAndValidateCsv(
  csvText: string,
  existingProducts: Product[]
): CsvImportPreview {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      missingColumns: [...REQUIRED_CSV_COLUMNS],
      headers: [],
      rows: [],
      newCount: 0,
      duplicateCount: 0,
      errorCount: 0,
    };
  }

  const headers = splitCsvLine(lines[0]);
  const headerMap = new Map<string, number>();
  headers.forEach((h, i) => headerMap.set(h.trim().toLowerCase(), i));

  const missingColumns = REQUIRED_CSV_COLUMNS.filter(
    (col) => !headerMap.has(col.toLowerCase())
  );

  if (missingColumns.length > 0) {
    return {
      missingColumns,
      headers,
      rows: [],
      newCount: 0,
      duplicateCount: 0,
      errorCount: 0,
    };
  }

  const idxOf = (col: (typeof REQUIRED_CSV_COLUMNS)[number]) =>
    headerMap.get(col.toLowerCase())!;

  const existingByKey = new Map<string, Product>();
  for (const p of existingProducts) {
    const key = `${p.name.trim().toLowerCase()}::${p.packageSpec.trim().toLowerCase()}`;
    existingByKey.set(key, p);
  }

  const seenInCsv = new Set<string>();
  const rows: ParsedCsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const errors: string[] = [];
    const warnings: string[] = [];

    const name = (cols[idxOf('Name')] ?? '').trim();
    const genericName = (cols[idxOf('Generic Name')] ?? '').trim();
    const packageSpec = (cols[idxOf('Package')] ?? '').trim();
    const expiredRaw = (cols[idxOf('Expired Date')] ?? '').trim();
    const unit = (cols[idxOf('Unit')] ?? '').trim();
    const costRaw = cols[idxOf('Cost')] ?? '';
    const priceRaw = cols[idxOf('Price')] ?? '';
    const trackRaw = cols[idxOf('Track Stock')] ?? '';
    const stockRaw = cols[idxOf('In Stock')] ?? '';

    if (!name) errors.push('Missing product Name');
    if (!unit) errors.push('Missing Unit');

    const cost = normalizeNumber(costRaw);
    if (!Number.isFinite(cost) || cost < 0) errors.push('Invalid Cost');

    const rawPrice = normalizeNumber(priceRaw);
    if (!Number.isFinite(rawPrice) || rawPrice < 0) errors.push('Invalid Price');
    const roundedPrice = Number.isFinite(rawPrice) && rawPrice >= 0 ? roundUpToNext5(rawPrice) : 0;
    if (Number.isFinite(rawPrice) && rawPrice >= 0 && roundedPrice !== Math.round(rawPrice)) {
      warnings.push(`Price rounded up to ${roundedPrice} MMK (ends in 0 or 5)`);
    }

    const trackParsed = normalizeBoolean(trackRaw);
    if (trackParsed === null) errors.push('Track Stock must be Yes/No or True/False');
    const trackStock = trackParsed ?? true;

    const inStock = normalizeNumber(stockRaw);
    if (!Number.isFinite(inStock) || inStock < 0) errors.push('Invalid In Stock quantity');

    const expiredDate = normalizeDate(expiredRaw);
    if (expiredRaw && !expiredDate) {
      errors.push('Expired Date must be YYYY-MM-DD');
    }

    if (!genericName) warnings.push('Generic Name blank');
    if (!packageSpec) warnings.push('Package spec blank');

    const key = `${name.toLowerCase()}::${packageSpec.toLowerCase()}`;
    const existing = existingByKey.get(key);
    let status: ParsedCsvRow['status'] = 'new';
    let matchedProductId: string | undefined;

    if (errors.length > 0) {
      status = 'error';
    } else if (existing) {
      status = 'duplicate';
      matchedProductId = existing.id;
      warnings.push(`Matches existing product "${existing.name}"`);
    } else if (seenInCsv.has(key)) {
      status = 'duplicate';
      warnings.push('Duplicate row within this CSV file');
    }

    seenInCsv.add(key);

    rows.push({
      rowIndex: i + 1,
      name,
      genericName,
      packageSpec,
      expiredDate,
      unit,
      cost: Number.isFinite(cost) ? cost : 0,
      price: roundedPrice,
      trackStock,
      inStock: Number.isFinite(inStock) ? inStock : 0,
      status,
      matchedProductId,
      errors,
      warnings,
    });
  }

  return {
    missingColumns: [],
    headers,
    rows,
    newCount: rows.filter((r) => r.status === 'new').length,
    duplicateCount: rows.filter((r) => r.status === 'duplicate').length,
    errorCount: rows.filter((r) => r.status === 'error').length,
  };
}

/**
 * Exports current products into the exact required 9-column CSV schema.
 */
export function exportProductsToCsv(products: Product[]): string {
  const headerLine = REQUIRED_CSV_COLUMNS.map(escapeCsvCell).join(',');
  const dataLines = products.map((p) => {
    const earliestExpiry = getEarliestBatchExpiry(p.batches, true);
    return [
      p.name,
      p.genericName,
      p.packageSpec,
      earliestExpiry,
      p.unit,
      p.updatedAverageCost,
      p.sellingPrice,
      p.trackStock ? 'Yes' : 'No',
      p.inStock,
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  return [headerLine, ...dataLines].join('\n');
}

/**
 * Generates a ready-to-import sample CSV matching the required columns.
 */
export function generateSampleCsv(): string {
  return [
    REQUIRED_CSV_COLUMNS.join(','),
    'Cetirizine 10mg,Cetirizine HCl,10x10,2027-11-30,Box,2500,2575,Yes,25',
    'Vitamin C 500mg,Ascorbic Acid,1000/Bottle,2028-03-15,Bottle,18000,18540,Yes,12',
    'ORS Electrolyte Sachet,Oral Rehydration Salts,25/Box,2027-08-20,Box,4500,4635,Yes,40',
  ].join('\n');
}
