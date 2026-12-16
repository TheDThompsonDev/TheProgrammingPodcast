# The Programming Podcast accessibility review

December 15, 2026 · Local production build and interactive preview · WCAG 2.2 AA target

## Follow-up on December 15, 2026

The findings and evidence below record the original site. The current build shares the mobile menu across pages and moves focus to the player when a listener starts playback. Timestamp links are separate from the transcript paragraphs. A return button restores the selected passage or chapter. Listeners can skip a transcript and send a timestamped correction.

The guest cards now take their names from the printed text. The logo row supports arrow keys and shows company names in forced colors. Automatic decorative motion ends within 4.5 seconds, with reduced motion still respected. Spacing, focus indicators and narrow layouts were adjusted. Local screenshot comparisons covered the homepage, lineup, Guests, Sponsors, archive and episode 85 at 1366, 390 and 320 CSS pixels.

Run `npm run build`, `npm run check` and `npm run check:a11y`. The follow-up Chrome run used axe-core 4.14.1 for 103 scans covering 89 pages, eight additional narrow views and six menu or dialog states. No automated violations were reported. Review contrast over artwork, grain and overlapping layers manually. External frames were excluded. The keyboard tests use a stand-in for the embedded player and block external media, so they cover site controls and focus handoff only.

**Open work** includes listening tests with screen readers, voice control, physical devices, browser zoom and real playback. Corrections include the host and guest introductions in episode 85. All 85 transcripts remain labeled automatic. For each release, compare the audio and captions with the published media, check speaker changes and on-screen information, and verify clip timing. Do not claim full conformance based on these checks.

## Original review

## What worked in Chrome

- The skip link bypassed navigation. The next Tab reached Play latest episode. The listening platform menu worked with the keyboard and Escape restored focus.
- The guest invitation and video dialogs opened with focus on Close. Escape returned focus to the trigger, including when opening a clip from the guest invitation.
- Archive search announced a result count through a live region in the markup. Reset restored all 85 episodes and focus returned to search. Transcript search for “expo” on episode 85 produced 25 matching passages. Screen reader announcements still need a listening test.
- The five page types fit a 320 CSS pixel viewport at default text spacing. The audio and guest dialogs could scroll vertically without horizontal overflow. The homepage stopped its looping animations when reduced motion was enabled.
- The audience graphic has a text breakdown. Listeners can read each percentage without distinguishing the chart colors.

## Fix first

### 1. Mobile navigation can cover keyboard focus

**src/pages.ts:10–20 · index.html:25–29 · src/style.css:156–160**

