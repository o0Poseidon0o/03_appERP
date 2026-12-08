import * as XLSX from 'xlsx';

/** Chuẩn hóa tên cột Excel (bỏ dấu tiếng Việt, thường hóa, bỏ ký tự đặc biệt) để khớp linh hoạt */
export function normalizeExcelHeader(header: string): string {
  return String(header || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Đọc sheet đầu tiên của file Excel (.xlsx/.xls/.csv) thành mảng object kèm số dòng thực tế */
export async function parseFirstSheetRows(
  file: File
): Promise<Array<{ rowNumber: number; normalized: Record<string, string>; raw: Record<string, unknown> }>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];

  const ws = wb.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  if (rawMatrix.length < 2) return [];

  const headerRow = (rawMatrix[0] || []).map((cell) => String(cell ?? '').trim());
  const normalizedHeaders = headerRow.map((h) => normalizeExcelHeader(h));

  const result: Array<{
    rowNumber: number;
    normalized: Record<string, string>;
    raw: Record<string, unknown>;
  }> = [];

  for (let r = 1; r < rawMatrix.length; r++) {
    const rowArr = rawMatrix[r] || [];
    const hasAnyValue = rowArr.some((v) => String(v ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const normalized: Record<string, string> = {};
    const raw: Record<string, unknown> = {};

    for (let c = 0; c < headerRow.length; c++) {
      const valStr = String(rowArr[c] ?? '').trim();
      const origKey = headerRow[c];
      const normKey = normalizedHeaders[c];
      if (origKey) raw[origKey] = rowArr[c];
      if (normKey && valStr !== '') {
        normalized[normKey] = valStr;
      }
    }

    result.push({ rowNumber: r + 1, normalized, raw });
  }

  return result;
}

/** Tìm giá trị cột theo danh sách tên cột ứng viên (đã chuẩn hóa hoặc chưa chuẩn hóa) */
export function pickCellValue(normalizedRow: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const key = normalizeExcelHeader(alias);
    if (normalizedRow[key] !== undefined && normalizedRow[key] !== '') {
      return normalizedRow[key];
    }
  }
  // Khớp gần đúng nếu tiêu đề có thêm chú thích trong ngoặc, VD: "Mã phòng ban (*)"
  const rowKeys = Object.keys(normalizedRow);
  for (const alias of aliases) {
    const key = normalizeExcelHeader(alias);
    const matched = rowKeys.find((rk) => rk === key || rk.startsWith(`${key} `) || rk.includes(key));
    if (matched && normalizedRow[matched] !== '') {
      return normalizedRow[matched];
    }
  }
  return '';
}
