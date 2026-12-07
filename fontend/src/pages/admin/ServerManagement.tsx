import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  Row,
  Col,
  Progress,
  Button,
  Tag,
  Table,
  Tabs,
  Alert,
  Modal,
  Input,
  InputNumber,
  Form,
  Radio,
  Upload,
  Space,
  Popconfirm,
  Spin,
  Tooltip,
  Badge,
  Steps,
  Divider,
  App as AntdApp,
} from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import {
  CloudServerOutlined,
  HddOutlined,
  DatabaseOutlined,
  DownloadOutlined,
  UploadOutlined,
  ReloadOutlined,
  DeleteOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  HistoryOutlined,
  FolderOpenOutlined,
  InboxOutlined,
  FileZipOutlined,
  SyncOutlined,
  ThunderboltOutlined,
  VideoCameraOutlined,
  InfoCircleOutlined,
  SettingOutlined,
  GlobalOutlined,
  MailOutlined,
  KeyOutlined,
  SaveOutlined,
  SendOutlined,
  CopyOutlined,
} from '@ant-design/icons';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../contexts/LanguageContext';
import { refreshBranding } from '../../hooks/useBranding';

const { Dragger } = Upload;

interface DiskInfo {
  probePath: string;
  filesystem: string;
  mountPoint: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  usedPercent: number;
  level: 'normal' | 'warning' | 'critical';
}

interface ServerOverview {
  disk: DiskInfo;
  memory: { totalBytes: number; usedBytes: number; freeBytes: number; usedPercent: number };
  cpu: { cores: number; model: string; loadAvg: number[]; loadPercent: number };
  host: {
    hostname: string;
    platform: string;
    release: string;
    arch: string;
    uptimeSeconds: number;
    nodeVersion: string;
    timezone: string;
    companyName: string;
    serverIp: string;
    webPort: string;
  };
  storageBreakdown: {
    databaseBytes: number;
    uploadsBytes: number;
    uploadsFiles: number;
    backupsBytes: number;
    backupsFiles: number;
  };
  database: {
    name: string;
    version: string;
    sizeBytes: number;
    activeConnections: number;
    maxConnections: number;
    pingMs: number;
    isDockerDb: boolean;
    pgToolsAvailable: boolean;
    pgDumpVersion?: string | null;
    psqlVersion?: string | null;
    topTables: Array<{
      schema: string;
      name: string;
      rowEstimate: number;
      totalBytes: number;
      dataBytes: number;
      indexBytes: number;
    }>;
    recordCounts: {
      users: number;
      assets: number;
      software: number;
      posts: number;
      notifications: number;
      cameraDevices: number;
      cameraChannels: number;
      cameraEvents: number;
    };
  };
  services: {
    backend: { status: string; port: number; uptimeSeconds: number };
    postgresql: { status: string; pingMs: number };
    camera: {
      status: 'ok' | 'degraded' | 'offline';
      httpStatus: number;
      dbConnected: boolean;
      dbError: string | null;
      storage: string;
      logTail: string;
    };
  };
}

interface BackupFileItem {
  filename: string;
  type: 'sql' | 'sql.gz' | 'full_package';
  sizeBytes: number;
  createdAt: string;
}

interface DynamicServerConfig {
  deploymentMode: 'lan' | 'vps';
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
  hasMailPass: boolean;
  detectedLocalIps?: string[];
}

const formatBytes = (bytes?: number | null): string => {
  const b = Number(bytes || 0);
  if (!b || b <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  const val = b / Math.pow(1024, i);
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[i]}`;
};

const formatUptime = (seconds: number, tr: (vi: string, en: string, ja: string) => string): string => {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d} ${tr('ngày', 'd', '日')} ${h} ${tr('giờ', 'h', '時間')}`;
  if (h > 0) return `${h} ${tr('giờ', 'h', '時間')} ${m} ${tr('phút', 'm', '分')}`;
  return `${m} ${tr('phút', 'm', '分')}`;
};

const extractBlobErrorMessage = async (err: any, fallback: string): Promise<string> => {
  try {
    const data = err?.response?.data;
    if (data instanceof Blob) {
      const txt = await data.text();
      const parsed = JSON.parse(txt);
      if (parsed?.message) return parsed.message;
    }
    if (data?.message) return data.message;
  } catch {
    // ignore
  }
  return err?.message || fallback;
};

