# Pupster Launcher workspace

Independent Pupster distribution based on the source revision recorded in products.json. User-facing names are Pupster Photo, Vector, Film, Light, PDF, Effects, Design, Writer, Slides, Sheets, CAD, Sound and OCR. The new sidebar and tile UI replaces the original numbered installation catalog. Product icons use the supplied Pupster mark and category colours. Original software copyrights, source credits and licences are retained.

All apps launch from the local suite manifest. No external OCR application fallback exists. The build imports a standalone OCR bundle and records Apps/Pupster OCR.app in suite.json. A separate launcher process identity prevents an older launcher from intercepting the new UI. The local launcher version is 0.4.0; suite packaging is 0.3.0.
