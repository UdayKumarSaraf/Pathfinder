import React from 'react';

export interface BrandLogoProps {
  layout?: 'horizontal' | 'icon-only' | 'wordmark-only';
  size?: 'sm' | 'md' | 'lg';
  collapseBelow360?: boolean;
  href?: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  className?: string;
  ariaLabel?: string;
}

const ICON_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-7 h-7',
  md: 'w-[34px] h-[34px]',
  lg: 'w-12 h-12',
};

const WORDMARK_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-[14px] min-[420px]:h-[18px] w-auto',
  md: 'h-[22px] w-auto',
  lg: 'h-[26px] w-auto',
};

const GAP_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'gap-1.5 min-[420px]:gap-2',
  md: 'gap-2.5',
  lg: 'gap-3',
};

const DISPLAY_UTILITY_RE = /(?:^|\s)(?:[a-z0-9\[\]-]+:)?(?:hidden|block|inline-block|flex|inline-flex|grid)\b/;

export function BrandLogo({
  layout = 'horizontal',
  size = 'md',
  collapseBelow360 = false,
  href,
  onClick,
  className = '',
  ariaLabel = 'PathFinder Studio',
}: BrandLogoProps) {
  const showIcon = layout !== 'wordmark-only';
  const showWordmark = layout !== 'icon-only';

  const iconSizing =
    collapseBelow360 && size === 'sm' && layout === 'horizontal'
      ? 'w-8 h-8 min-[360px]:w-7 min-[360px]:h-7'
      : ICON_SIZE_CLASSES[size];

  const wordmarkVisibility =
    collapseBelow360 && layout === 'horizontal'
      ? 'hidden min-[360px]:inline-flex'
      : 'inline-flex';

  const iconClasses = `${iconSizing} rounded-xl aspect-square shrink-0 object-contain select-none ring-1 ring-black/[0.04] dark:ring-white/[0.09] shadow-[0_3px_10px_-2px_rgba(15,23,42,0.14),0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_14px_-2px_rgba(0,0,0,0.5)]`;
  const wordmarkClasses = `${WORDMARK_SIZE_CLASSES[size]} shrink-0 object-contain select-none translate-y-[0.5px]`;

  const content = (
    <>
      {showIcon && (
        <span className="inline-flex shrink-0 items-center justify-center">
          <img
            src="/assets/branding/pf-icon.png"
            alt="PathFinder Studio"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`${iconClasses} block dark:hidden`}
          />
          <img
            src="/assets/branding/pf-icon-dark.png"
            alt="PathFinder Studio"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`${iconClasses} hidden dark:block`}
          />
        </span>
      )}

      {showWordmark && (
        <span className={`${wordmarkVisibility} shrink-0 items-center`}>
          <img
            src="/assets/branding/pf-wordmark-light.png"
            alt="PathFinder Studio"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`${wordmarkClasses} block dark:hidden`}
          />
          <img
            src="/assets/branding/pf-wordmark-dark.png"
            alt="PathFinder Studio"
            loading="eager"
            decoding="sync"
            draggable={false}
            className={`${wordmarkClasses} hidden dark:block`}
          />
        </span>
      )}
    </>
  );

  const displayClass = DISPLAY_UTILITY_RE.test(className) ? '' : 'inline-flex';
  const containerClasses = `${displayClass} items-center ${
    showIcon && showWordmark ? GAP_CLASSES[size] : ''
  } min-w-0 shrink-0 select-none ${className}`.trim();

  if (href) {
    return (
      <a
        href={href}
        onClick={onClick}
        aria-label={ariaLabel}
        className={`${containerClasses} rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60`}
      >
        {content}
      </a>
    );
  }

  return <span className={containerClasses}>{content}</span>;
}
