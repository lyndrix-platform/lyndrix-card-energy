// The host's API, read from the window global it publishes (`window.__lyndrix_dashboard`).
//
// A card package imports nothing from the host: the host's hooks and helpers come from this object at run time.
// The types below are the slice of the host's `hostApi.ts` this package uses; keep them in step with the host.
import type * as React from 'react'
import type { EntityState } from './energy/model'

export interface HostApi {
  /** Several entities at once: `{qualified id: state | undefined}` (undefined = the host has no state for it). */
  useEntities(ids: readonly string[]): Record<string, EntityState | undefined>
  /** Is the live stream open? false = what is shown may be stale. */
  useLinkOpen(): boolean
  /** Open the host's more-info dialog of an entity. `title` replaces the entity's own name. */
  openMore(entityId: string, title?: string): void
  /** A Material symbol by name. */
  Icon: React.ComponentType<{ name: string; size?: number }>
}

export function host(): HostApi {
  const api = (window as unknown as { __lyndrix_dashboard?: HostApi }).__lyndrix_dashboard
  if (!api) throw new Error('lyndrix-card-energy: window.__lyndrix_dashboard is missing - not running inside Extended Dashboards')
  return api
}

/** What the host gives a card (its `contract.ts`): the card's configuration, entities already qualified. */
export interface CardProps {
  config: Record<string, unknown>
  dashboard: unknown
  readonly: boolean
}

/** The slice of the host's `CardDefinition` this package fills. */
export interface CardDefinition {
  component: React.ComponentType<CardProps>
  schema: Record<string, unknown>
  attributes?: string[]
  size?: (config: Record<string, unknown>) => { columns: number; rows: number }
}
