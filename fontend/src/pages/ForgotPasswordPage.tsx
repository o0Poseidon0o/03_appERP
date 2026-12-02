import React, { useState } from 'react';
import { Form, Input, Button, message, Alert } from 'antd';
import { MailOutlined, ArrowLeftOutlined, NumberOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import axiosClient from '../api/axiosClient';
import { useLanguage } from '../contexts/LanguageContext';
import AuthLayout from '../layout/AuthLayout';

// Định nghĩa kiểu dữ liệu cho form values
interface ForgotPasswordFormValues {
  userId: string;
}

const ForgotPasswordPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const navigate = useNavigate();
  const { t } = useLanguage();

  // Thay 'any' bằng interface đã định nghĩa
  const onFinish = async (values: ForgotPasswordFormValues) => {
    setLoading(true);
    try {
      await axiosClient.post('/auth/forgot-password', {
        id: values.userId,
      });

      setIsSuccess(true);
      message.success(t('auth.tempPassSentSuccess'));
    } catch (error: unknown) { // Dùng unknown thay vì any để an toàn hơn
      // Ép kiểu error để lấy message
      const err = error as { response?: { data?: { message?: string } } };
      const msg = err.response?.data?.message || t('auth.genericError');
      message.error(msg);
    } finally {
      setLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <AuthLayout 
        title={t('auth.checkEmailTitle')} 
        subtitle={t('auth.checkEmailSubtitle')}
      >
        <div className="text-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                 <MailOutlined className="text-3xl text-green-600" />
            </div>
            <Alert 
                message={t('auth.emailSentTitle')} 
                description={t('auth.emailSentDesc')}
                type="success" 
                showIcon 
                className="mb-6 text-left"
            />
            <Button 
                type="primary" 
                block 
                size="large"
                onClick={() => navigate('/login')}
                className="h-12"
            >
                {t('auth.backToLogin')}
            </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout 
      title={t('auth.recoverTitle')} 
      subtitle={t('auth.recoverSubtitle')}
    >
        <Form 
            name="forgot-password" 
            onFinish={onFinish} 
            layout="vertical" 
            size="large"
        >
          <Form.Item
            label={t('auth.employeeId')}
            name="userId"
            rules={[{ required: true, message: t('auth.employeeIdRequired') }]}
          >
            <Input 
                prefix={<NumberOutlined className="text-gray-400 mr-2" />} 
                placeholder={t('auth.employeeIdPlaceholder')} 
                className="py-3 rounded-lg"
            />
          </Form.Item>

          <Form.Item>
            <Button 
                type="primary" 
                htmlType="submit" 
                loading={loading} 
                block 
                className="h-12 font-semibold bg-indigo-600 hover:bg-indigo-500 shadow-md border-none rounded-lg"
            >
              {t('auth.sendRequest')}
            </Button>
          </Form.Item>

          <div className="text-center mt-4">
            <Link to="/login" className="flex items-center justify-center gap-2 text-gray-500 hover:text-indigo-600 transition-colors">
                <ArrowLeftOutlined /> {t('auth.backToLogin')}
            </Link>
          </div>
        </Form>
    </AuthLayout>
  );
};

export default ForgotPasswordPage;