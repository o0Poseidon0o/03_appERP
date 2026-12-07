import { Router } from 'express';
import multer from 'multer';
import os from 'os';
import path from 'path';
import { protect, restrictTo } from '../middlewares/authMiddleware';
import {
  getServerOverview,
  listServerBackups,
  createBackupSnapshot,
  exportBackupNow,
  downloadBackupFile,
  deleteBackupFile,
  restoreDatabaseBackup,
  getDynamicServerConfig,
  updateDynamicServerConfig,
  testDynamicEmailConfig,
} from '../controllers/systemAdmin.controller';

const router = Router();

// Lưu tạm file upload sao lưu ra ổ đĩa (/tmp) để hỗ trợ file dung lượng lớn tới 512MB không tốn RAM
const backupUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, os.tmpdir()),
    filename: (_req, file, cb) => {
      const safeName = path.basename(file.originalname || 'restore.sql').replace(/[^A-Za-z0-9._-]/g, '_');
      cb(null, `erp_upload_${Date.now()}_${safeName}`);
    },
  }),
  limits: {
    fileSize: 512 * 1024 * 1024, // 512 MB
  },
});

// BẮT BUỘC: Chỉ SuperAdmin (ROLE-ADMIN) mới có quyền truy cập toàn bộ API quản trị máy chủ & sao lưu DB
router.use(protect, restrictTo('ROLE-ADMIN'));

router.get('/overview', getServerOverview);
router.get('/config', getDynamicServerConfig);
router.put('/config', updateDynamicServerConfig);
router.post('/config/test-email', testDynamicEmailConfig);
router.get('/backups', listServerBackups);
router.post('/backups/create', createBackupSnapshot);
router.get('/backups/export-now', exportBackupNow);
router.get('/backups/:filename/download', downloadBackupFile);
router.delete('/backups/:filename', deleteBackupFile);
router.post('/backups/restore', backupUpload.single('file'), restoreDatabaseBackup);

export default router;
