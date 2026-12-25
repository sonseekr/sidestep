# Working on Sidestep

- `sidestep/` is the only source. `dev/build.sh` makes the phone and tablet packages from it. The scripts expect the source at `/home/claude/sidestep` and the files in `dev/` one level above it.
- To release: raise `version` in `sidestep/manifest.json`, set the same version and short notes in `version.json`, rebuild, put the new packages in `downloads/`, and push to `main` in one commit. Windows computers install whatever is on `main`, so never push something untested.
- Keep `sidestep/update.ps1` plain ASCII and working in Windows PowerShell 5.1.
- The Android signing key is not in here and must never be. A new key gives the Android version a new identity.
- `dev/ear-worker.src.js` is the source of `sidestep/ear-worker.js`.
