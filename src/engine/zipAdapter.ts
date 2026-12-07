import JSZip from 'jszip';

export const MAX_ZIP_ENTRIES = 10000;
export const MAX_UNCOMPRESSED_BYTES = 800 * 1024 * 1024; // 800 MB safety budget for up to 100 MB .xlsx
export const MAX_EXPANSION_RATIO = 1000; // ZIP bomb guard (legitimate Excel XML can compress 150x-400x)

export interface ZipPackage {
  entries: Map<string, Uint8Array>;
  corruptEntries: string[];
  isTruncated: boolean;
  diagnosticDetail?: string;
  securityRejection?: {
    code: string;
    message: string;
  };
}

export function isUnsafeZipPath(entryName: string): boolean {
  if (!entryName || entryName.includes('\0')) return true;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return true;
  if (entryName.includes('\\')) return true;
  if (/^[a-zA-Z]:/.test(entryName)) return true;
  const segments = entryName.split('/');
  for (const seg of segments) {
    if (seg === '..' || seg === '.') return true;
  }
  return false;
}

async function extractEntriesFromJSZip(
  zip: JSZip,
  archiveByteLength: number,
  markTruncated = false
): Promise<ZipPackage> {
  const entries = new Map<string, Uint8Array>();
  const corruptEntries: string[] = [];
  const fileNames = Object.keys(zip.files);

  if (fileNames.length > MAX_ZIP_ENTRIES) {
    return {
      entries,
      corruptEntries,
      isTruncated: false,
      securityRejection: {
        code: 'ZIP_ENTRY_LIMIT_EXCEEDED',
        message: `Archive contains ${fileNames.length} entries, exceeding the safe limit of ${MAX_ZIP_ENTRIES}.`,
      },
    };
  }

  let totalUncompressed = 0;

  for (const name of fileNames) {
    if (isUnsafeZipPath(name)) {
      return {
        entries,
        corruptEntries,
        isTruncated: false,
        securityRejection: {
          code: 'ZIP_UNSAFE_PATH',
          message: 'Archive contains an unsafe or path-traversal entry name and was rejected.',
        },
      };
    }

    const zipObj = zip.files[name];
    if (zipObj.dir) continue;

    try {
      const data = await zipObj.async('uint8array');
      totalUncompressed += data.byteLength;

      if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
        return {
          entries,
          corruptEntries,
          isTruncated: false,
          securityRejection: {
            code: 'ZIP_UNCOMPRESSED_LIMIT_EXCEEDED',
            message: 'Archive uncompressed size exceeds the browser safety budget (800 MB).',
          },
        };
      }

      // Check per-entry expansion ratio if compressed size is small but uncompressed is large
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const internalData = (zipObj as any)._data;
      const compressedSize =
        typeof internalData?.compressedSize === 'number' && internalData.compressedSize > 0
          ? internalData.compressedSize
          : Math.max(1, archiveByteLength);

      if (data.byteLength > 2 * 1024 * 1024 && data.byteLength / compressedSize > MAX_EXPANSION_RATIO) {
        return {
          entries,
          corruptEntries,
          isTruncated: false,
          securityRejection: {
            code: 'ZIP_EXPANSION_RATIO_EXCEEDED',
            message: 'Archive exhibits an excessive decompression ratio and was rejected for safety.',
          },
        };
      }

      entries.set(name, data);
    } catch {
      corruptEntries.push(name);
    }
  }

  return {
    entries,
    corruptEntries,
    isTruncated: markTruncated || corruptEntries.length > 0,
  };
}

/**
 * Attempts to repair a ZIP with a damaged or missing End of Central Directory (EOCD)
 * signature when intact Central Directory (PK\x01\x02) records are present.
 */
