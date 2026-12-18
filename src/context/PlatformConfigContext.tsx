import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  EffectiveUserEntitlement,
  FeatureControl,
  FeatureKey,
  PlatformConfig,
} from '../types/platform';
import { fetchPublicPlatformConfig } from '../services/platformClient';
import { useAuth } from './AuthContext';

export interface FeatureAccessResult {
  allowed: boolean;
  reason?: 'disabled' | 'paid-required' | 'invite-only' | 'suspended';
  feature?: FeatureControl;
}

interface PlatformConfigContextValue {
  config: PlatformConfig | null;
  entitlement: EffectiveUserEntitlement | null;
  loading: boolean;
  realtimeConnected: boolean;
  lastSyncedAt: string | null;
  pricingModalOpen: boolean;
  setPricingModalOpen: (open: boolean) => void;
  ticketUpdateSeq: number;
  refreshConfig: () => Promise<void>;
  checkFeatureAccess: (key: FeatureKey) => FeatureAccessResult;
}

const CACHE_KEY = 'pathfinder_platform_config_cache_v1';

const PlatformConfigContext = createContext<PlatformConfigContextValue | null>(null);

export function PlatformConfigProvider({ children }: { children: React.ReactNode }) {
  const { userEmail, isAppOwner } = useAuth();
  const [config, setConfig] = useState<PlatformConfig | null>(() => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? (JSON.parse(raw) as PlatformConfig) : null;
    } catch {
      return null;
    }
  });
  const [entitlement, setEntitlement] = useState<EffectiveUserEntitlement | null>(null);
  const [loading, setLoading] = useState(true);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [ticketUpdateSeq, setTicketUpdateSeq] = useState(0);

  const emailRef = useRef(userEmail);
  emailRef.current = userEmail;

  const refreshConfig = useCallback(async () => {
    try {
      const data = await fetchPublicPlatformConfig(emailRef.current || undefined);
      setConfig(data.config);
      setEntitlement(data.entitlement);
      setLastSyncedAt(new Date().toISOString());
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data.config));
      } catch {
        // Ignore storage quota issues
      }
    } catch {
      // Keep cached config if offline
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch initial config and re-fetch whenever authenticated email changes
  useEffect(() => {
    refreshConfig();
  }, [userEmail, refreshConfig]);

  // Real-time Server-Sent Events (SSE) subscription for live Admin Portal changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      try {
        source = new EventSource('/api/platform/config/stream');
        source.addEventListener('connected', () => {
          setRealtimeConnected(true);
        });
        source.addEventListener('config_updated', () => {
          refreshConfig();
        });
        source.addEventListener('ticket_updated', () => {
          setTicketUpdateSeq((n) => n + 1);
        });
        source.onerror = () => {
          setRealtimeConnected(false);
          source?.close();
          if (!closed) {
            reconnectTimer = window.setTimeout(connect, 5000);
          }
        };
      } catch {
        setRealtimeConnected(false);
      }
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [refreshConfig]);

  const checkFeatureAccess = useCallback(
    (key: FeatureKey): FeatureAccessResult => {
      if (!config) return { allowed: true };
      const feature = config.features[key];

      // Admin / App Owner has unconditional access to every feature across the entire app
      if (isAppOwner) {
        return { allowed: true, feature };
      }

      if (!feature) return { allowed: true };

      if (entitlement?.status === 'suspended') {
        return { allowed: false, reason: 'suspended', feature };
      }

      const freeEnabled =
        typeof feature.enabledFree === 'boolean'
          ? feature.enabledFree
          : feature.enabled && feature.tier === 'free';
      const paidEnabled =
        typeof feature.enabledPaid === 'boolean' ? feature.enabledPaid : feature.enabled;

      if (!freeEnabled && !paidEnabled) {
        return { allowed: false, reason: 'disabled', feature };
      }

      const userTier = entitlement?.tier || 'free';
      if (userTier === 'pro' || userTier === 'enterprise') {
        if (paidEnabled) {
          return { allowed: true, feature };
        }
        return { allowed: false, reason: 'disabled', feature };
      }

      // Paid-exclusive modules stay gated for Free users unless Admin explicitly enables Free access
      if ((key === 'well-kept-secrets' || key === 'project-docs') && !freeEnabled) {
        return { allowed: false, reason: 'paid-required', feature };
      }

      // Free tier user
      if (config.launchMode === 'free-beta') {
        return { allowed: freeEnabled || paidEnabled, feature };
      }

      if (freeEnabled) {
        return { allowed: true, feature };
      }

      if (config.launchMode === 'invite-only') {
        return { allowed: false, reason: 'invite-only', feature };
      }

      // Freemium mode: disabled on Free but enabled on Paid => prompt Pro upgrade
      return { allowed: false, reason: 'paid-required', feature };
    },
    [config, entitlement, isAppOwner]
  );

  return (
    <PlatformConfigContext.Provider
      value={{
        config,
        entitlement,
        loading,
        realtimeConnected,
        lastSyncedAt,
        pricingModalOpen,
        setPricingModalOpen,
        ticketUpdateSeq,
        refreshConfig,
        checkFeatureAccess,
      }}
    >
      {children}
    </PlatformConfigContext.Provider>
  );
}

export function usePlatformConfig(): PlatformConfigContextValue {
  const ctx = useContext(PlatformConfigContext);
  if (!ctx) {
    throw new Error('usePlatformConfig must be used inside PlatformConfigProvider');
  }
  return ctx;
}
