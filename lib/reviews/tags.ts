/** Preset "what stood out" options, the same step in every rating form: stars, then these, then the free text. */
export const OWNER_REVIEW_TAGS = ['on_time', 'professional', 'fair_price', 'clear_explanation', 'friendly'] as const;
export const CLIENT_REVIEW_TAGS = ['punctual', 'clear_description', 'respectful', 'easy_access'] as const;

/**
 * `POST /appointments/:id/client-review` accepts `experienceTags` (backend, 25-nov, AI). It was off while its DTO (`forbidNonWhitelisted`)
 * could have answered 400; set it back to false if an older backend ever has to be served.
 */
export const SEND_CLIENT_REVIEW_TAGS = true;

/**
 * Tags other than the form's own reach the profile's reviews: the web portals send `clear_diagnosis`, `problem_solved`, `clean_work`
 * and more. The server stores and returns the codes as they were sent, so the screen translates them and, for a code it has no text for,
 * shows it as words (`some_new_tag` -> "Some new tag") instead of the raw code.
 */
export const humanizeReviewTag = (tag: string): string => {
    const words = tag.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return words ? words.charAt(0).toUpperCase() + words.slice(1).toLowerCase() : tag;
};