function tryRepairZipEocd(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 22) return null;
  const minScan = Math.max(0, bytes.length - 65560);

  // 1. Check for a 22+ byte EOCD whose PK\x05\x06 signature had its PK prefix damaged (e.g. QK\x05\x06)
  for (let i = bytes.length - 22; i >= minScan; i--) {
    if (
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06 &&
      (bytes[i] === 0x50 || bytes[i + 1] === 0x4b)
    ) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const cdSize = view.getUint32(i + 12, true);
      const cdOffset = view.getUint32(i + 16, true);
      if (
        cdOffset < i &&
        cdOffset + cdSize <= i &&
        cdOffset + 4 <= bytes.length &&
        bytes[cdOffset] === 0x50 &&
        bytes[cdOffset + 1] === 0x4b &&
        bytes[cdOffset + 2] === 0x01 &&
        bytes[cdOffset + 3] === 0x02
      ) {
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        copy[i] = 0x50;
        copy[i + 1] = 0x4b;
        return copy;
      }
    }
  }

  // 2. If EOCD is completely missing or its signature was fully overwritten,
  //    look for intact Central Directory (PK\x01\x02) entries and synthesize a 22-byte EOCD.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = Math.max(0, bytes.length - 256 * 1024); i + 46 <= bytes.length; i++) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x01 &&
      bytes[i + 3] === 0x02
    ) {
      let cursor = i;
      let count = 0;
      while (
        cursor + 46 <= bytes.length &&
        bytes[cursor] === 0x50 &&
        bytes[cursor + 1] === 0x4b &&
        bytes[cursor + 2] === 0x01 &&
        bytes[cursor + 3] === 0x02
      ) {
        const fnLen = view.getUint16(cursor + 28, true);
        const exLen = view.getUint16(cursor + 30, true);
        const cmLen = view.getUint16(cursor + 32, true);
        const next = cursor + 46 + fnLen + exLen + cmLen;
        if (next > bytes.length) break;
        cursor = next;
        count++;
      }
      if (count > 0 && cursor > i) {
        const cdSize = cursor - i;
        const out = new Uint8Array(cursor + 22);
        out.set(bytes.subarray(0, cursor));
        const outView = new DataView(out.buffer);
        outView.setUint32(cursor, 0x06054b50, true); // PK\x05\x06
        outView.setUint16(cursor + 4, 0, true);
        outView.setUint16(cursor + 6, 0, true);
        outView.setUint16(cursor + 8, count, true);
        outView.setUint16(cursor + 10, count, true);
        outView.setUint32(cursor + 12, cdSize, true);
        outView.setUint32(cursor + 16, i, true);
        outView.setUint16(cursor + 20, 0, true);
        return out;
      }
    }
  }

  return null;
}

/**
 * Reads an OOXML ZIP buffer safely with path traversal, entry count,
 * expansion ratio (ZIP bomb), and truncated-archive defenses.
 */
export async function readZipPackageSafely(buffer: ArrayBuffer): Promise<ZipPackage> {
  try {
    const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
    return await extractEntriesFromJSZip(zip, buffer.byteLength, false);
  } catch {
    const rawBytes = new Uint8Array(buffer);

    // Try repairing a damaged EOCD signature first so JSZip can read all entries natively
    const eocdRepaired = tryRepairZipEocd(rawBytes);
    if (eocdRepaired) {
      try {
        const repairedZip = await JSZip.loadAsync(eocdRepaired, { checkCRC32: true });
        const pkg = await extractEntriesFromJSZip(repairedZip, buffer.byteLength, true);
        if (pkg.entries.size > 0 || pkg.securityRejection) {
          return pkg;
        }
      } catch {
        // Fall through to local-file-header scan
      }
    }

    // Fallback for truncated ZIPs where central directory is damaged (SC-02):
    // Attempt conservative local-file-header scan for stored/uncompressed or intact entries.
    const partial = await tryRecoverLocalZipEntries(rawBytes);
    if (partial.entries.size > 0) {
      return partial;
    }

    const headerHex = Array.from(rawBytes.subarray(0, 8))
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ');
    let pkLocalCount = 0;
    let pkCdCount = 0;
    for (let i = 0; i + 3 < rawBytes.length; i++) {
      if (rawBytes[i] === 0x50 && rawBytes[i + 1] === 0x4b) {
        if (rawBytes[i + 2] === 0x03 && rawBytes[i + 3] === 0x04) pkLocalCount++;
        else if (rawBytes[i + 2] === 0x01 && rawBytes[i + 3] === 0x02) pkCdCount++;
      }
    }

    return {
      entries: new Map(),
      corruptEntries: ['<archive>'],
      isTruncated: true,
      diagnosticDetail: `header=[${headerHex}], size=${rawBytes.byteLength}B, pk_local_headers=${pkLocalCount}, pk_central_dir=${pkCdCount}`,
    };
  }
}

