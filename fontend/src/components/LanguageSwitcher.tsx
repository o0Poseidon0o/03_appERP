import React from 'react';
import { Dropdown, Button, type MenuProps } from 'antd';
import { GlobalOutlined } from '@ant-design/icons';
import { useLanguage } from '../contexts/LanguageContext';
import { LANGUAGE_OPTIONS, type AppLanguage } from '../i18n';

interface LanguageSwitcherProps {
  compact?: boolean;
  dark?: boolean;
}

const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ compact = false, dark = false }) => {
  const { lang, setLang } = useLanguage();
  const current = LANGUAGE_OPTIONS.find((o) => o.code === lang) || LANGUAGE_OPTIONS[0];

  const items: MenuProps['items'] = LANGUAGE_OPTIONS.map((opt) => ({
    key: opt.code,
    label: (
      <div className="flex items-center justify-between gap-3 min-w-[120px]">
        <span>
          <span className="mr-1.5">{opt.flag}</span>
          <span className={opt.code === lang ? 'font-bold text-indigo-600' : ''}>{opt.label}</span>
        </span>
        {opt.code === lang && <span className="text-indigo-600 text-xs font-bold">✓</span>}
      </div>
    ),
    onClick: () => setLang(opt.code as AppLanguage),
  }));

  return (
    <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
      <Button
        size={compact ? 'small' : 'middle'}
        className={`flex items-center gap-1.5 font-medium rounded-full px-2.5 ${
          dark
            ? 'bg-slate-800/80 border-slate-700 text-gray-200 hover:bg-slate-700'
            : 'bg-white border-gray-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-600'
        }`}
      >
        <GlobalOutlined className="text-indigo-500" />
        <span className="text-xs">
          {current.flag} {compact ? current.shortLabel : current.label}
        </span>
      </Button>
    </Dropdown>
  );
};

export default LanguageSwitcher;
