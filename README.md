# Teacher Management System — GitHub Pages + Firebase

This version is built to run as a static site on GitHub Pages while keeping data shared across devices through Firebase Realtime Database.

## What it does
- Academic years are isolated from each other.
- Students, groups, subscriptions, and payment archive are filtered by the selected year.
- Monthly payment records are shared across devices when Firebase is configured.
- Payment cancel removes the payment completely and resets the subscription to unpaid.
- Day is a dropdown, time is a free time picker.
- Search works inside the current view.

## How to use
1. Create a Firebase project.
2. Enable Realtime Database.
3. Copy `firebase-config.example.js` to `firebase-config.js`.
4. Fill in your Firebase config values.
5. Upload the folder to GitHub Pages.

If the config file is missing, the app still runs in local demo mode using browser storage.

## Files
- `index.html`
- `app.js`
- `firebase-config.example.js`

## Notes
GitHub Pages is a static hosting service for HTML, CSS, and JavaScript files. Shared data requires an external backend like Firebase. Firebase Realtime Database is designed to sync data across clients in real time. 


Note: if you do not set databaseURL in firebase-config.js, the app will fall back to the default RTDB URL for the project id.
