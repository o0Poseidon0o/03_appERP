import * as bcrypt from "bcryptjs";
import prisma from "../config/prisma";

const CORE_ASSET_TYPES = [
  { code: "PC", name: "Máy tính bàn (PC)" },
  { code: "LAPTOP", name: "Máy tính xách tay (Laptop)" },
  { code: "SERVER", name: "Máy chủ (Server)" },
  { code: "PRINTER", name: "Máy in / Scan" },
  { code: "NETWORK", name: "Thiết bị mạng (Switch/Router/AP)" },
  { code: "OTHER", name: "Thiết bị IT khác" },
];

const CORE_PERMISSIONS = [
  // Người dùng
  { id: "USER_VIEW", name: "Xem danh sách nhân viên", module: "USER" },
  { id: "USER_CREATE", name: "Tạo nhân viên mới", module: "USER" },
  { id: "USER_UPDATE", name: "Cập nhật nhân viên", module: "USER" },
  { id: "USER_EDIT", name: "Chỉnh sửa nhân viên", module: "USER" },
  { id: "USER_DELETE", name: "Xóa nhân viên", module: "USER" },
  // Phòng ban & Nhà máy
  { id: "DEPT_VIEW", name: "Xem phòng ban", module: "DEPARTMENT" },
  { id: "DEPT_CREATE", name: "Tạo phòng ban", module: "DEPARTMENT" },
  { id: "DEPT_UPDATE", name: "Sửa phòng ban", module: "DEPARTMENT" },
  { id: "DEPT_DELETE", name: "Xóa phòng ban", module: "DEPARTMENT" },
  { id: "FACTORY_VIEW", name: "Xem nhà máy", module: "FACTORY" },
  { id: "FACTORY_CREATE", name: "Tạo nhà máy", module: "FACTORY" },
  { id: "FACTORY_UPDATE", name: "Sửa nhà máy", module: "FACTORY" },
  { id: "FACTORY_DELETE", name: "Xóa nhà máy", module: "FACTORY" },
  // Hệ thống & Phân quyền & Menu
  { id: "ROLE_VIEW", name: "Xem phân quyền", module: "SYSTEM" },
  { id: "ROLE_MANAGE", name: "Quản lý Role & Quyền", module: "SYSTEM" },
  { id: "MENU_VIEW", name: "Quản lý Menu", module: "SYSTEM" },
  // Thông báo / Bài viết
  { id: "POST_VIEW", name: "Xem thông báo", module: "POST" },
  { id: "POST_CREATE", name: "Tạo thông báo", module: "POST" },
  { id: "POST_EDIT", name: "Sửa thông báo", module: "POST" },
  { id: "POST_DELETE", name: "Xóa thông báo", module: "POST" },
  // Quy trình & Phiếu duyệt
  { id: "WORKFLOW_VIEW", name: "Xem quy trình", module: "WORKFLOW" },
  { id: "WORKFLOW_CREATE", name: "Tạo quy trình", module: "WORKFLOW" },
  { id: "WORKFLOW_UPDATE", name: "Sửa quy trình", module: "WORKFLOW" },
  { id: "WORKFLOW_DELETE", name: "Xóa quy trình", module: "WORKFLOW" },
  { id: "TICKET_CREATE", name: "Tạo phiếu đề xuất", module: "WORKFLOW" },
  // Quản lý Thiết bị IT (ITAM)
  { id: "ITAM_DASHBOARD", name: "Xem Dashboard IT", module: "ITAM" },
  { id: "ITAM_ASSET_VIEW", name: "Xem danh sách thiết bị IT", module: "ITAM" },
  { id: "ITAM_ASSET_CREATE", name: "Thêm thiết bị IT", module: "ITAM" },
  { id: "ITAM_ASSET_UPDATE", name: "Sửa thiết bị IT", module: "ITAM" },
  { id: "ITAM_ASSET_DELETE", name: "Xóa thiết bị IT", module: "ITAM" },
  { id: "ITAM_MAINTENANCE", name: "Quản lý bảo trì / sửa chữa", module: "ITAM" },
  { id: "ITAM_SOFTWARE", name: "Quản lý phần mềm & bản quyền", module: "ITAM" },
  { id: "ITAM_NETWORK", name: "Quét mạng LAN", module: "ITAM" },
  // Giám sát Camera & Đầu thu NVR
  { id: "CAMERA_VIEW", name: "Xem giám sát Camera & Báo cáo", module: "CAMERA" },
  { id: "CAMERA_MANAGE", name: "Quản lý Đầu thu NVR & Camera", module: "CAMERA" },
];

/**
 * Tự động khởi tạo dữ liệu tối thiểu cho máy chủ cài mới hoàn toàn (DB trống).
 * An toàn tuyệt đối với DB đã có dữ liệu: KHÔNG ghi đè tài khoản hay dữ liệu cũ.
 */
