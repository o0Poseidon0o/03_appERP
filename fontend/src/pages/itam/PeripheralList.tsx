import { useEffect, useRef, useState } from 'react';
import { Table, Button, Input, Tag, Space, Popconfirm, message, Select, Tooltip, Modal, Radio } from 'antd';
import { 
  ReloadOutlined, PlusOutlined, EditOutlined, DeleteOutlined, 
  LinkOutlined, QrcodeOutlined, ToolOutlined, FileExcelOutlined,
  PrinterOutlined, ScanOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import { QRCodeSVG } from 'qrcode.react';
import { assetService } from '../../services/assetService';
import type { IAsset } from '../../types/itam.types';
import PeripheralForm from './PeripheralForm';
import AssetMaintenanceDrawer from './AssetMaintenanceDrawer'; 
import QRScannerModal from '../warehouse/QRScannerModal'; 

import { useHasPermission } from '../../hooks/useHasPermission';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useLanguage } from '../../contexts/LanguageContext';

const PeripheralList = () => {
  const { tr, tAssetType } = useLanguage();
  const [data, setData] = useState<IAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 15, total: 0 });
  const [searchText, setSearchText] = useState('');
  
  const { hasPermission } = useHasPermission();
  const isCompactScreen = useMediaQuery('(max-width: 1024px)');

  const [selectedType, setSelectedType] = useState<string | undefined>(undefined);
  const [peripheralTypes, setPeripheralTypes] = useState<any[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IAsset | null>(null);

  const [maintenanceDrawerOpen, setMaintenanceDrawerOpen] = useState(false);
  const [maintenanceAsset, setMaintenanceAsset] = useState<IAsset | null>(null);

  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [qrPrintModalOpen, setQrPrintModalOpen] = useState(false);
  const [qrAssetsToPrint, setQrAssetsToPrint] = useState<IAsset[]>([]);
  const [qrLayoutMode, setQrLayoutMode] = useState<
    'TAPE_24mm_2UP' | 'TAPE_24mm_1UP' | 'THERMAL_50x30' | 'A4_GRID'
  >('TAPE_24mm_2UP');
  const [qrBaseUrl, setQrBaseUrl] = useState<string>(() => {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://192.168.20.17:90';
    }
    return window.location.origin;
  });
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const qrPrintAreaRef = useRef<HTMLDivElement>(null);

  const handleOpenBatchPrintQR = (assetsToPrint?: IAsset[]) => {
    if (assetsToPrint && assetsToPrint.length > 0) {
      setQrAssetsToPrint(assetsToPrint);
      setQrPrintModalOpen(true);
      return;
    }
    if (selectedRowKeys.length > 0) {
      const selected = data.filter((item) => selectedRowKeys.includes(item.id));
      setQrAssetsToPrint(selected);
      setQrPrintModalOpen(true);
      return;
    }
    if (data.length > 0) {
      setQrAssetsToPrint(data);
      setQrPrintModalOpen(true);
      return;
    }
    message.warning(tr('Chưa có thiết bị nào để in tem QR!', 'No devices available to print QR labels!', 'QRラベルを印刷する機器がありません。'));
  };

  const handleExportPtouchPeripheral = () => {
    if (!qrAssetsToPrint || qrAssetsToPrint.length === 0) return;
    const cleanBase = (qrBaseUrl || window.location.origin).replace(/\/+$/, '');
    const rows = qrAssetsToPrint.map((asset, idx) => ({
      STT: idx + 1,
      Ten_Thiet_Bi: asset.name || '',
      Loai: asset.type?.name || '',
      QR_Link: `${cleanBase}/qr/asset/${encodeURIComponent(asset.serialNumber || asset.name)}`,
      Serial_Number: asset.serialNumber || 'N/A',
      Gan_May: asset.parent?.name || '',
      Bo_Phan: asset.department?.name || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data_In_Nhan_24mm');
    XLSX.writeFile(wb, `Data_In_Nhan_Ngoai_Vi_24mm_Ptouch.xlsx`);
    message.success(tr('Đã xuất file Excel nạp vào P-touch Editor!', 'Exported Excel file for P-touch Editor!', 'P-touch Editor用のExcelファイルを出力しました。'));
  };

  const handleExecutePrintQR = () => {
    if (!qrPrintAreaRef.current) return;
    const printWindow = window.open('', '_blank', 'width=850,height=650');
    if (!printWindow) {
      message.error(tr('Trình duyệt đã chặn Pop-up. Vui lòng cho phép Pop-up để in tem.', 'Browser blocked the pop-up. Please allow pop-ups to print labels.', 'ブラウザーによりポップアップがブロックされました。ラベルを印刷するにはポップアップを許可してください。'));
      return;
    }

    const cardNodes = Array.from(qrPrintAreaRef.current.querySelectorAll('.qr-label-card'));
    let bodyHtml = '';
    if (qrLayoutMode === 'TAPE_24mm_2UP') {
      for (let i = 0; i < cardNodes.length; i += 2) {
        const firstCard = cardNodes[i]?.outerHTML || '';
        const secondCard = cardNodes[i + 1]?.outerHTML || '<div class="qr-label-card"></div>';
        bodyHtml += `<div class="qr-strip-pair">${firstCard}${secondCard}</div>`;
      }
    } else if (qrLayoutMode === 'A4_GRID') {
      bodyHtml = `<div class="qr-grid-wrap">${qrPrintAreaRef.current.innerHTML}</div>`;
    } else {
      bodyHtml = qrPrintAreaRef.current.innerHTML;
    }

    let pageCss = '';
    if (qrLayoutMode === 'TAPE_24mm_2UP') {
      pageCss = `@page { size: landscape; margin: 0; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        html, body { margin: 0; padding: 0; width: 100%; font-family: Arial, sans-serif; background: #fff; }
        .qr-strip-pair { width: 100%; height: 22mm; display: flex; flex-direction: row; align-items: center; justify-content: space-between; page-break-after: always; break-after: page; overflow: hidden; }
        .qr-label-card { width: 50%; height: 22mm; padding: 1mm 2mm; display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: 2mm; overflow: hidden; border: none; }
        .qr-label-card:first-child { border-right: 1px dashed #666; }
        .qr-svg-wrap { width: 18.5mm; height: 18.5mm; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
        .qr-svg-wrap svg { width: 100%; height: 100%; display: block; shape-rendering: crispEdges; }
        .qr-info { flex: 1; min-width: 0; overflow: hidden; line-height: 1.2; }
        .qr-company { font-size: 6.5pt; font-weight: 800; color: #000; white-space: nowrap; }
        .qr-hostname { font-size: 9.5pt; font-weight: 900; color: #000; font-family: Consolas, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qr-meta { font-size: 6.5pt; font-weight: 600; color: #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`;
    } else if (qrLayoutMode === 'TAPE_24mm_1UP') {
      pageCss = `@page { size: landscape; margin: 0; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        html, body { margin: 0; padding: 0; width: 100%; font-family: Arial, sans-serif; background: #fff; }
        .qr-label-card { width: 100%; height: 22mm; padding: 1mm 2mm; display: flex; align-items: center; justify-content: flex-start; gap: 2.5mm; page-break-after: always; break-after: page; overflow: hidden; border: none; }
        .qr-svg-wrap { width: 19mm; height: 19mm; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
        .qr-svg-wrap svg { width: 100%; height: 100%; display: block; shape-rendering: crispEdges; }
        .qr-info { flex: 1; min-width: 0; overflow: hidden; line-height: 1.25; }
        .qr-company { font-size: 7pt; font-weight: 800; color: #000; white-space: nowrap; }
        .qr-hostname { font-size: 10.5pt; font-weight: 900; color: #000; font-family: Consolas, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .qr-meta { font-size: 7pt; font-weight: 600; color: #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`;
    } else if (qrLayoutMode === 'THERMAL_50x30') {
      pageCss = `@page { size: 50mm 30mm; margin: 0; }
        body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
        .qr-label-card { width: 50mm; height: 30mm; box-sizing: border-box; padding: 2mm; display: flex; align-items: center; gap: 2.5mm; page-break-after: always; }
        .qr-svg-wrap { width: 23mm; height: 23mm; flex-shrink: 0; }
        .qr-svg-wrap svg { width: 100%; height: 100%; }
        .qr-info { flex: 1; overflow: hidden; line-height: 1.25; }
        .qr-company { font-size: 7pt; font-weight: bold; color: #000; }
        .qr-hostname { font-size: 9pt; font-weight: 800; color: #000; font-family: monospace; }
        .qr-meta { font-size: 6.5pt; color: #000; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`;
    } else {
      pageCss = `@page { size: A4; margin: 8mm; }
        body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
        .qr-grid-wrap { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
        .qr-label-card { border: 1px dashed #666; border-radius: 4px; padding: 2.5mm; display: flex; align-items: center; gap: 2.5mm; page-break-inside: avoid; }
        .qr-svg-wrap { width: 19mm; height: 19mm; flex-shrink: 0; }
        .qr-svg-wrap svg { width: 100%; height: 100%; }
        .qr-info { flex: 1; overflow: hidden; line-height: 1.25; }
        .qr-company { font-size: 7pt; font-weight: bold; color: #1d4ed8; }
        .qr-hostname { font-size: 9.5pt; font-weight: 800; color: #000; font-family: monospace; }
        .qr-meta { font-size: 7pt; color: #333; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`;
    }

    printWindow.document.write(`
      <html>
        <head><title>${tr('In Tem QR Ngoại Vi', 'Print Peripheral QR Labels', '周辺機器QRラベル印刷')}</title><style>${pageCss}</style></head>
        <body>
          ${bodyHtml}
          <script>
            window.onafterprint = function() { window.close(); };
            setTimeout(function() {
              window.focus();
              window.print();
            }, 300);
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // 1. Load danh sách loại tài sản để lọc
  useEffect(() => {
    const fetchTypes = async () => {
        try {
            const res = await assetService.getAssetTypes();
            const pTypes = res.data.data.filter((t: any) => 
                !['PC', 'LAPTOP', 'SERVER'].includes(String(t.code).toUpperCase())
            );
            setPeripheralTypes(pTypes);
        } catch(e) {
            console.error("Lỗi lấy loại tài sản:", e);
        }
    }
    fetchTypes();
  }, []);

  // 2. Load dữ liệu SIÊU GỌN (Vì Backend đã gánh logic lọc)
  const fetchData = async (page = 1, pageSize = pagination.pageSize) => {
    setLoading(true);
    try {
      const res = await assetService.getAll({
        page,
        limit: pageSize,
        search: searchText,
        typeId: selectedType,
        excludeComputers: true // Báo cho Backend biết: "Đừng gửi PC/Laptop cho tôi!"
      } as any);
      
      // Lấy data luôn, không cần filter rườm rà nữa
      setData(res.data?.data || []);
      setPagination({ current: page, pageSize: pageSize, total: res.data?.total || 0 }); 
      
    } catch (error) {
      console.error("Lỗi tải danh sách thiết bị:", error);
      message.error(tr('Lỗi khi tải dữ liệu thiết bị!', 'Failed to load device data!', '機器データの読み込みに失敗しました。'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText, selectedType]); 

  const handleDelete = async (id: string) => {
      try {
          await assetService.delete(id);
          message.success(tr('Đã xóa thiết bị', 'Device deleted', '機器を削除しました'));
          fetchData(pagination.current);
      } catch (err: any) {
          message.error(err.response?.data?.message || tr('Không thể xóa', 'Unable to delete', '削除できませんでした'));
      }
  }

  const handleOpenMaintenance = (asset: IAsset) => {
      setMaintenanceAsset(asset);
      setMaintenanceDrawerOpen(true);
  };

  const handleExportExcel = async () => {
      setExporting(true);
      try {
          const res = await assetService.getAll({
              page: 1,
              limit: 10000,
              search: searchText,
              typeId: selectedType,
              excludeComputers: true
          } as any);
          const allItems: IAsset[] = res.data?.data || [];
          if (!allItems.length) {
              message.warning(tr('Không có dữ liệu thiết bị ngoại vi để xuất!', 'No peripheral data to export!', '出力する周辺機器データがありません。'));
              return;
          }
          const statusMap: Record<string, string> = {
              NEW: tr('Mới', 'New', '新規'),
              IN_USE: tr('Đang dùng', 'In Use', '使用中'),
              BROKEN: tr('Hỏng', 'Broken', '故障'),
              REPAIR: tr('Sửa chữa', 'Under Repair', '修理中'),
              DISPOSED: tr('Thanh lý', 'Disposed', '廃棄済み')
          };
          const rows = allItems.map((item, idx) => ({
              [tr('STT', 'No.', 'No.')]: idx + 1,
              [tr('Loại thiết bị', 'Device Type', '機器種別')]: item.type?.name || tr('Khác', 'Other', 'その他'),
              [tr('Tên thiết bị', 'Device Name', '機器名')]: item.name || '',
              [tr('Hãng sản xuất', 'Manufacturer', 'メーカー')]: item.manufacturer || '',
              [tr('Model', 'Model', 'モデル')]: item.modelName || '',
              [tr('Serial Number', 'Serial Number', 'シリアル番号')]: item.serialNumber || '',
              [tr('Gắn vào máy (Máy mẹ)', 'Attached to (Parent PC)', '接続先（親端末）')]: item.parent?.name || tr('Chưa gắn (Kho)', 'Unassigned (Stock)', '未割当（在庫）'),
              [tr('Nhà máy', 'Factory', '工場')]: item.factory?.name || '',
              [tr('Phòng ban', 'Department', '部署')]: item.department?.name || '',
              [tr('Người sử dụng', 'Assigned User', '使用者')]: item.users?.map((u: any) => u.fullName).join(', ') || '',
              [tr('Trạng thái', 'Status', 'ステータス')]: statusMap[item.status] || item.status,
              [tr('Cập nhật lần cuối', 'Last Updated', '最終更新日時')]: item.updatedAt ? dayjs(item.updatedAt).format('DD/MM/YYYY HH:mm') : ''
          }));
          const ws = XLSX.utils.json_to_sheet(rows);
          ws['!cols'] = [
              { wch: 6 },
              { wch: 18 },
              { wch: 24 },
              { wch: 16 },
              { wch: 20 },
              { wch: 20 },
              { wch: 22 },
              { wch: 16 },
              { wch: 18 },
              { wch: 24 },
              { wch: 14 },
              { wch: 18 }
          ];
          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, 'Thiet_Bi_Ngoai_Vi');
          XLSX.writeFile(wb, `Bao_Cao_Thiet_Bi_Ngoai_Vi_${dayjs().format('DDMMYYYY_HHmm')}.xlsx`);
          message.success(tr(`Đã xuất ${allItems.length} thiết bị ngoại vi ra file Excel!`, `Exported ${allItems.length} peripherals to Excel!`, `周辺機器 ${allItems.length} 件をExcelに出力しました。`));
      } catch (error) {
          console.error(error);
          message.error(tr('Lỗi khi xuất file Excel!', 'Failed to export Excel file!', 'Excelファイルの出力に失敗しました。'));
      } finally {
          setExporting(false);
      }
  };

  const columns: ColumnsType<IAsset> = [
    {
      title: tr('Loại', 'Type', '種別'),
      dataIndex: ['type', 'name'],
      key: 'type',
      width: 150,
      render: (text) => <Tag color="blue">{text || tr('Khác', 'Other', 'その他')}</Tag>
    },
    {
      title: tr('Tên thiết bị / Model', 'Device Name / Model', '機器名 / モデル'),
      key: 'info',
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <span className="font-bold text-slate-700">{record.name}</span>
          <span className="text-xs text-gray-500">{record.manufacturer} {record.modelName}</span>
        </Space>
      )
    },
    {
        title: tr('Serial Number', 'Serial Number', 'シリアル番号'),
        dataIndex: 'serialNumber',
        key: 'serial',
        render: (text) => text ? <span className="font-mono text-gray-600"><QrcodeOutlined className="mr-1"/>{text}</span> : '-'
    },
    {
      title: tr('Gắn vào (Máy mẹ)', 'Attached To (Parent)', '接続先（親端末）'),
      key: 'parent',
      width: 200,
      render: (_, record) => record.parent ? (
          <div className="text-blue-600 font-semibold cursor-pointer">
             <LinkOutlined className="mr-1"/>{record.parent.name}
          </div>
      ) : <span className="text-gray-400 italic">{tr('Chưa gắn (Kho)', 'Unassigned (Stock)', '未割当（在庫）')}</span>
    },
    {
      title: tr('Vị trí', 'Location', '設置場所'),
      key: 'location',
      render: (_, record) => (
          <div className="text-xs">
             {record.factory && <div>🏭 {record.factory.name}</div>}
             {record.department && <div>🏢 {record.department.name}</div>}
          </div>
      )
    },
    {
      title: tr('Trạng thái', 'Status', 'ステータス'),
      key: 'status',
      width: 120,
      align: 'center',
      render: (_, record) => {
         const colors: Record<string, string> = { NEW: 'green', IN_USE: 'blue', BROKEN: 'red', REPAIR: 'orange', DISPOSED: 'default' };
         const textMap: Record<string, string> = {
           NEW: tr('Mới', 'New', '新規'),
           IN_USE: tr('Đang dùng', 'In Use', '使用中'),
           BROKEN: tr('Hỏng', 'Broken', '故障'),
           REPAIR: tr('Sửa chữa', 'Under Repair', '修理中'),
           DISPOSED: tr('Thanh lý', 'Disposed', '廃棄済み')
         };
         const statusText = textMap[record.status] || record.status;
         return <Tag color={colors[record.status] || 'default'}>{statusText}</Tag>
      }
    },
    {
      title: tr('Thao tác', 'Actions', '操作'),
      key: 'action',
      width: 120, 
      fixed: isCompactScreen ? undefined : 'right',
      align: 'center',
      render: (_, record) => (
        <Space size="small">
          <Tooltip title={tr('In tem QR', 'Print QR Label', 'QRラベル印刷')}>
              <Button
                size="small"
                type="text"
                className="text-purple-600"
                icon={<QrcodeOutlined />}
                onClick={() => handleOpenBatchPrintQR([record])}
              />
          </Tooltip>
          {hasPermission('ITAM_MAINTENANCE') && (
              <Tooltip title={tr('Lịch sử Bảo trì / Thay thế', 'Maintenance / Replacement History', '保守・交換履歴')}>
                  <Button 
                      size="small" 
                      type={record.status === 'REPAIR' ? 'primary' : 'dashed'} 
                      danger={record.status === 'REPAIR'}
                      className={record.status !== 'REPAIR' ? 'text-orange-500 border-orange-200 hover:bg-orange-50' : ''}
                      icon={<ToolOutlined />} 
                      onClick={() => handleOpenMaintenance(record)} 
                  />
              </Tooltip>
          )}

          {hasPermission('ITAM_ASSET_UPDATE') && (
              <Tooltip title={tr('Chỉnh sửa', 'Edit', '編集')}>
                  <Button 
                    size="small" type="text" className="text-blue-600" icon={<EditOutlined />} 
                    onClick={() => { setEditingItem(record); setIsModalOpen(true); }} 
                  />
              </Tooltip>
          )}
          
          {hasPermission('ITAM_ASSET_DELETE') && (
              <Popconfirm title={tr('Xóa thiết bị này?', 'Delete this device?', 'この機器を削除しますか？')} onConfirm={() => handleDelete(record.id)}>
                 <Button size="small" type="text" danger icon={<DeleteOutlined />} />
              </Popconfirm>
          )}
        </Space>
      )
    }
  ];

  return (
    <div className="p-3 sm:p-4 bg-white shadow rounded-lg m-2 sm:m-4 h-full flex flex-col">
      <div className="flex flex-col sm:flex-row justify-between mb-4 gap-3">
         <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Input.Search 
                placeholder={tr('Tìm tên, serial...', 'Search name, serial...', '機器名・シリアル番号で検索...')} 
                onSearch={val => setSearchText(val)} 
                className="w-full sm:w-64"
                allowClear 
            />
            <Select 
                placeholder={tr('Lọc theo loại', 'Filter by type', '種別で絞り込み')}
                className="w-full sm:w-44"
                allowClear
                onChange={(val) => setSelectedType(val)}
            >
                {peripheralTypes.map(t => (
                    <Select.Option key={t.id} value={t.id}>{tAssetType(t.name, t.code)}</Select.Option>
                ))}
            </Select>
            <Button icon={<ReloadOutlined />} onClick={() => fetchData(pagination.current)} />
         </div>

         <div className="flex flex-wrap items-center gap-2">
             <Button
                icon={<ScanOutlined />}
                onClick={() => setQrScannerOpen(true)}
                className="text-indigo-600 border-indigo-200 hover:bg-indigo-50"
             >
                {tr('Quét QR', 'Scan QR', 'QRスキャン')}
             </Button>
             <Button
                icon={<PrinterOutlined />}
                onClick={() => handleOpenBatchPrintQR()}
                className="text-purple-600 border-purple-200 hover:bg-purple-50"
             >
                {tr('In tem QR', 'Print QR Labels', 'QRラベル印刷')} {selectedRowKeys.length > 0 ? `(${selectedRowKeys.length})` : ''}
             </Button>
             <Button 
                icon={<FileExcelOutlined />} 
                loading={exporting}
                onClick={handleExportExcel}
                className="bg-green-600 text-white hover:!bg-green-700 hover:!text-white border-none"
             >
                {tr('Xuất Excel', 'Export Excel', 'Excel出力')}
             </Button>
             {hasPermission('ITAM_ASSET_CREATE') && (
                 <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingItem(null); setIsModalOpen(true); }}>
                    {tr('Thêm ngoại vi', 'Add Peripheral', '周辺機器を追加')}
                 </Button>
             )}
         </div>
      </div>

      <Table 
         rowSelection={{
           selectedRowKeys,
           onChange: (keys) => setSelectedRowKeys(keys),
         }}
         columns={columns} 
         dataSource={data} 
         rowKey="id" 
         loading={loading} 
         scroll={{ x: 'max-content' }}
         onChange={(newPagination) => {
             fetchData(newPagination.current || 1, newPagination.pageSize || 15);
         }}
         pagination={{
             ...pagination,
             showSizeChanger: true,
             showTotal: (total) => tr(`Tổng ${total} thiết bị`, `Total ${total} devices`, `全 ${total} 件`)
         }}
      />

      <PeripheralForm 
         open={isModalOpen} 
         onCancel={() => setIsModalOpen(false)}
         onSuccess={() => { setIsModalOpen(false); fetchData(pagination.current); }}
         initialValues={editingItem}
      />

      <AssetMaintenanceDrawer 
          open={maintenanceDrawerOpen} 
          asset={maintenanceAsset} 
          onClose={() => {
              setMaintenanceDrawerOpen(false);
              fetchData(pagination.current); 
          }} 
      />

      <QRScannerModal
        isOpen={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onScanSuccess={(rawCode) => {
          setQrScannerOpen(false);
          let code = rawCode.trim();
          const qrRouteMatch = code.match(/\/qr\/asset\/([^/?#]+)/i);
          if (qrRouteMatch && qrRouteMatch[1]) {
            code = decodeURIComponent(qrRouteMatch[1]).trim();
          }
          setSearchText(code);
          message.success(tr(`Đã quét mã: ${code}`, `Scanned code: ${code}`, `コードを読み取りました: ${code}`));
        }}
      />

      <Modal
        title={tr(`In tem QR Thiết bị Ngoại vi (${qrAssetsToPrint.length} thiết bị)`, `Print Peripheral QR Labels (${qrAssetsToPrint.length} devices)`, `周辺機器QRラベル印刷（${qrAssetsToPrint.length}件）`)}
        open={qrPrintModalOpen}
        onCancel={() => setQrPrintModalOpen(false)}
        width={820}
        footer={[
          <Button key="close" onClick={() => setQrPrintModalOpen(false)}>{tr('Đóng', 'Close', '閉じる')}</Button>,
          <Button
            key="ptouch"
            icon={<FileExcelOutlined />}
            onClick={handleExportPtouchPeripheral}
            className="text-emerald-700 border-emerald-300 bg-emerald-50"
          >
            {tr('Xuất file cho P-touch Editor (.xlsx)', 'Export for P-touch Editor (.xlsx)', 'P-touch Editor用ファイル出力 (.xlsx)')}
          </Button>,
          <Button key="print" type="primary" icon={<PrinterOutlined />} onClick={handleExecutePrintQR}>
            {tr(`In ${qrAssetsToPrint.length} Tem Ngay`, `Print ${qrAssetsToPrint.length} Labels Now`, `${qrAssetsToPrint.length}枚のラベルを今すぐ印刷`)}
          </Button>,
        ]}
      >
        <div className="mb-3 space-y-2 bg-slate-50 p-3 rounded-lg border text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold">{tr('1. Chọn khổ băng nhãn / giấy in:', '1. Select label tape / paper size:', '1. ラベルテープ / 用紙サイズを選択:')}</span>
            <Radio.Group value={qrLayoutMode} onChange={(e) => setQrLayoutMode(e.target.value)} buttonStyle="solid" size="small">
              <Radio.Button value="TAPE_24mm_2UP">{tr('🏷️ Nhãn 24mm (Ghép 2 tem/dải)', '🏷️ 24mm Tape (2 labels/strip)', '🏷️ 24mmテープ（2面/枚）')}</Radio.Button>
              <Radio.Button value="TAPE_24mm_1UP">{tr('🏷️ Nhãn 24mm (1 tem/dải)', '🏷️ 24mm Tape (1 label/strip)', '🏷️ 24mmテープ（1面/枚）')}</Radio.Button>
              <Radio.Button value="THERMAL_50x30">{tr('Tem 50x30mm', '50x30mm Label', '50×30mmラベル')}</Radio.Button>
              <Radio.Button value="A4_GRID">{tr('Giấy A4 (3 cột)', 'A4 Paper (3 columns)', 'A4用紙（3列）')}</Radio.Button>
            </Radio.Group>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <span className="font-semibold text-slate-600 shrink-0">{tr('Địa chỉ Server trong QR:', 'Server URL in QR:', 'QRコード内サーバーURL:')}</span>
            <Input
              size="small"
              value={qrBaseUrl}
              onChange={(e) => setQrBaseUrl(e.target.value)}
              placeholder="http://192.168.20.17:90"
            />
          </div>
        </div>
        <div ref={qrPrintAreaRef} className="qr-print-area max-h-[400px] overflow-y-auto p-3 bg-white border rounded grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {qrAssetsToPrint.map((asset) => {
            const cleanBase = (qrBaseUrl || window.location.origin).replace(/\/+$/, '');
            const qrUrl = `${cleanBase}/qr/asset/${encodeURIComponent(asset.serialNumber || asset.name)}`;
            return (
              <div key={asset.id} className="qr-label-card border border-dashed rounded p-2 flex items-center gap-2.5 bg-white">
                <div className="qr-svg-wrap flex-shrink-0">
                  <QRCodeSVG value={qrUrl} size={72} level="M" marginSize={1} />
                </div>
                <div className="qr-info flex-1 min-w-0">
                  <div className="qr-company text-[10px] font-bold text-blue-700 uppercase">
                    {asset.type?.name || 'TOWA ITAM'}
                  </div>
                  <div className="qr-hostname text-xs font-bold font-mono truncate">{asset.name}</div>
                  <div className="qr-meta text-[11px] text-gray-600 truncate">SN: {asset.serialNumber || 'N/A'}</div>
                  <div className="qr-meta text-[11px] text-gray-500 truncate">
                    {asset.parent?.name ? tr(`Máy: ${asset.parent.name}`, `PC: ${asset.parent.name}`, `端末: ${asset.parent.name}`) : asset.department?.name || ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Modal>
    </div>
  );
};

export default PeripheralList;
