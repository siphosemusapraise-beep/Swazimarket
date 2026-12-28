# EswaTrade starter project

A mobile-first static marketplace frontend for Eswatini, ready to connect to GitHub and deploy on Vercel.

## Files
- `index.html` — homepage
- `listings.html` — browse/search interface
- `signin.html` — email/password and Google sign-in
- `profile.html` — profile and listing submission form
- `styles.css` — responsive design
- `app.js` — Firebase authentication and Firestore listing logic
- `firebase-config.js` — public Firebase web configuration placeholders
- `firestore.rules` — starter Firestore access rules
- `storage.rules` — storage locked until upload rules are configured
- `vercel.json` — Vercel static hosting settings

## Setup before use
1. Create a Firebase project at https://console.firebase.google.com.
2. Add a Web App and copy its web configuration into `firebase-config.js`.
3. Enable Authentication providers: Email/Password and Google.
4. Create a Firestore database.
5. Publish `firestore.rules` in Firebase Console → Firestore Database → Rules.
6. Do not publish service-account keys, private keys, payment credentials, or admin secrets in this repository.
7. In Vercel, import this GitHub repository. Framework preset: Other; build command: leave blank; output directory: leave blank (project root).

## Important current limitations
- New listings are saved with `pending_review` status. They are not publicly visible until a trusted review process approves them.
- This starter does not yet include a secure admin approval backend, real-time chat, photo upload, notifications, MTN MoMo payment processing, subscription plans, or production fraud controls.
- Do not enable payments or claim listings are verified until the server-side workflows and security rules have been implemented and tested.
- The Firebase web config is intended to be public. Private service-account credentials must never be put in browser code.
