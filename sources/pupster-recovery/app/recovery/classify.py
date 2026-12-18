"""Conservative, explainable image checks. No cloud calls or automatic deletion."""
from pathlib import Path
import hashlib
import re
import warnings
import zipfile
from PIL import Image, ImageOps, ImageStat, UnidentifiedImageError
from .models import FileRecord

try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass

PHOTO_EXT = set("jpg jpeg png gif tif tiff bmp webp heic heif avif dng cr2 cr3 nef arw orf rw2 pef sr2 ico".split())
VIDEO_EXT = set("mp4 mov m4v mkv avi webm mpg mpeg 3gp mts m2ts vob flv wmv".split())
AUDIO_EXT = set("mp3 flac wav aac m4a ogg opus aiff aif wma mid midi amr".split())
DOC_EXT = set("pdf doc docx xls xlsx ppt pptx odt ods odp rtf txt csv tsv md log pages numbers key epub".split())
OTHER_EXT = set("zip 7z rar tar gz bz2 xz vcf ics eml mbox pst ost sqlite db kdbx gpx json xml html htm svg blend psd xcf ai eps stl obj dwg dxf".split())
EXCLUDED_EXT = set("exe dll sys msi msp com scr bat cmd ps1 vbs js jar app dmg pkg deb rpm so dylib sh py pyc pyd class iso cab inf cat reg lnk elf bin dat".split())
CATEGORIES = ["Personal photos", "Thumbnails", "Screenshots & graphics", "Photos", "Videos", "Music", "Documents", "Other", "Needs review", "Damaged"]


def file_kind(path):
    path = Path(path)
    ext = path.suffix.lower().lstrip(".")
    with path.open("rb") as f:
        head = f.read(4096)
    # Executable contents are excluded regardless of extension.
    if head.startswith((b'MZ', b'\x7fELF', b'\xcf\xfa\xed\xfe', b'\xfe\xed\xfa\xcf', b'\xca\xfe\xba\xbe')):
        return None
    if head.startswith((b'\xff\xd8\xff', b'\x89PNG\r\n\x1a\n', b'GIF87a', b'GIF89a', b'BM', b'II*\x00', b'MM\x00*')):
        return "Photos"
    if head.startswith(b'RIFF'):
        subtype = head[8:12]
        if subtype == b'WEBP': return "Photos"
        if subtype == b'WAVE': return "Music"
        if subtype == b'AVI ': return "Videos"
    if head[4:8] == b'ftyp':
        brands = head[8:48]
        if any(x in brands for x in [b'heic', b'heix', b'hevc', b'hevx', b'mif1', b'avif']):
            return "Photos"
        return "Music" if ext in AUDIO_EXT or b'M4A ' in brands else "Videos"
    if head.startswith(b'%PDF-'): return "Documents"
    if head.startswith((b'fLaC', b'ID3', b'OggS')): return "Music" if ext not in VIDEO_EXT else "Videos"
    if head.startswith(b'\x1aE\xdf\xa3'): return "Videos"
    if ext in EXCLUDED_EXT: return None
    if head.startswith(b'PK\x03\x04'):
        # File carving may recover Office documents with a .zip extension.
        try:
            with zipfile.ZipFile(path) as z:
                names = z.namelist()
                if any(n.startswith(('word/', 'xl/', 'ppt/', 'META-INF/')) for n in names):
                    return "Documents"
        except (OSError, zipfile.BadZipFile):
            pass
        return "Other"
    if ext in PHOTO_EXT: return "Photos"
    if ext in VIDEO_EXT: return "Videos"
    if ext in AUDIO_EXT: return "Music"
    if ext in DOC_EXT: return "Documents"
    if ext in OTHER_EXT: return "Other"
    return None


def digest_file(path, cancelled=lambda: False):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while block := f.read(1024 * 1024):
            if cancelled():
                raise InterruptedError("Stopped")
            h.update(block)
    return h.hexdigest()


def difference_hash(image):
    pixels = list(image.convert('L').resize((9, 8)).getdata())
    bits = 0
    for row in range(8):
        for col in range(8):
            bits = (bits << 1) | (pixels[row * 9 + col] > pixels[row * 9 + col + 1])
    return f"{bits:016x}"


