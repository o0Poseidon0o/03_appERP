import { Router, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { getSystemConfig, parseServerAddress } from "../../services/systemConfig.service";

const router = Router();

const ALLOWED_AGENT_FILES: Record<string, { subdir: "windows" | "ubuntu"; isWindows: boolean; mime: string }> = {
  "powershell_phancung.ps1": { subdir: "windows", isWindows: true, mime: "text/plain; charset=utf-8" },
  "vbscript_phancung.vbs": { subdir: "windows", isWindows: true, mime: "text/plain; charset=utf-8" },
  "cai_dat_tu_dong_windows.bat": { subdir: "windows", isWindows: true, mime: "text/plain; charset=utf-8" },
  "cai_dat_win7_win8.bat": { subdir: "windows", isWindows: true, mime: "text/plain; charset=utf-8" },
  "chay_agent_windows.bat": { subdir: "windows", isWindows: true, mime: "text/plain; charset=utf-8" },
  "sua_wmi.bat": { subdir: "windows", isWindows: true, mime: "text/plain; charset=utf-8" },
  "ubuntu_agent.sh": { subdir: "ubuntu", isWindows: false, mime: "text/x-shellscript; charset=utf-8" },
  "cai_dat_tu_dong_ubuntu.sh": { subdir: "ubuntu", isWindows: false, mime: "text/x-shellscript; charset=utf-8" },
};

const DEFAULT_IP_PLACEHOLDER = "192.168.20.17";
const DEFAULT_URL_PLACEHOLDER = "http://192.168.20.17:90";
const DEFAULT_SECRET_PLACEHOLDER = "@Towa2026!#Secure_Agent_998811_AbCdEf";

function resolveAgentTemplatePath(filename: string, subdir: "windows" | "ubuntu"): string | null {
  const candidates = [
    path.join(process.cwd(), "agent_templates", subdir, filename),
    path.resolve(process.cwd(), "..", "agents", subdir, filename),
    path.join(process.cwd(), "agent_templates", filename),
    path.resolve(process.cwd(), "..", "fontend", "public", "agent", filename),
    path.resolve(process.cwd(), "..", filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function resolveRequestOrigin(req: Request, fallbackWebPort: string): string | null {
  const forwardedProto = ((req.headers["x-forwarded-proto"] as string) || "").split(",")[0].trim();
  const proto = forwardedProto === "https" ? "https" : req.protocol === "https" ? "https" : "http";
  const forwardedHost = ((req.headers["x-forwarded-host"] as string) || "").split(",")[0].trim();
  const rawHost = forwardedHost || (req.headers.host || "").trim();
  if (!rawHost) return null;

  const cleanHost = rawHost.replace(/:\d+$/, "");
  if (!cleanHost || cleanHost === "localhost" || cleanHost === "127.0.0.1" || cleanHost === "backend") {
    return null;
  }
  if (rawHost.includes(":")) {
    return `${proto}://${rawHost}`;
  }
  if (proto === "https" || fallbackWebPort === "80" || fallbackWebPort === "443") {
    return `${proto}://${cleanHost}`;
  }
  return `${proto}://${cleanHost}:${fallbackWebPort}`;
}

/**
 * GET /api/agent-files/:filename (và proxy từ Nginx /agent/:filename)
 * Tự động nhúng Public URL (LAN IP hoặc VPS Domain/HTTPS), Cổng và Secret Key từ cấu hình động vào bộ cài Agent.
 */
router.get("/:filename", async (req: Request, res: Response) => {
  const filename = String(req.params.filename || "");
  const meta = ALLOWED_AGENT_FILES[filename];

  if (!meta) {
    return res.status(404).send("Agent file not found");
  }

  const filePath = resolveAgentTemplatePath(filename, meta.subdir);
  if (!filePath) {
    return res.status(404).send(`Template file missing on server: ${filename}`);
  }

  try {
    let content = fs.readFileSync(filePath, "utf8");
    const cfg = await getSystemConfig();

    const queryServer = typeof req.query.server === "string" ? req.query.server.trim() : "";
    const reqOrigin = resolveRequestOrigin(req, cfg.webPort || "90");

    // Ưu tiên: ?server= -> Cấu hình SuperAdmin đã chủ động lưu trên Web -> Địa chỉ thật trình duyệt đang mở (VD: http://192.168.20.17:90) -> .env
    let chosenRawUrl = queryServer;
    if (!chosenRawUrl && cfg.hasCustomPublicUrl && cfg.publicUrl) {
      chosenRawUrl = cfg.publicUrl;
    }
    if (!chosenRawUrl && reqOrigin) {
      chosenRawUrl = reqOrigin;
    }
    if (!chosenRawUrl) {
      chosenRawUrl = cfg.publicUrl;
    }

    const parsed = parseServerAddress(chosenRawUrl || DEFAULT_URL_PLACEHOLDER, cfg.webPort || "90");
    const publicUrl = parsed.publicUrl;
    const serverHost = parsed.host || DEFAULT_IP_PLACEHOLDER;
    const webPort = parsed.port || cfg.webPort || "90";
    // Nếu đang chạy VPS HTTPS hoặc người dùng để trống apiPort -> Agent đồng bộ thẳng qua publicUrl (cổng 443/80/90)
    const apiPort =
      parsed.protocol === "https" || cfg.deploymentMode === "vps"
        ? ""
        : (cfg.apiPort || "3000").trim();
    const agentSecret = (cfg.agentSecretKey || DEFAULT_SECRET_PLACEHOLDER).trim();

    // 1. Thay URL mặc định đầy đủ trước (hỗ trợ cả http://IP:90 lẫn https://domain.com)
    content = content.split(DEFAULT_URL_PLACEHOLDER).join(publicUrl);

    // 2. Thay địa chỉ IP/Host mặc định
    content = content.split(DEFAULT_IP_PLACEHOLDER).join(serverHost);

    // 3. Thay Secret Key đồng bộ Agent
    if (agentSecret && agentSecret !== DEFAULT_SECRET_PLACEHOLDER) {
      content = content.split(DEFAULT_SECRET_PLACEHOLDER).join(agentSecret);
    }

    // 4. Cập nhật cổng Web & cổng API (hoặc rỗng nếu chạy HTTPS/VPS qua Reverse Proxy)
    if (webPort !== "90") {
      content = content
        .replace(/set\s+"WEB_PORT=90"/g, `set "WEB_PORT=${webPort}"`)
        .replace(/WEB_PORT="90"/g, `WEB_PORT="${webPort}"`)
        .replace(/\$FallbackPort\s*=\s*"90"/g, `$FallbackPort   = "${webPort}"`)
        .replace(/FallbackPort\s*=\s*"90"/g, `FallbackPort   = "${webPort}"`)
        .replace(/:90\/agent\//g, `:${webPort}/agent/`)
        .replace(/:90\/api\//g, `:${webPort}/api/`);
    }

    if (apiPort !== "3000") {
      content = content
        .replace(/\$ServerPort\s*=\s*"3000"/g, `$ServerPort     = "${apiPort}"`)
        .replace(/ServerPort\s*=\s*"3000"/g, `ServerPort     = "${apiPort}"`)
        .replace(/export\s+SERVER_PORT="3000"/g, `export SERVER_PORT="${apiPort}"`)
        .replace(/SERVER_PORT="3000"/g, `SERVER_PORT="${apiPort}"`);
    }

    // 5. Chuẩn hóa xuống dòng: CRLF cho Windows (.bat/.vbs/.ps1), LF thuần cho Linux (.sh)
    if (meta.isWindows) {
      content = content.replace(/\r?\n/g, "\r\n");
    } else {
      content = content.replace(/\r\n/g, "\n");
    }

    res.setHeader("Content-Type", meta.mime);
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.send(content);
  } catch (err: any) {
    console.error(`[AgentFile] Lỗi đọc/render file ${filename}:`, err);
    return res.status(500).send("Internal server error reading agent template");
  }
});

export default router;
