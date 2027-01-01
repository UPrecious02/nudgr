# Nudgr

Prospecting workspace: add a lead from a profile screenshot, see who to contact today, follow up.

Next.js 15 (App Router) · Supabase (database, login, screenshot storage) · Anthropic API (reads screenshots).

## What works

- Public landing page at `/`, sign up with a "check your email" screen, sign in, joining a company by invite
- Add prospect: screenshot upload (compressed in the browser), profile link, duplicate warning, AI reading with business insights, manual fallback
- Today and Leads list with stage tabs, and the Done tick
- Lead page: stage bar, next contact, follow-up email, business insights, timeline, demo, profile, notes
- Email from your own mailbox as plain text. Team members' emails wait for the owner's Approve; they see "Sending…"
- Settings: mailbox, follow-up rules, templates, import from a TikTok data export
- Pipeline board, Overview with the approval queue, Team access switches, emailed invites
- DM writer: one personalised cold DM per prospect, in your voice, with four approaches
- Admin page at `/admin`: every account, with pause, resume and delete

Not built: web search for insights, reply tracking, follow-up sequences, reports, the "Save to CRM" browser button.

## Setup

1. **Supabase.** Create a project. Open SQL Editor, paste all of `supabase/schema.sql`, run it once.
   Under Authentication > Sign In / Providers, keep "Confirm email" on.
2. **Environment.** Copy `.env.example` to `.env.local` and fill it in:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from Supabase > Project Settings > API
   - `ANTHROPIC_API_KEY` from the Anthropic console (leave empty to add prospects by hand)
3. **Run it.** `npm install`, then `npm run dev`, then open http://localhost:3000.
4. **Deploy.** Push to GitHub, import the repo in Vercel, add the same environment variables there.
5. **Domain.** In Vercel > Project > Domains add `nudgr-app.precioustriumph.com`. Vercel shows a CNAME record; add it in Truehost cPanel > Zone Editor.
   In Supabase > Authentication > URL Configuration set the Site URL to that address, and add `https://nudgr-app.precioustriumph.com/**` under Redirect URLs so the confirmation link can sign people in.
6. **Speed.** In Vercel > Project > Settings > Functions, set the Function Region to the one closest to your Supabase project's region (shown in Supabase > Project Settings > General). Then redeploy.

## Step two: email (do this once)

1. **Database.** In Supabase > SQL Editor, paste all of `supabase/step2.sql` and run it. It is safe to run twice.
2. **Encryption key.** In Vercel > Project > Settings > Environment Variables add `MAIL_SECRET` with a long random value (run `openssl rand -hex 32` in a terminal, or type 40 or more random characters). Add the same line to `.env.local` for local runs. Keep it private. If you ever change it, enter the mailbox password again in Settings.
3. **Deploy.** `npm install` (there is one new package), commit, push. Vercel redeploys.
4. **Mailbox.** In Nudgr open Settings > Mailbox and enter the mail server, port 465, the email address and its password. cPanel shows the server name under Email Accounts > Connect Devices. The password is encrypted with `MAIL_SECRET` before it is stored and is never shown again.
5. **Photo.** Put a portrait at `public/precious.jpg` and it appears in the landing page's About section.

## Step three: the admin page (do this once)

1. **Database.** In Supabase > SQL Editor, paste all of `supabase/step3.sql` and run it. It is safe to run twice.
2. **Make yourself the admin.** In the same SQL Editor run this one line with your own address, in lower case:
   `insert into admins (email) values ('you@example.com') on conflict do nothing;`
   Only addresses in that table can open `/admin`. The address is stored in the database only, not in this code.
3. **Sign up** at `/login` with that address and confirm the email. That login opens `/admin` and gets no company of its own.

On `/admin` you can pause an account (its people are locked out at once and see "This account is paused"; nothing is deleted) or delete it (company, leads, emails, screenshots and logins).

## Step four: the DM writer (do this once)

1. **Database.** In Supabase > SQL Editor, paste all of `supabase/step4.sql` and run it. It is safe to run twice.
2. **Model.** DMs are written by `claude-sonnet-5-6`. To change it, set `ANTHROPIC_WRITER_MODEL` in Vercel. Screenshots are still read by `ANTHROPIC_MODEL`.
3. **Your voice.** In Nudgr open Settings > DM writer, check the rules, and add the DMs that got replies, each with a line on who it was for.

After a prospect is added, "Write a DM for …?" is optional. Press it and Nudgr drafts the DM; you copy it, send it yourself and press "I sent it". Until then the prospect is held as "DM not sent yet" and the follow-up clock waits. The same button is on a Cold prospect's page.

The first account you create becomes the owner of a new company. People you invite on the Team page sign up with the invited email and land in your company.

## Notes

- Holidays are stored per company in `settings.holidays` as `MM-DD` strings. The default is 1 Jan, 25 Dec and 26 Dec; edit the row in Supabase to add more.
- Security rules live in the database (row level security in `schema.sql` and `step2.sql`), so a limited team member cannot read other people's leads, or send an email without approval, even through the API.
- TikTok import reads the JSON export in the browser. Only the usernames, dates and first lines you tick are saved.
