# CLINICKA mobile

Expo SDK 58 / Expo Router application for Android and iOS. The same CLINICKA account selects the patient, nurse/clinic staff, doctor, dentist, or administrator experience.

## Run locally

Start the clinic API from the repository root in one terminal.

```powershell
npm run dev --workspace @clinicka/api
```

Start Expo in another terminal.

```powershell
cd apps/mobile
npx expo start
```

Use an Expo Go installation compatible with SDK 58 or an SDK 58 development build. On a LAN connection, the app uses the Expo development computer's private IP address for the API on port 3000. Android emulators fall back to `http://10.0.2.2:3000/api/v1`; iOS simulators use `http://localhost:3000/api/v1`. If the API is hosted elsewhere, copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_URL` to the reachable API address. Restart Expo after changing it. Production builds require an HTTPS API URL.

The mobile app uses the existing API and accounts. It stores the refresh token in Expo SecureStore on native devices and keeps clinical data in memory. Sign out after use on a shared device.

## Initial workflows

- Students and faculty/staff can review health records, requirement status, clearance applications, and delivered certificate details, and initiate clearance applications.
- Nurses, doctors, and clinic staff can review today's appointments and active visits, check in patients, and search the patient directory. Authorized scheduling roles can approve or confirm appointments.
- Dentists have their own appointments, examinations, certificates, and follow-up views.
- Administrators can search and review user accounts.
- All roles can review announcements and notifications. Authorized clinical and patient roles can open and reply to private conversations.

Evidence and message-attachment upload/download, certificate printing, comprehensive clinical documentation, account creation, and other advanced management workflows are future mobile iterations. Existing web workflows provide these capabilities.

## Verify

```powershell
npx tsc --noEmit
npx expo lint
npx expo export --platform android --platform ios --output-dir .expo/export-check
```
