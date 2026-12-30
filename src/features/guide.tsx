import type { ReactNode } from 'react'
import { Icon, type IconName } from '../ui/kit'
import { t } from '../core/i18n'

export type WayId = 'describe' | 'sketch' | 'manual'

interface Way {
  id: WayId
  /** Accessible name; the UI tests find the buttons by it. */
  name: string
  title: string
  sub: string
  usesAi: boolean
  art: ReactNode
}

// Each drawing is the screen the way leads to, at thumbnail size.
const WAYS: Way[] = [
  {
    id: 'describe', name: t('Anlatarak kur', 'Build by describing'), title: t('Anlat', 'Describe'), sub: t('Yaz ya da söyle', 'Type or say it'), usesAi: true,
    art: (
      <>
        <rect x="1" y="9" width="78" height="22" rx="8" />
        <path d="M10 20h24" />
        <path className="hot caret" d="M39 15v10" />
        <circle className="hot-fill" cx="67" cy="20" r="6.5" />
        <path className="on-hot" d="M67 23v-6M64.6 19.4L67 17l2.4 2.4" />
      </>
    ),
  },
  {
    id: 'sketch', name: t('Çizimden kur', 'Build from a sketch'), title: t('Çiz', 'Sketch'), sub: t('Kâğıttan fotoğrafla', 'Photograph paper'), usesAi: true,
    art: (
      <>
        <path d="M3 11V4h7M77 11V4h-7M3 29v7h7M77 29v7h-7" />
        <g transform="rotate(-5 40 20)">
          <rect x="23" y="5" width="34" height="30" rx="2" />
          <path d="M29 12h13v5H29zM29 23h22" />
          <path className="hot" d="M29 29h9" />
        </g>
      </>
    ),
  },
  {
    id: 'manual', name: t('Elle kur', 'Build by hand'), title: t('Elle kur', 'By hand'), sub: t('Alanları kendin diz', 'Arrange the fields'), usesAi: false,
    art: (
      <>
        <rect x="1" y="3" width="78" height="9" rx="3" />
        <rect x="1" y="15.5" width="78" height="9" rx="3" />
        <path d="M8 7.5h22M8 20h32" />
        <rect x="1" y="28" width="78" height="9" rx="3" strokeDasharray="3 3" />
        <path className="hot" d="M40 30v5M37.5 32.5h5" />
      </>
    ),
  },
]

interface WaysProps {
  /** Without it the rack is a picture of the three ways, not a control. */
  onPick?: (way: WayId) => void
  hasAi?: boolean
}

/** The three ways to build a tool, side by side. */
export function Ways({ onPick, hasAi = true }: WaysProps) {
  return (
    <div className="rack" role={onPick ? 'group' : 'list'} aria-label={t('Kurma yolları', 'Ways to build')}>
      {WAYS.map((way) => {
        const body = (
          <>
            <svg className="art" viewBox="0 0 80 40" preserveAspectRatio="xMinYMid meet" aria-hidden="true">{way.art}</svg>
            <b>{way.title}</b>
            <span>{way.sub}</span>
            {way.usesAi && !hasAi && <span className="tag">{t('kapalı', 'off')}</span>}
          </>
        )
        return onPick
          ? <button key={way.id} className="way" aria-label={way.name} onClick={() => onPick(way.id)}>{body}</button>
          : <div key={way.id} className="way" role="listitem">{body}</div>
      })}
    </div>
  )
}

interface Capability {
  icon: IconName
  title: string
  where: string
  body: string
}

// Only what a saved tool really does, and where to find it.
const CAPABILITIES: Capability[] = [
  { icon: 'text', title: t('Yazarak değiştir', 'Change it by typing'), where: t('aracın altındaki kutu', 'box under the tool'),
    body: t('Ne değişsin, yaz; yapay zekâ değişikliği hazırlar. Uygulamadan önce kaç kaydın korunduğunu, kaç sonucun değiştiğini görürsün.', 'Say what should change and the AI prepares it. Before applying, you see how many records are kept and how many results change.') },
  { icon: 'history', title: t('Sürümler', 'Versions'), where: t('üst çubuk', 'top bar'),
    body: t('Her değişiklik yeni bir sürüm olur. Son değişikliği geri alır, eski bir sürüme dönersin.', 'Every change becomes a new version. Undo the last one, or go back to an older version.') },
  { icon: 'sliders', title: t('Dene', 'Try'), where: t('ayarı olan araçlarda', 'tools with settings'),
    body: t('Bir ayarı kaydır; kaç sonucun değişeceğini uygulamadan gör.', 'Slide a setting and see how many results would change, without applying it.') },
  { icon: 'target', title: t('Hedef bul', 'Goal seek'), where: t('kuralı olan araçlarda', 'tools with rules'),
    body: t('Bir kaydın istediğin sonuca ulaşması için gereken en düşük değeri hesaplar. Kayda bir şey yazmaz.', 'Finds the lowest value a record needs to reach the result you want. Writes nothing to the record.') },
  { icon: 'formula', title: t('Örnekle öğret', 'Teach by example'), where: t('araç menüsü', 'tool menu'),
    body: t('İki sayı alanı seç, birkaç örnek için beklediğin sonucu yaz. Ağırlıklar bu cihazda, yapay zekâ olmadan bulunur.', 'Pick two number fields and type the results you expect for a few examples. The weights are found on this device, without AI.') },
  { icon: 'press', title: t('Parça düzenleme', 'Edit one part'), where: t('parçaya basılı tut', 'hold the part'),
    body: t('Bir alana, hesaba ya da etikete basılı tut: yalnız o parçanın adını değiştir, alanı gizle, hesabı ya da kuralı kaldır.', 'Hold a field, a calculation or a label to rename just that part, hide the field, or remove the calculation or rule.') },
]

/** What every saved tool can do. Words only: these live inside a tool, not here. */
export function Capabilities() {
  return (
    <ul className="list caps">
      {CAPABILITIES.map((item) => (
        <li key={item.title} className="row">
          <span className="glyph"><Icon name={item.icon} size={18} /></span>
          <span className="grow">
            <span className="title">{item.title}<span className="at">{item.where}</span></span>
            <span className="sub">{item.body}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
