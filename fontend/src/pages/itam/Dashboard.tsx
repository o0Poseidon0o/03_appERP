import { useEffect, useState } from 'react';
import {
  Card,
  Spin,
  Typography,
  Tag,
  Empty,
  message,
  Modal,
  Table,
  Button,
  Badge,
  Input,
  Progress,
  Select,
  Tooltip as AntTooltip,
} from 'antd';
import {
  AppstoreOutlined,
  AlertOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  LaptopOutlined,
  UserOutlined,
  FileExcelOutlined,
  ToolOutlined,
  SearchOutlined,
  ReloadOutlined,
  WifiOutlined,
  DisconnectOutlined,
  HddOutlined,
  DesktopOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  RightOutlined,
  WindowsOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  LabelList,
} from 'recharts';

import { useSocket } from '../../contexts/SocketContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import axiosClient from '../../api/axiosClient';

const { Title, Text } = Typography;

const STATUS_COLOR_MAP: Record<string, string> = {
  IN_USE: '#10b981',
  NEW: '#3b82f6',
  REPAIR: '#f59e0b',
  BROKEN: '#ef4444',
  STORAGE: '#6366f1',
  LIQUIDATED: '#94a3b8',
  LOST: '#dc2626',
};

const FALLBACK_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

type ModalType =
  | 'BROKEN'
  | 'LOW_RAM'
  | 'UPGRADE'
  | 'OFFLINE'
  | 'HEALTH'
  | 'UNLICENSED'
  | 'FACTORY_DEPT'
  | null;

