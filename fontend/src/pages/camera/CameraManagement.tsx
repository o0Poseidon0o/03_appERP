import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Card,
  Tabs,
  Table,
  Tag,
  Button,
  Input,
  InputNumber,
  Select,
  Switch,
  Modal,
  Form,
  Space,
  Tooltip,
  Popconfirm,
  Empty,
  Alert,
  Badge,
  Progress,
  Spin,
  Row,
  Col,
  Segmented,
  App as AntdApp,
} from 'antd';
import {
  VideoCameraOutlined,
  HddOutlined,
  ReloadOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  SyncOutlined,
  ToolOutlined,
  PoweroffOutlined,
  FileExcelOutlined,
  SafetyCertificateOutlined,
  MailOutlined,
  SendOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  WarningOutlined,
  ClockCircleOutlined,
  SearchOutlined,
  ApiOutlined,
  ExperimentOutlined,
  DatabaseOutlined,
  GlobalOutlined,
  DesktopOutlined,
  PlayCircleOutlined,
  PauseCircleOutlined,
  AppstoreOutlined,
  FullscreenOutlined,
  LeftOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useHasPermission } from '../../hooks/useHasPermission';
import CameraLivePlayer, { type StreamRenderMode } from './CameraLivePlayer';

const CAMERA_API_BASE = '/camera-api';

interface StorageInfo {
  status?: string;
  message?: string;
  total_gb?: number;
  used_gb?: number;
  disks?: Array<{ name?: string; status?: string; total_gb?: number; used_gb?: number }>;
}

interface CameraDevice {
  id: string;
  name: string;
  brand?: 'dahua' | 'hikvision' | 'rtsp';
  ip: string;
  port: number;
  rtsp_port?: number;
  rtsp_preset?: string;
  rtsp_url?: string;
  rtsp_sub_url?: string;
  username: string;
  password?: string;
  location: string;
  channel_count: number;
  serial_no?: string;
  status: string;
  is_mock?: boolean;
  mock_storage_status?: string;
  storage?: StorageInfo;
  storage_status?: string;
  last_seen?: string;
  last_check?: string;
}

interface CameraChannel {
  id: string;
  device_id: string;
  device_name?: string;
  channel_no: number;
  name: string;
  serial_no?: string;
  zone?: string;
  status: string;
  enabled?: boolean;
  last_seen?: string;
  last_check?: string;
}

interface CameraEvent {
  id: string;
  target_type: string;
  target_id: string;
  target_name: string;
  device_id: string;
  device_name?: string;
  channel_no?: number;
  event: string;
  timestamp: string;
  resolved_at?: string | null;
  duration_seconds?: number | null;
  is_maintenance?: boolean;
  note?: string;
}

interface RetentionRow {
  year: number;
  month: number;
  total_events: number;
  resolved_events: number;
}

