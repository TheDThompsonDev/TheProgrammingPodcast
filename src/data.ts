import catalog from '../content/catalog.json'
import profiles from '../content/guests.json'
import highlights from '../content/highlights.json'

export type Guest = {
  name: string, role: string, credit: string, photo: string, episode: number,
  also?: number[], alias?: string, company?: string, initials?: boolean, format?: string
}
export const guests: Guest[] = profiles

type Highlight = { title: string, start: number, end: number, summary: string, chapters: string[][] }
export const features: Record<number, Highlight> = highlights

// Keep old shared clip links playable as the featured slots rotate.
export const clips = [
  ...catalog.filter(e => features[e.number]).map(e => ({ episode: e.number, ...features[e.number] })),
  { episode: 61, start: 326, end: 402, title: 'What makes an AI product useful?' },
  { episode: 49, start: 1638, end: 1806, title: 'Should junior developers use AI?' },
  { episode: 48, start: 1762, end: 1958, title: 'A better way to take study breaks' },
]

export type Episode = { number: number, id: string, title: string }
export const episodes: Episode[] = catalog

// Selected moments from the chapter markers in each interview’s YouTube description.
export const chapters: Record<number, [string, string][]> = {
  85: [['04:18', 'Maintaining two codebases'], ['16:29', 'Expo’s bet on infrastructure'], ['38:37', 'How James uses AI agents']],
  81: [['05:24', 'What agents cost'], ['39:01', 'Deciding when to ship'], ['49:13', 'From wedding DJ to Apple']],
  73: [['02:37', 'The tools we use'], ['30:57', 'Managing multiple agents'], ['42:22', 'Keeping context useful']],
  69: [['02:40', 'What staff engineers do'], ['08:35', 'Looking past commit counts'], ['19:25', 'Talking to the business']],
  64: [['06:50', 'When an agent runs up a bill'], ['18:23', 'Defining an agent’s job'], ['40:03', 'The 2 a.m. test']],
  61: [['05:26', 'Where AI helps people'], ['10:00', 'Why text in images matters'], ['16:06', 'What developers ask for']],
  50: [['03:00', 'Taking MCP into production'], ['18:00', 'Connecting services with GraphQL'], ['42:00', 'Hiring engineers today']],
  49: [['07:05', 'Writing down a decision'], ['12:56', 'The side effects of caching'], ['27:18', 'When juniors should use AI']],
  48: [['09:58', 'Learning a difficult subject'], ['29:22', 'Rethinking study breaks'], ['56:33', 'Feeling like an impostor']],
  34: [['14:46', 'Rolling out a release'], ['24:47', 'Detecting bots'], ['36:05', 'Testing in sandboxes']],
  27: [['08:15', 'AI in everyday work'], ['17:00', 'Vector databases'], ['55:00', 'First AI projects']],
  26: [['03:21', 'Five paths into tech'], ['25:01', 'What to learn earlier'], ['48:53', 'Building in public']],
  23: [['02:00', 'What DevRel involves'], ['10:35', 'Modern Angular'], ['22:00', 'Teaching Angular']],
  22: [['07:00', 'Finding mentors'], ['15:20', 'Advocating for junior engineers'], ['33:32', 'Iteration at Meta']],
  20: [['13:17', 'How Ember evolved'], ['21:00', 'Life inside big tech'], ['36:00', 'Redefining success']],
  17: [['10:21', 'Getting past fear'], ['19:50', 'Creating content full time'], ['35:41', 'How relationships led to jobs']],
  15: [['05:39', 'Networking in 15 minutes'], ['18:55', 'Forms in React 19'], ['24:05', 'How useOptimistic works']],
  14: [['04:04', 'React and SolidJS compared'], ['12:04', 'Understanding signals'], ['28:42', 'Running a developer conference']],
  7: [['13:29', 'Quincy’s first job'], ['24:27', 'Alternatives to college'], ['40:08', 'Building an AI model']],
}
