declare namespace Cloudflare {
  interface Env {
    FOUNDER_EMAIL?: string;
    DEV_AUTH_BYPASS?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
