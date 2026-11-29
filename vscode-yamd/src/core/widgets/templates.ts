/**
 * The one table of starter widget blocks. Insert Widget, fence completion and the snippets file
 * (`snippets/yamd.code-snippets`, checked against this table by a test) are all made from it.
 *
 * Bodies use VS Code snippet syntax. `{id}`, `{today}` and `{later}` are filled in by
 * `widgetSnippet`, so a new calendar or timeline shows its items straight away.
 */
import { addDays } from '../study/cards';

export type WidgetType = 'kanban' | 'calendar' | 'timeline' | 'gallery' | 'sql';

interface WidgetTemplate {
  /** Shown in Insert Widget, completion and the snippets file. */
  description: string;
  /** The id used when the caller doesn't pick a free one. */
  defaultId: string;
  /** Lines from the opening fence to the closing one, in snippet syntax. */
  lines: string[];
}

export const WIDGET_TEMPLATES: Record<WidgetType, WidgetTemplate> = {
  kanban: {
    description: 'A board with three columns',
    defaultId: 'board',
    lines: ['```kanban ${1:{id}}', '## ${2:Todo}', '- [ ] ${3:First card}', '', '## ${4:Doing}', '', '## ${5:Done}', '```'],
  },
  calendar: {
    description: 'A calendar of events',
    defaultId: 'plan',
    lines: ['```calendar ${1:{id}}', '- [ ] ${2:Event} {due=${3:{today}}}', '```'],
  },
  timeline: {
    description: 'A timeline with lanes',
    defaultId: 'roadmap',
    lines: ['```timeline ${1:{id}}', '## ${2:Lane}', '- [ ] ${3:Item} {start=${4:{today}} due=${5:{later}}}', '```'],
  },
  gallery: {
    description: 'A grid of images',
    defaultId: 'photos',
    lines: ['```gallery ${1:{id}}', '- ![${2:Caption}](${3:image.png})', '```'],
  },
  sql: {
    description: 'A read-only SQL query over a data file',
    defaultId: 'query',
    lines: ['```sql', '-- id="${1:{id}}" source="${2:data.csv}" view="${3|table,board,chart|}"', 'SELECT ${4:*} FROM ${5:data};', '```'],
  },
};

export const WIDGET_TYPES = Object.keys(WIDGET_TEMPLATES) as WidgetType[];

/** Today's date as a snippet variable, for the static snippets file (which can't add days). */
export const SNIPPET_TODAY = '$CURRENT_YEAR-$CURRENT_MONTH-$CURRENT_DATE';

/** How many days a new timeline item lasts. */
const SPAN_DAYS = 14;

export interface SnippetValues {
  id?: string;
  /** `YYYY-MM-DD`, or a snippet variable expression. */
  today: string;
  later?: string;
}

/** The block for `type` in snippet syntax, with the values filled in. */
export function widgetSnippet(type: WidgetType, values: SnippetValues): string {
  const t = WIDGET_TEMPLATES[type];
  const later = values.later ?? (/^\d{4}-\d{2}-\d{2}$/.test(values.today) ? addDays(values.today, SPAN_DAYS) : values.today);
  return t.lines
    .join('\n')
    .replaceAll('{id}', values.id ?? t.defaultId)
    .replaceAll('{today}', values.today)
    .replaceAll('{later}', later);
}
