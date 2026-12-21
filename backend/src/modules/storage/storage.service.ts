import { BadRequestException, Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.doc',
  '.xlsx',
  '.xls',
  '.pptx',
  '.ppt',
  '.zip',
  '.rar',
  '.png',
  '.jpg',
  '.jpeg',
  '.txt',
]);
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

@Injectable()
export class StorageService {
  private readonly uploadDir: string;

  constructor() {
    this.uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  getUploadDir(): string {
    return this.uploadDir;
  }

  validateAndSave(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Không tìm thấy tệp đính kèm');
    }

    // Decode UTF-8 filenames properly on Windows/Multer
    const decodedName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const ext = path.extname(decodedName).toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext) || file.size > MAX_FILE_SIZE) {
      throw new BadRequestException(
        'File quá dung lượng (>50MB) hoặc sai định dạng cho phép (.pdf, .docx, .doc, .xlsx, .pptx, .zip, .rar, .png, .jpg, .txt)',
      );
    }

    const baseName = path
      .basename(decodedName, ext)
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .slice(0, 60);
    const storedName = `${uuidv4()}-${baseName}${ext}`;
    const fullPath = path.join(this.uploadDir, storedName);

    fs.writeFileSync(fullPath, file.buffer);

    return {
      fileName: decodedName,
      fileUrl: `/uploads/${storedName}`,
      fileSize: file.size,
      mimeType: file.mimetype || 'application/octet-stream',
    };
  }
}
