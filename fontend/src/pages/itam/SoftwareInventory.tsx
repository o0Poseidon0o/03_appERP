import { useEffect, useState } from 'react';
import {
  Table,
  Card,
  Input,
  Tag,
  Button,
  Drawer,
  Space,
  Tooltip,
  message,
  Popconfirm,
  Tabs,
  Modal,
  Form,
  Select,
  InputNumber,
  DatePicker,
  Progress,
  Badge,
  Alert,
} from 'antd';
import {
  AppstoreOutlined,
  SearchOutlined,
  EyeOutlined,
  DesktopOutlined,
  UserOutlined,
  ReloadOutlined,
  FileExcelOutlined,
  ClearOutlined,
  KeyOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  CopyOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  softwareService,
  type SoftwareSummary,
  type SoftwareDetail,
  type SoftwarePolicyItem,
  type SoftwareLicenseKeyItem,
} from '../../services/softwareService';

const SoftwareInventory = () => {
  const { tr, dateLocale } = useLanguage();

  // --- STATE KIỂM KÊ ---
  const [activeTab, setActiveTab] = useState<string>('inventory');
  const [data, setData] = useState<SoftwareSummary[]>([]);
  const [policies, setPolicies] = useState<SoftwarePolicyItem[]>([]);
  const [licenseKeys, setLicenseKeys] = useState<SoftwareLicenseKeyItem[]>([]);
  const [allAssets, setAllAssets] = useState<any[]>([]);

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [keySearchText, setKeySearchText] = useState('');

  // State cho Drawer chi tiết máy cài
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedSoftware, setSelectedSoftware] = useState<string>('');
  const [detailData, setDetailData] = useState<SoftwareDetail[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // State cho Modal Chính sách Phần mềm (License / Blacklist)
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<SoftwarePolicyItem | null>(null);
  const [policySubmitting, setPolicySubmitting] = useState(false);
  const [policyForm] = Form.useForm();

  // State cho Modal Quản lý Key Bản quyền (Kaspersky, Office, CAD...)
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [editingKey, setEditingKey] = useState<SoftwareLicenseKeyItem | null>(null);
  const [keySubmitting, setKeySubmitting] = useState(false);
  const [keyForm] = Form.useForm();

  // State cho Modal Gán Key vào Máy tính
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assigningKey, setAssigningKey] = useState<SoftwareLicenseKeyItem | null>(null);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // State cho Tab Bản quyền theo Máy người dùng & Windows
  const [machineSearchText, setMachineSearchText] = useState('');
  const [machineLicenseFilter, setMachineLicenseFilter] = useState<string>('ALL');
  const [quickAssignAsset, setQuickAssignAsset] = useState<any | null>(null);
  const [selectedKeyIdForAsset, setSelectedKeyIdForAsset] = useState<string | undefined>(undefined);
  const [quickAssignLoading, setQuickAssignLoading] = useState(false);

  // --- FETCH ALL DATA ---
  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [invRes, polRes, keyRes, assetsRes] = await Promise.all([
        softwareService.getInventory(),
        softwareService.getPolicies().catch(() => ({ data: { data: [] } })),
        softwareService.getLicenseKeys().catch(() => ({ data: { data: [] } })),
        axiosClient.get('/assets?limit=1000').catch(() => ({ data: { data: [] } })),
      ]);
      setData(invRes.data?.data || []);
      setPolicies(polRes.data?.data || []);
      setLicenseKeys(keyRes.data?.data || []);
      setAllAssets(assetsRes.data?.data || []);
    } catch (error) {
      message.error(
        tr(
          'Không thể tải dữ liệu phần mềm',
          'Failed to load software data',
          'ソフトウェアデータの読み込みに失敗しました'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchAssetsForAssign = async () => {
    if (allAssets.length > 0) return;
    try {
      const res = await axiosClient.get('/assets?limit=1000');
      setAllAssets(res.data?.data || []);
    } catch {
      // ignore
    }
  };

  const handleQuickAssignKeyToMachine = async () => {
    if (!quickAssignAsset || !selectedKeyIdForAsset) {
      message.warning(
        tr(
          'Vui lòng chọn Key bản quyền cần gán cho máy này!',
          'Please select a license key to assign to this device!',
          'この端末に割り当てるライセンスキーを選択してください！'
        )
      );
      return;
    }
    setQuickAssignLoading(true);
    try {
      await softwareService.assignLicenseKey(selectedKeyIdForAsset, [quickAssignAsset.id]);
      message.success(
        tr(
          `Đã gán Key bản quyền cho máy ${quickAssignAsset.name}!`,
          `Assigned license key to ${quickAssignAsset.name}!`,
          `端末 ${quickAssignAsset.name} にライセンスキーを割り当てました！`
        )
      );
      setQuickAssignAsset(null);
      setSelectedKeyIdForAsset(undefined);
      fetchAllData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message ||
          tr(
            'Lỗi khi gán Key cho máy',
            'Error assigning license key to device',
            '端末へのキー割り当てエラー'
          )
      );
    } finally {
      setQuickAssignLoading(false);
    }
  };

  const handleUnassignKeyFromMachine = async (keyId: string, assetId: string) => {
    try {
      await softwareService.unassignLicenseKey(keyId, assetId);
      message.success(
        tr(
          'Đã thu hồi Key khỏi máy tính!',
          'Revoked license key from device!',
          '端末からライセンスキーを回収しました！'
        )
      );
      fetchAllData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message ||
          tr(
            'Lỗi khi thu hồi Key',
            'Error revoking license key',
            'ライセンスキーの回収エラー'
          )
      );
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // --- HANDLE CLEANUP / NORMALIZE DB ---
  const handleCleanup = async () => {
    setCleaning(true);
    try {
      const res = await softwareService.cleanupInventory();
      message.success(
        res.data?.message ||
          tr(
            'Đã chuẩn hóa danh sách phần mềm!',
            'Software list normalized successfully!',
            'ソフトウェア一覧を正規化しました！'
          )
      );
      fetchAllData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message ||
          tr(
            'Lỗi khi chuẩn hóa dữ liệu',
            'Error normalizing data',
            'データの正規化エラー'
          )
      );
    } finally {
      setCleaning(false);
    }
  };

  // --- HANDLE POLICY MODAL ---
  const handleOpenPolicyModal = (
    initial?: Partial<SoftwarePolicyItem>,
    existingPolicy?: SoftwarePolicyItem | null
  ) => {
    if (existingPolicy) {
      setEditingPolicy(existingPolicy);
      policyForm.setFieldsValue({
        name: existingPolicy.name,
        matchKeyword: existingPolicy.matchKeyword,
        category: existingPolicy.category,
        totalSeats: existingPolicy.totalSeats,
        publisher: existingPolicy.publisher || '',
        note: existingPolicy.note || '',
      });
    } else {
      setEditingPolicy(null);
      policyForm.setFieldsValue({
        name: initial?.name || '',
        matchKeyword: initial?.matchKeyword || initial?.name || '',
        category: initial?.category || 'LICENSED',
        totalSeats: initial?.totalSeats ?? 10,
        publisher: initial?.publisher || '',
        note: initial?.note || '',
      });
    }
    setPolicyModalOpen(true);
  };

  const handleSavePolicy = async (values: any) => {
    setPolicySubmitting(true);
    try {
      if (editingPolicy?.id) {
        await softwareService.updatePolicy(editingPolicy.id, values);
        message.success(
          tr(
            'Đã cập nhật chính sách phần mềm!',
            'Software policy updated!',
            'ソフトウェアポリシーを更新しました！'
          )
        );
      } else {
        await softwareService.upsertPolicy(values);
        message.success(
          tr(
            'Đã lưu chính sách phần mềm!',
            'Software policy saved!',
            'ソフトウェアポリシーを保存しました！'
          )
        );
      }
      setPolicyModalOpen(false);
      fetchAllData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message ||
          tr('Lỗi khi lưu chính sách', 'Error saving policy', 'ポリシーの保存エラー')
      );
    } finally {
      setPolicySubmitting(false);
    }
  };

  const handleDeletePolicy = async (id: string) => {
    try {
      await softwareService.deletePolicy(id);
      message.success(
        tr(
          'Đã xóa chính sách phần mềm!',
          'Software policy deleted!',
          'ソフトウェアポリシーを削除しました！'
        )
      );
      fetchAllData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message ||
          tr('Lỗi khi xóa chính sách', 'Error deleting policy', 'ポリシーの削除エラー')
      );
    }
  };

  // --- HANDLE LICENSE KEY MODAL ---
  const handleOpenKeyModal = (
    keyRecord?: SoftwareLicenseKeyItem | null,
    prefillPolicyId?: string,
    prefillSoftwareName?: string
  ) => {
    fetchAssetsForAssign();
    if (keyRecord) {
      setEditingKey(keyRecord);
      keyForm.setFieldsValue({
        policyId: keyRecord.policyId,
        licenseKey: keyRecord.licenseKey,
        keyType: keyRecord.keyType,
        maxSeats: keyRecord.maxSeats,
        expiredAt: keyRecord.expiredAt ? dayjs(keyRecord.expiredAt) : null,
        supplier: keyRecord.supplier || '',
        invoiceCode: keyRecord.invoiceCode || '',
        status: keyRecord.status,
        note: keyRecord.note || '',
        assetIds: keyRecord.assignments?.map((a) => a.assetId) || [],
      });
    } else {
      setEditingKey(null);
      keyForm.resetFields();
      keyForm.setFieldsValue({
        policyId: prefillPolicyId || undefined,
        softwareName: prefillSoftwareName || '',
        keyType: 'SUBSCRIPTION',
        maxSeats: 10,
        status: 'ACTIVE',
        assetIds: [],
      });
    }
    setKeyModalOpen(true);
  };

  const handleSaveKey = async (values: any) => {
    setKeySubmitting(true);
    try {
      const payload = {
        ...values,
        expiredAt: values.expiredAt ? values.expiredAt.toISOString() : null,
      };
      if (editingKey) {
        await softwareService.updateLicenseKey(editingKey.id, payload);
        message.success(
          tr(
            'Đã cập nhật Key bản quyền!',
            'License key updated!',
            'ライセンスキーを更新しました！'
          )
        );
      } else {
        await softwareService.createLicenseKey(payload);
        message.success(
          tr(
            'Đã thêm Key bản quyền mới!',
            'New license key added!',
            '新しいライセンスキーを追加しました！'
          )
        );
      }
      setKeyModalOpen(false);
      fetchAllData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message ||
          tr(
            'Lỗi khi lưu Key bản quyền',
            'Error saving license key',
            'ライセンスキーの保存エラー'
          )
      );
    } finally {
      setKeySubmitting(false);
    }
  };

  const handleDeleteKey = async (id: string) => {
    try {
      await softwareService.deleteLicenseKey(id);
      message.success(
        tr(
          'Đã xóa Key bản quyền!',
          'License key deleted!',
          'ライセンスキーを削除しました！'
        )
      );
      fetchAllData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message ||
          tr('Lỗi khi xóa Key', 'Error deleting license key', 'ライセンスキーの削除エラー')
      );
    }
  };

  // --- HANDLE ASSIGN KEY TO ASSETS MODAL ---
  const handleOpenAssignModal = (keyRecord: SoftwareLicenseKeyItem) => {
    fetchAssetsForAssign();
    setAssigningKey(keyRecord);
    setSelectedAssetIds(keyRecord.assignments?.map((a) => a.assetId) || []);
    setAssignModalOpen(true);
  };

  const handleSaveAssignAssets = async () => {
    if (!assigningKey) return;
    if (selectedAssetIds.length > assigningKey.maxSeats) {
      message.error(
        tr(
          `Key này chỉ cho phép kích hoạt tối đa ${assigningKey.maxSeats} máy (Đang chọn ${selectedAssetIds.length} máy)!`,
          `This key allows up to ${assigningKey.maxSeats} devices (Currently selected: ${selectedAssetIds.length})!`,
          `このキーの最大ライセンス数は ${assigningKey.maxSeats} 台です（現在 ${selectedAssetIds.length} 台選択中）！`
        )
      );
      return;
    }
    setAssignSubmitting(true);
    try {
      await softwareService.updateLicenseKey(assigningKey.id, {
        assetIds: selectedAssetIds,
      });
      message.success(
        tr(
          'Đã cập nhật danh sách máy gán Key bản quyền!',
          'Updated assigned devices for license key!',
          'ライセンスキーの割当端末一覧を更新しました！'
        )
      );
      setAssignModalOpen(false);
      fetchAllData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message ||
          tr('Lỗi khi gán máy', 'Error assigning devices', '端末の割り当てエラー')
      );
    } finally {
      setAssignSubmitting(false);
    }
  };

  // --- HANDLE EXPORT FULL EXCEL REPORT (3 SHEETS) ---
  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Tổng hợp phần mềm & Đối chiếu Bản quyền / Blacklist
      const summaryRows = filteredData.map((item, idx) => {
        const pol = item.policy;
        let categoryLabel = tr(
          'Thông thường / Miễn phí',
          'Standard / Free',
          '標準 / 無料'
        );
        let complianceStatus = tr('Hợp lệ', 'Compliant', '適合');
        if (pol?.category === 'BLACKLIST') {
          categoryLabel = tr(
            'PHẦN MỀM CẤM (BLACKLIST)',
            'PROHIBITED SOFTWARE (BLACKLIST)',
            '禁止ソフト（ブラックリスト）'
          );
          complianceStatus =
            item.installCount > 0
              ? tr('VI PHẠM CHÍNH SÁCH', 'POLICY VIOLATION', 'ポリシー違反')
              : tr('An toàn', 'Safe', '安全');
        } else if (pol?.category === 'LICENSED') {
          categoryLabel = tr(
            'Có Bản quyền (Licensed)',
            'Licensed',
            '有料ライセンス'
          );
          complianceStatus =
            pol.totalSeats > 0 && item.installCount > pol.totalSeats
              ? tr(
                  `Vượt quá ${item.installCount - pol.totalSeats} bản quyền`,
                  `Exceeded by ${item.installCount - pol.totalSeats} license(s)`,
                  `ライセンス ${item.installCount - pol.totalSeats} 件超過`
                )
              : tr('Đủ bản quyền', 'Sufficient licenses', 'ライセンス充足');
        }

        return {
          [tr('STT', 'No.', 'No.')]: idx + 1,
          [tr('Tên Phần Mềm', 'Software Name', 'ソフトウェア名')]: item.name,
          [tr('Nhà Phát Hành', 'Publisher', '発行元')]:
            item.publisher !== 'Unknown'
              ? item.publisher
              : tr('Không rõ', 'Unknown', '不明'),
          [tr('Phân Loại', 'Category', '分類')]: categoryLabel,
          [tr('Số License Đã Mua', 'Purchased Licenses', '購入ライセンス数')]:
            pol?.category === 'LICENSED' ? pol.totalSeats : '-',
          [tr('Số Máy Thực Tế Đang Cài', 'Installed Devices', '実導入台数')]:
            item.installCount,
          [tr('Trạng Thái Tuân Thủ', 'Compliance Status', '準拠ステータス')]:
            complianceStatus,
          [tr('Ghi Chú Chính Sách', 'Policy Note', 'ポリシー備考')]:
            pol?.note || '',
        };
      });

      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      wsSummary['!cols'] = [
        { wch: 6 },
        { wch: 38 },
        { wch: 26 },
        { wch: 26 },
        { wch: 18 },
        { wch: 22 },
        { wch: 26 },
        { wch: 32 },
      ];
      XLSX.utils.book_append_sheet(
        wb,
        wsSummary,
        tr('Tong_Hop_Ban_Quyen', 'License_Summary', 'ライセンス集計')
      );

      // Sheet 2: Danh sách Key Bản quyền (Kaspersky, Office, AutoCAD...)
      if (licenseKeys.length > 0) {
        const keyRows = licenseKeys.map((k, idx) => ({
          [tr('STT', 'No.', 'No.')]: idx + 1,
          [tr('Phần Mềm', 'Software', 'ソフトウェア')]: k.policy?.name || '',
          [tr('Mã Key Bản Quyền', 'License Key', 'ライセンスキー')]: k.licenseKey,
          [tr('Loại Key', 'Key Type', 'キー種別')]: k.keyType,
          [tr('Số Máy Tối Đa (Seats)', 'Max Seats', '最大端末数（Seats）')]:
            k.maxSeats,
          [tr('Đã Cấp Phát', 'Assigned', '割当済')]: k.assignedCount,
          [tr('Còn Trống', 'Available', '空き')]: k.remainingSeats,
          [tr('Ngày Hết Hạn', 'Expiration Date', '有効期限')]: k.expiredAt
            ? new Date(k.expiredAt).toLocaleDateString(dateLocale)
            : tr('Vĩnh viễn', 'Perpetual', '永続'),
          [tr('Trạng Thái', 'Status', 'ステータス')]:
            k.computedStatus === 'EXPIRED'
              ? tr('Đã hết hạn', 'Expired', '期限切れ')
              : k.computedStatus === 'EXPIRING_SOON'
              ? tr(
                  `Sắp hết hạn (còn ${k.daysUntilExpiry} ngày)`,
                  `Expiring soon (${k.daysUntilExpiry}d left)`,
                  `期限間近（残り${k.daysUntilExpiry}日）`
                )
              : tr('Đang hoạt động', 'Active', '有効'),
          [tr('Nhà Cung Cấp', 'Vendor', '仕入先')]: k.supplier || '',
          [tr('Số Hợp Đồng / Hóa Đơn', 'Contract / Invoice No.', '契約・請求書番号')]:
            k.invoiceCode || '',
          [tr('Danh Sách Máy Đã Gán', 'Assigned Devices', '割当済端末一覧')]:
            k.assignments?.map((a) => a.asset?.name).join(', ') || '',
          [tr('Ghi Chú', 'Note', '備考')]: k.note || '',
        }));
        const wsKeys = XLSX.utils.json_to_sheet(keyRows);
        wsKeys['!cols'] = [
          { wch: 6 },
          { wch: 30 },
          { wch: 32 },
          { wch: 15 },
          { wch: 18 },
          { wch: 14 },
          { wch: 14 },
          { wch: 16 },
          { wch: 24 },
          { wch: 22 },
          { wch: 20 },
          { wch: 35 },
          { wch: 25 },
        ];
        XLSX.utils.book_append_sheet(
          wb,
          wsKeys,
          tr('Danh_Sach_Key_Ban_Quyen', 'License_Keys', 'ライセンスキー一覧')
        );
      }

      // Sheet 3: Chi tiết cài đặt theo từng máy
      const resAll = await softwareService.exportAll();
      const allInstallations = resAll.data?.data || [];
      const lowerSearch = searchText.trim().toLowerCase();

      const filteredInstallations = lowerSearch
        ? allInstallations.filter(
            (inst: any) =>
              inst.name?.toLowerCase().includes(lowerSearch) ||
              inst.publisher?.toLowerCase().includes(lowerSearch)
          )
        : allInstallations;

      if (filteredInstallations.length > 0) {
        const detailRows = filteredInstallations.map((inst: any, idx: number) => {
          const asset = inst.asset || {};
          const assignedUsers =
            asset.users?.map((u: any) => u.fullName).join(' & ') ||
            tr('Chưa cấp phát', 'Unassigned', '未配布');
          return {
            [tr('STT', 'No.', 'No.')]: idx + 1,
            [tr('Tên Phần Mềm', 'Software Name', 'ソフトウェア名')]: inst.name || '',
            [tr('Phiên Bản (Version)', 'Version', 'バージョン')]: inst.version || '',
            [tr('Nhà Phát Hành', 'Publisher', '発行元')]: inst.publisher || '',
            [tr('Tên Máy (Hostname)', 'Hostname', 'ホスト名')]: asset.name || '',
            [tr('Loại Thiết Bị', 'Device Type', '機器種別')]: asset.type?.name || '',
            [tr('Hãng / Model', 'Brand / Model', 'メーカー・型番')]:
              `${asset.manufacturer || ''} ${asset.modelName || ''}`.trim(),
            [tr('Serial Number', 'Serial Number', 'シリアル番号')]:
              asset.serialNumber || '',
            [tr('IP Address', 'IP Address', 'IPアドレス')]: asset.ipAddress || '',
            [tr('User Domain', 'Domain User', 'ドメインユーザー')]:
              asset.domainUser || '',
            [tr('Người Sử Dụng', 'Assigned User', '利用者')]: assignedUsers,
            [tr('Phòng Ban', 'Department', '部署')]:
              asset.department?.name || tr('Chưa gán', 'Unassigned', '未割当'),
            [tr('Nhà Máy', 'Factory', '工場')]:
              asset.factory?.name || tr('Chưa gán', 'Unassigned', '未割当'),
          };
        });

        const wsDetail = XLSX.utils.json_to_sheet(detailRows);
        wsDetail['!cols'] = [
          { wch: 6 },
          { wch: 36 },
          { wch: 18 },
          { wch: 25 },
          { wch: 20 },
          { wch: 16 },
          { wch: 24 },
          { wch: 18 },
          { wch: 15 },
          { wch: 20 },
          { wch: 24 },
          { wch: 20 },
          { wch: 16 },
        ];
        XLSX.utils.book_append_sheet(
          wb,
          wsDetail,
          tr('Chi_Tiet_Theo_May', 'Device_Installations', '端末別導入詳細')
        );
      }

      const dateStr = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(
        wb,
        `${tr(
          'BaoCao_PhanMem_BanQuyen',
          'Software_License_Report',
          'ソフトウェアライセンス報告書'
        )}_${dateStr}.xlsx`
      );
      message.success(
        tr(
          'Đã xuất báo cáo Excel (3 Sheet) thành công!',
          'Exported Excel report (3 sheets) successfully!',
          'Excelレポート（3シート）を出力しました！'
        )
      );
    } catch (error) {
      console.error(error);
      message.error(
        tr(
          'Lỗi khi xuất báo cáo Excel',
          'Error exporting Excel report',
          'Excelレポートの出力エラー'
        )
      );
    } finally {
      setExporting(false);
    }
  };

  // --- HANDLE EXPORT SINGLE SOFTWARE DETAIL IN DRAWER ---
  const handleExportDetailExcel = () => {
    if (!detailData || detailData.length === 0) {
      message.warning(
        tr('Không có dữ liệu để xuất', 'No data to export', '出力するデータがありません')
      );
      return;
    }

    const rows = detailData.map((item, idx) => {
      const asset = item.asset;
      const assignedUsers =
        asset?.users?.map((u) => u.fullName).join(' & ') ||
        tr('Chưa cấp phát', 'Unassigned', '未配布');
      return {
        [tr('STT', 'No.', 'No.')]: idx + 1,
        [tr('Tên Phần Mềm', 'Software Name', 'ソフトウェア名')]: selectedSoftware,
        [tr('Phiên Bản', 'Version', 'バージョン')]: item.version || '-',
        [tr('Tên Máy (Hostname)', 'Hostname', 'ホスト名')]: asset?.name || '-',
        [tr('Hãng / Model', 'Brand / Model', 'メーカー・型番')]:
          `${asset?.manufacturer || ''} ${asset?.modelName || ''}`.trim() || '-',
        [tr('IP Address', 'IP Address', 'IPアドレス')]: asset?.ipAddress || '-',
        [tr('User Domain', 'Domain User', 'ドメインユーザー')]:
          asset?.domainUser || '-',
        [tr('Người Sử Dụng', 'Assigned User', '利用者')]: assignedUsers,
        [tr('Phòng Ban', 'Department', '部署')]: asset?.department?.name || '-',
        [tr('Nhà Máy', 'Factory', '工場')]: asset?.factory?.name || '-',
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 32 },
      { wch: 18 },
      { wch: 20 },
      { wch: 24 },
      { wch: 15 },
      { wch: 20 },
      { wch: 24 },
      { wch: 20 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      ws,
      tr('Danh_Sach_May', 'Device_List', '端末一覧')
    );
    const safeName = selectedSoftware.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
    XLSX.writeFile(
      wb,
      `${tr('DS_May_Cai', 'Installed_Devices', '導入端末一覧')}_${safeName}.xlsx`
    );
    message.success(
      tr('Đã xuất file Excel!', 'Excel file exported!', 'Excelファイルを出力しました！')
    );
  };

  // --- HANDLE VIEW DETAILS ---
  const handleViewDetail = async (name: string) => {
    setSelectedSoftware(name);
    setDrawerOpen(true);
    setDetailLoading(true);
    try {
      const res = await softwareService.getInstallations(name);
      setDetailData(res.data.data || []);
    } catch (error) {
      message.error(
        tr('Lỗi khi tải chi tiết', 'Error loading details', '詳細データの読み込みエラー')
      );
    } finally {
      setDetailLoading(false);
    }
  };

  // --- STATS & FILTERING ---
  const blacklistInstalledItems = data.filter(
    (item) => item.policy?.category === 'BLACKLIST' && item.installCount > 0
  );
  const overLicensedItems = data.filter(
    (item) =>
      item.policy?.category === 'LICENSED' &&
      item.policy.totalSeats > 0 &&
      item.installCount > item.policy.totalSeats
  );
  const expiringOrExpiredKeys = licenseKeys.filter(
    (k) => k.computedStatus === 'EXPIRED' || k.computedStatus === 'EXPIRING_SOON'
  );

  const filteredData = data.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchText.toLowerCase()) ||
      item.publisher.toLowerCase().includes(searchText.toLowerCase());

    if (!matchesSearch) return false;

    if (categoryFilter === 'LICENSED') {
      return item.policy?.category === 'LICENSED';
    }
    if (categoryFilter === 'OVER_LICENSED') {
      return (
        item.policy?.category === 'LICENSED' &&
        (item.policy?.totalSeats || 0) > 0 &&
        item.installCount > (item.policy?.totalSeats || 0)
      );
    }
    if (categoryFilter === 'BLACKLIST') {
      return item.policy?.category === 'BLACKLIST';
    }
    return true;
  });

  const filteredKeys = licenseKeys.filter((k) => {
    if (!keySearchText.trim()) return true;
    const q = keySearchText.toLowerCase();
    return (
      k.policy?.name?.toLowerCase().includes(q) ||
      k.licenseKey?.toLowerCase().includes(q) ||
      k.supplier?.toLowerCase().includes(q) ||
      k.invoiceCode?.toLowerCase().includes(q) ||
      k.assignments?.some((a) => a.asset?.name?.toLowerCase().includes(q))
    );
  });

  // --- COLUMNS TAB 1: KIỂM KÊ & ĐỐI CHIẾU BẢN QUYỀN ---
  const inventoryColumns: ColumnsType<SoftwareSummary> = [
    {
      title: tr('Tên Phần mềm', 'Software Name', 'ソフトウェア名'),
      dataIndex: 'name',
      key: 'name',
      sorter: (a, b) => a.name.localeCompare(b.name),
      render: (text, record) => (
        <div className="flex flex-col">
          <span
            className={`font-semibold cursor-pointer hover:underline ${
              record.policy?.category === 'BLACKLIST'
                ? 'text-red-600'
                : 'text-blue-700'
            }`}
            onClick={() => handleViewDetail(record.name)}
          >
            {text}
          </span>
          <span className="text-xs text-gray-400 md:hidden">
            {record.publisher !== 'Unknown'
              ? record.publisher
              : tr('Không rõ NSX', 'Unknown publisher', '発行元不明')}
          </span>
        </div>
      ),
    },
    {
      title: tr('Nhà phát hành', 'Publisher', '発行元'),
      dataIndex: 'publisher',
      key: 'publisher',
      responsive: ['md'],
      render: (t) =>
        t !== 'Unknown' ? (
          t
        ) : (
          <span className="text-gray-400 italic">
            {tr('Không rõ', 'Unknown', '不明')}
          </span>
        ),
    },
    {
      title: tr('Phân loại & Bản quyền', 'Category & Licensing', '分類・ライセンス'),
      key: 'policy',
      width: 260,
      render: (_, record) => {
        const pol = record.policy;
        if (!pol) {
          return (
            <Tag className="m-0 text-gray-500">
              {tr('Thông thường / Miễn phí', 'Standard / Free', '標準 / 無料')}
            </Tag>
          );
        }

        if (pol.category === 'BLACKLIST') {
          return (
            <Space direction="vertical" size={2}>
              <Tag color="red" icon={<StopOutlined />} className="m-0 font-semibold">
                {tr(
                  'PHẦN MỀM CẤM (BLACKLIST)',
                  'PROHIBITED (BLACKLIST)',
                  '禁止ソフト（ブラックリスト）'
                )}
              </Tag>
              {pol.note && <span className="text-[11px] text-red-500">{pol.note}</span>}
            </Space>
          );
        }

        if (pol.category === 'LICENSED') {
          const seats = pol.totalSeats || 0;
          if (seats === 0) {
            return (
              <div className="flex flex-wrap items-center justify-between gap-1 pr-2">
                <Tag color="geekblue" icon={<SafetyCertificateOutlined />} className="m-0">
                  {tr(
                    'Cần Bản quyền (Chưa nhập Key)',
                    'License Required (No Key)',
                    '要ライセンス（キー未登録）'
                  )}
                </Tag>
                <Button
                  size="small"
                  type="link"
                  className="p-0 h-auto text-xs font-medium"
                  onClick={() => handleOpenKeyModal(null, pol.id || undefined, record.name)}
                >
                  {tr('+ Nhập Key', '+ Add Key', '+ キー登録')}
                </Button>
              </div>
            );
          }

          const isOver = record.installCount > seats;
          const percent = Math.min(100, Math.round((record.installCount / seats) * 100));

          return (
            <div className="w-full pr-2">
              <div className="flex items-center justify-between text-xs mb-1">
                <Tag
                  color={isOver ? 'error' : 'success'}
                  icon={isOver ? <WarningOutlined /> : <SafetyCertificateOutlined />}
                  className="m-0"
                >
                  {isOver
                    ? tr(
                        `Vượt ${record.installCount - seats} máy`,
                        `Over by ${record.installCount - seats}`,
                        `${record.installCount - seats}台超過`
                      )
                    : tr('Đủ Bản quyền', 'Compliant', 'ライセンス充足')}
                </Tag>
                <span className="font-mono font-semibold text-slate-700">
                  {record.installCount} / {seats}{' '}
                  {tr('License', 'Licenses', 'ライセンス')}
                </span>
              </div>
              <Progress
                percent={percent}
                size="small"
                status={isOver ? 'exception' : 'normal'}
                showInfo={false}
              />
            </div>
          );
        }

        return (
          <Tag color="green">
            {tr('Miễn phí (Free)', 'Freeware', '無料（Free）')}
          </Tag>
        );
      },
    },
    {
      title: tr('Số máy cài', 'Installs', '導入台数'),
      dataIndex: 'installCount',
      key: 'installCount',
      width: 120,
      align: 'center',
      sorter: (a, b) => a.installCount - b.installCount,
      render: (count, record) => (
        <Tag
          color={
            record.policy?.category === 'BLACKLIST'
              ? 'red'
              : count > 5
              ? 'volcano'
              : 'blue'
          }
          className="text-sm px-3 py-0.5 rounded-full m-0 cursor-pointer"
          onClick={() => handleViewDetail(record.name)}
        >
          {tr(`${count} máy`, `${count} devices`, `${count}台`)}
        </Tag>
      ),
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      key: 'action',
      width: 150,
      align: 'center',
      render: (_, record) => {
        const existingPol = policies.find(
          (p) => p.id === record.policy?.id || p.name === record.name
        );
        return (
          <Space size={4}>
            <Tooltip
              title={tr(
                'Xem danh sách máy đang cài',
                'View installed devices',
                '導入済端末一覧を表示'
              )}
            >
              <Button
                type="text"
                size="small"
                icon={<EyeOutlined className="text-blue-600" />}
                onClick={() => handleViewDetail(record.name)}
              />
            </Tooltip>
            <Tooltip
              title={tr(
                'Thiết lập Bản quyền / Đánh dấu Phần mềm cấm',
                'Configure license policy / mark prohibited',
                'ライセンス設定・禁止ソフト指定'
              )}
            >
              <Button
                type="text"
                size="small"
                icon={<SettingOutlined className="text-indigo-600" />}
                onClick={() =>
                  handleOpenPolicyModal(
                    {
                      name: record.name,
                      matchKeyword: record.name,
                      publisher:
                        record.publisher !== 'Unknown' ? record.publisher : '',
                      category: 'LICENSED',
                      totalSeats: record.installCount,
                    },
                    existingPol || null
                  )
                }
              />
            </Tooltip>
            <Tooltip
              title={tr(
                'Thêm Key bản quyền cho phần mềm này',
                'Add license key for this software',
                'このソフトウェアのライセンスキーを追加'
              )}
            >
              <Button
                type="text"
                size="small"
                icon={<KeyOutlined className="text-amber-600" />}
                onClick={() =>
                  handleOpenKeyModal(null, existingPol?.id, record.name)
                }
              />
            </Tooltip>
          </Space>
        );
      },
    },
  ];

  // --- COLUMNS TAB 2: QUẢN LÝ KEY BẢN QUYỀN (KASPERSKY, OFFICE, AUTOCAD...) ---
  const keyColumns: ColumnsType<SoftwareLicenseKeyItem> = [
    {
      title: tr('Phần mềm & Loại Key', 'Software & Key Type', 'ソフトウェア・キー種別'),
      key: 'software',
      render: (_, record) => (
        <div className="flex flex-col">
          <span className="font-bold text-slate-800">{record.policy?.name}</span>
          <div className="flex items-center gap-1 mt-1">
            <Tag color="geekblue" className="m-0 text-[11px]">
              {record.keyType}
            </Tag>
            {record.supplier && (
              <span className="text-xs text-gray-500">
                {tr('NCC', 'Vendor', '仕入先')}: {record.supplier}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      title: tr('Mã Key Bản quyền', 'License Key', 'ライセンスキー'),
      dataIndex: 'licenseKey',
      key: 'licenseKey',
      render: (keyStr, record) => (
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <code className="bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-xs font-mono text-indigo-700 select-all">
              {keyStr}
            </code>
            <Tooltip title={tr('Sao chép Key', 'Copy key', 'キーをコピー')}>
              <Button
                type="text"
                size="small"
                icon={<CopyOutlined />}
                onClick={() => {
                  navigator.clipboard.writeText(keyStr);
                  message.success(
                    tr(
                      'Đã sao chép mã Key!',
                      'License key copied!',
                      'ライセンスキーをコピーしました！'
                    )
                  );
                }}
              />
            </Tooltip>
          </div>
          {record.invoiceCode && (
            <span className="text-[11px] text-gray-400 mt-0.5">
              {tr('HĐ/Invoice', 'Contract/Invoice', '契約・請求番号')}: {record.invoiceCode}
            </span>
          )}
        </div>
      ),
    },
    {
      title: tr(
        'Số lượng Máy cấp phát (Seats)',
        'Allocated Devices (Seats)',
        '割当端末数（Seats）'
      ),
      key: 'seats',
      width: 240,
      render: (_, record) => {
        const percent =
          record.maxSeats > 0
            ? Math.min(100, Math.round((record.assignedCount / record.maxSeats) * 100))
            : 0;
        return (
          <div className="pr-2">
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-slate-700">
                {tr('Đã gán', 'Assigned', '割当済')}: <b>{record.assignedCount}</b> /{' '}
                {tr(`${record.maxSeats} máy`, `${record.maxSeats} seats`, `${record.maxSeats}台`)}
              </span>
              <span className="text-emerald-600 font-medium">
                {tr('Trống', 'Available', '空き')}: {record.remainingSeats}
              </span>
            </div>
            <Progress
              percent={percent}
              size="small"
              status={record.assignedCount >= record.maxSeats ? 'active' : 'normal'}
              showInfo={false}
            />
            {record.assignments?.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {record.assignments.slice(0, 3).map((a) => (
                  <Tag key={a.id} color="blue" className="m-0 text-[10px]">
                    {a.asset?.name}
                  </Tag>
                ))}
                {record.assignments.length > 3 && (
                  <Tag className="m-0 text-[10px]">
                    {tr(
                      `+${record.assignments.length - 3} máy`,
                      `+${record.assignments.length - 3} more`,
                      `他${record.assignments.length - 3}台`
                    )}
                  </Tag>
                )}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: tr('Thời hạn Bản quyền', 'License Validity', 'ライセンス有効期限'),
      key: 'expiredAt',
      width: 170,
      render: (_, record) => {
        if (!record.expiredAt) {
          return (
            <Tag color="green">
              {tr('Vĩnh viễn (Perpetual)', 'Perpetual', '永続（Perpetual）')}
            </Tag>
          );
        }
        const dateFormatted = new Date(record.expiredAt).toLocaleDateString(dateLocale);
        if (record.computedStatus === 'EXPIRED') {
          return (
            <div className="flex flex-col">
              <Tag color="error" className="m-0 w-fit">
                {tr('Đã hết hạn', 'Expired', '期限切れ')}
              </Tag>
              <span className="text-xs text-red-500 mt-0.5">{dateFormatted}</span>
            </div>
          );
        }
        if (record.computedStatus === 'EXPIRING_SOON') {
          return (
            <div className="flex flex-col">
              <Tag color="warning" className="m-0 w-fit">
                {tr(
                  `Còn ${record.daysUntilExpiry} ngày`,
                  `${record.daysUntilExpiry} days left`,
                  `残り${record.daysUntilExpiry}日`
                )}
              </Tag>
              <span className="text-xs text-amber-600 mt-0.5">{dateFormatted}</span>
            </div>
          );
        }
        return (
          <div className="flex flex-col">
            <Tag color="success" className="m-0 w-fit">
              {tr(
                `Còn ${record.daysUntilExpiry} ngày`,
                `${record.daysUntilExpiry} days left`,
                `残り${record.daysUntilExpiry}日`
              )}
            </Tag>
            <span className="text-xs text-gray-500 mt-0.5">{dateFormatted}</span>
          </div>
        );
      },
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      key: 'action',
      width: 140,
      align: 'center',
      render: (_, record) => (
        <Space size={4}>
          <Tooltip
            title={tr(
              'Gán / Thu hồi Key trên máy tính',
              'Assign / revoke key on devices',
              '端末へのキー割当・回収'
            )}
          >
            <Button
              type="primary"
              ghost
              size="small"
              icon={<DesktopOutlined />}
              onClick={() => handleOpenAssignModal(record)}
            />
          </Tooltip>
          <Tooltip title={tr('Chỉnh sửa Key', 'Edit key', 'キーを編集')}>
            <Button
              type="text"
              size="small"
              icon={<EditOutlined className="text-blue-600" />}
              onClick={() => handleOpenKeyModal(record)}
            />
          </Tooltip>
          <Popconfirm
            title={tr(
              'Xóa Key bản quyền này?',
              'Delete this license key?',
              'このライセンスキーを削除しますか？'
            )}
            onConfirm={() => handleDeleteKey(record.id)}
            okText={tr('Xóa', 'Delete', '削除')}
            cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
          >
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // --- COLUMNS TAB 3: DANH MỤC CHÍNH SÁCH (SOFTWARE POLICIES) ---
  const policyColumns: ColumnsType<SoftwarePolicyItem> = [
    {
      title: tr(
        'Tên Chính sách / Phần mềm',
        'Policy / Software Name',
        'ポリシー・ソフトウェア名'
      ),
      dataIndex: 'name',
      key: 'name',
      render: (text, record) => (
        <div className="flex flex-col">
          <span className="font-bold text-slate-800">{text}</span>
          <span className="text-xs text-gray-400 font-mono">
            {tr('Từ khóa khớp', 'Match keyword', '一致キーワード')}: {record.matchKeyword}
          </span>
        </div>
      ),
    },
    {
      title: tr('Phân loại', 'Category', '分類'),
      dataIndex: 'category',
      key: 'category',
      width: 170,
      render: (cat) => {
        if (cat === 'BLACKLIST') {
          return (
            <Tag color="red" icon={<StopOutlined />}>
              {tr(
                'Phần mềm cấm (Blacklist)',
                'Prohibited (Blacklist)',
                '禁止ソフト（ブラックリスト）'
              )}
            </Tag>
          );
        }
        if (cat === 'LICENSED') {
          return (
            <Tag color="blue" icon={<SafetyCertificateOutlined />}>
              {tr('Bản quyền (Licensed)', 'Licensed', '有料ライセンス')}
            </Tag>
          );
        }
        return (
          <Tag color="green">
            {tr('Miễn phí (Free)', 'Freeware', '無料（Free）')}
          </Tag>
        );
      },
    },
    {
      title: tr(
        'Đối chiếu License & Máy thực tế',
        'License vs. Actual Installs',
        'ライセンス・実導入台数照合'
      ),
      key: 'compliance',
      render: (_, record) => {
        const isWindowsOsPolicy = /Windows/i.test(record.matchKeyword || record.name);
        const windowsMachinesCount = allAssets.filter((a) =>
          /Windows/i.test(a.osName || '')
        ).length;
        const installed = isWindowsOsPolicy
          ? windowsMachinesCount || record.installedCount || 0
          : record.installedCount || 0;
        const seats = record.effectiveSeats || record.totalSeats || 0;
        if (record.category === 'BLACKLIST') {
          return installed > 0 ? (
            <Tag color="error" icon={<WarningOutlined />}>
              {tr(
                `Phát hiện ${installed} máy đang cài!`,
                `Detected on ${installed} device(s)!`,
                `${installed}台への導入を検出！`
              )}
            </Tag>
          ) : (
            <Tag color="success" icon={<CheckCircleOutlined />}>
              {tr('0 máy vi phạm', '0 violations', '違反なし（0台）')}
            </Tag>
          );
        }
        if (record.category === 'LICENSED') {
          if (seats === 0) {
            return (
              <Space wrap>
                <Tag color="default">
                  {tr(
                    `Đang cài: ${installed} máy`,
                    `Installed: ${installed} devices`,
                    `導入済: ${installed}台`
                  )}
                </Tag>
                <Tag color="geekblue">
                  {tr(
                    'Chưa nhập Key bản quyền',
                    'No license key added',
                    'ライセンスキー未登録'
                  )}
                </Tag>
              </Space>
            );
          }
          const isOver = installed > seats;
          return (
            <Space wrap>
              <Tag color={isOver ? 'error' : 'processing'}>
                {tr(
                  `Đang cài: ${installed} / ${seats} License đã mua`,
                  `Installed: ${installed} / ${seats} purchased`,
                  `導入済: ${installed} / 購入済 ${seats} ライセンス`
                )}
              </Tag>
              {record.keyCount ? (
                <Tag color="gold">
                  {tr(
                    `${record.keyCount} Key (Đã gán: ${record.assignedSeats || 0} máy)`,
                    `${record.keyCount} Key(s) (Assigned: ${record.assignedSeats || 0})`,
                    `${record.keyCount}キー（割当済: ${record.assignedSeats || 0}台）`
                  )}
                </Tag>
              ) : null}
            </Space>
          );
        }
        return (
          <span>
            {tr(
              `Đang cài trên ${installed} máy`,
              `Installed on ${installed} device(s)`,
              `${installed}台に導入済`
            )}
          </span>
        );
      },
    },
    {
      title: tr('Ghi chú', 'Note', '備考'),
      dataIndex: 'note',
      key: 'note',
      responsive: ['md'],
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      key: 'action',
      width: 140,
      align: 'center',
      render: (_, record) => (
        <Space size={4}>
          {record.category === 'LICENSED' && (
            <Tooltip
              title={tr(
                'Thêm Key cho phần mềm này',
                'Add key for this software',
                'このソフトウェアにキーを追加'
              )}
            >
              <Button
                type="text"
                size="small"
                icon={<KeyOutlined className="text-amber-600" />}
                onClick={() => handleOpenKeyModal(null, record.id, record.name)}
              />
            </Tooltip>
          )}
          <Button
            type="text"
            size="small"
            icon={<EditOutlined className="text-blue-600" />}
            onClick={() => handleOpenPolicyModal(undefined, record)}
          />
          <Popconfirm
            title={tr(
              'Xóa chính sách này?',
              'Delete this policy?',
              'このポリシーを削除しますか？'
            )}
            onConfirm={() => handleDeletePolicy(record.id)}
            okText={tr('Xóa', 'Delete', '削除')}
            cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
          >
            <Button type="text" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // --- COLUMNS DRAWER CHI TIẾT ---
  const detailColumns: ColumnsType<SoftwareDetail> = [
    {
      title: tr('Tên Máy', 'Device Name', '端末名'),
      key: 'asset',
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <span className="font-bold text-slate-800">
            <DesktopOutlined className="text-blue-600 mr-1" />
            {record.asset?.name}
          </span>
          {(record.asset?.manufacturer || record.asset?.modelName) && (
            <span className="text-xs text-gray-500">
              {record.asset?.manufacturer} {record.asset?.modelName}
            </span>
          )}
          {record.asset?.ipAddress && (
            <span className="text-[11px] text-gray-400 font-mono">
              IP: {record.asset.ipAddress}
            </span>
          )}
        </Space>
      ),
    },
    {
      title: tr('Người dùng & Vị trí', 'User & Location', '利用者・所属'),
      key: 'user',
      render: (_, record) => {
        const assignedUsers = record.asset?.users
          ?.map((u) => u.fullName)
          .join(', ');
        return (
          <Space direction="vertical" size={2}>
            <span className="text-blue-600 text-xs font-medium">
              <UserOutlined className="mr-1" />
              {assignedUsers || record.asset?.domainUser || '-'}
            </span>
            <div className="flex flex-wrap gap-1">
              {record.asset?.factory && (
                <Tag color="cyan" className="m-0 text-[10px]">
                  {record.asset.factory.name}
                </Tag>
              )}
              {record.asset?.department && (
                <Tag className="m-0 text-[10px]">
                  {record.asset.department.name}
                </Tag>
              )}
            </div>
          </Space>
        );
      },
    },
    {
      title: tr('Phiên bản', 'Version', 'バージョン'),
      dataIndex: 'version',
      key: 'version',
      width: 130,
      render: (t) =>
        t ? (
          <Tag color="geekblue" className="m-0 font-mono text-xs">
            {t}
          </Tag>
        ) : (
          <span className="text-gray-400">-</span>
        ),
    },
  ];

  // --- DANH SÁCH & COLUMNS TAB BẢN QUYỀN THEO MÁY NGƯỜI DÙNG & WINDOWS ---
  const filteredMachineAssets = allAssets.filter((asset) => {
    const q = machineSearchText.trim().toLowerCase();
    const matchesSearch =
      !q ||
      asset.name?.toLowerCase().includes(q) ||
      asset.ipAddress?.toLowerCase().includes(q) ||
      asset.osName?.toLowerCase().includes(q) ||
      asset.domainUser?.toLowerCase().includes(q) ||
      asset.department?.name?.toLowerCase().includes(q) ||
      asset.users?.some((u: any) => u.fullName?.toLowerCase().includes(q));

    if (!matchesSearch) return false;

    const osLic = asset.customSpecs?.osLicense;
    const assignedKeys: any[] = asset.licenseAssignments || [];
    const hasWinKeyAssigned = assignedKeys.some((la) =>
      /Windows/i.test(la.licenseKey?.policy?.name || la.licenseKey?.policy?.matchKeyword || '')
    );

    if (machineLicenseFilter === 'WINDOWS_LICENSED') {
      return osLic?.status === 'LICENSED' || hasWinKeyAssigned;
    }
    if (machineLicenseFilter === 'WINDOWS_UNLICENSED') {
      return (
        /Windows/i.test(asset.osName || '') &&
        osLic?.status !== 'LICENSED' &&
        !hasWinKeyAssigned
      );
    }
    if (machineLicenseFilter === 'HAS_ERP_KEY') {
      return assignedKeys.length > 0;
    }
    if (machineLicenseFilter === 'NO_ERP_KEY') {
      return assignedKeys.length === 0;
    }
    return true;
  });

  const machineLicenseColumns: ColumnsType<any> = [
    {
      title: tr('Máy tính & Người dùng', 'Device & User', '端末・利用者'),
      key: 'machine',
      width: 240,
      render: (_, record) => {
        const assignedUsers = record.users?.map((u: any) => u.fullName).join(', ');
        return (
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <DesktopOutlined className="text-blue-600" />
              <span className="font-bold text-slate-800 font-mono">{record.name}</span>
              {record.type?.name && (
                <Tag className="m-0 text-[10px]">{record.type.name}</Tag>
              )}
            </div>
            <span className="text-xs text-blue-600 font-medium mt-0.5">
              <UserOutlined className="mr-1" />
              {assignedUsers ||
                record.domainUser ||
                tr('Chưa gán người dùng', 'Unassigned user', '利用者未割当')}
            </span>
            <div className="flex flex-wrap gap-1 mt-1 text-[11px] text-gray-500">
              {record.department?.name && (
                <Tag color="cyan" className="m-0 text-[10px]">
                  {record.department.name}
                </Tag>
              )}
              {record.ipAddress && <span className="font-mono">IP: {record.ipAddress}</span>}
              {(() => {
                const rawH = record.customSpecs?.hardwareHealth;
                const ramNum = parseInt(String(record.customSpecs?.ram || '0'), 10) || 0;
                const status = rawH?.overallStatus || (record.status === 'BROKEN' ? 'CRITICAL' : ramNum > 0 && ramNum <= 4 ? 'WARNING' : 'GOOD');
                return (
                  <Tag
                    color={status === 'CRITICAL' ? 'error' : status === 'WARNING' ? 'warning' : 'green'}
                    className="m-0 text-[10px]"
                  >
                    {status === 'CRITICAL'
                      ? tr('🚨 Lỗi phần cứng', '🚨 Hardware issue', '🚨 ハードウェア異常')
                      : status === 'WARNING'
                      ? tr(
                          '⚠️ Cần chú ý (RAM/Ổ đĩa)',
                          '⚠️ Attention (RAM/Disk)',
                          '⚠️ 要注意（RAM/ディスク）'
                        )
                      : tr(
                          '✓ CPU/RAM/Disk Tốt',
                          '✓ CPU/RAM/Disk Healthy',
                          '✓ CPU/RAM/ディスク正常'
                        )}
                  </Tag>
                );
              })()}
            </div>
          </div>
        );
      },
    },
    {
      title: tr(
        'Bản quyền Hệ điều hành (Windows / Linux)',
        'OS License (Windows / Linux)',
        'OSライセンス（Windows / Linux）'
      ),
      key: 'osLicense',
      width: 290,
      render: (_, record) => {
        const osName =
          record.osName || tr('Chưa ghi nhận OS', 'OS not detected', 'OS未検出');
        const osLic = record.customSpecs?.osLicense;
        const assignedKeys: any[] = record.licenseAssignments || [];
        const winKeyAssigned = assignedKeys.find((la) =>
          /Windows/i.test(la.licenseKey?.policy?.name || la.licenseKey?.policy?.matchKeyword || '')
        );

        if (/Ubuntu|Linux|Debian|CentOS/i.test(osName)) {
          return (
            <div className="flex flex-col gap-1">
              <span className="font-medium text-slate-700 text-xs">{osName}</span>
              <Tag color="success" className="m-0 w-fit text-[11px]">
                {tr(
                  '✓ Mã nguồn mở (Miễn phí)',
                  '✓ Open Source (Free)',
                  '✓ オープンソース（無料）'
                )}
              </Tag>
            </div>
          );
        }

        return (
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-slate-800 text-xs">{osName}</span>
            {osLic ? (
              <div className="flex flex-wrap items-center gap-1">
                <Tag
                  color={osLic.status === 'LICENSED' ? 'success' : 'warning'}
                  className="m-0 text-[11px]"
                >
                  {osLic.status === 'LICENSED'
                    ? tr(
                        `✓ Đã kích hoạt (${osLic.channel || 'Active'})`,
                        `✓ Activated (${osLic.channel || 'Active'})`,
                        `✓ 認証済（${osLic.channel || 'Active'}）`
                      )
                    : `⚠️ ${
                        osLic.statusText ||
                        tr('Chưa kích hoạt', 'Not activated', '未認証')
                      }`}
                </Tag>
                {osLic.partialKey && (
                  <Tag className="m-0 font-mono text-[10px]">
                    {tr('Key máy', 'Device key', '端末キー')}: *{osLic.partialKey}
                  </Tag>
                )}
              </div>
            ) : winKeyAssigned ? (
              <Tag color="success" className="m-0 w-fit text-[11px]">
                {tr(
                  '✓ Đã cấp Key Windows từ ERP',
                  '✓ Windows key assigned from ERP',
                  '✓ ERPからWindowsキー割当済'
                )}
              </Tag>
            ) : (
              <span className="text-[11px] text-gray-400 italic">
                {tr(
                  'Chạy Agent V3.21 để tự động quét bản quyền Windows hoặc gán Key bên phải',
                  'Run Agent V3.21 to auto-scan Windows license or assign a key on the right',
                  'Agent V3.21を実行してWindowsライセンスを自動スキャンするか、右側からキーを割り当ててください'
                )}
              </span>
            )}
            {osLic?.oemKey && (
              <span className="text-[11px] text-emerald-700 font-mono">
                {tr('Key OEM BIOS', 'OEM BIOS Key', 'OEM BIOSキー')}: {osLic.oemKey}
              </span>
            )}
          </div>
        );
      },
    },
    {
      title: tr(
        'Bản quyền Office & Phần mềm trên máy',
        'Office & Installed Software Licenses',
        'Office・導入ソフトのライセンス'
      ),
      key: 'softwareLicenses',
      render: (_, record) => {
        const offLic = record.customSpecs?.officeLicense;
        const scannedLicenses: any[] = Array.isArray(record.customSpecs?.softwareLicenses)
          ? record.customSpecs.softwareLicenses.filter(
              (s: any) => !/Windows/i.test(s.softwareName || '')
            )
          : [];
        const assignedKeys: any[] = record.licenseAssignments || [];

        return (
          <div className="flex flex-col gap-1.5">
            {scannedLicenses.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1">
                {scannedLicenses.map((slic: any, idx: number) => (
                  <Tag
                    key={idx}
                    color={slic.status === 'LICENSED' ? 'blue' : 'orange'}
                    className="m-0 text-[11px]"
                  >
                    ✓ <b>{slic.softwareName}</b>: {slic.statusText || slic.status}
                    {slic.partialKey ? ` (${slic.partialKey})` : ''}
                  </Tag>
                ))}
              </div>
            ) : (
              offLic && (
                <div className="flex flex-wrap items-center gap-1">
                  <Tag
                    color={offLic.status === 'LICENSED' ? 'blue' : 'orange'}
                    className="m-0 text-[11px]"
                  >
                    {tr('Office trên máy', 'Local Office', '端末のOffice')}:{' '}
                    {offLic.statusText}
                    {offLic.partialKey ? ` (*${offLic.partialKey})` : ''}
                  </Tag>
                </div>
              )
            )}

            {assignedKeys.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {assignedKeys.map((la: any) => (
                  <Tag
                    key={la.id}
                    color="gold"
                    closable
                    onClose={(e) => {
                      e.preventDefault();
                      handleUnassignKeyFromMachine(la.keyId, record.id);
                    }}
                    className="m-0 text-xs py-0.5 px-2"
                  >
                    🔑 <b>{la.licenseKey?.policy?.name}</b>:{' '}
                    <span className="font-mono">{la.licenseKey?.licenseKey}</span>
                  </Tag>
                ))}
              </div>
            ) : (
              !offLic &&
              scannedLicenses.length === 0 && (
                <span className="text-xs text-gray-400 italic">
                  {tr(
                    'Chưa gán Key ERP nào (Kaspersky, Office, Windows, AutoCAD...)',
                    'No ERP keys assigned (Kaspersky, Office, Windows, AutoCAD...)',
                    'ERPキー未割当（Kaspersky、Office、Windows、AutoCAD等）'
                  )}
                </span>
              )
            )}
          </div>
        );
      },
    },
    {
      title: tr('Cấp phát Key', 'Key Allocation', 'キー割当'),
      key: 'action',
      width: 150,
      align: 'center',
      render: (_, record) => (
        <Space size={4}>
          <Button
            type="primary"
            ghost
            size="small"
            icon={<KeyOutlined />}
            onClick={() => {
              setQuickAssignAsset(record);
              setSelectedKeyIdForAsset(undefined);
            }}
          >
            {tr('Gán Key', 'Assign Key', 'キー割当')}
          </Button>
          <Tooltip
            title={tr(
              'Xem trang hồ sơ QR & Phần mềm của máy này',
              'View QR profile & software list for this device',
              'この端末のQRプロフィールとソフトウェア一覧を表示'
            )}
          >
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() =>
                window.open(`/qr/asset/${encodeURIComponent(record.name)}`, '_blank')
              }
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div className="p-2 sm:p-4 bg-gray-50 min-h-full space-y-4">
      {/* 4 KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card
          size="small"
          className="shadow-sm rounded-xl border-l-4 border-l-blue-500 cursor-pointer hover:shadow-md transition-all"
          onClick={() => {
            setActiveTab('inventory');
            setCategoryFilter('ALL');
          }}
        >
          <div className="text-xs text-gray-500">
            {tr(
              'Tổng phần mềm ghi nhận',
              'Total Detected Software',
              '検出ソフトウェア総数'
            )}
          </div>
          <div className="text-2xl font-bold text-slate-800 mt-1">
            {data.length}{' '}
            <span className="text-xs font-normal text-gray-400">
              {tr('Apps', 'Apps', '件')}
            </span>
          </div>
        </Card>

        <Card
          size="small"
          className="shadow-sm rounded-xl border-l-4 border-l-indigo-500 cursor-pointer hover:shadow-md transition-all"
          onClick={() => {
            setActiveTab('inventory');
            setCategoryFilter(overLicensedItems.length > 0 ? 'OVER_LICENSED' : 'LICENSED');
          }}
        >
          <div className="text-xs text-gray-500">
            {tr('Bản quyền Phần mềm', 'Licensed Software', 'ライセンス管理ソフト')}
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-bold text-indigo-700">
              {policies.filter((p) => p.category === 'LICENSED').length}
            </span>
            {overLicensedItems.length > 0 ? (
              <Tag color="error" className="m-0 text-[11px]">
                {tr(
                  `${overLicensedItems.length} vượt số lượng!`,
                  `${overLicensedItems.length} over-licensed!`,
                  `${overLicensedItems.length}件 超過！`
                )}
              </Tag>
            ) : (
              <Tag color="success" className="m-0 text-[11px]">
                {tr('Đủ License', 'Compliant', 'ライセンス充足')}
              </Tag>
            )}
          </div>
        </Card>

        <Card
          size="small"
          className="shadow-sm rounded-xl border-l-4 border-l-amber-500 cursor-pointer hover:shadow-md transition-all"
          onClick={() => setActiveTab('keys')}
        >
          <div className="text-xs text-gray-500">
            {tr(
              'Kho Key (Kaspersky, Office...)',
              'Key Vault (Kaspersky, Office...)',
              'キー台帳（Kaspersky・Office等）'
            )}
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-bold text-amber-600">
              {licenseKeys.length}{' '}
              <span className="text-xs font-normal">
                {tr('Keys', 'Keys', 'キー')}
              </span>
            </span>
            {expiringOrExpiredKeys.length > 0 ? (
              <Tag color="warning" className="m-0 text-[11px]">
                {tr(
                  `${expiringOrExpiredKeys.length} sắp/đã hết hạn`,
                  `${expiringOrExpiredKeys.length} expiring/expired`,
                  `${expiringOrExpiredKeys.length}件 期限間近/切れ`
                )}
              </Tag>
            ) : (
              <Tag color="blue" className="m-0 text-[11px]">
                {tr('Đang hoạt động', 'Active', '有効')}
              </Tag>
            )}
          </div>
        </Card>

        <Card
          size="small"
          className="shadow-sm rounded-xl border-l-4 border-l-red-500 cursor-pointer hover:shadow-md transition-all"
          onClick={() => {
            setActiveTab('inventory');
            setCategoryFilter('BLACKLIST');
          }}
        >
          <div className="text-xs text-gray-500">
            {tr(
              'Phần mềm cấm (Blacklist)',
              'Prohibited Software (Blacklist)',
              '禁止ソフト（ブラックリスト）'
            )}
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-2xl font-bold text-red-600">
              {blacklistInstalledItems.length}
            </span>
            {blacklistInstalledItems.length > 0 ? (
              <Tag color="error" className="m-0 text-[11px]">
                {tr('Cần xử lý ngay!', 'Action required!', '要即時対応！')}
              </Tag>
            ) : (
              <Tag color="success" className="m-0 text-[11px]">
                {tr('An toàn', 'Safe', '安全')}
              </Tag>
            )}
          </div>
        </Card>
      </div>

      {/* CẢNH BÁO NẾU CÓ PHẦN MỀM CẤM HOẶC VƯỢT LICENSE */}
      {blacklistInstalledItems.length > 0 && (
        <Alert
          type="error"
          showIcon
          message={tr(
            `Cảnh báo bảo mật: Phát hiện ${blacklistInstalledItems.length} phần mềm nằm trong danh sách cấm (Blacklist) đang được cài đặt trên máy trạm (${blacklistInstalledItems
              .map((i) => `${i.name}: ${i.installCount} máy`)
              .join(', ')})`,
            `Security Alert: Detected ${blacklistInstalledItems.length} blacklisted software title(s) installed on workstations (${blacklistInstalledItems
              .map((i) => `${i.name}: ${i.installCount} devices`)
              .join(', ')})`,
            `セキュリティ警告：禁止リスト（ブラックリスト）対象のソフトウェア ${blacklistInstalledItems.length} 件が端末に導入されています（${blacklistInstalledItems
              .map((i) => `${i.name}: ${i.installCount}台`)
              .join('、')}）`
          )}
          action={
            <Button
              size="small"
              danger
              onClick={() => {
                setActiveTab('inventory');
                setCategoryFilter('BLACKLIST');
              }}
            >
              {tr('Kiểm tra ngay', 'Review now', '今すぐ確認')}
            </Button>
          }
        />
      )}

      {/* MAIN CARD WITH TABS */}
      <Card
        bordered={false}
        className="shadow-sm rounded-xl"
        title={
          <div className="flex flex-wrap items-center gap-2">
            <AppstoreOutlined className="text-blue-600 text-xl" />
            <span className="text-base sm:text-lg font-bold">
              {tr(
                'Quản lý Phần mềm, Bản quyền & Key (Kaspersky / Office / CAD)',
                'Software, License & Key Management (Kaspersky / Office / CAD)',
                'ソフトウェア・ライセンス・キー管理（Kaspersky / Office / CAD）'
              )}
            </span>
          </div>
        }
        extra={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="primary"
              icon={<KeyOutlined />}
              onClick={() => handleOpenKeyModal(null)}
              className="bg-amber-600 hover:!bg-amber-500 border-none"
            >
              <span className="hidden sm:inline">
                {tr('Thêm Key Bản quyền', 'Add License Key', 'ライセンスキー追加')}
              </span>
              <span className="sm:hidden">{tr('+Key', '+Key', '+キー')}</span>
            </Button>

            <Popconfirm
              title={tr(
                'Làm gọn & Chuẩn hóa dữ liệu phần mềm?',
                'Clean up & normalize software data?',
                'ソフトウェアデータを整理・正規化しますか？'
              )}
              description={tr(
                'Tự động gộp các gói cài đặt phụ (Office MUI, Click-to-Run, Kaspersky Agent phụ, Python phụ...) trên toàn bộ máy tính.',
                'Automatically merge auxiliary packages (Office MUI, Click-to-Run, secondary Kaspersky Agents, Python sub-packages...) across all devices.',
                '全端末の補助パッケージ（Office MUI、Click-to-Run、Kaspersky補助エージェント、Python関連パッケージなど）を自動統合します。'
              )}
              onConfirm={handleCleanup}
              okText={tr('Chuẩn hóa ngay', 'Normalize now', '今すぐ正規化')}
              cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
            >
              <Button icon={<ClearOutlined />} loading={cleaning}>
                <span className="hidden md:inline">
                  {tr('Làm gọn dữ liệu', 'Normalize Data', 'データ正規化')}
                </span>
              </Button>
            </Popconfirm>

            <Button
              type="primary"
              icon={<FileExcelOutlined />}
              onClick={handleExportExcel}
              loading={exporting}
              className="bg-green-600 hover:!bg-green-500 border-none"
            >
              <span className="hidden sm:inline">
                {tr('Xuất Excel', 'Export Excel', 'Excel出力')}
              </span>
            </Button>

            <Button icon={<ReloadOutlined />} onClick={fetchAllData} />
          </div>
        }
      >
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'inventory',
              label: (
                <span>
                  <AppstoreOutlined />{' '}
                  {tr(
                    'Kiểm kê & Đối chiếu Bản quyền',
                    'Inventory & License Audit',
                    'ソフトウェア棚卸・ライセンス照合'
                  )}{' '}
                  ({data.length})
                </span>
              ),
              children: (
                <div>
                  <div className="mb-4 flex flex-col sm:flex-row justify-between gap-2">
                    <Input
                      placeholder={tr(
                        'Tìm kiếm tên phần mềm hoặc nhà phát hành...',
                        'Search by software name or publisher...',
                        'ソフトウェア名または発行元で検索...'
                      )}
                      prefix={<SearchOutlined className="text-gray-400" />}
                      allowClear
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      className="w-full sm:max-w-md"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Select
                        value={categoryFilter}
                        onChange={setCategoryFilter}
                        className="w-full sm:w-56"
                        options={[
                          {
                            value: 'ALL',
                            label: tr(
                              'Tất cả phần mềm',
                              'All software',
                              'すべてのソフトウェア'
                            ),
                          },
                          {
                            value: 'LICENSED',
                            label: tr(
                              '🛡️ Phần mềm có Bản quyền',
                              '🛡️ Licensed software',
                              '🛡️ ライセンス管理対象'
                            ),
                          },
                          {
                            value: 'OVER_LICENSED',
                            label: tr(
                              '⚠️ Vượt quá số lượng License',
                              '⚠️ Over-licensed',
                              '⚠️ ライセンス数超過'
                            ),
                          },
                          {
                            value: 'BLACKLIST',
                            label: tr(
                              '🚫 Phần mềm cấm (Blacklist)',
                              '🚫 Prohibited (Blacklist)',
                              '🚫 禁止ソフト（ブラックリスト）'
                            ),
                          },
                        ]}
                      />
                      <Button
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenPolicyModal()}
                      >
                        {tr(
                          'Thêm Chính sách / Blacklist',
                          'Add Policy / Blacklist',
                          'ポリシー・禁止リスト追加'
                        )}
                      </Button>
                    </div>
                  </div>

                  <Table
                    columns={inventoryColumns}
                    dataSource={filteredData}
                    rowKey="name"
                    loading={loading}
                    pagination={{ pageSize: 12, showSizeChanger: true }}
                    size="middle"
                    scroll={{ x: 680 }}
                  />
                </div>
              ),
            },
            {
              key: 'machine_licenses',
              label: (
                <span>
                  <DesktopOutlined />{' '}
                  {tr(
                    'Bản quyền trên Máy người dùng & Windows',
                    'User Devices & Windows Licenses',
                    '利用者端末・Windowsライセンス'
                  )}{' '}
                  ({allAssets.length})
                </span>
              ),
              children: (
                <div>
                  <Alert
                    type="info"
                    showIcon
                    className="mb-3 text-xs"
                    message={
                      <span>
                        <b>
                          {tr(
                            'Quản lý Bản quyền theo từng Máy người dùng (Windows & Phần mềm):',
                            'Per-Device License Management (Windows & Software):',
                            '端末別ライセンス管理（Windows・ソフトウェア）：'
                          )}
                        </b>{' '}
                        {tr('Khi chạy ', 'When running ', '')}
                        <code>powershell_phancung.ps1</code>
                        {tr(
                          ' (V3.21), hệ thống tự động đọc trạng thái kích hoạt ',
                          ' (V3.21), the system automatically reads activation status for ',
                          '（V3.21）を実行すると、端末の '
                        )}
                        <b>
                          {tr(
                            'Windows (OEM / Retail / Volume MAK / KMS + 5 ký tự cuối Product Key + OEM Key BIOS)',
                            'Windows (OEM / Retail / Volume MAK / KMS + last 5 Product Key chars + OEM BIOS Key)',
                            'Windows（OEM / Retail / Volume MAK / KMS・プロダクトキー末尾5文字・OEM BIOSキー）'
                          )}
                        </b>
                        {tr(' và ', ' and ', ' および ')}
                        <b>Microsoft Office</b>
                        {tr(
                          ' trên máy người dùng. Bạn cũng có thể bấm nút ',
                          ' on user devices. You can also click ',
                          ' のライセンス認証状態を自動取得します。各端末の '
                        )}
                        <b>{tr('"Gán Key"', '"Assign Key"', '「キー割当」')}</b>
                        {tr(
                          ' ở từng máy để cấp phát trực tiếp Key Windows, Office, Kaspersky, AutoCAD từ Kho Key ERP.',
                          ' on any device to directly allocate Windows, Office, Kaspersky, or AutoCAD keys from the ERP Key Vault.',
                          ' ボタンから、ERPキー台帳のWindows・Office・Kaspersky・AutoCADキーを直接割り当てることもできます。'
                        )}
                      </span>
                    }
                  />

                  <div className="mb-4 flex flex-col sm:flex-row justify-between gap-2">
                    <Input
                      placeholder={tr(
                        'Tìm theo tên máy (Hostname), người dùng, phòng ban, IP hoặc hệ điều hành...',
                        'Search by hostname, user, department, IP, or OS...',
                        'ホスト名、利用者、部署、IP、またはOSで検索...'
                      )}
                      prefix={<SearchOutlined className="text-gray-400" />}
                      allowClear
                      value={machineSearchText}
                      onChange={(e) => setMachineSearchText(e.target.value)}
                      className="w-full sm:max-w-md"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Select
                        value={machineLicenseFilter}
                        onChange={setMachineLicenseFilter}
                        className="w-full sm:w-64"
                        options={[
                          {
                            value: 'ALL',
                            label: tr(
                              'Tất cả máy tính người dùng',
                              'All user devices',
                              'すべての利用者端末'
                            ),
                          },
                          {
                            value: 'WINDOWS_LICENSED',
                            label: tr(
                              '✓ Máy đã có Bản quyền Windows',
                              '✓ Windows licensed devices',
                              '✓ Windowsライセンス認証済端末'
                            ),
                          },
                          {
                            value: 'WINDOWS_UNLICENSED',
                            label: tr(
                              '⚠️ Máy Windows chưa kích hoạt / chưa gán Key',
                              '⚠️ Unactivated / unassigned Windows',
                              '⚠️ Windows未認証・キー未割当端末'
                            ),
                          },
                          {
                            value: 'HAS_ERP_KEY',
                            label: tr(
                              '🔑 Máy đã được gán Key từ ERP',
                              '🔑 ERP key assigned',
                              '🔑 ERPキー割当済端末'
                            ),
                          },
                          {
                            value: 'NO_ERP_KEY',
                            label: tr(
                              'Chưa gán Key ERP nào',
                              'No ERP key assigned',
                              'ERPキー未割当'
                            ),
                          },
                        ]}
                      />
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => handleOpenKeyModal(null)}
                      >
                        {tr(
                          'Nhập Key mới (Windows / Office / Kaspersky)',
                          'Add New Key (Windows / Office / Kaspersky)',
                          '新規キー登録（Windows / Office / Kaspersky）'
                        )}
                      </Button>
                    </div>
                  </div>

                  <Table
                    columns={machineLicenseColumns}
                    dataSource={filteredMachineAssets}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 12, showSizeChanger: true }}
                    size="middle"
                    scroll={{ x: 860 }}
                  />
                </div>
              ),
            },
            {
              key: 'keys',
              label: (
                <Badge
                  count={expiringOrExpiredKeys.length}
                  offset={[10, 0]}
                  size="small"
                >
                  <span>
                    <KeyOutlined />{' '}
                    {tr(
                      'Quản lý Key Bản quyền (Kaspersky, Office...)',
                      'License Key Management (Kaspersky, Office...)',
                      'ライセンスキー管理（Kaspersky・Office等）'
                    )}{' '}
                    ({licenseKeys.length})
                  </span>
                </Badge>
              ),
              children: (
                <div>
                  <div className="mb-4 flex flex-col sm:flex-row justify-between gap-2">
                    <Input
                      placeholder={tr(
                        'Tìm theo tên phần mềm (Kaspersky, Office...), mã Key, nhà cung cấp hoặc tên máy...',
                        'Search by software (Kaspersky, Office...), license key, vendor, or hostname...',
                        'ソフトウェア名（Kaspersky・Office等）、キー、仕入先、端末名で検索...'
                      )}
                      prefix={<SearchOutlined className="text-gray-400" />}
                      allowClear
                      value={keySearchText}
                      onChange={(e) => setKeySearchText(e.target.value)}
                      className="w-full sm:max-w-lg"
                    />
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => handleOpenKeyModal(null)}
                    >
                      {tr(
                        'Thêm Key Bản quyền mới',
                        'Add New License Key',
                        '新規ライセンスキー追加'
                      )}
                    </Button>
                  </div>

                  <Table
                    columns={keyColumns}
                    dataSource={filteredKeys}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10, showSizeChanger: true }}
                    size="middle"
                    scroll={{ x: 850 }}
                  />
                </div>
              ),
            },
            {
              key: 'policies',
              label: (
                <span>
                  <SafetyCertificateOutlined />{' '}
                  {tr(
                    'Chính sách License & Blacklist',
                    'License & Blacklist Policies',
                    'ライセンス・禁止ソフトポリシー'
                  )}{' '}
                  ({policies.length})
                </span>
              ),
              children: (
                <div>
                  <div className="mb-4 flex justify-between items-center">
                    <span className="text-xs sm:text-sm text-gray-500">
                      {tr(
                        'Cấu hình số lượng bản quyền đã mua (VD: 50 license Office, 50 license Kaspersky) hoặc đánh dấu phần mềm cấm (Torrent, Crack, VPN...) để tự động cảnh báo qua Chuông thông báo khi Agent đồng bộ.',
                        'Configure purchased license counts (e.g., 50 Office licenses, 50 Kaspersky licenses) or flag prohibited software (Torrent, Crack, VPN...) to trigger automatic notification alerts on Agent sync.',
                        '購入済みライセンス数（例：Office 50本、Kaspersky 50本）の設定や、禁止ソフト（Torrent、Crack、VPNなど）の指定により、Agent同期時に通知ベルへ自動警告を発信します。'
                      )}
                    </span>
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => handleOpenPolicyModal()}
                    >
                      {tr('Thêm Chính sách', 'Add Policy', 'ポリシー追加')}
                    </Button>
                  </div>

                  <Table
                    columns={policyColumns}
                    dataSource={policies}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10 }}
                    size="middle"
                    scroll={{ x: 680 }}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* DRAWER CHI TIẾT MÁY ĐANG CÀI PHẦN MỀM */}
      <Drawer
        title={
          <div className="flex flex-wrap items-center justify-between gap-2 pr-4">
            <div className="flex items-center gap-2">
              <DesktopOutlined className="text-blue-600" />
              <span className="truncate max-w-[200px] sm:max-w-xs">
                {selectedSoftware}
              </span>
              <Tag color="green" className="m-0">
                {tr(
                  `${detailData.length} máy`,
                  `${detailData.length} devices`,
                  `${detailData.length}台`
                )}
              </Tag>
            </div>
            <Button
              size="small"
              type="primary"
              icon={<FileExcelOutlined />}
              onClick={handleExportDetailExcel}
              className="bg-green-600 hover:!bg-green-500 border-none"
            >
              {tr('Xuất Excel', 'Export Excel', 'Excel出力')}
            </Button>
          </div>
        }
        placement="right"
        width="min(680px, 100vw)"
        onClose={() => setDrawerOpen(false)}
        open={drawerOpen}
      >
        <Table
          columns={detailColumns}
          dataSource={detailData}
          rowKey={(r) => r.asset?.id || Math.random().toString()}
          loading={detailLoading}
          pagination={{ pageSize: 10 }}
          size="small"
          scroll={{ x: 480 }}
          locale={{
            emptyText: tr(
              'Không tìm thấy máy tính nào cài phần mềm này',
              'No devices found with this software installed',
              'このソフトウェアが導入されている端末は見つかりませんでした'
            ),
          }}
        />
      </Drawer>

      {/* MODAL THÊM / SỬA CHÍNH SÁCH PHẦN MỀM (LICENSE / BLACKLIST) */}
      <Modal
        title={
          editingPolicy
            ? tr(
                'Cập nhật Chính sách Phần mềm',
                'Update Software Policy',
                'ソフトウェアポリシーの更新'
              )
            : tr(
                'Thiết lập Chính sách Bản quyền / Phần mềm cấm',
                'Configure License / Blacklist Policy',
                'ライセンス・禁止ソフトポリシー設定'
              )
        }
        open={policyModalOpen}
        onCancel={() => setPolicyModalOpen(false)}
        onOk={() => policyForm.submit()}
        confirmLoading={policySubmitting}
        okText={tr('Lưu chính sách', 'Save Policy', 'ポリシーを保存')}
        cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
      >
        <Form form={policyForm} layout="vertical" onFinish={handleSavePolicy}>
          <Form.Item
            name="name"
            label={tr(
              'Tên phần mềm / Nhóm phần mềm',
              'Software / Group Name',
              'ソフトウェア名 / グループ名'
            )}
            rules={[
              {
                required: true,
                message: tr(
                  'Vui lòng nhập tên phần mềm!',
                  'Please enter the software name!',
                  'ソフトウェア名を入力してください！'
                ),
              },
            ]}
          >
            <Input
              placeholder={tr(
                'VD: Kaspersky Endpoint Security, Microsoft Office, uTorrent...',
                'e.g., Kaspersky Endpoint Security, Microsoft Office, uTorrent...',
                '例：Kaspersky Endpoint Security、Microsoft Office、uTorrent など'
              )}
            />
          </Form.Item>

          <Form.Item
            name="matchKeyword"
            label={tr(
              'Từ khóa nhận diện tự động (hỗ trợ Regex dùng dấu |)',
              'Auto-match Keyword (supports Regex with |)',
              '自動判定キーワード（| による正規表現対応）'
            )}
            tooltip={tr(
              'Hệ thống sẽ tự động khớp tên phần mềm trên máy trạm chứa từ khóa này.',
              'The system automatically matches workstation software names containing this keyword.',
              '端末上のソフトウェア名にこのキーワードが含まれる場合、自動的に照合されます。'
            )}
            rules={[
              {
                required: true,
                message: tr(
                  'Vui lòng nhập từ khóa nhận diện!',
                  'Please enter a match keyword!',
                  '判定キーワードを入力してください！'
                ),
              },
            ]}
          >
            <Input
              placeholder={tr(
                'VD: Kaspersky hoặc Microsoft Office|Microsoft 365 hoặc uTorrent|BitTorrent',
                'e.g., Kaspersky or Microsoft Office|Microsoft 365 or uTorrent|BitTorrent',
                '例：Kaspersky または Microsoft Office|Microsoft 365 または uTorrent|BitTorrent'
              )}
            />
          </Form.Item>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Form.Item
              name="category"
              label={tr('Phân loại chính sách', 'Policy Category', 'ポリシー分類')}
              rules={[{ required: true }]}
            >
              <Select
                options={[
                  {
                    value: 'LICENSED',
                    label: tr(
                      '🛡️ Phần mềm Bản quyền (Licensed)',
                      '🛡️ Licensed Software',
                      '🛡️ 有料ライセンスソフト（Licensed）'
                    ),
                  },
                  {
                    value: 'BLACKLIST',
                    label: tr(
                      '🚫 Phần mềm Cấm (Blacklist)',
                      '🚫 Prohibited Software (Blacklist)',
                      '🚫 禁止ソフト（Blacklist）'
                    ),
                  },
                  {
                    value: 'FREE',
                    label: tr(
                      '✅ Phần mềm Miễn phí (Free)',
                      '✅ Free Software',
                      '✅ 無料ソフト（Free）'
                    ),
                  },
                ]}
              />
            </Form.Item>

            <Form.Item
              noStyle
              shouldUpdate={(prev, curr) => prev.category !== curr.category}
            >
              {({ getFieldValue }) =>
                getFieldValue('category') === 'LICENSED' ? (
                  <Form.Item
                    name="totalSeats"
                    label={tr(
                      'Tổng số License đã mua',
                      'Total Purchased Licenses',
                      '購入済み総ライセンス数'
                    )}
                    rules={[
                      {
                        required: true,
                        message: tr(
                          'Nhập số lượng license!',
                          'Please enter the license count!',
                          'ライセンス数を入力してください！'
                        ),
                      },
                    ]}
                  >
                    <InputNumber
                      min={0}
                      className="w-full"
                      placeholder={tr('VD: 50', 'e.g., 50', '例：50')}
                    />
                  </Form.Item>
                ) : null
              }
            </Form.Item>
          </div>

          <Form.Item
            name="publisher"
            label={tr('Nhà phát hành', 'Publisher', '発行元')}
          >
            <Input
              placeholder={tr(
                'VD: Kaspersky, Microsoft Corporation, Autodesk...',
                'e.g., Kaspersky, Microsoft Corporation, Autodesk...',
                '例：Kaspersky、Microsoft Corporation、Autodesk など'
              )}
            />
          </Form.Item>

          <Form.Item name="note" label={tr('Ghi chú', 'Note', '備考')}>
            <Input.TextArea
              rows={2}
              placeholder={tr(
                'Ghi chú hợp đồng hoặc lý do đưa vào danh sách cấm...',
                'Contract notes or reason for blacklisting...',
                '契約内容や禁止リスト登録の理由などを入力...'
              )}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL THÊM / SỬA KEY BẢN QUYỀN (KASPERSKY, OFFICE, AUTOCAD...) */}
      <Modal
        title={
          editingKey
            ? tr(
                'Cập nhật Key Bản quyền',
                'Update License Key',
                'ライセンスキーの更新'
              )
            : tr(
                'Thêm Key Bản quyền mới (Kaspersky, Office, AutoCAD...)',
                'Add New License Key (Kaspersky, Office, AutoCAD...)',
                '新規ライセンスキー追加（Kaspersky・Office・AutoCAD等）'
              )
        }
        open={keyModalOpen}
        onCancel={() => setKeyModalOpen(false)}
        onOk={() => keyForm.submit()}
        confirmLoading={keySubmitting}
        width={640}
        okText={tr('Lưu Key Bản quyền', 'Save License Key', 'ライセンスキーを保存')}
        cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
      >
        <Form form={keyForm} layout="vertical" onFinish={handleSaveKey}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Form.Item
              name="policyId"
              label={tr(
                'Chọn Phần mềm (Đã có trong danh mục)',
                'Select Software (From Catalog)',
                'ソフトウェアを選択（登録済みカテゴリ）'
              )}
            >
              <Select
                allowClear
                placeholder={tr(
                  'Chọn Kaspersky, Office, AutoCAD...',
                  'Select Kaspersky, Office, AutoCAD...',
                  'Kaspersky、Office、AutoCAD等を選択...'
                )}
                options={policies
                  .filter((p) => p.category !== 'BLACKLIST')
                  .map((p) => ({
                    value: p.id,
                    label: `${p.name} (${tr('Tổng', 'Total', '合計')}: ${
                      p.effectiveSeats || p.totalSeats
                    } ${tr('seats', 'seats', 'ライセンス')})`,
                  }))}
              />
            </Form.Item>

            <Form.Item
              noStyle
              shouldUpdate={(prev, curr) => prev.policyId !== curr.policyId}
            >
              {({ getFieldValue }) =>
                !getFieldValue('policyId') ? (
                  <Form.Item
                    name="softwareName"
                    label={tr(
                      'Hoặc nhập tên Phần mềm mới',
                      'Or Enter New Software Name',
                      'または新規ソフトウェア名を入力'
                    )}
                    rules={[
                      {
                        required: true,
                        message: tr(
                          'Vui lòng chọn hoặc nhập tên phần mềm!',
                          'Please select or enter a software name!',
                          'ソフトウェアを選択または入力してください！'
                        ),
                      },
                    ]}
                  >
                    <Input
                      placeholder={tr(
                        'VD: Kaspersky Endpoint Security',
                        'e.g., Kaspersky Endpoint Security',
                        '例：Kaspersky Endpoint Security'
                      )}
                    />
                  </Form.Item>
                ) : null
              }
            </Form.Item>
          </div>

          <Form.Item
            name="licenseKey"
            label={tr(
              'Mã Key Bản quyền / Activation Code',
              'License Key / Activation Code',
              'ライセンスキー / アクティベーションコード'
            )}
            rules={[
              {
                required: true,
                message: tr(
                  'Vui lòng nhập mã Key bản quyền!',
                  'Please enter the license key!',
                  'ライセンスキーを入力してください！'
                ),
              },
            ]}
          >
            <Input.Password
              visibilityToggle
              placeholder={tr(
                'VD: XXXXX-XXXXX-XXXXX-XXXXX hoặc Mã kích hoạt Kaspersky',
                'e.g., XXXXX-XXXXX-XXXXX-XXXXX or Kaspersky activation code',
                '例：XXXXX-XXXXX-XXXXX-XXXXX またはKaspersky認証コード'
              )}
            />
          </Form.Item>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Form.Item
              name="keyType"
              label={tr('Loại bản quyền', 'License Type', 'ライセンス種別')}
            >
              <Select
                options={[
                  {
                    value: 'SUBSCRIPTION',
                    label: tr(
                      'Thuê bao năm (Subscription)',
                      'Annual Subscription',
                      '年間サブスクリプション（Subscription）'
                    ),
                  },
                  {
                    value: 'VOLUME',
                    label: tr(
                      'Volume License (Nhiều máy)',
                      'Volume License (Multi-device)',
                      'ボリュームライセンス（複数端末）'
                    ),
                  },
                  { value: 'MAK', label: tr('MAK Key', 'MAK Key', 'MAKキー') },
                  {
                    value: 'RETAIL',
                    label: tr(
                      'Retail (1 máy / Box)',
                      'Retail (Single Device / Box)',
                      'リテール版（1台 / パッケージ）'
                    ),
                  },
                  {
                    value: 'OEM',
                    label: tr('OEM theo máy', 'OEM (Device-bound)', 'OEM（端末付属）'),
                  },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="maxSeats"
              label={tr(
                'Số máy tối đa (Seats)',
                'Max Devices (Seats)',
                '最大端末数（Seats）'
              )}
              rules={[
                {
                  required: true,
                  message: tr(
                    'Nhập số lượng máy!',
                    'Please enter max devices!',
                    '最大端末数を入力してください！'
                  ),
                },
              ]}
            >
              <InputNumber
                min={1}
                className="w-full"
                placeholder={tr('VD: 50', 'e.g., 50', '例：50')}
              />
            </Form.Item>

            <Form.Item
              name="expiredAt"
              label={tr(
                'Ngày hết hạn (Nếu có)',
                'Expiration Date (Optional)',
                '有効期限（該当する場合）'
              )}
            >
              <DatePicker
                format={tr('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY/MM/DD')}
                className="w-full"
                placeholder={tr(
                  'Chọn ngày hết hạn',
                  'Select expiration date',
                  '有効期限を選択'
                )}
              />
            </Form.Item>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Form.Item
              name="supplier"
              label={tr('Nhà cung cấp', 'Vendor / Supplier', '仕入先 / ベンダー')}
            >
              <Input
                placeholder={tr(
                  'VD: Nam Trường Sơn, FPT, Pacisoft...',
                  'e.g., Nam Truong Son, FPT, Pacisoft...',
                  '例：Nam Truong Son、FPT、Pacisoft など'
                )}
              />
            </Form.Item>
            <Form.Item
              name="invoiceCode"
              label={tr(
                'Số Hợp đồng / Hóa đơn',
                'Contract / Invoice No.',
                '契約書・請求書番号'
              )}
            >
              <Input
                placeholder={tr('VD: HD-2026-001', 'e.g., INV-2026-001', '例：HD-2026-001')}
              />
            </Form.Item>
          </div>

          <Form.Item
            name="assetIds"
            label={tr(
              'Gán Key này cho các máy tính (Tùy chọn)',
              'Assign Key to Devices (Optional)',
              'このキーを端末に割り当て（任意）'
            )}
          >
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder={tr(
                'Tìm & chọn máy tính được cấp phát Key này...',
                'Search & select devices to assign this key...',
                'このキーを割り当てる端末を検索・選択...'
              )}
              options={allAssets.map((a) => ({
                value: a.id,
                label: `${a.name} ${a.ipAddress ? `(${a.ipAddress})` : ''} ${
                  a.domainUser ? `- ${a.domainUser}` : ''
                }`,
              }))}
            />
          </Form.Item>

          <Form.Item name="note" label={tr('Ghi chú', 'Note', '備考')}>
            <Input.TextArea
              rows={2}
              placeholder={tr(
                'Ghi chú tài khoản quản trị Kaspersky Security Center, email đăng ký...',
                'Admin account notes for Kaspersky Security Center, registered email...',
                'Kaspersky Security Center管理アカウントや登録メールアドレス等の備考...'
              )}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL GÁN MÁY TÍNH CHO KEY BẢN QUYỀN */}
      <Modal
        title={
          assigningKey
            ? tr(
                `Cấp phát Key: ${assigningKey.policy?.name} (Tối đa ${assigningKey.maxSeats} máy)`,
                `Allocate Key: ${assigningKey.policy?.name} (Max ${assigningKey.maxSeats} devices)`,
                `キー割当：${assigningKey.policy?.name}（最大 ${assigningKey.maxSeats} 台）`
              )
            : tr(
                'Gán Key bản quyền vào máy tính',
                'Assign License Key to Devices',
                '端末へのライセンスキー割当'
              )
        }
        open={assignModalOpen}
        onCancel={() => setAssignModalOpen(false)}
        onOk={handleSaveAssignAssets}
        confirmLoading={assignSubmitting}
        okText={tr('Lưu cấp phát', 'Save Allocation', '割当を保存')}
        cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
      >
        {assigningKey && (
          <div className="space-y-3">
            <div className="bg-slate-50 p-3 rounded-lg border text-xs space-y-1">
              <div>
                <b>{tr('Mã Key', 'License Key', 'ライセンスキー')}:</b>{' '}
                <code className="text-indigo-600 font-mono">
                  {assigningKey.licenseKey}
                </code>
              </div>
              <div>
                <b>{tr('Số lượng đã chọn', 'Selected count', '選択数')}:</b>{' '}
                <Tag
                  color={
                    selectedAssetIds.length > assigningKey.maxSeats
                      ? 'error'
                      : 'blue'
                  }
                >
                  {selectedAssetIds.length} /{' '}
                  {tr(
                    `${assigningKey.maxSeats} máy`,
                    `${assigningKey.maxSeats} devices`,
                    `${assigningKey.maxSeats}台`
                  )}
                </Tag>
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-gray-600 mb-1">
                {tr(
                  'Chọn danh sách máy tính sử dụng Key này:',
                  'Select devices using this key:',
                  'このキーを使用する端末を選択してください：'
                )}
              </div>
              <Select
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                className="w-full"
                placeholder={tr(
                  'Gõ tên máy (Hostname), IP hoặc User để chọn...',
                  'Type hostname, IP, or user to select...',
                  'ホスト名、IP、または利用者名を入力して選択...'
                )}
                value={selectedAssetIds}
                onChange={setSelectedAssetIds}
                options={allAssets.map((a) => ({
                  value: a.id,
                  label: `${a.name} ${a.ipAddress ? `(${a.ipAddress})` : ''} ${
                    a.domainUser ? `- ${a.domainUser}` : ''
                  }`,
                }))}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL GÁN NHANH KEY CHO 1 MÁY NGƯỜI DÙNG */}
      <Modal
        title={
          quickAssignAsset
            ? tr(
                `Cấp phát Key Bản quyền cho máy: ${quickAssignAsset.name}`,
                `Allocate License Key to Device: ${quickAssignAsset.name}`,
                `端末へのライセンスキー割当：${quickAssignAsset.name}`
              )
            : tr(
                'Cấp phát Key Bản quyền cho máy',
                'Allocate License Key to Device',
                '端末へのライセンスキー割当'
              )
        }
        open={!!quickAssignAsset}
        onCancel={() => {
          setQuickAssignAsset(null);
          setSelectedKeyIdForAsset(undefined);
        }}
        onOk={handleQuickAssignKeyToMachine}
        confirmLoading={quickAssignLoading}
        okText={tr(
          'Gán Key cho máy này',
          'Assign Key to Device',
          'この端末にキーを割り当て'
        )}
        cancelText={tr('Đóng', 'Close', '閉じる')}
      >
        {quickAssignAsset && (
          <div className="space-y-3">
            <div className="bg-slate-50 p-3 rounded-lg border text-xs space-y-1">
              <div>
                <b>{tr('Tên máy', 'Device Name', '端末名')}:</b>{' '}
                <span className="font-mono font-bold text-blue-700">
                  {quickAssignAsset.name}
                </span>{' '}
                {quickAssignAsset.ipAddress ? `(${quickAssignAsset.ipAddress})` : ''}
              </div>
              <div>
                <b>{tr('Hệ điều hành', 'Operating System', 'OS')}:</b>{' '}
                {quickAssignAsset.osName || tr('Chưa rõ', 'Unknown', '不明')}
              </div>
              <div>
                <b>{tr('Người dùng', 'Assigned User', '利用者')}:</b>{' '}
                {quickAssignAsset.users?.map((u: any) => u.fullName).join(', ') ||
                  quickAssignAsset.domainUser ||
                  tr('Chưa gán', 'Unassigned', '未割当')}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-gray-700 mb-1">
                {tr(
                  'Chọn Key bản quyền trong Kho Key (Windows, Office, Kaspersky, AutoCAD...):',
                  'Select a license key from the Key Vault (Windows, Office, Kaspersky, AutoCAD...):',
                  'キー台帳からライセンスキーを選択（Windows、Office、Kaspersky、AutoCAD等）：'
                )}
              </div>
              <Select
                showSearch
                optionFilterProp="label"
                className="w-full"
                placeholder={tr(
                  'Chọn Key bản quyền cần gán cho máy...',
                  'Select a license key to assign...',
                  '割り当てるライセンスキーを選択...'
                )}
                value={selectedKeyIdForAsset}
                onChange={setSelectedKeyIdForAsset}
                options={licenseKeys
                  .filter((k) => k.remainingSeats > 0)
                  .map((k) => ({
                    value: k.id,
                    label: tr(
                      `${k.policy?.name} — Key: ${k.licenseKey} (Còn trống ${k.remainingSeats}/${k.maxSeats} máy)`,
                      `${k.policy?.name} — Key: ${k.licenseKey} (${k.remainingSeats}/${k.maxSeats} available)`,
                      `${k.policy?.name} — キー: ${k.licenseKey}（空き ${k.remainingSeats}/${k.maxSeats}台）`
                    ),
                  }))}
              />
              {licenseKeys.length === 0 && (
                <div className="mt-2 text-xs text-amber-600">
                  {tr(
                    'Kho Key hiện chưa có Key nào.',
                    'The Key Vault currently has no keys.',
                    '現在、キー台帳にキーが登録されていません。'
                  )}{' '}
                  <Button
                    type="link"
                    size="small"
                    className="p-0 h-auto"
                    onClick={() => {
                      const assetId = quickAssignAsset.id;
                      setQuickAssignAsset(null);
                      handleOpenKeyModal(null);
                      setTimeout(() => {
                        keyForm.setFieldValue('assetIds', [assetId]);
                      }, 100);
                    }}
                  >
                    {tr(
                      '+ Bấm vào đây để thêm Key mới và gán luôn cho máy này',
                      '+ Click here to add a new key and assign it to this device',
                      '+ ここをクリックして新規キーを登録し、この端末に割り当てる'
                    )}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SoftwareInventory;
