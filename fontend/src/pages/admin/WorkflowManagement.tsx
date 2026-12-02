import React, { useState, useEffect } from 'react';
import { 
  Table, Card, Button, Modal, Form, Input, Select, 
  Switch, Space, Tag, Popconfirm, Tooltip, Row, Col, 
  Typography, Steps, Divider, App as AntdApp 
} from 'antd';
import { 
  PlusOutlined, EditOutlined, DeleteOutlined, LockOutlined, SettingOutlined,
  CheckCircleFilled,  AppstoreAddOutlined
} from '@ant-design/icons';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../contexts/LanguageContext';

const { Title, Text } = Typography;
const { Option } = Select;

interface WorkflowStep {
  id?: string;
  name: string;
  order: number;
  approverType: 'ROLE' | 'SPECIFIC_USER' | 'CREATOR';
  roleId?: string;
  specificUserId?: string;
  role?: { name: string };
}

interface Workflow {
  id: string;
  name: string;
  code: string;
  targetType: string;
  description?: string;
  isActive: boolean;
  steps: WorkflowStep[];
  allowedInitiatorRoles?: string[];
}

const WorkflowManagement: React.FC = () => {
  const { message } = AntdApp.useApp();
  const { tr, tRole } = useLanguage();
  const [form] = Form.useForm();

  const workflowTypes = [
    { label: tr('Quản lý Kho (Stock)', 'Inventory Management (Stock)', '在庫管理 (Stock)'), shortLabel: tr('Quản lý Kho', 'Inventory', '在庫管理'), value: 'STOCK', color: 'blue', icon: '📦' },
    { label: tr('Nghỉ phép / Nhân sự', 'Leave / HR', '休暇・人事'), shortLabel: tr('Nghỉ phép / Nhân sự', 'Leave / HR', '休暇・人事'), value: 'LEAVE_REQUEST', color: 'green', icon: '📅' },
    { label: tr('Thu chi / Kế toán', 'Finance / Accounting', '収支・経理'), shortLabel: tr('Thu chi / Kế toán', 'Finance / Accounting', '収支・経理'), value: 'FINANCE', color: 'gold', icon: '💰' },
    { label: tr('Hành chính chung', 'General Administration', '一般総務'), shortLabel: tr('Hành chính chung', 'General Admin', '一般総務'), value: 'GENERAL', color: 'purple', icon: '📝' },
  ];

  // --- STATE ---
  const [loading, setLoading] = useState(false);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // --- FETCH DATA ---
  const fetchData = async () => {
    setLoading(true);
    try {
      const [resWf, resRoles, resUsers] = await Promise.all([
        axiosClient.get('/workflows'),
        axiosClient.get('/roles'),
        axiosClient.get('/users')
      ]);
      setWorkflows(resWf.data.data);
      setRoles(resRoles.data.data);
      setUsers(resUsers.data.data);
    } catch (error) {
      message.error(tr('Lỗi tải dữ liệu hệ thống', 'Failed to load system data', 'システムデータの読み込みに失敗しました'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --- HANDLERS ---
  const handleEdit = (record: Workflow) => {
    setEditingId(record.id);
    form.setFieldsValue({
      ...record,
      steps: record.steps.sort((a, b) => a.order - b.order),
      allowedInitiatorRoles: record.allowedInitiatorRoles || [] 
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await axiosClient.delete(`/workflows/${id}`);
      message.success(tr('Đã xóa quy trình', 'Workflow deleted', 'ワークフローを削除しました'));
      fetchData();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Không thể xóa', 'Unable to delete', '削除できませんでした'));
    }
  };

  const handleFinish = async (values: any) => {
    const formattedSteps = values.steps?.map((step: any, index: number) => ({
      ...step,
      order: index + 1
    })) || [];

    const payload = { 
        ...values, 
        steps: formattedSteps,
        allowedInitiatorRoles: values.allowedInitiatorRoles || []
    };

    try {
      if (editingId) {
        await axiosClient.put(`/workflows/${editingId}`, payload);
        message.success(tr('Cập nhật thành công', 'Updated successfully', '更新しました'));
      } else {
        await axiosClient.post('/workflows', payload);
        message.success(tr('Tạo mới thành công', 'Created successfully', '新規作成しました'));
      }
      setIsModalOpen(false);
      form.resetFields();
      setEditingId(null);
      fetchData();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Lỗi lưu dữ liệu', 'Failed to save data', 'データの保存に失敗しました'));
    }
  };

  // --- COLUMNS ---
  const columns = [
    {
      title: tr('Tên quy trình', 'Workflow Name', 'ワークフロー名'),
      dataIndex: 'name',
      width: 280,
      render: (text: string, record: Workflow) => (
        <div className="flex flex-col">
          <span className="font-semibold text-slate-700 text-base">{text}</span>
          <span className="text-xs text-slate-400 mt-1">{record.description || tr('Chưa có mô tả', 'No description', '説明なし')}</span>
        </div>
      )
    },
    {
        title: tr('Loại', 'Type', '種別'),
        dataIndex: 'targetType',
        width: 180,
        render: (type: string) => {
            const found = workflowTypes.find(t => t.value === type);
            return (
                <Tag color={found?.color || 'default'} className="px-2 py-1 rounded-md border-0 bg-opacity-10 font-medium flex items-center w-fit gap-1">
                    <span>{found?.icon}</span> {found ? found.shortLabel : type}
                </Tag>
            );
        }
    },
    {
        title: tr('Phạm vi (Role)', 'Scope (Role)', '適用範囲（役割）'),
        dataIndex: 'allowedInitiatorRoles',
        width: 200,
        render: (roleIds: string[]) => {
            if (!roleIds || roleIds.length === 0) return <Tag className="rounded-full px-3" icon={<CheckCircleFilled />} color="success">{tr('Công khai', 'Public', '全員対象')}</Tag>;
            return (
                <div className="flex flex-wrap gap-1">
                    {roleIds.map(rid => {
                        const r = roles.find(role => role.id === rid);
                        return <Tag key={rid} className="rounded-full" color="geekblue">{tRole(r?.name || rid, rid)}</Tag>;
                    })}
                </div>
            );
        }
    },
    {
      title: tr('Các bước duyệt', 'Approval Steps', '承認ステップ'),
      dataIndex: 'steps',
      render: (steps: WorkflowStep[]) => (
        <div className="py-2 min-w-[200px]">
            <Steps 
            size="small" 
            current={steps.length} 
            progressDot 
            items={steps.map(s => ({ 
                title: <span className="text-xs font-medium text-slate-600">{s.name}</span>,
            }))} 
            />
        </div>
      )
    },
    {
      title: tr('Trạng thái', 'Status', 'ステータス'),
      dataIndex: 'isActive',
      width: 100,
      align: 'center' as const,
      render: (active: boolean) => active 
        ? <Tag color="success" className="px-2 rounded-md">{tr('Bật', 'Active', '有効')}</Tag> 
        : <Tag color="error" className="px-2 rounded-md">{tr('Tắt', 'Inactive', '無効')}</Tag>
    },
    {
      title: '',
      width: 100,
      align: 'right' as const,
      render: (_: any, record: Workflow) => (
        <Space>
          <Tooltip title={tr('Chỉnh sửa', 'Edit', '編集')}>
            <Button type="text" className="text-blue-600 hover:bg-blue-50 hover:text-blue-700" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
          </Tooltip>
          <Popconfirm title={tr('Bạn có chắc muốn xóa?', 'Are you sure you want to delete?', '本当に削除してもよろしいですか？')} onConfirm={() => handleDelete(record.id)} okText={tr('Xóa', 'Delete', '削除')} cancelText={tr('Hủy', 'Cancel', 'キャンセル')} okButtonProps={{ danger: true }}>
            <Tooltip title={tr('Xóa', 'Delete', '削除')}>
                <Button type="text" className="text-slate-400 hover:text-red-500 hover:bg-red-50" icon={<DeleteOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="p-6 bg-slate-50 min-h-screen">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
            <Title level={3} className="!mb-1 !text-slate-800 flex items-center gap-2">
                <AppstoreAddOutlined className="text-blue-600" /> {tr('Cấu hình Workflow', 'Workflow Configuration', 'ワークフロー設定')}
            </Title>
            <Text type="secondary" className="text-slate-500">{tr('Thiết lập quy trình duyệt động cho các nghiệp vụ trong hệ thống', 'Configure dynamic approval workflows for business operations', '社内業務向けの動的承認ワークフローを設定します')}</Text>
        </div>
        <Button 
          type="primary" 
          icon={<PlusOutlined />} 
          size="large"
          className="bg-blue-600 hover:bg-blue-500 shadow-lg shadow-blue-200 border-none px-6 h-10 rounded-lg flex items-center"
          onClick={() => { setEditingId(null); form.resetFields(); setIsModalOpen(true); }}
        >
          {tr('Tạo quy trình mới', 'Create Workflow', '新規ワークフロー作成')}
        </Button>
      </div>

      {/* TABLE SECTION */}
      <Card bordered={false} className="shadow-lg shadow-slate-200/50 rounded-xl overflow-hidden border border-slate-100">
        <Table 
          dataSource={workflows} 
          columns={columns} 
          rowKey="id" 
          loading={loading} 
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          rowClassName="hover:bg-slate-50 transition-colors cursor-pointer group"
        />
      </Card>

      {/* --- MODAL BUILDER (SỬ DỤNG TAILWIND ĐỂ LAYOUT) --- */}
      <Modal
        title={
            <div className="flex items-center gap-3 text-lg sm:text-xl font-semibold text-slate-800 pb-4 border-b border-slate-100 mb-4">
                <div className={`p-2 rounded-lg ${editingId ? 'bg-orange-100 text-orange-600' : 'bg-blue-100 text-blue-600'}`}>
                    {editingId ? <EditOutlined /> : <PlusOutlined />}
                </div>
                {editingId ? tr('Chỉnh sửa quy trình', 'Edit Workflow', 'ワークフローの編集') : tr('Thiết lập quy trình mới', 'Create New Workflow', '新規ワークフローの設定')}
            </div>
        }
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        width="min(96vw, 900px)"
        maskClosable={false}
        className="top-5 !pb-0"
        styles={{ body: { padding: '0 16px 20px' } }}
      >
        <Form form={form} layout="vertical" onFinish={handleFinish} initialValues={{ isActive: true, targetType: 'STOCK', allowedInitiatorRoles: [] }}>
          
          {/* 1. THÔNG TIN CHUNG */}
          <div className="bg-slate-50 p-4 sm:p-5 rounded-xl border border-slate-200 mb-6">
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                <SettingOutlined /> {tr('Thông tin cơ bản', 'Basic Information', '基本情報')}
            </div>
            
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item name="name" label={<span className="font-medium text-slate-600">{tr('Tên quy trình', 'Workflow Name', 'ワークフロー名')}</span>} rules={[{ required: true, message: tr('Vui lòng nhập tên', 'Please enter a name', '名称を入力してください') }]}>
                  <Input size="large" placeholder={tr('Vd: Xuất kho Nguyên vật liệu', 'e.g., Raw Material Stock Export', '例：原材料出庫申請')} className="rounded-lg" />
                </Form.Item>
              </Col>
              <Col xs={16} md={8}>
                <Form.Item name="code" label={<span className="font-medium text-slate-600">{tr('Mã quy trình (Unique)', 'Workflow Code (Unique)', 'ワークフローコード（一意）')}</span>} rules={[{ required: true, message: tr('Vui lòng nhập mã', 'Please enter a code', 'コードを入力してください') }]}>
                  <Input size="large" placeholder={tr('Vd: WF_EXPORT_NVL', 'e.g., WF_EXPORT_MAT', '例：WF_EXPORT_MAT')} disabled={!!editingId} className="font-mono text-slate-600 bg-slate-100 rounded-lg" />
                </Form.Item>
              </Col>
              <Col xs={8} md={4}>
                <Form.Item name="isActive" label={<span className="font-medium text-slate-600">{tr('Kích hoạt', 'Active', '有効化')}</span>} valuePropName="checked">
                  <Switch checkedChildren="ON" unCheckedChildren="OFF" className="bg-slate-300" />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                  <Form.Item name="targetType" label={<span className="font-medium text-slate-600">{tr('Loại nghiệp vụ áp dụng', 'Business Module Type', '対象業務種別')}</span>} rules={[{ required: true, message: tr('Vui lòng chọn loại nghiệp vụ', 'Please select a business type', '業務種別を選択してください') }]}>
                      <Select size="large" placeholder={tr('Chọn loại nghiệp vụ...', 'Select business type...', '業務種別を選択...')} className="rounded-lg">
                          {workflowTypes.map(t => (
                              <Option key={t.value} value={t.value}>
                                  <Space><Tag color={t.color}>{t.value}</Tag> {t.label}</Space>
                              </Option>
                          ))}
                      </Select>
                  </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                  <Form.Item 
                    name="allowedInitiatorRoles" 
                    label={<Space><span className="font-medium text-slate-600">{tr('Phạm vi người tạo', 'Allowed Initiators', '起票可能な役割')}</span><Tooltip title={tr('Ai được phép tạo phiếu này? Để trống = Tất cả', 'Who is allowed to submit this workflow? Leave blank for everyone', 'この申請を作成できる役割を指定します（空欄＝全員許可）')}><LockOutlined className="text-slate-400 cursor-help" /></Tooltip></Space>}
                  >
                      <Select 
                        mode="multiple" 
                        allowClear 
                        size="large"
                        placeholder={tr('Mặc định: Tất cả nhân viên', 'Default: All employees', 'デフォルト：全社員')}
                        options={roles.map(r => ({ value: r.id, label: tRole(r.name, r.id) }))}
                        className="rounded-lg"
                      />
                  </Form.Item>
              </Col>

              <Col span={24} className="mb-0">
                <Form.Item name="description" label={<span className="font-medium text-slate-600">{tr('Mô tả', 'Description', '説明')}</span>} className="mb-0">
                  <Input.TextArea rows={2} placeholder={tr('Nhập mô tả chi tiết về quy trình này...', 'Enter detailed description for this workflow...', 'このワークフローの詳細説明を入力してください...')} className="bg-white rounded-lg" />
                </Form.Item>
              </Col>
            </Row>
          </div>

          {/* 2. CẤU HÌNH CÁC BƯỚC */}
          {/* [FIX] Fix lỗi Type của Divider: sử dụng `as any` để bypass check type strict */}
          <Divider orientation={"left" as any} className="!border-slate-200 !text-slate-500 !text-sm !font-normal">
             {tr('Thiết lập các bước duyệt (Steps)', 'Approval Steps Configuration', '承認ステップ設定')}
          </Divider>
          
          <Form.List name="steps">
            {(fields, { add, remove }) => (
              <div className="flex flex-col gap-4 bg-white">
                {fields.map(({ key, name, ...restField }, index) => (
                  <div key={key} className="relative group border border-slate-200 rounded-xl p-4 sm:p-5 hover:border-blue-400 hover:shadow-lg hover:shadow-blue-50 transition-all duration-300 bg-white">
                    {/* Badge số thứ tự */}
                    <div className="absolute -left-3 top-5 w-7 h-7 bg-gradient-to-br from-blue-500 to-indigo-600 text-white rounded-full flex items-center justify-center text-sm font-bold shadow-md shadow-blue-200 z-10 border-2 border-white">
                        {index + 1}
                    </div>
                    
                    {/* Nút xóa */}
                    <Button 
                        type="text" danger 
                        icon={<DeleteOutlined />} 
                        className="absolute top-3 right-3 sm:opacity-0 group-hover:opacity-100 transition-opacity bg-red-50 hover:bg-red-100 rounded-full"
                        onClick={() => remove(name)} 
                    />

                    <Row gutter={[16, 12]} align="middle">
                      <Col xs={24} md={10}>
                        <Form.Item {...restField} name={[name, 'name']} label={tr('Tên bước', 'Step Name', 'ステップ名')} rules={[{ required: true, message: tr('Nhập tên bước', 'Enter step name', 'ステップ名を入力してください') }]} className="mb-0 font-medium">
                          <Input size="large" placeholder={tr('Vd: Tổ trưởng xác nhận', 'e.g., Team Lead Approval', '例：チームリーダー承認')} prefix={<EditOutlined className="text-slate-300" />} className="rounded-lg" />
                        </Form.Item>
                      </Col>
                      
                      <Col xs={24} sm={12} md={6}>
                        <Form.Item {...restField} name={[name, 'approverType']} label={tr('Loại người duyệt', 'Approver Type', '承認者タイプ')} rules={[{ required: true, message: tr('Bắt buộc', 'Required', '必須項目です') }]} className="mb-0 font-medium">
                          <Select size="large" className="rounded-lg">
                            <Option value="ROLE">⚡ {tr('Theo Vai trò', 'By Role', '役割で指定')}</Option>
                            <Option value="SPECIFIC_USER">👤 {tr('Người cụ thể', 'Specific User', '個人を指定')}</Option>
                            <Option value="CREATOR">✅ {tr('Chính người tạo', 'Requester (Auto)', '起票者本人（自動）')}</Option>
                          </Select>
                        </Form.Item>
                      </Col>

                      <Col xs={24} sm={12} md={8}>
                        {/* [FIX] Bỏ unused params và dùng shouldUpdate đúng cách */}
                        <Form.Item noStyle shouldUpdate>
                          {({ getFieldValue }) => {
                            const approverType = getFieldValue(['steps', name, 'approverType']);
                            
                            if (approverType === 'ROLE') {
                              return (
                                <Form.Item {...restField} name={[name, 'roleId']} label={tr('Chọn Vai trò', 'Select Role', '役割を選択')} rules={[{ required: true, message: tr('Bắt buộc', 'Required', '必須項目です') }]} className="mb-0 font-medium">
                                  <Select size="large" placeholder={tr('Chọn Role...', 'Select role...', '役割を選択...')} showSearch optionFilterProp="children" className="rounded-lg">
                                    {roles.map(r => <Option key={r.id} value={r.id}>{tRole(r.name, r.id)}</Option>)}
                                  </Select>
                                </Form.Item>
                              );
                            }
                            
                            if (approverType === 'SPECIFIC_USER') {
                              return (
                                <Form.Item {...restField} name={[name, 'specificUserId']} label={tr('Chọn Nhân viên', 'Select Employee', '社員を選択')} rules={[{ required: true, message: tr('Bắt buộc', 'Required', '必須項目です') }]} className="mb-0 font-medium">
                                  <Select size="large" placeholder={tr('Tìm nhân viên...', 'Search employee...', '社員を検索...')} showSearch optionFilterProp="children" className="rounded-lg">
                                    {users.map(u => <Option key={u.id} value={u.id}>{u.fullName} ({u.email})</Option>)}
                                  </Select>
                                </Form.Item>
                              );
                            }

                            if (approverType === 'CREATOR') {
                                return <div className="mt-8 text-slate-400 text-sm italic flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-100"><CheckCircleFilled className="text-green-500" /> {tr('Hệ thống tự động xác nhận.', 'Automatically confirmed by the system.', 'システムにより自動承認されます。')}</div>;
                            }

                            return <div className="mt-8"></div>;
                          }}
                        </Form.Item>
                      </Col>
                    </Row>
                  </div>
                ))}

                <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />} size="large" className="mt-2 h-12 border-blue-300 text-blue-600 hover:text-blue-700 hover:border-blue-500 hover:bg-blue-50 rounded-xl border-2">
                  {tr('Thêm bước duyệt tiếp theo', 'Add Next Approval Step', '次の承認ステップを追加')}
                </Button>
              </div>
            )}
          </Form.List>

          <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-gray-100 bg-white sticky bottom-0 z-50">
            <Button size="large" onClick={() => setIsModalOpen(false)} className="rounded-lg">{tr('Hủy bỏ', 'Cancel', 'キャンセル')}</Button>
            <Button type="primary" htmlType="submit" size="large" loading={loading} className="bg-blue-600 hover:bg-blue-500 px-8 rounded-lg shadow-lg shadow-blue-200 border-none">
              {editingId ? tr('Lưu thay đổi', 'Save Changes', '変更を保存') : tr('Hoàn tất tạo mới', 'Create Workflow', '作成を完了')}
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default WorkflowManagement;