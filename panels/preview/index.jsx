import { useEffect, useId, useRef, useState } from 'react';
import { useExtension, useExtensionStorage, useStellar, useT } from 'stellar';
import { Icon } from 'stellar/ui';
import { liveViewsPanel } from '../../panel.mjs';
import { previewRotation, viewPreferences } from '../../preferences.mjs';
import { DeviceFrame } from './DeviceFrame.jsx';
import { DevicePicker } from './DevicePicker.jsx';
import { Help, troubleshooting, USBSteps } from './Help.jsx';
import { Preferences } from './Preferences.jsx';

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
  const [helpOpen, setHelpOpen] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [storedPreferences, storePreferences] = useExtensionStorage('view-preferences');
  const preferences = viewPreferences(storedPreferences);
  const { fps, quality, orientation, rotationButtons } = preferences;
  const capturePreferences = useRef({ fps, quality });
  capturePreferences.current = { fps, quality };
  const helpId = useId();
  const settingsId = useId();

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
          const opened = await extension.call('open', { preferences: capturePreferences.current });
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
            next = await extension.call('select', { token, id: target.id });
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

  useEffect(() => {
    const token = session.current?.token;
    if (token) extension.call('configure', { token, preferences: { fps, quality } }).catch(() => {});
  }, [extension, stream, fps, quality]);

  useEffect(() => {
    if (!rotationButtons || orientation !== 'auto') setTurns(0);
  }, [orientation, rotationButtons]);

  function updatePreferences(changes) {
    setSaveError(false);
    storePreferences(viewPreferences({ ...preferences, ...changes })).catch(() => setSaveError(true));
  }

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
    const connected = snapshot?.devices.find((device) => device.id === id);
    const target = id && (connected ?? snapshot?.remembered.find((device) => device.id === id));
    desired.current = target || null;
    setConnectionError(false);
    setSnapshot((previous) => previous && ({
      ...previous,
      selected: desired.current,
      state: !id ? 'idle' : connected ? 'starting' : 'usb'
    }));
    try {
      const next = await extension.call('select', { token, id });
      if (version === actionVersion.current && session.current?.token === token) setSnapshot(next);
    } catch {
      if (version === actionVersion.current && session.current?.token === token) setConnectionError(true);
    }
  }

  const devices = snapshot?.devices ?? [];
  const remembered = snapshot?.remembered ?? [];
  const selected = snapshot?.selected;
  const status = connectionError ? 'connectionError' : snapshot?.state ?? 'loading';
  const message = status === 'live' && imageFailed ? 'interrupted'
    : status === 'usb' && selected ? 'reconnect'
    : status === 'idle' && !devices.length ? 'usb'
    : status;
  const showUSBHelp = message === 'usb' || message === 'reconnect';
  const showPicker = (!selected || message === 'reconnect') && (devices.length > 0 || remembered.length > 0);
  const helpSteps = troubleshooting[message];
  const showHelp = helpOpen === 'general' || (helpOpen === 'context' && Boolean(helpSteps));
  const helpIssue = helpSteps ? message : 'general';
  const pictureVisible = live && !imageFailed;
  const showRotation = pictureVisible && rotationButtons && orientation === 'auto';
  const showStatus = !showHelp && (!showPicker || (!showUSBHelp && message !== 'idle'));
  const retryable = ['permission', 'connectionError', 'helperUnavailable', 'unavailable'].includes(status);

  useEffect(() => {
    if (!helpSteps) setHelpOpen((open) => open === 'context' ? null : open);
  }, [helpSteps]);

  const help = showHelp && (
    <Help id={helpId} issue={helpIssue} name={selected?.name} steps={troubleshooting[helpIssue]} onClose={() => setHelpOpen(null)} />
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background">
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-b border-border p-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {selected && <span className="min-w-0 max-w-72 truncate text-sm font-medium" title={selected.name}>{selected.name}</span>}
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
          {pictureVisible && (
            <span className="text-sm text-muted-foreground" role="status">{t('live')}</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {showRotation && [-1, 1, 0].filter((direction) => direction !== 0 || turns !== 0).map((direction) => {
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
          {helpSteps && (
            <button type="button"
              className="h-8 min-w-8 rounded border border-border px-2 text-sm font-semibold hover:bg-muted aria-[expanded=true]:bg-muted"
              aria-expanded={showHelp}
              aria-controls={showHelp ? helpId : undefined}
              aria-label={t('help')}
              title={t('help')}
              onClick={() => {
                setSettingsOpen(false);
                setHelpOpen((open) => open ? null : 'context');
              }}
            >
              ?
            </button>
          )}
          <button type="button"
            className="flex h-8 min-w-8 items-center justify-center rounded border border-border px-2 hover:bg-muted aria-[expanded=true]:bg-muted"
            aria-expanded={settingsOpen}
            aria-controls={settingsOpen ? settingsId : undefined}
            aria-label={t('settings')}
            title={t('settings')}
            onClick={() => {
              setHelpOpen(null);
              setSettingsOpen((open) => !open);
            }}
          >
            <Icon name="Settings" size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      {settingsOpen && (
        <Preferences id={settingsId} value={preferences} onChange={updatePreferences} saveError={saveError}
          onHelp={() => {
            setSettingsOpen(false);
            setHelpOpen('general');
          }}
        />
      )}
      {pictureVisible && showHelp && <div className="max-h-60 shrink-0 overflow-auto px-3 pt-3">{help}</div>}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3">
        {pictureVisible ? (
          <DeviceFrame
            name={selected?.name}
            size={snapshot.frameSize}
            turns={previewRotation(orientation, snapshot.frameSize, turns)}
            src={`${stream}/${snapshot.generation}?attempt=${imageAttempt}`}
            alt={t('screen', { name: selected?.name })}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="max-h-full w-full max-w-2xl overflow-auto px-2 py-3">
            {showPicker && (
              <DevicePicker connected={devices} remembered={remembered} selectedId={selected?.id} onSelect={select} />
            )}
            {showHelp && <div className={showPicker ? 'mt-4' : undefined}>{help}</div>}
            {showUSBHelp && showStatus && (
              <section className="mx-auto max-w-sm" aria-labelledby="usb-help-title">
                <h2 id="usb-help-title" className="text-sm font-semibold text-foreground" role="status">
                  {t(message, { name: selected?.name })}
                </h2>
                <USBSteps reconnect={message === 'reconnect'} />
              </section>
            )}
            {!showUSBHelp && showStatus && (
              <p className={`mx-auto max-w-sm text-center text-sm text-muted-foreground ${showPicker ? 'mt-4' : ''}`} role="status">
                {t(message, { name: selected?.name })}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
