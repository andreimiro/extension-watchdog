export type Env = {
  DB: D1Database;
  FEED: R2Bucket;
  ADMIN_TOKEN: string;
  FEED_PRIVATE_KEY: string;
  PAGES_DEPLOY_HOOK?: string;
  SITE_URL: string;
  CRX_PRODVERSION: string;
};
