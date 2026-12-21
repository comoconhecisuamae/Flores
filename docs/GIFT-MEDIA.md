# Sharing flower gifts

The gift Worker stores one JSON package in Cloudflare KV. It includes the
flower design code, names, date, message and optional YouTube ID or MP3. MP3
audio is stored as a base64 data URL. A short `/g/<code>` link looks up the
package and returns an HTML gift page with the music embedded. No R2 bucket is
used.

## Configure Cloudflare

1. In **Workers & Pages → KV**, choose the namespace already used by the
   existing site, or create one. Copy its Namespace ID.
2. The existing namespace is connected in `wrangler.toml` under binding
   `GIFTS`. If you choose a different namespace, replace the configured
   Namespace ID. Wrangler needs this binding in the configuration used by
   Workers Builds. The Worker returns `503` until it is connected.
3. Set `ALLOWED_ORIGIN` in `wrangler.toml` to the exact origins hosting the
   editor (comma-separated if there is more than one), and `FLOWER_PAGE_URL` to
   its `flores.html` URL. The current values allow GitHub Pages and
   `https://site.comoconhecisuamae.workers.dev`.
4. Set the `flores-media-api` meta tag in both `flowers.html` and `flores.html`
   to the Worker origin, for example
   `https://flores.comoconhecisuamae.workers.dev`.
5. Deploy the site and Worker. Test the Worker with `/health`, then use
   **Copiar link do presente** in the gift panel.

Packages are limited to 24 MiB to fit within KV's per-value limit. MP3 files
can be up to 8 MB. KV entries expire after 30 days. Anyone with a gift link can
view its contents. Playback starts only after the recipient presses the media
controls. YouTube links remain hosted by YouTube. Because the save endpoint is
public, configure a Cloudflare rate-limiting rule for `POST /api/gifts`.

**Baixar presente** remains available and creates a standalone HTML file with
the music embedded, even if the KV binding is not configured.
