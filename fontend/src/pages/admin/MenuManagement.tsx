import React, { useEffect, useState } from 'react';
import { 
  Table, Button, Modal, Form, Input, 
  InputNumber, Switch, App as AntdApp, Popconfirm, Card, Tag, Tooltip 
} from 'antd';
import { 
  PlusOutlined, EditOutlined, DeleteOutlined, 
  FolderOutlined, EyeInvisibleOutlined, ReloadOutlined 
} from '@ant-design/icons';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../contexts/LanguageContext';

const MenuManagement: React.FC = () => {
  const { message } = AntdApp.useApp();
  const { tr } = useLanguage();
  const [menus, setMenus] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<any>(null);
  
  const [form] = Form.useForm();

  const fetchMenus = async () => {
    setLoading(true);
    try {
      const res = await axiosClient.get('/menus');
      // Bóc tách dữ liệu linh hoạt
      const data = res.data?.data || res.data || [];
      setMenus(data);
    } catch (error: any) {
      message.error(tr('Không thể tải danh sách chuyên mục', 'Unable to load categories', 'カテゴリ一覧を読み込めませんでした'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMenus();
  }, []);

  const handleAddNew = () => {
    setEditingMenu(null);
    form.resetFields();
    form.setFieldsValue({ order: 0, isVisible: true });
    setIsModalOpen(true);
  };

  const handleEdit = (record: any) => {
    setEditingMenu(record);
    form.setFieldsValue({
        title: record.title,
        slug: record.slug,
        order: record.order,
        isVisible: record.isVisible
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (values: any) => {
    setLoading(true);
    try {
      if (editingMenu) {
        await axiosClient.patch(`/menus/${editingMenu.id}`, values);
        message.success(tr('Cập nhật chuyên mục thành công', 'Category updated successfully', 'カテゴリを更新しました'));
      } else {
        await axiosClient.post('/menus', values);
        message.success(tr('Tạo chuyên mục thành công', 'Category created successfully', 'カテゴリを作成しました'));
      }
      setIsModalOpen(false);
      fetchMenus();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Thao tác thất bại', 'Operation failed', '操作に失敗しました'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await axiosClient.delete(`/menus/${id}`);
      message.success(tr('Đã xóa chuyên mục', 'Category deleted', 'カテゴリを削除しました'));
      fetchMenus();
    } catch (error: any) {
      message.error(error.response?.data?.message || tr('Không thể xóa chuyên mục đang chứa dữ liệu', 'Cannot delete a category that still contains posts', '投稿が含まれているカテゴリは削除できません'));
    }
  };

  const columns = [
    { 
        title: tr('Thứ tự', 'Order', '表示順'), dataIndex: 'order', width: 100, align: 'center' as const,
        render: (v: number) => <Tag className="rounded-full px-3">{v}</Tag>
    },
    { 
        title: tr('Tên Chuyên mục', 'Category Name', 'カテゴリ名'), dataIndex: 'title', 
        render: (text: string, record: any) => (
            <div className="flex items-center gap-2">
                <FolderOutlined className={record.isVisible ? "text-indigo-500" : "text-slate-300"} />
                <span className={!record.isVisible ? "text-slate-400 italic" : "font-semibold text-slate-700"}>
                    {text} {!record.isVisible && <Tooltip title={tr('Đang ẩn', 'Hidden', '非表示')}><EyeInvisibleOutlined className="ml-1" /></Tooltip>}
                </span>
            </div>
        )
    },
    { 
        title: tr('Đường dẫn (Slug)', 'URL Path (Slug)', 'スラッグ (URL)'), dataIndex: 'slug',
        render: (slug: string) => <code className="text-xs text-indigo-400 bg-slate-50 px-1 rounded">{slug || 'auto'}</code>
    },
    { 
        title: tr('Trạng thái', 'Status', 'ステータス'), dataIndex: 'isVisible', width: 150,
        render: (v: boolean) => (
            <Tag color={v ? "green" : "default"} className="border-none">
                {v ? tr('Công khai', 'Public', '公開中') : tr('Nháp/Ẩn', 'Draft / Hidden', '下書き・非表示')}
            </Tag>
        )
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      align: 'right' as const,
      render: (_: any, record: any) => (
        <div className="flex justify-end gap-1">
          <Tooltip title={tr('Chỉnh sửa', 'Edit', '編集')}>
            <Button type="text" className="text-blue-600" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
          </Tooltip>
          <Popconfirm 
            title={tr('Xóa chuyên mục?', 'Delete category?', 'カテゴリを削除しますか？')} 
            description={tr('Lưu ý: Chỉ xóa được khi không có bài viết thuộc chuyên mục này.', 'Note: Only categories with no posts can be deleted.', '注意：このカテゴリに紐づく投稿がない場合のみ削除できます。')} 
            onConfirm={() => handleDelete(record.id)} 
            okButtonProps={{ danger: true }}
            okText={tr('Xóa ngay', 'Delete Now', '削除する')}
            cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
          >
             <Button type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <div className="bg-slate-50 min-h-screen p-2 sm:p-4">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2 m-0 text-slate-800">
            <FolderOutlined className="text-indigo-600" /> {tr('Cấu trúc Chuyên mục', 'Category Structure', 'カテゴリ構成')}
        </h2>
        <Button type="primary" size="large" icon={<PlusOutlined />} onClick={handleAddNew}>
            {tr('Thêm Menu mới', 'Add New Category', '新規カテゴリ追加')}
        </Button>
      </div>

      <Card className="shadow-sm border-none rounded-xl" bordered={false}>
        <div className="mb-4 flex justify-end">
            <Button icon={<ReloadOutlined />} onClick={fetchMenus}>{tr('Làm mới', 'Refresh', '更新')}</Button>
        </div>
        <Table 
            rowKey="id" 
            columns={columns} 
            dataSource={menus} 
            loading={loading} 
            scroll={{ x: 'max-content' }}
            pagination={false}
            className="rounded-lg overflow-hidden border border-slate-100"
            rowClassName={(record) => !record.isVisible ? 'bg-slate-50/50' : ''}
        />
      </Card>

      <Modal 
        title={
            <div className="flex items-center gap-2 border-b pb-3">
                <FolderOutlined className="text-indigo-600" />
                <span>{editingMenu ? tr('Cập nhật thông tin', 'Update Category', 'カテゴリ情報の更新') : tr('Tạo chuyên mục mới', 'Create New Category', '新規カテゴリの作成')}</span>
            </div>
        }
        open={isModalOpen} 
        onCancel={() => setIsModalOpen(false)} 
        footer={null}
        width="min(96vw, 520px)"
        centered
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit} className="mt-5">
          <Form.Item 
            name="title" 
            label={tr('Tên chuyên mục', 'Category Name', 'カテゴリ名')} 
            rules={[{ required: true, message: tr('Vui lòng nhập tên chuyên mục', 'Please enter category name', 'カテゴリ名を入力してください') }]}
          >
            <Input placeholder={tr('VD: Thông báo nội bộ, Tin tức công nghệ...', 'e.g., Internal Announcements, Tech News...', '例：社内お知らせ、技術ニュース...')} />
          </Form.Item>
          
          <Form.Item 
            name="slug" 
            label={tr('Đường dẫn tĩnh (Slug)', 'Static Path (Slug)', '固定URL（スラッグ）')}
            tooltip={tr('Để trống nếu muốn hệ thống tự tạo từ tên', 'Leave blank to auto-generate from name', '空欄にすると名前から自動生成されます')}
          >
            <Input placeholder={tr('VD: thong-bao-noi-bo', 'e.g., internal-announcements', '例：internal-announcements')} className="font-mono text-xs" />
          </Form.Item>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
             <Form.Item name="order" label={tr('Thứ tự ưu tiên', 'Display Order', '表示優先順')}>
                <InputNumber className="w-full" min={0} placeholder="0" />
             </Form.Item>
             <Form.Item name="isVisible" label={tr('Trạng thái hiển thị', 'Visibility Status', '表示設定')} valuePropName="checked">
                 <Switch checkedChildren={tr('Hiện', 'Visible', '表示')} unCheckedChildren={tr('Ẩn', 'Hidden', '非表示')} />
             </Form.Item>
          </div>
          
          <div className="flex justify-end gap-2 mt-6 pt-4 border-t">
             <Button onClick={() => setIsModalOpen(false)}>{tr('Đóng', 'Close', '閉じる')}</Button>
             <Button type="primary" htmlType="submit" loading={loading} className="px-8">
                {editingMenu ? tr('Lưu thay đổi', 'Save Changes', '変更を保存') : tr('Tạo ngay', 'Create Now', '作成する')}
             </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default MenuManagement;