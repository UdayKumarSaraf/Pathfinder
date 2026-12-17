import React from 'react';

export interface AppLayoutProps {
  variant?: 'workspace' | 'public';
  sidebar?: React.ReactNode;
  header?: React.ReactNode;
  topBanner?: React.ReactNode;
  footer?: React.ReactNode;
  overlays?: React.ReactNode;
  mainContainerProps?: React.HTMLAttributes<HTMLDivElement>;
  children: React.ReactNode;
}

/**
 * Unified, device-adaptive layout shell for all public and authenticated routes.
 * - Enforces min-h-[100dvh], w-full, overflow-x-hidden, and safe-area edge insets.
 * - Centers desktop workspace & public frames inside max-w-[1440px] mx-auto.
 */
export function AppLayout({
  variant = 'workspace',
  sidebar,
  header,
  topBanner,
  footer,
  overlays,
  mainContainerProps,
  children,
}: AppLayoutProps) {
  if (variant === 'public') {
    return (
      <div className="app-shell min-h-[100dvh] w-full flex flex-col overflow-x-hidden bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 pt-safe pb-safe pl-safe pr-safe">
        {header}
        <div className="max-w-[1440px] w-full mx-auto flex-1 flex flex-col min-w-0">
          {children}
        </div>
        {footer}
        {overlays}
      </div>
    );
  }

  return (
    <div className="app-shell min-h-[100dvh] w-full flex flex-col overflow-x-hidden bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 pt-safe pb-safe pl-safe pr-safe">
      <div className="max-w-[1440px] w-full mx-auto flex-1 flex min-w-0">
        {sidebar}
        <div
          {...mainContainerProps}
          className={`flex-1 flex flex-col min-w-0 ${mainContainerProps?.className ?? ''}`}
        >
          {header}
          {topBanner}
          {children}
          {footer}
        </div>
      </div>
      {overlays}
    </div>
  );
}
