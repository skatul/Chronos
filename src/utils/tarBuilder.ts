/**
 * Minimal POSIX USTAR (.tar) binary archive generator in pure TypeScript.
 * Allows exporting the complete multi-language Chronos Ledger repository cleanly.
 */

export interface TarEntry {
  path: string;
  content: string;
}

function writeString(buf: Uint8Array, offset: number, str: string, maxLen: number): void {
  const encoded = new TextEncoder().encode(str);
  const len = Math.min(encoded.length, maxLen);
  buf.set(encoded.subarray(0, len), offset);
}

function writeOctal(buf: Uint8Array, offset: number, value: number, width: number): void {
  const oct = value.toString(8).padStart(width - 1, '0') + '\0';
  writeString(buf, offset, oct, width);
}

export function buildTarArchive(entries: TarEntry[], rootFolder = 'chronos-ledger'): Uint8Array {
  const encoder = new TextEncoder();
  const blocks: Uint8Array[] = [];

  for (const entry of entries) {
    const fullPath = `${rootFolder}/${entry.path.replace(/^\/+/, '')}`;
    const payload = encoder.encode(entry.content);
    const header = new Uint8Array(512);

    // Split path into prefix (max 155) + name (max 100) if > 100 chars
    let name = fullPath;
    let prefix = '';
    if (fullPath.length > 99) {
      const slashIdx = fullPath.lastIndexOf('/');
      if (slashIdx > 0 && fullPath.length - slashIdx - 1 <= 99) {
        prefix = fullPath.slice(0, slashIdx);
        name = fullPath.slice(slashIdx + 1);
      }
    }

    writeString(header, 0, name, 100);
    writeOctal(header, 100, 0o644, 8); // mode
    writeOctal(header, 108, 0, 8); // uid
    writeOctal(header, 116, 0, 8); // gid
    writeOctal(header, 124, payload.length, 12); // size
    writeOctal(header, 136, Math.floor(Date.now() / 1000), 12); // mtime
    header.fill(0x20, 148, 156); // checksum placeholder spaces
    header[156] = '0'.charCodeAt(0); // regular file
    writeString(header, 257, 'ustar', 6);
    header[263] = '0'.charCodeAt(0);
    header[264] = '0'.charCodeAt(0);
    writeString(header, 265, 'chronos', 32);
    writeString(header, 297, 'engineering', 32);
    if (prefix) {
      writeString(header, 345, prefix, 155);
    }

    let chksum = 0;
    for (let i = 0; i < 512; i++) {
      chksum += header[i];
    }
    const chkStr = chksum.toString(8).padStart(6, '0') + '\0 ';
    writeString(header, 148, chkStr, 8);

    blocks.push(header);
    if (payload.length > 0) {
      blocks.push(payload);
      const remainder = payload.length % 512;
      if (remainder !== 0) {
        blocks.push(new Uint8Array(512 - remainder));
      }
    }
  }

  // Two 512-byte zero blocks mark EOF
  blocks.push(new Uint8Array(1024));

  const totalSize = blocks.reduce((acc, b) => acc + b.length, 0);
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const b of blocks) {
    out.set(b, cursor);
    cursor += b.length;
  }
  return out;
}

export function triggerFileDownload(filename: string, data: Uint8Array | string, mimeType: string): void {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const bufferCopy = new Uint8Array(bytes.byteLength);
  bufferCopy.set(bytes);
  const blob = new Blob([bufferCopy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
