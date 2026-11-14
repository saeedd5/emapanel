//emapanel/backend/src/modules/assistants/dograh.document.service.ts
import { runDograhQuery, generateDeterministicUUID, escapeSqlString } from './dograh.utils';

// حل قطعی ارور تایپ‌اسکریپت پکیج pdf-parse
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require('pdf-parse');

export interface DocumentUploadOptions {
  filename: string;
  buffer: Buffer;
  mimeType: string;
  sizeBytes: number;
  retrievalMode: 'full_document' | 'chunked';
}

export class DograhDocumentService {
  async extractText(buffer: Buffer, mimeType: string): Promise<string> {
    if (mimeType === 'application/pdf' || mimeType.includes('pdf')) {
      try {
        const data = await pdfParse(buffer);
        return data.text || '';
      } catch (err: any) {
        throw new Error('خطا در خواندن فایل PDF. لطفاً فایل Text استفاده کنید.');
      }
    }
    return buffer.toString('utf-8');
  }

  async registerDocumentInDograh(options: DocumentUploadOptions): Promise<string> {
    const rawText = await this.extractText(options.buffer, options.mimeType);
    if (!rawText.trim()) {
      throw new Error('محتوای متنی داخل فایل یافت نشد.');
    }

    const documentUuid = generateDeterministicUUID(`doc-${Date.now()}-${options.filename}`);
    const escapedText = escapeSqlString(rawText);
    const escapedFilename = escapeSqlString(options.filename);
    const totalChunks = options.retrievalMode === 'full_document' ? 1 : Math.ceil(rawText.length / 800);

    const sql = `
      INSERT INTO knowledge_base_documents (
        document_uuid, organization_id, filename, file_size_bytes, mime_type,
        total_chunks, processing_status, docling_metadata, custom_metadata,
        created_by, created_at, updated_at, is_active, retrieval_mode, full_text
      ) VALUES (
        '${documentUuid}', 2, '${escapedFilename}', ${options.sizeBytes}, '${options.mimeType}',
        ${totalChunks}, 'completed', '{}', '{}',
        2, NOW(), NOW(), true, '${options.retrievalMode}', '${escapedText}'
      )
      ON CONFLICT (document_uuid) DO UPDATE 
      SET filename = '${escapedFilename}', full_text = '${escapedText}', retrieval_mode = '${options.retrievalMode}', updated_at = NOW();
    `;

    const isOk = runDograhQuery(sql);
    if (!isOk) {
      throw new Error('خطا در ثبت سند در پایگاه دانش داگراه.');
    }

    console.log(`📑 [DOGRAH KB REGISTERED]: سند «${options.filename}» با حالت ${options.retrievalMode} ثبت شد.`);
    return documentUuid;
  }

  deleteDocumentFromDograh(documentUuid: string): void {
    if (!documentUuid) return;
    const sql = `DELETE FROM knowledge_base_documents WHERE document_uuid = '${documentUuid}';`;
    runDograhQuery(sql);
    console.log(`🗑️ [DOGRAH KB DELETED]: سند ${documentUuid} از داگراه حذف شد.`);
  }
}