const Dashboard = () => {
  const { isDarkMode } = useTheme();
  const [loading, setLoading] = useState(true);

  const chartGridStroke = isDarkMode ? '#334155' : '#f1f5f9';
  const chartTickFill = isDarkMode ? '#cbd5e1' : '#475569';
  const chartLabelFill = isDarkMode ? '#e2e8f0' : '#334155';
  const chartCursorFill = isDarkMode ? 'rgba(51, 65, 85, 0.45)' : '#f8fafc';
  const chartTooltipStyle: React.CSSProperties = isDarkMode
    ? {
        borderRadius: '10px',
        border: '1px solid #334155',
        backgroundColor: '#0f172a',
        color: '#f1f5f9',
        boxShadow: '0 8px 24px rgb(0 0 0 / 0.45)',
      }
    : {
        borderRadius: '10px',
        border: 'none',
        boxShadow: '0 4px 12px rgb(0 0 0 / 0.1)',
      };
  const chartTooltipItemStyle: React.CSSProperties = {
    color: isDarkMode ? '#f1f5f9' : '#0f172a',
  };
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [selectedFactory, setSelectedFactory] = useState<string>('ALL');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const navigate = useNavigate();
  const { tr, tDb, dateLocale } = useLanguage();

  const { socket, isConnected } = useSocket();

  const [modalConfig, setModalConfig] = useState<{
    open: boolean;
    title: string;
    data: any[];
    type: ModalType;
  }>({
    open: false,
    title: '',
    data: [],
    type: null,
  });

  const [modalSearchText, setModalSearchText] = useState('');

  const fetchStats = async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const res = await axiosClient.get('/dashboard/stats');
      setStats(res.data.data);
    } catch (error: any) {
      console.error('Lỗi tải dashboard:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStats();

    if (socket && isConnected) {
      const handleAssetUpdate = () => fetchStats();

      const handleHardwareAlert = (data: any) => {
        message.warning(data.message);
        fetchStats();
      };

      socket.on('asset_updated', handleAssetUpdate);
      socket.on('hardware_alert', handleHardwareAlert);

      return () => {
        socket.off('asset_updated', handleAssetUpdate);
        socket.off('hardware_alert', handleHardwareAlert);
      };
    }
  }, [socket, isConnected]);

  const showDetails = (type: ModalType) => {
    setModalSearchText('');

    if (type === 'BROKEN') {
      setModalConfig({
        open: true,
        title: tr('Danh sách thiết bị Đang hỏng / Sửa chữa', 'Broken / Under Repair Devices', '故障・修理中の機器一覧'),
        data: stats?.lists?.broken || [],
        type: 'BROKEN',
      });
    } else if (type === 'LOW_RAM') {
      setModalConfig({
        open: true,
        title: tr('Danh sách thiết bị đề xuất nâng cấp (RAM < 8GB)', 'Upgrade Recommended Devices (RAM < 8GB)', 'アップグレード推奨機器一覧 (RAM 8GB未満)'),
        data: stats?.lists?.lowRam || [],
        type: 'LOW_RAM',
      });
    } else if (type === 'UPGRADE') {
      setModalConfig({
        open: true,
        title: tr('Lịch sử biến động & Thay đổi phần cứng (60 ngày gần nhất)', 'Hardware Change History (Last 60 Days)', 'ハードウェア構成変更履歴（過去60日間）'),
        data: stats?.lists?.upgraded || [],
        type: 'UPGRADE',
      });
    } else if (type === 'OFFLINE') {
      setModalConfig({
        open: true,
        title: tr('Danh sách máy tính Mất kết nối Agent (> 7 ngày chưa đồng bộ)', 'Offline Agent Machines (> 7 Days No Sync)', 'エージェント未接続端末一覧（7日以上未同期）'),
        data: stats?.lists?.offline || [],
        type: 'OFFLINE',
      });
    } else if (type === 'HEALTH') {
      setModalConfig({
        open: true,
        title: tr('Danh sách máy tính Cảnh báo Sức khỏe Phần cứng (S.M.A.R.T / RAM / Pin)', 'Hardware Health Alert Machines (S.M.A.R.T / RAM / Battery)', 'ハードウェア健全性警告端末一覧（S.M.A.R.T / RAM / バッテリー）'),
        data: stats?.lists?.healthAlerts || [],
        type: 'HEALTH',
      });
    } else if (type === 'UNLICENSED') {
      setModalConfig({
        open: true,
        title: tr('Danh sách máy tính Chưa kích hoạt Bản quyền Hệ điều hành', 'Unlicensed OS Machines', 'OSライセンス未認証端末一覧'),
        data: stats?.lists?.unlicensed || [],
        type: 'UNLICENSED',
      });
    }
  };

  const getAssetFactoryName = (item: any) => item.factory?.name || 'Chưa gán Nhà máy';
  const getAssetDeptName = (item: any) =>
    item.department?.name || item.users?.[0]?.department?.name || 'Chưa gán Bộ phận';

  const showFactoryDeptMachines = (factoryName?: string, departmentName?: string) => {
    setModalSearchText('');
    const allComps: any[] = stats?.lists?.allComputers || [];
    const filtered = allComps.filter((c: any) => {
      const fMatch = !factoryName || factoryName === 'ALL' || getAssetFactoryName(c) === factoryName;
      const dMatch =
        !departmentName || departmentName === 'ALL' || getAssetDeptName(c) === departmentName;
      return fMatch && dMatch;
    });

    const labelParts: string[] = [];
    if (factoryName && factoryName !== 'ALL') labelParts.push(`${tr('Nhà máy', 'Factory', '工場')}: ${factoryName}`);
    if (departmentName && departmentName !== 'ALL') labelParts.push(`${tr('Bộ phận', 'Dept', '部署')}: ${departmentName}`);
    const suffix = labelParts.length > 0 ? ` (${labelParts.join(' - ')})` : ` (${tr('Toàn công ty', 'Company-wide', '全社')})`;

    setModalConfig({
      open: true,
      title: `${tr('Danh sách máy tính theo Nhà máy & Bộ phận', 'Computers by Factory & Department', '工場・部署別PC一覧')}${suffix}`,
      data: filtered,
      type: 'FACTORY_DEPT',
    });
  };

  const formatComputerRowForExcel = (item: any, idx: number) => {
    const statusMap: Record<string, string> = {
      BROKEN: 'Đang hỏng',
      REPAIR: 'Đang sửa chữa',
      NEW: 'Mới tiếp nhận',
      IN_USE: 'Đang sử dụng',
      STORAGE: 'Lưu kho',
    };
    const specs = item.customSpecs || {};
    const comps: any[] = item.components || [];
    const monitors = comps
      .filter((c) => c.type === 'MONITOR')
      .map((m) => `${m.name}${m.specs?.size && m.specs.size !== 'N/A' ? ` (${m.specs.size})` : ''}`)
      .join(', ');
    const periphs = comps
      .filter((c) => ['MOUSE', 'KEYBOARD'].includes(c.type))
      .map((p) => p.name)
      .join(', ');
    const ramSticks = Array.isArray(specs.ramDetails)
      ? specs.ramDetails
          .map((r: any) => `${r.Slot}: ${r.Capacity} (${r.Speed}) ${r.Manufacturer || ''}`.trim())
          .join(' | ')
      : '';
    const users =
      item.users?.map((u: any) => u.fullName).join(' & ') || item.domainUser || 'Chưa cấp phát';

    const diskDiagDetails = comps
      .filter((c) => c.type === 'HARD_DISK')
      .map((dc) => {
        const ds = dc.specs || {};
        const metrics: string[] = [];
        if (ds.healthPercent != null) metrics.push(`Sức khỏe ${ds.healthPercent}%`);
        if (ds.temperatureC != null) metrics.push(`${ds.temperatureC}°C`);
        if (ds.lifeRemainingPercent != null) metrics.push(`Tuổi thọ SSD ${ds.lifeRemainingPercent}%`);
        if (ds.powerOnHours != null) metrics.push(`${ds.powerOnHours}h`);
        if (ds.powerCycleCount != null) metrics.push(`${ds.powerCycleCount} lần bật`);
        if ((ds.reallocatedSectors || 0) > 0) metrics.push(`BadSector(05): ${ds.reallocatedSectors}`);
        if ((ds.pendingSectors || 0) > 0) metrics.push(`Pending(C5): ${ds.pendingSectors}`);
        if ((ds.uncorrectableSectors || 0) > 0) metrics.push(`Uncorr(C6): ${ds.uncorrectableSectors}`);
        if ((ds.crcErrors || 0) > 0) metrics.push(`Lỗi cáp SATA(C7): ${ds.crcErrors}`);
        if ((ds.spinRetryCount || 0) > 0) metrics.push(`SpinRetry(0A): ${ds.spinRetryCount}`);
        const issueTxt =
          Array.isArray(ds.healthIssues) && ds.healthIssues.length > 0
            ? ` => ${ds.healthIssues.join('; ')}`
            : '';
        const st =
          ds.healthStatus === 'CRITICAL'
            ? '[NGUY HIỂM]'
            : ds.healthStatus === 'WARNING'
            ? '[CẢNH BÁO]'
            : '[TỐT]';
        return `${st} ${dc.name}${metrics.length > 0 ? ` (${metrics.join(', ')})` : ''}${issueTxt}`;
      })
      .join(' | ');

    return {
      STT: idx + 1,
      'Nhà máy': getAssetFactoryName(item),
      'Bộ phận / Phòng ban': getAssetDeptName(item),
      'Tên máy': item.name || '',
      'Loại thiết bị': item.type?.name || item.type?.code || 'PC',
      'Người sử dụng': users,
      'Tài khoản Domain': item.domainUser || '',
      'Địa chỉ IP': item.ipAddress || '',
      'Hãng sản xuất': item.manufacturer || '',
      Model: item.modelName || '',
      'Số Serial (SN)': item.serialNumber || 'N/A',
      'Hệ điều hành': item.osName || '',
      CPU: specs.cpu || '',
      RAM: specs.ram || '',
      'Chi tiết khe RAM': ramSticks,
      'Ổ cứng': specs.disk || '',
      'Chẩn đoán Ổ cứng (Chi tiết lỗi)': diskDiagDetails || specs.hardwareHealth?.diskText || 'Tốt',
      'Pin Laptop (Tuổi thọ / Lần sạc)': specs.hardwareHealth?.battery?.hasBattery
        ? `Tuổi thọ ${specs.hardwareHealth.battery.healthPercent ?? 'N/A'}% (Chai ${specs.hardwareHealth.battery.wearLevelPercent ?? 'N/A'}%)${specs.hardwareHealth.battery.cycleCount ? ` - ${specs.hardwareHealth.battery.cycleCount} lần sạc` : ''}`
        : 'Không có (PC)',
      'Màn hình đi kèm': monitors || 'Không có',
      'Chuột & Bàn phím': periphs || 'Không có',
      'Sức khỏe Phần cứng': specs.hardwareHealth?.overallText || 'Tốt',
      'Trạng thái': statusMap[item.status] || item.status,
      'Cập nhật lần cuối': item.lastSeen
        ? new Date(item.lastSeen).toLocaleString('vi-VN')
        : 'Chưa kết nối',
    };
  };

  const exportFactoryDepartmentExcel = (factoryFilter = selectedFactory, deptFilter = selectedDept) => {
    const allComps: any[] = stats?.lists?.allComputers || [];
    const summaryList: any[] = stats?.lists?.factoryDepartmentSummary || [];

    const filteredSummary = summaryList.filter((s: any) => {
      const fOk = factoryFilter === 'ALL' || s.factoryName === factoryFilter;
      const dOk = deptFilter === 'ALL' || s.departmentName === deptFilter;
      return fOk && dOk;
    });

    const filteredComps = allComps
      .filter((c: any) => {
        const fOk = factoryFilter === 'ALL' || getAssetFactoryName(c) === factoryFilter;
        const dOk = deptFilter === 'ALL' || getAssetDeptName(c) === deptFilter;
        return fOk && dOk;
      })
      .sort((a: any, b: any) => {
        const fCmp = getAssetFactoryName(a).localeCompare(getAssetFactoryName(b), 'vi');
        if (fCmp !== 0) return fCmp;
        const dCmp = getAssetDeptName(a).localeCompare(getAssetDeptName(b), 'vi');
        if (dCmp !== 0) return dCmp;
        return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
      });

    if (filteredComps.length === 0) {
      message.warning('Không có thiết bị nào khớp với bộ lọc Nhà máy / Bộ phận để xuất Excel!');
      return;
    }

    const wb = XLSX.utils.book_new();

    // Sheet 1: Bảng Tổng hợp theo Nhà máy & Bộ phận
    const summaryRows = filteredSummary.map((s: any, idx: number) => ({
      STT: idx + 1,
      'Nhà máy': s.factoryName,
      'Bộ phận / Phòng ban': s.departmentName,
      'Tổng số máy': s.total,
      'Máy bàn (PC)': s.pcCount,
      Laptop: s.laptopCount,
      Server: s.serverCount,
      'Đang hoạt động': s.inUseCount,
      'Đang hỏng / Sửa': s.brokenCount,
      'Cấu hình yếu (RAM < 8GB)': s.lowRamCount,
    }));
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Tong_Hop_NhaMay_BoPhan');

    // Sheet 2: Danh sách chi tiết toàn bộ máy theo bộ lọc
    const detailRows = filteredComps.map((c: any, idx: number) => formatComputerRowForExcel(c, idx));
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Chi_Tiet_Thiet_Bi');

    // Nếu xuất Tất cả Nhà máy: Tạo thêm từng Sheet riêng cho mỗi Nhà máy
    if (factoryFilter === 'ALL') {
      const factories = Array.from(new Set(filteredComps.map((c: any) => getAssetFactoryName(c))));
      factories.forEach((fName) => {
        const fComps = filteredComps.filter((c: any) => getAssetFactoryName(c) === fName);
        if (fComps.length > 0) {
          const fRows = fComps.map((c: any, idx: number) => formatComputerRowForExcel(c, idx));
          const wsFactory = XLSX.utils.json_to_sheet(fRows);
          const safeSheetName = `NM_${fName.replace(/[\\/?*[\]:]/g, '_')}`.slice(0, 31);
          XLSX.utils.book_append_sheet(wb, wsFactory, safeSheetName);
        }
      });
    }

    const dateStr = new Date().toISOString().slice(0, 10);
    const suffix =
      factoryFilter !== 'ALL'
        ? `_${factoryFilter}${deptFilter !== 'ALL' ? `_${deptFilter}` : ''}`
        : '';
    const fileName = `Bao_Cao_Thiet_Bi_Nha_May_Bo_Phan${suffix}_${dateStr}.xlsx`;
    XLSX.writeFile(wb, fileName);
    message.success(`Đã xuất báo cáo Excel (${filteredComps.length} thiết bị)!`);
  };

  const getFilteredModalData = () => {
    const rawData = modalConfig.data || [];
    if (!modalSearchText) return rawData;

    const lowerSearch = modalSearchText.toLowerCase();

    return rawData.filter((item: any) => {
      if (modalConfig.type === 'UPGRADE') {
        const assetName = item.asset?.name?.toLowerCase() || '';
        const desc = item.description?.toLowerCase() || '';
        return assetName.includes(lowerSearch) || desc.includes(lowerSearch);
      } else {
        const assetName = item.name?.toLowerCase() || '';
        const ip = item.ipAddress?.toLowerCase() || '';
        const domainUser = item.domainUser?.toLowerCase() || '';
        return (
          assetName.includes(lowerSearch) ||
          ip.includes(lowerSearch) ||
          domainUser.includes(lowerSearch)
        );
      }
    });
  };

  const exportToExcel = () => {
    const filteredDataToExport = getFilteredModalData();

    if (!filteredDataToExport || filteredDataToExport.length === 0) {
      message.warning('Không có dữ liệu để xuất');
      return;
    }

    const dateStr = new Date().toISOString().slice(0, 10);
    let fileName = `Export_${dateStr}.xlsx`;
    let sheetName = 'Danh_Sach';
    let rows: Record<string, any>[] = [];

    if (modalConfig.type === 'UPGRADE') {
      fileName = `DS_Lich_Su_Thay_Doi_Phan_Cung_${dateStr}.xlsx`;
      sheetName = 'Lich_Su_Phan_Cung';
      rows = filteredDataToExport.map((item: any, idx: number) => {
        const asset = item.asset || {};
        const users = asset.users?.map((u: any) => u.fullName).join(' & ') || 'N/A';
        const userDepartments =
          asset.users?.map((u: any) => u.department?.name || 'Không rõ').join(' & ') || '-';
        const assetDepartment = asset.department?.name || 'N/A';
        const factory = asset.factory?.name || 'N/A';
        const updateDate = item.startDate
          ? new Date(item.startDate).toLocaleDateString('vi-VN')
          : '';

        return {
          STT: idx + 1,
          'Tên máy': asset.name || 'Unknown',
          'Người dùng': users,
          'Phòng ban': userDepartments !== '-' ? userDepartments : assetDepartment,
          'Nhà máy': factory,
          'Nội dung thay đổi': item.description || 'N/A',
          'Ngày thay đổi': updateDate,
          'Người thực hiện': item.providerName || 'Auto System',
        };
      });
    } else {
      const fileMap: Record<string, string> = {
        LOW_RAM: `DS_May_Can_Nang_Cap_RAM_${dateStr}.xlsx`,
        BROKEN: `DS_May_Hong_Sua_Chua_${dateStr}.xlsx`,
        OFFLINE: `DS_May_Mat_Ket_Noi_Agent_${dateStr}.xlsx`,
        HEALTH: `DS_Canh_Bao_Suc_Khoe_Phan_Cung_${dateStr}.xlsx`,
        UNLICENSED: `DS_May_Chua_Kich_Hoat_Ban_Quyen_${dateStr}.xlsx`,
        FACTORY_DEPT: `DS_Thiet_Bi_Theo_Nha_May_Bo_Phan_${dateStr}.xlsx`,
      };
      fileName = (modalConfig.type && fileMap[modalConfig.type]) || fileName;
      const statusMap: any = {
        BROKEN: 'Hỏng',
        REPAIR: 'Đang sửa chữa',
        NEW: 'Mới',
        IN_USE: 'Đang dùng',
      };

      rows = filteredDataToExport.map((item: any, idx: number) => {
        const users =
          item.users?.map((u: any) => u.fullName).join(' & ') ||
          item.domainUser ||
          'Chưa cấp phát';
        const userDepartments =
          item.users?.map((u: any) => u.department?.name || 'Không rõ').join(' & ') || '-';
        const assetDepartment = item.department?.name || 'Chưa gán';
        const factory = item.factory?.name || 'Chưa gán';
        const ram = item.customSpecs?.ram || 'N/A';
        const disk = item.customSpecs?.disk || 'N/A';
        const lastSeenStr = item.lastSeen
          ? new Date(item.lastSeen).toLocaleString('vi-VN')
          : 'Chưa từng kết nối';

        return {
          STT: idx + 1,
          'Tên máy': item.name || '',
          'Địa chỉ IP': item.ipAddress || '',
          'Hệ điều hành': item.osName || '',
          Model: item.modelName || '',
          'Người dùng': users,
          'Phòng ban User': userDepartments,
          'Vị trí máy': assetDepartment,
          'Nhà máy': factory,
          RAM: ram,
          'Ổ cứng': disk,
          'Lần cuối kết nối': lastSeenStr,
          'Ghi chú / Cảnh báo':
            item.healthSummary || item.upgradeReason || item.licenseNote || '',
          'Trạng thái': statusMap[item.status] || item.status,
        };
      });
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, fileName);
    message.success('Xuất file Excel thành công!');
  };

  const getModalColumns = () => {
    if (modalConfig.type === 'UPGRADE') {
      return [
        {
          title: tr('Thời gian', 'Date', '日時'),
          dataIndex: 'startDate',
          key: 'date',
          width: 125,
          render: (d: string) => <Tag color="blue">{new Date(d).toLocaleDateString(dateLocale)}</Tag>,
        },
        {
          title: tr('Tên máy', 'Hostname', '端末名'),
          dataIndex: ['asset', 'name'],
          key: 'name',
          width: 130,
          render: (t: string) => (
            <span className="font-semibold text-blue-700">{t || 'Unknown'}</span>
          ),
        },
        {
          title: tr('Nhà máy / Phòng ban', 'Factory / Dept', '工場・部署'),
          key: 'dept',
          width: 170,
          render: (_: any, r: any) => (
            <div className="text-xs">
              <div className="font-medium text-slate-700">
                {r.asset?.factory?.name || tr('Chưa gán', 'Unassigned', '未割当')}
              </div>
              <div className="text-gray-400">{r.asset?.department?.name || ''}</div>
            </div>
          ),
        },
        {
          title: tr('Chi tiết thay đổi phần cứng', 'Hardware Change Details', '構成変更内容'),
          dataIndex: 'description',
          key: 'desc',
          render: (t: string) => (
            <span className="text-slate-700 text-xs leading-relaxed">{tDb(t)}</span>
          ),
        },
      ];
    }

    const baseColumns: any = [
      {
        title: tr('Thiết bị', 'Device', '機器'),
        dataIndex: 'name',
        key: 'name',
        width: 150,
        render: (t: string, r: any) => (
          <div>
            <div className="font-bold text-blue-700">{t}</div>
            <div className="text-[11px] text-gray-400">{r.ipAddress || r.modelName || 'N/A'}</div>
          </div>
        ),
      },
      {
        title: tr('Người dùng & Phòng ban', 'User & Department', '利用者・部署'),
        key: 'users',
        width: 220,
        render: (_: any, record: any) => {
          const users = record.users || [];
          if (users.length === 0) {
            return record.domainUser ? (
              <span className="text-xs font-mono text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
                {record.domainUser}
              </span>
            ) : (
              <span className="text-gray-400 italic text-xs">{tr('Chưa cấp phát', 'Unallocated', '未配布')}</span>
            );
          }
          return (
            <div className="flex flex-col gap-1">
              {users.map((u: any) => (
                <div
                  key={u.id}
                  className="flex flex-col bg-slate-50 px-2 py-1 rounded text-xs text-slate-700 border border-slate-100"
                >
                  <div className="flex items-center gap-1.5">
                    <UserOutlined className="text-blue-500 shrink-0" />
                    <span className="font-medium">{u.fullName}</span>
                  </div>
                  {u.department && (
                    <div className="text-[11px] text-gray-500 ml-4">
                      {tr('Phòng', 'Dept', '部署')}: {u.department.name}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        },
      },
      {
        title: tr('Vị trí', 'Location', '設置場所'),
        key: 'location',
        width: 140,
        render: (_: any, record: any) => (
          <div className="flex flex-col text-xs gap-0.5">
            {record.factory ? (
              <span className="font-medium text-slate-700">🏭 {record.factory.name}</span>
            ) : (
              <span className="text-gray-400 italic">{tr('Chưa gán', 'Unassigned', '未割当')}</span>
            )}
            {record.department && (
              <span className="text-gray-500">🏢 {record.department.name}</span>
            )}
          </div>
        ),
      },
    ];

    if (modalConfig.type === 'FACTORY_DEPT') {
      return [
        ...baseColumns,
        {
          title: tr('Cấu hình (CPU / RAM / Ổ cứng)', 'Specs (CPU / RAM / Disk)', 'スペック（CPU/RAM/ディスク）'),
          key: 'fullSpecs',
          width: 240,
          render: (_: any, r: any) => (
            <div className="text-xs space-y-0.5">
              <div className="font-medium text-slate-700 truncate max-w-[230px]">
                {r.customSpecs?.cpu || 'N/A'}
              </div>
              <div className="flex items-center gap-1.5">
                <Tag color="blue" className="m-0 text-[11px]">
                  RAM: {r.customSpecs?.ram || 'N/A'}
                </Tag>
                <span className="text-gray-500 truncate max-w-[130px]">
                  {r.customSpecs?.disk || ''}
                </span>
              </div>
            </div>
          ),
        },
        {
          title: tr('Hệ điều hành', 'Operating System', 'OS'),
          dataIndex: 'osName',
          key: 'osName',
          width: 150,
          render: (t: string) => <span className="text-xs text-slate-600">{t || 'N/A'}</span>,
        },
      ];
    }

    if (modalConfig.type === 'LOW_RAM') {
      return [
        ...baseColumns,
        {
          title: tr('Cấu hình hiện tại', 'Current Specs', '現在の構成'),
          key: 'specs',
          width: 220,
          render: (_: any, r: any) => (
            <div className="text-xs space-y-1">
              <div>
                <Tag color="warning" className="font-bold m-0">
                  RAM: {r.customSpecs?.ram || 'N/A'}
                </Tag>
              </div>
              <div className="text-gray-500 truncate max-w-[200px]">
                💾 {r.customSpecs?.disk || 'N/A'}
              </div>
            </div>
          ),
        },
      ];
    }

    if (modalConfig.type === 'OFFLINE') {
      return [
        ...baseColumns,
        {
          title: tr('Lần cuối Online', 'Last Online', '最終オンライン'),
          dataIndex: 'lastSeen',
          key: 'lastSeen',
          width: 170,
          render: (d: string) => {
            if (!d) return <Tag color="default">{tr('Chưa từng kết nối', 'Never connected', '未接続')}</Tag>;
            const diffDays = Math.floor(
              (Date.now() - new Date(d).getTime()) / (1000 * 60 * 60 * 24)
            );
            return (
              <div className="text-xs">
                <Tag color={diffDays > 30 ? 'error' : 'warning'} className="m-0">
                  {tr(`Cách đây ${diffDays} ngày`, `${diffDays} days ago`, `${diffDays}日前`)}
                </Tag>
                <div className="text-[11px] text-gray-400 mt-0.5">
                  {new Date(d).toLocaleDateString(dateLocale)}
                </div>
              </div>
            );
          },
        },
      ];
    }

    if (modalConfig.type === 'HEALTH') {
      return [
        ...baseColumns,
        {
          title: tr('Mức độ', 'Severity', '重要度'),
          dataIndex: 'healthLevel',
          key: 'healthLevel',
          width: 110,
          render: (lvl: string) =>
            lvl === 'CRITICAL' ? (
              <Tag color="error">🚨 {tr('Nguy hiểm', 'Critical', '危険')}</Tag>
            ) : (
              <Tag color="warning">⚠️ {tr('Cảnh báo', 'Warning', '警告')}</Tag>
            ),
        },
        {
          title: tr('Chi tiết cảnh báo & Bằng chứng lỗi', 'Alert Details & Evidence', '警告詳細・根拠'),
          dataIndex: 'healthSummary',
          key: 'healthSummary',
          render: (t: string, r: any) => {
            const parts = String(t || '')
              .split('; ')
              .filter(Boolean);
            const faultyDisks = (r.components || []).filter(
              (c: any) =>
                c.type === 'HARD_DISK' &&
                (c.status === 'FAULTY' ||
                  c.specs?.healthStatus === 'CRITICAL' ||
                  c.specs?.healthStatus === 'WARNING')
            );
            return (
              <div className="text-xs text-slate-700 space-y-1">
                {faultyDisks.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-1">
                    {faultyDisks.map((d: any) => {
                      const ds = d.specs || {};
                      return (
                        <Tag
                          key={d.id}
                          color={ds.healthStatus === 'CRITICAL' ? 'error' : 'warning'}
                          className="m-0 text-[10px]"
                        >
                          💾 {d.name}
                          {ds.healthPercent != null ? ` • ${tr('Sức khỏe', 'Health', '健全性')} ${ds.healthPercent}%` : ''}
                          {ds.temperatureC != null ? ` • ${ds.temperatureC}°C` : ''}
                          {ds.lifeRemainingPercent != null ? ` • SSD ${ds.lifeRemainingPercent}%` : ''}
                        </Tag>
                      );
                    })}
                  </div>
                )}
                {parts.length > 1 ? (
                  <ul className="m-0 pl-4 space-y-0.5 list-disc">
                    {parts.map((p, idx) => (
                      <li key={idx}>{tDb(p)}</li>
                    ))}
                  </ul>
                ) : (
                  <span>{tDb(t)}</span>
                )}
              </div>
            );
          },
        },
      ];
    }

    if (modalConfig.type === 'UNLICENSED') {
      return [
        ...baseColumns,
        {
          title: tr('Hệ điều hành', 'Operating System', 'OS'),
          dataIndex: 'osName',
          key: 'osName',
          width: 180,
          render: (t: string) => <span className="text-xs font-medium">{t || 'Windows'}</span>,
        },
        {
          title: tr('Trạng thái Bản quyền', 'License Status', 'ライセンス状態'),
          dataIndex: 'licenseNote',
          key: 'licenseNote',
          render: (t: string) => <Tag color="error">{t ? tDb(t) : tr('Chưa kích hoạt (Unlicensed)', 'Unlicensed', '未認証')}</Tag>,
        },
      ];
    }

    return [
      ...baseColumns,
      {
        title: tr('Trạng thái', 'Status', 'ステータス'),
        dataIndex: 'status',
        key: 'status',
        align: 'center',
        width: 120,
        render: (s: string) => {
          const colorMap: any = { BROKEN: 'error', REPAIR: 'warning' };
          const textMap: any = {
            BROKEN: tr('Đang hỏng', 'Broken', '故障中'),
            REPAIR: tr('Đang sửa chữa', 'Under Repair', '修理中'),
          };
          return (
            <Badge
              status={colorMap[s] || 'default'}
              text={<span className="text-xs font-medium">{textMap[s] || s}</span>}
            />
          );
        },
      },
    ];
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-slate-50">
        <Spin size="large" tip={tr('Đang tải Trung tâm Giám sát CNTT...', 'Loading IT Operations Center...', 'IT監視センターを読み込み中...')} />
      </div>
    );
  }

  const cards = stats?.cards || {};
  const statusPieLabelMap: Record<string, string> = {
    IN_USE: tr('Đang sử dụng', 'In Use', '使用中'),
    NEW: tr('Mới tiếp nhận', 'New', '新規'),
    REPAIR: tr('Đang sửa chữa', 'Under Repair', '修理中'),
    BROKEN: tr('Đang báo hỏng', 'Broken', '故障中'),
    STORAGE: tr('Lưu kho', 'In Storage', '在庫・保管'),
    LIQUIDATED: tr('Đã thanh lý', 'Disposed', '廃棄済'),
    LOST: tr('Thất lạc', 'Lost', '紛失'),
  };
  const pieData = (stats?.charts?.byStatus || []).map((entry: any) => ({
    ...entry,
    name: statusPieLabelMap[entry.code] || entry.name,
  }));
  const osChartData = (stats?.charts?.byOs || []).map((entry: any) => ({
    ...entry,
    name: tDb(entry.name),
  }));
  const ramGenChartData = (stats?.charts?.byRamGen || []).map((entry: any) => ({
    ...entry,
    name: tDb(entry.name),
  }));
  const barFactoryData = (stats?.charts?.byFactory || []).map((entry: any) => ({
    ...entry,
    name: tDb(entry.name),
  }));
  const recentUpgrades = (stats?.lists?.upgraded || []).slice(0, 6);

  const totalComputing = cards.totalComputing || cards.total || 0;
  const ssdCount = cards.ssdMachines || 0;
  const hddOnlyCount = cards.hddOnly || 0;
  const ssdPercent =
    ssdCount + hddOnlyCount > 0
      ? Math.round((ssdCount / (ssdCount + hddOnlyCount)) * 100)
      : 100;

  const healthGood = cards.healthGood || 0;
  const healthWarn = cards.healthWarning || 0;
  const healthCrit = cards.healthCritical || 0;
  const healthGoodPct =
    totalComputing > 0 ? Math.round((healthGood / totalComputing) * 100) : 100;

  const unitMachine = tr('máy', 'units', '台');

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen space-y-6">
      {/* --- HEADER TRUNG TÂM ĐIỀU HÀNH CNTT --- */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <Title level={3} className="!m-0 !text-slate-800 font-bold tracking-tight">
              {tr('Trung tâm Giám sát & Quản trị Hạ tầng CNTT', 'IT Infrastructure Monitoring & Operations Center', 'ITインフラ監視・資産管理センター')}
            </Title>
            <Badge
              status={isConnected ? 'processing' : 'default'}
              text={
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold tracking-wider ${
                    isConnected
                      ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                      : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {isConnected ? '● REALTIME LIVE' : 'OFFLINE'}
                </span>
              }
            />
          </div>
          <Text className="text-slate-500 text-xs sm:text-sm mt-1 block">
            {tr(
              'Theo dõi thời gian thực: Thiết bị, Sức khỏe Phần cứng (S.M.A.R.T), Biến động Linh kiện & Tuân thủ Bản quyền',
              'Real-time tracking: Endpoints, Hardware Health (S.M.A.R.T), Component Changes & License Compliance',
              'リアルタイム監視：IT機器・ハードウェア健全性（S.M.A.R.T）・構成変更履歴・ライセンス準拠'
            )}
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            icon={<FileExcelOutlined />}
            onClick={() => exportFactoryDepartmentExcel('ALL', 'ALL')}
            className="rounded-lg font-medium bg-emerald-600 hover:!bg-emerald-700 !text-white border-none"
          >
            {tr('Xuất Excel Nhà máy & Bộ phận', 'Export Factory & Dept Excel', '工場・部署別Excel出力')}
          </Button>
          <Button
            icon={<DesktopOutlined />}
            onClick={() => navigate('/itam')}
            className="rounded-lg font-medium"
          >
            {tr('Danh sách máy', 'Device List', '端末一覧')}
          </Button>
          <Button
            icon={<SafetyCertificateOutlined />}
            onClick={() => navigate('/itam/software')}
            className="rounded-lg font-medium"
          >
            {tr('Bản quyền Phần mềm', 'Software Licenses', 'ソフト・ライセンス')}
          </Button>
          <Button
            type="primary"
            icon={<ReloadOutlined spin={refreshing} />}
            onClick={() => fetchStats(true)}
            className="rounded-lg bg-blue-600"
          >
            {tr('Làm mới', 'Refresh', '更新')}
          </Button>
        </div>
      </div>

      {/* --- HÀNG 1: 6 THẺ KPI ĐIỀU HÀNH (CLICK ĐỂ XEM CHI TIẾT & XUẤT EXCEL) --- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* 1. Tổng Hạ tầng Thiết bị */}
        <Card
          bordered={false}
          onClick={() => navigate('/itam')}
          className="shadow-sm rounded-2xl border border-slate-100 hover:shadow-md hover:border-blue-300 cursor-pointer transition-all"
          styles={{ body: { padding: '18px' } }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
              {tr('Tổng Máy tính', 'Total Endpoints', '総端末数')}
            </span>
            <div className="p-2 bg-blue-50 rounded-xl">
              <AppstoreOutlined className="text-blue-600 text-lg" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-800 mb-3">{totalComputing}</div>
          <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>🖥️ {tr('Màn hình', 'Monitors', 'モニター')}:</span>
              <b className="text-slate-800">{cards.monitorsCount || 0}</b>
            </div>
            <div className="flex justify-between">
              <span>💾 {tr('Ổ cứng vật lý', 'Physical Disks', '物理ディスク')}:</span>
              <b className="text-slate-800">{cards.disksCount || 0}</b>
            </div>
            <div className="flex justify-between">
              <span>🖱️ {tr('Chuột & Phím', 'Mouse & KB', 'マウス・KB')}:</span>
              <b className="text-slate-800">{cards.peripheralsCount || 0}</b>
            </div>
          </div>
        </Card>

        {/* 2. Kết nối Agent (Online / Offline) */}
        <Card
          bordered={false}
          onClick={() => showDetails('OFFLINE')}
          className="shadow-sm rounded-2xl border border-slate-100 hover:shadow-md hover:border-emerald-300 cursor-pointer transition-all"
          styles={{ body: { padding: '18px' } }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
              {tr('Kết nối Agent', 'Agent Connectivity', 'エージェント接続')}
            </span>
            <div className="p-2 bg-emerald-50 rounded-xl">
              <WifiOutlined className="text-emerald-600 text-lg" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-3xl font-extrabold text-emerald-600">
              {(cards.online24h || 0) + (cards.active7d || 0)}
            </span>
            <span className="text-xs text-slate-400 font-medium">/ {totalComputing} {tr('hoạt động', 'active', '稼働中')}</span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs">
            <div className="flex justify-between text-emerald-700">
              <span>● {tr('Online 24h qua', 'Online (24h)', '24時間内オンライン')}:</span>
              <b>{cards.online24h || 0} {unitMachine}</b>
            </div>
            <div className="flex justify-between text-amber-600">
              <span>● {tr('Vắng mặt > 7 ngày', 'Offline > 7d', '7日以上未接続')}:</span>
              <b>{cards.offline7d || 0} {unitMachine}</b>
            </div>
            <div className="flex justify-between text-blue-600 font-medium pt-0.5">
              <span>{tr('Xem máy mất kết nối', 'View offline devices', '未接続端末を確認')}</span>
              <RightOutlined className="text-[10px]" />
            </div>
          </div>
        </Card>

        {/* 3. Sức khỏe Phần cứng (S.M.A.R.T & Tải) */}
        <Card
          bordered={false}
          onClick={() => showDetails('HEALTH')}
          className="shadow-sm rounded-2xl border border-slate-100 hover:shadow-md hover:border-rose-300 cursor-pointer transition-all"
          styles={{ body: { padding: '18px' } }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
              {tr('Sức khỏe Phần cứng', 'Hardware Health', 'ハードウェア健全性')}
            </span>
            <div className="p-2 bg-rose-50 rounded-xl">
              <HddOutlined className="text-rose-600 text-lg" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mb-3">
            <span
              className={`text-3xl font-extrabold ${
                healthCrit > 0
                  ? 'text-red-600'
                  : healthWarn > 0
                  ? 'text-amber-500'
                  : 'text-emerald-600'
              }`}
            >
              {healthCrit + healthWarn}
            </span>
            <span className="text-xs text-slate-400">{tr('máy cần chú ý', 'need attention', '台要注意')}</span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs">
            <div className="flex justify-between text-emerald-700">
              <span>✓ {tr('S.M.A.R.T Tốt', 'S.M.A.R.T Healthy', 'S.M.A.R.T正常')}:</span>
              <b>
                {healthGood} {unitMachine} ({healthGoodPct}%)
              </b>
            </div>
            <div className="flex justify-between text-red-600">
              <span>🚨 {tr('Nguy hiểm / Hỏng', 'Critical / Faulty', '危険・故障')}:</span>
              <b>{healthCrit} {unitMachine}</b>
            </div>
            <div className="flex justify-between text-amber-600">
              <span>⚠️ {tr('Ổ đĩa / RAM / Pin chai', 'Disk / RAM / Battery', 'ディスク/RAM/電池')}:</span>
              <b>
                {healthWarn} {unitMachine}{cards.batteryDegraded ? ` (${cards.batteryDegraded} ${tr('pin', 'bat', '電池')})` : ''}
              </b>
            </div>
          </div>
        </Card>

        {/* 4. Đề xuất Nâng cấp (RAM < 8GB / Ổ HDD) */}
        <Card
          bordered={false}
          onClick={() => showDetails('LOW_RAM')}
          className="shadow-sm rounded-2xl border border-slate-100 hover:shadow-md hover:border-amber-300 cursor-pointer transition-all"
          styles={{ body: { padding: '18px' } }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
              {tr('Cần Nâng cấp', 'Upgrade Plan', '増設推奨')}
            </span>
            <div className="p-2 bg-amber-50 rounded-xl">
              <ThunderboltOutlined className="text-amber-500 text-lg" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-3xl font-extrabold text-amber-500">{cards.lowRam || 0}</span>
            <span className="text-xs text-slate-400">{tr('máy RAM < 8GB', 'RAM < 8GB', 'RAM 8GB未満')}</span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>⚡ {tr('Đã lên SSD/NVMe', 'SSD/NVMe Equipped', 'SSD/NVMe搭載')}:</span>
              <b className="text-emerald-600">{ssdCount} {unitMachine}</b>
            </div>
            <div className="flex justify-between">
              <span>🐢 {tr('Còn chạy HDD cơ', 'HDD Only', 'HDDのみ')}:</span>
              <b className="text-amber-600">{hddOnlyCount} {unitMachine}</b>
            </div>
            <div className="flex justify-between text-amber-600 font-medium pt-0.5">
              <span>{tr('Xuất DS nâng cấp', 'View upgrade list', '増設リストを見る')}</span>
              <RightOutlined className="text-[10px]" />
            </div>
          </div>
        </Card>

        {/* 5. Giám sát Thay đổi Linh kiện */}
        <Card
          bordered={false}
          onClick={() => showDetails('UPGRADE')}
          className="shadow-sm rounded-2xl border border-slate-100 hover:shadow-md hover:border-indigo-300 cursor-pointer transition-all"
          styles={{ body: { padding: '18px' } }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
              {tr('Biến động Linh kiện', 'Hardware Changes', '構成変更監視')}
            </span>
            <div className="p-2 bg-indigo-50 rounded-xl">
              <ToolOutlined className="text-indigo-600 text-lg" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-3xl font-extrabold text-indigo-600">
              {cards.upgraded || 0}
            </span>
            <span className="text-xs text-slate-400">{tr('lượt đổi (60 ngày)', 'changes (60d)', '件（過去60日）')}</span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>🔧 {tr('Đang hỏng/sửa', 'Broken / Repair', '故障・修理中')}:</span>
              <b className="text-red-500">{cards.broken || 0} {unitMachine}</b>
            </div>
            <div className="flex justify-between">
              <span>🛡️ {tr('Tự động phát hiện', 'Auto-detected', '自動検知対象')}:</span>
              <b className="text-indigo-600">{tr('RAM / Disk / Màn', 'RAM / Disk / Mon', 'RAM/Disk/画面')}</b>
            </div>
            <div className="flex justify-between text-indigo-600 font-medium pt-0.5">
              <span>{tr('Xem lịch sử thay đổi', 'View change log', '変更履歴を確認')}</span>
              <RightOutlined className="text-[10px]" />
            </div>
          </div>
        </Card>

        {/* 6. Bản quyền Hệ điều hành & Phần mềm */}
        <Card
          bordered={false}
          onClick={() => showDetails('UNLICENSED')}
          className="shadow-sm rounded-2xl border border-slate-100 hover:shadow-md hover:border-purple-300 cursor-pointer transition-all"
          styles={{ body: { padding: '18px' } }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
              {tr('Bản quyền OS & Key', 'OS & License Keys', 'OS・ライセンス')}
            </span>
            <div className="p-2 bg-purple-50 rounded-xl">
              <SafetyCertificateOutlined className="text-purple-600 text-lg" />
            </div>
          </div>
          <div className="flex items-baseline gap-2 mb-3">
            <span
              className={`text-3xl font-extrabold ${
                (cards.unlicensedOs || 0) > 0 ? 'text-red-500' : 'text-emerald-600'
              }`}
            >
              {cards.unlicensedOs || 0}
            </span>
            <span className="text-xs text-slate-400">{tr('máy chưa Active OS', 'unlicensed OS', '台OS未認証')}</span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs text-slate-600">
            <div className="flex justify-between text-emerald-700">
              <span>✓ {tr('OS có bản quyền', 'Licensed OS', '認証済OS')}:</span>
              <b>{cards.licensedOs || 0} {unitMachine}</b>
            </div>
            <div className="flex justify-between text-amber-600">
              <span>⏳ {tr('Key sắp hết hạn', 'Expiring Keys', '期限間近キー')}:</span>
              <b>{cards.expiringKeys || 0} key</b>
            </div>
            <div className="flex justify-between text-purple-600 font-medium pt-0.5">
              <span>{tr('Xem máy chưa Active', 'View unlicensed', '未認証端末を確認')}</span>
              <RightOutlined className="text-[10px]" />
            </div>
          </div>
        </Card>
      </div>

      {/* --- HÀNG 2: 4 BIỂU ĐỒ PHÂN TÍCH HẠ TẦNG CHUYÊN SÂU --- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-5">
        {/* Biểu đồ 1: Trạng thái Vận hành */}
        <Card
          title={<span className="font-bold text-slate-700 text-sm">{tr('Trạng thái vận hành thiết bị', 'Device Operating Status', '機器の稼働ステータス')}</span>}
          bordered={false}
          className="shadow-sm rounded-2xl border border-slate-100"
        >
          {pieData.length > 0 ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="value"
                    stroke="none"
                  >
                    {pieData.map((entry: any, index: number) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          STATUS_COLOR_MAP[entry.code] ||
                          FALLBACK_COLORS[index % FALLBACK_COLORS.length]
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    itemStyle={chartTooltipItemStyle}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    wrapperStyle={{ fontSize: '12px', color: chartTickFill }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[260px] flex items-center justify-center">
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tr('Chưa có dữ liệu', 'No data', 'データなし')} />
            </div>
          )}
        </Card>

        {/* Biểu đồ 2: Phân bổ Hệ điều hành */}
        <Card
          title={
            <div className="flex items-center gap-2 font-bold text-slate-700 text-sm">
              <WindowsOutlined className="text-blue-500" /> {tr('Phân bổ Hệ điều hành', 'OS Distribution', 'OS別分布')}
            </div>
          }
          bordered={false}
          className="shadow-sm rounded-2xl border border-slate-100"
        >
          {osChartData.length > 0 ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={osChartData}
                  margin={{ top: 5, right: 32, left: 10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chartGridStroke} />
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={110}
                    tick={{ fill: chartTickFill, fontSize: 12, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: chartCursorFill }}
                    contentStyle={chartTooltipStyle}
                    itemStyle={chartTooltipItemStyle}
                  />
                  <Bar dataKey="value" name={tr('Số máy', 'Devices', '台数')} fill="#3b82f6" radius={[0, 6, 6, 0]} barSize={22}>
                    <LabelList dataKey="value" position="right" fill={chartLabelFill} fontSize={12} fontWeight={600} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[260px] flex items-center justify-center">
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tr('Chưa có dữ liệu Hệ điều hành', 'No OS data', 'OSデータなし')} />
            </div>
          )}
        </Card>

        {/* Biểu đồ 3: Thế hệ RAM & Chuẩn Ổ cứng */}
        <Card
          title={
            <div className="flex items-center gap-2 font-bold text-slate-700 text-sm">
              <LaptopOutlined className="text-indigo-500" /> {tr('Thế hệ RAM & Chuẩn Ổ cứng', 'RAM Generation & SSD Ratio', 'RAM世代・SSD搭載率')}
            </div>
          }
          bordered={false}
          className="shadow-sm rounded-2xl border border-slate-100"
        >
          <div className="h-[260px] flex flex-col justify-between">
            {ramGenChartData.length > 0 ? (
              <div className="h-[175px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={ramGenChartData}
                    margin={{ top: 18, right: 10, left: -25, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridStroke} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: chartTickFill, fontSize: 12, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: chartCursorFill }}
                      contentStyle={chartTooltipStyle}
                      itemStyle={chartTooltipItemStyle}
                    />
                    <Bar dataKey="value" name={tr('Số máy', 'Devices', '台数')} fill="#6366f1" radius={[6, 6, 0, 0]} barSize={34}>
                      <LabelList dataKey="value" position="top" fill={chartLabelFill} fontSize={12} fontWeight={600} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[175px] flex items-center justify-center">
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tr('Chưa có dữ liệu thế hệ RAM', 'No RAM data', 'RAMデータなし')} />
              </div>
            )}

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700">{tr('Tỷ lệ trang bị ổ SSD / NVMe', 'SSD / NVMe Adoption Rate', 'SSD / NVMe搭載率')}</span>
                <span className="font-bold text-emerald-600">
                  {ssdCount} SSD / {hddOnlyCount} HDD ({ssdPercent}%)
                </span>
              </div>
              <Progress
                percent={ssdPercent}
                strokeColor="#10b981"
                trailColor="#fde68a"
                showInfo={false}
                size="small"
              />
            </div>
          </div>
        </Card>

        {/* Biểu đồ 4: Phân bổ theo Nhà máy */}
        <Card
          title={
            <div className="flex items-center gap-2 font-bold text-slate-700 text-sm">
              <ShopOutlined className="text-emerald-500" /> {tr('Phân bổ theo Nhà máy', 'Distribution by Factory', '工場別台数分布')}
            </div>
          }
          bordered={false}
          className="shadow-sm rounded-2xl border border-slate-100"
        >
          {barFactoryData.length > 0 ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={barFactoryData}
                  margin={{ top: 5, right: 32, left: 10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chartGridStroke} />
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={95}
                    tick={{ fill: chartTickFill, fontSize: 12, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: chartCursorFill }}
                    contentStyle={chartTooltipStyle}
                    itemStyle={chartTooltipItemStyle}
                  />
                  <Bar dataKey="value" name={tr('Số máy', 'Devices', '台数')} fill="#10b981" radius={[0, 6, 6, 0]} barSize={24}>
                    <LabelList dataKey="value" position="right" fill={chartLabelFill} fontSize={12} fontWeight={600} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[260px] flex items-center justify-center">
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tr('Chưa có dữ liệu Nhà máy', 'No factory data', '工場データなし')} />
            </div>
          )}
        </Card>
      </div>

      {/* --- HÀNG 2.5: BẢNG THỐNG KÊ & XUẤT EXCEL THEO TỪNG NHÀ MÁY & BỘ PHẬN --- */}
      <Card
        title={
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <ShopOutlined className="text-emerald-600 text-lg" />
              <span>{tr('Thống kê Thiết bị & Xuất Excel theo Nhà máy / Bộ phận (Phòng ban)', 'Device Summary & Excel Export by Factory / Department', '工場・部署別の端末集計＆Excel出力')}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={selectedFactory}
                onChange={(val) => {
                  setSelectedFactory(val);
                  setSelectedDept('ALL');
                }}
                className="w-44"
                options={[
                  { value: 'ALL', label: `🏭 ${tr('Tất cả Nhà máy', 'All Factories', '全工場')}` },
                  ...Array.from(
                    new Set(
                      (stats?.lists?.factoryDepartmentSummary || []).map((s: any) => s.factoryName)
                    )
                  ).map((f: any) => ({ value: f, label: `${tr('Nhà máy', 'Factory', '工場')}: ${f}` })),
                ]}
              />
              <Select
                value={selectedDept}
                onChange={(val) => setSelectedDept(val)}
                className="w-48"
                options={[
                  { value: 'ALL', label: `🏢 ${tr('Tất cả Bộ phận', 'All Departments', '全部署')}` },
                  ...Array.from(
                    new Set(
                      (stats?.lists?.factoryDepartmentSummary || [])
                        .filter(
                          (s: any) => selectedFactory === 'ALL' || s.factoryName === selectedFactory
                        )
                        .map((s: any) => s.departmentName)
                    )
                  ).map((d: any) => ({ value: d, label: `${tr('Bộ phận', 'Dept', '部署')}: ${d}` })),
                ]}
              />
              <Button
                onClick={() => showFactoryDeptMachines(selectedFactory, selectedDept)}
                icon={<SearchOutlined />}
              >
                {tr('Xem DS máy', 'View List', '端末一覧')}
              </Button>
              <Button
                type="primary"
                icon={<FileExcelOutlined />}
                onClick={() => exportFactoryDepartmentExcel(selectedFactory, selectedDept)}
                className="bg-green-600 hover:!bg-green-700 border-none"
              >
                {tr('Xuất Excel theo Bộ lọc', 'Export Filtered Excel', '絞り込みExcel出力')}
              </Button>
            </div>
          </div>
        }
        bordered={false}
        className="shadow-sm rounded-2xl border border-slate-100"
      >
        <Table
          dataSource={(stats?.lists?.factoryDepartmentSummary || []).filter((s: any) => {
            const fOk = selectedFactory === 'ALL' || s.factoryName === selectedFactory;
            const dOk = selectedDept === 'ALL' || s.departmentName === selectedDept;
            return fOk && dOk;
          })}
          rowKey="key"
          size="small"
          pagination={{ pageSize: 8, showSizeChanger: true }}
          scroll={{ x: 'max-content' }}
          columns={[
            {
              title: tr('Nhà máy', 'Factory', '工場'),
              dataIndex: 'factoryName',
              key: 'factoryName',
              width: 140,
              render: (t: string) => (
                <Tag color="geekblue" className="font-bold m-0">
                  🏭 {tDb(t)}
                </Tag>
              ),
            },
            {
              title: tr('Bộ phận / Phòng ban', 'Department', '部署'),
              dataIndex: 'departmentName',
              key: 'departmentName',
              width: 200,
              render: (t: string) => <span className="font-semibold text-slate-700">🏢 {tDb(t)}</span>,
            },
            {
              title: tr('Tổng số máy', 'Total', '合計'),
              dataIndex: 'total',
              key: 'total',
              align: 'center',
              width: 110,
              sorter: (a: any, b: any) => a.total - b.total,
              render: (v: number) => (
                <span className="font-extrabold text-blue-700 text-sm">{v}</span>
              ),
            },
            {
              title: tr('Máy bàn (PC)', 'Desktop', 'PC'),
              dataIndex: 'pcCount',
              key: 'pcCount',
              align: 'center',
              width: 110,
              render: (v: number) => <span className="text-slate-600 font-medium">{v}</span>,
            },
            {
              title: 'Laptop',
              dataIndex: 'laptopCount',
              key: 'laptopCount',
              align: 'center',
              width: 90,
              render: (v: number) => <span className="text-slate-600 font-medium">{v}</span>,
            },
            {
              title: 'Server',
              dataIndex: 'serverCount',
              key: 'serverCount',
              align: 'center',
              width: 90,
              render: (v: number) => <span className="text-slate-600 font-medium">{v}</span>,
            },
            {
              title: tr('Đang hoạt động', 'In Use', '稼働中'),
              dataIndex: 'inUseCount',
              key: 'inUseCount',
              align: 'center',
              width: 130,
              render: (v: number) => <Tag color="success">{v} {unitMachine}</Tag>,
            },
            {
              title: tr('Hỏng / Sửa', 'Broken / Repair', '故障・修理'),
              dataIndex: 'brokenCount',
              key: 'brokenCount',
              align: 'center',
              width: 110,
              render: (v: number) =>
                v > 0 ? <Tag color="error">{v} {unitMachine}</Tag> : <span className="text-gray-300">0</span>,
            },
            {
              title: 'RAM < 8GB',
              dataIndex: 'lowRamCount',
              key: 'lowRamCount',
              align: 'center',
              width: 110,
              render: (v: number) =>
                v > 0 ? (
                  <Tag color="warning">{v} {unitMachine}</Tag>
                ) : (
                  <span className="text-gray-300">0</span>
                ),
            },
            {
              title: tr('Thao tác', 'Actions', '操作'),
              key: 'actions',
              align: 'right',
              width: 190,
              render: (_: any, r: any) => (
                <div className="flex items-center justify-end gap-1.5">
                  <Button
                    size="small"
                    onClick={() => showFactoryDeptMachines(r.factoryName, r.departmentName)}
                  >
                    {tr('Chi tiết', 'Details', '詳細')}
                  </Button>
                  <Button
                    size="small"
                    type="primary"
                    icon={<FileExcelOutlined />}
                    onClick={() => exportFactoryDepartmentExcel(r.factoryName, r.departmentName)}
                    className="bg-green-600 hover:!bg-green-700 border-none"
                  >
                    Excel
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* --- HÀNG 3: NHẬT KÝ THAY ĐỔI LINH KIỆN GẦN ĐÂY & TÂM ĐIỂM CẦN XỬ LÝ --- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Cột trái (2/3): Bảng Nhật ký Thay đổi Phần cứng tự động */}
        <Card
          title={
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-700">
                <ToolOutlined className="text-indigo-600" />
                <span>{tr('Nhật ký Tự động Phát hiện Thay đổi Phần cứng Gần đây', 'Recent Auto-Detected Hardware Changes', '最近のハードウェア構成変更自動検知ログ')}</span>
              </div>
              <Button type="link" size="small" onClick={() => showDetails('UPGRADE')}>
                {tr('Xem tất cả', 'View All', 'すべて見る')} ({cards.upgraded || 0})
              </Button>
            </div>
          }
          bordered={false}
          className="shadow-sm rounded-2xl border border-slate-100 lg:col-span-2"
        >
          {recentUpgrades.length > 0 ? (
            <div className="space-y-2.5">
              {recentUpgrades.map((log: any) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Tag color="blue" className="m-0 font-bold">
                        {log.asset?.name || 'Unknown'}
                      </Tag>
                      {log.asset?.factory?.name && (
                        <span className="text-xs text-slate-500 font-medium">
                          🏭 {log.asset.factory.name}
                          {log.asset?.department?.name ? ` • ${log.asset.department.name}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-700 leading-relaxed">{tDb(log.description)}</div>
                  </div>
                  <div className="text-[11px] text-gray-400 shrink-0 font-mono">
                    {log.startDate ? new Date(log.startDate).toLocaleString(dateLocale) : ''}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={tr('Chưa có biến động tháo lắp linh kiện nào trong 60 ngày qua', 'No hardware component changes detected in the last 60 days', '過去60日間にハードウェア部品の変更はありません')}
            />
          )}
        </Card>

        {/* Cột phải (1/3): Danh mục Cần IT Kiểm tra & Hành động */}
        <Card
          title={
            <div className="flex items-center gap-2 font-bold text-slate-700">
              <AlertOutlined className="text-amber-500" />
              <span>{tr('Hạng mục Cần IT Kiểm tra Ngay', 'Priority IT Action Items', '至急IT確認が必要な項目')}</span>
            </div>
          }
          bordered={false}
          className="shadow-sm rounded-2xl border border-slate-100"
        >
          <div className="space-y-3">
            <div
              onClick={() => showDetails('HEALTH')}
              className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-50 cursor-pointer transition-all flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-rose-800 text-sm flex items-center gap-1.5">
                  <WarningOutlined className="text-rose-600" /> {tr('Cảnh báo S.M.A.R.T & Quá tải', 'S.M.A.R.T & Overload Alerts', 'S.M.A.R.T・高負荷アラート')}
                </div>
                <div className="text-xs text-rose-700 mt-0.5">
                  <b>{healthCrit + healthWarn} {unitMachine}</b> {tr('báo lỗi ổ cứng, đầy phân vùng hoặc RAM cao.', 'with disk S.M.A.R.T warnings, full volume, or high RAM.', 'でディスク異常・容量不足・高メモリを検知。')}
                </div>
              </div>
              <Button size="small" danger>
                {tr('Kiểm tra', 'Inspect', '確認')}
              </Button>
            </div>

            <div
              onClick={() => showDetails('OFFLINE')}
              className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 cursor-pointer transition-all flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-amber-900 text-sm flex items-center gap-1.5">
                  <DisconnectOutlined className="text-amber-600" /> {tr('Máy mất kết nối Agent', 'Offline Agent Endpoints', 'エージェント未接続端末')}
                </div>
                <div className="text-xs text-amber-800 mt-0.5">
                  <b>{cards.offline7d || 0} {unitMachine}</b> {tr('quá 7 ngày chưa gửi thông tin về hệ thống.', 'have not synced for over 7 days.', 'が7日以上データ未同期です。')}
                </div>
              </div>
              <Button size="small" className="border-amber-400 text-amber-700">
                {tr('Rà soát', 'Review', '精査')}
              </Button>
            </div>

            <div
              onClick={() => showDetails('UNLICENSED')}
              className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/50 hover:bg-purple-50 cursor-pointer transition-all flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-purple-900 text-sm flex items-center gap-1.5">
                  <SafetyCertificateOutlined className="text-purple-600" /> {tr('Bản quyền Windows / Key', 'Windows / License Keys', 'Windows・キーライセンス')}
                </div>
                <div className="text-xs text-purple-800 mt-0.5">
                  <b>{cards.unlicensedOs || 0} {unitMachine}</b> {tr('chưa kích hoạt Windows &', 'unlicensed Windows &', '未認証Windows・')}{' '}
                  <b>{cards.expiringKeys || 0} key</b> {tr('sắp hết hạn.', 'expiring soon.', '期限間近。')}
                </div>
              </div>
              <Button size="small" className="border-purple-400 text-purple-700">
                {tr('Xem', 'View', '表示')}
              </Button>
            </div>

            <div
              onClick={() => showDetails('LOW_RAM')}
              className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/50 hover:bg-blue-50 cursor-pointer transition-all flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-blue-900 text-sm flex items-center gap-1.5">
                  <CheckCircleOutlined className="text-blue-600" /> {tr('Kế hoạch Nâng cấp RAM/SSD', 'RAM / SSD Upgrade Plan', 'RAM・SSD増設計画')}
                </div>
                <div className="text-xs text-blue-800 mt-0.5">
                  <b>{cards.lowRam || 0} {unitMachine}</b> RAM &lt; 8GB & <b>{hddOnlyCount} {unitMachine}</b> {tr('chạy HDD cơ.', 'running HDD only.', 'がHDDのみ稼働。')}
                </div>
              </div>
              <AntTooltip title={tr('Mở danh sách và xuất file Excel đề xuất nâng cấp', 'Open list and export upgrade Excel report', 'リストを開いて増設提案Excelを出力')}>
                <Button size="small" type="primary" ghost>
                  {tr('Danh sách', 'List', '一覧')}
                </Button>
              </AntTooltip>
            </div>
          </div>
        </Card>
      </div>

      {/* --- MODAL HIỂN THỊ DANH SÁCH CHI TIẾT & XUẤT EXCEL --- */}
      <Modal
        title={
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 w-full">
            <div className="flex items-center gap-2 text-base sm:text-lg font-bold text-slate-800">
              {modalConfig.type === 'BROKEN' || modalConfig.type === 'HEALTH' ? (
                <AlertOutlined className="text-red-500" />
              ) : modalConfig.type === 'UPGRADE' ? (
                <ToolOutlined className="text-indigo-500" />
              ) : modalConfig.type === 'OFFLINE' ? (
                <DisconnectOutlined className="text-amber-500" />
              ) : (
                <SafetyCertificateOutlined className="text-blue-500" />
              )}
              <span>{modalConfig.title}</span>
            </div>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <Input
                placeholder={tr('Tìm tên máy, IP, người dùng...', 'Search hostname, IP, user...', '端末名・IP・利用者で検索...')}
                prefix={<SearchOutlined className="text-gray-400" />}
                value={modalSearchText}
                onChange={(e) => setModalSearchText(e.target.value)}
                className="flex-1 sm:w-56"
                allowClear
              />
              <Button
                type="primary"
                icon={<FileExcelOutlined />}
                onClick={exportToExcel}
                className="bg-green-600 hover:!bg-green-700 border-none"
              >
                {tr('Xuất Excel', 'Export Excel', 'Excel出力')} ({getFilteredModalData().length})
              </Button>
            </div>
          </div>
        }
        open={modalConfig.open}
        onCancel={() => {
          setModalConfig({ ...modalConfig, open: false });
          setModalSearchText('');
        }}
        footer={
          <Button
            key="close"
            type="primary"
            onClick={() => {
              setModalConfig({ ...modalConfig, open: false });
              setModalSearchText('');
            }}
            className="rounded-lg px-6"
          >
            {tr('Đóng', 'Close', '閉じる')}
          </Button>
        }
        width="min(96vw, 1020px)"
        closeIcon={false}
        className="custom-modal"
      >
        <div className="py-4 border-t border-gray-100">
          <Table
            dataSource={getFilteredModalData()}
            columns={getModalColumns()}
            rowKey="id"
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 7, position: ['bottomCenter'], showSizeChanger: false }}
            size="middle"
            className="border border-gray-100 rounded-lg overflow-hidden"
            rowClassName="hover:bg-slate-50 transition-colors"
            locale={{ emptyText: <Empty description={tr('Không có thiết bị nào trong danh sách này', 'No devices found in this list', '該当する機器はありません')} /> }}
          />
        </div>
      </Modal>
    </div>
  );
};

export default Dashboard;
