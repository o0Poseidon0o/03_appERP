import { useEffect, useState } from 'react';
import { 
    Drawer, Table, Button, Tag, Form, Input, 
    Select, DatePicker, InputNumber, Radio, message, Popconfirm} from 'antd';
import { 
    ToolOutlined, PlusOutlined, CheckCircleOutlined, 
    UserOutlined, ShopOutlined, ArrowLeftOutlined, HistoryOutlined,
    SettingOutlined, SyncOutlined, DollarOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import axiosClient from '../../api/axiosClient';
import type { IAsset } from '../../types/itam.types';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';

interface Props {
    open: boolean;
    asset: IAsset | null;
    onClose: () => void;
}

const AssetMaintenanceDrawer = ({ open, asset, onClose }: Props) => {
    const { tr, tDb, dateLocale } = useLanguage();
    const { isDarkMode } = useTheme();
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(false);
    
    const [isAdding, setIsAdding] = useState(false);
    const [form] = Form.useForm();
    const providerType = Form.useWatch('providerType', form);

    const fetchHistory = async () => {
        if (!asset || !asset.id) return;
        setLoading(true);
        try {
            const res = await axiosClient.get(`/maintenance/${asset.id}`);
            setHistory(res.data.data || []);
        } catch (error) {
            message.error(tr('Lỗi tải lịch sử sửa chữa', 'Failed to load maintenance history', '保守・修理履歴の読み込みに失敗しました'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open && asset) {
            fetchHistory();
            setIsAdding(false);
            form.resetFields();
        }
    }, [open, asset]);

    const handleCreate = async (values: any) => {
        if (!asset) return;
        try {
            await axiosClient.post('/maintenance', {
                ...values,
                assetId: asset.id,
                startDate: values.startDate ? values.startDate.toISOString() : new Date().toISOString()
            });
            message.success(tr('Đã tạo phiếu sửa chữa & Cập nhật trạng thái máy', 'Maintenance ticket created & device status updated', '修理依頼を作成し、機器ステータスを更新しました'));
            setIsAdding(false);
            form.resetFields();
            fetchHistory(); 
        } catch (error) {
            message.error(tr('Không thể tạo phiếu sửa chữa', 'Unable to create maintenance ticket', '修理依頼を作成できませんでした'));
        }
    };

    const handleComplete = async (id: string) => {
        try {
            await axiosClient.patch(`/maintenance/${id}/complete`, { 
                note: "Hoàn tất bởi Admin" 
            });
            message.success(tr('Đã hoàn thành sửa chữa. Máy đã sẵn sàng sử dụng!', 'Maintenance completed. Device is ready for use!', '修理が完了しました。機器は使用可能な状態です。'));
            fetchHistory();
        } catch (error) {
            message.error(tr('Lỗi cập nhật trạng thái', 'Failed to update status', 'ステータスの更新に失敗しました'));
        }
    };

    const renderTypeTag = (type: string) => {
        if (type === 'REPAIR') return <Tag color="volcano" icon={<ToolOutlined />} className="border-none m-0 mt-1">{tr('Sửa chữa', 'Repair', '修理')}</Tag>;
        if (type === 'UPGRADE') return <Tag color="geekblue" icon={<SyncOutlined />} className="border-none m-0 mt-1">{tr('Nâng cấp', 'Upgrade', 'アップグレード')}</Tag>;
        return <Tag color="green" icon={<SettingOutlined />} className="border-none m-0 mt-1">{tr('Bảo trì định kỳ', 'Scheduled Maintenance', '定期保守')}</Tag>;
    };

    const columns = [
        {
            title: tr('Ngày', 'Date', '日付'),
            dataIndex: 'startDate',
            width: 100,
            render: (d: string) => (
                <div className="flex flex-col">
                    <span className="font-semibold text-slate-700">{d ? dayjs(d).format('DD/MM/YYYY') : ''}</span>
                    <span className="text-[10px] text-gray-400">{d ? dayjs(d).format('HH:mm') : ''}</span>
                </div>
            )
        },
        {
            title: tr('Nội dung / Lỗi', 'Description / Issue', '内容 / 障害詳細'),
            dataIndex: 'description',
            render: (text: string, record: any) => (
                <div className="flex flex-col items-start">
                    <span className="font-medium text-slate-700 leading-tight">{tDb(text)}</span>
                    {renderTypeTag(record.type)}
                </div>
            )
        },
        {
            title: tr('Thực hiện', 'Performed By', '対応担当'),
            key: 'provider',
            width: 160,
            render: (_: any, record: any) => (
                <div className="flex flex-col p-2 bg-slate-50 rounded border border-slate-100">
                    <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        {record.providerType === 'INTERNAL' 
                            ? <><UserOutlined/> {tr('Nội bộ (IT)', 'Internal (IT)', '社内（IT部門）')}</> 
                            : <><ShopOutlined/> {tr('Bên ngoài', 'External Vendor', '外部委託')}</>
                        }
                    </div>
                    <div className="text-xs font-semibold text-blue-700 truncate" title={record.providerName}>{record.providerName || "N/A"}</div>
                </div>
            )
        },
        {
            title: tr('Chi phí', 'Cost', '費用'),
            dataIndex: 'cost',
            width: 110,
            align: 'right' as const,
            render: (c: number) => c ? (
                <span className="font-mono font-medium text-orange-600 bg-orange-50 px-2 py-0.5 rounded">
                    {new Intl.NumberFormat(dateLocale).format(c)} ₫
                </span>
            ) : <span className="text-gray-300">-</span>
        },
        {
            title: tr('Trạng thái', 'Status', 'ステータス'),
            dataIndex: 'status',
            width: 110,
            align: 'center' as const,
            render: (s: string) => s === 'DONE' 
                ? <Tag color="success" className="m-0 w-full text-center py-0.5">{tr('Hoàn thành', 'Completed', '完了')}</Tag> 
                : <Tag color="processing" icon={<HistoryOutlined spin />} className="m-0 w-full text-center py-0.5">{tr('Đang sửa', 'In Progress', '対応中')}</Tag>
        },
        {
            title: '',
            key: 'action',
            width: 80,
            align: 'center' as const,
            render: (_: any, record: any) => record.status === 'IN_PROGRESS' && (
                <Popconfirm 
                    title={tr('Xác nhận đã sửa xong?', 'Confirm maintenance is complete?', '修理完了を確定しますか？')} 
                    description={tr('Máy sẽ chuyển về trạng thái Sẵn sàng.', 'The device status will be changed to Ready.', '機器のステータスが「使用可能」に変更されます。')} 
                    onConfirm={() => handleComplete(record.id)}
                    okText={tr('Xong', 'Done', '完了')}
                    cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
                >
                    <Button size="small" type="primary" className="bg-green-500 hover:bg-green-600 border-none" icon={<CheckCircleOutlined />}>{tr('Xong', 'Done', '完了')}</Button>
                </Popconfirm>
            )
        }
    ];

    return (
        <Drawer
            title={
                <div className="flex items-center gap-3 text-slate-700">
                    <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 text-lg">
                        <ToolOutlined />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold text-slate-800 leading-tight">{tr('Bảo trì & Sửa chữa', 'Maintenance & Repair', '保守・修理')}</span>
                        <span className="text-xs text-gray-500 font-mono mt-0.5">{tr('Tài sản:', 'Asset:', '資産:')} <span className="text-blue-600 font-bold">{asset ? asset.name : tr('Đang tải...', 'Loading...', '読み込み中...')}</span></span>
                    </div>
                </div>
            }
            width="min(100vw, 850px)"
            open={open}
            onClose={onClose}
            styles={{ body: { padding: '16px', background: isDarkMode ? '#0f172a' : '#f8fafc' }, header: { padding: '16px 20px' } }}
        >
            {isAdding ? (
                <div className="bg-white p-4 sm:p-6 rounded-xl border border-gray-200 shadow-sm animate-fade-in">
                    <div className="flex items-center mb-6 pb-4 border-b border-gray-100">
                        <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => setIsAdding(false)} className="mr-2 hover:bg-gray-100"/>
                        <h3 className="m-0 font-bold text-lg text-slate-700">{tr('Tạo phiếu yêu cầu mới', 'Create New Maintenance Ticket', '新規保守・修理依頼の作成')}</h3>
                    </div>

                    <Form 
                        form={form} 
                        layout="vertical" 
                        onFinish={handleCreate} 
                        initialValues={{ 
                            type: 'REPAIR', 
                            providerType: 'INTERNAL', 
                            startDate: dayjs() 
                        }}
                    >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
                            <Form.Item name="type" label={<span className="font-medium text-gray-700">{tr('Loại yêu cầu', 'Request Type', '依頼種別')}</span>} rules={[{ required: true }]}>
                                <Select size="large" className="w-full">
                                    <Select.Option value="REPAIR"><span className="text-volcano font-medium">{tr('🔴 Sửa chữa (Hỏng hóc)', '🔴 Repair (Malfunction)', '🔴 修理（故障・不具合）')}</span></Select.Option>
                                    <Select.Option value="MAINTENANCE"><span className="text-green-600 font-medium">{tr('🟢 Bảo trì định kỳ', '🟢 Scheduled Maintenance', '🟢 定期保守')}</span></Select.Option>
                                    <Select.Option value="UPGRADE"><span className="text-blue-600 font-medium">{tr('🔵 Nâng cấp phần cứng', '🔵 Hardware Upgrade', '🔵 ハードウェアアップグレード')}</span></Select.Option>
                                </Select>
                            </Form.Item>

                            <Form.Item name="startDate" label={<span className="font-medium text-gray-700">{tr('Ngày bắt đầu', 'Start Date', '開始日時')}</span>} rules={[{ required: true }]}>
                                <DatePicker className="w-full" size="large" format="DD/MM/YYYY HH:mm" showTime />
                            </Form.Item>
                        </div>

                        <Form.Item name="description" label={<span className="font-medium text-gray-700">{tr('Mô tả sự cố / Yêu cầu chi tiết', 'Issue Description / Detailed Request', '障害内容 / 詳細依頼')}</span>} rules={[{ required: true, message: tr('Vui lòng nhập mô tả lỗi', 'Please enter an issue description', '障害内容を入力してください') }]}>
                            <Input.TextArea 
                                rows={3} 
                                size="large"
                                placeholder={tr('Ví dụ: Máy không lên nguồn, màn hình xanh, cần thay ổ cứng...', 'e.g., Power failure, blue screen, hard drive replacement needed...', '例: 電源が入らない、ブルースクリーン発生、HDD交換が必要...')} 
                                className="rounded-lg"
                            />
                        </Form.Item>

                        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 mt-2 mb-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
                                <Form.Item name="providerType" label={<span className="font-medium text-gray-700">{tr('Hình thức thực hiện', 'Service Provider Type', '対応区分')}</span>}>
                                    <Radio.Group buttonStyle="solid" className="flex w-full">
                                        <Radio.Button value="INTERNAL" className="flex-1 text-center">{tr('Nội bộ (IT Team)', 'Internal (IT Team)', '社内対応（ITチーム）')}</Radio.Button>
                                        <Radio.Button value="EXTERNAL" className="flex-1 text-center">{tr('Thuê ngoài', 'External Vendor', '外部委託')}</Radio.Button>
                                    </Radio.Group>
                                </Form.Item>

                                <Form.Item 
                                    name="providerName" 
                                    label={<span className="font-medium text-gray-700">{providerType === 'INTERNAL' ? tr('Nhân viên thực hiện', 'Assigned Technician', '担当スタッフ') : tr('Tên đơn vị / Cửa hàng', 'Vendor / Service Center Name', '委託先業者 / 店舗名')}</span>} 
                                    rules={[{ required: true, message: tr('Vui lòng nhập thông tin này', 'Please enter this field', 'この項目を入力してください') }]}
                                >
                                    <Input size="large" placeholder={providerType === 'INTERNAL' ? tr('VD: Nguyễn Văn A', 'e.g., John Doe', '例: 山田 太郎') : tr('VD: Phong Vũ, FPT...', 'e.g., Dell Service, Authorized Vendor...', '例: 保守センター・委託先業者名...')} className="rounded-md" />
                                </Form.Item>
                            </div>

                            <Form.Item name="cost" label={<span className="font-medium text-gray-700">{tr('Chi phí dự kiến (VNĐ)', 'Estimated Cost (VND)', '予定費用（VND）')}</span>}>
                                <InputNumber<string>
                                    size="large"
                                    className="w-full font-mono text-lg text-orange-600 rounded-md" 
                                    formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                    parser={(value) => value?.replace(/\$\s?|(,*)/g, '') || ''}
                                    min="0"
                                    step="50000"
                                    placeholder="0"
                                    prefix={<DollarOutlined className="text-gray-400" />}
                                />
                            </Form.Item>
                        </div>

                        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-gray-100">
                            <Button size="large" onClick={() => setIsAdding(false)} className="rounded-lg px-6">{tr('Hủy bỏ', 'Cancel', 'キャンセル')}</Button>
                            <Button type="primary" size="large" htmlType="submit" icon={<PlusOutlined />} className="rounded-lg px-6 bg-orange-500 hover:bg-orange-600 border-none shadow-sm">
                                {tr('Tạo phiếu & Cập nhật trạng thái máy', 'Create Ticket & Update Device Status', '依頼を作成して機器ステータスを更新')}
                            </Button>
                        </div>
                    </Form>
                </div>
            ) : (
                <div className="bg-white p-3 sm:p-5 rounded-xl border border-gray-200 shadow-sm animate-fade-in h-full flex flex-col">
                    <div className="flex flex-wrap justify-between items-center gap-2 mb-5">
                        <div className="flex items-center gap-2">
                            <div className="text-slate-500 font-medium">{tr('Tổng số lần sửa chữa:', 'Total maintenance records:', '保守・修理回数合計:')}</div>
                            <Tag color="orange" className="font-bold text-sm m-0 border-none px-3 py-0.5 rounded-full">{history.length}</Tag>
                        </div>
                        <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsAdding(true)} className="bg-orange-500 hover:bg-orange-600 border-none shadow-sm rounded-lg">
                            {tr('Tạo phiếu mới', 'New Ticket', '新規依頼を作成')}
                        </Button>
                    </div>

                    <Table 
                        columns={columns} 
                        dataSource={history} 
                        rowKey="id" 
                        loading={loading}
                        pagination={false}
                        scroll={{ x: 'max-content', y: 'calc(100vh - 280px)' }}
                        locale={{ 
                            emptyText: (
                                <div className="py-10 flex flex-col items-center">
                                    <div className="text-6xl mb-4 opacity-20">🛡️</div>
                                    <div className="text-gray-500 font-medium text-lg">{tr('Thiết bị này chưa từng sửa chữa', 'No maintenance history for this device', 'この機器の保守・修理履歴はありません')}</div>
                                    <div className="text-gray-400 text-sm mt-1">{tr('Bấm "Tạo phiếu mới" nếu máy đang gặp sự cố.', 'Click "New Ticket" if the device is experiencing an issue.', '不具合がある場合は「新規依頼を作成」をクリックしてください。')}</div>
                                </div>
                            ) 
                        }}
                        className="border border-gray-100 rounded-lg overflow-hidden custom-table-header"
                        size="middle"
                        rowClassName={(record: any) => record.status === 'IN_PROGRESS' ? 'bg-orange-50/40' : 'hover:bg-slate-50'}
                    />
                </div>
            )}
        </Drawer>
    );
};

export default AssetMaintenanceDrawer;