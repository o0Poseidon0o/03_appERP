import React, { useEffect, useState } from 'react';
import { Modal, Form, Input, Select, message, Row, Col } from 'antd'; 
import { assetService } from '../../services/assetService';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../contexts/LanguageContext';

interface AssetFormProps {
  open: boolean;
  onCancel: () => void;
  onSuccess: () => void;
  initialValues?: any;
}

const AssetForm: React.FC<AssetFormProps> = ({ open, onCancel, onSuccess, initialValues }) => {
  const { tr, tAssetType } = useLanguage();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  
  // State dữ liệu cho Dropdown
  const [types, setTypes] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);       
  const [factories, setFactories] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  
  // [FIX] Đã xóa state 'parentDevices' vì không dùng đến

  // 1. Load danh mục
  useEffect(() => {
    if (open) {
        const fetchMasterData = async () => {
            try {
                // [FIX] Xóa phần load PC cha để tránh dư thừa
                const [typeRes, userRes, factoryRes, deptRes] = await Promise.all([
                    assetService.getAssetTypes(),
                    axiosClient.get('/users?limit=1000'), 
                    axiosClient.get('/factories'),
                    axiosClient.get('/departments').catch(() => ({ data: { data: [] } })),
                ]);

                setTypes(typeRes.data.data || []); 
                setUsers(userRes.data.data?.users || userRes.data.data || []); 
                setFactories(factoryRes.data.data || []); 
                setDepartments(deptRes.data?.data || []);
            } catch (error) {
                console.error("Lỗi tải dữ liệu nguồn:", error);
            }
        };
        fetchMasterData();
    }
  }, [open]);

  // 2. Fill dữ liệu vào Form
  useEffect(() => {
    if (open && initialValues) {
      const specs = initialValues.customSpecs || {};

      form.setFieldsValue({
        ...initialValues,
        typeId: initialValues.typeId,
        factoryId: initialValues.factoryId,
        departmentId: initialValues.departmentId,
        // parentId: initialValues.parentId, // [FIX] Đã xóa trường này
        status: initialValues.status,
        serialNumber: initialValues.serialNumber,
        domainUser: initialValues.domainUser,
        userIds: initialValues.users?.map((u: any) => u.id) || [], 
        
        manufacturer: initialValues.manufacturer,
        modelName: initialValues.modelName,
        osName: initialValues.osName,
        ipAddress: initialValues.ipAddress,
        macAddress: initialValues.macAddress,
        
        cpu: specs.cpu,
        ram: specs.ram,
        disk: specs.disk,
      });
    } else if (open && !initialValues) {
      form.resetFields();
    }
  }, [initialValues, open, form]);

  // 3. Xử lý trước khi Lưu
  const onFinish = async (values: any) => {
    setLoading(true);
    try {
      const payload = {
          ...values,
          customSpecs: {
              cpu: values.cpu,
              ram: values.ram,
              disk: values.disk,
              ...(initialValues?.customSpecs || {}) 
          }
      };

      if (initialValues?.id) {
        await assetService.update(initialValues.id, payload);
        message.success(tr('Cập nhật thành công!', 'Updated successfully!', '更新しました。'));
      } else {
        await assetService.create(payload);
        message.success(tr('Tạo mới thành công!', 'Created successfully!', '新規登録しました。'));
      }
      onSuccess();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Có lỗi xảy ra', 'An error occurred', 'エラーが発生しました'));
    } finally {
      setLoading(false);
    }
  };

  const SectionTitle = ({ title }: { title: string }) => (
    <div className="flex items-center gap-3 mb-4 mt-2">
      <span className="text-blue-700 font-bold text-base uppercase tracking-wide whitespace-nowrap">
        {title}
      </span>
      <div className="h-px bg-gray-200 flex-1"></div>
    </div>
  );

  return (
    <Modal
      title={
        initialValues
          ? <span className="text-blue-600 font-bold">{tr(`Cập nhật: ${initialValues.name}`, `Edit: ${initialValues.name}`, `編集: ${initialValues.name}`)}</span>
          : tr('Thêm tài sản mới', 'Add New Asset', '新規資産を登録')
      }
      open={open}
      onCancel={onCancel}
      onOk={() => form.submit()}
      confirmLoading={loading}
      width="min(96vw, 900px)"
      maskClosable={false}
      style={{ top: 16 }}
    >
      <Form form={form} layout="vertical" onFinish={onFinish} className="pt-2">
        
        {/* --- PHẦN 1: THÔNG TIN CƠ BẢN --- */}
        <SectionTitle title={tr('Thông tin chung', 'General Information', '基本情報')} />
        
        <Row gutter={16}>
          <Col xs={24} sm={12} md={8}>
            <Form.Item name="name" label={tr('Hostname (Tên máy)', 'Hostname', 'ホスト名（端末名）')} rules={[{ required: true, message: tr('Bắt buộc nhập', 'Required', '必須入力です') }]}>
              <Input placeholder={tr('VD: PC-IT-01...', 'e.g., PC-IT-01...', '例: PC-IT-01...')} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={8}>
            <Form.Item name="typeId" label={tr('Loại thiết bị', 'Asset Type', '機器種別')} rules={[{ required: true, message: tr('Bắt buộc chọn', 'Required', '必須選択です') }]}>
              <Select placeholder={tr('Chọn loại...', 'Select type...', '種別を選択...')}>
                {types.map(t => <Select.Option key={t.id} value={t.id}>{tAssetType(t.name, t.code)}</Select.Option>)}
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} sm={24} md={8}>
             <Form.Item name="serialNumber" label={tr('Serial Number', 'Serial Number', 'シリアル番号')}>
              <Input placeholder={tr('Số Serial...', 'Serial number...', 'シリアル番号を入力...')} />
            </Form.Item>
          </Col>
        </Row>

        {/* --- PHẦN 2: CHI TIẾT PHẦN CỨNG (NHẬP TAY) --- */}
        <SectionTitle title={tr('Chi tiết Phần cứng (Nhập tay)', 'Hardware Details (Manual Entry)', 'ハードウェア詳細（手動入力）')} />
        <div className="bg-slate-50 p-3 sm:p-4 rounded-lg border border-slate-200 mb-4">
            <Row gutter={16}>
                <Col xs={24} sm={12}>
                    <Form.Item name="manufacturer" label={tr('Hãng sản xuất', 'Manufacturer', 'メーカー')}>
                        <Input placeholder={tr('VD: Dell, HP, Lenovo...', 'e.g., Dell, HP, Lenovo...', '例: Dell, HP, Lenovo...')} />
                    </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                    <Form.Item name="modelName" label={tr('Tên Model', 'Model Name', 'モデル名')}>
                        <Input placeholder={tr('VD: OptiPlex 3050...', 'e.g., OptiPlex 3050...', '例: OptiPlex 3050...')} />
                    </Form.Item>
                </Col>
            </Row>
            
            <Row gutter={16}>
                <Col xs={24} md={12}>
                    <Form.Item name="cpu" label={tr('CPU (Vi xử lý)', 'CPU (Processor)', 'CPU（プロセッサ）')}>
                        <Input placeholder={tr('VD: Intel Core i5-8500 @ 3.00GHz', 'e.g., Intel Core i5-8500 @ 3.00GHz', '例: Intel Core i5-8500 @ 3.00GHz')} />
                    </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                    <Form.Item name="ram" label="RAM">
                        <Input placeholder={tr('VD: 16 GB', 'e.g., 16 GB', '例: 16 GB')} />
                    </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                    <Form.Item name="disk" label={tr('Ổ cứng', 'Storage / Disk', 'ストレージ')}>
                        <Input placeholder={tr('VD: 256GB SSD + 1TB HDD', 'e.g., 256GB SSD + 1TB HDD', '例: 256GB SSD + 1TB HDD')} />
                    </Form.Item>
                </Col>
            </Row>

            <Row gutter={16}>
                <Col xs={24} sm={12} md={8}>
                    <Form.Item name="osName" label={tr('Hệ điều hành', 'Operating System', 'OS（オペレーティングシステム）')}>
                        <Input placeholder={tr('VD: Microsoft Windows 10 Pro', 'e.g., Microsoft Windows 10 Pro', '例: Microsoft Windows 10 Pro')} />
                    </Form.Item>
                </Col>
                <Col xs={24} sm={12} md={8}>
                    <Form.Item name="ipAddress" label={tr('Địa chỉ IP (LAN)', 'IP Address (LAN)', 'IPアドレス（LAN）')}>
                        <Input placeholder={tr('VD: 192.168.1.105', 'e.g., 192.168.1.105', '例: 192.168.1.105')} />
                    </Form.Item>
                </Col>
                <Col xs={24} sm={24} md={8}>
                    <Form.Item name="macAddress" label={tr('Địa chỉ MAC', 'MAC Address', 'MACアドレス')}>
                        <Input placeholder={tr('VD: AA:BB:CC:11:22:33', 'e.g., AA:BB:CC:11:22:33', '例: AA:BB:CC:11:22:33')} />
                    </Form.Item>
                </Col>
            </Row>
        </div>

        {/* --- PHẦN 3: QUẢN LÝ & VỊ TRÍ --- */}
        <SectionTitle title={tr('Quản lý & Vị trí', 'Management & Location', '管理・設置場所')} />

        <Row gutter={16}>
          <Col xs={24} sm={12} md={6}>
             <Form.Item name="factoryId" label={tr('Nhà máy / Chi nhánh', 'Factory / Branch', '工場 / 拠点')}>
                <Select placeholder={tr('Chọn nhà máy...', 'Select factory...', '工場・拠点を選択...')} allowClear>
                    {factories.map((f: any) => (
                        <Select.Option key={f.id} value={f.id}>{f.name}</Select.Option>
                    ))}
                </Select>
             </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={6}>
             <Form.Item name="departmentId" label={tr('Phòng ban', 'Department', '部署')}>
                <Select placeholder={tr('Chọn phòng ban...', 'Select department...', '部署を選択...')} allowClear showSearch optionFilterProp="children">
                    {departments.map((d: any) => (
                        <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>
                    ))}
                </Select>
             </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Form.Item name="status" label={tr('Trạng thái', 'Status', 'ステータス')} initialValue="NEW">
              <Select>
                <Select.Option value="NEW">{tr('Mới nhập', 'New', '新規')}</Select.Option>
                <Select.Option value="IN_USE">{tr('Đang sử dụng', 'In Use', '使用中')}</Select.Option>
                <Select.Option value="BROKEN">{tr('Hỏng / Lỗi', 'Broken / Faulty', '故障 / 不良')}</Select.Option>
                <Select.Option value="REPAIR">{tr('Đang sửa chữa', 'Under Repair', '修理中')}</Select.Option>
                <Select.Option value="DISPOSED">{tr('Đã thanh lý', 'Disposed', '廃棄済み')}</Select.Option>
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Form.Item name="domainUser" label={tr('User Domain (Đang Login)', 'Domain User (Logged In)', 'ドメインユーザー（ログイン中）')}>
              <Input placeholder={tr('VD: TOWA\\Admin...', 'e.g., TOWA\\Admin...', '例: TOWA\\Admin...')} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
           <Col span={24}>
             <Form.Item 
               name="userIds" 
               label={tr('Người được biên chế sử dụng (ITAM Assign)', 'Assigned Users (ITAM)', '割当担当者（ITAM）')} 
             >
               <Select 
                 mode="multiple" 
                 allowClear 
                 showSearch 
                 placeholder={tr('Tìm kiếm nhân viên...', 'Search employees...', '社員を検索...')} 
                 optionFilterProp="children"
                 maxTagCount="responsive"
               >
                 {users.map((u: any) => (
                    <Select.Option key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                    </Select.Option>
                 ))}
               </Select>
             </Form.Item>
           </Col>
        </Row>
      </Form>
    </Modal>
  );
};

export default AssetForm;