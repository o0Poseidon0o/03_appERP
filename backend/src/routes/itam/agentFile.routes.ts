import { Router, Request, Response } from "express";
import fs from "fs";
import path from "path";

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

function detectServerHost(req: Request): string {
  const envIp = (process.env.SERVER_IP || "").trim();
  if (envIp && envIp !== "auto") return envIp;

  const forwardedHost = (req.headers["x-forwarded-host"] as string) || "";
  const rawHost = (forwardedHost.split(",")[0] || req.headers.host || "").trim();
  if (rawHost) {
    const cleanHost = rawHost.replace(/:\d+$/, "");
    if (cleanHost && cleanHost !== "localhost" && cleanHost !== "127.0.0.1" && cleanHost !== "backend") {
      return cleanHost;
    }
  }
  return DEFAULT_IP_PLACEHOLDER;
}

/**
 * GET /api/agent-files/:filename (và proxy từ Nginx /agent/:filename)
 * Tự động nhúng SERVER_IP, API_PORT, WEB_PORT, AGENT_SECRET_KEY của máy chủ hiện tại vào bộ cài Agent.
 */
router.get("/:filename", (req: Request, res: Response) => {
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

    const serverHost = detectServerHost(req);
    const apiPort = (process.env.API_PORT || process.env.PORT || "3000").trim();
    const webPort = (process.env.WEB_PORT || "90").trim();
    const agentSecret = (
      process.env.AGENT_SECRET_KEY ||
      process.env.AGENT_API_KEY ||
      DEFAULT_SECRET_PLACEHOLDER
    ).trim();

    // 1. Thay địa chỉ IP máy chủ gốc -> IP máy chủ hiện tại
    content = content.split(DEFAULT_IP_PLACEHOLDER).join(serverHost);

    // 2. Thay Secret Key đồng bộ Agent -> Key của máy chủ hiện tại
    if (agentSecret && agentSecret !== DEFAULT_SECRET_PLACEHOLDER) {
      content = content.split(DEFAULT_SECRET_PLACEHOLDER).join(agentSecret);
    }

    // 3. Nếu người triển khai đổi cổng Web (khác 90) hoặc cổng API (khác 3000)
    if (webPort !== "90") {
      content = content
        .replace(/set\s+"WEB_PORT=90"/g, `set "WEB_PORT=${webPort}"`)
        .replace(/WEB_PORT="90"/g, `WEB_PORT="${webPort}"`)
        .replace(/:90\/agent\//g, `:${webPort}/agent/`)
        .replace(/:90\/api\//g, `:${webPort}/api/`)
        .replace(new RegExp(`http://${serverHost.replace(/\./g, "\\.")}:90`, "g"), `http://${serverHost}:${webPort}`);
    }
    if (apiPort !== "3000") {
      content = content
        .replace(/\$ServerPort\s*=\s*"3000"/g, `$ServerPort = "${apiPort}"`)
        .replace(/ServerPort\s*=\s*"3000"/g, `ServerPort = "${apiPort}"`)
        .replace(/SERVER_PORT="3000"/g, `SERVER_PORT="${apiPort}"`)
        .replace(/:3000\/api\//g, `:${apiPort}/api/`);
    }

    // 4. Chuẩn hóa xuống dòng: CRLF cho Windows (.bat/.vbs/.ps1), LF thuần cho Linux (.sh)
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
