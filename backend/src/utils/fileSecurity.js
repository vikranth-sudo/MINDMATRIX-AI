import fs from 'fs';
import path from 'path';

const DANGEROUS_EXTENSIONS = new Set([
  '.exe', '.dll', '.bat', '.cmd', '.sh', '.ps1', '.vbs', '.js', '.mjs',
  '.cjs', '.php', '.py', '.rb', '.pl', '.svg', '.html', '.htm', '.xhtml',
]);

export function sanitizeOriginalFilename(name) {
  const base = path.basename(String(name || 'file')).replace(/[\x00-\x1f\/\\]/g, '_');
  return base.replace(/\.{2,}/g, '.').slice(0, 200) || 'upload.bin';
}

export function verifyFileMagicBytes(filePath, ext) {
  const lowerExt = (ext || '').toLowerCase();
  if (DANGEROUS_EXTENSIONS.has(lowerExt)) {
    return { valid: false, reason: `Dangerous or active-content extension (${lowerExt}) is prohibited.` };
  }

  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(16);
  const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
  fs.closeSync(fd);

  if (bytesRead === 0) {
    return { valid: false, reason: 'Empty files are not allowed.' };
  }

  const hex = buf.subarray(0, bytesRead).toString('hex');
  const ascii = buf.subarray(0, bytesRead).toString('utf8');

  // Block PE/ELF/Mach-O executables regardless of extension
  if (hex.startsWith('4d5a') || hex.startsWith('7f454c46') || hex.startsWith('cafebabe') || hex.startsWith('feedface')) {
    return { valid: false, reason: 'Executable binary signature detected.' };
  }

  // Block SVG/HTML disguised as text or image
  if (/^\s*(<svg|<!doctype\s+html|<html|<script)/i.test(ascii)) {
    return { valid: false, reason: 'Active HTML/SVG content is not permitted.' };
  }

  switch (lowerExt) {
    case '.pdf':
      return ascii.startsWith('%PDF-') ? { valid: true } : { valid: false, reason: 'Invalid PDF file signature.' };
    case '.png':
      return hex.startsWith('89504e470d0a1a0a')
        ? { valid: true }
        : { valid: false, reason: 'Invalid PNG file signature.' };
    case '.jpg':
    case '.jpeg':
      return hex.startsWith('ffd8ff') ? { valid: true } : { valid: false, reason: 'Invalid JPEG file signature.' };
    case '.webp':
      return ascii.startsWith('RIFF') && buf.subarray(8, 12).toString('utf8') === 'WEBP'
        ? { valid: true }
        : { valid: false, reason: 'Invalid WEBP file signature.' };
    case '.docx':
      return hex.startsWith('504b0304') ? { valid: true } : { valid: false, reason: 'Invalid DOCX archive signature.' };
    case '.wav':
      return ascii.startsWith('RIFF') ? { valid: true } : { valid: false, reason: 'Invalid WAV file signature.' };
    case '.mp3':
      return ascii.startsWith('ID3') || hex.startsWith('fffb') || hex.startsWith('fff3') || hex.startsWith('fff2')
        ? { valid: true }
        : { valid: false, reason: 'Invalid MP3 file signature.' };
    case '.m4a':
    case '.mp4':
    case '.mov':
      return buf.subarray(4, 8).toString('utf8') === 'ftyp'
        ? { valid: true }
        : { valid: false, reason: 'Invalid MP4/MOV/M4A container signature.' };
    case '.webm':
      return hex.startsWith('1a45dfa3') ? { valid: true } : { valid: false, reason: 'Invalid WEBM signature.' };
    case '.txt':
    case '.md':
    case '.csv':
      // Ensure no null bytes in text files
      return buf.subarray(0, bytesRead).includes(0)
        ? { valid: false, reason: 'Binary content detected in text file.' }
        : { valid: true };
    default:
      return { valid: false, reason: 'Unsupported file extension.' };
  }
}
