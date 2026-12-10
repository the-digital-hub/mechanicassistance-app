# Backend request: parts lookup by VIN (part numbers, prices, sellers)

**Who needs it:** the technician's "Buy the parts and continue" step (`components/on-site/screens-execution.tsx`, `ScreenBuyParts`).
**Status of the app:** the step already shows the vehicle (from the VIN), suggests part *names* as the technician types (local list, `lib/partsCatalog.ts`), takes the price and part number by hand, and lists nearby parts stores (Google Places). Everything about the part number, price and seller is still typed by hand because no service can answer "which part fits this vehicle". This request is that service.

## What the app will send

One call when the technician picks a part name (e.g. "Front brake pads"):

```
POST /api/parts/search
{
  "vin": "1FA6P8CF5H5100001",
  "part": "Front brake pads",        // the name picked in the app (English)
  "partId": "brake-pads-front",      // the id from lib/partsCatalog.ts
  "vehicle": {                        // what the VIN decode already gave (VinDecodeResult)
    "year": 2024, "make": "Ford", "model": "Mustang", "trim": "GT",
    "displacementL": 5, "engineCylinders": 8, "driveType": "RWD"
  },
  "zip": "33139"                      // optional, to prefer sellers/shipping nearby
}
```

The VIN is sent so the service can decode it again itself (do not trust the `vehicle` block for fitment). `vehicle` is a hint and a fallback.

## What the app expects back

Standard envelope `{ success, message, data }` (what `apiClient` unwraps), with `data`:

```
{
  "candidates": [
    {
      "partNumber": "BC1Z-2001-A",        // manufacturer / OE part number, the SKU the technician needs
      "brand": "Motorcraft",
      "title": "Front Disc Brake Pad Set",
      "price": 89.5,                      // USD, number
      "currency": "USD",
      "seller": "Example Auto Parts",
      "url": "https://…",                 // where it is sold
      "imageUrl": "https://…",            // optional
      "fitment": "confirmed" | "likely" | "unknown",
      "source": "ebay" | "partstech" | "…"
    }
  ],
  "vehicleLabel": "2024 Ford Mustang GT 5.0L"
}
```

- Up to 10 candidates, best match first. Empty `candidates` is a normal answer (HTTP 200), not an error.
- `fitment` says how sure the source is that it fits this vehicle. The app shows "confirmed" differently from "likely".
- The technician confirms one candidate in the app; only then does the part number go into the order. The app never auto-fills a part number from an unconfirmed candidate.

## Suggested source for a first version: eBay Motors (Browse API)

- OAuth *client credentials* token, cached until it expires (the key stays on the server, never in the app).
- `GET /buy/browse/v1/item_summary/search` on the US marketplace (`X-EBAY-C-MARKETPLACE-ID: EBAY_US`), in the Parts & Accessories category, with the **compatibility filter** built from the decoded VIN (year, make, model, trim, engine) so only listings that declare fitment for that vehicle come back.
- The manufacturer / OE part number comes from the listing's item specifics (aspects such as *Manufacturer Part Number* and *OE/OEM Part Number*); if the search summary lacks them, fetch the item.
- Please check eBay's current docs: the exact filter syntax, which categories support it and rate limits have changed over time. If a listing has no part number the candidate is still returned, with `partNumber: null`.

Alternatives with real catalogue fitment (ACES/PIES) and distributor inventory: PartsTech, Nexpart, WHI. They need a commercial agreement. The response above is shaped so the source can be swapped without an app release.

## Update (2026-12-07): the app side is written, and the order of sources

**App:** each part in the list now has a **"Find part #"** button (`components/on-site/PartNumberFinder.tsx`, `lib/dao/PartsSearchDAO.ts`). It calls `POST /api/parts/search` with `{ vin, part }`, lists up to 5 candidates (brand, part number, price, seller, fitment badge) and the technician taps **Use** to fill the part number (and the price if it is empty). Nothing is filled in on its own, and the screen reminds the technician to check the number at the counter. The flag `PARTS_LOOKUP_LIVE` in `lib/parts.ts` is **on since 2026-12-10**: the endpoint is deployed with the eBay source live in production (MA-688, MA-690). If the source fails the backend answers 503 and the screen falls back to manual entry.

**Order of sources (please implement in this order, the response shape is the same for all):**
1. **A parts catalogue with real fitment** (PartsTech or Nexpart; ACES/PIES is the data standard they use, not a vendor). Best answer: `fitment: "confirmed"`.
2. **eBay Motors (Browse API with the compatibility filter)**, as the quick first version. Note: eBay lists the Buy APIs as needing an *additional license* on top of the free developer keyset. Please check that the keyset (application pending approval, ~1 day) can call the Browse search before building on it.
3. **AI as a last resort only**: the model with web search and the decoded VIN, returning candidates with the URL each number came from, always `fitment: "unknown"` or `"likely"`, never `"confirmed"`. A model alone must not be the source of a part number: it can invent plausible ones. Cache by `(vin, part)` so it is not asked twice.

The app labels `confirmed` / `likely` / `unknown` differently, so the technician always knows how sure the source is.

## Behaviour and limits

- **Auth:** the technician's normal bearer token. Role `mechanic` only.
- **VIN decode:** reuse the existing `GET /api/vehicles/vin/:vin` logic (NHTSA vPIC) inside the service. The app also calls that endpoint from the technician's session to show trim and engine; please confirm a technician is allowed to call it for a customer's VIN, or tell us which endpoint to use instead (the request's `vehicle` block does not include trim or engine today).
- **Cache:** by `(vin, partId)` for some hours; part numbers and fitment barely change. Prices can be cached for minutes, not hours.
- **Rate limit:** per technician, and a global ceiling on the external source.
- **Errors:** `502`/`503` when the source is down (the app falls back to typing the part number by hand), `400` for a bad VIN or unknown `partId`. Never a 500 for "no results".
- **Privacy:** log VIN and part, not the technician's location. `zip` is optional and is not stored.

## Order and rollout

New endpoint only, nothing existing changes, so it can be deployed before the app. The app side is a small change once this exists: a "Find part number" action per part that calls this endpoint and shows the candidates to confirm.
