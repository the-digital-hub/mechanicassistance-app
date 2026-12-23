/**
 * What a tow provider can add on site once the job is under way (a winch-out, extra labor, waiting time, tolls), priced item by item, the way a
 * locksmith adds its extras: the owner approves and pays it on the platform through the same request as a technician's parts, with no store
 * (`kind: 'extras'`, MA-737). The server has to take `extras` for a tow appointment: off with this flag if it does not.
 */
export const TOW_EXTRAS_LIVE = true;

/** The items a tow provider adds most, offered as one tap. Their words come from `appointments.onSite.tow.extras.suggestions.<id>`. */
export const TOW_EXTRA_SUGGESTIONS = ['winch', 'labor', 'waiting', 'tolls', 'dolly'] as const;
export type TowExtraSuggestion = (typeof TOW_EXTRA_SUGGESTIONS)[number];
