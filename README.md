# The Programming Podcast

A static Vite and TypeScript site. Run with Node 22.12+ and npm.

- Install with `npm ci` and start the local server with `npm run dev`.
- Run `npm run build` for type checking and a production build in `dist/`. Run `npm run check` to verify the built HTML, archive, media links, timestamps, transcript coverage, search index and sitemap. Preview with `npm run preview`.
- After building, run `npm run check:a11y` with Chrome installed or install a local browser with `npx playwright install chromium`. The suite exercises keyboard navigation, passage playback focus, text spacing, reduced motion and forced colors. It scans the sitemap with axe-core. External media requests are intercepted. See the [accessibility review](docs/accessibility-review.md) for manual checks.
- Serve `dist/` at the root of a domain with directory indexes enabled. Set the build environment variable `SITE_URL` to the public HTTPS origin for canonical links, social previews and the sitemap. The fallback is `VERCEL_PROJECT_PRODUCTION_URL`, then `https://www.programmingpodcast.com`.
- Outreach links can point to `/guests/` for the searchable guest directory, `/#guests` for the original homepage gallery or `/#be-a-guest` to open the invitation. The email button opens a prefilled message in the visitor’s mail app. Nothing is sent or stored by the website.

## Episode publishing

The archive lives at `/episodes/`. Episode numbers are permanent URLs such as `/episodes/85/`. Each page contains the notes, platform links, transcript, and any chapters as indexable HTML. Search by title or guest, or enable **Search transcripts** to find the first matching passage in each recording. Only a transcript search requests the full search index.

Run `npm run sync` with Node 22.12+, Python 3.12, curl and FFmpeg on the path. No API keys are required. A normal build uses only local files. Sync performs these steps.

