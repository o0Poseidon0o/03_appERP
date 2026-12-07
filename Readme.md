# Hệ thống Quản trị Doanh nghiệp, Tài sản IT & Giám sát Camera (ERP + ITAM + NVR)

Hệ thống hỗ trợ đa ngôn ngữ (**Tiếng Việt / English / 日本語**), chế độ Sáng/Tối mượt mà, quản lý nhân sự, phân quyền RBAC, cổng tin tức nội bộ, kiểm kê phần cứng S.M.A.R.T / phần mềm bản quyền tự động (ITAM), **giám sát Camera & đầu thu NVR Dahua (xuất báo cáo Hải Quan 31 ngày)**, và **quản trị máy chủ Ubuntu / sao lưu & khôi phục DB trên giao diện Web** — sẵn sàng cho cả **mạng LAN nội bộ** lẫn **VPS thuê ngoài (HTTPS/Domain)**.

## Cấu trúc thư mục dự án

```text
03_appERP/
├── setup.sh                                # Cài đặt 1-Click tự động cho Ubuntu (chế độ LAN & VPS)
├── HUONG_DAN_CAI_DAT_MAY_CHU_MOI.md        # Cẩm nang cài đặt, VPS/HTTPS, Camera & vận hành A-Z (Markdown)
├── HUONG_DAN_TRIEN_KHAI_ERP_PROXMOX_NAS.docx # Bản Word có hình ảnh minh họa + 3 giải pháp Proxmox & NAS cho người mới
├── docker-compose.yml               # Đúng 3 container: PostgreSQL 15 + Backend (gộp Camera) + Frontend
├── .env.example                     # File mẫu biến môi trường
├── backend/                         # API Node.js/Prisma + Python Camera Dahua (backend/camera/)
├── fontend/                         # Giao diện Web (React, Vite, Ant Design, Tailwind v4)
├── agents/                          # Bộ cài Agent 1-Click (hỗ trợ nhập/đổi IP & VPS khi cài)
│   ├── windows/                     # Win 10/11 (PowerShell), Win 7/8 (VBScript), hỗ trợ agent.conf
│   └── ubuntu/                      # Bash/Python Agent & Cronjob tự động cho Ubuntu/Debian
└── scripts/                         # Script vận hành & bảo trì máy chủ Ubuntu
    ├── deploy.sh                    # Cập nhật code, build lại Docker & tự đảm bảo lịch dọn rác
    ├── backup_db.sh                 # Sao lưu Database ra thư mục backups/
    ├── restore_db.sh                # Khôi phục Database từ file .sql / .sql.gz
    └── cleanup_disk.sh              # Dọn rác Docker & Ubuntu an toàn + lịch tự chạy Chủ nhật 03:00
```

## Cài đặt nhanh trên máy chủ Ubuntu mới (1-Click)

```bash
git clone https://github.com/o0Poseidon0o/03_appERP.git
cd 03_appERP
sudo bash setup.sh
```

Xem hướng dẫn đầy đủ từ A đến Z (cài mới, VPS + HTTPS miễn phí, cấu hình IP/Email trên Web, Agent 1-Click, Camera Dahua, Sao lưu/Di chuyển máy chủ) tại [`HUONG_DAN_CAI_DAT_MAY_CHU_MOI.md`](HUONG_DAN_CAI_DAT_MAY_CHU_MOI.md).

## Các lệnh vận hành thường dùng

| Công việc | Lệnh thực hiện |
| :--- | :--- |
| Cập nhật phiên bản mới từ GitHub | `git pull && sudo bash scripts/deploy.sh` |
| Dọn rác Docker & cài lịch Chủ nhật 03:00 | `sudo bash scripts/cleanup_disk.sh` |
| Sao lưu Database (CLI) | `sudo bash scripts/backup_db.sh` |
| Khôi phục Database (`.sql` / `.sql.gz`) | `sudo bash scripts/restore_db.sh backups/<ten_file>.sql` |
| Cấu hình / đổi Gmail SMTP (CLI) | `sudo bash setup.sh --email` *(hoặc chỉnh ngay trên Web SuperAdmin)* |
| Cấu hình lại toàn bộ `.env` | `sudo bash setup.sh --reconfig` |
