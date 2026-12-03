# Hệ thống Quản trị Doanh nghiệp & Tài sản IT (ERP + ITAM)

Hệ thống hỗ trợ đa ngôn ngữ (**Tiếng Việt / English / 日本語**), chế độ Sáng/Tối, quản lý nhân sự, phân quyền RBAC, cổng tin tức nội bộ và giám sát phần cứng S.M.A.R.T / phần mềm bản quyền tự động (ITAM) qua Docker 1-Click.

## Cấu trúc thư mục dự án

```text
03_appERP/
├── setup.sh                         # Cài đặt 1-Click tự động cho máy chủ Ubuntu mới
├── HUONG_DAN_CAI_DAT_MAY_CHU_MOI.md # Cẩm nang cài đặt & vận hành chi tiết từ A-Z
├── docker-compose.yml               # Khởi chạy đúng 3 container: PostgreSQL 15 + Backend (gộp Camera) + Frontend
├── .env.example                     # File mẫu biến môi trường
├── backend/                         # Mã nguồn API (Node.js/Prisma + Python Camera Dahua trong backend/camera/)
├── fontend/                         # Mã nguồn Web UI (React, Vite, Ant Design, Tailwind v4)
├── agents/                          # Bộ cài Agent quét phần cứng/phần mềm (nguồn duy nhất)
│   ├── windows/                     # PowerShell (Win 10/11), VBScript (Win 7/8), file .bat hỗ trợ
│   └── ubuntu/                      # Bash Agent & bộ cài tự động cho Ubuntu/Linux
└── scripts/                         # Script vận hành & bảo trì máy chủ Ubuntu
    ├── deploy.sh                    # Cập nhật code & build lại Docker + tự dọn rác image
    ├── backup_db.sh                 # Sao lưu Database ra thư mục backups/
    ├── restore_db.sh                # Khôi phục Database từ file .sql / .sql.gz
    └── cleanup_disk.sh              # Dọn rác Docker & Ubuntu an toàn + lịch tự chạy Chủ nhật 03:00
```

## Cài đặt nhanh trên máy chủ Ubuntu mới (1-Click)

```bash
git clone <link-github-cua-ban> 03_appERP
cd 03_appERP
sudo bash setup.sh
```

Xem hướng dẫn đầy đủ tại [`HUONG_DAN_CAI_DAT_MAY_CHU_MOI.md`](HUONG_DAN_CAI_DAT_MAY_CHU_MOI.md).

## Các lệnh vận hành thường dùng

| Công việc | Lệnh thực hiện |
| :--- | :--- |
| Cập nhật phiên bản mới | `git pull && sudo bash scripts/deploy.sh` |
| Cấu hình / đổi Gmail SMTP | `sudo bash setup.sh --email` |
| Cấu hình lại toàn bộ `.env` | `sudo bash setup.sh --reconfig` |
| Sao lưu Database | `sudo bash scripts/backup_db.sh` |
| Khôi phục Database | `sudo bash scripts/restore_db.sh backups/<ten_file>.sql` |
| Dọn rác Docker & cài lịch Chủ nhật 03:00 | `sudo bash scripts/cleanup_disk.sh` |
