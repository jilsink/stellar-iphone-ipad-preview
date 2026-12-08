import { useT } from 'stellar';
import { frameRates, orientations, qualityPresets } from '../../preferences.mjs';

const selectStyle = 'min-w-0 rounded border border-border bg-background px-2 py-1 text-sm text-foreground';

export function Preferences({ id, value, onChange, onHelp, saveError }) {
  const t = useT();
  return (
    <section id={id} className="shrink-0 overflow-auto border-b border-border px-3 py-3" style={{ maxHeight: '50%' }} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-sm font-semibold">{t('settings')}</h2>
      <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-3">
        <label className="flex flex-col gap-1 text-sm">
          {t('frameRate')}
          <select className={selectStyle} value={value.fps} onChange={(event) => onChange({ fps: Number(event.target.value) })}>
            {frameRates.map((fps) => <option key={fps} value={fps}>{fps} fps</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('quality')}
          <select className={selectStyle} value={value.quality} onChange={(event) => onChange({ quality: event.target.value })}>
            {Object.keys(qualityPresets).map((quality) => (
              <option key={quality} value={quality}>{t(`quality_${quality}`)}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('orientation')}
          <select className={selectStyle} value={value.orientation} onChange={(event) => onChange({ orientation: event.target.value })}>
            {orientations.map((mode) => (
              <option key={mode} value={mode}>{t(`orientation_${mode}`)}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-3 flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" checked={value.rotationButtons} onChange={(event) => onChange({ rotationButtons: event.target.checked })} />
        {t('showRotationButtons')}
      </label>
      <button type="button" className="mt-3 text-sm text-foreground underline underline-offset-2" onClick={onHelp}>
        {t('troubleshooting')}
      </button>
      <details className="mt-3 border-t border-border pt-2 text-sm">
        <summary className="cursor-pointer font-medium">{t('faq')}</summary>
        <dl className="mt-2 space-y-3">
          {['USB', 'FrameRate', 'Privacy'].map((topic) => (
            <div key={topic}>
              <dt className="font-medium">{t(`faq${topic}Question`)}</dt>
              <dd className="mt-0.5 text-muted-foreground">{t(`faq${topic}Answer`)}</dd>
            </div>
          ))}
        </dl>
      </details>
      {saveError && <p className="mt-2 text-sm text-muted-foreground" role="status">{t('settingsSaveError')}</p>}
    </section>
  );
}
