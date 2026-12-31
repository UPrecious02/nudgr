# Nudgr

Prospecting workspace: add a lead from a profile screenshot, see who to contact today, follow up.

Next.js 15 (App Router) · Supabase (database, login, screenshot storage) · Anthropic API (reads screenshots).

## What works in this step

- Sign up, sign in, and joining a company by invite
- Add prospect: screenshot upload (compressed in the browser), profile link, duplicate warning, AI reading, manual fallback
- Today and Leads list with stage tabs, and the Done tick
- Lead page: stage bar, next contact, timeline, demo, profile, notes
- Pipeline board, Overview, Team access switches, follow-up settings (days and holidays)

Not built yet (step two): sending email from your mailbox, approvals, templates editor, business insights, TikTok data import, landing page.

## Setup

1. **Supabase.** Create a project. Open SQL Editor, paste all of `supabase/schema.sql`, run it once.
   Under Authentication > Sign In / Providers, keep "Confirm email" on.
2. **Environment.** Copy `.env.example` to `.env.local` and fill it in:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from Supabase > Project Settings > API
   - `ANTHROPIC_API_KEY` from the Anthropic console (leave empty to add prospects by hand)
3. **Run it.** `npm install`, then `npm run dev`, then open http://localhost:3000.
4. **Deploy.** Push to GitHub, import the repo in Vercel, add the same environment variables there.
5. **Domain.** In Vercel > Project > Domains add `nudgr-app.precioustriumph.com`. Vercel shows a CNAME record; add it in Truehost cPanel > Zone Editor.
   In Supabase > Authentication > URL Configuration set the Site URL to that address.

The first account you create becomes the owner of a new company. People you invite on the Team page sign up with the invited email and land in your company.

## Notes

- Holidays are stored per company in `settings.holidays` as `MM-DD` strings. The default is 1 Jan, 25 Dec and 26 Dec; edit the row in Supabase to add more.
- Security rules live in the database (row level security in `schema.sql`), so a limited team member cannot read other people's leads even through the API.
