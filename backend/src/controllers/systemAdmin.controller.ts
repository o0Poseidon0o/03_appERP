import { Request, Response, NextFunction } from 'express';
import os from 'os';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import zlib from 'zlib';
import bcrypt from 'bcryptjs';
import { spawn, execFile } from 'child_process';
import { Transform } from 'stream';
import { pipeline } from 'stream/promises';
import { promisify } from 'util';
import prisma from '../config/prisma';
import { AppError } from '../utils/AppError';
import { getSystemConfig, saveSystemConfig } from '../services/systemConfig.service';
import { sendTestSystemEmail } from '../services/emailService';

const execFileAsync = promisify(execFile);

const SAFE_BACKUP_FILENAME_RE = /^[A-Za-z0-9._-]+\.(sql|sql\.gz|tar\.gz)$/;

// --- HELPERS ---

const getUploadsDir = (): string => {
  return path.join(process.cwd(), 'uploads');
};

const getBackupsDir = (): string => {
  // Trong Docker container: mount ./backups -> /app/backups
  const dockerBackups = '/app/backups';
  if (fs.existsSync(dockerBackups)) {
    return dockerBackups;
  }
  const localBackups = path.resolve(process.cwd(), '../backups');
  if (!fs.existsSync(localBackups)) {
    fs.mkdirSync(localBackups, { recursive: true });
  }
  return localBackups;
};

const safeDecodeUriComponent = (val: string): string => {
  if (!val.includes('%')) return val;
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
};

/**
 * Tách DATABASE_URL (kiểu Prisma) sang biến môi trường chuẩn libpq (PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD).
 * Giúp pg_dump và psql kết nối 100% chính xác kể cả khi mật khẩu có ký tự đặc biệt chưa mã hóa như '@', '#', ':', '?'.
 */
