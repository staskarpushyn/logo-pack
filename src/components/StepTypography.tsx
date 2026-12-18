import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  SkipForward,
  Search,
  Upload,
  Monitor,
  Globe,
} from 'lucide-react';
import type { BrandColor, FontConfig, FontSource, Locale, TypographyConfig } from '../types';
import { COPY } from '../i18n';
import { relativeLuminance } from '../utils/color';
import {
  ensureConfigFontLoaded,
  ensureGoogleFontLoaded,
  fetchAllGoogleFontsCatalog,
  GOOGLE_FONTS_CATALOG,
  type GoogleFontMeta,
  queryInstalledPcFonts,
  registerUploadedFont,
} from '../utils/fontLoader';
import { ToggleSwitch } from './ToggleSwitch';

interface StepTypographyProps {
  locale: Locale;
  brandName: string;
  tagline: string;
  colors: BrandColor[];
  typography: TypographyConfig;
  setTypography: React.Dispatch<React.SetStateAction<TypographyConfig>>;
  onBack: () => void;
  onSkip: () => void;
  onNext: () => void;
}

const WEIGHTS = [300, 400, 500, 600, 700, 800];
const FONT_EXTENSIONS = ['ttf', 'otf', 'woff', 'woff2'];
const MAX_FONT_BYTES = 15 * 1024 * 1024;

