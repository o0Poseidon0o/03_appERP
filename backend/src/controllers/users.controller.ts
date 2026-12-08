import { NextFunction, Request, Response } from "express";
import prisma from "../config/prisma";
import { AppError } from '../utils/AppError';
import bcrypt from 'bcryptjs';

/**
 * @desc    Lấy danh sách tất cả nhân sự kèm Role, Phòng ban, Nhà máy và Quyền riêng lẻ
 * @route   GET /api/users
 */
export const getUsers = async (req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        roleId: true,
        departmentId: true,
        factoryId: true,
        
        role: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        factory: { select: { id: true, name: true } },
        
        userPermissions: {
          select: { permissionId: true }
        }
      },
      orderBy: { id: 'asc' }
    });
    
    res.status(200).json({
      status: "success",
      data: users
    });
  } catch (error) {
    res.status(500).json({ status: "error", message: "Lỗi máy chủ khi lấy danh sách nhân sự" });
  }
};

export const getAllAvailablePermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const permissions = await prisma.permission.findMany({
          orderBy: [
            { module: 'asc' },
            { name: 'asc' }
          ]
        });
        
        res.status(200).json({
          status: "success",
          data: permissions
        });
      } catch (error) {
        next(new AppError("Không thể tải danh mục quyền hạn", 500));
      }
};

/**
 * @desc    Tạo nhân viên mới (Admin tạo)
 * @route   POST /api/users
 */
export const createUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id, email, fullName, departmentId, roleId, factoryId, password } = req.body;

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return next(new AppError("Email này đã được sử dụng!", 400));

    const existingId = await prisma.user.findUnique({ where: { id } });
    if (existingId) return next(new AppError(`Mã nhân viên '${id}' đã tồn tại!`, 400));

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await prisma.user.create({
      data: {
        id,
        email,
        fullName,
        password: hashedPassword,
        departmentId,
        roleId,
        factoryId: factoryId || null,
        isActive: true,
        mustChangePassword: true,
      },
    });

    const { password: _, ...userData } = newUser;
    res.status(201).json({ status: "success", data: userData });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Cập nhật thông tin cơ bản của nhân viên (Bao gồm cả Email)
 * @route   PATCH /api/users/:id
 */
export const updateUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    // [UPDATE] Lấy thêm trường email từ body
    const { fullName, email, departmentId, roleId, factoryId, isActive, password } = req.body;

    const updateData: any = { 
        fullName, 
        departmentId, 
        roleId, 
        isActive,
        factoryId: factoryId || null 
    };

    // [LOGIC MỚI] Kiểm tra trùng Email nếu có thay đổi
    if (email) {
        // Tìm xem có ai đang dùng email này không
        const existingEmailUser = await prisma.user.findUnique({
            where: { email }
        });

        // Nếu tìm thấy user có email này NHƯNG ID lại khác với ID đang sửa 
        // => Tức là trùng với người khác
        if (existingEmailUser && existingEmailUser.id !== id) {
            return next(new AppError("Email này đã được sử dụng bởi nhân viên khác!", 400));
        }

        // Nếu hợp lệ thì thêm vào data để update
        updateData.email = email;
    }

    // Cập nhật mật khẩu nếu có
    if (password && password.trim().length >= 6) {
      updateData.password = await bcrypt.hash(password, 10);
      updateData.mustChangePassword = true;
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
    });

    const { password: _, ...result } = updatedUser;
    res.status(200).json({ status: "success", data: result });
  } catch (error) {
    // console.log(error); // Debug nếu cần
    next(new AppError("Không tìm thấy người dùng hoặc lỗi dữ liệu", 404));
  }
};

/**
 * @desc    Cập nhật quyền riêng lẻ (Ghi đè)
 * @route   PATCH /api/users/:id/permissions
 */
