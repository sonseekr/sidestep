SIDESTEP 0.12

INSTALL (Brave, Chrome or Edge on a computer)
1. Unzip this into a folder you will keep. The browser runs it from there.
2. Open brave://extensions (or chrome://extensions, edge://extensions).
3. Turn on Developer mode, choose "Load unpacked", and pick the "sidestep" folder.
4. Pin the Sidestep icon, then reload any video tab that was already open.

USE
Alt+0  open or close the panel
Alt+1  skip: press at the start of the part, press again at the end
Alt+2  mute: same
Alt+3  blank the picture, sound keeps playing: same
Alt+4  just saw something: skips from 10 seconds back until you press it again
Sidestep can't see the picture. Nudity and violence are skipped only where someone
has marked them. It tells you when a movie has no such marks. Settings > Scenes
has optional sound hints, which act on subtitle lines like [gunfire].
On YouTube, listed words are muted automatically from the captions.
Everywhere else, turn English subtitles on and leave them on: that's how it finds
the words and stays in step when ads play. Flagged subtitle lines are hidden.
Something wrong? Panel > Copy problem report, and send that.

COMMUNITY FILTERS
When you open a movie or episode, Sidestep checks the free VideoSkip exchange for
a filter. If it was timed for your service it loads by itself; otherwise the panel
asks you to line it up with one moment. Volunteers make these, so test a few.
If the exchange is down, a built-in backup (library.json) covers 376 movies and 21
Game of Thrones episodes. Its sources: the VideoSkip exchange, by way of the open
jellyfin-plugin-contentfilter project (GPL-3.0), and Soundwave_47 on Reddit.

PASTE A LIST
Panel > Paste a timestamp list. Copy a list from any post or page you can open,
paste it, check what it found, then line it up with one scene.

SITES
YouTube, Fandango at Home, Prime Video, Netflix, Disney+, HBO Max, Hulu, Peacock,
Paramount+, Apple TV, Tubi, Pluto TV, Plex, Roku Channel, Angel, Pure Flix,
Crunchyroll, Starz, MGM+, AMC+, BritBox, Acorn TV, Discovery+, Kanopy, Hoopla,
Movies Anywhere.
Anywhere else: open the site, click the Sidestep button in the toolbar, and allow it.

LISTENING (computer, YouTube)
Panel > Listen for missed words. A small window plays the video silently at double
speed while this computer writes down what it hears. Leave it open; you can cover
it, but don't minimize it. The first time, it downloads a speech model (249 MB, or
77 MB for the faster one in Settings > Listening).

PRIVATE BACKUP
Settings > Private backup > Save a backup. It's one file with your marks, settings
and listening results. Keep it anywhere, such as iCloud Drive, and open it on your
other devices. Sidestep never sends it anywhere.

SHARE
Panel > Copy share code. The other person pastes it in Settings > Library.

UPDATES (Windows)
Double-click "Update Sidestep" in this folder once. It gets the newest version now
and turns on a check each time you sign in to Windows. Sidestep restarts itself
when no video tab is open. To stop it: press Win+R, open shell:startup, and delete
"Sidestep updates". Updates come from github.com/sonseekr/sidestep.
Don't move or remove the folder or the extension: that erases your marks. Save them
first from Settings > Private backup.
