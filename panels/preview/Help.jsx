import { useId, useRef } from 'react';
import { useT } from 'stellar';

export function USBSteps({ reconnect = false }) {
  const t = useT();
  return (
    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
      <li>{t('usbStepConnect')}</li>
      <li>{t('usbStepUnlock')}</li>
      <li>{t(reconnect ? 'usbStepReconnect' : 'usbStepSelect')}</li>
    </ol>
  );
}

const troubleshooting = {
  usb: ['helpTryCable'],
  reconnect: ['helpTryCable'],
  waitingForSource: ['helpTrust', 'helpReconnect'],
  unavailable: ['helpTrust', 'helpReconnect'],
  permission: ['helpCameraAccess', 'helpRetry'],
  interrupted: ['helpWait', 'helpReconnect'],
  helperUnavailable: ['helpCheckMac', 'helpReopen'],
  connectionError: ['helpRetry', 'helpReopen']
};

export function Help({ issue, name }) {
  const t = useT();
  const dialog = useRef(null);
  const title = useId();
  const steps = troubleshooting[issue];
  if (!steps) return null;
  const showUSBSteps = issue === 'usb' || issue === 'reconnect';

  return (
    <>
      <button
        type="button"
        className="h-8 min-w-8 rounded border border-border px-2 text-sm font-semibold hover:bg-muted"
        aria-haspopup="dialog"
        aria-label={t('help')}
        title={t('help')}
        onClick={() => dialog.current.showModal()}
      >
        ?
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="fixed inset-0 m-auto max-h-[calc(100%_-_1.5rem)] w-[calc(100%_-_1.5rem)] max-w-md overflow-auto rounded-lg border border-border bg-background p-4 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={title} className="text-base font-semibold">{t('help')}</h2>
          <form method="dialog">
            <button type="submit" className="rounded border border-border px-2 py-1 text-sm hover:bg-muted">
              {t('helpClose')}
            </button>
          </form>
        </div>
        <p className="mt-3 text-sm text-foreground">{t(issue, { name })}</p>
        {showUSBSteps && <USBSteps reconnect={issue === 'reconnect'} />}
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {steps.map((step) => <li key={step}>{t(step)}</li>)}
        </ul>
      </dialog>
    </>
  );
}