export const updateUserPermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params; 
      const { permissionIds } = req.body; 
  
      await prisma.$transaction([
        prisma.userPermission.deleteMany({
          where: { userId: id }
        }),
        ...(permissionIds && permissionIds.length > 0 
          ? [prisma.userPermission.createMany({
              data: permissionIds.map((pId: string) => ({
                userId: id,
                permissionId: pId
              }))
            })] 
          : [])
      ]);
  
      res.status(200).json({
        status: "success",
        message: "Cập nhật quyền đặc biệt thành công."
      });
    } catch (error) {
      next(new AppError("Lỗi hệ thống khi cập nhật quyền đặc biệt", 500));
    }
  };
  
  /**
   * @desc    Xóa nhân viên vĩnh viễn
   * @route   DELETE /api/users/:id
   */
  export const deleteUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      if (req.user?.id === id) {
        return next(
          new AppError(
            "Bạn không thể tự xóa chính tài khoản đang đăng nhập! Hãy đăng nhập bằng tài khoản Admin mới để xóa tài khoản mặc định.",
            400
          )
        );
      }

      const targetUser = await prisma.user.findUnique({ where: { id } });
      if (!targetUser) {
        return next(new AppError("Không tìm thấy nhân sự cần xóa.", 404));
      }

      // Cho phép xóa tài khoản mặc định ADMIN-01 (hoặc Admin khác) NẾU đã có ít nhất 1 tài khoản Super Administrator khác đang hoạt động
      if (id === "ADMIN-01" || targetUser.roleId === "ROLE-ADMIN") {
        const otherActiveAdmins = await prisma.user.count({
          where: {
            roleId: "ROLE-ADMIN",
            isActive: true,
            id: { not: id },
          },
        });

        if (otherActiveAdmins === 0) {
          return next(
            new AppError(
              "Không thể xóa tài khoản Quản trị viên (Admin) cuối cùng! Hãy tạo ít nhất 1 tài khoản Super Administrator khác đang hoạt động trước khi xóa.",
              403
            )
          );
        }
      }

      await prisma.user.delete({ where: { id } });
      
      res.status(200).json({
        status: "success",
        message: "Đã xóa nhân sự vĩnh viễn khỏi hệ thống."
      });
    } catch (error: any) {
      if (error.code === "P2003") {
        return next(new AppError("Không thể xóa vì nhân sự này đã có dữ liệu ràng buộc. Hãy sử dụng chức năng 'Khóa tài khoản'.", 400));
      }
      next(error);
    }
  };

  /**
 * @desc    Cập nhật thông tin cá nhân (Cho phép mọi user tự đổi tên)
 * @route   PATCH /api/users/profile/me
 */
export const updateMyProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.id; // Lấy ID an toàn từ Token
    const { fullName } = req.body;

    if (!userId) return next(new AppError("Vui lòng đăng nhập", 401));

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { fullName }
    });

    res.status(200).json({ status: "success", data: updatedUser });
  } catch (error) {
    next(new AppError("Lỗi hệ thống khi cập nhật profile", 500));
  }
};

const makeDeptCodeFromName = (name: string, existingLowerIds: Set<string>): string => {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "DEPT";

  let candidate = base;
  let seq = 2;
  while (existingLowerIds.has(candidate.toLowerCase())) {
    candidate = `${base}-${seq}`;
    seq++;
  }
  return candidate;
};

const parseExcelActive = (val: unknown): boolean => {
  if (val === undefined || val === null || val === "") return true;
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const s = String(val).trim().toLowerCase();
  if (
    ["0", "false", "no", "n", "khong", "không", "khoa", "khóa", "tam khoa", "tạm khóa", "locked", "inactive", "off"].includes(s)
  ) {
    return false;
  }
  return true;
};

/**
 * @desc    Nhập danh sách nhân viên hàng loạt từ Excel
 * @route   POST /api/users/import
 */