const ServerManagement: React.FC = () => {
  const { message } = AntdApp.useApp();
  const { tr, dateLocale } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<ServerOverview | null>(null);
  const [backups, setBackups] = useState<BackupFileItem[]>([]);
  const [serverConfig, setServerConfig] = useState<DynamicServerConfig | null>(null);
  const [configForm] = Form.useForm();
  const [savingConfig, setSavingConfig] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // Backup export states
  const [backupMode, setBackupMode] = useState<'sql_gz' | 'sql' | 'full_package'>('sql_gz');
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [exportingNow, setExportingNow] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);

  // Restore states
  const [uploadFileList, setUploadFileList] = useState<UploadFile[]>([]);
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreSource, setRestoreSource] = useState<{ kind: 'upload' | 'server'; filename: string; file?: File } | null>(null);
  const [restoreConfirmText, setRestoreConfirmText] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [restoring, setRestoring] = useState(false);

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [ovRes, bakRes, cfgRes] = await Promise.all([
        axiosClient.get('/system-admin/overview'),
        axiosClient.get('/system-admin/backups'),
        axiosClient.get('/system-admin/config').catch(() => null),
      ]);
      setOverview(ovRes.data?.data || null);
      setBackups(Array.isArray(bakRes.data?.data) ? bakRes.data.data : []);
      if (cfgRes?.data?.data) {
        const cfg: DynamicServerConfig = cfgRes.data.data;
        setServerConfig(cfg);
        configForm.setFieldsValue({
          deploymentMode: cfg.deploymentMode,
          publicUrl: cfg.publicUrl,
          apiPort: cfg.apiPort,
          companyName: cfg.companyName,
          appTitle: cfg.appTitle,
          qrLabelHeader: cfg.qrLabelHeader,
          companySubtitle: cfg.companySubtitle,
          agentSecretKey: cfg.agentSecretKey,
          mailHost: cfg.mailHost || 'smtp.gmail.com',
          mailPort: cfg.mailPort || 587,
          mailUser: cfg.mailUser || '',
          mailPass: '',
        });
      }
    } catch (err: any) {
      message.error(
        err?.response?.data?.message ||
          tr('Không thể tải thông tin máy chủ', 'Failed to load server overview', 'サーバー情報の取得に失敗しました')
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, [configForm, message, tr]);

  const handleSaveServerConfig = async () => {
    try {
      const vals = await configForm.validateFields();
      setSavingConfig(true);
      const res = await axiosClient.put('/system-admin/config', {
        ...vals,
        apiPort: vals.deploymentMode === 'vps' ? '' : String(vals.apiPort || '').trim(),
      });
      const updated = res.data?.data;
      if (updated) {
        setServerConfig((prev) => ({ ...updated, detectedLocalIps: prev?.detectedLocalIps }));
        configForm.setFieldValue('mailPass', '');
        configForm.setFieldValue('publicUrl', updated.publicUrl);
      }
      await refreshBranding();
      message.success(
        res.data?.message ||
          tr('Đã lưu cấu hình máy chủ thành công!', 'Server settings saved!', 'サーバー設定を保存しました！')
      );
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(
        err?.response?.data?.message ||
          tr('Lưu cấu hình thất bại', 'Failed to save settings', '設定の保存に失敗しました')
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSendTestEmail = async () => {
    const target = testEmailTarget.trim();
    if (!target || !target.includes('@')) {
      message.warning(tr('Vui lòng nhập email nhận thử nghiệm hợp lệ!', 'Please enter a valid recipient email!', 'テスト送信先のメールアドレスを入力してください'));
      return;
    }
    setSendingTestEmail(true);
    try {
      const res = await axiosClient.post('/system-admin/config/test-email', { toEmail: target });
      message.success(res.data?.message || tr('Gửi email thử nghiệm thành công!', 'Test email sent!', 'テストメールを送信しました！'));
    } catch (err: any) {
      message.error(err?.response?.data?.message || tr('Gửi email thất bại', 'Test email failed', 'メール送信に失敗しました'));
    } finally {
      setSendingTestEmail(false);
    }
  };

  const generateRandomAgentKey = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    let key = 'ERP_';
    for (let i = 0; i < 28; i++) {
      key += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    configForm.setFieldValue('agentSecretKey', key);
  };

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleExportAndDownload = async (mode: 'sql_gz' | 'sql' | 'full_package') => {
    setExportingNow(true);
    const hideLoading = message.loading(
      mode === 'full_package'
        ? tr('Đang đóng gói Database + Uploads (.tar.gz)...', 'Packaging Database + Uploads (.tar.gz)...', 'DBとアップロードファイルを梱包中 (.tar.gz)...')
        : tr('Đang xuất dữ liệu PostgreSQL...', 'Exporting PostgreSQL database...', 'PostgreSQLデータベースをエクスポート中...'),
      0
    );
    try {
      const res = await axiosClient.get(`/system-admin/backups/export-now?mode=${mode}&keep=true`, {
        responseType: 'blob',
        timeout: 600000,
      });
      const disp = String(res.headers['content-disposition'] || '');
      const match = disp.match(/filename="?([^"]+)"?/i);
      const ext = mode === 'full_package' ? 'tar.gz' : mode === 'sql' ? 'sql' : 'sql.gz';
      const fallbackName = `erp_backup_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}.${ext}`;
      triggerBlobDownload(new Blob([res.data]), match ? match[1] : fallbackName);
      message.success(
        tr('Xuất & tải file sao lưu thành công! Hãy cất giữ an toàn ở ổ cứng ngoài / NAS.', 'Backup exported and downloaded!', 'バックアップをダウンロードしました！')
      );
      await fetchAll(true);
    } catch (err: any) {
      const errMsg = await extractBlobErrorMessage(
        err,
        tr('Xuất sao lưu thất bại', 'Backup export failed', 'バックアップのエクスポートに失敗しました')
      );
      message.error(errMsg);
    } finally {
      hideLoading();
      setExportingNow(false);
    }
  };

  const handleCreateServerSnapshot = async () => {
    setCreatingBackup(true);
    try {
      const res = await axiosClient.post(
        '/system-admin/backups/create',
        { mode: backupMode },
        { timeout: 600000 }
      );
      message.success(
        res.data?.message ||
          tr('Đã lưu bản sao lưu mới trên máy chủ!', 'Server snapshot saved!', 'サーバーにバックアップを保存しました！')
      );
      await fetchAll(true);
    } catch (err: any) {
      message.error(
        err?.response?.data?.message ||
          tr('Tạo bản sao lưu thất bại', 'Snapshot creation failed', 'バックアップ作成に失敗しました')
      );
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadExisting = async (filename: string) => {
    setDownloadingFile(filename);
    try {
      const res = await axiosClient.get(`/system-admin/backups/${encodeURIComponent(filename)}/download`, {
        responseType: 'blob',
        timeout: 600000,
      });
      triggerBlobDownload(new Blob([res.data]), filename);
    } catch (err: any) {
      const errMsg = await extractBlobErrorMessage(
        err,
        tr('Tải file thất bại', 'Download failed', 'ダウンロードに失敗しました')
      );
      message.error(errMsg);
    } finally {
      setDownloadingFile(null);
    }
  };

  const handleDeleteBackup = async (filename: string) => {
    try {
      await axiosClient.delete(`/system-admin/backups/${encodeURIComponent(filename)}`);
      message.success(tr(`Đã xóa file ${filename}`, `Deleted ${filename}`, `${filename} を削除しました`));
      await fetchAll(true);
    } catch (err: any) {
      message.error(err?.response?.data?.message || tr('Xóa file thất bại', 'Delete failed', '削除に失敗しました'));
    }
  };

  const openRestoreFromUpload = () => {
    const first = uploadFileList[0]?.originFileObj as File | undefined;
    if (!first) {
      message.warning(tr('Vui lòng chọn file sao lưu (.sql, .sql.gz hoặc .tar.gz) trước!', 'Please select a backup file first!', '先にバックアップファイルを選択してください'));
      return;
    }
    setRestoreSource({ kind: 'upload', filename: first.name, file: first });
    setRestoreConfirmText('');
    setRestorePassword('');
    setRestoreModalOpen(true);
  };

  const openRestoreFromServer = (filename: string) => {
    setRestoreSource({ kind: 'server', filename });
    setRestoreConfirmText('');
    setRestorePassword('');
    setRestoreModalOpen(true);
  };

  const handleConfirmRestore = async () => {
    if (!restoreSource) return;
    if (restoreConfirmText.trim().toUpperCase() !== 'RESTORE') {
      message.error(tr('Vui lòng gõ chính xác chữ RESTORE', 'Please type RESTORE to confirm', '確認のため RESTORE と入力してください'));
      return;
    }
    if (!restorePassword) {
      message.error(tr('Vui lòng nhập mật khẩu SuperAdmin hiện tại', 'Please enter your SuperAdmin password', 'SuperAdminパスワードを入力してください'));
      return;
    }

    setRestoring(true);
    try {
      let res;
      if (restoreSource.kind === 'upload' && restoreSource.file) {
        const fd = new FormData();
        fd.append('file', restoreSource.file);
        fd.append('confirmText', 'RESTORE');
        fd.append('password', restorePassword);
        res = await axiosClient.post('/system-admin/backups/restore', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 600000,
        });
      } else {
        res = await axiosClient.post(
          '/system-admin/backups/restore',
          {
            filename: restoreSource.filename,
            confirmText: 'RESTORE',
            password: restorePassword,
          },
          { timeout: 600000 }
        );
      }

      const safetyName = res.data?.data?.safetyBackupName;
      Modal.success({
        title: tr('Khôi phục dữ liệu thành công!', 'Database Restored Successfully!', 'データの復元が完了しました！'),
        content: (
          <div className="space-y-2 text-sm">
            <p>{res.data?.message}</p>
            {safetyName && (
              <p className="text-slate-500 dark:text-slate-400">
                {tr('Bản sao lưu an toàn trước khi ghi đè đã được giữ lại tại:', 'Pre-restore safety snapshot saved as:', '上書き前の自動保護バックアップ：')}{' '}
                <code className="font-mono">{safetyName}</code>
              </p>
            )}
          </div>
        ),
        okText: tr('Tải lại hệ thống', 'Reload Application', 'ページを再読み込み'),
        onOk: () => window.location.reload(),
      });

      setRestoreModalOpen(false);
      setUploadFileList([]);
      await fetchAll(true);
    } catch (err: any) {
      message.error(
        err?.response?.data?.message ||
          tr('Khôi phục dữ liệu thất bại', 'Restore failed', '復元に失敗しました')
      );
    } finally {
      setRestoring(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="h-[60vh] flex justify-center items-center">
        <Spin size="large" tip={tr('Đang kiểm tra ổ cứng & cơ sở dữ liệu máy chủ...', 'Inspecting server storage & database...', 'サーバー容量とDBを確認中...')} />
      </div>
    );
  }

  const disk = overview?.disk;
  const mem = overview?.memory;
  const cpu = overview?.cpu;
  const db = overview?.database;
  const sb = overview?.storageBreakdown;
  const camSvc = overview?.services?.camera;

  const diskColor =
    disk?.level === 'critical' ? '#ef4444' : disk?.level === 'warning' ? '#f59e0b' : '#10b981';

  const backupTypeTag = (type: BackupFileItem['type']) => {
    if (type === 'full_package') {
      return <Tag color="purple" icon={<FileZipOutlined />}>{tr('Gói đầy đủ (DB + Ảnh)', 'Full Package (DB + Uploads)', '完全パッケージ (DB+画像)')}</Tag>;
    }
    if (type === 'sql.gz') {
      return <Tag color="blue" icon={<DatabaseOutlined />}>{tr('Database nén (.sql.gz)', 'Compressed DB (.sql.gz)', '圧縮DB (.sql.gz)')}</Tag>;
    }
    return <Tag color="cyan" icon={<DatabaseOutlined />}>{tr('Database thuần (.sql)', 'Plain SQL (.sql)', 'SQLファイル (.sql)')}</Tag>;
  };

  const backupColumns = [
    {
      title: tr('Tên file sao lưu', 'Backup Filename', 'バックアップファイル名'),
      dataIndex: 'filename',
      key: 'filename',
      render: (name: string) => (
        <span className="font-mono text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 break-all">
          {name}
        </span>
      ),
    },
    {
      title: tr('Loại bản sao lưu', 'Type', '種類'),
      dataIndex: 'type',
      key: 'type',
      width: 210,
      render: (type: BackupFileItem['type']) => backupTypeTag(type),
    },
    {
      title: tr('Dung lượng', 'Size', 'サイズ'),
      dataIndex: 'sizeBytes',
      key: 'sizeBytes',
      width: 110,
      render: (bytes: number) => <span className="font-semibold">{formatBytes(bytes)}</span>,
    },
    {
      title: tr('Thời gian tạo', 'Created At', '作成日時'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (iso: string) => new Date(iso).toLocaleString(dateLocale),
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      key: 'actions',
      width: 220,
      render: (_: any, rec: BackupFileItem) => (
        <Space size="small" wrap>
          <Tooltip title={tr('Tải file về máy tính', 'Download to PC', 'PCへダウンロード')}>
            <Button
              size="small"
              type="primary"
              ghost
              icon={<DownloadOutlined />}
              loading={downloadingFile === rec.filename}
              onClick={() => handleDownloadExisting(rec.filename)}
            >
              {tr('Tải về', 'Download', '保存')}
            </Button>
          </Tooltip>
          <Tooltip title={tr('Khôi phục dữ liệu từ bản sao lưu này', 'Restore from this backup', 'このファイルから復元')}>
            <Button
              size="small"
              icon={<HistoryOutlined />}
              disabled={!db?.pgToolsAvailable}
              onClick={() => openRestoreFromServer(rec.filename)}
            >
              {tr('Nạp lại', 'Restore', '復元')}
            </Button>
          </Tooltip>
          <Popconfirm
            title={tr('Xóa file sao lưu này khỏi máy chủ?', 'Delete this backup file?', 'このバックアップを削除しますか？')}
            okText={tr('Xóa', 'Delete', '削除')}
            cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
            okButtonProps={{ danger: true }}
            onConfirm={() => handleDeleteBackup(rec.filename)}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const tableColumns = [
    {
      title: tr('Bảng dữ liệu (PostgreSQL)', 'Table Name', 'テーブル名'),
      dataIndex: 'name',
      key: 'name',
      render: (name: string, r: any) => (
        <div>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">{name}</span>
          <Tag className="ml-2" bordered={false}>{r.schema}</Tag>
        </div>
      ),
    },
    {
      title: tr('Số dòng ước tính', 'Est. Rows', '推定行数'),
      dataIndex: 'rowEstimate',
      key: 'rowEstimate',
      width: 140,
      render: (n: number) => n.toLocaleString(dateLocale),
    },
    {
      title: tr('Dữ liệu', 'Data', 'データ'),
      dataIndex: 'dataBytes',
      key: 'dataBytes',
      width: 120,
      render: (b: number) => formatBytes(b),
    },
    {
      title: tr('Chỉ mục (Index)', 'Index', 'インデックス'),
      dataIndex: 'indexBytes',
      key: 'indexBytes',
      width: 120,
      render: (b: number) => formatBytes(b),
    },
    {
      title: tr('Tổng dung lượng', 'Total Size', '合計サイズ'),
      dataIndex: 'totalBytes',
      key: 'totalBytes',
      width: 220,
      render: (b: number) => {
        const pct = db?.sizeBytes ? Math.min(100, Math.round((b / db.sizeBytes) * 1000) / 10) : 0;
        return (
          <div className="flex items-center gap-2">
            <span className="font-semibold w-20">{formatBytes(b)}</span>
            <Progress percent={pct} size="small" showInfo={false} className="flex-1 mb-0" />
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      {/* HEADER BANNER */}
      <Card className="shadow-sm border-slate-200 dark:border-slate-700">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl shrink-0">
              <CloudServerOutlined />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold m-0 text-slate-800 dark:text-slate-100">
                  {tr('Quản trị Máy chủ Ubuntu & Sao lưu Dữ liệu', 'Ubuntu Server Storage & Database Backup', 'サーバー容量・DBバックアップ管理')}
                </h1>
                <Tag color="gold" icon={<SafetyCertificateOutlined />}>SuperAdmin</Tag>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 mb-0">
                {overview?.host.hostname} • {overview?.host.platform} {overview?.host.release} •{' '}
                {tr('Uptime:', 'Uptime:', '稼働時間:')} {formatUptime(overview?.host.uptimeSeconds || 0, tr)} •{' '}
                {db?.isDockerDb ? 'PostgreSQL (Docker)' : 'PostgreSQL (External)'}
              </p>
            </div>
          </div>

          <Space wrap>
            <Button icon={<ReloadOutlined />} onClick={() => fetchAll()} loading={loading}>
              {tr('Làm mới', 'Refresh', '更新')}
            </Button>
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              loading={exportingNow}
              disabled={!db?.pgToolsAvailable}
              onClick={() => handleExportAndDownload('sql_gz')}
            >
              {tr('Xuất DB ngay (.sql.gz)', 'Export DB Now (.sql.gz)', 'DBを今すぐ出力 (.sql.gz)')}
            </Button>
            <Button
              icon={<FileZipOutlined />}
              loading={exportingNow}
              disabled={!db?.pgToolsAvailable}
              onClick={() => handleExportAndDownload('full_package')}
            >
              {tr('Gói Di chuyển Đầy đủ (.tar.gz)', 'Full Migration Package (.tar.gz)', '完全移行パッケージ (.tar.gz)')}
            </Button>
          </Space>
        </div>
      </Card>

      {/* ALERTS */}
      {disk && disk.level !== 'normal' && (
        <Alert
          type={disk.level === 'critical' ? 'error' : 'warning'}
          showIcon
          icon={<WarningOutlined />}
          message={
            disk.level === 'critical'
              ? tr(
                  `CẢNH BÁO KHẨN: Ổ cứng máy chủ Ubuntu đã đầy ${disk.usedPercent}% (chỉ còn trống ${formatBytes(disk.freeBytes)})!`,
                  `CRITICAL: Ubuntu server disk is ${disk.usedPercent}% full (${formatBytes(disk.freeBytes)} remaining)!`,
                  `緊急警告：サーバーディスク使用率が ${disk.usedPercent}% に達しています（空き ${formatBytes(disk.freeBytes)}）！`
                )
              : tr(
                  `Cảnh báo dung lượng: Ổ cứng máy chủ đã dùng ${disk.usedPercent}% (còn trống ${formatBytes(disk.freeBytes)}).`,
                  `Disk space warning: ${disk.usedPercent}% used (${formatBytes(disk.freeBytes)} remaining).`,
                  `容量警告：ディスク使用率が ${disk.usedPercent}% です（空き ${formatBytes(disk.freeBytes)}）。`
                )
          }
          description={tr(
            'Hãy xóa bớt file sao lưu cũ không cần thiết, tải bản sao lưu mới nhất về máy cá nhân, hoặc lên kế hoạch mở rộng / nâng cấp ổ cứng Ubuntu.',
            'Delete unneeded old snapshots, download a fresh backup externally, or plan a disk upgrade.',
            '不要な古いバックアップを削除し、最新バックアップを外部保存した上でディスク増設をご検討ください。'
          )}
        />
      )}

      {db && !db.pgToolsAvailable && (
        <Alert
          type="warning"
          showIcon
          message={tr('Chưa phát hiện công cụ pg_dump / psql trong container Backend', 'pg_dump / psql not found in Backend container', 'Backendコンテナに pg_dump / psql が見つかりません')}
          description={tr(
            'Để dùng nút Xuất & Khôi phục Database trực tiếp trên Web, hãy chạy lệnh cập nhật trên Ubuntu: git pull && sudo bash scripts/deploy.sh',
            'Rebuild Docker on Ubuntu with: git pull && sudo bash scripts/deploy.sh to install postgresql-client automatically.',
            'WebからのDB出力・復元を有効化するには Ubuntu で git pull && sudo bash scripts/deploy.sh を実行してください。'
          )}
        />
      )}

      {/* TOP 4 RESOURCE KPI CARDS */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} xl={6}>
          <Card className="h-full shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <HddOutlined className="text-indigo-500" />
                {tr('Ổ cứng Máy chủ Ubuntu', 'Ubuntu Host Disk', 'Ubuntu ディスク容量')}
              </span>
              <Tag color={disk?.level === 'critical' ? 'red' : disk?.level === 'warning' ? 'orange' : 'green'}>
                {disk?.usedPercent ?? 0}%
              </Tag>
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
              {tr('Còn trống', 'Free', '空き')}: <span style={{ color: diskColor }}>{formatBytes(disk?.freeBytes)}</span>
            </div>
            <Progress percent={disk?.usedPercent || 0} strokeColor={diskColor} showInfo={false} size="small" />
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mt-2">
              <span>{tr('Đã dùng', 'Used', '使用済')}: {formatBytes(disk?.usedBytes)}</span>
              <span>{tr('Tổng', 'Total', '合計')}: {formatBytes(disk?.totalBytes)}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-400 mt-1 truncate" title={`${disk?.filesystem} (${disk?.mountPoint})`}>
              {disk?.filesystem} ({disk?.mountPoint})
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} xl={6}>
          <Card className="h-full shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <ThunderboltOutlined className="text-cyan-500" />
                {tr('Bộ nhớ RAM Máy chủ', 'Server RAM', 'サーバーメモリ')}
              </span>
              <Tag color={(mem?.usedPercent || 0) >= 85 ? 'red' : 'blue'}>{mem?.usedPercent ?? 0}%</Tag>
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
              {formatBytes(mem?.freeBytes)} <span className="text-sm font-normal text-slate-500">{tr('khả dụng', 'avail.', '利用可能')}</span>
            </div>
            <Progress
              percent={mem?.usedPercent || 0}
              strokeColor={(mem?.usedPercent || 0) >= 85 ? '#ef4444' : '#06b6d4'}
              showInfo={false}
              size="small"
            />
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mt-2">
              <span>{tr('Đang dùng', 'Used', '使用中')}: {formatBytes(mem?.usedBytes)}</span>
              <span>{tr('Tổng RAM', 'Total', '合計')}: {formatBytes(mem?.totalBytes)}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              CPU: {cpu?.cores || 1} cores • Load {cpu?.loadAvg?.[0] ?? 0} ({cpu?.loadPercent ?? 0}%)
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} xl={6}>
          <Card className="h-full shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <DatabaseOutlined className="text-emerald-500" />
                {tr('Cơ sở dữ liệu PostgreSQL', 'PostgreSQL Database', 'PostgreSQL DB')}
              </span>
              <Tag color="green">{db?.pingMs ?? 0} ms</Tag>
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
              {formatBytes(sb?.databaseBytes)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 mt-2">
              <div className="flex justify-between">
                <span>DB Name:</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{db?.name}</span>
              </div>
              <div className="flex justify-between">
                <span>{tr('Kết nối', 'Connections', '接続数')}:</span>
                <span>{db?.activeConnections} / {db?.maxConnections}</span>
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} xl={6}>
          <Card className="h-full shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <FolderOpenOutlined className="text-amber-500" />
                {tr('Ảnh Uploads & File Sao lưu', 'Uploads & Backups', 'アップロード・バックアップ')}
              </span>
            </div>
            <div className="space-y-2 mt-2">
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {tr('Ảnh / Tài liệu Uploads', 'Uploads Folder', 'Uploadsフォルダ')} ({sb?.uploadsFiles || 0})
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100">{formatBytes(sb?.uploadsBytes)}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {tr('Sao lưu trên máy chủ', 'Server Snapshots', 'サーバー内バックアップ')} ({sb?.backupsFiles || 0})
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100">{formatBytes(sb?.backupsBytes)}</span>
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {/* MAIN TABS */}
      <Card className="shadow-sm">
        <Tabs
          defaultActiveKey="backup"
          items={[
            {
              key: 'backup',
              label: (
                <span>
                  <DatabaseOutlined /> {tr('Sao lưu & Khôi phục Dữ liệu', 'Backup & Restore', 'バックアップ・復元')}
                </span>
              ),
              children: (
                <div className="space-y-6">
                  <Row gutter={[16, 16]}>
                    {/* EXPORT / SNAPSHOT CARD */}
                    <Col xs={24} lg={12}>
                      <Card
                        size="small"
                        className="h-full border-indigo-200/70 dark:border-indigo-900/60"
                        title={
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">
                            <DownloadOutlined className="mr-2" />
                            {tr('1. Xuất / Chụp bản sao lưu dữ liệu', '1. Export / Create Backup', '1. バックアップ作成・出力')}
                          </span>
                        }
                      >
                        <div className="space-y-4">
                          <Radio.Group
                            value={backupMode}
                            onChange={(e) => setBackupMode(e.target.value)}
                            className="w-full"
                          >
                            <div className="space-y-2">
                              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 transition-colors">
                                <Radio value="sql_gz">
                                  <span className="font-semibold">{tr('Database nén chuẩn (.sql.gz)', 'Compressed Database (.sql.gz)', '圧縮データベース (.sql.gz)')}</span>
                                  <Tag color="green" className="ml-2">{tr('Khuyên dùng', 'Recommended', '推奨')}</Tag>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {tr(
                                      'Gồm toàn bộ ERP, Nhân sự, ITAM, Phần mềm & Camera. Nhẹ hơn 5–10 lần, nạp lại trực tiếp trên máy mới.',
                                      'Full ERP, Users, ITAM, Software & Camera data. 5-10x smaller and directly restorable.',
                                      'ERP・社員・ITAM・カメラの全データを含みます。軽量でそのまま復元可能。'
                                    )}
                                  </div>
                                </Radio>
                              </div>

                              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 transition-colors">
                                <Radio value="full_package">
                                  <span className="font-semibold">{tr('Gói Di chuyển Máy chủ Đầy đủ (.tar.gz)', 'Full Migration Archive (.tar.gz)', '完全移行アーカイブ (.tar.gz)')}</span>
                                  <Tag color="purple" className="ml-2">DB + Uploads</Tag>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {tr(
                                      'Gom cả Database SQL lẫn toàn bộ thư mục ảnh đại diện, ảnh tài sản & tài liệu đính kèm vào 1 file duy nhất để mang sang máy khác.',
                                      'Bundles PostgreSQL SQL dump + all uploaded images/documents into one archive for full server migration.',
                                      'DBとアップロード画像・添付ファイルを1つにまとめ、別サーバーへ丸ごと移行できます。'
                                    )}
                                  </div>
                                </Radio>
                              </div>

                              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 transition-colors">
                                <Radio value="sql">
                                  <span className="font-semibold">{tr('Database SQL thuần (.sql)', 'Plain PostgreSQL Dump (.sql)', 'プレーンSQL (.sql)')}</span>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {tr(
                                      'File văn bản SQL chuẩn, mở xem trực tiếp hoặc nạp bằng pgAdmin / scripts/restore_db.sh.',
                                      'Standard plain SQL file compatible with pgAdmin, psql, and scripts/restore_db.sh.',
                                      'pgAdmin・psql・scripts/restore_db.sh で直接読み込める標準SQL形式。'
                                    )}
                                  </div>
                                </Radio>
                              </div>
                            </div>
                          </Radio.Group>

                          <div className="flex flex-wrap gap-2 pt-1">
                            <Button
                              type="primary"
                              icon={<DownloadOutlined />}
                              loading={exportingNow}
                              disabled={!db?.pgToolsAvailable}
                              onClick={() => handleExportAndDownload(backupMode)}
                            >
                              {tr('Xuất & Tải về máy tính', 'Export & Download to PC', 'PCへエクスポート保存')}
                            </Button>
                            <Button
                              icon={<DatabaseOutlined />}
                              loading={creatingBackup}
                              disabled={!db?.pgToolsAvailable}
                              onClick={handleCreateServerSnapshot}
                            >
                              {tr('Lưu bản chụp trên máy chủ', 'Save Snapshot on Server', 'サーバー内に保存')}
                            </Button>
                          </div>
                        </div>
                      </Card>
                    </Col>

                    {/* IMPORT / RESTORE CARD */}
                    <Col xs={24} lg={12}>
                      <Card
                        size="small"
                        className="h-full border-amber-200/70 dark:border-amber-900/60"
                        title={
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            <UploadOutlined className="mr-2" />
                            {tr('2. Khôi phục / Nạp dữ liệu lên máy chủ này', '2. Import / Restore Backup', '2. バックアップからのデータ復元')}
                          </span>
                        }
                      >
                        <div className="space-y-3">
                          <Alert
                            type="info"
                            showIcon
                            message={tr(
                              'An toàn tuyệt đối: Hệ thống tự động chụp 1 bản dự phòng hiện tại (pre_restore_auto_*.sql.gz) trước khi nạp file mới.',
                              'Built-in safety: Automatically takes a snapshot (pre_restore_auto_*.sql.gz) before overwriting.',
                              '安全保護：復元実行前に現在のDBを自動バックアップ（pre_restore_auto_*.sql.gz）します。'
                            )}
                          />

                          <Dragger
                            accept=".sql,.gz"
                            maxCount={1}
                            fileList={uploadFileList}
                            beforeUpload={(file) => {
                              const lower = file.name.toLowerCase();
                              if (!lower.endsWith('.sql') && !lower.endsWith('.sql.gz') && !lower.endsWith('.tar.gz')) {
                                message.error(tr('Chỉ hỗ trợ file .sql, .sql.gz hoặc .tar.gz!', 'Only .sql, .sql.gz, or .tar.gz files are supported!', '.sql / .sql.gz / .tar.gz のみ対応しています'));
                                return Upload.LIST_IGNORE;
                              }
                              setUploadFileList([
                                {
                                  uid: file.uid,
                                  name: file.name,
                                  size: file.size,
                                  status: 'done',
                                  originFileObj: file,
                                },
                              ]);
                              return false;
                            }}
                            onRemove={() => setUploadFileList([])}
                          >
                            <p className="ant-upload-drag-icon mb-2">
                              <InboxOutlined />
                            </p>
                            <p className="ant-upload-text text-sm font-medium">
                              {tr('Kéo thả hoặc bấm chọn file sao lưu (.sql, .sql.gz, .tar.gz)', 'Click or drag backup file here (.sql, .sql.gz, .tar.gz)', 'バックアップファイルをドラッグ＆ドロップ（.sql / .sql.gz / .tar.gz）')}
                            </p>
                            <p className="ant-upload-hint text-xs">
                              {tr('Tối đa 512MB • Dùng để phục hồi sau sự cố hoặc chuyển dữ liệu sang máy Ubuntu mới', 'Max 512MB • Used for disaster recovery or migrating to a new server', '最大512MB • 障害復旧や新サーバーへのデータ移行に使用')}
                            </p>
                          </Dragger>

                          <Button
                            type="primary"
                            danger
                            block
                            size="large"
                            icon={<HistoryOutlined />}
                            disabled={uploadFileList.length === 0 || !db?.pgToolsAvailable}
                            onClick={openRestoreFromUpload}
                          >
                            {tr('Tiến hành Khôi phục từ file đã chọn', 'Restore Database from Selected File', '選択したファイルから復元を実行')}
                          </Button>
                        </div>
                      </Card>
                    </Col>
                  </Row>

                  {/* SERVER BACKUPS HISTORY TABLE */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-base font-bold m-0 text-slate-800 dark:text-slate-100">
                        {tr('Danh sách bản sao lưu đang lưu trong thư mục backups/ trên máy chủ', 'Saved Backups in Server backups/ Directory', 'サーバー内 backups/ フォルダの履歴')}
                      </h3>
                      <Tag>{backups.length} {tr('tệp', 'files', '件')} • {formatBytes(sb?.backupsBytes)}</Tag>
                    </div>
                    <Table
                      rowKey="filename"
                      columns={backupColumns}
                      dataSource={backups}
                      pagination={{ pageSize: 8 }}
                      scroll={{ x: 760 }}
                      locale={{
                        emptyText: tr(
                          'Chưa có file sao lưu nào trên máy chủ. Hãy bấm "Xuất & Tải về" hoặc "Lưu bản chụp" ở trên!',
                          'No backups saved yet. Click Export or Save Snapshot above.',
                          'まだバックアップがありません。上のボタンから作成してください。'
                        ),
                      }}
                    />
                  </div>
                </div>
              ),
            },
            {
              key: 'settings',
              label: (
                <span>
                  <SettingOutlined /> {tr('Cấu hình IP / VPS & Email', 'Server IP / VPS & Email', 'IP・VPS・メール設定')}
                </span>
              ),
              children: (
                <Form form={configForm} layout="vertical" onFinish={handleSaveServerConfig}>
                  <Alert
                    type="info"
                    showIcon
                    className="mb-4"
                    message={tr(
                      'Cấu hình trực tiếp trên giao diện Web — KHÔNG cần SSH vào Ubuntu hay sửa file .env!',
                      'Configure directly from Web UI — no Ubuntu SSH or .env editing required!',
                      'Web画面から直接設定可能 — Ubuntu SSHや .env の手動編集は不要です！'
                    )}
                    description={tr(
                      'Mọi thay đổi về IP/Tên miền VPS, Mã bảo mật Agent, Tên công ty và Email SMTP sẽ có hiệu lực ngay lập tức cho Bộ cài Agent 1-Click, Tem QR và hệ thống gửi Email.',
                      'Changes to Server IP/VPS Domain, Agent Secret Key, Company Branding, and SMTP take effect immediately for 1-Click Agent installers, QR labels, and Emails.',
                      'サーバーIP/VPSドメイン、Agentキー、会社名、SMTP設定は1-ClickインストーラーやQRラベル・メール送信へ即時反映されます。'
                    )}
                  />

                  <Row gutter={[16, 16]}>
                    <Col xs={24} lg={12}>
                      <Card
                        size="small"
                        title={
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">
                            <GlobalOutlined className="mr-2" />
                            {tr('1. Địa chỉ Máy chủ (LAN Nội bộ / VPS Thuê ngoài)', '1. Server Address (LAN / External VPS)', '1. サーバーアドレス（LAN / VPS）')}
                          </span>
                        }
                      >
                        <Form.Item
                          name="deploymentMode"
                          label={tr('Chế độ triển khai', 'Deployment Mode', '運用モード')}
                        >
                          <Radio.Group optionType="button" buttonStyle="solid">
                            <Radio.Button value="lan">
                              {tr('Mạng LAN Nội bộ', 'Internal LAN', '社内LAN')}
                            </Radio.Button>
                            <Radio.Button value="vps">
                              {tr('VPS Thuê ngoài / Domain HTTPS', 'External VPS / HTTPS Domain', '外部VPS / HTTPSドメイン')}
                            </Radio.Button>
                          </Radio.Group>
                        </Form.Item>

                        <Form.Item
                          name="publicUrl"
                          label={tr('Địa chỉ truy cập công khai (IP hoặc Tên miền)', 'Public Server URL (IP or Domain)', '公開アクセスURL（IPまたはドメイン）')}
                          rules={[{ required: true, message: tr('Vui lòng nhập địa chỉ máy chủ!', 'Server URL is required!', 'サーバーURLを入力してください') }]}
                          extra={tr(
                            'VD LAN: http://192.168.20.17:90 • VD VPS: https://erp.congty.com hoặc http://103.x.x.x:90',
                            'LAN example: http://192.168.20.17:90 • VPS example: https://erp.company.com',
                            'LAN例: http://192.168.20.17:90 • VPS例: https://erp.company.com'
                          )}
                        >
                          <Input
                            placeholder="http://192.168.20.17:90 hoặc https://erp.congty.com"
                            addonAfter={
                              <Button
                                type="link"
                                size="small"
                                className="p-0 h-auto"
                                onClick={() => {
                                  const origin = window.location.origin;
                                  configForm.setFieldValue('publicUrl', origin);
                                  if (origin.startsWith('https://')) {
                                    configForm.setFieldValue('deploymentMode', 'vps');
                                    configForm.setFieldValue('apiPort', '');
                                  }
                                  message.info(tr(`Đã lấy địa chỉ: ${origin}`, `Filled: ${origin}`, `取得しました: ${origin}`));
                                }}
                              >
                                {tr('Lấy URL hiện tại', 'Use Current URL', '現在URLを取得')}
                              </Button>
                            }
                          />
                        </Form.Item>

                        {serverConfig?.detectedLocalIps && serverConfig.detectedLocalIps.length > 0 && (
                          <div className="mb-3 -mt-2 flex items-center gap-1.5 flex-wrap text-xs text-slate-500">
                            <span>{tr('IP máy chủ phát hiện được:', 'Detected host IPs:', '検出されたIP:')}</span>
                            {serverConfig.detectedLocalIps.map((ip) => (
                              <Tag
                                key={ip}
                                className="cursor-pointer m-0"
                                color="blue"
                                onClick={() =>
                                  configForm.setFieldValue(
                                    'publicUrl',
                                    `http://${ip}:${serverConfig.webPort || '90'}`
                                  )
                                }
                              >
                                {ip}
                              </Tag>
                            ))}
                          </div>
                        )}

                        <Form.Item noStyle shouldUpdate={(prev, cur) => prev.deploymentMode !== cur.deploymentMode}>
                          {({ getFieldValue }) => {
                            const isVps = getFieldValue('deploymentMode') === 'vps';
                            return (
                              <Form.Item
                                name="apiPort"
                                label={tr('Cổng API dự phòng cho Agent (chỉ dùng cho LAN)', 'Agent Fallback API Port (LAN only)', 'Agent予備APIポート（LAN用）')}
                                extra={
                                  isVps
                                    ? tr(
                                        'Ở chế độ VPS/HTTPS, Agent tự đồng bộ thẳng qua cổng Web/HTTPS chuẩn (không cần mở cổng 3000 ra Internet).',
                                        'In VPS/HTTPS mode, Agents sync directly through the Web/HTTPS proxy (port 3000 stays closed).',
                                        'VPS/HTTPSモードでは標準Web/HTTPS経由で同期します（ポート3000不要）。'
                                      )
                                    : tr(
                                        'Mặc định: 3000. Để trống nếu chỉ muốn Agent đi qua cổng Web Nginx.',
                                        'Default: 3000. Leave empty to route Agents only through Nginx.',
                                        '既定値: 3000。Nginx経由のみにする場合は空欄にしてください。'
                                      )
                                }
                              >
                                <Input disabled={isVps} placeholder={isVps ? tr('Tự động dùng cổng HTTPS/Web', 'Auto via HTTPS/Web', 'HTTPS/Web経由で自動') : '3000'} />
                              </Form.Item>
                            );
                          }}
                        </Form.Item>

                        <Form.Item
                          name="agentSecretKey"
                          label={
                            <span className="flex items-center gap-1.5">
                              <KeyOutlined /> {tr('Mã bảo mật đồng bộ Agent (AGENT_SECRET_KEY)', 'Agent Sync Secret Key', 'エージェント同期シークレットキー')}
                            </span>
                          }
                          rules={[{ required: true }]}
                        >
                          <Input.Password
                            placeholder="@Towa2026!#..."
                            addonAfter={
                              <Space size={6}>
                                <Tooltip title={tr('Sao chép mã bảo mật', 'Copy key', 'コピー')}>
                                  <CopyOutlined
                                    className="cursor-pointer"
                                    onClick={() => {
                                      const k = configForm.getFieldValue('agentSecretKey');
                                      if (k) {
                                        navigator.clipboard.writeText(k);
                                        message.success(tr('Đã sao chép mã bảo mật Agent!', 'Agent key copied!', 'コピーしました'));
                                      }
                                    }}
                                  />
                                </Tooltip>
                                <Divider type="vertical" className="m-0" />
                                <Button type="link" size="small" className="p-0 h-auto text-xs" onClick={generateRandomAgentKey}>
                                  {tr('Tạo mã mới', 'Generate', '新規生成')}
                                </Button>
                              </Space>
                            }
                          />
                        </Form.Item>
                      </Card>
                    </Col>

                    <Col xs={24} lg={12}>
                      <div className="space-y-4">
                        <Card
                          size="small"
                          title={
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              <CloudServerOutlined className="mr-2" />
                              {tr('2. Thương hiệu Công ty & Tem QR', '2. Company Branding & QR Labels', '2. 会社ブランド・QRラベル設定')}
                            </span>
                          }
                        >
                          <Row gutter={12}>
                            <Col xs={24} sm={12}>
                              <Form.Item name="companyName" label={tr('Tên công ty viết tắt', 'Company Short Name', '会社略称')}>
                                <Input placeholder="TOWA" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item name="appTitle" label={tr('Tiêu đề hệ thống Web', 'Web App Title', 'Webタイトル')}>
                                <Input placeholder="TOWA ERP" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item name="qrLabelHeader" label={tr('Tiêu đề in trên tem QR', 'QR Label Header', 'QRラベル見出し')}>
                                <Input placeholder="TOWA IT ASSET" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item name="companySubtitle" label={tr('Phụ đề trang đăng nhập', 'Login Subtitle', 'サブタイトル')}>
                                <Input placeholder="Hệ thống Quản trị Doanh nghiệp & Tài sản IT" />
                              </Form.Item>
                            </Col>
                          </Row>
                        </Card>

                        <Card
                          size="small"
                          title={
                            <span className="font-bold text-amber-600 dark:text-amber-400">
                              <MailOutlined className="mr-2" />
                              {tr('3. Cấu hình Email SMTP (Quên mật khẩu & Thông báo)', '3. SMTP Email Configuration', '3. SMTPメール設定')}
                            </span>
                          }
                        >
                          <Row gutter={12}>
                            <Col xs={24} sm={16}>
                              <Form.Item name="mailHost" label="SMTP Host">
                                <Input placeholder="smtp.gmail.com" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={8}>
                              <Form.Item name="mailPort" label="Port">
                                <InputNumber className="w-full" min={1} max={65535} placeholder="587" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item name="mailUser" label={tr('Email gửi đi', 'Sender Email', '送信元メール')}>
                                <Input placeholder="it.company@gmail.com" />
                              </Form.Item>
                            </Col>
                            <Col xs={24} sm={12}>
                              <Form.Item
                                name="mailPass"
                                label={
                                  <span>
                                    {tr('Mật khẩu ứng dụng (App Password)', 'App Password', 'アプリパスワード')}{' '}
                                    {serverConfig?.hasMailPass && (
                                      <Tag color="green" className="ml-1 m-0">{tr('Đã lưu', 'Saved', '保存済')}</Tag>
                                    )}
                                  </span>
                                }
                              >
                                <Input.Password
                                  placeholder={
                                    serverConfig?.hasMailPass
                                      ? tr('Để trống nếu giữ mật khẩu cũ', 'Leave blank to keep existing', '変更しない場合は空欄')
                                      : tr('Nhập App Password 16 ký tự', 'Enter 16-char App Password', '16桁アプリパスワード')
                                  }
                                />
                              </Form.Item>
                            </Col>
                          </Row>

                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <Input
                              value={testEmailTarget}
                              onChange={(e) => setTestEmailTarget(e.target.value)}
                              placeholder={tr('Nhập email nhận để test gửi thử...', 'Recipient email for test...', 'テスト送信先メールアドレス...')}
                            />
                            <Button
                              icon={<SendOutlined />}
                              loading={sendingTestEmail}
                              onClick={handleSendTestEmail}
                            >
                              {tr('Gửi thử nghiệm', 'Send Test Email', 'テスト送信')}
                            </Button>
                          </div>
                        </Card>
                      </div>
                    </Col>
                  </Row>

                  <div className="flex justify-end mt-4">
                    <Button
                      type="primary"
                      size="large"
                      icon={<SaveOutlined />}
                      loading={savingConfig}
                      htmlType="submit"
                    >
                      {tr('Lưu toàn bộ cấu hình Máy chủ (Áp dụng ngay)', 'Save Server Configuration (Apply Instantly)', 'サーバー設定を保存（即時適用）')}
                    </Button>
                  </div>
                </Form>
              ),
            },
            {
              key: 'database',
              label: (
                <span>
                  <HddOutlined /> {tr('Chi tiết Bảng Dữ liệu & Trạng thái Dịch vụ', 'Database Tables & Service Health', 'DB詳細・サービス稼働状況')}
                </span>
              ),
              children: (
                <div className="space-y-6">
                  {/* LIVE SERVICES STATUS */}
                  <Row gutter={[16, 16]}>
                    <Col xs={24} md={8}>
                      <Card size="small" className="h-full">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">ERP Backend (NodeJS)</span>
                          <Badge status="success" text={tr('Hoạt động', 'Healthy', '正常')} />
                        </div>
                        <div className="text-xs text-slate-500 mt-2 space-y-1">
                          <div>Port: {overview?.services.backend.port} • {overview?.host.nodeVersion}</div>
                          <div>Uptime: {formatUptime(overview?.services.backend.uptimeSeconds || 0, tr)}</div>
                        </div>
                      </Card>
                    </Col>
                    <Col xs={24} md={8}>
                      <Card size="small" className="h-full">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">PostgreSQL Engine</span>
                          <Badge status="success" text={`${db?.pingMs ?? 0} ms`} />
                        </div>
                        <div className="text-xs text-slate-500 mt-2 space-y-1">
                          <div className="truncate" title={db?.version}>{db?.version}</div>
                          <div>
                            pg_dump: {db?.pgToolsAvailable ? <Tag color="green" className="m-0">OK</Tag> : <Tag color="red" className="m-0">Missing</Tag>}
                          </div>
                        </div>
                      </Card>
                    </Col>
                    <Col xs={24} md={8}>
                      <Card size="small" className="h-full">
                        <div className="flex items-center justify-between">
                          <span className="font-bold flex items-center gap-1.5">
                            <VideoCameraOutlined /> Camera Service (:8000)
                          </span>
                          {camSvc?.status === 'ok' ? (
                            <Tag color="green" icon={<CheckCircleOutlined />}>{tr('Hoạt động', 'Healthy', '正常')}</Tag>
                          ) : camSvc?.status === 'degraded' ? (
                            <Tag color="orange" icon={<SyncOutlined spin />}>{tr('Đang kết nối DB', 'Degraded', 'DB接続待ち')}</Tag>
                          ) : (
                            <Tag color="red" icon={<CloseCircleOutlined />}>{tr('Mất kết nối', 'Offline', '停止中')}</Tag>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-2 space-y-1">
                          <div>Storage: <code className="font-mono">{camSvc?.storage || 'public.camera_*'}</code></div>
                          {camSvc?.dbError && (
                            <div className="text-red-500 break-words">{camSvc.dbError}</div>
                          )}
                        </div>
                      </Card>
                    </Col>
                  </Row>

                  {/* CAMERA LOG DIAGNOSTICS IF ANY */}
                  {camSvc?.logTail && (
                    <Card
                      size="small"
                      title={tr('Nhật ký chẩn đoán dịch vụ Camera gần nhất (/tmp/camera_service.log)', 'Recent Camera Service Diagnostic Log', 'カメラサービス診断ログ')}
                    >
                      <pre className="text-xs font-mono bg-slate-950 text-slate-200 p-3 rounded-lg overflow-x-auto max-h-48 m-0 whitespace-pre-wrap">
                        {camSvc.logTail}
                      </pre>
                    </Card>
                  )}

                  {/* RECORD COUNTS SUMMARY */}
                  <div>
                    <h3 className="text-sm font-bold mb-3 text-slate-700 dark:text-slate-200">
                      {tr('Thống kê bản ghi theo phân hệ', 'Record Counts by Module', 'モジュール別レコード数')}
                    </h3>
                    <Row gutter={[12, 12]}>
                      {[
                        { label: tr('Nhân sự', 'Users', '社員'), val: db?.recordCounts.users || 0 },
                        { label: tr('Tài sản IT', 'IT Assets', 'IT資産'), val: db?.recordCounts.assets || 0 },
                        { label: tr('Phần mềm cài đặt', 'Installed Software', 'インストール済ソフト'), val: db?.recordCounts.software || 0 },
                        { label: tr('Đầu thu Camera', 'Camera NVRs', 'カメラNVR'), val: db?.recordCounts.cameraDevices || 0 },
                        { label: tr('Kênh Camera', 'Camera Channels', 'カメラチャンネル'), val: db?.recordCounts.cameraChannels || 0 },
                        { label: tr('Sự cố Camera', 'Camera Events', 'カメラ障害履歴'), val: db?.recordCounts.cameraEvents || 0 },
                        { label: tr('Bài viết / Tin tức', 'Posts', 'お知らせ'), val: db?.recordCounts.posts || 0 },
                        { label: tr('Thông báo', 'Notifications', '通知'), val: db?.recordCounts.notifications || 0 },
                      ].map((item) => (
                        <Col xs={12} sm={8} md={6} lg={3} key={item.label}>
                          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50">
                            <div className="text-xs text-slate-500 dark:text-slate-400">{item.label}</div>
                            <div className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                              {item.val.toLocaleString(dateLocale)}
                            </div>
                          </div>
                        </Col>
                      ))}
                    </Row>
                  </div>

                  {/* TOP TABLES BY SIZE */}
                  <div>
                    <h3 className="text-sm font-bold mb-3 text-slate-700 dark:text-slate-200">
                      {tr('Top 15 bảng chiếm dung lượng lớn nhất trong PostgreSQL', 'Top 15 Largest PostgreSQL Tables', '容量の大きいテーブル上位15件')}
                    </h3>
                    <Table
                      rowKey={(r) => `${r.schema}.${r.name}`}
                      columns={tableColumns}
                      dataSource={db?.topTables || []}
                      pagination={false}
                      size="small"
                      scroll={{ x: 700 }}
                    />
                  </div>
                </div>
              ),
            },
            {
              key: 'guide',
              label: (
                <span>
                  <InfoCircleOutlined /> {tr('Hướng dẫn Di chuyển Máy chủ & Nâng cấp Ổ cứng', 'Migration & Disk Upgrade Guide', 'サーバー移行・容量増設ガイド')}
                </span>
              ),
              children: (
                <Row gutter={[20, 20]}>
                  <Col xs={24} lg={12}>
                    <Card
                      size="small"
                      title={tr('Kịch bản 1: Máy chủ hỏng hoặc chuyển sang máy Ubuntu mới', 'Scenario 1: Disaster Recovery / Migrate to New Ubuntu Server', 'シナリオ1：サーバー故障・新サーバーへの移行')}
                    >
                      <Steps
                        direction="vertical"
                        size="small"
                        current={3}
                        items={[
                          {
                            title: tr('Bước 1: Lưu dự phòng định kỳ ra ngoài máy chủ', 'Step 1: Keep External Backups', 'ステップ1：外部への定期バックアップ'),
                            description: tr(
                              'Định kỳ bấm nút "Gói Di chuyển Đầy đủ (.tar.gz)" (chứa cả Database + Ảnh Uploads) và copy sang PC IT, USB hoặc ổ NAS.',
                              'Regularly download the "Full Migration Package (.tar.gz)" and store it on an external PC, USB, or NAS.',
                              '定期的に「完全移行パッケージ (.tar.gz)」をダウンロードし、別PC・USB・NASへ保管します。'
                            ),
                          },
                          {
                            title: tr('Bước 2: Cài đặt ERP trống trên máy chủ Ubuntu mới (1-Click)', 'Step 2: Fresh 1-Click Install on New Ubuntu', 'ステップ2：新Ubuntuへ1-Click新規導入'),
                            description: (
                              <div className="space-y-1">
                                <div>{tr('Trên máy Ubuntu mới, chỉ cần chạy 2 lệnh:', 'On the new Ubuntu server, run:', '新サーバーで以下を実行：')}</div>
                                <code className="block bg-slate-900 text-emerald-300 px-2.5 py-1.5 rounded text-xs">
                                  git clone https://github.com/o0Poseidon0o/03_appERP.git && cd 03_appERP && sudo bash setup.sh
                                </code>
                              </div>
                            ),
                          },
                          {
                            title: tr('Bước 3: Nạp lại dữ liệu trực tiếp qua giao diện Web', 'Step 3: Restore via Web UI', 'ステップ3：Web画面からデータを復元'),
                            description: tr(
                              'Đăng nhập SuperAdmin trên máy mới -> vào mục Quản trị Máy chủ & Sao lưu -> tải file .tar.gz hoặc .sql.gz lên ở ô Khôi phục. Toàn bộ Tài sản, Nhân sự, Quyền, Camera & Ảnh sẽ phục hồi nguyên vẹn!',
                              'Sign in as SuperAdmin on the new server -> Server & Backup -> upload the .tar.gz or .sql.gz file. All data and images return intact!',
                              '新サーバーへSuperAdminでログインし、本画面の「復元」からファイルをアップロードすれば全データが元通りになります。'
                            ),
                          },
                        ]}
                      />
                    </Card>
                  </Col>

                  <Col xs={24} lg={12}>
                    <Card
                      size="small"
                      title={tr('Kịch bản 2: Nâng cấp / Mở rộng ổ cứng khi dung lượng sắp đầy', 'Scenario 2: Upgrading or Expanding Disk Space', 'シナリオ2：ディスク容量増設・換装')}
                    >
                      <Steps
                        direction="vertical"
                        size="small"
                        current={3}
                        items={[
                          {
                            title: tr('Bước 1: Xuất ngay Gói Di chuyển Đầy đủ (.tar.gz) về máy cá nhân', 'Step 1: Download Full Backup First', 'ステップ1：作業前に完全バックアップを取得'),
                            description: tr(
                              'Luôn tải 1 bản .tar.gz mới nhất về PC cá nhân trước khi thao tác phân vùng hoặc thay ổ cứng vật lý.',
                              'Always save a fresh .tar.gz backup off-server before resizing partitions or swapping drives.',
                              'パーティション拡張やHDD換装の前に、必ず最新の .tar.gz を別PCへ保存してください。'
                            ),
                          },
                          {
                            title: tr('Bước 2: Giải phóng nhanh dung lượng Docker nếu cần gấp', 'Step 2: Quick Safe Cleanup on Ubuntu', 'ステップ2：不要なDockerキャッシュの安全削除'),
                            description: (
                              <div className="space-y-1">
                                <div>{tr('Xóa ảnh Docker cũ không dùng (KHÔNG ảnh hưởng Database):', 'Prune unused images without touching DB volumes:', 'DBに影響せず不要イメージのみ削除：')}</div>
                                <code className="block bg-slate-900 text-amber-300 px-2.5 py-1.5 rounded text-xs">
                                  docker system df && docker image prune -a -f && docker builder prune -f
                                </code>
                              </div>
                            ),
                          },
                          {
                            title: tr('Bước 3: Mở rộng ổ ảo VM / thay SSD mới', 'Step 3: Expand VM Disk or Swap SSD', 'ステップ3：仮想ディスク拡張またはSSD換装'),
                            description: tr(
                              'Nếu là máy ảo VMware/Proxmox: tăng dung lượng đĩa rồi mở rộng LVM Ubuntu (lvextend -l +100%FREE & resize2fs). Nếu thay hẳn SSD mới: cài Ubuntu mới + setup.sh rồi nạp lại file .tar.gz ở Bước 1.',
                              'For VMware/Proxmox VMs, grow the virtual disk and extend LVM. For a physical SSD swap, install Ubuntu + setup.sh and restore the .tar.gz from Step 1.',
                              'VMの場合はディスク拡張後にLVMを拡張。物理SSD交換の場合は新規Ubuntu＋setup.sh後にステップ1のファイルを復元します。'
                            ),
                          },
                        ]}
                      />
                    </Card>
                  </Col>
                </Row>
              ),
            },
          ]}
        />
      </Card>

      {/* HIGH-SECURITY RESTORE CONFIRMATION MODAL */}
      <Modal
        open={restoreModalOpen}
        onCancel={() => !restoring && setRestoreModalOpen(false)}
        title={
          <span className="text-red-600 dark:text-red-400 font-bold flex items-center gap-2">
            <WarningOutlined />
            {tr('Xác nhận Khôi phục Cơ sở dữ liệu', 'Confirm Database Restore', 'データベース復元の最終確認')}
          </span>
        }
        okText={tr('Xác nhận Nạp dữ liệu', 'Confirm & Restore', '復元を実行する')}
        cancelText={tr('Hủy bỏ', 'Cancel', 'キャンセル')}
        okButtonProps={{
          danger: true,
          loading: restoring,
          disabled: restoreConfirmText.trim().toUpperCase() !== 'RESTORE' || !restorePassword,
        }}
        onOk={handleConfirmRestore}
        maskClosable={!restoring}
      >
        <div className="space-y-4 py-2">
          <Alert
            type="warning"
            showIcon
            message={tr('Dữ liệu hiện tại trên máy chủ sẽ được thay thế bằng bản sao lưu!', 'Current server data will be replaced by this backup!', '現在のサーバーデータは選択したバックアップで上書きされます！')}
            description={
              <div className="text-xs space-y-1 mt-1">
                <div>
                  <strong>{tr('Nguồn khôi phục:', 'Source:', '復元元:')}</strong>{' '}
                  <code className="font-mono">{restoreSource?.filename}</code>
                </div>
                <div>
                  {tr(
                    'Trước khi ghi đè, hệ thống sẽ tự động chụp 1 bản bảo vệ (pre_restore_auto_*.sql.gz) trong thư mục backups/.',
                    'A safety snapshot (pre_restore_auto_*.sql.gz) will be saved automatically first.',
                    '実行前に自動で安全バックアップ（pre_restore_auto_*.sql.gz）を保存します。'
                  )}
                </div>
              </div>
            }
          />

          <div>
            <label className="block text-sm font-medium mb-1">
              {tr('1. Gõ chính xác chữ', '1. Type', '1. 確認のため')}{' '}
              <Tag color="red" className="mx-1 font-mono">RESTORE</Tag>{' '}
              {tr('để xác nhận:', 'to confirm:', 'と入力してください：')}
            </label>
            <Input
              value={restoreConfirmText}
              onChange={(e) => setRestoreConfirmText(e.target.value)}
              placeholder="RESTORE"
              disabled={restoring}
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">
              {tr('2. Nhập mật khẩu SuperAdmin hiện tại của bạn:', '2. Enter your current SuperAdmin password:', '2. 現在のSuperAdminパスワードを入力：')}
            </label>
            <Input.Password
              value={restorePassword}
              onChange={(e) => setRestorePassword(e.target.value)}
              placeholder={tr('Mật khẩu đăng nhập SuperAdmin', 'SuperAdmin password', 'SuperAdminパスワード')}
              disabled={restoring}
              onPressEnter={handleConfirmRestore}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default ServerManagement;
