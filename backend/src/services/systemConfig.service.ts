import prisma from '../config/prisma';

export interface RuntimeSystemConfig {
  deploymentMode: 'lan' | 'vps';
  hasCustomPublicUrl: boolean;
  publicUrl: string;
  protocol: 'http' | 'https';
  serverHost: string;
  webPort: string;
  apiPort: string;
  companyName: string;
  appTitle: string;
  qrLabelHeader: string;
  companySubtitle: string;
  agentSecretKey: string;
  mailHost: string;
  mailPort: number;
  mailUser: string;
  mailPass: string;
}

const DEFAULT_AGENT_SECRET = '@Towa2026!#Secure_Agent_998811_AbCdEf';
const CACHE_TTL_MS = 30_000;

let cachedConfig: RuntimeSystemConfig | null = null;
let cacheLoadedAt = 0;

export const parseServerAddress = (
  rawInput: string,
  fallbackPort = '90'
): { publicUrl: string; protocol: 'http' | 'https'; host: string; port: string } => {
  const trimmed = (rawInput || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return {
      publicUrl: `http://localhost:${fallbackPort}`,
      protocol: 'http',
      host: 'localhost',
      port: fallbackPort,
    };
  }

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    // Nếu là tên miền thuần không có cổng (không phải IP) và không ghi http -> mặc định http (an toàn LAN/IP),
    // người dùng ghi https://domain.com sẽ giữ nguyên https
    normalized = `http://${normalized}`;
  }

  try {
    const u = new URL(normalized);
    const protocol: 'http' | 'https' = u.protocol === 'https:' ? 'https' : 'http';
    const host = u.hostname;
    const explicitPort = u.port;
    const port = explicitPort || (protocol === 'https' ? '443' : trimmed.includes(':') && !trimmed.startsWith('http') ? fallbackPort : u.port || (protocol === 'http' && !/^https?:\/\//i.test(trimmed) ? fallbackPort : '80'));
    const isDefaultPort =
      (protocol === 'https' && port === '443') || (protocol === 'http' && port === '80');
    const publicUrl = isDefaultPort ? `${protocol}://${host}` : `${protocol}://${host}:${port}`;
    return { publicUrl, protocol, host, port };
  } catch {
    return {
      publicUrl: `http://${trimmed}:${fallbackPort}`,
      protocol: 'http',
      host: trimmed,
      port: fallbackPort,
    };
  }
};

const getEnvDefaults = (): RuntimeSystemConfig => {
  const companyName = (process.env.COMPANY_NAME || 'TOWA').trim();
  const webPortEnv = (process.env.WEB_PORT || '90').trim();
  const apiPortEnv = (process.env.API_PORT || process.env.PORT || '3000').trim();
  const serverIpEnv = (process.env.SERVER_IP || '').trim();
  const frontendUrlEnv = (process.env.FRONTEND_URL || '').trim();

  const initialAddr =
    serverIpEnv && serverIpEnv !== 'auto'
      ? `http://${serverIpEnv}:${webPortEnv}`
      : frontendUrlEnv && !/localhost|127\.0\.0\.1/i.test(frontendUrlEnv)
        ? frontendUrlEnv
        : `http://localhost:${webPortEnv}`;

  const parsed = parseServerAddress(initialAddr, webPortEnv);
  const isVpsDefault = parsed.protocol === 'https' || process.env.DEPLOYMENT_MODE === 'vps';

  return {
    deploymentMode: isVpsDefault ? 'vps' : 'lan',
    hasCustomPublicUrl: false,
    publicUrl: parsed.publicUrl,
    protocol: parsed.protocol,
    serverHost: serverIpEnv && serverIpEnv !== 'auto' ? serverIpEnv : parsed.host,
    webPort: parsed.port || webPortEnv,
    apiPort: apiPortEnv,
    companyName,
    appTitle: (process.env.APP_TITLE || `${companyName} ERP`).trim(),
    qrLabelHeader: (process.env.QR_LABEL_HEADER || `${companyName} IT ASSET`).trim(),
    companySubtitle: (
      process.env.COMPANY_SUBTITLE || 'Hệ thống Quản trị Doanh nghiệp & Tài sản IT'
    ).trim(),
    agentSecretKey: (
      process.env.AGENT_SECRET_KEY ||
      process.env.AGENT_API_KEY ||
      DEFAULT_AGENT_SECRET
    ).trim(),
    mailHost: (process.env.MAIL_HOST || '').trim(),
    mailPort: Number(process.env.MAIL_PORT || 587) || 587,
    mailUser: (process.env.MAIL_USER || '').trim(),
    mailPass: (process.env.MAIL_PASS || '').trim(),
  };
};

export const invalidateSystemConfigCache = () => {
  cachedConfig = null;
  cacheLoadedAt = 0;
};

export const getSystemConfig = async (forceRefresh = false): Promise<RuntimeSystemConfig> => {
  const now = Date.now();
  if (!forceRefresh && cachedConfig && now - cacheLoadedAt < CACHE_TTL_MS) {
    return cachedConfig;
  }

  const base = getEnvDefaults();
  try {
    const rows = await prisma.systemSetting.findMany();
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const val = (k: string, fallback: string) => {
      const v = map.get(k);
      return v !== undefined && v !== '' ? v : fallback;
    };

    const deploymentMode: 'lan' | 'vps' =
      map.get('deploymentMode') === 'vps'
        ? 'vps'
        : map.get('deploymentMode') === 'lan'
          ? 'lan'
          : base.deploymentMode;

    const rawPublicUrl = (map.get('publicUrl') || '').trim();
    const hasCustomPublicUrl = Boolean(rawPublicUrl);
    const parsed = rawPublicUrl
      ? parseServerAddress(rawPublicUrl, val('webPort', base.webPort))
      : {
          publicUrl: base.publicUrl,
          protocol: base.protocol,
          host: val('serverHost', base.serverHost),
          port: val('webPort', base.webPort),
        };

    const companyName = val('companyName', base.companyName);

    cachedConfig = {
      deploymentMode,
      hasCustomPublicUrl,
      publicUrl: parsed.publicUrl,
      protocol: parsed.protocol,
      serverHost: parsed.host,
      webPort: parsed.port,
      apiPort: map.has('apiPort') ? String(map.get('apiPort') ?? '').trim() : base.apiPort,
      companyName,
      appTitle: val('appTitle', map.has('companyName') ? `${companyName} ERP` : base.appTitle),
      qrLabelHeader: val(
        'qrLabelHeader',
        map.has('companyName') ? `${companyName} IT ASSET` : base.qrLabelHeader
      ),
      companySubtitle: val('companySubtitle', base.companySubtitle),
      agentSecretKey: val('agentSecretKey', base.agentSecretKey),
      mailHost: map.has('mailHost') ? String(map.get('mailHost') ?? '').trim() : base.mailHost,
      mailPort: Number(map.get('mailPort') || base.mailPort) || 587,
      mailUser: map.has('mailUser') ? String(map.get('mailUser') ?? '').trim() : base.mailUser,
      mailPass: map.has('mailPass') ? String(map.get('mailPass') ?? '').trim() : base.mailPass,
    };
    cacheLoadedAt = now;
    return cachedConfig;
  } catch {
    // Nếu bảng system_settings chưa kịp tạo lúc mới khởi động, fallback mượt về .env
    return base;
  }
};

export interface UpdateSystemConfigInput {
  deploymentMode?: 'lan' | 'vps';
  publicUrl?: string;
  apiPort?: string;
  companyName?: string;
  appTitle?: string;
  qrLabelHeader?: string;
  companySubtitle?: string;
  agentSecretKey?: string;
  mailHost?: string;
  mailPort?: number;
  mailUser?: string;
  mailPass?: string;
  clearMailPass?: boolean;
}

export const saveSystemConfig = async (input: UpdateSystemConfigInput): Promise<RuntimeSystemConfig> => {
  const entries: Array<[string, string]> = [];

  if (input.deploymentMode === 'lan' || input.deploymentMode === 'vps') {
    entries.push(['deploymentMode', input.deploymentMode]);
  }

  if (typeof input.publicUrl === 'string' && input.publicUrl.trim()) {
    const parsed = parseServerAddress(input.publicUrl.trim(), '90');
    entries.push(['publicUrl', parsed.publicUrl]);
    entries.push(['serverHost', parsed.host]);
    entries.push(['webPort', parsed.port]);
    entries.push(['protocol', parsed.protocol]);
  }

  if (typeof input.apiPort === 'string') {
    entries.push(['apiPort', input.apiPort.trim()]);
  }
  if (typeof input.companyName === 'string' && input.companyName.trim()) {
    entries.push(['companyName', input.companyName.trim()]);
  }
  if (typeof input.appTitle === 'string' && input.appTitle.trim()) {
    entries.push(['appTitle', input.appTitle.trim()]);
  }
  if (typeof input.qrLabelHeader === 'string' && input.qrLabelHeader.trim()) {
    entries.push(['qrLabelHeader', input.qrLabelHeader.trim()]);
  }
  if (typeof input.companySubtitle === 'string' && input.companySubtitle.trim()) {
    entries.push(['companySubtitle', input.companySubtitle.trim()]);
  }
  if (typeof input.agentSecretKey === 'string' && input.agentSecretKey.trim()) {
    entries.push(['agentSecretKey', input.agentSecretKey.trim()]);
  }
  if (typeof input.mailHost === 'string') {
    entries.push(['mailHost', input.mailHost.trim()]);
  }
  if (input.mailPort !== undefined && Number(input.mailPort) > 0) {
    entries.push(['mailPort', String(Number(input.mailPort))]);
  }
  if (typeof input.mailUser === 'string') {
    entries.push(['mailUser', input.mailUser.trim()]);
  }
  if (input.clearMailPass) {
    entries.push(['mailPass', '']);
  } else if (typeof input.mailPass === 'string' && input.mailPass.trim()) {
    entries.push(['mailPass', input.mailPass.replace(/\s+/g, '')]);
  }

  for (const [key, value] of entries) {
    await prisma.systemSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }

  invalidateSystemConfigCache();
  return await getSystemConfig(true);
};
