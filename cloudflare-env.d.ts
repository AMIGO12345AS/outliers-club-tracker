declare namespace Cloudflare {
  interface Env {
    FOUNDER_EMAIL?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
