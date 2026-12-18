import type { BrandColor, ExportConfig, Locale, LogoAsset } from '../types';

export interface ResolvedInk {
  id: string;
  name: string;
  label: string;
  hex: string | null;
}

export interface ResolvedBg {
  id: string;
  name: string;
  label: string;
  hex: string;
}

export interface ResolvedAssetEntry {
  asset: LogoAsset;
  assetSlug: string;
  folderName: string;
}

export interface ResolvedZipLayout {
  brandSlug: string;
  zipFileName: string;
  guideFileName: string;
  assetEntries: ResolvedAssetEntry[];
  assetFolderById: Map<string, string>;
  faviconFolder: string | null;
  appIconFolder: string | null;
  avatarFolder: string | null;
  bentoFolder: string | null;
  fontsFolder: string;
}

export function slugify(str: string): string {
  return (
    str
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'brand'
  );
}

export function ensureUniqueLabel(base: string, seen: Set<string>): string {
  let candidate = base;
  let n = 2;
  while (seen.has(candidate)) {
    candidate = `${base}-${n++}`;
  }
  seen.add(candidate);
  return candidate;
}

/**
 * Resolves logo ink variants deduplicated by uppercase HEX so palette White/Black
 * never collide with `bwEditions` into `white-2` / `black-2`.
 */
export function resolveLogoInks(
  colors: BrandColor[],
  keepOriginal: boolean,
  bwEditions: boolean,
): ResolvedInk[] {
  const seenLabels = new Set<string>();
  const seenHexes = new Set<string>();
  const inks: ResolvedInk[] = [];

  if (keepOriginal) {
    inks.push({
      id: 'orig',
      name: 'Original',
      label: ensureUniqueLabel('original', seenLabels),
      hex: null,
    });
  }

  for (const c of colors) {
    if (!c.useAsLogo) continue;
    const up = c.hex.toUpperCase();
    if (seenHexes.has(up)) continue;
    seenHexes.add(up);
    inks.push({
      id: c.id,
      name: c.name,
      label: ensureUniqueLabel(slugify(c.name), seenLabels),
      hex: up,
    });
  }

  if (bwEditions) {
    if (!seenHexes.has('#000000')) {
      seenHexes.add('#000000');
      inks.push({
        id: 'bw-black',
        name: 'Black',
        label: ensureUniqueLabel('black', seenLabels),
        hex: '#000000',
      });
    }
    if (!seenHexes.has('#FFFFFF')) {
      seenHexes.add('#FFFFFF');
      inks.push({
        id: 'bw-white',
        name: 'White',
        label: ensureUniqueLabel('white', seenLabels),
        hex: '#FFFFFF',
      });
    }
  }

  return inks;
}

/**
 * Resolves background swatches deduplicated by uppercase HEX, always starting with White.
 */
export function resolveBgSwatches(colors: BrandColor[]): ResolvedBg[] {
  const seenLabels = new Set<string>(['white']);
  const seenHexes = new Set<string>(['#FFFFFF']);
  const bgs: ResolvedBg[] = [
    { id: 'bg-white', name: 'White', label: 'white', hex: '#FFFFFF' },
  ];

  for (const c of colors) {
    if (!c.useAsBackground) continue;
    const up = c.hex.toUpperCase();
    if (seenHexes.has(up)) continue;
    seenHexes.add(up);
    bgs.push({
      id: c.id,
      name: c.name,
      label: ensureUniqueLabel(slugify(c.name), seenLabels),
      hex: up,
    });
  }

  return bgs;
}

/**
 * Computes collision-free sequential folder prefixes and unique asset file slugs
 * shared between the ZIP exporter, live tree preview, and PDF guide.
 */
export function resolveZipLayout(
  brandName: string,
  assets: LogoAsset[],
  options: {
    iconsEnabled: boolean;
    bentoEnabled: boolean;
    guideLanguage: Locale;
  },
): ResolvedZipLayout {
  const brandSlug = slugify(brandName || 'brand');
  const pad = (n: number) => String(n).padStart(2, '0');

  const roleTotals = new Map<string, number>();
  for (const a of assets) {
    roleTotals.set(a.role, (roleTotals.get(a.role) ?? 0) + 1);
  }

  const roleSeen = new Map<string, number>();
  const usedAssetSlugs = new Set<string>();
  const assetEntries: ResolvedAssetEntry[] = [];
  const assetFolderById = new Map<string, string>();

  for (let idx = 0; idx < assets.length; idx++) {
    const asset = assets[idx];
    const totalForRole = roleTotals.get(asset.role) ?? 1;
    const seq = (roleSeen.get(asset.role) ?? 0) + 1;
    roleSeen.set(asset.role, seq);

    const baseSlug = totalForRole > 1 ? `${asset.role}-${seq}` : asset.role;
    const assetSlug = ensureUniqueLabel(baseSlug, usedAssetSlugs);
    const folderName = `${pad(idx + 1)}_${assetSlug}`;
    assetEntries.push({ asset, assetSlug, folderName });
    assetFolderById.set(asset.id, folderName);
  }

  let nextIdx = assets.length + 1;
  let faviconFolder: string | null = null;
  let appIconFolder: string | null = null;
  let avatarFolder: string | null = null;

  if (options.iconsEnabled && assets.length > 0) {
    faviconFolder = `${pad(nextIdx++)}_Favicon`;
    appIconFolder = `${pad(nextIdx++)}_App_Icon`;
    avatarFolder = `${pad(nextIdx++)}_Avatar`;
  }

  const bentoFolder = options.bentoEnabled ? `${pad(nextIdx++)}_Brand_Board` : null;
  const fontsFolder = `${pad(nextIdx++)}_Fonts`;

  return {
    brandSlug,
    zipFileName: `${brandSlug}-logopack.zip`,
    guideFileName: `${brandSlug}-logo-guide-${options.guideLanguage}.pdf`,
    assetEntries,
    assetFolderById,
    faviconFolder,
    appIconFolder,
    avatarFolder,
    bentoFolder,
    fontsFolder,
  };
}

export function layoutFromExportConfig(
  brandName: string,
  assets: LogoAsset[],
  exportConfig: ExportConfig,
): ResolvedZipLayout {
  return resolveZipLayout(brandName, assets, {
    iconsEnabled: exportConfig.icons.enabled,
    bentoEnabled: exportConfig.bento.enabled,
    guideLanguage: exportConfig.guide.language,
  });
}
