import { Request, Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AppError } from '../utils/AppError';

// 1. Lấy danh sách phòng ban (KÈM SỐ LƯỢNG NHÂN SỰ & THÔNG TIN NHÀ MÁY)
export const getAllDepartments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const departments = await prisma.department.findMany({
      orderBy: { id: 'asc' },
      include: {
        factory: { // Hiển thị xem phòng ban này thuộc nhà máy nào (Vĩnh Lộc, HCM...)
          select: { name: true, address: true }
        },
        _count: {
          select: { users: true } 
        }
      }
    });

    res.status(200).json({
      status: 'success',
      results: departments.length,
      data: departments
    });
  } catch (error) {
    next(error);
  }
};

// 2. Tạo phòng ban mới (Hỗ trợ nạp factoryId nếu cần)
export const createDepartment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id, name, name_content, factoryId } = req.body;

    const existDept = await prisma.department.findUnique({ where: { id } });
    if (existDept) return next(new AppError('Mã ID đã tồn tại!', 400));

    // Kiểm tra factoryId nếu người dùng có truyền lên
    if (factoryId) {
      const existFactory = await prisma.factory.findUnique({ where: { id: factoryId } });
      if (!existFactory) return next(new AppError('Nhà máy (factoryId) không tồn tại!', 400));
    }

    const newDept = await prisma.department.create({
      data: { 
        id, 
        name, 
        name_content: name_content || name,
        factoryId // Gán phòng ban vào nhà máy vật lý
      }
    });
    res.status(201).json({ status: 'success', data: newDept });
  } catch (error) { next(error); }
};

// 3. Cập nhật phòng ban (Cho phép đổi nhà máy hoặc tên)
export const updateDepartment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { name, name_content, factoryId } = req.body;

    const updatedDept = await prisma.department.update({
      where: { id },
      data: { 
        name, 
        name_content,
        factoryId // Ví dụ: Chuyển phòng Kế Toán từ nhà máy A sang nhà máy B
      }
    });
    res.status(200).json({ status: 'success', data: updatedDept });
  } catch (error) { 
    next(new AppError('Lỗi cập nhật hoặc ID không tồn tại', 404)); 
  }
};

// 4. Xóa phòng ban (Giữ nguyên logic an toàn của bạn)
export const deleteDepartment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const dept = await prisma.department.findUnique({
      where: { id },
      include: {
        _count: {
          select: { users: true, assets: true }
        }
      }
    });

    if (!dept) return next(new AppError('Không tìm thấy phòng ban', 404));

    if (dept._count.users > 0 || dept._count.assets > 0) {
      const parts: string[] = [];
      if (dept._count.users > 0) parts.push(`${dept._count.users} nhân viên`);
      if (dept._count.assets > 0) parts.push(`${dept._count.assets} tài sản IT`);
      return next(new AppError(`Không thể xóa! Đang có ${parts.join(' và ')} thuộc phòng ban này.`, 400));
    }

    await prisma.department.delete({ where: { id } });

    res.status(200).json({
      status: 'success',
      message: 'Đã xóa phòng ban thành công'
    });
  } catch (error: any) {
    if (error.code === 'P2003') {
      return next(new AppError('Không thể xóa phòng ban vì đang có dữ liệu (thông báo/tài sản) liên quan.', 400));
    }
    next(error);
  }
};

// 5. Nhập hàng loạt phòng ban từ Excel (tự khớp hoặc tự tạo Nhà máy/Chi nhánh nếu bật)
export const importDepartments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const updateExisting = Boolean(req.body?.updateExisting);
    const autoCreateFactory = req.body?.autoCreateFactory !== false;

    if (rows.length === 0) {
      return next(new AppError('Danh sách dữ liệu nhập trống. Vui lòng kiểm tra file Excel.', 400));
    }
    if (rows.length > 2000) {
      return next(new AppError('Mỗi lần nhập tối đa 2.000 dòng. Vui lòng chia nhỏ file Excel.', 400));
    }

    const [existingDepts, existingFactories] = await Promise.all([
      prisma.department.findMany(),
      prisma.factory.findMany(),
    ]);

    const deptByLowerId = new Map<string, { id: string }>();
    for (const d of existingDepts) {
      deptByLowerId.set(d.id.trim().toLowerCase(), { id: d.id });
    }

    const factoryById = new Map<string, string>();
    const factoryByLowerName = new Map<string, string>();
    for (const f of existingFactories) {
      factoryById.set(f.id, f.id);
      factoryByLowerName.set(f.name.trim().toLowerCase(), f.id);
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;
    let factoriesCreated = 0;
    const errors: Array<{ row: number; id: string; reason: string }> = [];

    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i] || {};
      const rowNum = Number(raw.rowNumber) || i + 2;
      const id = String(raw.id || '').trim().toUpperCase();
      const name = String(raw.name || '').trim();
      const nameContent = String(raw.name_content || '').trim();
      const rawFactoryId = String(raw.factoryId || '').trim();
      const rawFactoryName = String(raw.factoryName || raw.factory || '').trim();

      if (!id || !name) {
        errors.push({
          row: rowNum,
          id: id || '(trống)',
          reason: 'Thiếu Mã phòng ban hoặc Tên phòng ban',
        });
        continue;
      }

      let resolvedFactoryId: string | null | undefined = undefined;
      if (rawFactoryId && factoryById.has(rawFactoryId)) {
        resolvedFactoryId = rawFactoryId;
      } else if (rawFactoryName) {
        const key = rawFactoryName.toLowerCase();
        if (factoryByLowerName.has(key)) {
          resolvedFactoryId = factoryByLowerName.get(key)!;
        } else if (autoCreateFactory) {
          try {
            const newFact = await prisma.factory.create({
              data: { name: rawFactoryName },
            });
            factoryById.set(newFact.id, newFact.id);
            factoryByLowerName.set(key, newFact.id);
            resolvedFactoryId = newFact.id;
            factoriesCreated++;
          } catch (e: any) {
            errors.push({
              row: rowNum,
              id,
              reason: `Không thể tạo tự động nhà máy "${rawFactoryName}": ${e?.message || 'Lỗi DB'}`,
            });
            continue;
          }
        } else {
          errors.push({
            row: rowNum,
            id,
            reason: `Không tìm thấy Nhà máy / Chi nhánh "${rawFactoryName}"`,
          });
          continue;
        }
      }

      const existing = deptByLowerId.get(id.toLowerCase());
      try {
        if (existing) {
          if (!updateExisting) {
            skipped++;
            continue;
          }
          await prisma.department.update({
            where: { id: existing.id },
            data: {
              name,
              ...(nameContent ? { name_content: nameContent } : {}),
              ...(resolvedFactoryId !== undefined ? { factoryId: resolvedFactoryId } : {}),
            },
          });
          updated++;
        } else {
          await prisma.department.create({
            data: {
              id,
              name,
              name_content: nameContent || name,
              factoryId: resolvedFactoryId ?? null,
            },
          });
          deptByLowerId.set(id.toLowerCase(), { id });
          created++;
        }
      } catch (e: any) {
        errors.push({
          row: rowNum,
          id,
          reason: e?.message || 'Lỗi lưu dữ liệu vào cơ sở dữ liệu',
        });
      }
    }

    res.status(200).json({
      status: 'success',
      data: {
        total: rows.length,
        created,
        updated,
        skipped,
        factoriesCreated,
        errors,
      },
    });
  } catch (error) {
    next(error);
  }
};