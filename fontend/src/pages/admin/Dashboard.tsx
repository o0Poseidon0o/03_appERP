import React, { useEffect, useState } from 'react';
import { 
  Card, Statistic, Row, Col, Button, Modal, Form, Input, 
  Select, Upload, message, Table, Tag, Space, Popconfirm, List, Radio, Avatar, Tooltip 
} from 'antd';
import { 
  UserOutlined, FileTextOutlined, UploadOutlined, PlusOutlined, 
  EditOutlined, DeleteOutlined, PaperClipOutlined, 
  FilePdfOutlined, FileImageOutlined, GlobalOutlined, TeamOutlined, 
  EyeOutlined, ReloadOutlined, LinkOutlined, SendOutlined 
} from '@ant-design/icons';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../contexts/LanguageContext';

// --- IMPORT BỘ SOẠN THẢO ---
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';

const API_URL = axiosClient.defaults.baseURL;

const quillModules = {
  toolbar: [
    [{ 'header': [1, 2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ 'list': 'ordered'}, { 'list': 'bullet' }],
    [{ 'color': [] }, { 'background': [] }],
    ['link', 'clean']
  ],
};

interface Attachment {
  name: string;
  path: string;
  type: string;
}

const Dashboard: React.FC = () => {
  const { tr, tMenu, dateLocale } = useLanguage();
  const [form] = Form.useForm();
  
  const [stats, setStats] = useState({ users: 0, posts: 0 });
  const [posts, setPosts] = useState<any[]>([]);
  const [menus, setMenus] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false); 
  const [viewingUserList, setViewingUserList] = useState<any[]>([]); 
  const [loading, setLoading] = useState(false);
  const [editingPost, setEditingPost] = useState<any>(null);
  
  const [sendToAll, setSendToAll] = useState(true);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [linkInput, setLinkInput] = useState('');

  const fetchData = async () => {
      setLoading(true);
      try {
          const [userRes, postRes, menuRes, deptRes] = await Promise.all([
              axiosClient.get('/users'),
              axiosClient.get('/posts?limit=100'),
              axiosClient.get('/menus'),
              axiosClient.get('/departments')
          ]);

          const usersData = userRes.data.data || userRes.data;
          setStats({ 
              users: Array.isArray(usersData) ? usersData.length : 0, 
              posts: postRes.data.total || 0 
          });

          setPosts(postRes.data.data || []);
          setMenus(menuRes.data.data || []);
          setDepartments(deptRes.data.data || []); 
      } catch(e) {
          message.error(tr('Lỗi đồng bộ dữ liệu hệ thống', 'Failed to sync system data', 'システムデータの同期に失敗しました'));
      } finally {
          setLoading(false);
      }
  };

  useEffect(() => { fetchData(); }, []);

  const handleShowViewers = async (post: any) => {
    try {
      const res = await axiosClient.get(`/posts/${post.id}/viewers`);
      setViewingUserList(res.data.data || []);
      setIsViewModalOpen(true);
    } catch (error) {
      message.error(tr('Không thể lấy danh sách lượt xem', 'Unable to fetch viewer list', '閲覧者一覧を取得できませんでした'));
    }
  };

  const handleUpload = (info: any) => {
      if (info.file.status === 'uploading') { setLoading(true); return; }
      if (info.file.status === 'done') {
          setLoading(false);
          const serverData = info.file.response.data; 
          const newFiles = serverData.map((f: any) => ({
             name: f.name || info.file.name, 
             path: f.path, 
             type: f.type?.includes('image') ? 'image' : 'file'
          }));
          setAttachments(prev => [...prev, ...newFiles]);
          message.success(`${tr('Đã đính kèm', 'Attached', '添付しました')}: ${info.file.name}`);
      } else if (info.file.status === 'error') {
          setLoading(false);
          message.error(tr('Lỗi tải file.', 'File upload failed.', 'ファイルのアップロードに失敗しました。'));
      }
  };

  const handleOpenCreate = () => {
      setEditingPost(null);
      setAttachments([]);
      setSendToAll(true);
      form.resetFields();
      form.setFieldsValue({ sendType: 'ALL', content: '' });
      setIsModalOpen(true);
  };

  const handleOpenEdit = (record: any) => {
      setEditingPost(record);
      setAttachments(record.attachments || []);
      const isPublic = record.isPublic !== false;
      setSendToAll(isPublic);
      form.setFieldsValue({
          title: record.title,
          content: record.content,
          menuId: record.menuId,
          sendType: isPublic ? 'ALL' : 'DEPT',
          targetDeptIds: !isPublic ? record.targets?.map((t: any) => t.departmentId) : []
      });
      setIsModalOpen(true);
  };

  const handleSubmit = async (values: any) => {
      setLoading(true);
      try {
          const isAll = values.sendType === 'ALL';
          const payload = { 
              ...values, 
              isPublic: isAll,
              attachments: attachments,
              targetDeptIds: isAll ? [] : values.targetDeptIds
          };
          if (editingPost) {
              await axiosClient.patch(`/posts/${editingPost.id}`, payload);
              message.success(tr('Cập nhật thành công!', 'Updated successfully!', '更新が完了しました。'));
          } else {
              await axiosClient.post('/posts', payload);
              message.success(tr('Đã đăng tin mới!', 'New post published!', '新しいお知らせを投稿しました。'));
          }
          setIsModalOpen(false);
          fetchData();
      } catch (error: any) {
          message.error(error.response?.data?.message || tr('Thao tác thất bại!', 'Operation failed!', '操作に失敗しました。'));
      } finally { setLoading(false); }
  };

  const columns = [
      { 
        title: tr('Tiêu đề bản tin', 'Post Title', 'お知らせタイトル'), 
        dataIndex: 'title', 
        key: 'title',
        render: (t: string) => <span className="font-semibold text-slate-700">{t}</span> 
      },
      { 
        title: tr('Chuyên mục', 'Category', 'カテゴリ'), 
        dataIndex: ['menu', 'title'], 
        render: (t: string) => <Tag color="blue" className="border-none px-3 rounded-full">{t}</Tag> 
      },
      {
          title: tr('Đối tượng', 'Audience', '対象範囲'),
          render: (_: any, record: any) => (
              record.isPublic === false 
              ? <Tag icon={<TeamOutlined />} color="warning" className="border-none">{record.targets?.length || 0} {tr('Phòng', 'Depts', '部署')}</Tag>
              : <Tag icon={<GlobalOutlined />} color="success" className="border-none">{tr('Tất cả', 'Everyone', '全員')}</Tag>
          )
      },
      {
        title: tr('Lượt xem', 'Views', '閲覧数'),
        align: 'center' as const,
        render: (_: any, record: any) => (
          <Button 
            type="text" 
            className="flex items-center gap-1 mx-auto text-blue-500 hover:bg-blue-50 rounded-full"
            icon={<EyeOutlined />} 
            onClick={() => handleShowViewers(record)}
          >
            {record._count?.views || 0}
          </Button>
        )
      },
      { 
        title: tr('Ngày đăng', 'Published Date', '投稿日'), 
        dataIndex: 'createdAt', 
        render: (d: string) => <span className="text-slate-400 text-xs">{new Date(d).toLocaleDateString(dateLocale)}</span> 
      },
      {
          title: tr('Quản trị', 'Actions', '操作'),
          align: 'right' as const,
          render: (_: any, record: any) => (
              <Space>
                  <Tooltip title={tr('Sửa bài', 'Edit post', '投稿を編集')}><Button type="text" className="text-blue-600" icon={<EditOutlined />} onClick={() => handleOpenEdit(record)} /></Tooltip>
                  <Popconfirm
                    title={tr('Xóa bài viết?', 'Delete this post?', 'この投稿を削除しますか？')}
                    okText={tr('Xóa', 'Delete', '削除')}
                    cancelText={tr('Hủy', 'Cancel', 'キャンセル')}
                    onConfirm={() => handleDelete(record.id)}
                    okButtonProps={{ danger: true }}
                  >
                      <Button type="text" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
              </Space>
          )
      }
  ];

  const handleDelete = async (id: string) => {
    try {
        await axiosClient.delete(`/posts/${id}`);
        message.success(tr('Đã xóa', 'Deleted successfully', '削除しました'));
        fetchData();
    } catch (e) { message.error(tr('Lỗi khi xóa', 'Failed to delete', '削除に失敗しました')); }
  };

  return (
    <div className="bg-slate-50 min-h-screen p-2 md:p-6">
      <div className="flex justify-between items-center mb-8">
         <div>
            <h1 className="text-2xl font-bold text-slate-800 m-0">{tr('Tổng quan hệ thống', 'System Overview', 'システム概要')}</h1>
            <p className="text-slate-400 m-0">{tr('Chào mừng bạn trở lại, hôm nay có gì mới?', "Welcome back, what's new today?", 'おかえりなさい。本日の最新情報をご確認ください。')}</p>
         </div>
         <Button icon={<ReloadOutlined />} onClick={fetchData} className="rounded-lg shadow-sm">{tr('Làm mới', 'Refresh', '更新')}</Button>
      </div>
      
      <Row gutter={[24, 24]} className="mb-8">
        <Col xs={24} sm={8}>
          <Card bordered={false} className="shadow-sm rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white">
            <Statistic 
                title={<span className="text-white/80">{tr('Nhân sự hệ thống', 'Total Users', '登録ユーザー数')}</span>} 
                value={stats.users} 
                valueStyle={{ color: '#fff', fontWeight: 'bold' }}
                prefix={<UserOutlined className="bg-white/20 p-2 rounded-lg mr-2" />} 
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card bordered={false} className="shadow-sm rounded-2xl bg-white">
            <Statistic 
                title={<span className="text-slate-400">{tr('Bản tin đã đăng', 'Published Posts', '公開済みお知らせ')}</span>} 
                value={stats.posts} 
                valueStyle={{ color: '#1e293b', fontWeight: 'bold' }}
                prefix={<FileTextOutlined className="text-emerald-500 bg-emerald-50 p-2 rounded-lg mr-2" />} 
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Button 
            type="primary" 
            size="large" 
            icon={<PlusOutlined />} 
            className="w-full h-full rounded-2xl text-lg font-bold shadow-lg shadow-indigo-200" 
            onClick={handleOpenCreate}
          >
            {tr('SOẠN TIN MỚI', 'NEW POST', '新規お知らせ作成')}
          </Button>
        </Col>
      </Row>

      <Card bordered={false} className="shadow-sm rounded-2xl" title={<span className="font-bold text-slate-700">{tr('Dòng thời gian tin tức', 'News Timeline', 'お知らせタイムライン')}</span>}>
          <Table 
            rowKey="id" 
            columns={columns} 
            dataSource={posts} 
            loading={loading}
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 8 }}
            className="custom-table"
          />
      </Card>

      <Modal 
        title={<div className="flex items-center gap-2 border-b pb-4"><SendOutlined className="text-indigo-500" /><span className="text-lg font-bold">{editingPost ? tr('Chỉnh sửa tin tức', 'Edit Post', 'お知らせの編集') : tr('Soạn thảo bản tin mới', 'Compose New Post', '新規お知らせの作成')}</span></div>}
        open={isModalOpen} 
        onCancel={() => setIsModalOpen(false)} 
        footer={null} 
        width="min(96vw, 1000px)" 
        centered
        maskClosable={false}
      >
         <Form form={form} layout="vertical" onFinish={handleSubmit} className="mt-6">
            <Form.Item name="title" label={<span className="font-bold">{tr('Tiêu đề thông báo', 'Announcement Title', 'お知らせタイトル')}</span>} rules={[{ required: true, message: tr('Vui lòng nhập tiêu đề', 'Please enter a title', 'タイトルを入力してください') }]}><Input size="large" className="rounded-lg" placeholder={tr('Ví dụ: Thông báo nghỉ lễ 2/9...', 'e.g., National Holiday Notice...', '例：祝日休業のお知らせ...')} /></Form.Item>
            <Row gutter={24}>
                <Col xs={24} sm={12}>
                    <Form.Item name="menuId" label={<span className="font-bold">{tr('Chuyên mục', 'Category', 'カテゴリ')}</span>} rules={[{ required: true, message: tr('Vui lòng chọn chuyên mục', 'Please select a category', 'カテゴリを選択してください') }]}>
                        <Select placeholder={tr('Chọn mục', 'Select category', 'カテゴリを選択')} size="large" className="rounded-lg">
                            {menus.map(m => <Select.Option key={m.id} value={m.id}>{tMenu(m.title)}</Select.Option>)}
                        </Select>
                    </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                    <Form.Item name="sendType" label={<span className="font-bold">{tr('Đối tượng nhận tin', 'Target Audience', '配信対象')}</span>}>
                        <Radio.Group size="large" className="w-full" onChange={(e) => setSendToAll(e.target.value === 'ALL')}>
                            <Radio.Button value="ALL" className="w-1/2 text-center"><GlobalOutlined /> {tr('Công khai', 'Public', '全体公開')}</Radio.Button>
                            <Radio.Button value="DEPT" className="w-1/2 text-center"><TeamOutlined /> {tr('Nội bộ', 'Internal', '部署限定')}</Radio.Button>
                        </Radio.Group>
                    </Form.Item>
                </Col>
            </Row>

            {!sendToAll && (
                <Form.Item 
                  name="targetDeptIds" 
                  label={<span className="font-bold text-orange-600 uppercase text-xs">{tr('Gửi đích danh cho các phòng ban', 'Target Specific Departments', '配信先部署を指定')}</span>} 
                  rules={[{ required: true, message: tr('Vui lòng chọn ít nhất 1 phòng ban!', 'Please select at least 1 department!', '部署を1つ以上選択してください。') }]}
                >
                    <Select mode="multiple" placeholder={tr('Chọn các phòng ban...', 'Select departments...', '部署を選択してください...')} size="large" className="rounded-lg">
                        {departments.map(d => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
                    </Select>
                </Form.Item>
            )}

            <Form.Item 
                name="content" 
                label={<span className="font-bold">{tr('Nội dung chi tiết', 'Detailed Content', '詳細内容')}</span>} 
                rules={[{ required: true, message: tr('Vui lòng nhập nội dung!', 'Please enter content!', '内容を入力してください。') }]}
            >
                <ReactQuill 
                    theme="snow" 
                    modules={quillModules}
                    placeholder={tr('Viết nội dung tin tức tại đây...', 'Write announcement content here...', 'お知らせの本文を入力してください...')}
                    className="editor-custom rounded-xl"
                    style={{ height: '300px', marginBottom: '60px' }} 
                />
            </Form.Item>

            <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-100 mb-8 mt-12">
                <p className="font-bold mb-4 text-slate-600 uppercase text-xs tracking-widest"><PaperClipOutlined /> {tr('Tệp đính kèm & Tài liệu', 'Attachments & Documents', '添付ファイル・資料')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                    {attachments.map((item, index) => (
                      <div key={index} className="flex items-center justify-between bg-white p-3 rounded-xl shadow-xs border border-white">
                        <Space>
                           {item.type === 'image' ? <FileImageOutlined className="text-orange-500" /> : item.type === 'link' ? <LinkOutlined className="text-blue-500" /> : <FilePdfOutlined className="text-red-500" />}
                           <span className="text-xs font-medium truncate max-w-[160px] sm:max-w-[200px]">{item.name}</span>
                        </Space>
                        <Button danger type="text" size="small" icon={<DeleteOutlined />} onClick={() => setAttachments(prev => prev.filter((_, i) => i !== index))} />
                      </div>
                    ))}
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                    <Upload 
                        name="files" 
                        action={`${API_URL}/upload`} 
                        headers={{ Authorization: `Bearer ${localStorage.getItem('token')}` }} 
                        showUploadList={false} 
                        onChange={handleUpload}
                    >
                        <Button size="large" className="rounded-lg w-full sm:w-auto" icon={<UploadOutlined />}>{tr('Tải File', 'Upload File', 'ファイル添付')}</Button>
                    </Upload>
                    <div className="flex flex-1 gap-2">
                        <Input placeholder={tr('Dán link tài liệu bổ sung...', 'Paste additional document link...', '関連資料のURLを貼り付け...')} size="large" className="rounded-lg" value={linkInput} onChange={e => setLinkInput(e.target.value)} />
                        <Button type="primary" size="large" className="rounded-lg" icon={<PlusOutlined />} onClick={() => { if(!linkInput) return; setAttachments(prev => [...prev, { name: linkInput, path: linkInput, type: 'link' }]); setLinkInput(''); }}>{tr('Thêm', 'Add', '追加')}</Button>
                    </div>
                </div>
            </div>

            <div className="flex justify-end gap-3 pt-6 border-t">
                <Button size="large" className="px-8 rounded-xl" onClick={() => setIsModalOpen(false)}>{tr('Đóng', 'Close', '閉じる')}</Button>
                <Button type="primary" size="large" className="px-10 rounded-xl shadow-lg shadow-indigo-200" htmlType="submit" loading={loading} icon={<SendOutlined />}>
                   {editingPost ? tr('Lưu thay đổi', 'Save Changes', '変更を保存') : tr('Xuất bản tin', 'Publish Post', '公開する')}
                </Button>
            </div>
         </Form>
      </Modal>

      {/* Modal Lượt xem */}
      <Modal
        title={<span className="font-bold text-slate-700">{tr('Thống kê người đã xem', 'Viewer Statistics', '閲覧者一覧')}</span>}
        open={isViewModalOpen}
        onCancel={() => setIsViewModalOpen(false)}
        footer={[<Button key="close" className="rounded-lg" onClick={() => setIsViewModalOpen(false)}>{tr('Đóng lại', 'Close', '閉じる')}</Button>]}
        centered
      >
        <List
          itemLayout="horizontal"
          dataSource={viewingUserList}
          renderItem={(item: any) => (
            <List.Item>
              <List.Item.Meta
                avatar={<Avatar src={`https://ui-avatars.com/api/?name=${item.user?.fullName}&background=random`} />}
                title={<span className="font-bold text-slate-700">{item.user?.fullName}</span>}
                description={
                  <div className="flex items-center gap-2">
                    <Tag color="blue" className="text-[10px] border-none">{item.user?.department?.name}</Tag>
                    <span className="text-slate-400 text-xs">{new Date(item.createdAt).toLocaleString(dateLocale)}</span>
                  </div>
                }
              />
            </List.Item>
          )}
        />
      </Modal>
      
      <style>{`
        .editor-custom .ql-container { border-bottom-left-radius: 12px; border-bottom-right-radius: 12px; font-family: 'Inter', sans-serif; }
        .editor-custom .ql-toolbar { border-top-left-radius: 12px; border-top-right-radius: 12px; background: #f8fafc; }
        html.dark .editor-custom .ql-toolbar { background: #0f172a; }
        .custom-table .ant-table-thead > tr > th { background: #f8fafc; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em; }
        html.dark .custom-table .ant-table-thead > tr > th { background: #162032; color: #cbd5e1; }
        .ant-modal-content { border-radius: 24px; padding: 24px; }
      `}</style>
    </div>
  );
};

export default Dashboard;