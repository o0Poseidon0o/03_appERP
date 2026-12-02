import React from 'react';
import { Tooltip } from 'antd';
import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';

interface ThemeToggleProps {
  compact?: boolean;
  onDarkSurface?: boolean;
}

const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact = false, onDarkSurface = false }) => {
  const { isDarkMode, toggleTheme } = useTheme();
  const { tr } = useLanguage();

  const tooltipTitle = isDarkMode
    ? tr('Chuyển sang chế độ sáng', 'Switch to Light Mode', 'ライトモードに切り替え')
    : tr('Chuyển sang chế độ tối', 'Switch to Dark Mode', 'ダークモードに切り替え');

  if (compact) {
    return (
      <Tooltip title={tooltipTitle} placement="bottom">
        <button
          type="button"
          onClick={(e) => toggleTheme(e)}
          aria-label={tooltipTitle}
          className={`relative inline-flex items-center justify-center w-9 h-9 rounded-full border cursor-pointer transition-all duration-300 active:scale-90 ${
            onDarkSurface
              ? 'border-white/25 bg-white/15 text-amber-300 hover:bg-white/25'
              : isDarkMode
                ? 'border-slate-700 bg-slate-800/90 text-amber-300 hover:bg-slate-700 hover:border-slate-600 shadow-sm'
                : 'border-slate-200 bg-white text-indigo-600 hover:bg-slate-50 hover:border-slate-300 shadow-xs'
          }`}
        >
          <span
            className={`absolute transition-all duration-300 ${
              isDarkMode ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-50'
            }`}
          >
            <MoonOutlined style={{ fontSize: 16 }} />
          </span>
          <span
            className={`absolute transition-all duration-300 ${
              isDarkMode ? 'opacity-0 rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100'
            }`}
          >
            <SunOutlined style={{ fontSize: 16 }} />
          </span>
        </button>
      </Tooltip>
    );
  }

  return (
    <Tooltip title={tooltipTitle} placement="bottom">
      <button
        type="button"
        role="switch"
        aria-checked={isDarkMode}
        aria-label={tooltipTitle}
        onClick={(e) => toggleTheme(e)}
        className={`relative inline-flex items-center h-8 w-[60px] rounded-full p-1 border cursor-pointer transition-all duration-300 focus:outline-none active:scale-95 ${
          isDarkMode
            ? 'bg-slate-800 border-slate-700 hover:border-indigo-500/60 shadow-inner'
            : 'bg-slate-100 border-slate-200 hover:border-amber-300 shadow-inner'
        }`}
      >
        <span className="flex items-center justify-between w-full px-1 text-[11px] pointer-events-none">
          <SunOutlined
            className={`transition-opacity duration-300 ${
              isDarkMode ? 'text-slate-500 opacity-60' : 'text-amber-500 opacity-0'
            }`}
          />
          <MoonOutlined
            className={`transition-opacity duration-300 ${
              isDarkMode ? 'text-indigo-300 opacity-0' : 'text-slate-400 opacity-70'
            }`}
          />
        </span>

        <span
          className={`absolute top-1 left-1 w-6 h-6 rounded-full flex items-center justify-center shadow-sm transition-all duration-300 ease-out ${
            isDarkMode
              ? 'translate-x-[26px] bg-indigo-500 text-white'
              : 'translate-x-0 bg-white text-amber-500'
          }`}
        >
          {isDarkMode ? (
            <MoonOutlined style={{ fontSize: 12 }} />
          ) : (
            <SunOutlined style={{ fontSize: 13 }} />
          )}
        </span>
      </button>
    </Tooltip>
  );
};

export default ThemeToggle;
