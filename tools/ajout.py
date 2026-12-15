#!/usr/bin/env python3
"""Ajoute (ou remplace) une fiche chiffrée dans le coffre.

Usage :
  python3 tools/ajout.py fiche.json [--photo image.jpg ...] [--id ID_EXISTANT]

La fiche est chiffrée avec la clé publique de keys.json : ce script ne peut
rien relire, seul le navigateur déverrouillé avec le mot de passe le peut.
"""
import argparse, base64, io, json, os, secrets, sys
from datetime import date
from pathlib import Path
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

ROOT = Path(__file__).resolve().parent.parent
b64 = lambda b: base64.b64encode(b).decode()


def seal(pub_raw: bytes, data: bytes) -> dict:
    pub = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), pub_raw)
    eph = ec.generate_private_key(ec.SECP256R1())
    shared = eph.exchange(ec.ECDH(), pub)
    key = HKDF(hashes.SHA256(), 32, salt=bytes(32), info=b"cartes-v1").derive(shared)
    iv = secrets.token_bytes(12)
    epk = eph.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return {"v": 1, "epk": b64(epk), "iv": b64(iv), "ct": b64(AESGCM(key).encrypt(iv, data, None))}


def photo_bytes(path: str) -> bytes:
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(Image.open(path))
    alpha = "A" in im.getbands() or (im.mode == "P" and "transparency" in im.info)
    im = im.convert("RGBA" if alpha else "RGB")
    im.thumbnail((1400, 1400))
    out = io.BytesIO()
    im.save(out, "WEBP", quality=85)  # garde la transparence des visuels détourés
    return out.getvalue()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("fiche")
    ap.add_argument("--photo", action="append", default=[])
    ap.add_argument("--id")
    a = ap.parse_args()

    keys = json.loads((ROOT / "keys.json").read_text())
    pub = base64.b64decode(keys["pub"])
    item = json.loads(Path(a.fiche).read_text())

    item_id = a.id or secrets.token_hex(8)
    item["id"] = item_id
    item.setdefault("addedAt", date.today().isoformat())
    item.setdefault("photos", [])
    for p in a.photo:
        pid = secrets.token_hex(8)
        (ROOT / "data/photos").mkdir(parents=True, exist_ok=True)
        (ROOT / f"data/photos/{pid}.json").write_text(json.dumps(seal(pub, photo_bytes(p))))
        item["photos"].append(pid)

    (ROOT / "data/items").mkdir(parents=True, exist_ok=True)
    (ROOT / f"data/items/{item_id}.json").write_text(json.dumps(seal(pub, json.dumps(item, ensure_ascii=False).encode())))

    man_path = ROOT / "data/manifest.json"
    man = json.loads(man_path.read_text()) if man_path.exists() else {"items": []}
    if item_id not in man["items"]:
        man["items"].append(item_id)
    man_path.write_text(json.dumps(man, indent=1) + "\n")
    print(item_id)


if __name__ == "__main__":
    main()
