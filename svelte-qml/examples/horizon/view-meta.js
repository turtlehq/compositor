export function resolveViewTitle(viewTitles, id) {
  return viewTitles?.[id] ?? id
}

export function resolveViewIcon(viewIcons, id) {
  return viewIcons?.[id] ?? 'file'
}

export function resolveViewFavicon(viewFavicons, id) {
  return viewFavicons?.[id] ?? ''
}
