# secrets

`firebase-service-account.json` is the Firebase service-account key of project **cuita-school**. The school server uses it to send
push notifications to the parent app. Whoever holds this file can send push messages as the school.

- Keep the GitHub repository **private**.
- It belongs to the server (this `web` folder) and is **not** part of the mobile app (nothing under `mobile/` may contain it).
- If it ever leaks: Firebase console -> Project settings -> Service accounts -> delete the key, generate a new one and replace this file.
