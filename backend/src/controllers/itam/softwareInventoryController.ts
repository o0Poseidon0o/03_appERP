import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { normalizeAndDedupeSoftwareList } from "../../utils/softwareNormalizer";

// Danh sách công cụ Crack / P2P / VPN vượt tường lửa bị cấm mặc định
const DEFAULT_BLACKLIST_PATTERNS = [
  /uTorrent/i,
  /BitTorrent/i,
  /qBittorrent/i,
  /KMSPico/i,
  /KMSAuto/i,
  /HEU\s*KMS/i,
  /\bAAct\b/i,
  /Re-Loader/i,
  /KRT\s*Club/i,
  /IDM\s*Trial\s*Reset/i,
  /Adobe\s*GenP/i,
  /CCMaker/i,
  /\bKeygen\b/i,
  /Cheat\s*Engine/i,
  /Psiphon/i,
  /SoftEther\s*VPN/i,
  /Radmin\s*VPN/i,
  /Hamachi/i,
];

// Danh mục phần mềm thương mại trả phí phổ biến (nếu cài mà không có Key/Policy -> cảnh báo chưa có bản quyền)
const KNOWN_COMMERCIAL_PATTERNS = [
  /^Kaspersky/i,
  /^(ESET|Bitdefender|Norton|Symantec|McAfee|Trend Micro|Bkav Pro)/i,
  /^(Microsoft Office|Microsoft 365|Office 365|Microsoft Project|Microsoft Visio)/i,
  /^(Autodesk|AutoCAD|Revit|Inventor|3ds Max|Maya|Navisworks)/i,
  /^Adobe\s+(Photoshop|Illustrator|Premiere|After Effects|InDesign|Acrobat\s+(Pro|DC|Standard)|Lightroom|Audition|Animate|Dreamweaver|XD)/i,
  /^(SOLIDWORKS|SketchUp\s+Pro|CorelDRAW|Rhinoceros|Rhino\s+\d|Lumion|V-Ray|Enscape|CATIA|Siemens\s+NX|Mastercam|ANSYS|MATLAB|ZWCAD|GstarCAD)/i,
  /^(Internet Download Manager|WinRAR|Foxit\s+(PDF\s+)?Editor|Foxit\s+PhantomPDF|Nitro\s+Pro|Navicat|VMware\s+Workstation|Beyond\s+Compare|UltraEdit|JetBrains|IntelliJ\s+IDEA\s+Ultimate|PyCharm\s+Professional|WebStorm|DataGrip|TeamViewer|MISA|Fast\s+Accounting)/i,
];

// Danh mục phần mềm miễn phí / mã nguồn mở phổ biến
const KNOWN_FREEWARE_PATTERNS = [
  /^(Google Chrome|Mozilla Firefox|Microsoft Edge|Cốc Cốc|CocCoc|Brave|Opera)/i,
  /^(7-Zip|PeaZip|Visual Studio Code|Notepad\+\+|Git\b|Python\b|Node\.js|Java\b|Docker|Postman|DBeaver|HeidiSQL|PuTTY|WinSCP|FileZilla)/i,
  /^(Zalo|Telegram|Microsoft Teams|Zoom|Skype|Viber|WhatsApp|Slack|Discord)/i,
  /^(UniKey|EVKey|VLC|Foxit\s+(PDF\s+)?Reader|Adobe\s+Acrobat\s+Reader|Adobe\s+Reader|LibreOffice|OpenOffice|GIMP|Inkscape|Blender|OBS\s+Studio|UltraViewer|AnyDesk|ShareX|Greenshot|Everything|WinMerge|OpenVPN|WireGuard|Tailscale)/i,
];

const ensureDefaultPolicies = async () => {
  try {
    // 1. Tự động dọn các bản ghi Add-in rác cũ trong bảng InstalledSoftware
    await prisma.installedSoftware.deleteMany({
      where: {
        OR: [
          { name: { contains: "Meeting Add-in", mode: "insensitive" } },
          { name: { contains: "Add-in for Microsoft", mode: "insensitive" } },
        ],
      },
    });

    // 2. Đảm bảo có sẵn danh mục phần mềm chính (với totalSeats = 0, chỉ tính số lượng khi người dùng nhập Key thực tế)
    const defaultPolicies = [
      {
        name: "Hệ điều hành Windows (Windows 7 / 10 / 11 / Server)",
        matchKeyword: "^Windows ",
        category: "LICENSED",
        totalSeats: 0,
        publisher: "Microsoft Corporation",
        note: "Quản lý Key bản quyền Hệ điều hành Windows (OEM / Retail / MAK / KMS) trên máy người dùng",
      },
      {
        name: "Kaspersky Endpoint Security",
        matchKeyword: "Kaspersky",
        category: "LICENSED",
        totalSeats: 0,
        publisher: "Kaspersky",
        note: "Bản quyền phần mềm diệt virus Kaspersky cho máy trạm & Server",
      },
      {
        name: "Microsoft Office / Microsoft 365",
        matchKeyword: "^(Microsoft Office|Microsoft 365|Office 365)",
        category: "LICENSED",
        totalSeats: 0,
        publisher: "Microsoft Corporation",
        note: "Bản quyền bộ ứng dụng văn phòng Microsoft Office / M365",
      },
      {
        name: "Autodesk AutoCAD",
        matchKeyword: "^(Autodesk )?AutoCAD",
        category: "LICENSED",
        totalSeats: 0,
        publisher: "Autodesk",
        note: "Bản quyền thiết kế kỹ thuật AutoCAD",
      },
      {
        name: "Phần mềm Torrent (uTorrent / BitTorrent / qBittorrent)",
        matchKeyword: "uTorrent|BitTorrent|qBittorrent",
        category: "BLACKLIST",
        totalSeats: 0,
        publisher: "Various",
        note: "Cấm sử dụng phần mềm P2P Torrent gây nghẽn băng thông và rủi ro mã độc",
      },
      {
        name: "Công cụ Crack / Active lậu (KMSPico / KMSAuto / HEU KMS / Cheat Engine)",
        matchKeyword: "KMSPico|KMSAuto|HEU\\s*KMS|\\bAAct\\b|Re-Loader|KRT\\s*Club|IDM\\s*Trial\\s*Reset|Adobe\\s*GenP|Cheat\\s*Engine",
        category: "BLACKLIST",
        totalSeats: 0,
        publisher: "Unknown",
        note: "Công cụ bẻ khóa / crack tiềm ẩn Trojan/Ransomware nguy hiểm",
      },
    ];

    for (const dp of defaultPolicies) {
      await prisma.softwarePolicy.upsert({
        where: { name: dp.name },
        update: {},
        create: dp,
      });
    }

    // 3. Nếu các policy mặc định cũ chưa có Key nào nhưng đang bị gán số 50/10 mẫu -> đưa về 0
    const existingLicensed = await prisma.softwarePolicy.findMany({
      where: { category: "LICENSED" },
      include: { keys: true },
    });
    for (const pol of existingLicensed) {
      if (
        pol.keys.length === 0 &&
        pol.totalSeats > 0 &&
        (pol.note?.includes("Bản quyền bộ ứng dụng văn phòng") ||
          pol.note?.includes("Bản quyền phần mềm diệt virus Kaspersky") ||
          pol.note?.includes("Bản quyền thiết kế kỹ thuật AutoCAD"))
      ) {
        await prisma.softwarePolicy.update({
          where: { id: pol.id },
          data: {
            totalSeats: 0,
            matchKeyword: pol.name.includes("Office")
              ? "^(Microsoft Office|Microsoft 365|Office 365)"
              : pol.name.includes("Kaspersky")
              ? "Kaspersky"
              : pol.matchKeyword,
          },
        });
      }
    }
  } catch {
    // Bỏ qua nếu bảng chưa được migrate trên DB
  }
};

