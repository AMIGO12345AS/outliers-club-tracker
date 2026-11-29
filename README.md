# Outliers Club tracker

A Sites-hosted community tracker. A fresh D1 database contains no sample accounts, payments, progress or curriculum. Skool data import and synchronization are not configured. Workflow fixtures run only against a separate in-memory test database.

## Open the club

1. Sign in with ChatGPT using the email configured in the hosted `FOUNDER_EMAIL` setting.
2. Open **Cohorts**, create a cohort and set its start date. An optional one- or two-day offline break after day 18 shifts the remaining release dates.
3. Use **Members → Invite member** to authorize a member's sign-in email. Use **Access → Invite staff** to authorize a Developer or Community Manager. Each invitation binds to the authenticated account ID at first sign-in. Share the site link separately. For a restricted Sites audience, grant the same person viewer access in Sites.
4. To reconcile an enrolment, use **Finance → Record payment**, enter its unique reference and verify it after checking the payment. Verification activates a pending programme membership. Verifying a continuation renewal extends access by 30 days from the later of the payment date and the existing expiry.
5. A member can open released activities, record completions, access private blueprint prompts, and opt into their cohort leaderboard. Profile preferences default to hidden. Staff can use **Follow-ups** to flag a member or log contact.

| Role | Access |
| --- | --- |
| Founder | Programme, community operations, finance and account access |
| Developer | Programme, community operations and finance |
| Community Manager | Curriculum, cohorts, events, member lifecycle, follow-ups and operational reports |
| Member | Own programme, profile, progress, events and opted-in cohort leaderboard |

## Runtime and verification

The app uses the hosted Sites sign-in gateway, a Vinext Worker and D1. The gateway supplies verified identity headers. Keep the Worker behind that gateway. The API checks account access and permissions on each request. Activity and payment mutations use transactional audit records and record revisions. Payment values are stored in integer paise.

Use Node 24 for the local checks. Run these commands in the tracker directory.

```sh
npm ci
node --test tests/workflows.test.mjs
npx tsc --noEmit
npm run build
```

The schema lives in `db/schema.ts`. Generate new migrations with `npm run db:generate`. For a new local database, apply the SQL files in filename order after building.

```sh
for migration in drizzle/*.sql; do
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file "$migration"
done
npm start
```

The local Worker can display the sign-in screen. The hosted gateway handles interactive ChatGPT login. The workflow test uses an isolated database and fixture identities for all four roles.

The sign-in and programme cover use a mountain landscape from [Unsplash](https://images.unsplash.com/photo-1464822759023-fed622ff2c3b).
