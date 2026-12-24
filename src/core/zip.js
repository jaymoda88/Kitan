/** 解壓縮：模組的 .zip，和打包時壓起來的劇本原文。 */

const LIMIT = 500e6;

async function pour(bytes, format) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > LIMIT) {
      await reader.cancel();
      throw new Error('zip');
    }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

/** 打包工具壓好的 JSON（gzip 再轉 base64）→ 內容。 */
export async function unpack(text) {
  return JSON.parse(new TextDecoder().decode(await pour(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), 'gzip')));
}

/** 檔名：新的都是 UTF-8，舊的 Windows 用當地的編碼。 */
function nameOf(bytes) {
  for (const encoding of ['utf-8', 'gb18030', 'big5']) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      // 換下一種
    }
  }
  return new TextDecoder().decode(bytes);
}

/** .zip → [{ path, bytes }]。加密的、超過 4 GB 的不支援。 */
export async function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && end > bytes.length - 65558 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0 || view.getUint32(end, true) !== 0x06054b50) throw new Error('zip');
  const files = [];
  let at = view.getUint32(end + 16, true);
  let total = 0;
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('zip');
    const [flags, method] = [view.getUint16(at + 8, true), view.getUint16(at + 10, true)];
    const [packed, size] = [view.getUint32(at + 20, true), view.getUint32(at + 24, true)];
    const [name, extra, comment] = [28, 30, 32].map((k) => view.getUint16(at + k, true));
    const from = view.getUint32(at + 42, true);
    const path = nameOf(bytes.subarray(at + 46, at + 46 + name)).replaceAll('\\', '/').normalize('NFC');
    at += 46 + name + extra + comment;
    if (path.endsWith('/')) continue;
    if (flags & 1 || (method !== 0 && method !== 8) || (total += size) > LIMIT) throw new Error('zip');
    const start = from + 30 + view.getUint16(from + 26, true) + view.getUint16(from + 28, true);
    const body = bytes.subarray(start, start + packed);
    files.push({ path, bytes: method ? await pour(body, 'deflate-raw') : body });
  }
  return files;
}
