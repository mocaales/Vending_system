# 1. stopnja: namestitev monitorja in odvisnosti v virtualno okolje /venv
FROM python:3.12-alpine AS build
WORKDIR /build
RUN python -m venv /venv
COPY pyproject.toml ./
COPY app ./app
RUN /venv/bin/pip install --no-cache-dir .

# 2. stopnja: samo tisto, kar potrebuje zagon, z ne-root uporabnikom
FROM python:3.12-alpine
RUN adduser -D -H service
WORKDIR /service
COPY --from=build /venv /venv
COPY alembic.ini ./
COPY alembic ./alembic
USER service
ENV PORT=8000
EXPOSE 8000
# Render vrata določi sam v PORT; lokalno 8000.
CMD ["sh", "-c", "exec /venv/bin/uvicorn app.main:app --host 0.0.0.0 --port \"$PORT\" --no-access-log"]
