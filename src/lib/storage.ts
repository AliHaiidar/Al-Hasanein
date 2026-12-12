import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { AppError } from "@/lib/errors";

/**
 * Image storage in an S3-compatible bucket (Cloudflare R2). Env vars:
 *   S3_ENDPOINT          e.g. https://<account-id>.r2.cloudflarestorage.com
 *   S3_REGION            optional, default "auto" (R2)
 *   S3_BUCKET            bucket name
 *   S3_ACCESS_KEY_ID     access key
 *   S3_SECRET_ACCESS_KEY secret key (never logged)
 *   S3_PUBLIC_URL        public base URL of the bucket, e.g. https://images.example.com
 */
interface StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string;
}

let client: S3Client | undefined;
let config: StorageConfig | undefined;

function storage(): { client: S3Client; config: StorageConfig } {
  if (!client || !config) {
    const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL } = process.env;
    if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY || !S3_PUBLIC_URL) {
      throw new AppError(503, "STORAGE_NOT_CONFIGURED", "رفع الصور غير متاح حالياً");
    }
    config = {
      endpoint: S3_ENDPOINT,
      region: S3_REGION || "auto",
      bucket: S3_BUCKET,
      accessKeyId: S3_ACCESS_KEY_ID,
      secretAccessKey: S3_SECRET_ACCESS_KEY,
      publicUrl: S3_PUBLIC_URL.replace(/\/+$/, ""),
    };
    client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    });
  }
  return { client, config };
}

/** Uploads a public, long-cached file and returns its public URL. Keys are never reused. */
export async function putPublicObject(key: string, body: Buffer, contentType: string): Promise<string> {
  const { client, config } = storage();
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return `${config.publicUrl}/${key}`;
}

export async function deleteObject(key: string): Promise<void> {
  const { client, config } = storage();
  await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}
