import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button, Tooltip, Tag, Spin } from 'antd';
import {
  ReloadOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
  CameraOutlined,
  ExpandOutlined,
  WarningOutlined,
  PlayCircleOutlined,
} from '@ant-design/icons';

export interface LiveCameraDevice {
  id: string;
  name: string;
  brand?: 'dahua' | 'hikvision' | 'rtsp' | string;
  ip: string;
  port: number;
  rtsp_port?: number;
  is_mock?: boolean;
  status?: string;
}

export interface LiveCameraChannel {
  id: string;
  device_id: string;
  device_name?: string;
  channel_no: number;
  name: string;
  status: string;
}

export type StreamRenderMode = 'mp4' | 'mjpeg' | 'snapshot';

interface CameraLivePlayerProps {
  device: LiveCameraDevice;
  channel: LiveCameraChannel;
  token: string | null;
  apiBase?: string;
  defaultQuality?: 'sub' | 'main';
  defaultMode?: StreamRenderMode;
  snapshotIntervalMs?: number;
  compact?: boolean;
  onOpenFocusModal?: () => void;
  tr: (vi: string, en: string, ja: string) => string;
}

const CameraLivePlayer: React.FC<CameraLivePlayerProps> = ({
  device,
  channel,
  token,
  apiBase = '/camera-api',
  defaultQuality = 'sub',
  defaultMode = 'mp4',
  snapshotIntervalMs = 2000,
  compact = false,
  onOpenFocusModal,
  tr,
}) => {
  const [quality, setQuality] = useState<'sub' | 'main'>(defaultQuality);
  const [mode, setMode] = useState<StreamRenderMode>(device.is_mock ? 'snapshot' : defaultMode);
  const [retryKey, setRetryKey] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [capturing, setCapturing] = useState<boolean>(false);
  const [snapshotSrc, setSnapshotSrc] = useState<string>('');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mjpegRef = useRef<HTMLImageElement | null>(null);

  // Đồng bộ khi người dùng đổi chất lượng hoặc chế độ mặc định trên thanh công cụ lưới
  useEffect(() => {
    setQuality(defaultQuality);
  }, [defaultQuality]);

  useEffect(() => {
    setMode(device.is_mock ? 'snapshot' : defaultMode);
    setHasError(false);
    setLoading(true);
  }, [defaultMode, device.is_mock, device.id, channel.channel_no]);

  // Theo dõi trạng thái Fullscreen trình duyệt
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const effectiveMode: StreamRenderMode = device.is_mock ? 'snapshot' : mode;
  const encodedToken = token ? encodeURIComponent(token) : '';

  const streamSrc =
    effectiveMode === 'mp4'
      ? `${apiBase}/stream/mp4/${device.id}/${channel.channel_no}?quality=${quality}&token=${encodedToken}&_r=${retryKey}`
      : effectiveMode === 'mjpeg'
        ? `${apiBase}/stream/mjpeg/${device.id}/${channel.channel_no}?quality=${quality}&token=${encodedToken}&_r=${retryKey}`
        : '';

  // Giải phóng kết nối HTTP ngay lập tức khi đóng modal / chuyển trang lưới / đổi luồng
  useEffect(() => {
    const videoEl = videoRef.current;
    return () => {
      if (videoEl) {
        try {
          videoEl.pause();
          videoEl.removeAttribute('src');
          videoEl.load();
        } catch {
          // ignore
        }
      }
    };
  }, [streamSrc, effectiveMode]);

  useEffect(() => {
    const imgEl = mjpegRef.current;
    return () => {
      if (imgEl) {
        try {
          imgEl.src = '';
        } catch {
          // ignore
        }
      }
    };
  }, [streamSrc, effectiveMode]);

  // Double-buffered Snapshot loop (không nháy hình, không tắc socket HTTP/1.1 khi xem lưới 9 / 16 kênh)
  useEffect(() => {
    if (effectiveMode !== 'snapshot') return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let currentObjUrl: string | null = null;

    const loadFrame = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(
          `${apiBase}/stream/snapshot/${device.id}/${channel.channel_no}?_t=${Date.now()}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        if (cancelled) return;
        const nextUrl = URL.createObjectURL(blob);
        const prevUrl = currentObjUrl;
        currentObjUrl = nextUrl;
        setSnapshotSrc(nextUrl);
        setLoading(false);
        setHasError(false);
        if (prevUrl) {
          setTimeout(() => URL.revokeObjectURL(prevUrl), 500);
        }
      } catch {
        if (!cancelled) {
          setLoading(false);
          setHasError(true);
        }
      }
      if (!cancelled) {
        timer = setTimeout(loadFrame, snapshotIntervalMs);
      }
    };

    setLoading(true);
    setHasError(false);
    loadFrame();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (currentObjUrl) URL.revokeObjectURL(currentObjUrl);
    };
  }, [effectiveMode, apiBase, device.id, channel.channel_no, token, snapshotIntervalMs, retryKey]);

  const handleReload = useCallback(() => {
    setHasError(false);
    setLoading(true);
    setRetryKey((k) => k + 1);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  }, []);

  const handleDownloadSnapshot = useCallback(async () => {
    setCapturing(true);
    try {
      const res = await fetch(
        `${apiBase}/stream/snapshot/${device.id}/${channel.channel_no}?_t=${Date.now()}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') || 'image/jpeg';
      const ext = contentType.includes('svg') ? 'svg' : 'jpg';
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = url;
      a.download = `Camera_${device.name.replace(/\s+/g, '_')}_CH${channel.channel_no}_${stamp}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // silent fallback
    } finally {
      setCapturing(false);
    }
  }, [apiBase, device.id, device.name, channel.channel_no, token]);

  const brandLabel =
    device.brand === 'hikvision'
      ? 'HIK'
      : device.brand === 'rtsp'
        ? 'RTSP'
        : 'DAHUA';

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800 group select-none"
    >
      {/* VIDEO / MJPEG / SNAPSHOT SURFACE */}
      {effectiveMode === 'mp4' && (
        <video
          key={streamSrc}
          ref={videoRef}
          src={streamSrc}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-contain bg-black"
          onLoadedData={() => {
            setLoading(false);
            setHasError(false);
          }}
          onPlaying={() => {
            setLoading(false);
            setHasError(false);
          }}
          onError={() => {
            setLoading(false);
            setHasError(true);
          }}
        />
      )}

      {effectiveMode === 'mjpeg' && (
        <img
          key={streamSrc}
          ref={mjpegRef}
          src={streamSrc}
          alt={channel.name}
          className="w-full h-full object-contain bg-black"
          onLoad={() => {
            setLoading(false);
            setHasError(false);
          }}
          onError={() => {
            setLoading(false);
            setHasError(true);
          }}
        />
      )}

      {effectiveMode === 'snapshot' && snapshotSrc && (
        <img
          src={snapshotSrc}
          alt={channel.name}
          className="w-full h-full object-contain bg-black"
        />
      )}

      {/* TOP OVERLAY BAR */}
      <div className="absolute top-0 inset-x-0 px-2.5 py-1.5 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`inline-block w-2 h-2 rounded-full shrink-0 ${
              hasError
                ? 'bg-red-500'
                : loading
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-emerald-400 animate-pulse'
            }`}
          />
          <span
            className={`text-white font-semibold truncate drop-shadow ${
              compact ? 'text-[11px]' : 'text-xs sm:text-sm'
            }`}
            title={`${device.name} - #${channel.channel_no} ${channel.name}`}
          >
            {compact
              ? `#${channel.channel_no} ${channel.name}`
              : `${device.name} • #${channel.channel_no} ${channel.name}`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!compact && (
            <Tag className="m-0 text-[10px] leading-4 px-1.5 border-0 bg-white/15 text-slate-200 font-mono">
              {brandLabel}
            </Tag>
          )}
          <Tag
            className={`m-0 text-[10px] leading-4 px-1.5 border-0 font-bold ${
              device.is_mock
                ? 'bg-purple-500/80 text-white'
                : effectiveMode === 'snapshot'
                  ? 'bg-sky-500/80 text-white'
                  : 'bg-red-600/90 text-white'
            }`}
          >
            {device.is_mock
              ? 'DEMO'
              : effectiveMode === 'snapshot'
                ? 'LIVE 2s'
                : effectiveMode === 'mjpeg'
                  ? 'MJPEG'
                  : quality === 'main'
                    ? 'LIVE HD'
                    : 'LIVE SD'}
          </Tag>
        </div>
      </div>

      {/* LOADING SPINNER */}
      {loading && !hasError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 text-slate-200 gap-2 z-10 pointer-events-none">
          <Spin size={compact ? 'small' : 'default'} />
          <span className="text-[11px] text-slate-300">
            {tr('Đang kết nối luồng Camera...', 'Connecting stream...', 'ストリーム接続中...')}
          </span>
        </div>
      )}

      {/* ERROR OVERLAY */}
      {hasError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-200 p-3 text-center gap-2 z-20">
          <WarningOutlined className="text-amber-400 text-2xl" />
          <div className={compact ? 'text-[11px] font-semibold' : 'text-xs sm:text-sm font-semibold'}>
            {tr(
              'Không thể phát luồng video từ Camera này',
              'Unable to play stream from this camera',
              'このカメラの映像を再生できません'
            )}
          </div>
          {!compact && (
            <div className="text-[11px] text-slate-400 max-w-md">
              {tr(
                `Kiểm tra IP ${device.ip}, cổng RTSP (${device.rtsp_port || 554}), mật khẩu đầu thu hoặc bấm "Chuyển MJPEG" nếu trình duyệt không hỗ trợ codec H.265.`,
                `Check IP ${device.ip}, RTSP port (${device.rtsp_port || 554}), credentials, or try MJPEG fallback if browser lacks H.265 decoding.`,
                `IP ${device.ip}・RTSPポート(${device.rtsp_port || 554})・パスワードを確認するか、MJPEG切替をお試しください。`
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1">
            <Button size="small" type="primary" icon={<ReloadOutlined />} onClick={handleReload}>
              {tr('Thử lại', 'Retry', '再試行')}
            </Button>
            {!device.is_mock && effectiveMode === 'mp4' && (
              <Button
                size="small"
                onClick={() => {
                  setMode('mjpeg');
                  setHasError(false);
                  setLoading(true);
                }}
              >
                {tr('Chuyển MJPEG', 'Try MJPEG', 'MJPEG切替')}
              </Button>
            )}
            {!device.is_mock && effectiveMode !== 'snapshot' && (
              <Button
                size="small"
                onClick={() => {
                  setMode('snapshot');
                  setHasError(false);
                  setLoading(true);
                }}
              >
                {tr('Ảnh nhanh', 'Snapshot', 'スナップショット')}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* BOTTOM CONTROL BAR (hiện khi di chuột hoặc khi không ở chế độ lưới siêu nhỏ) */}
      <div
        className={`absolute bottom-0 inset-x-0 px-2 py-1.5 bg-gradient-to-t from-black/85 via-black/50 to-transparent flex items-center justify-between gap-1 z-20 transition-opacity duration-200 ${
          compact ? 'opacity-0 group-hover:opacity-100' : 'opacity-95'
        }`}
      >
        <div className="flex items-center gap-1">
          {!device.is_mock && (
            <>
              <Tooltip
                title={
                  quality === 'sub'
                    ? tr('Đang dùng luồng phụ (SD nhẹ) — bấm để chuyển HD nét', 'Sub-stream (SD) — click for HD', 'サブストリーム(SD) — HDへ切替')
                    : tr('Đang dùng luồng chính (HD nét) — bấm để chuyển SD nhẹ', 'Main-stream (HD) — click for SD', 'メインストリーム(HD) — SDへ切替')
                }
              >
                <button
                  type="button"
                  onClick={() => {
                    setQuality((q) => (q === 'sub' ? 'main' : 'sub'));
                    if (effectiveMode === 'snapshot') setMode('mp4');
                    setHasError(false);
                    setLoading(true);
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                    quality === 'main'
                      ? 'bg-indigo-600 text-white border-indigo-400'
                      : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
                  }`}
                >
                  {quality === 'main' ? 'HD' : 'SD'}
                </button>
              </Tooltip>

              {!compact && (
                <Tooltip
                  title={tr(
                    'Chuyển đổi giữa Video fMP4 (mượt) / MJPEG (tương thích cao) / Ảnh nhanh',
                    'Switch Video fMP4 / MJPEG / Fast Snapshot',
                    '映像モード切替 (fMP4 / MJPEG / 静止画)'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMode((m) => (m === 'mp4' ? 'mjpeg' : m === 'mjpeg' ? 'snapshot' : 'mp4'));
                      setHasError(false);
                      setLoading(true);
                    }}
                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-white/15 text-slate-100 border border-white/25 hover:bg-white/25 cursor-pointer"
                  >
                    {effectiveMode === 'mp4' ? 'fMP4' : effectiveMode === 'mjpeg' ? 'MJPEG' : 'IMG'}
                  </button>
                </Tooltip>
              )}
            </>
          )}

          {compact && effectiveMode === 'snapshot' && onOpenFocusModal && (
            <Tooltip title={tr('Mở video mượt 30fps', 'Open smooth 30fps live video', 'ライブ映像を拡大再生')}>
              <button
                type="button"
                onClick={onOpenFocusModal}
                className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1 cursor-pointer"
              >
                <PlayCircleOutlined /> {tr('Video', 'Live', '再生')}
              </button>
            </Tooltip>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Tooltip title={tr('Chụp ảnh & tải xuống', 'Capture & download snapshot', 'スナップショット保存')}>
            <button
              type="button"
              disabled={capturing}
              onClick={handleDownloadSnapshot}
              className="p-1 rounded bg-white/15 hover:bg-white/30 text-white text-xs leading-none cursor-pointer disabled:opacity-50"
            >
              <CameraOutlined />
            </button>
          </Tooltip>

          <Tooltip title={tr('Tải lại luồng', 'Reload stream', '再読み込み')}>
            <button
              type="button"
              onClick={handleReload}
              className="p-1 rounded bg-white/15 hover:bg-white/30 text-white text-xs leading-none cursor-pointer"
            >
              <ReloadOutlined />
            </button>
          </Tooltip>

          {onOpenFocusModal && (
            <Tooltip title={tr('Phóng to kênh này', 'Expand this channel', 'このチャンネルを拡大')}>
              <button
                type="button"
                onClick={onOpenFocusModal}
                className="p-1 rounded bg-white/15 hover:bg-white/30 text-white text-xs leading-none cursor-pointer"
              >
                <ExpandOutlined />
              </button>
            </Tooltip>
          )}

          <Tooltip
            title={
              isFullscreen
                ? tr('Thoát toàn màn hình', 'Exit fullscreen', '全画面終了')
                : tr('Toàn màn hình', 'Fullscreen', '全画面表示')
            }
          >
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="p-1 rounded bg-white/15 hover:bg-white/30 text-white text-xs leading-none cursor-pointer"
            >
              {isFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
            </button>
          </Tooltip>
        </div>
      </div>
    </div>
  );
};

export default CameraLivePlayer;
