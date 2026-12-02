import React, { useEffect, useState } from 'react';
import { Modal, Form, Input, Select, message, Row, Col } from 'antd'; 
import { assetService } from '../../services/assetService';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../contexts/LanguageContext';

interface PeripheralFormProps {
  open: boolean;
  onCancel: () => void;
  onSuccess: () => void;
  initialValues?: any;
}

const PeripheralForm: React.FC<PeripheralFormProps> = ({ open, onCancel, onSuccess, initialValues }) => {
  const { tr, tAssetType } = useLanguage();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  
  // State dữ liệu
  const [peripheralTypes, setPeripheralTypes] = useState<any[]>([]);
  const [parentDevices, setParentDevices] = useState<any[]>([]); // Danh sách PC/Laptop để chọn làm cha
  const [factories, setFactories] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);

  useEffect(() => {
    if (open) {
        const fetchMasterData = async () => {
            try {
                // 1. Lấy danh sách loại và LỌC BỎ PC/Laptop
                const typeRes = await assetService.getAssetTypes();
                const allTypes = typeRes.data.data || [];
                const pTypes = allTypes.filter((t: any) => !['PC', 'LAPTOP', 'SERVER'].includes(t.code));
                setPeripheralTypes(pTypes);

                // 2. Lấy danh sách PC/Laptop để làm thiết bị cha
                // Lưu ý: limit lớn để lấy hết
                const assetRes = await assetService.getAll({ limit: 1000 });
                const allAssets = assetRes.data.data || [];
                const parents = allAssets.filter((a: any) => ['PC', 'LAPTOP', 'SERVER'].includes(a.type?.code));
                setParentDevices(parents);

                // 3. Lấy vị trí & user
                const [factoryRes, userRes] = await Promise.all([
                    axiosClient.get('/factories'),
                    axiosClient.get('/users?limit=1000')
                ]);
                setFactories(factoryRes.data.data || []);
                setUsers(userRes.data.data?.users || userRes.data.data || []);

            } catch (error) {
                console.error("Lỗi tải dữ liệu nguồn:", error);
            }
        };
        fetchMasterData();
    }
  }, [open]);

  useEffect(() => {
    if (open && initialValues) {
      form.setFieldsValue({
        ...initialValues,
        typeId: initialValues.typeId,
        factoryId: initialValues.factoryId,
        parentId: initialValues.parentId, // ID của máy cha
        status: initialValues.status,
        serialNumber: initialValues.serialNumber,
        userIds: initialValues.users?.map((u: any) => u.id) || [], 
      });
    } else if (open && !initialValues) {
      form.resetFields();
    }
  }, [initialValues, open, form]);

  const onFinish = async (values: any) => {
    setLoading(true);
    try {
      if (initialValues?.id) {
        await assetService.update(initialValues.id, values);
        message.success(tr('Cập nhật thành công!', 'Updated successfully!', '更新しました。'));
      } else {
        await assetService.create(values);
        message.success(tr('Tạo mới thành công!', 'Created successfully!', '新規登録しました。'));
      }
      onSuccess();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Có lỗi xảy ra', 'An error occurred', 'エラーが発生しました'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      title={initialValues ? tr('Cập nhật thiết bị ngoại vi', 'Edit Peripheral', '周辺機器を編集') : tr('Thêm thiết bị ngoại vi', 'Add Peripheral', '周辺機器を追加')}
      open={open}
      onCancel={onCancel}
      onOk={() => form.submit()}
      confirmLoading={loading}
      width="min(96vw, 700px)"
      maskClosable={false}
    >
      <Form form={form} layout="vertical" onFinish={onFinish} className="pt-2">
        
        {/* --- Dòng 1: Tên & Loại --- */}
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="name" label={tr('Tên thiết bị / Mã tài sản', 'Device Name / Asset Tag', '機器名 / 資産コード')} rules={[{ required: true, message: tr('Vui lòng nhập tên', 'Please enter a name', '機器名を入力してください') }]}>
              <Input placeholder={tr('VD: MOUSE-LOGITECH-01', 'e.g., MOUSE-LOGITECH-01', '例: MOUSE-LOGITECH-01')} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="typeId" label={tr('Loại thiết bị', 'Device Type', '機器種別')} rules={[{ required: true, message: tr('Chọn loại thiết bị', 'Please select a device type', '機器種別を選択してください') }]}>
              <Select placeholder={tr('Chọn loại...', 'Select type...', '種別を選択...')}>
                {peripheralTypes.map(t => <Select.Option key={t.id} value={t.id}>{tAssetType(t.name, t.code)}</Select.Option>)}
              </Select>
            </Form.Item>
          </Col>
        </Row>

        {/* --- Dòng 2: Model & Serial --- */}
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="modelName" label={tr('Model (Dòng máy)', 'Model', 'モデル名')}>
              <Input placeholder={tr('VD: Dell P2419H', 'e.g., Dell P2419H', '例: Dell P2419H')} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="serialNumber" label={tr('Serial Number (S/N)', 'Serial Number (S/N)', 'シリアル番号 (S/N)')}>
              <Input placeholder={tr('Nhập số Serial...', 'Enter serial number...', 'シリアル番号を入力...')} />
            </Form.Item>
          </Col>
        </Row>

        {/* --- Dòng 3: Quan trọng nhất - THIẾT BỊ CHA --- */}
        <div className="bg-blue-50 p-3 rounded mb-4 border border-blue-100">
            <Form.Item 
                name="parentId" 
                label={<span className="font-semibold text-blue-800">{tr('Đang gắn vào máy nào? (Thiết bị cha)', 'Attached to Which Computer? (Parent Device)', '接続先の端末（親機器）')}</span>} 
                className="mb-0"
                tooltip={tr('Chọn máy tính mà thiết bị này đang được cắm vào. Nếu để trống nghĩa là thiết bị rời/trong kho.', 'Select the computer this peripheral is connected to. Leave blank if standalone or in stock.', 'この周辺機器が接続されているPCを選択してください。空欄の場合は単体または在庫扱いとなります。')}
            >
               <Select allowClear showSearch placeholder={tr('Tìm kiếm PC/Laptop quản lý...', 'Search parent PC/Laptop...', '親PC・ノートPCを検索...')} optionFilterProp="children">
                 {parentDevices.map((pc: any) => (
                    <Select.Option key={pc.id} value={pc.id}>
                        🖥️ {pc.name} ({pc.users?.[0]?.fullName || tr('Chưa gán user', 'Unassigned', '未割当')})
                    </Select.Option>
                 ))}
               </Select>
            </Form.Item>
        </div>

        {/* --- Dòng 4: Vị trí & Trạng thái --- */}
        <Row gutter={16}>
          <Col xs={24} sm={12}>
             <Form.Item name="factoryId" label={tr('Nhà máy / Chi nhánh', 'Factory / Branch', '工場 / 拠点')}>
                <Select placeholder={tr('Chọn nhà máy...', 'Select factory...', '工場・拠点を選択...')} allowClear>
                    {factories.map((f: any) => (
                        <Select.Option key={f.id} value={f.id}>{f.name}</Select.Option>
                    ))}
                </Select>
             </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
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
        </Row>

        {/* --- Dòng 5: Người dùng (Optional) --- */}
        <Form.Item name="userIds" label={tr('Người sử dụng trực tiếp (Nếu không gắn vào máy cha)', 'Direct User (If Not Attached to Parent Device)', '直接使用者（親端末に接続されていない場合）')}>
            <Select mode="multiple" allowClear showSearch placeholder={tr('Tìm nhân viên...', 'Search employees...', '社員を検索...')} optionFilterProp="children" maxTagCount="responsive">
                {users.map((u: any) => (
                <Select.Option key={u.id} value={u.id}>{u.fullName} ({u.email})</Select.Option>
                ))}
            </Select>
        </Form.Item>

      </Form>
    </Modal>
  );
};

export default PeripheralForm;