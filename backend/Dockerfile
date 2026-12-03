# 1. Sử dụng Node 24 bản Alpine (Siêu nhẹ - gộp luôn Python Camera Service & PostgreSQL Client trong cùng 1 container)
FROM node:24-alpine

# 2. Thiết lập múi giờ Việt Nam & cài đặt các thư viện hệ thống + PostgreSQL client (pg_dump/psql) + Python prebuilt
ENV TZ=Asia/Ho_Chi_Minh
RUN apk add --no-cache \
    tzdata \
    openssl \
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

# 3. Cài đặt FastAPI + Uvicorn ưu tiên gói Alpine native (tránh xung đột pydantic-core), dự phòng pip + python-nmap
RUN (apk add --no-cache py3-fastapi uvicorn || pip3 install --no-cache-dir --break-system-packages fastapi uvicorn) \
    && pip3 install --no-cache-dir --break-system-packages python-nmap

# 4. Tạo thư mục làm việc & cài thư viện Node.js
WORKDIR /app
COPY package*.json ./
RUN npm install

# 5. Copy toàn bộ mã nguồn (bao gồm backend/src và backend/camera)
COPY . .
RUN sed -i 's/\r$//' /app/start.sh && chmod +x /app/start.sh

# 6. Kiểm tra import Python Camera Service ngay lúc build (chặn tuyệt đối lỗi thiếu thư viện khi chạy)
RUN python3 -c "import sys; sys.path.insert(0, '/app/camera'); import main, uvicorn, psycopg2, jwt, httpx, openpyxl; print('Camera FastAPI import OK')"

# 7. Sinh Prisma Client (BẮT BUỘC)
RUN npx prisma generate

# 8. Mở cổng nội bộ: 3000 (ERP API + Agent) và 8000 (Camera FastAPI nội bộ cho Nginx proxy)
EXPOSE 3000 8000

# 9. Khởi chạy đồng bộ DB + Camera FastAPI + ERP Backend trong cùng 1 container
CMD ["sh", "/app/start.sh"]
