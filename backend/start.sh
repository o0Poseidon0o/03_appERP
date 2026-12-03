#!/bin/sh
set -e

# 1. Cho PostgreSQL san sang & dong bo bang Prisma (bao gom ca 4 bang camera_*)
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

# 2. Khoi chay dich vu Giam sat Camera Dahua (FastAPI cong 8000) co tu dong khoi dong lai & ghi log
echo "🎥 Khoi dong Dich vu Giam sat Camera (FastAPI :8000)..."
CAM_LOG="/tmp/camera_service.log"
: > "$CAM_LOG"

(
  while true; do
    python3 -u -m uvicorn main:app --app-dir /app/camera --host 0.0.0.0 --port 8000 --no-access-log 2>&1 | tee -a "$CAM_LOG"
    EXIT_CODE=$?
    echo "⚠️ [Camera Service] Tien trinh uvicorn dung (exit $EXIT_CODE). Tu dong khoi dong lai sau 3 giay..." | tee -a "$CAM_LOG"
    sleep 3
  done
) &
CAM_SUPERVISOR_PID=$!

cleanup() {
  echo "🛑 Dang dung dich vu Camera & Backend..."
  kill "$CAM_SUPERVISOR_PID" 2>/dev/null || true
  pkill -f "uvicorn main:app" 2>/dev/null || true
  exit 0
}
trap cleanup TERM INT

# 3. Khoi chay ERP Node Backend (cong 3000)
echo "🚀 Khoi dong ERP Backend (Node :3000)..."
npm run dev
