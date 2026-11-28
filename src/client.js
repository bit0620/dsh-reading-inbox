import { createElement as h } from 'react'

export const name = 'dsh-reading-inbox-client'
export const inject = ['slots']

const ID = 'dsh-reading-inbox'
const LABEL = '阅读收件箱'

function InboxIcon(owner = {}) {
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
  h('path', { d: 'M4 4h16v16H4z' }),
  h('path', { d: 'M4 13h4l2 3h4l2-3h4' }))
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
  }, InboxIcon))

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
