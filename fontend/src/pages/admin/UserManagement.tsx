import React, { useState, useEffect } from 'react';
import { 
  Table, Card, Button, Input, Tag, Space, 
  Modal, Form, Select, Tooltip, Popconfirm, 
  App as AntdApp, Avatar, Divider, Checkbox, Tabs, Row, Col, Upload, Alert
} from 'antd';
import { 
  PlusOutlined, SearchOutlined, EditOutlined, 
  DeleteOutlined, ReloadOutlined, KeyOutlined, SafetyCertificateOutlined, UserOutlined,
  GlobalOutlined, FileExcelOutlined, UploadOutlined, DownloadOutlined, InboxOutlined,
  CheckCircleOutlined, CloseCircleOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import * as XLSX from 'xlsx';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useHasPermission } from '../../hooks/useHasPermission';
import { parseFirstSheetRows, pickCellValue } from '../../utils/excelImportHelper';

// --- INTERFACE ---
interface User {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  roleId: string;
  departmentId: string;
  factoryId?: string; 
  role?: { id: string; name: string; };
  department?: { name: string };
  factory?: { name: string }; 
  userPermissions?: { permissionId: string }[];
}

interface PermissionItem {
  id: string;
  name: string;
  module: string;
}

interface ParsedUserRow {
  rowNumber: number;
  id: string;
  fullName: string;
  email: string;
  password: string;
  department: string;
  factory: string;
  role: string;
  isActive: string;
  error?: string;
}

interface ImportUsersResult {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  departmentsCreated: number;
  factoriesCreated: number;
  errors: Array<{ row: number; id: string; reason: string }>;
}

