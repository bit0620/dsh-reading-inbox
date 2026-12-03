import { createElement as h } from 'react'

export const name = 'dsh-reading-inbox-client'
export const inject = ['slots']

const ID = 'dsh-reading-inbox'
const LABEL = '阅读箱'

function ReadLaterIcon(owner = {}) {
  const size = owner.size ?? 16
  return h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  },
  h('path', { d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z' }),
  h('path', { d: 'M4 5.5v16' }),
  h('path', { d: 'M8 7h8M8 11h6' }))
}

/**
 * The sidebar row and the main panel. The panel is an iframe to the plugin's
 * own same-origin route so the inbox UI can live as plain HTML/CSS/JS without
 * coupling to the host's React internals.
 */
export function apply(ctx) {
  const slots = ctx.slots

  slots.inject('sidebar.panellist', () => slots.register({
    name: 'sidebar.panellist',
    id: ID,
    order: 2,
    label: () => LABEL,
  }, ReadLaterIcon))

  slots.inject('main', () => slots.register({
    name: 'main',
    id: ID,
    key: ID,
    order: 2,
  }, () => h('iframe', {
    src: '/dsh-reading-inbox/',
    title: LABEL,
    style: {
      display: 'block',
      width: '100%',
      height: '100%',
      border: '0',
      background: 'transparent',
    },
  })))
}
