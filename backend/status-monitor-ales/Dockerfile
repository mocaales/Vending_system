# syntax=docker/dockerfile:1

# ---- build stage ----
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /build

# Dependency layer: cached until pom.xml or the wrapper changes.
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline

COPY src/ src/
COPY openapi.yaml ./
# Tests run in CI, not in the image build.
RUN ./mvnw -B -q -DskipTests package \
    && mkdir -p /out \
    && cp target/*.jar /out/app.jar

# ---- class data sharing archive ----
# The free cloud plan gives a fraction of one CPU, so class loading dominates the start. A
# training run (the context is refreshed, then the JVM exits before the migration runner; nothing connects
# to a database)
# records the loaded classes into an archive that the real start maps instead of parsing again.
# Same JRE image and same JVM flags as the runtime stage, otherwise the archive is ignored.
FROM eclipse-temurin:21-jre-alpine AS cds
WORKDIR /app
COPY --from=build /out/app.jar app.jar
RUN HEARTBEAT_API_KEY=training SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:1/none \
    java -XX:ArchiveClassesAtExit=/app/app.jsa -XX:+UseSerialGC -Xss512k -XX:TieredStopAtLevel=1 \
    -Dspring.aot.enabled=true -Dspring.context.exit=onRefresh -jar app.jar

# ---- runtime stage ----
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S -G app -u 10001 app
WORKDIR /app
COPY --from=build --chown=app:app /out/app.jar app.jar
COPY --from=cds --chown=app:app /app/app.jsa app.jsa

USER app
# Render sets PORT itself; locally the default is 8000.
EXPOSE 8000

# Sized for a 512 MB container limit: small heap, one GC thread, C1 only for fast start.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=60 -XX:+UseSerialGC -Xss512k -XX:TieredStopAtLevel=1 -XX:+ExitOnOutOfMemoryError -XX:SharedArchiveFile=/app/app.jsa -Dspring.aot.enabled=true"

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