const UserManagement: React.FC = () => {
  const { message } = AntdApp.useApp();
  const { user: currentUser } = useAuth();
  const { tr, tRole, tModule, tPerm } = useLanguage();
  const { hasPermission } = useHasPermission();
  
  const canCreate = hasPermission('USER_CREATE'); 
  const canUpdate = hasPermission('USER_EDIT') || hasPermission('USER_UPDATE');
  const canDelete = hasPermission('USER_DELETE');

  // --- STATE ---
  const [users, setUsers] = useState<User[]>([]);
  const [rolesList, setRolesList] = useState<any[]>([]); 
  const [deptList, setDeptList] = useState<any[]>([]);
  const [factoryList, setFactoryList] = useState<any[]>([]); 
  const [allPermissions, setAllPermissions] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(false);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [searchText, setSearchText] = useState('');

  // Excel Import State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importRows, setImportRows] = useState<ParsedUserRow[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [defaultImportPwd, setDefaultImportPwd] = useState('123456');
  const [updateExistingUsers, setUpdateExistingUsers] = useState(false);
  const [autoCreateOrg, setAutoCreateOrg] = useState(true);
  const [autoGenerateEmail, setAutoGenerateEmail] = useState(true);
  const [importingUsers, setImportingUsers] = useState(false);
  const [importUsersResult, setImportUsersResult] = useState<ImportUsersResult | null>(null);
  
  const [form] = Form.useForm();

  // --- API CALLS ---
  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [usersRes, rolesRes, deptsRes, factsRes, permsRes] = await Promise.all([
        axiosClient.get('/users'),
        axiosClient.get('/roles'),
        axiosClient.get('/departments'),
        axiosClient.get('/factories'), 
        axiosClient.get('/users/permissions/all').catch(() => ({ data: { data: [] } }))
      ]);

      setUsers(usersRes.data?.data || usersRes.data || []);
      setRolesList(rolesRes.data?.data || rolesRes.data || []); 
      setDeptList(deptsRes.data?.data || deptsRes.data || []);
      setFactoryList(factsRes.data?.data || factsRes.data || []); 
      setAllPermissions(permsRes.data?.data || permsRes.data || []);
    } catch (error: any) {
      message.error(tr('Không thể tải dữ liệu hệ thống.', 'Unable to load system data.', 'システムデータを読み込めませんでした。'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const handleEdit = (record: User) => {
    setEditingUser(record);
    form.setFieldsValue({
      id: record.id,
      fullName: record.fullName,
      email: record.email,
      roleId: record.roleId, 
      departmentId: record.departmentId,
      factoryId: record.factoryId, 
      isActive: record.isActive,
      password: '' 
    });
    const currentPerms = record.userPermissions?.map(p => p.permissionId) || [];
    setSelectedPermissions(currentPerms);
    setIsModalOpen(true);
  };

  const handleSubmit = async (values: any) => {
    setLoading(true);
    try {
      if (editingUser) {
        await axiosClient.patch(`/users/${editingUser.id}`, values);
        await axiosClient.patch(`/users/${editingUser.id}/permissions`, {
          permissionIds: selectedPermissions
        });
        message.success(tr('Cập nhật nhân sự thành công', 'User updated successfully', '社員情報を更新しました'));
      } else {
        await axiosClient.post('/users', values);
        message.success(tr('Thêm mới thành công', 'User created successfully', '社員を新規登録しました'));
      }
      setIsModalOpen(false);
      fetchInitialData();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Thao tác thất bại', 'Operation failed', '操作に失敗しました'));
    } finally {
      setLoading(false);
    }
  };

  const groupedPermissions = allPermissions.reduce((acc, curr) => {
    const moduleName = curr.module || tr('KHÁC', 'OTHER', 'その他');
    if (!acc[moduleName]) acc[moduleName] = [];
    acc[moduleName].push(curr);
    return acc;
  }, {} as Record<string, PermissionItem[]>);

  const handleExportExcel = () => {
    const filtered = users.filter(
      u => u.fullName.toLowerCase().includes(searchText.toLowerCase()) || u.id.toLowerCase().includes(searchText.toLowerCase())
    );
    if (!filtered.length) {
      message.warning(tr('Không có dữ liệu nhân sự để xuất!', 'No user data available to export!', 'エクスポートする社員データがありません。'));
      return;
    }
    const rows = filtered.map((u, idx) => ({
      [tr('STT', 'No.', 'No.')]: idx + 1,
      [tr('Mã NV', 'Employee ID', '社員ID')]: u.id,
      [tr('Họ và tên', 'Full Name', '氏名')]: u.fullName,
      'Email': u.email,
      [tr('Nhà máy', 'Factory', '工場')]: u.factory?.name || tr('Chưa gán', 'Unassigned', '未割当'),
      [tr('Phòng ban', 'Department', '部署')]: u.department?.name || '',
      [tr('Vai trò', 'Role', '役割')]: u.role?.name || u.roleId,
      [tr('Trạng thái', 'Status', 'ステータス')]: u.isActive ? tr('Hoạt động', 'Active', '有効') : tr('Tạm khóa', 'Locked', '停止中')
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 24 },
      { wch: 28 },
      { wch: 18 },
      { wch: 22 },
      { wch: 18 },
      { wch: 14 }
    ];
    const wb = XLSX.utils.book_new();
    const sheetName = tr('Danh_Sach_Nhan_Su', 'User_List', '社員一覧');
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `${sheetName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    message.success(tr(`Đã xuất ${filtered.length} nhân sự ra file Excel!`, `Exported ${filtered.length} users to Excel!`, `${filtered.length}件の社員データをExcelに出力しました。`));
  };

  const handleDownloadUserTemplate = () => {
    const sampleDept = deptList[0]?.name || 'Phòng IT';
    const sampleFactory = factoryList[0]?.name || 'Trụ sở chính';
    const sampleRole = rolesList.find((r) => r.id === 'ROLE-USER')?.name || 'Nhân viên';

    const sampleRows = [
      {
        'Mã NV': 'NV001',
        'Họ và tên': 'Nguyễn Văn An',
        'Email': 'an.nguyen@congty.com',
        'Mật khẩu': '',
        'Phòng ban': sampleDept,
        'Nhà máy / Chi nhánh': sampleFactory,
        'Vai trò': sampleRole,
        'Trạng thái': 'Hoạt động',
      },
      {
        'Mã NV': 'NV002',
        'Họ và tên': 'Trần Thị Bình',
        'Email': 'binh.tran@congty.com',
        'Mật khẩu': '',
        'Phòng ban': deptList[1]?.name || sampleDept,
        'Nhà máy / Chi nhánh': factoryList[1]?.name || sampleFactory,
        'Vai trò': sampleRole,
        'Trạng thái': 'Hoạt động',
      },
    ];

    const wsTemplate = XLSX.utils.json_to_sheet(sampleRows);
    wsTemplate['!cols'] = [
      { wch: 14 },
      { wch: 24 },
      { wch: 26 },
      { wch: 16 },
      { wch: 24 },
      { wch: 24 },
      { wch: 18 },
      { wch: 14 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsTemplate, 'Mau_Nhap_Nhan_Su');

    // Sheet 2: Tham chiếu danh mục hiện có để tránh gõ sai chính tả
    const maxLen = Math.max(deptList.length, factoryList.length, rolesList.length, 1);
    const refRows = Array.from({ length: maxLen }, (_, i) => ({
      'Mã phòng ban': deptList[i]?.id || '',
      'Tên phòng ban': deptList[i]?.name || '',
      'Nhà máy / Chi nhánh': factoryList[i]?.name || '',
      'Mã vai trò': rolesList[i]?.id || '',
      'Tên vai trò': rolesList[i]?.name || '',
    }));
    const wsRef = XLSX.utils.json_to_sheet(refRows);
    wsRef['!cols'] = [{ wch: 16 }, { wch: 26 }, { wch: 26 }, { wch: 16 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, wsRef, 'Danh_Muc_Tham_Chieu');

    XLSX.writeFile(wb, 'Mau_Nhap_Nhan_Vien_ERP.xlsx');
    message.success(tr('Đã tải file mẫu Excel nhập Nhân sự!', 'Employee Excel template downloaded!', '社員インポート用Excelテンプレートをダウンロードしました'));
  };

  const handleParseUserFile = async (file: File) => {
    try {
      const parsed = await parseFirstSheetRows(file);
      if (parsed.length === 0) {
        message.warning(tr('File Excel không có dòng dữ liệu nào!', 'Excel file has no data rows!', 'Excelファイルにデータがありません'));
        return false;
      }

      const mapped: ParsedUserRow[] = parsed.map(({ rowNumber, normalized }) => {
        const id = pickCellValue(normalized, [
          'ma nv',
          'ma nhan vien',
          'employee id',
          'emp id',
          'user id',
          'id',
        ]);
        const fullName = pickCellValue(normalized, [
          'ho va ten',
          'ho ten',
          'ten nhan vien',
          'nhan vien',
          'full name',
          'fullname',
          'name',
        ]);
        const email = pickCellValue(normalized, ['email', 'mail', 'e mail']).toLowerCase();
        const password = pickCellValue(normalized, ['mat khau', 'password', 'pass']);
        const department = pickCellValue(normalized, [
          'phong ban',
          'ma phong ban',
          'ma phong',
          'bo phan',
          'department',
          'department id',
          'dept',
        ]);
        const factory = pickCellValue(normalized, [
          'nha may chi nhanh',
          'nha may',
          'chi nhanh',
          'khu vuc',
          'factory',
          'branch',
        ]);
        const role = pickCellValue(normalized, ['vai tro', 'chuc vu', 'quyen', 'role', 'role id']);
        const isActive = pickCellValue(normalized, ['trang thai', 'status', 'active', 'isactive']);

        let error: string | undefined;
        if (!id) error = tr('Thiếu Mã NV', 'Missing Employee ID', '社員ID不足');
        else if (!fullName) error = tr('Thiếu Họ và tên', 'Missing Full Name', '氏名不足');
        else if (!department) error = tr('Thiếu Phòng ban', 'Missing Department', '部署不足');

        return { rowNumber, id, fullName, email, password, department, factory, role, isActive, error };
      });

      setImportFileName(file.name);
      setImportRows(mapped);
      setImportUsersResult(null);
      message.info(
        tr(
          `Đã đọc ${mapped.length} nhân sự từ "${file.name}". Kiểm tra trước khi bấm Nhập!`,
          `Loaded ${mapped.length} employees from "${file.name}". Review before importing!`,
          `「${file.name}」から${mapped.length}名のデータを読み込みました。`
        )
      );
    } catch {
      message.error(tr('Không thể đọc file Excel. Vui lòng kiểm tra định dạng .xlsx / .xls / .csv', 'Failed to read Excel file', 'Excelファイルの読み込みに失敗しました'));
    }
    return false;
  };

  const handleConfirmImportUsers = async () => {
    const validRows = importRows.filter((r) => !r.error);
    if (validRows.length === 0) {
      message.warning(tr('Không có dòng hợp lệ nào để nhập!', 'No valid rows to import!', 'インポート可能な有効データがありません'));
      return;
    }
    if (defaultImportPwd.trim().length < 6) {
      message.warning(tr('Mật khẩu mặc định phải có ít nhất 6 ký tự!', 'Default password must be at least 6 characters!', '初期パスワードは6文字以上にしてください'));
      return;
    }

    setImportingUsers(true);
    try {
      const res = await axiosClient.post('/users/import', {
        rows: validRows.map((r) => ({
          rowNumber: r.rowNumber,
          id: r.id,
          fullName: r.fullName,
          email: r.email,
          password: r.password,
          department: r.department,
          factory: r.factory,
          role: r.role,
          isActive: r.isActive,
        })),
        defaultPassword: defaultImportPwd.trim(),
        updateExisting: updateExistingUsers,
        autoCreateOrg,
        autoGenerateEmail,
      });
      const result: ImportUsersResult = res.data?.data;
      setImportUsersResult(result);
      message.success(
        tr(
          `Hoàn tất nhập Nhân sự: Tạo mới ${result.created}, Cập nhật ${result.updated}, Bỏ qua ${result.skipped}!`,
          `Import complete: Created ${result.created}, Updated ${result.updated}, Skipped ${result.skipped}!`,
          `インポート完了: 新規 ${result.created} / 更新 ${result.updated} / スキップ ${result.skipped}`
        )
      );
      fetchInitialData();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Nhập Excel thất bại', 'Import failed', 'インポートに失敗しました'));
    } finally {
      setImportingUsers(false);
    }
  };

  const validImportUserCount = importRows.filter((r) => !r.error).length;

  const columns: ColumnsType<User> = [
    {
      title: tr('Mã NV', 'Employee ID', '社員ID'),
      dataIndex: 'id',
      key: 'id',
      width: 100,
      render: (text) => <span className="font-mono font-medium text-blue-600">{text}</span>
    },
    {
      title: tr('Nhân sự', 'Employee', '社員'),
      key: 'info',
      render: (_, record) => (
        <Space>
           <Avatar src={`https://ui-avatars.com/api/?name=${record.fullName}&background=random&color=fff`} />
           <div className="flex flex-col">
              <span className="font-semibold text-slate-700">{record.fullName}</span>
              <span className="text-xs text-slate-400">{record.email}</span>
           </div>
        </Space>
      ),
    },
    {
        title: tr('Khu vực làm việc', 'Workplace', '勤務地・部署'), 
        key: 'factory',
        render: (_, record) => (
            <Space direction="vertical" size={0}>
                {record.factory ? (
                    <Tag icon={<GlobalOutlined />} color="geekblue">{record.factory.name}</Tag>
                ) : <span className="text-xs text-gray-400 italic">{tr('Chưa gán', 'Unassigned', '未割当')}</span>}
                <span className="text-xs text-gray-500">{record.department?.name}</span>
            </Space>
        )
    },
    {
      title: tr('Vai trò', 'Role', '役割'),
      dataIndex: ['role', 'name'],
      render: (text: string, record) => (
        <Space direction="vertical" size={0}>
          <Tag icon={<SafetyCertificateOutlined />} color={text?.includes('Admin') || record.role?.id === 'ROLE-ADMIN' ? 'volcano' : 'cyan'}>
            {tRole(text || 'USER', record.role?.id)}
          </Tag>
          {record.userPermissions && record.userPermissions.length > 0 && (
            <Tag color="orange" style={{ marginTop: 4, fontSize: '10px' }}>+{record.userPermissions.length} {tr('quyền riêng', 'custom perms', '個別権限')}</Tag>
          )}
        </Space>
      )
    },
    {
      title: tr('Trạng thái', 'Status', 'ステータス'),
      dataIndex: 'isActive',
      render: (active: boolean) => (
        <Tag color={active ? 'success' : 'default'}>{active ? tr('Hoạt động', 'Active', '有効') : tr('Tạm khóa', 'Locked', '停止中')}</Tag>
      )
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      key: 'action',
      align: 'center',
      render: (_, record) => (
        <Space size="middle">
          {canUpdate && (
             <Tooltip title={tr('Chỉnh sửa thông tin & quyền hạn', 'Edit info & permissions', '情報・権限を編集')}>
                <Button type="text" className="text-blue-600" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
             </Tooltip>
          )}
          {canDelete && record.id !== 'ADMIN-01' && record.id !== currentUser?.id && (
            <Popconfirm
              title={tr('Xóa nhân sự này?', 'Delete this user?', 'この社員を削除しますか？')}
              okText={tr('Xóa', 'Delete', '削除')}
              cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
              onConfirm={() => axiosClient.delete(`/users/${record.id}`).then(() => fetchInitialData())}
            >
                <Button type="text" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="p-3 sm:p-5 bg-slate-50 min-h-screen">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
          <h2 className="text-lg sm:text-xl font-bold text-slate-800 m-0">{tr('Quản lý Nhân sự', 'User Management', '社員管理')}</h2>
          <div className="flex flex-wrap items-center gap-2">
              <Button 
                icon={<FileExcelOutlined />} 
                onClick={handleExportExcel}
                className="bg-green-600 text-white hover:!bg-green-700 hover:!text-white border-none"
              >
                {tr('Xuất Excel', 'Export Excel', 'Excel出力')}
              </Button>
              {canCreate && (
                  <>
                    <Button
                      icon={<UploadOutlined />}
                      onClick={() => {
                        setImportRows([]);
                        setImportFileName('');
                        setImportUsersResult(null);
                        setIsImportModalOpen(true);
                      }}
                    >
                      {tr('Nhập Excel', 'Import Excel', 'Excel取込')}
                    </Button>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingUser(null); form.resetFields(); setSelectedPermissions([]); setIsModalOpen(true); }}>
                      {tr('Thêm nhân sự', 'Add User', '社員を追加')}
                    </Button>
                  </>
              )}
          </div>
      </div>

      <Card bordered={false} className="shadow-sm border-none rounded-xl">
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-5">
             <Input 
                placeholder={tr('Tìm tên hoặc mã NV...', 'Search by name or employee ID...', '氏名または社員IDで検索...')} 
                prefix={<SearchOutlined className="text-slate-400" />} 
                className="w-full sm:w-72"
                allowClear
                onChange={e => setSearchText(e.target.value)}
             />
             <Button icon={<ReloadOutlined />} onClick={fetchInitialData}>{tr('Làm mới', 'Refresh', '更新')}</Button>
        </div>

        <Table 
          columns={columns} 
          dataSource={users.filter(u => u.fullName.toLowerCase().includes(searchText.toLowerCase()) || u.id.toLowerCase().includes(searchText.toLowerCase()))} 
          rowKey="id" 
          loading={loading} 
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      <Modal
        title={editingUser ? `${tr('Chỉnh sửa', 'Edit', '編集')}: ${editingUser.fullName}` : tr('Thêm nhân viên mới', 'Add New Employee', '新規社員登録')}
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={loading}
        width="min(96vw, 750px)"
        okText={tr('Lưu dữ liệu', 'Save', '保存')}
        cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Tabs defaultActiveKey="1" items={[
            {
              key: '1',
              label: <span><UserOutlined /> {tr('Thông tin chính', 'General Info', '基本情報')}</span>,
              children: (
                <div style={{ padding: '10px 0' }}>
                  <Row gutter={16}>
                    <Col xs={24} sm={12}>
                        {/* MÃ NV GIỮ NGUYÊN DISABLED VÌ LÀ KEY */}
                        <Form.Item name="id" label={tr('Mã NV', 'Employee ID', '社員ID')} rules={[{ required: true, message: tr('Vui lòng nhập mã NV', 'Please enter employee ID', '社員IDを入力してください') }]}><Input disabled={!!editingUser} /></Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                        {/* [ĐÃ SỬA] BỎ disabled={!!editingUser} ĐỂ CHO PHÉP SỬA EMAIL */}
                        <Form.Item name="email" label={tr('Email', 'Email', 'メールアドレス')} rules={[{ required: true, type: 'email' }]}><Input /></Form.Item>
                    </Col>
                  </Row>
                  <Form.Item name="fullName" label={tr('Họ tên', 'Full Name', '氏名')} rules={[{ required: true, message: tr('Vui lòng nhập họ tên', 'Please enter full name', '氏名を入力してください') }]}><Input /></Form.Item>
                  <Form.Item name="password" label={tr('Mật khẩu', 'Password', 'パスワード')}><Input.Password placeholder={editingUser ? tr('Để trống nếu không đổi', 'Leave blank to keep current', '変更しない場合は空欄') : tr('Nhập mật khẩu', 'Enter password', 'パスワードを入力')} /></Form.Item>
                  
                  <Row gutter={16}>
                    <Col xs={24} sm={12}>
                      <Form.Item name="departmentId" label={tr('Phòng ban (Chấm công/Lương)', 'Department (Attendance/Payroll)', '所属部署（勤怠・給与）')} rules={[{ required: true, message: tr('Vui lòng chọn phòng ban', 'Please select a department', '部署を選択してください') }]}>
                        <Select options={deptList.map(d => ({ label: d.name, value: d.id }))} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item name="roleId" label={tr('Vai trò (Chức năng)', 'Role (Permissions)', '役割（機能権限）')} rules={[{ required: true, message: tr('Vui lòng chọn vai trò', 'Please select a role', '役割を選択してください') }]}>
                        <Select options={rolesList.map(r => ({ label: tRole(r.name, r.id), value: r.id }))} />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Form.Item 
                    name="factoryId" 
                    label={
                        <Space>
                            <GlobalOutlined className="text-blue-500" /> 
                            <span>{tr('Nhà máy / Kho làm việc (Quan trọng cho duyệt phiếu)', 'Factory / Warehouse (Required for ticket approval)', '勤務工場・倉庫（承認フローに必要）')}</span>
                        </Space>
                    }
                    extra={tr('Chọn nhà máy mà nhân viên này thực tế đang làm việc. Các phiếu kho sẽ được lọc theo nhà máy này.', 'Select the factory where this employee actually works. Warehouse tickets will be filtered by this factory.', 'この社員が実際に勤務する工場を選択してください。倉庫伝票はこの工場でフィルタリングされます。')}
                  >
                    <Select 
                        allowClear 
                        placeholder={tr('Chọn nhà máy...', 'Select factory...', '工場を選択...')} 
                        options={factoryList.map(f => ({ label: f.name, value: f.id }))} 
                    />
                  </Form.Item>

                  <Form.Item name="isActive" label={tr('Trạng thái', 'Status', 'ステータス')} valuePropName="value" initialValue={true}>
                    <Select options={[{label: tr('Hoạt động', 'Active', '有効'), value: true}, {label: tr('Khóa', 'Locked', '停止'), value: false}]} />
                  </Form.Item>
                </div>
              )
            },
            {
              key: '2',
              label: <span><KeyOutlined /> {tr('Quyền ngoại lệ', 'Custom Permissions', '個別権限')}</span>,
              disabled: !editingUser,
              children: (
                <div style={{ padding: '10px 0', maxHeight: '400px', overflowY: 'auto' }}>
                  <div className="mb-4 px-3 py-2 rounded-md text-xs bg-orange-50 text-orange-800 border border-orange-200 dark:bg-orange-950/50 dark:text-orange-200 dark:border-orange-800/60">
                    {tr('Quyền được chọn tại đây sẽ được ', 'Permissions selected here will be ', 'ここで選択した権限は、現在の役割の権限に')}<b>{tr('cộng dồn', 'added', '追加')}</b>{tr(' vào quyền của Vai trò hiện tại.', ' on top of the current Role permissions.', 'されます。')}
                  </div>
                  <Checkbox.Group 
                    style={{ width: '100%' }} 
                    value={selectedPermissions} 
                    onChange={list => setSelectedPermissions(list as string[])}
                  >
                    {Object.entries(groupedPermissions).map(([module, perms]) => (
                      <div key={module} style={{ marginBottom: 16 }}>
                        <Divider orientation={"left" as any} plain>
                          <span className="text-blue-700 dark:text-blue-400 font-bold text-[11px] uppercase">{tModule(module)}</span>
                        </Divider>
                        <Row gutter={[16, 8]}>
                          {perms.map(p => (
                            <Col xs={24} sm={12} key={p.id}>
                              <Checkbox value={p.id}>{tPerm(p.name, p.id)}</Checkbox>
                            </Col>
                          ))}
                        </Row>
                      </div>
                    ))}
                  </Checkbox.Group>
                </div>
              )
            }
          ]} />
        </Form>
      </Modal>

      {/* MODAL NHẬP EXCEL NHÂN SỰ */}
      <Modal
        title={
          <Space>
            <FileExcelOutlined className="text-emerald-600" />
            <span>{tr('Nhập danh sách Nhân sự từ file Excel', 'Import Employees from Excel', 'Excelから社員を一括インポート')}</span>
          </Space>
        }
        open={isImportModalOpen}
        onCancel={() => setIsImportModalOpen(false)}
        width="min(96vw, 960px)"
        centered
        footer={[
          <Button key="close" onClick={() => setIsImportModalOpen(false)}>
            {tr('Đóng', 'Close', '閉じる')}
          </Button>,
          <Button
            key="import"
            type="primary"
            loading={importingUsers}
            disabled={validImportUserCount === 0}
            icon={<UploadOutlined />}
            onClick={handleConfirmImportUsers}
          >
            {tr(`Tiến hành nhập (${validImportUserCount} nhân sự hợp lệ)`, `Import (${validImportUserCount} valid rows)`, `インポート実行 (${validImportUserCount}名)`)}
          </Button>,
        ]}
      >
        <div className="space-y-4 mt-3">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              {tr(
                'Bước 1: Tải file mẫu (.xlsx) có sẵn sheet Danh mục Phòng ban / Nhà máy / Vai trò, điền danh sách nhân viên rồi chọn file bên dưới.',
                'Step 1: Download the .xlsx template (with reference sheet of Departments/Factories/Roles), fill in employees, then upload below.',
                'ステップ1：テンプレート(.xlsx)をダウンロードして社員情報を入力し、下部にアップロードしてください。'
              )}
            </div>
            <Button size="small" icon={<DownloadOutlined />} onClick={handleDownloadUserTemplate}>
              {tr('Tải file mẫu Excel (.xlsx)', 'Download Excel Template', 'Excelテンプレートをダウンロード')}
            </Button>
          </div>

          <Upload.Dragger
            accept=".xlsx,.xls,.csv"
            maxCount={1}
            showUploadList={false}
            beforeUpload={handleParseUserFile}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined className="text-indigo-500" />
            </p>
            <p className="ant-upload-text text-sm font-medium">
              {importFileName
                ? tr(`Đã chọn file: ${importFileName} (bấm để chọn file khác)`, `Selected: ${importFileName}`, `選択済み: ${importFileName}`)
                : tr('Kéo thả file Excel (.xlsx, .xls, .csv) vào đây hoặc bấm để chọn file', 'Drag & drop Excel file here or click to browse', 'Excelファイルをドラッグ＆ドロップまたはクリックして選択')}
            </p>
            <p className="ant-upload-hint text-xs">
              {tr(
                'Các cột hỗ trợ: Mã NV | Họ và tên | Email | Mật khẩu | Phòng ban | Nhà máy / Chi nhánh | Vai trò | Trạng thái',
                'Supported columns: Employee ID | Full Name | Email | Password | Department | Factory | Role | Status',
                '対応列：社員ID | 氏名 | メール | パスワード | 部署 | 工場 | 役割 | ステータス'
              )}
            </p>
          </Upload.Dragger>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-slate-700">
                {tr('Mật khẩu mặc định (khi cột Mật khẩu bỏ trống):', 'Default password (if blank in Excel):', '初期パスワード（空欄時）:')}
              </span>
              <Input
                size="small"
                value={defaultImportPwd}
                onChange={(e) => setDefaultImportPwd(e.target.value)}
                style={{ width: 160 }}
                placeholder="123456"
              />
              <span className="text-[11px] text-slate-400">
                {tr('(Nhân viên mới sẽ được yêu cầu đổi mật khẩu khi đăng nhập lần đầu)', '(New users will be prompted to change password on first login)', '（初回ログイン時にパスワード変更を求めます）')}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-1.5">
              <Checkbox checked={autoCreateOrg} onChange={(e) => setAutoCreateOrg(e.target.checked)}>
                {tr('Tự động tạo Phòng ban / Nhà máy mới nếu chưa có', 'Auto-create missing Departments / Factories', '未登録の部署・工場を自動作成')}
              </Checkbox>
              <Checkbox checked={autoGenerateEmail} onChange={(e) => setAutoGenerateEmail(e.target.checked)}>
                {tr('Tự sinh Email (<manv>@erp.local) nếu để trống', 'Auto-generate email (<id>@erp.local) if blank', 'メール空欄時は自動生成')}
              </Checkbox>
              <Checkbox checked={updateExistingUsers} onChange={(e) => setUpdateExistingUsers(e.target.checked)}>
                {tr('Cập nhật thông tin nếu Mã NV đã tồn tại', 'Update existing Employee IDs', '既存社員IDを上書き更新')}
              </Checkbox>
            </div>
          </div>

          {importUsersResult && (
            <Alert
              type={importUsersResult.errors.length > 0 ? 'warning' : 'success'}
              showIcon
              message={tr(
                `Kết quả nhập (${importUsersResult.total} dòng): Tạo mới ${importUsersResult.created} • Cập nhật ${importUsersResult.updated} • Bỏ qua ${importUsersResult.skipped}${importUsersResult.departmentsCreated > 0 ? ` • Tạo mới ${importUsersResult.departmentsCreated} phòng ban` : ''}${importUsersResult.factoriesCreated > 0 ? ` • Tạo mới ${importUsersResult.factoriesCreated} nhà máy` : ''} • Lỗi ${importUsersResult.errors.length}`,
                `Result (${importUsersResult.total} rows): Created ${importUsersResult.created} • Updated ${importUsersResult.updated} • Skipped ${importUsersResult.skipped} • Errors ${importUsersResult.errors.length}`,
                `結果 (${importUsersResult.total}件): 新規 ${importUsersResult.created} ・ 更新 ${importUsersResult.updated} ・ スキップ ${importUsersResult.skipped} ・ エラー ${importUsersResult.errors.length}`
              )}
              description={
                importUsersResult.errors.length > 0 ? (
                  <ul className="m-0 pl-4 text-xs max-h-36 overflow-y-auto">
                    {importUsersResult.errors.map((err, i) => (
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
                  `Xem trước dữ liệu (${validImportUserCount}/${importRows.length} dòng hợp lệ):`,
                  `Preview (${validImportUserCount}/${importRows.length} valid rows):`,
                  `プレビュー (${validImportUserCount}/${importRows.length}件 有効):`
                )}
              </div>
              <Table
                size="small"
                rowKey="rowNumber"
                dataSource={importRows}
                pagination={{ pageSize: 6 }}
                scroll={{ x: 'max-content' }}
                columns={[
                  { title: tr('Dòng', 'Row', '行'), dataIndex: 'rowNumber', width: 60, align: 'center' },
                  {
                    title: tr('Mã NV', 'ID', 'ID'),
                    dataIndex: 'id',
                    width: 100,
                    render: (v) => (v ? <span className="font-mono font-semibold text-blue-600">{v}</span> : <span className="text-red-500">---</span>),
                  },
                  { title: tr('Họ và tên', 'Full Name', '氏名'), dataIndex: 'fullName', width: 165 },
                  {
                    title: 'Email',
                    dataIndex: 'email',
                    width: 185,
                    render: (v, r) =>
                      v ? (
                        <span className="text-xs">{v}</span>
                      ) : autoGenerateEmail && r.id ? (
                        <span className="text-xs text-slate-400 italic">
                          {r.id.toLowerCase().replace(/[^a-z0-9._-]/g, '')}@erp.local
                        </span>
                      ) : (
                        <span className="text-xs text-red-500">{tr('Thiếu email', 'Missing', '未入力')}</span>
                      ),
                  },
                  { title: tr('Phòng ban', 'Dept', '部署'), dataIndex: 'department', width: 150 },
                  { title: tr('Nhà máy', 'Factory', '工場'), dataIndex: 'factory', width: 140 },
                  {
                    title: tr('Vai trò', 'Role', '役割'),
                    dataIndex: 'role',
                    width: 115,
                    render: (v) => v || <span className="text-xs text-slate-400">{tr('Nhân viên', 'User', '社員')}</span>,
                  },
                  {
                    title: tr('Kiểm tra', 'Check', '検証'),
                    width: 135,
                    render: (_: any, r: ParsedUserRow) =>
                      r.error ? (
                        <Tag color="error" icon={<CloseCircleOutlined />} className="m-0">
                          {r.error}
                        </Tag>
                      ) : (
                        <Tag color="success" icon={<CheckCircleOutlined />} className="m-0">
                          {tr('Hợp lệ', 'Valid', '有効')}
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

export default UserManagement;