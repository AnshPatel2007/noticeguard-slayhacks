# Deployment

**Not deployed yet.** Public deployment and repository publication need the owner's approval.

The frontend is a static Next.js site on **Vercel Hobby**. The API is a FastAPI service on **Render's free web service**. This configuration was prepared and tested locally on 2026-12-11; see "Verified locally" below.

## What the public deployment can and cannot do

- **It cannot spend the Gemini budget.** It has no Gemini API key, `AI_PROVIDER=mock` and `AI_ENABLE_LIVE=false`. Live AI is impossible there by construction.
- **Examples** play back recorded Gemini judgments from `evals/replays/semantic-requests.jsonl`, re-verified on every request.
- **Visitor text** (edits and "Check your own notice") is checked by the rules in memory. It is not stored and never sent to an AI service.
- **AI on visitor text** runs only in the visitor's own browser, through Chrome's built-in model. The server verifies the reply.
- **Request bodies** are capped at 512 KB, and each notice field has its own size limit.

## Free-tier facts that matter for judges

These were checked against the official docs on 2026-12-11.

- **Render free web service:**
  - 0.1 CPU and 512 MB RAM. NoticeGuard measured about 80 MB resident.
  - It spins down after 15 minutes without traffic and takes about a minute to wake. The frontend waits up to 90 s and tells the visitor why after 4 s.
  - There are 750 free instance hours per workspace per month, enough for one always-on service.
  - Render says free instances should not be used for production. This is a hackathon demo.
- **Vercel Hobby:**
  - Its fair-use guidelines allow personal, non-commercial use.
  - Node 26 is the default build runtime.
- **Not used: Hugging Face Spaces.** Its docs now require a paid plan to create Docker Spaces.

**For the judging window (Dec 26–30):** consider a keep-warm ping so judges never hit a cold start, for example an external uptime monitor that requests `/health` every 10 minutes. One always-on service uses about 744 of the 750 monthly hours. It needs an external account, so it is the owner's choice.

## Steps

1. **Render (API).** Create a new Blueprint from the repository; Render reads `render.yaml`.
   - The service builds from `backend/` with Python 3.13, pinned by `.python-version`.
   - Leave `ALLOWED_ORIGINS` empty for now. Deploy and note the URL, for example `https://noticeguard-api.onrender.com`.
   - Check that `https://<render-url>/health` returns `{"status":"healthy",...}`.
2. **Vercel (frontend).** Import the repository.
   - Set **Root Directory** to `frontend`; the framework is detected as Next.js.
   - Set the environment variable `NEXT_PUBLIC_API_BASE_URL=https://<render-url>`. It is read at build time.
   - Deploy and note the production URL.
3. **Connect them.** In Render, set `ALLOWED_ORIGINS=https://<vercel-production-url>`, the exact origin with no trailing slash, then redeploy.
   - Preview deployments use other origins, so they will be refused unless added.
4. **Smoke test** in a private window, using the production URL:
   - The examples load. After a cold start, expect a short "waking" note first.
   - Run "The hearing deadline is updated".
   - Test a whole template.
   - Edit a revision, change "90 days" to "60 days", and recheck.
   - Check your own notice: start from an example and compare.
   - In desktop Chrome 148 or later, the on-device AI panel offers a run. Elsewhere it says the browser cannot run it.

`autoDeploy` is off, so deployments happen only when started deliberately.

## Verified locally (2026-12-11)

The API ran with the deployment environment on a separate port, with `ALLOWED_ORIGINS` set to the frontend's origin. A production frontend build pointed at it from another origin, as Vercel will.

- **CORS:** preflight succeeds for the configured origin and is refused for others.
- **Health:** `/health` responds.
- **Memory:** about 80 MB resident.
- **App import:** 1.2 s.
- **Request times:**
  - catalog 3 ms
  - comparison 12 ms
  - an eight-version suite 41 ms
  - a worst-case 60,000-character comparison 129 ms
- **Not yet observed:** behavior on Render's actual 0.1 CPU, and the real cold start.
