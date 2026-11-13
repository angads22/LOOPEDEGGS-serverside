# Changelog

A timeline of the work on loopedeggs.ca: the landing site, the server on the Raspberry Pi
and eggOS, the incubator dashboard. Newest first.

## 2026

### November 13: the website in one folder
- Everything the website needs is now in web/: its images, icons and robots.txt moved
  from public/ to web/static/, and its build puts them next to the pages. public/ in git
  is eggOS only.
- A README for the server and one for the website.

### November 13: audit fixes for the landing site
- A deploy no longer takes the site down while it builds: the build goes into a staging
  folder and is swapped in at the end, and a failed build changes nothing. The previous
  build's files stay for one more deploy, so pages open in a visitor's tab keep working.
- Keyboard focus is visible on the yolk buttons and inside the green waitlist panel.
- /Contact, /PRODUCT and other capitalised addresses show the right page.
- A decoration that fails to load can no longer blank a whole page.
- The 21-day cycle card gives day 18 to lockdown only, and screen readers now hear the
  candling and hatch days.
- The scrambling labels stay still for visitors who ask for reduced motion.
- "AgRobotics" is spelled the organiser's way everywhere.
- Site packages updated (React 19.3.1, Vite 6.4.6, Tailwind 4.3.5), audit clean.

### November 13: audit fixes for the server and eggOS
- The server no longer stops on a malformed photo upload (multer 2), or on crafted
  WebSocket messages, odd command names or an unusual IPv6 address. Dependency audit clean.
- The public incubator list no longer shows each device's name and location.
- Nothing under /api can be cached by a browser or by Cloudflare (the contacts export
  could have been).
- Rate limits count an IPv6 line as one visitor, and no longer get in the way of eggOS or
  of an incubator whose uploads were refused for other reasons.
- Data files that cannot be read are set aside instead of overwritten. Empty readings,
  empty retention settings and empty temperature targets can no longer wipe or change
  anything.
- The contact form no longer writes names or emails into the server log.
- eggOS: nothing from the session stays on screen after sign-out, live updates reconnect
  by themselves, sign-out only claims success when it worked, devices open from the
  keyboard, Start and Stop ask first, and its script and stylesheet are no longer cached
  for a week.
- `npm test` runs 44 checks against a private copy of the server.

### November 5: a product, not a mock-up
- Each part of the 3D incubator now has the finish it has on the prototype: the base and
  the dud-removal port are 3D-printed green with their layer lines, the lid is glossy
  moulded plastic with slightly uneven highlights, the dome clear acrylic with a ring of
  vent slots and a flange, the tray matte white perforated plastic, the spokes black
  plastic, the label laminated with a backlit LCD, the camera an anodised metal module
  and the foot ring rubber.
- The shape follows the prototype more closely: the tray sits down inside the base, the
  lid has a raised rim around a recessed label, the port box has rounded corners, every
  edge is filleted, and the eggs are the size of real eggs on the tray.
- Lit like a product photo: a near-black studio with one hard bright window and soft
  lightboxes for the reflections, blurred shadows, a neutral fill so shadows go grey
  rather than pure green, and the shading parts leave on each other (at the tray's
  wall, under the spokes and under each egg) painted in, so phones get it without live
  shadows.
- After three independent critiques against the prototype photo: the dome is clear
  acrylic with no tint, ending in a short collar with dark vent slots under the lid; the
  green is the prototype's cooler green on base and lid alike; the eggs lie on their
  sides between the spokes; the dud port is an open two-cell bin; the candling glow
  comes through the shell's mottling; and under the headline the incubator only turns
  a few degrees instead of swaying and bobbing.

### October 30: slow connections
- On a slow connection (below about 150 KB/s, or with Save-Data on) the hero keeps its
  still image and the 3D model is never downloaded. The verdict is remembered for a week.
- The 3D model is put together only while the hero is on screen and the page isn't
  scrolling, so it no longer freezes the page mid-scroll when it arrives late.
- Scripts and styles are brotli-compressed at build time and served precompressed:
  about a fifth smaller than compressing on the fly.

### October 26: phones
- Phones skip the 3D scene's live shadows, which cuts the graphics work while
  scrolling. The baked floor shadow keeps the look.

### October 24: speed, second pass
- The theme check moved inline (allowed by its hash in the CSP, which the build checks).
- Fonts are cut down to the characters the site uses.
- Smaller photo sizes for phones and the story page.
- The 3D hero starts on the first scroll or tap (or four seconds after load) and is
  assembled over several short tasks, so the page keeps answering taps.
- Smooth wheel scrolling loads only on devices with a mouse.

### October 20: speed, first pass
- The 3D scene compiles its shaders before its first frame, instead of freezing the page.
- The still image stays up until the 3D scene has drawn.
- The pitch video is a link with a poster until it's played, instead of a YouTube embed
  on every visit.

### October 19: works without JavaScript
- Every page is prerendered to HTML at build time (checked across 20 crawler and tool user
  agents).
- The contact form also works without JavaScript.
- An "In the news" card with the press coverage.

### October 18: search and AI visibility
- Structured data for every page, plus llms.txt and llms-full.txt.

### October 17: four pages and eggOS
- The site is split into Home, Product, Story and Contact.
- The incubator dashboard is now called eggOS.

### October 13: security pass and 3D model
- Dependency audit clean, compression, a tighter Content Security Policy,
  Permissions-Policy and X-Frame-Options, and device tokens peppered at rest.
- Reworked 3D model: a clear dome, soft shadows, and frames drawn only while it moves.

### October 12: polish
- Dark theme, print styles, an FAQ, a back-to-top button and campaign visit counts.
- /api errors come back as JSON, and a resent contact message is stored only once.

### October 11: "don't look vibe-coded"
- Privacy policy and terms pages, a favicon set, and one scroll animation instead of many.
- Clean /privacy and /terms addresses, www redirects to loopedeggs.ca, and hashed assets
  cached for a year.
- Mobile hero layout.

### October 10: the React rebuild
- The landing site was rebuilt in React (Vite and Tailwind) in a crisp Swiss/technical
  style, with a scroll-driven 3D model of the incubator in the hero.
- deploy.sh refuses to reset over local changes and builds the site before restarting.

### June 30 to July 2: the hub
- The server became the incubators' hub: device pairing, candling photo backup,
  telemetry and remote commands.
- Admin sign-in and data admin (now eggOS).
- Real product photos, the team, the logo and the pitch video.

### May 7 to 8: editorial redesign
- An editorial agri-tech redesign; the Pi deploys the site as a git checkout.

### April 26 to 28: first redesigns
- A green farm theme, Instagram as the contact, and no em dashes.
