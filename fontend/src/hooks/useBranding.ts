import { useEffect, useState } from 'react';

export interface SystemBranding {
  companyName: string;
  appTitle: string;
  qrLabelHeader: string;
  companySubtitle: string;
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

async function fetchBrandingOnce(): Promise<SystemBranding> {
  if (cachedBranding) return cachedBranding;
  if (!inflightPromise) {
    inflightPromise = fetch('/api/system/branding')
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
          return cachedBranding!;
        }
        return DEFAULT_BRANDING;
      })
      .catch(() => DEFAULT_BRANDING);
  }
  return inflightPromise;
}

export function useBranding(): SystemBranding {
  const [branding, setBranding] = useState<SystemBranding>(cachedBranding || DEFAULT_BRANDING);

  useEffect(() => {
    let mounted = true;
    fetchBrandingOnce().then((b) => {
      if (mounted) setBranding(b);
    });
    return () => {
      mounted = false;
    };
  }, []);

  return branding;
}
