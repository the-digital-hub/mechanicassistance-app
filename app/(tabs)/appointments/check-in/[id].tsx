import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppointments } from '@/context/AppointmentsContext';
import { useSocket } from '@/context/SocketContext';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { partsRequestDAO } from '@/lib/dao/PartsRequestDAO';
import { notifyPartsRunChanged } from '@/lib/parts/partsRunSignal';
import { PARTS_APPROVAL_LIVE } from '@/lib/parts';
import { onSiteDAO, OnSiteStep, OnSiteVisit, RedirectReasonId } from '@/lib/dao/OnSiteDAO';
import { OnSiteCaptureProvider } from '@/components/on-site/MediaSlot';
import { ScreenDiagnosticsVin } from '@/components/on-site/screens-vin';
import { getVinCapture, saveVinCapture, type VinCapture } from '@/lib/onsite/vin';
import { isTowingRequest } from '@/lib/towing/offers';
import { towStageDAO } from '@/lib/dao/TowStageDAO';
import { getCurrentPositionOrNull } from '@/lib/location/currentPosition';
import { isLocksmithRequest } from '@/lib/locksmith/draft';
import { reportedIssue, ScreenArrived, ScreenCheckIn, ScreenCheckinDone, ScreenCheckoutStart, ScreenDiagnosticsObd, ScreenDiagnosticsPhotos, ScreenFeasibility, ScreenRetry } from '@/components/on-site/screens-checkin';
import { DoneVariant, ScreenCloseService } from '@/components/on-site/screens-checkout';
import { ScreenCloseout } from '@/components/on-site/screens-closeout';
import { ScreenTowRoute } from '@/components/on-site/screens-towing';
import { tripMapData } from '@/lib/towing/tripMap';
import { towingTrip } from '@/lib/towing/trip';
import { ScreenLocksmithExtras } from '@/components/on-site/screens-locksmith';
import { PartsOrder, PartsSummary, RedirectReason, ScreenBuyParts, ScreenPartsRun, ScreenEvaluateOptions, ScreenFinalCheck, ScreenResolveIncident } from '@/components/on-site/screens-execution';
import { FlowHeader, OS, Phase, PhaseContext, ServiceJobContext, Spinner } from '@/components/on-site/ui';
import { useGlobalSearchParams, useRouter } from 'expo-router';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { goBackOr } from '@/lib/navigation/goBackOr';
import { refLabel } from '@/lib/refCode';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { appAlert } from '@/lib/ui/appAlert';

// On-site assistance flow, from check-in to close-out (design: "Vehicle On-Site
// Assistance V2"), backed by appointments-service's on-site endpoints: the
// check-in is verified server-side, captures are uploaded, progress is saved
// so the flow resumes where it was left, and the close-out completes the job.
// OBD codes are read off the uploaded scanner report by the document service
// (an `obd_update` socket event says when). Still simulated: the "buy parts" branch.

// 'arrived', 'checkin-done', 'resolve-outcome', 'checkout-start', 'proof', 'diagnostics-vin', 'tow-route' and 'final-check' are app-only for now: the visit does not store them, so they are never saved as `step`.
type Screen = 'checkin' | 'arrived' | 'resolve-outcome' | 'checkout-start' | 'proof' | 'retry' | 'diagnostics-vin' | 'final-check' | 'checkin-done' | 'tow-route' | OnSiteStep;

const TITLE_KEY: Record<Screen, string> = {
    checkin: 'checkin', arrived: 'checkin', 'checkin-done': 'checkin', retry: 'retry', incident: 'incident', 'diagnostics-vin': 'diagnosticsVin', 'diagnostics-obd': 'diagnosticsObd', 'resolve-outcome': 'resolve', 'tow-route': 'towRoute', 'checkout-start': 'videoOut', proof: 'videoOut',
    'diagnostics-photos': 'diagnosticsPhotos', validating: 'validating', feasibility: 'feasibility',
    'options-checkin': 'options', 'buy-parts': 'buyParts', resolve: 'resolve', 'final-check': 'maintenance', 'options-execution': 'options',
    'video-out': 'videoOut', close: 'close', done: 'done',
};

