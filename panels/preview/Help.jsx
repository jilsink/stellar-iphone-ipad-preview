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
  usb: ['helpTryCable'],
  reconnect: ['helpTryCable'],
  waitingForSource: ['helpTrust', 'helpReconnect'],
  unavailable: ['helpTrust', 'helpReconnect'],
  permission: ['helpCameraAccess', 'helpRetry'],
  interrupted: ['helpWait', 'helpReconnect'],
  helperUnavailable: ['helpCheckMac', 'helpReopen'],
  connectionError: ['helpRetry', 'helpReopen']
};

export function Help({ id, issue, name, steps }) {
  const t = useT();
  const showUSBSteps = issue === 'usb' || issue === 'reconnect';

  return (
    <section
      id={id}
      className="mx-auto max-w-sm rounded-lg border border-border p-3"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="text-sm font-semibold text-foreground">{t(issue, { name })}</h2>
      {showUSBSteps && <USBSteps reconnect={issue === 'reconnect'} />}
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {steps.map((step) => <li key={step}>{t(step)}</li>)}
      </ul>
    </section>
  );
}