const CameraManagement: React.FC = () => {
  const { message } = AntdApp.useApp();
  const { token, user } = useAuth();
  const { tr, dateLocale } = useLanguage();
  const { hasPermission } = useHasPermission();

  const canManage =
    user?.roleId === 'ROLE-ADMIN' ||
    user?.role?.id === 'ROLE-ADMIN' ||
    hasPermission('CAMERA_MANAGE');

  const [activeTab, setActiveTab] = useState<string>('monitor');
  const [loading, setLoading] = useState<boolean>(true);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [scanning, setScanning] = useState<boolean>(false);

  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [channels, setChannels] = useState<CameraChannel[]>([]);
  const [events, setEvents] = useState<CameraEvent[]>([]);
  const [monthlyReport, setMonthlyReport] = useState<any>(null);
  const [retentionStats, setRetentionStats] = useState<RetentionRow[]>([]);

  const [locationFilter, setLocationFilter] = useState<'all' | 'lan' | 'vpn' | 'issues'>('all');
  const [eventFilterStatus, setEventFilterStatus] = useState<'all' | 'unresolved' | 'resolved'>('all');
  const [eventSearch, setEventSearch] = useState<string>('');

  const now = new Date();
  const [reportYear, setReportYear] = useState<number>(now.getFullYear());
  const [reportMonth, setReportMonth] = useState<number>(now.getMonth() + 1);
  const [reporterName, setReporterName] = useState<string>(user?.fullName || '');

  // Modals
  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<CameraDevice | null>(null);
  const [deviceForm] = Form.useForm();
  const [savingDevice, setSavingDevice] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [testConnResult, setTestConnResult] = useState<any>(null);

  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<CameraChannel | null>(null);
  const [channelForm] = Form.useForm();

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CameraEvent | null>(null);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [emailForm] = Form.useForm();
  const [savingEmail, setSavingEmail] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);

  // Live View states
  const [liveGridSize, setLiveGridSize] = useState<1 | 4 | 9 | 16>(4);
  const [liveDeviceFilter, setLiveDeviceFilter] = useState<string>('all');
  const [liveQuality, setLiveQuality] = useState<'sub' | 'main'>('sub');
  const [liveStreamPref, setLiveStreamPref] = useState<'auto' | 'mp4' | 'snapshot'>('auto');
  const [livePage, setLivePage] = useState<number>(1);
  const [livePaused, setLivePaused] = useState<boolean>(false);
  const [liveModalTarget, setLiveModalTarget] = useState<{
    device: CameraDevice;
    channel: CameraChannel;
  } | null>(null);
  const [go2rtcReady, setGo2rtcReady] = useState<boolean | null>(null);
  const liveGridContainerRef = useRef<HTMLDivElement | null>(null);

  const selectedBrand = Form.useWatch('brand', deviceForm) || 'dahua';
  const selectedRtspPreset = Form.useWatch('rtsp_preset', deviceForm) || 'imou';

  const authFetch = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const headers: Record<string, string> = {
        ...((options.headers as Record<string, string>) || {}),
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`${CAMERA_API_BASE}${path}`, {
        ...options,
        headers,
      });
      return res;
    },
    [token]
  );

  const fetchCoreData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [devRes, chRes, evRes] = await Promise.all([
        authFetch('/devices'),
        authFetch('/channels'),
        authFetch('/events?limit=200'),
      ]);

      if (!devRes.ok) {
        const errData = await devRes.json().catch(() => ({}));
        throw new Error(errData.detail || `HTTP ${devRes.status}`);
      }

      const [devData, chData, evData] = await Promise.all([
        devRes.json(),
        chRes.ok ? chRes.json() : [],
        evRes.ok ? evRes.json() : [],
      ]);

      setDevices(Array.isArray(devData) ? devData : []);
      setChannels(Array.isArray(chData) ? chData : []);
      setEvents(Array.isArray(evData) ? evData : []);
      setServiceError(null);
    } catch (err: any) {
      setServiceError(
        err?.message ||
          tr(
            'Không thể kết nối dịch vụ Camera (cổng nội bộ 8000 trong erp_backend). Vui lòng kiểm tra log erp_backend.',
            'Unable to connect to Camera Service (port 8000 inside erp_backend).',
            'カメラ監視サービス（erp_backend内ポート8000）に接続できません。'
          )
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, [authFetch, tr]);

  const fetchReportAndRetention = useCallback(async () => {
    try {
      const [repRes, retRes] = await Promise.all([
        authFetch(`/reports/monthly?year=${reportYear}&month=${reportMonth}`),
        authFetch(`/data/retention-stats?year=${reportYear}`),
      ]);
      if (repRes.ok) setMonthlyReport(await repRes.json());
      if (retRes.ok) setRetentionStats(await retRes.json());
    } catch {
      // silent
    }
  }, [authFetch, reportYear, reportMonth]);

  const fetchEmailConfig = useCallback(async () => {
    try {
      const res = await authFetch('/settings/email');
      if (res.ok) {
        const data = await res.json();
        emailForm.setFieldsValue({
          enabled: Boolean(data.enabled),
          smtp_host: data.smtp_host || 'smtp.gmail.com',
          smtp_port: data.smtp_port || 587,
          smtp_user: data.smtp_user || '',
          smtp_password: data.smtp_password || '',
          sender_email: data.sender_email || '',
          recipient_emails: data.recipient_emails || '',
          use_tls: data.use_tls !== false,
        });
      }
    } catch {
      // silent
    }
  }, [authFetch, emailForm]);

  useEffect(() => {
    fetchCoreData();
    const timer = setInterval(() => fetchCoreData(true), 30000);
    return () => clearInterval(timer);
  }, [fetchCoreData]);

  const fetchStreamStatus = useCallback(async () => {
    try {
      const res = await authFetch('/stream/status');
      if (res.ok) {
        const data = await res.json();
        setGo2rtcReady(Boolean(data.go2rtc_ready));
      }
    } catch {
      setGo2rtcReady(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (activeTab === 'reports') {
      fetchReportAndRetention();
    } else if (activeTab === 'email') {
      fetchEmailConfig();
    } else if (activeTab === 'live') {
      fetchStreamStatus();
    }
  }, [activeTab, fetchReportAndRetention, fetchEmailConfig, fetchStreamStatus]);

  useEffect(() => {
    if (liveModalTarget) {
      fetchStreamStatus();
    }
  }, [liveModalTarget, fetchStreamStatus]);

  const liveChannelItems = useMemo(() => {
    const list: Array<{ device: CameraDevice; channel: CameraChannel }> = [];
    const targetDevices =
      liveDeviceFilter === 'all'
        ? devices
        : devices.filter((d) => d.id === liveDeviceFilter);

    targetDevices.forEach((dev) => {
      const devChs = channels
        .filter((c) => c.device_id === dev.id)
        .sort((a, b) => a.channel_no - b.channel_no);

      const activeChs = devChs.filter(
        (c) => c.enabled !== false && c.status !== 'unconnected' && c.status !== 'disabled'
      );
      const chosen = activeChs.length > 0 ? activeChs : devChs;
      chosen.forEach((ch) => list.push({ device: dev, channel: ch }));
    });

    return list;
  }, [devices, channels, liveDeviceFilter]);

  const totalLivePages = Math.max(1, Math.ceil(liveChannelItems.length / liveGridSize));

  useEffect(() => {
    if (livePage > totalLivePages) {
      setLivePage(1);
    }
  }, [livePage, totalLivePages]);

  const pagedLiveItems = useMemo(() => {
    const start = (livePage - 1) * liveGridSize;
    return liveChannelItems.slice(start, start + liveGridSize);
  }, [liveChannelItems, livePage, liveGridSize]);

  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const resolvedGridStreamMode: StreamRenderMode = useMemo(() => {
    if (liveStreamPref === 'mp4') return 'mp4';
    if (liveStreamPref === 'snapshot') return 'snapshot';
    // Auto mode: fMP4 30fps cho lưới 1 & 4 (hoặc mọi lưới trên HTTPS/HTTP2); Snapshot 2s cho lưới 9 & 16 trên HTTP LAN để tránh giới hạn 6 kết nối/origin của trình duyệt
    if (liveGridSize <= 4 || isHttps) return 'mp4';
    return 'snapshot';
  }, [liveStreamPref, liveGridSize, isHttps]);

  // --- FORMATTERS ---
  const formatDateTime = (dt?: string | null) => {
    if (!dt) return '-';
    const d = new Date(dt);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleString(dateLocale);
  };

  const formatDuration = (seconds?: number | null, startTime?: string) => {
    const ongoingLabel = tr('Đang tiếp diễn', 'Ongoing', '継続中');
    if (seconds !== null && seconds !== undefined) {
      const mins = Math.round(seconds / 60);
      if (mins < 60) return `${mins} ${tr('phút', 'min', '分')}`;
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return `${h}${tr('g', 'h', '時間')} ${m}${tr('p', 'm', '分')}`;
    }
    if (startTime) {
      const diffMins = Math.max(0, Math.round((Date.now() - new Date(startTime).getTime()) / 60000));
      if (diffMins < 60) return `${ongoingLabel} (${diffMins}${tr('p', 'm', '分')})`;
      return `${ongoingLabel} (${Math.floor(diffMins / 60)}${tr('g', 'h', '時間')} ${diffMins % 60}${tr('p', 'm', '分')})`;
    }
    return ongoingLabel;
  };

  // --- KPI STATS ---
  const stats = useMemo(() => {
    const totalDevices = devices.length;
    const onlineDevices = devices.filter((d) => d.status === 'online').length;
    const diskErrorDevices = devices.filter(
      (d) => d.storage_status === 'error' || d.storage_status === 'no_disk'
    ).length;

    const monitoredChannels = channels.filter(
      (c) => c.enabled !== false && c.status !== 'unconnected' && c.status !== 'disabled'
    );
    const onlineChannels = monitoredChannels.filter((c) => c.status === 'online').length;
    const issueChannels = monitoredChannels.filter(
      (c) => c.status === 'video_loss' || c.status === 'offline'
    ).length;
    const unresolvedEvents = events.filter((e) => !e.resolved_at).length;

    return {
      totalDevices,
      onlineDevices,
      diskErrorDevices,
      totalMonitoredChannels: monitoredChannels.length,
      onlineChannels,
      issueChannels,
      unresolvedEvents,
    };
  }, [devices, channels, events]);

  const filteredDevices = useMemo(() => {
    return devices.filter((dev) => {
      const loc = (dev.location || '').toLowerCase();
      const devChs = channels.filter((c) => c.device_id === dev.id);
      const hasIssue =
        dev.status === 'offline' ||
        dev.storage_status === 'error' ||
        dev.storage_status === 'no_disk' ||
        devChs.some((c) => c.status === 'video_loss' || c.status === 'offline');

      if (locationFilter === 'lan') return loc.includes('lan') || loc.includes('nội bộ');
      if (locationFilter === 'vpn') return loc.includes('vpn') || loc.includes('tỉnh') || loc.includes('chi nhánh');
      if (locationFilter === 'issues') return hasIssue;
      return true;
    });
  }, [devices, channels, locationFilter]);

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (eventFilterStatus === 'unresolved' && ev.resolved_at) return false;
      if (eventFilterStatus === 'resolved' && !ev.resolved_at) return false;
      if (q) {
        const hay = `${ev.target_name || ''} ${ev.device_name || ''} ${ev.note || ''} ${ev.event || ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [events, eventFilterStatus, eventSearch]);

  // --- ACTIONS ---
  const handleScanNow = async () => {
    setScanning(true);
    try {
      const res = await authFetch('/monitor/scan-now', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || tr('Lỗi quét hệ thống', 'Scan failed', 'スキャンに失敗しました'));
      message.success(tr('Đã quét cập nhật toàn bộ đầu thu & Camera!', 'Full NVR & Camera scan completed!', '全NVR・カメラのスキャンが完了しました'));
      await fetchCoreData(true);
      if (activeTab === 'reports') await fetchReportAndRetention();
    } catch (err: any) {
      message.error(err.message);
    } finally {
      setScanning(false);
    }
  };

  const openAddDevice = () => {
    setEditingDevice(null);
    setTestConnResult(null);
    deviceForm.resetFields();
    deviceForm.setFieldsValue({
      brand: 'dahua',
      port: 80,
      rtsp_port: 554,
      rtsp_preset: 'imou',
      rtsp_url: '',
      rtsp_sub_url: '',
      username: 'admin',
      location: 'Nội bộ (LAN)',
      channel_count: 8,
      is_mock: false,
      mock_storage_status: 'normal',
    });
    setDeviceModalOpen(true);
  };

  const openEditDevice = (dev: CameraDevice) => {
    setEditingDevice(dev);
    setTestConnResult(null);
    deviceForm.setFieldsValue({
      name: dev.name,
      brand: dev.brand || 'dahua',
      ip: dev.ip,
      port: dev.port || 80,
      rtsp_port: dev.rtsp_port || 554,
      rtsp_preset: dev.rtsp_preset || 'imou',
      rtsp_url: dev.rtsp_url || '',
      rtsp_sub_url: dev.rtsp_sub_url || '',
      username: dev.username || 'admin',
      password: dev.password || '',
      location: dev.location || 'Nội bộ (LAN)',
      channel_count: dev.channel_count || 8,
      serial_no: dev.serial_no || '',
      is_mock: Boolean(dev.is_mock),
      mock_storage_status: dev.mock_storage_status || 'normal',
    });
    setDeviceModalOpen(true);
  };

  const handleTestConnection = async () => {
    try {
      const vals = deviceForm.getFieldsValue();
      if (!vals.ip && !vals.is_mock) {
        message.warning(tr('Vui lòng nhập địa chỉ IP thiết bị trước!', 'Please enter device IP address first!', '先にIPアドレスを入力してください'));
        return;
      }
      setTestingConn(true);
      setTestConnResult(null);
      const res = await authFetch('/devices/test-connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand: vals.brand || 'dahua',
          ip: vals.ip || '127.0.0.1',
          port: Number(vals.port) || 80,
          rtsp_port: Number(vals.rtsp_port) || 554,
          rtsp_preset: vals.rtsp_preset || 'imou',
          rtsp_url: vals.rtsp_url || undefined,
          username: vals.username || 'admin',
          password: vals.password || '',
          is_mock: Boolean(vals.is_mock),
          mock_storage_status: vals.mock_storage_status || 'normal',
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setTestConnResult({
          success: false,
          message:
            (data && (data.detail || data.message)) ||
            tr(
              `Không kết nối được dịch vụ Camera (HTTP ${res.status}). Hãy kiểm tra trạng thái dịch vụ trong Quản trị Máy chủ.`,
              `Unable to reach Camera service (HTTP ${res.status}).`,
              `カメラサービスに接続できません（HTTP ${res.status}）。`
            ),
        });
        return;
      }
      setTestConnResult(data);
      const detectedCh = data.details?.channels || data.channel_count;
      if (data.success && detectedCh) {
        deviceForm.setFieldValue('channel_count', detectedCh);
      }
      if (data.success && data.details?.serial && !deviceForm.getFieldValue('serial_no')) {
        deviceForm.setFieldValue('serial_no', data.details.serial);
      }
    } catch (err: any) {
      setTestConnResult({ success: false, message: err.message });
    } finally {
      setTestingConn(false);
    }
  };

  const handleSubmitDevice = async () => {
    try {
      const vals = await deviceForm.validateFields();
      setSavingDevice(true);
      const payload = {
        ...vals,
        brand: vals.brand || 'dahua',
        port: Number(vals.port) || 80,
        rtsp_port: Number(vals.rtsp_port) || 554,
        channel_count:
          vals.brand === 'rtsp'
            ? Math.max(1, Number(vals.channel_count) || 1)
            : Number(vals.channel_count) || 0,
      };
      const url = editingDevice ? `/devices/${editingDevice.id}` : '/devices';
      const method = editingDevice ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || tr('Lưu đầu thu thất bại', 'Failed to save NVR', 'NVRの保存に失敗しました'));
      message.success(
        editingDevice
          ? tr('Đã cập nhật thông tin đầu thu!', 'NVR updated successfully!', 'NVR情報を更新しました')
          : tr('Đã thêm đầu thu mới và đang tự động quét kênh!', 'NVR added and scanning channels!', 'NVRを追加しチャンネルをスキャン中です')
      );
      setDeviceModalOpen(false);
      await fetchCoreData(true);
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(err.message);
    } finally {
      setSavingDevice(false);
    }
  };

  const handleDeleteDevice = async (dev: CameraDevice) => {
    try {
      const res = await authFetch(`/devices/${dev.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(tr('Không thể xóa đầu thu', 'Failed to delete NVR', '削除に失敗しました'));
      message.success(tr(`Đã xóa đầu thu ${dev.name}`, `Deleted NVR ${dev.name}`, `NVR ${dev.name} を削除しました`));
      await fetchCoreData(true);
    } catch (err: any) {
      message.error(err.message);
    }
  };

  const handleCheckStorage = async (dev: CameraDevice) => {
    try {
      const res = await authFetch(`/devices/${dev.id}/check-storage`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      message.info(data.message || tr('Đã kiểm tra ổ cứng', 'Storage checked', 'HDD診断完了'));
      await fetchCoreData(true);
    } catch (err: any) {
      message.error(err.message);
    }
  };

  const handleSyncChannels = async (dev: CameraDevice) => {
    try {
      const res = await authFetch(`/devices/${dev.id}/sync-channels`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Error');
      message.success(data.message || tr('Đã đồng bộ kênh từ đầu thu!', 'Channels synced!', 'チャンネル同期完了'));
      await fetchCoreData(true);
    } catch (err: any) {
      message.error(err.message);
    }
  };

  const handleToggleDeviceMaintenance = async (dev: CameraDevice) => {
    try {
      const res = await authFetch(`/devices/${dev.id}/toggle-maintenance`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Error');
      message.success(data.message);
      await fetchCoreData(true);
    } catch (err: any) {
      message.error(err.message);
    }
  };

  const handleToggleChannelMaintenance = async (ch: CameraChannel) => {
    try {
      const res = await authFetch(`/channels/${ch.id}/toggle-maintenance`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Error');
      message.success(data.message);
      await fetchCoreData(true);
    } catch (err: any) {
      message.error(err.message);
    }
  };

  const handleToggleChannelEnable = async (ch: CameraChannel) => {
    try {
      const res = await authFetch(`/channels/${ch.id}/toggle-enable`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Error');
      message.success(data.message);
      await fetchCoreData(true);
    } catch (err: any) {
      message.error(err.message);
    }
  };

  const handleToggleSimulation = async (ch: CameraChannel) => {
    try {
      const res = await authFetch(`/channels/${ch.id}/toggle-simulation`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Error');
      message.info(data.message);
      await fetchCoreData(true);
    } catch (err: any) {
      message.error(err.message);
    }
  };

  const openEditChannel = (ch: CameraChannel) => {
    setEditingChannel(ch);
    channelForm.setFieldsValue({
      name: ch.name,
      serial_no: ch.serial_no || '',
      zone: ch.zone || '',
    });
    setChannelModalOpen(true);
  };

  const handleSaveChannel = async () => {
    if (!editingChannel) return;
    try {
      const vals = await channelForm.validateFields();
      const res = await authFetch(`/channels/${editingChannel.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vals),
      });
      if (!res.ok) throw new Error(tr('Không thể cập nhật camera', 'Failed to update camera', 'カメラ更新に失敗しました'));
      message.success(tr('Đã cập nhật thông tin Camera!', 'Camera updated!', 'カメラ情報を更新しました'));
      setChannelModalOpen(false);
      await fetchCoreData(true);
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(err.message);
    }
  };

  const handleSaveEventNote = async () => {
    if (!editingEvent) return;
    setSavingNote(true);
    try {
      const res = await authFetch(`/events/${editingEvent.id}/note`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: noteText }),
      });
      if (!res.ok) throw new Error(tr('Không thể lưu ghi chú', 'Failed to save note', 'メモの保存に失敗しました'));
      message.success(tr('Đã lưu ghi chú giải trình (sẽ in vào biểu mẫu Hải Quan)!', 'Incident note saved!', '対応メモを保存しました'));
      setNoteModalOpen(false);
      await fetchCoreData(true);
      if (activeTab === 'reports') await fetchReportAndRetention();
    } catch (err: any) {
      message.error(err.message);
    } finally {
      setSavingNote(false);
    }
  };

  const downloadExcelWithAuth = async (path: string, fallbackFilename: string) => {
    setDownloadingExcel(true);
    try {
      const res = await authFetch(path);
      if (!res.ok) throw new Error(tr('Lỗi xuất file Excel', 'Excel export failed', 'Excel出力に失敗しました'));
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallbackFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      message.success(tr('Đã tải xuống file Excel!', 'Excel file downloaded!', 'Excelファイルをダウンロードしました'));
    } catch (err: any) {
      message.error(err.message);
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleCleanupMonth = async (y: number, m: number) => {
    try {
      const res = await authFetch(`/data/cleanup-month?year=${y}&month=${m}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Error');
      message.success(data.message);
      await fetchReportAndRetention();
      await fetchCoreData(true);
    } catch (err: any) {
      message.error(err.message);
    }
  };

  const handleSaveEmail = async () => {
    try {
      const vals = await emailForm.validateFields();
      setSavingEmail(true);
      const res = await authFetch('/settings/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...vals,
          smtp_port: Number(vals.smtp_port) || 587,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Error');
      message.success(data.message || tr('Đã lưu cấu hình Email!', 'Email settings saved!', 'メール設定を保存しました'));
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(err.message);
    } finally {
      setSavingEmail(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    try {
      const res = await authFetch('/settings/email/test', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        message.success(data.message);
      } else {
        message.warning(data.message || tr('Gửi email thất bại', 'Test email failed', 'テスト送信に失敗しました'));
      }
    } catch (err: any) {
      message.error(err.message);
    } finally {
      setTestingEmail(false);
    }
  };

  // --- STATUS TAG HELPERS ---
  const renderBrandTag = (brand?: string) => {
    const b = (brand || 'dahua').toLowerCase();
    if (b === 'hikvision') {
      return <Tag color="volcano" className="font-semibold m-0">Hikvision / HiLook</Tag>;
    }
    if (b === 'rtsp') {
      return <Tag color="geekblue" className="font-semibold m-0">IP Camera (RTSP)</Tag>;
    }
    return <Tag color="blue" className="font-semibold m-0">Dahua / KBVision</Tag>;
  };

  const renderDeviceStatusTag = (status: string) => {
    if (status === 'online')
      return <Tag color="success" icon={<CheckCircleOutlined />}>{tr('Trực tuyến', 'Online', 'オンライン')}</Tag>;
    if (status === 'offline')
      return <Tag color="error" icon={<CloseCircleOutlined />}>{tr('Mất kết nối', 'Offline', 'オフライン')}</Tag>;
    if (status === 'maintenance')
      return <Tag color="warning" icon={<ToolOutlined />}>{tr('Đang bảo trì', 'Maintenance', 'メンテナンス中')}</Tag>;
    return <Tag color="default">{tr('Chưa quét', 'Unknown', '未確認')}</Tag>;
  };

  const renderChannelStatusBadge = (ch: CameraChannel) => {
    if (ch.status === 'maintenance')
      return <Tag color="warning" className="m-0 text-[11px]">{tr('Bảo trì', 'Maint.', '保守中')}</Tag>;
    if (ch.enabled === false || ch.status === 'disabled')
      return <Tag color="default" className="m-0 text-[11px]">{tr('Tắt theo dõi', 'Disabled', '監視オフ')}</Tag>;
    if (ch.status === 'unconnected')
      return <Tag color="default" className="m-0 text-[11px]">{tr('Chưa gắn cam', 'Empty', '未接続')}</Tag>;
    if (ch.status === 'video_loss' || ch.status === 'offline')
      return <Tag color="error" className="m-0 text-[11px] font-bold">{tr('Mất tín hiệu', 'Video Loss', '映像消失')}</Tag>;
    return <Tag color="success" className="m-0 text-[11px]">{tr('Hoạt động', 'Online', '正常')}</Tag>;
  };

  const renderStorageTag = (dev: CameraDevice) => {
    const st = dev.storage_status || dev.storage?.status;
    const msg = dev.storage?.message;
    if (st === 'error' || st === 'no_disk') {
      return (
        <Tooltip title={msg || tr('Phát hiện lỗi ổ cứng đầu thu!', 'NVR HDD error detected!', 'NVR HDD異常を検出')}>
          <Tag color="error" icon={<HddOutlined />}>
            {st === 'no_disk'
              ? tr('Không có HDD', 'No HDD', 'HDD未検出')
              : tr('Lỗi ổ cứng HDD', 'HDD Error', 'HDD異常')}
          </Tag>
        </Tooltip>
      );
    }
    if (st === 'normal') {
      return (
        <Tooltip title={msg || tr('Ổ cứng hoạt động bình thường', 'HDD healthy', 'HDD正常')}>
          <Tag color="cyan" icon={<HddOutlined />}>
            {tr('HDD Tốt', 'HDD OK', 'HDD正常')}
            {dev.storage?.total_gb ? ` (${dev.storage.total_gb}GB)` : ''}
          </Tag>
        </Tooltip>
      );
    }
    return null;
  };

  const yearsOptions = useMemo(() => {
    const cur = new Date().getFullYear();
    return [cur - 2, cur - 1, cur, cur + 1].map((y) => ({ label: String(y), value: y }));
  }, []);

  const monthsOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        label: tr(`Tháng ${i + 1}`, `Month ${i + 1}`, `${i + 1}月`),
        value: i + 1,
      })),
    [tr]
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <Spin size="large" tip={tr('Đang tải Hệ thống Giám sát Camera...', 'Loading Camera Monitoring...', 'カメラ監視システムを読み込み中...')} />
      </div>
    );
  }

  return (
    <div className="p-2 sm:p-4 space-y-4">
      {/* HEADER */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 text-xl shrink-0">
            <VideoCameraOutlined />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-800 m-0">
              {tr(
                'Giám sát & Xem trực tiếp Camera Đa hãng',
                'Multi-Brand Camera Monitoring & Live View',
                'マルチブランド カメラ監視・ライブ映像システム'
              )}
            </h2>
            <div className="text-xs text-slate-500 mt-0.5">
              {tr(
                'Hỗ trợ Dahua / KBVision • Hikvision / HiLook • Camera IP RTSP (Imou, Ezviz, Tapo, Uniview) • Xem Live trên web & Xuất báo cáo Hải Quan 31 ngày',
                'Supports Dahua / KBVision • Hikvision / HiLook • RTSP IP Cameras (Imou, Ezviz, Tapo, Uniview) • Built-in Live View & 31-day Customs Excel',
                'Dahua/KBVision・Hikvision/HiLook・RTSPカメラ対応・Webライブ視聴・31日間税関検査Excel出力'
              )}
            </div>
          </div>
        </div>

        <Space wrap>
          {canManage && (
            <Button
              icon={<SyncOutlined spin={scanning} />}
              onClick={handleScanNow}
              loading={scanning}
            >
              {tr('Quét ngay', 'Scan Now', '今すぐスキャン')}
            </Button>
          )}
          <Button icon={<ReloadOutlined />} onClick={() => fetchCoreData()}>
            {tr('Tải lại', 'Refresh', '再読み込み')}
          </Button>
          {canManage && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openAddDevice}>
              {tr('Thêm Đầu thu / Camera', 'Add NVR / Camera', 'NVR・カメラ追加')}
            </Button>
          )}
        </Space>
      </div>

      {serviceError && (
        <Alert
          type="error"
          showIcon
          message={tr('Chưa kết nối được dịch vụ Camera', 'Camera Service Unavailable', 'カメラサービス未接続')}
          description={serviceError}
        />
      )}

      {/* KPI CARDS */}
      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small" className="rounded-xl shadow-sm border border-slate-100">
            <div className="text-xs text-slate-500">{tr('Đầu thu NVR trực tuyến', 'NVRs Online', 'NVR稼働状況')}</div>
            <div className="text-2xl font-extrabold text-indigo-600 mt-1">
              {stats.onlineDevices} <span className="text-sm font-normal text-slate-400">/ {stats.totalDevices}</span>
            </div>
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" className="rounded-xl shadow-sm border border-slate-100">
            <div className="text-xs text-slate-500">{tr('Mắt Camera hoạt động', 'Cameras Online', 'カメラ正常稼働')}</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">
              {stats.onlineChannels}{' '}
              <span className="text-sm font-normal text-slate-400">/ {stats.totalMonitoredChannels}</span>
            </div>
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" className="rounded-xl shadow-sm border border-slate-100">
            <div className="text-xs text-slate-500">{tr('Camera mất tín hiệu', 'Video Loss / Offline', '映像消失・オフライン')}</div>
            <div className={`text-2xl font-extrabold mt-1 ${stats.issueChannels > 0 ? 'text-red-600' : 'text-slate-600'}`}>
              {stats.issueChannels}
            </div>
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" className="rounded-xl shadow-sm border border-slate-100">
            <div className="text-xs text-slate-500">{tr('Cảnh báo HDD / Sự cố mở', 'HDD Alerts / Open Issues', 'HDD異常 / 未解決件数')}</div>
            <div className={`text-2xl font-extrabold mt-1 ${stats.diskErrorDevices + stats.unresolvedEvents > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {stats.diskErrorDevices} HDD • {stats.unresolvedEvents} {tr('sự cố', 'open', '件')}
            </div>
          </Card>
        </Col>
      </Row>

      {/* MAIN TABS */}
      <Card className="rounded-2xl shadow-sm border border-slate-100">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'monitor',
              label: (
                <span>
                  <DesktopOutlined /> {tr('Giám sát Trực tiếp', 'Live Monitor', 'ライブ監視')}
                </span>
              ),
              children: (
                <div className="space-y-4">
                  {/* Location Filter */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Space wrap>
                      <Button
                        type={locationFilter === 'all' ? 'primary' : 'default'}
                        size="small"
                        onClick={() => setLocationFilter('all')}
                      >
                        {tr('Tất cả', 'All', 'すべて')} ({devices.length})
                      </Button>
                      <Button
                        type={locationFilter === 'lan' ? 'primary' : 'default'}
                        size="small"
                        onClick={() => setLocationFilter('lan')}
                      >
                        {tr('Nội bộ (LAN)', 'Internal (LAN)', '社内 (LAN)')}
                      </Button>
                      <Button
                        type={locationFilter === 'vpn' ? 'primary' : 'default'}
                        size="small"
                        onClick={() => setLocationFilter('vpn')}
                      >
                        <GlobalOutlined /> {tr('Chi nhánh (VPN)', 'Branch (VPN)', '拠点 (VPN)')}
                      </Button>
                      <Button
                        type={locationFilter === 'issues' ? 'primary' : 'default'}
                        danger={locationFilter === 'issues'}
                        size="small"
                        onClick={() => setLocationFilter('issues')}
                      >
                        <WarningOutlined /> {tr('Đang có sự cố', 'With Issues', '異常あり')}
                      </Button>
                    </Space>
                    <span className="text-xs text-slate-400">
                      <ClockCircleOutlined /> {tr('Tự động làm mới mỗi 30 giây', 'Auto-refreshes every 30s', '30秒ごとに自動更新')}
                    </span>
                  </div>

                  {filteredDevices.length === 0 ? (
                    <Empty
                      description={
                        devices.length === 0
                          ? tr(
                              'Chưa có đầu thu NVR nào. Hãy bấm "Thêm Đầu thu NVR" để bắt đầu giám sát!',
                              'No NVR devices configured yet. Click "Add NVR Device" to start monitoring!',
                              'NVR機器が未登録です。「NVRを追加」ボタンから登録してください。'
                            )
                          : tr('Không có đầu thu nào khớp bộ lọc', 'No devices match this filter', '条件に一致するNVRはありません')
                      }
                    />
                  ) : (
                    <div className="space-y-4">
                      {filteredDevices.map((dev) => {
                        const devChannels = channels
                          .filter((c) => c.device_id === dev.id)
                          .sort((a, b) => a.channel_no - b.channel_no);
                        return (
                          <div
                            key={dev.id}
                            className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                          >
                            {/* Device Header */}
                            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 border-b border-slate-200 pb-3">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-base text-slate-800">{dev.name}</span>
                                  {renderBrandTag(dev.brand)}
                                  {renderDeviceStatusTag(dev.status)}
                                  {renderStorageTag(dev)}
                                  {dev.is_mock && <Tag color="purple">MOCK</Tag>}
                                </div>
                                <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                                  <span className="font-mono">
                                    IP: <b>{dev.ip}:{dev.port}</b> (RTSP: {dev.rtsp_port || 554})
                                  </span>
                                  <span>{tr('Vị trí', 'Location', '設置場所')}: {dev.location}</span>
                                  {dev.serial_no && <span className="font-mono">S/N: {dev.serial_no}</span>}
                                  <span>
                                    {tr('Số kênh', 'Channels', 'チャンネル')}: <b>{dev.channel_count}</b>
                                  </span>
                                  <span>
                                    {tr('Quét lúc', 'Checked', '確認日時')}: {formatDateTime(dev.last_check)}
                                  </span>
                                </div>
                              </div>

                              <Space wrap size="small">
                                <Tooltip title={tr('Mở lưới Xem trực tiếp tất cả kênh của thiết bị này', 'Open Live View grid for this device', 'この機器のライブ映像一覧を開く')}>
                                  <Button
                                    size="small"
                                    type="primary"
                                    ghost
                                    icon={<PlayCircleOutlined />}
                                    onClick={() => {
                                      setLiveDeviceFilter(dev.id);
                                      setLivePage(1);
                                      setLivePaused(false);
                                      setActiveTab('live');
                                    }}
                                  >
                                    {tr('Xem live', 'Live View', 'ライブ')}
                                  </Button>
                                </Tooltip>
                                {canManage && (
                                  <>
                                    {dev.brand !== 'rtsp' && (
                                      <Tooltip title={tr('Kiểm tra ổ cứng HDD đầu thu', 'Check NVR HDD health', 'NVR HDD診断')}>
                                        <Button size="small" icon={<HddOutlined />} onClick={() => handleCheckStorage(dev)} />
                                      </Tooltip>
                                    )}
                                    <Tooltip title={tr('Đồng bộ tên & danh sách kênh từ thiết bị', 'Sync channels from device', '機器からチャンネル同期')}>
                                      <Button size="small" icon={<SyncOutlined />} onClick={() => handleSyncChannels(dev)} />
                                    </Tooltip>
                                    <Tooltip title={tr('Bật/Tắt chế độ Bảo trì đầu thu', 'Toggle NVR Maintenance Mode', 'NVR保守モード切替')}>
                                      <Button
                                        size="small"
                                        type={dev.status === 'maintenance' ? 'primary' : 'default'}
                                        icon={<ToolOutlined />}
                                        onClick={() => handleToggleDeviceMaintenance(dev)}
                                      />
                                    </Tooltip>
                                    <Tooltip title={tr('Chỉnh sửa thiết bị', 'Edit device', '機器を編集')}>
                                      <Button size="small" icon={<EditOutlined />} onClick={() => openEditDevice(dev)} />
                                    </Tooltip>
                                    <Popconfirm
                                      title={tr(`Xóa thiết bị "${dev.name}" và toàn bộ kênh/lịch sử liên quan?`, `Delete device "${dev.name}" and its channels/events?`, `機器「${dev.name}」と関連データを削除しますか？`)}
                                      onConfirm={() => handleDeleteDevice(dev)}
                                    >
                                      <Button size="small" danger icon={<DeleteOutlined />} />
                                    </Popconfirm>
                                  </>
                                )}
                              </Space>
                            </div>

                            {/* Channels Grid */}
                            {devChannels.length === 0 ? (
                              <div className="text-xs text-slate-400 italic py-2">
                                {tr(
                                  'Chưa có danh sách kênh camera — bấm nút Đồng bộ kênh hoặc Quét ngay.',
                                  'No channels synced yet — click Sync Channels or Scan Now.',
                                  'チャンネル未同期です。「チャンネル同期」または「今すぐスキャン」を実行してください。'
                                )}
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                {devChannels.map((ch) => {
                                  const isLoss = ch.status === 'video_loss' || ch.status === 'offline';
                                  const isMaint = ch.status === 'maintenance';
                                  return (
                                    <div
                                      key={ch.id}
                                      className={`p-2.5 rounded-lg border bg-white flex flex-col justify-between gap-2 ${
                                        isLoss
                                          ? 'border-red-300 bg-red-50'
                                          : isMaint
                                            ? 'border-amber-300 bg-amber-50'
                                            : 'border-slate-200'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-1.5">
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-slate-800 truncate" title={ch.name}>
                                            #{ch.channel_no} • {ch.name}
                                          </div>
                                          {ch.zone && (
                                            <div className="text-[10px] text-slate-400 truncate">{ch.zone}</div>
                                          )}
                                        </div>
                                        {renderChannelStatusBadge(ch)}
                                      </div>

                                      <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-100">
                                        <Button
                                          size="small"
                                          type="link"
                                          className="px-1.5 h-6 text-xs font-semibold text-indigo-600 hover:!text-indigo-500"
                                          icon={<PlayCircleOutlined />}
                                          onClick={() => setLiveModalTarget({ device: dev, channel: ch })}
                                        >
                                          {tr('Xem live', 'Live', 'ライブ')}
                                        </Button>

                                        {canManage && (
                                          <div className="flex items-center gap-0.5">
                                            <Tooltip title={tr('Sửa tên / S/N / Khu vực', 'Edit name / S/N / Zone', '名称・S/N・エリア編集')}>
                                              <Button
                                                size="small"
                                                type="text"
                                                icon={<EditOutlined />}
                                                onClick={() => openEditChannel(ch)}
                                              />
                                            </Tooltip>
                                            <Tooltip title={tr('Bật/Tắt Bảo trì', 'Toggle Maintenance', '保守モード切替')}>
                                              <Button
                                                size="small"
                                                type="text"
                                                className={isMaint ? 'text-amber-600' : ''}
                                                icon={<ToolOutlined />}
                                                onClick={() => handleToggleChannelMaintenance(ch)}
                                              />
                                            </Tooltip>
                                            <Tooltip title={tr('Bật/Tắt giám sát kênh này', 'Enable/Disable monitoring', '監視オン/オフ')}>
                                              <Button
                                                size="small"
                                                type="text"
                                                icon={<PoweroffOutlined />}
                                                onClick={() => handleToggleChannelEnable(ch)}
                                              />
                                            </Tooltip>
                                            {dev.is_mock && (
                                              <Tooltip title={tr('Giả lập mất / phục hồi tín hiệu', 'Simulate loss / recovery', '障害シミュレーション')}>
                                                <Button
                                                  size="small"
                                                  type="text"
                                                  icon={<ExperimentOutlined />}
                                                  onClick={() => handleToggleSimulation(ch)}
                                                />
                                              </Tooltip>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: 'live',
              label: (
                <span>
                  <PlayCircleOutlined /> {tr('Xem trực tiếp (Live View)', 'Live View', 'ライブ映像')}
                </span>
              ),
              children: (
                <div className="space-y-3">
                  {/* Live View Toolbar */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
                    <Space wrap size="small">
                      <Select
                        value={liveDeviceFilter}
                        onChange={(val) => {
                          setLiveDeviceFilter(val);
                          setLivePage(1);
                        }}
                        style={{ minWidth: 200 }}
                        options={[
                          {
                            value: 'all',
                            label: tr(
                              `Tất cả thiết bị (${liveChannelItems.length} kênh)`,
                              `All Devices (${liveChannelItems.length} ch)`,
                              `全機器 (${liveChannelItems.length} ch)`
                            ),
                          },
                          ...devices.map((d) => ({
                            value: d.id,
                            label: `${d.name} (${(d.brand || 'dahua').toUpperCase()})`,
                          })),
                        ]}
                      />

                      <Segmented
                        value={liveGridSize}
                        onChange={(v) => {
                          setLiveGridSize(v as 1 | 4 | 9 | 16);
                          setLivePage(1);
                        }}
                        options={[
                          { label: '1×1', value: 1 },
                          { label: '2×2 (4)', value: 4 },
                          { label: '3×3 (9)', value: 9 },
                          { label: '4×4 (16)', value: 16 },
                        ]}
                      />

                      <Segmented
                        value={liveQuality}
                        onChange={(v) => setLiveQuality(v as 'sub' | 'main')}
                        options={[
                          { label: tr('SD (Nhẹ)', 'SD (Light)', 'SD'), value: 'sub' },
                          { label: tr('HD (Nét)', 'HD (Clear)', 'HD'), value: 'main' },
                        ]}
                      />

                      <Select
                        value={liveStreamPref}
                        onChange={(v) => setLiveStreamPref(v)}
                        style={{ width: 155 }}
                        options={[
                          { value: 'auto', label: tr('Chế độ: Tự động', 'Mode: Auto', 'モード: 自動') },
                          { value: 'mp4', label: tr('Video mượt fMP4', 'Smooth fMP4', 'fMP4動画') },
                          { value: 'snapshot', label: tr('Ảnh nhanh (2s)', 'Fast Snapshot', '静止画(2秒)') },
                        ]}
                      />
                    </Space>

                    <Space wrap size="small">
                      <Button
                        size="small"
                        icon={livePaused ? <PlayCircleOutlined /> : <PauseCircleOutlined />}
                        type={livePaused ? 'primary' : 'default'}
                        onClick={() => setLivePaused((p) => !p)}
                      >
                        {livePaused
                          ? tr('Phát lại', 'Resume', '再開')
                          : tr('Tạm dừng tất cả', 'Pause All', '一時停止')}
                      </Button>

                      <Button
                        size="small"
                        icon={<FullscreenOutlined />}
                        onClick={() => {
                          const el = liveGridContainerRef.current;
                          if (el && el.requestFullscreen) {
                            el.requestFullscreen().catch(() => {});
                          }
                        }}
                      >
                        {tr('Toàn màn hình', 'Fullscreen Wall', '全画面')}
                      </Button>

                      {totalLivePages > 1 && (
                        <Space size={4}>
                          <Button
                            size="small"
                            icon={<LeftOutlined />}
                            disabled={livePage <= 1}
                            onClick={() => setLivePage((p) => Math.max(1, p - 1))}
                          />
                          <span className="text-xs font-semibold text-slate-600 px-1">
                            {tr('Trang', 'Page', 'ページ')} {livePage}/{totalLivePages}
                          </span>
                          <Button
                            size="small"
                            icon={<RightOutlined />}
                            disabled={livePage >= totalLivePages}
                            onClick={() => setLivePage((p) => Math.min(totalLivePages, p + 1))}
                          />
                        </Space>
                      )}
                    </Space>
                  </div>

                  {go2rtcReady === false && devices.some((d) => !d.is_mock) && (
                    <Alert
                      type="warning"
                      showIcon
                      message={tr(
                        'Bộ phát video trực tiếp (go2rtc) chưa sẵn sàng trong container erp_backend',
                        'Live streaming engine (go2rtc) is not running inside erp_backend',
                        'ライブ映像エンジン（go2rtc）が起動していません'
                      )}
                      description={tr(
                        'Vui lòng cập nhật lại máy chủ bằng lệnh "git pull && sudo bash scripts/deploy.sh" để kích hoạt trình phát video trực tiếp.',
                        'Rebuild backend container with "git pull && sudo bash scripts/deploy.sh" to enable live video streaming.',
                        'サーバーで「git pull && sudo bash scripts/deploy.sh」を実行して再ビルドしてください。'
                      )}
                    />
                  )}

                  {!isHttps && liveGridSize >= 9 && liveStreamPref === 'auto' && liveChannelItems.length > 0 && (
                    <Alert
                      type="info"
                      showIcon
                      message={tr(
                        `Lưới ${liveGridSize} kênh trên mạng LAN (HTTP) đang dùng chế độ Ảnh nhanh 2 giây/khung để chống nghẽn trình duyệt — bấm nút "▶ Video" hoặc "⤢" trên bất kỳ mắt cam nào để xem video mượt 30fps!`,
                        `${liveGridSize}-tile grid over HTTP LAN uses 2s Fast Snapshot to avoid browser socket limits — click "▶ Live" or expand on any tile for full 30fps video!`,
                        `HTTP環境での${liveGridSize}分割表示はブラウザ接続制限回避のため2秒更新モードを使用します。各カメラの拡大ボタンで滑らかな動画再生が可能です。`
                      )}
                    />
                  )}

                  {liveChannelItems.length === 0 ? (
                    <Empty
                      description={tr(
                        'Chưa có mắt Camera nào để xem trực tiếp. Hãy thêm đầu thu/camera hoặc bấm "Quét ngay" ở tab Giám sát.',
                        'No camera channels available for Live View yet.',
                        'ライブ視聴可能なカメラチャンネルがありません。'
                      )}
                    />
                  ) : livePaused ? (
                    <div className="py-16 text-center rounded-xl bg-slate-900 text-slate-300 space-y-3">
                      <AppstoreOutlined className="text-4xl text-slate-500" />
                      <div className="text-sm font-medium">
                        {tr('Đã tạm dừng toàn bộ luồng Live View để tiết kiệm băng thông', 'All Live View streams paused', 'すべてのライブストリームを一時停止中')}
                      </div>
                      <Button type="primary" icon={<PlayCircleOutlined />} onClick={() => setLivePaused(false)}>
                        {tr('Tiếp tục phát trực tiếp', 'Resume Live View', 'ライブ再生を再開')}
                      </Button>
                    </div>
                  ) : (
                    <div
                      ref={liveGridContainerRef}
                      className={`p-2 rounded-xl bg-slate-950 grid gap-2 ${
                        liveGridSize === 1
                          ? 'grid-cols-1 max-w-5xl mx-auto'
                          : liveGridSize === 4
                            ? 'grid-cols-1 md:grid-cols-2'
                            : liveGridSize === 9
                              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                              : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                      }`}
                    >
                      {activeTab === 'live' &&
                        pagedLiveItems.map(({ device, channel }) => (
                          <CameraLivePlayer
                            key={`${device.id}-${channel.channel_no}`}
                            device={device}
                            channel={channel}
                            token={token}
                            defaultQuality={liveQuality}
                            defaultMode={resolvedGridStreamMode}
                            snapshotIntervalMs={liveGridSize >= 16 ? 2500 : 2000}
                            compact={liveGridSize >= 9}
                            onOpenFocusModal={() => setLiveModalTarget({ device, channel })}
                            tr={tr}
                          />
                        ))}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: 'reports',
              label: (
                <span>
                  <FileExcelOutlined /> {tr('Báo cáo SLA & Hải Quan', 'SLA & Customs Reports', 'SLA・税関レポート')}
                </span>
              ),
              children: (
                <div className="space-y-4">
                  {/* Toolbar */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <Space wrap>
                      <Select
                        value={reportMonth}
                        onChange={setReportMonth}
                        options={monthsOptions}
                        style={{ width: 120 }}
                      />
                      <Select
                        value={reportYear}
                        onChange={setReportYear}
                        options={yearsOptions}
                        style={{ width: 100 }}
                      />
                      <Input
                        value={reporterName}
                        onChange={(e) => setReporterName(e.target.value)}
                        placeholder={tr('Tên người thực hiện (in lên mẫu Hải Quan)', 'Inspector name (for Customs sheet)', '担当者名（税関帳票用）')}
                        style={{ width: 240 }}
                      />
                    </Space>

                    <Space wrap>
                      <Button
                        icon={<FileExcelOutlined />}
                        loading={downloadingExcel}
                        onClick={() =>
                          downloadExcelWithAuth(
                            `/reports/export-excel?year=${reportYear}&month=${reportMonth}`,
                            `BaoCao_HoatDong_Camera_Thang_${String(reportMonth).padStart(2, '0')}_${reportYear}.xlsx`
                          )
                        }
                      >
                        {tr('Xuất Excel SLA Tháng', 'Export Monthly SLA Excel', '月次SLA Excel出力')}
                      </Button>
                      <Button
                        type="primary"
                        icon={<SafetyCertificateOutlined />}
                        loading={downloadingExcel}
                        onClick={() =>
                          downloadExcelWithAuth(
                            `/reports/export-haiquan-excel?year=${reportYear}&month=${reportMonth}&reporter=${encodeURIComponent(reporterName)}`,
                            `KiemTra_Camera_HaiQuan_Thang_${String(reportMonth).padStart(2, '0')}_${reportYear}.xlsx`
                          )
                        }
                        className="bg-emerald-600 hover:!bg-emerald-500 border-none"
                      >
                        {tr('Xuất Biểu mẫu Camera Hải Quan (31 ngày)', 'Export Customs 31-Day Excel', '税関検査表Excel出力（31日）')}
                      </Button>
                    </Space>
                  </div>

                  {monthlyReport && (
                    <>
                      <Row gutter={[12, 12]}>
                        <Col xs={12} md={6}>
                          <Card size="small" className="rounded-xl">
                            <div className="text-xs text-slate-500">{tr('Uptime trung bình toàn hệ thống', 'System Avg Uptime', 'システム平均稼働率')}</div>
                            <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                              {monthlyReport.avg_uptime_percent}%
                            </div>
                            <Progress percent={monthlyReport.avg_uptime_percent} showInfo={false} size="small" strokeColor="#10b981" />
                          </Card>
                        </Col>
                        <Col xs={12} md={6}>
                          <Card size="small" className="rounded-xl">
                            <div className="text-xs text-slate-500">{tr('Tổng sự cố trong tháng', 'Monthly Incidents', '月間障害件数')}</div>
                            <div className="text-2xl font-extrabold text-amber-600 mt-1">{monthlyReport.total_incidents}</div>
                          </Card>
                        </Col>
                        <Col xs={12} md={6}>
                          <Card size="small" className="rounded-xl">
                            <div className="text-xs text-slate-500">{tr('Tổng đầu thu NVR', 'Total NVRs', 'NVR総数')}</div>
                            <div className="text-2xl font-extrabold text-indigo-600 mt-1">{monthlyReport.total_devices}</div>
                          </Card>
                        </Col>
                        <Col xs={12} md={6}>
                          <Card size="small" className="rounded-xl">
                            <div className="text-xs text-slate-500">{tr('Tổng mắt Camera', 'Total Cameras', 'カメラ総数')}</div>
                            <div className="text-2xl font-extrabold text-blue-600 mt-1">{monthlyReport.total_channels}</div>
                          </Card>
                        </Col>
                      </Row>

                      <Card
                        size="small"
                        title={tr('Thống kê SLA theo Đầu thu (NVR)', 'SLA Summary by NVR Device', 'NVR別SLA集計')}
                        className="rounded-xl"
                      >
                        <Table
                          dataSource={monthlyReport.devices || []}
                          rowKey="id"
                          size="small"
                          pagination={false}
                          scroll={{ x: 'max-content' }}
                          columns={[
                            { title: tr('Tên đầu thu', 'NVR Name', 'NVR名'), dataIndex: 'name', render: (t) => <b>{t}</b> },
                            { title: 'IP', dataIndex: 'ip', render: (t) => <span className="font-mono text-xs">{t}</span> },
                            { title: tr('Vị trí', 'Location', '設置場所'), dataIndex: 'location' },
                            { title: tr('Số sự cố', 'Incidents', '障害数'), dataIndex: 'incident_count', align: 'center' },
                            { title: tr('Gián đoạn (giờ)', 'Downtime (hrs)', '停止時間(h)'), dataIndex: 'downtime_hours', align: 'center' },
                            {
                              title: 'Uptime (%)',
                              dataIndex: 'uptime_percent',
                              align: 'center',
                              render: (v: number) => (
                                <Tag color={v >= 99 ? 'success' : v >= 95 ? 'warning' : 'error'}>{v}%</Tag>
                              ),
                            },
                          ]}
                        />
                      </Card>
                    </>
                  )}

                  {/* Monthly Data Retention Table */}
                  <Card
                    size="small"
                    title={
                      <span>
                        <DatabaseOutlined className="mr-1.5 text-indigo-500" />
                        {tr(`Chốt sổ & Lưu trữ Dữ liệu Sự cố năm ${reportYear}`, `Monthly Event Retention (${reportYear})`, `${reportYear}年 月次データ管理・締め処理`)}
                      </span>
                    }
                    className="rounded-xl"
                  >
                    <Table
                      dataSource={retentionStats}
                      rowKey={(r) => `${r.year}-${r.month}`}
                      size="small"
                      pagination={{ pageSize: 6 }}
                      scroll={{ x: 'max-content' }}
                      columns={[
                        {
                          title: tr('Tháng / Năm', 'Month / Year', '年月'),
                          render: (_: any, r: RetentionRow) => (
                            <b>{`${String(r.month).padStart(2, '0')}/${r.year}`}</b>
                          ),
                        },
                        {
                          title: tr('Tổng sự cố', 'Total Events', '総件数'),
                          dataIndex: 'total_events',
                          align: 'center',
                          render: (v: number) => <Tag color={v > 0 ? 'warning' : 'default'}>{v}</Tag>,
                        },
                        {
                          title: tr('Đã khắc phục', 'Resolved', '復旧済'),
                          dataIndex: 'resolved_events',
                          align: 'center',
                        },
                        {
                          title: tr('Thao tác', 'Actions', '操作'),
                          align: 'right',
                          render: (_: any, r: RetentionRow) => (
                            <Space size="small">
                              <Button
                                size="small"
                                icon={<FileExcelOutlined />}
                                onClick={() =>
                                  downloadExcelWithAuth(
                                    `/reports/export-haiquan-excel?year=${r.year}&month=${r.month}&reporter=${encodeURIComponent(reporterName)}`,
                                    `KiemTra_Camera_HaiQuan_Thang_${String(r.month).padStart(2, '0')}_${r.year}.xlsx`
                                  )
                                }
                              >
                                {tr('Tải mẫu Hải Quan', 'Customs Excel', '税関Excel')}
                              </Button>
                              {canManage && r.total_events > 0 && (
                                <Popconfirm
                                  title={tr(
                                    `Xóa toàn bộ ${r.total_events} sự cố của tháng ${r.month}/${r.year} sau khi đã chốt sổ?`,
                                    `Delete all ${r.total_events} events for ${r.month}/${r.year}?`,
                                    `${r.year}年${r.month}月のイベント${r.total_events}件を削除しますか？`
                                  )}
                                  onConfirm={() => handleCleanupMonth(r.year, r.month)}
                                >
                                  <Button size="small" danger icon={<DeleteOutlined />} />
                                </Popconfirm>
                              )}
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </Card>
                </div>
              ),
            },
            {
              key: 'events',
              label: (
                <span>
                  <WarningOutlined /> {tr('Nhật ký Sự cố', 'Incident Log', '障害履歴')}{' '}
                  {stats.unresolvedEvents > 0 && <Badge count={stats.unresolvedEvents} size="small" className="ml-1" />}
                </span>
              ),
              children: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Space wrap>
                      <Button
                        size="small"
                        type={eventFilterStatus === 'all' ? 'primary' : 'default'}
                        onClick={() => setEventFilterStatus('all')}
                      >
                        {tr('Tất cả', 'All', 'すべて')} ({events.length})
                      </Button>
                      <Button
                        size="small"
                        danger={eventFilterStatus === 'unresolved'}
                        type={eventFilterStatus === 'unresolved' ? 'primary' : 'default'}
                        onClick={() => setEventFilterStatus('unresolved')}
                      >
                        {tr('Đang tiếp diễn', 'Ongoing', '継続中')} ({stats.unresolvedEvents})
                      </Button>
                      <Button
                        size="small"
                        type={eventFilterStatus === 'resolved' ? 'primary' : 'default'}
                        onClick={() => setEventFilterStatus('resolved')}
                      >
                        {tr('Đã khắc phục', 'Resolved', '復旧済')}
                      </Button>
                    </Space>
                    <Input
                      prefix={<SearchOutlined />}
                      placeholder={tr('Tìm camera, đầu thu, ghi chú...', 'Search camera, NVR, note...', 'カメラ・NVR・メモを検索...')}
                      value={eventSearch}
                      onChange={(e) => setEventSearch(e.target.value)}
                      allowClear
                      style={{ width: 260 }}
                    />
                  </div>

                  <Table
                    dataSource={filteredEvents}
                    rowKey="id"
                    size="small"
                    pagination={{ pageSize: 15, showSizeChanger: true }}
                    scroll={{ x: 'max-content' }}
                    columns={[
                      {
                        title: tr('Thời điểm bắt đầu', 'Started At', '発生日時'),
                        dataIndex: 'timestamp',
                        width: 165,
                        render: (v) => <span className="font-mono text-xs">{formatDateTime(v)}</span>,
                      },
                      {
                        title: tr('Đối tượng', 'Target', '対象'),
                        dataIndex: 'target_name',
                        render: (t) => <span className="font-semibold text-xs">{t}</span>,
                      },
                      {
                        title: tr('Loại', 'Type', '種別'),
                        dataIndex: 'event',
                        width: 120,
                        render: (ev: string) => {
                          if (ev === 'maintenance') return <Tag color="warning">{tr('Bảo trì', 'Maintenance', '保守')}</Tag>;
                          if (ev === 'storage_error' || ev === 'storage_no_disk') return <Tag color="volcano">{tr('Lỗi HDD', 'HDD Error', 'HDD異常')}</Tag>;
                          if (ev === 'offline') return <Tag color="error">{tr('NVR Offline', 'NVR Offline', 'NVRオフライン')}</Tag>;
                          return <Tag color="error">{tr('Mất hình', 'Video Loss', '映像消失')}</Tag>;
                        },
                      },
                      {
                        title: tr('Thời lượng', 'Duration', '経過時間'),
                        width: 145,
                        render: (_: any, r: CameraEvent) => (
                          <Tag color={r.resolved_at ? 'success' : 'processing'}>
                            {formatDuration(r.duration_seconds, r.timestamp)}
                          </Tag>
                        ),
                      },
                      {
                        title: tr('Ghi chú / Lý do giải trình', 'Note / Explanation', 'メモ・対応理由'),
                        dataIndex: 'note',
                        render: (t) => <span className="text-xs text-slate-600">{t || '-'}</span>,
                      },
                      ...(canManage
                        ? [
                            {
                              title: tr('Giải trình', 'Edit Note', '編集'),
                              width: 90,
                              align: 'center' as const,
                              render: (_: any, r: CameraEvent) => (
                                <Button
                                  size="small"
                                  icon={<EditOutlined />}
                                  onClick={() => {
                                    setEditingEvent(r);
                                    setNoteText(r.note || '');
                                    setNoteModalOpen(true);
                                  }}
                                />
                              ),
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
              ),
            },
            {
              key: 'email',
              label: (
                <span>
                  <MailOutlined /> {tr('Cảnh báo Email', 'Email Alerts', 'メール通知設定')}
                </span>
              ),
              children: (
                <div className="max-w-2xl">
                  <Alert
                    type="info"
                    showIcon
                    className="mb-4"
                    message={tr(
                      'Mặc định tự kế thừa cấu hình SMTP từ hệ thống ERP (.env). Bạn chỉ cần nhập danh sách email người nhận và bật công tắc cảnh báo.',
                      'Defaults inherit SMTP settings from ERP (.env). Just enter recipient emails and enable alerts.',
                      'デフォルトでERP（.env）のSMTP設定を引き継ぎます。受信メールアドレスを入力して有効化してください。'
                    )}
                  />
                  <Form form={emailForm} layout="vertical" disabled={!canManage}>
                    <Form.Item
                      name="enabled"
                      label={tr('Bật gửi Email cảnh báo khi Camera / NVR mất kết nối quá 30 phút hoặc lỗi HDD', 'Enable automatic incident email alerts', '自動障害メール通知を有効にする')}
                      valuePropName="checked"
                    >
                      <Switch />
                    </Form.Item>
                    <Row gutter={12}>
                      <Col xs={24} sm={16}>
                        <Form.Item name="smtp_host" label="SMTP Host">
                          <Input placeholder="smtp.gmail.com" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={8}>
                        <Form.Item name="smtp_port" label="SMTP Port">
                          <InputNumber className="w-full" />
                        </Form.Item>
                      </Col>
                    </Row>
                    <Row gutter={12}>
                      <Col xs={24} sm={12}>
                        <Form.Item name="smtp_user" label={tr('Email gửi đi (SMTP User)', 'Sender Email (SMTP User)', '送信元メール (SMTP User)')}>
                          <Input placeholder="it.company@gmail.com" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} sm={12}>
                        <Form.Item name="smtp_password" label={tr('Mật khẩu ứng dụng (App Password)', 'App Password', 'アプリパスワード')}>
                          <Input.Password placeholder="16-character App Password" />
                        </Form.Item>
                      </Col>
                    </Row>
                    <Form.Item name="sender_email" label={tr('Email hiển thị người gửi (From)', 'From Address', '送信者アドレス (From)')}>
                      <Input placeholder="it.company@gmail.com" />
                    </Form.Item>
                    <Form.Item
                      name="recipient_emails"
                      label={tr('Danh sách Email nhận cảnh báo (cách nhau bằng dấu phẩy)', 'Recipient Emails (comma-separated)', '通知先メールアドレス（カンマ区切り）')}
                    >
                      <Input.TextArea rows={2} placeholder="admin@company.com, it@company.com" />
                    </Form.Item>
                    <Form.Item name="use_tls" label="STARTTLS" valuePropName="checked">
                      <Switch />
                    </Form.Item>

                    {canManage && (
                      <Space>
                        <Button type="primary" loading={savingEmail} onClick={handleSaveEmail}>
                          {tr('Lưu cấu hình Email', 'Save Email Config', 'メール設定を保存')}
                        </Button>
                        <Button icon={<SendOutlined />} loading={testingEmail} onClick={handleTestEmail}>
                          {tr('Gửi Email thử nghiệm', 'Send Test Email', 'テストメール送信')}
                        </Button>
                      </Space>
                    )}
                  </Form>
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* MODAL ADD / EDIT NVR / IP CAMERA DEVICE */}
      <Modal
        title={
          editingDevice
            ? tr(`Chỉnh sửa Thiết bị: ${editingDevice.name}`, `Edit Device: ${editingDevice.name}`, `機器編集: ${editingDevice.name}`)
            : tr('Thêm Đầu thu NVR / Camera IP', 'Add NVR / IP Camera Device', 'NVR・IPカメラを追加')
        }
        open={deviceModalOpen}
        onCancel={() => setDeviceModalOpen(false)}
        onOk={handleSubmitDevice}
        confirmLoading={savingDevice}
        okText={tr('Lưu thiết bị', 'Save Device', '保存')}
        cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
        width={680}
      >
        <Form form={deviceForm} layout="vertical" className="mt-3">
          <Form.Item
            name="brand"
            label={tr('Hãng thiết bị / Giao thức kết nối', 'Device Brand / Protocol', 'メーカー・接続方式')}
          >
            <Select
              onChange={(val) => {
                setTestConnResult(null);
                if (!editingDevice) {
                  if (val === 'rtsp') {
                    deviceForm.setFieldValue('channel_count', 1);
                  } else if (deviceForm.getFieldValue('channel_count') === 1) {
                    deviceForm.setFieldValue('channel_count', 8);
                  }
                }
              }}
              options={[
                {
                  value: 'dahua',
                  label: tr(
                    'Dahua / KBVision — Đầu thu NVR/DVR & Camera IP (Giám sát + HDD + Live View)',
                    'Dahua / KBVision — NVR/DVR & IP Cam (Monitoring + HDD + Live View)',
                    'Dahua / KBVision — NVR/DVR・IPカメラ（監視・HDD・ライブ対応）'
                  ),
                },
                {
                  value: 'hikvision',
                  label: tr(
                    'Hikvision / HiLook — Đầu thu NVR/DVR & Camera IP (ISAPI + HDD + Live View)',
                    'Hikvision / HiLook — NVR/DVR & IP Cam (ISAPI + HDD + Live View)',
                    'Hikvision / HiLook — NVR/DVR・IPカメラ（ISAPI・HDD・ライブ対応）'
                  ),
                },
                {
                  value: 'rtsp',
                  label: tr(
                    'Camera IP khác — Imou, Ezviz, Tapo, Uniview, Tiandy (RTSP / ONVIF)',
                    'Other IP Cameras — Imou, Ezviz, Tapo, Uniview, Tiandy (RTSP / ONVIF)',
                    'その他IPカメラ — Imou・Ezviz・Tapo・Uniview (RTSP / ONVIF)'
                  ),
                },
              ]}
            />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={14}>
              <Form.Item
                name="name"
                label={tr('Tên đầu thu / Camera', 'Device Name', '機器名称')}
                rules={[{ required: true, message: tr('Nhập tên thiết bị', 'Required', '必須') }]}
              >
                <Input
                  placeholder={
                    selectedBrand === 'rtsp'
                      ? tr('VD: Camera Imou - Cổng Văn Phòng', 'e.g. Imou Cam - Office Gate', '例: Imouカメラ - 玄関')
                      : tr('VD: NVR 01 - Kho Tổng', 'e.g. NVR 01 - Main Warehouse', '例: NVR 01 - 本社倉庫')
                  }
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item name="location" label={tr('Khu vực / Mạng', 'Location / Network', 'エリア・ネットワーク')}>
                <Select
                  options={[
                    { value: 'Nội bộ (LAN)', label: tr('Nội bộ (LAN)', 'Internal (LAN)', '社内 (LAN)') },
                    { value: 'Chi nhánh Tỉnh (VPN)', label: tr('Chi nhánh (VPN)', 'Branch (VPN)', '拠点 (VPN)') },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={9}>
              <Form.Item
                name="ip"
                label={tr('Địa chỉ IP / Tên miền DDNS', 'IP Address / DDNS Host', 'IPアドレス / DDNS')}
                rules={[{ required: true, message: tr('Nhập địa chỉ IP', 'Required', '必須') }]}
              >
                <Input placeholder="192.168.1.100" />
              </Form.Item>
            </Col>
            <Col xs={8} sm={5}>
              <Form.Item name="port" label={tr('Cổng HTTP', 'HTTP Port', 'HTTP')}>
                <InputNumber min={1} max={65535} className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={8} sm={5}>
              <Form.Item
                name="rtsp_port"
                label={tr('Cổng RTSP', 'RTSP Port', 'RTSP')}
                tooltip={tr('Cổng phát video trực tiếp (mặc định 554)', 'Video streaming port (default 554)', 'ライブ映像ポート（通常554）')}
              >
                <InputNumber min={1} max={65535} className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={8} sm={5}>
              <Form.Item
                name="channel_count"
                label={
                  selectedBrand === 'rtsp'
                    ? tr('Số kênh', 'Channels', 'CH数')
                    : tr('Kênh (0=tự dò)', 'CH (0=auto)', 'CH (0=自動)')
                }
              >
                <InputNumber min={selectedBrand === 'rtsp' ? 1 : 0} max={128} className="w-full" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={12}>
              <Form.Item name="username" label={tr('Tài khoản thiết bị', 'Username', 'ログインID')}>
                <Input placeholder="admin" />
              </Form.Item>
            </Col>
            <Col xs={12}>
              <Form.Item
                name="password"
                label={
                  selectedBrand === 'rtsp' && selectedRtspPreset === 'ezviz'
                    ? tr('Mật khẩu (Verification Code dưới đáy cam)', 'Password (Device Verification Code)', 'パスワード（認証コード）')
                    : selectedBrand === 'rtsp' && selectedRtspPreset === 'imou'
                      ? tr('Mật khẩu (Safety Code dưới đáy cam)', 'Password (Safety Code)', 'パスワード（セーフティコード）')
                      : tr('Mật khẩu thiết bị', 'Password', 'パスワード')
                }
              >
                <Input.Password placeholder="••••••••" />
              </Form.Item>
            </Col>
          </Row>

          {selectedBrand === 'rtsp' && (
            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 mb-3 space-y-2">
              <Form.Item
                name="rtsp_preset"
                label={tr('Mẫu đường dẫn RTSP nhanh theo hãng', 'Quick RTSP Brand Preset', 'RTSPテンプレート')}
                className="mb-2"
              >
                <Select
                  options={[
                    { value: 'imou', label: 'Imou (Dahua Cloud) — /cam/realmonitor?channel=1&subtype=...' },
                    { value: 'ezviz', label: 'Ezviz (Hikvision Cloud) — /h264/ch1/main|sub/av_stream' },
                    { value: 'tapo', label: 'TP-Link Tapo — /stream1 (HD) & /stream2 (SD)' },
                    { value: 'uniview', label: 'Uniview (UNV) — /unicast/c1/s0/live' },
                    {
                      value: 'custom',
                      label: tr('Tùy chỉnh link RTSP thủ công (Tiandy / ONVIF / Hãng khác)', 'Custom RTSP URL (ONVIF / Other)', 'カスタムRTSP URL'),
                    },
                  ]}
                />
              </Form.Item>

              {selectedRtspPreset === 'custom' && (
                <Row gutter={12}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="rtsp_url"
                      label={tr('Link RTSP Chính (HD)', 'Main Stream RTSP URL (HD)', 'メインRTSP URL (HD)')}
                      className="mb-1"
                    >
                      <Input placeholder="rtsp://{user}:{pass}@{ip}:{rtsp_port}/stream1" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="rtsp_sub_url"
                      label={tr('Link RTSP Phụ (SD - tùy chọn)', 'Sub Stream RTSP URL (SD)', 'サブRTSP URL (SD)')}
                      className="mb-1"
                    >
                      <Input placeholder="rtsp://{user}:{pass}@{ip}:{rtsp_port}/stream2" />
                    </Form.Item>
                  </Col>
                </Row>
              )}

              <div className="text-[11px] text-indigo-700">
                {tr(
                  '💡 Mẹo: Với camera WiFi (Ezviz/Imou/Tapo), hãy mở ứng dụng hãng → bật RTSP/LAN Live View và đặt IP tĩnh (DHCP Reservation) trên Router để không bị đổi IP.',
                  '💡 Tip: For WiFi cameras (Ezviz/Imou/Tapo), enable LAN RTSP in the vendor app and reserve a static IP on your router.',
                  '💡 ヒント：WiFiカメラはメーカーアプリでRTSPを有効にし、ルーターで固定IPを割り当ててください。'
                )}
              </div>
            </div>
          )}

          {selectedBrand === 'hikvision' && (
            <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
              {tr(
                '💡 Lưu ý Hikvision / HiLook: Vào Cấu hình Web đầu thu → Mạng → Giao thức tích hợp → Bật "Enable Hikvision-CGI" (Digest/Basic) để tự động dò kênh và kiểm tra ổ cứng HDD.',
                '💡 Hikvision Note: Enable "Hikvision-CGI" in NVR Web Config → Network → Integration Protocol for automatic channel detection & HDD health.',
                '💡 Hikvision注意：NVR設定のネットワーク→統合プロトコルで「Hikvision-CGI」を有効にしてください。'
              )}
            </div>
          )}

          <Form.Item name="serial_no" label={tr('Số Serial đầu thu (in lên biểu mẫu Hải Quan)', 'Device Serial Number (for Customs Excel)', 'シリアル番号（税関帳票用）')}>
            <Input placeholder="VD: 6L0651EPAZC3D7B" />
          </Form.Item>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 mb-3 flex flex-wrap items-center justify-between gap-2">
            <Form.Item name="is_mock" valuePropName="checked" className="mb-0">
              <Switch
                checkedChildren={tr('Mô phỏng (Test)', 'Mock Mode', '模擬モード')}
                unCheckedChildren={tr('Thiết bị thật', 'Real Device', '実機')}
              />
            </Form.Item>

            <Button icon={<ApiOutlined />} loading={testingConn} onClick={handleTestConnection}>
              {selectedBrand === 'rtsp'
                ? tr('Kiểm tra cổng RTSP', 'Test RTSP Port', 'RTSPポート確認')
                : tr('Kiểm tra kết nối & Ổ cứng HDD', 'Test Connection & HDD', '接続・HDDテスト')}
            </Button>
          </div>

          {testConnResult && (
            <Alert
              type={testConnResult.success ? 'success' : 'error'}
              showIcon
              message={testConnResult.message || (testConnResult.success ? 'OK' : 'Failed')}
              description={
                testConnResult.storage?.message
                  ? `HDD: ${testConnResult.storage.message}`
                  : undefined
              }
            />
          )}
        </Form>
      </Modal>

      {/* MODAL LIVE VIEW ĐƠN KÊNH (KHI BẤM ▶ XEM LIVE) */}
      <Modal
        title={
          liveModalTarget ? (
            <div className="flex items-center gap-2 flex-wrap pr-6">
              <VideoCameraOutlined className="text-indigo-600" />
              <span>
                {liveModalTarget.device.name} — #{liveModalTarget.channel.channel_no}{' '}
                {liveModalTarget.channel.name}
              </span>
              {renderBrandTag(liveModalTarget.device.brand)}
              <Tag className="font-mono m-0">{liveModalTarget.device.ip}</Tag>
            </div>
          ) : null
        }
        open={Boolean(liveModalTarget)}
        onCancel={() => setLiveModalTarget(null)}
        footer={null}
        width={940}
        centered
      >
        {liveModalTarget && (
          <div className="space-y-3 pt-1">
            {go2rtcReady === false && !liveModalTarget.device.is_mock && (
              <Alert
                type="warning"
                showIcon
                message={tr(
                  'go2rtc chưa chạy — cần rebuild erp_backend (sudo bash scripts/deploy.sh) để phát video trực tiếp.',
                  'go2rtc engine not ready — rebuild erp_backend to enable live streaming.',
                  'go2rtcが未起動です — erp_backendを再ビルドしてください。'
                )}
              />
            )}
            <CameraLivePlayer
              key={`modal-${liveModalTarget.device.id}-${liveModalTarget.channel.channel_no}`}
              device={liveModalTarget.device}
              channel={liveModalTarget.channel}
              token={token}
              defaultQuality="sub"
              defaultMode="mp4"
              tr={tr}
            />
            <div className="flex flex-wrap items-center justify-between text-xs text-slate-500">
              <span>
                {tr(
                  'Mẹo: Mặc định dùng luồng phụ (SD) để mở cực nhanh; bấm nút SD → HD góc dưới trái để xem nét tối đa, hoặc bấm ⛶ để phóng toàn màn hình.',
                  'Tip: Defaults to fast Sub-stream (SD); toggle SD → HD at bottom-left for full resolution, or click ⛶ for fullscreen.',
                  'ヒント：高速表示のため初期設定はSDです。左下でHD切替、右下で全画面表示が可能です。'
                )}
              </span>
              <Button size="small" onClick={() => setLiveModalTarget(null)}>
                {tr('Đóng', 'Close', '閉じる')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL EDIT CHANNEL */}
      <Modal
        title={tr('Chỉnh sửa thông tin Camera', 'Edit Camera Info', 'カメラ情報編集')}
        open={channelModalOpen}
        onCancel={() => setChannelModalOpen(false)}
        onOk={handleSaveChannel}
        okText={tr('Lưu', 'Save', '保存')}
        cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
      >
        <Form form={channelForm} layout="vertical" className="mt-3">
          <Form.Item
            name="name"
            label={tr('Tên hiển thị Camera', 'Camera Name', 'カメラ名')}
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="zone" label={tr('Khu vực (in cột Khu vực mẫu Hải Quan)', 'Zone (Customs Sheet)', '設置エリア（税関帳票）')}>
            <Input placeholder="VD: Cổng bảo vệ / Kho thành phẩm" />
          </Form.Item>
          <Form.Item name="serial_no" label={tr('Số Serial Camera (S/N)', 'Camera Serial Number', 'カメラシリアル番号')}>
            <Input placeholder="VD: 7D06605PAG01" />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL EDIT EVENT NOTE */}
      <Modal
        title={tr('Cập nhật Ghi chú / Lý do Giải trình Sự cố', 'Update Incident Note / Reason', '障害対応メモ・理由の更新')}
        open={noteModalOpen}
        onCancel={() => setNoteModalOpen(false)}
        onOk={handleSaveEventNote}
        confirmLoading={savingNote}
        okText={tr('Lưu giải trình', 'Save Note', '保存')}
        cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
      >
        <div className="space-y-2 mt-2">
          {editingEvent && (
            <div className="text-xs text-slate-500">
              <b>{editingEvent.target_name}</b> • {formatDateTime(editingEvent.timestamp)}
            </div>
          )}
          <Input.TextArea
            rows={4}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder={tr(
              'Nhập lý do sự cố / phương án xử lý (nội dung này sẽ xuất vào chân trang biểu mẫu Camera Hải Quan)...',
              'Enter incident cause / resolution note (included in Customs Excel footnotes)...',
              '障害原因・対応内容を入力してください（税関帳票の注記に出力されます）...'
            )}
          />
        </div>
      </Modal>
    </div>
  );
};

export default CameraManagement;
