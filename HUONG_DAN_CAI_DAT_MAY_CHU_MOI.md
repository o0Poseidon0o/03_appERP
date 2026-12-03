# 📘 CẨM NANG CÀI ĐẶT & VẬN HÀNH HỆ THỐNG ERP + ITAM (TỪ A ĐẾN Z)

Tài liệu tra cứu nhanh dành cho quản trị viên (không cần biết lập trình). Dùng khi cần triển khai sang **máy chủ Ubuntu mới**, cấu hình ban đầu, cài Agent cho máy con hoặc bảo trì/sao lưu dữ liệu.

---

## PHẦN 1: CÀI ĐẶT LÊN MÁY CHỦ UBUNTU TRẮNG (CHỈ 2 BƯỚC)

### Yêu cầu máy chủ mới
- Hệ điều hành: **Ubuntu Server 20.04 / 22.04 / 24.04** (hoặc Debian 11/12) mới cài trắng.
- Có kết nối Internet (để tự tải Docker và build lần đầu) và đặt **IP LAN tĩnh** (VD: `192.168.1.50`).
- **Không cần** tự cài trước Docker, Node.js, Nginx hay PostgreSQL (script sẽ tự làm hết).

### Bước 1: Tải mã nguồn từ GitHub về máy chủ mới
Mở SSH / Terminal trên máy chủ Ubuntu mới và gõ:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/o0Poseidon0o/03_appERP.git
cd 03_appERP
```

### Bước 2: Chạy cài đặt tự động 1-Click
```bash
sudo bash setup.sh
```

Màn hình sẽ hỏi lần lượt **7 câu hỏi đơn giản** (câu nào muốn dùng mặc định thì chỉ cần bấm **Enter**):

| STT | Câu hỏi trên màn hình | Gợi ý nhập |
| :---: | :--- | :--- |
| 1 | Tên công ty viết tắt (VD: `ABC`) | Nhập tên viết tắt công ty mới -> Web, tiêu đề & tem in QR tự đổi thành `ABC ERP` / `ABC IT ASSET` |
| 2 | Địa chỉ IP LAN máy chủ này | Script **tự dò sẵn IP** -> bấm **Enter** để đồng ý |
| 3 | Cổng truy cập Web | Mặc định `90` -> bấm **Enter** |
| 4 | Chế độ Database PostgreSQL | Chọn **`[1]`** *(Tự chạy PostgreSQL 15 trong Docker — **Khuyên dùng**, không xung đột dù máy đã có sẵn Postgres)* |
| 5 | Email tài khoản Admin khởi tạo | Nhập email của bạn hoặc bấm **Enter** dùng mặc định `admin@erp.local` |
| 6 | Mật khẩu Admin khởi tạo | Nhập mật khẩu hoặc bấm **Enter** dùng mặc định `Admin@123` |
| 7 | Cấu hình Gmail/SMTP gửi thông báo ngay không? | Bấm **`N`** (Enter) để bỏ qua làm sau, hoặc bấm **`y`** để nhập Gmail + App Password ngay |

⏳ Đợi **2–4 phút** để hệ thống tự cài Docker, chạy PostgreSQL 15, tạo bảng Database, khởi tạo tài khoản Admin và bật Web.

---

## PHẦN 2: TÀI KHOẢN MẶC ĐỊNH & QUY TẮC XÓA TÀI KHOẢN MẶC ĐỊNH

### 1. Thông tin đăng nhập lần đầu (nếu bấm Enter mặc định)
- **Địa chỉ Web**: `http://<IP_MAY_CHU>:90`
- **Tài khoản Admin mặc định**: `admin@erp.local` *(hoặc email bạn tự nhập ở câu 5)*
- **Mật khẩu mặc định**: `Admin@123` *(hoặc mật khẩu bạn tự nhập ở câu 6)*

### 2. Khi đã tạo tài khoản Admin riêng, CÓ XÓA ĐƯỢC tài khoản mặc định không?
**CÓ — hoàn toàn xóa được và hệ thống đã có cơ chế bảo vệ an toàn 2 lớp:**
- Hệ thống **chỉ cho phép xóa** tài khoản mặc định (`admin@erp.local`) khi trong hệ thống **đã có ít nhất 1 tài khoản `Super Administrator` khác đang hoạt động** (tránh tình trạng lỡ tay xóa sạch hết Admin rồi bị khóa ngoài!).
- Sau khi xóa xong, **tài khoản mặc định sẽ KHÔNG BAO GIỜ tự tạo lại** kể cả khi khởi động lại máy chủ (vì cơ chế Auto-Seed chỉ chạy khi Database có `0` tài khoản).

