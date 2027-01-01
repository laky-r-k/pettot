# PetTot

PetTot is a mobile-first pet app built with **React Native and Expo**. Owners can record daily recovery checkups and share everyday pet photos through owner and pet social profiles. A FastAPI backend stores checkups and queues analysis for a background worker. Owners and subscribed doctors can review clinical reports, while signed-in PetTot users can browse social profiles and posts.

PetTot is an experimental **veterinary decision-support** project. Its image signals and generated summaries have not been clinically validated and are not a diagnosis or a substitute for veterinary care. Walking videos are stored but are currently not analyzed by a video model. Missing media and skipped comparisons are reported explicitly.

## What is in this repository

- `frontend/`: Expo app for Android and web, with Firebase Authentication.
- `app/`: FastAPI API, SQLAlchemy models, Firebase token verification, routers, services, and the analysis worker.
- `models/`: image analysis code for facial grimace signals and incision image comparison.
- `Dockerfile`, `render.yaml`: container and Render demo deployment configuration.

## Main workflow

1. A user signs in with Firebase and completes an owner or doctor profile in PetTot.
2. An owner creates a pet and submits a daily checkup. The current upload form expects a face image, incision image, walking video of up to 10 seconds, and optional notes.
3. The API stores the media and creates a pending analysis job, then responds without waiting for the full analysis.
4. The worker analyzes available face and incision images, compares an incision with an earlier baseline when available, and asks Gemini through LangChain to format a structured report from the supplied notes and model results.
5. The report and processing state can be read by authorized owners and subscribed doctors. A missing file is surfaced in the report; a present walking video is marked not analyzed.

The analysis worker can run as a separate process locally. The Render demo configuration runs it in a daemon thread inside the API service.

Social posts use their own database records and media routes. They are not sent to the clinical analysis worker or included in veterinary reports. Social posts and profile photos are visible to signed-in PetTot accounts in this first version.

## Requirements

- Git
- Python 3.10 or newer (the Docker image uses Python 3.11)
- Node.js and npm compatible with the installed Expo SDK; use a current supported Node LTS version
- Expo Go on an Android phone for a quick preview, or an Android emulator for emulator testing
- Firebase project with Email/Password Authentication enabled
- Gemini API key for report generation

Android Studio is not required to run the app on a physical phone with Expo Go or to create an APK with EAS Build. Android Studio is needed if you want to manage a local Android emulator or native Android tooling.

## Local development

### 1. Clone and install backend dependencies

From the repository root:

```bash
git clone https://github.com/laky-r-k/pettot.git
cd pettot
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

On Windows, activate the environment with `.venv\\Scripts\\activate` instead of `source .venv/bin/activate`.

### 2. Configure local environment

Copy the frontend example file and fill it with your own values:

```bash
cp frontend/.env.example frontend/.env
```

Set the `EXPO_PUBLIC_FIREBASE_*` values from **Firebase Console → Project settings → Your apps → Web app → SDK setup and configuration**. Set `EXPO_PUBLIC_API_URL` to the local backend URL for your preview target:

- Web browser on the development computer: `http://localhost:8000`
- Android emulator: `http://10.0.2.2:8000`
- Physical phone: `http://<computer-LAN-IP>:8000` (phone and computer must be on the same network; allow the port through the computer firewall if needed)

`EXPO_PUBLIC_*` values are bundled into the client app and are visible to users. Firebase Web config is client configuration, not an Admin credential. Never put Firebase Admin JSON, Gemini keys, or object-storage secrets in `frontend/.env` or any `EXPO_PUBLIC_*` variable.

For local API authentication, place the Firebase Admin service-account JSON in a safe local file that is ignored by Git (the default path is `./firebase-credentials.json`), or set `FIREBASE_CREDENTIALS_PATH` to its location. Do not commit or share this file. Set `GEMINI_API_KEY` in a root `.env` file for reports; `GOOGLE_API_KEY` is also accepted. A local `.env` can include:

```dotenv
DATABASE_URL=sqlite:///./pettot.db
FIREBASE_CREDENTIALS_PATH=./firebase-credentials.json
GEMINI_API_KEY=replace-with-your-key
STORAGE_BACKEND=local
UPLOAD_DIR=./uploads
RUN_WORKER_IN_API=false
```

The API loads the root `.env`; the Expo frontend loads `frontend/.env`. Keep both files out of Git. For local development, SQLite and local filesystem media storage are the defaults.

### 3. Run API and worker

Open a terminal at the repository root, activate `.venv`, and start the API:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open a second terminal at the repository root and start the job worker:

```bash
source .venv/bin/activate
python -m app.worker
```

The API is at `http://localhost:8000`, interactive API docs are at `http://localhost:8000/docs`, and the health endpoint is `http://localhost:8000/health`. The worker and API must use the same database and storage settings. Keep both processes running while testing checkup processing.

For an existing local database, apply the additive social-profile schema update once before starting the API:

```bash
python migrations/002_social_profiles.py
```

The Render Docker startup runs this migration before starting Uvicorn.

### 4. Run the Expo app and preview edits on mobile

Open another terminal:

```bash
cd frontend
npm install
npx expo start
```

Install **Expo Go** on your Android phone, connect the phone and development computer to the same Wi-Fi, then scan the QR code shown by Expo. Keep the Expo command running. Edit and save a screen or component; **Fast Refresh** should show the changes on the phone automatically. This is the quickest way to see the app at mobile size while developing.

If the phone cannot reach the development server, check that both devices are on the same network and try Expo's tunnel connection from the terminal. Ensure `EXPO_PUBLIC_API_URL` points to an address the phone can reach; `localhost` on the phone means the phone itself, not the development computer.

