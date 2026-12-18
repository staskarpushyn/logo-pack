import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  Eye,
  File as FileIcon,
  Folder,
  Globe,
  GripVertical,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  Palette,
  Plus,
  Printer,
  Settings2,
  SlidersHorizontal,
  Trash2,
  AlertTriangle,
  X,
} from 'lucide-react';
import type {
  BoardBlockId,
  BoardBlockItem,
  BoardLayoutPreset,
  BrandColor,
  CustomizerConfig,
  ExportConfig,
  Locale,
  LogoAsset,
  MockupImage,
  TypographyConfig,
} from '../types';
import { COPY } from '../i18n';
import { getPresetBoardBlocks, renderBentoBoardBlob, renderBentoBoardCanvas } from '../utils/bentoBoard';
import {
  MockupKind,
  renderMockupSpreadDataUrl,
  resolveThreeMockupSurfaces,
} from '../utils/brandMockups';
import { contrastRatio } from '../utils/color';
import { buildBrandGuidePdf } from '../utils/pdfGuide';
import {
  analyzeSvgColorLayers,
  computeOriginalContrastRatio,
  recolorSvg,
  sanitizeSvgForExport,
} from '../utils/svgEngine';
import { buildFullZipPack } from '../utils/zipExporter';
import {
  layoutFromExportConfig,
  resolveBgSwatches,
  resolveLogoInks,
  slugify,
} from '../utils/zipLayout';
import { Modal } from './Modal';
import { ToggleSwitch } from './ToggleSwitch';

interface StepExportProps {
  locale: Locale;
  brandName: string;
  industry: string;
  tagline: string;
  designedBy?: string;
  assets: LogoAsset[];
  colors: BrandColor[];
  typography: TypographyConfig;
  bwEditions: boolean;
  keepOriginal: boolean;
  exportConfig: ExportConfig;
  setExportConfig: React.Dispatch<React.SetStateAction<ExportConfig>>;
  customizerGuide?: CustomizerConfig['guide'];
  onBack: () => void;
}

const PRESET_SIZES = [512, 1024, 2048, 4096];

const CLEAR_SPACE_META: Record<
  'half_x' | 'third_x' | 'two_thirds_x' | 'diagonal',
  { label: string; factor: number; descEn: string; descUa: string }
> = {
  half_x: { label: '1/2x', factor: 0.34, descEn: 'Balanced (50% of height)', descUa: 'Збалансоване (50% висоти)' },
  third_x: { label: '1/3x', factor: 0.22, descEn: 'Compact (33% of height)', descUa: 'Компактне (33% висоти)' },
  two_thirds_x: { label: '2/3x', factor: 0.44, descEn: 'Generous (66% of height)', descUa: 'Широке (66% висоти)' },
  diagonal: { label: '1/2c', factor: 0.38, descEn: 'Diagonal proportion', descUa: 'За діагоналлю лого' },
};

function triggerDotPulse() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logopack:dot-pulse'));
  }
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const SquareCheck: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    onClick={onChange}
    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1f1f1f] hover:text-[#c93900] transition"
  >
    <span
      className={`h-4 w-4 rounded flex items-center justify-center border transition ${
        checked
          ? 'bg-[#c93900] border-[#c93900] text-white'
          : 'bg-white border-[#d8d4ca] text-transparent'
      }`}
    >
      <Check className="h-3 w-3 stroke-[3]" />
    </span>
    <span>{label}</span>
  </button>
);

