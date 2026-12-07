// `energy-flow` - where power flows right now. Display only: the card switches nothing.
//
//        [ solar ]
//            |
//  [ grid ]--+--[ home ]        every line runs between a node and the hub in the middle
//            |
//       [ battery ]
//
import React from 'react'
import { useTranslation } from 'react-i18next'
import { host } from '../host'
import type { CardProps } from '../host'
import { NS } from '../i18n'
import { directionOf, formatPercent, formatPower, lineWidth, picture } from './model'
import type { Direction, EnergyConfig, Gap, Picture, Reading } from './model'
import { ensureStyle } from './style'

type NodeKind = 'grid' | 'solar' | 'battery' | 'home'

const W = 90
const H = 48
const HUB = { x: 160, y: 67 }
/** top-left corner of each node box and the point where its line leaves the box */
const SLOTS: Record<NodeKind, { x: number; y: number; edge: { x: number; y: number } }> = {
  solar: { x: 115, y: 0, edge: { x: 160, y: 48 } },
  grid: { x: 2, y: 43, edge: { x: 92, y: 67 } },
  home: { x: 228, y: 43, edge: { x: 228, y: 67 } },
  battery: { x: 115, y: 86, edge: { x: 160, y: 86 } },
}

interface NodeView {
  kind: NodeKind
  reading: Reading
  direction: Direction
  /** the entity a tap opens; none for a computed home */
  entity: string | undefined
  /** a battery level in percent, shown with the caption */
  level?: Reading
}

function Line({ view, picture: pic, stale }: { view: NodeView; picture: Picture; stale: boolean }) {
  const slot = SLOTS[view.kind]
  const d = `M${slot.edge.x} ${slot.edge.y}L${HUB.x} ${HUB.y}`
  const width = lineWidth(view.reading, pic.maxPower)
  const flowing = view.direction !== 'idle'
  return (
    <g className={`lxce-tone--${view.kind}`}>
      <path d={d} className={`lxce-line ${flowing ? 'lxce-line--base' : 'lxce-line--idle'}`} strokeWidth={flowing ? width : 1.5} />
      {flowing && (
        <path
          d={d}
          strokeWidth={width}
          className={`lxce-line lxce-line--flow lxce-line--${view.direction}${stale ? '' : ' lxce-line--anim'}${view.direction === 'out' ? ' lxce-line--rev' : ''}`}
        />
      )}
    </g>
  )
}

function Node({ view, lang, onOpen }: { view: NodeView; lang: string; onOpen: (entity: string) => void }) {
  const { t } = useTranslation(NS)
  const slot = SLOTS[view.kind]
  const { reading, level, kind } = view
  const label = t(`node.${kind}`)
  let value = '–'
  let unit = ''
  let caption = ''
  if (reading.ok) {
    const shown = formatPower(reading.value, lang)
    value = shown.text
    unit = shown.unit
    if (view.direction !== 'idle') {
      const key = kind === 'grid' ? (reading.value > 0 ? 'import' : 'export') : kind === 'battery' ? (reading.value > 0 ? 'discharging' : 'charging') : ''
      caption = key ? t(`caption.${key}`) : ''
    }
  } else if (reading.gap !== 'not_configured') {
    caption = t(`gap.${reading.gap as Exclude<Gap, 'not_configured'>}`)
  }
  if (level?.ok) {
    const percent = t('level', { percent: formatPercent(level.value, lang) })
    // a battery without power sensor shows its level as the value
    if (reading.ok || reading.gap === 'not_configured') {
      if (!reading.ok) {
        value = formatPercent(level.value, lang)
        unit = '%'
      } else caption = caption ? `${caption} · ${percent}` : percent
    }
  }
  const gapped = !reading.ok && !(level?.ok && reading.gap === 'not_configured')
  const spoken = `${t('aria.node', { node: label, value: `${value}${unit ? ` ${unit}` : ''}` })}${caption ? `, ${caption}` : ''}`
  const tappable = view.entity !== undefined
  const activate = () => view.entity && onOpen(view.entity)
  return (
    <g
      className={`lxce-node lxce-node--${kind}${gapped ? ' lxce-node--gap' : ''}${tappable ? ' lxce-node--tap' : ''} lxce-tone--${kind}`}
      transform={`translate(${slot.x} ${slot.y})`}
      {...(tappable
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': `${spoken}. ${t('aria.open', { node: label })}`,
            onClick: activate,
            onKeyDown: (event: React.KeyboardEvent) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                activate()
              }
            },
          }
        : { role: 'img', 'aria-label': spoken })}
    >
      <rect className="lxce-box" width={W} height={H} rx={8} />
      <text className="lxce-label" x={W / 2} y={13} textAnchor="middle">{label}</text>
      <text className="lxce-value" x={W / 2} y={30} textAnchor="middle">
        {value}
        {unit && <tspan className="lxce-unit" dx={2}>{unit}</tspan>}
      </text>
      <text className="lxce-caption" x={W / 2} y={42} textAnchor="middle">{caption}</text>
    </g>
  )
}

export function EnergyFlow({ config }: CardProps) {
  const api = host()
  const cfg = config as unknown as EnergyConfig
  const ids = [cfg.grid, cfg.solar, cfg.battery, cfg.battery_level, cfg.home].filter((id): id is string => typeof id === 'string' && id !== '')
  const states = api.useEntities(ids)
  const live = api.useLinkOpen()
  const { t, i18n } = useTranslation(NS)
  const lang = i18n.language || 'en'
  React.useInsertionEffect(ensureStyle, [])

  const pic = picture(cfg, states)
  const view = (kind: NodeKind, reading: Reading, entity: string | undefined, extra: Partial<NodeView> = {}): NodeView => ({
    kind,
    reading,
    direction: directionOf(kind, reading),
    entity,
    ...extra,
  })
  const nodes: NodeView[] = [view('grid', pic.grid, cfg.grid)]
  if (cfg.solar) nodes.push(view('solar', pic.solar, cfg.solar))
  if (cfg.battery || cfg.battery_level) {
    nodes.push(view('battery', pic.battery, cfg.battery ?? cfg.battery_level, { level: pic.level }))
  }
  nodes.push(view('home', pic.home, cfg.home))

  const title = typeof cfg.name === 'string' && cfg.name ? cfg.name : t('title')
  return (
    <div className="lxce-root" data-live={live ? 'true' : 'false'}>
      <svg className="lxce-svg" viewBox="0 0 320 134" preserveAspectRatio="xMidYMid meet" role="group" aria-label={title}>
        {nodes.map((node) => (
          <Line key={node.kind} view={node} picture={pic} stale={!live} />
        ))}
        <circle className="lxce-hub" cx={HUB.x} cy={HUB.y} r={3.5} />
        {nodes.map((node) => (
          <Node key={node.kind} view={node} lang={lang} onOpen={(entity) => api.openMore(entity)} />
        ))}
      </svg>
      {!live && (
        <span className="lxce-stale" role="status" title={t('stale_hint')}>
          <api.Icon name="cloud_off" size={14} />
          {t('stale')}
        </span>
      )}
    </div>
  )
}

/** Default footprint on the host's 12-column grid (row = 56 px): large enough for four nodes, smaller for just grid and home. */
export function sizeOf(config: Record<string, unknown>): { columns: number; rows: number } {
  const extras = Boolean(config.solar) || Boolean(config.battery) || Boolean(config.battery_level)
  return extras ? { columns: 6, rows: 4 } : { columns: 4, rows: 3 }
}