Other preview options:

- Press `w` in the Expo terminal to open the web version.
- Start an Android emulator, then press `a` (requires a configured emulator).
- The project's npm scripts also include `npm run android` and `npm run web`.

## Firebase setup

1. Create or select the Firebase project used by PetTot.
2. In Firebase Console, add a Web app and copy its SDK config values.
3. Enable **Authentication → Sign-in method → Email/Password**.
4. Configure the six `EXPO_PUBLIC_FIREBASE_*` client variables for local Expo and EAS Preview builds.
5. Create a Firebase Admin service-account credential for the backend and provide its JSON file through a secure local path or Render Secret File.

The frontend uses Firebase client configuration to sign in. The backend verifies Firebase ID tokens using Firebase Admin credentials. These are separate configurations and must not be swapped.

## API and job endpoints

The API publishes the full request/response schemas at `/docs`. Common routes include:

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | API health status |
| `GET` | `/me` | Current authenticated user |
| `POST` / `GET` | `/users/` | Register and list user profiles (authorized) |
| `POST` / `GET` | `/pets/` | Create and list accessible pets |
| `POST` | `/pets/{pet_id}/status-updates/` | Submit checkup media and notes; returns `202 Accepted` |
| `GET` | `/pets/{pet_id}/status-updates/` | Read a pet's checkup timeline |
| `GET` | `/analysis-jobs/{job_id}` | Read analysis job status |
| `GET` | `/status-updates/{update_id}/report` | Read the generated report |
| `GET` | `/media/{media_id}` | Read authorized private media |
| `GET` / `PATCH` | `/social/me` | Read or update the signed-in owner's social profile |
| `POST` | `/social/me/avatar` | Upload the owner's profile photo |
| `GET` | `/social/users/{username}` | Read an owner profile, their pets, and posts |
| `GET` / `PATCH` | `/social/pets/{pet_id}` | Read or update a pet's social profile |
| `POST` | `/social/pets/{pet_id}/profile-photo` | Upload a pet profile photo |
| `POST` / `GET` | `/social/pets/{pet_id}/posts` | Create a photo post or view the pet gallery |
| `GET` | `/social/media/{media_id}` | Read a social post photo |
| `DELETE` | `/social/posts/{post_id}` | Delete a post created by the signed-in owner |
| `GET` | `/doctors/me/subscriptions/` | Doctor's subscribed owner/pet roster |
| `POST` / `GET` / `DELETE` | `/subscriptions/...` | Manage owner-doctor subscriptions |

Protected routes expect `Authorization: Bearer <Firebase-ID-token>`. The API enforces owner/doctor access rules; see `/docs` and the router code for exact request schemas and permissions.

## Build an Android pre-release APK with EAS

The checked-in `frontend/eas.json` defines a `preview` profile for an internal Android APK and points it at `https://pettot.onrender.com`.

1. In the Expo account, open the PetTot project's **Environment variables** and select the `preview` environment.
2. Add the six Firebase client values as `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, and `EXPO_PUBLIC_FIREBASE_APP_ID`. These are public client values and are embedded in the APK.
3. From `frontend/`, log in and verify the environment variables:

   ```bash
   npx eas-cli login
   npx eas-cli env:list --environment preview
   ```

4. Start a new build after saving the variables:

   ```bash
   npx eas-cli build --platform android --profile preview
   ```

5. Follow the build URL printed by EAS, download the APK when it finishes, and test sign-in, checkup upload, report status, and media display on a device.

If a build started before environment variables were saved, it will not receive later changes. Cancel that build if desired and create a new one. Never add Firebase Admin JSON, Gemini API keys, database credentials, or object-storage credentials to EAS frontend variables.

## Backend deployment (Render demo)

The repository includes `render.yaml` and a Dockerfile for a demo deployment with a Render web service and PostgreSQL database. Configure the Blueprint's prompted values in the Render dashboard. The API needs:

- `DATABASE_URL` from the Render PostgreSQL resource
- `STORAGE_BACKEND=object` and the bucket, region, endpoint, access key ID, and secret access key for the S3-compatible object-storage provider
- `GEMINI_API_KEY` for report generation
- `FIREBASE_CREDENTIALS_PATH=/etc/secrets/firebase-credentials.json` and a Render Secret File at that path
- `CORS_ORIGINS` for browser clients
- `RUN_WORKER_IN_API=true` (set by the Blueprint)

Do not commit these server secrets. For the Android app, set the API URL in the EAS preview configuration; native requests do not use browser CORS.

This is a low-cost demo configuration, not production hosting. A free Render web service can sleep after inactivity, so requests may have a cold start and analysis pauses while the instance sleeps. The configured free PostgreSQL database has a limited lifetime. Running the worker inside the web service shares its memory with the API, which can constrain image/video processing. Use durable database hosting and an always-on worker for reliable operation.

## Security and clinical limitations

- Never commit `.env` files, Firebase Admin service-account JSON, Gemini keys, database passwords, or object-storage access keys.
- Treat uploaded pet media and reports as private. API access is authenticated and media access is permission checked.
- Client-side Firebase config values beginning with `EXPO_PUBLIC_` are not secrets.
- Model outputs and LLM-generated report text are unvalidated decision-support signals. They can be incorrect or incomplete; a veterinarian must interpret them. PetTot does not diagnose or prescribe treatment.
- The walking video is not currently analyzed. If media is missing, the report states that analysis or comparison was skipped.

## License
PetTot is licensed under the MIT License. See [LICENSE](LICENSE) for the full terms.
