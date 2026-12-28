# One Story reading plan, Christ Church

A web page where people sign in with their email, check off the year's readings (Old Testament, Psalms and Proverbs, New Testament, or any mix), and watch the church's window fill with light. Discussion happens in Church Center, and the weekly email goes out from Planning Center.

- **`demo.html`** is for showing people. It has sample readers and saves only in that browser.
- **`index.html`** is the real one. It is connected to the church's Supabase project.

| File | What it is |
|---|---|
| `reading-plan.js` | The whole app. This is the one file the church website needs. |
| `content/` | The 2027 plan and the welcome letter |
| `demo-data.js` | The same content, packaged for the demo |
| `supabase/` | Database setup. `2026-12-simplify.sql` and `2026-12-no-invite.sql` were one-time changes to the live project. |
| `manifest.webmanifest`, `icons/` | What a phone needs to keep it on the home screen as an app |
| `tools/`, `tests/` | For whoever maintains the code |

## Put it online

People use it on the church website, at https://www.christchurchtn.com/reading-plan. That page loads `reading-plan.js` from Netlify, which publishes every push to `main` on GitHub within a minute or two. So a change here reaches the church page without touching Wix.

- Church page (the one to share): https://www.christchurchtn.com/reading-plan
- Demo: https://christchurch-reading-plan.netlify.app/demo.html
- Netlify copy of the real one, for testing: https://christchurch-reading-plan.netlify.app/

## Before real people can sign in

The database is ready and holds the 2027 plan. Sign-in codes go out by email, and that needs three things.

1. **An email service.** Supabase's built-in email only reaches people on your Supabase team. Make an account at [resend.com](https://resend.com), add the church's domain, and copy the DNS records it gives you into Wix (Domains > Manage DNS). Then connect it in Supabase under **Authentication > SMTP**.
2. **The message.** In Supabase under **Authentication > Email Templates**, change both **Confirm sign up** and **Magic link** to:
   ```html
   <h2>Your reading plan code</h2>
   <p>Enter this code to sign in: <b>{{ .Token }}</b></p>
   ```
3. **The limits.** Under **Authentication > URL Configuration**, set the Site URL to the church page above (https://www.christchurchtn.com/reading-plan). Under **Authentication > Rate Limits**, raise the email limit. It starts at 30 an hour, too few for a Sunday announcement.

## Who can join

Anyone with an email address. They get a code by email, enter it, then give their name and choose their readings. There is no invite code. People only ever see their own check marks and the church's totals, never anyone else's name or progress, so a stranger joining does no harm. Old links ending in `?invite=...` still work.

## On people's phones

People can save the reading plan to their phone's home screen, and it then opens like an app. Apple lets no website add itself to an iPhone's home screen, so on phones the page shows a "Show me how" button with pictures of each step for that phone and browser. It appears on the sign-in screen, so people add it first and only sign in once, and on the Today page until the person hides it. On Android it is a one-tap "Add to home screen" button where Chrome offers it. The steps are also under the person's name.

The steps save whichever page the person is on. From the Netlify address (https://christchurch-reading-plan.netlify.app/) the icon is the church crest, named "One Story". From the Wix page, the icon is the one set in Wix under **Settings > Favicon**.

On iPhone, the home-screen app keeps its own sign-in, so someone already signed in on the web enters one more email code the first time they open it.

- The icons are in `icons/`, made from the crest by `node tools/icons.mjs`.
- The name under the icon, "One Story", is in `manifest.webmanifest` and `index.html`.

## Church Center

To put a "Talk about it" link on the Today page, add `church-center-url="https://...churchcenter.com/..."` to the tag in `index.html` (or set `churchCenterUrl` at the top of `reading-plan.js`). Without it, the link is hidden.

## The welcome letter

It is the `Welcome` row in the `intros` table, and shows on the Today page, closed until someone opens it. Edit it in Supabase under **Table Editor > intros**. The same table has room for book introductions in a later year: one row per book (such as `Genesis`), with `reviewed` turned on when it is ready.

## Put it on the church website (Wix)

**Simplest:** add a "Reading plan" button that links to the real address.

**Inside a page:** this needs a Wix Premium plan with a connected domain and no Wix ads.
1. In the editor, add a **Custom Element** and choose **Server URL**.
2. URL: `https://christchurch-reading-plan.netlify.app/reading-plan.js`
3. Tag name: `church-reading-plan`
4. Attributes: copy `supabase-url` and `supabase-key` from `index.html`, and add `logo` = `off`, since the site already shows it.

Don't use Wix's "Embed HTML" box. It puts the page in an iframe, and Safari limits what those can remember, so iPhone users may keep getting signed out.

## Next year

Make a spreadsheet with the same columns as `content/one-story-2027.csv`: Date (as 2028-01-01), Old Testament, Psalms and Proverbs, New Testament and Note. Write book names in full (Proverbs 1:1-7, not Prov 1:1-7) so the Read links and finished-book count work. Save it as CSV in `content/`, run `node tools/plan-sql.mjs content/one-story-2028.csv > plan.sql`, and paste `plan.sql` into the Supabase SQL Editor. Check marks are kept by date, so last year's simply stop counting. Then change `planTitle` at the top of `reading-plan.js`, and the welcome letter.

## Looking after it

- To remove someone, delete them in Supabase under **Authentication > Users**. Their check marks go too.
- The `supabase-key` in `index.html` is the publishable key, which is meant to be public. Never put the secret key in this repository.

## For developers

`npm install`, then `npm test` (needs Google Chrome). After editing `content/`, run `npm run build`. `supabase/setup.sql` recreates the database from scratch.
