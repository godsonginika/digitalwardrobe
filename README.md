# My wardrobe

1. Go to vercel.com/drop, sign in, and drag in this zip. Name the project and press Deploy.
2. In the project, open Storage > Create Database > Blob, choose Private, and connect it to this project.
3. Open Deployments, press the three dots on the latest one, then Redeploy.
4. Open your site straight away and choose a passcode. The first passcode entered becomes yours.
5. To bring your clothes over: Clothes > Restore a backup.

Install: on Android (Chrome), menu > Install app. On iPhone (Safari), Share > Add to Home Screen.

Forgot the passcode? In Storage, delete `auth.json`, then open the site and choose a new one.

`public/` is the app, `api/` saves your data, `lib/store.js` handles storage and the passcode.

Updating: open the project on vercel.com and drop the new unzipped folder onto it. Your clothes stay in storage.

Stylist (the Ask button): uses Vercel AI Gateway with no key. Add a payment card under AI Gateway to start the free monthly allowance. Set STYLIST_MODEL to choose another model.
