# 1. Sử dụng Node 24 bản Alpine (Siêu nhẹ - gộp NodeJS ERP + Python Camera + go2rtc Live View + PostgreSQL Client trong 1 container)
FROM node:24-alpine

# 2. Thiết lập múi giờ Việt Nam & cài đặt các thư viện hệ thống + PostgreSQL client (pg_dump/psql) + Python prebuilt
ENV TZ=Asia/Ho_Chi_Minh
RUN apk add --no-cache \
    tzdata \
    openssl \
    ca-certificates \
    curl \
    libc6-compat \
    postgresql-client \
    python3 \
    py3-pip \
    py3-psycopg2 \
    py3-pydantic \
    py3-httpx \
    py3-openpyxl \
    py3-jwt \
    nmap \
    && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime \
    && echo $TZ > /etc/timezone

# 3. Cài đặt go2rtc (1 file binary ~15MB cho Xem trực tiếp Camera RTSP -> trình duyệt, hỗ trợ cả x86_64 và arm64)
RUN ARCH="$(uname -m)" \
    && case "$ARCH" in \
         x86_64) GO2RTC_BIN="go2rtc_linux_amd64" ;; \
         aarch64|arm64) GO2RTC_BIN="go2rtc_linux_arm64" ;; \
         *) GO2RTC_BIN="go2rtc_linux_amd64" ;; \
       esac \
    && curl -fsSL "https://github.com/AlexxIT/go2rtc/releases/latest/download/${GO2RTC_BIN}" -o /usr/local/bin/go2rtc \
    && chmod +x /usr/local/bin/go2rtc \
    && /usr/local/bin/go2rtc --version

# 4. Cài đặt FastAPI + Uvicorn ưu tiên gói Alpine native (tránh xung đột pydantic-core), dự phòng pip + python-nmap
RUN (apk add --no-cache py3-fastapi uvicorn || pip3 install --no-cache-dir --break-system-packages fastapi uvicorn) \
    && pip3 install --no-cache-dir --break-system-packages python-nmap

# 5. Tạo thư mục làm việc & cài thư viện Node.js
WORKDIR /app
COPY package*.json ./
RUN npm install

# 6. Copy toàn bộ mã nguồn (bao gồm backend/src và backend/camera)
COPY . .
RUN sed -i 's/\r$//' /app/start.sh && chmod +x /app/start.sh

# 7. Kiểm tra import Python Camera Service ngay lúc build (chặn tuyệt đối lỗi thiếu thư viện khi chạy)
RUN python3 -c "import sys; sys.path.insert(0, '/app/camera'); import main, uvicorn, psycopg2, jwt, httpx, openpyxl; print('Camera FastAPI import OK')"

# 8. Sinh Prisma Client (BẮT BUỘC)
RUN npx prisma generate

# 9. Mở cổng nội bộ: 3000 (ERP API + Agent) và 8000 (Camera FastAPI + Live Stream proxy cho Nginx)
EXPOSE 3000 8000

# 10. Khởi chạy đồng bộ DB + go2rtc + Camera FastAPI + ERP Backend trong cùng 1 container
CMD ["sh", "/app/start.sh"]
