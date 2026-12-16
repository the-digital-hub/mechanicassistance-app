/** Steps of the immediate and the video-call request flows, in order. */
const IMMEDIATE = ['vehicle', 'issue', 'condition', 'photos', 'location', 'confirm'] as const;
const VIDEO = ['vehicle', 'issue', 'condition', 'scanner', 'when'] as const;

/** The eyebrow badge of a step of the immediate / video-call flow, with its place in the flow: "STEP 2/6 · ISSUE". */
export function stepEyebrow(
    t: (key: string, options?: Record<string, unknown>) => string,
    type: string | string[] | undefined,
    step: (typeof IMMEDIATE)[number] | (typeof VIDEO)[number],
): string {
    const keys: readonly string[] = type === 'videocall' ? VIDEO : IMMEDIATE;
    const index = keys.indexOf(step);
    return t('requestSteps.eyebrow', { n: index + 1, total: keys.length, name: t(`requestSteps.${step}`) }).toUpperCase();
}
