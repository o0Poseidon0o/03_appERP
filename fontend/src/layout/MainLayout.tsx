import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Layout, Menu, Button, Dropdown, Avatar, Badge, List, Popover, 
  theme as antTheme, Drawer, type MenuProps, Tooltip, notification 
} from 'antd'; // [UPDATE] Import thêm notification
import { 
  MenuFoldOutlined, MenuUnfoldOutlined, 
  UserOutlined, DashboardOutlined, 
  ReadOutlined, BellOutlined,
  LogoutOutlined, FileTextOutlined,
  TeamOutlined, ApartmentOutlined, SafetyCertificateOutlined,
  UnorderedListOutlined,
  TagsOutlined,
  DatabaseOutlined,
  BarChartOutlined,
  AppstoreOutlined, 
  CloseOutlined,
  NodeIndexOutlined,
  DesktopOutlined, 
  RadarChartOutlined,
  VideoCameraOutlined,
  CloudServerOutlined,
  ExclamationCircleOutlined // [UPDATE] Import Icon cảnh báo
} from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useSocket } from '../contexts/SocketContext'; // [UPDATE] Import Socket Context
import { useHasPermission } from '../hooks/useHasPermission';
import { useBranding } from '../hooks/useBranding';
import LanguageSwitcher from '../components/LanguageSwitcher';
import ThemeToggle from '../components/ThemeToggle';
import axiosClient from '../api/axiosClient';
import useMediaQuery from '../hooks/useMediaQuery';

const { Header, Sider, Content } = Layout;

// --- MENU COMPONENT ---
interface SideMenuProps {
    collapsed: boolean;
    isMobile: boolean;
    isDarkMode: boolean;
    locationPath: string;
    openKeys: string[]; 
    onOpenChange: (keys: string[]) => void;
    menuItems: MenuProps['items'];
    onMenuClick: MenuProps['onClick'];
}

const SideMenu: React.FC<SideMenuProps> = ({ collapsed, isMobile, isDarkMode, locationPath, openKeys, onOpenChange, menuItems, onMenuClick }) => {
    const branding = useBranding();
    const shortMark = (branding.companyName || 'E').trim().charAt(0).toUpperCase();
    return (
    <>
      <div className={`h-16 flex items-center justify-center border-b border-slate-700/50 ${isDarkMode ? 'bg-[#0f172a]' : 'bg-[#001529]'} shadow-md relative overflow-hidden px-2`}>
          <div className={`text-xl font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent transition-all duration-300 truncate ${collapsed && !isMobile ? 'opacity-0 scale-50' : 'opacity-100 scale-100'}`}>
              {branding.appTitle}
          </div>
          {collapsed && !isMobile && <div className="text-white font-bold text-xl absolute transition-all duration-500">{shortMark}</div>}
      </div>
      <Menu 
          theme="dark" 
          mode="inline" 
          selectedKeys={[locationPath]} 
          openKeys={openKeys} 
          onOpenChange={onOpenChange}
          items={menuItems} 
          onClick={onMenuClick}
          className="bg-transparent mt-2 border-r-0 font-medium" 
      />
    </>
    );
};

// --- APP LAUNCHER OVERLAY COMPONENT ---
interface AppLauncherProps {
    isOpen: boolean;
    onClose: () => void;
    menuItems: any[];
    onNavigate: (path: string) => void;
    isDarkMode: boolean;
}

