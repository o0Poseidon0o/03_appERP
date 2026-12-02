import React, { useState, useEffect } from 'react';
import { 
  Table, Card, Button, Input, Tag, Space, 
  Modal, Form, Select, Tooltip, Popconfirm, 
  App as AntdApp, Avatar, Divider, Checkbox, Tabs, Row, Col
} from 'antd';
import { 
  PlusOutlined, SearchOutlined, EditOutlined, 
  DeleteOutlined, ReloadOutlined, KeyOutlined, SafetyCertificateOutlined, UserOutlined,
  GlobalOutlined, FileExcelOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import * as XLSX from 'xlsx';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useHasPermission } from '../../hooks/useHasPermission';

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
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingUser(null); form.resetFields(); setSelectedPermissions([]); setIsModalOpen(true); }}>
                    {tr('Thêm nhân sự', 'Add User', '社員を追加')}
                  </Button>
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
    </div>
  );
};

export default UserManagement;