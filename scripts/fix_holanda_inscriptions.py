#!/usr/bin/env python3
"""
Actualiza en sitio los números de inscripción y códigos de barras de Escuela Holanda
para que coincidan exactamente con el Excel (00001..05579 y A-00001..A-00496),
sin perder las portadas ya cargadas, y completa las 213 signaturas de Hoja3.

Uso:
  python scripts/fix_holanda_inscriptions.py --file "C:\\test\\Inventatrio_ Escuela Holanda.xlsx" --dry-run
  python scripts/fix_holanda_inscriptions.py --file "C:\\test\\Inventatrio_ Escuela Holanda.xlsx" --apply --db-url "postgresql://..."
"""

from __future__ import annotations

import argparse
import os
import sys
from collections import Counter
from typing import Any

import openpyxl


SCHOOL_CODE = "HOLANDA"


def clean_str(val: Any, max_len: int | None = None) -> str | None:
    if val is None:
        return None
    s = str(val).replace("\xa0", " ").strip()
    if not s or s.lower() == "nan":
        return None
    return s[:max_len] if max_len else s


def parse_inscription(val: Any) -> tuple[str | None, int | None]:
    """Acepta enteros (1), floats (1.0) o texto ('00001') y devuelve ('00001', 1)."""
    if val is None:
        return None, None
    if isinstance(val, (int, float)):
        n = int(val)
        return f"{n:05d}", n
    s = clean_str(val)
    if not s:
        return None, None
    if s.isdigit():
        n = int(s)
        return s.zfill(5), n
    return s[:64], None


def parse_call_number(clasif: str | None) -> tuple[str | None, str | None, str | None]:
    if not clasif:
        return None, None, None
    tokens = clasif.strip().split()
    if len(tokens) >= 3:
        return tokens[0][:16], tokens[1][:32], " ".join(tokens[2:])[:32]
    if len(tokens) == 2:
        return None, tokens[0][:32], tokens[1][:32]
    return None, tokens[0][:32], None


def load_hoja3(wb: openpyxl.Workbook) -> dict[int, tuple[str | None, str | None, str | None]]:
    result: dict[int, tuple[str | None, str | None, str | None]] = {}
    if "Hoja3" not in wb.sheetnames:
        return result
    ws = wb["Hoja3"]
    for row in ws.iter_rows(min_row=2, values_only=True):
        ins, _fich, _title, _author, clasif, _year = (row + (None,) * 6)[:6]
        _, ins_int = parse_inscription(ins)
        if ins_int is not None and clasif:
            result[ins_int] = parse_call_number(clean_str(clasif))
    return result


def build_updates(filepath: str) -> dict[str, Any]:
    wb = openpyxl.load_workbook(filepath, read_only=True, data_only=True)
    hoja3 = load_hoja3(wb)

    copy_updates: list[tuple[str, str, str]] = []  # (new_ins, new_barcode, old_ins)
    hoja3_updates: list[tuple[str | None, str | None, str | None, str]] = []
    seen: Counter[str] = Counter()
    max_seq = 0

    ws_libros = wb["Libros"]
    for idx, row in enumerate(ws_libros.iter_rows(min_row=2, values_only=True), start=2):
        padded = (row + (None,) * 16)[:16]
        n_desc, titulo = padded[0], padded[5]
        if not clean_str(titulo):
            continue

        old_ins = f"{SCHOOL_CODE}-SINNUM-{idx}"
        excel_ins, ins_int = parse_inscription(n_desc)
        if ins_int and ins_int > max_seq:
            max_seq = ins_int

        base_ins = excel_ins if excel_ins else f"SINNUM-{idx}"
        seen[base_ins] += 1
        new_ins = base_ins if seen[base_ins] == 1 else f"{base_ins}-DUP{seen[base_ins]}"
        new_barcode = new_ins

        copy_updates.append((new_ins, new_barcode, old_ins))

        if ins_int is not None and ins_int in hoja3:
            prefix, dewey, cutter = hoja3[ins_int]
            hoja3_updates.append((prefix, dewey, cutter, new_ins))

    av_updates: list[tuple[str, str]] = []  # (new_ins, old_ins)
    if "Audiovisuales" in wb.sheetnames:
        ws_av = wb["Audiovisuales"]
        for row in ws_av.iter_rows(min_row=2, values_only=True):
            ins_av = clean_str(row[0], 64) if row else None
            if not ins_av:
                continue
            av_updates.append((ins_av, f"{SCHOOL_CODE}-{ins_av}"))

    wb.close()
    return {
        "copy_updates": copy_updates,
        "hoja3_updates": hoja3_updates,
        "av_updates": av_updates,
        "max_seq": max_seq,
        "duplicates": {k: v for k, v in seen.items() if v > 1},
    }