const PHASE_OF: Record<Screen, Phase> = {
    checkin: 'checkin', arrived: 'checkin', 'checkin-done': 'checkin', retry: 'checkin', incident: 'checkin', 'diagnostics-vin': 'checkin', 'diagnostics-obd': 'checkin', 'diagnostics-photos': 'checkin',
    validating: 'checkin',
    // "Can you resolve it on site?" (and what follows from the answer: parts, or handing the job on) still belongs to the check-in:
    // the assistance, the work itself, starts after it.
    feasibility: 'checkin', 'options-checkin': 'checkin', 'buy-parts': 'checkin',
    resolve: 'execution', 'final-check': 'execution', 'tow-route': 'execution', 'resolve-outcome': 'execution', 'options-execution': 'execution',
    'checkout-start': 'checkout', proof: 'checkout',
    'video-out': 'checkout', close: 'checkout', done: 'checkout',
};

// Where the header's back button goes. Screens missing here have no in-flow back
// (check-in leaves the flow; the rest are one-way, as in the design).
const BACK_OF: Partial<Record<Screen, Screen>> = {
    retry: 'checkin', 'diagnostics-photos': 'diagnostics-vin', 'diagnostics-obd': 'diagnostics-photos',
    feasibility: 'diagnostics-obd', 'options-checkin': 'feasibility', 'buy-parts': 'feasibility', resolve: 'checkin-done',
    'options-execution': 'resolve', 'final-check': 'resolve', 'tow-route': 'resolve', 'resolve-outcome': 'final-check', 'checkout-start': 'resolve-outcome', proof: 'checkout-start',
};

/** Screen to reopen a saved visit on. */
function resumeScreen(visit: OnSiteVisit, isTow = false, noObd = isTow): Screen {
    if (visit.closedAt) return 'done';
    // "Validating" is a transient check; rerun it from the last capture step (OBD). A tow has no scanner step: that is the photos.
    if (visit.step === 'validating' || (noObd && visit.step === 'diagnostics-obd')) return noObd ? 'diagnostics-photos' : 'diagnostics-obd';
    // The "issue details" screen is gone: a visit still at that step starts at the VIN.
    if (visit.step === 'incident') return 'diagnostics-vin';
    // The exit-capture step is gone (its photos are taken on the Resolve screen): a visit left there goes on to close.
    if (visit.step === 'video-out') return 'close';
    return visit.step;
}

