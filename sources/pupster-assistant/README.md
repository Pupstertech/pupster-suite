# Pupster Assistant: Sprocket update 6

This resource upgrade adds Pupster Stream and corrects and expands Pupster
Video knowledge without rebuilding native apps. See the outer README.txt for
installation, supported versions and the existing model setup.

There are 1,077 enabled guides, including 23 Stream guides and 16 Video guides.
Existing Studio, device, software-update and household help remains. The app
selector and knowledge editor receive Stream from knowledge/answers.json.

Stream instructions are checked against the native 0.3.0 source and accuracy
speech-pack documentation, with qualifications for 0.2.0 and older speech setup.
Video instructions use the current 0.1.0 playback/display source. Source review
establishes available controls; native behaviour still needs Mac verification.

server/engine.mjs distinguishes named Stream/Video apps from generic media
words and prefers exact guide matches when semantic scores tie.
server/brain.mjs scopes retrieval to the selected or named app, prevents older
app questions contaminating a switch, and rejects certain known upstream-menu
substitutions in generated replies. Stored guides remain the fallback.

The native wrapper version and existing SQLite storage schema are unchanged.
The separate resource revision is 6, update id sprocket-20261018-6.
About Sprocket shows "Stream and Video help · update 6".

Run the dependency-free checks with Node 22.13 or later:

    node --test tests/*.test.mjs

Tests use temporary data and include actual authenticated local-service restarts,
app switching, saved step progress, knowledge notes and model-interface checks.
Unit tests use model substitutes, not live inference. Optional developer checks:

    node tests/browser-check.mjs
    node tests/live-model-check.mjs /path/model.gguf /path/llama-server

See VERIFICATION.md for what was actually executed for this release.