const buildPgToolEnv = (rawUrl?: string): NodeJS.ProcessEnv => {
  const input = (rawUrl || process.env.DATABASE_URL || '').trim();
  if (!input) {
    throw new AppError('Chưa cấu hình biến môi trường DATABASE_URL!', 500);
  }
  const unquoted =
    (input.startsWith('"') && input.endsWith('"')) || (input.startsWith("'") && input.endsWith("'"))
      ? input.slice(1, -1).trim()
      : input;

  const body = unquoted.replace(/^postgres(?:ql)?:\/\//i, '');
  const match = body.match(/^(?:(.+)@)?([^/@:?#]+)(?::(\d+))?\/([^?#]+)(?:\?(.*))?$/);
  if (!match) {
    throw new AppError('Định dạng DATABASE_URL không hợp lệ!', 500);
  }

  const [, userinfo, host, portStr, dbname, query] = match;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PGHOST: host,
    PGPORT: portStr || '5432',
    PGDATABASE: safeDecodeUriComponent(dbname),
    PGCONNECT_TIMEOUT: '15',
  };

  if (userinfo) {
    const colonIdx = userinfo.indexOf(':');
    if (colonIdx !== -1) {
      env.PGUSER = safeDecodeUriComponent(userinfo.slice(0, colonIdx));
      env.PGPASSWORD = safeDecodeUriComponent(userinfo.slice(colonIdx + 1));
    } else {
      env.PGUSER = safeDecodeUriComponent(userinfo);
    }
  }

  if (query) {
    for (const part of query.split('&')) {
      const eq = part.indexOf('=');
      if (eq === -1) continue;
      const k = part.slice(0, eq).trim().toLowerCase();
      const v = safeDecodeUriComponent(part.slice(eq + 1).trim());
      if (k === 'sslmode' && v) {
        env.PGSSLMODE = v;
      }
    }
  }

  return env;
};

const formatTimestamp = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
};

const checkBinaryAvailable = async (bin: string): Promise<string | null> => {
  try {
    const { stdout } = await execFileAsync(bin, ['--version'], { timeout: 5000 });
    return (stdout || '').trim().split('\n')[0] || 'available';
  } catch {
    return null;
  }
};

/**
 * Lọc các lệnh chỉ có ở PostgreSQL 17+ (SET transaction_timeout, \restrict, \unrestrict)
 * để file sao lưu khôi phục tương thích 100% trên mọi phiên bản PostgreSQL 13 / 14 / 15 / 16 / 17.
 */
const createPgSqlSanitizerStream = (): Transform => {
  let leftover = '';
  return new Transform({
    transform(chunk, _encoding, callback) {
      const text = leftover + chunk.toString('utf8');
      const lines = text.split('\n');
      leftover = lines.pop() ?? '';
      const kept: string[] = [];
      for (const line of lines) {
        if (/^SET\s+transaction_timeout\s*=/i.test(line)) continue;
        if (/^\\(un)?restrict\b/i.test(line)) continue;
        kept.push(line);
      }
      if (kept.length > 0) {
        this.push(kept.join('\n') + '\n');
      }
      callback();
    },
    flush(callback) {
      if (leftover) {
        if (
          !/^SET\s+transaction_timeout\s*=/i.test(leftover) &&
          !/^\\(un)?restrict\b/i.test(leftover)
        ) {
          this.push(leftover);
        }
      }
      callback();
    },
  });
};

const getDirectoryStats = async (dirPath: string): Promise<{ bytes: number; files: number }> => {
  let bytes = 0;
  let files = 0;
  try {
    if (!fs.existsSync(dirPath)) return { bytes: 0, files: 0 };
    const stack = [dirPath];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      const entries = await fsp.readdir(curr, { withFileTypes: true }).catch(() => []);
      for (const ent of entries) {
        const full = path.join(curr, ent.name);
        if (ent.isDirectory()) {
          stack.push(full);
        } else if (ent.isFile()) {
          const st = await fsp.stat(full).catch(() => null);
          if (st) {
            bytes += st.size;
            files += 1;
          }
        }
      }
    }
  } catch {
    // silent
  }
  return { bytes, files };
};

const getDiskInfo = async () => {
  // Ưu tiên kiểm tra mount bind-volume từ máy chủ Ubuntu thật (/app/uploads hoặc /app/backups)
  const probePath = fs.existsSync(getUploadsDir())
    ? getUploadsDir()
    : fs.existsSync(getBackupsDir())
      ? getBackupsDir()
      : process.cwd();

  let totalBytes = 0;
  let freeBytes = 0;
  let usedBytes = 0;
  let filesystem = '';
  let mountPoint = '';

  try {
    if (typeof (fs as any).statfsSync === 'function') {
      const statfs = (fs as any).statfsSync(probePath);
      const bsize = Number(statfs.bsize || 4096);
      const blocks = Number(statfs.blocks || 0);
      const bavail = Number(statfs.bavail || statfs.bfree || 0);
      totalBytes = blocks * bsize;
      freeBytes = bavail * bsize;
      usedBytes = Math.max(0, totalBytes - freeBytes);
    }
  } catch {
    // fallback df
  }

  if (process.platform === 'linux') {
    try {
      const { stdout } = await execFileAsync('df', ['-kP', probePath], { timeout: 5000 });
      const lines = stdout.trim().split('\n');
      if (lines.length >= 2) {
        const parts = lines[1].trim().split(/\s+/);
        if (parts.length >= 6) {
          filesystem = parts[0];
          const dfTotal = Number(parts[1]) * 1024;
          const dfUsed = Number(parts[2]) * 1024;
          const dfAvail = Number(parts[3]) * 1024;
          mountPoint = parts.slice(5).join(' ');
          if (dfTotal > 0) {
            totalBytes = dfTotal;
            usedBytes = dfUsed;
            freeBytes = dfAvail;
          }
        }
      }
    } catch {
      // silent
    }
  } else {
    mountPoint = path.parse(probePath).root;
  }

  const usedPercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;
  const level: 'normal' | 'warning' | 'critical' =
    usedPercent >= 90 ? 'critical' : usedPercent >= 75 ? 'warning' : 'normal';

  return {
    probePath,
    filesystem: filesystem || 'host-disk',
    mountPoint: mountPoint || '/',
    totalBytes,
    usedBytes,
    freeBytes,
    usedPercent,
    level,
  };
};

const getMemoryInfo = () => {
  let totalBytes = os.totalmem();
  let freeBytes = os.freemem();

  if (process.platform === 'linux') {
    try {
      const meminfo = fs.readFileSync('/proc/meminfo', 'utf8');
      const totalMatch = meminfo.match(/^MemTotal:\s+(\d+)\s+kB/m);
      const availMatch = meminfo.match(/^MemAvailable:\s+(\d+)\s+kB/m);
      if (totalMatch) totalBytes = Number(totalMatch[1]) * 1024;
      if (availMatch) freeBytes = Number(availMatch[1]) * 1024;
    } catch {
      // fallback os.*
    }
  }

  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const usedPercent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;
  return { totalBytes, usedBytes, freeBytes, usedPercent };
};

const getCameraServiceHealth = async () => {
  let logTail = '';
  try {
    if (fs.existsSync('/tmp/camera_service.log')) {
      const raw = await fsp.readFile('/tmp/camera_service.log', 'utf8');
      logTail = raw.split('\n').slice(-25).join('\n').trim();
    }
  } catch {
    // silent
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const resp = await fetch('http://127.0.0.1:8000/api/health', { signal: controller.signal });
    clearTimeout(timer);
    const data: any = await resp.json().catch(() => ({}));
    return {
      status: resp.ok && data?.db_connected !== false ? 'ok' : 'degraded',
      httpStatus: resp.status,
      dbConnected: Boolean(data?.db_connected ?? resp.ok),
      dbError: data?.db_error || null,
      storage: data?.storage || 'postgresql',
      logTail,
    };
  } catch (err: any) {
    return {
      status: 'offline',
      httpStatus: 0,
      dbConnected: false,
      dbError: err?.message || 'Không kết nối được cổng nội bộ 8000',
      storage: 'postgresql',
      logTail,
    };
  }
};

const dumpSqlToFile = async (destSqlPath: string, compressGzip: boolean): Promise<void> => {
  const pgEnv = buildPgToolEnv();
  const args = [
    '--no-owner',
    '--no-privileges',
    '--clean',
    '--if-exists',
    '--format=plain',
    '--encoding=UTF8',
  ];

  await new Promise<void>((resolve, reject) => {
    const child = spawn('pg_dump', args, {
      env: pgEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderrText = '';
    child.stderr.on('data', (d) => {
      stderrText += d.toString();
    });

    const outStream = fs.createWriteStream(destSqlPath);
    const sanitizer = createPgSqlSanitizerStream();

    const pipePromise = compressGzip
      ? pipeline(child.stdout, sanitizer, zlib.createGzip({ level: 6 }), outStream)
      : pipeline(child.stdout, sanitizer, outStream);

    let exitCode: number | null = null;
    const exitPromise = new Promise<number | null>((resExit, rejExit) => {
      child.on('error', (err) => rejExit(err));
      child.on('close', (code) => {
        exitCode = code;
        resExit(code);
      });
    });

    Promise.all([pipePromise, exitPromise])
      .then(() => {
        if (exitCode !== 0) {
          reject(new Error(stderrText.trim() || `pg_dump thoát với mã lỗi ${exitCode}`));
        } else {
          resolve();
        }
      })
      .catch((err) => {
        reject(new Error(stderrText.trim() || err?.message || 'Lỗi khi chạy pg_dump'));
      });
  });
};

const createServerBackupFile = async (
  mode: 'sql_gz' | 'sql' | 'full_package',
  prefix = 'erp'
): Promise<{ filename: string; fullPath: string; type: string; sizeBytes: number; createdAt: string }> => {
  const backupsDir = getBackupsDir();
  await fsp.mkdir(backupsDir, { recursive: true });

  const ts = formatTimestamp();
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, '_');

  if (mode === 'sql' || mode === 'sql_gz') {
    const ext = mode === 'sql_gz' ? 'sql.gz' : 'sql';
    const filename = `${safePrefix}_db_${ts}.${ext}`;
    const fullPath = path.join(backupsDir, filename);
    try {
      await dumpSqlToFile(fullPath, mode === 'sql_gz');
      const st = await fsp.stat(fullPath);
      if (st.size < 20) {
        throw new Error('File sao lưu tạo ra bị rỗng, vui lòng kiểm tra kết nối PostgreSQL.');
      }
      return {
        filename,
        fullPath,
        type: mode === 'sql_gz' ? 'sql.gz' : 'sql',
        sizeBytes: st.size,
        createdAt: st.mtime.toISOString(),
      };
    } catch (err) {
      await fsp.unlink(fullPath).catch(() => {});
      throw err;
    }
  }

  // Full migration package: .tar.gz = database.sql + uploads/ + manifest.json
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'erp-full-bak-'));
  const filename = `${safePrefix}_full_${ts}.tar.gz`;
  const fullPath = path.join(backupsDir, filename);

  try {
    const sqlPath = path.join(tmpDir, 'database.sql');
    await dumpSqlToFile(sqlPath, false);
    const sqlStat = await fsp.stat(sqlPath);
    const uploadsDir = getUploadsDir();
    const uploadsStats = await getDirectoryStats(uploadsDir);

    const manifest = {
      format: 'erp-full-backup-v1',
      createdAt: new Date().toISOString(),
      companyName: process.env.COMPANY_NAME || 'ERP',
      sqlSizeBytes: sqlStat.size,
      uploadsFiles: uploadsStats.files,
      uploadsBytes: uploadsStats.bytes,
    };
    await fsp.writeFile(path.join(tmpDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

    const tarArgs = ['-czf', fullPath, '-C', tmpDir, 'database.sql', 'manifest.json'];
    if (fs.existsSync(uploadsDir)) {
      tarArgs.push('-C', path.dirname(uploadsDir), path.basename(uploadsDir));
    }

    await execFileAsync('tar', tarArgs, { timeout: 300000 });
    const st = await fsp.stat(fullPath);
    return {
      filename,
      fullPath,
      type: 'full_package',
      sizeBytes: st.size,
      createdAt: st.mtime.toISOString(),
    };
  } catch (err) {
    await fsp.unlink(fullPath).catch(() => {});
    throw err;
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
};

const restoreSqlFileIntoPg = async (sqlFilePath: string, isGzip: boolean): Promise<{ stderrSummary: string }> => {
  const pgEnv = buildPgToolEnv();
  const args = ['-v', 'VERBOSITY=terse'];

  return await new Promise((resolve, reject) => {
    const child = spawn('psql', args, {
      env: pgEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stderrText = '';
    child.stderr.on('data', (d) => {
      if (stderrText.length < 8000) stderrText += d.toString();
    });
    // Tiêu thụ stdout tránh nghẽn pipe
    child.stdout.resume();

    const readStream = fs.createReadStream(sqlFilePath);
    const sanitizer = createPgSqlSanitizerStream();

    const pipePromise = isGzip
      ? pipeline(readStream, zlib.createGunzip(), sanitizer, child.stdin)
      : pipeline(readStream, sanitizer, child.stdin);

    let exitCode: number | null = null;
    const exitPromise = new Promise<number | null>((resExit, rejExit) => {
      child.on('error', (err) => rejExit(err));
      child.on('close', (code) => {
        exitCode = code;
        resExit(code);
      });
    });

    Promise.all([pipePromise, exitPromise])
      .then(() => {
        if (exitCode !== 0 && exitCode !== null) {
          reject(new Error(stderrText.trim() || `psql thoát với mã lỗi ${exitCode}`));
        } else {
          resolve({ stderrSummary: stderrText.trim() });
        }
      })
      .catch((err) => {
        reject(new Error(stderrText.trim() || err?.message || 'Lỗi khi nạp dữ liệu bằng psql'));
      });
  });
};

const copyDirRecursive = async (src: string, dest: string) => {
  await fsp.mkdir(dest, { recursive: true });
  const entries = await fsp.readdir(src, { withFileTypes: true });
  for (const ent of entries) {
    const srcPath = path.join(src, ent.name);
    const destPath = path.join(dest, ent.name);
    if (ent.isDirectory()) {
      await copyDirRecursive(srcPath, destPath);
    } else if (ent.isFile()) {
      await fsp.copyFile(srcPath, destPath);
    }
  }
};

// =========================================================================
// 1. TỔNG QUAN TÀI NGUYÊN MÁY CHỦ UBUNTU, Ổ CỨNG, DATABASE & DỊCH VỤ
// =========================================================================
export const getServerOverview = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const t0 = Date.now();
    const [
      disk,
      uploadsStats,
      backupsStats,
      pgDumpVer,
      psqlVer,
      cameraHealth,
      dbInfoRows,
      topTablesRows,
    ] = await Promise.all([
      getDiskInfo(),
      getDirectoryStats(getUploadsDir()),
      getDirectoryStats(getBackupsDir()),
      checkBinaryAvailable('pg_dump'),
      checkBinaryAvailable('psql'),
      getCameraServiceHealth(),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          current_database() AS db_name,
          version() AS pg_version,
          pg_database_size(current_database())::bigint AS db_size_bytes,
          (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS active_connections,
          current_setting('max_connections')::int AS max_connections
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          schemaname AS schema_name,
          relname AS table_name,
          n_live_tup::bigint AS row_estimate,
          pg_total_relation_size(relid)::bigint AS total_bytes,
          pg_relation_size(relid)::bigint AS data_bytes,
          pg_indexes_size(relid)::bigint AS index_bytes
        FROM pg_stat_user_tables
        ORDER BY pg_total_relation_size(relid) DESC
        LIMIT 15
      `),
    ]);
    const pingMs = Date.now() - t0;

    // Đếm nhanh số lượng bản ghi các phân hệ chính
    const safeCount = async (fn: () => Promise<number>) => {
      try {
        return await fn();
      } catch {
        return 0;
      }
    };

    const [
      usersCount,
      assetsCount,
      softwareCount,
      postsCount,
      notificationsCount,
      cameraDevicesCount,
      cameraChannelsCount,
      cameraEventsCount,
    ] = await Promise.all([
      safeCount(() => prisma.user.count()),
      safeCount(() => prisma.asset.count()),
      safeCount(() => prisma.installedSoftware.count()),
      safeCount(() => prisma.post.count()),
      safeCount(() => prisma.notification.count()),
      safeCount(() => prisma.cameraDeviceDoc.count()),
      safeCount(() => prisma.cameraChannelDoc.count()),
      safeCount(() => prisma.cameraEventDoc.count()),
    ]);

    const dbRow = dbInfoRows[0] || {};
    const dbSizeBytes = Number(dbRow.db_size_bytes || 0);
    const memory = getMemoryInfo();
    const cpus = os.cpus() || [];
    const loadAvg = os.loadavg();
    const loadPercent =
      cpus.length > 0 ? Math.min(100, Math.round((loadAvg[0] / cpus.length) * 1000) / 10) : 0;

    const rawDbUrl = process.env.DATABASE_URL || '';
    const isDockerDb = /@db(?::|\/)/i.test(rawDbUrl);

    res.status(200).json({
      status: 'success',
      data: {
        disk,
        memory,
        cpu: {
          cores: cpus.length || 1,
          model: cpus[0]?.model || 'CPU',
          loadAvg: loadAvg.map((v) => Math.round(v * 100) / 100),
          loadPercent,
        },
        host: {
          hostname: os.hostname(),
          platform: os.platform(),
          release: os.release(),
          arch: os.arch(),
          uptimeSeconds: Math.floor(os.uptime()),
          nodeVersion: process.version,
          timezone: process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone,
          companyName: process.env.COMPANY_NAME || 'ERP',
          serverIp: process.env.SERVER_IP || 'auto',
          webPort: process.env.WEB_PORT || '90',
        },
        storageBreakdown: {
          databaseBytes: dbSizeBytes,
          uploadsBytes: uploadsStats.bytes,
          uploadsFiles: uploadsStats.files,
          backupsBytes: backupsStats.bytes,
          backupsFiles: backupsStats.files,
        },
        database: {
          name: dbRow.db_name || 'erp_itam',
          version: String(dbRow.pg_version || '').split(' on ')[0] || 'PostgreSQL',
          sizeBytes: dbSizeBytes,
          activeConnections: Number(dbRow.active_connections || 0),
          maxConnections: Number(dbRow.max_connections || 100),
          pingMs,
          isDockerDb,
          pgToolsAvailable: Boolean(pgDumpVer && psqlVer),
          pgDumpVersion: pgDumpVer,
          psqlVersion: psqlVer,
          topTables: topTablesRows.map((r) => ({
            schema: r.schema_name,
            name: r.table_name,
            rowEstimate: Number(r.row_estimate || 0),
            totalBytes: Number(r.total_bytes || 0),
            dataBytes: Number(r.data_bytes || 0),
            indexBytes: Number(r.index_bytes || 0),
          })),
          recordCounts: {
            users: usersCount,
            assets: assetsCount,
            software: softwareCount,
            posts: postsCount,
            notifications: notificationsCount,
            cameraDevices: cameraDevicesCount,
            cameraChannels: cameraChannelsCount,
            cameraEvents: cameraEventsCount,
          },
        },
        services: {
          backend: {
            status: 'ok',
            port: Number(process.env.PORT || 3000),
            uptimeSeconds: Math.floor(process.uptime()),
          },
          postgresql: {
            status: 'ok',
            pingMs,
          },
          camera: cameraHealth,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 2. DANH SÁCH FILE SAO LƯU ĐANG LƯU TRÊN MÁY CHỦ (/app/backups)
// =========================================================================
export const listServerBackups = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const backupsDir = getBackupsDir();
    await fsp.mkdir(backupsDir, { recursive: true });
    const entries = await fsp.readdir(backupsDir, { withFileTypes: true });
    const list: Array<{
      filename: string;
      type: 'sql' | 'sql.gz' | 'full_package';
      sizeBytes: number;
      createdAt: string;
    }> = [];

    for (const ent of entries) {
      if (!ent.isFile() || !SAFE_BACKUP_FILENAME_RE.test(ent.name)) continue;
      const st = await fsp.stat(path.join(backupsDir, ent.name)).catch(() => null);
      if (!st) continue;
      const type = ent.name.endsWith('.tar.gz')
        ? 'full_package'
        : ent.name.endsWith('.sql.gz')
          ? 'sql.gz'
          : 'sql';
      list.push({
        filename: ent.name,
        type,
        sizeBytes: st.size,
        createdAt: st.mtime.toISOString(),
      });
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.status(200).json({ status: 'success', data: list });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 3. TẠO BẢN SAO LƯU MỚI LƯU TRÊN MÁY CHỦ
// =========================================================================
export const createBackupSnapshot = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pgDumpVer = await checkBinaryAvailable('pg_dump');
    if (!pgDumpVer) {
      return next(
        new AppError(
          'Máy chủ chưa cài công cụ pg_dump (postgresql-client). Hãy rebuild Docker bằng: sudo bash scripts/deploy.sh',
          503
        )
      );
    }

    const rawMode = String(req.body?.mode || 'sql_gz');
    const mode: 'sql_gz' | 'sql' | 'full_package' =
      rawMode === 'sql' ? 'sql' : rawMode === 'full_package' ? 'full_package' : 'sql_gz';

    const companySlug = (process.env.COMPANY_NAME || 'erp').toLowerCase().replace(/[^a-z0-9]/g, '');
    const created = await createServerBackupFile(mode, companySlug || 'erp');

    res.status(201).json({
      status: 'success',
      message: 'Đã tạo bản sao lưu trên máy chủ thành công!',
      data: {
        filename: created.filename,
        type: created.type,
        sizeBytes: created.sizeBytes,
        createdAt: created.createdAt,
      },
    });
  } catch (error: any) {
    next(new AppError(`Sao lưu thất bại: ${error?.message || 'Lỗi không xác định'}`, 500));
  }
};

// =========================================================================
// 4. XUẤT & TẢI TRỰC TIẾP BẢN SAO LƯU VỀ MÁY TÍNH QUẢN TRỊ VIÊN (1-CLICK)
// =========================================================================
export const exportBackupNow = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const pgDumpVer = await checkBinaryAvailable('pg_dump');
    if (!pgDumpVer) {
      return next(
        new AppError(
          'Máy chủ chưa cài công cụ pg_dump (postgresql-client). Hãy rebuild Docker bằng: sudo bash scripts/deploy.sh',
          503
        )
      );
    }

    const rawMode = String(req.query.mode || 'sql_gz');
    const mode: 'sql_gz' | 'sql' | 'full_package' =
      rawMode === 'sql' ? 'sql' : rawMode === 'full_package' ? 'full_package' : 'sql_gz';
    const keepOnServer = String(req.query.keep || 'true') !== 'false';

    const companySlug = (process.env.COMPANY_NAME || 'erp').toLowerCase().replace(/[^a-z0-9]/g, '');
    const created = await createServerBackupFile(mode, companySlug || 'erp');

    res.download(created.fullPath, created.filename, (err) => {
      if (!keepOnServer) {
        fsp.unlink(created.fullPath).catch(() => {});
      }
      if (err && !res.headersSent) {
        next(err);
      }
    });
  } catch (error: any) {
    next(new AppError(`Không thể xuất bản sao lưu: ${error?.message || 'Lỗi không xác định'}`, 500));
  }
};

// =========================================================================
// 5. TẢI XUỐNG FILE SAO LƯU CÓ SẴN TRONG /app/backups
// =========================================================================
export const downloadBackupFile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filename = path.basename(String(req.params.filename || ''));
    if (!SAFE_BACKUP_FILENAME_RE.test(filename)) {
      return next(new AppError('Tên file sao lưu không hợp lệ!', 400));
    }

    const fullPath = path.join(getBackupsDir(), filename);
    if (!fs.existsSync(fullPath)) {
      return next(new AppError('Không tìm thấy file sao lưu này trên máy chủ.', 404));
    }

    res.download(fullPath, filename);
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 6. XÓA FILE SAO LƯU CŨ ĐỂ GIẢI PHÓNG Ổ CỨNG UBUNTU
// =========================================================================
export const deleteBackupFile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filename = path.basename(String(req.params.filename || ''));
    if (!SAFE_BACKUP_FILENAME_RE.test(filename)) {
      return next(new AppError('Tên file sao lưu không hợp lệ!', 400));
    }

    const fullPath = path.join(getBackupsDir(), filename);
    if (!fs.existsSync(fullPath)) {
      return next(new AppError('Không tìm thấy file sao lưu.', 404));
    }

    await fsp.unlink(fullPath);
    res.status(200).json({
      status: 'success',
      message: `Đã xóa file sao lưu ${filename} khỏi máy chủ.`,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 7. KHÔI PHỤC (IMPORT / RESTORE) DATABASE TỪ FILE UPLOAD HOẶC TỪ MÁY CHỦ
//    (Có xác thực mật khẩu SuperAdmin + tự động chụp bản dự phòng trước khi ghi đè)
// =========================================================================
export const restoreDatabaseBackup = async (req: Request, res: Response, next: NextFunction) => {
  const uploadedFile = (req as any).file as Express.Multer.File | undefined;
  let tempExtractDir: string | null = null;

  try {
    const psqlVer = await checkBinaryAvailable('psql');
    if (!psqlVer) {
      return next(
        new AppError(
          'Máy chủ chưa cài công cụ psql (postgresql-client). Hãy rebuild Docker bằng: sudo bash scripts/deploy.sh',
          503
        )
      );
    }

    const confirmText = String(req.body?.confirmText || '').trim().toUpperCase();
    const password = String(req.body?.password || '');
    const serverFilename = req.body?.filename ? path.basename(String(req.body.filename)) : '';

    if (confirmText !== 'RESTORE') {
      return next(new AppError('Vui lòng nhập chính xác chữ RESTORE để xác nhận khôi phục dữ liệu.', 400));
    }

    if (!password) {
      return next(new AppError('Vui lòng nhập mật khẩu SuperAdmin hiện tại để xác thực.', 400));
    }

    // Xác thực lại mật khẩu thật của tài khoản SuperAdmin đang thao tác
    const adminUser = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!adminUser) {
      return next(new AppError('Không tìm thấy tài khoản quản trị.', 401));
    }
    const isPasswordValid = await bcrypt.compare(password, adminUser.password);
    if (!isPasswordValid) {
      return next(new AppError('Mật khẩu SuperAdmin không chính xác!', 401));
    }

    // Xác định nguồn file cần khôi phục (Upload mới HOẶC file đang lưu trong /app/backups)
    let targetPath = '';
    let originalName = '';

    if (uploadedFile) {
      targetPath = uploadedFile.path;
      originalName = uploadedFile.originalname || uploadedFile.filename;
    } else if (serverFilename) {
      if (!SAFE_BACKUP_FILENAME_RE.test(serverFilename)) {
        return next(new AppError('Tên file sao lưu không hợp lệ!', 400));
      }
      targetPath = path.join(getBackupsDir(), serverFilename);
      if (!fs.existsSync(targetPath)) {
        return next(new AppError('Không tìm thấy file sao lưu trên máy chủ.', 404));
      }
      originalName = serverFilename;
    } else {
      return next(new AppError('Vui lòng chọn file sao lưu (.sql, .sql.gz hoặc .tar.gz) để khôi phục.', 400));
    }

    const lowerName = originalName.toLowerCase();
    const isTarGz = lowerName.endsWith('.tar.gz');
    const isSqlGz = lowerName.endsWith('.sql.gz');
    const isSql = lowerName.endsWith('.sql');

    if (!isTarGz && !isSqlGz && !isSql) {
      return next(new AppError('Định dạng file không được hỗ trợ! Chỉ chấp nhận .sql, .sql.gz hoặc .tar.gz.', 400));
    }

    // 1. Tự động chụp 1 bản sao lưu an toàn trước khi ghi đè (phòng trường hợp nạp nhầm file)
    let safetyBackupName: string | null = null;
    try {
      const pgDumpVer = await checkBinaryAvailable('pg_dump');
      if (pgDumpVer) {
        const snap = await createServerBackupFile('sql_gz', 'pre_restore_auto');
        safetyBackupName = snap.filename;
      }
    } catch (snapErr: any) {
      console.warn('⚠️ Không thể tạo bản dự phòng trước khi restore:', snapErr?.message);
    }

    let restoredUploads = false;

    if (isTarGz) {
      // Kiểm tra danh sách file trong tar.gz để chống Path Traversal (Tar-Slip)
      const { stdout: tarList } = await execFileAsync('tar', ['-tzf', targetPath], { timeout: 60000 });
      const entries = tarList
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const entry of entries) {
        if (entry.startsWith('/') || entry.includes('..')) {
          return next(new AppError('File nén .tar.gz chứa đường dẫn không an toàn, đã từ chối khôi phục!', 400));
        }
      }
      const hasSql = entries.some((e) => e === 'database.sql' || e.endsWith('/database.sql'));
      if (!hasSql) {
        return next(new AppError('Gói .tar.gz không chứa file database.sql hợp lệ!', 400));
      }

      tempExtractDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'erp-restore-'));
      await execFileAsync('tar', ['-xzf', targetPath, '-C', tempExtractDir], { timeout: 180000 });

      const extractedSqlPath = path.join(tempExtractDir, 'database.sql');
      if (!fs.existsSync(extractedSqlPath)) {
        return next(new AppError('Không tìm thấy database.sql sau khi giải nén gói sao lưu.', 400));
      }

      await restoreSqlFileIntoPg(extractedSqlPath, false);

      const extractedUploads = path.join(tempExtractDir, 'uploads');
      if (fs.existsSync(extractedUploads)) {
        await copyDirRecursive(extractedUploads, getUploadsDir());
        restoredUploads = true;
      }
    } else {
      await restoreSqlFileIntoPg(targetPath, isSqlGz);
    }

    // Đảm bảo 4 bảng Camera & bảng cấu hình động luôn tồn tại kể cả khi nạp file sao lưu cũ
    for (const tbl of ['camera_devices', 'camera_channels', 'camera_events', 'camera_settings']) {
      await prisma
        .$executeRawUnsafe(
          `CREATE TABLE IF NOT EXISTS public."${tbl}" (id TEXT PRIMARY KEY, doc JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`
        )
        .catch(() => {});
    }
    await prisma
      .$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS public."system_settings" (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`
      )
      .catch(() => {});

    res.status(200).json({
      status: 'success',
      message: restoredUploads
        ? 'Đã khôi phục toàn bộ Cơ sở dữ liệu và Ảnh/File tải lên thành công! Vui lòng tải lại trang.'
        : 'Đã khôi phục Cơ sở dữ liệu thành công! Vui lòng tải lại trang để cập nhật dữ liệu mới.',
      data: {
        sourceFile: originalName,
        restoredUploads,
        safetyBackupName,
      },
    });
  } catch (error: any) {
    next(new AppError(`Khôi phục dữ liệu thất bại: ${error?.message || 'Lỗi không xác định'}`, 500));
  } finally {
    if (uploadedFile?.path) {
      await fsp.unlink(uploadedFile.path).catch(() => {});
    }
    if (tempExtractDir) {
      await fsp.rm(tempExtractDir, { recursive: true, force: true }).catch(() => {});
    }
  }
};

// =========================================================================
// 8. CẤU HÌNH MÁY CHỦ ĐỘNG (LAN / VPS, IP/DOMAIN, BRANDING, SMTP, AGENT KEY)
// =========================================================================
export const getDynamicServerConfig = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const cfg = await getSystemConfig(true);
    const localIps: string[] = [];
    const nets = os.networkInterfaces();
    for (const iface of Object.values(nets)) {
      if (!iface) continue;
      for (const info of iface) {
        if (info.family === 'IPv4' && !info.internal) {
          localIps.push(info.address);
        }
      }
    }

    res.status(200).json({
      status: 'success',
      data: {
        deploymentMode: cfg.deploymentMode,
        publicUrl: cfg.publicUrl,
        protocol: cfg.protocol,
        serverHost: cfg.serverHost,
        webPort: cfg.webPort,
        apiPort: cfg.apiPort,
        companyName: cfg.companyName,
        appTitle: cfg.appTitle,
        qrLabelHeader: cfg.qrLabelHeader,
        companySubtitle: cfg.companySubtitle,
        agentSecretKey: cfg.agentSecretKey,
        mailHost: cfg.mailHost,
        mailPort: cfg.mailPort,
        mailUser: cfg.mailUser,
        hasMailPass: Boolean(cfg.mailPass),
        detectedLocalIps: Array.from(new Set(localIps)),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateDynamicServerConfig = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body || {};
    const updated = await saveSystemConfig({
      deploymentMode: body.deploymentMode,
      publicUrl: body.publicUrl,
      apiPort: body.apiPort,
      companyName: body.companyName,
      appTitle: body.appTitle,
      qrLabelHeader: body.qrLabelHeader,
      companySubtitle: body.companySubtitle,
      agentSecretKey: body.agentSecretKey,
      mailHost: body.mailHost,
      mailPort: body.mailPort !== undefined ? Number(body.mailPort) : undefined,
      mailUser: body.mailUser,
      mailPass: body.mailPass,
      clearMailPass: Boolean(body.clearMailPass),
    });

    res.status(200).json({
      status: 'success',
      message: 'Đã lưu cấu hình máy chủ thành công! Hiệu lực ngay cho Bộ cài Agent, Email và Giao diện.',
      data: {
        deploymentMode: updated.deploymentMode,
        publicUrl: updated.publicUrl,
        protocol: updated.protocol,
        serverHost: updated.serverHost,
        webPort: updated.webPort,
        apiPort: updated.apiPort,
        companyName: updated.companyName,
        appTitle: updated.appTitle,
        qrLabelHeader: updated.qrLabelHeader,
        companySubtitle: updated.companySubtitle,
        agentSecretKey: updated.agentSecretKey,
        mailHost: updated.mailHost,
        mailPort: updated.mailPort,
        mailUser: updated.mailUser,
        hasMailPass: Boolean(updated.mailPass),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const testDynamicEmailConfig = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const toEmail = String(req.body?.toEmail || req.user?.email || '').trim();
    if (!toEmail || !toEmail.includes('@')) {
      return next(new AppError('Vui lòng nhập địa chỉ Email nhận thử nghiệm hợp lệ!', 400));
    }
    await sendTestSystemEmail(toEmail);
    res.status(200).json({
      status: 'success',
      message: `Đã gửi email thử nghiệm thành công tới ${toEmail}!`,
    });
  } catch (error: any) {
    next(new AppError(`Gửi email thử nghiệm thất bại: ${error?.message || 'Lỗi SMTP'}`, 400));
  }
};
