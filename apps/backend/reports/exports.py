"""Escreve uma `ReportTable` em arquivo. Não conhece HTTP: devolve bytes."""

import csv
import io
from datetime import datetime

from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

from .services import ReportTable

CSV = "csv"
XLSX = "xlsx"
FILE_TYPES = (CSV, XLSX)

CONTENT_TYPES = {
    CSV: "text/csv; charset=utf-8",
    XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}

# Excel em pt-BR abre `;` em colunas e só reconhece acento com o BOM do UTF-8.
_CSV_DELIMITER = ";"
_CSV_BOM = "﻿"

# Texto do professor (tema, disciplina) que comece assim vira fórmula na planilha.
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")

_DATETIME_FORMAT = "dd/mm/yyyy hh:mm"
_DECIMAL_FORMAT = "0.0"
_MAX_COLUMN_WIDTH = 50


def _neutralize_formula(value: str) -> str:
    return f"'{value}" if value.startswith(_FORMULA_PREFIXES) else value


def _local(value: datetime) -> datetime:
    return timezone.localtime(value)


def _csv_cell(value) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return _local(value).strftime("%d/%m/%Y %H:%M")
    if isinstance(value, float):
        # Vírgula decimal: com ponto, o Excel em pt-BR lê o número como texto ou data.
        return f"{value:.1f}".replace(".", ",")
    if isinstance(value, str):
        return _neutralize_formula(value)
    return str(value)


def to_csv(table: ReportTable) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=_CSV_DELIMITER)
    writer.writerow(table.header)
    writer.writerows([_csv_cell(value) for value in row] for row in table.rows)
    return (_CSV_BOM + buffer.getvalue()).encode("utf-8")


def _write_xlsx_cell(sheet, row: int, column: int, value) -> int:
    """Escreve a célula e devolve a largura do texto, para dimensionar a coluna."""
    cell = sheet.cell(row=row, column=column)
    if isinstance(value, datetime):
        # O Excel não guarda fuso: a data vai no horário local, como no painel.
        cell.value = _local(value).replace(tzinfo=None)
        cell.number_format = _DATETIME_FORMAT
        return len("00/00/0000 00:00")
    cell.value = value
    if isinstance(value, str):
        # Sem isto, o openpyxl grava como fórmula o texto que começa com "=".
        cell.data_type = "s"
    elif isinstance(value, float):
        cell.number_format = _DECIMAL_FORMAT
    return len(str(value)) if value is not None else 0


def to_xlsx(table: ReportTable) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = table.title
    widths = [len(title) for title in table.header]

    bold = Font(bold=True)
    for column, title in enumerate(table.header, start=1):
        sheet.cell(row=1, column=column, value=title).font = bold
    for row_index, row in enumerate(table.rows, start=2):
        for column, value in enumerate(row, start=1):
            length = _write_xlsx_cell(sheet, row_index, column, value)
            widths[column - 1] = max(widths[column - 1], length)

    for column, width in enumerate(widths, start=1):
        sheet.column_dimensions[get_column_letter(column)].width = min(width + 2, _MAX_COLUMN_WIDTH)
    # Cabeçalho fixo e filtro do Excel já ligados: a planilha abre pronta para uso.
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions

    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


WRITERS = {CSV: to_csv, XLSX: to_xlsx}


def export(table: ReportTable, file_type: str) -> bytes:
    return WRITERS[file_type](table)