def analyse_file(path, thumb_dir, *, organise_photos=True, photorec=False, cancelled=lambda: False):
    path = Path(path)
    kind = file_kind(path)
    if not kind:
        return None
    stat = path.stat()
    rec = FileRecord(str(path), path.name, kind, kind, stat.st_size, stat.st_mtime_ns)
    rec.sha256 = digest_file(path, cancelled)
    if kind == "Photos":
        # Raw camera formats may be valid but not previewable with this decoder.
        try:
            with warnings.catch_warnings():
                warnings.simplefilter('error', Image.DecompressionBombWarning)
                with Image.open(path) as img:
                    rec.width, rec.height = img.size
                    if img.width * img.height > 80_000_000:
                        rec.category = "Needs review"
                        rec.reason = "Large image: full decoding skipped to bound memory use."
                        rec.status = "Not validated"
                        return rec
                    # PNG verification must happen immediately after open; reading
                    # metadata first can consume the decoder's verification state.
                    img.verify()
                with Image.open(path) as img:
                    exif = img.getexif()
                    camera = [str(exif.get(k, "")).strip('\x00 ') for k in (271, 272)]
                    rec.camera = " ".join(x for x in camera if x)
                    rec.date_taken = str(exif.get(306, ""))
                    try:
                        detail = exif.get_ifd(34665)
                        rec.date_taken = str(detail.get(36867) or rec.date_taken)
                    except (KeyError, TypeError, ValueError):
                        pass
                    img.load()  # Verify alone does not decode JPEG pixels.
                    displayed = ImageOps.exif_transpose(img)
                    displayed.thumbnail((720, 520))
                    # Composite transparent graphics against white for preview only.
                    rgb = Image.new("RGB", displayed.size, "white")
                    if displayed.mode == "RGBA":
                        rgb.paste(displayed, mask=displayed.getchannel("A"))
                    else:
                        rgb.paste(displayed.convert("RGB"))
                    rec.image_hash = difference_hash(rgb)
                    thumb = Path(thumb_dir) / f"{rec.sha256}.jpg"
                    thumb.parent.mkdir(parents=True, exist_ok=True)
                    rgb.save(thumb, "JPEG", quality=85)
                    rec.thumbnail = str(thumb)
                    flat = max(ImageStat.Stat(rgb.resize((64, 64))).stddev) < 2
            rec.status = "Image decoded"
            if not organise_photos:
                rec.category = "Photos"
                rec.reason = "Image opens; automatic photo categorisation is disabled."
            elif photorec and re.fullmatch(r't\d{7,}.*\.(jpg|jpeg)', path.name, re.I):
                rec.category = "Thumbnails"
                rec.reason = "PhotoRec marked this file as an embedded JPEG thumbnail."
            elif flat:
                rec.category = "Needs review"
                rec.reason = "Image is nearly a single colour; this may be intentional or damage."
            elif rec.camera and min(rec.width, rec.height) >= 480:
                rec.category = "Personal photos"
                rec.reason = "Likely a camera photo: camera metadata and useful resolution. Ownership is not established."
            elif path.suffix.lower() == '.ico':
                rec.category = "Screenshots & graphics"
                rec.reason = "Icon file format."
            else:
                rec.category = "Needs review"
                if max(rec.width, rec.height) <= 320:
                    rec.reason = "Small image: may be a thumbnail or the only surviving personal photo."
                else:
                    rec.reason = "Image opens, but there are insufficient clues to distinguish personal photos from web images or graphics."
            if photorec and re.fullmatch(r'b\d{7,}.*', path.name, re.I):
                rec.category = "Damaged"
                rec.status = "Recovery flagged damage"
                rec.reason = "PhotoRec identified this as a damaged file or fragment."
        except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError,
                Image.DecompressionBombWarning) as e:
            if path.suffix.lower().lstrip('.') in set('dng cr2 cr3 nef arw orf rw2 pef sr2 heic heif avif'.split()):
                rec.category = "Needs review"
                rec.reason = "Preview unavailable for this camera format; original preserved. " + str(e)[:160]
                rec.status = "Not validated"
            else:
                rec.category = "Damaged"
                rec.reason = "Image decoding failed: " + str(e)[:200]
                rec.status = "Decode failed"
    elif kind == "Documents" and path.suffix.lower() in ('.docx', '.xlsx', '.pptx', '.odt', '.ods', '.odp', '.zip'):
        try:
            with zipfile.ZipFile(path) as z:
                if any(x.startswith(('word/', 'xl/', 'ppt/')) for x in z.namelist()):
                    rec.kind = rec.category = "Documents"
            rec.status = "Container opens"
            rec.reason = "Archive directory opens; full document integrity is not established."
        except zipfile.BadZipFile:
            rec.category = "Damaged"
            rec.status = "Container error"
            rec.reason = "The document/archive container cannot be opened."
    elif kind == "Documents" and path.suffix.lower() == '.pdf':
        try:
            from pypdf import PdfReader
            reader = PdfReader(path, strict=False)
            if reader.is_encrypted:
                rec.status = "Encrypted"
                rec.reason = "Password-protected PDF; preserved without opening."
            else:
                count = len(reader.pages)
                rec.status = "Document opens"
                rec.reason = f"PDF page tree opens ({count} pages). Every page has not been rendered."
        except Exception as e:
            rec.category = "Needs review"
            rec.status = "Not validated"
            rec.reason = "PDF check could not complete: " + str(e)[:160]
    else:
        rec.reason = "File recovered and hashed. Content has not been fully validated."
    return rec
