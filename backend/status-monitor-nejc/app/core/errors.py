"""Enotno telo napake {code, message, traceId} (docs/03 §2); `details` samo pri VALIDATION_ERROR."""

from http import HTTPStatus

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import OperationalError
from starlette.exceptions import HTTPException

from app.core.trace import current_trace_id


class ErrorDetail(BaseModel):
    field: str
    issue: str


class ErrorOut(BaseModel):
    """Telo napake, kot ga opisuje OpenAPI."""

    code: str
    message: str
    traceId: str
    details: list[ErrorDetail] | None = None


def error_docs(errors: dict[int, str]) -> dict:
    """Opis napak za OpenAPI, npr. error_docs({404: "`SERVICE_NOT_FOUND`."})."""
    return {status: {"model": ErrorOut, "description": text} for status, text in errors.items()}


class ApiError(Exception):
    """Napaka, ki jo monitor vrne namerno, npr. ApiError(404, "SERVICE_NOT_FOUND", "...")."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


def error_response(
    status: int, code: str, message: str, details: list[dict] | None = None
) -> JSONResponse:
    body = {"code": code, "message": message, "traceId": current_trace_id()}
    if details is not None:
        body["details"] = details
    return JSONResponse(status_code=status, content=body)


async def handle_api_error(request: Request, error: ApiError) -> JSONResponse:
    return error_response(error.status, error.code, error.message)


async def handle_validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
    """Vsaka napaka vhoda (telo, pot, poizvedba, neberljiv JSON) je 422, kot v pogodbi §13.1."""
    details = [
        {"field": _field_name(problem["loc"]), "issue": problem["msg"]}
        for problem in error.errors()
    ]
    return error_response(422, "VALIDATION_ERROR", "Request validation failed.", details)


async def handle_database_error(request: Request, error: OperationalError) -> JSONResponse:
    """Baza ne odgovori (npr. Neon se še prebuja) -> 503."""
    return error_response(503, "DEPENDENCY_UNAVAILABLE", "Database is not reachable.")


async def handle_http_error(request: Request, error: HTTPException) -> JSONResponse:
    """Napake ogrodja, npr. neznana pot (404) ali napačna metoda (405)."""
    code = "NOT_FOUND" if error.status_code == 404 else "BAD_REQUEST"
    return error_response(error.status_code, code, HTTPStatus(error.status_code).phrase + ".")


def _field_name(location: tuple) -> str:
    """("body", "status") -> "status"; ("query", "limit") -> "limit"."""
    return ".".join(str(part) for part in location[1:]) or str(location[0])
