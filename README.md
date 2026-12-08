# Online Clipboard (synced)

Text and image clipboard that syncs across devices. Static page + one Vercel serverless function + Vercel Blob storage.

## Deploy
1. Push this folder to a GitHub repo (index.html, package.json, api/items.js at the repo root).
2. Import the repo at vercel.com/new (Framework Preset: Other, no build command).
3. In the Vercel project: Storage tab -> Create -> Blob -> connect it to the project. This adds BLOB_READ_WRITE_TOKEN automatically.
4. Settings -> Environment Variables -> add CLIPBOARD_PASSWORD = a password of your choice.
5. Deployments -> Redeploy (so the new variables take effect).
6. Open the site on each laptop, enter the password once.
