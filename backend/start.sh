#!/bin/sh
set -e

# 1. Cho PostgreSQL san sang & dong bo bang Prisma (bao gom 4 bang camera_* & system_settings)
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

# 2. Khoi chay go2rtc noi bo (127.0.0.1:1984) cho Xem truc tiep Camera RTSP -> Trinh duyet
GO2RTC_SUPERVISOR_PID=""
if [ -x "/usr/local/bin/go2rtc" ]; then
  echo "📺 Khoi dong go2rtc Live Streaming Gateway (127.0.0.1:1984)..."
  (
    while true; do
      /usr/local/bin/go2rtc -config /app/camera/go2rtc.yaml >/tmp/go2rtc.log 2>&1
      sleep 3
    done
  ) &
  GO2RTC_SUPERVISOR_PID=$!
fi

# 3. Khoi chay dich vu Giam sat Camera Da hang (FastAPI cong 8000) co tu dong khoi dong lai & ghi log
echo "🎥 Khoi dong Dich vu Giam sat Camera Da hang (FastAPI :8000)..."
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
  echo "🛑 Dang dung dich vu Camera, go2rtc & Backend..."
  kill "$CAM_SUPERVISOR_PID" 2>/dev/null || true
  [ -n "$GO2RTC_SUPERVISOR_PID" ] && kill "$GO2RTC_SUPERVISOR_PID" 2>/dev/null || true
  pkill -f "uvicorn main:app" 2>/dev/null || true
  pkill -f "/usr/local/bin/go2rtc" 2>/dev/null || true
  exit 0
}
trap cleanup TERM INT

# 4. Khoi chay ERP Node Backend (cong 3000)
echo "🚀 Khoi dong ERP Backend (Node :3000)..."
npm run dev
