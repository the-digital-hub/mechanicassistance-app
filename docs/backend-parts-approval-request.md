# Backend request: the owner's approval (and payment) for the parts the technician buys

**Who needs it:** the technician's "Buy the parts and continue" step (`ScreenBuyParts`, `components/on-site/screens-execution.tsx`) and the vehicle owner's appointment screen (`app/(tabs)/appointments/[id].tsx`, card `PartsApprovalCard`).

**Today (what is simulated):** the technician taps "Send approval to vehicle owner" and the app flips to "approved" after 2 seconds with a timer. Nothing leaves the phone: the owner is never asked, no money moves, and the parts and the store are not saved (the appointments README already lists "the buy-parts branch" as simulated). This request makes it real.

The app code is already written against this contract and stays on the simulation until the flag `PARTS_APPROVAL_LIVE` (`lib/parts.ts`) is switched on, so the backend can ship first without breaking any build.

## Flow

1. The technician picks the parts and the store, taps **Send approval**. The app creates a *parts request* on the appointment (status `pending`).
2. The owner gets a push ("Parts need your approval") and sees a card on the appointment: the parts with their prices, the store, the total, **Approve** and **Decline**.
3. **Approve** charges the owner's payment method for the total and marks the request `approved`. **Decline** marks it `rejected` (optional reason).
4. The technician's phone moves on live: `approved` unlocks "Get the parts and continue to the job"; `rejected` shows the reason and lets the technician change the list and send again.

## Endpoints (appointments-service)

All with the usual envelope `{ success, message, data }` and the JWT of the caller. "Mechanic" and "owner" are the two parties of the appointment; anyone else gets 404.

```
POST /api/appointments/:id/parts-requests                 (mechanic)
{
  "parts": [ { "label": "Front brake pads", "partNumber": "BC1Z-2001-A", "price": 89.5 } ],   // partNumber optional; price is USD and must be > 0
  "store": { "name": "Advance Auto Parts", "address": "303 N University Dr, Pembroke Pines, FL",
             "latitude": 26.0, "longitude": -80.2, "phone": "+19549816452" },                 // phone optional
  "total": 89.5                                                                               // the server recomputes it from `parts` and rejects a mismatch
}
→ 201 data: PartsRequest
   409 `parts_request_pending` when the appointment already has a pending one (the app cancels it first when the technician edits)
   409 `appointment_not_in_progress` when the visit is not checked in yet
   422 validation (empty list, price <= 0, more than 20 parts)

GET  /api/appointments/:id/parts-requests/current         (mechanic or owner)
→ 200 data: PartsRequest   (the latest one, any status)   |   404 when there is none

POST /api/appointments/:id/parts-requests/:requestId/approve   (owner)
→ 200 data: PartsRequest (status approved, `paidAt`)
   402 `payment_failed`   (card declined: the request stays pending, the app tells the owner)
   409 `parts_request_not_pending`

POST /api/appointments/:id/parts-requests/:requestId/reject    (owner)   body { "reason"?: string (<= 200) }
→ 200 data: PartsRequest (status rejected)

POST /api/appointments/:id/parts-requests/:requestId/cancel    (mechanic)
→ 200 data: PartsRequest (status cancelled)   // only while pending
```

### PartsRequest

```
{
  "id": "uuid",
  "appointmentId": "uuid",
  "status": "pending" | "approved" | "rejected" | "cancelled" | "expired",
  "parts": [ { "label": string, "partNumber": string | null, "price": number } ],
  "store": { "name": string, "address": string, "latitude": number, "longitude": number, "phone": string | null },
  "total": number,                 // USD
  "reason": string | null,         // the owner's reason when rejected
  "createdAt": ISO, "respondedAt": ISO | null, "paidAt": ISO | null,
  "expiresAt": ISO                 // suggested: 30 min after creation; then `expired`
}
```

## Realtime and push

- WebSocket event **`parts_request_update`** to both parties on every status change: `{ "appointmentId", "requestId", "status" }`. The app listens for it (`context/SocketContext.tsx` `SERVER_EVENTS`) and re-reads `GET …/current`. Until the event exists the app also polls `current` every 5 s while the technician is waiting, so a missing event only costs latency.
- Push to the owner when a request is created: title "Parts need your approval", body "{{mechanic}} asks you to approve ${{total}} in parts", data `{ "type": "parts_request", "appointmentId" }`. Tapping opens the appointment (`/appointments/:id`), where the card is. Push to the technician when it is approved or rejected.

