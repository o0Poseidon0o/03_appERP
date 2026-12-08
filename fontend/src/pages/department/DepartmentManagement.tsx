import React, { useState, useEffect, useMemo } from "react";
import {
  Table,
  Card,
  Button,
  Input,
  Space,
  Modal,
  Form,
  Tag,
  Tooltip,
  Select,
  Tabs,
  Upload,
  Checkbox,
  Alert,
  Divider,
  App as AntdApp,
} from "antd";
import {
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  ApartmentOutlined,
  GlobalOutlined,
  CalendarOutlined,
  UploadOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  InboxOutlined,
  EnvironmentOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import * as XLSX from "xlsx";
import dayjs from "dayjs";
import axiosClient from "../../api/axiosClient";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useLanguage } from "../../contexts/LanguageContext";
import { useAuth } from "../../contexts/AuthContext";
import { useHasPermission } from "../../hooks/useHasPermission";
import { parseFirstSheetRows, pickCellValue } from "../../utils/excelImportHelper";

interface Factory {
  id: string;
  name: string;
  address?: string;
  createdAt?: string;
  _count?: {
    warehouses?: number;
    departments?: number;
    users?: number;
    assets?: number;
  };
}

interface Department {
  id: string;
  name: string;
  name_content: string;
  factoryId?: string;
  factory?: Factory;
  _count?: {
    users: number;
  };
}

interface ParsedDeptRow {
  rowNumber: number;
  id: string;
  name: string;
  factoryName: string;
  name_content: string;
  error?: string;
}

interface ImportDeptResult {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  factoriesCreated: number;
  errors: Array<{ row: number; id: string; reason: string }>;
}

