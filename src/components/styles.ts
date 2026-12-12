// Shared class names, so buttons, fields and lists look the same everywhere.

export const primaryButton =
  'pressable inline-flex h-12.5 items-center justify-center gap-2 rounded-xl bg-accent px-5 font-semibold text-white disabled:opacity-40'

export const secondaryButton =
  'pressable inline-flex h-12.5 items-center justify-center gap-2 rounded-xl bg-fill px-5 font-semibold text-accent disabled:opacity-40'

/** Destructive actions, e.g. delete. */
export const dangerButton =
  'pressable inline-flex h-12.5 items-center justify-center gap-2 rounded-xl bg-fill px-5 font-semibold text-redpen disabled:opacity-40'

/** A plain, tinted text button, like links in iOS. */
export const quietButton =
  'pressable inline-flex h-11 items-center gap-2 rounded-lg px-3 text-accent disabled:opacity-40'

export const iconButton =
  'pressable grid size-11 shrink-0 place-items-center rounded-full text-accent disabled:opacity-30'

/** Without a width, so each use can set its own. */
export const textInput =
  'h-11 rounded-xl bg-fill px-3 text-body text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent'

export const fieldLabel = 'mb-1.5 block px-1 text-small text-muted'

export const sectionTitle = 'mb-2 px-1 text-title font-semibold'

/** An inset grouped list: rounded card, rows separated by hairlines that leave the left inset free. */
export const groupedList = 'card overflow-hidden rounded-xl lg:rounded-2xl'

/** One row of a grouped list. Put `rowSeparator` on its content so the hairline starts after the icon. */
export const groupedRow = 'group/row row-press flex min-h-11 items-center gap-3 pl-4'

export const rowSeparator = 'flex min-h-11 min-w-0 flex-1 items-center gap-3 border-b-[0.5px] border-rule py-2.5 pr-4 group-last/row:border-b-0'

/** Small grey heading above a grouped list. */
export const groupHeader = 'mb-1.5 px-4 text-small text-muted'

/** The small accent link on the right of a widget title. */
export const widgetAction = 'pressable -mr-1 rounded-lg px-1.5 py-1 text-small font-medium text-accent'
