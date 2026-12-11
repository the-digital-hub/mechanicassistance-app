/**
 * The card notifications-service attaches to the notices of a request that is
 * already confirmed (MA-634): where the service is (`stage`), how it feels
 * (`tone`) and, for the main flow, which step of how many.
 *
 * The server only names the tone; the colors are this app's business (see
 * CARD_TONES in the notifications screen). Anything we do not recognise or
 * cannot read yields no card, and the notice is drawn the way it always was.
 */

export const CARD_TONES = ['success', 'progress', 'action', 'warning', 'danger', 'info'] as const;
export type CardTone = (typeof CARD_TONES)[number];

export interface NotificationCard {
    /** e.g. `en_route`, `arrived`, `parts_requested`. May be a stage this app has never seen. */
    stage: string;
    tone: CardTone;
    /** 1-based position in the main flow; only with `steps`. */
    step?: number;
    steps?: number;
}

const MAX_STEPS = 10;

const isTone = (v: unknown): v is CardTone =>
    typeof v === 'string' && (CARD_TONES as readonly string[]).includes(v);

/** FCM `data` is all text, so a number may arrive as "3". */
function toCount(v: unknown): number | undefined {
    const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
    return Number.isInteger(n) && n >= 1 && n <= MAX_STEPS ? n : undefined;
}

/** Validates one card, from the inbox (numbers) or the push (text). */
export function parseCard(raw: {
    stage?: unknown;
    tone?: unknown;
    step?: unknown;
    steps?: unknown;
} | null | undefined): NotificationCard | undefined {
    if (!raw || typeof raw.stage !== 'string' || raw.stage === '' || !isTone(raw.tone)) return undefined;
    const step = toCount(raw.step);
    const steps = toCount(raw.steps);
    const card: NotificationCard = { stage: raw.stage, tone: raw.tone };
    if (step !== undefined && steps !== undefined && step <= steps) {
        card.step = step;
        card.steps = steps;
    }
    return card;
}

/** The card of a push: `cardStage`, `cardTone`, `cardStep`, `cardSteps`. */
export function cardFromPushData(data: Record<string, unknown> | undefined): NotificationCard | undefined {
    if (!data) return undefined;
    return parseCard({
        stage: data.cardStage,
        tone: data.cardTone,
        step: data.cardStep,
        steps: data.cardSteps,
    });
}
