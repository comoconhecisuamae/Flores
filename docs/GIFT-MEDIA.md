# Sharing gift photos and music

Gift links can include photos, MP3s and videos. The files are uploaded to your
Cloudflare R2 bucket; the link contains only the flower design, a short message
and opaque media URLs. Uploaded files are publicly viewable by anyone with the
link; links stop working after 30 days, and the R2 lifecycle rule removes the
stored objects. YouTube links remain hosted by YouTube.

## Set up Cloudflare

1. Create an R2 bucket named `halation-gift-media` in the same Cloudflare
   account used by the deploy. This is required before the Worker can deploy;
   Wrangler cannot bind a bucket that does not exist.
2. From the repository root, deploy `workers/media.js` with Wrangler
   (`npx wrangler deploy`). The included `wrangler.toml` uses the Worker name
   `flores` to match Cloudflare Workers Builds and binds the bucket as
   `MEDIA_BUCKET`. Set `ALLOWED_ORIGIN` to the exact origin serving the site;
   change the current `https://ar13x3.github.io` value if the live site uses a
   Cloudflare Pages domain or custom domain.
3. Enable a `workers.dev` address (or a custom HTTPS domain) and verify that
   `https://YOUR-WORKER/health` returns `{"ok":true}`.
4. Configure upload rate limiting for the Worker and an R2 lifecycle rule that
   deletes objects under `media/` after 30 days. CORS is not an authorization
   mechanism; rate limiting and short retention protect the public upload
   endpoint and bucket from abuse and stale files.
5. Set the `content` value of the `halation-media-api` meta tag in both
   `flowers.html` and `flores.html` to the Worker origin, for example
   `https://halation-gift-media.YOUR-SUBDOMAIN.workers.dev`.
6. Publish the site and Worker, then open the gift panel and use **Copiar link
   com mídias**.

The Worker accepts JPEG, PNG, WebP, AVIF, MP3, MP4 and WebM files up to 25 MB
each. A share link supports up to 12 files and is limited to 7,500 characters.
Recipients see the flower first, then can open the media and start playback
themselves; browsers generally block sound that starts without a user action.

If the Worker or R2 bucket is not configured, the existing **Baixar presente**
option remains available and generates a standalone HTML file with the media
embedded.
