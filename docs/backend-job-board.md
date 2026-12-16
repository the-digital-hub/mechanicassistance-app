# Job board (technician) — backend contract

The app side is **live since 2026-12-10**: `JOBS_LIVE = true` in `lib/jobs/index.ts` (the endpoints below are deployed, MA-692 and MA-693).
With the flag off, development builds would show sample openings kept in memory and release builds nothing.

## What it is

Dealerships, repair shops and other businesses post openings for technicians to work **by the hour or by the day**. A shop fills a
web form; the opening is reviewed by us, then published. Technicians see the openings near them in **Profile → Job board**, apply
with the data of their profile, and the shop contacts them directly (no chat in v1). Free for both sides in v1.

## Endpoints (technician)

All need the technician's token. Responses use the usual `{ success, message, data }` envelope.

| | |
|---|---|
| `GET /api/job-openings` | Open, approved, not expired openings within reach of the technician: their **base address** and service radius (25 mi by default), nearest first. As built by Alejandro (MA-692): 409 `job_board_base_location_missing` when the technician has no base address (the app asks them to add it); `distanceMiles` may be null. Array of `JobOpening`, with `distanceMiles`. Include `applied: true` where this technician already applied. |
| `GET /api/job-openings/:id` | One `JobOpening`. 404 when it is gone (expired, closed, rejected). |
| `POST /api/job-openings/:id/applications` | Body `{ message?: string (max 300), consent: true }`. Creates the application and **stores a snapshot of what was shared** (below). 409 when already applied. Notifies the shop (email with the snapshot). |
| `GET /api/job-alerts/me` | `{ enabled: boolean }`. Default `false`. |
| `PUT /api/job-alerts/me` | Body `{ enabled: boolean }` → `{ enabled }`. |

`consent: true` is the technician agreeing, on the screen that listed the data, to share it with that business. Reject a request
without it (400).

### `JobOpening`

```ts
{
  id: string;
  employerName?: string | null;   // KEPT BACK: null until the business answers this technician's application (contacted / interested), then the name. See "Privacy" below
  employerType: 'dealership' | 'repair_shop' | 'body_shop' | 'other';
  title: string;
  description: string;
  city: string; state: string;
  latitude?: number | null;       // approximate position of the business (see "Privacy"); the app draws only a circle around it
  longitude?: number | null;
  distanceMiles?: number | null;
  payAmount: number;              // USD
  payUnit: 'hour' | 'day';
  schedule: string;               // the shop's own words ("Weekends, early"): shown only when the structured fields below are missing
  startsOn?: string | null;       // 'YYYY-MM-DD'. The day for a by-the-day opening; the first day for a by-the-hour one
  endsOn?: string | null;         // 'YYYY-MM-DD', when it runs over several days
  days?: ('mon'|'tue'|'wed'|'thu'|'fri'|'sat'|'sun')[] | null;   // for an opening that repeats weekly
  startTime?: string | null;      // 'HH:mm', 24 hours
  endTime?: string | null;        // 'HH:mm' (earlier than startTime = overnight shift)
  specialty?: string | null;
  certifications?: string[] | null; // as the business form labels them: "ASE A5 — Brakes", "EPA Section 609"; those starting with "ASE" wear the ASE mark
  positions?: number | null;      // how many technicians are needed
  experienceYears?: number | null;
  additionalRequirements?: string | null;  // free text: "Own hand tools, valid driver license, bilingual preferred"
  applyBy?: string | null;        // 'YYYY-MM-DD': last day to apply; after it the opening is no longer listed
  publishedAt: string; expiresAt: string;  // ISO
  applied?: boolean;
}
```

The detail screen says clearly **how it is paid** (by the day: "Paid by the day", the day and its hours; by the hour: "Paid by the
hour", the days and hours, plus an estimate for one shift) and **when**, so the form should ask for these structured fields, not
only free text: for `payUnit: 'day'` a date (`startsOn`) and hours; for `payUnit: 'hour'` the days of the week (`days`), the hours
and the first day (`startsOn`, `endsOn` optional).

### Privacy of the business

Until the business answers the technician's application (marks it contacted / interested), the opening must **not** carry the business's name or its exact address: `employerName: null`, and
`latitude` / `longitude` rounded to about 1 km (the app additionally shifts the centre and shows a zone circle, never a pin). The
list and the detail then read "A dealership in Coral Springs". Applying does not reveal anything. Once the business marks the application contacted / interested, `GET` of that opening
returns the real `employerName` (and the exact address, when the app needs it later). Search is done in the app over what it
receives, so a hidden name cannot be found by searching.

### What an application shares

Taken from the technician's profile at the moment they apply: name, **photo**, phone, email, specialties, certifications (ASE and
others), service area, availability, **their ratings and reviews on the platform** (average, count and the latest reviews with
their comments, without the customers' names), plus the optional message. Nothing else. The apply sheet lists all of this before
sending, so the snapshot must match it. Keep the snapshot with the application.

## Push

When an opening is approved and published: send a push **only to technicians with `job-alerts` enabled** whose service area or
radius contains it. Data: `{ kind: 'job_opening', jobId, recipientId }` (the app routes `job_opening` to the opening, or to
`/jobs` without `jobId`). Add `job_opening` to notifications-service `ROLE_OF_KIND` as `mechanic`.

After applying, the app tells the technician: "If the business is interested, they will call you, or you will get a notification here in
the app." So when the business answers (marks the application as contacted / interested), send the technician a push
(`{ kind: 'job_application_update', jobId, recipientId }`; the backend sends it with `contacted` / `interested` (MA-693) and the app routes it to that opening, or to the board without `jobId`).

## Business side (not in the app)

A web form (portal) creates the opening: business name and type, contact (name, phone, email), title, description, address,
pay amount and unit, schedule, specialty, certification (optional), expiry. State `pending` → `approved` / `rejected` by us.
Expire on `expiresAt` (default 30 days) or when the business closes it.

> Payment is **not** handled by the app: the technician and the shop agree directly on how and when it is paid. The app only shows the offered amount and the basis (hour/day). Say so in the business form too.

## From the business form to `JobOpening`

| Business form | `JobOpening` |
|---|---|
| Workshop organization | `employerName` (kept back until the business answers the application) |
| Branch / location | `city`, `state`, `latitude`, `longitude` (approximate) |
| Technician specialty | `specialty` |
| Number of technicians required | `positions` |
| Required start date / end date | `startsOn` / `endsOn` (a one-day opening: both the same day) |
| Daily working schedule (free text) | `schedule`: shown as the shop wrote it. `days`, `startTime`, `endTime` are optional extras if the form can capture them |
| Application deadline (optional) | `applyBy` |
| Offered compensation (USD) + basis | `payAmount` + `payUnit` (`hour` \| `day`). **Decided: only hourly and daily** (the form must not offer weekly or fixed amounts) |
| Required experience (years) | `experienceYears` |
| Required certifications (chips) | `certifications[]` |
| Description of duties | `description` |
| Additional requirements | `additionalRequirements` |
| *(not in the form)* | `title`: build it from the specialty, e.g. "Brakes technician" |
