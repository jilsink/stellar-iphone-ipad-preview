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

export const troubleshooting = {
  general: ['helpTryCable', 'helpCameraAccess'],
  usb: ['helpTryCable'],
  reconnect: ['helpTryCable'],
  waitingForSource: ['helpTrust', 'helpReconnect'],
  unavailable: ['helpTrust', 'helpReconnect'],
  permission: ['helpCameraAccess', 'helpRetry'],
  interrupted: ['helpWait', 'helpReconnect'],
  helperUnavailable: ['helpCheckMac', 'helpReopen'],
  connectionError: ['helpRetry', 'helpReopen']
};

export function Help({ id, issue, name, steps, onClose }) {
  const t = useT();
  const showUSBSteps = issue === 'usb' || issue === 'reconnect' || issue === 'general';

  return (
    <section
      id={id}
      className="mx-auto max-w-sm rounded-lg border border-border p-3"
      aria-labelledby={`${id}-title`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id={`${id}-title`} className="text-sm font-semibold text-foreground">{t(issue === 'general' ? 'troubleshooting' : issue, { name })}</h2>
        <button type="button" className="rounded border border-border px-2 py-0.5 text-xs hover:bg-muted" onClick={onClose}>
          {t('close')}
        </button>
      </div>
      {showUSBSteps && <USBSteps reconnect={issue === 'reconnect'} />}
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {steps.map((step) => <li key={step}>{t(step)}</li>)}
      </ul>
    </section>
  );
}
