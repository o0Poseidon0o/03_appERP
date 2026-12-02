import React, { useState, useEffect, useMemo } from 'react';
import { 
  Card, List, Checkbox, Button, 
  App as AntdApp, Empty, 
  Tag, Modal, Form, Input, Row, Col 
} from 'antd';
import { 
  SafetyCertificateOutlined, PlusOutlined, 
  SaveOutlined, CheckSquareOutlined
} from '@ant-design/icons';
import axiosClient from '../../api/axiosClient'; 
import { useLanguage } from '../../contexts/LanguageContext';

// --- INTERFACES ---
interface Permission {
  id: string;
  name: string;
  module: string;
}

interface RolePermissionRelation {
  permission: {
    id: string;
    name?: string;
    module?: string;
  };
}

interface Role {
  id: string;
  name: string;
  description?: string;
  permissions: RolePermissionRelation[]; 
  permissionIds: string[];
  userCount: number;
}

interface RoleApiResponse {
  id: string;
  name: string;
  description?: string;
  permissions: RolePermissionRelation[];
  _count?: { users: number };
}

const RoleManagement: React.FC = () => {
  const { message } = AntdApp.useApp();
  const { tr, tRole, tModule, tPerm } = useLanguage();
  
  const [roles, setRoles] = useState<Role[]>([]);
  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // --- API CALLS ---
  const fetchData = async () => {
    setLoading(true);
    try {
      // Gọi song song danh sách Role và tất cả Quyền hệ thống
      const [rolesRes, permsRes] = await Promise.all([
        axiosClient.get('/roles'),
        axiosClient.get('/users/permissions/all') // Sử dụng endpoint dùng chung đã thống nhất
      ]);

      const rawPerms = permsRes.data?.data || permsRes.data || [];
      setAllPermissions(Array.isArray(rawPerms) ? rawPerms : []);

      const rawRoles = rolesRes.data?.data || rolesRes.data || [];
      if (Array.isArray(rawRoles)) {
        const safeRoles = rawRoles.map((r: RoleApiResponse) => {
          const pIds = r.permissions
            ?.map((p) => p?.permission?.id)
            .filter((id): id is string => !!id) || [];
            
          return {
            ...r,
            permissionIds: pIds,
            userCount: r._count?.users || 0
          };
        });
        setRoles(safeRoles);

        // Mặc định chọn Role đầu tiên nếu chưa chọn cái nào
        if (safeRoles.length > 0 && !selectedRole) {
          setSelectedRole(safeRoles[0]);
        } else if (selectedRole) {
          const updatedSelected = safeRoles.find(sr => sr.id === selectedRole.id);
          if (updatedSelected) setSelectedRole(updatedSelected);
        }
      }
    } catch (error) {
      message.error(tr('Lỗi tải dữ liệu hệ thống', 'Failed to load system data', 'システムデータの読み込みに失敗しました'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Nhóm quyền theo Module bằng useMemo để tối ưu hiệu năng
  const groupedPermissions = useMemo(() => {
    return allPermissions.reduce((acc, curr) => {
      const mod = curr.module || tr('KHÁC', 'OTHER', 'その他');
      if (!acc[mod]) acc[mod] = [];
      acc[mod].push(curr);
      return acc;
    }, {} as Record<string, Permission[]>);
  }, [allPermissions, tr]);

  // --- HANDLERS ---
  const handlePermissionChange = (modulePermIds: string[], currentModuleAllIds: string[]) => {
    if (!selectedRole) return;

    // Giữ lại các quyền thuộc các module khác
    const otherModulePermIds = selectedRole.permissionIds.filter(
      id => !currentModuleAllIds.includes(id)
    );

    // Hợp nhất với danh sách quyền mới của module hiện tại
    const newPermissionIds = [...otherModulePermIds, ...modulePermIds];

    const updated = { ...selectedRole, permissionIds: newPermissionIds };
    setSelectedRole(updated);
    setRoles(prev => prev.map(r => r.id === updated.id ? updated : r));
  };

  const handleSelectAllInModule = (moduleIds: string[]) => {
    if (!selectedRole) return;
    
    // Thêm những ID còn thiếu vào danh sách đang chọn
    const missingIds = moduleIds.filter(id => !selectedRole.permissionIds.includes(id));
    const newPermissionIds = [...selectedRole.permissionIds, ...missingIds];

    const updated = { ...selectedRole, permissionIds: newPermissionIds };
    setSelectedRole(updated);
    setRoles(prev => prev.map(r => r.id === updated.id ? updated : r));
  };

  const handleSave = async () => {
    if (!selectedRole) return;
    setSaving(true);
    try {
      await axiosClient.patch(`/roles/${selectedRole.id}`, {
        name: selectedRole.name,
        description: selectedRole.description,
        permissionIds: selectedRole.permissionIds
      });
      message.success(tr(`Đã cập nhật vai trò ${selectedRole.name} thành công`, `Role "${selectedRole.name}" updated successfully`, `役割「${selectedRole.name}」を更新しました`));
    } catch (error) {
      message.error(tr('Lỗi lưu dữ liệu', 'Failed to save data', 'データの保存に失敗しました'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRole = async (values: { id: string, name: string }) => {
    try {
      await axiosClient.post('/roles', { ...values, permissionIds: [] });
      message.success(tr('Tạo vai trò mới thành công', 'New role created successfully', '新しい役割を作成しました'));
      setIsModalOpen(false);
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || tr('Mã vai trò đã tồn tại', 'Role ID already exists', 'この役割IDは既に存在します'));
    }
  };

  return (
    <div className="min-h-[calc(100vh-100px)] flex flex-col bg-slate-50 p-3 sm:p-5 rounded-xl">
      <div className="mb-4 flex flex-wrap justify-between items-center gap-2">
        <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2 m-0 text-slate-800">
          <SafetyCertificateOutlined className="text-indigo-600" /> 
          {tr('Thiết lập Phân quyền Role', 'Role & Permission Setup', '役割・権限設定')}
        </h2>
        {selectedRole && (
          <Tag color="indigo" className="px-3 py-1 border-none shadow-sm">
            {tr('Cấu hình cho:', 'Configuring:', '設定対象:')} <b>{tRole(selectedRole.name, selectedRole.id)}</b>
          </Tag>
        )}
      </div>

      <div className="flex flex-col lg:flex-row gap-4 lg:gap-6 flex-1 min-h-0">
        {/* CỘT DANH SÁCH ROLE */}
        <Card 
          title={tr('Vai trò hiện có', 'Existing Roles', '既存の役割')} 
          className="w-full lg:w-1/4 shadow-sm border-none rounded-xl max-h-64 lg:max-h-none flex flex-col"
          extra={<Button type="link" onClick={() => setIsModalOpen(true)} icon={<PlusOutlined />}>{tr('Thêm', 'Add', '追加')}</Button>}
          styles={{ body: { padding: 0, overflowY: 'auto' } }}
        >
          <List
            dataSource={roles}
            loading={loading}
            renderItem={(item) => (
              <div 
                onClick={() => setSelectedRole(item)}
                className={`p-3 sm:p-4 cursor-pointer border-b border-slate-50 transition-all hover:bg-slate-50 ${selectedRole?.id === item.id ? 'bg-indigo-50 border-r-4 border-r-indigo-500' : ''}`}
              >
                <div className="font-bold text-slate-700">{tRole(item.name, item.id)}</div>
                <div className="text-xs text-slate-400 flex justify-between mt-1 italic">
                  <span>ID: {item.id}</span>
                  <span className="text-indigo-500">{item.permissionIds.length} {tr('quyền', 'permissions', '件の権限')}</span>
                </div>
              </div>
            )}
          />
        </Card>

        {/* CỘT CHI TIẾT QUYỀN */}
        <Card 
          className="flex-1 shadow-sm border-none rounded-xl"
          title={selectedRole ? tr('Ma trận quyền hạn chi tiết', 'Detailed Permission Matrix', '詳細権限マトリクス') : tr('Chưa chọn vai trò', 'No role selected', '役割が未選択です')} 
          extra={
            <Button 
              type="primary" 
              icon={<SaveOutlined />} 
              loading={saving} 
              onClick={handleSave} 
              disabled={!selectedRole || selectedRole.id === 'ROLE-ADMIN'}
              className="rounded-lg"
            >
              {tr('Lưu cấu hình', 'Save Configuration', '設定を保存')}
            </Button>
          } 
          styles={{ body: { overflowY: 'auto' } }}
        >
          {!selectedRole ? (
            <Empty className="mt-20" description={tr('Vui lòng chọn một vai trò bên trái', 'Please select a role from the left list', '左の一覧から役割を選択してください')} />
          ) : (
            <div className="pb-10">
              {Object.entries(groupedPermissions).map(([mod, perms]) => {
                const moduleIds = perms.map(p => p.id);
                const isAllSelected = moduleIds.every(id => selectedRole.permissionIds.includes(id));

                return (
                  <div key={mod} className="mb-4 sm:mb-6 p-3 sm:p-5 border border-slate-100 rounded-xl bg-white shadow-sm">
                    <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                      <Tag color="blue" className="font-bold border-none px-3 uppercase text-[10px] tracking-wider">{tModule(mod)}</Tag>
                      <Button 
                        size="small" 
                        type="dashed" 
                        icon={<CheckSquareOutlined />}
                        onClick={() => handleSelectAllInModule(moduleIds)}
                        disabled={isAllSelected || selectedRole.id === 'ROLE-ADMIN'}
                        className="text-[11px]"
                      >
                        {tr(`Chọn nhanh tất cả ${tModule(mod)}`, `Select all ${tModule(mod)}`, `${tModule(mod)}をすべて選択`)}
                      </Button>
                    </div>
                    
                    <Checkbox.Group 
                      className="w-full"
                      value={selectedRole.permissionIds}
                      onChange={(checked) => handlePermissionChange(checked as string[], moduleIds)}
                      disabled={selectedRole.id === 'ROLE-ADMIN'}
                    >
                      <Row gutter={[16, 12]}>
                        {perms.map((p: Permission) => (
                          <Col xs={24} sm={12} xl={8} key={p.id}>
                            <Checkbox value={p.id} className="text-slate-600 text-sm">
                              {tPerm(p.name, p.id)}
                            </Checkbox>
                          </Col>
                        ))}
                      </Row>
                    </Checkbox.Group>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Modal 
        open={isModalOpen} 
        onCancel={() => setIsModalOpen(false)} 
        footer={null} 
        title={tr('Tạo Vai trò (Role) mới', 'Create New Role', '新規役割の作成')} 
        destroyOnClose
        centered
      >
        <Form onFinish={handleCreateRole} layout="vertical" className="mt-4">
          <Form.Item name="id" label={tr('Mã vai trò (ID)', 'Role ID', '役割ID')} rules={[{required: true, message: tr('Ví dụ: ROLE_ACCOUNTANT', 'e.g., ROLE_ACCOUNTANT', '例：ROLE_ACCOUNTANT')}]}>
            <Input placeholder={tr('ID viết hoa, không dấu, dùng gạch dưới', 'Uppercase letters and underscores only', '半角英大文字とアンダースコアのみ使用')} className="font-mono" />
          </Form.Item>
          <Form.Item name="name" label={tr('Tên hiển thị', 'Display Name', '表示名')} rules={[{required: true, message: tr('Ví dụ: Kế toán viên', 'e.g., Accountant', '例：経理担当')}]}>
            <Input placeholder={tr('Nhập tên gọi vai trò', 'Enter role display name', '役割の表示名を入力してください')} />
          </Form.Item>
          <Button type="primary" htmlType="submit" block size="large" className="mt-4 rounded-lg">{tr('Xác nhận tạo', 'Create Role', '作成する')}</Button>
        </Form>
      </Modal>
    </div>
  );
};

export default RoleManagement;