1. Read the [podcast RSS feed](https://anchor.fm/s/fd45682c/podcast/rss), preserving the existing number of each GUID. Match new recordings to Apple Podcasts and Spotify by episode GUID, then to recent YouTube uploads by date and title or description. Download their thumbnails. Use the formatted video notes if the audio description lost its line breaks.
2. Import English video captions. Missing or incomplete captions trigger local Parakeet transcription of the RSS audio. When required, the script installs `scripts/requirements.txt` into an ignored `.venv` and downloads about 2.5 GB of [model weights](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v2-onnx) to `.models/parakeet`. The weights are verified against SHA-256 hashes. Set `PODCAST_MODEL` to reuse an existing model directory. Temporary MP3s are discarded.
3. Rebuild the pages and run the integrity checks. A failed import or check stops the scheduled update. If a platform is late, rerun sync after it publishes. For an ambiguous match, map the reported RSS GUID to a verified 11-character video ID in `content/youtube.json`, a JSON object. Existing entries and reviewed transcripts are retained. To refresh existing notes separately, run `python scripts/sync.py --refresh` before rebuilding.

The [GitHub Actions workflow](https://github.com/TheDThompsonDev/TheProgrammingPodcast/actions/workflows/episodes.yml) checks the feed every three hours at minute 17 UTC. Use **Run workflow → sync** on `main` for an immediate check. Episodes, platform links, thumbnails, transcripts, ratings, guest appearances and highlights are checked before a normal fast-forward push. Vercel builds from `main`. If a platform is late, the next run retries. A conflicting push or ambiguous YouTube match fails visibly in Actions. A scheduled check with no changes makes no commit.

### Email review

A local Codex schedule checks the committed queue using connected Gmail on the reviewer's Windows computer. Each new card version gets a preview and two signed links. On the podcast site, confirm the choice to record it. Simply opening a link never records a decision. An already confirmed choice cannot be reversed from the email. Links expire after 14 days. Keep them private because anyone with the link can confirm the action. Test previews use a separate storage namespace and cannot alter the roster.

The local sender reads the remote `main` branch without modifying the working tree. Its signing key is protected with Windows DPAPI in the reviewer's local application data. That secret also lives in Vercel production as `GUEST_REVIEW_KEY`. The decision endpoint stores one immutable object per draft version in a private Vercel Blob store. Only the derived reader credential (`GUEST_REVIEW_READER`) goes into GitHub Actions. Keep addresses, signing material, tokens and generated emails out of the repository and logs. A machine or Windows account change requires reprovisioning the local key and schedule. The notification step waits for this computer and Codex to be awake.

Every three hours and on manual sync, the publishing job reads decisions for the exact pending card versions after the episode push. Each decision is rechecked before the build. An inbox outage or stale link cannot publish an old version. Review the Actions log if an approved card doesn't appear after the next successful sync. The manual review process below remains available as a fallback.

### Guest approval

1. New releases publish independently of new guest cards. The importer looks for introductions in titles, notes, guest lists and the first six minutes of transcripts. Exact roster names or aliases with participation cues add return appearances automatically. A repeated pending name updates one draft. The episode text remains public throughout.
2. Open the [guest review queue](.github/guest-review/README.md) or the link in the Actions run summary. Check the rendered card, photo rights, name, title, affiliation and evidence. The queue is visible in this **public repository**. It is excluded from the website. Do not put private information there.
3. Copy the review code. Open **Actions → Import podcast episodes → Run workflow** on `main` and select `approve` or `dismiss`. Paste the code and run it. Approval publishes the exact draft after verification, adding it after the eight pinned cards. Dismissal leaves the episode untouched. Changes to a draft, its image or its associated episodes invalidate the old code.
4. To correct a draft, edit the proposed `card` fields in its queue JSON, then run `sync` to regenerate the preview and code. Keep the photo ID and episode numbers intact. A supplied square JPEG can replace the queue's matching `.jpg` file. Remove `initials` and any `format` field for a JPEG. If a guest was missed, add the guest or appearance to `content/guests.json` with a portrait in `public/guests/` and run the checks.

Public GitHub account links in the notes and full-name profile search supply candidate photos, bios and organizations. An exact organization can disambiguate namesakes. When no match is available the draft uses initials. The importer does not scrape LinkedIn or infer employers from previous jobs. Approved companies with exact Simple Icons matches can extend the logo bar. The first eight profiles and original company marks stay curated.

Detection is heuristic. Explicit show notes such as `We sit down with Jane Example, Chief Engineer at Example.` and a direct GitHub profile link improve the result. Automatic excerpts favor chapter openings and questions, skipping obvious ads. A timed excerpt plays the original YouTube video. It does not create a new upload. Audio ads can affect timing.

### Release rehearsal

Select **Test the release and approval flow** when manually running the sync to rehearse on GitHub first. For a local test, run `npm run test:publishing` with Chrome or Playwright Chromium installed. It checks all 85 original episodes against the curated roster. A disposable copy then simulates four new releases with fixture feeds, profile responses and captions. It builds the actual site before and after a guest approval and dismissal and checks playback links, search, repeated appearances and stale decisions in a browser. No test data is sent to GitHub. Run `npm run check:a11y` after a regular build to check the production output separately.

Edit transcripts in `content/transcripts/{number}.json` as needed. Each segment is a start time in seconds and its text. The source determines whether the timestamp opens video or podcast audio. Dynamic ads can shift the latter. Set `generated` to false after human review. The imported text is machine-generated and may mishear names and technical terms. The import checks duration and gaps, not word accuracy.

Page templates live in `page.html` and `scripts/pages.mjs`. Vite generates the ignored `guests/`, `episodes/`, `sponsors/`, `public/sitemap.xml`, `public/robots.txt` and `public/transcript-search.json` files at startup and build time. Restart the development server after manual changes to content or templates. Keep the source files under `content/`, portraits under `public/guests/` and thumbnails under `public/episodes/` in version control.

## Sponsorships

Share `/sponsors/` with prospective sponsors. It uses the public audience figures from the homepage and includes playable host reads from episodes 65, 81 and 78. Rate requests open a prefilled email to the podcast inbox. Update the sponsor samples and email in `scripts/pages.mjs`. No rates or inventory are promised.

The [Spotify show](https://open.spotify.com/show/6d59PZ138KeoKfq5hoVvyQ) and [Apple Podcasts US listing](https://podcasts.apple.com/us/podcast/the-programming-podcast/id1778885184) supply the public ratings in `content/ratings.json`. The homepage and sponsor page share a combined count and a count-weighted average of the displayed scores. Ratings measure submissions. A listener may rate the show on both services. Run `npm run sync` to refresh the numbers and rebuild. If either listing is unavailable, both retain the last verified snapshot. The date advances when the numbers change or after 30 days of unchanged ratings are reconfirmed.

The listening split comes from slide 5 of the sponsorship deck prepared when the show had 40 episodes. Update the percentages and caption in `src/audience.ts` when newer hosting analytics are available. Both the homepage and sponsor page use this breakdown. The PDF stays private.

## Updating the site

The video player offers Copy link for an episode, chapter or clip. Shared links such as `/#episode-61-600` and `/#clip-61-326` open the player without autoplay. The chapters map uses minute and second timestamps from the individual YouTube descriptions. Update featureNotes in `src/main.ts` to add an introduction to the newest episode.

Edit display titles in `content/catalog.json` if needed. Guest credits and aliases live in `content/guests.json`. Portraits live in `public/guests/`. The original cards use hand-drawn masks in `src/prints.ts`. New cards use the same print treatment with an arched portrait frame. The homepage rotates the latest three excerpts. Curated highlights are in `src/data.ts`, imported ones in `content/highlights.json`. Existing shared clip links retain their original episode and start time. The guest invitation keeps its Logan Kilpatrick sample.

YouTube views and subscribers are a snapshot. Update those figures and links in `index.html`. The episode count comes from the list.

The homepage hero, guest invitation and sponsors page share `src/art.svg`. Its outer clip path aligns both photos with the blue brush. The guest directory reuses the `stage-art` definitions for its backdrop. If you rename `public/hero-danny.webp` or `public/hero-leon.webp`, update the SVG and the preloads in `index.html`.

After changing the hero, run `npm run share` with Chrome or Playwright Chromium installed. Review the 1200 × 630 preview in `public/share.jpg` and include it with the changes before building. Individual episode links use their own thumbnails.

## Content sources

Checked December 15, 2026. Episode titles are condensed for browsing. Guest cards highlight career milestones and may include positions held before or after recording.

- [YouTube channel](https://www.youtube.com/@TheProgrammingPodcast/about) reported 243,512 views and 17.2K subscribers. Both figures are rounded down on the page.
- [Danny’s episode archive](https://www.dthompsondev.com/podcast) for the first 84 entries and chapter times. Videos matched to their YouTube titles. [James Ide’s interview](https://www.youtube.com/watch?v=waHr_ZPuhwM) is the 85th entry.
- [Apple Podcasts US](https://podcasts.apple.com/us/podcast/the-programming-podcast/id1778885184) for the 4.9 rating, contact information and [VamosUnited’s five-star review](https://itunes.apple.com/us/rss/customerreviews/id=1778885184/sortBy=mostRecent/json). [Spotify](https://open.spotify.com/show/6d59PZ138KeoKfq5hoVvyQ) for the show feed.
- [The freeCodeCamp Podcast episode 188](https://www.freecodecamp.org/news/playing-the-developer-job-search-game-to-win-in-2025-with-danny-thompson-and-leon-noel-podcast-188) for the introduction, appearance and cover art. The wordmark comes from [freeCodeCamp](https://cdn.freecodecamp.org/platform/universal/fcc_primary.svg).
- [Whiskey Web and Whatnot episode 237](https://whiskey.fm/the-transactional-trap-how-97-of-developers-are-using-ai-wrong-w-leon-noel-danny-thompson) for the hosts’ joint appearance and episode cover art.

## Episode audit

The [Apple Podcasts catalog](https://podcasts.apple.com/us/podcast/the-programming-podcast/id1778885184) listed 85 episodes on December 15, 2026. The titles, descriptions, chapter credits and YouTube thumbnails identify 23 individual guests across 19 episodes. The [show feed](https://anchor.fm/s/fd45682c/podcast/rss) and [Danny’s archive](https://www.dthompsondev.com/podcast) covered the first 84. Episode numbers below follow the site’s release order. Sponsors, shout-outs and people discussed in passing are excluded.

The grid prioritizes founders and executives. Give each guest one entry. Use `episode` for the main interview, `also` for return visits and `alias` for alternate search terms. Panelists share their episode number. Search and player credits include every participant.

| Episode | Guest credits | Source |
| --- | --- | --- |
| [85](https://www.youtube.com/watch?v=waHr_ZPuhwM) | James Ide | [Show notes](https://podcasts.apple.com/us/podcast/is-react-native-actually-dead-james-ide-on-the-future/id1778885184?i=1000807624154) |
| [81](https://www.youtube.com/watch?v=y-Kb3RSk0bo) | Ray Fernando | [Show notes](https://podcasts.apple.com/us/podcast/software-engineering-secrets-from-a-12-year-apple-veteran/id1778885184?i=1000796731386) |
| [73](https://www.youtube.com/watch?v=KPqVrtlpK8A) | Jeremy Castile, Chris Griffing | [Show notes](https://podcasts.apple.com/us/podcast/stop-vibe-coding-start-architecting-our-ai-workflows/id1778885184?i=1000773916896) |
| [69](https://www.youtube.com/watch?v=gmbjsD5MOnw) | Adam Argyle, Robbie Wagner | [Show notes](https://podcasts.apple.com/us/podcast/staff-engineer-vs-senior-software-engineer-want-the/id1778885184?i=1000763408494) |
| [64](https://www.youtube.com/watch?v=PHfxLd6eVFM) | Monica Bajaj | [Show notes](https://podcasts.apple.com/us/podcast/your-ai-agent-security-strategy-is-broken-heres-why/id1778885184?i=1000751230717) |
| [61](https://www.youtube.com/watch?v=45YTtESYyY8) | Logan Kilpatrick | [Show notes](https://podcasts.apple.com/us/podcast/this-apple-decision-proves-gemini-is-king-ft-logan/id1778885184?i=1000746872598) |
| [50](https://www.youtube.com/watch?v=JbJD98UF1fg) | Matt DeBergalis | [Show notes](https://podcasts.apple.com/us/podcast/why-95-of-enterprise-ai-projects-fail-ceo-of/id1778885184?i=1000733133160) |
| [49](https://www.youtube.com/watch?v=kEIG3n5W8_Q) | Kent C. Dodds | [Show notes](https://podcasts.apple.com/us/podcast/how-great-senior-software-engineers-think-steal-these/id1778885184?i=1000732124505) |
| [48](https://www.youtube.com/watch?v=si_ZCT5NnJ4) | Dr. Barbara Oakley | [Show notes](https://podcasts.apple.com/us/podcast/the-worlds-most-popular-teacher-reveals-the-secret/id1778885184?i=1000731225078) |
| [34](https://www.youtube.com/watch?v=LW8KBokaSyM) | James Q Quick | [Show notes](https://podcasts.apple.com/us/podcast/6-game-changers-from-vercel-ship-2025-ai-gateway-rolling/id1778885184?i=1000715614295) |
| [27](https://www.youtube.com/watch?v=IShoCF-KcgE) | Santiago Valdarrama | [Show notes](https://podcasts.apple.com/us/podcast/the-software-developers-ai-cheat-sheet-revealed/id1778885184?i=1000708586482) |
| [26](https://www.youtube.com/watch?v=6WkOM8WENAA) | Pariss Chandler, Leah Thompson, Jeremy Parker, Yoo Jin Bae, Zac Wilson | [Show notes](https://podcasts.apple.com/us/podcast/the-truth-about-breaking-into-tech-theyre-not-telling/id1778885184?i=1000706794195) |
| [23](https://www.youtube.com/watch?v=a4RqtmEA2_k) | Mark Thompson | [Show notes](https://podcasts.apple.com/us/podcast/angular-isnt-dead-you-just-stopped-paying-attention/id1778885184?i=1000703873032) |
| [22](https://www.youtube.com/watch?v=gCxIh32gaic) | Andy Wong | [Show notes](https://podcasts.apple.com/us/podcast/software-engineer-at-meta-shares-career-advice-you/id1778885184?i=1000702997322) |
| [20](https://www.youtube.com/watch?v=jBCjWteomoI) | Robbie Wagner | [Show notes](https://podcasts.apple.com/us/podcast/he-has-worked-at-netflix-apple-amazon-and-now/id1778885184?i=1000701081769) |
| [17](https://www.youtube.com/watch?v=dkKSjb7vRWQ) | James Q Quick | [Show notes](https://podcasts.apple.com/us/podcast/the-career-advice-every-software-developer-needs-to/id1778885184?i=1000698078406) |
| [15](https://www.youtube.com/watch?v=u4NXglIjraI) | Shruti Kapoor | [Show notes](https://podcasts.apple.com/us/podcast/react-19-some-features-explained-networking-with/id1778885184?i=1000694332152) |
| [14](https://www.youtube.com/watch?v=TwpcWoZCQ_4) | Dev Agrawal | [Show notes](https://podcasts.apple.com/us/podcast/response-time-cut-in-half-with-this-javascript-feature/id1778885184?i=1000691829312) |
| [7](https://www.youtube.com/watch?v=0ybS6QDQe_Q) | Quincy Larson | [Show notes](https://podcasts.apple.com/us/podcast/the-best-places-to-invest-your-time-in-tech-right-now-in-2025/id1778885184?i=1000681413424) |

## Guest credits

- Logan Kilpatrick’s [Google author profile](https://blog.google/authors/logan-kilpatrick/) and Monica Bajaj’s [Forbes Technology Council bio](https://councils.forbes.com/profile/Monica-Bajaj-SVP-Engineering-Okta/037d5509-2432-4ccd-a993-c7d715c902ac).
- Kent C. Dodds on [React Testing Library](https://kentcdodds.com/blog/2018-in-review) and [Epic React](https://kentcdodds.com/resume). Barbara Oakley’s [biography](https://barbaraoakley.com/about-me/) and [CV](https://barbaraoakley.com/wp-content/uploads/2025/02/0_Short_Form_Oakley_2025.pdf).
- Matt DeBergalis on [Apollo’s leadership page](https://www.apollographql.com/leadership). James Ide’s [career history](https://jameside.com/) and [title at Expo](https://expo.dev/changelog/2023-12-20-2023-year-in-review).
- Ray Fernando’s [Apple Watch account](https://www.rayfernando.ai/apple-secret-project-update-system-innovation) and [engineering background](https://github.com/sponsors/RayFernando1337). Shruti Kapoor on [her roles at Slack and PayPal](https://gitnation.com/contents/how-to-become-a-staff-engineer).
- Adam Argyle’s [site](https://nerdy.dev/) and [Shopify interview](https://www.youtube.com/watch?v=6fGBgUAl7Hw). Robbie Wagner on [joining HashiCorp](https://whiskey.fm/what-makes-a-good-job-in-tech).
- James Q Quick’s [career timeline](https://jamesqquick.com/about/) and Dev Agrawal’s [résumé](https://github.com/devagrawal09/portfolio/blob/main/resume.md).
- Quincy Larson’s [freeCodeCamp biography](https://www.freecodecamp.org/news/freecodecamp-press-kit/), Mark Thompson’s [Angular profile](https://blog.angular.dev/about), [Andy Wong](https://www.linkedin.com/in/andykeewong) and Santiago Valdarrama’s [ML School](https://www.ml.school/).
- [Jeremy Castile at QCon](https://qconsf.com/speakers/jeremycastile) and [Chris Griffing at GitKraken](https://www.linkedin.com/in/cmgriffing).
- The episode 26 panel included [Pariss Chandler](https://blacktechpipeline.com/about-black-tech-pipeline/), [Leah Thompson](https://laravel.com/blog/five-steps-to-interfaces-that-connect-the-artisan-of-the-day-is-leah-thompson), [Jeremy Parker](https://www.linkedin.com/in/jrobinparker), [Yoo Jin Bae](https://www.linkedin.com/in/bae-yoojin) and [Zac Wilson](https://www.zacwilson.dev/).

## Artwork

The company strip links each guest to the episode that identifies their affiliation. Use the linked show notes in the episode audit to check the affiliation at recording time. Previous employers belong in the guest’s career history. The logos do not imply endorsement. Google, Shopify and Expo marks come from [SVGL](https://svgl.app/). The [Meta](https://commons.wikimedia.org/wiki/File:Meta_Platforms_Inc._logo.svg), [Okta](https://commons.wikimedia.org/wiki/File:Okta_logo_(2023).svg) and [HashiCorp](https://commons.wikimedia.org/wiki/File:HashiCorp_horizontal_logo.svg) marks come from Wikimedia Commons. The other wordmarks come from [Apollo GraphQL](https://www.apollographql.com/leadership) and [freeCodeCamp](https://cdn.freecodecamp.org/platform/universal/fcc_primary.svg).

The hero uses the [host thumbnail](https://i.ytimg.com/vi/IE5Pin1taYY/maxresdefault.jpg). Episode artwork and chapter images come from the show’s corresponding YouTube videos. Matt DeBergalis’s portrait comes from [Apollo](https://www.datocms-assets.com/102461/1759851292-screenshot-2025-10-07-at-8-34-16-am.png?w=900&fm=jpg&q=90) and James Ide’s from his [Y Combinator profile](https://www.ycombinator.com/founders/james-ide). Other photos come from [Barbara Oakley](https://barbaraoakley.com/wp-content/uploads/2022/09/Oakley_cropped-scaled.jpg), [Adam Argyle](https://whiskey.fm/_astro/argyleink.BoqEJJF9.jpg) and [Robbie Wagner](https://whiskey.fm/_astro/robbiethewagner.ZVBXTeaQ.jpg) via Whiskey Web and Whatnot, and the public GitHub profile images of [Logan](https://github.com/logankilpatrick), [Kent](https://github.com/kentcdodds), [Ray](https://github.com/RayFernando1337), [Shruti](https://github.com/shrutikapoor08), [James Q Quick](https://github.com/jamesqquick) and [Dev](https://github.com/devagrawal09).

Additional guest portraits come from public profiles.

- [Monica Bajaj on Forbes Technology Council](https://s3.amazonaws.com/cco-avatars/1afdffaa-8081-41ce-808e-6dedd463f1ae.png) and [Jeremy Castile at QCon](https://qconsf.com/speakers/jeremycastile).
- LinkedIn profile pictures for [Pariss Chandler](https://www.linkedin.com/posts/pariss-chandler_hiring-history-recruitment-activity-7485691771553873920-u6qF), [Andy Wong](https://www.linkedin.com/posts/andykeewong_fun-fact-my-very-first-big-boy-tech-interview-activity-7415420560802877440-VAjr) and [Yoo Jin Bae](https://www.linkedin.com/posts/bae-yoojin_for-the-past-6-weeks-i-had-the-chance-to-activity-7438372183715856385-RGnK).
- GitHub avatars for [Quincy Larson](https://github.com/QuincyLarson), [Mark Thompson](https://github.com/marktechson), [Santiago Valdarrama](https://github.com/svpino), [Chris Griffing](https://github.com/cmgriffing), [Jeremy Parker](https://github.com/jrobinparker), [Leah Thompson](https://github.com/leahthompson01) and [Zac Wilson](https://github.com/ZacWilson87).

Confirm publication rights or substitute approved guest press photos before launch.
