// Word lists for caption-based muting. This file has to contain the actual words.
// "*" at the end of an entry matches any ending. Turn groups on/off on the settings page.
// Sounds written in subtitles, like [gunfire] or (moaning), that often go with a scene. Used only if sound hints are on.
globalThis.SIDESTEP_SOUNDS = {
  violence: ['gunfire', 'gunshot*', 'gun fires', 'guns fir*', 'shots fired', 'machine gun*', 'scream*', 'shriek*', 'stab*', 'slash*', 'bones crack*', 'bones crunch*', 'bone snaps', 'neck snaps', 'flesh*', 'squelch*', 'blood*', 'choking', 'strangl*', 'gurgl*', 'gagging', 'groaning in pain', 'grunting in pain', 'moaning in pain', 'body thuds', 'punches', 'punching', 'whip cracks'],
  sexual: ['moan*', 'panting', 'kissing', 'sensual*', 'erotic*', 'seductive*', 'bed creak*', 'bedsprings*'],
  // A line with one of these is left alone.
  not: ['fans', 'audience', 'cheer*', 'laugh*', 'playful*', 'excited*', 'delight*', 'joy*', 'kids', 'children', 'wind', 'ghost*', 'eagle*', 'hawk*', 'tires', 'brakes']
};
globalThis.SIDESTEP_WORDS = {
  strong: { label: 'Strong profanity', on: true, words: ['fuck*', 'motherfuck*', 'mothafuck*', 'shit', 'shits', 'shitt*', 'shithead*', 'shithole*', 'shitshow*', 'shitload*', 'shitface*', 'bullshit*', 'horseshit', 'dipshit*', 'cunt*', 'cocksuck*', 'goddamn*', 'god damn*', 'goddam', 'asshole*', 'ass hole*', 'wtf'] },
  moderate: { label: 'Moderate profanity', on: true, words: ['bitch*', 'son of a bitch', 'bastard*', 'ass', 'asses', 'jackass*', 'dumbass*', 'badass*', 'smartass*', 'dickhead*', 'prick', 'pricks', 'whore*', 'slut*', 'douche*', 'twat*', 'wanker*', 'bollocks'] },
  mild: { label: 'Mild profanity', on: true, words: ['damn', 'dammit', 'damnit', 'piss*', 'arse', 'arses', 'arsed', 'arsing', 'arsehole*', 'god awful', 'what the hell', 'go to hell', 'hell yeah', 'hell no', 'as hell', 'the hell out', 'who the hell', 'where the hell', 'how the hell', 'why the hell'] },
  standins: { label: 'Stand-ins for swearing', on: true, words: ['crap', 'craps', 'crappy', 'crappier', 'crappiest', 'crapped', 'crapping', 'bullcrap', 'bull crap', 'freaking', 'freakin', 'frick', 'fricking', 'frickin', 'frigging', 'friggin', 'effing', 'effin', 'eff off', 'eff you', 'screw you', 'screw it', 'screw off', 'screw that', 'suck', 'sucks', 'sucked', 'sucking', 'sucky', 'biatch', 'beeyotch'], skip: ['freaking out', 'freakin out', 'sucked in', 'sucked into', 'sucked out', 'sucks in', 'suck in', 'sucking in', 'suck up', 'sucked up'] },
  soft: { label: 'Softer stand-ins', on: true, words: ['heck', 'darn', 'darned', 'darnit', 'dang', 'dangit', 'dagnabbit', 'gosh', 'golly', 'geez', 'jeez', 'sheesh', 'oh shoot', 'aw shoot', 'son of a gun'] },
  childish: { label: 'Insults and name-calling', on: true, words: ['stupid*', 'dumb', 'dumber', 'dumbest', 'dummy', 'dummies', 'dumbo', 'dumdum', 'dum dum', 'idiot*', 'moron*', 'imbecile*', 'dimwit*', 'nitwit*', 'halfwit*', 'numbskull*', 'numskull*', 'bonehead*', 'butthead*', 'doofus*', 'dork', 'dorks', 'dorky', 'jerk', 'jerks', 'jerkface', 'shut up', 'shut your mouth'], skip: ['deaf and dumb', 'crash test dummy', 'crash test dummies', 'knee jerk', 'jerk chicken'] },
  bathroom: { label: 'Bathroom words', on: true, words: ['fart', 'farts', 'farted', 'farting', 'farty', 'poop*', 'poo', 'pee', 'peed', 'peeing', 'turd*', 'butt', 'butts', 'butthole*', 'butt hole*', 'buttcrack*', 'booger*'], skip: ['butt in', 'butt heads', 'pee wee'] },
  divine: { label: 'God’s name as an exclamation', on: true, words: ['oh my god', 'oh god', 'omg', 'my god', 'swear to god', 'for god\'s sake', 'for christ\'s sake', 'jesus h christ', 'good god'] },
  slurs: { label: 'Slurs', on: true, words: ['nigga*', 'nigger*', 'fag', 'fags', 'faggot*', 'retard', 'retards', 'retarded', 'spic', 'spics', 'kike*', 'chink', 'chinks', 'tranny'] },
  censored: { label: 'Words the captions already censor, like [ __ ] or f***', on: true, words: [], pattern: true },
  misheard: { label: 'Swearing that captions mishear, like "what the duck"', on: true, words: ['what the duck', 'who the duck', 'why the duck', 'how the duck', 'the duck up', 'duck you', 'duck off', 'duck this', 'duck that', 'ducked up', 'duck infused', 'ducking hell', 'ducking hate', 'mother ducker*', 'motherducker*', 'mother trucker*', 'holy ship', 'bull ship', 'son of a beach', 'son of a biscuit'] },
  names: { label: 'Divine names used as swearing, in videos with at least one strong or bleeped swear', on: true, words: ['jesus', 'jesus christ', 'christ', 'please god'], needs: 1 },
  salty: { label: 'In videos with five or more strong or bleeped swears, also mute these', on: true, words: ['hell', 'damned', 'dick', 'dicks', 'cock', 'cocks', 'balls'], needs: 5 },
  context: { label: 'Depends on context: can hit people’s names and other innocent uses', on: false, words: ['hell', 'damned', 'dyke', 'dykes', 'jesus', 'jesus christ', 'christ', 'god', 'lord', 'dick', 'dicks', 'cock', 'cocks', 'balls', 'pussy'] },
  sexual: { label: 'Sexual words', on: false, words: ['sex', 'sexy', 'sexual*', 'porn*', 'penis*', 'vagina*', 'boob*', 'tits', 'titties', 'orgasm*', 'masturbat*', 'horny', 'blowjob*', 'blow job*'] }
};
