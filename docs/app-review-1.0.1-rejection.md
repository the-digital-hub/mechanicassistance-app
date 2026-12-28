# App Review — rechazo de 1.0.1 (build 146), 6-dic-2026

Apple rechazó la primera versión (submission 6ba5e454-b100-460f-b43b-64defd974dd3) por dos motivos. La reenvío entra sola a la cola acelerada.

## 1. Guideline 2.1(a): falló «Sign in with Apple» (iPad Air 11" M3, iPadOS 27.2.1)
Apple no dio el texto del error. Falta reproducirlo: probar el inicio con Apple en iPhone **y en iPad** (`supportsTablet: true`) con un build de TestFlight, con una cuenta nueva (sin haber entrado antes) y con «Hide My Email». El código está en `lib/firebase/auth.ts` (`signInWithApple`: Apple → credencial de Firebase → sesión del backend). Ver qué paso falla (Apple, Firebase, o el alta en el backend).

## 2. Guideline 2.5.4: `UIBackgroundModes: location` sin función visible
La función existe y es solo de técnicos: `hooks/useMechanicLocationBroadcast.ts` + `lib/location/backgroundLocationTask.ts`. Entre «Head out» y el fin del trabajo, el técnico manda su posición cada 10 s (HTTP, porque iOS suspende el socket en segundo plano) para que el cliente lo siga en el mapa con el teléfono bloqueado. Nunca en videollamadas ni sin trabajo abierto; muestra el indicador azul del sistema.

**Respuesta a Apple (Reply to App Review):**

> Thank you for the review. The "location" background mode is required by a core feature used by technicians (service providers), not by customers, which is why it may not be visible when testing as a customer. When a technician accepts an on-site job and taps "Head out", the app shares the technician's position with the customer so they can follow the technician's arrival on a map, even when the phone is locked or the app is in the background (iOS suspends our real-time connection in the background, so the app sends each position over HTTPS). Tracking runs only between "Head out" and the end of that job, shows the system's blue location indicator, and stops automatically. It is never used for video-call services or outside an active job. We have attached a screen recording on a physical device showing this feature, and we added the same explanation to the App Review Notes.

**Nota para «Notes» de App Review Information:**

> Background location (UIBackgroundModes: location): used only by technician accounts, from "Head out" until the job ends, so the customer can follow the technician on the map with the phone locked. Demo video attached. To see it as a technician, use the demo technician account below and accept the on-site job created by the demo customer.
> Demo technician: [usuario / clave de demostración — a definir]

**Video (en un teléfono real, 1–2 min):** cliente pide una asistencia en sitio → el técnico la acepta → se ve el permiso → «Head out» (indicador azul) → bloquear el teléfono del técnico y moverse → en el teléfono del cliente el pin se mueve → al terminar el trabajo, el seguimiento se corta. No sirve el simulador: Apple pide un dispositivo físico.

## Qué se dejó atrás en el build que se reenvía
Hasta que el backend lo confirme, el build vuelve a: edad mínima del dueño 18 (`lib/setup/age.ts`), agendado a 8 días (`DAYS_AHEAD` en `lib/scheduled/draft.ts` y `date-time.tsx`) y el texto «7 DAYS PERIOD» — ACTUALIZADO el 7-dic: el agendado y el texto ya están en 15 días; falta confirmar el backend (BI). Para volver a 16 años y 15 días: cambiar esas tres constantes y el texto en los locales (ver backlog BI y el pedido del agendado).
