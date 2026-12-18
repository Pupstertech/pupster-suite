SPROCKET UPDATE 6: EXECUTED CHECKS
18 October 2026, New Zealand

Current release checks completed in the Linux development environment:
- All 186 Node tests passed, with no failures or skips. The complete payload was
  copied to a Mac-style Assistant.app path containing spaces, Unicode, # and %
  before this run. This checks the earlier file-URL path regression as well.
- The 169 prior tests remain, covering saved chats, API authentication, repair
  and household conversations, normal software-update instructions, knowledge
  persistence/revisions/import/export, model-interface handling and fallbacks.
- 17 media tests cover separate Stream/Video/Studio identities, actual recording
  and playback steps, microphone/computer-audio routing, permission-loop help,
  version-qualified Go Live, separate recording/broadcast/transcription states,
  estimated speaker labels, model absence/failure, app-scoped reference prompts,
  known unsupported upstream-menu substitutions and editable per-app notes.
- All 171 published Stream/Video question phrasings route to their corresponding
  guide when that app is selected. The app detection checks distinguish a Video
  network stream from the Stream recorder and ordinary media words.
- Actual authenticated local API tests save a Stream chat, switch to one-step
  instructions, close and restart the service/database, resume the next step,
  change the selected app to Video and receive Video playback instructions.
- All 6 Python installer tests passed. They cover payload integrity, native
  startup-version preservation, staged special-character paths, retaining other
  apps and chat data, suite checksums, rollback, unsafe archives and old-macOS
  model setup rejection. The special-path test includes the new media tests.
- Browser-check and live-model-check JavaScript syntax and the Mac command's
  shell syntax passed. No native executable or model runtime was rebuilt.
- No original knowledge entry was removed. The seven existing Video entries
  were corrected; 23 Stream and 9 further Video entries were added. Other
  original knowledge entries are unchanged. Total: 1,077 enabled guides and
  25 unverified entries still withheld.
- The model manifest, model licences and Sprocket artwork match the previous
  archive byte for byte. Existing custom knowledge and chats are installer
  non-targets, with preservation covered by the regression tests.

SOURCE REVIEW
Stream: checked 0.3.0 recorder/broadcast sources and its accuracy transcription
pack documents; advice distinguishes 0.2.0 and older speech installations.
Video: checked current 0.1.0 playback/display interface and engine bridge.
This is source-backed help, not a new native feature implementation.

NOT EXECUTED FOR THIS RELEASE
- Headless browser workflows: Chromium was unavailable; the attempted download
  returned an invalid/truncated archive. The revised optional browser script
  was syntax-checked but not run. No browser screenshots are claimed.
- New real-model conversations: no model/runtime bytes were available in this
  workspace. Model-interface tests used controlled substitutes. Historical
  real-inference results from update 5 are not asserted as update 6 results.
- Native Mac installation, codesigning, Finder/WKWebView, screen/audio capture,
  physical devices, speech recognition accuracy or remote streaming services.

The Mac installer stages and tests the Assistant resources and checks local
code signatures before replacement, retaining backups. --guides-only reuses an
already installed model; omitting it runs the existing model setup/check.
A small model can still produce incorrect answers. Known substitutions have
fallback checks; these are not a general proof of generated-answer accuracy.