## Payment (needs a decision from you)

- Charge the owner's default payment method for `total` at approval time (same rail as the service payment). Failure → 402 and the request stays `pending`.
- The money for the parts is the platform's to reimburse the technician for what was bought (or to pay the store): how the technician is reimbursed (a line on the closing invoice, "Auto parts (owner-approved)", already exists as copy in the owner portal) is yours to define. The app only needs `approved` to mean "the owner paid, go buy it".
- If the final price at the counter differs from the approved total, that is out of scope here (a second request can be created after cancelling).

## Update 2026-12-07: what the app now does and what it needs from the backend

The technician's flow changed after this contract was written. The app already behaves like this (still simulated until `PARTS_APPROVAL_LIVE`), and these points need the backend:

1. **Keep the purchase on the visit.** After approval the app stores the order (parts with label / part number / price, store, total) **only on the phone** (AsyncStorage `partsOrder:<appointmentId>`), because the visit has no field for it. A reinstall or another device loses it. Please persist the approved `PartsRequest` and return it with the visit / appointment (`GET /api/appointments/:id` or `…/parts-requests/current`, which already returns the latest one with any status), so the close-out, the owner's invoice and the technician's summary read it from the server. The app can then drop the local copy.
2. **The technician's payout includes the parts.** The close-out screen ("What you'll receive") now shows `service + parts` with the detail: service (agreed price) + one line per part + **Total to receive** (e.g. $171.35 + $230 = $401.35). The app adds them up itself. The payout and the final invoice have to match that: parts are reimbursed to the technician in the final payment.
3. **What "approved" means for the money (decision needed).** The app tells the technician: "The payment for the parts is released. You pay for them at the store and get it back in the final payment." That implies the owner is charged (or the amount held) at approval and the technician is reimbursed at the end. Please confirm: charge vs authorization hold at approval, what happens if the job is cancelled afterwards (refund), and whether the owner's final invoice shows the parts as their own line.
4. **Changes in the flow, no backend impact:** there is no pickup ticket or receipt code any more (the technician buys at the store on their own and comes back); the request must carry the chosen store with `latitude`, `longitude` and `phone`; the app does not let the technician send without a real chosen store.
5. **Stores search runs on a Google key inside the app** (Places API New, `places:searchNearby`, `auto_parts_store`, 16 km, phone and opening hours). Suggest a small endpoint in the backend (`GET /api/parts-stores?lat=&lng=`) that proxies it so the key stays server-side and can be rate-limited; the app would switch to it with no UI change. Until then the key ships in the builds (restricted to the app's bundle id / package).

## What the app sends and reads (for reference)

- Technician: creates, polls/reads `current`, cancels when it edits the list while `pending`.
- Owner: reads `current` (and gets it by push), approves or rejects.
- Nothing else in the app changes: when `PARTS_APPROVAL_LIVE` is off, the simulation stays exactly as it is.

**Jira:** MA-689 (Alejandro Ortiz).

## Update (2026-12-08): the owner follows the parts run (status and map)

When the technician heads out to buy the approved parts, the vehicle owner's appointment screen shows a card: "{name} went to buy your parts", the store (name and address) and a map with the store pin and the technician's last known position (`components/appointments/PartsRunCard.tsx`). It stays off with `PARTS_APPROVAL_LIVE` and the backend can ship first.

**Needed on the `PartsRequest` (all optional for older builds):**
- `departedAt`, `returnedAt` (ISO or null) and `mechanicLocation: { latitude, longitude, updatedAt } | null`.

**Endpoints (mechanic only, idempotent, only on an `approved` request):**
- `POST /api/appointments/:id/parts-requests/:requestId/depart` — the technician tapped "Head out for the parts" (the app calls it when the "out for the parts" screen opens). Sets `departedAt`.
- `POST /api/appointments/:id/parts-requests/:requestId/return` — the technician tapped "I'm back at the job". Sets `returnedAt`.
- Both return the `PartsRequest`, and send the WS event `parts_request_update { appointmentId, requestId, status }` to the owner.

**Position:** while `departedAt` is set and `returnedAt` is not, `mechanicLocation` is the technician's last position (the same one the existing trip tracking uses, whatever the visit status). The owner's app asks `…/parts-requests/current` every 15 seconds while the card is showing. If there is no position the card shows the store pin only.
