import type { AppLanguage } from './index';

type MultiText = { en: string; ja: string };

const normKey = (s?: string | null): string =>
  (s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

// ============================================================================
// 1. ROLE NAMES (by Role ID first, then by Vietnamese name)
// ============================================================================
const ROLE_BY_ID: Record<string, MultiText> = {
  'ROLE-ADMIN': { en: 'Super Administrator', ja: '特権管理者 (Super Admin)' },
  'ROLE-DIRECTOR': { en: 'Director', ja: '取締役 / 工場長' },
  'ROLE-VICE_DIRECTOR': { en: 'Vice Director', ja: '副工場長 / 副社長' },
  'ROLE-ASSISTANT': { en: 'Executive Assistant', ja: '役員補佐 / 秘書' },
  'ROLE-MANAGER': { en: 'Department Manager', ja: '部長 / 部門長' },
  'ROLE-DEPUTY_MANAGER': { en: 'Deputy Manager', ja: '副部長 / 課長代理' },
  'ROLE-SHIFT_LEADER': { en: 'Shift Leader', ja: 'シフトリーダー / 班長' },
  'ROLE-LEADER': { en: 'Team Leader', ja: '組長 / チームリーダー' },
  'ROLE-KHO': { en: 'Warehouse Keeper', ja: '倉庫管理者' },
  'ROLE-SOANHANG': { en: 'Picking Staff', ja: 'ピッキング担当' },
  'ROLE-USER': { en: 'Employee', ja: '一般社員' },
  'ROLE-STAFF': { en: 'Staff', ja: 'スタッフ' },
  'ROLE-IT': { en: 'IT Staff', ja: 'IT担当' },
  'IT_MANAGER': { en: 'IT Manager', ja: 'IT管理者' },
  'ROLE-IT_MANAGER': { en: 'IT Manager', ja: 'IT管理者' },
  'ROLE-HR': { en: 'HR Staff', ja: '人事担当' },
  'ROLE-ACCOUNTANT': { en: 'Accountant', ja: '経理担当' },
};

const ROLE_BY_NAME: Record<string, MultiText> = {
  'super administrator': { en: 'Super Administrator', ja: '特権管理者 (Super Admin)' },
  'quản trị viên': { en: 'Administrator', ja: '管理者' },
  'quản trị hệ thống': { en: 'System Administrator', ja: 'システム管理者' },
  'giám đốc': { en: 'Director', ja: '取締役 / 工場長' },
  'phó giám đốc': { en: 'Vice Director', ja: '副工場長 / 副社長' },
  'trợ lý giám đốc': { en: 'Executive Assistant', ja: '役員補佐 / 秘書' },
  'trưởng phòng': { en: 'Department Head', ja: '部長 / 課長' },
  'trưởng bộ phận': { en: 'Department Manager', ja: '部長 / 部門長' },
  'phó phòng': { en: 'Deputy Department Head', ja: '副部長 / 課長代理' },
  'phó bộ phận': { en: 'Deputy Manager', ja: '副部長 / 課長代理' },
  'trưởng ca': { en: 'Shift Leader', ja: 'シフトリーダー / 班長' },
  'tổ trưởng': { en: 'Team Leader', ja: '組長 / チームリーダー' },
  'thủ kho': { en: 'Warehouse Keeper', ja: '倉庫管理者' },
  'nhân viên kho': { en: 'Warehouse Staff', ja: '倉庫スタッフ' },
  'nhân viên soạn hàng': { en: 'Picking Staff', ja: 'ピッキング担当' },
  'nhân viên': { en: 'Employee', ja: '一般社員' },
  'người dùng': { en: 'User', ja: '一般ユーザー' },
  'quản lý it': { en: 'IT Manager', ja: 'IT管理者' },
  'nhân viên it': { en: 'IT Support', ja: 'ITサポート' },
  'kế toán': { en: 'Accountant', ja: '経理担当' },
  'nhân sự': { en: 'HR Staff', ja: '人事担当' },
};

export function translateRoleName(name?: string | null, roleId?: string | null, lang: AppLanguage = 'vi'): string {
  if (!name && !roleId) return '';
  if (lang === 'vi') return name || roleId || '';
  if (roleId) {
    const byId = ROLE_BY_ID[roleId.trim().toUpperCase()] || ROLE_BY_ID[roleId.trim()];
    if (byId) return byId[lang];
  }
  if (name) {
    const byName = ROLE_BY_NAME[normKey(name)];
    if (byName) return byName[lang];
  }
  return name || roleId || '';
}

// ============================================================================
// 2. PERMISSION MODULE NAMES
// ============================================================================
const MODULE_MAP: Record<string, MultiText> = {
  'bản tin': { en: 'News & Posts', ja: '社内掲示板' },
  'post': { en: 'News & Posts', ja: '社内掲示板' },
  'posts': { en: 'News & Posts', ja: '社内掲示板' },
  'news': { en: 'News & Posts', ja: '社内掲示板' },
  'thông báo': { en: 'Announcements', ja: 'お知らせ' },
  'department': { en: 'Departments', ja: '部署管理' },
  'phòng ban': { en: 'Departments', ja: '部署管理' },
  'factory': { en: 'Factories', ja: '工場管理' },
  'nhà máy': { en: 'Factories', ja: '工場管理' },
  'hàng hóa': { en: 'Items & Goods', ja: '品目・商品' },
  'item': { en: 'Items & Goods', ja: '品目・商品' },
  'items': { en: 'Items & Goods', ja: '品目・商品' },
  'kho': { en: 'Warehouse', ja: '倉庫管理' },
  'kho hàng': { en: 'Warehouse', ja: '倉庫管理' },
  'warehouse': { en: 'Warehouse', ja: '倉庫管理' },
  'wms': { en: 'Warehouse (WMS)', ja: '倉庫管理 (WMS)' },
  'nhập xuất': { en: 'Stock Transactions', ja: '入出庫管理' },
  'nhập xuất kho': { en: 'Stock Transactions', ja: '入出庫管理' },
  'stock': { en: 'Stock & Inventory', ja: '在庫管理' },
  'tồn kho': { en: 'Inventory', ja: '在庫管理' },
  'nhà cung cấp': { en: 'Suppliers', ja: '仕入先管理' },
  'supplier': { en: 'Suppliers', ja: '仕入先管理' },
  'báo cáo': { en: 'Reports', ja: 'レポート' },
  'report': { en: 'Reports', ja: 'レポート' },
  'itam': { en: 'IT Assets (ITAM)', ja: 'IT資産管理 (ITAM)' },
  'tài sản it': { en: 'IT Assets (ITAM)', ja: 'IT資産管理 (ITAM)' },
  'camera': { en: 'Camera & NVR Monitoring', ja: 'カメラ・NVR監視' },
  'user': { en: 'Users & HR', ja: '社員管理' },
  'users': { en: 'Users & HR', ja: '社員管理' },
  'nhân sự': { en: 'Users & HR', ja: '社員管理' },
  'nhân viên': { en: 'Users & HR', ja: '社員管理' },
  'system': { en: 'System & Roles', ja: 'システム・権限' },
  'hệ thống': { en: 'System & Roles', ja: 'システム・権限' },
  'phân quyền': { en: 'Roles & Permissions', ja: '権限・ロール' },
  'role': { en: 'Roles & Permissions', ja: '権限・ロール' },
  'roles': { en: 'Roles & Permissions', ja: '権限・ロール' },
  'menu': { en: 'Menu Settings', ja: 'メニュー管理' },
  'workflow': { en: 'Approval Workflows', ja: '承認ワークフロー' },
  'quy trình': { en: 'Approval Workflows', ja: '承認ワークフロー' },
  'phê duyệt': { en: 'Approvals', ja: '承認管理' },
  'ticket': { en: 'Requests & Tickets', ja: '申請・チケット' },
  'phiếu đề xuất': { en: 'Requests & Tickets', ja: '申請・チケット' },
  'khác': { en: 'Other', ja: 'その他' },
  'other': { en: 'Other', ja: 'その他' },
};

export function translateModuleName(moduleName?: string | null, lang: AppLanguage = 'vi'): string {
  if (!moduleName) return '';
  if (lang === 'vi') return moduleName;
  const hit = MODULE_MAP[normKey(moduleName)];
  return hit ? hit[lang] : moduleName;
}

// ============================================================================
// 3. PERMISSION NAMES (by ID first, then by exact VI name, then pattern)
// ============================================================================
const PERM_BY_ID: Record<string, MultiText> = {
  // Users
  USER_VIEW: { en: 'View employees', ja: '社員一覧の閲覧' },
  USER_CREATE: { en: 'Create employees', ja: '社員の新規登録' },
  USER_UPDATE: { en: 'Update employees', ja: '社員情報の更新' },
  USER_EDIT: { en: 'Edit employees', ja: '社員情報の編集' },
  USER_DELETE: { en: 'Delete employees', ja: '社員の削除' },
  // Departments & Factories
  DEPT_VIEW: { en: 'View departments', ja: '部署の閲覧' },
  DEPT_CREATE: { en: 'Create departments', ja: '部署の作成' },
  DEPT_UPDATE: { en: 'Edit departments', ja: '部署の編集' },
  DEPT_EDIT: { en: 'Edit departments', ja: '部署の編集' },
  DEPT_DELETE: { en: 'Delete departments', ja: '部署の削除' },
  FACTORY_VIEW: { en: 'View factories', ja: '工場の閲覧' },
  FACTORY_CREATE: { en: 'Create factories', ja: '工場の作成' },
  FACTORY_UPDATE: { en: 'Edit factories', ja: '工場の編集' },
  FACTORY_EDIT: { en: 'Edit factories', ja: '工場の編集' },
  FACTORY_DELETE: { en: 'Delete factories', ja: '工場の削除' },
  // System & Roles & Menus
  ROLE_VIEW: { en: 'View roles & permissions', ja: '役割・権限の閲覧' },
  ROLE_MANAGE: { en: 'Manage roles & permissions', ja: '役割・権限の管理' },
  ROLE_CREATE: { en: 'Create roles', ja: '役割の作成' },
  ROLE_UPDATE: { en: 'Edit roles', ja: '役割の編集' },
  ROLE_DELETE: { en: 'Delete roles', ja: '役割の削除' },
  MENU_VIEW: { en: 'Manage menus', ja: 'メニュー管理' },
  MENU_MANAGE: { en: 'Manage menus', ja: 'メニュー管理' },
  // Posts / News
  POST_VIEW: { en: 'View posts', ja: 'お知らせの閲覧' },
  POST_CREATE: { en: 'Create posts', ja: 'お知らせの作成' },
  POST_EDIT: { en: 'Edit posts', ja: 'お知らせの編集' },
  POST_UPDATE: { en: 'Edit posts', ja: 'お知らせの編集' },
  POST_DELETE: { en: 'Delete posts', ja: 'お知らせの削除' },
  // Workflows & Tickets
  WORKFLOW_VIEW: { en: 'View workflows', ja: 'ワークフローの閲覧' },
  WORKFLOW_CREATE: { en: 'Create workflows', ja: 'ワークフローの作成' },
  WORKFLOW_UPDATE: { en: 'Edit workflows', ja: 'ワークフローの編集' },
  WORKFLOW_DELETE: { en: 'Delete workflows', ja: 'ワークフローの削除' },
  TICKET_CREATE: { en: 'Create approval requests', ja: '申請書の作成' },
  TICKET_VIEW: { en: 'View approval requests', ja: '申請書の閲覧' },
  TICKET_APPROVE: { en: 'Approve requests', ja: '申請書の承認' },
  // ITAM
  ITAM_DASHBOARD: { en: 'View IT Asset Dashboard', ja: 'IT資産ダッシュボード閲覧' },
  ITAM_ASSET_VIEW: { en: 'View IT Asset List', ja: 'IT資産一覧の閲覧' },
  ITAM_ASSET_CREATE: { en: 'Add IT Assets', ja: 'IT資産の新規追加' },
  ITAM_ASSET_UPDATE: { en: 'Update IT Assets', ja: 'IT資産の更新' },
  ITAM_ASSET_EDIT: { en: 'Edit IT Assets', ja: 'IT資産の編集' },
  ITAM_ASSET_DELETE: { en: 'Delete / Dispose IT Assets', ja: 'IT資産の削除・廃棄' },
  ITAM_MAINTENANCE: { en: 'Manage Maintenance & Repair', ja: '保守・修理の管理' },
  ITAM_SOFTWARE: { en: 'Manage Software & Licenses', ja: 'ソフトウェア・ライセンス管理' },
  ITAM_NETWORK: { en: 'LAN Network Scan', ja: 'LANネットワークスキャン' },
  // Camera & NVR
  CAMERA_VIEW: { en: 'View Camera & NVR Monitoring', ja: 'カメラ・NVR監視の閲覧' },
  CAMERA_MANAGE: { en: 'Manage NVR Devices & Cameras', ja: 'NVR・カメラの管理設定' },
  // Warehouse / Items (legacy ERP permissions shown in Role Matrix)
  ITEM_VIEW: { en: 'View items', ja: '品目の閲覧' },
  ITEM_CREATE: { en: 'Create items', ja: '品目の作成' },
  ITEM_UPDATE: { en: 'Edit items', ja: '品目の編集' },
  ITEM_EDIT: { en: 'Edit items', ja: '品目の編集' },
  ITEM_DELETE: { en: 'Delete items', ja: '品目の削除' },
  WMS_SETUP: { en: 'Warehouse setup', ja: '倉庫マスタ設定' },
  WMS_VIEW: { en: 'View warehouse', ja: '倉庫の閲覧' },
  WMS_IMPORT: { en: 'Stock import', ja: '入庫処理' },
  WMS_EXPORT: { en: 'Stock export', ja: '出庫処理' },
  WMS_REPORT: { en: 'Warehouse reports', ja: '倉庫レポート閲覧' },
  WAREHOUSE_VIEW: { en: 'View warehouses', ja: '倉庫一覧の閲覧' },
  WAREHOUSE_CREATE: { en: 'Create warehouses', ja: '倉庫の作成' },
  WAREHOUSE_UPDATE: { en: 'Edit warehouses', ja: '倉庫の編集' },
  WAREHOUSE_DELETE: { en: 'Delete warehouses', ja: '倉庫の削除' },
  SUPPLIER_VIEW: { en: 'View suppliers', ja: '仕入先の閲覧' },
  SUPPLIER_CREATE: { en: 'Create suppliers', ja: '仕入先の作成' },
  SUPPLIER_UPDATE: { en: 'Edit suppliers', ja: '仕入先の編集' },
  SUPPLIER_DELETE: { en: 'Delete suppliers', ja: '仕入先の削除' },
  STOCK_VIEW: { en: 'View stock balance', ja: '在庫状況の閲覧' },
  STOCK_IN: { en: 'Stock inbound', ja: '入庫処理' },
  STOCK_OUT: { en: 'Stock outbound', ja: '出庫処理' },
  REPORT_VIEW: { en: 'View reports', ja: 'レポート閲覧' },
};

const PERM_BY_NAME: Record<string, MultiText> = {
  'xem tin': { en: 'View posts', ja: 'お知らせの閲覧' },
  'tạo tin': { en: 'Create posts', ja: 'お知らせの作成' },
  'sửa tin': { en: 'Edit posts', ja: 'お知らせの編集' },
  'xóa tin': { en: 'Delete posts', ja: 'お知らせの削除' },
  'xem thông báo': { en: 'View announcements', ja: 'お知らせの閲覧' },
  'tạo thông báo': { en: 'Create announcements', ja: 'お知らせの作成' },
  'sửa thông báo': { en: 'Edit announcements', ja: 'お知らせの編集' },
  'xóa thông báo': { en: 'Delete announcements', ja: 'お知らせの削除' },
  'xem phòng ban': { en: 'View departments', ja: '部署の閲覧' },
  'tạo phòng ban': { en: 'Create departments', ja: '部署の作成' },
  'sửa phòng ban': { en: 'Edit departments', ja: '部署の編集' },
  'xóa phòng ban': { en: 'Delete departments', ja: '部署の削除' },
  'xem nhà máy': { en: 'View factories', ja: '工場の閲覧' },
  'tạo nhà máy': { en: 'Create factories', ja: '工場の作成' },
  'sửa nhà máy': { en: 'Edit factories', ja: '工場の編集' },
  'xóa nhà máy': { en: 'Delete factories', ja: '工場の削除' },
  'xem hàng': { en: 'View items', ja: '品目の閲覧' },
  'tạo hàng': { en: 'Create items', ja: '品目の作成' },
  'sửa hàng': { en: 'Edit items', ja: '品目の編集' },
  'xóa hàng': { en: 'Delete items', ja: '品目の削除' },
  'xem hàng hóa': { en: 'View items', ja: '品目の閲覧' },
  'tạo hàng hóa': { en: 'Create items', ja: '品目の作成' },
  'sửa hàng hóa': { en: 'Edit items', ja: '品目の編集' },
  'xóa hàng hóa': { en: 'Delete items', ja: '品目の削除' },
  'cập nhật tài sản': { en: 'Update IT Assets', ja: 'IT資産の更新' },
  'quản lý bảo trì/sửa chữa': { en: 'Manage Maintenance & Repair', ja: '保守・修理の管理' },
  'quản lý bảo trì / sửa chữa': { en: 'Manage Maintenance & Repair', ja: '保守・修理の管理' },
  'quản lý phần mềm': { en: 'Manage Software', ja: 'ソフトウェア管理' },
  'quản lý phần mềm & bản quyền': { en: 'Manage Software & Licenses', ja: 'ソフトウェア・ライセンス管理' },
  'thêm mới tài sản': { en: 'Add New IT Assets', ja: 'IT資産の新規追加' },
  'xem danh sách tài sản': { en: 'View IT Asset List', ja: 'IT資産一覧の閲覧' },
  'xem dashboard tài sản': { en: 'View IT Asset Dashboard', ja: 'IT資産ダッシュボード閲覧' },
  'xem dashboard it': { en: 'View IT Dashboard', ja: 'ITダッシュボード閲覧' },
  'xóa/thanh lý tài sản': { en: 'Delete / Dispose Assets', ja: '資産の削除・廃棄' },
  'xóa / thanh lý tài sản': { en: 'Delete / Dispose Assets', ja: '資産の削除・廃棄' },
  'quét mạng lan': { en: 'LAN Network Scan', ja: 'LANネットワークスキャン' },
  'xem danh sách nhân viên': { en: 'View employee list', ja: '社員一覧の閲覧' },
  'xem nhân viên': { en: 'View employees', ja: '社員の閲覧' },
  'xem nhân sự': { en: 'View employees', ja: '社員の閲覧' },
  'tạo nhân viên mới': { en: 'Create new employees', ja: '社員の新規登録' },
  'tạo nhân viên': { en: 'Create employees', ja: '社員の作成' },
  'tạo nhân sự': { en: 'Create employees', ja: '社員の作成' },
  'cập nhật nhân viên': { en: 'Update employees', ja: '社員情報の更新' },
  'chỉnh sửa nhân viên': { en: 'Edit employees', ja: '社員情報の編集' },
  'sửa nhân viên': { en: 'Edit employees', ja: '社員情報の編集' },
  'sửa nhân sự': { en: 'Edit employees', ja: '社員情報の編集' },
  'xóa nhân viên': { en: 'Delete employees', ja: '社員の削除' },
  'xóa nhân sự': { en: 'Delete employees', ja: '社員の削除' },
  'xem phân quyền': { en: 'View roles & permissions', ja: '権限・ロールの閲覧' },
  'quản lý role & quyền': { en: 'Manage roles & permissions', ja: '役割・権限の管理' },
  'quản lý phân quyền': { en: 'Manage roles & permissions', ja: '役割・権限の管理' },
  'quản lý menu': { en: 'Manage menus', ja: 'メニュー管理' },
  'xem quy trình': { en: 'View workflows', ja: 'ワークフローの閲覧' },
  'tạo quy trình': { en: 'Create workflows', ja: 'ワークフローの作成' },
  'sửa quy trình': { en: 'Edit workflows', ja: 'ワークフローの編集' },
  'xóa quy trình': { en: 'Delete workflows', ja: 'ワークフローの削除' },
  'tạo phiếu đề xuất': { en: 'Create approval requests', ja: '申請書の作成' },
  'duyệt phiếu': { en: 'Approve requests', ja: '申請の承認' },
  'nhập kho': { en: 'Stock inbound', ja: '入庫処理' },
  'xuất kho': { en: 'Stock outbound', ja: '出庫処理' },
  'xem tồn kho': { en: 'View inventory', ja: '在庫の閲覧' },
  'xem báo cáo': { en: 'View reports', ja: 'レポートの閲覧' },
  'xem báo cáo kho': { en: 'View warehouse reports', ja: '倉庫レポートの閲覧' },
  'xuất báo cáo': { en: 'Export reports', ja: 'レポート出力' },
  'cấu hình kho': { en: 'Warehouse setup', ja: '倉庫設定' },
  'quản lý kho': { en: 'Manage warehouse', ja: '倉庫管理' },
  'xem kho': { en: 'View warehouses', ja: '倉庫の閲覧' },
  'tạo kho': { en: 'Create warehouses', ja: '倉庫の作成' },
  'sửa kho': { en: 'Edit warehouses', ja: '倉庫の編集' },
  'xóa kho': { en: 'Delete warehouses', ja: '倉庫の削除' },
  'xem nhà cung cấp': { en: 'View suppliers', ja: '仕入先の閲覧' },
  'tạo nhà cung cấp': { en: 'Create suppliers', ja: '仕入先の作成' },
  'sửa nhà cung cấp': { en: 'Edit suppliers', ja: '仕入先の編集' },
  'xóa nhà cung cấp': { en: 'Delete suppliers', ja: '仕入先の削除' },
  'xem phiếu nhập xuất': { en: 'View stock transactions', ja: '入出庫伝票の閲覧' },
  'tạo phiếu nhập': { en: 'Create inbound slip', ja: '入庫伝票の作成' },
  'tạo phiếu xuất': { en: 'Create outbound slip', ja: '出庫伝票の作成' },
  'duyệt phiếu nhập xuất': { en: 'Approve stock slips', ja: '入出庫伝票の承認' },
};

export function translatePermissionName(name?: string | null, permId?: string | null, lang: AppLanguage = 'vi'): string {
  if (!name && !permId) return '';
  if (lang === 'vi') return name || permId || '';
  if (permId) {
    const byId = PERM_BY_ID[permId.trim().toUpperCase()];
    if (byId) return byId[lang];
  }
  if (name) {
    const byName = PERM_BY_NAME[normKey(name)];
    if (byName) return byName[lang];
  }
  return name || permId || '';
}

// ============================================================================
// 4. ASSET TYPES & MENUS & STANDARD DEPARTMENTS
// ============================================================================
const ASSET_TYPE_MAP: Record<string, MultiText> = {
  'pc': { en: 'Desktop PC', ja: 'デスクトップPC' },
  'laptop': { en: 'Laptop', ja: 'ノートPC' },
  'server': { en: 'Server', ja: 'サーバー' },
  'monitor': { en: 'Monitor', ja: 'モニター' },
  'printer': { en: 'Printer / Scanner', ja: 'プリンター・スキャナー' },
  'network': { en: 'Network Device', ja: 'ネットワーク機器' },
  'mouse': { en: 'Mouse', ja: 'マウス' },
  'keyboard': { en: 'Keyboard', ja: 'キーボード' },
  'ups': { en: 'UPS Battery Backup', ja: 'UPS (無停電電源装置)' },
  'camera': { en: 'Camera / CCTV', ja: '監視カメラ' },
  'other': { en: 'Other IT Device', ja: 'その他IT機器' },
  'máy tính (auto import)': { en: 'Computer (Auto Import)', ja: 'PC（自動登録）' },
  'máy tính bàn (pc)': { en: 'Desktop PC', ja: 'デスクトップPC' },
  'máy tính để bàn': { en: 'Desktop PC', ja: 'デスクトップPC' },
  'máy tính xách tay (laptop)': { en: 'Laptop', ja: 'ノートPC' },
  'máy chủ (server)': { en: 'Server', ja: 'サーバー' },
  'màn hình': { en: 'Monitor', ja: 'モニター' },
  'máy in / scan': { en: 'Printer / Scanner', ja: 'プリンター・スキャナー' },
  'máy in': { en: 'Printer', ja: 'プリンター' },
  'thiết bị mạng (switch/router/ap)': { en: 'Network Device (Switch/Router/AP)', ja: 'ネットワーク機器' },
  'thiết bị mạng': { en: 'Network Device', ja: 'ネットワーク機器' },
  'thiết bị it khác': { en: 'Other IT Device', ja: 'その他IT機器' },
  'chuột': { en: 'Mouse', ja: 'マウス' },
  'bàn phím': { en: 'Keyboard', ja: 'キーボード' },
  'tai nghe': { en: 'Headset', ja: 'ヘッドセット' },
  'khác': { en: 'Other', ja: 'その他' },
};

export function translateAssetTypeName(name?: string | null, code?: string | null, lang: AppLanguage = 'vi'): string {
  if (!name && !code) return '';
  if (lang === 'vi') return name || code || '';
  if (name) {
    const byName = ASSET_TYPE_MAP[normKey(name)];
    if (byName) return byName[lang];
  }
  if (code) {
    const byCode = ASSET_TYPE_MAP[normKey(code)];
    if (byCode) return byCode[lang];
  }
  return name || code || '';
}

const MENU_TITLE_MAP: Record<string, MultiText> = {
  'thông báo chung': { en: 'General Announcements', ja: '一般お知らせ' },
  'tin tức nội bộ': { en: 'Internal News', ja: '社内ニュース' },
  'quy định công ty': { en: 'Company Policies', ja: '社内規定' },
  'nội quy công ty': { en: 'Company Rules', ja: '就業規則' },
  'nội quy': { en: 'Rules & Policies', ja: '社内規則' },
  'thông báo it': { en: 'IT Notices', ja: 'ITお知らせ' },
  'hướng dẫn': { en: 'Guides & Manuals', ja: 'マニュアル・案内' },
  'sự kiện': { en: 'Company Events', ja: '社内イベント' },
  'tuyển dụng': { en: 'Recruitment', ja: '採用情報' },
  'an toàn lao động': { en: 'Workplace Safety', ja: '労働安全衛生' },
  'nhân sự': { en: 'HR Notices', ja: '人事お知らせ' },
};

export function translateMenuTitle(title?: string | null, lang: AppLanguage = 'vi'): string {
  if (!title) return '';
  if (lang === 'vi') return title;
  const hit = MENU_TITLE_MAP[normKey(title)];
  return hit ? hit[lang] : title;
}

// ============================================================================
// 5. SYSTEM-GENERATED DB MESSAGES (Notifications, Hardware Logs, Health/SMART)
// ============================================================================
interface ReplacementRule {
  pattern: RegExp;
  en: string | ((...args: string[]) => string);
  ja: string | ((...args: string[]) => string);
}

const DB_TEXT_RULES: ReplacementRule[] = [
  // --- A. Exact / Leading System Notification & Socket Prefixes ---
  {
    pattern: /⚠️\s*Cảnh báo phần cứng:\s*/g,
    en: '⚠️ Hardware Alert: ',
    ja: '⚠️ ハードウェア警告: ',
  },
  {
    pattern: /🚨\s*Cảnh báo phần mềm cấm:\s*/g,
    en: '🚨 Prohibited Software Alert: ',
    ja: '🚨 禁止ソフトウェア警告: ',
  },
  {
    pattern: /🚨\s*Cảnh báo bảo mật:\s*Máy\s+([^\s!]+)\s+cài phần mềm cấm!?/g,
    en: '🚨 Security Alert: $1 installed prohibited software!',
    ja: '🚨 セキュリティ警告: $1 に禁止ソフトウェアが検出されました！',
  },
  {
    pattern: /🚨\s*Cảnh báo sức khỏe phần cứng \(S\.M\.A\.R\.T\):\s*Máy\s+([^\s!]+)!?/g,
    en: '🚨 Hardware Health Alert (S.M.A.R.T): $1!',
    ja: '🚨 ハードウェア異常警告 (S.M.A.R.T): $1！',
  },
  {
    pattern: /🚨\s*Máy\s+([^\s]+)\s+cài đặt phần mềm cấm:\s*/g,
    en: '🚨 $1 installed prohibited software: ',
    ja: '🚨 $1 に禁止ソフトウェアを検出: ',
  },
  {
    pattern: /Cảnh báo:\s*([^\s]+)\s+vừa thay đổi phần cứng!?/g,
    en: 'Alert: Hardware change detected on $1!',
    ja: '警告: $1 でハードウェア構成変更を検知しました！',
  },
  {
    pattern: /Phát hiện phần mềm nằm trong danh sách cấm trên máy\s+([^\s(]+)\s*\(([^)]*)\):\s*/g,
    en: 'Prohibited software detected on $1 ($2): ',
    ja: '端末 $1 ($2) で禁止ソフトウェアを検出: ',
  },
  {
    pattern: /Phần mềm cấm:\s*/g,
    en: 'Prohibited software: ',
    ja: '禁止ソフトウェア: ',
  },

  // --- B. Hardware Change Detection Log Phrases (from asset.controller.ts) ---
  {
    pattern: /Hệ thống ghi nhận thay đổi phần cứng:\s*/g,
    en: 'System detected hardware changes: ',
    ja: 'ハードウェア構成変更を自動検知: ',
  },
  {
    pattern: /Phát hiện thay đổi:\s*/g,
    en: 'Changes detected: ',
    ja: '変更を検知: ',
  },
  {
    pattern: /Thay đổi Tổng dung lượng RAM:/g,
    en: 'Total RAM changed:',
    ja: '総RAM容量の変更:',
  },
  {
    pattern: /Thay đổi chi tiết RAM:/g,
    en: 'RAM module details changed:',
    ja: 'RAMモジュール詳細の変更:',
  },
  {
    pattern: /Thay đổi Tổng dung lượng Ổ cứng:/g,
    en: 'Total storage capacity changed:',
    ja: '総ストレージ容量の変更:',
  },
  {
    pattern: /Thay đổi Ổ cứng vật lý:/g,
    en: 'Physical disk changed:',
    ja: '物理ディスクの変更:',
  },
  {
    pattern: /Thay đổi Màn hình:/g,
    en: 'Monitor changed:',
    ja: 'モニターの変更:',
  },
  {
    pattern: /Thay đổi CPU:/g,
    en: 'CPU changed:',
    ja: 'CPUの変更:',
  },
  {
    pattern: /Thay đổi Mainboard:/g,
    en: 'Motherboard changed:',
    ja: 'マザーボードの変更:',
  },
  {
    pattern: /Thay đổi Card đồ họa \(GPU\):/g,
    en: 'GPU changed:',
    ja: 'GPUの変更:',
  },
  {
    pattern: /Thay đổi Thiết bị ngoại vi:/g,
    en: 'Peripherals changed:',
    ja: '周辺機器の変更:',
  },
  {
    pattern: /Bị tháo\/Mất:/g,
    en: 'Removed/Missing:',
    ja: '取り外し・紛失:',
  },
  {
    pattern: /Được gắn thêm:/g,
    en: 'Added/Installed:',
    ja: '増設・接続:',
  },
  {
    pattern: /Slot ẩn:/g,
    en: 'Hidden Slot:',
    ja: '不明スロット:',
  },
  {
    pattern: /\|\s*Ghi chú thêm:/g,
    en: '| Additional note:',
    ja: '| 追記メモ:',
  },

  // --- C. Dashboard & License & Upgrade Computed Labels (from dashboard.controller.ts) ---
  {
    pattern: /RAM thấp \(([^)]+)\) \+ Đang dùng ổ HDD cơ/g,
    en: 'Low RAM ($1) + Mechanical HDD only',
    ja: 'RAM不足 ($1) ＋ 機械式HDDのみ',
  },
  {
    pattern: /RAM thấp \(([^)]+)\)/g,
    en: 'Low RAM ($1)',
    ja: 'RAM不足 ($1)',
  },
  {
    pattern: /Windows chưa kích hoạt \(([^)]+)\)/g,
    en: 'Unactivated Windows ($1)',
    ja: 'Windows未認証 ($1)',
  },
  {
    pattern: /Lỗi phần cứng nghiêm trọng \(Ổ cứng S\.M\.A\.R\.T \/ Pin chai nặng \/ Thiết bị báo hỏng\)/g,
    en: 'Critical hardware issue (S.M.A.R.T disk / Severe battery wear / Broken)',
    ja: '重大なハードウェア異常（S.M.A.R.T・バッテリー劣化・故障）',
  },
  {
    pattern: /Cần chú ý dung lượng ổ đĩa \/ RAM \/ Pin Laptop/g,
    en: 'Attention needed: Disk space / RAM / Laptop battery',
    ja: '要注意（ディスク容量・RAM・ノートPCバッテリー）',
  },
  {
    pattern: /Phát hiện lỗi ổ cứng/g,
    en: 'Disk error detected',
    ja: 'ディスク異常を検出',
  },
  {
    pattern: /^Chưa gán Nhà máy$/g,
    en: 'Unassigned Factory',
    ja: '工場未割当',
  },
  {
    pattern: /^Chưa gán Phòng ban$/g,
    en: 'Unassigned Department',
    ja: '部署未割当',
  },
  {
    pattern: /^Chưa gán Bộ phận$/g,
    en: 'Unassigned Department',
    ja: '部署未割当',
  },
  {
    pattern: /^Chưa cấp phát$/g,
    en: 'Unallocated',
    ja: '未配布',
  },
  {
    pattern: /^Đã có SSD\/NVMe$/g,
    en: 'SSD / NVMe Equipped',
    ja: 'SSD / NVMe搭載',
  },
  {
    pattern: /^Chỉ có HDD cơ$/g,
    en: 'HDD Only',
    ja: 'HDDのみ',
  },
  {
    pattern: /^DDR2 \/ Cũ$/g,
    en: 'DDR2 / Legacy',
    ja: 'DDR2 / 旧世代',
  },
  {
    pattern: /^Khác$/g,
    en: 'Other',
    ja: 'その他',
  },

  // --- D. PowerShell / Ubuntu Agent S.M.A.R.T & Hardware Health Strings (unaccented VI) ---
  {
    pattern: /Firmware S\.M\.A\.R\.T bao loi du doan sap hong \(([^)]*)\)\s*-\s*Can sao luu du lieu ngay!?/g,
    en: 'S.M.A.R.T firmware predicts imminent failure ($1) - Back up data immediately!',
    ja: 'S.M.A.R.Tが故障予兆を検出 ($1) - 直ちにバックアップしてください！',
  },
  {
    pattern: /Phat hien (\d+) Bad Sector vat ly da phai thay the \(S\.M\.A\.R\.T ID 05\)/g,
    en: 'Detected $1 physical reallocated bad sector(s) (S.M.A.R.T ID 05)',
    ja: '物理代替処理済セクタ $1 件を検出 (S.M.A.R.T ID 05)',
  },
  {
    pattern: /Co (\d+) Sector loi doc dang cho xu ly \(Pending Sector ID C5\)\s*-\s*Be mat dia dang hong!?/g,
    en: '$1 unreadable pending sector(s) (Pending Sector ID C5) - Disk surface degrading!',
    ja: '代替処理保留中の不良セクタ $1 件 (ID C5) - ディスク表面が劣化中！',
  },
  {
    pattern: /Co (\d+) loi Sector khong the phuc hoi \(Uncorrectable ID C6\/BB\)\s*-\s*Nguy co mat du lieu!?/g,
    en: '$1 uncorrectable sector error(s) (ID C6/BB) - High risk of data loss!',
    ja: '回復不能セクタエラー $1 件 (ID C6/BB) - データ消失の危険！',
  },
  {
    pattern: /Mo-to quay dia co (\d+) lan thu lai khoi dong \(Spin Retry ID 0A\)\s*-\s*Dau hieu yeu co hoc/g,
    en: 'Disk spindle motor had $1 spin retry attempt(s) (ID 0A) - Mechanical wear sign',
    ja: 'スピンドルモーター再試行 $1 回 (ID 0A) - 機械的劣化の兆候',
  },
  {
    pattern: /SSD sap het tuoi tho NAND \(Con (\d+)%, da hao mon (\d+)%\)\s*-\s*Can thay o moi!?/g,
    en: 'SSD NAND lifespan critically low ($1% left, $2% worn) - Replace drive soon!',
    ja: 'SSDのNAND寿命が残りわずか（残 $1%、消耗 $2%）- 交換推奨！',
  },
  {
    pattern: /SSD da hao mon (\d+)% \(Tuoi tho NAND con (\d+)%\)\s*-\s*Can theo doi/g,
    en: 'SSD wear at $1% ($2% NAND life remaining) - Monitor closely',
    ja: 'SSD消耗率 $1%（NAND残寿命 $2%）- 要経過観察',
  },
  {
    pattern: /Nhiet do o cung qua cao:\s*(\d+)C \(Nguong an toan < 55C\)\s*-\s*Kiem tra tan nhiet/g,
    en: 'Disk temperature too high: $1°C (Safe threshold < 55°C) - Check cooling',
    ja: 'ディスク温度が高温です: $1℃（安全基準 < 55℃）- 冷却を確認してください',
  },
  {
    pattern: /Loi truyen du lieu cap SATA \/ cong Mainboard \(CRC ID C7:\s*(\d+) lan\)\s*-\s*Kiem tra\/thay day cap SATA/g,
    en: 'SATA cable / motherboard port CRC errors (ID C7: $1 times) - Check or replace SATA cable',
    ja: 'SATAケーブル/ポート転送エラー (CRC ID C7: $1 回) - ケーブル確認・交換推奨',
  },
  {
    pattern: /O cung da chay (\d+) gio \(~([\d.]+) nam lien tuc\)\s*-\s*Do ben co hoc da giam/g,
    en: 'Drive power-on time reached $1 hours (~$2 yrs continuous) - Reduced mechanical reliability',
    ja: '総稼働時間 $1 時間（約 $2 年連続稼働）- 機械的耐久性が低下',
  },
  {
    pattern: /O cung \[Disk (\d+) - ([^\]]+)\]:\s*/g,
    en: 'Disk [$1 - $2]: ',
    ja: 'ディスク [$1 - $2]: ',
  },
  {
    pattern: /Phan vung ([^\s]+) con it dung luong trong \(([^-]+) - Da dung (\d+)%\)/g,
    en: 'Drive $1 low free space ($2 free - $3% used)',
    ja: 'ドライブ $1 の空き容量不足（空き $2 - 使用率 $3%）',
  },
  {
    pattern: /CPU bao trang thai bat thuong:\s*/g,
    en: 'Abnormal CPU status reported: ',
    ja: 'CPU異常ステータスを検出: ',
  },
  {
    pattern: /RAM dang su dung (\d+)% \(([^)]+)\)\s*-\s*De gay treo lag may/g,
    en: 'RAM usage at $1% ($2) - Risk of system freeze/lag',
    ja: 'メモリ使用率 $1% ($2) - 動作遅延・フリーズの恐れ',
  },
  {
    pattern: /Pin Laptop chai nang \(Tuoi tho con (\d+)%, chai (\d+)%(?:,\s*(\d+) chu ky sac)?\)\s*-\s*Can thay pin!?/g,
    en: (_m, h, w, c) => `Severe laptop battery wear (${h}% health, ${w}% worn${c ? `, ${c} cycles` : ''}) - Replace battery!`,
    ja: (_m, h, w, c) => `ノートPCバッテリー重度劣化（残容量 ${h}%、劣化 ${w}%${c ? `、充電 ${c}回` : ''}）- 交換推奨！`,
  },
  {
    pattern: /Pin Laptop da chai (\d+)% \(Tuoi tho con (\d+)%(?:,\s*(\d+) chu ky sac)?\)/g,
    en: (_m, w, h, c) => `Laptop battery worn ${w}% (${h}% health left${c ? `, ${c} cycles` : ''})`,
    ja: (_m, w, h, c) => `ノートPCバッテリー劣化 ${w}%（残容量 ${h}%${c ? `、充電 ${c}回` : ''}）`,
  },
  {
    pattern: /Can thay pin \(Chai (\d+)%\)/g,
    en: 'Replace battery ($1% worn)',
    ja: 'バッテリー交換推奨（劣化 $1%）',
  },
  {
    pattern: /Can thay pin \((\d+) lan sac\)/g,
    en: 'Replace battery ($1 charge cycles)',
    ja: 'バッテリー交換推奨（充電 $1回）',
  },
  {
    pattern: /Pin da chai (\d+)% \(Can chu y\)/g,
    en: 'Battery worn $1% (Attention)',
    ja: 'バッテリー劣化 $1%（要注意）',
  },
  {
    pattern: /So lan sac cao \((\d+) lan\)/g,
    en: 'High cycle count ($1 cycles)',
    ja: '充電回数多数（$1回）',
  },
  {
    pattern: /Pin Tot \(Tuoi tho (\d+)%\)/g,
    en: 'Good Battery ($1% health)',
    ja: 'バッテリー良好（健全度 $1%）',
  },
  {
    pattern: /\bPin Tot\b/g,
    en: 'Good Battery',
    ja: 'バッテリー良好',
  },
  {
    pattern: /Phan cung hoat dong Tot/g,
    en: 'Hardware operating normally',
    ja: 'ハードウェア正常稼働中',
  },
  {
    pattern: /NGUY HIEM: Co loi phan cung \(O cung\/CPU\)!?/g,
    en: 'CRITICAL: Hardware fault detected (Disk/CPU)!',
    ja: '危険: ハードウェア異常を検出（ディスク/CPU）！',
  },
  {
    pattern: /CAN THAY PIN: Pin Laptop da chai nang!?/g,
    en: 'REPLACE BATTERY: Severe laptop battery wear!',
    ja: 'バッテリー交換要: ノートPCバッテリーが重度劣化しています！',
  },
  {
    pattern: /Can chu y \(O dia \/ RAM \/ Pin Laptop\)/g,
    en: 'Attention needed (Disk / RAM / Battery)',
    ja: '要注意（ディスク / RAM / バッテリー）',
  },
  {
    pattern: /Nguy co hong o cung \(S\.M\.A\.R\.T\)/g,
    en: 'Disk failure risk (S.M.A.R.T)',
    ja: 'ディスク故障リスク (S.M.A.R.T)',
  },
  {
    pattern: /Canh bao S\.M\.A\.R\.T \/ Dung luong o dia/g,
    en: 'S.M.A.R.T / Disk space warning',
    ja: 'S.M.A.R.T / 空き容量警告',
  },
  {
    pattern: /NGUY HIEM: O cung sap hong \(S\.M\.A\.R\.T\)!?/g,
    en: 'CRITICAL: Imminent disk failure (S.M.A.R.T)!',
    ja: '危険: ディスク故障の危険 (S.M.A.R.T)！',
  },
  {
    pattern: /Tot \(WMI OK - Can quyen Admin\/SYSTEM de doc S\.M\.A\.R\.T\)/g,
    en: 'Good (WMI OK - Admin/SYSTEM rights needed for S.M.A.R.T)',
    ja: '良好（WMI正常・S.M.A.R.T読取には管理者権限が必要）',
  },
  {
    pattern: /Tot \(S\.M\.A\.R\.T OK\)/g,
    en: 'Good (S.M.A.R.T OK)',
    ja: '良好 (S.M.A.R.T 正常)',
  },
  {
    pattern: /Tot \(Hoat dong on dinh\)/g,
    en: 'Good (Stable)',
    ja: '良好（安定稼働）',
  },
  {
    pattern: /Tot \(Con trong ([^)]+)\)/g,
    en: 'Good ($1 free)',
    ja: '良好（空き $1）',
  },
  {
    pattern: /Day RAM \(([^-]+) - Can nang cap\)/g,
    en: 'RAM Full ($1 - Upgrade needed)',
    ja: 'RAM逼迫（$1 - 増設推奨）',
  },
  {
    pattern: /Su dung cao \(([^)]+)\)/g,
    en: 'High usage ($1)',
    ja: '高使用率 ($1)',
  },
  {
    pattern: /Tai cao \(([^)]+)\)/g,
    en: 'High load ($1)',
    ja: '高負荷 ($1)',
  },
  {
    pattern: /Loi CPU \(([^)]+)\)/g,
    en: 'CPU Error ($1)',
    ja: 'CPU異常 ($1)',
  },
  {
    pattern: /Suc khoe (\d+)%/g,
    en: 'Health $1%',
    ja: '健全度 $1%',
  },
  {
    pattern: /Da kich hoat \(Licensed\)/g,
    en: 'Activated (Licensed)',
    ja: '認証済 (Licensed)',
  },
  {
    pattern: /Co Serial tren may/g,
    en: 'Serial detected on device',
    ja: '端末にシリアル登録あり',
  },
  {
    pattern: /NGUY HIEM:\s*/g,
    en: 'CRITICAL: ',
    ja: '危険: ',
  },
  {
    pattern: /Canh bao:\s*/g,
    en: 'Warning: ',
    ja: '警告: ',
  },
  {
    pattern: /Canh bao S\.M\.A\.R\.T/g,
    en: 'S.M.A.R.T Warning',
    ja: 'S.M.A.R.T警告',
  },
  {
    pattern: /^Tot \(/g,
    en: 'Good (',
    ja: '良好 (',
  },
  {
    pattern: /->/g,
    en: '→',
    ja: '→',
  },
];

export function translateDbText(raw?: string | null, lang: AppLanguage = 'vi'): string {
  if (!raw) return '';
  if (lang === 'vi') return raw;

  let out = String(raw);
  for (const rule of DB_TEXT_RULES) {
    const repl = rule[lang];
    if (typeof repl === 'function') {
      out = out.replace(rule.pattern, repl);
    } else {
      out = out.replace(rule.pattern, repl);
    }
  }
  return out;
}