const matchPolicyKeyword = (softwareName: string, matchKeyword: string): boolean => {
  if (!softwareName || !matchKeyword) return false;
  // Không bao giờ khớp các gói Add-in / Plugin phụ vào bản quyền phần mềm chính
  if (/\b(Add-in|Plugin|Helper|Connector|MUI|Proofing)\b/i.test(softwareName)) {
    return false;
  }
  try {
    return new RegExp(matchKeyword, "i").test(softwareName);
  } catch {
    return softwareName.toLowerCase().includes(matchKeyword.toLowerCase());
  }
};

const isWindowsOsPolicy = (pol: { name?: string; matchKeyword?: string }): boolean => {
  return /Windows/i.test(pol.matchKeyword || "") || /Hệ điều hành Windows/i.test(pol.name || "");
};

const isKnownCommercialSoftware = (name: string): boolean => {
  return KNOWN_COMMERCIAL_PATTERNS.some((rx) => rx.test(name));
};

const isKnownFreewareSoftware = (name: string): boolean => {
  return KNOWN_FREEWARE_PATTERNS.some((rx) => rx.test(name));
};

const findLocalLicenseForSoftware = (
  customSpecs: any,
  softwareName: string,
  matchKeyword?: string
): { status: string; statusText: string; channel?: string; partialKey?: string } | null => {
  if (!customSpecs) return null;

  if (/Windows/i.test(softwareName) || /Windows/i.test(matchKeyword || "")) {
    const osLic = customSpecs.osLicense;
    if (osLic) {
      return {
        status: osLic.isSuspectedCrack ? "SUSPECTED_CRACK" : osLic.status || "UNKNOWN",
        statusText: osLic.statusText || osLic.crackEvidence || osLic.status || "",
        channel: osLic.channel,
        partialKey: osLic.partialKey ? `*****-${osLic.partialKey}` : undefined,
      };
    }
  }

  const scanned: any[] = Array.isArray(customSpecs.softwareLicenses)
    ? customSpecs.softwareLicenses
    : [];

  for (const item of scanned) {
    const sName = String(item?.softwareName || "");
    if (!sName) continue;
    const isDirect =
      sName.toLowerCase() === softwareName.toLowerCase() ||
      (matchKeyword ? matchPolicyKeyword(sName, matchKeyword) : false) ||
      (/Kaspersky/i.test(softwareName) && /Kaspersky/i.test(sName)) ||
      (/(Office|Microsoft 365)/i.test(softwareName) && /(Office|365)/i.test(sName)) ||
      (/AutoCAD/i.test(softwareName) && /AutoCAD/i.test(sName));

    if (isDirect) {
      return {
        status: String(item.status || "UNKNOWN"),
        statusText: String(item.statusText || item.status || ""),
        channel: item.channel,
        partialKey: item.partialKey,
      };
    }
  }

  if (/(Office|Microsoft 365)/i.test(softwareName) && customSpecs.officeLicense) {
    const off = customSpecs.officeLicense;
    return {
      status: off.isSuspectedCrack ? "SUSPECTED_CRACK" : off.status || "UNKNOWN",
      statusText: off.statusText || off.crackEvidence || off.status || "",
      channel: off.channel,
      partialKey: off.partialKey ? `*****-${off.partialKey}` : undefined,
    };
  }

  return null;
};

const findPiracyAlertsForSoftware = (
  customSpecs: any,
  softwareName: string,
  matchKeyword?: string
): Array<{ software: string; severity: string; type: string; evidence: string }> => {
  const alerts: any[] = Array.isArray(customSpecs?.piracyAlerts) ? customSpecs.piracyAlerts : [];
  return alerts.filter((a) => {
    const target = String(a?.software || "");
    if (!target) return false;
    if (target.toLowerCase() === softwareName.toLowerCase()) return true;
    if (matchKeyword && matchPolicyKeyword(target, matchKeyword)) return true;
    if (/Kaspersky/i.test(softwareName) && /Kaspersky/i.test(target)) return true;
    if (/(Office|Microsoft 365)/i.test(softwareName) && /(Office|365|Windows)/i.test(target)) return true;
    if (/AutoCAD/i.test(softwareName) && /AutoCAD|Autodesk/i.test(target)) return true;
    if (/Adobe|Photoshop|Illustrator|Acrobat/i.test(softwareName) && /Adobe/i.test(target)) return true;
    if (/Internet Download Manager|\bIDM\b/i.test(softwareName) && /IDM|Download Manager/i.test(target)) return true;
    if (/CorelDRAW/i.test(softwareName) && /Corel/i.test(target)) return true;
    if (/Windows/i.test(softwareName) && /Windows/i.test(target)) return true;
    return false;
  });
};

interface InstalledAssetMatch {
  assetId: string;
  assetName: string;
  ipAddress: string | null;
  domainUser: string | null;
  departmentName: string | null;
  version: string;
  matchedSoftwareName: string;
  localLicenseStatus: string | null;
  localLicenseText: string | null;
}

