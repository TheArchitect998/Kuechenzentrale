from io import BytesIO

from PIL import Image, UnidentifiedImageError

MAX_IMAGE_BYTES = 5 * 1024 * 1024


def image_content_type(data: bytes) -> str:
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("Das Bild darf höchstens 5 MB groß sein.")
    try:
        with Image.open(BytesIO(data)) as image:
            content_type = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}.get(
                image.format
            )
            if content_type is None or image.width * image.height > 20_000_000:
                raise ValueError("Unsupported image")
            image.verify()
            return content_type
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise ValueError("Bitte ein gültiges JPEG-, PNG- oder WebP-Bild hochladen.") from exc