#### ✅ Thứ tự thực hiện chuẩn để xóa tài khoản mặc định:
1. Đăng nhập bằng tài khoản mặc định (`admin@erp.local` / `Admin@123`).
2. Vào **Quản trị Hệ thống -> Quản lý Nhân sự** -> Bấm **Thêm nhân viên**:
   - Tạo tài khoản Admin chính thức của bạn (VD: `it.admin@congtymoi.com`), chọn Vai trò là **`Super Administrator`**.
3. **Đăng xuất** khỏi `admin@erp.local`.
4. **Đăng nhập lại** bằng tài khoản Admin mới vừa tạo (`it.admin@congtymoi.com`).
5. Vào lại **Quản lý Nhân sự** -> Bấm **Xóa** tài khoản `admin@erp.local` -> Xong!

> **Lưu ý nhỏ**: Nếu trước đó bạn đã lỡ dùng `admin@erp.local` để đăng bài viết hoặc tạo phiếu duyệt thì Database sẽ giữ ràng buộc lịch sử không cho xóa cứng. Trong trường hợp đó, bạn chỉ cần bấm **Khóa tài khoản (Tắt trạng thái Hoạt động)** hoặc **Đổi mật khẩu mạnh** cho `admin@erp.local` là an toàn 100%.

---

## PHẦN 3: CHECKLIST CÁC BƯỚC CẦN LÀM NGAY SAU KHI CÀI XONG

Hãy làm lần lượt đúng 5 bước sau trong 10 phút đầu tiên:

1. **Bước 1 — Tạo tài khoản Admin chính thức & Xóa/Khóa tài khoản mặc định** (làm theo hướng dẫn ở Phần 2 phía trên).
2. **Bước 2 — Thiết lập Nhà máy & Phòng ban của công ty mới**:
   - Vào **Quản lý Phòng ban / Nhà máy** -> Sửa tên `"Trụ sở chính"` thành tên Nhà máy/Chi nhánh thật (VD: `NM1`, `NM2`, `Văn phòng`) và thêm đầy đủ các Phòng ban (`Kế toán`, `Nhân sự`, `Sản xuất`, `IT`...).
3. **Bước 3 — Tạo tài khoản nhân viên & phân quyền**:
   - Vào **Quản lý Nhân sự** -> Thêm nhân viên và gán đúng Phòng ban, Nhà máy, Vai trò (`Nhân viên` hoặc tạo thêm Role riêng trong mục **Phân quyền**).
4. **Bước 4 — Cài Agent lên các máy tính / Laptop / Server để tự động kiểm kê**:
   - Vào **Quản lý Thiết bị IT -> Máy tính & Server** -> Bấm nút **Bộ cài Agent**.
   - Chọn đúng bản cho từng loại máy:
     - **Windows 10 / Windows 11**: Tải `cai_dat_tu_dong_windows.bat` -> nhấp đúp chuột (chọn *Yes* quyền Admin).
     - **Windows 7 / Windows 8**: Tải `cai_dat_win7_win8.bat` -> nhấp đúp chuột quyền Admin.
     - **Ubuntu / Linux**: Copy dòng lệnh `curl ... | sudo bash` dán vào Terminal máy con.
   - ✨ **Ưu điểm**: Toàn bộ file tải từ nút **Bộ cài Agent** đã được máy chủ **tự động nhúng sẵn IP máy chủ mới và mã bảo mật** — không phải mở file sửa 1 dòng code nào!
   - Sau 15–30 giây, tải lại trang **Máy tính & Server** sẽ thấy máy con tự hiện lên đầy đủ CPU, RAM, Ổ cứng S.M.A.R.T, Pin Laptop, Màn hình, Phần mềm & Bản quyền Windows.
5. **Bước 5 — (Tùy chọn) Bật tính năng gửi Email tự động bằng Gmail** (xem Phần 4 bên dưới).

---

## PHẦN 4: HƯỚNG DẪN BẬT GỬI EMAIL TỰ ĐỘNG BẰNG GMAIL (KHÔNG CẦN SỬA CODE)

Nếu lúc cài đặt ban đầu bạn bấm `N` bỏ qua phần Email, bất cứ lúc nào sau này muốn bật tính năng gửi mail (**Quên mật khẩu**, **Thông báo bài viết mới**, **Duyệt phiếu**), bạn chỉ cần làm 2 bước:

### Bước A: Lấy "Mật khẩu ứng dụng" (App Password 16 ký tự) của Gmail
*(Google không cho phần mềm đăng nhập bằng mật khẩu Gmail bình thường — bắt buộc dùng App Password)*
1. Đăng nhập tài khoản Gmail dùng để gửi thông báo của công ty mới -> vào trang [myaccount.google.com/security](https://myaccount.google.com/security).
2. Bật **Xác minh 2 bước (2-Step Verification)** nếu chưa bật.
3. Vào thanh tìm kiếm trên cùng của trang Google Account, gõ **`Mật khẩu ứng dụng`** *(hoặc **`App passwords`**)*.
4. Đặt tên ứng dụng là `ERP System` -> bấm **Tạo (Create)** -> Google sẽ hiện ra **16 ký tự** (VD: `abcd efgh ijkl mnop`). Hãy copy chuỗi này lại.

### Bước B: Nhập trực tiếp trên máy chủ Ubuntu (không cần mở `nano`)
SSH vào máy chủ Ubuntu, vào thư mục `03_appERP` và gõ đúng 1 lệnh:

```bash
cd ~/03_appERP
sudo bash setup.sh --email
```
- `SMTP Host`: bấm **Enter** (mặc định `smtp.gmail.com`).
- `SMTP Port`: bấm **Enter** (mặc định `587`).
- `Email gửi đi`: gõ địa chỉ Gmail (VD: `it.congtymoi@gmail.com`).
- `Mật khẩu ứng dụng`: dán 16 ký tự vừa tạo -> bấm **Enter**.

Hệ thống tự lưu vào `.env` và khởi động lại Backend trong 3 giây là xong! *(Muốn tắt gửi mail thì chạy lại `sudo bash setup.sh --email` và để trống mục Email rồi bấm Enter.)*

---

## PHẦN 5: SỔ TAY CÁC LỆNH VẬN HÀNH & BẢO TRÌ THƯỜNG DÙNG

Tất cả lệnh chạy bên trong thư mục dự án (`cd 03_appERP`):

| Khi bạn cần... | Gõ lệnh này |
| :--- | :--- |
| **Cập nhật tính năng mới từ GitHub** | `git pull && sudo bash scripts/deploy.sh` |
| **Cài đặt hoặc đổi Gmail gửi thông báo** | `sudo bash setup.sh --email` |
| **Cấu hình lại toàn bộ (Đổi tên công ty, IP, Cổng Web...)** | `sudo bash setup.sh --reconfig` |
| **Sao lưu (Backup) toàn bộ Database ra file `.sql`** | `sudo bash scripts/backup_db.sh` *(file lưu trong thư mục `backups/`)* |
| **Khôi phục (Restore) Database từ file backup** | `sudo bash scripts/restore_db.sh backups/erp_backup_YYYYMMDD_HHMMSS.sql` |
| **Kiểm tra 3 dịch vụ (DB, Backend, Frontend) có đang chạy không** | `docker ps` *(cả 3 container phải báo `Up`)* |
| **Xem nhật ký hoạt động / lỗi của Backend** | `docker logs -f --tail 100 erp_backend` *(bấm `Ctrl + C` để thoát)* |
| **Khởi động lại nhanh toàn bộ hệ thống** | `docker restart erp_db erp_backend erp_frontend` |

---

## PHẦN 6: XỬ LÝ NHANH CÁC TÌNH HUỐNG HAY GẶP

1. **Máy tính khác trong mạng LAN không mở được `http://<IP>:<Cổng Web>`**:
   - `setup.sh` đã **tự động mở cổng Web bạn chọn và cổng 3000** trên tường lửa Ubuntu (UFW/firewalld/iptables). Nếu vẫn chưa vào được, kiểm tra lại bằng `sudo ufw status` và `docker ps`.
2. **Chạy Agent trên máy con nhưng không thấy hiện lên Web**:
   - Đảm bảo cổng `3000` trên máy chủ Ubuntu đã mở.
   - Đảm bảo file Agent được **tải trực tiếp từ nút "Bộ cài Agent" của chính máy chủ mới** (không copy nhầm file Agent cũ của công ty khác vì khác IP và khác mã bảo mật `AGENT_SECRET_KEY`).
3. **Trên máy chủ cũ (`192.168.20.17`) đã cài từ trước**:
   - Khi chạy `git pull && sudo bash scripts/deploy.sh`, hệ thống tự động nhận diện file `backend/.env` cũ và giữ nguyên kết nối tới PostgreSQL cũ (`towaERP`), **không bị hỏi khai báo lại và không mất dữ liệu cũ**.
4. **Cài lịch tự động Backup Database lúc 23:00 mỗi tối** *(khuyên dùng)*:
   Chạy 1 lần trên máy chủ Ubuntu:
   ```bash
   (crontab -l 2>/dev/null; echo "0 23 * * * cd $(pwd) && bash scripts/backup_db.sh >/dev/null 2>&1") | crontab -
   ```