const HorizontalFontCard: React.FC<{
  roleKind: 'primary' | 'secondary';
  title: string;
  locale: Locale;
  brandName: string;
  tagline: string;
  previewBg: string;
  previewFg: string;
  config: FontConfig;
  onChange: (next: FontConfig) => void;
  googleCatalog: GoogleFontMeta[];
  pcFonts: string[];
  pcStatus: string;
  onScanPcFonts: () => void;
}> = ({
  roleKind,
  title,
  locale,
  brandName,
  tagline,
  previewBg,
  previewFg,
  config,
  onChange,
  googleCatalog,
  pcFonts,
  pcStatus,
  onScanPcFonts,
}) => {
  const t = COPY[locale];
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | 'sans' | 'serif' | 'display' | 'mono'>('all');
  const [onlyCyrillic, setOnlyCyrillic] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fontError, setFontError] = useState('');
  const [fontLoading, setFontLoading] = useState(false);

  useEffect(() => {
    ensureConfigFontLoaded(config);
  }, [config]);

  const setSource = (source: FontSource) => onChange({ ...config, source });

  const filteredGoogle = googleCatalog.filter((f) => {
    if (onlyCyrillic && !f.cyrillic) return false;
    if (catFilter !== 'all' && f.category !== catFilter) return false;
    if (query.trim() && !f.family.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return true;
  });
  const visibleGoogle = filteredGoogle.slice(0, 120);
  const activeMeta = googleCatalog.find(
    (f) => f.family.toLowerCase() === config.family.toLowerCase(),
  );
  const filteredPc = pcFonts.filter((f) => f.toLowerCase().includes(query.toLowerCase()));

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFontError('');
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!FONT_EXTENSIONS.includes(ext)) {
      setFontError(
        locale === 'ua'
          ? `Файл «${file.name}» не є шрифтом. Підтримуються .ttf, .otf, .woff, .woff2.`
          : `“${file.name}” is not a font file. Supported: .ttf, .otf, .woff, .woff2.`,
      );
      return;
    }
    if (file.size > MAX_FONT_BYTES) {
      setFontError(
        locale === 'ua'
          ? `Файл «${file.name}» завеликий (понад 15 МБ).`
          : `“${file.name}” is too large (over 15 MB).`,
      );
      return;
    }
    setFontLoading(true);
    try {
      const loaded = await registerUploadedFont(file);
      onChange(loaded);
    } catch {
      setFontError(
        locale === 'ua'
          ? `Не вдалося прочитати шрифт «${file.name}». Можливо, файл пошкоджений — спробуйте інший.`
          : `Couldn’t read the font “${file.name}”. The file may be damaged — try another one.`,
      );
    } finally {
      setFontLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#d8d4ca] bg-white p-5 space-y-4 shadow-2xs">
      {/* Header row locked single-line on desktop so long font names never wrap source tabs */}
      <div className="flex flex-col sm:flex-row sm:flex-nowrap sm:items-center justify-between gap-3 pb-3 border-b border-[#d8d4ca]">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <h3 className="text-sm font-semibold text-[#1f1f1f] shrink-0 whitespace-nowrap">{title}</h3>
          <span
            title={`${config.family} · ${config.weight}${config.italic ? ' Italic' : ''}`}
            className="rounded-full bg-[#f0ede5] border border-[#d8d4ca] px-3 py-0.5 text-xs font-mono text-[#1f1f1f] truncate min-w-0"
          >
            {config.family} · {config.weight}
            {config.italic ? ' Italic' : ''}
          </span>
        </div>

        <div className="inline-flex shrink-0 rounded-lg bg-[#f0ede5] p-0.5 border border-[#d8d4ca] text-xs font-medium gap-0.5">
          <button
            type="button"
            onClick={() => setSource('google')}
            className={`inline-flex items-center gap-1 rounded-lg py-2 px-3 whitespace-nowrap transition ${
              config.source === 'google'
                ? 'bg-white text-[#1f1f1f] shadow-2xs'
                : 'text-[#57534e] hover:text-[#1f1f1f]'
            }`}
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span>{t.sourceGoogle}</span>
          </button>
          <button
            type="button"
            aria-pressed={config.source === 'local'}
            onClick={() => setSource('local')}
            className={`inline-flex items-center gap-1 rounded-lg py-2 px-3 whitespace-nowrap transition ${
              config.source === 'local'
                ? 'bg-white text-[#1f1f1f] shadow-2xs'
                : 'text-[#57534e] hover:text-[#1f1f1f]'
            }`}
          >
            <Monitor className="h-3.5 w-3.5 shrink-0" />
            <span>{t.sourceLocal}</span>
          </button>
          <button
            type="button"
            aria-pressed={config.source === 'upload'}
            onClick={() => setSource('upload')}
            className={`inline-flex items-center gap-1 rounded-lg py-2 px-3 whitespace-nowrap transition ${
              config.source === 'upload'
                ? 'bg-white text-[#1f1f1f] shadow-2xs'
                : 'text-[#57534e] hover:text-[#1f1f1f]'
            }`}
          >
            <Upload className="h-3.5 w-3.5 shrink-0" />
            <span>{t.sourceUpload}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Body: Left Picker (7 cols) + Right Live Specimen & Weight (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Search, Filter & List */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-2.5">
          {config.source === 'google' && (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#57534e]" />
                <input
                  type="text"
                  aria-label={`${title}: ${t.searchFonts}`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`${t.searchFonts} (${googleCatalog.length})`}
                  className="w-full h-9 rounded-lg border border-[#d8d4ca] bg-[#f0ede5] pl-8 pr-3 text-xs focus:border-[#c93900] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div className="flex flex-wrap gap-1">
                  {(['all', 'sans', 'serif', 'display', 'mono'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={catFilter === cat}
                      onClick={() => setCatFilter(cat)}
                      className={`rounded-lg px-2.5 py-0.5 uppercase transition ${
                        catFilter === cat
                          ? 'bg-[#1f1f1f] text-white'
                          : 'bg-[#f0ede5] text-[#57534e] hover:text-[#1f1f1f]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  aria-pressed={onlyCyrillic}
                  onClick={() => setOnlyCyrillic((v) => !v)}
                  className={`rounded-lg px-2.5 py-0.5 uppercase transition ${
                    onlyCyrillic
                      ? 'bg-[#c93900] text-white font-semibold'
                      : 'bg-[#f0ede5] text-[#57534e] border border-[#d8d4ca]'
                  }`}
                  title="Filter fonts supporting Cyrillic"
                >
                  CYR
                </button>
              </div>

              <div className="h-44 overflow-y-auto rounded-xl border border-[#d8d4ca] divide-y divide-[#d8d4ca]/60">
                {visibleGoogle.map((gf) => (
                  <button
                    key={gf.family}
                    type="button"
                    onMouseEnter={() => ensureGoogleFontLoaded(gf.family, gf.weights)}
                    onClick={() => {
                      ensureGoogleFontLoaded(gf.family, gf.weights);
                      const w = gf.weights.includes(config.weight)
                        ? config.weight
                        : gf.weights[gf.weights.length - 1] ?? 400;
                      onChange({ ...config, family: gf.family, weight: w });
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs hover:bg-[#f0ede5] ${
                      config.family === gf.family ? 'bg-[#c93900]/10 font-semibold text-[#c93900]' : ''
                    }`}
                  >
                    <span style={{ fontFamily: `"${gf.family}", sans-serif` }}>{gf.family}</span>
                    <span className="flex items-center gap-1.5 text-xs font-mono text-[#57534e] uppercase">
                      {gf.cyrillic && (
                        <span className="rounded bg-[#f0ede5] px-1.5 py-0.5 text-xs">CYR</span>
                      )}
                      {gf.category}
                    </span>
                  </button>
                ))}
                {filteredGoogle.length > visibleGoogle.length && (
                  <div className="px-3 py-1.5 text-xs font-mono text-[#57534e] bg-[#f8f6f1] text-center">
                    Showing {visibleGoogle.length} of {filteredGoogle.length} fonts — type to narrow search
                  </div>
                )}
              </div>
            </>
          )}

          {config.source === 'local' && (
            <div className="space-y-2.5 flex-1 flex flex-col">
              <button
                type="button"
                onClick={onScanPcFonts}
                className="w-full h-9 rounded-lg border border-[#d8d4ca] bg-[#f0ede5] text-xs font-medium text-[#1f1f1f] hover:border-[#c93900] transition"
              >
                {t.loadLocalFonts}
              </button>
              <p className="text-xs text-[#57534e] leading-relaxed">{t.localFontsHint}</p>
              {pcStatus && <p className="text-xs font-mono text-amber-700">{pcStatus}</p>}
              {pcFonts.length > 0 && (
                <>
                  <input
                    type="text"
                    aria-label={`${title}: ${t.searchFonts}`}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.searchFonts}
                    className="w-full h-9 rounded-lg border border-[#d8d4ca] bg-[#f0ede5] px-3 text-xs focus:border-[#c93900] focus:outline-none"
                  />
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-[#d8d4ca] divide-y divide-[#d8d4ca]/60">
                    {filteredPc.slice(0, 120).map((fam) => (
                      <button
                        key={fam}
                        type="button"
                        onClick={() => onChange({ ...config, family: fam })}
                        className={`w-full px-3 py-1.5 text-left text-xs hover:bg-[#f8f6f1] ${
                          config.family === fam ? 'bg-[#c93900]/10 font-semibold text-[#c93900]' : ''
                        }`}
                      >
                        {fam}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {config.source === 'upload' && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                className="hidden"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <div
                role="button"
                tabIndex={0}
                aria-label={`${title}: ${t.dropFont}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileRef.current?.click();
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFile(e.dataTransfer.files[0]);
                }}
                onClick={() => fileRef.current?.click()}
                className="flex-1 flex flex-col items-center justify-center cursor-pointer rounded-xl border-2 border-dashed border-[#d8d4ca] bg-[#f0ede5] p-6 text-center hover:border-[#c93900] hover:bg-white transition"
              >
                <Upload className="h-5 w-5 text-[#57534e] mb-2" />
                <p className="text-xs font-medium text-[#1f1f1f]">
                  {fontLoading ? (locale === 'ua' ? 'Завантажую шрифт…' : 'Loading font…') : t.dropFont}
                </p>
              </div>
            </>
          )}
          {config.source === 'upload' && fontError && (
            <p
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
            >
              {fontError}
            </p>
          )}
        </div>

        {/* Right: Integrated Live Specimen + Weight & Italic */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3">
          <div
            className="flex-1 rounded-xl p-4 flex flex-col justify-between min-h-44 border border-[#d8d4ca]"
            style={{ backgroundColor: previewBg, color: previewFg }}
          >
            <div className="text-xs opacity-70 font-mono uppercase tracking-wider">
              {config.family} · {config.weight}
              {config.italic ? ' Italic' : ''}
            </div>

            {roleKind === 'primary' ? (
              <div
                className="my-2 text-2xl sm:text-3xl leading-tight break-words"
                style={{
                  fontFamily: `"${config.family}", sans-serif`,
                  fontWeight: config.weight,
                  fontStyle: config.italic ? 'italic' : 'normal',
                }}
              >
                {brandName || 'Brand Headline'}
              </div>
            ) : (
              <div
                className="my-2 text-lg sm:text-xl leading-snug break-words"
                style={{
                  fontFamily: `"${config.family}", sans-serif`,
                  fontWeight: config.weight,
                  fontStyle: config.italic ? 'italic' : 'normal',
                }}
              >
                {tagline || 'Modern visual identity system & clear guidelines.'}
              </div>
            )}

            <div
              className="text-xs opacity-75 tracking-wide"
              style={{
                fontFamily: `"${config.family}", sans-serif`,
                fontWeight: config.weight,
                fontStyle: config.italic ? 'italic' : 'normal',
              }}
            >
              {locale === 'ua'
                ? 'Аа Бб Вв Гг Ґґ · Aa Bb · 0123456789'
                : 'Aa Bb Cc Dd Ee · 0123456789'}
            </div>
          </div>

          {/* Weight + Italic strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-xs text-[#57534e] mr-1">{t.weightLabel}:</span>
              {WEIGHTS.map((w) => {
                const supported = !activeMeta || activeMeta.weights.includes(w);
                return (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={config.weight === w}
                    onClick={() => onChange({ ...config, weight: w })}
                    title={supported ? `Weight ${w}` : `Weight ${w} (synthetic if unavailable)`}
                    className={`rounded-lg px-2 py-1 text-xs font-mono transition ${
                      config.weight === w
                        ? 'bg-[#1f1f1f] text-white'
                        : supported
                          ? 'bg-[#f0ede5] text-[#57534e] hover:bg-[#d8d4ca]/50'
                          : 'bg-[#f8f6f1]/50 text-[#57534e]/60 hover:bg-[#f0ede5]'
                    }`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
            <ToggleSwitch
              size="xs"
              labelPosition="right"
              checked={config.italic}
              onChange={(v) => onChange({ ...config, italic: v })}
              label={t.italicLabel}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const StepTypography: React.FC<StepTypographyProps> = ({
  locale,
  brandName,
  tagline,
  colors,
  typography,
  setTypography,
  onBack,
  onSkip,
  onNext,
}) => {
  const t = COPY[locale];
  const [googleCatalog, setGoogleCatalog] = useState<GoogleFontMeta[]>(GOOGLE_FONTS_CATALOG);
  const [pcFonts, setPcFonts] = useState<string[]>([]);
  const [pcStatus, setPcStatus] = useState<string>('');

  useEffect(() => {
    let active = true;
    fetchAllGoogleFontsCatalog().then((full) => {
      if (active) setGoogleCatalog(full);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleScanPc = async () => {
    const res = await queryInstalledPcFonts();
    if (res.supported) {
      setPcFonts(res.fonts);
      setPcStatus('');
    } else {
      setPcStatus(res.error || 'Unavailable in this context.');
    }
  };

  const darkHex =
    colors.toSorted((a, b) => relativeLuminance(a.hex) - relativeLuminance(b.hex))[0]?.hex ??
    '#1F1F1F';
  const accentHex = colors.find((c) => c.hex !== darkHex)?.hex ?? '#FA5008';
  const accentFg = relativeLuminance(accentHex) > 0.55 ? '#1F1F1F' : '#FFFFFF';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1f1f1f]">
          {locale === 'ua' ? (
            <>
              Типографіка <span className="italic font-normal">бренду</span>
            </>
          ) : (
            <>
              Brand <span className="italic font-normal">typography</span>
            </>
          )}
        </h1>
        <p className="mt-2 text-base text-[#57534e]">{t.typoSubtitle}</p>
      </div>

      {/* Horizontal Stacked Typography Cards (Screenshot 8 fix!) */}
      <div className="space-y-5">
        <HorizontalFontCard
          roleKind="primary"
          title={t.primaryFont}
          locale={locale}
          brandName={brandName}
          tagline={tagline}
          previewBg={darkHex}
          previewFg="#FFFFFF"
          config={typography.primary}
          onChange={(primary) => setTypography((prev) => ({ ...prev, skipped: false, primary }))}
          googleCatalog={googleCatalog}
          pcFonts={pcFonts}
          pcStatus={pcStatus}
          onScanPcFonts={handleScanPc}
        />
        <HorizontalFontCard
          roleKind="secondary"
          title={t.secondaryFont}
          locale={locale}
          brandName={brandName}
          tagline={tagline}
          previewBg={accentHex}
          previewFg={accentFg}
          config={typography.secondary}
          onChange={(secondary) =>
            setTypography((prev) => ({ ...prev, skipped: false, secondary }))
          }
          googleCatalog={googleCatalog}
          pcFonts={pcFonts}
          pcStatus={pcStatus}
          onScanPcFonts={handleScanPc}
        />
      </div>

      <div className="rounded-xl border border-[#d8d4ca] bg-[#f0ede5] px-4 py-2.5 text-xs text-[#57534e]">
        {locale === 'ua'
          ? 'Вибрані Google-шрифти та завантажені файли автоматично пакуються у папку Fonts фінального архіву.'
          : 'Selected Google Fonts and uploaded font files are automatically packaged in the Fonts folder of the archive.'}
      </div>

      <div className="flex items-center justify-between pt-2">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-full border border-[#d8d4ca] bg-white h-11 px-6 text-sm font-medium text-[#1f1f1f] shadow-2xs hover:bg-[#f8f6f1] transition"
        >
          <ArrowLeft className="h-4 w-4" /> {t.back}
        </button>
        <div className="flex items-center gap-3">
          <button
            onClick={onSkip}
            className="inline-flex items-center gap-2 rounded-full px-4 h-11 text-sm font-medium text-[#57534e] hover:text-[#1f1f1f] transition"
          >
            <SkipForward className="h-4 w-4" /> {t.skip}
          </button>
          <button
            onClick={onNext}
            className="inline-flex items-center gap-2 rounded-full bg-[#c93900] h-11 px-8 text-sm font-semibold text-white shadow-sm hover:bg-[#ad3100]"
          >
            {t.next} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