const DepartmentManagement: React.FC = () => {
  const { message, modal } = AntdApp.useApp();
  const { tr } = useLanguage();
  const { user } = useAuth();
  const { hasPermission } = useHasPermission();
  const isCompactScreen = useMediaQuery("(max-width: 1024px)");

  const isAdmin = user?.roleId === "ROLE-ADMIN" || user?.role?.id === "ROLE-ADMIN";
  const canCreateDept = isAdmin || hasPermission("DEPT_CREATE");
  const canUpdateDept = isAdmin || hasPermission("DEPT_UPDATE");
  const canDeleteDept = isAdmin || hasPermission("DEPT_DELETE");
  const canCreateFactory = isAdmin || hasPermission("FACTORY_CREATE");
  const canUpdateFactory = isAdmin || hasPermission("FACTORY_UPDATE");
  const canDeleteFactory = isAdmin || hasPermission("FACTORY_DELETE");

  const [activeTab, setActiveTab] = useState<string>("departments");
  const [loading, setLoading] = useState(false);

  // Filters
  const [deptSearch, setDeptSearch] = useState("");
  const [deptFactoryFilter, setDeptFactoryFilter] = useState<string | undefined>(undefined);
  const [factorySearch, setFactorySearch] = useState("");

  // Data
  const [depts, setDepts] = useState<Department[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);

  // Modal Phòng ban
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [savingDept, setSavingDept] = useState(false);
  const [deptForm] = Form.useForm();

  // Modal Nhà máy / Chi nhánh
  const [isFactoryModalOpen, setIsFactoryModalOpen] = useState(false);
  const [editingFactory, setEditingFactory] = useState<Factory | null>(null);
  const [savingFactory, setSavingFactory] = useState(false);
  const [factoryForm] = Form.useForm();

  // Modal Nhập Excel Phòng ban
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importRows, setImportRows] = useState<ParsedDeptRow[]>([]);
  const [importFileName, setImportFileName] = useState<string>("");
  const [updateExisting, setUpdateExisting] = useState<boolean>(false);
  const [autoCreateFactory, setAutoCreateFactory] = useState<boolean>(true);
  const [importing, setImporting] = useState<boolean>(false);
  const [importResult, setImportResult] = useState<ImportDeptResult | null>(null);

  // --- API CALLS ---
  const fetchData = async () => {
    setLoading(true);
    try {
      const [resDept, resFact] = await Promise.all([
        axiosClient.get("/departments").catch(() => ({ data: { data: [] } })),
        axiosClient.get("/factories").catch(() => ({ data: { data: [] } })),
      ]);
      setDepts(resDept.data?.data || resDept.data || []);
      setFactories(resFact.data?.data || resFact.data || []);
    } catch {
      message.error(
        tr("Lỗi tải danh sách dữ liệu", "Failed to load data list", "データ一覧の読み込みに失敗しました")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --- DEPARTMENT HANDLERS ---
  const handleDeptSubmit = async (values: any) => {
    setSavingDept(true);
    try {
      const payload = {
        ...values,
        id: values.id ? String(values.id).trim().toUpperCase() : undefined,
        name: String(values.name || "").trim(),
        name_content: String(values.name_content || "").trim() || String(values.name || "").trim(),
      };
      if (editingDept) {
        await axiosClient.patch(`/departments/${editingDept.id}`, payload);
        message.success(
          tr("Cập nhật phòng ban thành công", "Department updated successfully", "部署情報を更新しました")
        );
      } else {
        await axiosClient.post("/departments", payload);
        message.success(
          tr("Thêm phòng ban mới thành công", "New department created successfully", "部署を新規作成しました")
        );
      }
      setIsDeptModalOpen(false);
      fetchData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message || tr("Thao tác thất bại", "Operation failed", "操作に失敗しました")
      );
    } finally {
      setSavingDept(false);
    }
  };

  const handleDeleteDept = (record: Department) => {
    modal.confirm({
      title: tr("Xác nhận xóa phòng ban", "Confirm Department Deletion", "部署の削除確認"),
      content: tr(
        `Bạn có chắc muốn xóa phòng ban "${record.name}" (${record.id})? Hành động này không thể hoàn tác nếu đã có nhân sự.`,
        `Are you sure you want to delete "${record.name}" (${record.id})?`,
        `「${record.name}」(${record.id}) を削除してもよろしいですか？`
      ),
      okText: tr("Xóa ngay", "Delete Now", "削除する"),
      cancelText: tr("Hủy", "Cancel", "キャンセル"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await axiosClient.delete(`/departments/${record.id}`);
          message.success(tr("Đã xóa phòng ban thành công", "Deleted successfully", "削除しました"));
          fetchData();
        } catch (error: any) {
          message.error(
            error.response?.data?.message ||
              tr(
                "Không thể xóa do có dữ liệu nhân sự liên quan",
                "Cannot delete because related records exist",
                "関連データが存在するため削除できません"
              )
          );
        }
      },
    });
  };

  // --- FACTORY HANDLERS ---
  const openAddFactory = () => {
    setEditingFactory(null);
    factoryForm.resetFields();
    setIsFactoryModalOpen(true);
  };

  const openEditFactory = (record: Factory) => {
    setEditingFactory(record);
    factoryForm.setFieldsValue({
      name: record.name,
      address: record.address || "",
    });
    setIsFactoryModalOpen(true);
  };

  const handleFactorySubmit = async (values: any) => {
    setSavingFactory(true);
    try {
      const payload = {
        name: String(values.name || "").trim(),
        address: String(values.address || "").trim() || null,
      };
      if (editingFactory) {
        await axiosClient.patch(`/factories/${editingFactory.id}`, payload);
        message.success(
          tr("Cập nhật nhà máy / chi nhánh thành công!", "Factory / Branch updated!", "工場・拠点を更新しました")
        );
      } else {
        await axiosClient.post("/factories", payload);
        message.success(
          tr("Đã thêm nhà máy / chi nhánh mới!", "Factory / Branch created!", "工場・拠点を追加しました")
        );
      }
      setIsFactoryModalOpen(false);
      fetchData();
    } catch (error: any) {
      message.error(
        error.response?.data?.message || tr("Thao tác thất bại", "Operation failed", "操作に失敗しました")
      );
    } finally {
      setSavingFactory(false);
    }
  };

  const handleDeleteFactory = (record: Factory) => {
    modal.confirm({
      title: tr("Xác nhận xóa Nhà máy / Chi nhánh", "Confirm Factory / Branch Deletion", "工場・拠点の削除確認"),
      content: tr(
        `Bạn có chắc muốn xóa "${record.name}"? (Chỉ xóa được khi không còn phòng ban, nhân sự, kho hoặc tài sản trực thuộc.)`,
        `Delete "${record.name}"? (Allowed only when no departments, employees, warehouses, or assets are linked.)`,
        `「${record.name}」を削除しますか？（紐づく部署・社員・資産がない場合のみ削除可能）`
      ),
      okText: tr("Xóa ngay", "Delete Now", "削除する"),
      cancelText: tr("Hủy", "Cancel", "キャンセル"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await axiosClient.delete(`/factories/${record.id}`);
          message.success(
            tr("Đã xóa nhà máy / chi nhánh thành công!", "Factory / Branch deleted!", "工場・拠点を削除しました")
          );
          fetchData();
        } catch (error: any) {
          message.error(
            error.response?.data?.message ||
              tr("Không thể xóa nhà máy đang có dữ liệu liên kết", "Cannot delete factory in use", "関連データがあるため削除できません")
          );
        }
      },
    });
  };

  // --- EXCEL EXPORT / TEMPLATE / IMPORT FOR DEPARTMENTS ---
  const handleExportDepartmentsExcel = () => {
    if (!filteredDepts.length) {
      message.warning(tr("Không có dữ liệu phòng ban để xuất!", "No departments to export!", "出力する部署データがありません"));
      return;
    }
    const rows = filteredDepts.map((d, idx) => ({
      [tr("STT", "No.", "No.")]: idx + 1,
      [tr("Mã phòng ban", "Department Code", "部署コード")]: d.id,
      [tr("Tên phòng ban", "Department Name", "部署名")]: d.name,
      [tr("Nhà máy / Chi nhánh", "Factory / Branch", "工場・拠点")]: d.factory?.name || "",
      [tr("Mô tả / Chức năng", "Description", "業務内容")]: d.name_content || "",
      [tr("Số nhân sự", "Employees", "社員数")]: d._count?.users || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [{ wch: 6 }, { wch: 16 }, { wch: 28 }, { wch: 24 }, { wch: 36 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Danh_Sach_Phong_Ban");
    XLSX.writeFile(wb, `Danh_Sach_Phong_Ban_${new Date().toISOString().slice(0, 10)}.xlsx`);
    message.success(
      tr(`Đã xuất ${filteredDepts.length} phòng ban ra file Excel!`, `Exported ${filteredDepts.length} departments!`, `${filteredDepts.length}件の部署をExcelに出力しました`)
    );
  };

  const handleDownloadDeptTemplate = () => {
    const sampleFactory = factories[0]?.name || "Trụ sở chính";
    const sampleRows = [
      {
        "Mã phòng ban": "DEPT-HR",
        "Tên phòng ban": "Phòng Hành chính Nhân sự",
        "Nhà máy / Chi nhánh": sampleFactory,
        "Mô tả / Chức năng": "Quản lý nhân sự, chấm công, hành chính",
      },
      {
        "Mã phòng ban": "DEPT-ACC",
        "Tên phòng ban": "Phòng Kế toán - Tài chính",
        "Nhà máy / Chi nhánh": sampleFactory,
        "Mô tả / Chức năng": "Quản lý tài chính, kế toán, thuế",
      },
      {
        "Mã phòng ban": "DEPT-PROD",
        "Tên phòng ban": "Xưởng Sản xuất 01",
        "Nhà máy / Chi nhánh": factories[1]?.name || sampleFactory,
        "Mô tả / Chức năng": "Vận hành dây chuyền sản xuất",
      },
    ];

    const wsTemplate = XLSX.utils.json_to_sheet(sampleRows);
    wsTemplate["!cols"] = [{ wch: 18 }, { wch: 30 }, { wch: 26 }, { wch: 40 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsTemplate, "Mau_Nhap_Phong_Ban");

    // Sheet tham chiếu danh sách Nhà máy hiện có trên hệ thống
    const refFactories = (factories.length > 0 ? factories : [{ id: "-", name: "Trụ sở chính", address: "" }]).map(
      (f, i) => ({
        STT: i + 1,
        "Tên Nhà máy / Chi nhánh (copy dán sang Sheet 1)": f.name,
        "Địa chỉ": f.address || "",
      })
    );
    const wsRef = XLSX.utils.json_to_sheet(refFactories);
    wsRef["!cols"] = [{ wch: 6 }, { wch: 42 }, { wch: 36 }];
    XLSX.utils.book_append_sheet(wb, wsRef, "Danh_Sach_Nha_May");

    XLSX.writeFile(wb, "Mau_Nhap_Phong_Ban_ERP.xlsx");
    message.success(
      tr("Đã tải file mẫu Excel nhập Phòng ban!", "Department Excel template downloaded!", "部署インポート用Excelテンプレートをダウンロードしました")
    );
  };

  const handleParseDeptFile = async (file: File) => {
    try {
      const parsed = await parseFirstSheetRows(file);
      if (parsed.length === 0) {
        message.warning(tr("File Excel không có dòng dữ liệu nào!", "Excel file contains no data rows!", "Excelファイルにデータがありません"));
        return false;
      }

      const mapped: ParsedDeptRow[] = parsed.map(({ rowNumber, normalized }) => {
        const id = pickCellValue(normalized, [
          "ma phong ban",
          "ma phong",
          "ma id",
          "code",
          "dept code",
          "department code",
          "department id",
          "id",
        ]).toUpperCase();
        const name = pickCellValue(normalized, [
          "ten phong ban",
          "ten phong",
          "phong ban",
          "department name",
          "department",
          "name",
        ]);
        const factoryName = pickCellValue(normalized, [
          "nha may chi nhanh",
          "nha may",
          "chi nhanh",
          "truc thuoc",
          "factory branch",
          "factory",
          "branch",
        ]);
        const name_content = pickCellValue(normalized, [
          "mo ta chuc nang",
          "noi dung chuc nang",
          "mo ta",
          "chuc nang",
          "ghi chu",
          "description",
          "name content",
        ]);

        let error: string | undefined;
        if (!id && !name) error = tr("Thiếu Mã & Tên phòng", "Missing ID & Name", "コード・名称不足");
        else if (!id) error = tr("Thiếu Mã phòng ban", "Missing Dept Code", "部署コード不足");
        else if (!name) error = tr("Thiếu Tên phòng ban", "Missing Dept Name", "部署名不足");

        return { rowNumber, id, name, factoryName, name_content, error };
      });

      setImportFileName(file.name);
      setImportRows(mapped);
      setImportResult(null);
      message.info(
        tr(
          `Đã đọc ${mapped.length} dòng từ "${file.name}". Kiểm tra trước khi bấm Nhập!`,
          `Loaded ${mapped.length} rows from "${file.name}". Review before importing!`,
          `「${file.name}」から${mapped.length}件を読み込みました。`
        )
      );
    } catch {
      message.error(tr("Không thể đọc file Excel. Vui lòng kiểm tra định dạng .xlsx / .xls / .csv", "Failed to read Excel file", "Excelファイルの読み込みに失敗しました"));
    }
    return false;
  };

  const handleConfirmImportDepts = async () => {
    const validRows = importRows.filter((r) => !r.error);
    if (validRows.length === 0) {
      message.warning(tr("Không có dòng hợp lệ nào để nhập!", "No valid rows to import!", "インポート可能な有効データがありません"));
      return;
    }
    setImporting(true);
    try {
      const res = await axiosClient.post("/departments/import", {
        rows: validRows.map((r) => ({
          rowNumber: r.rowNumber,
          id: r.id,
          name: r.name,
          factoryName: r.factoryName,
          name_content: r.name_content,
        })),
        updateExisting,
        autoCreateFactory,
      });
      const result: ImportDeptResult = res.data?.data;
      setImportResult(result);
      message.success(
        tr(
          `Hoàn tất nhập Excel: Tạo mới ${result.created}, Cập nhật ${result.updated}, Bỏ qua ${result.skipped}!`,
          `Import complete: Created ${result.created}, Updated ${result.updated}, Skipped ${result.skipped}!`,
          `インポート完了: 新規 ${result.created} / 更新 ${result.updated} / スキップ ${result.skipped}`
        )
      );
      fetchData();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr("Nhập Excel thất bại", "Import failed", "インポートに失敗しました"));
    } finally {
      setImporting(false);
    }
  };

  // --- FILTERED DATA ---
  const filteredDepts = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    return depts.filter((d) => {
      if (deptFactoryFilter && d.factoryId !== deptFactoryFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        (d.factory?.name || "").toLowerCase().includes(q) ||
        (d.name_content || "").toLowerCase().includes(q)
      );
    });
  }, [depts, deptSearch, deptFactoryFilter]);

  const filteredFactories = useMemo(() => {
    const q = factorySearch.trim().toLowerCase();
    if (!q) return factories;
    return factories.filter(
      (f) => f.name.toLowerCase().includes(q) || (f.address || "").toLowerCase().includes(q)
    );
  }, [factories, factorySearch]);

  // --- COLUMNS: DEPARTMENTS ---
  const deptColumns: ColumnsType<Department> = [
    {
      title: tr("Mã Phòng", "Dept Code", "部署コード"),
      dataIndex: "id",
      key: "id",
      width: 120,
      fixed: isCompactScreen ? undefined : "left",
      render: (id) => (
        <Tag color="blue" className="font-mono font-bold">
          {id}
        </Tag>
      ),
    },
    {
      title: tr("Tên Phòng Ban", "Department Name", "部署名"),
      dataIndex: "name",
      key: "name",
      width: 220,
      render: (text) => <span className="font-bold text-slate-700">{text}</span>,
    },
    {
      title: tr("Nhà máy / Chi nhánh", "Factory / Branch", "工場・拠点"),
      dataIndex: "factory",
      key: "factory",
      width: 190,
      render: (f) =>
        f ? (
          <Tag icon={<GlobalOutlined />} color="cyan" className="rounded-md">
            {f.name}
          </Tag>
        ) : (
          <Tag color="default">{tr("Chưa gán", "Unassigned", "未割当")}</Tag>
        ),
    },
    {
      title: tr("Nội dung / Chức năng", "Description / Function", "業務内容・役割"),
      dataIndex: "name_content",
      key: "name_content",
      width: 260,
      ellipsis: true,
      render: (text) => <span className="text-slate-500 italic">{text || "---"}</span>,
    },
    {
      title: tr("Nhân sự", "Staff", "所属人数"),
      key: "userCount",
      width: 120,
      align: "center",
      render: (_, record) => (
        <Tag color={record._count?.users ? "green" : "orange"}>
          {record._count?.users || 0} {tr("nhân viên", "employees", "名")}
        </Tag>
      ),
    },
    ...(canUpdateDept || canDeleteDept
      ? [
          {
            title: tr("Thao tác", "Actions", "操作"),
            key: "action",
            fixed: (isCompactScreen ? undefined : "right") as any,
            width: 110,
            align: "center" as const,
            render: (_: any, record: Department) => (
              <Space>
                {canUpdateDept && (
                  <Tooltip title={tr("Sửa", "Edit", "編集")}>
                    <Button
                      type="text"
                      icon={<EditOutlined className="text-blue-600" />}
                      onClick={() => {
                        setEditingDept(record);
                        deptForm.setFieldsValue(record);
                        setIsDeptModalOpen(true);
                      }}
                    />
                  </Tooltip>
                )}
                {canDeleteDept && (
                  <Tooltip title={tr("Xóa", "Delete", "削除")}>
                    <Button type="text" danger icon={<DeleteOutlined />} onClick={() => handleDeleteDept(record)} />
                  </Tooltip>
                )}
              </Space>
            ),
          },
        ]
      : []),
  ];

  // --- COLUMNS: FACTORIES ---
  const factoryColumns: ColumnsType<Factory> = [
    {
      title: tr("Tên Nhà máy / Chi nhánh", "Factory / Branch Name", "工場・拠点名"),
      dataIndex: "name",
      key: "name",
      width: 240,
      render: (text) => (
        <Space>
          <GlobalOutlined className="text-indigo-500" />
          <span className="font-bold text-slate-800">{text}</span>
        </Space>
      ),
    },
    {
      title: tr("Địa chỉ", "Address", "所在地"),
      dataIndex: "address",
      key: "address",
      width: 280,
      render: (addr) =>
        addr ? (
          <span className="text-slate-600">
            <EnvironmentOutlined className="mr-1 text-slate-400" />
            {addr}
          </span>
        ) : (
          <span className="text-slate-400 italic">---</span>
        ),
    },
    {
      title: tr("Phòng ban", "Departments", "部署数"),
      key: "deptCount",
      width: 120,
      align: "center",
      render: (_, record) => (
        <Tag color={(record._count?.departments || 0) > 0 ? "blue" : "default"}>
          {record._count?.departments || 0} {tr("phòng", "depts", "部署")}
        </Tag>
      ),
    },
    {
      title: tr("Nhân sự", "Employees", "社員数"),
      key: "userCount",
      width: 120,
      align: "center",
      render: (_, record) => (
        <Tag color={(record._count?.users || 0) > 0 ? "green" : "default"}>
          {record._count?.users || 0} {tr("người", "staff", "名")}
        </Tag>
      ),
    },
    {
      title: tr("Tài sản IT", "IT Assets", "IT資産"),
      key: "assetCount",
      width: 110,
      align: "center",
      render: (_, record) => <Tag color="geekblue">{record._count?.assets || 0}</Tag>,
    },
    {
      title: tr("Ngày tạo", "Created At", "作成日"),
      dataIndex: "createdAt",
      key: "createdAt",
      width: 150,
      render: (date) =>
        date ? (
          <span className="text-xs text-slate-400">
            <CalendarOutlined className="mr-1" />
            {dayjs(date).format("DD/MM/YYYY")}
          </span>
        ) : (
          "-"
        ),
    },
    ...(canUpdateFactory || canDeleteFactory
      ? [
          {
            title: tr("Thao tác", "Actions", "操作"),
            key: "action",
            fixed: (isCompactScreen ? undefined : "right") as any,
            width: 110,
            align: "center" as const,
            render: (_: any, record: Factory) => (
              <Space>
                {canUpdateFactory && (
                  <Tooltip title={tr("Sửa nhà máy / chi nhánh", "Edit Factory / Branch", "編集")}>
                    <Button
                      type="text"
                      icon={<EditOutlined className="text-blue-600" />}
                      onClick={() => openEditFactory(record)}
                    />
                  </Tooltip>
                )}
                {canDeleteFactory && (
                  <Tooltip title={tr("Xóa nhà máy / chi nhánh", "Delete Factory / Branch", "削除")}>
                    <Button type="text" danger icon={<DeleteOutlined />} onClick={() => handleDeleteFactory(record)} />
                  </Tooltip>
                )}
              </Space>
            ),
          },
        ]
      : []),
  ];

  const validImportCount = importRows.filter((r) => !r.error).length;

  return (
    <div className="bg-slate-50 min-h-screen p-3 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2 m-0">
            <ApartmentOutlined className="text-indigo-600" />{" "}
            {tr("Quản lý Cơ cấu Tổ chức (Phòng ban & Nhà máy)", "Organization Structure (Departments & Factories)", "組織構成管理（部署・工場）")}
          </h2>
          <span className="text-slate-500 text-sm">
            {tr(
              "Quản lý danh sách Nhà máy / Chi nhánh, Phòng ban và nhập hàng loạt từ Excel",
              "Manage Factories / Branches, Departments, and bulk Excel import",
              "工場・拠点および部署の管理、Excel一括インポートを行います"
            )}
          </span>
        </div>

        <Space wrap>
          {activeTab === "departments" ? (
            <>
              <Button
                icon={<FileExcelOutlined />}
                onClick={handleExportDepartmentsExcel}
                className="bg-emerald-600 text-white hover:!bg-emerald-700 hover:!text-white border-none"
              >
                {tr("Xuất Excel", "Export Excel", "Excel出力")}
              </Button>
              {canCreateDept && (
                <>
                  <Button
                    icon={<UploadOutlined />}
                    onClick={() => {
                      setImportRows([]);
                      setImportFileName("");
                      setImportResult(null);
                      setIsImportModalOpen(true);
                    }}
                  >
                    {tr("Nhập Excel", "Import Excel", "Excel取込")}
                  </Button>
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    className="bg-indigo-600 hover:bg-indigo-500 shadow-md"
                    onClick={() => {
                      setEditingDept(null);
                      deptForm.resetFields();
                      setIsDeptModalOpen(true);
                    }}
                  >
                    {tr("Thêm phòng ban", "Add Department", "部署を追加")}
                  </Button>
                </>
              )}
            </>
          ) : (
            canCreateFactory && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                className="bg-indigo-600 hover:bg-indigo-500 shadow-md"
                onClick={openAddFactory}
              >
                {tr("Thêm Nhà máy / Chi nhánh", "Add Factory / Branch", "工場・拠点を追加")}
              </Button>
            )
          )}
        </Space>
      </div>

      {/* Main Content with 2 Tabs */}
      <Card bordered={false} className="shadow-sm rounded-xl">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: "departments",
              label: (
                <span className="font-semibold">
                  <ApartmentOutlined /> {tr("Phòng ban", "Departments", "部署一覧")} ({depts.length})
                </span>
              ),
              children: (
                <div>
                  <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-4">
                    <Space wrap className="w-full sm:w-auto">
                      <Input
                        placeholder={tr("Tìm mã, tên phòng ban...", "Search dept code or name...", "部署コード・名称で検索...")}
                        prefix={<SearchOutlined className="text-slate-400" />}
                        value={deptSearch}
                        onChange={(e) => setDeptSearch(e.target.value)}
                        allowClear
                        className="rounded-lg w-full sm:w-72"
                      />
                      <Select
                        allowClear
                        placeholder={tr("Lọc theo Nhà máy / Chi nhánh", "Filter by Factory / Branch", "工場・拠点で絞込")}
                        value={deptFactoryFilter}
                        onChange={setDeptFactoryFilter}
                        style={{ minWidth: 210 }}
                        options={factories.map((f) => ({ label: f.name, value: f.id }))}
                      />
                    </Space>
                    <Button icon={<ReloadOutlined />} onClick={fetchData}>
                      {tr("Làm mới", "Refresh", "更新")}
                    </Button>
                  </div>

                  <Table
                    columns={deptColumns}
                    dataSource={filteredDepts}
                    rowKey="id"
                    loading={loading}
                    scroll={{ x: "max-content" }}
                    pagination={{ pageSize: 10, showSizeChanger: true }}
                    className="border border-slate-100 rounded-lg"
                  />
                </div>
              ),
            },
            {
              key: "factories",
              label: (
                <span className="font-semibold">
                  <GlobalOutlined /> {tr("Nhà máy / Chi nhánh", "Factories / Branches", "工場・拠点")} ({factories.length})
                </span>
              ),
              children: (
                <div>
                  <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-4">
                    <Input
                      placeholder={tr("Tìm tên hoặc địa chỉ nhà máy / chi nhánh...", "Search factory or address...", "工場名・住所で検索...")}
                      prefix={<SearchOutlined className="text-slate-400" />}
                      value={factorySearch}
                      onChange={(e) => setFactorySearch(e.target.value)}
                      allowClear
                      className="rounded-lg w-full sm:w-80"
                    />
                    <Button icon={<ReloadOutlined />} onClick={fetchData}>
                      {tr("Làm mới", "Refresh", "更新")}
                    </Button>
                  </div>

                  <Table
                    columns={factoryColumns}
                    dataSource={filteredFactories}
                    rowKey="id"
                    loading={loading}
                    scroll={{ x: "max-content" }}
                    pagination={{ pageSize: 10, showSizeChanger: true }}
                    className="border border-slate-100 rounded-lg"
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* MODAL PHÒNG BAN */}
      <Modal
        title={
          editingDept
            ? tr("Cập nhật thông tin phòng ban", "Update Department Info", "部署情報の更新")
            : tr("Tạo phòng ban mới", "Create New Department", "新規部署の作成")
        }
        open={isDeptModalOpen}
        onCancel={() => setIsDeptModalOpen(false)}
        onOk={() => deptForm.submit()}
        confirmLoading={savingDept}
        okText={tr("Lưu", "Save", "保存")}
        cancelText={tr("Hủy", "Cancel", "キャンセル")}
        width="min(96vw, 600px)"
        centered
      >
        <Form form={deptForm} layout="vertical" onFinish={handleDeptSubmit} className="mt-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Form.Item
              name="id"
              label={tr("Mã ID (Duy nhất)", "Department ID (Unique)", "部署ID（一意）")}
              rules={[{ required: true, message: tr("Vui lòng nhập mã phòng", "Please enter department code", "部署コードを入力してください") }]}
              tooltip={tr("Ví dụ: DEPT-IT, HR, KETOAN, 1100...", "e.g., DEPT-IT, HR, ACC...", "例：DEPT-IT、HR、ACCなど")}
            >
              <Input
                disabled={!!editingDept}
                className="uppercase font-mono input-uppercase"
                placeholder={tr("Mã phòng...", "Department code...", "部署コード...")}
              />
            </Form.Item>

            <Form.Item
              name="factoryId"
              label={tr("Trực thuộc Nhà máy / Chi nhánh", "Factory / Branch", "所属工場・拠点")}
              rules={[{ required: true, message: tr("Bắt buộc chọn nhà máy", "Factory is required", "工場を選択してください") }]}
            >
              <Select
                placeholder={tr("Chọn nhà máy / chi nhánh", "Select factory / branch", "工場・拠点を選択")}
                options={factories.map((f) => ({ label: f.name, value: f.id }))}
                notFoundContent={tr("Chưa có nhà máy — hãy tạo ở tab Nhà máy / Chi nhánh", "No factory yet", "工場データがありません")}
              />
            </Form.Item>
          </div>

          <Form.Item
            name="name"
            label={tr("Tên phòng ban", "Department Name", "部署名")}
            rules={[{ required: true, message: tr("Vui lòng nhập tên phòng ban", "Please enter department name", "部署名を入力してください") }]}
          >
            <Input
              placeholder={tr("Nhập tên đầy đủ (VD: Phòng Hành chính Nhân sự)", "Enter full name (e.g., Human Resources)", "正式名称を入力（例：人事総務部）")}
            />
          </Form.Item>

          <Form.Item name="name_content" label={tr("Mô tả / Chức năng nhiệm vụ", "Description / Responsibilities", "説明・業務内容")}>
            <Input.TextArea
              rows={3}
              placeholder={tr("Mô tả ngắn gọn chức năng của phòng ban này...", "Briefly describe responsibilities...", "主な業務内容を入力してください...")}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL NHÀ MÁY / CHI NHÁNH */}
      <Modal
        title={
          editingFactory
            ? tr(`Chỉnh sửa Nhà máy / Chi nhánh: ${editingFactory.name}`, `Edit Factory: ${editingFactory.name}`, `工場・拠点編集: ${editingFactory.name}`)
            : tr("Thêm Nhà máy / Chi nhánh mới", "Add New Factory / Branch", "工場・拠点を新規追加")
        }
        open={isFactoryModalOpen}
        onCancel={() => setIsFactoryModalOpen(false)}
        onOk={() => factoryForm.submit()}
        confirmLoading={savingFactory}
        okText={tr("Lưu", "Save", "保存")}
        cancelText={tr("Hủy", "Cancel", "キャンセル")}
        width="min(96vw, 540px)"
        centered
      >
        <Form form={factoryForm} layout="vertical" onFinish={handleFactorySubmit} className="mt-5">
          <Form.Item
            name="name"
            label={tr("Tên Nhà máy / Chi nhánh", "Factory / Branch Name", "工場・拠点名")}
            rules={[{ required: true, message: tr("Vui lòng nhập tên nhà máy / chi nhánh", "Required", "必須項目です") }]}
          >
            <Input placeholder={tr("VD: Nhà máy Vĩnh Lộc, Chi nhánh Hà Nội, Trụ sở chính...", "e.g., Main Plant, Hanoi Branch...", "例：本社工場、ハノイ支店...")} />
          </Form.Item>

          <Form.Item name="address" label={tr("Địa chỉ (tùy chọn)", "Address (optional)", "所在地（任意）")}>
            <Input.TextArea
              rows={3}
              placeholder={tr("Nhập địa chỉ nhà máy / chi nhánh...", "Enter factory / branch address...", "住所を入力してください...")}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL NHẬP EXCEL PHÒNG BAN */}
      <Modal
        title={
          <Space>
            <FileExcelOutlined className="text-emerald-600" />
            <span>{tr("Nhập danh sách Phòng ban từ file Excel", "Import Departments from Excel", "Excelから部署を一括インポート")}</span>
          </Space>
        }
        open={isImportModalOpen}
        onCancel={() => setIsImportModalOpen(false)}
        width="min(96vw, 860px)"
        centered
        footer={[
          <Button key="close" onClick={() => setIsImportModalOpen(false)}>
            {tr("Đóng", "Close", "閉じる")}
          </Button>,
          <Button
            key="import"
            type="primary"
            loading={importing}
            disabled={validImportCount === 0}
            icon={<UploadOutlined />}
            onClick={handleConfirmImportDepts}
          >
            {tr(`Tiến hành nhập (${validImportCount} dòng hợp lệ)`, `Import (${validImportCount} valid rows)`, `インポート実行 (${validImportCount}件)`)}
          </Button>,
        ]}
      >
        <div className="space-y-4 mt-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              {tr(
                "Bước 1: Tải file mẫu chuẩn (.xlsx), điền danh sách phòng ban rồi kéo thả vào ô bên dưới.",
                "Step 1: Download the .xlsx template, fill in departments, then upload below.",
                "ステップ1：テンプレート(.xlsx)をダウンロードして入力し、下部にアップロードしてください。"
              )}
            </div>
            <Button size="small" icon={<DownloadOutlined />} onClick={handleDownloadDeptTemplate}>
              {tr("Tải file mẫu Excel (.xlsx)", "Download Excel Template", "Excelテンプレートをダウンロード")}
            </Button>
          </div>

          <Upload.Dragger
            accept=".xlsx,.xls,.csv"
            maxCount={1}
            showUploadList={false}
            beforeUpload={handleParseDeptFile}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined className="text-indigo-500" />
            </p>
            <p className="ant-upload-text text-sm font-medium">
              {importFileName
                ? tr(`Đã chọn file: ${importFileName} (bấm để chọn file khác)`, `Selected: ${importFileName}`, `選択済み: ${importFileName}`)
                : tr("Kéo thả file Excel (.xlsx, .xls, .csv) vào đây hoặc bấm để chọn file", "Drag & drop Excel file here or click to browse", "Excelファイルをドラッグ＆ドロップまたはクリックして選択")}
            </p>
            <p className="ant-upload-hint text-xs">
              {tr(
                "Các cột hỗ trợ: Mã phòng ban | Tên phòng ban | Nhà máy / Chi nhánh | Mô tả / Chức năng",
                "Supported columns: Department Code | Department Name | Factory / Branch | Description",
                "対応列：部署コード | 部署名 | 工場・拠点 | 説明"
              )}
            </p>
          </Upload.Dragger>

          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Checkbox checked={autoCreateFactory} onChange={(e) => setAutoCreateFactory(e.target.checked)}>
              {tr("Tự động tạo Nhà máy / Chi nhánh nếu chưa có trong hệ thống", "Auto-create missing Factory / Branch", "未登録の工場・拠点を自動作成")}
            </Checkbox>
            <Checkbox checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)}>
              {tr("Cập nhật thông tin nếu Mã phòng ban đã tồn tại", "Update existing Department codes", "既存コードの部署情報を上書き更新")}
            </Checkbox>
          </div>

          {importResult && (
            <Alert
              type={importResult.errors.length > 0 ? "warning" : "success"}
              showIcon
              message={tr(
                `Kết quả nhập (${importResult.total} dòng): Tạo mới ${importResult.created} • Cập nhật ${importResult.updated} • Bỏ qua ${importResult.skipped}${importResult.factoriesCreated > 0 ? ` • Tạo mới ${importResult.factoriesCreated} nhà máy` : ""} • Lỗi ${importResult.errors.length}`,
                `Result (${importResult.total} rows): Created ${importResult.created} • Updated ${importResult.updated} • Skipped ${importResult.skipped} • Errors ${importResult.errors.length}`,
                `結果 (${importResult.total}件): 新規 ${importResult.created} ・ 更新 ${importResult.updated} ・ スキップ ${importResult.skipped} ・ エラー ${importResult.errors.length}`
              )}
              description={
                importResult.errors.length > 0 ? (
                  <ul className="m-0 pl-4 text-xs max-h-32 overflow-y-auto">
                    {importResult.errors.map((err, i) => (
                      <li key={i}>
                        {tr(`Dòng ${err.row} (${err.id}): ${err.reason}`, `Row ${err.row} (${err.id}): ${err.reason}`, `行 ${err.row} (${err.id}): ${err.reason}`)}
                      </li>
                    ))}
                  </ul>
                ) : undefined
              }
            />
          )}

          {importRows.length > 0 && (
            <>
              <Divider className="my-2" />
              <div className="text-xs font-semibold text-slate-600">
                {tr(
                  `Xem trước dữ liệu (${validImportCount}/${importRows.length} dòng hợp lệ):`,
                  `Preview (${validImportCount}/${importRows.length} valid rows):`,
                  `プレビュー (${validImportCount}/${importRows.length}件 有効):`
                )}
              </div>
              <Table
                size="small"
                rowKey="rowNumber"
                dataSource={importRows}
                pagination={{ pageSize: 6 }}
                scroll={{ x: "max-content" }}
                columns={[
                  { title: tr("Dòng", "Row", "行"), dataIndex: "rowNumber", width: 65, align: "center" },
                  {
                    title: tr("Mã phòng", "Code", "コード"),
                    dataIndex: "id",
                    width: 115,
                    render: (v) => (v ? <Tag color="blue" className="font-mono m-0">{v}</Tag> : <span className="text-red-500">---</span>),
                  },
                  { title: tr("Tên phòng ban", "Name", "部署名"), dataIndex: "name", width: 180 },
                  { title: tr("Nhà máy / Chi nhánh", "Factory", "工場・拠点"), dataIndex: "factoryName", width: 160 },
                  { title: tr("Mô tả", "Description", "説明"), dataIndex: "name_content", ellipsis: true },
                  {
                    title: tr("Trạng thái", "Check", "検証"),
                    width: 140,
                    render: (_: any, r: ParsedDeptRow) =>
                      r.error ? (
                        <Tag color="error" icon={<CloseCircleOutlined />} className="m-0">
                          {r.error}
                        </Tag>
                      ) : (
                        <Tag color="success" icon={<CheckCircleOutlined />} className="m-0">
                          {tr("Hợp lệ", "Valid", "有効")}
                        </Tag>
                      ),
                  },
                ]}
              />
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default DepartmentManagement;