/**
 * Conservative fallback for truncated ZIP files: scans PK\x03\x04 local file headers
 * to recover intact stored (method 0) or deflate (method 8) entries when possible.
 */
async function tryRecoverLocalZipEntries(bytes: Uint8Array): Promise<ZipPackage> {
  const entries = new Map<string, Uint8Array>();
  const corruptEntries: string[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8', { fatal: false });

  let offset = 0;
  let totalUncompressed = 0;
  let entryCount = 0;

  while (offset + 30 <= bytes.length) {
    // Look for PK\x03\x04
    if (
      bytes[offset] !== 0x50 ||
      bytes[offset + 1] !== 0x4b ||
      bytes[offset + 2] !== 0x03 ||
      bytes[offset + 3] !== 0x04
    ) {
      offset++;
      continue;
    }

    if (entryCount >= MAX_ZIP_ENTRIES) {
      return {
        entries: new Map(),
        corruptEntries: [],
        isTruncated: true,
        securityRejection: {
          code: 'ZIP_ENTRY_LIMIT_EXCEEDED',
          message: 'Archive entry count exceeds the safe limit.',
        },
      };
    }

    const compressionMethod = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const uncompressedSize = view.getUint32(offset + 22, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);

    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;

    if (nameStart + nameLen > bytes.length) break;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));

    if (isUnsafeZipPath(name)) {
      return {
        entries: new Map(),
        corruptEntries: [],
        isTruncated: true,
        securityRejection: {
          code: 'ZIP_UNSAFE_PATH',
          message: 'Archive contains an unsafe or path-traversal entry name and was rejected.',
        },
      };
    }

    entryCount++;

    if (compressedSize === 0 && compressionMethod === 0 && name.endsWith('/')) {
      offset = dataStart;
      continue;
    }

    if (compressedSize === 0 || dataStart + compressedSize > bytes.length) {
      // Truncated entry at EOF: if deflate-raw, attempt partial stream decompression
      if (compressionMethod === 8 && typeof DecompressionStream !== 'undefined' && dataStart < bytes.length) {
        const partialSlice = bytes.subarray(dataStart);
        const partialOut = await inflateRawPartial(partialSlice, MAX_UNCOMPRESSED_BYTES - totalUncompressed);
        if (partialOut && partialOut.byteLength > 0) {
          entries.set(name, partialOut);
          totalUncompressed += partialOut.byteLength;
        }
      }
      corruptEntries.push(name);
      break;
    }

    if (totalUncompressed + uncompressedSize > MAX_UNCOMPRESSED_BYTES) {
      return {
        entries: new Map(),
        corruptEntries: [],
        isTruncated: true,
        securityRejection: {
          code: 'ZIP_UNCOMPRESSED_LIMIT_EXCEEDED',
          message: 'Archive uncompressed size exceeds the browser safety budget.',
        },
      };
    }

    const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);
    if (compressionMethod === 0) {
      entries.set(name, new Uint8Array(rawSlice));
      totalUncompressed += rawSlice.byteLength;
    } else if (compressionMethod === 8) {
      let outBytes: Uint8Array | null = null;
      if (typeof DecompressionStream !== 'undefined') {
        outBytes = await inflateRawPartial(
          rawSlice,
          MAX_UNCOMPRESSED_BYTES - totalUncompressed
        );
      }
      if (!outBytes || outBytes.byteLength === 0) {
        outBytes = await inflateViaSingleEntryZip(rawSlice, uncompressedSize);
      }
      if (outBytes && outBytes.byteLength > 0) {
        totalUncompressed += outBytes.byteLength;
        entries.set(name, outBytes);
      } else {
        corruptEntries.push(name);
      }
    } else {
      corruptEntries.push(name);
    }

    offset = dataStart + compressedSize;
  }

  return {
    entries,
    corruptEntries,
    isTruncated: true,
  };
}

