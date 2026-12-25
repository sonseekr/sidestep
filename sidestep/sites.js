// What differs between streaming sites: how to tell which title is playing, where the title, subtitles and ads show up.
// Sites change their pages; when one breaks, this is usually the file to fix.
globalThis.SIDESTEP_SITES = {
  youtube: { name: 'YouTube', hosts: ['www.youtube.com', 'm.youtube.com'] },
  fandango: { name: 'Fandango', hosts: ['athome.fandango.com', 'www.vudu.com'] },
  prime: { name: 'Prime Video', hosts: ['www.amazon.com', 'www.primevideo.com'], caps: ['.atvwebplayersdk-captions-text'], box: '#dv-web-player, .dv-player-fullscreen',
    title: ['.atvwebplayersdk-title-text'], ep: ['.atvwebplayersdk-episode-info', '.atvwebplayersdk-subtitle-text'], byHeader: true,
    ads: ['[class*="atvwebplayersdk-ad-timer"]', '.atvwebplayersdk-adtimeindicator-text'] },
  netflix: { name: 'Netflix', hosts: ['www.netflix.com'], id: /^\/(?:[a-z-]+\/)?watch\/(\d+)/, caps: ['.player-timedtext'], box: '.watch-video',
    title: ['[data-uia="video-title"] h4', '[data-uia="video-title"]'], ep: ['[data-uia="video-title"] span'], ads: ['[data-uia="ads-info-time-remaining"]'], pageSeek: true },
  disney: { name: 'Disney+', hosts: ['www.disneyplus.com'], id: /\/(?:play|video)\/([\w-]{8,})/, caps: ['.hive-subtitle-renderer-cue-window'], capHost: 'timed-text-override-region', box: 'disney-web-player',
    title: ['.title-field', '[data-testid="player-title"]'], ep: ['.subtitle-field'], ads: [], pageSeek: true, pageClock: true },
  hbomax: { name: 'HBO Max', hosts: ['play.hbomax.com', 'www.hbomax.com'], id: /\/video\/watch\/([\w-]+(?:\/[\w-]+)?)/, caps: ['[class*="TextCue"]', '[class*="CaptionWindow"]'],
    title: ['[data-testid="player-ux-asset-title"]'], ep: ['[data-testid="player-ux-season-episode"]'], ads: ['[data-testid="player-ux-ad-timer"]'] },
  hulu: { name: 'Hulu', hosts: ['www.hulu.com'], id: /^\/watch\/([\w-]{8,})/, caps: ['.closed-caption-container', '.vjs-text-track-display'], box: '#content-video-player',
    title: ['[data-testid="player-metadata"]'], ep: [], ads: ['.AdUnitView'], fullFile: true },
  peacock: { name: 'Peacock', hosts: ['www.peacocktv.com'], id: /\/watch\/playback\/(?:[a-z]+\/)?([\w-]{6,}(?:\/[\w-]+)?)/, caps: ['.video-player__subtitles'],
    title: ['.playback-metadata__container-title'], ep: ['.playback-metadata__container-episode-metadata-info'], ads: ['.playback-ad-countdown__container', '[data-testid="ad-countdown"]'] },
  paramount: { name: 'Paramount+', hosts: ['www.paramountplus.com'], id: /\/video\/([\w-]{8,})/, caps: [],
    title: [], ep: [], ads: ['.ad-info-container', '[class*="ad-countdown"]'], tracks: true },
  apple: { name: 'Apple TV', hosts: ['tv.apple.com'], id: /\/(umc\.cmc\.\w+)/, caps: [], box: '[data-testid="video-container"]',
    title: ['[data-testid="player-metadata-title"]'], ep: ['[data-testid="player-metadata-subtitle"]'], byHeader: true, ads: [], tracks: true },
  // Free services. Tubi, Pluto TV, Plex and Roku were checked against the real pages.
  tubi: { name: 'Tubi', hosts: ['tubitv.com', 'www.tubitv.com'], id: /^\/(?:movies|tv-shows)\/(\d+)/, caps: ['[data-id="captionsComponent"]'], title: [], ep: [], ads: [], fullFile: true, listed: true },
  pluto: { name: 'Pluto TV', hosts: ['pluto.tv'], id: /\/(?:movies|episode)\/([0-9a-f]{24})/, loose: true, caps: ['.captions'], title: [], ep: [], ads: [], tracks: true },
  plex: { name: 'Plex', hosts: ['watch.plex.tv', 'app.plex.tv'], id: /^\/watch\/((?:movie|show|episode)\/.+?)\/?$/, loose: true, caps: ['.libjass-subs'], title: ['[data-testid="playerTitleLink"]'], ep: [], ads: [], tracks: true },
  roku: { name: 'Roku Channel', hosts: ['app.roku.com', 'therokuchannel.roku.com'], id: /^\/watch\/([0-9a-f]{20,})/, caps: ['.vjs-text-track-cue'], box: '.roku-video-player', title: [], ep: [], ads: [], fullFile: true },
  angel: { name: 'Angel', hosts: ['www.angel.com'], id: /^\/watch\/(?:.+\/episode\/)?([\w-]+)/, title: [], ep: [], ads: [], tracks: true },
  // Subscription services, set up from their usual addresses.
  pureflix: { name: 'Pure Flix', hosts: ['www.pureflix.com', 'app.pureflix.com'], loose: true, title: [], ep: [], ads: [], tracks: true },
  crunchyroll: { name: 'Crunchyroll', hosts: ['www.crunchyroll.com'], id: /\/watch\/([A-Z0-9]{6,})/, title: [], ep: [], ads: [], tracks: true },
  starz: { name: 'Starz', hosts: ['www.starz.com'], id: /\/play\/(\d+)/, loose: true, caps: ['.cue-list'], title: [], ep: [], ads: [], tracks: true },
  mgm: { name: 'MGM+', hosts: ['www.mgmplus.com'], loose: true, caps: ['.fp-captions'], title: [], ep: [], ads: [], tracks: true },
  amc: { name: 'AMC+', hosts: ['www.amcplus.com'], loose: true, title: [], ep: [], ads: [], tracks: true },
  britbox: { name: 'BritBox', hosts: ['www.britbox.com'], loose: true, title: [], ep: [], ads: [], tracks: true },
  acorn: { name: 'Acorn TV', hosts: ['acorn.tv', 'www.acorn.tv'], loose: true, title: [], ep: [], ads: [], tracks: true },
  discovery: { name: 'Discovery+', hosts: ['www.discoveryplus.com', 'play.discoveryplus.com'], id: /\/video\/watch\/([\w-]+(?:\/[\w-]+)?)/, caps: ['[class*="TextCue"]', '[class*="CaptionWindow"]'],
    title: ['[data-testid="player-ux-asset-title"]'], ep: ['[data-testid="player-ux-season-episode"]'], ads: ['[data-testid="player-ux-ad-timer"]'] },
  kanopy: { name: 'Kanopy', hosts: ['www.kanopy.com'], id: /\/video\/(\d+)/, loose: true, caps: ['.vjs-text-track-cue'], title: [], ep: [], ads: [], tracks: true },
  hoopla: { name: 'Hoopla', hosts: ['www.hoopladigital.com'], loose: true, caps: ['.clpp-text-cue'], title: [], ep: [], ads: [], tracks: true },
  moviesanywhere: { name: 'Movies Anywhere', hosts: ['moviesanywhere.com'], loose: true, title: [], ep: [], ads: [], tracks: true },
  // Any other site you switch on from the toolbar button.
  web: { name: 'Other site', hosts: [], loose: true, title: [], ep: [], ads: [], tracks: true }
};
// Subtitle boxes used by common video players, tried when a site has none of its own listed.
globalThis.SIDESTEP_CAPS = ['.vjs-text-track-cue', '.shaka-text-container', '.bmpui-ui-subtitle-overlay', '.jw-text-track-cue', '.theoplayer-texttracks', '.libjass-subs', '.clpp-text-cue', '.plyr__captions', '.captions-text'];
