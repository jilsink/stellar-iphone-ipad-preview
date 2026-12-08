import { useT } from 'stellar';

export function DevicePicker({ connected, remembered, selectedId, onSelect }) {
  const t = useT();
  const connectedIds = new Set(connected.map((device) => device.id));
  const options = [...new Map([...remembered, ...connected].map((device) => [device.id, device])).values()];
  if (!options.length) return null;

  return (
    <div className="flex flex-wrap justify-center gap-3">
      {options.map((device) => {
        const online = connectedIds.has(device.id);
        const waiting = !online && selectedId === device.id;
        const tablet = /ipad/i.test(device.name);
        const duplicate = options.some((other) => other.id !== device.id && other.name === device.name);
        return (
          <button
            key={device.id}
            type="button"
            onClick={() => onSelect(device.id)}
            aria-pressed={selectedId === device.id}
            className="flex w-40 max-w-full flex-col items-center gap-2 rounded-lg border border-border bg-background px-3 py-4 text-center hover:bg-muted aria-[pressed=true]:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span className="flex h-16 items-end justify-center">
              <span
                aria-hidden="true"
                className={`relative block border-2 ${tablet ? 'h-12 w-16 rounded-lg' : 'h-16 w-9 rounded-xl'} ${online ? 'border-foreground/65 bg-foreground/10' : 'border-border bg-muted/40'}`}
              >
                <span className={`absolute left-1/2 top-1 -translate-x-1/2 rounded-full bg-current opacity-40 ${tablet ? 'size-0.5' : 'h-0.5 w-2.5'}`} />
              </span>
            </span>
            <span className="w-full break-words text-sm font-medium">{device.name}{duplicate && ` (${device.id.slice(-6)})`}</span>
            <span className="text-xs text-muted-foreground">{t(online ? 'deviceConnected' : waiting ? 'deviceWaiting' : 'deviceDisconnected')}</span>
          </button>
        );
      })}
    </div>
  );
}
