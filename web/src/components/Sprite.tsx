import type { IconName } from './Icon'

const SYMBOLS: Partial<Record<IconName, string>> = {
  grid: '<rect x="3" y="3" width="6" height="6" rx="1.4"/><rect x="11" y="3" width="6" height="6" rx="1.4"/><rect x="3" y="11" width="6" height="6" rx="1.4"/><rect x="11" y="11" width="6" height="6" rx="1.4"/>',
  clock: '<circle cx="10" cy="10" r="7"/><path d="M10 6.2V10l2.6 1.6"/>',
  folder: '<path d="M3 6.2c0-.9.7-1.6 1.6-1.6h3.1l1.7 1.9h5.9c.9 0 1.6.7 1.6 1.6v6.1c0 .9-.7 1.6-1.6 1.6H4.6c-.9 0-1.6-.7-1.6-1.6z"/>',
  star: '<path d="M10 3.4l1.9 3.9 4.3.6-3.1 3 .7 4.3L10 13.2l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>',
  trash: '<path d="M4.2 6.4h11.6M8.3 6.4V5c0-.5.4-.9.9-.9h1.6c.5 0 .9.4.9.9v1.4M6 6.4l.8 8.1c0 .6.5 1 1 1h4.4c.6 0 1-.4 1-1l.8-8.1"/>',
  plus: '<path d="M10 4.5v11M4.5 10h11"/>',
  search: '<circle cx="8.8" cy="8.8" r="5.2"/><path d="M12.6 12.6L16 16"/>',
  chevron: '<path d="M6.5 8.5L10 12l3.5-3.5"/>',
  x: '<path d="M5.6 5.6l8.8 8.8M14.4 5.6l-8.8 8.8"/>',
  upload: '<path d="M10 13.5V4.6M6.4 7.7L10 4.1l3.6 3.6M4.4 15.4h11.2"/>',
  check: '<path d="M4.6 10.2l3.4 3.4 7.4-7.4"/>',
  left: '<path d="M12 4.5L6.5 10 12 15.5"/>',
  right: '<path d="M8 4.5L13.5 10 8 15.5"/>',
  open: '<path d="M11.5 4.5h4v4M15.5 4.5L9 11M8 5.6H5.9c-.7 0-1.3.6-1.3 1.3v7.2c0 .7.6 1.3 1.3 1.3h7.2c.7 0 1.3-.6 1.3-1.3v-2.1"/>',
  inbox: '<path d="M3.4 10.6 5.6 5c.2-.6.8-1 1.4-1h6c.6 0 1.2.4 1.4 1l2.2 5.6v4c0 .8-.7 1.4-1.4 1.4H4.8c-.8 0-1.4-.6-1.4-1.4z"/><path d="M3.4 10.6h3.2l.8 1.8h5.2l.8-1.8h3.2"/>',
  tag: '<path d="M9.8 3.6H4.8c-.6 0-1 .4-1 1v5c0 .3.1.5.3.7l5.6 5.6c.4.4 1 .4 1.4 0l5-5c.4-.4.4-1 0-1.4L10.5 3.9c-.2-.2-.4-.3-.7-.3z"/><circle cx="7.4" cy="7" r="1.1"/>',
  pencil: '<path d="M12.8 4.2l3 3L8 15H5v-3z"/>',
  cloud: '<path d="M6.4 14.6h7.4a3.2 3.2 0 0 0 .3-6.4 4.4 4.4 0 0 0-8.5-1.1 3.1 3.1 0 0 0 .8 7.5z"/>',
}

export function Sprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        {Object.entries(SYMBOLS).map(([name, body]) => (
          <symbol key={name} id={'i-' + name} viewBox="0 0 20 20" dangerouslySetInnerHTML={{ __html: body as string }} />
        ))}
      </defs>
    </svg>
  )
}