const getInstalledAssetMapForPolicy = (
  policy: { id: string; name: string; matchKeyword: string },
  allAssets: Array<{
    id: string;
    name: string;
    osName: string | null;
    ipAddress: string | null;
    domainUser: string | null;
    customSpecs: any;
    department: { id: string; name: string } | null;
    softwares: Array<{ name: string; version: string | null }>;
  }>
): Map<string, InstalledAssetMatch> => {
  const map = new Map<string, InstalledAssetMatch>();
  const isWinPol = isWindowsOsPolicy(policy);

  for (const asset of allAssets) {
    if (isWinPol) {
      if (/Windows/i.test(asset.osName || "")) {
        const localLic = findLocalLicenseForSoftware(asset.customSpecs, asset.osName || "Windows", policy.matchKeyword);
        map.set(asset.id, {
          assetId: asset.id,
          assetName: asset.name,
          ipAddress: asset.ipAddress,
          domainUser: asset.domainUser,
          departmentName: asset.department?.name || null,
          version: asset.osName || "Windows",
          matchedSoftwareName: asset.osName || "Windows",
          localLicenseStatus: localLic?.status || null,
          localLicenseText: localLic?.statusText || null,
        });
      }
      continue;
    }

    const matchedSw = asset.softwares.find(
      (sw) =>
        sw.name.toLowerCase() === policy.name.toLowerCase() ||
        matchPolicyKeyword(sw.name, policy.matchKeyword)
    );
    if (matchedSw) {
      const localLic = findLocalLicenseForSoftware(asset.customSpecs, matchedSw.name, policy.matchKeyword);
      map.set(asset.id, {
        assetId: asset.id,
        assetName: asset.name,
        ipAddress: asset.ipAddress,
        domainUser: asset.domainUser,
        departmentName: asset.department?.name || null,
        version: matchedSw.version || "",
        matchedSoftwareName: matchedSw.name,
        localLicenseStatus: localLic?.status || null,
        localLicenseText: localLic?.statusText || null,
      });
    }
  }
  return map;
};