/**
 * Inflates a complete or truncated deflate-raw stream concurrently (avoiding
 * backpressure deadlocks in browser DecompressionStream), collecting any
 * complete decompressed chunks emitted before EOF.
 */
async function inflateRawPartial(
  compressed: Uint8Array,
  maxBytes: number
): Promise<Uint8Array | null> {
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    const reader = ds.readable.getReader();

    const chunks: Uint8Array[] = [];
    let total = 0;

    // Start draining readable side immediately so writable never deadlocks on backpressure
    const readLoop = (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            if (total + value.byteLength > maxBytes) {
              await reader.cancel().catch(() => {});
              break;
            }
            chunks.push(value);
            total += value.byteLength;
          }
        }
      } catch {
        // Expected when the compressed stream is truncated before EOF
      }
    })();

    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);

    // Feed compressed bytes concurrently with readLoop
    const writePromise = writer
      .write(copy)
      .then(() => writer.close())
      .catch(() => {});

    // Guard against any browser stream stall with a 3s timeout per entry
    await Promise.race([
      Promise.all([writePromise, readLoop]),
      new Promise<void>((resolve) => setTimeout(resolve, 3000)),
    ]);

    if (total === 0) return null;
    const out = new Uint8Array(total);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Fallback deflate-raw inflater using JSZip/pako when browser DecompressionStream
 * is unavailable or fails inside a Web Worker.
 */
async function inflateViaSingleEntryZip(
  compressed: Uint8Array,
  uncompressedSize: number
): Promise<Uint8Array | null> {
  try {
    const nameBytes = new Uint8Array([0x61]); // "a"
    const lfhLen = 30 + nameBytes.length;
    const cdOffset = lfhLen + compressed.byteLength;
    const cdLen = 46 + nameBytes.length;
    const eocdOffset = cdOffset + cdLen;
    const buf = new Uint8Array(eocdOffset + 22);
    const v = new DataView(buf.buffer);

    // Local file header (PK\x03\x04)
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(8, 8, true); // deflate
    v.setUint32(18, compressed.byteLength, true);
    v.setUint32(22, uncompressedSize, true);
    v.setUint16(26, nameBytes.length, true);
    buf.set(nameBytes, 30);
    buf.set(compressed, lfhLen);

    // Central directory header (PK\x01\x02)
    v.setUint32(cdOffset, 0x02014b50, true);
    v.setUint16(cdOffset + 4, 20, true);
    v.setUint16(cdOffset + 6, 20, true);
    v.setUint16(cdOffset + 10, 8, true);
    v.setUint32(cdOffset + 20, compressed.byteLength, true);
    v.setUint32(cdOffset + 24, uncompressedSize, true);
    v.setUint16(cdOffset + 28, nameBytes.length, true);
    buf.set(nameBytes, cdOffset + 46);

    // EOCD (PK\x05\x06)
    v.setUint32(eocdOffset, 0x06054b50, true);
    v.setUint16(eocdOffset + 8, 1, true);
    v.setUint16(eocdOffset + 10, 1, true);
    v.setUint32(eocdOffset + 12, cdLen, true);
    v.setUint32(eocdOffset + 16, cdOffset, true);

    const zip = await JSZip.loadAsync(buf, { checkCRC32: false });
    const entry = zip.file('a');
    if (!entry) return null;
    return await entry.async('uint8array');
  } catch {
    return null;
  }
}

export async function writeZipPackage(entries: Map<string, Uint8Array>): Promise<ArrayBuffer> {
  const zip = new JSZip();
  let totalBytes = 0;
  for (const [path, data] of entries.entries()) {
    totalBytes += data.byteLength;
    zip.file(path, data);
  }
  const compressionLevel = totalBytes > 30 * 1024 * 1024 ? 3 : 6;
  const out = await zip.generateAsync({
    type: 'arraybuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: compressionLevel },
  });
  return out;
}