def apply_updates(data: dict[str, Any], db_url: str) -> None:
    import psycopg

    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            print(f"Actualizando {len(data['copy_updates'])} ejemplares de libros...", flush=True)
            cur.executemany(
                """
                UPDATE book_copies
                SET inscription_number = %s,
                    barcode = %s
                WHERE inscription_number = %s
                """,
                data["copy_updates"],
            )

            print(f"Aplicando {len(data['hoja3_updates'])} signaturas de Hoja3...", flush=True)
            cur.executemany(
                """
                UPDATE bibliographic_titles bt
                SET collection_prefix = COALESCE(bt.collection_prefix, %s),
                    dewey_code = COALESCE(bt.dewey_code, %s),
                    cutter_code = COALESCE(bt.cutter_code, %s)
                FROM book_copies bc
                WHERE bc.title_id = bt.id
                  AND bc.inscription_number = %s
                """,
                data["hoja3_updates"],
            )

            print(f"Actualizando {len(data['av_updates'])} códigos de audiovisuales...", flush=True)
            cur.executemany(
                """
                UPDATE audiovisual_resources
                SET inscription_number = %s
                WHERE inscription_number = %s
                """,
                data["av_updates"],
            )

            # Sincronizar consecutivo de la escuela HOLANDA si existen las columnas
            cur.execute(
                """
                SELECT column_name FROM information_schema.columns
                WHERE table_name = 'schools'
                  AND column_name IN ('last_inscription_seq', 'seq_padding')
                """
            )
            cols = {r[0] for r in cur.fetchall()}
            if {"last_inscription_seq", "seq_padding"}.issubset(cols):
                cur.execute(
                    """
                    UPDATE schools
                    SET last_inscription_seq = GREATEST(COALESCE(last_inscription_seq, 0), %s),
                        seq_padding = 5
                    WHERE code = %s
                    """,
                    (data["max_seq"], SCHOOL_CODE),
                )

        conn.commit()
    print(f"OK — Inscripciones y códigos de barras sincronizados (consecutivo máximo: {data['max_seq']}).")


def main() -> int:
    parser = argparse.ArgumentParser(description="Corrige inscripciones y códigos de barras de Escuela Holanda en Neon")
    parser.add_argument("--file", required=True, help="Ruta al Excel Inventatrio_ Escuela Holanda.xlsx")
    parser.add_argument("--dry-run", action="store_true", help="Solo muestra muestras sin tocar Neon")
    parser.add_argument("--apply", action="store_true", help="Aplica los cambios en PostgreSQL")
    parser.add_argument("--db-url", default=os.getenv("DATABASE_URL"), help="URL postgresql://...")
    args = parser.parse_args()

    if not args.dry_run and not args.apply:
        parser.error("Debes pasar --dry-run o --apply")

    data = build_updates(args.file)
    print("=== Resumen de sincronización ===")
    print(f"Ejemplares a actualizar : {len(data['copy_updates'])}")
    print(f"Signaturas Hoja3        : {len(data['hoja3_updates'])}")
    print(f"Audiovisuales a ajustar : {len(data['av_updates'])}")
    print(f"Consecutivo máximo      : {data['max_seq']:05d}")
    print(f"Duplicados renombrados  : {data['duplicates']}")
    print("Ejemplos (antes -> después):")
    for new_ins, new_bc, old_ins in data["copy_updates"][:5]:
        print(f"  {old_ins} -> inscription={new_ins}, barcode={new_bc}")

    if args.apply:
        if not args.db_url:
            print("ERROR: Falta --db-url o DATABASE_URL", file=sys.stderr)
            return 1
        apply_updates(data, args.db_url)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())