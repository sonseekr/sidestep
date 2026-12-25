#!/bin/bash
# Makes both downloads from the one source folder.
set -e; cd /home/claude; rm -rf sidestep.zip sidestep-orion.zip sidestep-android.zip /tmp/orion /tmp/android; zip -qr sidestep.zip sidestep
cp -r sidestep /tmp/orion; rm /tmp/orion/{ear*,ort.*,update.ps1,*.cmd}; python3 - <<'P'
import json
p='/tmp/orion/manifest.json';m=json.load(open(p))
m.pop('optional_host_permissions',None);m.pop('minimum_chrome_version',None);m['permissions']=['storage','unlimitedStorage']
m['background']={'service_worker':'background.js','scripts':['sites.js','exchange.js','update.js','background.js']}
for k in ('content_security_policy','cross_origin_embedder_policy','cross_origin_opener_policy'): m.pop(k,None)
m['permissions']=[x for x in m['permissions'] if x not in('offscreen','alarms')];m['content_scripts']=[c for c in m['content_scripts'] if c['js']!=['ear-tab.js']]
m['web_accessible_resources']=[{'resources':['hook.js','options.html'],'matches':sorted({'https://'+h.split('/')[2]+'/*' for h in m['host_permissions']})}]
m['options_ui']={'page':'options.html','open_in_tab':True};json.dump(m,open(p,'w'),indent=2)
P
cp orion-readme.txt /tmp/orion/README.txt; (cd /tmp/orion && zip -qr /home/claude/sidestep-orion.zip .); # Android: same as the computer version, packed with the manifest at the top level and a fallback for older browser engines.
cp -r sidestep /tmp/android; rm /tmp/android/{ear*,ort.*,update.ps1,*.cmd}; python3 - <<'P'
import json
p='/tmp/android/manifest.json';m=json.load(open(p));m.pop('minimum_chrome_version',None)
for k in ('content_security_policy','cross_origin_embedder_policy','cross_origin_opener_policy'): m.pop(k,None)
m['permissions']=[x for x in m['permissions'] if x not in('offscreen','alarms')];m['content_scripts']=[c for c in m['content_scripts'] if c['js']!=['ear-tab.js']]
m['web_accessible_resources']=[{'resources':['hook.js'],'matches':sorted({'https://'+h.split('/')[2]+'/*' for h in m['host_permissions']})}]
json.dump(m,open(p,'w'),indent=2)
P
cp android-readme.txt /tmp/android/README.txt; (cd /tmp/android && zip -qr /home/claude/sidestep-android.zip .); ls -la *.zip
