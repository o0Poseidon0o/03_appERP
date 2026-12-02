import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card,
  Tag,
  Spin,
  Input,
  Table,
  Button,
  Empty,
  Badge,
  Divider,
} from 'antd';
import {
  DesktopOutlined,
  WindowsOutlined,
  UserOutlined,
  GlobalOutlined,
  AppstoreOutlined,
  SafetyCertificateOutlined,
  ToolOutlined,
  SearchOutlined,
  ArrowLeftOutlined,
  HddOutlined,
  FundProjectionScreenOutlined,
  CheckCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../contexts/LanguageContext';
import { useBranding } from '../../hooks/useBranding';
import LanguageSwitcher from '../../components/LanguageSwitcher';
import ThemeToggle from '../../components/ThemeToggle';

const JEDEC_RAM_BRAND_MAP: Record<string, string> = {
  '04CD': 'G.Skill',
  'CD04': 'G.Skill',
  '0198': 'Kingston',
  '9801': 'Kingston',
  '7F98': 'Kingston',
  '80AD': 'SK Hynix',
  'AD80': 'SK Hynix',
  '00AD': 'SK Hynix',
  '80CE': 'Samsung',
  'CE80': 'Samsung',
  '00CE': 'Samsung',
  '802C': 'Micron',
  '2C80': 'Micron',
  '002C': 'Micron',
  '859B': 'Crucial',
  '9B85': 'Crucial',
  '059B': 'Crucial',
  '029E': 'Corsair',
  '9E02': 'Corsair',
  '04CB': 'ADATA',
  'CB04': 'ADATA',
  '04EF': 'TeamGroup',
  '014F': 'Transcend',
  '02FE': 'Elpida',
  '830B': 'Nanya',
  '075D': 'Lexar',
  '86F1': 'Lexar',
  '017A': 'Apacer',
  '0420': 'Patriot',
  '8502': 'Patriot',
  '0443': 'GeIL',
  '8313': 'Silicon Power',
  '0B92': 'Kingbank',
};

const inferDdrFromStickOrCpu = (stick?: any, cpuStr?: string): string => {
  if (stick?.Type && /DDR\d/i.test(stick.Type)) return stick.Type.toUpperCase();
  const spdStr = String(stick?.Speed || '');
  const ddrMatch = spdStr.match(/L?PDDR\d|DDR\d/i);
  if (ddrMatch) return ddrMatch[0].toUpperCase();
  const mhzMatch = spdStr.match(/(\d{3,4})/);
  if (mhzMatch) {
    const mhz = parseInt(mhzMatch[1], 10);
    if (mhz >= 3800) return 'DDR5';
    if (mhz >= 1867) return 'DDR4';
    if (mhz >= 800) return 'DDR3';
    if (mhz >= 400) return /i[357]-/i.test(cpuStr || '') ? 'DDR3' : 'DDR2';
  }
  const cpu = String(cpuStr || '');
  if (/i[3579]-1[234]\d{2}|Core Ultra|Ryzen [3579] [789]\d{3}/i.test(cpu)) return 'DDR4/DDR5';
  if (/i[3579]-(6|7|8|9|10|11)\d{2}|Ryzen [3579] [12345]\d{3}|Pentium.*G[456]\d{3}|Celeron.*G[3456]\d{3}/i.test(cpu)) return 'DDR4';
  if (/i[357]-[2345]\d{2}|i[357]-\d{3}\b|Pentium.*G[6823]\d{2}|Celeron.*G1\d{2}/i.test(cpu)) return 'DDR3';
  if (/Core\(TM\)2|Pentium\(R\) Dual/i.test(cpu)) return 'DDR2';
  return '';
};

const formatRamManufacturer = (rawMfg?: string): string => {
  const m = String(rawMfg || '').trim();
  if (!m) return 'System RAM';
  const upper4 = m.toUpperCase().slice(0, 4);
  if (JEDEC_RAM_BRAND_MAP[upper4]) return JEDEC_RAM_BRAND_MAP[upper4];
  return m;
};

const AssetQrPublicPage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { tr, tDb, dateLocale } = useLanguage();
  const branding = useBranding();
  const [asset, setAsset] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [swSearch, setSwSearch] = useState('');

  useEffect(() => {
    const fetchQrAsset = async () => {
      if (!code) return;
      setLoading(true);
      try {
        const res = await axiosClient.get(
          `/assets/public-qr/${encodeURIComponent(code)}`
        );
        setAsset(res.data?.data || null);
        setErrorMsg(null);
      } catch (err: any) {
        setErrorMsg(
          err.response?.data?.message ||
            `Không tìm thấy thông tin thiết bị với mã "${code}"`
        );
      } finally {
        setLoading(false);
      }
    };
    fetchQrAsset();
  }, [code]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <Spin size="large" />
        <span className="mt-3 text-slate-600 text-sm">
          {tr('Đang tải hồ sơ thiết bị & phần mềm...', 'Loading device & software profile...', '機器・ソフトウェア情報を読み込み中...')}
        </span>
      </div>
    );
  }

  if (errorMsg || !asset) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <Card className="max-w-md w-full text-center rounded-2xl shadow">
          <Empty description={errorMsg || tr('Không tìm thấy thiết bị', 'Device not found', '機器が見つかりません')} />
          <Button
            type="primary"
            className="mt-4"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/itam')}
          >
            {tr('Về trang Quản lý Thiết bị', 'Back to IT Assets', 'IT資産一覧へ戻る')}
          </Button>
        </Card>
      </div>
    );
  }

  const specs = asset.customSpecs || {};
  const osLic = specs.osLicense;
  const officeLic = specs.officeLicense;
  const scannedSwLicenses: any[] = Array.isArray(specs.softwareLicenses)
    ? specs.softwareLicenses
    : [];
  const parsedRamGB = parseInt(String(specs.ram || '0'), 10) || 0;
  const isLowRam = parsedRamGB > 0 && parsedRamGB <= 4;
  const hwHealth = specs.hardwareHealth || {
    overallStatus: asset.status === 'BROKEN' ? 'CRITICAL' : isLowRam ? 'WARNING' : 'GOOD',
    overallText:
      asset.status === 'BROKEN'
        ? tr('Thiết bị đang báo hỏng', 'Device reported broken', '故障報告中')
        : isLowRam
        ? tr('RAM thấp (<= 4GB - Khuyên nâng cấp)', 'Low RAM (<= 4GB - Upgrade advised)', '低RAM（4GB以下・増設推奨）')
        : tr('Phần cứng hoạt động Tốt', 'Hardware Healthy', 'ハードウェア正常'),
    cpu: specs.cpu ? { status: 'GOOD', statusText: tr('Hoạt động ổn định', 'Stable', '安定稼働') } : null,
    ram: specs.ram
      ? {
          status: isLowRam ? 'WARNING' : 'GOOD',
          statusText: isLowRam ? tr('RAM thấp', 'Low RAM', '低RAM') : tr('Tốt', 'Good', '正常'),
        }
      : null,
    diskStatus: 'GOOD',
    diskText: '✓ S.M.A.R.T OK',
    logicalVolumes: [],
    alerts: isLowRam ? [tr(`Máy chỉ có ${specs.ram} RAM, khuyên nâng cấp lên >= 8GB`, `Only ${specs.ram} RAM installed, upgrade to >= 8GB advised`, `RAM容量が${specs.ram}のみです（8GB以上推奨）`)] : [],
  };
  const assignedLicenses: any[] = asset.safeLicenses || [];
  const components: any[] = asset.components || [];
  const monitors = components.filter((c) => c.type === 'MONITOR');
  const disks = components.filter((c) => c.type === 'HARD_DISK');
  const peripherals = components.filter((c) =>
    ['MOUSE', 'KEYBOARD', 'PERIPHERAL'].includes(c.type)
  );
  const softwares: any[] = (asset.softwares || []).filter(
    (s: any) =>
      !swSearch.trim() ||
      s.name?.toLowerCase().includes(swSearch.toLowerCase()) ||
      s.publisher?.toLowerCase().includes(swSearch.toLowerCase())
  );

  const statusTextMap: Record<string, string> = {
    NEW: tr('Mới', 'New', '新規'),
    IN_USE: tr('Đang sử dụng', 'In Use', '使用中'),
    BROKEN: tr('Đang hỏng', 'Broken', '故障中'),
    REPAIR: tr('Đang sửa chữa', 'Under Repair', '修理中'),
    DISPOSED: tr('Đã thanh lý', 'Disposed', '廃棄済'),
  };

  return (
    <div className="min-h-screen bg-slate-100 py-3 px-2 sm:px-4 md:py-6">
      <div className="max-w-3xl mx-auto space-y-3 sm:space-y-4">
        {/* HEADER BANNER */}
        <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white rounded-2xl p-4 sm:p-5 shadow-md">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="bg-white/15 p-3 rounded-xl">
                <DesktopOutlined className="text-2xl text-white" />
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-blue-200 font-semibold">
                  {tr('Hồ sơ Thiết bị CNTT', 'IT Asset Profile', 'IT機器詳細プロフィール')} ({branding.qrLabelHeader})
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold m-0 text-white font-mono">
                  {asset.name}
                </h1>
                <div className="text-xs text-blue-100 mt-0.5">
                  {asset.manufacturer || ''} {asset.modelName || ''} • SN:{' '}
                  <span className="font-mono">{asset.serialNumber || 'N/A'}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <div className="flex items-center gap-1.5">
                <LanguageSwitcher compact dark />
                <ThemeToggle compact onDarkSurface />
              </div>
              <Tag color="cyan" className="m-0 font-bold">
                {statusTextMap[asset.status] || asset.status}
              </Tag>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4 pt-3 border-t border-white/15 text-xs">
            <div>
              <div className="text-blue-200">{tr('Người sử dụng', 'Assigned User', '利用者')}:</div>
              <div className="font-semibold truncate">
                <UserOutlined className="mr-1" />
                {asset.users?.map((u: any) => u.fullName).join(', ') ||
                  asset.domainUser ||
                  tr('Chưa cấp phát', 'Unallocated', '未配布')}
              </div>
            </div>
            <div>
              <div className="text-blue-200">{tr('Vị trí / Phòng ban', 'Factory / Department', '工場・部署')}:</div>
              <div className="font-semibold truncate">
                {asset.factory?.name || '-'}{' '}
                {asset.department ? `/ ${asset.department.name}` : ''}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-blue-200">{tr('Địa chỉ IP / MAC', 'IP / MAC Address', 'IP・MACアドレス')}:</div>
              <div className="font-mono font-semibold">
                <GlobalOutlined className="mr-1" />
                {asset.ipAddress || 'N/A'}{' '}
                {asset.macAddress ? `(${asset.macAddress})` : ''}
              </div>
            </div>
          </div>
        </div>

        {/* 1. BẢN QUYỀN HOẠT ĐỘNG TRÊN MÁY (WINDOWS & PHẦN MỀM) */}
        <Card
          size="small"
          className="rounded-xl shadow-sm"
          title={
            <div className="flex items-center gap-2 text-indigo-700 font-bold">
              <SafetyCertificateOutlined />
              <span>{tr('Hệ điều hành & Bản quyền trên máy', 'Operating System & Licenses', 'OS・ライセンス状況')}</span>
            </div>
          }
        >
          <div className="space-y-2.5 text-xs sm:text-sm">
            {/* Hệ điều hành & Trạng thái kích hoạt Windows */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-lg border">
              <div className="flex items-center gap-2">
                {/ubuntu|linux|debian/i.test(asset.osName || '') ? (
                  <span className="text-lg">🐧</span>
                ) : (
                  <WindowsOutlined className="text-blue-600 text-lg" />
                )}
                <div>
                  <div className="font-bold text-slate-800">
                    {asset.osName || tr('Chưa rõ Hệ điều hành', 'Unknown OS', 'OS不明')}{' '}
                    {asset.osVersion ? `(${asset.osVersion})` : ''}
                  </div>
                  {osLic && (
                    <div className="text-xs text-gray-500">
                      {tr('Kênh', 'Channel', 'チャネル')}: <b>{osLic.channel || 'OEM/Retail'}</b>
                      {osLic.partialKey ? ` • Key: ***** - ${osLic.partialKey}` : ''}
                      {osLic.oemKey ? ` • OEM BIOS Key` : ''}
                    </div>
                  )}
                </div>
              </div>
              <div>
                {osLic?.status === 'LICENSED' ? (
                  <Tag color="success" icon={<CheckCircleOutlined />} className="m-0">
                    {tr('Windows Đã kích hoạt Bản quyền', 'Windows Licensed', 'Windowsライセンス認証済')}
                  </Tag>
                ) : osLic?.status === 'UNLICENSED' ? (
                  <Tag color="warning" icon={<WarningOutlined />} className="m-0">
                    {tr('Chưa kích hoạt / Chưa quét', 'Unlicensed / Not Scanned', '未認証・未スキャン')}
                  </Tag>
                ) : (
                  <Tag color="blue" className="m-0">
                    {tr('Hệ điều hành đang hoạt động', 'OS Active', 'OS稼働中')}
                  </Tag>
                )}
              </div>
            </div>

            {/* Bản quyền Office tự động phát hiện trên máy (nếu có) */}
            {officeLic && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-lg border">
                <div>
                  <div className="font-bold text-slate-800">
                    {tr('Bản quyền Office trên máy', 'Detected Office License', '検出されたOfficeライセンス')}: {officeLic.productName}
                  </div>
                  <div className="text-xs text-gray-500">
                    {tr('Loại', 'Channel', '種別')}: <b>{officeLic.channel}</b>
                    {officeLic.partialKey
                      ? ` • Key: ***** - ${officeLic.partialKey}`
                      : ''}
                  </div>
                </div>
                <Tag
                  color={officeLic.status === 'LICENSED' ? 'success' : 'warning'}
                  className="m-0"
                >
                  {officeLic.status === 'LICENSED'
                    ? tr('Đã kích hoạt', 'Activated', '認証済')
                    : tr('Chưa kích hoạt', 'Not Activated', '未認証')}
                </Tag>
              </div>
            )}

            {/* Các bản quyền phần mềm Agent quét được trực tiếp trên máy */}
            {scannedSwLicenses.length > 0 && (
              <div className="pt-1">
                <div className="text-xs font-semibold text-gray-500 mb-1.5">
                  {tr('Bản quyền Phần mềm phát hiện trực tiếp trên máy', 'Detected Local Software Licenses', '端末内で検出されたソフトライセンス')} ({scannedSwLicenses.length}):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {scannedSwLicenses.map((slic: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg border bg-emerald-50/40 flex justify-between items-center gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 text-xs truncate">
                          {slic.softwareName}
                        </div>
                        <div className="text-[11px] text-gray-500 font-mono">
                          {slic.channel ? `${slic.channel}` : ''}
                          {slic.partialKey ? ` • ${slic.partialKey}` : ''}
                        </div>
                      </div>
                      <Tag
                        color={slic.status === 'LICENSED' ? 'success' : 'warning'}
                        className="m-0 text-[10px]"
                      >
                        {slic.statusText ||
                          (slic.status === 'LICENSED' ? tr('Đã kích hoạt', 'Licensed', '認証済') : tr('Cảnh báo', 'Warning', '警告'))}
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Các Key Bản quyền cấp phát từ hệ thống ERP */}
            {assignedLicenses.length > 0 && (
              <div className="pt-1">
                <div className="text-xs font-semibold text-gray-500 mb-1.5">
                  {tr('Key Bản quyền được cấp phát trên hệ thống', 'ERP Assigned License Keys', 'ERP割当ライセンスキー')} ({assignedLicenses.length}):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {assignedLicenses.map((lic: any) => (
                    <div
                      key={lic.id}
                      className="p-2.5 rounded-lg border border-indigo-100 bg-indigo-50/50 flex justify-between items-center"
                    >
                      <div>
                        <div className="font-bold text-indigo-900">
                          {lic.softwareName}
                        </div>
                        <div className="text-xs text-indigo-700 font-mono">
                          Key: {lic.maskedKey} ({lic.keyType})
                        </div>
                      </div>
                      <Tag color="geekblue" className="m-0 text-[11px]">
                        {lic.expiredAt
                          ? `${tr('HSD', 'Exp', '期限')}: ${new Date(lic.expiredAt).toLocaleDateString(dateLocale)}`
                          : tr('Vĩnh viễn', 'Perpetual', '永続')}
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* 2. CẤU HÌNH & SỨC KHỎE PHẦN CỨNG */}
        <Card
          size="small"
          className="rounded-xl shadow-sm"
          title={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-blue-700 font-bold">
                <HddOutlined />
                <span>{tr('Cấu hình & Sức khỏe Phần cứng (CPU / RAM / Ổ cứng)', 'Hardware Specs & Health (CPU / RAM / Storage)', 'ハードウェア構成・健全性（CPU/RAM/ストレージ）')}</span>
              </div>
              {hwHealth && (
                <Tag
                  color={
                    hwHealth.overallStatus === 'CRITICAL'
                      ? 'error'
                      : hwHealth.overallStatus === 'WARNING'
                      ? 'warning'
                      : 'success'
                  }
                  icon={
                    hwHealth.overallStatus === 'GOOD' ? (
                      <CheckCircleOutlined />
                    ) : (
                      <WarningOutlined />
                    )
                  }
                  className="m-0 font-semibold"
                >
                  {hwHealth.overallStatus === 'CRITICAL'
                    ? tr('Lỗi phần cứng nghiêm trọng', 'Critical Hardware Issue', '重大なハードウェア異常')
                    : hwHealth.overallStatus === 'WARNING'
                    ? tr('Cần kiểm tra phần cứng', 'Hardware Attention Needed', 'ハードウェア要注意')
                    : tr('Phần cứng hoạt động Tốt', 'Hardware Healthy', 'ハードウェア正常')}
                </Tag>
              )}
            </div>
          }
        >
          {hwHealth?.alerts?.length > 0 && (
            <div className="mb-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
              <div className="font-bold">⚠️ {tr('Cảnh báo Sức khỏe Phần cứng', 'Hardware Health Alerts', 'ハードウェア健全性警告')}:</div>
              {hwHealth.alerts.map((al: string, idx: number) => (
                <div key={idx}>• {tDb(al)}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div className="bg-slate-50 p-2.5 rounded-lg border">
              <div className="flex items-center justify-between">
                <span className="text-gray-400 text-xs">{tr('Vi xử lý (CPU)', 'Processor (CPU)', 'プロセッサ (CPU)')}</span>
                {hwHealth?.cpu && (
                  <Tag
                    color={
                      hwHealth.cpu.status === 'GOOD'
                        ? 'success'
                        : hwHealth.cpu.status === 'WARNING'
                        ? 'warning'
                        : 'error'
                    }
                    className="m-0 text-[10px]"
                  >
                    {hwHealth.cpu.status === 'GOOD'
                      ? `✓ ${tr('Tốt', 'Good', '正常')} (${tr('Tải', 'Load', '負荷')} ${hwHealth.cpu.loadPercent ?? 0}%)`
                      : tDb(hwHealth.cpu.statusText)}
                  </Tag>
                )}
              </div>
              <div className="font-bold text-slate-800 mt-0.5">
                {specs.cpu || 'N/A'}
              </div>
              {hwHealth?.cpu && (
                <div className="text-[11px] text-gray-500 mt-1">
                  {tr('Số nhân', 'Cores', 'コア数')}: <b>{hwHealth.cpu.cores} Cores / {hwHealth.cpu.threads} Threads</b>
                  {hwHealth.cpu.temperatureC ? ` • ${tr('Nhiệt độ', 'Temp', '温度')}: ${hwHealth.cpu.temperatureC}°C` : ''}
                </div>
              )}
            </div>

            <div className="bg-slate-50 p-2.5 rounded-lg border">
              <div className="flex items-center justify-between">
                <span className="text-gray-400 text-xs">{tr('Bộ nhớ RAM', 'Memory (RAM)', 'メモリ (RAM)')}</span>
                {hwHealth?.ram && (
                  <Tag
                    color={hwHealth.ram.status === 'GOOD' ? 'success' : 'warning'}
                    className="m-0 text-[10px]"
                  >
                    {hwHealth.ram.status === 'GOOD'
                      ? `✓ ${tr('Tốt', 'Good', '正常')} (${tr('Dùng', 'Used', '使用')} ${hwHealth.ram.usagePercent}%)`
                      : `⚠️ ${tr('Đầy RAM', 'High RAM', '高使用率')} (${hwHealth.ram.usagePercent}%)`}
                  </Tag>
                )}
              </div>
              <div className="font-bold text-slate-800 mt-0.5">
                {(() => {
                  const rawRam = specs.ram || '';
                  if (!rawRam) return 'N/A';
                  if (/DDR\d/i.test(rawRam)) return rawRam;
                  const ddr =
                    specs.ramType ||
                    (Array.isArray(specs.ramDetails) && specs.ramDetails.length > 0
                      ? inferDdrFromStickOrCpu(specs.ramDetails[0], specs.cpu)
                      : inferDdrFromStickOrCpu(undefined, specs.cpu));
                  return ddr ? `${rawRam} (${ddr})` : rawRam;
                })()}
                {hwHealth?.ram && (
                  <span className="text-xs font-normal text-gray-500 ml-1">
                    ({tr('Trống', 'Free', '空き')} {hwHealth.ram.freeGB} GB / {hwHealth.ram.totalGB} GB)
                  </span>
                )}
              </div>
              {Array.isArray(specs.ramDetails) && specs.ramDetails.length > 0 && (
                <div className="text-[11px] text-gray-500 mt-1 space-y-0.5">
                  {specs.ramDetails.map((r: any, idx: number) => {
                    const stickDdr = inferDdrFromStickOrCpu(r, specs.cpu);
                    const spdStr = String(r.Speed || '');
                    const speedLabel = /DDR\d/i.test(spdStr)
                      ? spdStr
                      : stickDdr && spdStr && spdStr !== 'Unknown' && spdStr !== 'Standard'
                      ? `${stickDdr} ${spdStr}`
                      : stickDdr || spdStr;
                    return (
                      <div key={idx}>
                        • {r.Slot}: <b>{r.Capacity}</b> ({speedLabel}) - {formatRamManufacturer(r.Manufacturer)}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {hwHealth?.battery?.hasBattery && (
              <div className="bg-slate-50 p-2.5 rounded-lg border">
                <div className="flex items-center justify-between">
                  <span className="text-gray-400 text-xs">🔋 {tr('Pin Laptop (Tuổi thọ & Số lần sạc)', 'Laptop Battery (Health & Cycles)', 'バッテリー（寿命・充放電回数）')}</span>
                  <Tag
                    color={
                      hwHealth.battery.status === 'CRITICAL'
                        ? 'error'
                        : hwHealth.battery.status === 'WARNING'
                        ? 'warning'
                        : 'success'
                    }
                    className="m-0 text-[10px]"
                  >
                    {hwHealth.battery.status === 'CRITICAL'
                      ? `🪫 ${tr('Cần thay pin', 'Replace Battery', '要交換')} (${tr('Chai', 'Wear', '劣化')} ${hwHealth.battery.wearLevelPercent ?? '?'}%)`
                      : hwHealth.battery.status === 'WARNING'
                      ? `⚠️ ${tr('Chai', 'Wear', '劣化')} ${hwHealth.battery.wearLevelPercent ?? '?'}%`
                      : `✓ ${tr('Pin Tốt', 'Healthy', '正常')} (${hwHealth.battery.healthPercent ?? 100}%)`}
                  </Tag>
                </div>
                <div className="font-bold text-slate-800 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>
                    {tr('Tuổi thọ', 'Health', '寿命')}:{' '}
                    {hwHealth.battery.healthPercent != null
                      ? `${hwHealth.battery.healthPercent}% (${tr('Chai', 'Wear', '劣化')} ${hwHealth.battery.wearLevelPercent}%)`
                      : 'N/A'}
                  </span>
                  <span className="text-xs font-semibold text-blue-700">
                    • {tr('Chu kỳ sạc', 'Cycles', '充電回数')}:{' '}
                    {hwHealth.battery.cycleCount != null
                      ? `${hwHealth.battery.cycleCount} ${tr('lần', 'cycles', '回')}`
                      : 'N/A'}
                  </span>
                </div>
                {hwHealth.battery.healthPercent != null && (
                  <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1.5 overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full ${
                        hwHealth.battery.healthPercent < 50
                          ? 'bg-red-500'
                          : hwHealth.battery.healthPercent < 75
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, hwHealth.battery.healthPercent))}%` }}
                    />
                  </div>
                )}
                <div className="text-[11px] text-gray-500 mt-1.5 flex flex-wrap justify-between gap-2">
                  {hwHealth.battery.designCapacityMWh > 0 && hwHealth.battery.fullChargeCapacityMWh > 0 && (
                    <span>
                      {tr('Dung lượng thực / Gốc', 'Full / Design Cap', '満充電 / 設計容量')}:{' '}
                      <b className="font-mono text-slate-700">
                        {hwHealth.battery.fullChargeCapacityMWh.toLocaleString()} /{' '}
                        {hwHealth.battery.designCapacityMWh.toLocaleString()} mWh
                      </b>
                    </span>
                  )}
                  {hwHealth.battery.chargePercent != null && (
                    <span>
                      {tr('Mức pin', 'Level', '残量')}: <b>{hwHealth.battery.chargePercent}%</b>{' '}
                      {hwHealth.battery.isCharging ? `⚡ ${tr('Đang sạc', 'Charging', '充電中')}` : ''}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="bg-slate-50 p-2.5 rounded-lg border">
              <div className="flex items-center justify-between">
                <span className="text-gray-400 text-xs">{tr('Ổ cứng lưu trữ (S.M.A.R.T)', 'Storage Drives (S.M.A.R.T)', 'ストレージ (S.M.A.R.T)')}</span>
                {hwHealth?.diskStatus && (
                  <Tag
                    color={
                      hwHealth.diskStatus === 'CRITICAL'
                        ? 'error'
                        : hwHealth.diskStatus === 'WARNING'
                        ? 'warning'
                        : 'success'
                    }
                    className="m-0 text-[10px]"
                  >
                    {hwHealth.diskStatus === 'CRITICAL'
                      ? tr('🚨 Lỗi ổ cứng', '🚨 Disk Critical', '🚨 ディスク異常')
                      : hwHealth.diskStatus === 'WARNING'
                      ? tr('⚠️ Cảnh báo ổ đĩa', '⚠️ Disk Warning', '⚠️ ディスク警告')
                      : '✓ S.M.A.R.T OK'}
                  </Tag>
                )}
              </div>
              <div className="font-bold text-slate-800 mt-0.5">
                {specs.disk || 'N/A'}
              </div>
              {disks.length > 0 && (
                <div className="text-[11px] text-gray-600 mt-1.5 space-y-2">
                  {disks.map((d: any) => {
                    const ds = d.specs || {};
                    const isCrit = d.status === 'FAULTY' || ds.healthStatus === 'CRITICAL';
                    const isWarn = !isCrit && ds.healthStatus === 'WARNING';
                    const badTotal =
                      (ds.reallocatedSectors || 0) +
                      (ds.pendingSectors || 0) +
                      (ds.uncorrectableSectors || 0);
                    const issues: string[] = Array.isArray(ds.healthIssues) ? ds.healthIssues : [];
                    const hasSmartData =
                      ds.smartSupported === true ||
                      ds.healthPercent != null ||
                      ds.temperatureC != null ||
                      ds.powerOnHours != null ||
                      ds.lifeRemainingPercent != null;

                    return (
                      <div
                        key={d.id}
                        className={`p-2 rounded border ${
                          isCrit
                            ? 'bg-red-50/90 border-red-200'
                            : isWarn
                            ? 'bg-amber-50/90 border-amber-200'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-slate-800">
                            • {d.name} ({ds.sizeGB}GB {ds.type}) - SN:{' '}
                            <span className="font-mono font-normal text-gray-500">
                              {d.serialNumber || 'N/A'}
                            </span>
                          </span>
                          <Tag
                            color={isCrit ? 'error' : isWarn ? 'warning' : 'green'}
                            className="m-0 text-[10px] shrink-0"
                          >
                            {isCrit
                              ? `🚨 ${tr('Lỗi nặng', 'Critical', '危険')}${ds.healthPercent != null ? ` (${ds.healthPercent}%)` : ''}`
                              : isWarn
                              ? `⚠️ ${tr('Cảnh báo', 'Warning', '警告')}${ds.healthPercent != null ? ` (${ds.healthPercent}%)` : ''}`
                              : `✓ ${tr('Tốt', 'Good', '正常')}${ds.healthPercent != null ? ` (${ds.healthPercent}%)` : ''}`}
                          </Tag>
                        </div>

                        {hasSmartData ? (
                          <div className="flex flex-wrap gap-1.5 mt-1 text-[10px] text-slate-600">
                            {ds.healthPercent != null && (
                              <span
                                className={`px-1.5 py-0.5 rounded bg-slate-50 border font-semibold ${
                                  ds.healthPercent <= 50
                                    ? 'text-red-600 border-red-200'
                                    : ds.healthPercent <= 80
                                    ? 'text-amber-600 border-amber-200'
                                    : 'text-emerald-700 border-emerald-200'
                                }`}
                              >
                                💚 {tr('Sức khỏe', 'Health', '健全性')}: {ds.healthPercent}%
                              </span>
                            )}
                            {ds.temperatureC != null && (
                              <span
                                className={`px-1.5 py-0.5 rounded bg-slate-50 border ${
                                  ds.temperatureC >= 55 ? 'text-red-600 border-red-200 font-bold' : ''
                                }`}
                              >
                                🌡️ {ds.temperatureC}°C
                              </span>
                            )}
                            {ds.lifeRemainingPercent != null && (
                              <span
                                className={`px-1.5 py-0.5 rounded bg-slate-50 border ${
                                  ds.lifeRemainingPercent <= 20
                                    ? 'text-red-600 border-red-200 font-bold'
                                    : ds.lifeRemainingPercent <= 50
                                    ? 'text-amber-600 border-amber-200 font-semibold'
                                    : 'text-emerald-700'
                                }`}
                              >
                                🔋 {tr('Tuổi thọ SSD', 'SSD Life', 'SSD寿命')}: {ds.lifeRemainingPercent}%
                              </span>
                            )}
                            {ds.powerOnHours != null && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-50 border">
                                ⏱️ {Number(ds.powerOnHours).toLocaleString()} {tr('giờ', 'hrs', '時間')} (
                                {(Number(ds.powerOnHours) / 8760).toFixed(1)} {tr('năm', 'yrs', '年')})
                              </span>
                            )}
                            {ds.powerCycleCount != null && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-50 border">
                                🔌 {Number(ds.powerCycleCount).toLocaleString()} {tr('lần bật', 'cycles', '回起動')}
                              </span>
                            )}
                            {badTotal > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-300 font-bold">
                                💥 {tr('Bad Sector', 'Bad Sectors', '不良セクタ')}: 05={ds.reallocatedSectors || 0} / C5=
                                {ds.pendingSectors || 0} / C6={ds.uncorrectableSectors || 0}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                ✓ 0 {tr('Bad Sector', 'Bad Sectors', '不良セクタ')}
                              </span>
                            )}
                            {(ds.crcErrors || 0) > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 font-semibold">
                                🔌 {tr('Lỗi cáp SATA (ID C7)', 'SATA Cable CRC (C7)', 'SATAケーブルエラー(C7)')}: {ds.crcErrors}
                              </span>
                            )}
                            {(ds.spinRetryCount || 0) > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 font-semibold">
                                ⚙️ Spin Retry (ID 0A): {ds.spinRetryCount}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="mt-1 text-[10px] text-slate-400 italic">
                            ℹ️ {tr('Chế độ cơ bản — cần chạy Agent quyền Admin/SYSTEM để đọc S.M.A.R.T', 'Basic mode — run Agent as Admin/SYSTEM to read S.M.A.R.T', '基本モード（S.M.A.R.T取得には管理者/SYSTEM権限でAgentを実行）')}
                          </div>
                        )}

                        {issues.length > 0 && (
                          <div className="mt-1.5 pt-1 border-t border-red-200/70 space-y-0.5 text-[11px] text-red-700 font-medium">
                            {issues.map((iss: string, i: number) => (
                              <div key={i}>• {tDb(iss)}</div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {Array.isArray(hwHealth?.logicalVolumes) &&
                hwHealth.logicalVolumes.length > 0 && (
                  <div className="mt-2 pt-1.5 border-t space-y-1 text-[11px]">
                    <div className="text-gray-400">{tr('Dung lượng các phân vùng', 'Logical Volume Usage', 'パーティション使用状況')}:</div>
                    {hwHealth.logicalVolumes.map((vol: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-slate-700">
                          {vol.drive} ({vol.label})
                        </span>
                        <span
                          className={
                            vol.status === 'CRITICAL'
                              ? 'text-red-600 font-bold'
                              : vol.status === 'WARNING'
                              ? 'text-amber-600 font-semibold'
                              : 'text-emerald-700'
                          }
                        >
                          {tr('Trống', 'Free', '空き')} {vol.freeGB} GB / {vol.totalGB} GB ({vol.usedPercent}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
            </div>

            <div className="bg-slate-50 p-2.5 rounded-lg border">
              <div className="text-gray-400 text-xs">
                <FundProjectionScreenOutlined className="mr-1" />
                {tr('Màn hình & Ngoại vi', 'Monitors & Peripherals', 'モニター・周辺機器')}
              </div>
              {monitors.length > 0 ? (
                <div className="mt-0.5 space-y-1">
                  {monitors.map((m: any) => (
                    <div key={m.id} className="font-semibold text-slate-800 text-xs">
                      🖥️ {m.name}{' '}
                      {m.specs?.size && m.specs.size !== 'N/A'
                        ? `(${m.specs.size})`
                        : ''}{' '}
                      <span className="text-gray-400 font-mono">
                        [SN: {m.serialNumber || 'N/A'}]
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-gray-400 italic text-xs mt-0.5">
                  {tr('Không ghi nhận màn hình rời', 'No external monitor detected', '外部モニター未検出')}
                </div>
              )}
              {peripherals.length > 0 && (
                <div className="mt-1.5 pt-1.5 border-t text-[11px] text-gray-600 space-y-0.5">
                  {peripherals.map((p: any) => (
                    <div key={p.id}>
                      {p.type === 'MOUSE' ? `🖱️ ${tr('Chuột', 'Mouse', 'マウス')}:` : `⌨️ ${tr('Phím', 'Keyboard', 'キーボード')}:`} {p.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* 3. DANH SÁCH PHẦN MỀM ĐÃ CÀI ĐẶT TRÊN MÁY */}
        <Card
          size="small"
          className="rounded-xl shadow-sm"
          title={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-700 font-bold">
                <AppstoreOutlined />
                <span>{tr('Phần mềm đang cài đặt trên máy', 'Installed Software', 'インストール済みソフトウェア')}</span>
                <Badge
                  count={asset.softwares?.length || 0}
                  style={{ backgroundColor: '#10b981' }}
                  overflowCount={999}
                />
              </div>
            </div>
          }
        >
          <div className="mb-3">
            <Input
              placeholder={tr('Tìm nhanh tên phần mềm trên máy này...', 'Search installed software...', 'ソフトウェア名で検索...')}
              prefix={<SearchOutlined className="text-gray-400" />}
              allowClear
              value={swSearch}
              onChange={(e) => setSwSearch(e.target.value)}
            />
          </div>

          <Table
            dataSource={softwares}
            rowKey={(r) => r.id || r.name}
            size="small"
            pagination={{ pageSize: 15, showSizeChanger: false }}
            columns={[
              {
                title: tr('Tên phần mềm', 'Software Name', 'ソフトウェア名'),
                dataIndex: 'name',
                key: 'name',
                render: (t, r: any) => (
                  <div>
                    <div className="font-semibold text-slate-800 text-xs sm:text-sm">
                      {t}
                    </div>
                    {r.publisher && (
                      <div className="text-[11px] text-gray-400 sm:hidden">
                        {r.publisher}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: tr('Phiên bản', 'Version', 'バージョン'),
                dataIndex: 'version',
                key: 'version',
                width: 120,
                render: (v) =>
                  v ? (
                    <Tag color="geekblue" className="m-0 font-mono text-[11px]">
                      {v}
                    </Tag>
                  ) : (
                    '-'
                  ),
              },
              {
                title: tr('Nhà phát hành', 'Publisher', '発行元'),
                dataIndex: 'publisher',
                key: 'publisher',
                responsive: ['sm'],
                render: (p) => (
                  <span className="text-xs text-gray-500">{p || '-'}</span>
                ),
              },
            ]}
          />
        </Card>

        {/* 4. LỊCH SỬ BẢO TRÌ / NÂNG CẤP */}
        {Array.isArray(asset.maintenances) && asset.maintenances.length > 0 && (
          <Card
            size="small"
            className="rounded-xl shadow-sm"
            title={
              <div className="flex items-center gap-2 text-orange-600 font-bold">
                <ToolOutlined />
                <span>{tr('Lịch sử Bảo trì & Thay đổi cấu hình', 'Maintenance & Configuration History', '保守・構成変更履歴')}</span>
              </div>
            }
          >
            <div className="space-y-2 text-xs">
              {asset.maintenances.map((m: any) => (
                <div
                  key={m.id}
                  className="p-2.5 bg-orange-50/40 border border-orange-100 rounded-lg"
                >
                  <div className="flex justify-between font-semibold text-slate-700">
                    <span>{m.type}</span>
                    <span className="text-gray-400">
                      {new Date(m.startDate).toLocaleDateString(dateLocale)}
                    </span>
                  </div>
                  <div className="text-gray-600 mt-1">{tDb(m.description)}</div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Divider className="my-2" />
        <div className="text-center pb-6">
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/itam')}
          >
            {tr('Mở trang Quản trị ITAM', 'Open ITAM Portal', 'ITAM管理画面を開く')}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default AssetQrPublicPage;