const AppLauncher: React.FC<AppLauncherProps> = ({ isOpen, onClose, menuItems, onNavigate, isDarkMode }) => {
    const { t } = useLanguage();
    if (!isOpen) return null;

    const flatApps: any[] = [];
    
    menuItems.forEach(item => {
        if (!item) return;
        if (!item.children && item.key && item.key !== 'divider') {
            flatApps.push(item);
        }
        else if (item.children) {
             flatApps.push({
                 ...item,
                 link: item.children[0]?.key || item.key,
                 isGroup: true
             });
        }
    });

    const appModules = flatApps.map(item => {
        return {
            key: item.key,
            label: item.label,
            icon: item.icon,
            link: item.link || item.key,
            colorClass: item.key.includes('warehouse') ? 'bg-orange-500' : 
                        item.key.includes('system') ? 'bg-gray-600' : 
                        item.key.includes('posts') ? 'bg-purple-500' : 
                        item.key.includes('user') ? 'bg-blue-500' : 
                        item.key.includes('itam') ? 'bg-teal-600' : 
                        item.key.includes('camera') ? 'bg-rose-600' : 
                        'bg-indigo-600'
        };
    });

    return (
        <div className={`fixed inset-0 z-50 transition-all duration-300 flex flex-col ${isDarkMode ? 'bg-gray-900/95' : 'bg-slate-100/95'} backdrop-blur-md`}>
            <div className="h-16 flex items-center justify-between px-6 border-b border-gray-200/10">
                <span className={`text-2xl font-bold ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>{t('common.apps')}</span>
                <Button 
                    type="text" 
                    icon={<CloseOutlined style={{ fontSize: 24 }} />} 
                    onClick={onClose} 
                    className={isDarkMode ? 'text-white hover:bg-white/10' : 'text-slate-800 hover:bg-slate-200'}
                />
            </div>
            <div className="flex-1 overflow-y-auto p-8 md:p-12">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6 md:gap-8 max-w-7xl mx-auto">
                    {appModules.map((app: any) => (
                        <div 
                            key={app.key}
                            onClick={() => { onNavigate(app.link); onClose(); }}
                            className={`group cursor-pointer flex flex-col items-center justify-center p-6 rounded-2xl transition-all duration-200
                                ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-white hover:shadow-xl'}
                            `}
                        >
                            <div className={`w-16 h-16 md:w-20 md:h-20 rounded-2xl shadow-lg flex items-center justify-center text-white mb-4 text-3xl md:text-4xl transition-transform duration-200 group-hover:scale-110 ${app.colorClass}`}>
                                {app.icon}
                            </div>
                            <span className={`text-center font-semibold text-sm md:text-base ${isDarkMode ? 'text-gray-200' : 'text-slate-700'}`}>
                                {app.label}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

// --- MAIN LAYOUT ---
const MainLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [appLauncherOpen, setAppLauncherOpen] = useState(false); 
  
  const [openKeys, setOpenKeys] = useState<string[]>([]);

  const { user, logout } = useAuth();
  const { isDarkMode } = useTheme();
  const { t, tDb, tMenu, tRole, dateLocale } = useLanguage();
  const branding = useBranding();
  const { socket, isConnected } = useSocket(); // [UPDATE] Khởi tạo Socket
  const { hasPermission } = useHasPermission(); 
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = antTheme.useToken();
  const isMobile = useMediaQuery('(max-width: 768px)');
  const isTablet = useMediaQuery('(max-width: 1024px)');

  const [dynamicMenus, setDynamicMenus] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Tự động thu gọn Sidebar trên màn hình máy tính bảng (768px - 1024px) để nhường diện tích hiển thị bảng
  useEffect(() => {
    if (isTablet && !isMobile) {
      setCollapsed(true);
    }
  }, [isTablet, isMobile]);

  // LOGIC 1: BẮT TÍN HIỆU TỪ TRANG LOGIN ĐỂ MỞ APP LAUNCHER
  useEffect(() => {
    if (location.state && location.state.openAppLauncher) {
        setAppLauncherOpen(true);
        window.history.replaceState({}, document.title);
    }
  }, [location]);

  // LOGIC 2: GIỮ TRẠNG THÁI MENU KHI LOAD TRANG
  useEffect(() => {
    const pathname = location.pathname;
    const keys: string[] = []; 
    if (pathname.startsWith('/posts')) keys.push('grp-posts'); 
    if (pathname.startsWith('/warehouse')) keys.push('grp-warehouse'); 
    if (pathname.startsWith('/admin') && pathname !== '/admin/users') keys.push('grp-system'); 
    if (pathname.startsWith('/itam')) keys.push('grp-itam');
    
    setOpenKeys(prev => {
        const uniqueKeys = new Set([...prev, ...keys]);
        return Array.from(uniqueKeys);
    });
  }, [location.pathname]);

  const onOpenChange = (keys: string[]) => setOpenKeys(keys);

  // LOGIC 3: FETCH DATA MENU
  useEffect(() => {
    const fetchMenus = async () => {
        try {
            const res = await axiosClient.get('/menus');
            setDynamicMenus(res.data.data || []);
        } catch (e) { console.error("Lỗi tải menu", e); }
    };
    fetchMenus();
  }, []);

  // LOGIC 4: LẤY VÀ CẬP NHẬT THÔNG BÁO
  const fetchNoti = useCallback(async () => {
      try {
          const res = await axiosClient.get('/notifications');
          setNotifications(res.data.data.notifications);
          setUnreadCount(res.data.data.unreadCount);
      } catch (e) { /* silent */ }
  }, []);

  useEffect(() => {
      fetchNoti(); // Fetch lần đầu
      // Giảm tần suất polling xuống (hoặc bỏ hẳn) vì giờ đã có Socket lo việc realtime
      const interval = setInterval(fetchNoti, 60000); 
      return () => clearInterval(interval);
  }, [fetchNoti]);

  // [MỚI] LOGIC 5: LẮNG NGHE SOCKET THÔNG BÁO TỪ BACKEND
  useEffect(() => {
    if (socket && isConnected) {
        const handleHardwareAlert = (data: any) => {
            // 1. Fetch lại danh sách thông báo để cập nhật Chuông
            fetchNoti();

            // 2. Hiển thị Popup góc phải màn hình
            notification.warning({
                message: <span className="font-bold text-orange-600">{data.message ? tDb(data.message) : t('common.hardwareChange')}</span>,
                description: (
                    <div className="text-xs text-gray-600 mt-1">
                        {Array.isArray(data.details) ? (
                            <ul className="list-disc pl-4 m-0 space-y-1">
                                {data.details.map((detail: string, i: number) => <li key={i}>{tDb(detail)}</li>)}
                            </ul>
                        ) : (
                            <span>{tDb(data.details)}</span>
                        )}
                    </div>
                ),
                icon: <ExclamationCircleOutlined style={{ color: '#faad14' }} />,
                duration: 8, 
                placement: 'topRight'
            });
        };

        // Lắng nghe sự kiện
        socket.on("hardware_alert", handleHardwareAlert);

        return () => {
            // Cleanup khi component unmount
            socket.off("hardware_alert", handleHardwareAlert);
        };
    }
  }, [socket, isConnected, fetchNoti, t, tDb]);

  const handleReadNoti = async (open: boolean) => {
      if (open && unreadCount > 0) {
          try {
            await axiosClient.patch('/notifications/read-all');
            setUnreadCount(0);
            fetchNoti();
          } catch(e) { /* empty */ }
      }
  };

  // LOGIC 6: CẤU HÌNH MENU ITEMS (SIDEBAR)
  const menuItems = useMemo<MenuProps['items']>(() => {
    const items: MenuProps['items'] = [];

    if (user?.roleId !== 'ROLE-USER') {
      items.push({ key: '/', icon: <DashboardOutlined />, label: t('nav.overview') });
    }

    items.push({ 
        key: 'grp-posts', icon: <ReadOutlined />, label: t('nav.news'),
        children: [
            { key: '/posts', label: t('nav.allNews') }, 
            ...dynamicMenus.map(m => ({ key: `/posts?menuId=${m.id}`, label: tMenu(m.title), icon: <FileTextOutlined /> }))
        ]
    });
    
    if (hasPermission('USER_VIEW')) {
      items.push({ key: '/admin/users', icon: <TeamOutlined />, label: t('nav.users') });
    }

    const canSeeAssets = hasPermission('ITAM_ASSET_VIEW') || user?.roleId === 'ROLE-ADMIN' || user?.roleId === 'IT_MANAGER';
    if (canSeeAssets) {
        items.push({
            key: 'grp-itam', icon: <DesktopOutlined />, label: t('nav.itam'),
            children: [
                { key: '/itam/dashboard', label: t('nav.itamDashboard'), icon: <BarChartOutlined /> }, 
                { key: '/itam', label: t('nav.itamAssets'), icon: <DatabaseOutlined /> }, 
                { key: '/itam/software-inventory', label: t('nav.itamSoftware'), icon: <AppstoreOutlined /> },
                { key: '/itam/network-scan', label: t('nav.itamNetwork'), icon: <RadarChartOutlined /> },
                ...(hasPermission('ITAM_ASSET_CREATE') ? [
                    { key: '/itam/peripherals', label: t('nav.itamPeripherals'), icon: <TagsOutlined /> },
                ] : [])
            ]
        });
    }

    const canSeeCamera = hasPermission('CAMERA_VIEW') || hasPermission('CAMERA_MANAGE') || user?.roleId === 'ROLE-ADMIN';
    if (canSeeCamera) {
        items.push({ key: '/camera', icon: <VideoCameraOutlined />, label: t('nav.camera') });
    }

    const canSeeSystem = hasPermission('DEPT_VIEW') || hasPermission('FACTORY_VIEW') || hasPermission('ROLE_VIEW') || hasPermission('MENU_VIEW') || hasPermission('WORKFLOW_VIEW') || user?.roleId === 'ROLE-ADMIN';
    if (canSeeSystem) {
      items.push({ 
          key: 'grp-system', label: t('nav.system'), icon: <ApartmentOutlined />,
          children: [
              ...((hasPermission('DEPT_VIEW') || hasPermission('FACTORY_VIEW')) ? [{ key: '/admin/departments', label: t('nav.departments') }] : []),
              ...(hasPermission('ROLE_VIEW') ? [{ key: '/admin/roles', icon: <SafetyCertificateOutlined />, label: t('nav.roles') }] : []),
              ...(user?.roleId === 'ROLE-ADMIN' ? [{ key: '/admin/menus', icon: <UnorderedListOutlined />, label: t('nav.menus') }] : []),
              ...((user?.roleId === 'ROLE-ADMIN' || hasPermission('WORKFLOW_VIEW')) ? [{ key: '/admin/workflows', icon: <NodeIndexOutlined />, label: t('nav.workflows') }] : []),
              ...(user?.roleId === 'ROLE-ADMIN' ? [{ key: '/admin/server', icon: <CloudServerOutlined />, label: t('nav.serverAdmin') }] : []),
          ]
      });
    }

    return items;
  }, [user, dynamicMenus, hasPermission, t, tMenu]);

  const handleMenuClick: MenuProps['onClick'] = (e) => {
      navigate(e.key);
      if (isMobile) setMobileMenuOpen(false);
  };

  // --- RENDER HELPERS ---
  const notiContent = (
      <div className="w-[calc(100vw-48px)] sm:w-80 max-h-96 overflow-y-auto">
          <List dataSource={notifications} renderItem={item => (
              <List.Item 
                  className={`p-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 ${!item.isRead ? 'bg-blue-50/60' : ''}`} 
                  // Sửa lại đoạn click: Nếu notification có link thì chuyển hướng đến link đó, không thì về /posts
                  onClick={() => navigate(item.link || '/posts')}
              >
                  <List.Item.Meta 
                      avatar={<Avatar style={{ backgroundColor: (item.title?.includes('Cảnh báo') || item.title?.includes('⚠️') || item.title?.includes('🚨')) ? '#faad14' : '#1890ff' }} icon={(item.title?.includes('Cảnh báo') || item.title?.includes('⚠️') || item.title?.includes('🚨')) ? <ExclamationCircleOutlined /> : <BellOutlined />} size="small" />}
                      title={<span className="text-sm font-semibold text-slate-700">{tDb(item.title)}</span>}
                      description={
                        <div>
                            <div className="text-xs text-slate-500 line-clamp-2">{tDb(item.message)}</div>
                            <div className="text-[10px] text-slate-400 mt-1">{new Date(item.createdAt).toLocaleString(dateLocale)}</div>
                        </div>
                      }
                  />
              </List.Item>
          )} />
          {notifications.length === 0 && <div className="p-8 text-center text-gray-400 flex flex-col items-center"><BellOutlined className="text-2xl mb-2 opacity-30"/>{t('common.noNotifications')}</div>}
      </div>
  );

  const userDropdown: MenuProps = {
    items: [
        { key: 'info', label: <div className="px-2 py-1"><div className="font-bold text-base">{user?.fullName}</div><div className="text-xs text-gray-500">@{(user as any)?.username}</div></div>, disabled: true },
        { type: 'divider' },
        { key: 'profile', icon: <UserOutlined />, label: t('common.profile'), onClick: () => navigate('/profile') },
        { key: 'logout', icon: <LogoutOutlined />, label: t('common.logout'), danger: true, onClick: logout },
    ]
  };

  return (
    <Layout className="h-screen overflow-hidden">
      <AppLauncher 
        isOpen={appLauncherOpen} 
        onClose={() => setAppLauncherOpen(false)} 
        menuItems={menuItems || []} 
        onNavigate={(path) => navigate(path)}
        isDarkMode={isDarkMode}
      />

      {!isMobile && (
          <Sider 
            trigger={null} collapsible collapsed={collapsed} width={240}
            style={{ background: isDarkMode ? '#0f172a' : '#001529' }}
            className="shadow-xl z-20 border-r border-slate-800/80"
          >
            <SideMenu 
                collapsed={collapsed} 
                isMobile={false} 
                isDarkMode={isDarkMode}
                locationPath={location.pathname} 
                openKeys={openKeys}
                onOpenChange={onOpenChange}
                menuItems={menuItems} 
                onMenuClick={handleMenuClick} 
            />
          </Sider>
      )}

      <Drawer
        placement="left" onClose={() => setMobileMenuOpen(false)} open={mobileMenuOpen}
        styles={{ body: { padding: 0, background: isDarkMode ? '#0f172a' : '#001529' } }} width={260} closable={false}
      >
         <SideMenu 
            collapsed={false} 
            isMobile={true} 
            isDarkMode={isDarkMode}
            locationPath={location.pathname} 
            openKeys={openKeys}
            onOpenChange={onOpenChange}
            menuItems={menuItems} 
            onMenuClick={handleMenuClick} 
        />
      </Drawer>
      
      <Layout>
        <Header 
            style={{ 
                background: isDarkMode ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)', 
                borderBottom: isDarkMode ? '1px solid #1e293b' : '1px solid #e2e8f0',
                padding: '0 16px',
                height: 64
            }} 
            className="flex justify-between items-center sticky top-0 z-10 backdrop-blur-md"
        >
            <div className="flex items-center gap-2 md:gap-4 overflow-hidden">
                <Tooltip title={t('common.apps')}>
                    <Button 
                        type="text"
                        icon={<AppstoreOutlined style={{ fontSize: 22 }} />}
                        onClick={() => setAppLauncherOpen(true)}
                        className={`flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-full transition-all ${isDarkMode ? 'text-slate-300 hover:bg-slate-800' : 'text-gray-600 hover:bg-gray-100 hover:text-indigo-600'}`}
                    />
                </Tooltip>

                <Button 
                    type="text" 
                    icon={collapsed || isMobile ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} 
                    onClick={() => isMobile ? setMobileMenuOpen(true) : setCollapsed(!collapsed)} 
                    style={{ fontSize: '18px' }}
                    className={`flex-shrink-0 ${isDarkMode ? 'text-slate-300 hover:bg-slate-800' : 'text-gray-600'}`}
                />

                {!isMobile && (
                    <div className="flex flex-col justify-center h-full whitespace-nowrap">
                        <span className={`text-sm md:text-base font-bold leading-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-800'}`}>
                            {t('common.managementSystem')}
                        </span>
                        <span className={`text-[10px] md:text-xs font-medium ${isDarkMode ? 'text-slate-400' : 'text-gray-500'}`}>{branding.appTitle}</span>
                    </div>
                )}
            </div>
            
            <div className="flex items-center gap-2 md:gap-3 flex-shrink-0">
                <LanguageSwitcher compact={isMobile} dark={isDarkMode} />

                <ThemeToggle compact={isMobile} />
                
                <Popover content={notiContent} title={t('common.notifications')} trigger="click" onOpenChange={handleReadNoti} placement="bottomRight" overlayClassName="noti-popover">
                    <Badge count={unreadCount} size="small" className="cursor-pointer flex items-center">
                        <div className={`p-2 rounded-full transition-colors ${isDarkMode ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-gray-100 text-gray-600'}`}>
                             <BellOutlined style={{ fontSize: 20 }} />
                        </div>
                    </Badge>
                </Popover>

                <Dropdown menu={userDropdown} trigger={['click']} placement="bottomRight">
                    <div className={`flex items-center gap-2 md:gap-3 cursor-pointer p-1 md:p-1.5 pl-2 md:pl-3 pr-1 md:pr-2 rounded-full border transition-all ${isDarkMode ? 'border-slate-700 hover:bg-slate-800 bg-slate-800/60' : 'border-gray-200 hover:bg-white bg-white hover:shadow-sm'}`}>
                        <div className="hidden sm:flex flex-col items-end mr-1">
                             <span className={`text-xs font-bold leading-none ${isDarkMode ? 'text-slate-100' : 'text-slate-700'}`}>{user?.fullName?.split(' ').pop()}</span>
                             <span className="text-[10px] text-slate-400 leading-none mt-0.5">{tRole(user?.role?.name || 'Admin', user?.role?.id || user?.roleId)}</span>
                        </div>
                        <Avatar 
                            style={{ backgroundColor: token.colorPrimary, verticalAlign: 'middle' }} 
                            icon={<UserOutlined />} 
                            src={`https://ui-avatars.com/api/?name=${user?.fullName}&background=random&color=fff`} 
                        />
                    </div>
                </Dropdown>
            </div>
        </Header>
        
        <Content 
            style={{ 
                margin: isMobile ? '8px' : '16px', 
                padding: 0,
                background: 'transparent',
                overflowY: 'auto',
                height: isMobile ? 'calc(100vh - 64px - 16px)' : 'calc(100vh - 64px - 32px)'
            }}
        >
            <div className={`h-full w-full rounded-xl overflow-hidden shadow-sm ${isDarkMode ? 'bg-[#0f172a] border border-slate-800/80' : 'bg-white border border-slate-200/60'} p-2 sm:p-4 md:p-6 overflow-y-auto`}>
                <Outlet />
            </div>
        </Content>
      </Layout>
    </Layout>
  );
};

export default MainLayout;