export default function OnSiteFlowScreen() {
    const { id: rawId } = useGlobalSearchParams();
    const id = Array.isArray(rawId) ? rawId[0] : rawId || '';
    const router = useRouter();
    const { t } = useTranslation();
    const { getAppointmentById, refresh: refreshAppointments } = useAppointments();
    const appointment = getAppointmentById(id);
    // A tow is not read with a scanner: its check-in goes from the photos straight on, with no OBD step, no scanner row in the summary and no
    // reminder to upload a report. Every other kind of job keeps the flow as it was.
    const isTow = isTowingRequest(appointment);
    // A locksmith may not have got into the vehicle: the licence plate is the one photo it asks for, not the dashboard.
    const isLocksmith = !isTow && isLocksmithRequest(appointment);
    // Neither is read with a scanner: no OBD step, no scanner row in the summary and no reminder to upload a report.
    const noObd = isTow || isLocksmith;

    const [loading, setLoading] = React.useState(true);
    const [visit, setVisit] = React.useState<OnSiteVisit | null>(null);
    const [screen, setScreen] = React.useState<Screen>('checkin');
    // The VIN of the vehicle the owner asked help for, to check the one the mechanic captures against it.
    const [requestVin, setRequestVin] = React.useState<string | null>(null);
    // What the owner saved with the vehicle (trim, engine...): the parts step uses it instead of decoding the VIN again.
    const [requestVehicle, setRequestVehicle] = React.useState<NonNullable<AssistanceRequest['vehicle']> | null>(null);
    // A tow's destination and route, for the stop where the provider drives it there; and when the provider headed out (kept on the phone).
    const [towDetails, setTowDetails] = React.useState<AssistanceRequest['towingDetails']>(null);
    const towLegKey = `towLeg:${id}`;
    const [towDepartedAt, setTowDepartedAt] = React.useState<string | null>(null);
    React.useEffect(() => {
        let alive = true;
        AsyncStorage.getItem(towLegKey).then((raw) => { if (alive && raw) setTowDepartedAt((cur) => cur ?? raw); }).catch(() => undefined);
        return () => { alive = false; };
    }, [towLegKey]);
    // On the road with the vehicle: the owner is told it is hooked up and heading to the destination. The server takes each stage once and in order,
    // and answers the same time to one it already has, so asking again (a reopened screen, a failed first try) is safe.
    React.useEffect(() => {
        if (screen !== 'tow-route' || !isTow || !id) return;
        let alive = true;
        (async () => {
            try {
                await towStageDAO.mark(id, 'hooked');
                if (alive) await towStageDAO.mark(id, 'en_route_dropoff');
            } catch { /* the job goes on; the owner sees the next stage that does arrive */ }
        })();
        return () => { alive = false; };
    }, [screen, isTow, id]);
    // The job's address as coordinates: the parts stores are looked up around it.
    const jobLat = Number(appointment?.locationLat);
    const jobLng = Number(appointment?.locationLng);
    const jobLocation = React.useMemo(
        () => (appointment?.locationLat != null && appointment?.locationLng != null && Number.isFinite(jobLat) && Number.isFinite(jobLng) ? { lat: jobLat, lng: jobLng } : null),
        [appointment?.locationLat, appointment?.locationLng, jobLat, jobLng],
    );
    React.useEffect(() => {
        if (!id) return;
        let cancelled = false;
        assistanceDAO
            .getById(id)
            .then((req) => { if (cancelled) return; setRequestVin(req?.vehicle?.vin ?? null); setRequestVehicle(req?.vehicle ?? null); setTowDetails(req?.towingDetails ?? null); })
            .catch(() => undefined); // no VIN to compare with: the step works as before
        return () => {
            cancelled = true;
        };
    }, [id]);
    const [doneVariant, setDoneVariant] = React.useState<DoneVariant>('completed');
    // The parts bought are only known here (the visit has no field for them yet): kept on the device so a reload or reopening the job does not lose them.
    // The owner follows the parts run: tell the server when the technician heads out and when they are back (once the approval is live).
    const tellOwner = (what: 'depart' | 'returned') => {
        if (!PARTS_APPROVAL_LIVE) return;
        void partsRequestDAO.getCurrent(id).then((r) => (r && r.status === 'approved' ? partsRequestDAO[what](id, r.id) : null)).then(() => notifyPartsRunChanged()).catch(() => undefined);
    };
    const partsKey = `partsOrder:${id}`;
    const [partsOrder, setPartsOrderState] = React.useState<PartsOrder | null>(null);
    const setPartsOrder = React.useCallback((order: PartsOrder | null) => {
        setPartsOrderState(order);
        void (order ? AsyncStorage.setItem(partsKey, JSON.stringify(order)) : AsyncStorage.removeItem(partsKey)).catch(() => undefined);
    }, [partsKey]);
    React.useEffect(() => {
        let alive = true;
        AsyncStorage.getItem(partsKey).then((raw) => { if (alive && raw) setPartsOrderState((cur) => cur ?? (JSON.parse(raw) as PartsOrder)); }).catch(() => undefined);
        return () => { alive = false; };
    }, [partsKey]);
    const [redirectReason, setRedirectReason] = React.useState<RedirectReason | null>(null);
    const [vinCapture, setVinCapture] = React.useState<VinCapture | null>(null);

    // What the mechanic scanned or typed for the VIN lives on the device (the visit has no field for it yet).
    React.useEffect(() => {
        if (id) void getVinCapture(id).then(setVinCapture);
    }, [id]);

    // A request not accepted yet has no appointment, and a video call has no
    // visit: asking would only earn a 404/409 from the server.
    const hasVisit =
        !!appointment && (appointment.assistanceType ?? appointment.type) !== 'videocall';

    // Resume a visit already checked in (the app may have been closed mid-way).
    React.useEffect(() => {
        if (!id || !hasVisit) {
            setLoading(false);
            return;
        }
        let cancelled = false;
        setLoading(true);
        onSiteDAO
            .get(id)
            .then((v) => {
                if (cancelled || !v) return;
                setVisit(v);
                setScreen(resumeScreen(v, isTow, noObd));
                if (v.outcome === 'redirected') setDoneVariant('redirected');
            })
            .catch(() => appAlert(t('appointments.onSite.common.error')))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [id, hasVisit, t]);

    // The scanner report is read in the background; refresh when it is in.
    // Also when the owner confirms or disputes the close-out (`onSiteStage`).
    const { lastMessage } = useSocket();
    React.useEffect(() => {
        const refreshes = lastMessage?.type === 'obd_update' || lastMessage?.type === 'owner_review_submitted'
            || (lastMessage?.type === 'appointment_update' && !!lastMessage?.payload?.onSiteStage);
        const eventId = lastMessage?.payload?.id ?? lastMessage?.payload?.appointmentId;
        if (!refreshes || !hasVisit || eventId !== id) return;
        onSiteDAO.get(id).then((v) => v && setVisit(v)).catch(() => { /* next event retries */ });
    }, [lastMessage, id, hasVisit]);

    const obdFilled = visit?.obdStatus === 'ready' || visit?.obdStatus === 'manual';

    const captureContext = React.useMemo(() => ({ appointmentId: id, media: visit?.media ?? [] }), [id, visit?.media]);

    // Every hook goes above the "not found" return below: a render that returns early after one that did not breaks the hook order
    // (the appointment can drop out of the list for a moment while it refreshes).
    // The validating screen turns into the check-in complete one once the diagnostic is in.
    // Can't resolve: two steps (why, then the maintenance check).
    const [optionsStep, setOptionsStep] = React.useState<'why' | 'checklist'>('why');
    // The answer to "can you resolve it on site?", kept here too: the visit it is saved to comes back a moment later.
    const [feasibilityChoice, setFeasibilityChoice] = React.useState<'yes' | 'parts' | 'no' | null>(null);
    // True while the diagnostic is being sent (a second tap on "next" does nothing).
    const submittingDiagnostic = React.useRef(false);
    // The technician chose "Continue without the photos": the server's check names them as missing, which must not send them back.
    // (A hook: it must stay above the early return below.)
    const photosSkipped = React.useRef(false);
    // The close-out summary lists what was captured, scanned and checked: ask the server for the visit as it is now (captures upload
    // while the technician moves through the steps, and the copy held here is from before them).
    React.useEffect(() => {
        if (screen !== 'close' || !id) return;
        let cancelled = false;
        onSiteDAO.get(id).then((fresh) => { if (!cancelled && fresh) setVisit(fresh); }).catch(() => undefined);
        return () => { cancelled = true; };
    }, [screen, id]);

    if (!appointment) {
        return (
            <View className="flex-1" style={{ backgroundColor: OS.page }}>
                <FlowHeader title={t('appointments.detail.notFound')} onBack={() => router.back()} />
                <View className="flex-1 items-center justify-center p-6">
                    <Text className="font-outfit-bold text-lg" style={{ color: OS.text }}>{t('appointments.detail.notFound')}</Text>
                </View>
            </View>
        );
    }

    /** Saves a change to the visit; failures surface but never block the flow. */
    const save = (changes: Parameters<typeof onSiteDAO.update>[1]) => {
        if (!visit) return;
        onSiteDAO
            .update(id, changes)
            .then(setVisit)
            .catch(() => { /* best-effort autosave; the next change retries */ });
    };

    const go = (s: Screen) => {
        setScreen(s);
        if (s !== 'checkin' && s !== 'arrived' && s !== 'resolve-outcome' && s !== 'checkout-start' && s !== 'proof' && s !== 'retry' && s !== 'done' && s !== 'diagnostics-vin' && s !== 'final-check' && s !== 'tow-route' && s !== 'checkin-done') save({ step: s });
    };

    const checkIn = async (method: 'pin' | 'qr', code: string) => {
        try {
            const result = await onSiteDAO.checkIn(id, method, code);
            if (result.ok) {
                setVisit(result.visit);
                setScreen('arrived');
                // Checking in moves the appointment to in progress: the dashboard and the lists must say so now, not "en route".
                void refreshAppointments();
            } else if (result.reason === 'mismatch') {
                setScreen('retry');
            } else {
                appAlert(t('appointments.checkIn.locked'));
            }
        } catch {
            appAlert(t('appointments.onSite.common.error'));
        }
    };

    // The diagnostic is validated on the server (it names the photos still missing); there is no screen for it: on success the flow moves
    // on to step 4, on failure it goes back to the photos with what is missing.
    const submitDiagnostic = () => {
        if (submittingDiagnostic.current) return;
        submittingDiagnostic.current = true;
        onSiteDAO
            .submitDiagnostic(id, photosSkipped.current)
            .then(() => go('feasibility'))
            .catch(() => {
                if (photosSkipped.current) {
                    go('feasibility');
                    return;
                }
                // The photos the backend still wants: a locksmith is only asked for the plate.
                appAlert(t(isLocksmith ? 'appointments.onSite.validating.missingPlate' : 'appointments.onSite.validating.missing'));
                go('diagnostics-photos');
            })
            .finally(() => { submittingDiagnostic.current = false; });
    };

    const chooseFeasibility = (feasibility: 'yes' | 'parts' | 'no', next: Screen) => {
        setScreen(next);
        setFeasibilityChoice(feasibility);
        // The check-in complete is app-only: only the answer is stored, the visit stays on this step until the assistance starts.
        save(next === 'checkin-done' ? { feasibility } : { feasibility, step: next as OnSiteStep });
    };

    const redirect = (r: RedirectReason) => {
        setOptionsStep('why');
        setDoneVariant('redirected');
        setRedirectReason(r);
        go('close');
    };

    const close = async () => {
        try {
            const closed = await onSiteDAO.close(
                id,
                doneVariant === 'redirected' ? 'redirected' : 'resolved',
                redirectReason?.id as RedirectReasonId | undefined,
                redirectReason?.note || undefined,
            );
            setVisit(closed);
            setScreen('done');
        } catch {
            appAlert(t('appointments.onSite.common.error'));
        }
    };

    const inOptions = screen === 'options-checkin' || screen === 'options-execution';
    const back = inOptions && optionsStep === 'checklist'
        ? () => setOptionsStep('why')
        : screen === 'checkin'
        ? () => goBackOr(router, { pathname: '/appointments/[id]', params: { id } })
        : screen === 'done'
            ? () => router.replace('/(tabs)/appointments')
            : screen === 'close'
                // A resolved repair came through the final check; a redirected one, from the resolve screen.
                ? () => go(doneVariant === 'completed' ? 'proof' : 'resolve')
                : screen === 'feasibility' && noObd ? () => go('diagnostics-photos')
                : screen === 'resolve-outcome' && isTow ? () => go('tow-route')
                : screen === 'resolve-outcome' && isLocksmith ? () => go('resolve')
                : BACK_OF[screen] ? () => go(BACK_OF[screen]!) : undefined;
    const checklist = visit?.maintenanceChecklist ?? {};
    const saveChecklist = (c: Record<string, boolean>) => save({ maintenanceChecklist: c });

    let body: React.ReactNode = null;
    switch (screen) {
        case 'checkin': body = <ScreenCheckIn onSubmit={checkIn} onMismatch={() => setScreen('retry')} />; break;
        case 'arrived': body = <ScreenArrived appointment={appointment} onStart={() => setScreen('diagnostics-vin')} />; break;
        case 'retry': body = <ScreenRetry onRetry={() => setScreen('checkin')} vehicle={appointment.car ?? null} refCode={appointment.refCode ?? null} />; break;
        case 'diagnostics-vin':
            body = (
                <ScreenDiagnosticsVin
                    initial={vinCapture}
                    requestVin={requestVin}
                    onNext={(capture) => {
                        setVinCapture(capture);
                        void saveVinCapture(id, capture);
                        go('diagnostics-photos');
                    }}
                />
            );
            break;
        case 'diagnostics-photos': body = <ScreenDiagnosticsPhotos dashboardRequired={!isLocksmith} onNext={(skipped) => { photosSkipped.current = skipped; if (noObd) submitDiagnostic(); else go('diagnostics-obd'); }} />; break;
        case 'diagnostics-obd':
            body = <ScreenDiagnosticsObd appointmentId={id} visit={visit} onVisit={setVisit} enteredVin={vinCapture?.vin} onNext={submitDiagnostic} />;
            break;
        case 'checkin-done':
            // The close of the check-in: what it covered, and the way into the assistance. The "out getting the parts" stop is only for a
            // technician who went to buy them: a locksmith carries its materials, and what it lists here are extras asked of the owner.
            body = partsOrder && !isLocksmith && !isTow ? <ScreenPartsRun order={partsOrder} onChangeStore={(store) => setPartsOrder({ ...partsOrder, store })} onBack={() => go('resolve')} onDepart={() => tellOwner('depart')} onReturned={() => tellOwner('returned')} /> : <ScreenCheckinDone visit={visit} noScanner={noObd} noDashboard={isLocksmith} vin={vinCapture?.vin ?? null} feasibility={feasibilityChoice ?? visit?.feasibility ?? null} onStart={() => go('resolve')} />;
            break;
        case 'feasibility':
            body = (
                <ScreenFeasibility
                    appointment={appointment}
                    obdCodes={visit?.obdCodes ?? []}
                    onYes={() => chooseFeasibility('yes', 'checkin-done')}
                    onNeedParts={() => chooseFeasibility('parts', 'buy-parts')}
                    onNo={() => chooseFeasibility('no', 'options-checkin')}
                    tow={isTow}
                    locksmith={isLocksmith}
                />
            );
            break;
        case 'buy-parts':
            // A locksmith or a tow buys no parts: this stop is where it lists the items it adds, for the owner to approve.
            body = isLocksmith || isTow
                ? <ScreenLocksmithExtras appointmentId={id} tow={isTow} onDone={(order) => { setPartsOrder(order); go('checkin-done'); }} onSkip={() => chooseFeasibility('yes', 'checkin-done')} />
                : <ScreenBuyParts appointmentId={id} obdFilled={obdFilled} vehicle={appointment.car ?? null} vin={requestVin} saved={requestVehicle} jobLocation={jobLocation} onDone={(order) => { setPartsOrder(order); go('checkin-done'); }} />;
            break;
        case 'options-checkin':
            body = <ScreenEvaluateOptions context="checkin" onSelect={redirect} checklist={checklist} onChecklistChange={saveChecklist} step={optionsStep} onStepChange={setOptionsStep} />;
            break;
        case 'resolve':
            body = (
                <ScreenResolveIncident
                    issue={reportedIssue(appointment)}
                    bought={partsOrder}
                    workStartedAt={visit?.workStartedAt ?? null}
                    workNotes={visit?.workNotes ?? ''}
                    onWorkNotesChange={(workNotes) => save({ workNotes })}
                    part="work"
                    tow={isTow}
                    locksmith={isLocksmith}
                    // A tow and a locksmith job have no maintenance checklist: finishing the work goes straight to how it went.
                    onWorkDone={() => {
                        if (isLocksmith) { go('resolve-outcome'); return; }
                        if (!isTow) { go('final-check'); return; }
                        // Hooked up and heading out: the time is kept so the road clock counts from it, and the owner's live map already follows the truck.
                        const at = new Date().toISOString();
                        setTowDepartedAt(at);
                        void AsyncStorage.setItem(towLegKey, at).catch(() => undefined);
                        go('tow-route');
                    }}
                    onProofDone={() => undefined}
                    onResolved={() => undefined}
                    onNotResolved={() => undefined}
                />
            );
            break;
        case 'tow-route': {
            const trip = towingTrip(towDetails);
            body = (
                <ScreenTowRoute
                    departedAt={towDepartedAt}
                    pickup={jobLocation ? { latitude: jobLocation.lat, longitude: jobLocation.lng } : null}
                    trip={jobLocation ? tripMapData(towDetails, { latitude: jobLocation.lat, longitude: jobLocation.lng }) : null}
                    destinationAddress={trip?.destination?.kind === 'address' ? trip.destination.address : null}
                    destinationTbd={trip?.destination?.kind === 'tbd'}
                    seed={id}
                    onDelivered={() => {
                        // Delivered: when the destination was left "to be agreed" the server needs to know where the vehicle was left, so the position goes with it.
                        void (async () => {
                            try {
                                const tbd = trip?.destination?.kind === 'tbd';
                                const pos = tbd ? await getCurrentPositionOrNull(5000) : null;
                                await towStageDAO.mark(id, 'delivered', pos ? { deliveryLat: pos.coords.latitude, deliveryLng: pos.coords.longitude } : undefined);
                            } catch { /* the close-out does not wait for it */ }
                        })();
                        setScreen('resolve-outcome');
                    }}
                />
            );
            break;
        }
        case 'final-check':
            body = <ScreenFinalCheck checklist={checklist} onChecklistChange={saveChecklist} onDone={() => setScreen('resolve-outcome')} />;
            break;
        case 'checkout-start':
            body = <ScreenCheckoutStart noChecklist={isTow || isLocksmith} issue={reportedIssue(appointment)} parts={partsOrder ? { count: partsOrder.parts.length, total: partsOrder.partsTotal } : null} workStartedAt={visit?.workStartedAt ?? null} checklist={checklist} onStart={() => setScreen('proof')} />;
            break;
        case 'resolve-outcome':
        case 'proof':
            // How it went (still the assistance), then the photos of the result (check-out): each its own stop, both from the same component.
            body = (
                <ScreenResolveIncident
                    issue={reportedIssue(appointment)}
                    workStartedAt={visit?.workStartedAt ?? null}
                    workNotes={visit?.workNotes ?? ''}
                    onWorkNotesChange={(workNotes) => save({ workNotes })}
                    part={screen === 'proof' ? 'proof' : 'outcome'}
                    tow={isTow}
                    locksmith={isLocksmith}
                    onWorkDone={() => undefined}
                    onProofDone={() => go('close')}
                    onResolved={() => setScreen('checkout-start')}
                    onNotResolved={() => go('options-execution')}
                />
            );
            break;
        case 'options-execution':
            body = <ScreenEvaluateOptions context="execution" onSelect={redirect} checklist={checklist} onChecklistChange={saveChecklist} step={optionsStep} onStepChange={setOptionsStep} />;
            break;
        case 'close':
            body = (
                <ScreenCloseService
                    variant={doneVariant}
                    partsCost={partsOrder?.partsTotal ?? 0}
                    partsList={partsOrder?.parts}
                    locksmith={isLocksmith}
                    redirectReason={redirectReason}
                    serviceAmount={visit?.serviceAmount ?? null}
                    checkedInAt={visit?.checkedInAt ?? null}
                    visit={visit}
                    vehicle={appointment.car ?? null}
                    vin={vinCapture?.vin ?? null}
                    requestCode={refLabel(appointment.refCode, appointment.id)}
                    onClose={close}
                />
            );
            break;
        case 'done':
            body = visit ? (
                <ScreenCloseout
                    visit={visit}
                    noObd={noObd}
                    requestCode={refLabel(appointment.refCode, appointment.id)}
                    onVisit={setVisit}
                    onBackToDashboard={() => {
                        // Flow finished: empty the appointments stack so the tab doesn't reopen check-in.
                        if (router.canDismiss()) router.dismissAll();
                        router.navigate('/(tabs)/dashboard');
                    }}
                />
            ) : null;
            break;
    }

    return (
        <KeyboardAvoidingView className="flex-1" style={{ backgroundColor: OS.page }} behavior="padding">
            <FlowHeader
                title={screen === 'done' ? t('appointments.closeout.title') : t(`appointments.onSite.titles.${TITLE_KEY[screen]}`, { context: isTow || isLocksmith ? 'service' : undefined })}
                onBack={loading ? () => goBackOr(router, { pathname: '/appointments/[id]', params: { id } }) : back}
                closeIcon={screen === 'done'}
            />
            {loading ? (
                <View className="flex-1 items-center justify-center"><Spinner /></View>
            ) : (
                <OnSiteCaptureProvider value={captureContext}>
                    {/* The phase bar is drawn by each screen's scroll, not pinned here: only the header and the buttons below stay fixed. */}
                    <ServiceJobContext.Provider value={isTow || isLocksmith}>
                    <PhaseContext.Provider value={screen !== 'done' ? PHASE_OF[screen] : null}>
                        {/* key resets each screen's local state when navigating between steps */}
                        <View key={screen} className="flex-1">{body}</View>
                    </PhaseContext.Provider>
                    </ServiceJobContext.Provider>
                </OnSiteCaptureProvider>
            )}
        </KeyboardAvoidingView>
    );
}
