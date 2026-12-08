import { useEffect, useRef, useState } from 'react';
import { useExtension, useStellar, useT } from 'stellar';
import { liveViewsPanel } from '../../panel.mjs';
import { DeviceFrame } from './DeviceFrame.jsx';
import { Help, USBSteps } from './Help.jsx';

export default function Preview({ liveViews = false }) {
  const stellar = useStellar();
  const extension = useExtension();
  const t = useT();
  const session = useRef(null);
  const desired = useRef(null);
  const actionVersion = useRef(0);
  const [snapshot, setSnapshot] = useState(null);
  const [stream, setStream] = useState('');
  const [connectionError, setConnectionError] = useState(false);
  const [run, setRun] = useState(0);
  const [imageAttempt, setImageAttempt] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const [turns, setTurns] = useState(0);

  useEffect(() => {
    if (!liveViews) stellar.setInstance(liveViewsPanel).catch(() => {});
  }, [liveViews, stellar]);

  useEffect(() => {
    let active = true;
    let timer;
    setSnapshot(null);
    setConnectionError(false);

    const poll = async () => {
      try {
        if (!session.current) {
          const opened = await extension.call('open');
          if (!active) {
            extension.call('release', { token: opened.token }).catch(() => {});
            return;
          }
          session.current = opened;
          setStream(opened.stream);
        }
        const { token } = session.current;
        const version = actionVersion.current;
        let next = await extension.call('status', { token });
        if (!active) return;
        if (!next) {
          session.current = null;
          setStream('');
          setSnapshot(null);
        } else if (version === actionVersion.current) {
          const target = desired.current;
          if (target && !next.selected) {
            if (next.devices.some((device) => device.id === target.id)) {
              next = await extension.call('select', { token, id: target.id });
            } else if (['idle', 'waitingForSource'].includes(next.state)) {
              next = { ...next, selected: target, state: 'usb' };
            }
          }
          if (active && version === actionVersion.current) setSnapshot(next);
        }
        setConnectionError(false);
      } catch {
        if (active) setConnectionError(true);
      }
      if (active) timer = setTimeout(poll, 750);
    };
    poll();

    return () => {
      active = false;
      clearTimeout(timer);
      const closing = session.current;
      session.current = null;
      if (closing) extension.call('release', { token: closing.token }).catch(() => {});
    };
  }, [extension, run]);

  const live = snapshot?.state === 'live' && !connectionError && Boolean(stream && snapshot.frameSize);
  useEffect(() => {
    setImageFailed(false);
  }, [live, snapshot?.generation, stream]);
  useEffect(() => {
    if (!live || !imageFailed) return;
    const retry = setTimeout(() => {
      setImageFailed(false);
      setImageAttempt((attempt) => attempt + 1);
    }, 1000);
    return () => clearTimeout(retry);
  }, [live, imageFailed]);

  async function select(id) {
    const token = session.current?.token;
    if (!token) return;
    const version = ++actionVersion.current;
    if (id !== desired.current?.id) setTurns(0);
    const target = id && (snapshot?.devices.find((device) => device.id === id) ?? snapshot?.selected);
    desired.current = target || null;
    setConnectionError(false);
    setSnapshot((previous) => previous && ({
      ...previous,
      selected: desired.current,
      state: id ? 'starting' : 'idle'
    }));
    try {
      const next = await extension.call('select', { token, id });
      if (version === actionVersion.current && session.current?.token === token) setSnapshot(next);
    } catch {
      if (version === actionVersion.current && session.current?.token === token) setConnectionError(true);
    }
  }

  const devices = snapshot?.devices ?? [];
  const selected = snapshot?.selected;
  const status = connectionError ? 'connectionError' : snapshot?.state ?? 'loading';
  const message = status === 'live' && imageFailed ? 'interrupted'
    : status === 'usb' && selected ? 'reconnect'
    : status === 'idle' && !devices.length ? 'usb'
    : status;
  const showUSBHelp = message === 'usb' || message === 'reconnect';
  const retryable = ['permission', 'connectionError', 'helperUnavailable', 'unavailable'].includes(status);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border p-3">
        {devices.map((device, index) => (
          <button
            key={device.id}
            type="button"
            aria-pressed={device.id === selected?.id}
            className="max-w-72 truncate rounded border border-border px-2 py-1 aria-[pressed=true]:bg-muted"
            title={device.name}
            onClick={() => select(device.id)}
            disabled={device.id === selected?.id}
          >
            {device.name}{devices.some((other, otherIndex) => otherIndex !== index && other.name === device.name) ? ` (${device.id.slice(-6)})` : ''}
          </button>
        ))}
        {selected && (
          <button type="button" className="rounded border border-border px-2 py-1" onClick={() => select(null)}>
            {t('stop')}
          </button>
        )}
        {retryable && (
          <button
            type="button" className="rounded border border-border px-2 py-1"
            onClick={() => status === 'connectionError' || status === 'helperUnavailable' || !selected
              ? setRun((value) => value + 1)
              : select(selected?.id ?? null)}
          >
            {t('retry')}
          </button>
        )}
        {live && !imageFailed && (
          <span className="text-sm text-muted-foreground" role="status">{t('live')}</span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {live && !imageFailed && [-1, 1, 0].filter((direction) => direction !== 0 || turns !== 0).map((direction) => {
            const label = t(direction === -1 ? 'rotateLeft' : direction === 1 ? 'rotateRight' : 'resetRotation');
            return (
              <button
                key={direction}
                type="button"
                className="h-8 min-w-8 rounded border border-border px-2 text-base hover:bg-muted"
                aria-label={label}
                title={label}
                onClick={() => setTurns((value) => direction === 0 ? 0 : (value + direction + 4) % 4)}
              >
                <span aria-hidden="true">{direction === -1 ? '↶' : direction === 1 ? '↷' : '0°'}</span>
              </button>
            );
          })}
          <Help issue={message} name={selected?.name} />
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3">
        {live && !imageFailed ? (
          <DeviceFrame
            name={selected?.name}
            size={snapshot.frameSize}
            turns={turns}
            src={`${stream}/${snapshot.generation}?attempt=${imageAttempt}`}
            alt={t('screen', { name: selected?.name })}
            onError={() => setImageFailed(true)}
          />
        ) : showUSBHelp ? (
          <section className="max-h-full w-full max-w-sm overflow-auto px-2 py-3" aria-labelledby="usb-help-title">
            <h2 id="usb-help-title" className="text-sm font-semibold text-foreground" role="status">
              {t(message, { name: selected?.name })}
            </h2>
            <USBSteps reconnect={message === 'reconnect'} />
          </section>
        ) : (
          <p className="max-w-sm text-center text-sm text-muted-foreground" role="status">
            {t(message, { name: selected?.name })}
          </p>
        )}
      </div>
    </div>
  );
}