export async function runAutoSeedIfNeeded(): Promise<void> {
  try {
    // 1. Luôn đảm bảo các loại tài sản IT & quyền module mới (như CAMERA) tồn tại (upsert an toàn cho cả DB cũ & mới)
    for (const at of CORE_ASSET_TYPES) {
      await prisma.assetType.upsert({
        where: { code: at.code },
        update: {},
        create: at,
      });
    }

    const adminRoleExists = await prisma.role.findUnique({ where: { id: "ROLE-ADMIN" } });
    for (const corePerm of CORE_PERMISSIONS.filter((p) => p.module === "CAMERA" || p.module === "FACTORY")) {
      await prisma.permission.upsert({
        where: { id: corePerm.id },
        update: {},
        create: corePerm,
      });
      if (adminRoleExists) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: "ROLE-ADMIN", permissionId: corePerm.id } },
          update: {},
          create: { roleId: "ROLE-ADMIN", permissionId: corePerm.id },
        });
      }
    }

    // 2. Chỉ tạo tài khoản Admin & cấu trúc mẫu khi Database hoàn toàn trống (0 user)
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return;
    }

    console.log("🌱 [AutoSeed] Phát hiện Database trống -> Đang khởi tạo hệ thống mặc định...");

    const companyName = (process.env.COMPANY_NAME || "ERP").trim();
    const adminEmail = (process.env.ADMIN_EMAIL || "admin@erp.local").trim().toLowerCase();
    const adminPassword = (process.env.ADMIN_PASSWORD || "Admin@123").trim();

    // Nhà máy mặc định
    const defaultFactory = await prisma.factory.upsert({
      where: { name: "Trụ sở chính" },
      update: {},
      create: {
        name: "Trụ sở chính",
        address: companyName,
      },
    });

    // Phòng ban mặc định
    const deptIt = await prisma.department.upsert({
      where: { id: "DEPT-IT" },
      update: {},
      create: {
        id: "DEPT-IT",
        name: "Phòng IT",
        name_content: "Quản trị hệ thống & Hạ tầng CNTT",
        factoryId: defaultFactory.id,
      },
    });

    await prisma.department.upsert({
      where: { id: "DEPT-BOD" },
      update: {},
      create: {
        id: "DEPT-BOD",
        name: "Ban Giám Đốc",
        name_content: "Ban Lãnh Đạo",
        factoryId: defaultFactory.id,
      },
    });

    // Vai trò mặc định
    const roleAdmin = await prisma.role.upsert({
      where: { id: "ROLE-ADMIN" },
      update: {},
      create: {
        id: "ROLE-ADMIN",
        name: "Super Administrator",
        description: "Quản trị viên toàn hệ thống",
      },
    });

    await prisma.role.upsert({
      where: { id: "ROLE-USER" },
      update: {},
      create: {
        id: "ROLE-USER",
        name: "Nhân viên",
        description: "Người dùng thông thường",
      },
    });

    // Nạp đầy đủ quyền hạn & gán toàn bộ cho ROLE-ADMIN
    for (const perm of CORE_PERMISSIONS) {
      await prisma.permission.upsert({
        where: { id: perm.id },
        update: {},
        create: perm,
      });
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: roleAdmin.id, permissionId: perm.id },
        },
        update: {},
        create: { roleId: roleAdmin.id, permissionId: perm.id },
      });
    }

    // Menu thông báo mẫu nếu chưa có
    const menuCount = await prisma.menu.count();
    if (menuCount === 0) {
      await prisma.menu.create({
        data: {
          title: "Thông báo chung",
          slug: "thong-bao-chung",
          order: 1,
          isVisible: true,
        },
      });
    }

    // Tài khoản Super Admin khởi tạo
    const hashedPassword = await bcrypt.hash(adminPassword, 10);
    await prisma.user.create({
      data: {
        id: "ADMIN-01",
        email: adminEmail,
        password: hashedPassword,
        fullName: "Quản Trị Hệ Thống",
        departmentId: deptIt.id,
        roleId: roleAdmin.id,
        factoryId: defaultFactory.id,
        isActive: true,
      },
    });

    console.log("==============================================================");
    console.log(`✅ [AutoSeed] KHỞI TẠO THÀNH CÔNG HỆ THỐNG ${companyName} ERP!`);
    console.log(`   👉 Tài khoản Admin : ${adminEmail}`);
    console.log(`   👉 Mật khẩu        : ${adminPassword}`);
    console.log("   ⚠️  Hãy đổi mật khẩu ngay sau khi đăng nhập lần đầu!");
    console.log("==============================================================");
  } catch (err: any) {
    console.error("⚠️ [AutoSeed] Lỗi khi khởi tạo dữ liệu mặc định:", err?.message || err);
  }
}
