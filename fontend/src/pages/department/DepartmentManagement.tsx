import React, { useState, useEffect } from "react";
import {
  Table, Card, Button, Input, Space, Modal, Form, Tag, Tooltip,
  Select, App as AntdApp
} from "antd";
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined,
  ReloadOutlined, ApartmentOutlined, GlobalOutlined,
  CalendarOutlined
} from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import axiosClient from "../../api/axiosClient";
import dayjs from "dayjs"; 
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useLanguage } from "../../contexts/LanguageContext";

// --- INTERFACES ---
// Vẫn cần Interface Factory để hiển thị trong dropdown chọn nhà máy
interface Factory {
  id: string;
  name: string;
  address?: string;
}

interface Department {
  id: string;
  name: string;
  name_content: string;
  factoryId?: string;
  factory?: Factory;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    users: number;
  };
}

const DepartmentManagement: React.FC = () => {
  const { message, modal } = AntdApp.useApp();
  const { tr } = useLanguage();
  const isCompactScreen = useMediaQuery("(max-width: 1024px)");
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");

  // States dữ liệu
  const [depts, setDepts] = useState<Department[]>([]);
  
  // Vẫn giữ state factories để đổ dữ liệu vào Select Box khi tạo phòng ban
  const [factories, setFactories] = useState<Factory[]>([]); 
  
  // States Modals chỉ dành cho Department
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);

  const [form] = Form.useForm();

  // --- API CALLS ---
  const fetchData = async () => {
    setLoading(true);
    try {
      // Gọi cả 2 API: Lấy list phòng ban để hiển thị, Lấy list nhà máy để gán
      const [resDept, resFact] = await Promise.all([
        axiosClient.get("/departments"),
        axiosClient.get("/factories") 
      ]);
      setDepts(resDept.data?.data || resDept.data || []);
      setFactories(resFact.data?.data || resFact.data || []);
    } catch (error: any) {
      message.error(tr('Lỗi tải danh sách dữ liệu', 'Failed to load data list', 'データ一覧の読み込みに失敗しました'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --- HANDLERS ---
  const handleSubmit = async (values: any) => {
    setLoading(true);
    try {
      if (editingDept) {
        await axiosClient.patch(`/departments/${editingDept.id}`, values);
        message.success(tr('Cập nhật phòng ban thành công', 'Department updated successfully', '部署情報を更新しました'));
      } else {
        await axiosClient.post("/departments", values);
        message.success(tr('Thêm phòng ban mới thành công', 'New department created successfully', '部署を新規作成しました'));
      }
      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Thao tác thất bại', 'Operation failed', '操作に失敗しました'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = (record: Department) => {
    modal.confirm({
      title: tr('Xác nhận xóa phòng ban', 'Confirm Department Deletion', '部署の削除確認'),
      content: tr(
        `Bạn có chắc muốn xóa: ${record.name}? Hành động này không thể hoàn tác nếu đã có nhân sự.`,
        `Are you sure you want to delete "${record.name}"? This action cannot be undone if employees are assigned.`,
        `「${record.name}」を削除してもよろしいですか？所属社員がいる場合、この操作は取り消せません。`
      ),
      okText: tr('Xóa ngay', 'Delete Now', '削除する'),
      cancelText: tr('Hủy', 'Cancel', 'キャンセル'),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await axiosClient.delete(`/departments/${record.id}`);
          message.success(tr('Đã xóa thành công', 'Deleted successfully', '削除しました'));
          fetchData();
        } catch (error: any) {
          message.error(tr('Không thể xóa do có dữ liệu nhân sự liên quan', 'Cannot delete because related employee records exist', '関連する社員データが存在するため削除できません'));
        }
      },
    });
  };

  // --- COLUMNS ---
  const columns: ColumnsType<Department> = [
    { 
      title: tr('Mã Phòng', 'Dept Code', '部署コード'), 
      dataIndex: "id", 
      key: "id",
      width: 100,
      fixed: isCompactScreen ? undefined : 'left',
      render: (id) => <Tag color="blue" className="font-mono font-bold">{id}</Tag>
    },
    { 
      title: tr('Tên Phòng Ban', 'Department Name', '部署名'), 
      dataIndex: "name", 
      key: "name",
      width: 200,
      render: (text) => <span className="font-bold text-slate-700">{text}</span>
    },
    {
      title: tr('Nhà máy / Chi nhánh', 'Factory / Branch', '工場・拠点'),
      dataIndex: "factory",
      key: "factory",
      width: 180,
      render: (f) => f ? (
        <Tag icon={<GlobalOutlined />} color="cyan" className="rounded-md">{f.name}</Tag>
      ) : <Tag color="default">{tr('Chưa gán', 'Unassigned', '未割当')}</Tag>
    },
    {
      title: tr('Nội dung / Chức năng', 'Description / Function', '業務内容・役割'),
      dataIndex: "name_content",
      key: "name_content",
      width: 250,
      ellipsis: true,
      render: (text) => <span className="text-slate-500 italic">{text || "---"}</span>
    },
    {
      title: tr('Nhân sự', 'Staff', '所属人数'),
      key: "userCount",
      width: 120,
      align: "center",
      render: (_, record) => (
        <Tag color={record._count?.users ? "green" : "orange"}>
          {record._count?.users || 0} {tr('nhân viên', 'employees', '名')}
        </Tag>
      ),
    },
    {
      title: tr('Ngày tạo', 'Created At', '作成日時'),
      dataIndex: "createdAt",
      key: "createdAt",
      width: 150,
      render: (date) => <span className="text-xs text-slate-400"><CalendarOutlined /> {dayjs(date).format("DD/MM/YYYY HH:mm")}</span>
    },
    {
      title: tr('Cập nhật', 'Updated At', '更新日時'),
      dataIndex: "updatedAt",
      key: "updatedAt",
      width: 150,
      render: (date) => <span className="text-xs text-slate-400"><ReloadOutlined /> {dayjs(date).format("DD/MM/YYYY HH:mm")}</span>
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      key: "action",
      fixed: isCompactScreen ? undefined : 'right',
      width: 110,
      align: "center",
      render: (_, record) => (
        <Space>
          <Tooltip title={tr('Sửa', 'Edit', '編集')}>
            <Button type="text" icon={<EditOutlined className="text-blue-600" />} onClick={() => { setEditingDept(record); form.setFieldsValue(record); setIsModalOpen(true); }} />
          </Tooltip>
          <Tooltip title={tr('Xóa', 'Delete', '削除')}>
            <Button type="text" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record)} />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div className="bg-slate-50 min-h-screen p-3 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2 m-0">
            <ApartmentOutlined className="text-indigo-600" /> {tr('Quản lý Cơ cấu Tổ chức', 'Organization Structure Management', '組織構成管理')}
            </h2>
            <span className="text-slate-500 text-sm">{tr('Quản lý danh sách các phòng ban và chức năng nhiệm vụ', 'Manage departments and their roles & responsibilities', '部署一覧および各部署の業務内容を管理します')}</span>
        </div>
        
        <Button 
          type="primary" icon={<PlusOutlined />} size="large"
          className="bg-indigo-600 hover:bg-indigo-500 shadow-md"
          onClick={() => {
             setEditingDept(null); 
             form.resetFields(); 
             setIsModalOpen(true); 
          }}
        >
          {tr('Thêm phòng ban', 'Add Department', '部署を追加')}
        </Button>
      </div>

      {/* Main Content - Không còn Tab nữa, chỉ hiển thị Table */}
      <Card bordered={false} className="shadow-sm rounded-xl">
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mb-5">
            <Input 
                placeholder={tr('Tìm kiếm phòng ban...', 'Search departments...', '部署を検索...')} 
                prefix={<SearchOutlined className="text-slate-400"/>} 
                onChange={(e) => setSearchText(e.target.value)} 
                allowClear 
                className="rounded-lg w-full sm:w-80" 
            />
            <Button icon={<ReloadOutlined />} onClick={fetchData}>{tr('Làm mới', 'Refresh', '更新')}</Button>
        </div>
        
        <Table 
            columns={columns} 
            dataSource={depts.filter(d => d.name.toLowerCase().includes(searchText.toLowerCase()) || d.id.includes(searchText))} 
            rowKey="id" 
            loading={loading}
            scroll={{ x: 'max-content' }} 
            pagination={{ pageSize: 10, showSizeChanger: true }}
            className="border border-slate-100 rounded-lg"
        />
      </Card>

      {/* Modal Phòng ban */}
      <Modal 
        title={editingDept ? tr('Cập nhật thông tin phòng ban', 'Update Department Info', '部署情報の更新') : tr('Tạo phòng ban mới', 'Create New Department', '新規部署の作成')} 
        open={isModalOpen} 
        onCancel={() => setIsModalOpen(false)} 
        onOk={() => form.submit()} 
        okText={tr('Lưu', 'Save', '保存')}
        cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
        width="min(96vw, 600px)" 
        centered
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit} className="mt-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Form.Item 
                name="id" 
                label={tr('Mã ID (Duy nhất)', 'Department ID (Unique)', '部署ID（一意）')} 
                rules={[{ required: true, message: tr('Vui lòng nhập mã phòng', 'Please enter department code', '部署コードを入力してください') }]} 
                tooltip={tr('Ví dụ: 1100, HR, KETOAN...', 'e.g., 1100, HR, ACC...', '例：1100、HR、ACCなど')}
            >
              <Input disabled={!!editingDept} className="uppercase font-mono input-uppercase" placeholder={tr('Mã phòng...', 'Department code...', '部署コード...')} />
            </Form.Item>
            
            <Form.Item 
                name="factoryId" 
                label={tr('Trực thuộc nhà máy', 'Factory / Branch', '所属工場・拠点')} 
                rules={[{ required: true, message: tr('Bắt buộc chọn nhà máy', 'Factory is required', '工場を選択してください') }]}
            >
              <Select 
                placeholder={tr('Chọn nhà máy', 'Select factory', '工場を選択')} 
                options={factories.map(f => ({ label: f.name, value: f.id }))} 
                notFoundContent={tr('Không có dữ liệu nhà máy', 'No factory data available', '工場データがありません')}
              />
            </Form.Item>
          </div>
          
          <Form.Item name="name" label={tr('Tên phòng ban', 'Department Name', '部署名')} rules={[{ required: true, message: tr('Vui lòng nhập tên phòng ban', 'Please enter department name', '部署名を入力してください') }]}>
            <Input placeholder={tr('Nhập tên đầy đủ (VD: Phòng Hành chính Nhân sự)', 'Enter full name (e.g., Human Resources & Admin)', '正式名称を入力（例：人事総務部）')} />
          </Form.Item>
          
          <Form.Item name="name_content" label={tr('Mô tả / Chức năng nhiệm vụ', 'Description / Responsibilities', '説明・業務内容')}>
            <Input.TextArea rows={4} placeholder={tr('Mô tả ngắn gọn chức năng của phòng ban này...', 'Briefly describe the functions of this department...', 'この部署の主な業務内容を簡潔に入力してください...')} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default DepartmentManagement;