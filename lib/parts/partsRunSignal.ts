// The technician's own "Head out" / "I'm back" taps change the parts run, but the server only pushes parts_request_update
// to the owner: this tells the location broadcaster on this device to look again right away.
const listeners = new Set<() => void>();

export function onPartsRunChanged(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
}

export function notifyPartsRunChanged(): void {
    listeners.forEach((fn) => fn());
}
