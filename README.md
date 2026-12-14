# Aphy Kids English Content

This repository contains remotely updateable educational JSON for Aphy Kids English. The Android app downloads the manifest and changed files, validates their SHA-256 hashes, and stores them locally for offline use.

## Current published content

- **Class 1 pilot:** 20 vocabulary/theme JSON files and two reading JSON files (`class1_set01.json`, `skills.json`).
- **LKG and Classes 2–5:** reserved folders only; no curriculum is published for these grades yet.

## Publishing a content update

1. Edit or add a JSON file in the relevant grade folder.
2. Update that file's `version` in `manifest.json`.
3. Update its `sha256` to the SHA-256 digest of the exact uploaded file bytes and its `size`.
4. Commit the changed JSON and manifest together.

The app must validate the JSON schema and hash before activating an update. Keep existing JSON fields compatible with the app's content parser. Do not remove or rename existing IDs without a migration plan.

## Important

This repository is a content source, not an Android app repository. App code and APKs belong in the separate Aphy Kids English application repository.
