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

export function Help() {
  const t = useT();
  const dialog = useRef(null);
  const title = useId();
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
        <div className="mt-3 space-y-4">
          <section>
            <h3 className="text-sm font-semibold">{t('helpConnect')}</h3>
            <USBSteps />
          </section>
          <section>
            <h3 className="text-sm font-semibold">{t('helpNoVideo')}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{t('helpReconnect')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('helpPermission')}</p>
          </section>
          <section>
            <h3 className="text-sm font-semibold">{t('helpRotate')}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{t('helpRotation')}</p>
          </section>
        </div>
      </dialog>
    </>
  );
}