// 1. API TỔNG HỢP: Lấy danh sách tất cả phần mềm & Đối chiếu Bản quyền / Crack / Key ERP
// GET /api/itam/software/inventory
export const getSoftwareInventory = async (req: Request, res: Response) => {
  try {
    await ensureDefaultPolicies();

    const [inventory, allInstalls, policies, allAssets] = await Promise.all([
      prisma.installedSoftware.groupBy({
        by: ["name", "publisher"],
        _count: { assetId: true },
        orderBy: { _count: { assetId: "desc" } },
      }),
      prisma.installedSoftware.findMany({
        select: { name: true, publisher: true, assetId: true },
      }),
      prisma.softwarePolicy
        .findMany({
          include: {
            keys: {
              include: { assignments: true },
            },
          },
        })
        .catch(() => [] as any[]),
      prisma.asset.findMany({
        select: { id: true, name: true, customSpecs: true },
      }),
    ]);

    // Map assetId -> asset info (for crack / local license lookup)
    const assetSpecsMap = new Map<string, { name: string; customSpecs: any }>();
    for (const a of allAssets) {
      assetSpecsMap.set(a.id, { name: a.name, customSpecs: a.customSpecs });
    }

    // Map "name|||publisher" -> Set<assetId>
    const swAssetsMap = new Map<string, Set<string>>();
    for (const inst of allInstalls) {
      const k = `${inst.name}|||${inst.publisher || ""}`;
      if (!swAssetsMap.has(k)) swAssetsMap.set(k, new Set<string>());
      swAssetsMap.get(k)!.add(inst.assetId);
    }

    const formattedData = inventory.map((item) => {
      const matchedPolicy = policies.find(
        (pol) =>
          pol.name.toLowerCase() === item.name.toLowerCase() ||
          matchPolicyKeyword(item.name, pol.matchKeyword)
      );

      const isDefaultBlacklisted = DEFAULT_BLACKLIST_PATTERNS.some((rx) => rx.test(item.name));
      const isCommercial = isKnownCommercialSoftware(item.name);
      const isFreeware = isKnownFreewareSoftware(item.name);

      const installedAssetIds = Array.from(
        swAssetsMap.get(`${item.name}|||${item.publisher || ""}`) || []
      );

      // Đối chiếu những máy đang cài phần mềm này đã được gán Key ERP chưa
      const policyAssignedAssetSet = new Set<string>();
      let policyInfo: any = null;

      if (matchedPolicy) {
        const activeKeys = (matchedPolicy.keys || []).filter((k: any) => k.status !== "REVOKED");
        for (const k of activeKeys) {
          for (const a of k.assignments || []) {
            policyAssignedAssetSet.add(a.assetId);
          }
        }
        const keyTotalSeats = activeKeys.reduce((sum: number, k: any) => sum + (Number(k.maxSeats) || 0), 0);
        const assignedKeyCount = policyAssignedAssetSet.size;
        const effectiveSeats = keyTotalSeats > 0 ? keyTotalSeats : matchedPolicy.totalSeats;

        policyInfo = {
          id: matchedPolicy.id,
          name: matchedPolicy.name,
          matchKeyword: matchedPolicy.matchKeyword,
          category: matchedPolicy.category, // LICENSED | BLACKLIST | FREE
          totalSeats: effectiveSeats,
          keyCount: activeKeys.length,
          assignedKeyCount,
          note: matchedPolicy.note,
        };
      } else if (isDefaultBlacklisted) {
        policyInfo = {
          id: null,
          name: item.name,
          matchKeyword: item.name,
          category: "BLACKLIST",
          totalSeats: 0,
          keyCount: 0,
          assignedKeyCount: 0,
          note: "Phần mềm / công cụ Crack nằm trong danh sách cấm mặc định",
        };
      }

      const licensedAssignedCount = installedAssetIds.filter((aid) =>
        policyAssignedAssetSet.has(aid)
      ).length;
      const unassignedInstalledCount = Math.max(0, item._count.assetId - licensedAssignedCount);

      // Kiểm tra dấu hiệu Crack / Lậu / Trial hết hạn từ Agent trên các máy đang cài
      let piracySuspectedCount = 0;
      const piracyEvidences: string[] = [];
      for (const aid of installedAssetIds) {
        const aInfo = assetSpecsMap.get(aid);
        if (!aInfo?.customSpecs) continue;
        const localLic = findLocalLicenseForSoftware(
          aInfo.customSpecs,
          item.name,
          matchedPolicy?.matchKeyword
        );
        const pAlerts = findPiracyAlertsForSoftware(
          aInfo.customSpecs,
          item.name,
          matchedPolicy?.matchKeyword
        );

        const isCrack =
          localLic?.status === "SUSPECTED_CRACK" ||
          pAlerts.some((a) => a.severity === "HIGH");
        const isTrialExpired =
          localLic?.status === "EXPIRED" || localLic?.status === "TRIAL";

        if (isCrack) {
          piracySuspectedCount++;
          const ev =
            pAlerts[0]?.evidence || localLic?.statusText || "Phát hiện dấu hiệu Crack / KMS giả";
          if (piracyEvidences.length < 5) {
            piracyEvidences.push(`${aInfo.name}: ${ev}`);
          }
        } else if (isTrialExpired && !policyAssignedAssetSet.has(aid)) {
          piracySuspectedCount++;
          if (piracyEvidences.length < 5) {
            piracyEvidences.push(`${aInfo.name}: ${localLic?.statusText || "Bản dùng thử / hết hạn"}`);
          }
        }
      }

      // Phân loại mức độ tuân thủ bản quyền rõ ràng (phân biệt thật vs lậu/chưa bản quyền)
      let complianceStatus:
        | "CRACK_OR_BLACKLIST"
        | "PIRACY_SUSPECTED"
        | "OVER_LICENSED"
        | "UNLICENSED_COMMERCIAL"
        | "UNMATCHED_INSTALLS"
        | "COMPLIANT"
        | "FREEWARE"
        | "UNCLASSIFIED" = "UNCLASSIFIED";
      let complianceReason = "Chưa phân loại bản quyền";

      if (policyInfo?.category === "BLACKLIST" || isDefaultBlacklisted) {
        complianceStatus = "CRACK_OR_BLACKLIST";
        complianceReason = policyInfo?.note || "Phần mềm cấm / Công cụ Crack";
      } else if (piracySuspectedCount > 0) {
        complianceStatus = "PIRACY_SUSPECTED";
        complianceReason = `Phát hiện ${piracySuspectedCount} máy nghi vấn Crack / Dùng thử hết hạn`;
      } else if (policyInfo?.category === "FREE") {
        complianceStatus = "FREEWARE";
        complianceReason = "Phần mềm miễn phí (Đã phê duyệt)";
      } else if (policyInfo?.category === "LICENSED") {
        const seats = policyInfo.totalSeats || 0;
        if (seats === 0) {
          complianceStatus = "UNLICENSED_COMMERCIAL";
          complianceReason = `Phần mềm trả phí đang cài trên ${item._count.assetId} máy nhưng chưa nhập Key bản quyền`;
        } else if (item._count.assetId > seats) {
          complianceStatus = "OVER_LICENSED";
          complianceReason = `Cài vượt ${item._count.assetId - seats} máy so với ${seats} bản quyền đã mua`;
        } else if (policyInfo.keyCount > 0 && unassignedInstalledCount > 0) {
          complianceStatus = "UNMATCHED_INSTALLS";
          complianceReason = `Có ${unassignedInstalledCount}/${item._count.assetId} máy đang cài nhưng chưa đối chiếu gán Key`;
        } else {
          complianceStatus = "COMPLIANT";
          complianceReason = `Đủ bản quyền (${item._count.assetId}/${seats} máy)`;
        }
      } else if (isCommercial) {
        complianceStatus = "UNLICENSED_COMMERCIAL";
        complianceReason = "Phần mềm thương mại trả phí — chưa khai báo License / Key trong ERP";
      } else if (isFreeware) {
        complianceStatus = "FREEWARE";
        complianceReason = "Phần mềm miễn phí / Mã nguồn mở phổ biến";
      }

      return {
        name: item.name,
        publisher: item.publisher || "Unknown",
        installCount: item._count.assetId,
        licensedAssignedCount,
        unassignedInstalledCount,
        piracySuspectedCount,
        piracyEvidences,
        isKnownCommercial: isCommercial,
        isKnownFreeware: isFreeware,
        complianceStatus,
        complianceReason,
        policy: policyInfo,
      };
    });

    return res.status(200).json({
      status: "success",
      totalUniqueSoftware: inventory.length,
      data: formattedData,
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// 2. API CHI TIẾT: Xem phần mềm X đang cài trên những máy nào + Đối chiếu Key ERP + Trạng thái Crack/Bản quyền trên từng máy
// GET /api/itam/software/detail?name=Kaspersky%20Endpoint%20Security
export const getSoftwareInstallations = async (req: Request, res: Response) => {
  try {
    const { name } = req.query;

    if (!name || typeof name !== "string") {
      return res
        .status(400)
        .json({ message: "Vui lòng cung cấp tên phần mềm (query param: name)" });
    }

    const [installations, policies] = await Promise.all([
      prisma.installedSoftware.findMany({
        where: { name: { equals: name } },
        select: {
          version: true,
          publisher: true,
          installDate: true,
          asset: {
            select: {
              id: true,
              name: true,
              domainUser: true,
              modelName: true,
              manufacturer: true,
              ipAddress: true,
              serialNumber: true,
              customSpecs: true,
              department: { select: { id: true, name: true } },
              factory: { select: { id: true, name: true } },
              users: { select: { id: true, fullName: true, email: true } },
              licenseAssignments: {
                include: {
                  licenseKey: {
                    include: { policy: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { asset: { name: "asc" } },
      }),
      prisma.softwarePolicy.findMany({
        include: {
          keys: {
            where: { status: { not: "REVOKED" } },
            include: { assignments: true },
          },
        },
      }),
    ]);

    const matchedPolicy = policies.find(
      (pol) =>
        pol.name.toLowerCase() === name.toLowerCase() ||
        matchPolicyKeyword(name, pol.matchKeyword)
    );

    const isBlacklist =
      matchedPolicy?.category === "BLACKLIST" ||
      DEFAULT_BLACKLIST_PATTERNS.some((rx) => rx.test(name));
    const isCommercial = matchedPolicy?.category === "LICENSED" || isKnownCommercialSoftware(name);
    const isFree = matchedPolicy?.category === "FREE" || (!isCommercial && isKnownFreewareSoftware(name));

    const availableKeys = matchedPolicy
      ? matchedPolicy.keys
          .map((k) => ({
            id: k.id,
            licenseKey: k.licenseKey,
            keyType: k.keyType,
            maxSeats: k.maxSeats,
            assignedCount: k.assignments.length,
            remainingSeats: Math.max(0, (k.maxSeats || 1) - k.assignments.length),
            expiredAt: k.expiredAt,
          }))
          .filter((k) => k.remainingSeats > 0)
      : [];

    const enriched = installations.map((inst) => {
      const asset = inst.asset;
      const allAssigns = asset.licenseAssignments || [];
      const matchedAssignments = matchedPolicy
        ? allAssigns
            .filter((la) => la.licenseKey?.policyId === matchedPolicy.id)
            .map((la) => ({
              assignmentId: la.id,
              keyId: la.keyId,
              licenseKey: la.licenseKey.licenseKey,
              keyType: la.licenseKey.keyType,
              expiredAt: la.licenseKey.expiredAt,
              status: la.licenseKey.status,
            }))
        : [];

      const localLicense = findLocalLicenseForSoftware(
        asset.customSpecs,
        name,
        matchedPolicy?.matchKeyword
      );
      const piracyAlerts = findPiracyAlertsForSoftware(
        asset.customSpecs,
        name,
        matchedPolicy?.matchKeyword
      );

      let complianceStatus:
        | "BLACKLIST"
        | "PIRACY_SUSPECTED"
        | "TRIAL_OR_EXPIRED"
        | "LICENSED_VERIFIED"
        | "UNASSIGNED_KEY"
        | "FREEWARE"
        | "UNCLASSIFIED" = "UNCLASSIFIED";

      if (isBlacklist) {
        complianceStatus = "BLACKLIST";
      } else if (
        localLicense?.status === "SUSPECTED_CRACK" ||
        piracyAlerts.some((a) => a.severity === "HIGH")
      ) {
        complianceStatus = "PIRACY_SUSPECTED";
      } else if (localLicense?.status === "EXPIRED" || localLicense?.status === "TRIAL") {
        complianceStatus = "TRIAL_OR_EXPIRED";
      } else if (matchedAssignments.length > 0) {
        complianceStatus = "LICENSED_VERIFIED";
      } else if (isCommercial) {
        complianceStatus = "UNASSIGNED_KEY";
      } else if (isFree) {
        complianceStatus = "FREEWARE";
      }

      const { customSpecs: _omitSpecs, licenseAssignments: _omitAssigns, ...cleanAsset } = asset;

      return {
        version: inst.version,
        publisher: inst.publisher,
        installDate: inst.installDate,
        asset: cleanAsset,
        assignedKeys: matchedAssignments,
        localLicense,
        piracyAlerts,
        complianceStatus,
      };
    });

    return res.status(200).json({
      status: "success",
      softwareName: name,
      total: enriched.length,
      matchedPolicy: matchedPolicy
        ? {
            id: matchedPolicy.id,
            name: matchedPolicy.name,
            category: matchedPolicy.category,
            matchKeyword: matchedPolicy.matchKeyword,
          }
        : null,
      availableKeys,
      data: enriched,
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// 3. API XUẤT BÁO CÁO EXCEL TOÀN BỘ PHẦN MỀM
// GET /api/itam/software/export-all
export const exportAllSoftwareInstallations = async (req: Request, res: Response) => {
  try {
    const allInstallations = await prisma.installedSoftware.findMany({
      select: {
        name: true,
        version: true,
        publisher: true,
        asset: {
          select: {
            name: true,
            serialNumber: true,
            manufacturer: true,
            modelName: true,
            ipAddress: true,
            domainUser: true,
            type: { select: { name: true, code: true } },
            factory: { select: { name: true } },
            department: { select: { name: true } },
            users: { select: { fullName: true } },
          },
        },
      },
      orderBy: [{ name: "asc" }, { asset: { name: "asc" } }],
    });

    return res.status(200).json({
      status: "success",
      total: allInstallations.length,
      data: allInstallations,
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// 4. API LÀM GỌN & CHUẨN HÓA DỮ LIỆU PHẦN MỀM HIỆN CÓ TRONG DB
// POST /api/itam/software/cleanup
export const cleanupSoftwareInventory = async (req: Request, res: Response) => {
  try {
    const assetsWithSw = await prisma.asset.findMany({
      where: { softwares: { some: {} } },
      select: {
        id: true,
        softwares: {
          select: { name: true, version: true, publisher: true },
        },
      },
    });

    let beforeCount = 0;
    let afterCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const asset of assetsWithSw) {
        beforeCount += asset.softwares.length;
        const cleaned = normalizeAndDedupeSoftwareList(asset.softwares);
        afterCount += cleaned.length;

        await tx.installedSoftware.deleteMany({
          where: { assetId: asset.id },
        });

        if (cleaned.length > 0) {
          await tx.installedSoftware.createMany({
            data: cleaned.map((s) => ({
              assetId: asset.id,
              name: s.name,
              version: s.version,
              publisher: s.publisher,
            })),
          });
        }
      }
    });

    return res.status(200).json({
      status: "success",
      message: `Đã chuẩn hóa dữ liệu trên ${assetsWithSw.length} máy tính (Giảm từ ${beforeCount} xuống ${afterCount} dòng phần mềm).`,
      data: {
        assetsProcessed: assetsWithSw.length,
        beforeCount,
        afterCount,
        removedCount: beforeCount - afterCount,
      },
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// =========================================================================
// 5. QUẢN LÝ CHÍNH SÁCH PHẦN MỀM (SOFTWARE POLICY: LICENSED / BLACKLIST / FREE)
// =========================================================================

// GET /api/itam/software/policies
export const getSoftwarePolicies = async (req: Request, res: Response) => {
  try {
    await ensureDefaultPolicies();

    const [policies, allAssets] = await Promise.all([
      prisma.softwarePolicy.findMany({
        include: {
          keys: {
            include: { assignments: true },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.asset.findMany({
        select: {
          id: true,
          name: true,
          osName: true,
          ipAddress: true,
          domainUser: true,
          customSpecs: true,
          department: { select: { id: true, name: true } },
          softwares: { select: { name: true, version: true } },
        },
      }),
    ]);

    const enriched = policies.map((pol) => {
      const installedMap = getInstalledAssetMapForPolicy(pol, allAssets);
      const installedCount = installedMap.size;

      const activeKeys = pol.keys.filter((k) => k.status !== "REVOKED");
      const keyTotalSeats = activeKeys.reduce((s, k) => s + (k.maxSeats || 0), 0);
      const assignedAssetSet = new Set<string>();
      for (const k of activeKeys) {
        for (const a of k.assignments || []) assignedAssetSet.add(a.assetId);
      }
      const assignedSeats = assignedAssetSet.size;
      const unmatchedInstalledCount = Array.from(installedMap.keys()).filter(
        (aid) => !assignedAssetSet.has(aid)
      ).length;

      return {
        ...pol,
        installedCount,
        unmatchedInstalledCount,
        keyCount: pol.keys.length,
        keyTotalSeats,
        assignedSeats,
        effectiveSeats:
          keyTotalSeats > 0 ? Math.max(pol.totalSeats, keyTotalSeats) : pol.totalSeats,
      };
    });

    return res.status(200).json({ status: "success", data: enriched });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// POST /api/itam/software/policies
export const upsertSoftwarePolicy = async (req: Request, res: Response) => {
  try {
    const { name, matchKeyword, category, totalSeats, publisher, note } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Tên chính sách phần mềm là bắt buộc" });
    }

    const cleanName = name.trim();
    const cleanKeyword = (matchKeyword || cleanName).trim();

    const policy = await prisma.softwarePolicy.upsert({
      where: { name: cleanName },
      update: {
        matchKeyword: cleanKeyword,
        category: category || "LICENSED",
        totalSeats: Number(totalSeats) || 0,
        publisher: publisher || null,
        note: note || null,
      },
      create: {
        name: cleanName,
        matchKeyword: cleanKeyword,
        category: category || "LICENSED",
        totalSeats: Number(totalSeats) || 0,
        publisher: publisher || null,
        note: note || null,
      },
    });

    return res.status(200).json({
      status: "success",
      message: "Đã lưu chính sách phần mềm thành công!",
      data: policy,
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// PATCH /api/itam/software/policies/:id
export const updateSoftwarePolicy = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, matchKeyword, category, totalSeats, publisher, note } = req.body;

    const updated = await prisma.softwarePolicy.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(matchKeyword !== undefined ? { matchKeyword: matchKeyword.trim() } : {}),
        ...(category !== undefined ? { category } : {}),
        ...(totalSeats !== undefined ? { totalSeats: Number(totalSeats) || 0 } : {}),
        ...(publisher !== undefined ? { publisher } : {}),
        ...(note !== undefined ? { note } : {}),
      },
    });

    return res.status(200).json({
      status: "success",
      message: "Đã cập nhật chính sách phần mềm!",
      data: updated,
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// DELETE /api/itam/software/policies/:id
export const deleteSoftwarePolicy = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.softwarePolicy.delete({ where: { id } });
    return res.status(200).json({
      status: "success",
      message: "Đã xóa chính sách phần mềm!",
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// =========================================================================
// 6. QUẢN LÝ KEY BẢN QUYỀN & ĐỐI CHIẾU TỰ ĐỘNG (KASPERSKY, OFFICE, AUTOCAD...)
// =========================================================================

// GET /api/itam/software/keys
export const getLicenseKeys = async (req: Request, res: Response) => {
  try {
    await ensureDefaultPolicies();

    const [keys, allAssets] = await Promise.all([
      prisma.softwareLicenseKey.findMany({
        include: {
          policy: true,
          assignments: {
            include: {
              asset: {
                select: {
                  id: true,
                  name: true,
                  serialNumber: true,
                  ipAddress: true,
                  domainUser: true,
                  modelName: true,
                  department: { select: { id: true, name: true } },
                  factory: { select: { id: true, name: true } },
                },
              },
            },
            orderBy: { assignedAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.asset.findMany({
        select: {
          id: true,
          name: true,
          osName: true,
          ipAddress: true,
          domainUser: true,
          customSpecs: true,
          department: { select: { id: true, name: true } },
          softwares: { select: { name: true, version: true } },
        },
        orderBy: { name: "asc" },
      }),
    ]);

    // Gom tất cả assetId đã được cấp bất kỳ Key ACTIVE nào của cùng 1 policy
    const assignedAssetsByPolicy = new Map<string, Set<string>>();
    for (const k of keys) {
      if (k.status === "REVOKED") continue;
      if (!assignedAssetsByPolicy.has(k.policyId)) {
        assignedAssetsByPolicy.set(k.policyId, new Set<string>());
      }
      const set = assignedAssetsByPolicy.get(k.policyId)!;
      for (const a of k.assignments) set.add(a.assetId);
    }

    // Cache danh sách máy thực tế đang cài theo từng policy
    const installedMapByPolicy = new Map<string, Map<string, InstalledAssetMatch>>();
    const now = new Date();

    const enrichedKeys = keys.map((k) => {
      if (!installedMapByPolicy.has(k.policyId)) {
        installedMapByPolicy.set(
          k.policyId,
          getInstalledAssetMapForPolicy(k.policy, allAssets)
        );
      }
      const installedMap = installedMapByPolicy.get(k.policyId)!;
      const policyAssignedSet = assignedAssetsByPolicy.get(k.policyId) || new Set<string>();

      const enrichedAssignments = k.assignments.map((a) => {
        const inst = installedMap.get(a.assetId);
        return {
          ...a,
          isInstalled: Boolean(inst),
          installedVersion: inst?.version || null,
          localLicenseStatus: inst?.localLicenseStatus || null,
          localLicenseText: inst?.localLicenseText || null,
        };
      });

      const matchedAssignedCount = enrichedAssignments.filter((a) => a.isInstalled).length;
      const ghostAssignedCount = enrichedAssignments.filter((a) => !a.isInstalled).length;

      const unassignedInstalledAssets = Array.from(installedMap.values())
        .filter((m) => !policyAssignedSet.has(m.assetId))
        .map((m) => ({
          id: m.assetId,
          name: m.assetName,
          ipAddress: m.ipAddress,
          domainUser: m.domainUser,
          departmentName: m.departmentName,
          version: m.version,
          localLicenseStatus: m.localLicenseStatus,
          localLicenseText: m.localLicenseText,
        }));

      const assignedCount = k.assignments.length;
      const remainingSeats = Math.max(0, (k.maxSeats || 1) - assignedCount);
      let daysUntilExpiry: number | null = null;
      let computedStatus = k.status;

      if (k.expiredAt) {
        const diffMs = new Date(k.expiredAt).getTime() - now.getTime();
        daysUntilExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        if (daysUntilExpiry < 0 && computedStatus !== "REVOKED") {
          computedStatus = "EXPIRED";
        } else if (daysUntilExpiry <= 30 && computedStatus === "ACTIVE") {
          computedStatus = "EXPIRING_SOON";
        }
      }

      return {
        ...k,
        assignments: enrichedAssignments,
        assignedCount,
        remainingSeats,
        daysUntilExpiry,
        computedStatus,
        reconciliation: {
          installedTotal: installedMap.size,
          matchedAssignedCount,
          ghostAssignedCount,
          unassignedInstalledCount: unassignedInstalledAssets.length,
          unassignedInstalledAssets,
          installedAssetIds: Array.from(installedMap.keys()),
        },
      };
    });

    return res.status(200).json({
      status: "success",
      total: enrichedKeys.length,
      data: enrichedKeys,
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// POST /api/itam/software/keys
export const createLicenseKey = async (req: Request, res: Response) => {
  try {
    const {
      policyId,
      softwareName,
      matchKeyword,
      publisher,
      licenseKey,
      keyType,
      maxSeats,
      expiredAt,
      supplier,
      invoiceCode,
      status,
      note,
      assetIds,
      autoMatchInstalled,
    } = req.body;

    if (!licenseKey || !licenseKey.trim()) {
      return res.status(400).json({ message: "Vui lòng nhập mã Key bản quyền!" });
    }

    let targetPolicyId = policyId;
    let targetPolicy: { id: string; name: string; matchKeyword: string } | null = null;

    if (!targetPolicyId) {
      if (!softwareName || !softwareName.trim()) {
        return res
          .status(400)
          .json({ message: "Vui lòng chọn phần mềm hoặc nhập tên phần mềm!" });
      }
      const cleanSwName = softwareName.trim();
      const policy = await prisma.softwarePolicy.upsert({
        where: { name: cleanSwName },
        update: {},
        create: {
          name: cleanSwName,
          matchKeyword: (matchKeyword || cleanSwName).trim(),
          category: "LICENSED",
          totalSeats: Number(maxSeats) || 1,
          publisher: publisher || null,
        },
      });
      targetPolicyId = policy.id;
      targetPolicy = policy;
    } else {
      targetPolicy = await prisma.softwarePolicy.findUnique({ where: { id: targetPolicyId } });
    }

    const seats = Math.max(1, Number(maxSeats) || 1);
    let finalAssetIds: string[] = Array.isArray(assetIds) ? [...new Set<string>(assetIds)] : [];
    let autoMatchedCount = 0;

    // Nếu người dùng bật "Tự động đối chiếu & gán các máy đang cài"
    if (autoMatchInstalled && targetPolicy && finalAssetIds.length < seats) {
      const [allAssets, existingPolicyKeys] = await Promise.all([
        prisma.asset.findMany({
          select: {
            id: true,
            name: true,
            osName: true,
            ipAddress: true,
            domainUser: true,
            customSpecs: true,
            department: { select: { id: true, name: true } },
            softwares: { select: { name: true, version: true } },
          },
          orderBy: { name: "asc" },
        }),
        prisma.softwareLicenseKey.findMany({
          where: { policyId: targetPolicy.id, status: { not: "REVOKED" } },
          include: { assignments: { select: { assetId: true } } },
        }),
      ]);

      const alreadyAssignedInPolicy = new Set<string>(finalAssetIds);
      for (const ek of existingPolicyKeys) {
        for (const a of ek.assignments) alreadyAssignedInPolicy.add(a.assetId);
      }

      const installedMap = getInstalledAssetMapForPolicy(targetPolicy, allAssets);
      const candidates = Array.from(installedMap.keys()).filter(
        (aid) => !alreadyAssignedInPolicy.has(aid)
      );

      const slotsLeft = seats - finalAssetIds.length;
      const toAdd = candidates.slice(0, slotsLeft);
      finalAssetIds = [...finalAssetIds, ...toAdd];
      autoMatchedCount = toAdd.length;
    }

    const validAssetIds = finalAssetIds.slice(0, seats);

    const createdKey = await prisma.$transaction(async (tx) => {
      const newKey = await tx.softwareLicenseKey.create({
        data: {
          policyId: targetPolicyId,
          licenseKey: licenseKey.trim(),
          keyType: keyType || "SUBSCRIPTION",
          maxSeats: seats,
          expiredAt: expiredAt ? new Date(expiredAt) : null,
          supplier: supplier || null,
          invoiceCode: invoiceCode || null,
          status: status || "ACTIVE",
          note: note || null,
        },
      });

      if (validAssetIds.length > 0) {
        await tx.softwareKeyAssignment.createMany({
          data: validAssetIds.map((assetId) => ({
            keyId: newKey.id,
            assetId,
          })),
          skipDuplicates: true,
        });
      }

      // Đồng bộ tổng số lượng license (totalSeats) của Policy nếu tổng seats các Key lớn hơn
      const allKeys = await tx.softwareLicenseKey.findMany({
        where: { policyId: targetPolicyId, status: { not: "REVOKED" } },
      });
      const sumKeySeats = allKeys.reduce((s, k) => s + (k.maxSeats || 0), 0);
      const currentPolicy = await tx.softwarePolicy.findUnique({
        where: { id: targetPolicyId },
      });
      if (currentPolicy && sumKeySeats > currentPolicy.totalSeats) {
        await tx.softwarePolicy.update({
          where: { id: targetPolicyId },
          data: { totalSeats: sumKeySeats },
        });
      }

      return tx.softwareLicenseKey.findUnique({
        where: { id: newKey.id },
        include: {
          policy: true,
          assignments: {
            include: {
              asset: {
                select: { id: true, name: true, ipAddress: true, domainUser: true },
              },
            },
          },
        },
      });
    });

    return res.status(201).json({
      status: "success",
      message:
        autoMatchedCount > 0
          ? `Đã thêm Key bản quyền và tự động đối chiếu gán cho ${autoMatchedCount} máy đang cài!`
          : "Đã thêm Key bản quyền thành công!",
      autoMatchedCount,
      data: createdKey,
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// POST /api/itam/software/keys/:id/auto-match
// Tự động đối chiếu Key bản quyền (Kaspersky, Office, AutoCAD, Windows...) với các máy thực tế đang cài
export const autoMatchLicenseKey = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const removeUninstalled = Boolean(req.body?.removeUninstalled);

    const key = await prisma.softwareLicenseKey.findUnique({
      where: { id },
      include: {
        policy: true,
        assignments: { include: { asset: { select: { id: true, name: true } } } },
      },
    });

    if (!key) {
      return res.status(404).json({ message: "Không tìm thấy Key bản quyền!" });
    }
    if (key.status === "REVOKED") {
      return res.status(400).json({ message: "Key này đã bị thu hồi, không thể tự động đối chiếu!" });
    }

    const [allAssets, siblingKeys] = await Promise.all([
      prisma.asset.findMany({
        select: {
          id: true,
          name: true,
          osName: true,
          ipAddress: true,
          domainUser: true,
          customSpecs: true,
          department: { select: { id: true, name: true } },
          softwares: { select: { name: true, version: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.softwareLicenseKey.findMany({
        where: { policyId: key.policyId, status: { not: "REVOKED" } },
        include: { assignments: { select: { assetId: true } } },
      }),
    ]);

    const installedMap = getInstalledAssetMapForPolicy(key.policy, allAssets);

    let removedGhostCount = 0;
    const ghostIdsToRemove: string[] = [];

    if (removeUninstalled) {
      for (const a of key.assignments) {
        if (!installedMap.has(a.assetId)) {
          ghostIdsToRemove.push(a.assetId);
        }
      }
      if (ghostIdsToRemove.length > 0) {
        await prisma.softwareKeyAssignment.deleteMany({
          where: { keyId: id, assetId: { in: ghostIdsToRemove } },
        });
        removedGhostCount = ghostIdsToRemove.length;
      }
    }

    // Tập máy đã có Key ACTIVE nào đó của cùng policy (trừ các ghost vừa gỡ)
    const assignedInPolicy = new Set<string>();
    for (const sk of siblingKeys) {
      for (const a of sk.assignments) {
        if (sk.id === id && ghostIdsToRemove.includes(a.assetId)) continue;
        assignedInPolicy.add(a.assetId);
      }
    }

    const currentCountOnKey = key.assignments.length - removedGhostCount;
    const remainingSeats = Math.max(0, (key.maxSeats || 1) - currentCountOnKey);

    const unmatchedInstalled = Array.from(installedMap.values()).filter(
      (m) => !assignedInPolicy.has(m.assetId)
    );

    const toAssign = unmatchedInstalled.slice(0, remainingSeats);
    const remainingUnmatchedCount = Math.max(0, unmatchedInstalled.length - toAssign.length);

    if (toAssign.length > 0) {
      await prisma.softwareKeyAssignment.createMany({
        data: toAssign.map((m) => ({
          keyId: id,
          assetId: m.assetId,
          note: `Tự động đối chiếu cài đặt (${m.matchedSoftwareName}${m.version ? ` v${m.version}` : ""})`,
        })),
        skipDuplicates: true,
      });
    }

    const msgParts: string[] = [];
    if (toAssign.length > 0) {
      msgParts.push(`Đã tự động khớp & gán Key cho ${toAssign.length} máy đang cài ${key.policy.name}`);
    }
    if (removedGhostCount > 0) {
      msgParts.push(`Đã thu hồi ${removedGhostCount} máy không còn cài phần mềm`);
    }
    if (toAssign.length === 0 && removedGhostCount === 0) {
      if (unmatchedInstalled.length === 0) {
        msgParts.push(`Tất cả máy đang cài ${key.policy.name} (${installedMap.size} máy) đã được đối chiếu Key đầy đủ!`);
      } else {
        msgParts.push(`Key này đã hết chỗ (${currentCountOnKey}/${key.maxSeats}), còn ${unmatchedInstalled.length} máy đang cài chưa có Key!`);
      }
    } else if (remainingUnmatchedCount > 0) {
      msgParts.push(`Cảnh báo: còn ${remainingUnmatchedCount} máy đang cài nhưng Key đã hết chỗ (${key.maxSeats}/${key.maxSeats})!`);
    }

    return res.status(200).json({
      status: "success",
      message: msgParts.join(". "),
      data: {
        installedTotal: installedMap.size,
        assignedCount: toAssign.length,
        assignedAssets: toAssign.map((m) => m.assetName),
        removedGhostCount,
        remainingUnmatchedCount,
      },
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// PATCH /api/itam/software/keys/:id
export const updateLicenseKey = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      policyId,
      licenseKey,
      keyType,
      maxSeats,
      expiredAt,
      supplier,
      invoiceCode,
      status,
      note,
      assetIds,
    } = req.body;

    const updatedKey = await prisma.$transaction(async (tx) => {
      const key = await tx.softwareLicenseKey.update({
        where: { id },
        data: {
          ...(policyId !== undefined ? { policyId } : {}),
          ...(licenseKey !== undefined ? { licenseKey: licenseKey.trim() } : {}),
          ...(keyType !== undefined ? { keyType } : {}),
          ...(maxSeats !== undefined ? { maxSeats: Math.max(1, Number(maxSeats) || 1) } : {}),
          ...(expiredAt !== undefined
            ? { expiredAt: expiredAt ? new Date(expiredAt) : null }
            : {}),
          ...(supplier !== undefined ? { supplier } : {}),
          ...(invoiceCode !== undefined ? { invoiceCode } : {}),
          ...(status !== undefined ? { status } : {}),
          ...(note !== undefined ? { note } : {}),
        },
      });

      if (Array.isArray(assetIds)) {
        if (assetIds.length > key.maxSeats) {
          throw new Error(
            `Số lượng máy cấp phát (${assetIds.length}) vượt quá giới hạn của Key (${key.maxSeats} máy)!`
          );
        }
        await tx.softwareKeyAssignment.deleteMany({ where: { keyId: id } });
        if (assetIds.length > 0) {
          await tx.softwareKeyAssignment.createMany({
            data: assetIds.map((assetId: string) => ({
              keyId: id,
              assetId,
            })),
            skipDuplicates: true,
          });
        }
      }

      return tx.softwareLicenseKey.findUnique({
        where: { id },
        include: {
          policy: true,
          assignments: {
            include: {
              asset: {
                select: { id: true, name: true, ipAddress: true, domainUser: true },
              },
            },
          },
        },
      });
    });

    return res.status(200).json({
      status: "success",
      message: "Đã cập nhật Key bản quyền!",
      data: updatedKey,
    });
  } catch (error: any) {
    return res.status(400).json({ status: "error", message: error.message });
  }
};

// DELETE /api/itam/software/keys/:id
export const deleteLicenseKey = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.softwareLicenseKey.delete({ where: { id } });
    return res.status(200).json({
      status: "success",
      message: "Đã xóa Key bản quyền!",
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// POST /api/itam/software/keys/:id/assign
export const assignLicenseKeyToAssets = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { assetIds, note } = req.body;

    if (!Array.isArray(assetIds) || assetIds.length === 0) {
      return res.status(400).json({ message: "Vui lòng chọn ít nhất 1 thiết bị để gán Key!" });
    }

    const key = await prisma.softwareLicenseKey.findUnique({
      where: { id },
      include: { assignments: true, policy: true },
    });

    if (!key) {
      return res.status(404).json({ message: "Không tìm thấy Key bản quyền!" });
    }

    const existingIds = new Set(key.assignments.map((a) => a.assetId));
    const newIds = assetIds.filter((aid: string) => !existingIds.has(aid));

    if (existingIds.size + newIds.length > key.maxSeats) {
      return res.status(400).json({
        message: `Key này chỉ cho phép tối đa ${key.maxSeats} máy (Hiện đã gán ${existingIds.size} máy, không thể gán thêm ${newIds.length} máy).`,
      });
    }

    // Kiểm tra xem các máy mới gán có thực sự cài phần mềm này chưa để cảnh báo minh bạch
    let notInstalledNames: string[] = [];
    if (newIds.length > 0) {
      const targetAssets = await prisma.asset.findMany({
        where: { id: { in: newIds } },
        select: {
          id: true,
          name: true,
          osName: true,
          ipAddress: true,
          domainUser: true,
          customSpecs: true,
          department: { select: { id: true, name: true } },
          softwares: { select: { name: true, version: true } },
        },
      });
      const installedMap = getInstalledAssetMapForPolicy(key.policy, targetAssets);
      notInstalledNames = targetAssets
        .filter((a) => !installedMap.has(a.id))
        .map((a) => a.name);

      await prisma.softwareKeyAssignment.createMany({
        data: newIds.map((assetId: string) => ({
          keyId: id,
          assetId,
          note: note || null,
        })),
        skipDuplicates: true,
      });
    }

    const warning =
      notInstalledNames.length > 0
        ? ` (Lưu ý: ${notInstalledNames.join(", ")} chưa quét thấy cài đặt ${key.policy.name})`
        : "";

    return res.status(200).json({
      status: "success",
      message: `Đã gán Key bản quyền cho ${newIds.length} máy tính!${warning}`,
      notInstalledNames,
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// DELETE /api/itam/software/keys/:id/assign/:assetId
export const unassignLicenseKeyFromAsset = async (req: Request, res: Response) => {
  try {
    const { id, assetId } = req.params;
    await prisma.softwareKeyAssignment.deleteMany({
      where: { keyId: id, assetId },
    });
    return res.status(200).json({
      status: "success",
      message: "Đã thu hồi Key khỏi thiết bị!",
    });
  } catch (error: any) {
    return res.status(500).json({ status: "error", message: error.message });
  }
};