const SwatchPickerRow: React.FC<{
  title: string;
  locale: Locale;
  value: string;
  allowTransparent?: boolean;
  brandColors: BrandColor[];
  onChange: (hex: string) => void;
}> = ({ title, locale, value, allowTransparent, brandColors, onChange }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const presets = ['#FFFFFF', '#1F1F1F', ...brandColors.map((c) => c.hex.toUpperCase())].filter(
    (v, i, arr) => arr.indexOf(v) === i,
  );
  const transparentLabel = locale === 'ua' ? 'Прозорий' : 'Transparent';
  const customLabel = locale === 'ua' ? 'Власний колір' : 'Custom color';

  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-[#1f1f1f]">{title}</div>
      <div className="flex flex-wrap items-center gap-1.5">
        {allowTransparent && (
          <button
            type="button"
            onClick={() => onChange('transparent')}
            title={transparentLabel}
            aria-label={`${title}: ${transparentLabel}`}
            className={`checkerboard-bg h-7 w-7 rounded-lg border-2 transition ${
              value === 'transparent' ? 'border-[#c93900] ring-2 ring-[#c93900]/25' : 'border-[#d8d4ca]'
            }`}
          />
        )}
        {presets.slice(0, 7).map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            title={hex}
            aria-label={`${title}: ${hex}`}
            className={`h-7 w-7 rounded-lg border-2 transition ${
              value.toUpperCase() === hex
                ? 'border-[#c93900] ring-2 ring-[#c93900]/25'
                : 'border-[#d8d4ca]'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          title={customLabel}
          aria-label={`${title}: ${customLabel}`}
          className="h-7 w-7 rounded-lg border border-dashed border-[#c7c2b8] bg-white text-[#57534e] hover:border-[#c93900] hover:text-[#c93900] flex items-center justify-center"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <input
          ref={inputRef}
          type="color"
          aria-label={`${title} — ${customLabel}`}
          value={value === 'transparent' ? '#FFFFFF' : value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="sr-only"
          tabIndex={-1}
        />
      </div>
      {value === 'transparent' && (
        <div className="text-xs text-[#57534e]">{transparentLabel}</div>
      )}
    </div>
  );
};

export const StepExport: React.FC<StepExportProps> = ({
  locale,
  brandName,
  industry,
  tagline,
  designedBy,
  assets,
  colors,
  typography,
  bwEditions,
  keepOriginal,
  exportConfig,
  setExportConfig,
  customizerGuide,
  onBack,
}) => {
  const t = COPY[locale];
  const mockupRef = useRef<HTMLInputElement>(null);

  // All accordions & ZIP folder structure start collapsed by default (Screenshots 3 & 7)
  const [openDigital, setOpenDigital] = useState(false);
  const [openPrint, setOpenPrint] = useState(false);
  const [openIcons, setOpenIcons] = useState(false);
  const [openGuide, setOpenGuide] = useState(false);
  const [openApps, setOpenApps] = useState(false);
  const [openBento, setOpenBento] = useState(false);
  const [showZipTree, setShowZipTree] = useState(false);
  const [expandedZipDirs, setExpandedZipDirs] = useState<Record<string, boolean>>({});

  const toggleZipDir = (key: string) =>
    setExpandedZipDirs((prev) => ({ ...prev, [key]: !prev[key] }));

  const [sizePopover, setSizePopover] = useState<'png' | 'jpg' | null>(null);
  const [customWidthInput, setCustomWidthInput] = useState('');
  const [customWidthError, setCustomWidthError] = useState('');
  const [showMatrix, setShowMatrix] = useState(false);
  const [iconModal, setIconModal] = useState<'favicon' | 'appIcon' | 'avatar' | null>(null);
  const [dragBoardIdx, setDragBoardIdx] = useState<number | null>(null);
  const [mockupError, setMockupError] = useState('');

  const currentBoardLayout: BoardLayoutPreset = exportConfig.bento.layout ?? 'logomark';
  const boardBlocks: BoardBlockItem[] = useMemo(() => {
    if (exportConfig.bento.blocks && exportConfig.bento.blocks.length > 0) {
      return exportConfig.bento.blocks;
    }
    return getPresetBoardBlocks(currentBoardLayout);
  }, [exportConfig.bento.blocks, currentBoardLayout]);

  const [bentoPreviewUrl, setBentoPreviewUrl] = useState<string>('');
  const [mockupPreviewKind, setMockupPreviewKind] = useState<MockupKind>('tote');
  const [mockupPreviewUrl, setMockupPreviewUrl] = useState<string>('');
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string>('');
  const [busyLabel, setBusyLabel] = useState<string>('');
  const [progress, setProgress] = useState<number>(0);
  const [exportError, setExportError] = useState<string>('');

  const primaryAsset = assets.find((a) => a.role === 'primary') ?? assets[0];
  const markAsset = assets.find((a) => a.role === 'mark') ?? primaryAsset;

  const iconSourceAsset =
    (exportConfig.icons.sourceAssetId !== 'auto'
      ? assets.find((a) => a.id === exportConfig.icons.sourceAssetId)
      : assets.find((a) => a.role === 'mark') ?? assets[0]) ?? assets[0];

  useEffect(() => {
    let cancelled = false;
    if (!exportConfig.bento.enabled) return;
    renderBentoBoardCanvas({
      brandName,
      tagline,
      designedBy,
      layout: currentBoardLayout,
      blocks: boardBlocks,
      assets,
      colors,
      typography,
      mockups: exportConfig.bento.mockups,
      guideStyle: customizerGuide,
    }).then((canvas) => {
      if (!cancelled) setBentoPreviewUrl(canvas.toDataURL('image/png'));
    });
    return () => {
      cancelled = true;
    };
  }, [
    brandName,
    tagline,
    designedBy,
    currentBoardLayout,
    boardBlocks,
    assets,
    colors,
    typography,
    exportConfig.bento.enabled,
    exportConfig.bento.mockups,
    customizerGuide,
  ]);

  useEffect(() => {
    let cancelled = false;
    if (!exportConfig.guide.includeApplications || assets.length === 0) return;
    const appSourceId = exportConfig.guide.applicationsAssetId ?? 'auto';
    const appAsset =
      (appSourceId !== 'auto' ? assets.find((a) => a.id === appSourceId) : undefined) ??
      primaryAsset;
    const surfaces = resolveThreeMockupSurfaces(colors, assets, locale, appSourceId);
    const ratio = appAsset ? appAsset.audit.aspectRatio : 2;
    const scale = exportConfig.guide.applicationsScale ?? 1;
    renderMockupSpreadDataUrl(mockupPreviewKind, surfaces, ratio, 'image/png', scale).then((url) => {
      if (!cancelled) setMockupPreviewUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [
    colors,
    assets,
    locale,
    mockupPreviewKind,
    exportConfig.guide.includeApplications,
    exportConfig.guide.applicationsAssetId,
    exportConfig.guide.applicationsScale,
    primaryAsset,
  ]);

  // Revoke PDF preview object URL on cleanup
  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

  const handleMockups = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setMockupError('');
    if (exportConfig.bento.mockups.length >= 2) {
      setMockupError(
        locale === 'ua'
          ? 'Досягнуто ліміту (2/2 фото мокапів). Видаліть одне, щоб додати нове.'
          : 'Limit reached (2/2 mockup photos). Remove one before uploading another.',
      );
      return;
    }
    const added: MockupImage[] = [];
    const errors: string[] = [];
    let hitLimit = false;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) {
        errors.push(file.name);
        continue;
      }
      if (exportConfig.bento.mockups.length + added.length >= 2) {
        hitLimit = true;
        break;
      }
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('File read failed'));
          reader.readAsDataURL(file);
        });
        const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.width, h: img.height });
          img.onerror = () => reject(new Error('Image decode failed'));
          img.src = dataUrl;
        });
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          dataUrl,
          width: dims.w,
          height: dims.h,
        });
      } catch {
        errors.push(file.name);
      }
    }
    if (added.length) {
      setExportConfig((prev) => ({
        ...prev,
        bento: { ...prev.bento, mockups: [...prev.bento.mockups, ...added] },
      }));
    }
    if (errors.length > 0) {
      setMockupError(
        locale === 'ua'
          ? `Не вдалося завантажити: ${errors.join(', ')} (підтримуються лише коректні зображення).`
          : `Could not load: ${errors.join(', ')} (valid image files only).`,
      );
    } else if (hitLimit) {
      setMockupError(
        locale === 'ua'
          ? 'Додано не більше 2 фото мокапів — решту пропущено.'
          : 'Maximum of 2 mockup photos kept — extra files were skipped.',
      );
    }
  };

  const toggleSize = (key: 'pngSizes' | 'jpgSizes', size: number) => {
    setExportConfig((prev) => {
      const cur = prev.digital[key];
      const next = cur.includes(size) ? cur.filter((s) => s !== size) : [...cur, size].sort((a, b) => a - b);
      return {
        ...prev,
        digital: { ...prev.digital, [key]: next.length ? next : [size] },
      };
    });
  };

  const addCustomSize = (key: 'pngSizes' | 'jpgSizes') => {
    const trimmed = customWidthInput.trim();
    const val = Math.round(Number(trimmed));
    if (!trimmed || !Number.isFinite(val) || val < 16 || val > 8192) {
      setCustomWidthError(
        locale === 'ua'
          ? 'Вкажіть ширину від 16 до 8192 px.'
          : 'Enter a width between 16 and 8192 px.',
      );
      return;
    }
    setCustomWidthError('');
    setExportConfig((prev) => {
      const cur = prev.digital[key];
      const next = cur.includes(val) ? cur : [...cur, val].sort((a, b) => a - b);
      return {
        ...prev,
        digital: { ...prev.digital, [key]: next },
      };
    });
    setCustomWidthInput('');
  };

  const handleDownloadZip = async () => {
    setExportError('');
    setBusyLabel(t.generating);
    setProgress(5);
    try {
      const blob = await buildFullZipPack({
        brandName: brandName || 'brand',
        industry,
        tagline,
        designedBy,
        assets,
        colors,
        typography,
        bwEditions,
        keepOriginal,
        exportConfig,
        customizerGuide,
        onProgress: (pct, lbl) => {
          setProgress(pct);
          setBusyLabel(lbl);
        },
      });
      triggerDownload(blob, `${slugify(brandName)}-logopack.zip`);
      triggerDotPulse();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      setBusyLabel('');
      setProgress(0);
    }
  };

  const handleDownloadBento = async () => {
    setExportError('');
    setBusyLabel(locale === 'ua' ? 'Рендерю дошку бренду...' : 'Rendering Brand Board PNG...');
    try {
      const blob = await renderBentoBoardBlob({
        brandName,
        tagline,
        designedBy,
        layout: currentBoardLayout,
        blocks: boardBlocks,
        assets,
        colors,
        typography,
        mockups: exportConfig.bento.mockups,
        guideStyle: customizerGuide,
      });
      triggerDownload(blob, `${slugify(brandName)}-brand-board.png`);
      triggerDotPulse();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Brand Board export failed');
    } finally {
      setBusyLabel('');
    }
  };

  const buildPdfBlob = () =>
    buildBrandGuidePdf({
      brandName,
      industry,
      tagline,
      designedBy,
      language: exportConfig.guide.language,
      assets,
      colors,
      typography,
      clearSpacePct: exportConfig.guide.clearSpacePct,
      clearSpaceRule: exportConfig.guide.clearSpaceRule,
      minDigitalPx: exportConfig.guide.minDigitalPx,
      minPrintMm: exportConfig.guide.minPrintMm,
      includeApplications: exportConfig.guide.includeApplications,
      applicationsAssetId: exportConfig.guide.applicationsAssetId,
      applicationsScale: exportConfig.guide.applicationsScale,
      boardLayout: currentBoardLayout,
      boardBlocks,
      mockups: exportConfig.bento.mockups,
      customizer: customizerGuide,
      exportConfig,
    });

  const handlePreviewGuide = async () => {
    setExportError('');
    setBusyLabel(locale === 'ua' ? 'Готую прев’ю PDF...' : 'Preparing PDF preview...');
    try {
      const blob = await buildPdfBlob();
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
      setPdfPreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'PDF preview failed');
    } finally {
      setBusyLabel('');
    }
  };

  const handleDownloadGuide = async () => {
    setExportError('');
    setBusyLabel(locale === 'ua' ? 'Формую PDF Гайд...' : 'Building PDF Guide...');
    try {
      const blob = await buildPdfBlob();
      triggerDownload(blob, `${slugify(brandName)}-logo-guide-${exportConfig.guide.language}.pdf`);
      triggerDotPulse();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'PDF export failed');
    } finally {
      setBusyLabel('');
    }
  };

  const assetLayers = useMemo(
    () => assets.map((a) => analyzeSvgColorLayers(a.svgContent)),
    [assets],
  );

  const zipLayout = useMemo(
    () => layoutFromExportConfig(brandName, assets, exportConfig),
    [brandName, assets, exportConfig],
  );

  // Deduplicated, uniquely-keyed JPG Contrast Matrix combinations
  const { inksList, bgsList, matrixPairs } = useMemo(() => {
    const inks = resolveLogoInks(colors, keepOriginal, bwEditions).map((ink) => ({
      id: ink.id,
      label: ink.name,
      slug: ink.label,
      hex: ink.hex,
    }));

    const bgs = resolveBgSwatches(colors).map((bg) => ({
      id: bg.id,
      label: bg.name,
      slug: bg.label,
      hex: bg.hex,
    }));

    const pairs: Array<{
      pairKey: string;
      inkId: string;
      inkLabel: string;
      bgLabel: string;
      inkHex: string | null;
      bgHex: string;
      ratio: number;
    }> = [];
    for (const ink of inks) {
      for (const bg of bgs) {
        const ratio = ink.hex
          ? contrastRatio(ink.hex, bg.hex)
          : assetLayers.length > 0
            ? Math.max(...assetLayers.map((l) => computeOriginalContrastRatio(l, bg.hex)))
            : colors[0]
              ? contrastRatio(colors[0].hex, bg.hex)
              : 4.5;
        if (ratio < 1.35) continue;
        pairs.push({
          pairKey: `${ink.id}__${bg.hex}`,
          inkId: ink.id,
          inkLabel: ink.label,
          bgLabel: bg.label,
          inkHex: ink.hex,
          bgHex: bg.hex,
          ratio,
        });
      }
    }
    return { inksList: inks, bgsList: bgs, matrixPairs: pairs };
  }, [colors, keepOriginal, bwEditions, assetLayers]);

  const isJpgPairEnabled = (pairKey: string, ratio: number) => {
    const override = exportConfig.digital.manualJpgOverrides?.[pairKey];
    if (override !== undefined) return override;
    if (exportConfig.digital.disabledJpgPairs.includes(pairKey)) return false;
    return ratio >= 3;
  };

  const previewMarkSvg = markAsset ? markAsset.svgContent : primaryAsset?.svgContent ?? '';

  const csMeta = CLEAR_SPACE_META[exportConfig.guide.clearSpaceRule];
  const slug = slugify(brandName);

  const allPngWidths = Array.from(new Set([...PRESET_SIZES, ...exportConfig.digital.pngSizes])).sort(
    (a, b) => a - b,
  );
  const allJpgWidths = Array.from(new Set([...PRESET_SIZES, ...exportConfig.digital.jpgSizes])).sort(
    (a, b) => a - b,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1f1f1f]">
          {locale === 'ua' ? (
            <>
              Готово до <span className="italic font-normal">генерації</span>
            </>
          ) : (
            <>
              Ready to <span className="italic font-normal">generate</span>
            </>
          )}
        </h1>
        <p className="mt-2 text-base text-[#57534e]">{t.exportSubtitle}</p>
      </div>

      {/* Stacked Horizontal Export Format Rows (matching Screenshot 4 & 5) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs font-semibold text-[#1f1f1f]">
          <span>{locale === 'ua' ? 'Формати експорту' : 'Export formats'}</span>
          <span className="text-xs font-normal text-[#57534e]">
            {locale === 'ua'
              ? 'Оберіть файли та параметри, які увійдуть до архіву'
              : 'Choose which file formats to include in the ZIP.'}
          </span>
        </div>

        {/* 1. Digital / RGB */}
        <section className="rounded-xl border border-[#d8d4ca] bg-white shadow-2xs relative">
          <div className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#f8f6f1]/50 rounded-xl transition">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <ToggleSwitch
                size="sm"
                ariaLabel={t.digitalRgb}
                checked={exportConfig.digital.enabled}
                onChange={(v) =>
                  setExportConfig((p) => ({ ...p, digital: { ...p.digital, enabled: v } }))
                }
              />
              <button
                type="button"
                aria-expanded={openDigital}
                onClick={() => setOpenDigital((v) => !v)}
                className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-[#c93900] rounded-md"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Monitor className="h-4 w-4 text-[#57534e] shrink-0" />
                  <span className="text-sm font-semibold text-[#1f1f1f] truncate">{t.digitalRgb}</span>
                </span>
                {openDigital ? (
                  <ChevronUp className="h-4 w-4 text-[#57534e] shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#57534e] shrink-0" />
                )}
              </button>
            </div>
          </div>

          {openDigital && (
            <div className="px-4 pb-4 pt-2 border-t border-[#d8d4ca] space-y-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
                <SquareCheck
                  checked={exportConfig.digital.svg}
                  label="SVG"
                  onChange={() =>
                    setExportConfig((p) => ({
                      ...p,
                      digital: { ...p.digital, svg: !p.digital.svg },
                    }))
                  }
                />

                <div className="inline-flex items-center gap-1 relative">
                  <SquareCheck
                    checked={exportConfig.digital.png}
                    label="PNG"
                    onChange={() =>
                      setExportConfig((p) => ({
                        ...p,
                        digital: { ...p.digital, png: !p.digital.png },
                      }))
                    }
                  />
                  {exportConfig.digital.png && (
                    <button
                      type="button"
                      onClick={() => setSizePopover((cur) => (cur === 'png' ? null : 'png'))}
                      title="PNG export sizes & custom width"
                      aria-label="PNG export sizes & custom width"
                      aria-expanded={sizePopover === 'png'}
                      className={`rounded p-1 transition ${
                        sizePopover === 'png'
                          ? 'bg-[#c93900]/15 text-[#c93900]'
                          : 'text-[#57534e] hover:bg-[#d8d4ca]'
                      }`}
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="inline-flex items-center gap-1 relative">
                  <SquareCheck
                    checked={exportConfig.digital.jpg}
                    label="JPG"
                    onChange={() =>
                      setExportConfig((p) => ({
                        ...p,
                        digital: { ...p.digital, jpg: !p.digital.jpg },
                      }))
                    }
                  />
                  {exportConfig.digital.jpg && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSizePopover((cur) => (cur === 'jpg' ? null : 'jpg'))}
                        title="JPG sizes & Margin %"
                        aria-label="JPG sizes & Margin %"
                        aria-expanded={sizePopover === 'jpg'}
                        className={`rounded p-1 transition ${
                          sizePopover === 'jpg'
                            ? 'bg-[#c93900]/15 text-[#c93900]'
                            : 'text-[#57534e] hover:bg-[#d8d4ca]'
                        }`}
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMatrix((v) => !v)}
                        title="JPG contrast matrix (select pairs)"
                        aria-label="JPG contrast matrix"
                        aria-expanded={showMatrix}
                        className={`rounded p-1 transition ${
                          showMatrix
                            ? 'bg-[#c93900]/15 text-[#c93900]'
                            : 'text-[#57534e] hover:bg-[#d8d4ca]'
                        }`}
                      >
                        <Palette className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>

                <SquareCheck
                  checked={exportConfig.digital.webp}
                  label="WebP"
                  onChange={() =>
                    setExportConfig((p) => ({
                      ...p,
                      digital: { ...p.digital, webp: !p.digital.webp },
                    }))
                  }
                />
                <SquareCheck
                  checked={exportConfig.digital.pdf}
                  label="PDF"
                  onChange={() =>
                    setExportConfig((p) => ({
                      ...p,
                      digital: { ...p.digital, pdf: !p.digital.pdf },
                    }))
                  }
                />
                <SquareCheck
                  checked={exportConfig.digital.eps}
                  label="EPS"
                  onChange={() =>
                    setExportConfig((p) => ({
                      ...p,
                      digital: { ...p.digital, eps: !p.digital.eps },
                    }))
                  }
                />
              </div>

              {/* Custom Width + Preset Size Inline Drawer (matching Screenshot 5!) */}
              {sizePopover && (
                <div className="rounded-xl border border-[#d8d4ca] bg-[#f8f6f1] p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1f1f1f]">
                      {sizePopover === 'png'
                        ? locale === 'ua'
                          ? 'Ширина PNG експорту'
                          : 'PNG export sizes'
                        : locale === 'ua'
                          ? 'Ширина JPG експорту та Margin %'
                          : 'JPG export sizes & Margin %'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSizePopover(null)}
                      aria-label={locale === 'ua' ? 'Закрити налаштування розмірів' : 'Close size settings'}
                      className="text-[#57534e] hover:text-[#1f1f1f]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(sizePopover === 'png' ? allPngWidths : allJpgWidths).map((sz) => {
                      const list =
                        sizePopover === 'png'
                          ? exportConfig.digital.pngSizes
                          : exportConfig.digital.jpgSizes;
                      return (
                        <SquareCheck
                          key={sz}
                          checked={list.includes(sz)}
                          label={`${sz}px`}
                          onChange={() =>
                            toggleSize(sizePopover === 'png' ? 'pngSizes' : 'jpgSizes', sz)
                          }
                        />
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-end gap-3 pt-1 border-t border-[#d8d4ca]">
                    <div>
                      <label
                        htmlFor="custom-width-input"
                        className="block text-xs uppercase tracking-wider font-semibold text-[#57534e] mb-1"
                      >
                        {locale === 'ua' ? 'Власна ширина' : 'Custom width'}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id="custom-width-input"
                          type="number"
                          min={16}
                          max={8192}
                          value={customWidthInput}
                          onChange={(e) => {
                            setCustomWidthInput(e.target.value);
                            if (customWidthError) setCustomWidthError('');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                              e.preventDefault();
                              addCustomSize(sizePopover === 'png' ? 'pngSizes' : 'jpgSizes');
                            }
                          }}
                          placeholder="e.g. 256"
                          className="w-28 h-8 rounded-lg border border-[#d8d4ca] bg-white px-2.5 text-xs font-mono"
                        />
                        <span className="text-xs text-[#57534e] font-mono">px</span>
                        <button
                          type="button"
                          onClick={() =>
                            addCustomSize(sizePopover === 'png' ? 'pngSizes' : 'jpgSizes')
                          }
                          className="h-8 w-8 rounded-lg border border-[#d8d4ca] bg-white hover:border-[#c93900] hover:text-[#c93900] flex items-center justify-center"
                          title="Add custom width"
                          aria-label={locale === 'ua' ? 'Додати власну ширину' : 'Add custom width'}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {sizePopover === 'jpg' && (
                      <div
                        title={
                          locale === 'ua'
                            ? 'Внутрішня безпечна рамка навколо лого на суцільному фоні JPG (у % від сторони)'
                            : 'Inner safety padding around the logo inside solid-backdrop JPG exports'
                        }
                      >
                        <label
                          htmlFor="jpg-margin-input"
                          className="block text-xs uppercase tracking-wider font-semibold text-[#57534e] mb-1"
                        >
                          Margin % ({locale === 'ua' ? 'поля' : 'padding'})
                        </label>
                        <input
                          id="jpg-margin-input"
                          type="number"
                          min={0}
                          max={35}
                          value={exportConfig.digital.jpgMarginPct}
                          onChange={(e) =>
                            setExportConfig((p) => ({
                              ...p,
                              digital: {
                                ...p.digital,
                                jpgMarginPct: Math.max(0, Math.min(35, Number(e.target.value) || 0)),
                              },
                            }))
                          }
                          className="w-20 h-8 rounded-lg border border-[#d8d4ca] bg-white px-2.5 text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-[#57534e]">
                    {sizePopover === 'jpg'
                      ? locale === 'ua'
                        ? 'Ширина 16–8192 px (висота автоматично). Margin % додає вільне поле навколо логотипу в JPG.'
                        : 'Width 16–8192 px (height scales automatically). Margin % sets outer padding around logo in JPG.'
                      : locale === 'ua'
                        ? 'Ширина в пікселях (16–8192). Висота масштабується пропорційно.'
                        : 'Width in pixels (16–8192). Height scales to aspect ratio.'}
                  </p>
                  {customWidthError && (
                    <p role="alert" className="text-xs font-medium text-amber-800">
                      {customWidthError}
                    </p>
                  )}
                </div>
              )}

              {/* JPG Contrast Matrix with color swatch preview, subtle contrast ratio & auto-disable < 3:1 */}
              {exportConfig.digital.jpg && showMatrix && (
                <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1f1f1f]">
                      JPG contrast matrix ({matrixPairs.filter((p) => isJpgPairEnabled(p.pairKey, p.ratio)).length}/{matrixPairs.length})
                    </span>
                    <span className="text-xs text-[#57534e]">
                      {locale === 'ua'
                        ? 'Низький контраст (< 3:1) вимкнено автоматично'
                        : 'Low-contrast pairs (< 3:1) are disabled automatically'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {matrixPairs.map((pair) => {
                      const enabled = isJpgPairEnabled(pair.pairKey, pair.ratio);
                      const lowContrast = pair.ratio < 3;
                      const thumbSvg = previewMarkSvg
                        ? pair.inkHex
                          ? recolorSvg(previewMarkSvg, pair.inkHex, pair.bgHex)
                          : sanitizeSvgForExport(previewMarkSvg)
                        : '';
                      return (
                        <label
                          key={pair.pairKey}
                          className={`flex items-center justify-between gap-2 rounded-lg border border-[#d8d4ca] px-2.5 py-2 text-xs cursor-pointer transition ${
                            !enabled ? 'opacity-50 bg-[#d8d4ca]/70' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="h-6 w-8 rounded border border-black/15 flex items-center justify-center p-1 shrink-0"
                              style={{ backgroundColor: pair.bgHex }}
                            >
                              {thumbSvg ? (
                                <div
                                  className="h-full w-full flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full"
                                  dangerouslySetInnerHTML={{ __html: thumbSvg }}
                                />
                              ) : (
                                <span
                                  className="text-[9px] font-bold leading-none"
                                  style={{ color: pair.inkHex ?? '#1F1F1F' }}
                                >
                                  Aa
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 leading-tight">
                              <div className="truncate font-medium text-[#1f1f1f]">
                                {pair.inkLabel} / {pair.bgLabel}
                              </div>
                              <div className="text-xs font-mono text-[#57534e]">
                                {pair.ratio.toFixed(1)}:1{lowContrast ? (locale === 'ua' ? ' · низький' : ' · low') : ''}
                              </div>
                            </div>
                          </div>
                          <span className="flex items-center gap-1 shrink-0">
                            {lowContrast && (
                              <span title={`Low contrast ${pair.ratio.toFixed(1)}:1`} className="inline-flex">
                                <AlertTriangle className="h-3 w-3 text-amber-500" />
                              </span>
                            )}
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={() => {
                                const nextVal = !enabled;
                                setExportConfig((p) => {
                                  const nextOverrides = {
                                    ...(p.digital.manualJpgOverrides ?? {}),
                                    [pair.pairKey]: nextVal,
                                  };
                                  const nextDisabled = nextVal
                                    ? p.digital.disabledJpgPairs.filter((x) => x !== pair.pairKey)
                                    : Array.from(new Set([...p.digital.disabledJpgPairs, pair.pairKey]));
                                  return {
                                    ...p,
                                    digital: {
                                      ...p.digital,
                                      manualJpgOverrides: nextOverrides,
                                      disabledJpgPairs: nextDisabled,
                                    },
                                  };
                                });
                              }}
                              className="accent-[#c93900]"
                            />
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. Print / CMYK */}
        <section className="rounded-xl border border-[#d8d4ca] bg-white shadow-2xs">
          <div className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#f8f6f1]/50 rounded-xl transition">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <ToggleSwitch
                size="sm"
                ariaLabel={t.printCmyk}
                checked={exportConfig.print.enabled}
                onChange={(v) =>
                  setExportConfig((p) => ({ ...p, print: { ...p.print, enabled: v } }))
                }
              />
              <button
                type="button"
                aria-expanded={openPrint}
                onClick={() => setOpenPrint((v) => !v)}
                className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-[#c93900] rounded-md"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Printer className="h-4 w-4 text-[#57534e] shrink-0" />
                  <span className="text-sm font-semibold text-[#1f1f1f] truncate">{t.printCmyk}</span>
                </span>
                {openPrint ? (
                  <ChevronUp className="h-4 w-4 text-[#57534e] shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#57534e] shrink-0" />
                )}
              </button>
            </div>
          </div>
          {openPrint && (
            <div className="px-4 pb-3.5 pt-2 border-t border-[#d8d4ca] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-5">
                <SquareCheck
                  checked={exportConfig.print.eps}
                  label="EPS"
                  onChange={() =>
                    setExportConfig((p) => ({ ...p, print: { ...p.print, eps: !p.print.eps } }))
                  }
                />
                <SquareCheck
                  checked={exportConfig.print.pdf}
                  label="PDF"
                  onChange={() =>
                    setExportConfig((p) => ({ ...p, print: { ...p.print, pdf: !p.print.pdf } }))
                  }
                />
              </div>
              <span className="text-xs text-[#57534e]">
                {locale === 'ua'
                  ? 'CMYK-вектор для друку та сувенірки'
                  : 'CMYK vector files prepared for print production'}
              </span>
            </div>
          )}
        </section>

        {/* 3. Icons & Avatars (matching Screenshot 4 & 6 with Scale + Swatch Settings Modal!) */}
        {iconSourceAsset && (
          <section className="rounded-xl border border-[#d8d4ca] bg-white shadow-2xs">
            <div className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#f8f6f1]/50 rounded-xl transition">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <ToggleSwitch
                  size="sm"
                  ariaLabel={t.iconsAvatars}
                  checked={exportConfig.icons.enabled}
                  onChange={(v) =>
                    setExportConfig((p) => ({ ...p, icons: { ...p.icons, enabled: v } }))
                  }
                />
                <button
                  type="button"
                  aria-expanded={openIcons}
                  onClick={() => setOpenIcons((v) => !v)}
                  className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-[#c93900] rounded-md"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Globe className="h-4 w-4 text-[#57534e] shrink-0" />
                    <span className="text-sm font-semibold text-[#1f1f1f] truncate">{t.iconsAvatars}</span>
                  </span>
                  {openIcons ? (
                    <ChevronUp className="h-4 w-4 text-[#57534e] shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#57534e] shrink-0" />
                  )}
                </button>
              </div>
            </div>

            {openIcons && (
              <div className="px-4 pb-4 pt-3 border-t border-[#d8d4ca] space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="icon-source-select" className="text-xs font-medium text-[#57534e]">
                    {locale === 'ua' ? 'Джерело іконки' : 'Icon source'}
                  </label>
                  <select
                    id="icon-source-select"
                    value={exportConfig.icons.sourceAssetId}
                    onChange={(e) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, sourceAssetId: e.target.value },
                      }))
                    }
                    className="h-9 rounded-lg border border-[#d8d4ca] bg-[#f8f6f1] px-3 text-xs font-medium text-[#1f1f1f] focus:border-[#c93900] focus:outline-none"
                  >
                    <option value="auto">
                      {locale === 'ua'
                        ? `Автоматично — ${t.roles[iconSourceAsset.role]}`
                        : `Automatic — ${t.roles[iconSourceAsset.role]}`}
                    </option>
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Favicon Card */}
                  <div className="rounded-xl border border-[#d8d4ca] bg-[#f8f6f1] p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#1f1f1f]">Favicon</span>
                      <button
                        type="button"
                        onClick={() => setIconModal('favicon')}
                        title={
                          locale === 'ua'
                            ? 'Налаштування кольорів і масштабу Favicon'
                            : 'Favicon color & scale settings'
                        }
                        aria-label={
                          locale === 'ua'
                            ? 'Налаштування кольорів і масштабу Favicon'
                            : 'Favicon color & scale settings'
                        }
                        className="rounded-md p-1 text-[#57534e] hover:bg-white hover:text-[#c93900] transition"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 rounded-lg bg-white border border-[#d8d4ca] px-2.5 py-1.5 text-xs">
                        <div
                          className={`h-4 w-4 shrink-0 rounded-sm flex items-center justify-center overflow-hidden ${
                            exportConfig.icons.faviconBg === 'transparent' ? 'checkerboard-bg' : ''
                          }`}
                          style={
                            exportConfig.icons.faviconBg !== 'transparent'
                              ? { backgroundColor: exportConfig.icons.faviconBg }
                              : undefined
                          }
                        >
                          <div
                            className="h-3.5 w-3.5 [&>svg]:w-full [&>svg]:h-full"
                            style={{ transform: `scale(${exportConfig.icons.faviconScale})` }}
                            dangerouslySetInnerHTML={{
                              __html: recolorSvg(
                                iconSourceAsset.svgContent,
                                exportConfig.icons.faviconColor,
                                exportConfig.icons.faviconBg === 'transparent'
                                  ? '#FFFFFF'
                                  : exportConfig.icons.faviconBg,
                              ),
                            }}
                          />
                        </div>
                        <span className="truncate">{brandName || 'Brand'}</span>
                      </div>

                      <div className="flex items-center gap-2 rounded-lg bg-[#1f1f1f] text-white px-2.5 py-1.5 text-xs">
                        <div
                          className="h-4 w-4 shrink-0 rounded-sm flex items-center justify-center overflow-hidden"
                          style={
                            exportConfig.icons.faviconDarkBg !== 'transparent'
                              ? { backgroundColor: exportConfig.icons.faviconDarkBg }
                              : undefined
                          }
                        >
                          <div
                            className="h-3.5 w-3.5 [&>svg]:w-full [&>svg]:h-full"
                            style={{ transform: `scale(${exportConfig.icons.faviconScale})` }}
                            dangerouslySetInnerHTML={{
                              __html: recolorSvg(
                                iconSourceAsset.svgContent,
                                exportConfig.icons.faviconDarkColor,
                                exportConfig.icons.faviconDarkBg === 'transparent'
                                  ? '#1F1F1F'
                                  : exportConfig.icons.faviconDarkBg,
                              ),
                            }}
                          />
                        </div>
                        <span className="truncate">{brandName || 'Brand'}</span>
                      </div>
                    </div>
                    <div className="text-xs font-mono text-[#57534e] flex justify-between">
                      <span>
                        {locale === 'ua' ? 'Масштаб' : 'Scale'}{' '}
                        {Math.round(exportConfig.icons.faviconScale * 100)}%
                      </span>
                      <span>.svg · .ico · 96px</span>
                    </div>
                  </div>

                  {/* App Icon Card */}
                  <div className="rounded-xl border border-[#d8d4ca] bg-[#f8f6f1] p-3.5 flex flex-col justify-between space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#1f1f1f]">
                        {locale === 'ua' ? 'Іконка застосунку' : 'App icon'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIconModal('appIcon')}
                        title={
                          locale === 'ua'
                            ? 'Налаштування кольорів і масштабу іконки застосунку'
                            : 'App Icon color & scale settings'
                        }
                        aria-label={
                          locale === 'ua'
                            ? 'Налаштування кольорів і масштабу іконки застосунку'
                            : 'App Icon color & scale settings'
                        }
                        className="rounded-md p-1 text-[#57534e] hover:bg-white hover:text-[#c93900] transition"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex justify-center py-1">
                      <div
                        className="h-14 w-14 shrink-0 rounded-[14px] border border-[#d8d4ca] flex items-center justify-center p-2.5 overflow-hidden shadow-2xs"
                        style={{ backgroundColor: exportConfig.icons.appIconBg }}
                      >
                        <div
                          className="h-full w-full flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full"
                          style={{ transform: `scale(${exportConfig.icons.appIconScale})` }}
                          dangerouslySetInnerHTML={{
                            __html: recolorSvg(
                              iconSourceAsset.svgContent,
                              exportConfig.icons.appIconColor,
                              exportConfig.icons.appIconBg,
                            ),
                          }}
                        />
                      </div>
                    </div>
                    <div className="text-xs font-mono text-[#57534e] flex justify-between">
                      <span>
                        {locale === 'ua' ? 'Масштаб' : 'Scale'}{' '}
                        {Math.round(exportConfig.icons.appIconScale * 100)}%
                      </span>
                      <span>180 / 1024px</span>
                    </div>
                  </div>

                  {/* Avatar Card */}
                  <div className="rounded-xl border border-[#d8d4ca] bg-[#f8f6f1] p-3.5 flex flex-col justify-between space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#1f1f1f]">
                        {locale === 'ua' ? 'Аватар' : 'Avatar'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIconModal('avatar')}
                        title={
                          locale === 'ua'
                            ? 'Налаштування кольорів і масштабу аватара'
                            : 'Avatar color & scale settings'
                        }
                        aria-label={
                          locale === 'ua'
                            ? 'Налаштування кольорів і масштабу аватара'
                            : 'Avatar color & scale settings'
                        }
                        className="rounded-md p-1 text-[#57534e] hover:bg-white hover:text-[#c93900] transition"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex justify-center py-1">
                      <div
                        className="h-14 w-14 shrink-0 rounded-full border border-[#d8d4ca] flex items-center justify-center p-2.5 overflow-hidden shadow-2xs"
                        style={{ backgroundColor: exportConfig.icons.avatarBg }}
                      >
                        <div
                          className="h-full w-full flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full"
                          style={{ transform: `scale(${exportConfig.icons.avatarScale})` }}
                          dangerouslySetInnerHTML={{
                            __html: recolorSvg(
                              iconSourceAsset.svgContent,
                              exportConfig.icons.avatarColor,
                              exportConfig.icons.avatarBg,
                            ),
                          }}
                        />
                      </div>
                    </div>
                    <div className="text-xs font-mono text-[#57534e] flex justify-between">
                      <span>
                        {locale === 'ua' ? 'Масштаб' : 'Scale'}{' '}
                        {Math.round(exportConfig.icons.avatarScale * 100)}%
                      </span>
                      <span>1024px</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 4. Logo Guide PDF with View Guide Preview Modal + Clear Space & Brand Applications */}
        <section className="rounded-xl border border-[#d8d4ca] bg-white shadow-2xs">
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <ToggleSwitch
                size="sm"
                ariaLabel={t.logoGuidePdf}
                checked={exportConfig.guide.enabled}
                onChange={(v) =>
                  setExportConfig((p) => ({ ...p, guide: { ...p.guide, enabled: v } }))
                }
              />
              <button
                type="button"
                aria-expanded={openGuide}
                onClick={() => setOpenGuide((v) => !v)}
                className="flex items-center gap-2.5 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-[#c93900] rounded-md"
              >
                <BookOpen className="h-4 w-4 text-[#57534e] shrink-0" />
                <span className="text-sm font-semibold text-[#1f1f1f] truncate">{t.logoGuidePdf}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePreviewGuide}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d8d4ca] bg-white px-3.5 h-8 text-xs font-medium text-[#c93900] hover:border-[#c93900] transition"
              >
                <Eye className="h-3.5 w-3.5" />
                {locale === 'ua' ? 'Переглянути PDF' : 'View guide'}
              </button>
              <button
                type="button"
                onClick={handleDownloadGuide}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d8d4ca] bg-white px-3.5 h-8 text-xs font-medium text-[#1f1f1f] hover:border-[#c93900] transition"
              >
                <Download className="h-3.5 w-3.5" /> {t.downloadGuidePdf}
              </button>
              <button
                type="button"
                aria-expanded={openGuide}
                aria-label={
                  openGuide
                    ? locale === 'ua'
                      ? 'Згорнути налаштування PDF-гайду'
                      : 'Collapse PDF guide settings'
                    : locale === 'ua'
                      ? 'Розгорнути налаштування PDF-гайду'
                      : 'Expand PDF guide settings'
                }
                onClick={() => setOpenGuide((v) => !v)}
                className="p-1 text-[#57534e]"
              >
                {openGuide ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {openGuide && (
            <div className="px-4 pb-5 pt-4 border-t border-[#d8d4ca] space-y-4">
              {/* Top Row: 3 Equal Height Setting Cards — exact horizontal baseline, clean labels & unclipped digits */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                {/* Card 1: Language & Clear space % */}
                <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] p-4 flex flex-col justify-between gap-3.5 text-xs">
                  <div>
                    <label className="block text-xs font-medium text-[#1f1f1f] mb-1.5">
                      {locale === 'ua' ? 'Мова гайду' : 'Guide Language'}
                    </label>
                    <div className="grid grid-cols-2 h-9 rounded-lg border border-[#d8d4ca] bg-white p-0.5 text-xs font-medium">
                      {(
                        [
                          { id: 'en', label: 'English' },
                          { id: 'ua', label: 'Українська' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setExportConfig((p) => ({
                              ...p,
                              guide: { ...p.guide, language: opt.id },
                            }))
                          }
                          className={`rounded-md transition ${
                            exportConfig.guide.language === opt.id
                              ? 'bg-[#1f1f1f] text-white font-semibold'
                              : 'text-[#57534e] hover:text-[#1f1f1f]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="guide-clear-space-pct"
                        className="text-xs font-medium text-[#1f1f1f] whitespace-nowrap"
                      >
                        {locale === 'ua' ? 'Охоронне поле, %' : 'Clear space, %'}
                      </label>
                      <span className="text-xs text-[#57534e] whitespace-nowrap">
                        {locale === 'ua' ? '10–15%' : 'rec. 10–15%'}
                      </span>
                    </div>
                    <input
                      id="guide-clear-space-pct"
                      type="number"
                      min={5}
                      max={30}
                      value={exportConfig.guide.clearSpacePct}
                      onChange={(e) =>
                        setExportConfig((p) => ({
                          ...p,
                          guide: { ...p.guide, clearSpacePct: Number(e.target.value) || 10 },
                        }))
                      }
                      className="w-full h-9 rounded-lg border border-[#d8d4ca] bg-white px-3 text-xs font-mono font-medium text-[#1f1f1f] focus:border-[#c93900] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Card 2: Clear Space Rule */}
                <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] p-4 flex flex-col justify-between gap-3.5 text-xs">
                  <div>
                    <div className="text-xs font-medium text-[#1f1f1f]">
                      {locale === 'ua' ? 'Правило охоронного поля' : 'Clear Space Rule'}
                    </div>
                    <div className="mt-1 text-xs text-[#57534e] leading-snug">
                      {locale === 'ua' ? csMeta.descUa : csMeta.descEn}
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['half_x', 'third_x', 'two_thirds_x', 'diagonal'] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setExportConfig((p) => ({
                            ...p,
                            guide: { ...p.guide, clearSpaceRule: key },
                          }))
                        }
                        className={`rounded-lg h-9 font-mono text-xs transition ${
                          exportConfig.guide.clearSpaceRule === key
                            ? 'bg-[#1f1f1f] text-white font-semibold'
                            : 'bg-white border border-[#d8d4ca] text-[#57534e] hover:text-[#1f1f1f]'
                        }`}
                      >
                        {CLEAR_SPACE_META[key].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Card 3: Minimum Legible Size */}
                <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] p-4 flex flex-col justify-between gap-3.5 text-xs">
                  <div>
                    <div className="text-xs font-medium text-[#1f1f1f]">
                      {locale === 'ua' ? 'Мінімальний розмір' : 'Minimum Legible Size'}
                    </div>
                    <div className="mt-1 text-xs text-[#57534e] leading-snug">
                      {locale === 'ua'
                        ? 'Поріг читабельності (80–120px / 20–30mm)'
                        : 'Legibility threshold (80–120px / 20–30mm)'}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 font-mono text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <input
                        type="number"
                        min={24}
                        max={400}
                        aria-label={locale === 'ua' ? 'Мінімальний розмір у пікселях' : 'Minimum size in pixels'}
                        value={exportConfig.guide.minDigitalPx}
                        onChange={(e) =>
                          setExportConfig((p) => ({
                            ...p,
                            guide: { ...p.guide, minDigitalPx: Number(e.target.value) || 100 },
                          }))
                        }
                        className="flex-1 min-w-0 h-9 rounded-lg border border-[#d8d4ca] bg-white px-2.5 text-center font-mono text-xs font-medium text-[#1f1f1f] focus:border-[#c93900] focus:outline-none"
                      />
                      <span className="text-xs text-[#57534e] shrink-0">px</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <input
                        type="number"
                        min={5}
                        max={100}
                        aria-label={locale === 'ua' ? 'Мінімальний розмір у міліметрах' : 'Minimum size in millimeters'}
                        value={exportConfig.guide.minPrintMm}
                        onChange={(e) =>
                          setExportConfig((p) => ({
                            ...p,
                            guide: { ...p.guide, minPrintMm: Number(e.target.value) || 28 },
                          }))
                        }
                        className="flex-1 min-w-0 h-9 rounded-lg border border-[#d8d4ca] bg-white px-2.5 text-center font-mono text-xs font-medium text-[#1f1f1f] focus:border-[#c93900] focus:outline-none"
                      />
                      <span className="text-xs text-[#57534e] shrink-0">mm</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Row: 2 Spacious Live Diagrams (no cramped headers or overlapping labels!) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] p-4 flex flex-col items-center justify-between min-h-72">
                  <div className="w-full flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider text-[#57534e] mb-3">
                    <span className="whitespace-nowrap">Clear Space ({csMeta.label})</span>
                    <span className="text-[#1f1f1f] whitespace-nowrap">
                      {(markAsset ? markAsset.audit.aspectRatio : 1).toFixed(2)}:1 Ratio
                    </span>
                  </div>

                  {(() => {
                    const ratio = Math.max(
                      0.45,
                      Math.min(3.4, markAsset ? markAsset.audit.aspectRatio : 1),
                    );
                    let boxW = 92;
                    let boxH = Math.round(boxW / ratio);
                    if (boxH > 64) {
                      boxH = 64;
                      boxW = Math.round(boxH * ratio);
                    } else if (boxH < 36) {
                      boxH = 36;
                      boxW = Math.min(132, Math.round(boxH * ratio));
                    }
                    const padPx = Math.max(25, Math.min(44, Math.round(csMeta.factor * 94)));

                    return (
                      <div className="flex flex-col items-center my-auto">
                        <div
                          className="flex items-end text-[8.5px] font-mono leading-none mb-2"
                          style={{ marginLeft: '40px' }}
                        >
                          <span
                            className="text-center text-[#c93900] font-bold border-b border-[#a1a1aa] pb-1 whitespace-nowrap px-0.5"
                            style={{ width: `${padPx}px` }}
                          >
                            {csMeta.label}
                          </span>
                          <span
                            className="text-center border-b border-x border-[#a1a1aa] pb-1 font-semibold text-[#1f1f1f]"
                            style={{ width: `${boxW}px` }}
                          >
                            X
                          </span>
                          <span
                            className="text-center text-[#c93900] font-bold border-b border-[#a1a1aa] pb-1 whitespace-nowrap px-0.5"
                            style={{ width: `${padPx}px` }}
                          >
                            {csMeta.label}
                          </span>
                        </div>

                        <div className="flex items-center">
                          <div
                            className="flex flex-col items-end justify-between mr-3 w-7 text-[8.5px] font-mono leading-none shrink-0"
                            style={{ height: `${boxH + padPx * 2}px` }}
                          >
                            <span className="text-[#c93900] font-bold whitespace-nowrap">
                              {csMeta.label}
                            </span>
                            <span className="font-semibold text-[#1f1f1f]">Y</span>
                            <span className="text-[#c93900] font-bold whitespace-nowrap">
                              {csMeta.label}
                            </span>
                          </div>

                          <div
                            className="relative border border-dashed border-[#a1a1aa] bg-white flex items-center justify-center transition-all"
                            style={{ padding: `${padPx}px` }}
                          >
                            <span
                              className="absolute top-0 left-0 bg-[#d8d4ca]"
                              style={{ width: `${padPx}px`, height: `${padPx}px` }}
                            />
                            <span
                              className="absolute top-0 right-0 bg-[#d8d4ca]"
                              style={{ width: `${padPx}px`, height: `${padPx}px` }}
                            />
                            <span
                              className="absolute bottom-0 left-0 bg-[#d8d4ca]"
                              style={{ width: `${padPx}px`, height: `${padPx}px` }}
                            />
                            <span
                              className="absolute bottom-0 right-0 bg-[#d8d4ca]"
                              style={{ width: `${padPx}px`, height: `${padPx}px` }}
                            />
                            <div
                              className="relative z-10 border border-[#d8d4ca] p-1 flex items-center justify-center transition-all"
                              style={{ width: `${boxW}px`, height: `${boxH}px` }}
                            >
                              {markAsset && (
                                <div
                                  className="h-full w-full flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full"
                                  dangerouslySetInnerHTML={{ __html: markAsset.svgContent }}
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="mt-3 text-xs text-[#57534e] font-mono truncate max-w-full">
                    {locale === 'ua' ? `База: ${markAsset?.name || 'Logo'}` : `Ref: ${markAsset?.name || 'Logo'}`}
                  </div>
                </div>

                <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] p-4 flex flex-col items-center justify-between min-h-72">
                  <div className="w-full flex items-center justify-between gap-2 text-xs font-mono uppercase tracking-wider text-[#57534e] mb-3">
                    <span className="whitespace-nowrap">
                      {locale === 'ua' ? 'Мінімальний розмір' : 'Minimum Size'}
                    </span>
                  </div>
                  {primaryAsset && (
                    <div className="w-full flex flex-col items-center gap-3 my-auto py-1">
                      {(() => {
                        const logoAspect = Math.max(0.5, primaryAsset.audit.aspectRatio || 1);
                        const digBarW = Math.min(
                          216,
                          Math.max(16, Math.round(exportConfig.guide.minDigitalPx * 0.9)),
                        );
                        const digLogoH = Math.min(
                          48,
                          Math.max(10, Math.round(digBarW / logoAspect)),
                        );
                        const printBarW = Math.min(
                          216,
                          Math.max(14, Math.round(exportConfig.guide.minPrintMm * 2.6)),
                        );
                        const printLogoH = Math.min(
                          48,
                          Math.max(10, Math.round(printBarW / logoAspect)),
                        );
                        return (
                          <div className="w-full space-y-3">
                            <div className="flex flex-col items-center">
                              <div
                                className="flex items-center justify-center [&>svg]:w-full [&>svg]:h-full transition-all"
                                style={{ width: `${digBarW}px`, height: `${digLogoH}px` }}
                                dangerouslySetInnerHTML={{ __html: primaryAsset.svgContent }}
                              />
                              <div
                                className="mt-1 border-t border-[#1f1f1f] relative transition-all"
                                style={{ width: `${digBarW}px` }}
                              >
                                <span className="absolute -top-1 left-0 h-2 w-px bg-[#1f1f1f]" />
                                <span className="absolute -top-1 right-0 h-2 w-px bg-[#1f1f1f]" />
                              </div>
                              <div className="mt-1 text-xs font-mono font-semibold text-[#1f1f1f]">
                                01 Digital: {exportConfig.guide.minDigitalPx}px
                              </div>
                            </div>

                            <div className="flex flex-col items-center pt-2.5 border-t border-[#d8d4ca] w-full">
                              <div
                                className="flex items-center justify-center [&>svg]:w-full [&>svg]:h-full transition-all"
                                style={{ width: `${printBarW}px`, height: `${printLogoH}px` }}
                                dangerouslySetInnerHTML={{ __html: primaryAsset.svgContent }}
                              />
                              <div
                                className="mt-1 border-t border-[#c93900] relative transition-all"
                                style={{ width: `${printBarW}px` }}
                              >
                                <span className="absolute -top-1 left-0 h-2 w-px bg-[#c93900]" />
                                <span className="absolute -top-1 right-0 h-2 w-px bg-[#c93900]" />
                              </div>
                              <div className="mt-1 text-xs font-mono font-semibold text-[#1f1f1f]">
                                02 Print: {exportConfig.guide.minPrintMm}mm
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                      {markAsset && (
                        <div className="flex items-center gap-2 text-xs text-[#57534e] font-mono pt-1">
                          <div
                            className="h-4 w-4 flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full"
                            dangerouslySetInnerHTML={{ __html: markAsset.svgContent }}
                          />
                          <span>Icon min: 16px / 4mm</span>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="mt-3 text-xs text-[#57534e] font-mono">
                    {locale === 'ua' ? 'Поріг читабельності' : 'Legibility threshold'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 5. Brand Applications & Mockups — evenly aligned 3 columns (Screenshot 7 fix!) */}
        <section className="rounded-xl border border-[#d8d4ca] bg-white shadow-2xs">
          <div className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#f8f6f1]/50 rounded-xl transition">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <ToggleSwitch
                size="sm"
                ariaLabel={
                  locale === 'ua'
                    ? 'Мокапи та носії (Brand Applications)'
                    : 'Brand Applications & Mockups'
                }
                checked={exportConfig.guide.includeApplications}
                onChange={(v) =>
                  setExportConfig((p) => ({
                    ...p,
                    guide: { ...p.guide, includeApplications: v },
                  }))
                }
              />
              <button
                type="button"
                aria-expanded={openApps}
                onClick={() => setOpenApps((v) => !v)}
                className="flex-1 flex items-center justify-between gap-2 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-[#c93900] rounded-md"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <ImageIcon className="h-4 w-4 text-[#57534e] shrink-0" />
                  <span className="text-sm font-semibold text-[#1f1f1f] truncate">
                    {locale === 'ua'
                      ? 'Мокапи та носії (Brand Applications)'
                      : 'Brand Applications & Mockups'}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline text-xs font-mono text-[#57534e]">
                    {Math.round((exportConfig.guide.applicationsScale ?? 1) * 100)}%
                  </span>
                  {openApps ? (
                    <ChevronUp className="h-4 w-4 text-[#57534e]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#57534e]" />
                  )}
                </span>
              </button>
            </div>
          </div>

          {openApps && (
            <div className="px-4 pb-4 pt-3 border-t border-[#d8d4ca] space-y-4">
              <input
                ref={mockupRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleMockups(e.target.files);
                  e.target.value = '';
                }}
              />

              {/* Strictly level 3-column grid: equal top labels, h-9 controls, bottom hints */}
              <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] p-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                <div>
                  <div className="h-5 flex items-center mb-1.5">
                    <label htmlFor="mockup-logo-select" className="text-xs font-medium text-[#1f1f1f]">
                      {locale === 'ua' ? 'Логотип для мокапів' : 'Logo on mockups'}
                    </label>
                  </div>
                  <select
                    id="mockup-logo-select"
                    value={exportConfig.guide.applicationsAssetId ?? 'auto'}
                    onChange={(e) =>
                      setExportConfig((p) => ({
                        ...p,
                        guide: { ...p.guide, applicationsAssetId: e.target.value },
                      }))
                    }
                    className="w-full h-9 rounded-lg border border-[#d8d4ca] bg-white px-3 text-xs font-medium text-[#1f1f1f] focus:border-[#c93900] focus:outline-none"
                  >
                    <option value="auto">
                      {locale === 'ua'
                        ? `Авто — ${primaryAsset ? t.roles[primaryAsset.role] : 'Основний'}`
                        : `Auto — ${primaryAsset ? t.roles[primaryAsset.role] : 'Primary'}`}
                    </option>
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({t.roles[a.role]})
                      </option>
                    ))}
                  </select>
                  <div className="mt-1.5 text-xs text-[#57534e]">
                    {locale === 'ua' ? 'Відображається на всіх носіях' : 'Applied across all spreads'}
                  </div>
                </div>

                <div>
                  <div className="h-5 flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[#1f1f1f]">
                      {locale === 'ua' ? 'Масштаб на носіях' : 'Mockup Logo Scale'}
                    </span>
                    <span className="font-mono text-[#1f1f1f] bg-white border border-[#d8d4ca] rounded px-1.5 py-0.5 text-xs">
                      {Math.round((exportConfig.guide.applicationsScale ?? 1) * 100)}%
                    </span>
                  </div>
                  <div className="h-9 flex items-center">
                    <input
                      type="range"
                      min={60}
                      max={140}
                      step={2}
                      aria-label={locale === 'ua' ? 'Масштаб логотипу на носіях' : 'Mockup Logo Scale'}
                      value={Math.round((exportConfig.guide.applicationsScale ?? 1) * 100)}
                      onChange={(e) =>
                        setExportConfig((p) => ({
                          ...p,
                          guide: { ...p.guide, applicationsScale: Number(e.target.value) / 100 },
                        }))
                      }
                      className="w-full accent-[#c93900] cursor-pointer"
                    />
                  </div>
                  <div className="mt-1.5 text-xs text-[#57534e]">
                    {locale === 'ua' ? 'Рекомендовано 90–110%' : 'Recommended 90–110%'}
                  </div>
                </div>

                <div>
                  <div className="h-5 flex items-center mb-1.5">
                    <span className="text-xs font-medium text-[#1f1f1f]">
                      {locale === 'ua' ? 'Власні фото мокапів' : 'Custom Mockup Photos'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => mockupRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#d8d4ca] bg-white px-3 h-9 text-xs font-medium hover:border-[#c93900] whitespace-nowrap transition"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#c93900] shrink-0" />
                    <span>
                      {locale === 'ua' ? 'Завантажити' : 'Upload Mockups'} ({exportConfig.bento.mockups.length}/2)
                    </span>
                  </button>
                  <div className="mt-1.5 text-xs text-[#57534e]">
                    {locale === 'ua' ? 'Додаються у PDF і Дошку' : 'Included in PDF & Board'}
                  </div>
                </div>
              </div>

              {mockupError && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
                >
                  {mockupError}
                </div>
              )}

              {exportConfig.bento.mockups.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {exportConfig.bento.mockups.map((m) => (
                    <div
                      key={m.id}
                      className="relative h-20 w-32 rounded-xl border border-[#d8d4ca] overflow-hidden"
                    >
                      <img src={m.dataUrl} alt={m.name} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        aria-label={locale === 'ua' ? `Видалити мокап ${m.name}` : `Remove mockup ${m.name}`}
                        onClick={() =>
                          setExportConfig((p) => ({
                            ...p,
                            bento: {
                              ...p.bento,
                              mockups: p.bento.mockups.filter((x) => x.id !== m.id),
                            },
                          }))
                        }
                        className="absolute top-1 right-1 rounded-md bg-white/90 p-1 text-[#1f1f1f] hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {exportConfig.guide.includeApplications && mockupPreviewUrl && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs uppercase tracking-widest font-semibold text-[#57534e]">
                      {locale === 'ua'
                        ? 'Носії бренду — живе прев’ю'
                        : 'Brand Applications — Live Preview'}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'tote', label: 'Tote Bags' },
                          { id: 'bottle', label: 'Drinkware' },
                          { id: 'cards', label: 'Cards' },
                          { id: 'folder', label: 'Folders' },
                          { id: 'hoodie', label: 'Apparel' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setMockupPreviewKind(tab.id)}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                            mockupPreviewKind === tab.id
                              ? 'bg-[#1f1f1f] text-white'
                              : 'bg-[#f8f6f1] text-[#57534e] hover:text-[#1f1f1f]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#d8d4ca] overflow-hidden bg-white">
                    <img src={mockupPreviewUrl} alt="Brand Applications Preview" className="w-full h-auto" />
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 6. Brand Board (Unified single-line header matching all other sections! Screenshot 4 fix) */}
        <section className="rounded-xl border border-[#d8d4ca] bg-white shadow-2xs">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <ToggleSwitch
                size="sm"
                ariaLabel={t.bentoBoard}
                checked={exportConfig.bento.enabled}
                onChange={(v) =>
                  setExportConfig((p) => ({ ...p, bento: { ...p.bento, enabled: v } }))
                }
              />
              <button
                type="button"
                aria-expanded={openBento}
                onClick={() => setOpenBento((v) => !v)}
                className="flex items-center gap-2.5 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-[#c93900] rounded-md"
              >
                <LayoutGrid className="h-4 w-4 text-[#57534e] shrink-0" />
                <span className="text-sm font-semibold text-[#1f1f1f] truncate">{t.bentoBoard}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadBento}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d8d4ca] bg-white px-3.5 h-8 text-xs font-medium hover:border-[#c93900] transition"
              >
                <Download className="h-3.5 w-3.5" /> {t.downloadBentoPng}
              </button>
              <button
                type="button"
                aria-expanded={openBento}
                aria-label={
                  openBento
                    ? locale === 'ua'
                      ? 'Згорнути налаштування дошки бренду'
                      : 'Collapse Brand Board settings'
                    : locale === 'ua'
                      ? 'Розгорнути налаштування дошки бренду'
                      : 'Expand Brand Board settings'
                }
                onClick={() => setOpenBento((v) => !v)}
                className="p-1 text-[#57534e]"
              >
                {openBento ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {openBento && (
            <div className="px-4 pb-4 pt-3 border-t border-[#d8d4ca] space-y-3">
              {/* 5 Minimalist Brand Board Layout Presets + Modular Block Toggle & Reorder */}
              <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#57534e]">
                    {locale === 'ua' ? 'Композиція дошки:' : 'Board Layout:'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'logomark', en: 'Logomark Overview', ua: 'Огляд Logomark' },
                        { id: 'swiss', en: 'Balanced Grid', ua: 'Класичний баланс' },
                        { id: 'showcase', en: 'Stationery & Icons', ua: 'Вітрина носіїв' },
                        { id: 'monolith', en: 'Light / Dark Split', ua: 'Світло / Тінь' },
                        { id: 'product', en: 'Hero Sign & Matrix', ua: 'Геометрія і Знак' },
                      ] as Array<{ id: BoardLayoutPreset; en: string; ua: string }>
                    ).map((preset) => {
                      const active = currentBoardLayout === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setExportConfig((p) => ({
                              ...p,
                              bento: {
                                ...p.bento,
                                layout: preset.id,
                                blocks: getPresetBoardBlocks(preset.id),
                              },
                            }))
                          }
                          className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                            active
                              ? 'bg-[#1f1f1f] text-white'
                              : 'bg-white border border-[#d8d4ca] text-[#57534e] hover:text-[#1f1f1f]'
                          }`}
                        >
                          {preset[locale]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Modular Block Toggle & Drag/Button Reorder */}
                <div className="pt-2 border-t border-[#d8d4ca]/80 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-[#57534e]">
                    <span>
                      {locale === 'ua'
                        ? 'Блоки дошки (вкл/викл та порядок — сітка адаптується авто):'
                        : 'Board blocks (toggle & reorder — grid auto-adapts):'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExportConfig((p) => ({
                          ...p,
                          bento: {
                            ...p.bento,
                            blocks: getPresetBoardBlocks(currentBoardLayout),
                          },
                        }))
                      }
                      className="text-xs font-sans font-medium text-[#c93900] hover:underline"
                    >
                      {locale === 'ua' ? 'Скинути порядок' : 'Reset order'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {boardBlocks.map((blk, idx) => {
                      const labels: Record<BoardBlockId, { en: string; ua: string }> = {
                        primary: { en: 'Primary Logo', ua: 'Основний лого' },
                        matrix: { en: '2x2 Matrix', ua: 'Матриця 2x2' },
                        logomarkSplit: { en: 'Logomark Split', ua: 'Logomark сітка' },
                        accentSign: { en: 'Accent Sign', ua: 'Знак на акценті' },
                        swatches: { en: 'Color Palette', ua: 'Палітра' },
                        statement: { en: 'Brand / Mockup', ua: 'Бренд / Мокап' },
                        typography: { en: 'Typography', ua: 'Типографіка' },
                        icons: { en: 'App Icon & Tab', ua: 'Іконки та Tab' },
                        clearSpace: { en: 'Clear Space', ua: 'Охоронне поле' },
                        application: { en: 'Application Card', ua: 'Носій бренду' },
                      };
                      const moveBlock = (from: number, to: number) => {
                        if (to < 0 || to >= boardBlocks.length || from === to) return;
                        const next = [...boardBlocks];
                        const [moved] = next.splice(from, 1);
                        next.splice(to, 0, moved);
                        setExportConfig((p) => ({
                          ...p,
                          bento: { ...p.bento, blocks: next },
                        }));
                      };
                      const toggleBlock = () => {
                        const next = boardBlocks.map((item, i) =>
                          i === idx ? { ...item, enabled: !item.enabled } : item,
                        );
                        setExportConfig((p) => ({
                          ...p,
                          bento: { ...p.bento, blocks: next },
                        }));
                      };
                      return (
                        <div
                          key={blk.id}
                          draggable
                          onDragStart={() => setDragBoardIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (dragBoardIdx !== null) moveBlock(dragBoardIdx, idx);
                            setDragBoardIdx(null);
                          }}
                          onDragEnd={() => setDragBoardIdx(null)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs transition select-none ${
                            blk.enabled
                              ? 'bg-white border-[#d8d4ca] text-[#1f1f1f] shadow-2xs'
                              : 'bg-[#f4f2ec]/70 border-[#d8d4ca] text-[#57534e] opacity-70'
                          }`}
                        >
                          <GripVertical className="h-3 w-3 text-[#a1a1aa] cursor-grab shrink-0" />
                          <button
                            type="button"
                            onClick={toggleBlock}
                            className="inline-flex items-center gap-1.5 font-medium"
                          >
                            <span
                              className={`h-3.5 w-3.5 rounded flex items-center justify-center border ${
                                blk.enabled
                                  ? 'bg-[#c93900] border-[#c93900] text-white'
                                  : 'bg-white border-[#d8d4ca] text-transparent'
                              }`}
                            >
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                            <span>{labels[blk.id][locale]}</span>
                          </button>
                          <div className="inline-flex items-center ml-0.5 border-l border-[#d8d4ca] pl-1 gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveBlock(idx, idx - 1)}
                              title={locale === 'ua' ? 'Перемістити раніше' : 'Move earlier'}
                              aria-label={`${labels[blk.id][locale]} — ${locale === 'ua' ? 'перемістити раніше' : 'move earlier'}`}
                              className="p-0.5 rounded hover:bg-[#d8d4ca] disabled:opacity-30"
                            >
                              <ArrowUp className="h-2.5 w-2.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === boardBlocks.length - 1}
                              onClick={() => moveBlock(idx, idx + 1)}
                              title={locale === 'ua' ? 'Перемістити пізніше' : 'Move later'}
                              aria-label={`${labels[blk.id][locale]} — ${locale === 'ua' ? 'перемістити пізніше' : 'move later'}`}
                              className="p-0.5 rounded hover:bg-[#d8d4ca] disabled:opacity-30"
                            >
                              <ArrowDown className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {bentoPreviewUrl && (
                <div className="rounded-xl border border-[#d8d4ca] overflow-hidden bg-[#f5f5f7]">
                  <img src={bentoPreviewUrl} alt="Brand Board Preview" className="w-full h-auto" />
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* ZIP Folder Structure — Expandable Tree Preview with Accent Orange Folders (Screenshot 7) */}
      <section className="rounded-xl border border-[#d8d4ca] bg-white overflow-hidden shadow-2xs">
        <button
          type="button"
          aria-expanded={showZipTree}
          onClick={() => setShowZipTree((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#f8f6f1]/60 transition"
        >
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#1f1f1f]">
              {locale === 'ua' ? 'Структура ZIP-архіву' : 'ZIP Folder Structure'}
            </span>
            <span className="rounded-md bg-[#d8d4ca] px-2 py-0.5 text-xs font-mono text-[#57534e]">
              {locale === 'ua' ? 'Перегляд' : 'Preview'}
            </span>
          </div>
          {showZipTree ? (
            <ChevronUp className="h-4 w-4 text-[#57534e]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#57534e]" />
          )}
        </button>

        {showZipTree && (
          <div className="border-t border-[#d8d4ca] bg-[#f0ede5] p-4 space-y-2.5">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#1f1f1f]">
              <Folder className="h-4 w-4 text-[#c93900] fill-[#c93900]/15 shrink-0" />
              <span>{zipLayout.zipFileName}</span>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-xl border border-[#d8d4ca] bg-white p-3 font-mono text-xs text-[#27272a] space-y-1">
              {zipLayout.assetEntries.map(({ asset, assetSlug, folderName }, idx) => {
                const assetKey = `asset-${idx}`;
                const assetOpen = !!expandedZipDirs[assetKey];
                const digKey = `dig-${idx}`;
                const digOpen = !!expandedZipDirs[digKey];
                const svgKey = `svg-${idx}`;
                const svgOpen = !!expandedZipDirs[svgKey];
                const pngKey = `png-${idx}`;
                const pngOpen = !!expandedZipDirs[pngKey];
                const jpgKey = `jpg-${idx}`;
                const jpgOpen = !!expandedZipDirs[jpgKey];
                const prnKey = `prn-${idx}`;
                const prnOpen = !!expandedZipDirs[prnKey];

                return (
                  <div key={asset.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleZipDir(assetKey)}
                      className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1 font-semibold"
                    >
                      {assetOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 text-[#57534e] shrink-0" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-[#57534e] shrink-0" />
                      )}
                      <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                      <span>{folderName}</span>
                    </button>

                    {assetOpen && (
                      <div className="pl-5 space-y-0.5">
                        {exportConfig.digital.enabled && (
                          <div className="space-y-0.5">
                            <button
                              type="button"
                              onClick={() => toggleZipDir(digKey)}
                              className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1"
                            >
                              {digOpen ? (
                                <ChevronDown className="h-3 w-3 text-[#57534e] shrink-0" />
                              ) : (
                                <ChevronRight className="h-3 w-3 text-[#57534e] shrink-0" />
                              )}
                              <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                              <span>01_RGB_Digital</span>
                            </button>

                            {digOpen && (
                              <div className="pl-5 space-y-0.5 text-[#57534e]">
                                {exportConfig.digital.svg && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => toggleZipDir(svgKey)}
                                      className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1"
                                    >
                                      {svgOpen ? (
                                        <ChevronDown className="h-3 w-3 text-[#57534e] shrink-0" />
                                      ) : (
                                        <ChevronRight className="h-3 w-3 text-[#57534e] shrink-0" />
                                      )}
                                      <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                                      <span>01_SVG</span>
                                    </button>
                                    {svgOpen && (
                                      <div className="pl-6 space-y-0.5 py-0.5 text-xs text-[#57534e]">
                                        {inksList.map((ink) => (
                                          <div key={ink.id} className="flex items-center gap-1.5 py-0.5">
                                            <FileIcon className="h-3 w-3 text-[#a1a1aa] shrink-0" />
                                            <span>
                                              {slug}-{assetSlug}-{ink.slug}.svg
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {exportConfig.digital.png && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => toggleZipDir(pngKey)}
                                      className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1"
                                    >
                                      {pngOpen ? (
                                        <ChevronDown className="h-3 w-3 text-[#57534e] shrink-0" />
                                      ) : (
                                        <ChevronRight className="h-3 w-3 text-[#57534e] shrink-0" />
                                      )}
                                      <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                                      <span>02_PNG_Transparent</span>
                                    </button>
                                    {pngOpen && (
                                      <div className="pl-6 space-y-0.5 py-0.5 text-xs text-[#57534e]">
                                        {inksList.slice(0, 2).flatMap((ink) =>
                                          exportConfig.digital.pngSizes.slice(0, 2).map((sz) => (
                                            <div key={`${ink.id}-${sz}`} className="flex items-center gap-1.5 py-0.5">
                                              <FileIcon className="h-3 w-3 text-[#a1a1aa] shrink-0" />
                                              <span>
                                                {slug}-{assetSlug}-{ink.slug}-{sz}w.png
                                              </span>
                                            </div>
                                          )),
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {exportConfig.digital.webp && (
                                  <div className="flex items-center gap-1.5 py-0.5 pl-4">
                                    <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                                    <span>03_WEBP</span>
                                  </div>
                                )}

                                {exportConfig.digital.jpg && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => toggleZipDir(jpgKey)}
                                      className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1"
                                    >
                                      {jpgOpen ? (
                                        <ChevronDown className="h-3 w-3 text-[#57534e] shrink-0" />
                                      ) : (
                                        <ChevronRight className="h-3 w-3 text-[#57534e] shrink-0" />
                                      )}
                                      <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                                      <span>04_JPG</span>
                                    </button>
                                    {jpgOpen && inksList[0] && bgsList[0] && (
                                      <div className="pl-6 space-y-0.5 py-0.5 text-xs text-[#57534e]">
                                        {exportConfig.digital.jpgSizes.slice(0, 2).map((sz) => (
                                          <div key={sz} className="flex items-center gap-1.5 py-0.5">
                                            <FileIcon className="h-3 w-3 text-[#a1a1aa] shrink-0" />
                                            <span>
                                              {slug}-{assetSlug}-{inksList[0].slug}-on-{bgsList[0].slug}-{sz}w.jpg
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {exportConfig.digital.pdf && (
                                  <div className="flex items-center gap-1.5 py-0.5 pl-4">
                                    <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                                    <span>05_PDF</span>
                                  </div>
                                )}
                                {exportConfig.digital.eps && (
                                  <div className="flex items-center gap-1.5 py-0.5 pl-4">
                                    <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                                    <span>06_EPS</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {exportConfig.print.enabled && (
                          <div>
                            <button
                              type="button"
                              onClick={() => toggleZipDir(prnKey)}
                              className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1"
                            >
                              {prnOpen ? (
                                <ChevronDown className="h-3 w-3 text-[#57534e] shrink-0" />
                              ) : (
                                <ChevronRight className="h-3 w-3 text-[#57534e] shrink-0" />
                              )}
                              <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                              <span>02_CMYK_Print</span>
                            </button>
                            {prnOpen && (
                              <div className="pl-6 space-y-0.5 py-0.5 text-xs text-[#57534e]">
                                {exportConfig.print.eps && <div>EPS/ ({inksList.length} files)</div>}
                                {exportConfig.print.pdf && <div>PDF/ ({inksList.length} files)</div>}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {exportConfig.icons.enabled && zipLayout.faviconFolder && zipLayout.appIconFolder && zipLayout.avatarFolder && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleZipDir('icons-fav')}
                    className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1 font-medium"
                  >
                    {expandedZipDirs['icons-fav'] ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[#57534e] shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[#57534e] shrink-0" />
                    )}
                    <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                    <span>{zipLayout.faviconFolder}</span>
                  </button>
                  {expandedZipDirs['icons-fav'] && (
                    <div className="pl-6 space-y-0.5 text-xs text-[#57534e]">
                      {['favicon.svg', 'favicon.ico', 'favicon-96.png', 'setup.html'].map((f) => (
                        <div key={f} className="flex items-center gap-1.5 py-0.5">
                          <FileIcon className="h-3 w-3 text-[#a1a1aa]" />
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleZipDir('icons-app')}
                    className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1 font-medium"
                  >
                    {expandedZipDirs['icons-app'] ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[#57534e] shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[#57534e] shrink-0" />
                    )}
                    <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                    <span>{zipLayout.appIconFolder}</span>
                  </button>
                  {expandedZipDirs['icons-app'] && (
                    <div className="pl-6 space-y-0.5 text-xs text-[#57534e]">
                      {['apple-touch-icon.png', 'icon-1024.png', 'Icon_Composer/'].map((f) => (
                        <div key={f} className="flex items-center gap-1.5 py-0.5">
                          <FileIcon className="h-3 w-3 text-[#a1a1aa]" />
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 py-0.5 pl-6 font-medium">
                    <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                    <span>{zipLayout.avatarFolder}</span>
                  </div>
                </>
              )}

              {exportConfig.bento.enabled && zipLayout.bentoFolder && (
                <div className="flex items-center gap-1.5 py-0.5 pl-6 font-medium">
                  <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                  <span>{zipLayout.bentoFolder}/{slug}-brand-board.png</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => toggleZipDir('fonts-dir')}
                className="flex items-center gap-1.5 w-full text-left py-0.5 rounded hover:bg-[#f8f6f1] px-1 font-medium"
              >
                {expandedZipDirs['fonts-dir'] ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[#57534e] shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[#57534e] shrink-0" />
                )}
                <Folder className="h-3.5 w-3.5 text-[#c93900] fill-[#c93900]/15 shrink-0" />
                <span>{zipLayout.fontsFolder}</span>
              </button>
              {expandedZipDirs['fonts-dir'] && (
                <div className="pl-6 space-y-0.5 text-xs text-[#57534e]">
                  <div className="flex items-center gap-1.5 py-0.5">
                    <FileIcon className="h-3 w-3 text-[#a1a1aa]" />
                    <span>
                      Primary_{typography.primary.family.replace(/\s+/g, '_')}-{typography.primary.weight}.ttf
                    </span>
                  </div>
                  {typography.secondary.family !== typography.primary.family && (
                    <div className="flex items-center gap-1.5 py-0.5">
                      <FileIcon className="h-3 w-3 text-[#a1a1aa]" />
                      <span>
                        Secondary_{typography.secondary.family.replace(/\s+/g, '_')}-{typography.secondary.weight}.ttf
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 py-0.5">
                    <FileIcon className="h-3 w-3 text-[#a1a1aa]" />
                    <span>Fonts_Install_README.txt</span>
                  </div>
                </div>
              )}

              {exportConfig.guide.enabled && (
                <div className="flex items-center gap-1.5 py-0.5 pl-6 text-[#57534e]">
                  <FileIcon className="h-3.5 w-3.5 text-[#c93900] shrink-0" />
                  <span>
                    {slug}-logo-guide-{exportConfig.guide.language}.pdf
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Progress + Main Action */}
      {exportError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {exportError}
        </div>
      )}

      {busyLabel && (
        <div role="status" aria-live="polite" className="rounded-xl border border-[#d8d4ca] bg-white p-4 space-y-2">
          <div className="flex justify-between text-xs font-mono text-[#57534e]">
            <span>{busyLabel}</span>
            <span>{progress}%</span>
          </div>
          <progress
            className="brand-progress"
            max={100}
            value={progress}
            aria-label={busyLabel}
          />
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-full border border-[#d8d4ca] bg-white h-11 px-6 text-sm font-medium text-[#1f1f1f] shadow-2xs hover:bg-[#f8f6f1] transition"
        >
          <ArrowLeft className="h-4 w-4" /> {t.back}
        </button>
        <button
          disabled={!!busyLabel || assets.length === 0}
          onClick={handleDownloadZip}
          className="inline-flex items-center justify-center gap-2.5 rounded-full bg-[#c93900] h-11 px-8 text-sm font-semibold text-white shadow-sm hover:bg-[#ad3100] disabled:opacity-50 transition"
        >
          <Download className="h-4 w-4" /> {t.downloadZip}
        </button>
      </div>

      {/* Icon Settings Modal (matching Screenshot 6: Scale slider + Color swatches) */}
      <Modal
        open={Boolean(iconModal && iconSourceAsset)}
        onClose={() => setIconModal(null)}
        labelledBy="icon-settings-modal-title"
        panelClassName="w-full max-w-md rounded-2xl border border-[#d8d4ca] bg-white p-5 space-y-5 shadow-xl"
      >
        {iconModal && iconSourceAsset && (
          <>
            <div className="flex items-center justify-between">
              <h3 id="icon-settings-modal-title" className="text-base font-semibold text-[#1f1f1f]">
                {iconModal === 'favicon'
                  ? locale === 'ua'
                    ? 'Налаштування Favicon'
                    : 'Favicon settings'
                  : iconModal === 'appIcon'
                    ? locale === 'ua'
                      ? 'Налаштування іконки застосунку'
                      : 'App Icon settings'
                    : locale === 'ua'
                      ? 'Налаштування аватара'
                      : 'Avatar settings'}
              </h3>
              <button
                type="button"
                aria-label={locale === 'ua' ? 'Закрити налаштування іконки' : 'Close icon settings'}
                onClick={() => setIconModal(null)}
                className="rounded-lg p-1 text-[#57534e] hover:bg-[#f8f6f1] hover:text-[#1f1f1f]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {iconModal === 'favicon' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 rounded-xl bg-white border border-[#d8d4ca] px-3 py-2.5 text-xs">
                    <div
                      className={`h-5 w-5 rounded flex items-center justify-center overflow-hidden ${
                        exportConfig.icons.faviconBg === 'transparent' ? 'checkerboard-bg' : ''
                      }`}
                      style={
                        exportConfig.icons.faviconBg !== 'transparent'
                          ? { backgroundColor: exportConfig.icons.faviconBg }
                          : undefined
                      }
                    >
                      <div
                        className="h-4 w-4 [&>svg]:w-full [&>svg]:h-full"
                        style={{ transform: `scale(${exportConfig.icons.faviconScale})` }}
                        dangerouslySetInnerHTML={{
                          __html: recolorSvg(
                            iconSourceAsset.svgContent,
                            exportConfig.icons.faviconColor,
                            exportConfig.icons.faviconBg === 'transparent'
                              ? '#FFFFFF'
                              : exportConfig.icons.faviconBg,
                          ),
                        }}
                      />
                    </div>
                    <span className="truncate font-medium">{brandName || 'Brand'}</span>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl bg-[#1f1f1f] text-white px-3 py-2.5 text-xs">
                    <div
                      className="h-5 w-5 rounded flex items-center justify-center overflow-hidden"
                      style={
                        exportConfig.icons.faviconDarkBg !== 'transparent'
                          ? { backgroundColor: exportConfig.icons.faviconDarkBg }
                          : undefined
                      }
                    >
                      <div
                        className="h-4 w-4 [&>svg]:w-full [&>svg]:h-full"
                        style={{ transform: `scale(${exportConfig.icons.faviconScale})` }}
                        dangerouslySetInnerHTML={{
                          __html: recolorSvg(
                            iconSourceAsset.svgContent,
                            exportConfig.icons.faviconDarkColor,
                            exportConfig.icons.faviconDarkBg === 'transparent'
                              ? '#1F1F1F'
                              : exportConfig.icons.faviconDarkBg,
                          ),
                        }}
                      />
                    </div>
                    <span className="truncate font-medium">{brandName || 'Brand'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SwatchPickerRow
                    title={locale === 'ua' ? 'Колір Favicon' : 'Favicon Color'}
                    locale={locale}
                    value={exportConfig.icons.faviconColor}
                    brandColors={colors}
                    onChange={(v) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, faviconColor: v },
                      }))
                    }
                  />
                  <SwatchPickerRow
                    title={locale === 'ua' ? 'Колір Favicon (темний)' : 'Dark Favicon Color'}
                    locale={locale}
                    value={exportConfig.icons.faviconDarkColor}
                    brandColors={colors}
                    onChange={(v) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, faviconDarkColor: v },
                      }))
                    }
                  />
                  <SwatchPickerRow
                    title={locale === 'ua' ? 'Фон Favicon' : 'Favicon Background'}
                    locale={locale}
                    value={exportConfig.icons.faviconBg}
                    allowTransparent
                    brandColors={colors}
                    onChange={(v) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, faviconBg: v },
                      }))
                    }
                  />
                  <SwatchPickerRow
                    title={locale === 'ua' ? 'Фон Favicon (темний)' : 'Dark Favicon Background'}
                    locale={locale}
                    value={exportConfig.icons.faviconDarkBg}
                    allowTransparent
                    brandColors={colors}
                    onChange={(v) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, faviconDarkBg: v },
                      }))
                    }
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-[#d8d4ca]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1f1f1f]">
                      {locale === 'ua' ? 'Масштаб' : 'Scale'}
                    </span>
                    <span className="rounded-md border border-[#d8d4ca] px-2 py-0.5 font-mono text-xs">
                      {Math.round(exportConfig.icons.faviconScale * 100)} %
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={180}
                    aria-label={locale === 'ua' ? 'Масштаб Favicon' : 'Favicon scale'}
                    value={Math.round(exportConfig.icons.faviconScale * 100)}
                    onChange={(e) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, faviconScale: Number(e.target.value) / 100 },
                      }))
                    }
                    className="w-full accent-[#c93900]"
                  />
                </div>
              </>
            )}

            {iconModal === 'appIcon' && (
              <>
                <div className="flex justify-center py-2">
                  <div
                    className="h-20 w-20 rounded-[18px] border border-[#d8d4ca] flex items-center justify-center p-3 overflow-hidden shadow-sm"
                    style={{ backgroundColor: exportConfig.icons.appIconBg }}
                  >
                    <div
                      className="h-full w-full flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full"
                      style={{ transform: `scale(${exportConfig.icons.appIconScale})` }}
                      dangerouslySetInnerHTML={{
                        __html: recolorSvg(
                          iconSourceAsset.svgContent,
                          exportConfig.icons.appIconColor,
                          exportConfig.icons.appIconBg,
                        ),
                      }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SwatchPickerRow
                    title={locale === 'ua' ? 'Колір іконки' : 'Icon Color'}
                    locale={locale}
                    value={exportConfig.icons.appIconColor}
                    brandColors={colors}
                    onChange={(v) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, appIconColor: v },
                      }))
                    }
                  />
                  <SwatchPickerRow
                    title={locale === 'ua' ? 'Колір фону' : 'Background Color'}
                    locale={locale}
                    value={exportConfig.icons.appIconBg}
                    brandColors={colors}
                    onChange={(v) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, appIconBg: v },
                      }))
                    }
                  />
                </div>
                <div className="space-y-2 pt-2 border-t border-[#d8d4ca]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1f1f1f]">
                      {locale === 'ua' ? 'Масштаб' : 'Scale'}
                    </span>
                    <span className="rounded-md border border-[#d8d4ca] px-2 py-0.5 font-mono text-xs">
                      {Math.round(exportConfig.icons.appIconScale * 100)} %
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={180}
                    aria-label={locale === 'ua' ? 'Масштаб іконки застосунку' : 'App Icon scale'}
                    value={Math.round(exportConfig.icons.appIconScale * 100)}
                    onChange={(e) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, appIconScale: Number(e.target.value) / 100 },
                      }))
                    }
                    className="w-full accent-[#c93900]"
                  />
                </div>
              </>
            )}

            {iconModal === 'avatar' && (
              <>
                <div className="flex justify-center py-2">
                  <div
                    className="h-20 w-20 rounded-full border border-[#d8d4ca] flex items-center justify-center p-3 overflow-hidden shadow-sm"
                    style={{ backgroundColor: exportConfig.icons.avatarBg }}
                  >
                    <div
                      className="h-full w-full flex items-center justify-center [&>svg]:max-h-full [&>svg]:max-w-full"
                      style={{ transform: `scale(${exportConfig.icons.avatarScale})` }}
                      dangerouslySetInnerHTML={{
                        __html: recolorSvg(
                          iconSourceAsset.svgContent,
                          exportConfig.icons.avatarColor,
                          exportConfig.icons.avatarBg,
                        ),
                      }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <SwatchPickerRow
                    title={locale === 'ua' ? 'Колір іконки' : 'Icon Color'}
                    locale={locale}
                    value={exportConfig.icons.avatarColor}
                    brandColors={colors}
                    onChange={(v) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, avatarColor: v },
                      }))
                    }
                  />
                  <SwatchPickerRow
                    title={locale === 'ua' ? 'Колір фону' : 'Background Color'}
                    locale={locale}
                    value={exportConfig.icons.avatarBg}
                    brandColors={colors}
                    onChange={(v) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, avatarBg: v },
                      }))
                    }
                  />
                </div>
                <div className="space-y-2 pt-2 border-t border-[#d8d4ca]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1f1f1f]">
                      {locale === 'ua' ? 'Масштаб' : 'Scale'}
                    </span>
                    <span className="rounded-md border border-[#d8d4ca] px-2 py-0.5 font-mono text-xs">
                      {Math.round(exportConfig.icons.avatarScale * 100)} %
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={180}
                    aria-label={locale === 'ua' ? 'Масштаб аватара' : 'Avatar scale'}
                    value={Math.round(exportConfig.icons.avatarScale * 100)}
                    onChange={(e) =>
                      setExportConfig((p) => ({
                        ...p,
                        icons: { ...p.icons, avatarScale: Number(e.target.value) / 100 },
                      }))
                    }
                    className="w-full accent-[#c93900]"
                  />
                </div>
              </>
            )}
          </>
        )}
      </Modal>

      {/* Live PDF Guide Preview Modal (matching Screenshot 5 "View guide") */}
      <Modal
        open={Boolean(pdfPreviewUrl)}
        onClose={() => setPdfPreviewUrl('')}
        labelledBy="pdf-preview-modal-title"
        overlayClassName="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        panelClassName="w-full max-w-5xl h-[86vh] rounded-2xl border border-[#d8d4ca] bg-white flex flex-col overflow-hidden shadow-2xl"
      >
        {pdfPreviewUrl && (
          <>
            <div className="px-4 py-3 border-b border-[#d8d4ca] flex items-center justify-between bg-[#f0ede5]">
              <div
                id="pdf-preview-modal-title"
                className="flex items-center gap-2 text-sm font-semibold text-[#1f1f1f]"
              >
                <BookOpen className="h-4 w-4 text-[#c93900]" />
                <span>{brandName || 'Brand'} — Logo Guide PDF Preview</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={pdfPreviewUrl}
                  download={`${slug}-logo-guide-${exportConfig.guide.language}.pdf`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#c93900] px-4 h-8 text-xs font-semibold text-white hover:bg-[#ad3100]"
                >
                  <Download className="h-3.5 w-3.5" /> {t.downloadGuidePdf}
                </a>
                <button
                  type="button"
                  aria-label={locale === 'ua' ? 'Закрити перегляд PDF' : 'Close PDF preview'}
                  onClick={() => setPdfPreviewUrl('')}
                  className="rounded-lg p-1.5 text-[#57534e] hover:bg-[#d8d4ca] hover:text-[#1f1f1f]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              src={pdfPreviewUrl}
              title="Brand Guidelines PDF Preview"
              className="flex-1 w-full bg-[#27272a]"
            />
          </>
        )}
      </Modal>
    </div>
  );
};
