import { Request, Response, NextFunction } from 'express';
import prisma from '../config/prisma';
import { AppError } from '../utils/AppError';

// 1. Lấy danh sách nhà máy
export const getAllFactories = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const factories = await prisma.factory.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { 
          select: { 
            warehouses: true, 
            departments: true,
            users: true,
            assets: true
          } 
        }
      }
    });
    res.status(200).json({ status: 'success', data: factories });
  } catch (error) { 
    next(error); 
  }
};

// 2. Lấy chi tiết
export const getFactoryById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const factory = await prisma.factory.findUnique({
      where: { id },
      include: {
        warehouses: true,
        departments: true,
        // [NEW] Nếu muốn xem danh sách nhân viên cụ thể thì thêm users: true
        // Ở đây ta chỉ lấy count để nhẹ
        _count: { select: { users: true } } 
      }
    });

    if (!factory) return next(new AppError('Không tìm thấy nhà máy này', 404));
    res.status(200).json({ status: 'success', data: factory });
  } catch (error) {
    next(error);
  }
};

// 3. Tạo mới
export const createFactory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const name = String(req.body?.name || '').trim();
    const address = req.body?.address ? String(req.body.address).trim() : null;
    if (!name) return next(new AppError('Vui lòng nhập tên nhà máy / chi nhánh', 400));

    const factory = await prisma.factory.create({
      data: { name, address }
    });
    res.status(201).json({ status: 'success', data: factory });
  } catch (error: any) {
    if (error.code === 'P2002') return next(new AppError('Tên nhà máy / chi nhánh đã tồn tại', 400));
    next(error);
  }
};

// 4. Cập nhật
export const updateFactory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const name = String(req.body?.name || '').trim();
    const address = req.body?.address !== undefined ? (String(req.body.address || '').trim() || null) : undefined;
    if (!name) return next(new AppError('Vui lòng nhập tên nhà máy / chi nhánh', 400));

    const factory = await prisma.factory.update({
      where: { id },
      data: { name, ...(address !== undefined ? { address } : {}) }
    });
    res.status(200).json({ status: 'success', data: factory });
  } catch (error: any) {
    if (error.code === 'P2002') return next(new AppError('Tên nhà máy / chi nhánh đã tồn tại', 400));
    if (error.code === 'P2025') return next(new AppError('Nhà máy / chi nhánh không tồn tại', 404));
    next(error);
  }
};

// 5. Xóa
export const deleteFactory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const factory = await prisma.factory.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            warehouses: true,
            departments: true,
            users: true,
            assets: true,
            transactions: true
          }
        }
      }
    });

    if (!factory) return next(new AppError('Nhà máy / chi nhánh không tồn tại', 404));

    const { warehouses, departments, users, assets, transactions } = factory._count;
    if (warehouses > 0 || departments > 0 || users > 0 || assets > 0 || transactions > 0) {
      const parts: string[] = [];
      if (departments > 0) parts.push(`${departments} phòng ban`);
      if (users > 0) parts.push(`${users} nhân sự`);
      if (assets > 0) parts.push(`${assets} tài sản IT`);
      if (warehouses > 0) parts.push(`${warehouses} kho`);
      if (transactions > 0) parts.push(`${transactions} phiếu kho`);
      return next(new AppError(
        `Không thể xóa! Đang có ${parts.join(', ')} thuộc nhà máy / chi nhánh này.`,
        400
      ));
    }

    await prisma.factory.delete({ where: { id } });
    res.status(200).json({ status: 'success', message: 'Đã xóa nhà máy / chi nhánh thành công' });
  } catch (error: any) {
    if (error.code === 'P2003') {
      return next(new AppError('Không thể xóa nhà máy / chi nhánh vì đang có dữ liệu liên kết.', 400));
    }
    next(error);
  }
};