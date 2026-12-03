#!/bin/sh
set -e

# 1. Cho PostgreSQL san sang & dong bo bang Prisma
i=0
until npx prisma db push --accept-data-loss; do
  i=$((i + 1))
  if [ "$i" -ge 20 ]; then
    echo "❌ Khong the ket noi PostgreSQL sau 20 lan thu!"
    exit 1
  fi
  echo "⏳ Dang cho PostgreSQL san sang ($i/20)..."
  sleep 3
done

# 2. Khoi chay dich vu Giam sat Camera Dahua (FastAPI cong 8000) chay ngam cung container
echo "🎥 Khoi dong Dich vu Giam sat Camera (FastAPI :8000)..."
python3 -m uvicorn main:app --app-dir /app/camera --host 0.0.0.0 --port 8000 &
CAM_PID=$!

cleanup() {
  echo "🛑 Dang dung dich vu Camera & Backend..."
  kill "$CAM_PID" 2>/dev/null || true
  exit 0
}
trap cleanup TERM INT

# 3. Khoi chay ERP Node Backend (cong 3000)
echo "🚀 Khoi dong ERP Backend (Node :3000)..."
npm run dev
