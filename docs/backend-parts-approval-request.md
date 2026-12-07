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

## What the app sends and reads (for reference)

- Technician: creates, polls/reads `current`, cancels when it edits the list while `pending`.
- Owner: reads `current` (and gets it by push), approves or rejects.
- Nothing else in the app changes: when `PARTS_APPROVAL_LIVE` is off, the simulation stays exactly as it is.

**Jira:** MA-689 (Alejandro Ortiz).
