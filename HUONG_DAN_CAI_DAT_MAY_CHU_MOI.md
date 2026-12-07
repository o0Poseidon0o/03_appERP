# 📘 CẨM NANG CÀI ĐẶT & VẬN HÀNH HỆ THỐNG ERP + ITAM + CAMERA (TỪ A ĐẾN Z)

Tài liệu trọn bộ dành cho quản trị viên (không cần biết lập trình), dùng cho cả **Máy chủ Ubuntu LAN nội bộ** lẫn **VPS thuê ngoài (Internet / HTTPS)**.

> **Hệ thống bao gồm 3 container Docker gọn nhẹ duy nhất** (`erp_db`, `erp_backend` gộp cả API ERP + Giám sát Camera Dahua, `erp_frontend`), hỗ trợ **3 ngôn ngữ (Tiếng Việt / English / 日本語)** và **Chế độ Sáng / Tối**.

---

## 📑 MỤC LỤC TRA CỨU NHANH

1. [Cài đặt lên máy chủ Ubuntu trắng (LAN nội bộ hoặc VPS — 2 bước)](#phần-1-cài-đặt-lên-máy-chủ-ubuntu-trắng-chỉ-2-bước)
2. [Tài khoản mặc định & Cách xóa tài khoản mặc định an toàn](#phần-2-tài-khoản-mặc-định--cách-xóa-tài-khoản-mặc-định-an-toàn)
3. [Checklist 6 việc cần làm trong 10 phút đầu tiên](#phần-3-checklist-6-việc-cần-làm-trong-10-phút-đầu-tiên)
4. [Cấu hình IP / VPS, Tên công ty & Email Gmail ngay trên Web (không cần SSH)](#phần-4-cấu-hình-ip--vps-tên-công-ty--email-gmail-ngay-trên-web)
5. [Cài đặt Bộ cài Agent 1-Click lên máy con (hỗ trợ nhập/đổi IP & VPS khi cài)](#phần-5-cài-đặt-bộ-cài-agent-1-click-lên-máy-con-windows--ubuntu)
6. [Triển khai lên VPS thuê ngoài + gắn Tên miền HTTPS miễn phí](#phần-6-triển-khai-lên-vps-thuê-ngoài--gắn-tên-miền-https-miễn-phí)
7. [Hướng dẫn phân hệ Giám sát Camera & Đầu thu NVR Dahua](#phần-7-hướng-dẫn-phân-hệ-giám-sát-camera--đầu-thu-nvr-dahua)
8. [Quản lý Ổ cứng, Sao lưu, Khôi phục, Di chuyển Máy chủ & Nâng cấp Ổ cứng](#phần-8-quản-lý-ổ-cứng-sao-lưu-khôi-phục--di-chuyển-máy-chủ)
9. [Cách cập nhật phiên bản mới từ GitHub (`git pull`) & Dọn rác tự động](#phần-9-cách-cập-nhật-phiên-bản-mới-từ-github--dọn-rác-tự-động)
10. [Sổ tay lệnh vận hành & Xử lý nhanh các sự cố hay gặp](#phần-10-sổ-tay-lệnh-vận-hành--xử-lý-nhanh-các-sự-cố-hay-gặp)

---

## PHẦN 1: CÀI ĐẶT LÊN MÁY CHỦ UBUNTU TRẮNG (CHỈ 2 BƯỚC)

### Yêu cầu cấu hình máy chủ
- **Hệ điều hành**: Ubuntu Server **20.04 / 22.04 / 24.04** (hoặc Debian 11/12).
- **Cấu hình khuyến nghị**: Tối thiểu 2 vCPU, 2–4 GB RAM, 30 GB SSD trở lên.
- **Mạng**: Có Internet để tự tải Docker lần đầu.
  - Nếu chạy **LAN nội bộ**: nên đặt IP LAN tĩnh (VD: `192.168.1.50`).
  - Nếu thuê **VPS bên ngoài**: nhà cung cấp đã cấp sẵn 1 Public IP tĩnh (VD: `103.x.x.x`).
- **Không cần** tự cài trước Docker, Node.js, Python, Nginx hay PostgreSQL — `setup.sh` sẽ tự cài hết và tự xử lý khóa cập nhật nền (`unattended-upgrades`) + tự mở cổng tường lửa Ubuntu.

### Bước 1: Tải mã nguồn từ GitHub về máy chủ
Mở SSH / Terminal trên Ubuntu và chạy:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/o0Poseidon0o/03_appERP.git
cd 03_appERP
```

### Bước 2: Chạy cài đặt tự động 1-Click
```bash
sudo bash setup.sh
```

Màn hình sẽ hỏi lần lượt các câu hỏi đơn giản *(muốn dùng giá trị mặc định chỉ cần bấm **Enter**)*:

| STT | Câu hỏi trên màn hình | Gợi ý nhập |
| :---: | :--- | :--- |
| 1 | **Tên công ty viết tắt** (VD: `ABC`, `TOWA`) | Nhập tên viết tắt -> Giao diện Web, tiêu đề & tem in QR tự đổi thành `ABC ERP` / `ABC IT ASSET` |
| 2 | **Chọn môi trường triển khai** | **`[1]` Máy chủ LAN nội bộ** *(tự dò IP LAN)* hoặc **`[2]` VPS thuê ngoài / Internet** *(tự dò Public IP hoặc nhập tên miền `https://erp.congty.com`)* |
| 3 | **Cổng truy cập Web** | LAN mặc định **`90`** • VPS mặc định **`80`** *(hoặc nhập cổng tùy ý như `100`, `8080` — script tự mở Firewall đúng cổng bạn chọn)* |
| 4 | **Chế độ Database PostgreSQL** | Chọn **`[1]` Tự chạy PostgreSQL 15 trong Docker** *(Khuyên dùng — không xung đột dù máy đã có sẵn Postgres)*. Chỉ chọn `[2]` khi muốn nối vào PostgreSQL có sẵn ở ngoài |
| 5 | **Email tài khoản Admin khởi tạo** | Bấm **Enter** dùng `admin@erp.local`, hoặc nhập email thật của bạn |
| 6 | **Mật khẩu Admin khởi tạo** | Bấm **Enter** dùng `Admin@123`, hoặc nhập mật khẩu mạnh của bạn |
| 7 | **Cấu hình Gmail/SMTP ngay không?** | Bấm **`N`** (Enter) để làm sau ngay trên giao diện Web SuperAdmin, hoặc bấm **`y`** nhập luôn |

⏳ Đợi **2–4 phút** để hệ thống tự cài Docker, tạo 3 container (`erp_db`, `erp_backend`, `erp_frontend`), đồng bộ bảng Database, khởi tạo Admin, mở tường lửa và tự đăng ký lịch dọn rác Chủ nhật 03:00 sáng.

---

## PHẦN 2: TÀI KHOẢN MẶC ĐỊNH & CÁCH XÓA TÀI KHOẢN MẶC ĐỊNH AN TOÀN

### 1. Thông tin đăng nhập lần đầu
- **Địa chỉ Web**: `http://<IP_MAY_CHU>:<CONG_WEB>` *(nếu cổng 80 thì chỉ cần `http://<IP_MAY_CHU>`)*
- **Tên đăng nhập**: Nhập **Email** (`admin@erp.local` hoặc email bạn đặt ở Bước 2) **HOẶC** nhập **Mã nhân viên** (`ADMIN-01`) — không phân biệt chữ hoa/thường.
- **Mật khẩu**: `Admin@123` *(hoặc mật khẩu bạn nhập ở câu 6)*.

### 2. Có xóa được tài khoản mặc định sau khi tạo Admin riêng không?
**CÓ — hoàn toàn xóa được và có cơ chế bảo vệ 2 lớp:**
- Hệ thống chỉ cho phép xóa `admin@erp.local` khi đã có **ít nhất 1 tài khoản `Super Administrator` khác đang hoạt động** (chống khóa ngoài).
- Sau khi xóa xong, tài khoản mặc định **KHÔNG BAO GIỜ tự tạo lại** kể cả khi khởi động lại máy chủ *(cơ chế Auto-Seed chỉ chạy khi Database có 0 tài khoản)*.

#### Thứ tự thao tác chuẩn:
1. Đăng nhập bằng `admin@erp.local`.
2. Vào **Nhân sự** -> bấm **Thêm nhân viên** -> tạo tài khoản Admin chính thức của bạn (VD: `it.admin@congty.com`) với vai trò **`Super Administrator`**.
3. **Đăng xuất** khỏi `admin@erp.local` và **đăng nhập lại** bằng tài khoản Admin mới tạo.
4. Vào lại **Nhân sự** -> bấm **Xóa** tài khoản `admin@erp.local`.
   *(Nếu trước đó đã dùng `admin@erp.local` đăng bài/tạo phiếu khiến DB giữ ràng buộc lịch sử, chỉ cần bấm **Khóa tài khoản** và đổi mật khẩu ngẫu nhiên là an toàn tuyệt đối.)*

---

## PHẦN 3: CHECKLIST 6 VIỆC CẦN LÀM TRONG 10 PHÚT ĐẦU TIÊN

1. **Tạo tài khoản SuperAdmin chính thức & xóa/khóa `admin@erp.local`** *(xem Phần 2)*.
2. **Thiết lập Nhà máy & Phòng ban**: Vào **Hệ thống → Phòng ban** -> đổi tên nhà máy mặc định thành tên thật (VD: `NM1`, `Văn phòng HCM`) và thêm các phòng ban (`IT`, `Kế toán`, `Nhân sự`, `Sản xuất`...).
3. **Tạo tài khoản nhân viên & phân quyền**: Vào **Hệ thống → Phân quyền** kiểm tra/tạo nhóm quyền (`ITAM_ASSET_VIEW`, `CAMERA_VIEW`, `CAMERA_MANAGE`...), sau đó tạo nhân viên trong mục **Nhân sự**.
4. **Kiểm tra cấu hình IP / Tên miền & Thương hiệu trên Web**: Vào **Hệ thống → Máy chủ & Sao lưu DB → tab Cấu hình IP / VPS & Email** kiểm tra địa chỉ máy chủ hiển thị cho Agent & Tem QR *(xem Phần 4)*.
5. **Cài Bộ cài Agent 1-Click lên các máy tính / Laptop / Server** để tự động kiểm kê phần cứng, ổ cứng S.M.A.R.T, pin & phần mềm bản quyền *(xem Phần 5)*.
6. **(Nếu dùng Camera Dahua)** Vào mục **Giám sát Camera (NVR)** thêm đầu thu NVR để theo dõi trực tuyến & xuất báo cáo Hải Quan 31 ngày *(xem Phần 7)*.

---

## PHẦN 4: CẤU HÌNH IP / VPS, TÊN CÔNG TY & EMAIL GMAIL NGAY TRÊN WEB

> ✨ **Không cần biết Ubuntu, không cần SSH hay mở file `.env`!** Toàn bộ cấu hình ứng dụng được lưu động trong PostgreSQL và có hiệu lực **ngay lập tức**.

### Cách 1: Cấu hình trực tiếp trên giao diện Web *(Khuyên dùng)*
Đăng nhập tài khoản **SuperAdmin (`ROLE-ADMIN`)** → vào menu **Hệ thống → Máy chủ & Sao lưu DB** (`/admin/server`) → mở tab **Cấu hình IP / VPS & Email**:

1. **Địa chỉ Máy chủ (LAN / VPS)**:
   - Chọn chế độ **Mạng LAN Nội bộ** hoặc **VPS Thuê ngoài / Domain HTTPS**.
   - Nhập địa chỉ truy cập công khai *(VD LAN: `http://192.168.1.50:90` hoặc VPS: `https://erp.congty.com`)* — có sẵn nút **"Lấy URL hiện tại"** và danh sách IP tự phát hiện để bấm chọn nhanh.
   - Đổi **Mã bảo mật đồng bộ Agent (`AGENT_SECRET_KEY`)** nếu cần (có nút sao chép & nút tạo mã ngẫu nhiên).
2. **Thương hiệu Công ty & Tem QR**:
   - Đổi **Tên công ty**, **Tiêu đề Web**, **Tiêu đề in trên tem QR**, **Phụ đề** bất cứ lúc nào.
3. **Cấu hình Email SMTP (Gmail / Mail công ty)** cho tính năng *Quên mật khẩu*, *Thông báo bài viết*, *Duyệt phiếu*:
   - **Bước lấy App Password Gmail (16 ký tự)**:
     1. Vào [myaccount.google.com/security](https://myaccount.google.com/security) → bật **Xác minh 2 bước (2-Step Verification)**.
     2. Tìm mục **Mật khẩu ứng dụng (App passwords)** → đặt tên `ERP System` → bấm **Tạo** → copy chuỗi **16 ký tự**.
   - Nhập `SMTP Host` (`smtp.gmail.com`), `Port` (`587`), `Email gửi đi`, dán `App Password 16 ký tự` → bấm **Lưu toàn bộ cấu hình Máy chủ**.
   - Nhập email của bạn vào ô **Gửi thử nghiệm** → bấm **Gửi thử nghiệm** để kiểm tra ngay!

### Cách 2: Cấu hình Email qua dòng lệnh Ubuntu (dự phòng)
```bash
cd ~/03_appERP && sudo bash setup.sh --email
```

---

## PHẦN 5: CÀI ĐẶT BỘ CÀI AGENT 1-CLICK LÊN MÁY CON (WINDOWS & UBUNTU)

Agent chạy hoàn toàn tự động trên máy trạm **KHÔNG cần Join Domain (Workgroup)**, tự đăng ký lịch chạy ngầm khi mở máy và hằng ngày, tự gửi đầy đủ: CPU, RAM (từng khe), Ổ cứng + cảnh báo lỗi S.M.A.R.T, Pin Laptop, Màn hình, Thiết bị ngoại vi, Bản quyền Windows/Office & Danh sách phần mềm.

### 1. Tải bộ cài từ Web ERP
Vào **Quản lý thiết bị (IT) → Máy tính & Server** → bấm nút **Bộ cài Agent**:
- **Windows 10 / 11 / Windows Server**: Tải `cai_dat_tu_dong_windows.bat` (hoặc copy 1 dòng lệnh PowerShell).
- **Windows 7 / Windows 8 (máy cũ không có/bị khóa PowerShell)**: Tải `cai_dat_win7_win8.bat` *(dùng VBScript thuần)*.
- **Ubuntu / Debian Linux**: Tải `cai_dat_tu_dong_ubuntu.sh` hoặc dán 1 dòng lệnh `curl -fsSL <URL>/agent/cai_dat_tu_dong_ubuntu.sh | sudo bash`.

### 2. Nhập / Đổi IP hoặc Tên miền VPS ngay trong lúc chạy 1-Click
Khi chạy bộ cài trên máy con (nhấp đúp trên Windows hoặc `sudo bash` trên Ubuntu):
- Màn hình sẽ hiển thị sẵn địa chỉ máy chủ mặc định đã nhúng sẵn từ Web:
  - **Bấm `Enter`** → cài ngay bằng địa chỉ mặc định đó *(tốc độ 1-Click)*.
  - **Hoặc gõ trực tiếp IP / IP:Cổng / Tên miền VPS mới** ngay tại màn hình cài đặt:
    - VD LAN: `192.168.1.50` hoặc `192.168.1.50:100`
    - VD VPS: `https://erp.congty.com` hoặc `http://103.x.x.x:90`
- Bộ cài tự kiểm tra kết nối thử tới máy chủ và **lưu bền vững** vào tệp cấu hình riêng:
  - Windows: `C:\ProgramData\TowaITAM\agent.conf`
  - Ubuntu: `/opt/towa-itam/agent.conf`
- **Ưu điểm lớn**: Khi máy chủ có bản Agent mới và `auto_runner` tự tải script cập nhật, tệp `agent.conf` **không bao giờ bị ghi đè mất IP**. Sau này muốn chuyển máy con sang VPS/IP khác chỉ cần chạy lại bộ cài 1-Click và gõ địa chỉ mới!

### 3. Triển khai hàng loạt không cần bấm Enter (cho IT / GPO / Ansible)
- **Windows**:
  ```cmd
  cai_dat_tu_dong_windows.bat https://erp.congty.com /S
  ```
- **Ubuntu / Linux**:
  ```bash
  sudo bash cai_dat_tu_dong_ubuntu.sh --server https://erp.congty.com -y
  ```

---

## PHẦN 6: TRIỂN KHAI LÊN VPS THUÊ NGOÀI + GẮN TÊN MIỀN HTTPS MIỄN PHÍ

Khi thuê VPS bên ngoài (Vultr, DigitalOcean, Viettel/FPT/VNPT Cloud, AZDIGI...), bạn nên chạy qua **Tên miền + HTTPS miễn phí (Let's Encrypt)** để mã hóa đăng nhập, để **Camera điện thoại mở được chức năng quét Tem QR**, và để Agent máy con đồng bộ qua cổng chuẩn `443` không bị tường lửa văn phòng chặn.

### Bước 1: Trỏ tên miền về Public IP của VPS
Tại trang quản trị tên miền (Cloudflare, Mắt Bão, PA Vietnam...), tạo 1 bản ghi DNS loại **`A`**:
- **Name/Host**: `erp` *(để tạo thành `erp.congty.com`)*
- **Value/IPv4**: `<Public_IP_cua_VPS>`

### Bước 2: Cài đặt ERP trên VPS
Chạy `sudo bash setup.sh` như Phần 1:
- Câu 2: Chọn **`[2] VPS thuê ngoài`** → nhập `https://erp.congty.com`
- Câu 3: Nhập cổng Docker nội bộ **`90`** *(để nhường cổng `80` và `443` cho Caddy cấp HTTPS tự động)*.

### Bước 3: Bật HTTPS tự động (Let's Encrypt miễn phí) chỉ trong 1 phút bằng Caddy
```bash
sudo apt-get update && sudo apt-get install -y caddy
sudo tee /etc/caddy/Caddyfile > /dev/null <<EOF
erp.congty.com {
    reverse_proxy 127.0.0.1:90
}
EOF
sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
sudo ufw delete allow 3000/tcp 2>/dev/null || true
sudo ufw delete allow 90/tcp 2>/dev/null || true
sudo systemctl enable --now caddy && sudo systemctl reload caddy
```

### Bước 4: Xác nhận trên giao diện Web SuperAdmin
1. Mở trình duyệt vào **`https://erp.congty.com`** (có ổ khóa xanh HTTPS!).
2. Vào **Hệ thống → Máy chủ & Sao lưu DB → tab Cấu hình IP / VPS & Email**:
   - Chọn chế độ **VPS Thuê ngoài / Domain HTTPS**, nhập `https://erp.congty.com` → bấm **Lưu**.
3. Từ giờ trở đi:
   - Mọi **Bộ cài Agent** tải về tự động đồng bộ qua `https://erp.congty.com/api/assets/sync` (cổng `443`, không cần mở cổng `3000` ra Internet!).
   - Hệ thống đã tích hợp sẵn **chống dò mật khẩu brute-force** (tối đa 20 lần đăng nhập / 15 phút mỗi IP).

> **💡 Mẹo nối VPS ở ngoài vào Camera Dahua đặt tại nhà máy**: Thay vì mở port Camera ra Internet (rất nguy hiểm), hãy cài **Tailscale VPN miễn phí** (`curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up`) trên VPS và 1 máy tính/router nội bộ công ty bật subnet routing (`--advertise-routes=10.10.7.0/24`) — VPS sẽ giám sát thẳng IP nội bộ NVR an toàn tuyệt đối!

---

## PHẦN 7: HƯỚNG DẪN PHÂN HỆ GIÁM SÁT CAMERA & ĐẦU THU NVR DAHUA

Dịch vụ Camera chạy gộp bên trong container **`erp_backend`** (cổng nội bộ `8000`), lưu chung trong **PostgreSQL của ERP** (4 bảng `camera_devices`, `camera_channels`, `camera_events`, `camera_settings`) và dùng chung 1 lần đăng nhập JWT ERP.

### 1. Phân quyền truy cập Camera
- **SuperAdmin** có toàn quyền mặc định.
- Với nhân viên khác: vào **Hệ thống → Phân quyền**, tích chọn:
  - `CAMERA_VIEW`: chỉ xem giám sát trực tiếp, nhật ký sự cố và tải báo cáo Excel.
  - `CAMERA_MANAGE`: thêm/sửa/xóa đầu thu NVR, quét ngay, đồng bộ kênh, ghi chú sự cố, cài đặt email cảnh báo và dọn dữ liệu cũ.

### 2. Thêm đầu thu Dahua NVR / DVR
1. Vào menu **Giám sát Camera (NVR)** → bấm **Thêm Đầu thu NVR**.
2. Nhập Tên đầu thu, Khu vực (`Nội bộ (LAN)` hoặc `Chi nhánh (VPN)`), IP đầu thu, Cổng HTTP (thường `80` hoặc `8080`), Tài khoản & Mật khẩu đầu thu Dahua.
3. Bấm **Kiểm tra kết nối Dahua & HDD**: hệ thống tự kiểm tra ổ cứng HDD, **tự phát hiện số kênh** và **tự điền Số Serial** (để in lên biểu mẫu Hải Quan).
4. Bấm **Lưu đầu thu** — hệ thống tự quét trạng thái đầu thu, ổ cứng và từng mắt camera mỗi **60 giây**.

### 3. Xuất báo cáo SLA & Báo cáo Camera Hải Quan 31 ngày (Excel)
- Mở tab **Báo cáo SLA & Hải Quan** → chọn Năm / Tháng và tên người lập báo cáo:
  - **Xuất Excel SLA Tháng**: tổng hợp tỷ lệ Uptime / Downtime từng đầu thu & từng mắt camera.
  - **Xuất Excel Hải Quan (31 ngày)**: tạo đúng biểu mẫu kiểm tra camera hàng ngày theo quy chuẩn Hải Quan.
  - Có sẵn mục **Quản lý lưu trữ & dọn dữ liệu sự cố theo Tháng/Năm** để giữ Database luôn nhẹ.

---

## PHẦN 8: QUẢN LÝ Ổ CỨNG, SAO LƯU, KHÔI PHỤC & DI CHUYỂN MÁY CHỦ

Tất cả nằm tập trung tại **Hệ thống → Máy chủ & Sao lưu DB** (`/admin/server` — **chỉ SuperAdmin**):

### 1. Giám sát tài nguyên Ubuntu & chẩn đoán dịch vụ
- Xem trực tiếp **dung lượng ổ cứng thật trên Ubuntu** (còn trống bao nhiêu GB, `%` đã dùng; tự hiện banner cảnh báo vàng khi `≥ 75%` và đỏ khẩn cấp khi `≥ 90%`).
- Xem **RAM, CPU, Uptime**, **Top 15 bảng PostgreSQL chiếm dung lượng lớn nhất**, dung lượng thư mục `uploads/` và `backups/`.
- Xem trạng thái 3 dịch vụ (`Backend`, `PostgreSQL`, `Camera :8000`) kèm **nhật ký chẩn đoán Camera** ngay trên trình duyệt.

### 2. Xuất sao lưu 1-Click ngay trên Web
Hỗ trợ 3 định dạng (đã lọc tương thích chéo mọi phiên bản **PostgreSQL 13 – 17**):
- **`Database nén (.sql.gz)`** *(khuyên dùng)*: nhẹ hơn 5–10 lần, chứa đủ 100% ERP + ITAM + Camera + Cấu hình động.
- **`Gói Di chuyển Đầy đủ (.tar.gz)`**: gom **cả Database SQL lẫn toàn bộ ảnh/tài liệu trong `backend/uploads/`** thành 1 tệp duy nhất.
- **`Database thuần (.sql)`**: mở xem trực tiếp hoặc dùng với `pgAdmin` / `psql` / `scripts/restore_db.sh`.
- Có bảng quản lý lịch sử file sao lưu trong thư mục `backups/` trên máy chủ (**Tải về / Nạp lại / Xóa bớt giải phóng ổ cứng**).

### 3. Kịch bản A: Máy chủ cũ hỏng hoặc chuyển sang máy Ubuntu / VPS mới
1. **Định kỳ** bấm tải **Gói Di chuyển Đầy đủ (`.tar.gz`)** cất sang PC cá nhân, USB hoặc ổ NAS.
2. Trên máy Ubuntu / VPS mới: cài trắng theo **Phần 1** (`git clone ... && sudo bash setup.sh`).
3. Đăng nhập SuperAdmin trên máy mới → vào **Máy chủ & Sao lưu DB** → kéo thả file `.tar.gz` (hoặc `.sql.gz`, tối đa **512 MB**) vào mục **Khôi phục** → gõ `RESTORE` + nhập mật khẩu SuperAdmin.
   - Hệ thống **tự động chụp 1 bản bảo vệ (`pre_restore_auto_*.sql.gz`)** trước khi ghi đè.
   - Sau vài giây tải lại trang: toàn bộ Tài sản, Nhân sự, Quyền, Camera & Ảnh Uploads trở lại nguyên vẹn!

### 4. Kịch bản B: Nâng cấp / mở rộng ổ cứng Ubuntu khi gần đầy
1. Tải ngay 1 bản **Gói Di chuyển Đầy đủ (`.tar.gz`)** về PC cá nhân để dự phòng.
2. Chạy `sudo bash scripts/cleanup_disk.sh` để giải phóng nhanh rác Docker & log Ubuntu *(thường lấy lại ngay 2–15 GB)*.
3. Nếu là máy ảo (VMware/Proxmox/VPS): tăng dung lượng ổ ảo rồi mở rộng phân vùng LVM trên Ubuntu. Nếu thay ổ SSD vật lý mới hoàn toàn: cài Ubuntu mới + `setup.sh` rồi nạp lại file `.tar.gz` như Kịch bản A.

---

## PHẦN 9: CÁCH CẬP NHẬT PHIÊN BẢN MỚI TỪ GITHUB & DỌN RÁC TỰ ĐỘNG

Mỗi khi có bản cập nhật mới trên GitHub, chạy lệnh sau trên máy chủ Ubuntu (**KHÔNG mất dữ liệu Database, KHÔNG mất `uploads/`, KHÔNG mất cấu hình Web & `.env`**):

### Cách 1: Cập nhật trọn gói *(Khuyên dùng)*
```bash
cd ~/03_appERP
git pull
sudo bash scripts/deploy.sh
```
> `scripts/deploy.sh` tự làm đủ 5 việc: đọc `.env` & đảm bảo mở Firewall → dọn container cũ → build lại Backend & Frontend và tự cập nhật bảng mới trong DB → dọn rác image/build cache → tự đảm bảo lịch dọn rác Chủ nhật 03:00 đang bật → in trạng thái `docker ps`.

### Cách 2: Cập nhật siêu nhanh khi chỉ sửa 1 phần
- **Chỉ sửa Backend / Camera** *(~20 giây)*: `git pull && sudo docker compose up -d --build backend`
- **Chỉ sửa Frontend / Giao diện** *(~30 giây)*: `git pull && sudo docker compose up -d --build frontend`

### Cách 3: Khi `git pull` báo lỗi xung đột do lỡ sửa tay file trên máy chủ
*(An toàn tuyệt đối vì `.env`, `backups/`, `backend/uploads/` và Database đều nằm ngoài Git)*:
```bash
cd ~/03_appERP
git checkout -- .
git pull
sudo bash scripts/deploy.sh
```

> Sau khi cập nhật, kiểm tra `docker ps` thấy đủ 3 container `erp_db`, `erp_backend`, `erp_frontend` đều báo **`Up`**, rồi bấm **`Ctrl + F5`** trên trình duyệt.

### Tự động dọn rác ổ đĩa mỗi Chủ nhật 03:00 sáng
- `setup.sh` và `scripts/deploy.sh` đã tự đăng ký lịch `/etc/cron.d/erp-disk-cleanup` chạy `scripts/cleanup_disk.sh` vào **03:00 sáng mỗi Chủ nhật** để dọn container tắt, image cũ, build cache, cache `apt` và giới hạn log `journald` ≤ 200 MB *(**tuyệt đối không chạm vào Volume Database, `uploads/` hay `backups/`**)*.
- Muốn dọn ngay lập tức bất kỳ lúc nào: `sudo bash scripts/cleanup_disk.sh`.
- Xem nhật ký các lần tự dọn: `tail -n 50 /var/log/erp_disk_cleanup.log`.

---

## PHẦN 10: SỔ TAY LỆNH VẬN HÀNH & XỬ LÝ NHANH CÁC SỰ CỐ HAY GẶP

### Bảng lệnh tra cứu nhanh (chạy trong `cd ~/03_appERP`)

| Khi bạn cần... | Gõ lệnh này |
| :--- | :--- |
| **Cập nhật phiên bản mới từ GitHub** | `git pull && sudo bash scripts/deploy.sh` |
| **Dọn rác Docker & Ubuntu an toàn + cài lịch Chủ nhật 03:00** | `sudo bash scripts/cleanup_disk.sh` |
| **Sao lưu Database bằng dòng lệnh ra `backups/`** | `sudo bash scripts/backup_db.sh` |
| **Khôi phục Database bằng dòng lệnh (`.sql` hoặc `.sql.gz`)** | `sudo bash scripts/restore_db.sh backups/<ten_file>.sql` |
| **Cấu hình / đổi Gmail SMTP qua dòng lệnh** | `sudo bash setup.sh --email` |
| **Cấu hình lại toàn bộ file `.env`** | `sudo bash setup.sh --reconfig` |
| **Kiểm tra 3 container có đang chạy không** | `docker ps` |
| **Xem nhật ký hoạt động / lỗi Backend & Camera** | `docker logs -f --tail 100 erp_backend` *(bấm `Ctrl + C` để thoát)* |
| **Khởi động lại nhanh toàn bộ hệ thống** | `docker restart erp_db erp_backend erp_frontend` |
| **Kiểm tra dung lượng ổ đĩa & Docker** | `df -h / && sudo docker system df` |

> **⚠️ CẢNH BÁO QUAN TRỌNG**: **TUYỆT ĐỐI KHÔNG** chạy `docker system prune --volumes` hay `docker volume prune` vì Volume `postgres_data` là nơi lưu toàn bộ cơ sở dữ liệu PostgreSQL!

### Xử lý nhanh các sự cố hay gặp

1. **Máy tính khác không vào được `http://<IP>:<Cổng Web>`**:
   - Kiểm tra `docker ps` (đủ 3 container `Up`) và `sudo ufw status` (đảm bảo cổng Web đã `ALLOW`). Nếu thuê VPS, kiểm tra thêm Security Group / Firewall trên trang quản trị của nhà cung cấp VPS.
2. **Không đăng nhập được `admin@erp.local`**:
   - Hệ thống hỗ trợ nhập cả Email (`admin@erp.local`) lẫn Mã NV (`ADMIN-01`). Nếu gõ sai quá 20 lần trong 15 phút sẽ tạm khóa IP 15 phút để chống dò mật khẩu.
3. **Chạy Agent trên máy con nhưng không thấy thiết bị hiện trên Web**:
   - Kiểm tra file cấu hình `C:\ProgramData\TowaITAM\agent.conf` (Windows) hoặc `/opt/towa-itam/agent.conf` (Ubuntu) đã đúng địa chỉ máy chủ và `AGENT_SECRET_KEY` giống trong mục **Hệ thống → Máy chủ & Sao lưu DB → tab Cấu hình IP / VPS & Email** chưa.
   - Chạy lại bộ cài 1-Click và xem thông báo `[OK]` / `[CANH BAO]` ngay bước kiểm tra kết nối thử.
4. **Phân hệ Camera báo chưa kết nối được (`502` / `503`)**:
   - Vào **Hệ thống → Máy chủ & Sao lưu DB → tab Chi tiết Bảng Dữ liệu & Trạng thái Dịch vụ** để đọc ngay **Nhật ký chẩn đoán dịch vụ Camera** mà không cần SSH.
   - Hệ thống đã hỗ trợ đầy đủ mật khẩu PostgreSQL chứa ký tự đặc biệt (`@`, `#`, `:`, `?`) và lưu bảng Camera chung trong `public` nên không bị lỗi quyền tạo schema trên PostgreSQL ngoài.
5. **Ubuntu mới cài báo lỗi khóa `apt / dpkg` (`unattended-upgrades`)**:
   - `setup.sh` đã tự động chờ và tạm dừng tiến trình cập nhật nền để cài Docker trơn tru.
6. **Cài lịch tự động Sao lưu Database lúc 23:00 mỗi tối** *(khuyên dùng)*:
   Chạy 1 lần trên máy chủ Ubuntu:
   ```bash
   (crontab -l 2>/dev/null; echo "0 23 * * * cd $(pwd) && bash scripts/backup_db.sh >/dev/null 2>&1") | crontab -
   ```
