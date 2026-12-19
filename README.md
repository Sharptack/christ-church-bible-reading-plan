# One Story reading plan, Christ Church

A web page where people sign in with their email, check off the year's readings (Old Testament, Psalms, New Testament, or any mix), see how the church is doing, talk about the readings, and get a weekly email.

- **`demo.html`** is for showing people. It has sample people and saves only in that browser.
- **`index.html`** is the real one. It is connected to the church's Supabase project.

| File | What it is |
|---|---|
| `reading-plan.js` | The whole app. This is the one file the church website needs. |
| `content/` | The 2027 plan, the welcome letter, and draft introductions to all 66 books |
| `demo-data.js` | The same content, packaged for the demo |
| `supabase/` | Database setup, the weekly email function, and its schedule |
| `tools/build.mjs`, `tests/` | For whoever maintains the code |

## Put it online

On GitHub: **Settings > Pages > Deploy from a branch > main, / (root)**. After a minute or two:

- Demo: https://sharptack.github.io/christ-church-bible-reading-plan/demo.html
- Real: https://sharptack.github.io/christ-church-bible-reading-plan/

## Before real people can sign in

The database is ready and holds the 2027 plan. Sign-in codes go out by email, and that needs three things.

1. **An email service.** Supabase's built-in email only reaches people on your Supabase team. Make an account at [resend.com](https://resend.com), add the church's domain, and copy the DNS records it gives you into Wix (Domains > Manage DNS). Then connect it in Supabase under **Authentication > SMTP**.
2. **The message.** In Supabase under **Authentication > Email Templates**, change both **Confirm sign up** and **Magic link** to:
   ```html
   <h2>Your reading plan code</h2>
   <p>Enter this code to sign in: <b>{{ .Token }}</b></p>
   ```
3. **The limits.** Under **Authentication > URL Configuration**, set the Site URL to the real address above. Under **Authentication > Rate Limits**, raise the email limit. It starts at 30 an hour, too few for a Sunday announcement.

## Codes

There are two codes, in the `settings` table in Supabase:

- `join_code`: everyone needs it once. Put it on the end of the link so nobody has to type it: `.../?join=CODE`
- `leader_code`: gives the Manage tab. Use it instead of the church code when you join, or later under your name > "Are you a leader?" Only give it to people who should be able to change the plan and delete posts.

To change one, edit it in the table.

## Weekly email

It builds itself: the readings each person chose, introductions to any books starting that week, and the chapter count. On the Manage tab a leader can add a note, a question, or a link to a clip, and see a preview.

To turn it on:
1. In Supabase under **Edge Functions > Secrets**, add `RESEND_API_KEY`, `EMAIL_FROM` (such as `One Story <reading@your-domain>`) and `SITE_URL` (the real address above).
2. On the Manage tab, press **Send me a test**.
3. When it arrives, put your project id in `supabase/weekly-email-schedule.sql` and run it in the SQL Editor. It goes out on Sunday afternoons.

Resend's free plan has a daily sending limit. If more people sign up than it allows, you will need a paid plan.

## Book introductions

The 66 introductions are drafts. Readers see each one only after a leader approves or edits it on the Helps tab. The welcome letter works the same way. Any introduction can have a link to a short clip.

## Put it on the church website (Wix)

**Simplest:** add a "Reading plan" button that links to the real address.

**Inside a page:** this needs a Wix Premium plan with a connected domain and no Wix ads.
1. In the editor, add a **Custom Element** and choose **Server URL**.
2. URL: `https://sharptack.github.io/christ-church-bible-reading-plan/reading-plan.js`
3. Tag name: `church-reading-plan`
4. Attributes: copy `supabase-url` and `supabase-key` from `index.html`, and add `logo` = `off`, since the site already shows it.

Don't use Wix's "Embed HTML" box. It puts the page in an iframe, and Safari limits what those can remember, so iPhone users may keep getting signed out.

## Next year

Make a spreadsheet with the columns Date, Old Testament, Psalms, New Testament and Note. On the Manage tab, paste it or upload it as a CSV, check the preview, and press **Use this plan**. Then change `planTitle` at the top of `reading-plan.js`.

## Looking after it

- Leaders can delete any post or reply.
- To remove someone, delete them in Supabase under **Authentication > Users**. Their posts and check marks go too. Change the church code as well, or they can rejoin.
- The `supabase-key` in `index.html` is the publishable key, which is meant to be public. Never put the secret key in this repository.

## For developers

`npm install`, then `npm test` (needs Google Chrome). After editing `content/` or the shared part of `reading-plan.js`, run `npm run build`, and redeploy the `weekly-email` function if `compose.js` changed. `supabase/setup.sql` recreates the database from scratch.
