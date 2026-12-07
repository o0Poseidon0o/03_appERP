import { useEffect, useState } from 'react';

export interface SystemBranding {
  companyName: string;
  appTitle: string;
  qrLabelHeader: string;
  companySubtitle: string;
  publicUrl?: string;
  deploymentMode?: 'lan' | 'vps';
  webPort?: string;
  apiPort?: string;
}

const DEFAULT_BRANDING: SystemBranding = {
  companyName: 'TOWA',
  appTitle: 'TOWA ERP',
  qrLabelHeader: 'TOWA IT ASSET',
  companySubtitle: 'Hệ thống Quản trị Doanh nghiệp & Tài sản IT',
};

let cachedBranding: SystemBranding | null = null;
let inflightPromise: Promise<SystemBranding> | null = null;
const listeners = new Set<(b: SystemBranding) => void>();

async function fetchBrandingOnce(force = false): Promise<SystemBranding> {
  if (!force && cachedBranding) return cachedBranding;
  if (force || !inflightPromise) {
    inflightPromise = fetch('/api/system/branding', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data?.companyName) {
          cachedBranding = {
            ...DEFAULT_BRANDING,
            ...json.data,
          };
          if (cachedBranding?.appTitle) {
            document.title = cachedBranding.appTitle;
          }
          listeners.forEach((fn) => fn(cachedBranding!));
          return cachedBranding!;
        }
        return DEFAULT_BRANDING;
      })
      .catch(() => DEFAULT_BRANDING)
      .finally(() => {
        inflightPromise = null;
      });
  }
  return inflightPromise;
}

export function refreshBranding(): Promise<SystemBranding> {
  cachedBranding = null;
  return fetchBrandingOnce(true);
}

export function useBranding(): SystemBranding {
  const [branding, setBranding] = useState<SystemBranding>(cachedBranding || DEFAULT_BRANDING);

  useEffect(() => {
    let mounted = true;
    const onUpdate = (b: SystemBranding) => {
      if (mounted) setBranding(b);
    };
    listeners.add(onUpdate);
    fetchBrandingOnce().then((b) => {
      if (mounted) setBranding(b);
    });
    return () => {
      mounted = false;
      listeners.delete(onUpdate);
    };
  }, []);

  return branding;
}