export const importUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const updateExisting = Boolean(req.body?.updateExisting);
    const autoCreateOrg = req.body?.autoCreateOrg !== false;
    const autoGenerateEmail = req.body?.autoGenerateEmail !== false;
    const rawDefaultPwd = String(req.body?.defaultPassword || "123456").trim();
    const defaultPassword = rawDefaultPwd.length >= 6 ? rawDefaultPwd : "123456";

    if (rows.length === 0) {
      return next(new AppError("Danh sách nhân viên nhập trống. Vui lòng kiểm tra file Excel.", 400));
    }
    if (rows.length > 2000) {
      return next(new AppError("Mỗi lần nhập tối đa 2.000 nhân sự. Vui lòng chia nhỏ file Excel.", 400));
    }

    const callerIsAdmin = req.user?.roleId === "ROLE-ADMIN";
    const callerId = req.user?.id || "";

    const [existingUsers, existingDepts, existingFactories, existingRoles] = await Promise.all([
      prisma.user.findMany({ select: { id: true, email: true, roleId: true } }),
      prisma.department.findMany({ select: { id: true, name: true, factoryId: true } }),
      prisma.factory.findMany({ select: { id: true, name: true } }),
      prisma.role.findMany({ select: { id: true, name: true } }),
    ]);

    const userById = new Map<string, { id: string; email: string; roleId: string }>();
    const emailOwnerMap = new Map<string, string>();
    for (const u of existingUsers) {
      userById.set(u.id, u);
      emailOwnerMap.set(u.email.trim().toLowerCase(), u.id);
    }

    const deptByLowerId = new Map<string, { id: string; name: string; factoryId: string | null }>();
    const deptByLowerName = new Map<string, { id: string; name: string; factoryId: string | null }>();
    const existingDeptLowerIds = new Set<string>();
    for (const d of existingDepts) {
      deptByLowerId.set(d.id.trim().toLowerCase(), d);
      deptByLowerName.set(d.name.trim().toLowerCase(), d);
      existingDeptLowerIds.add(d.id.trim().toLowerCase());
    }

    const factoryById = new Map<string, string>();
    const factoryByLowerName = new Map<string, string>();
    for (const f of existingFactories) {
      factoryById.set(f.id, f.id);
      factoryByLowerName.set(f.name.trim().toLowerCase(), f.id);
    }

    const roleByLowerId = new Map<string, string>();
    const roleByLowerName = new Map<string, string>();
    for (const r of existingRoles) {
      roleByLowerId.set(r.id.trim().toLowerCase(), r.id);
      roleByLowerName.set(r.name.trim().toLowerCase(), r.id);
    }
    const fallbackRoleId =
      roleByLowerId.get("role-user") ||
      existingRoles.find((r) => r.id !== "ROLE-ADMIN")?.id ||
      existingRoles[0]?.id;

    if (!fallbackRoleId) {
      return next(new AppError("Hệ thống chưa có Vai trò (Role) nào để gán cho nhân viên.", 400));
    }

    // Hash mật khẩu mặc định 1 lần duy nhất để nhập hàng trăm nhân viên siêu nhanh
    const defaultHashedPassword = await bcrypt.hash(defaultPassword, 10);

    let created = 0;
    let updated = 0;
    let skipped = 0;
    let departmentsCreated = 0;
    let factoriesCreated = 0;
    const errors: Array<{ row: number; id: string; reason: string }> = [];

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i] || {};
      const rowNum = Number(raw.rowNumber) || i + 2;
      const id = String(raw.id || "").trim();
      const fullName = String(raw.fullName || "").trim();
      let email = String(raw.email || "").trim().toLowerCase();
      const rowPwd = String(raw.password || "").trim();
      const rawDept = String(raw.department || raw.departmentId || "").trim();
      const rawFactory = String(raw.factory || raw.factoryId || "").trim();
      const rawRole = String(raw.role || raw.roleId || "").trim();
      const isActive = parseExcelActive(raw.isActive);

      if (!id || !fullName) {
        errors.push({ row: rowNum, id: id || "(trống)", reason: "Thiếu Mã NV hoặc Họ và tên" });
        continue;
      }

      if (!email) {
        if (autoGenerateEmail) {
          const cleanSlug = id.toLowerCase().replace(/[^a-z0-9._-]/g, "");
          email = `${cleanSlug || `user${rowNum}`}@erp.local`;
        } else {
          errors.push({ row: rowNum, id, reason: "Thiếu địa chỉ Email" });
          continue;
        }
      }
      if (!emailRegex.test(email)) {
        errors.push({ row: rowNum, id, reason: `Email không hợp lệ: "${email}"` });
        continue;
      }

      const existing = userById.get(id);
      if (existing && !updateExisting) {
        skipped++;
        continue;
      }

      const emailOwner = emailOwnerMap.get(email);
      if (emailOwner && emailOwner !== id) {
        errors.push({
          row: rowNum,
          id,
          reason: `Email "${email}" đã thuộc về nhân viên "${emailOwner}"`,
        });
        continue;
      }

      // 1. Giải quyết Nhà máy / Chi nhánh
      let resolvedFactoryId: string | null = null;
      if (rawFactory) {
        if (factoryById.has(rawFactory)) {
          resolvedFactoryId = rawFactory;
        } else if (factoryByLowerName.has(rawFactory.toLowerCase())) {
          resolvedFactoryId = factoryByLowerName.get(rawFactory.toLowerCase())!;
        } else if (autoCreateOrg) {
          try {
            const newFact = await prisma.factory.create({ data: { name: rawFactory } });
            factoryById.set(newFact.id, newFact.id);
            factoryByLowerName.set(rawFactory.toLowerCase(), newFact.id);
            resolvedFactoryId = newFact.id;
            factoriesCreated++;
          } catch (e: any) {
            errors.push({
              row: rowNum,
              id,
              reason: `Không thể tạo tự động Nhà máy "${rawFactory}": ${e?.message || "Lỗi DB"}`,
            });
            continue;
          }
        } else {
          errors.push({ row: rowNum, id, reason: `Không tìm thấy Nhà máy / Chi nhánh "${rawFactory}"` });
          continue;
        }
      }

      // 2. Giải quyết Phòng ban (bắt buộc)
      if (!rawDept) {
        errors.push({ row: rowNum, id, reason: "Thiếu thông tin Phòng ban" });
        continue;
      }
      let resolvedDept =
        deptByLowerId.get(rawDept.toLowerCase()) || deptByLowerName.get(rawDept.toLowerCase());

      if (!resolvedDept) {
        if (autoCreateOrg) {
          try {
            const newDeptId = makeDeptCodeFromName(rawDept, existingDeptLowerIds);
            const createdDept = await prisma.department.create({
              data: {
                id: newDeptId,
                name: rawDept,
                name_content: rawDept,
                factoryId: resolvedFactoryId,
              },
              select: { id: true, name: true, factoryId: true },
            });
            deptByLowerId.set(createdDept.id.toLowerCase(), createdDept);
            deptByLowerName.set(createdDept.name.toLowerCase(), createdDept);
            existingDeptLowerIds.add(createdDept.id.toLowerCase());
            resolvedDept = createdDept;
            departmentsCreated++;
          } catch (e: any) {
            errors.push({
              row: rowNum,
              id,
              reason: `Không thể tạo tự động Phòng ban "${rawDept}": ${e?.message || "Lỗi DB"}`,
            });
            continue;
          }
        } else {
          errors.push({ row: rowNum, id, reason: `Không tìm thấy Phòng ban "${rawDept}"` });
          continue;
        }
      }

      // Nếu dòng Excel không ghi Nhà máy nhưng Phòng ban đã gắn Nhà máy -> kế thừa tự động
      if (!resolvedFactoryId && resolvedDept.factoryId) {
        resolvedFactoryId = resolvedDept.factoryId;
      }

      // 3. Giải quyết Vai trò (Role)
      let resolvedRoleId = fallbackRoleId;
      if (rawRole) {
        const matchedRole =
          roleByLowerId.get(rawRole.toLowerCase()) || roleByLowerName.get(rawRole.toLowerCase());
        if (!matchedRole) {
          errors.push({ row: rowNum, id, reason: `Không tìm thấy Vai trò "${rawRole}"` });
          continue;
        }
        resolvedRoleId = matchedRole;
      }
      if (resolvedRoleId === "ROLE-ADMIN" && !callerIsAdmin) {
        errors.push({
          row: rowNum,
          id,
          reason: "Chỉ Super Administrator mới được gán vai trò ROLE-ADMIN",
        });
        continue;
      }

      try {
        if (existing) {
          const isProtectedSelfOrRoot = id === "ADMIN-01" || id === callerId;
          const updatePayload: any = {
            fullName,
            email,
            departmentId: resolvedDept.id,
            factoryId: resolvedFactoryId,
          };
          if (!isProtectedSelfOrRoot) {
            updatePayload.roleId = resolvedRoleId;
            updatePayload.isActive = isActive;
          }
          if (rowPwd && rowPwd.length >= 6) {
            updatePayload.password = await bcrypt.hash(rowPwd, 10);
            updatePayload.mustChangePassword = true;
          }

          await prisma.user.update({ where: { id }, data: updatePayload });

          if (existing.email.toLowerCase() !== email) {
            emailOwnerMap.delete(existing.email.toLowerCase());
          }
          emailOwnerMap.set(email, id);
          userById.set(id, { id, email, roleId: updatePayload.roleId || existing.roleId });
          updated++;
        } else {
          const passwordHash =
            rowPwd && rowPwd.length >= 6 ? await bcrypt.hash(rowPwd, 10) : defaultHashedPassword;

          await prisma.user.create({
            data: {
              id,
              email,
              fullName,
              password: passwordHash,
              departmentId: resolvedDept.id,
              factoryId: resolvedFactoryId,
              roleId: resolvedRoleId,
              isActive,
              mustChangePassword: true,
            },
          });

          userById.set(id, { id, email, roleId: resolvedRoleId });
          emailOwnerMap.set(email, id);
          created++;
        }
      } catch (e: any) {
        errors.push({
          row: rowNum,
          id,
          reason: e?.message || "Lỗi lưu dữ liệu vào cơ sở dữ liệu",
        });
      }
    }

    res.status(200).json({
      status: "success",
      data: {
        total: rows.length,
        created,
        updated,
        skipped,
        departmentsCreated,
        factoriesCreated,
        errors,
      },
    });
  } catch (error) {
    next(error);
  }
};