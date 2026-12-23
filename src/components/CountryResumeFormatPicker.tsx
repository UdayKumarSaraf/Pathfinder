import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  CheckCircle2,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import {
  COUNTRY_REGIONS,
  COUNTRY_RESUME_FORMATS,
  COUNTRY_RESUME_PROFILES,
  CountryResumeFormat,
  CountryResumeProfile,
  getFormatsForCountry,
  PHOTO_NORM_LABELS,
} from '../data/countryResumeFormats';

interface CountryResumeFormatPickerProps {
  selectedCountryCode: string;
  selectedFormatId: string;
  onSelectCountry: (country: CountryResumeProfile) => void;
  onSelectFormat: (format: CountryResumeFormat) => void;
}

export function CountryResumeFormatPicker({
  selectedCountryCode,
  selectedFormatId,
  onSelectCountry,
  onSelectFormat,
}: CountryResumeFormatPickerProps) {
  const [showGuide, setShowGuide] = useState(false);
  const [formatTab, setFormatTab] = useState<'recommended' | 'all'>('recommended');

  const activeCountry = useMemo(
    () =>
      COUNTRY_RESUME_PROFILES.find((c) => c.code === selectedCountryCode) ||
      COUNTRY_RESUME_PROFILES[0],
    [selectedCountryCode]
  );

  const { recommended, others } = useMemo(
    () => getFormatsForCountry(activeCountry.code),
    [activeCountry.code]
  );

  const visibleFormats = formatTab === 'recommended' ? recommended : [...recommended, ...others];

  const groupedCountries = useMemo(
    () =>
      COUNTRY_REGIONS.map((region) => ({
        region,
        countries: COUNTRY_RESUME_PROFILES.filter((c) => c.region === region),
      })).filter((g) => g.countries.length > 0),
    []
  );

  return (
    <div className="space-y-4">
      {/* Target Location / Country Selector */}
      <div className="space-y-2">
        <label
          htmlFor="builder-target-country"
          className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          <Globe className="w-3.5 h-3.5 accent-text shrink-0" />
          Target Location / Country Applying For
        </label>
        <select
          id="builder-target-country"
          value={activeCountry.code}
          onChange={(e) => {
            const next = COUNTRY_RESUME_PROFILES.find((c) => c.code === e.target.value);
            if (next) {
              onSelectCountry(next);
            }
          }}
          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
        >
          {groupedCountries.map((group) => (
            <optgroup key={group.region} label={group.region}>
              {group.countries.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name} — {country.documentTerm} ({country.paperSize})
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        {/* Compact Unboxed Country Summary + Guide Toggle */}
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {activeCountry.documentTerm}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeCountry.recommendedLength}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCountry.paperSize}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                activeCountry.photoNorm === 'never'
                  ? 'text-slate-700 dark:text-slate-300 font-medium'
                  : activeCountry.photoNorm === 'required' || activeCountry.photoNorm === 'traditional'
                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                    : ''
              }
            >
              {PHOTO_NORM_LABELS[activeCountry.photoNorm]}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            aria-expanded={showGuide}
            className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text hover:underline whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3 h-3" />
            {showGuide ? 'Hide Guide' : 'View Rules & Sources'}
            {showGuide ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Expandable Country Hiring Standards Guide */}
        {showGuide && (
          <div className="mt-2 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-[11px] text-slate-700 dark:text-slate-300">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Personal Data &amp; Privacy
                </div>
                <p className="text-slate-600 dark:text-slate-400 break-words leading-relaxed">
                  {activeCountry.personalDataRule}
                </p>
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Language, Spelling &amp; Dates
                </div>
                <p className="text-slate-600 dark:text-slate-400 break-words leading-relaxed">
                  {activeCountry.languageAndSpelling} · Dates: {activeCountry.dateFormat}
                </p>
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">Photo Guidance</div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeCountry.photoNote}
              </p>
            </div>

            <div className="space-y-1">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Recommended Section Order
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeCountry.sectionOrder.join('  →  ')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Best Practices
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activeCountry.doRules.map((rule, idx) => (
                    <li key={idx} className="break-words">
                      • {rule}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="min-w-0 space-y-1">
                <div className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Avoid
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                  {activeCountry.avoidRules.map((rule, idx) => (
                    <li key={idx} className="break-words">
                      • {rule}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100">ATS Screening Note</div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeCountry.atsTips}
              </p>
            </div>

            {activeCountry.sources.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Official Sources:
                </span>
                {activeCountry.sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 accent-text hover:underline whitespace-nowrap"
                  >
                    {src.label}
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Country-Wise & Institutional Resume Format Selector */}
      <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Country-Wise &amp; Institutional Resume Format
          </div>
          <div
            role="tablist"
            aria-label="Filter resume formats"
            className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={formatTab === 'recommended'}
              onClick={() => setFormatTab('recommended')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                formatTab === 'recommended'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Recommended ({recommended.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={formatTab === 'all'}
              onClick={() => setFormatTab('all')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                formatTab === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              All Formats ({COUNTRY_RESUME_FORMATS.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 max-h-72 overflow-y-auto pr-0.5">
          {visibleFormats.map((fmt) => {
            const isSelected = selectedFormatId === fmt.id;
            const isDefaultForCountry = activeCountry.defaultFormatId === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onSelectFormat(fmt)}
                className={`w-full p-2.5 rounded-lg border text-left transition-colors min-w-0 ${
                  isSelected
                    ? 'accent-solid-border accent-soft-bg'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 break-words">
                      {fmt.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                      {fmt.institution}
                      <span aria-hidden="true"> · </span>
                      {fmt.paperSize}
                      <span aria-hidden="true"> · </span>
                      {fmt.fontStyle === 'serif' ? 'Serif' : 'Sans-serif'}
                      {isDefaultForCountry && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-semibold accent-text">
                            Best for {activeCountry.name.split(' ')[0]}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${
                      isSelected
                        ? 'accent-bg border-transparent'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-snug break-words">
                  {fmt.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