At 390 × 844, use Tab to reach the menu on [episode 85](http://127.0.0.1:5173/episodes/85/), press Enter, then Tab. The open menu covers the entire focused “All episodes” link. The same pattern hides the RSS link in the archive and the search field in Guests. On Sponsors the next Tab skips the menu links. The homepage already handles keyboard opening differently at src/main.ts:83.

![The Episodes menu is open over the focused RSS link. Only the left edge of its blue focus outline is visible.](accessibility-evidence/menu.png)

Use a shared navigation component across templates. Put the disclosure button before its links in the focus order or move focus to the first link on keyboard opening. Close when focus leaves the navigation. Escape should return focus to the opener. Retest in both directions on every template and verify no focused control disappears under the menu.

[Focus order](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) · [Focus not obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)

### 2. Playback can leave the keyboard behind

**src/pages.ts:135–179 · scripts/pages.mjs:115, 162**

Activate [episode 85 at 4 minutes 57 seconds](http://127.0.0.1:5173/episodes/85/#passage-297) using Enter. At 1280 × 800, the video frame appeared at the top of the viewport while the focused link was over 5,000 pixels below it. Tab returned to the next passage. Activating the cover itself removed the focused link, leaving focus on the document body. Audio timestamps showed a similar separation on episode 47.

Give the player a predictable focus destination and provide a “Return to passage” control that restores the original timestamp, position and search result. Keep ordinary paragraph text readable and selectable. Use a short, clearly named play control for each timestamp. Add a bypass to the next section. Today each paragraph is one long link, from 72 to 236 links per episode and 10,898 across the archive.

Retest by finding a phrase, starting playback, pausing, and returning to the same result using only a keyboard. Repeat for both audio and video, with NVDA and VoiceOver. Check the actual embedded controls and caption settings.

[Keyboard access](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html) · [Focus order](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html)

### 3. Give captions and transcripts an editorial review

**scripts/pages.mjs:154–162 · content/transcripts/85.json · index.html:168**

All 85 files are marked machine-generated. The importer used 38 video caption tracks and 47 audio transcriptions. Those source counts do not establish which videos have usable captions. The site does not keep consistent speaker labels. In the [0:26 passage of episode 85](http://127.0.0.1:5173/episodes/85/#passage-26), both hosts’ introductions run together and the text says “Brazilian coders” where the host bio and show notes identify Resilient Coders.

For each new release, verify synchronized captions in the published video, including clips and sponsor examples. Check names, tools, code, changes of speaker and meaningful sounds. Include spoken explanations of important on-screen code or graphics. Review the audio transcript separately where ad breaks differ. Correct the source caption track as well as the site. A searchable transcript alone does not establish that the video is captioned.

Start with the homepage clips and newest guest episodes. Give listeners a correction link that prepopulates the episode and timestamp. Keep the automatic label until a person has reviewed the material.

[Prerecorded captions](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded.html) · [Caption quality](https://www.w3.org/WAI/media/av/captions/) · [Planning accessible media](https://www.w3.org/WAI/media/av/planning/)

## Next engineering pass

| Location | Finding | Acceptance test |
| --- | --- | --- |
| src/main.ts:22 · scripts/pages.mjs:56 · index.html:54 | axe flagged the 23 homepage guest buttons, 23 directory links and the Watch Highlights stamp for label mismatch. The cards have different visible and programmatic wording. The stamp repeats decorative text, so review its flag separately. | Build names from the visible card text in order, put supplementary instructions in a description and test activation by visible name with voice control. Keep the existing card design. |
| index.html:100 | The guest gallery puts an accessible name on a generic div. | Use a labeled section, list or group where a name is useful. Check the accessibility tree for a single meaningful group. |
| src/poster.css:25–29, 54–56 | The waveform and spinning Watch Highlights text loop indefinitely by default. Reduced motion works, but the page offers no way to stop these animations. | Stop within five seconds or provide a keyboard-accessible pause control. Keep the reduced-motion setting. |
| src/poster.css:58–67 · src/style.css:149–163 | At 320 pixels the logo strip is 935 pixels wide with two logos fully visible. With expanded text spacing, the homepage grew to 375 pixels and Sponsors to 334. | Let controls wrap at extreme widths. Check that every logo is discoverable, the hero title stays readable and controls remain reachable without page-wide horizontal scrolling. |
| src/pages.css:46–47 | Under forced colors the custom search-field shadow disappears and the outline is suppressed. The caret remains, but focus is harder to locate. | Add a visible system-color outline on focus and verify in Windows High Contrast. Manually inspect contrast over textured surfaces and guest portraits. |

![At 320 CSS pixels with expanded text spacing the right side of the homepage title extends beyond the viewport.](accessibility-evidence/spacing.png)

[Label in name](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html) · [Pause moving content](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) · [Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Community and outreach

- Add a short **What to expect** section to the guest invitation. Give the actual time commitment, recording format, preparation, caption process and how to request accommodations privately. Allow a prospective guest to request the agenda in advance without disclosing a diagnosis.
- Refresh the historical 40-episode platform split when current data is available. For sponsor decisions, include a dated measure such as median first-30-day downloads across the most recent ten episodes with a full 30-day window. Keep platform ratings distinct from unique listeners.
- Invite and compensate disabled listeners for a short task-based test. Ask them to find an interview, play a specific passage, read along, report a correction and request guest accommodations. Retest their reported barriers after changes.

[Writing an accessibility statement](https://www.w3.org/WAI/planning/statements/) · [Involving people with disabilities in testing](https://www.w3.org/WAI/test-evaluate/involving-users/)

## Scope and limitations

Chrome 159 and axe-core 4.14.1 ran 103 scans. These covered 89 pages at desktop width, eight extra narrow views and six open menu or dialog states. Tags covered WCAG A and AA through 2.2 plus best practices. External frames were excluded from automated checks. Manual browser checks used keyboard input, an accessibility tree snapshot, reduced motion, forced colors, and a 320 × 256 CSS pixel viewport simulating the space available at 400% zoom on a 1280 × 1024 display. Expanded spacing used line height 1.5, paragraph spacing 2em, letter spacing 0.12em and word spacing 0.16em.

This is a targeted review. It does not certify WCAG conformance. Real screen reader, voice control, physical mobile device and native browser zoom testing remain open, along with end-to-end caption, audio description and contrast review. The public YouTube player, email applications and listening platforms require separate checks. Repeat automated scans on each build and keyboard and assistive technology tests after changes to navigation, media or search.
