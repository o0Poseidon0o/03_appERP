# Hướng dẫn Cài đặt Nhanh trên Máy chủ Ubuntu Mới (1-Click Deploy)

Tài liệu này dành cho người triển khai **không cần biết lập trình**. Chỉ cần 1 máy chủ **Ubuntu Server 20.04 / 22.04 / 24.04 trắng** có kết nối Internet.

---

## Bước 1: Tải mã nguồn từ GitHub về máy chủ Ubuntu

Mở Terminal (hoặc SSH vào máy chủ Ubuntu) và chạy:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone <LINK_REPO_GITHUB_CUA_BAN>
cd 03_appERP
```

---

## Bước 2: Chạy cài đặt tự động 1-Click

Chạy duy nhất 1 dòng lệnh sau:

```bash
sudo bash setup.sh
```

Trình cài đặt sẽ tự động cài **Docker**, **PostgreSQL 15** (chạy riêng trong Docker, không xung đột nếu máy đã có sẵn PostgreSQL), **Backend**, **Frontend** và hỏi đúng vài thông tin cơ bản:

1. **Tên công ty viết tắt** (VD: `ABC` -> Giao diện Web, Tiêu đề và Tem in QR tự động đổi thành `ABC ERP` / `ABC IT ASSET`).
2. **Địa chỉ IP máy chủ** (Script tự dò IP LAN hiện tại -> chỉ cần bấm **Enter**).
3. **Cổng Web** (mặc định `90` -> bấm **Enter**).
4. **Chế độ Database**: Chọn `[1]` (Tự động chạy PostgreSQL 15 trong Docker — **Khuyên dùng**).
   - *Lưu ý*: Nếu muốn dùng lại PostgreSQL cài sẵn trên máy chủ cũ (như máy chủ `192.168.20.17`), chọn `[2]` và nhập thông tin kết nối Postgres hiện có.
5. **Tài khoản Admin khởi tạo lần đầu** (mặc định `admin@erp.local` / `Admin@123`).

Đợi 2–4 phút để hệ thống hoàn tất. Màn hình sẽ hiển thị link truy cập `http://<IP_MAY_CHU>:90`.

---

## Bước 3: Cài Agent lên các máy tính nhân viên (Không cần sửa code!)

1. Mở trình duyệt truy cập `http://<IP_MAY_CHU>:90` và đăng nhập bằng tài khoản Admin vừa tạo.
2. Vào mục **Máy tính & Server** -> Bấm nút **Bộ cài Agent**.
3. Tải bộ cài cho **Windows 7/8/10/11** hoặc **Ubuntu** rồi chạy trên máy con.
   - Hệ thống **đã tự động nhúng sẵn IP máy chủ mới và mã bảo mật** vào file tải về — không cần mở file sửa tay bất kỳ dòng nào!

---

## Các lệnh vận hành thường dùng

| Mục đích | Lệnh chạy trong thư mục `03_appERP` |
| :--- | :--- |
| Cập nhật bản mới nhất từ GitHub | `git pull && sudo bash deploy_ubuntu.sh` |
| Sao lưu toàn bộ Database ra file `.sql` | `sudo bash backup_db.sh` |
| Khôi phục Database từ file backup | `sudo bash restore_db.sh backups/<ten_file>.sql` |
| Xem trạng thái các dịch vụ | `docker ps` |
| Xem nhật ký lỗi Backend (nếu cần) | `docker logs -f erp_backend` |
| Đổi tên công ty / IP / SMTP | Sửa file `.env`, sau đó chạy `sudo bash deploy_ubuntu.sh` |
