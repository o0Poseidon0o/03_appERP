import { useEffect, useRef, useState } from 'react';
import { Table, Button, Input, Tag, Space, Popconfirm, message, Tooltip, Badge, Popover, Modal, Radio, Select } from 'antd'; 
import { 
  ReloadOutlined, PlusOutlined, EditOutlined, DeleteOutlined, 
  DesktopOutlined, WindowsOutlined, AuditOutlined, 
  LaptopOutlined, CloudServerOutlined, ToolOutlined, UserOutlined,
  FundProjectionScreenOutlined, GlobalOutlined, 
  ThunderboltOutlined, SearchOutlined, FileExcelOutlined,
  QrcodeOutlined, PrinterOutlined, ScanOutlined, DownloadOutlined, CopyOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import * as XLSX from 'xlsx';
import { QRCodeSVG } from 'qrcode.react';

import { useSocket } from '../../contexts/SocketContext'; 
import { useLanguage } from '../../contexts/LanguageContext';
import { assetService } from '../../services/assetService';
import axiosClient from '../../api/axiosClient';
import AssetForm from './AssetForm';
import AssetSoftwareDrawer from './AssetSoftwareDrawer'; 
import AssetMaintenanceDrawer from './AssetMaintenanceDrawer'; 
import QRScannerModal from '../warehouse/QRScannerModal';
import type { IAsset } from '../../types/itam.types';
import { useHasPermission } from '../../hooks/useHasPermission';
import { useBranding } from '../../hooks/useBranding';
import useMediaQuery from '../../hooks/useMediaQuery';

interface AssetSpecs {
  cpu?: string;
  ram?: string;
  ramType?: string;
  disk?: string;
  lastAgentSync?: string;
  ramDetails?: Array<{
    Slot: string;
    Capacity: string;
    Type?: string;
    Speed: string;
    Manufacturer: string;
    PartNumber?: string;
  }>;
  gpus?: Array<{
    Name: string;
    VRAM: string;
    DriverVersion: string;
  }>;
}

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

const AssetList = () => {
  const [data, setData] = useState<IAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedFactoryFilter, setSelectedFactoryFilter] = useState<string>('ALL');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('ALL');
  const { hasPermission } = useHasPermission();
  const isTabletOrMobile = useMediaQuery('(max-width: 1024px)');

  const { socket, isConnected } = useSocket(); 

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IAsset | null>(null);
  
  const [softwareDrawerOpen, setSoftwareDrawerOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<IAsset | null>(null);
  const [maintenanceDrawerOpen, setMaintenanceDrawerOpen] = useState(false);
  const [maintenanceAsset, setMaintenanceAsset] = useState<IAsset | null>(null);

  // State cho In tem QR hàng loạt & Quét QR bằng điện thoại
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [qrPrintModalOpen, setQrPrintModalOpen] = useState(false);
  const [qrAssetsToPrint, setQrAssetsToPrint] = useState<IAsset[]>([]);
  const [qrLayoutMode, setQrLayoutMode] = useState<
    'TAPE_24mm_2UP' | 'TAPE_24mm_1UP' | 'THERMAL_50x30' | 'A4_GRID'
  >('TAPE_24mm_2UP');
  const [qrBaseUrl, setQrBaseUrl] = useState<string>(() => {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://192.168.20.17:90';
    }
    return window.location.origin;
  });
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [scannedAsset, setScannedAsset] = useState<IAsset | null>(null);
  const [agentInstallerModalOpen, setAgentInstallerModalOpen] = useState(false);
  const branding = useBranding();
  const { tr, tDb, dateLocale } = useLanguage();
  const qrPrintAreaRef = useRef<HTMLDivElement>(null);

  const getAssetQrValue = (asset: IAsset) => {
    const code = asset.name || asset.serialNumber || asset.id;
    const cleanBase = (qrBaseUrl || window.location.origin).replace(/\/+$/, '');
    return `${cleanBase}/qr/asset/${encodeURIComponent(code)}`;
  };

  const handleExportPtouchExcel = () => {
    if (!qrAssetsToPrint || qrAssetsToPrint.length === 0) {
      message.warning('Chưa có thiết bị nào để xuất!');
      return;
    }
    const rows = qrAssetsToPrint.map((asset, idx) => {
      const cleanBase = (qrBaseUrl || window.location.origin).replace(/\/+$/, '');
      const fullUrl = `${cleanBase}/qr/asset/${encodeURIComponent(asset.name)}`;
      const loc = [asset.factory?.name, asset.department?.name].filter(Boolean).join(' - ') || 'ITAM';
      const userStr =
        asset.users?.map((u) => u.fullName).join(' & ') || asset.domainUser || '';
      return {
        STT: idx + 1,
        Ten_May: asset.name || '',
        QR_Link: fullUrl,
        Ma_QR_Ngan: asset.name || '',
        Nha_May: asset.factory?.name || '',
        Bo_Phan: asset.department?.name || '',
        Vi_Tri: loc,
        Serial_Number: asset.serialNumber || 'N/A',
        Model: asset.modelName || '',
        Nguoi_Dung: userStr,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data_In_Nhan_24mm');
    const dateStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Data_May_In_Nhan_24mm_Ptouch_${dateStr}.xlsx`);
    message.success('Đã xuất file Excel chuẩn nạp vào phần mềm máy in nhãn P-touch Editor!');
  };

  const getItemDeptNames = (item: any): string[] => {
    const names = new Set<string>();
    if (item.department?.name) names.add(item.department.name);
    if (Array.isArray(item.users)) {
      item.users.forEach((u: any) => {
        if (u.department?.name) names.add(u.department.name);
      });
    }
    return Array.from(names);
  };

  const factoryOptions = Array.from(
    new Set(data.map((item) => item.factory?.name).filter(Boolean) as string[])
  ).sort((a, b) => a.localeCompare(b, 'vi'));

  const departmentOptions = Array.from(
    new Set(
      data
        .filter(
          (item) =>
            selectedFactoryFilter === 'ALL' || item.factory?.name === selectedFactoryFilter
        )
        .flatMap((item) => getItemDeptNames(item))
    )
  ).sort((a, b) => a.localeCompare(b, 'vi'));

  const filteredData = data.filter((item: any) => {
    if (selectedFactoryFilter !== 'ALL' && item.factory?.name !== selectedFactoryFilter) {
      return false;
    }
    const itemDepts = getItemDeptNames(item);
    if (selectedDeptFilter !== 'ALL' && !itemDepts.includes(selectedDeptFilter)) {
      return false;
    }
    const q = searchText.trim().toLowerCase();
    if (!q) return true;

    const specs = item.customSpecs || {};
    const usersStr = (item.users || []).map((u: any) => u.fullName || '').join(' ');
    const deptsStr = itemDepts.join(' ');
    const combined = [
      item.name,
      item.serialNumber,
      item.ipAddress,
      item.macAddress,
      item.domainUser,
      item.manufacturer,
      item.modelName,
      item.osName,
      item.factory?.name,
      deptsStr,
      usersStr,
      specs.cpu,
      specs.ram,
      specs.disk,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return combined.includes(q);
  });

  const handleOpenBatchPrintQR = (assetsToPrint?: IAsset[]) => {
    if (assetsToPrint && assetsToPrint.length > 0) {
      setQrAssetsToPrint(assetsToPrint);
      setQrLayoutMode(assetsToPrint.length === 1 ? 'TAPE_24mm_1UP' : 'TAPE_24mm_2UP');
      setQrPrintModalOpen(true);
      return;
    }
    if (selectedRowKeys.length > 0) {
      const selected = data.filter((item) => selectedRowKeys.includes(item.id));
      setQrAssetsToPrint(selected);
      setQrLayoutMode(selected.length === 1 ? 'TAPE_24mm_1UP' : 'TAPE_24mm_2UP');
      setQrPrintModalOpen(true);
      return;
    }
    if (filteredData.length > 0) {
      setQrAssetsToPrint(filteredData);
      setQrLayoutMode(filteredData.length === 1 ? 'TAPE_24mm_1UP' : 'TAPE_24mm_2UP');
      setQrPrintModalOpen(true);
      return;
    }
    message.warning('Chưa có thiết bị nào để in tem QR!');
  };

  const handleExecutePrintQR = () => {
    if (!qrPrintAreaRef.current) return;
    const printWindow = window.open('', '_blank', 'width=900,height=650');
    if (!printWindow) {
      message.error('Trình duyệt đã chặn cửa sổ bật lên (Pop-up). Vui lòng cho phép Pop-up để in tem.');
      return;
    }

    const cardNodes = Array.from(qrPrintAreaRef.current.querySelectorAll('.qr-label-card'));
    let bodyHtml = '';

    if (qrLayoutMode === 'TAPE_24mm_2UP') {
      // Ghép 2 tem lên 1 dải băng 24mm ngang (100mm x 24mm) của Brother PT-E500 -> Không trống 2 bên, tiết kiệm 50% băng!
      for (let i = 0; i < cardNodes.length; i += 2) {
        const firstCard = cardNodes[i]?.outerHTML || '';
        const secondCard = cardNodes[i + 1]?.outerHTML || '<div class="qr-label-card qr-empty"></div>';
        bodyHtml += `<div class="qr-strip-pair">${firstCard}${secondCard}</div>`;
      }
    } else if (qrLayoutMode === 'A4_GRID') {
      bodyHtml = `<div class="qr-grid-wrap">${qrPrintAreaRef.current.innerHTML}</div>`;
    } else {
      bodyHtml = qrPrintAreaRef.current.innerHTML;
    }

    let pageCss = '';
    if (qrLayoutMode === 'TAPE_24mm_2UP') {
      pageCss = `@page { size: landscape; margin: 0; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        html, body { margin: 0; padding: 0; width: 100%; font-family: Arial, Helvetica, sans-serif; background: #fff; }
        .qr-strip-pair { width: 100%; height: 22mm; display: flex; flex-direction: row; align-items: center; justify-content: space-between; page-break-after: always; break-after: page; overflow: hidden; }
        .qr-label-card { width: 50%; height: 22mm; padding: 1mm 2mm; display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: 2mm; overflow: hidden; border: none; }
        .qr-label-card:first-child { border-right: 1px dashed #666; }
        .qr-svg-wrap { width: 18.5mm; height: 18.5mm; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
        .qr-svg-wrap svg { width: 100%; height: 100%; display: block; shape-rendering: crispEdges; }
        .qr-info { flex: 1; min-width: 0; overflow: hidden; line-height: 1.2; }
        .qr-company { font-size: 6.5pt; font-weight: 800; color: #000; white-space: nowrap; }
        .qr-hostname { font-size: 10pt; font-weight: 900; color: #000; margin: 0.5px 0; font-family: Consolas, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qr-meta { font-size: 6.5pt; font-weight: 600; color: #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qr-specs-extra { display: none; }`;
    } else if (qrLayoutMode === 'TAPE_24mm_1UP') {
      pageCss = `@page { size: landscape; margin: 0; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        html, body { margin: 0; padding: 0; width: 100%; font-family: Arial, Helvetica, sans-serif; background: #fff; }
        .qr-label-card { width: 100%; height: 22mm; padding: 1mm 2.5mm; display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: 2.5mm; page-break-after: always; break-after: page; overflow: hidden; border: none; }
        .qr-svg-wrap { width: 19mm; height: 19mm; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
        .qr-svg-wrap svg { width: 100%; height: 100%; display: block; shape-rendering: crispEdges; }
        .qr-info { width: 32mm; flex-shrink: 0; overflow: hidden; line-height: 1.22; }
        .qr-company { font-size: 6.5pt; font-weight: 800; color: #000; white-space: nowrap; }
        .qr-hostname { font-size: 11pt; font-weight: 900; color: #000; margin: 0.5px 0; font-family: Consolas, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qr-meta { font-size: 6.5pt; font-weight: 600; color: #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qr-specs-extra { flex: 1; min-width: 0; border-left: 1px solid #888; padding-left: 2.5mm; line-height: 1.25; font-size: 6.5pt; font-weight: 600; color: #000; overflow: hidden; }
        .qr-specs-extra div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`;
    } else if (qrLayoutMode === 'THERMAL_50x30') {
      pageCss = `@page { size: 50mm 30mm; margin: 0; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        html, body { margin: 0; padding: 0; width: 100%; font-family: Arial, sans-serif; }
        .qr-label-card { width: 50mm; height: 30mm; padding: 2mm; display: flex; align-items: center; gap: 2.5mm; page-break-after: always; break-after: page; border: none; }
        .qr-svg-wrap { width: 24mm; height: 24mm; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
        .qr-svg-wrap svg { width: 100%; height: 100%; shape-rendering: crispEdges; }
        .qr-info { flex: 1; overflow: hidden; line-height: 1.25; }
        .qr-company { font-size: 7pt; font-weight: bold; color: #000; letter-spacing: 0.5px; }
        .qr-hostname { font-size: 9.5pt; font-weight: 800; color: #000; margin: 1px 0; font-family: monospace; word-break: break-all; }
        .qr-meta { font-size: 6.5pt; color: #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qr-specs-extra { display: none; }`;
    } else {
      pageCss = `@page { size: A4; margin: 8mm; }
        * { box-sizing: border-box; }
        body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
        .qr-grid-wrap { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
        .qr-label-card { border: 1px dashed #666; border-radius: 4px; padding: 3mm; display: flex; align-items: center; gap: 3mm; page-break-inside: avoid; }
        .qr-svg-wrap { width: 22mm; height: 22mm; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
        .qr-svg-wrap svg { width: 100%; height: 100%; shape-rendering: crispEdges; }
        .qr-info { flex: 1; overflow: hidden; line-height: 1.3; }
        .qr-company { font-size: 7.5pt; font-weight: bold; color: #1d4ed8; }
        .qr-hostname { font-size: 10pt; font-weight: 800; color: #000; margin: 2px 0; font-family: monospace; }
        .qr-meta { font-size: 7.5pt; color: #333; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qr-specs-extra { display: none; }`;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>In Tem QR Tài Sản ITAM</title>
          <style>${pageCss}</style>
        </head>
        <body>
          ${bodyHtml}
          <script>
            window.onafterprint = function() { window.close(); };
            setTimeout(function() {
              window.focus();
              window.print();
            }, 300);
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleQRScanSuccess = async (decodedText: string) => {
    let cleanCode = decodedText.trim();
    if (cleanCode.includes('/qr/asset/')) {
      cleanCode = decodeURIComponent(cleanCode.split('/qr/asset/').pop() || '').split('?')[0].trim();
    }
    setQrScannerOpen(false);
    setSearchText(cleanCode);

    try {
      const qrRes = await axiosClient.get(`/assets/public-qr/${encodeURIComponent(cleanCode)}`);
      if (qrRes.data?.data) {
        setScannedAsset(qrRes.data.data);
        message.success(`Đã tải đầy đủ thông tin & phần mềm máy: ${qrRes.data.data.name}`);
        return;
      }
    } catch {
      // Fallback tìm kiếm thông thường nếu không khớp chính xác
    }

    const matched = data.find(
      (item) =>
        item.name.toLowerCase() === cleanCode.toLowerCase() ||
        item.serialNumber?.toLowerCase() === cleanCode.toLowerCase() ||
        item.id === cleanCode
    );

    if (matched) {
      setScannedAsset(matched);
      message.success(`Đã nhận diện thiết bị: ${matched.name}`);
    } else {
      try {
        const res = await assetService.getAll({ page: 1, limit: 50, search: cleanCode });
        const foundList: IAsset[] = res.data?.data || [];
        if (foundList.length > 0) {
          setData(foundList);
          setScannedAsset(foundList[0]);
          message.success(`Đã tìm thấy thiết bị: ${foundList[0].name}`);
        } else {
          message.warning(`Không tìm thấy thiết bị có mã: ${cleanCode}`);
        }
      } catch {
        message.error('Lỗi khi tra cứu mã QR');
      }
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await assetService.getAll({ page: 1, limit: 1000 });
      const allAssets = res.data.data || [];
      const computingAssets = allAssets.filter((item: IAsset) => 
          ['PC', 'LAPTOP', 'SERVER'].includes(item.type?.code || '')
      );
      setData(computingAssets);
    } catch (error) { 
      console.error(error); 
      message.error("Lỗi tải dữ liệu");
    } finally { 
      setLoading(false); 
    }
  };

  useEffect(() => {
    fetchData(); 
    
    if (socket && isConnected) {
        const handleUpdate = () => {
            if (!searchText) fetchData();
        };

        socket.on("asset_updated", handleUpdate);

        return () => { 
            socket.off("asset_updated", handleUpdate); 
        };
    }
  }, [socket, isConnected]); 

  const handleDelete = async (id: string) => {
      try {
          await assetService.delete(id);
          message.success("Đã xóa thiết bị");
          fetchData();
      } catch (err: any) { 
          message.error(err.response?.data?.message || "Không thể xóa"); 
      }
  }

  const handleViewSoftware = (asset: IAsset) => {
      setSelectedAsset(asset);
      setSoftwareDrawerOpen(true);
  };

  const handleOpenMaintenance = (asset: IAsset) => {
      setMaintenanceAsset(asset);
      setMaintenanceDrawerOpen(true);
  };

  const getDeviceIcon = (code?: string) => {
      if (code === 'LAPTOP') return <LaptopOutlined className="text-lg" />;
      if (code === 'SERVER') return <CloudServerOutlined className="text-lg" />;
      return <DesktopOutlined className="text-lg" />;
  };

  // --- HÀM XUẤT EXCEL (.XLSX CHUẨN) ---
  const exportToExcel = () => {
    if (!filteredData || filteredData.length === 0) {
        message.warning("Không có dữ liệu để xuất");
        return;
    }

    const statusMap: Record<string, string> = {
      NEW: 'Mới',
      IN_USE: 'Đang dùng',
      BROKEN: 'Hỏng',
      REPAIR: 'Sửa chữa',
      DISPOSED: 'Thanh lý',
    };

    const excelRows = filteredData.map((item: any, idx: number) => {
        const specs = item.customSpecs || {};
        const users = item.users?.map((u: any) => u.fullName).join(" & ") || "Chưa cấp phát";
        const factory = item.factory?.name || "Chưa gán";
        const department = item.department?.name || "Chưa gán";
        const status = statusMap[item.status] || item.status;
        const lastSeen = item.lastSeen ? new Date(item.lastSeen).toLocaleString('vi-VN') : "Offline";

        const comps = item.components || [];
        const monitors = comps
            .filter((c: any) => c.type === 'MONITOR')
            .map((m: any) => `${m.name} ${m.specs?.size && m.specs.size !== 'N/A' ? `(${m.specs.size})` : ''} ${m.serialNumber ? `[SN: ${m.serialNumber}]` : ''}`.trim())
            .join(" + ");

        const peripherals = comps
            .filter((c: any) => ['MOUSE', 'KEYBOARD'].includes(c.type))
            .map((p: any) => `${p.type === 'MOUSE' ? 'Chuột' : 'Phím'}: ${p.name.replace('Device', '').trim()}`)
            .join(" + ");

        const bat = specs.hardwareHealth?.battery?.hasBattery ? specs.hardwareHealth.battery : null;
        const batSummary = bat
            ? `Tuổi thọ ${bat.healthPercent ?? 'N/A'}% (Chai ${bat.wearLevelPercent ?? 'N/A'}%)${bat.cycleCount ? ` - ${bat.cycleCount} lần sạc` : ''}`
            : "Không có (PC)";

        const diskCompsForExcel = comps.filter((c: any) => c.type === 'HARD_DISK');
        const diskDiagSummary = diskCompsForExcel.length > 0
            ? diskCompsForExcel.map((dc: any) => {
                const ds = dc.specs || {};
                const parts: string[] = [];
                if (ds.healthPercent != null) parts.push(`Sức khỏe ${ds.healthPercent}%`);
                if (ds.temperatureC != null) parts.push(`${ds.temperatureC}°C`);
                if (ds.lifeRemainingPercent != null) parts.push(`Tuổi thọ SSD ${ds.lifeRemainingPercent}%`);
                if (ds.powerOnHours != null) parts.push(`${ds.powerOnHours}h`);
                if (ds.powerCycleCount != null) parts.push(`${ds.powerCycleCount} lần bật`);
                if ((ds.reallocatedSectors || 0) > 0) parts.push(`BadSector(05): ${ds.reallocatedSectors}`);
                if ((ds.pendingSectors || 0) > 0) parts.push(`Pending(C5): ${ds.pendingSectors}`);
                if ((ds.uncorrectableSectors || 0) > 0) parts.push(`Uncorr(C6): ${ds.uncorrectableSectors}`);
                if ((ds.crcErrors || 0) > 0) parts.push(`Lỗi cáp SATA(C7): ${ds.crcErrors}`);
                if ((ds.spinRetryCount || 0) > 0) parts.push(`SpinRetry(0A): ${ds.spinRetryCount}`);
                const issueStr = Array.isArray(ds.healthIssues) && ds.healthIssues.length > 0
                    ? ` => ${ds.healthIssues.join('; ')}`
                    : '';
                const st = ds.healthStatus === 'CRITICAL' ? '[NGUY HIỂM]' : ds.healthStatus === 'WARNING' ? '[CẢNH BÁO]' : '[TỐT]';
                return `${st} ${dc.name}${parts.length > 0 ? ` (${parts.join(', ')})` : ''}${issueStr}`;
            }).join(" | ")
            : (specs.hardwareHealth?.diskText || "Chưa có dữ liệu");

        return {
            "STT": idx + 1,
            "Tên Thiết Bị": item.name || "",
            "Loại": item.type?.name || "N/A",
            "Hãng / Model": `${item.manufacturer || ''} ${item.modelName || ''}`.trim(),
            "Serial Number": item.serialNumber || "",
            "Hệ Điều Hành": item.osName || "N/A",
            "IP Address": item.ipAddress || "",
            "MAC Address": item.macAddress || "",
            "Domain User": item.domainUser || "",
            "CPU": specs.cpu || "",
            "RAM": specs.ram || "",
            "Ổ Cứng": specs.disk || "",
            "Chẩn đoán Ổ cứng (Chi tiết lỗi)": diskDiagSummary,
            "Pin Laptop (Tuổi thọ / Lần sạc)": batSummary,
            "Màn Hình": monitors || "Không có",
            "Thiết Bị Ngoại Vi": peripherals || "Không có",
            "Số Phần Mềm": item._count?.softwares || 0,
            "Người Sử Dụng": users,
            "Nhà Máy": factory,
            "Phòng Ban": department,
            "Trạng Thái": status,
            "Lần Cuối Online": lastSeen,
        };
    });

    const worksheet = XLSX.utils.json_to_sheet(excelRows);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 14 },
      { wch: 24 },
      { wch: 18 },
      { wch: 24 },
      { wch: 15 },
      { wch: 18 },
      { wch: 18 },
      { wch: 28 },
      { wch: 10 },
      { wch: 24 },
      { wch: 44 },
      { wch: 28 },
      { wch: 28 },
      { wch: 28 },
      { wch: 12 },
      { wch: 22 },
      { wch: 16 },
      { wch: 18 },
      { wch: 14 },
      { wch: 20 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "DS_MayTinh_Server");

    const dateStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `DS_MayTinh_Server_${dateStr}.xlsx`);
    message.success("Xuất file Excel thành công!");
  };

  const columns: ColumnsType<IAsset> = [
    {
      title: tr('Thiết bị', 'Device', '機器'),
      key: 'info',
      width: 240,
      fixed: isTabletOrMobile ? undefined : 'left',
      sorter: (a: any, b: any) => {
          const nameA = a.name || "";
          const nameB = b.name || "";
          return nameA.localeCompare(nameB, 'vi');
      },
      render: (_, record) => {
        let shortTypeName = record.type?.name || 'Unknown';
        const code = record.type?.code;
        if (code === 'PC') shortTypeName = 'PC';
        else if (code === 'LAPTOP') shortTypeName = 'Laptop';
        else if (code === 'SERVER') shortTypeName = 'Server';

        return (
            <div className="flex flex-col gap-1.5">
              <div className="font-bold text-blue-700 flex items-center gap-2 text-sm truncate">
                 {getDeviceIcon(record.type?.code)} 
                 <span className="truncate" title={record.name}>{record.name}</span>
              </div>
              <div className="text-xs text-gray-500 flex items-center gap-2">
                 <Tag color="cyan" bordered={false} className="m-0 leading-none py-0.5 px-1.5 text-[10px]">{shortTypeName}</Tag>
                 <span className="truncate max-w-[140px]" title={`${record.manufacturer} ${record.modelName}`}>
                    {record.manufacturer} {record.modelName}
                 </span>
              </div>
              {record.serialNumber && <div className="text-[11px] text-gray-400 font-mono">SN: {record.serialNumber}</div>}
            </div>
        );
      }
    },
    {
        title: tr('Mạng & Hệ điều hành', 'Network & OS', 'ネットワーク・OS'),
        key: 'system',
        width: 220,
        render: (_, record) => (
            <div className="text-xs space-y-2">
              {record.osName && (
                  <div className="flex flex-col gap-1 bg-slate-50 px-2 py-1 rounded">
                    <div className="flex items-center gap-1.5 text-slate-700 font-medium truncate" title={record.osName}>
                        {/ubuntu|linux|debian|centos|redhat/i.test(record.osName) ? (
                            <span className="text-orange-600 font-bold">🐧</span>
                        ) : (
                            <WindowsOutlined className="text-blue-500" />
                        )}
                        <span className="truncate">{record.osName}</span>
                    </div>
                    {(record.customSpecs as any)?.osLicense?.status === 'LICENSED' && (
                        <Tooltip title={`${tr('Kênh', 'Channel', 'チャネル')}: ${(record.customSpecs as any)?.osLicense?.channel || 'OEM/Retail'} ${((record.customSpecs as any)?.osLicense?.partialKey) ? `- Key: *${(record.customSpecs as any).osLicense.partialKey}` : ''}`}>
                            <Tag color="green" bordered={false} className="m-0 text-[10px] w-max">✓ {tr('Bản quyền Windows', 'Windows Licensed', 'Windows認証済')}</Tag>
                        </Tooltip>
                    )}
                    {Array.isArray((record as any).licenseAssignments) && (record as any).licenseAssignments.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                            {(record as any).licenseAssignments.map((la: any) => (
                                <Tag key={la.id} color="gold" className="m-0 text-[10px]">
                                    🔑 {la.licenseKey?.policy?.name || 'Key'}
                                </Tag>
                            ))}
                        </div>
                    )}
                  </div>
              )}
              <div className="flex flex-col text-slate-500 font-mono gap-1">
                  {record.ipAddress && <span className="flex items-center gap-1.5"><GlobalOutlined className="text-green-500"/> {record.ipAddress}</span>}
                  {record.macAddress && <span className="ml-5 text-[10px] text-gray-400">MAC: {record.macAddress}</span>}
              </div>
              {record.domainUser && (
                  <Tooltip title={tr('User Domain đang đăng nhập', 'Active Domain User', 'ログイン中のドメインユーザー')}>
                      <Tag color="purple" bordered={false} className="m-0 mt-1 w-max text-center truncate"><AuditOutlined /> {record.domainUser}</Tag>
                  </Tooltip>
              )}
            </div>
        )
    },
    {
      title: tr('Cấu hình phần cứng', 'Hardware Specs', 'ハードウェア構成'),
      key: 'specs',
      width: 250,
      render: (_, record) => {
          if (!record.customSpecs) return <span className="text-gray-300 italic text-xs">{tr('Chưa có thông tin', 'No specs yet', '情報なし')}</span>;
          
          const specs = record.customSpecs as AssetSpecs;
          const { cpu, ram, disk, ramDetails, gpus } = specs;

          const detectedRamType =
              specs.ramType ||
              (Array.isArray(ramDetails) && ramDetails.length > 0
                  ? inferDdrFromStickOrCpu(ramDetails[0], cpu)
                  : inferDdrFromStickOrCpu(undefined, cpu));

          const ramLabel = ram
              ? /DDR\d/i.test(ram)
                  ? ram
                  : detectedRamType
                  ? `${ram} (${detectedRamType})`
                  : ram
              : 'N/A';

          const ramContent = (
              <div className="text-xs min-w-[230px]">
                  <div className="font-bold border-b mb-2 pb-1 text-blue-600">{tr('Chi tiết RAM', 'RAM Details', 'RAM詳細')} ({ramLabel})</div>
                  {Array.isArray(ramDetails) && ramDetails.length > 0 ? ramDetails.map((r: any, idx: number) => {
                      const stickDdr = inferDdrFromStickOrCpu(r, cpu);
                      const spdStr = String(r.Speed || '');
                      const speedLabel = /DDR\d/i.test(spdStr)
                          ? spdStr
                          : stickDdr && spdStr && spdStr !== 'Unknown' && spdStr !== 'Standard'
                          ? `${stickDdr} ${spdStr}`
                          : stickDdr || spdStr;
                      const slotClean = String(r.Slot || idx + 1).replace(/^Slot\s*/i, '');
                      return (
                          <div key={idx} className="mb-1 text-slate-600 flex justify-between gap-2">
                              <span>Slot {slotClean}: <b>{r.Capacity}</b></span>
                              <span className="text-gray-500">({speedLabel}) - {formatRamManufacturer(r.Manufacturer)}</span>
                          </div>
                      );
                  }) : <div className="text-gray-400 italic">{tr('Không có thông tin chi tiết', 'No detailed info', '詳細情報なし')}</div>}
              </div>
          );

          const gpuContent = (
              <div className="text-xs min-w-[200px]">
                  <div className="font-bold border-b mb-2 pb-1 text-orange-600">{tr('Card Đồ họa (GPU)', 'Graphics (GPU)', 'グラフィック (GPU)')}</div>
                  {Array.isArray(gpus) && gpus.length > 0 ? gpus.map((g: any, idx: number) => (
                      <div key={idx} className="mb-1 text-slate-600">
                          <div className="font-medium">{g.Name}</div>
                          <div className="text-gray-400">VRAM: {g.VRAM} | Driver: {g.DriverVersion}</div>
                      </div>
                  )) : <div className="text-gray-400 italic">{tr('Onboard / Không xác định', 'Integrated / Unknown', 'オンボード / 不明')}</div>}
              </div>
          );

          const rawHealth = (record.customSpecs as any)?.hardwareHealth || null;
          const parsedRamGB = parseInt(String(ram || '0'), 10) || 0;
          const diskComps = (record.components || []).filter((c: any) => c.type === 'HARD_DISK');
          const hasFaultyDisk = diskComps.some((d: any) => d.status === 'FAULTY' || d.specs?.healthStatus === 'CRITICAL');
          const hasWarningDisk = diskComps.some((d: any) => d.specs?.healthStatus === 'WARNING');
          const isLowRam = parsedRamGB > 0 && parsedRamGB <= 4;

          const hwHealth = rawHealth || {
              overallStatus: record.status === 'BROKEN' || hasFaultyDisk ? 'CRITICAL' : (record.status === 'REPAIR' || hasWarningDisk || isLowRam ? 'WARNING' : 'GOOD'),
              overallText: record.status === 'BROKEN' ? 'Thiết bị đang báo hỏng' : (isLowRam ? 'RAM thấp (<= 4GB - Khuyên nâng cấp)' : 'Phần cứng hoạt động Tốt'),
              cpu: cpu ? { status: 'GOOD', statusText: 'Hoạt động ổn định', loadPercent: null, cores: null, threads: null } : null,
              ram: ram ? { status: isLowRam ? 'WARNING' : 'GOOD', statusText: isLowRam ? `Dung lượng thấp (${ram})` : `Tốt (${ram})`, totalGB: parsedRamGB || null } : null,
              diskStatus: hasFaultyDisk ? 'CRITICAL' : (hasWarningDisk ? 'WARNING' : 'GOOD'),
              diskText: hasFaultyDisk ? 'Phát hiện lỗi ổ cứng!' : (hasWarningDisk ? 'Ổ cứng có cảnh báo!' : (disk ? `Tốt (${disk})` : 'Chưa ghi nhận')),
              logicalVolumes: [],
              alerts: isLowRam ? [`Máy chỉ có ${ram} RAM, có thể chậm khi mở nhiều ứng dụng`] : [],
              isFallback: true,
          };

          const batInfo = hwHealth?.battery?.hasBattery ? hwHealth.battery : null;

          const renderDiskDiagnosticCard = (dc: any) => {
              const ds = dc.specs || {};
              const isCrit = dc.status === 'FAULTY' || ds.healthStatus === 'CRITICAL';
              const isWarn = !isCrit && ds.healthStatus === 'WARNING';
              const badTotal = (ds.reallocatedSectors || 0) + (ds.pendingSectors || 0) + (ds.uncorrectableSectors || 0);
              const issues: string[] = Array.isArray(ds.healthIssues) ? ds.healthIssues : [];
              const hasSmartData =
                  ds.smartSupported === true ||
                  ds.healthPercent != null ||
                  ds.temperatureC != null ||
                  ds.powerOnHours != null ||
                  ds.lifeRemainingPercent != null;

              return (
                  <div
                      key={dc.id}
                      className={`p-2 rounded border text-[11px] space-y-1 ${
                          isCrit
                              ? 'bg-red-50/90 border-red-200'
                              : isWarn
                              ? 'bg-amber-50/90 border-amber-200'
                              : 'bg-slate-50 border-slate-200'
                      }`}
                  >
                      <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 truncate" title={dc.name}>
                              💾 {dc.name} ({ds.sizeGB || '?'}GB {ds.type || ''})
                          </span>
                          <Tag
                              color={isCrit ? 'error' : isWarn ? 'warning' : 'success'}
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
                          <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-600">
                              {ds.healthPercent != null && (
                                  <span className={`px-1.5 py-0.5 rounded bg-white border font-semibold ${ds.healthPercent <= 50 ? 'text-red-600 border-red-200' : ds.healthPercent <= 80 ? 'text-amber-600 border-amber-200' : 'text-emerald-700 border-emerald-200'}`}>
                                      💚 {tr('Sức khỏe', 'Health', '健全性')}: {ds.healthPercent}%
                                  </span>
                              )}
                              {ds.temperatureC != null && (
                                  <span className={`px-1.5 py-0.5 rounded bg-white border ${ds.temperatureC >= 55 ? 'text-red-600 border-red-200 font-semibold' : ''}`}>
                                      🌡️ {ds.temperatureC}°C
                                  </span>
                              )}
                              {ds.lifeRemainingPercent != null && (
                                  <span className={`px-1.5 py-0.5 rounded bg-white border ${ds.lifeRemainingPercent <= 20 ? 'text-red-600 border-red-200 font-bold' : ds.lifeRemainingPercent <= 50 ? 'text-amber-600 border-amber-200 font-semibold' : 'text-emerald-700'}`}>
                                      🔋 {tr('Tuổi thọ SSD', 'SSD Life', 'SSD寿命')}: {ds.lifeRemainingPercent}%
                                  </span>
                              )}
                              {ds.powerOnHours != null && (
                                  <span className="px-1.5 py-0.5 rounded bg-white border">
                                      ⏱️ {Number(ds.powerOnHours).toLocaleString()} {tr('giờ', 'hrs', '時間')} ({(Number(ds.powerOnHours) / 8760).toFixed(1)} {tr('năm', 'yrs', '年')})
                                  </span>
                              )}
                              {ds.powerCycleCount != null && (
                                  <span className="px-1.5 py-0.5 rounded bg-white border">
                                      🔌 {Number(ds.powerCycleCount).toLocaleString()} {tr('lần bật', 'cycles', '回起動')}
                                  </span>
                              )}
                              {badTotal > 0 ? (
                                  <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-300 font-bold">
                                      💥 {tr('Bad Sector', 'Bad Sectors', '不良セクタ')}: 05={ds.reallocatedSectors || 0} / C5={ds.pendingSectors || 0} / C6={ds.uncorrectableSectors || 0}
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
                          <div className="text-[10px] text-slate-400 italic">
                              ℹ️ {tr('Chế độ cơ bản — chạy Agent với quyền Admin/SYSTEM để đọc chi tiết chip S.M.A.R.T', 'Basic mode — run Agent as Admin/SYSTEM to read hardware S.M.A.R.T', '基本モード（S.M.A.R.T取得には管理者/SYSTEM権限でAgentを実行）')}
                          </div>
                      )}

                      {issues.length > 0 && (
                          <div className="pt-1 border-t border-red-200/70 space-y-0.5 text-[11px] text-red-700 font-medium">
                              {issues.map((iss: string, i: number) => (
                                  <div key={i}>• {tDb(iss)}</div>
                              ))}
                          </div>
                      )}
                  </div>
              );
          };

          const diskPopoverContent = (
              <div className="text-xs min-w-[300px] max-w-[400px] space-y-2">
                  <div className="font-bold border-b pb-1 text-slate-800 flex items-center justify-between gap-2">
                      <span>🔍 {tr('Chẩn đoán Phần cứng Ổ cứng (S.M.A.R.T)', 'Storage Hardware Diagnostics (S.M.A.R.T)', 'ストレージ診断 (S.M.A.R.T)')}</span>
                  </div>
                  {diskComps.length > 0 ? (
                      <div className="space-y-1.5">{diskComps.map(renderDiskDiagnosticCard)}</div>
                  ) : (
                      <div className="text-gray-400 italic">{tr('Chưa có dữ liệu chi tiết từng ổ đĩa (cần chạy bản Agent mới).', 'No per-disk diagnostic data yet.', 'ディスク詳細データがありません。')}</div>
                  )}
                  {Array.isArray(hwHealth.logicalVolumes) && hwHealth.logicalVolumes.length > 0 && (
                      <div className="pt-1 border-t space-y-0.5 text-[11px]">
                          <div className="text-gray-400">{tr('Dung lượng các phân vùng', 'Logical Volumes', 'パーティション容量')}:</div>
                          {hwHealth.logicalVolumes.map((v: any, idx: number) => (
                              <div key={idx} className="flex justify-between">
                                  <span className="font-mono font-semibold">{v.drive}</span>
                                  <span className={v.status === 'CRITICAL' ? 'text-red-600 font-bold' : v.status === 'WARNING' ? 'text-amber-600' : 'text-emerald-700'}>
                                      {tr('Trống', 'Free', '空き')} {v.freeGB}/{v.totalGB} GB ({v.usedPercent}%)
                                  </span>
                              </div>
                          ))}
                      </div>
                  )}
              </div>
          );

          const batteryPopoverContent = batInfo ? (
              <div className="text-xs min-w-[240px] space-y-1.5">
                  <div className="font-bold border-b pb-1 text-emerald-700">
                      🔋 {tr('Tình trạng & Tuổi thọ Pin Laptop', 'Laptop Battery Health & Cycles', 'バッテリー寿命・充放電回数')}
                  </div>
                  <div className="flex justify-between gap-3">
                      <span className="text-gray-500">{tr('Tuổi thọ pin còn lại', 'Battery Health', 'バッテリー寿命')}:</span>
                      <b className={batInfo.status === 'CRITICAL' ? 'text-red-600' : batInfo.status === 'WARNING' ? 'text-amber-600' : 'text-emerald-600'}>
                          {batInfo.healthPercent != null ? `${batInfo.healthPercent}% (${tr('Chai', 'Wear', '劣化')} ${batInfo.wearLevelPercent}%)` : 'N/A'}
                      </b>
                  </div>
                  <div className="flex justify-between gap-3">
                      <span className="text-gray-500">{tr('Số chu kỳ sạc', 'Charge Cycles', '充放電回数')}:</span>
                      <b className="text-slate-800">
                          {batInfo.cycleCount != null ? `${batInfo.cycleCount} ${tr('lần sạc', 'cycles', '回')}` : 'N/A'}
                      </b>
                  </div>
                  {batInfo.designCapacityMWh > 0 && batInfo.fullChargeCapacityMWh > 0 && (
                      <div className="flex justify-between gap-3">
                          <span className="text-gray-500">{tr('Dung lượng thực / Gốc', 'Full / Design Cap', '満充電 / 設計容量')}:</span>
                          <span className="font-mono text-[11px] text-slate-700">
                              {batInfo.fullChargeCapacityMWh.toLocaleString()} / {batInfo.designCapacityMWh.toLocaleString()} mWh
                          </span>
                      </div>
                  )}
                  {batInfo.chargePercent != null && (
                      <div className="flex justify-between gap-3">
                          <span className="text-gray-500">{tr('Mức pin lúc quét', 'Current Charge', '現在の残量')}:</span>
                          <span>
                              {batInfo.chargePercent}% {batInfo.isCharging ? `⚡ (${tr('Đang sạc', 'Charging', '充電中')})` : `(${tr('Đang dùng pin', 'On Battery', 'バッテリー駆動')})`}
                          </span>
                      </div>
                  )}
                  {(batInfo.manufacturer || batInfo.name) && (
                      <div className="text-[11px] text-gray-400 pt-1 border-t">
                          {tr('Model pin', 'Battery Model', 'バッテリー型番')}: {batInfo.manufacturer ? `${batInfo.manufacturer} - ` : ''}{batInfo.name}
                      </div>
                  )}
              </div>
          ) : null;

          const healthPopoverContent = (
              <div className="text-xs min-w-[300px] max-w-[400px] space-y-1.5">
                  <div className="font-bold border-b pb-1 text-blue-700">
                      🩺 {tr('Chẩn đoán Sức khỏe CPU / RAM / Ổ cứng', 'Hardware Health Diagnostics (CPU/RAM/Disk)', 'ハードウェア診断 (CPU/RAM/ディスク)')} {batInfo ? `/ ${tr('Pin', 'Battery', '電池')}` : ''}
                  </div>
                  <div>
                      • <b>CPU:</b> {cpu || 'N/A'}{' '}
                      <Tag color={hwHealth.cpu?.status === 'CRITICAL' ? 'error' : hwHealth.cpu?.status === 'WARNING' ? 'warning' : 'success'} className="m-0 text-[10px]">
                          {hwHealth.cpu?.loadPercent != null ? `✓ ${tr('Tốt', 'Good', '正常')} (${tr('Tải', 'Load', '負荷')} ${hwHealth.cpu.loadPercent}% • ${hwHealth.cpu.cores}C/${hwHealth.cpu.threads}T)` : `✓ ${tr('Hoạt động tốt', 'Healthy', '正常稼働')}`}
                      </Tag>
                  </div>
                  <div>
                      • <b>RAM:</b>{' '}
                      {hwHealth.ram?.usedGB != null
                          ? `${tr('Đang dùng', 'Used', '使用中')} ${hwHealth.ram.usedGB}/${hwHealth.ram.totalGB} GB (${hwHealth.ram.usagePercent}% - ${tr('Trống', 'Free', '空き')} ${hwHealth.ram.freeGB} GB)`
                          : `${ram || 'N/A'} (${hwHealth.ram?.statusText ? tDb(hwHealth.ram.statusText) : tr('Ổn định', 'Stable', '安定')})`}
                  </div>
                  <div>
                      • <b>{tr('Ổ cứng (S.M.A.R.T)', 'Storage (S.M.A.R.T)', 'ストレージ (S.M.A.R.T)')}:</b>{' '}
                      <span className={hwHealth.diskStatus === 'CRITICAL' ? 'text-red-600 font-bold' : hwHealth.diskStatus === 'WARNING' ? 'text-amber-600 font-semibold' : 'text-emerald-700'}>
                          {hwHealth.diskText ? tDb(hwHealth.diskText) : 'S.M.A.R.T OK'}
                      </span>
                  </div>
                  {batInfo && (
                      <div>
                          • <b>{tr('Pin Laptop', 'Battery', 'バッテリー')}:</b>{' '}
                          <span className={batInfo.status === 'CRITICAL' ? 'text-red-600 font-bold' : batInfo.status === 'WARNING' ? 'text-amber-600 font-semibold' : 'text-emerald-700 font-medium'}>
                              {tr('Tuổi thọ', 'Health', '寿命')} {batInfo.healthPercent != null ? `${batInfo.healthPercent}% (${tr('Chai', 'Wear', '劣化')} ${batInfo.wearLevelPercent}%)` : 'N/A'}
                              {batInfo.cycleCount != null ? ` • ${batInfo.cycleCount} ${tr('lần sạc', 'cycles', '回')}` : ''}
                          </span>
                      </div>
                  )}
                  {diskComps.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                          {diskComps.map(renderDiskDiagnosticCard)}
                      </div>
                  )}
                  {Array.isArray(hwHealth.logicalVolumes) && hwHealth.logicalVolumes.length > 0 && (
                      <div className="pt-1 border-t space-y-0.5">
                          <div className="text-gray-400">{tr('Dung lượng các phân vùng', 'Logical Volumes', 'パーティション容量')}:</div>
                          {hwHealth.logicalVolumes.map((v: any, idx: number) => (
                              <div key={idx} className="flex justify-between">
                                  <span className="font-mono font-semibold">{v.drive}</span>
                                  <span className={v.status === 'CRITICAL' ? 'text-red-600 font-bold' : v.status === 'WARNING' ? 'text-amber-600' : 'text-emerald-700'}>
                                      {tr('Trống', 'Free', '空き')} {v.freeGB}/{v.totalGB} GB ({v.usedPercent}%)
                                  </span>
                              </div>
                          ))}
                      </div>
                  )}
                  {Array.isArray(hwHealth.alerts) && hwHealth.alerts.length > 0 && (
                      <div className="pt-1 border-t text-amber-700 space-y-0.5">
                          {hwHealth.alerts.map((al: string, idx: number) => (
                              <div key={idx}>⚠️ {tDb(al)}</div>
                          ))}
                      </div>
                  )}
              </div>
          );

          return (
             <div className="text-xs space-y-2">
                {cpu && <div className="truncate font-semibold text-slate-700 bg-slate-100 px-2 py-1 rounded" title={cpu}>CPU: {cpu}</div>}
                
                <div className="flex items-center gap-1.5 flex-wrap">
                    <Popover content={ramContent} title={null} placement="top">
                        <Tag color="blue" bordered={false} className="cursor-help m-0 hover:opacity-80 transition-opacity">RAM: {ramLabel}</Tag>
                    </Popover>
                    {Array.isArray(gpus) && gpus.length > 0 && (
                        <Popover content={gpuContent} title={null} placement="top">
                            <Tag color="volcano" bordered={false} className="cursor-help m-0 hover:opacity-80 transition-opacity">GPU</Tag>
                        </Popover>
                    )}
                    {batInfo && (
                        <Popover content={batteryPopoverContent} title={null} placement="top">
                            <Tag
                                color={batInfo.status === 'CRITICAL' ? 'error' : batInfo.status === 'WARNING' ? 'warning' : 'green'}
                                className="cursor-help m-0 text-[10px] font-medium"
                            >
                                {batInfo.status === 'CRITICAL' ? '🪫' : '🔋'} {tr('Pin', 'Bat', '電池')}{' '}
                                {batInfo.healthPercent != null ? `${batInfo.healthPercent}%` : ''}
                                {batInfo.cycleCount != null ? ` (${batInfo.cycleCount}${tr(' lần', 'c', '回')})` : ''}
                            </Tag>
                        </Popover>
                    )}
                    <Popover content={healthPopoverContent} title={null} placement="top">
                        <Tag
                            color={hwHealth.overallStatus === 'CRITICAL' ? 'error' : hwHealth.overallStatus === 'WARNING' ? 'warning' : 'success'}
                            className="cursor-help m-0 text-[10px]"
                        >
                            {hwHealth.overallStatus === 'CRITICAL'
                                ? `🚨 ${tr('Lỗi Phần cứng', 'HW Critical', 'ハード異常')}`
                                : hwHealth.overallStatus === 'WARNING'
                                ? `⚠️ ${tr('Cần chú ý (RAM/Ổ đĩa)', 'Attention (RAM/Disk)', '要注意 (RAM/Disk)')}`
                                : `✓ ${tr('Sức khỏe: Tốt', 'Health: Good', '健全性: 正常')}`}
                        </Tag>
                    </Popover>
                </div>

                {disk && (
                    <Popover content={diskPopoverContent} title={null} placement="top">
                        <div className="truncate text-slate-500 flex items-center gap-1.5 cursor-help hover:text-blue-600 transition-colors" title={tr('Di chuột để xem chẩn đoán chi tiết từng ổ cứng', 'Hover for per-disk S.M.A.R.T diagnostics', 'ホバーで各ディスクのS.M.A.R.T診断を表示')}>
                            <span>💾</span>
                            <span className="truncate">{disk}</span>
                            {hasFaultyDisk && <Tag color="error" className="m-0 text-[9px] leading-tight px-1 shrink-0">{tr('Lỗi ổ!', 'Fault!', '異常!')}</Tag>}
                            {!hasFaultyDisk && hasWarningDisk && <Tag color="warning" className="m-0 text-[9px] leading-tight px-1 shrink-0">{tr('Cảnh báo', 'Warn', '警告')}</Tag>}
                        </div>
                    </Popover>
                )}
                
                {record._count?.softwares ? (
                    <div 
                        className="inline-flex items-center gap-1.5 cursor-pointer bg-green-50 text-green-700 px-2 py-1 rounded hover:bg-green-100 transition-colors border border-green-200" 
                        onClick={() => handleViewSoftware(record)}
                    >
                        <Badge count={record._count.softwares} overflowCount={999} color="#52c41a" size="small" /> 
                        <span className="font-medium text-[11px]">{tr('Phần mềm đã cài', 'Installed Software', 'インストール済ソフト')}</span>
                    </div>
                ) : null}
             </div>
          );
      }
    },
    {
      title: tr('Màn hình & Ngoại vi', 'Monitors & Peripherals', 'モニター・周辺機器'),
      key: 'components',
      width: 240,
      render: (_, record) => {
          const comps = record.components || [];
          const monitors = comps.filter((c: any) => c.type === 'MONITOR');
          const peripherals = comps.filter((c: any) => ['MOUSE', 'KEYBOARD'].includes(c.type));

          if (monitors.length === 0 && peripherals.length === 0) return <span className="text-gray-300 italic text-xs">{tr('Không có thiết bị đi kèm', 'No attached peripherals', '付属機器なし')}</span>;

          return (
              <div className="text-xs flex flex-col gap-1.5">
                  {monitors.length > 0 && (
                      <div className="bg-blue-50/60 p-2 rounded-md border border-blue-100 space-y-1">
                          {monitors.map((m: any) => {
                              const specs: any = m.specs || {};
                              return (
                                  <div key={m.id} className="flex items-center gap-2">
                                      <FundProjectionScreenOutlined className="text-blue-500" />
                                      <span className="truncate flex-1 font-medium text-slate-700" title={m.name}>{m.name}</span>
                                      {specs.size && specs.size !== 'N/A' && <span className="text-[10px] bg-white text-gray-500 px-1 border rounded">{specs.size}</span>}
                                  </div>
                              );
                          })}
                      </div>
                  )}

                  {peripherals.length > 0 && (
                      <div className="pt-1 space-y-1">
                          {peripherals.map((p: any) => {
                              const isMouse = p.type === 'MOUSE';
                              const specs: any = p.specs || {};
                              const icon = isMouse ? <span title={tr('Chuột', 'Mouse', 'マウス')}>🖱️</span> : <span title={tr('Bàn phím', 'Keyboard', 'キーボード')}>⌨️</span>;
                              
                              return (
                                  <div key={p.id} className="flex items-center gap-2 text-slate-600 pl-1">
                                      {icon}
                                      <span className="truncate" title={p.name}>
                                          {specs.brand && specs.brand !== 'Unknown' ? <b className="text-slate-800">{specs.brand}</b> : ''} {p.name.replace(specs.brand, '').replace('Device', '').trim()}
                                      </span>
                                      {specs.connection && specs.connection.includes('Bluetooth') && <ThunderboltOutlined className="text-blue-500" title="Bluetooth" />}
                                  </div>
                              );
                          })}
                      </div>
                  )}
              </div>
          );
      }
    },
    {
        title: tr('Người dùng & Vị trí', 'User & Location', '利用者・設置場所'),
        key: 'management',
        width: 200,
        sorter: (a: any, b: any) => {
            const factoryA = a.factory?.name || "";
            const factoryB = b.factory?.name || "";
            return factoryA.localeCompare(factoryB, 'vi');
        },
        render: (_, record) => (
            <div className="text-xs space-y-2">
                {record.users && record.users.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                        {record.users.map((u) => (
                            <Tooltip key={u.id} title={`Email: ${u.email}`}>
                                <div className="flex items-center gap-1.5 bg-blue-50 text-blue-700 px-2 py-1 rounded border border-blue-100">
                                    <UserOutlined />
                                    <span className="truncate font-medium">{u.fullName}</span>
                                </div>
                            </Tooltip>
                        ))}
                    </div>
                ) : (
                    <Tag color="default" className="m-0 border-dashed text-gray-400">{tr('Chưa cấp phát', 'Unallocated', '未配布')}</Tag>
                )}

                {(record.factory || record.department) && (
                    <div className="bg-amber-50/80 p-2 rounded-md border border-amber-100 text-amber-800">
                        {record.factory && <div className="font-semibold truncate flex items-center gap-1.5"><span>🏭</span> {record.factory.name}</div>}
                        {record.department && <div className="mt-1 truncate text-[11px] text-amber-700/80 flex items-center gap-1.5"><span>🏢</span> {record.department.name}</div>}
                    </div>
                )}
            </div>
        )
    },
    {
      title: tr('Trạng thái', 'Status', 'ステータス'),
      key: 'status',
      width: 120,
      align: 'center',
      render: (_, record) => (
         <div className="flex flex-col items-center gap-2">
            {(() => {
                const colors: Record<string, string> = { NEW: 'success', IN_USE: 'processing', BROKEN: 'error', REPAIR: 'warning', DISPOSED: 'default' };
                const textMap: Record<string, string> = {
                  NEW: tr('Mới', 'New', '新規'),
                  IN_USE: tr('Đang dùng', 'In Use', '使用中'),
                  BROKEN: tr('Hỏng', 'Broken', '故障中'),
                  REPAIR: tr('Sửa chữa', 'Repair', '修理中'),
                  DISPOSED: tr('Thanh lý', 'Disposed', '廃棄済'),
                };
                return <Badge status={colors[record.status] as any} text={<span className="font-semibold text-xs text-slate-700">{textMap[record.status] || record.status}</span>} />
            })()}
            <div className="text-[10px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full w-max">
               {record.lastSeen ? <Tooltip title={new Date(record.lastSeen).toLocaleString(dateLocale)}><span>{new Date(record.lastSeen).toLocaleDateString(dateLocale)}</span></Tooltip> : 'Offline'}
            </div>
         </div>
      )
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      key: 'action',
      width: 100,
      fixed: isTabletOrMobile ? undefined : 'right',
      align: 'center',
      render: (_, record) => (
        <div className="flex flex-col gap-2 items-center">
          {hasPermission('ITAM_MAINTENANCE') && (
              <Tooltip title={tr('Bảo trì / Sửa chữa', 'Maintenance / Repair', '保守・修理')}>
                  <Button size="small" type="dashed" className="w-full text-orange-500 border-orange-200 hover:bg-orange-50 flex justify-center items-center" icon={<ToolOutlined />} onClick={() => handleOpenMaintenance(record)} />
              </Tooltip>
          )}
          <Space size="small">
              <Tooltip title={tr('In tem QR thiết bị này', 'Print QR label', 'QRラベル印刷')}>
                  <Button size="small" type="text" className="text-indigo-600 hover:bg-indigo-50" icon={<QrcodeOutlined />} onClick={() => handleOpenBatchPrintQR([record])} />
              </Tooltip>
              {hasPermission('ITAM_ASSET_UPDATE') && (
                  <Tooltip title={tr('Chỉnh sửa', 'Edit', '編集')}>
                      <Button size="small" type="text" className="text-blue-600 hover:bg-blue-50" icon={<EditOutlined />} onClick={() => { setEditingItem(record); setIsModalOpen(true); }} />
                  </Tooltip>
              )}
              {hasPermission('ITAM_ASSET_DELETE') && (
                  <Tooltip title={tr('Xóa', 'Delete', '削除')}>
                      <Popconfirm title={tr('Xóa thiết bị này?', 'Delete this device?', 'この機器を削除しますか？')} description={tr('Hành động này không thể hoàn tác.', 'This action cannot be undone.', 'この操作は取り消せません。')} onConfirm={() => handleDelete(record.id)}>
                          <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                  </Tooltip>
              )}
          </Space>
        </div>
      )
    }
  ];

  return (
    <div className="h-full flex flex-col">
      
      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-4">
         <div className="flex items-center gap-3">
            <div className="bg-blue-50 p-2 rounded-lg border border-blue-100">
                <DesktopOutlined className="text-blue-600 text-xl" />
            </div>
            <div>
                <h2 className="text-lg font-bold text-slate-800 m-0 leading-none">{tr('Máy tính & Server', 'PCs & Servers', 'PC・サーバー一覧')}</h2>
                <div className="flex items-center gap-2 mt-1.5">
                    <Badge status={isConnected ? "success" : "default"} />
                    <span className="text-xs text-gray-500">{isConnected ? tr('Kết nối Realtime', 'Realtime Connected', 'リアルタイム接続中') : tr('Mất kết nối', 'Disconnected', '切断中')}</span>
                    <span className="text-gray-300 text-xs">|</span>
                    <span className="text-xs text-slate-500 font-medium">
                        {tr('Hiển thị', 'Showing', '表示中')}: <b>{filteredData.length}</b> / {data.length} {tr('thiết bị', 'devices', '台')}
                    </span>
                </div>
            </div>
         </div>
         
         <div className="flex flex-col sm:flex-row flex-wrap w-full lg:w-auto gap-2.5">
            <Input
                placeholder={tr('Tìm tên máy, phòng ban, IP, người dùng...', 'Search hostname, dept, IP, user...', '端末名・部署・IP・利用者で検索...')} 
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                prefix={<SearchOutlined className="text-gray-400" />}
                className="w-full sm:w-60"
                allowClear
            />

            <Select
                value={selectedFactoryFilter}
                onChange={(val) => {
                    setSelectedFactoryFilter(val);
                    setSelectedDeptFilter('ALL');
                }}
                className="w-full sm:w-40"
                options={[
                    { value: 'ALL', label: `🏭 ${tr('Tất cả Nhà máy', 'All Factories', '全工場')}` },
                    ...factoryOptions.map((f) => ({ value: f, label: `${tr('Nhà máy', 'Factory', '工場')}: ${f}` })),
                ]}
            />

            <Select
                showSearch
                optionFilterProp="label"
                value={selectedDeptFilter}
                onChange={(val) => setSelectedDeptFilter(val)}
                className="w-full sm:w-48"
                placeholder={`🏢 ${tr('Chọn Phòng ban', 'Select Department', '部署を選択')}`}
                options={[
                    { value: 'ALL', label: `🏢 ${tr('Tất cả Phòng ban', 'All Departments', '全部署')}` },
                    ...departmentOptions.map((d) => ({ value: d, label: `${tr('Phòng', 'Dept', '部署')}: ${d}` })),
                ]}
            />
            
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <Tooltip title={tr('Tải bộ cài Agent tự động gửi cấu hình cho máy không Join Domain (Win 7/10/11 & Ubuntu)', 'Download Auto-Sync Agent Installer (Win 7/10/11 & Ubuntu)', '自動同期エージェントインストーラー（Win/Ubuntu）')}>
                    <Button
                        icon={<DownloadOutlined />}
                        onClick={() => setAgentInstallerModalOpen(true)}
                        className="flex-shrink-0 text-amber-700 border-amber-300 bg-amber-50 hover:bg-amber-100"
                    >
                        {tr('Bộ cài Agent', 'Agent Installer', 'エージェント導入')}
                    </Button>
                </Tooltip>

                <Tooltip title={tr('Quét mã QR trên thiết bị bằng Camera điện thoại / Máy quét', 'Scan device QR code via Camera / USB Scanner', 'カメラ・スキャナーで機器のQRを読み取り')}>
                    <Button
                        icon={<ScanOutlined />}
                        onClick={() => setQrScannerOpen(true)}
                        className="flex-shrink-0 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                    >
                        {tr('Quét QR', 'Scan QR', 'QR読取')}
                    </Button>
                </Tooltip>

                <Tooltip title={tr('In tem QR hàng loạt cho các máy đã chọn (hoặc toàn bộ danh sách)', 'Batch print QR labels for selected devices', '選択した端末のQRラベルを一括印刷')}>
                    <Button
                        icon={<PrinterOutlined />}
                        onClick={() => handleOpenBatchPrintQR()}
                        className="flex-shrink-0 text-purple-600 border-purple-200 hover:bg-purple-50"
                    >
                        {tr('In tem QR', 'Print QR', 'QR印刷')} {selectedRowKeys.length > 0 ? `(${selectedRowKeys.length})` : ''}
                    </Button>
                </Tooltip>

                <Tooltip title={tr('Xuất dữ liệu Excel (.xlsx)', 'Export to Excel (.xlsx)', 'Excel出力 (.xlsx)')}>
                    <Button 
                        icon={<FileExcelOutlined />} 
                        onClick={exportToExcel}
                        className="flex-shrink-0 text-green-600 border-green-200 hover:bg-green-50"
                    >
                        {tr('Xuất Excel', 'Export Excel', 'Excel出力')}
                    </Button>
                </Tooltip>

                <Tooltip title={tr('Tải lại dữ liệu', 'Refresh data', '再読み込み')}>
                    <Button 
                        icon={<ReloadOutlined />} 
                        onClick={() => fetchData()} 
                        className="flex-shrink-0"
                    />
                </Tooltip>
                
                {hasPermission('ITAM_ASSET_CREATE') && (
                    <Button 
                        type="primary" 
                        icon={<PlusOutlined />} 
                        onClick={() => { setEditingItem(null); setIsModalOpen(true); }}
                        className="flex-1 sm:flex-none"
                    >
                        {tr('Thêm thiết bị', 'Add Device', '機器追加')}
                    </Button>
                )}
            </div>
         </div>
      </div>

      {/* TABLE SECTION */}
      <div className="flex-1 pb-4">
          <Table 
            rowSelection={{
              selectedRowKeys,
              onChange: (keys) => setSelectedRowKeys(keys),
            }}
            columns={columns} 
            dataSource={filteredData} 
            rowKey="id" 
            loading={loading} 
            scroll={{ x: 1200, y: isTabletOrMobile ? undefined : 'calc(100vh - 340px)' }} 
            pagination={{ 
                defaultPageSize: 20, 
                showSizeChanger: true, 
                showTotal: (total) => <span className="font-medium text-blue-600">{tr(`Tổng số ${total} thiết bị`, `Total ${total} devices`, `合計 ${total} 台`)}</span>,
                style: { marginTop: '16px', marginBottom: '0px' } 
            }}
            size="small"
            className="ant-table-striped"
            rowClassName={() => "hover:bg-slate-50/80 transition-colors"}
          />
      </div>

      {/* MODALS & DRAWERS */}
      <AssetForm open={isModalOpen} onCancel={() => setIsModalOpen(false)} onSuccess={() => { setIsModalOpen(false); fetchData(); }} initialValues={editingItem} />
      <AssetSoftwareDrawer open={softwareDrawerOpen} asset={selectedAsset} onClose={() => setSoftwareDrawerOpen(false)} />
      <AssetMaintenanceDrawer open={maintenanceDrawerOpen} asset={maintenanceAsset} onClose={() => setMaintenanceDrawerOpen(false)} />

      {/* MODAL QUÉT QR BẰNG ĐIỆN THOẠI / MÁY QUÉT USB */}
      <QRScannerModal
        isOpen={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onScanSuccess={handleQRScanSuccess}
      />

      {/* MODAL THAO TÁC NHANH KHI QUÉT QR */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-blue-700">
            <QrcodeOutlined />
            <span>{tr('Hồ sơ Thiết bị & Phần mềm (Quét QR)', 'Device & Software Profile (QR Scan)', '機器・ソフト詳細（QRスキャン）')}</span>
          </div>
        }
        open={!!scannedAsset}
        onCancel={() => setScannedAsset(null)}
        width={680}
        footer={null}
      >
        {scannedAsset && (
          <div className="space-y-3">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
              <div className="sm:col-span-2 flex items-center justify-between border-b pb-2 mb-1">
                <span className="text-base font-bold text-slate-800 font-mono">
                  {scannedAsset.name}{' '}
                  <Tag color="blue">{scannedAsset.type?.name || 'PC'}</Tag>
                </span>
                <Button
                  size="small"
                  type="link"
                  onClick={() => window.open(`/qr/asset/${encodeURIComponent(scannedAsset.name)}`, '_blank')}
                >
                  {tr('Mở trang Hồ sơ đầy đủ ↗', 'Open Full Profile ↗', '詳細ページを開く ↗')}
                </Button>
              </div>
              <div>
                <b>{tr('Hãng / Model', 'Brand / Model', 'メーカー・型番')}:</b> {scannedAsset.manufacturer || '-'}{' '}
                {scannedAsset.modelName || ''}
              </div>
              <div>
                <b>Serial Number:</b>{' '}
                <span className="font-mono">{scannedAsset.serialNumber || 'N/A'}</span>
              </div>
              <div>
                <b>{tr('Hệ điều hành', 'OS', 'OS')}:</b> {scannedAsset.osName || 'N/A'}
              </div>
              <div>
                <b>IP / MAC:</b>{' '}
                <span className="font-mono">{scannedAsset.ipAddress || 'N/A'}</span>
              </div>
              <div>
                <b>{tr('Người dùng', 'User', '利用者')}:</b>{' '}
                {scannedAsset.users?.map((u) => u.fullName).join(', ') ||
                  scannedAsset.domainUser ||
                  tr('Chưa cấp phát', 'Unallocated', '未配布')}
              </div>
              <div>
                <b>{tr('Vị trí', 'Location', '設置場所')}:</b> {scannedAsset.factory?.name || '-'}{' '}
                {scannedAsset.department ? `/ ${scannedAsset.department.name}` : ''}
              </div>
              <div>
                <b>CPU:</b> {(scannedAsset.customSpecs as any)?.cpu || 'N/A'}
              </div>
              <div>
                <b>{tr('RAM / Ổ cứng', 'RAM / Disk', 'RAM / ストレージ')}:</b> {(scannedAsset.customSpecs as any)?.ram || 'N/A'} •{' '}
                {(scannedAsset.customSpecs as any)?.disk || 'N/A'}
              </div>
            </div>

            {/* DANH SÁCH PHẦN MỀM ĐÃ CÀI TRÊN MÁY */}
            {Array.isArray((scannedAsset as any).softwares) && (
              <div className="border rounded-lg p-2.5 bg-white">
                <div className="font-bold text-xs sm:text-sm text-emerald-700 mb-2 flex items-center justify-between">
                  <span>💿 {tr('Phần mềm đang cài đặt trên máy', 'Installed Software', 'インストール済みソフト')} ({(scannedAsset as any).softwares.length})</span>
                </div>
                <div className="max-h-52 overflow-y-auto divide-y text-xs">
                  {(scannedAsset as any).softwares.map((sw: any, idx: number) => (
                    <div key={sw.id || idx} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800">{sw.name}</span>
                      <Tag color="geekblue" className="m-0 font-mono text-[10px]">
                        {sw.version || '-'}
                      </Tag>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <Button
                type="primary"
                icon={<ToolOutlined />}
                className="bg-orange-500 hover:!bg-orange-600 border-none"
                onClick={() => {
                  const target = scannedAsset;
                  setScannedAsset(null);
                  handleOpenMaintenance(target);
                }}
              >
                {tr('Lịch sử / Bảo trì', 'Maintenance Log', '保守・履歴')}
              </Button>
              <Button
                icon={<AuditOutlined />}
                onClick={() => {
                  const target = scannedAsset;
                  setScannedAsset(null);
                  handleViewSoftware(target);
                }}
              >
                {tr('Chi tiết Phần mềm', 'Software Details', 'ソフト詳細')}
              </Button>
              <Button
                icon={<EditOutlined />}
                onClick={() => {
                  const target = scannedAsset;
                  setScannedAsset(null);
                  setEditingItem(target);
                  setIsModalOpen(true);
                }}
              >
                {tr('Chỉnh sửa máy', 'Edit Device', '機器を編集')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL XEM TRƯỚC & IN TEM QR HÀNG LOẠT */}
      <Modal
        title={
          <div className="flex items-center gap-2">
            <QrcodeOutlined className="text-purple-600" />
            <span>{tr('In tem QR Tài sản ITAM', 'Print ITAM QR Labels', 'ITAM QRラベル一括印刷')} ({qrAssetsToPrint.length})</span>
          </div>
        }
        open={qrPrintModalOpen}
        onCancel={() => setQrPrintModalOpen(false)}
        width={840}
        footer={[
          <Button key="cancel" onClick={() => setQrPrintModalOpen(false)}>
            {tr('Đóng', 'Close', '閉じる')}
          </Button>,
          <Button
            key="ptouch"
            icon={<FileExcelOutlined />}
            onClick={handleExportPtouchExcel}
            className="text-emerald-700 border-emerald-300 bg-emerald-50 hover:!bg-emerald-100"
          >
            {tr('Xuất file cho P-touch Editor (.xlsx)', 'Export for P-touch Editor (.xlsx)', 'P-touch Editor用Excel出力 (.xlsx)')}
          </Button>,
          <Button
            key="print"
            type="primary"
            icon={<PrinterOutlined />}
            onClick={handleExecutePrintQR}
            className="bg-purple-600 hover:!bg-purple-500 border-none"
          >
            {tr(`In ${qrAssetsToPrint.length} Tem Ngay`, `Print ${qrAssetsToPrint.length} Labels`, `${qrAssetsToPrint.length}枚を今すぐ印刷`)}
          </Button>,
        ]}
      >
        <div className="space-y-3 mb-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="font-bold text-slate-700">{tr('Chọn khổ giấy / nhãn in', 'Label / Paper Format', '用紙・ラベルサイズ選択')}:</span>
            <Radio.Group
              value={qrLayoutMode}
              onChange={(e) => setQrLayoutMode(e.target.value)}
              buttonStyle="solid"
              size="small"
            >
              <Radio.Button value="TAPE_24mm_2UP">
                🏷️ {tr('Nhãn 24mm (Ghép 2 tem/dải - Tiết kiệm 50% băng)', '24mm Tape (2-Up - Save 50% tape)', '24mmテープ（2面付・50%節約）')}
              </Radio.Button>
              <Radio.Button value="TAPE_24mm_1UP">
                🏷️ {tr('Nhãn 24mm (1 tem kèm Cấu hình đầy đủ)', '24mm Tape (1-Up Full Specs)', '24mmテープ（1面・スペック付）')}
              </Radio.Button>
              <Radio.Button value="THERMAL_50x30">
                {tr('Tem 50x30mm', '50x30mm Thermal', '50x30mmラベル')}
              </Radio.Button>
              <Radio.Button value="A4_GRID">
                {tr('Giấy A4 (3 cột)', 'A4 Sheet (3 cols)', 'A4用紙（3列）')}
              </Radio.Button>
            </Radio.Group>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-200">
            <span className="font-semibold text-slate-600 shrink-0">
              {tr('Địa chỉ Server trong Mã QR', 'Server URL encoded in QR', 'QRに埋め込むサーバーURL')}:
            </span>
            <Input
              size="small"
              value={qrBaseUrl}
              onChange={(e) => setQrBaseUrl(e.target.value)}
              placeholder="http://192.168.20.17:90"
              className="flex-1"
            />
          </div>

          {(qrLayoutMode === 'TAPE_24mm_2UP' || qrLayoutMode === 'TAPE_24mm_1UP') && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-lg text-[11px] leading-relaxed">
              ✓ <b>{tr('Đã khóa Khổ ngang (Landscape) chuẩn cho máy Brother PT-E500:', 'Landscape locked for Brother PT-E500:', 'Brother PT-E500向け横向き印刷ロック済：')}</b>{' '}
              {qrLayoutMode === 'TAPE_24mm_2UP'
                ? tr(
                    `Chế độ Ghép 2 tem/dải tự động xếp 2 máy lên mỗi dải băng 100mm, giảm từ ${qrAssetsToPrint.length} xuống ${Math.ceil(qrAssetsToPrint.length / 2)} dải!`,
                    `2-Up mode places 2 labels per 100mm strip (${qrAssetsToPrint.length} labels -> ${Math.ceil(qrAssetsToPrint.length / 2)} strips)!`,
                    `2面付モードで100mmテープに2台分を配置（${qrAssetsToPrint.length}枚 → ${Math.ceil(qrAssetsToPrint.length / 2)}本に削減）！`
                  )
                : tr(
                    'Chế độ 1 tem kèm Cấu hình in đầy đủ Mã QR, Tên máy, Serial, Phòng ban bên trái và CPU, RAM, Ổ cứng, Người dùng bên phải!',
                    '1-Up Full Specs prints QR, Hostname, Serial, Dept on the left and CPU, RAM, Disk, User on the right!',
                    '1面スペック付モードは左側にQR・端末名・SN・部署、右側にCPU・RAM・ディスク・利用者を印字します！'
                  )}
            </div>
          )}
        </div>

        <div
          ref={qrPrintAreaRef}
          className="qr-print-area max-h-[420px] overflow-y-auto p-3 bg-white border rounded-lg grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3"
        >
          {qrAssetsToPrint.map((asset) => {
            const specs: any = asset.customSpecs || {};
            const userStr =
              asset.users?.map((u) => u.fullName).join(', ') ||
              asset.domainUser ||
              'Chưa cấp phát';
            const locStr = [asset.factory?.name, asset.department?.name]
              .filter(Boolean)
              .join(' • ');
            return (
              <div
                key={asset.id}
                className="qr-label-card border border-dashed border-gray-300 rounded-lg p-2.5 flex items-center gap-3 bg-white"
              >
                <div className="qr-svg-wrap flex-shrink-0">
                  <QRCodeSVG
                    value={getAssetQrValue(asset)}
                    size={76}
                    level="M"
                  />
                </div>
                <div className="qr-info flex-1 min-w-0">
                  <div className="qr-company text-[10px] font-bold text-blue-700 uppercase">
                    {branding.qrLabelHeader}
                  </div>
                  <div className="qr-hostname text-sm font-extrabold font-mono text-slate-900 truncate">
                    {asset.name}
                  </div>
                  <div className="qr-meta text-[11px] text-gray-600 truncate">
                    SN: {asset.serialNumber || 'N/A'}
                  </div>
                  <div className="qr-meta text-[11px] text-gray-500 truncate">
                    {locStr || asset.modelName || 'ITAM'}
                  </div>
                </div>
                <div className="qr-specs-extra hidden">
                  <div>
                    <b>CPU:</b> {specs.cpu || 'N/A'}
                  </div>
                  <div>
                    <b>RAM:</b> {specs.ram || 'N/A'} {specs.disk ? `• ${specs.disk}` : ''}
                  </div>
                  <div>
                    <b>IP:</b> {asset.ipAddress || 'N/A'}
                  </div>
                  <div>
                    <b>User:</b> {userStr}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Modal>

      {/* MODAL TẢI & CÀI ĐẶT TỰ ĐỘNG AGENT */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-amber-700 font-bold">
            <DownloadOutlined />
            <span>{tr('Bộ cài Tự động Đồng bộ cho máy KHÔNG Join Domain (Workgroup)', 'Auto-Sync Agent Installer (Workgroup / Non-Domain)', '自動同期エージェント導入（Workgroup / 非ドメイン端末向け）')}</span>
          </div>
        }
        open={agentInstallerModalOpen}
        onCancel={() => setAgentInstallerModalOpen(false)}
        width={720}
        footer={[
          <Button key="close" type="primary" onClick={() => setAgentInstallerModalOpen(false)}>
            {tr('Đã hiểu & Đóng', 'Got it & Close', '閉じる')}
          </Button>,
        ]}
      >
        <div className="space-y-4 text-xs sm:text-sm">
          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 space-y-1">
            <div>
              💡 <b>{tr('Giải pháp 1-Click cho cả mạng LAN & VPS bên ngoài:', 'One-Click Setup for LAN & External VPS:', 'LAN・外部VPS両対応 1-Click導入：')}</b>{' '}
              {tr(
                'Chạy bộ cài 1 lần với quyền Admin/root. Bộ cài đã nhúng sẵn địa chỉ máy chủ hiện tại và cho phép bạn bấm Enter để dùng ngay HOẶC gõ trực tiếp IP / Tên miền VPS mới ngay trong lúc cài (lưu vào agent.conf, không mất khi cập nhật).',
                'Run once with Admin/root privileges. It comes pre-filled with this server address—just press Enter to accept OR enter any other IP / VPS HTTPS domain right during installation.',
                '管理者/root権限で1回実行するだけ。既定のサーバーURLでそのままEnter、または実行時に別のIPやVPSのHTTPSドメインを直接入力できます。'
              )}
            </div>
            <div className="text-xs opacity-90">
              🌐 {tr('Địa chỉ nhúng mặc định:', 'Default embedded address:', '既定の接続先：')}{' '}
              <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-900/70">
                {branding.publicUrl && !/localhost|127\.0\.0\.1/i.test(branding.publicUrl) ? branding.publicUrl : window.location.origin}
              </code>
            </div>
          </div>

          {/* 1. WINDOWS 7 / 10 / 11 */}
          <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 dark:border-slate-700 space-y-2.5">
            <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
              <span>🪟 {tr('Cách 1: Cho máy Windows 7, Windows 10, Windows 11', 'Option 1: Windows 7 / 10 / 11 Endpoints', '方法1：Windows 7 / 10 / 11 端末向け')}</span>
              <Tag color="blue">{tr('Cho phép nhập IP / VPS khi cài', 'Interactive IP / VPS setup', '導入時にIP/VPS設定可能')}</Tag>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="primary"
                icon={<DownloadOutlined />}
                href="/agent/cai_dat_tu_dong_windows.bat"
                download="cai_dat_tu_dong_windows.bat"
              >
                {tr('1. Bộ cài Win 10/11 (PowerShell)', '1. Win 10/11 Installer (PowerShell)', '1. Win 10/11用インストーラー')}
              </Button>
              <Button
                icon={<DownloadOutlined />}
                href="/agent/cai_dat_win7_win8.bat"
                download="cai_dat_win7_win8.bat"
              >
                {tr('2. Bộ cài Win 7/8 (VBScript)', '2. Win 7/8 Installer (VBScript)', '2. Win 7/8用インストーラー')}
              </Button>
              <Button
                icon={<DownloadOutlined />}
                href="/agent/powershell_phancung.ps1"
                download="powershell_phancung.ps1"
              >
                {tr('Script lẻ (.ps1)', 'Standalone Script (.ps1)', '単体スクリプト (.ps1)')}
              </Button>
            </div>

            <div className="pt-1">
              <div className="text-xs font-semibold text-gray-500 mb-1">
                {tr('Hoặc mở Command Prompt (Admin) và dán 1 dòng lệnh (hỗ trợ cả HTTP LAN & HTTPS VPS):', 'Or run this 1-line command in Command Prompt (Admin) (LAN & HTTPS VPS ready):', 'または管理者コマンドプロンプトで以下の1行を実行（LAN・HTTPS VPS対応）：')}
              </div>
              <div className="flex items-center gap-2 bg-slate-900 text-emerald-400 p-2 rounded font-mono text-xs overflow-x-auto">
                <code className="flex-1 whitespace-nowrap">
                  {`powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=3072;$wc=New-Object System.Net.WebClient;$wc.DownloadFile('${window.location.origin}/agent/cai_dat_tu_dong_windows.bat', '$env:TEMP\\install_itam.bat');Start-Process '$env:TEMP\\install_itam.bat' -Verb RunAs"`}
                </code>
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=3072;$wc=New-Object System.Net.WebClient;$wc.DownloadFile('${window.location.origin}/agent/cai_dat_tu_dong_windows.bat', '$env:TEMP\\install_itam.bat');Start-Process '$env:TEMP\\install_itam.bat' -Verb RunAs"`
                    );
                    message.success(tr('Đã sao chép lệnh cài đặt tự động cho Windows!', 'Copied Windows installer command!', 'Windows導入コマンドをコピーしました！'));
                  }}
                >
                  {tr('Copy', 'Copy', 'コピー')}
                </Button>
              </div>
            </div>
          </div>

          {/* 2. UBUNTU / LINUX */}
          <div className="p-3.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 dark:border-slate-700 space-y-2.5">
            <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
              <span>🐧 {tr('Cách 2: Cho máy trạm / Server chạy Ubuntu / Debian Linux', 'Option 2: Ubuntu / Debian Linux Workstations & Servers', '方法2：Ubuntu / Debian Linux 端末・サーバー向け')}</span>
              <Tag color="orange">{tr('Hỏi IP/VPS + tự động Cronjob', 'Interactive IP/VPS + Auto Cronjob', 'IP/VPS設定＋自動Cron')}</Tag>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                icon={<DownloadOutlined />}
                href="/agent/cai_dat_tu_dong_ubuntu.sh"
                download="cai_dat_tu_dong_ubuntu.sh"
              >
                {tr('Tải cai_dat_tu_dong_ubuntu.sh', 'Download Ubuntu Installer (.sh)', 'Ubuntu用インストーラー (.sh)')}
              </Button>
              <Button
                icon={<DownloadOutlined />}
                href="/agent/ubuntu_agent.sh"
                download="ubuntu_agent.sh"
              >
                {tr('Tải ubuntu_agent.sh', 'Download ubuntu_agent.sh', 'ubuntu_agent.sh 単体')}
              </Button>
            </div>

            <div>
              <div className="text-xs font-semibold text-gray-500 mb-1">
                {tr('Hoặc mở Terminal trên Ubuntu và dán 1 dòng lệnh:', 'Or paste this 1-line command in Ubuntu Terminal:', 'またはUbuntuターミナルで以下の1行を実行：')}
              </div>
              <div className="flex items-center gap-2 bg-slate-900 text-amber-300 p-2 rounded font-mono text-xs overflow-x-auto">
                <code className="flex-1 whitespace-nowrap">
                  {`curl -fsSL ${window.location.origin}/agent/cai_dat_tu_dong_ubuntu.sh | sudo bash`}
                </code>
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `curl -fsSL ${window.location.origin}/agent/cai_dat_tu_dong_ubuntu.sh | sudo bash`
                    );
                    message.success(tr('Đã sao chép lệnh cài đặt tự động cho Ubuntu!', 'Copied Ubuntu installer command!', 'Ubuntu導入コマンドをコピーしました！'));
                  }}
                >
                  {tr('Copy', 'Copy', 'コピー')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AssetList;
